import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { makeApp } from '../server/app.ts'
import { cases, VERSION } from '../src/lesson/course.ts'
import { incomplete } from '../src/lesson/engine.ts'
import { newWorkspace, type ClassData, type Workspace, type Decision } from '../src/lesson/state.ts'
import { blankSheet, workFailure, workshopInfo, type WorkRun } from '../src/lesson/workshop.ts'

test('本机保存、重启、跨班隔离、并发修改和教师确认分离', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'xinghuo-'))
  const file = join(dir, 'trial.sqlite')
  let app = await makeApp(file)
  t.after(async () => {
    await app.close()
    for (const suffix of ['', '-wal', '-shm']) rmSync(file + suffix, { force: true })
    const { rmdirSync } = await import('node:fs')
    rmdirSync(dir)
  })
  const get = async (id: string): Promise<ClassData> =>
    (await app.inject({ url: '/api/classes/' + id })).json()
  const put = (id: string, revision: number, workspace: Workspace, decision?: Decision) =>
    app.inject({ method: 'PUT', url: '/api/classes/' + id, payload: { workspace, revision, decision } })
  const a = newWorkspace()
  a.hero = 'chen'
  a.trials[0].sql = 'SELECT Stock FROM Product'
  a.notes = '仓库要先补测'
  const b = newWorkspace()
  b.hero = 'tang'
  assert.equal((await put('A', 0, a)).statusCode, 200)
  assert.equal((await put('A', 0, b)).statusCode, 409)
  assert.equal((await put('B', 0, b)).statusCode, 200)
  assert.equal((await get('A')).receipts.length, 0)
  assert.equal((await put('A', 1, a, { scope: 'demo', file: null })).statusCode, 422)
  assert.equal((await put('A', 1, a, { scope: 'hold', file: null })).statusCode, 200)
  a.trials = newWorkspace().trials
  a.notes = ''
  assert.equal((await put('A', 2, a)).statusCode, 200)
  await app.close()
  app = await makeApp(file)
  const restored = await get('A')
  assert.deepEqual(restored.workspace, a)
  assert.equal(restored.receipts.length, 1)
  assert.deepEqual(restored.receipts[0].pending, [0, 1, 2, 3, 4])
  assert.equal(restored.receipts[0].notes, '仓库要先补测')
  assert.deepEqual((await get('B')).workspace, b)
  assert.deepEqual((await get('B')).receipts, [])
  assert.equal((await put('A', 3, { ...a, trials: [] })).statusCode, 400)
  assert.equal((await put('Z', 0, a)).statusCode, 404)
  assert.equal((await app.inject({ url: '/api/classes/A', headers: { origin: 'http://unrelated.invalid' } })).statusCode, 403)
})

test('执行流水独立保存、逐页回查，陈旧提交不增加记录', async t => {
  const app = await makeApp(':memory:')
  t.after(() => app.close())
  const workspace = newWorkspace()
  workspace.hero = 'tang'
  for (let i = 0; i < 3; i++) {
    const attempts = Array.from({ length: 8 }, () => ({
      version: VERSION, id: ++workspace.serial, inputSql: cases[0].sql, revision: 0, sample: 'negative',
      side: 'plain', guess: 'accept', result: incomplete('canceled', '已取消'),
    }))
    const put = () => app.inject({ url: '/api/classes/B', method: 'PUT', payload: { revision: i, workspace, attempts } })
    assert.equal((await put()).statusCode, 200)
    assert.equal((await put()).statusCode, 409)
  }
  const list = async (path: string) => (await app.inject({ url: '/api/classes/' + path })).json()
  const page = await list('B/attempts')
  assert.equal(page.runs.length, 20)
  assert.equal(page.runs[0].id, 24)
  assert.ok(page.more)
  const next = await list('B/attempts?before=5')
  assert.deepEqual(next.runs.map((r: { id: number }) => r.id), [4, 3, 2, 1])
  assert.equal(next.more, false)
  assert.deepEqual((await list('A/attempts')).runs, [])
  assert.deepEqual((await list('B')).receipts, [])
})

