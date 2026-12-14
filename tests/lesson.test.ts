import assert from 'node:assert/strict'
import { test } from 'node:test'
import init from 'sql.js'
import { cases, sides, VERSION } from '../src/lesson/course.ts'
import { execute, incomplete } from '../src/lesson/engine.ts'
import { completedCases, currentRun, newWorkspace, verifiesSide, workspaceSchema, type Run } from '../src/lesson/state.ts'

const SQL = await init()
const expected = [
  [[-5, 4, null, 0], [5, 4, null, 0]],
  [[0, 4, null, 0], [0, 4, null, 0]],
  [[8, 4, null, 0], [8, 4, null, 0]],
  [[5, 5, 'C999', 1], [5, 4, null, 0]],
  [[5, 5, 'C1', 0], [5, 5, 'C1', 0]],
]
const ws = newWorkspace()
for (const [idx, sample] of cases.entries()) {
  for (const [n, side] of sides.entries()) {
    const result = execute(SQL, sample.kind, side, sample.sql)
    const run: Run = { version: VERSION, id: ++ws.serial, side, sample: sample.id, inputSql: sample.sql,
      revision: 0, guess: 'discuss', result }
    ws.trials[idx].runs[side] = run
    test(`${sample.id} / ${side} 真正执行后回查`, () => {
      assert.ok(result.actual)
      const { stock, orders, customer, orphanCount } = result.actual
      assert.deepEqual([stock, orders, customer, orphanCount], expected[idx][n])
      const rejected = n === 1 && [0, 3].includes(idx)
      assert.equal(result.status, rejected ? 'error' : 'ok')
      assert.equal(result.affected, rejected ? null : 1)
      if (rejected) assert.match(result.message, idx ? /FOREIGN KEY/ : /CHECK.*Stock_nonnegative/)
      assert.ok(verifiesSide(sample, ws.trials[idx], side))
    })
  }
}
test('有效对照必须同时有两份新鲜回查', () => {
  assert.deepEqual(completedCases(workspaceSchema.parse(ws)), [0, 1, 2, 3, 4])
  const draft = structuredClone(ws)
  draft.trials[0].sql += ' '
  assert.equal(currentRun(draft.trials[0], 'plain'), null)
  draft.trials[1].revision++
  draft.trials[2].runs.guarded!.result.actual = null
  draft.trials[3].runs.guarded!.result.message = 'UNIQUE constraint failed: Orders.OrderID'
  draft.trials[4].runs.plain!.result = incomplete('canceled', '已取消')
  assert.deepEqual(completedCases(draft), [])
})
test('实际改值和 SELECT 可用，其他错误与自定义操作不计入样本', () => {
  const sql = cases[0].sql.replace('-5', '33')
  const run = execute(SQL, 'stock', 'guarded', sql)
  assert.equal(run.actual?.stock, 33)
  const t = structuredClone(ws.trials[0])
  t.sql = t.runs.guarded!.inputSql = sql
  t.runs.guarded!.result = run
  assert.equal(verifiesSide(cases[0], t, 'guarded'), false)
  const next = execute(SQL, 'stock', 'guarded', 'SELECT Stock FROM Product')
  assert.deepEqual(next.rows, [['5']])
  const duplicate = execute(SQL, 'order', 'guarded', "INSERT INTO Orders VALUES(1,'C999')")
  assert.match(duplicate.message, /UNIQUE/)
  assert.equal(duplicate.actual?.orders, 4)
  const syntax = execute(SQL, 'stock', 'plain', 'UPDATE Product SET Stock = ;')
  assert.match(syntax.message, /syntax error/)
  assert.equal(syntax.actual?.stock, 5)
})
test('超出本课支持范围的操作不产生回查，空查询和预设结果不可冒充通过', () => {
  for (const sql of ['', 'UPDATE Product SET Stock = 0; SELECT 1', 'GO', 'CREATE TABLE X(a INT)']) {
    const result = execute(SQL, 'stock', 'plain', sql)
    assert.equal(result.status, 'unsupported')
    assert.equal(result.actual, null)
  }
  assert.equal(execute(SQL, 'order', 'guarded', 'SELECT 1 WHERE 0').rows.length, 0)
  assert.equal(execute(SQL, 'stock', 'guarded', 'SELECT * FROM receipts').status, 'error')
})

test('课堂查询显示上限、带注释的语句与 WITH 只读行为', () => {
  const many = execute(SQL, 'stock', 'plain',
    'WITH RECURSIVE n(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM n WHERE x<20) SELECT x,2,3,4,5,6,7 FROM n')
  assert.equal(many.rows.length, 8)
  assert.equal(many.columns.length, 6)
  assert.ok(many.clipped)
  assert.equal(many.actual?.stock, 5)
  const tagged = execute(SQL, 'order', 'guarded', "-- 示例\nSELECT 'C1;C2'; /* 一条查询 */")
  assert.deepEqual(tagged.rows, [['C1;C2']])
  const invalid = execute(SQL, 'order', 'guarded', 'WITH t AS (SELECT 1) UPDATE Product SET Stock=21')
  assert.equal(invalid.status, 'unsupported')
  assert.equal(invalid.actual, null)
  assert.equal(execute(SQL, 'stock', 'plain', 'x'.repeat(4097)).status, 'unsupported')
})
test('无回查、错误归因不符、不完整的客户表及相同运行编号都不能通过', () => {
  const copy = structuredClone(ws)
  copy.trials[0].runs.guarded!.result.message = 'FOREIGN KEY constraint failed'
  copy.trials[1].runs.plain!.result.readError = '读取失败'
  copy.trials[2].runs.guarded!.result.actual!.customers = ['C1']
  copy.trials[3].runs.plain!.result.actual!.customer = null
  copy.trials[4].runs.plain!.id = copy.trials[4].runs.guarded!.id
  assert.deepEqual(completedCases(copy), [])
  assert.deepEqual(completedCases(ws), [0, 1, 2, 3, 4])
})
