// Subject-independent save client. Adapters own the local and transport schemas.
const encoder = new TextEncoder();
const MAX_FILE = 4 * 1024 * 1024;
const FORMAT = 'xinghuo-simulation';
const VERSION = 1;

async function digest(text) {
  const hash = await crypto.subtle.digest('SHA-256', encoder.encode(text));
  return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('');
}

function checkTree(tree, portable) {
  let budget = 150000;
  function visit(value, depth) {
    if (--budget < 0 || depth > 48) throw new Error('存档结构过于复杂。');
    if (value === null || typeof value === 'boolean') return;
    if (typeof value === 'number' && Number.isFinite(value)) return;
    if (typeof value === 'string') {
      if (portable && /(?:-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:sk|ak)-[\w-]{16,}|(?:password|api[_-]?key)\s*[:=]|<\s*script\b|javascript\s*:)/i.test(value)) {
        throw new Error('存档含敏感或可执行文本。');
      }
      return;
    }
    if (typeof value !== 'object' || (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null)) {
      throw new Error('存档只能包含普通数据。');
    }
    for (const [key, child] of Object.entries(value)) {
      // A boolean reveal flag is ordinary story data, unlike a credential string.
      if (key === 'secret' && typeof child === 'boolean') continue;
      if (/^(?:__proto__|constructor|prototype|toJSON|api[_-]?key|password|passwd|secret|access[_-]?token|credential|student[_-]?(?:id|name))$/i.test(key)) {
        throw new Error('存档含保留字段或敏感信息。');
      }
      visit(child, depth + 1);
    }
  }
  if (!tree || typeof tree !== 'object' || Array.isArray(tree)) throw new Error('存档缺少状态。');
  visit(tree, 0);
}

function smallEnough(text) {
  if (typeof text !== 'string' || text.length > MAX_FILE || encoder.encode(text).length > MAX_FILE) {
    throw new Error('请选择不超过 4 MB 的模拟存档。');
  }
}

export class SaveManager {
  #course;
  #bookmark;
  #scope;
  #adapter;
  #revision;
  #tail = Promise.resolve();

  constructor({course, scope, validate, pack, unpack, bookmark}) {
    if (![course, scope].every(x => typeof x === 'string' && x.trim()) || typeof validate !== 'function') {
      throw new Error('请先选择课程和实验空间。');
    }
    this.#course = course;
    this.#bookmark = bookmark;
    this.#scope = digest(JSON.stringify([course, scope]));
    this.#adapter = {validate, pack, unpack};
  }

  #check(state) {
    checkTree(state, false);
    if (this.#adapter.validate(state) === false) throw new Error('课程状态校验失败。');
    return state;
  }

  // Single writer per window. An older window never silently adopts a newer
  // revision just because a background refresh fetched its list.
  #enqueue(operation) {
    const result = this.#tail.then(operation);
    this.#tail = result.catch(() => {});
    return result;
  }

  async #request(op, fields = {}) {
    const writing = op === 'put' || op === 'update';
    if (writing && this.#revision === undefined) await this.#request('list');
    const body = JSON.stringify({op, ...fields, scope: await this.#scope, revision: this.#revision});
    smallEnough(body);
    const response = await fetch('/api/classroom-saves', {
      method: 'POST', headers: {'Content-Type': 'application/json'}, body,
      cache: 'no-store', redirect: 'error',
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || '存档操作失败，请检查本机服务。');
    if (writing || this.#revision === undefined) this.#revision = result.revision;
    return result.value;
  }

  static async recent(course, mode) {
    const response = await fetch('/api/classroom-saves', {
      method: 'POST', headers: {'Content-Type':'application/json'},
      body: JSON.stringify({op:'recent',course,mode}), cache:'no-store'
    });
    if (!response.ok) throw Error('无法查找上次课堂。');
    return (await response.json()).value;
  }

  list() { return this.#enqueue(() => this.#request('list')); }

  async put(state, {name, kind, step, summary}) {
    // Capture before awaiting network or earlier writes.
    const copy = this.#check(structuredClone(state));
    return this.#enqueue(() => this.#request('put', {state: copy, name, kind, step, summary, bookmark: kind==='resume' ? this.#bookmark : undefined}));
  }

  get(id) { return this.#enqueue(async () => this.#check(await this.#request('get', {id}))); }

  update(id, changes) {
    const patch = {...changes};
    return this.#enqueue(() => this.#request('update', {id, patch}));
  }

  async exportFile(id) {
    const data = this.#adapter.pack(await this.get(id));
    checkTree(data, true);
    const envelope = {format: FORMAT, version: VERSION, course: this.#course, data};
    const body = JSON.stringify(envelope);
    smallEnough(body);
    const file = JSON.stringify({...JSON.parse(body), sha256: await digest(body)});
    smallEnough(file);
    return file;
  }

  async importFile(text) {
    smallEnough(text);
    let file;
    try { file = JSON.parse(text); }
    catch { throw new Error('无法读取存档，文件可能已损坏。'); }
    if (file?.format !== FORMAT) throw new Error('请选择平台导出的模拟存档。');
    if (file.version !== VERSION) throw new Error('此存档版本不兼容，请用原版本重新导出。');
    if (file.course !== this.#course) throw new Error('存档属于其他课程。');
    if (Object.keys(file).length !== 5 || typeof file.sha256 !== 'string') throw new Error('存档格式不完整。');
    const {format, version, course, data} = file;
    checkTree(data, true);
    if (await digest(JSON.stringify({format, version, course, data})) !== file.sha256) {
      throw new Error('存档完整性校验失败，请重新复制。');
    }
    // No persistence or installation before the adapter accepts the data.
    return this.#check(this.#adapter.unpack(data));
  }
}