test('本机开发代理可写，生产课包只接受本机同源存档', async t => {
  for (const dev of [true, false]) {
    const app = await makeApp(':memory:', undefined, dev)
    t.after(() => app.close())
    const res = await app.inject({ url: '/api/classes/A', method: 'PUT',
      headers: { origin: 'http://127.0.0.1:5173', host: '127.0.0.1:5174' },
      payload: { revision: 0, workspace: newWorkspace() } })
    assert.equal(res.statusCode, dev ? 200 : 403)
  }
})

test('读取第一阶段现场不会换库或覆盖原有工单，新增课次从各自起点开始', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'class-upgrade-'))
  const file = join(dir, 'synthetic.sqlite')
  let app = await makeApp(file)
  t.after(async () => {
    await app.close()
    rmSync(dir, { recursive: true, force: true })
  })
  const workspace = newWorkspace()
  workspace.hero = 'tang'
  workspace.scene = 'report'
  workspace.notes = '另验合成样本'
  const url = '/api/classes/A'
  const result = await app.inject({ method: 'PUT', url,
    payload: { revision: 0, workspace, decision: { scope:'hold',file:null } } })
  assert.equal(result.statusCode, 200)
  await app.close()
  // Use a synthetic 0.1 payload with no new lesson data. No real classroom file is read.
  const legacy = new DatabaseSync(file)
  try {
    legacy.prepare('UPDATE workspaces SET payload=?').run(JSON.stringify({ ...workspace, workshop:undefined }))
  } finally { legacy.close() }
  app = await makeApp(file)
  const data: ClassData = (await app.inject({url})).json()
  assert.equal(data.revision, 1)
  assert.equal(data.confirmed, data.receipts[0].id)
  assert.deepEqual(data.workspace, workspace)
  assert.deepEqual(data.records, [])
  data.workspace.scene = 'monthly'
  data.workspace.workshop.monthly.explanation = '未提交的说明'
  assert.equal((await app.inject({ method:'PUT', url,
    payload:{revision:1,workspace:data.workspace} })).statusCode, 200)
  const restored: ClassData = (await app.inject({url})).json()
  assert.deepEqual(restored.receipts, data.receipts)
  assert.deepEqual(restored.records, [])
  assert.deepEqual(restored.workspace, data.workspace)
})

test('同号流水按课、班级隔离，复位保留历史，确认拒绝无回查、错课或混合提交', async t => {
  const app = await makeApp(':memory:')
  t.after(() => app.close())
  const url = '/api/classes/A'
  const workspace = newWorkspace()
  workspace.scene = 'monthly'
  const attempts: WorkRun[] = (['monthly','price'] as const).map(lesson => {
    const s = workspace.workshop[lesson]
    const info = workshopInfo[lesson]
    s.prediction = info.predictions[0]
    s.serial = 1
    return s.run = { lesson, version:info.version, sql:s.sql, id:1, revision:0,
      prediction:s.prediction, result:workFailure('canceled','课堂中断') }
  })
  const put = (revision: number, extra: object) => app.inject({url,method:'PUT',payload:{revision,workspace,...extra}})
  assert.equal((await put(0, {attempts})).statusCode, 200)
  assert.equal((await put(1, {workshop:{lesson:'monthly'}})).statusCode, 422)
  assert.equal((await put(1, {workshop:{lesson:'price'}})).statusCode, 422)
  assert.equal((await put(1, {workshop:{lesson:'monthly'},decision:{scope:'hold',file:null}})).statusCode, 400)
  assert.equal((await put(1, {attempts:[{...attempts[0],version:'other'}]})).statusCode, 400)
  workspace.workshop.price = { ...blankSheet('price'), serial: 1 }
  assert.equal((await put(1, {})).statusCode, 200)
  const log = async (group: string, query = '') =>
    (await app.inject({ url: '/api/classes/' + group + '/attempts' + query })).json().runs
  assert.deepEqual(await log('A'), [])
  for (const row of attempts) {
    const q = '?lesson=' + row.lesson
    assert.deepEqual(await log('A', q), [row])
    assert.deepEqual(await log('A', q + '&before=1'), [])
    assert.deepEqual(await log('B', q), [])
  }
  assert.deepEqual((await app.inject({url})).json().records, [])
  assert.equal((await app.inject({url:url+'/attempts?lesson=assignment'})).statusCode,400)
})
