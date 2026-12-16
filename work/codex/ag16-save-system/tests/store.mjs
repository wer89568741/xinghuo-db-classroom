// Run with Node 24. Real loopback HTTP + disposable local files, forbidden live adapter.
import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {once} from 'node:events';
import {createAg11Server} from '../../../../public/platform/server/serve.mjs';
import {SaveManager} from '../../../../public/platform/core/save-manager.js';

export const networkSample = {
  course: 'network-basics',
  validate(state) {
    if (!Number.isInteger(state.switches) || state.switches < 0 || state.switches > 12) throw Error('交换机数量无效。');
  },
  pack({switches}) { return {switches}; },
  unpack(data) {
    if (Object.keys(data).join() !== 'switches') throw Error('未知字段。');
    return {switches: data.switches, selection: null};
  },
};
const scope = 'lesson-2|formal|group-orange|round-1';
const create = (key = scope, opts = {}) => new SaveManager({...networkSample, scope: key, ...opts});
const save = (manager, switches, kind = 'manual') => manager.put(
  {switches, selection: '本地窗口'}, {kind, step: 2, name: '拓扑配置', summary: '交换机 ' + switches + ' 台'}
);
const fileHash = data => createHash('sha256').update(JSON.stringify(data)).digest('hex');
const originalFetch = globalThis.fetch;
const originalDir = mkdtempSync(join(tmpdir(), 'ag16-store-'));
const blankDir = mkdtempSync(join(tmpdir(), 'ag16-empty-'));
let calls = 0, server;
async function start(dataDir) {
  if (server) await stop();
  const sql = new Proxy({}, { get() { calls++; throw Error('不允许调用真实环境'); } });
  server = createAg11Server({dataDir, sql});
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  globalThis.fetch = (path, opts) => {
    const url = new URL(path, origin);
    assert.equal(url.origin, origin);
    return originalFetch(url, opts);
  };
}
async function stop() {
  await new Promise((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
}
let count = 0;
function pass(name) { console.log('PASS', ++count, name); }

try {
  await start(originalDir);
  const a = create(), stale = create();
  assert.deepEqual(await a.list(), []);
  assert.deepEqual(await stale.list(), []);
  const manual = await save(a, 2);
  assert.equal((await a.get(manual.id)).switches, 2);
  pass('非数据库课程通过本机平台 HTTP 接口存取');
  assert.equal((await stale.list()).length, 1);
  await assert.rejects(save(stale, 6), /另一窗口/);
  pass('旧窗口刷新列表后仍不得覆盖新进度');
  for (const other of [create(scope.replace('orange', 'blue')), create(scope.replace('formal', 'preview')), create(scope, {course: 'another-course'})]) {
    assert.deepEqual(await other.list(), []);
    await assert.rejects(other.get(manual.id), /找不到/);
  }
  pass('隔离班级、授课模式和课程');
  const pinned = await save(a, 3, 'auto');
  await a.update(pinned.id, {important: true, name: '优先保留', archived: true});
  await Promise.all(Array.from({length: 24}, (_, i) => save(a, i % 12, 'auto')));
  const rows = await a.list();
  assert.equal(rows.filter(x => x.kind === 'auto').length, 21);
  assert.equal(rows.filter(x => x.kind === 'manual').length, 1);
  assert.deepEqual(rows.find(x => x.id === pinned.id), {...pinned, name: '优先保留', important: true, archived: true});
  assert.equal((await a.get(rows[0].id)).switches, 11);
  await assert.rejects(a.update(pinned.id, {kind: 'undo'}), /错误/);
  pass('同窗口连续提交有序，自动滚动保留手动及重要档，元数据仅允许受控更新');
  const undo = await save(a, 2, 'undo');
  const newer = await save(a, 4, 'undo');
  assert.deepEqual((await a.list()).filter(x => x.kind === 'undo'), [newer]);
  await assert.rejects(a.get(undo.id), /找不到/);
  pass('撤销槽保留最新现场');
  const first = await save(a, 7, 'resume');
  const next = await save(a, 8, 'resume');
  assert.deepEqual((await a.list()).filter(x => x.kind === 'resume'), [next]);
  await start(originalDir);
  const b = create();
  assert.equal((await b.get(next.id)).switches, 8);
  pass('平台关闭后从同一数据目录重启，继续槽可读');
  const db = new DatabaseSync(join(originalDir, 'classroom-saves.sqlite'));
  try {
    // Fail AFTER inserting and pruning rows, before committing the revision.
    db.exec("CREATE TRIGGER reject_revision BEFORE INSERT ON scopes BEGIN SELECT RAISE(ABORT, 'injected'); END");
    const before = await b.list();
    await assert.rejects(save(b, 9, 'resume'), /读写失败/);
    assert.deepEqual(await b.list(), before);
    assert.equal((await b.get(first.id)).switches, 7);
    db.exec('DROP TRIGGER reject_revision');
    pass('故障注入触发整个事务回滚，包括旧槽清理');
    db.prepare('UPDATE saves SET body=? WHERE id=?').run('{}', next.id);
    await assert.rejects(b.get(next.id), /损坏/);
    assert.deepEqual((await b.list()).filter(x => x.kind === 'resume'), [first]);
    assert.equal((await b.get(first.id)).switches, 7);
    await save(b, 10, 'resume');
    assert.equal((await b.get(first.id)).switches, 7);
    pass('继续槽损坏时列出上一有效副本，可重新保存');
  } finally { db.close(); }
  const file = await b.exportFile(manual.id);
  assert.doesNotMatch(file, /本地窗口|拓扑配置|group-orange/);
  await start(blankDir);
  const c = create('new-group');
  assert.deepEqual(await c.list(), []);
  const imported = await c.importFile(file);
  assert.deepEqual(imported, {switches: 2, selection: null});
  assert.deepEqual(await c.list(), []);
  const copied = await c.put(imported, {kind: 'manual', name: '独立副本', step: 2});
  assert.notEqual(copied.id, manual.id);
  assert.deepEqual(await c.get(copied.id), imported);
  pass('跨空白目录导入，排除本地名称和窗口，单独保存为新记录');
  const envelope = JSON.parse(file);
  const rehash = data => {
    const {sha256, ...body} = envelope;
    body.data = data;
    return JSON.stringify({...body, sha256: fileHash(body)});
  };
  await assert.rejects(c.importFile(file.slice(0, -1)), /损坏/);
  await assert.rejects(c.importFile(file.replace('"switches":2', '"switches":3')), /完整性/);
  await assert.rejects(c.importFile(JSON.stringify({...envelope, version: 0})), /版本不兼容/);
  await assert.rejects(create('other', {course: 'other'}).importFile(file), /其他课程/);
  await assert.rejects(c.importFile(rehash({switches: 99})), /数量无效/);
  await assert.rejects(c.importFile(rehash({switches: 1, extra: true})), /未知字段/);
  await assert.rejects(c.importFile(rehash({switches: 1, apiKey: 'dummy'})), /敏感/);
  await assert.rejects(c.importFile(rehash({switches: 1, ['__proto__']: {polluted: true}})), /保留字段/);
  await assert.rejects(c.importFile('x'.repeat(4 * 1024 * 1024 + 1)), /4 MB/);
  assert.deepEqual(await c.list(), [copied]);
  assert.deepEqual(await c.get(copied.id), imported);
  pass('损坏、篡改、旧版、错课、伪造合法校验和、敏感字段、超限均拒绝，当前存档不变');
  const bool = await c.put({switches: 3, seen: {secret: true}}, {kind: 'manual', step: 2, name: '结尾'});
  assert.equal((await c.get(bool.id)).seen.secret, true);
  await assert.rejects(c.put({switches: 3, secret: 'dummy'}, {kind: 'manual', step: 2, name: '拒绝'}), /敏感/);
  pass('普通剧情布尔位可保存，同名密钥字符串拒绝');
  assert.equal(calls, 0);
  pass('真实环境替身调用次数为零');
} finally {
  globalThis.fetch = originalFetch;
  if (server?.listening) await stop();
}
console.log('Validated groups:', count);
