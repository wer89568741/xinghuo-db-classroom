import assert from 'node:assert/strict'
import { test } from 'node:test'
import init from 'sql.js'
import { runWorkshop } from '../src/lesson/work-engine.ts'
import {
  activeRun, blankSheet, completeReport, corrected, errorForDecision, guidance, isMissingC,
  isPriceMistake, isPricePreview, prices, reportRows, workFailure, workPredictions, workRunSchema,
  workshopInfo, workshopResultSchema, type Sheet, type WorkshopId, type WorkRun,
} from '../src/lesson/workshop.ts'

const SQL = await init()
const earlyReport = workshopInfo.monthly.initial
const allPrices = workshopInfo.price.initial
const filter = " WHERE ProductID='P1'"
const inspect = 'SELECT ProductID, Price, ProductName FROM Product'
const target = allPrices.replace(';', filter)

function execute(lesson: WorkshopId, sql: string, start: number[] = prices) {
  const result = runWorkshop(SQL, { lesson, sql, prices: start })
  return workshopResultSchema.parse(result)
}
function run(lesson: WorkshopId, id: number, sql: string): WorkRun {
  return workRunSchema.parse({
    id, lesson, sql, revision: id - 1, version: workshopInfo[lesson].version,
    prediction: workPredictions(lesson, sql)[0], result: execute(lesson, sql),
  })
}
function sheetFor(item: WorkRun): Sheet {
  return {
    ...blankSheet(item.lesson), run: item, sql: item.sql, prediction: item.prediction, serial: item.id,
    revision: item.revision, currentPrices: item.result.after ?? [...prices], explanation: '合成测试说明',
  }
}

test('E12 误改回查三款，重跑从当前价格继续，不改标准副本和首次证据', () => {
  const first = run('price', 1, allPrices)
  assert.ok(isPriceMistake(first))
  assert.deepEqual(first.result.before, [2, 3, 4])
  assert.deepEqual(first.result.after, [1, 1, 1])
  const again = execute('price', allPrices, first.result.after)
  assert.deepEqual(again.before, [1, 1, 1])
  assert.ok(!isPriceMistake({ ...first, id: 2, result: again }))
  assert.ok(!corrected(execute('price', target, first.result.after)))
  assert.deepEqual(blankSheet('price').currentPrices, [2, 3, 4])
  assert.ok(isPriceMistake(first))
  assert.ok(!isPriceMistake({ ...first, version: 'older' }))
})

test('E12 可从起点先查后改，归档区分复位前误改、单品预查与实际改价', () => {
  const s = sheetFor(run('price', 3, target))
  assert.equal(s.run?.result.affected, 1)
  assert.deepEqual(s.currentPrices, [1, 3, 4])
  assert.match(errorForDecision(s, 'price'), /先只查/)
  s.preview = run('price', 2, inspect + filter)
  assert.ok(isPricePreview(s.preview))
  assert.equal(errorForDecision(s, 'price'), '')
  s.preserved = run('price', 1, allPrices)
  assert.equal(errorForDecision(s, 'price'), '')
  s.preserved.id = s.serial
  assert.ok(errorForDecision(s, 'price'))
  s.preserved = null
  s.preview.id--
  assert.ok(errorForDecision(s, 'price'))
  s.preview.id++
  s.currentPrices = [1, 1, 1]
  assert.ok(errorForDecision(s, 'price'))
})

test('E12 查询使用独立预测，预查不能接受三行、其他商品、错误原价或截断结果', () => {
  assert.deepEqual(workPredictions('price', '-- 测试\n' + inspect), ['只查一款', '查到三款', '其他结果'])
  assert.deepEqual(workPredictions('price', '/* SELECT */' + target), workshopInfo.price.predictions)
  for (const sql of [inspect, inspect + filter.replace('P1', 'P2'), "SELECT 'P1', '0x2'", inspect + ' WHERE 0']) {
    assert.ok(!isPricePreview(run('price', 1, sql)))
  }
  const valid = run('price', 1, 'WITH items AS (' + inspect + ') SELECT * FROM items' + filter)
  assert.ok(isPricePreview(valid))
  assert.ok(!isPricePreview({ ...valid, prediction: '只改一款' }))
  assert.ok(!isPricePreview({ ...valid, result: { ...valid.result, clipped: true } }))
  assert.ok(!isPricePreview({ ...valid, result: { ...valid.result, after: null } }))
})

