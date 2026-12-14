import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { makeApp } from '../server/app.ts'
import { GROUPS } from '../src/lesson/course.ts'
import {
  E01_ALL_EVIDENCE,
  E01_BEAT_SPEC,
  E01_ENV_CHECK_ITEMS,
  acceptsE01Line,
  createE01HandoffReceipt,
  evaluateE01Handoff,
  formatE01ReceiptText,
  isE01Blocked,
  isSensitiveE01Text,
  newE01Workspace,
  normalizeE01Workspace,
} from '../src/lesson/e01.ts'
import { blankTrial, newWorkspace, type ClassData, type Workspace } from '../src/lesson/state.ts'
import { cases } from '../src/lesson/course.ts'
import {
  ALL_EVIDENCE,
  ENV_CHECK_ITEMS,
  PROLOGUE_BEATS,
  createInitialE01State,
  evaluateE01Handoff as refEvaluate,
  formatReceiptText as refFormat,
} from '../work/antigravity/phase3/src/data/e01.ts'

test('E01 领域定义与原型数据、指纹和文本导出一致', () => {
  assert.equal(E01_BEAT_SPEC.length, PROLOGUE_BEATS.length)
  for (const [i, beat] of PROLOGUE_BEATS.entries()) {
    const spec = E01_BEAT_SPEC[i]!
    assert.equal(spec.id, beat.id)
    assert.equal(spec.isSelection, Boolean(beat.isSelection))
    assert.equal(spec.requiresHero, beat.requiresHero)
    for (const hero of [null, 'chen', 'tang'] as const) {
      assert.equal(spec.lineCount(hero), beat.getLines(hero).length)
    }
  }
  assert.deepEqual(
    E01_ALL_EVIDENCE.map(({ id, slip, label, value }) => ({ id, slip, label, value })),
    ALL_EVIDENCE.map(({ id, slip, label, value }) => ({ id, slip, label, value })),
  )
  assert.deepEqual(
    E01_ENV_CHECK_ITEMS.map(item => item.id),
    ENV_CHECK_ITEMS.map(item => item.id),
  )

  const ws = newE01Workspace()
  ws.circledEvidenceIds = ['wh-remark', 'coop-qty']
  ws.initialJudgment = 'reship'
  ws.currentJudgment = 'verify'
  ws.fact = '合作社 5 箱，仓库 3 箱'
  ws.assumption = '默认同一笔单'
  ws.missingField = '共同订单号'
  ws.questions = ['是否分车', '是否同名', '订单编号']
  ws.envChecks.sqlServer = { status: 'verified', note: '人工登记版本' }

  const refState = { ...createInitialE01State(), ...ws, receipts: [] }
  assert.equal(evaluateE01Handoff(ws, 'chen').fingerprint, refEvaluate(refState, 'chen').fingerprint)
  const { receipt } = createE01HandoffReceipt('H', 'tang', ws, [])
  assert.equal(formatE01ReceiptText(receipt), refFormat(receipt))
})

