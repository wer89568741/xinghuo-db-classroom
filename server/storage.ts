import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { cases, VERSION, type Group } from '../src/lesson/course.ts'
import {
  createE01HandoffReceipt, isE01Blocked, normalizeE01Workspace, type E01HandoffReceipt,
} from '../src/lesson/e01.ts'
import {
  createE02HandoffReceipt, isE02Blocked, normalizeE02Workspace, type E02HandoffReceipt,
} from '../src/lesson/e02.ts'
import { errorForDecision, workshopInfo, type WorkDecision, type WorkReceipt, type WorkRun, type WorkshopId } from '../src/lesson/workshop.ts'
import {
  newWorkspace, workspaceSchema, collectRuns, completedCases, decisionError, emptyProposal,
  type ClassData, type Workspace, type Decision, type Receipt, type Run,
} from '../src/lesson/state.ts'

const course = 'D7310260'
// Keep the original workspace key for in-place upgrades. Execution counters
// start at 1 in each lesson so their trace streams must use separate keys.
const scope = course + '/' + VERSION
function traceScope(lesson?: WorkshopId) {
  return lesson ? course + '/' + workshopInfo[lesson].version : scope
}

export function openArchive(file: string) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true })
  const db = new DatabaseSync(file)
  db.exec(`
    PRAGMA busy_timeout = 3000;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS workspaces (
      scope TEXT NOT NULL, group_id TEXT NOT NULL, revision INTEGER NOT NULL,
      payload TEXT NOT NULL, updated TEXT NOT NULL, PRIMARY KEY (scope, group_id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS receipts (
      id INTEGER PRIMARY KEY, scope TEXT NOT NULL, group_id TEXT NOT NULL,
      revision INTEGER NOT NULL, payload TEXT NOT NULL,
      UNIQUE(scope, group_id, revision)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS attempts (
      scope TEXT NOT NULL, group_id TEXT NOT NULL, serial INTEGER NOT NULL,
      payload TEXT NOT NULL, PRIMARY KEY (scope, group_id, serial)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS work_receipts (
      id INTEGER PRIMARY KEY, scope TEXT NOT NULL, group_id TEXT NOT NULL,
      revision INTEGER NOT NULL, payload TEXT NOT NULL,
      UNIQUE(scope, group_id, revision)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS e01_receipts (
      id INTEGER PRIMARY KEY, scope TEXT NOT NULL, group_id TEXT NOT NULL,
      revision INTEGER NOT NULL, payload TEXT NOT NULL,
      UNIQUE(scope, group_id, revision)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS e02_receipts (
      id INTEGER PRIMARY KEY, scope TEXT NOT NULL, group_id TEXT NOT NULL,
      revision INTEGER NOT NULL, payload TEXT NOT NULL,
      UNIQUE(scope, group_id, revision)
    ) STRICT;
  `)

  const current = db.prepare('SELECT revision, payload FROM workspaces WHERE scope=? AND group_id=?')
  const history = db.prepare('SELECT id, revision, payload FROM receipts WHERE scope=? AND group_id=? ORDER BY id DESC LIMIT 20')
  const attemptLog = db.prepare('SELECT payload FROM attempts WHERE scope=? AND group_id=? AND serial<? ORDER BY serial DESC LIMIT 21')
  const log = db.prepare('INSERT OR IGNORE INTO attempts (scope,group_id,serial,payload) VALUES (?, ?, ?, ?)')
  const save = db.prepare(`INSERT INTO workspaces (scope,group_id,revision,payload,updated)
    VALUES (?, ?, ?, ?, ?) ON CONFLICT (scope,group_id) DO UPDATE SET
    revision=excluded.revision, payload=excluded.payload, updated=excluded.updated`)
  const record = db.prepare('INSERT INTO receipts (scope,group_id,revision,payload) VALUES (?, ?, ?, ?)')
  const workHistory = db.prepare('SELECT id, payload FROM work_receipts WHERE scope=? AND group_id=? ORDER BY id DESC LIMIT 20')
  const recordWork = db.prepare('INSERT INTO work_receipts (scope,group_id,revision,payload) VALUES (?, ?, ?, ?)')
  const e01History = db.prepare('SELECT payload FROM e01_receipts WHERE scope=? AND group_id=? ORDER BY id DESC LIMIT 20')
  const recordE01 = db.prepare('INSERT INTO e01_receipts (scope,group_id,revision,payload) VALUES (?, ?, ?, ?)')
  const e02History = db.prepare('SELECT payload FROM e02_receipts WHERE scope=? AND group_id=? ORDER BY id DESC LIMIT 20')
  const recordE02 = db.prepare('INSERT INTO e02_receipts (scope,group_id,revision,payload) VALUES (?, ?, ?, ?)')

  function read(group: Group): ClassData {
    const row = current.get(scope, group)
    const list = history.all(scope, group)
    const workspace = row ? workspaceSchema.parse(JSON.parse(String(row.payload))) : newWorkspace()
    workspace.e01 = normalizeE01Workspace(workspace.e01, workspace.hero)
    workspace.e02 = normalizeE02Workspace(workspace.e02)
    return {
      revision: Number(row?.revision ?? 0),
      workspace,
      confirmed: row && list[0]?.revision === row.revision ? Number(list[0].id) : undefined,
      records: workHistory.all(scope, group).map(entry => ({
        ...JSON.parse(String(entry.payload)), id: Number(entry.id),
      })),
      receipts: list.map(entry => ({
        ...JSON.parse(String(entry.payload)), id: Number(entry.id),
      })),
      e01Receipts: e01History.all(scope, group).map(entry =>
        JSON.parse(String(entry.payload)) as E01HandoffReceipt,
      ),
      e02Receipts: e02History.all(scope, group).map(entry =>
        JSON.parse(String(entry.payload)) as E02HandoffReceipt,
      ),
    }
  }
  function attempts(group: Group, before = Number.MAX_SAFE_INTEGER, lesson?: WorkshopId) {
    const list = attemptLog.all(traceScope(lesson), group, before)
    return { runs: list.slice(0, 20).map(row => JSON.parse(String(row.payload))), more: list.length > 20 }
  }

  // Optimistic concurrency also guards against a second projected tab saving an old draft.
  function write(
    group: Group, revision: number, workspace: Workspace, decision?: Decision,
    runs: (Run | WorkRun)[] = [], workshop?: WorkDecision, e01Handoff?: boolean, e02Handoff?: boolean,
  ) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const row = current.get(scope, group)
      if (Number(row?.revision ?? 0) !== revision) {
        db.exec('ROLLBACK')
        return { error: '本班在另一个窗口更新过，请先载入新现场。', status: 409 } as const
      }
      workspace.e01 = normalizeE01Workspace(workspace.e01, workspace.hero)
      workspace.e02 = normalizeE02Workspace(workspace.e02)
      const now = new Date().toISOString()
      const next = revision + 1
      let receipt: Receipt | undefined
      let workReceipt: WorkReceipt | undefined
      let e01Receipt: E01HandoffReceipt | undefined
      let e02Receipt: E02HandoffReceipt | undefined
      if (e02Handoff) {
        if (workspace.scene !== 'e02') {
          db.exec('ROLLBACK')
          return { error: '请在当前课次确认。', status: 422 } as const
        }
        if (isE02Blocked(workspace.e02)) {
          db.exec('ROLLBACK')
          return { error: '请清除疑似凭据后再记录。', status: 422 } as const
        }
        const existing = e02History.all(scope, group).map(entry =>
          JSON.parse(String(entry.payload)) as E02HandoffReceipt,
        )
        const outcome = createE02HandoffReceipt(group, workspace.hero, workspace.e02, existing)
        if (outcome.duplicate) {
          db.exec('ROLLBACK')
          return { error: '当前内容已记录，修改后可补充新记录。', status: 422 } as const
        }
        e02Receipt = outcome.receipt
        workspace.e02.epilogueUnlocked = true
        recordE02.run(scope, group, next, JSON.stringify(e02Receipt))
      }
      if (e01Handoff) {
        if (workspace.scene !== 'e01') {
          db.exec('ROLLBACK')
          return { error: '请在当前课次确认。', status: 422 } as const
        }
        if (!workspace.hero) {
          db.exec('ROLLBACK')
          return { error: '请先确认本班主角。', status: 422 } as const
        }
        if (isE01Blocked(workspace.e01)) {
          db.exec('ROLLBACK')
          return { error: '请清除疑似凭据后再交接。', status: 422 } as const
        }
        const existing = e01History.all(scope, group).map(entry =>
          JSON.parse(String(entry.payload)) as E01HandoffReceipt,
        )
        const outcome = createE01HandoffReceipt(group, workspace.hero, workspace.e01, existing)
        if (outcome.duplicate) {
          db.exec('ROLLBACK')
          return { error: '当前内容已交接给许岚，修改后可补充新交接。', status: 422 } as const
        }
        e01Receipt = outcome.receipt
        recordE01.run(scope, group, next, JSON.stringify(e01Receipt))
      }
      if (workshop) {
        const lesson = workshop.lesson
        const sheet = workspace.workshop[lesson]
        const error = workspace.scene !== lesson ? '请在当前课次确认。' : errorForDecision(sheet, lesson)
        if (error) {
          db.exec('ROLLBACK')
          return { error, status: 422 } as const
        }
        const entry = { when: now, lesson, hero: workspace.hero, sheet }
        const id = recordWork.run(scope, group, next, JSON.stringify(entry)).lastInsertRowid
        workReceipt = { ...entry, id: Number(id) }
      }
      if (decision) {
        const error = decisionError(workspace, decision)
        if (error) {
          db.exec('ROLLBACK')
          return { error, status: 422 } as const
        }
        const completed = completedCases(workspace)
        const snapshot = {
          when: now, hero: workspace.hero, notes: workspace.notes, ...decision,
          completed, pending: cases.map((_, i) => i).filter(i => !completed.includes(i)),
          runs: collectRuns(workspace),
        }
        const id = record.run(scope, group, next, JSON.stringify(snapshot)).lastInsertRowid
        receipt = { ...snapshot, id: Number(id) }
        workspace.proposal = emptyProposal()
      }
      // Experiment traces are independent of the teacher's signed decisions.
      for (const run of runs) {
        const stream = traceScope('lesson' in run ? run.lesson : undefined)
        log.run(stream, group, run.id, JSON.stringify(run))
      }
      // The teaching SQL is opaque text inside a parameter, never executed by this service.
      save.run(scope, group, next, JSON.stringify(workspace), now)
      db.exec('COMMIT')
      return { revision: next, receipt, workReceipt, e01Receipt, e02Receipt } as const
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }
  }
  return { read, write, attempts, close: () => db.close() }
}
