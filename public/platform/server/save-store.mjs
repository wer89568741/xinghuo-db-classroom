import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

class SaveError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
function requireField(ok) {
  if (!ok) throw new SaveError(400, '存档信息不完整或格式错误。');
}
const hash = text => createHash('sha256').update(text).digest('hex');
const fields = 'id, name, kind, step, summary, time, important, archived';
const limits = new Map([['auto', 20], ['undo', 1], ['resume', 2]]);

function validName(name) {
  requireField(typeof name === 'string' && name.trim() && name.length <= 100 && !/[\u0000-\u001f]/.test(name));
  return name.trim();
}
function entry(row) {
  const {id, name, kind, step, summary, time, important, archived} = row;
  return {id, name, kind, step, summary, time, important: !!important, archived: !!archived};
}
function checksum(scope, row) {
  return hash(JSON.stringify([scope, entry(row), row.body]));
}
function checkedRow(db, scope, id) {
  requireField(typeof id === 'string');
  const row = db.prepare('SELECT * FROM saves WHERE scope=? AND id=?').get(scope, id);
  if (!row) throw new SaveError(404, '在本次实验中找不到这份存档。');
  if (row.digest !== checksum(scope, row)) throw new SaveError(422, '这份存档损坏，请选择其他存档。');
  return row;
}
function list(db, scope) {
  const rows = db.prepare('SELECT ' + fields + ' FROM saves WHERE scope=? ORDER BY seq DESC').all(scope);
  // One visible continuation slot, with its previous good revision kept off-list.
  let hasResume = false;
  const visible = [];
  for (const row of rows) {
    if (row.kind === 'resume' && !row.important) {
      if (hasResume) continue;
      try { checkedRow(db, scope, row.id); }
      catch (error) {
        if (error.status !== 422) throw error;
        continue;
      }
      hasResume = true;
    }
    visible.push(entry(row));
  }
  return visible;
}
function prune(db, scope, kind) {
  const count = limits.get(kind);
  if (!count) return;
  if (kind === 'resume') {
    // A damaged latest copy must not evict the previous healthy fallback.
    const copies = db.prepare("SELECT * FROM saves WHERE scope=? AND kind='resume' AND important=0 ORDER BY seq DESC").all(scope);
    let valid = 0;
    for (const copy of copies) {
      if (copy.digest !== checksum(scope, copy) || ++valid > count) {
        db.prepare('DELETE FROM saves WHERE seq=?').run(copy.seq);
      }
    }
    return;
  }
  db.prepare('DELETE FROM saves WHERE seq IN (SELECT seq FROM saves WHERE scope=? AND kind=? AND important=0 ORDER BY seq DESC LIMIT -1 OFFSET ?)').run(scope, kind, count);
}
function put(db, req) {
  const {scope, kind, step, summary = '', state} = req;
  requireField(kind === 'manual' || limits.has(kind));
  requireField(Number.isSafeInteger(step) && step > 0);
  requireField(typeof summary === 'string' && summary.length <= 400);
  requireField(state && typeof state === 'object' && !Array.isArray(state));
  const row = {
    id: randomUUID(), name: validName(req.name), kind, step, summary,
    time: new Date().toISOString(), body: JSON.stringify(state),
  };
  db.prepare('INSERT INTO saves(scope, id, name, kind, step, summary, time, body, digest) VALUES(?,?,?,?,?,?,?,?,?)')
    .run(scope, row.id, row.name, kind, step, summary, row.time, row.body, checksum(scope, row));
  if (kind==='resume' && req.bookmark) {
    const {course,mode,id}=req.bookmark;
    requireField([course,mode,id].every(v=>typeof v==='string' && /^[a-zA-Z0-9_.:/-]{1,150}$/.test(v)));
    requireField(scope===hash(JSON.stringify([course, JSON.stringify([mode,id])])));
    db.prepare('INSERT OR REPLACE INTO bookmarks(course,mode,scope,round) VALUES(?,?,?,?)')
      .run(course,mode,scope,id);
  }
  prune(db, scope, kind);
  return entry(row);
}
function update(db, {scope, id, patch}) {
  const row = checkedRow(db, scope, id);
  requireField(patch && typeof patch === 'object' && !Array.isArray(patch) && Object.keys(patch).length);
  for (const [key, val] of Object.entries(patch)) {
    if (key === 'name') row.name = validName(val);
    else {
      requireField(['important', 'archived'].includes(key) && typeof val === 'boolean');
      row[key] = Number(val);
    }
  }
  db.prepare('UPDATE saves SET name=?, archived=?, important=?, digest=? WHERE scope=? AND id=?')
    .run(row.name, row.archived, row.important, checksum(scope, row), scope, id);
  return entry(row);
}