test('E12 语法错误、越界、越权和部分写入失败都保留实际原价，异常起点不执行', () => {
  for (const sql of [
    'UPDATE Product SET Price = ;',
    'UPDATE Product SET Price = -1',
    "UPDATE Product SET ProductName='越界'",
    "UPDATE OR FAIL Product SET Price=CASE WHEN ProductID='P2' THEN -1 ELSE 1 END",
    'UPDATE OR ROLLBACK Product SET Price=1000000001',
  ]) {
    const result = execute('price', sql, [9, 6, 4])
    assert.equal(result.status, 'error')
    assert.ok(result.message)
    assert.deepEqual(result.before, [9, 6, 4])
    assert.deepEqual(result.after, result.before)
    assert.equal(result.affected, null)
  }
  for (const start of [[1, 2], [1.5, 3, 4], [-1, 3, 4]]) {
    assert.equal(execute('price', allPrices, start).status, 'failed')
  }
})

test('E17 跳课与提示按本轮实算取证，起始月报遗漏 C 社，注释不能伪造筛选条件', () => {
  assert.equal(guidance('monthly').length, 1)
  const initial = run('monthly', 1, earlyReport)
  assert.ok(isMissingC(initial))
  assert.deepEqual(initial.result.rows, [['A', '100'], ['B', '200']])
  assert.equal(reportRows(initial.result)?.average, 150)
  assert.match(guidance('monthly', initial)[1], /WHERE/)
  assert.equal(initial.result.crossCheck, 'none')
  assert.ok(errorForDecision(sheetFor(initial), 'monthly'))
  const comment = run('monthly', 2, "SELECT CoopID,Amount FROM MonthOrders WHERE Amount>=100 /* LEFT JOIN WHERE Status='已支付' */")
  assert.ok(isMissingC(comment))
  assert.doesNotMatch(guidance('monthly', comment)[1], /WHERE/)
  const nullCase = run('monthly', 3, earlyReport.replace('WHERE', 'AND'))
  assert.deepEqual(nullCase.result.rows[2], ['C', null])
  assert.match(guidance('monthly', nullCase)[1], /NULL/)
  assert.equal(reportRows(nullCase.result), undefined)
})

// Exercise expression and ordering changes on the projected starter statement.
function variant(aggregate: string) {
  return earlyReport.replace('WHERE', 'AND').replace('SUM(o.Amount)', aggregate).replace(';', ' ORDER BY c.ID DESC')
}

test('E17 接受等价聚合与不同排序，同时验证逐社金额、两种均值和回访名单', () => {
  for (const expression of ['TOTAL(o.Amount)', 'IFNULL(SUM(o.Amount), 0)']) {
    const item = run('monthly', 2, variant(expression))
    assert.equal(item.result.crossCheck, 'pass')
    const rows = reportRows(item.result)!
    assert.deepEqual([...rows.amounts], [['C', 0], ['B', 200], ['A', 100]])
    assert.deepEqual([rows.total, rows.paid, rows.count, rows.soldAverage, rows.average], [300, 2, 3, 150, 100])
    assert.deepEqual(rows.zero, ['C'])
    assert.doesNotMatch(guidance('monthly', item).join(''), /只有两家|WHERE/)
    const sheet = sheetFor(item)
    sheet.preserved = run('monthly', 1, earlyReport)
    sheet.soldDenominator = '2'
    sheet.allDenominator = '3'
    sheet.zero = ['C']
    assert.equal(errorForDecision(sheet, 'monthly'), '')
    for (const change of [
      { allDenominator: '2' }, { soldDenominator: '3' }, { soldDenominator: '02' },
      { explanation: '  ' }, { preserved: item }, { zero: [] }, { zero: ['B', 'C'] as const },
    ]) {
      assert.ok(errorForDecision({ ...sheet, ...change, zero: [...(change.zero ?? sheet.zero)] }, 'monthly'))
    }
  }
})