test('A–H 八班独立保存 E01 幕次、台词、圈选、草稿、环境核对和交接记录并支持重启恢复', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'xinghuo-e01-'))
  const file = join(dir, 'classes.sqlite')
  let app = await makeApp(file)
  t.after(async () => {
    await app.close()
    rmSync(dir, { recursive: true, force: true })
  })

  const get = async (id: string): Promise<ClassData> =>
    (await app.inject({ url: '/api/classes/' + id })).json()
  const put = (id: string, revision: number, workspace: Workspace, e01Handoff?: boolean) =>
    app.inject({ method: 'PUT', url: '/api/classes/' + id, payload: { revision, workspace, e01Handoff } })

  // A 班选陈一航、圈选与草稿、交接 #1
  const a = newWorkspace()
  a.hero = 'chen'
  a.scene = 'e01'
  a.e01.stage = 'desktop'
  a.e01.prologueBeatIndex = 5
  a.e01.prologueCompleted = true
  a.e01.physicalSlipReceived = true
  a.e01.attachmentOpened = true
  a.e01.circledEvidenceIds = ['coop-qty', 'coop-no-id']
  a.e01.fact = 'A班已知事实'
  a.e01.questions = ['问1', '问2', '问3']
  a.e01.envChecks.ssms = { status: 'unavailable', note: '待机房确认' }
  assert.equal((await put('A', 0, a, true)).statusCode, 200)
  // 重复指纹不可重复交接
  assert.equal((await put('A', 1, a, true)).statusCode, 422)

  // H 班停留在序章第 3 幕唐悦视角第 2 句，不落到 A 班
  const h = newWorkspace()
  h.hero = 'tang'
  h.scene = 'e01'
  h.e01.stage = 'prologue'
  h.e01.prologueBeatIndex = 2
  h.e01.line = 2
  assert.equal((await put('H', 0, h)).statusCode, 200)

  // E 班提交完整交接，验证编号从 #1 起算
  const e = newWorkspace()
  e.hero = 'tang'
  e.scene = 'e01'
  e.e01.stage = 'desktop'
  e.e01.attachmentOpened = true
  e.e01.currentJudgment = 'verify'
  e.e01.fact = 'E班事实'
  e.e01.assumption = 'E班假设'
  e.e01.missingField = 'E班缺字段'
  e.e01.questions = ['E1', 'E2', 'E3']
  assert.equal((await put('E', 0, e, true)).statusCode, 200)

  // 重置 E09 题目不影响 E01
  a.trials[0] = blankTrial(cases[0])
  assert.equal((await put('A', 1, a)).statusCode, 200)

  await app.close()
  app = await makeApp(file)

  const aRestored = await get('A')
  const hRestored = await get('H')
  const eRestored = await get('E')
  const bRestored = await get('B')

  assert.equal(aRestored.workspace.hero, 'chen')
  assert.deepEqual(aRestored.workspace.e01.circledEvidenceIds, ['coop-qty', 'coop-no-id'])
  assert.equal(aRestored.workspace.e01.fact, 'A班已知事实')
  assert.equal(aRestored.workspace.e01.envChecks.ssms.status, 'unavailable')
  assert.equal(aRestored.e01Receipts.length, 1)
  assert.equal(aRestored.e01Receipts[0]!.classId, 'A')
  assert.equal(aRestored.e01Receipts[0]!.id, 1)

  assert.equal(hRestored.workspace.hero, 'tang')
  assert.equal(hRestored.workspace.e01.stage, 'prologue')
  assert.equal(hRestored.workspace.e01.prologueBeatIndex, 2)
  assert.equal(hRestored.workspace.e01.line, 2)
  assert.equal(hRestored.e01Receipts.length, 0)

  assert.equal(eRestored.e01Receipts.length, 1)
  assert.equal(eRestored.e01Receipts[0]!.classId, 'E')
  assert.equal(eRestored.e01Receipts[0]!.id, 1)
  assert.equal(eRestored.e01Receipts[0]!.status, 'complete')

  assert.equal(bRestored.workspace.hero, null)
  assert.equal(bRestored.workspace.scene, 'e01')
  assert.deepEqual(bRestored.workspace.e01, newE01Workspace())

  for (const id of GROUPS) {
    const data = await get(id)
    assert.ok(data.workspace.e01.version)
  }
})

test('疑似凭据拦截与台词/幕次归一化生效，且必须在本课有主角才可交接', async t => {
  for (const sample of ['PWD=123', 'password:abc', 'sa:123', 'sk-12345678', '口令：test', '密码=1234']) {
    assert.ok(isSensitiveE01Text(sample), sample)
  }
  const app = await makeApp(':memory:')
  t.after(() => app.close())

  const ws = newWorkspace()
  ws.scene = 'e01'
  ws.hero = 'chen'
  ws.e01.fact = '安全内容'
  assert.equal((await app.inject({ method: 'PUT', url: '/api/classes/C', payload: { revision: 0, workspace: ws } })).statusCode, 200)

  const unsafe = structuredClone(ws)
  unsafe.e01.envChecks.connection.note = 'PWD=secret'
  assert.ok(isE01Blocked(unsafe.e01))
  assert.equal((await app.inject({ method: 'PUT', url: '/api/classes/C', payload: { revision: 1, workspace: unsafe } })).statusCode, 400)

  const unsafeChinese = structuredClone(ws)
  unsafeChinese.e01.questions[0] = '密码：123'
  assert.ok(isE01Blocked(unsafeChinese.e01))
  assert.equal((await app.inject({ method: 'PUT', url: '/api/classes/C', payload: { revision: 1, workspace: unsafeChinese } })).statusCode, 400)

  // 未被污染的存档仍完好
  const restored: ClassData = (await app.inject({ url: '/api/classes/C' })).json()
  assert.equal(restored.workspace.e01.fact, '安全内容')
  assert.equal(restored.workspace.e01.envChecks.connection.note, '')

  // 错课或无主角不允许 E01 交接
  const noHero = newWorkspace()
  noHero.scene = 'e01'
  assert.equal((await app.inject({ method: 'PUT', url: '/api/classes/D', payload: { revision: 0, workspace: noHero, e01Handoff: true } })).statusCode, 422)
  const wrongScene = newWorkspace()
  wrongScene.hero = 'chen'
  wrongScene.scene = 'lab'
  assert.equal((await app.inject({ method: 'PUT', url: '/api/classes/D', payload: { revision: 0, workspace: wrongScene, e01Handoff: true } })).statusCode, 422)

  // 归一化边界
  assert.equal(acceptsE01Line({ stage: 'prologue', prologueBeatIndex: 2 }, 'chen', 2), true)
  assert.equal(acceptsE01Line({ stage: 'prologue', prologueBeatIndex: 2 }, 'chen', 3), false)
  assert.equal(acceptsE01Line({ stage: 'prologue', prologueBeatIndex: 2 }, 'tang', 3), true)
  const badLine = { ...newE01Workspace(), stage: 'office' as const, prologueBeatIndex: 4, line: 3 }
  assert.deepEqual(normalizeE01Workspace(badLine, null), { ...badLine, stage: 'prologue', prologueBeatIndex: 1, line: 0 })
  assert.equal(normalizeE01Workspace(badLine, 'chen').line, 0)
})