function transaction(db, request) {
  const {op, scope, revision, id} = request;
  if (op==='recent') {
    requireField(typeof request.course==='string' && typeof request.mode==='string');
    const saved=db.prepare('SELECT scope, round FROM bookmarks WHERE course=? AND mode=?').get(request.course,request.mode);
    if (!saved) return {value:null};
    const slot=list(db,saved.scope).find(r=>r.kind==='resume');
    return {value:slot ? {id:saved.round, step:slot.step} : null};
  }
  requireField(typeof scope === 'string' && /^[a-f0-9]{64}$/.test(scope));
  requireField(['put', 'update', 'list', 'get'].includes(op));
  const writing = op === 'put' || op === 'update';
  db.exec(writing ? 'BEGIN IMMEDIATE' : 'BEGIN');
  try {
    let current = db.prepare('SELECT revision FROM scopes WHERE scope=?').get(scope)?.revision ?? 0;
    let value;
    if (writing) {
      if (revision !== current) throw new SaveError(409, '另一窗口已更新此实验。请关闭旧窗口，重新进入课堂后再保存。');
      value = op === 'put' ? put(db, request) : update(db, request);
      db.prepare('INSERT OR REPLACE INTO scopes(scope, revision) VALUES(?,?)').run(scope, ++current);
    } else {
      value = op === 'get' ? JSON.parse(checkedRow(db, scope, id).body) : list(db, scope);
    }
    db.exec('COMMIT');
    return {value, revision: current};
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw error;
  }
}

function open(dir) {
  mkdirSync(dir, {recursive: true});
  const db = new DatabaseSync(join(dir, 'classroom-saves.sqlite'));
  try {
    db.exec('PRAGMA busy_timeout=2000; PRAGMA synchronous=FULL');
    const version = db.prepare('PRAGMA user_version').get().user_version;
    if (version > 1) throw new SaveError(409, '本机存档版本较新，请使用新版平台。');
    if (!version) db.exec(
      'BEGIN IMMEDIATE;' +
      'CREATE TABLE IF NOT EXISTS scopes(scope TEXT PRIMARY KEY, revision INTEGER NOT NULL);' +
      'CREATE TABLE IF NOT EXISTS saves(' +
        'seq INTEGER PRIMARY KEY AUTOINCREMENT, scope TEXT NOT NULL, id TEXT UNIQUE NOT NULL, ' +
        'name TEXT NOT NULL, kind TEXT NOT NULL, step INTEGER NOT NULL, summary TEXT NOT NULL, ' +
        'time TEXT NOT NULL, important INTEGER NOT NULL DEFAULT 0, archived INTEGER NOT NULL DEFAULT 0, ' +
        'body TEXT NOT NULL, digest TEXT NOT NULL);' +
      'CREATE INDEX IF NOT EXISTS timeline ON saves(scope, seq);' +
      'PRAGMA user_version=1; COMMIT'
    );
    db.exec('CREATE TABLE IF NOT EXISTS bookmarks(course TEXT,mode TEXT,scope TEXT,round TEXT, PRIMARY KEY(course,mode))');
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

export function createSaveStore(dir) {
  // Lazy open keeps static resources and unrelated platform APIs independent.
  let db;
  return {
    close() { db?.close(); db = undefined; },
    async handle(req, res, parseBody, sendJson) {
      try {
        if (req.method !== 'POST') throw new SaveError(405, '请求方式错误。');
        if (req.headers['content-type']?.split(';')[0] !== 'application/json') throw new SaveError(415, '仅支持 JSON。');
        const max = 4 * 1024 * 1024;
        if (Number(req.headers['content-length']) > max) throw new SaveError(413, '存档超过 4 MB。');
        const request = await parseBody(req, max).catch(() => { throw new SaveError(400, '存档格式错误。'); });
        db ??= open(dir);
        sendJson(res, 200, transaction(db, request));
      } catch (error) {
        if (error instanceof SaveError) return sendJson(res, error.status, {error: error.message});
        sendJson(res, 500, {error: '本机存档读写失败，请检查磁盘空间和数据目录。'});
      }
    },
  };
}