test('E17 重复金额去重、写死零成交社或只取一笔，主样本碰巧相同也不能归档', () => {
  for (const expression of [
    'TOTAL(DISTINCT o.Amount)', 'IFNULL(MAX(o.Amount), 0)', "CASE WHEN c.ID='C' THEN 0 ELSE TOTAL(o.Amount) END",
  ]) {
    const r = run('monthly', 2, variant(expression))
    assert.ok(completeReport(r.result))
    assert.equal(r.result.crossCheck, 'different')
    assert.match(errorForDecision(sheetFor(r), 'monthly'), /订单/)
  }
})

test('E17 未排除取消单、单一平均值、重复社、非数字、未知社号和空表均无合格明细', () => {
  for (const sql of [
    'SELECT CoopID,Amount FROM MonthOrders', 'SELECT AVG(Amount) FROM MonthOrders',
    "SELECT 'A', 100 UNION ALL SELECT 'A', 200 UNION ALL SELECT 'C', 0",
    "SELECT ID,'0元' FROM Coop", "SELECT 'D', 0", 'SELECT ID,0 FROM Coop WHERE 0',
  ]) {
    const r = execute('monthly', sql)
    assert.equal(r.status, 'ok')
    assert.equal(r.crossCheck, 'none')
    assert.ok(!completeReport(r))
  }
})

test('在同一页改稿、改预测、复跑或跨课版本不相符时，旧反馈失效', () => {
  const item = run('monthly', 2, earlyReport)
  const s = sheetFor(item)
  assert.equal(activeRun(s, 'monthly'), item)
  assert.equal(activeRun(s, 'price'), undefined)
  for (const changed of [
    { revision: 5 }, { serial: 4 }, { sql: s.sql + ' ' }, { prediction: '会漏掉 C 社' },
    { run: { ...item, version: 'older' } },
  ]) {
    assert.equal(activeRun({ ...s, ...changed }, 'monthly'), undefined)
  }
  for (const status of ['timeout', 'canceled', 'failed'] as const) {
    const failure = { ...item, result: workFailure(status, '没有结果') }
    assert.equal(guidance('monthly', failure).length, 1)
    assert.ok(!isMissingC(failure))
    assert.ok(errorForDecision(sheetFor(failure), 'monthly'))
  }
})

test('只接受单条语句，禁止查询写入和访问平台表，保留语句中的分号和尾注', () => {
  for (const lesson of ['price', 'monthly'] as const) {
    for (const sql of ['CREATE TABLE x(a)', 'GO', 'SELECT 1; SELECT 2', 'SELECT 1\0', 'SELECT ' + '1'.repeat(4090)]) {
      assert.equal(execute(lesson, sql).status, 'unsupported')
    }
    assert.equal(execute(lesson, 'SELECT * FROM work_receipts').status, 'error')
    assert.deepEqual(execute(lesson, "/* 课堂 */ SELECT 'A;B'; -- 尾注").rows, [['A;B']])
  }
  assert.equal(execute('monthly', 'UPDATE MonthOrders SET Amount=30').status, 'unsupported')
  assert.equal(execute('monthly', 'WITH x AS (SELECT 1) DELETE FROM Coop').status, 'unsupported')
  assert.equal(execute('price', 'WITH x AS (SELECT 1) UPDATE Product SET Price=5').status, 'unsupported')
  assert.equal(execute('price', allPrices + ' SELECT 1').status, 'unsupported')
})

test('E17 超出投屏行列或单元格上限时标记截取，截取结果不进入统计', () => {
  const many = execute('monthly', 'WITH RECURSIVE n(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM n WHERE x<20) SELECT x,2,3,4,5,6,7 FROM n')
  assert.equal(many.rows.length, 12)
  assert.equal(many.columns.length, 6)
  assert.ok(many.clipped)
  const wide = execute('monthly', "SELECT ID,printf('%0101d',0) FROM Coop")
  assert.equal(wide.rows[0][1]?.length, 100)
  assert.ok(wide.clipped)
  assert.equal(reportRows(wide), undefined)
})