test('旧版 0.2.0 与 0.1.0 合成存档升级保留原主角、SQL 与历史，并仅初始化首课', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'xinghuo-upgrade-e01-'))
  const file = join(dir, 'legacy.sqlite')
  let app = await makeApp(file)
  t.after(async () => {
    await app.close()
    rmSync(dir, { recursive: true, force: true })
  })

  const a = newWorkspace()
  a.hero = 'tang'
  a.scene = 'lab'
  a.step = 1
  a.trials[1].sql = 'UPDATE Product SET Stock = 0 WHERE ProductID = \'P1\';'
  a.trials[1].revision = 2
  a.notes = '合成旧版保留说明'
  a.workshop.price.sql = 'SELECT ProductID, Price FROM Product WHERE ProductID = \'P1\';'
  assert.equal((await app.inject({
    method: 'PUT',
    url: '/api/classes/A',
    payload: { revision: 0, workspace: a, decision: { scope: 'hold', file: null } },
  })).statusCode, 200)

  const b = newWorkspace()
  b.hero = 'chen'
  b.scene = 'office'
  assert.equal((await app.inject({
    method: 'PUT',
    url: '/api/classes/B',
    payload: { revision: 0, workspace: b },
  })).statusCode, 200)
  await app.close()

  // 合成旧 0.2.0（缺少 e01 与 e01_receipts 表）和旧 0.1.0（缺少 workshop 与 e01）库结构
  const db = new DatabaseSync(file)
  try {
    db.exec('DROP TABLE e01_receipts;')
    const legacy02 = { ...a, e01: undefined }
    const legacy01 = { ...b, workshop: undefined, e01: undefined }
    db.prepare('UPDATE workspaces SET payload=? WHERE group_id=?').run(JSON.stringify(legacy02), 'A')
    db.prepare('UPDATE workspaces SET payload=? WHERE group_id=?').run(JSON.stringify(legacy01), 'B')
  } finally {
    db.close()
  }

  app = await makeApp(file)
  const restoredA: ClassData = (await app.inject({ url: '/api/classes/A' })).json()
  assert.equal(restoredA.workspace.hero, 'tang')
  assert.equal(restoredA.workspace.scene, 'lab')
  assert.equal(restoredA.workspace.step, 1)
  assert.equal(restoredA.workspace.trials[1]!.sql, a.trials[1]!.sql)
  assert.equal(restoredA.workspace.notes, '合成旧版保留说明')
  assert.equal(restoredA.workspace.workshop.price.sql, a.workshop.price.sql)
  assert.equal(restoredA.receipts.length, 1)
  assert.deepEqual(restoredA.workspace.e01, newE01Workspace())
  assert.deepEqual(restoredA.e01Receipts, [])

  const restoredB: ClassData = (await app.inject({ url: '/api/classes/B' })).json()
  assert.equal(restoredB.workspace.hero, 'chen')
  assert.equal(restoredB.workspace.scene, 'office')
  assert.deepEqual(restoredB.workspace.e01, newE01Workspace())
})
