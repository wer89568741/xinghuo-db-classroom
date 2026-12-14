import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { makeApp } from '../server/app.ts'
import { GROUPS } from '../src/lesson/course.ts'
import {
  E02_CONFLICT_ITEMS,
  E02_DBMS_CAPABILITIES,
  E02_MODULE_VERSION,
  evaluateE02Handoff,
  formatE02ReceiptText,
  isE02Blocked,
  newE02Workspace,
  normalizeE02Workspace,
} from '../src/lesson/e02.ts'
import { newWorkspace } from '../src/lesson/state.ts'

test('E02 归一、完整性判定与文本导出符合预期', () => {
  const raw = newE02Workspace()
  raw.timelineStep = 99
  raw.markedConflictIds = ['addr-vs-qty', 'addr-vs-qty', 'invalid-id']
  raw.selectedCapabilities = ['concurrency', 'unknown-cap']
  const norm = normalizeE02Workspace(raw)
  assert.equal(norm.version, E02_MODULE_VERSION)
  assert.equal(norm.timelineStep, 3)
  assert.deepEqual(norm.markedConflictIds, ['addr-vs-qty'])
  assert.deepEqual(norm.selectedCapabilities, ['concurrency'])

  const partial = evaluateE02Handoff(norm, 'chen')
  assert.equal(partial.status, 'incomplete')
  assert.ok(partial.pendingItems.length > 0)

  norm.currentJudgment = 'use-dbms'
  norm.initialJudgment = 'use-dbms'
  norm.problemNotes = {
    overwrite: '两人基于同一底表各自保存会互相覆盖',
    duplicate: '同一合作社在多份文件和多行里电话不一致',
    permission: '全员可改单价且误删草稿无留痕',
  }
  norm.dbmsSummary = '需要 DBMS 通过集中存储、并发控制与角色权限统一管理进销存数据。'
  const complete = evaluateE02Handoff(norm, 'tang')
  assert.equal(complete.status, 'complete')
  assert.equal(complete.filledProblemCount, 3)
  assert.equal(complete.pendingItems.length, 0)
  assert.equal(E02_CONFLICT_ITEMS.length, 4)
  assert.equal(E02_DBMS_CAPABILITIES.length, 5)
})

test('E02 A–H 八班独立存储、交接防重、重启保留与凭据拦截', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'xinghuo-e02-'))
  const file = join(dir, 'classroom.sqlite')
  let app = await makeApp(file)
  t.after(async () => {
    await app.close()
    rmSync(dir, { recursive: true, force: true })
  })

  for (const group of GROUPS) {
    const initial = (await app.inject({ method: 'GET', url: '/api/classes/' + group })).json()
    assert.equal(initial.workspace.e02.timelineStep, 0)
    assert.deepEqual(initial.e02Receipts, [])
  }

  // A 班完整记录并交接
  const aWs = newWorkspace()
  aWs.scene = 'e02'
  aWs.hero = 'chen'
  aWs.e02.timelineStep = 3
  aWs.e02.markedConflictIds = ['addr-vs-qty', 'perm-delete']
  aWs.e02.initialJudgment = 'use-dbms'
  aWs.e02.currentJudgment = 'use-dbms'
  aWs.e02.problemNotes = {
    overwrite: 'A 班覆盖问题',
    duplicate: 'A 班重复问题',
    permission: 'A 班权限问题',
  }
  aWs.e02.selectedCapabilities = ['concurrency', 'security']
  aWs.e02.dbmsSummary = 'A 班 DBMS 结论'

  const first = await app.inject({
    method: 'PUT',
    url: '/api/classes/A',
    payload: { revision: 0, workspace: aWs, e02Handoff: true },
  })
  assert.equal(first.statusCode, 200)
  const firstBody = first.json()
  assert.equal(firstBody.e02Receipt.id, 1)
  assert.equal(firstBody.e02Receipt.status, 'complete')
  assert.match(formatE02ReceiptText(firstBody.e02Receipt), /A 班 DBMS 结论/)

  // 相同指纹重复提交被 422 拒绝
  const dup = await app.inject({
    method: 'PUT',
    url: '/api/classes/A',
    payload: { revision: firstBody.revision, workspace: aWs, e02Handoff: true },
  })
  assert.equal(dup.statusCode, 422)

  // H 班包含疑似凭据时被拦截
  const hWs = newWorkspace()
  hWs.scene = 'e02'
  hWs.hero = 'tang'
  hWs.e02.problemNotes.permission = 'PWD=topsecret'
  assert.equal(isE02Blocked(hWs.e02), true)
  const blocked = await app.inject({
    method: 'PUT',
    url: '/api/classes/H',
    payload: { revision: 0, workspace: hWs, e02Handoff: true },
  })
  assert.equal(blocked.statusCode, 422)

  // 重启后 A 班数据完整，epilogueUnlocked 已持久，H 班未受污染
  await app.close()
  app = await makeApp(file)
  const aRead = (await app.inject({ method: 'GET', url: '/api/classes/A' })).json()
  assert.equal(aRead.e02Receipts.length, 1)
  assert.equal(aRead.workspace.e02.epilogueUnlocked, true)
  assert.deepEqual(aRead.workspace.e02.markedConflictIds, ['addr-vs-qty', 'perm-delete'])
  assert.equal(aRead.workspace.e02.dbmsSummary, 'A 班 DBMS 结论')
  const hRead = (await app.inject({ method: 'GET', url: '/api/classes/H' })).json()
  assert.equal(hRead.e02Receipts.length, 0)
  assert.equal(hRead.workspace.e02.problemNotes.permission, '')
})

test('旧版 0.3.0 合成存档升级仅初始化 E02，保留原 E01、E09 与主角', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'xinghuo-e02-upgrade-'))
  const file = join(dir, 'legacy-030.sqlite')
  let app = await makeApp(file)
  t.after(async () => {
    await app.close()
    rmSync(dir, { recursive: true, force: true })
  })

  const eWs = newWorkspace()
  eWs.hero = 'tang'
  eWs.scene = 'e01'
  eWs.e01.circledEvidenceIds = ['coop-qty']
  eWs.e01.questions = ['首课第一问', '', '']
  eWs.trials[0].sql = 'SELECT 2026'
  await app.inject({ method: 'PUT', url: '/api/classes/E', payload: { revision: 0, workspace: eWs } })
  await app.close()

  const db = new DatabaseSync(file)
  try {
    db.exec('DROP TABLE e02_receipts;')
    db.prepare('UPDATE workspaces SET payload=? WHERE group_id=?').run(
      JSON.stringify({ ...eWs, e02: undefined }), 'E',
    )
  } finally {
    db.close()
  }

  app = await makeApp(file)
  const upgraded = (await app.inject({ method: 'GET', url: '/api/classes/E' })).json()
  assert.equal(upgraded.workspace.hero, 'tang')
  assert.equal(upgraded.workspace.scene, 'e01')
  assert.deepEqual(upgraded.workspace.e01.circledEvidenceIds, ['coop-qty'])
  assert.equal(upgraded.workspace.trials[0].sql, 'SELECT 2026')
  assert.equal(upgraded.workspace.e02.timelineStep, 0)
  assert.deepEqual(upgraded.e02Receipts, [])
})
