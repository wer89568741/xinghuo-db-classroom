import { z } from 'zod'

export const workshopIds = ['price', 'monthly'] as const
export type WorkshopId = (typeof workshopIds)[number]
export const PACKAGE_VERSION = '0.3.0'
export const MONTH = '2026-10'
export const workshopInfo = {
  price: {
    number: '12', ticket: '05', title: '全场一元，老板知道吗', file: 'prices.sql',
    version: 'db-e12.1', heading: '表的数据操作', k: 'K173 · K079',
    initial: 'UPDATE Product\nSET Price = 1;',
    predictions: ['只改一款', '三款都改', '没有修改'],
  },
  monthly: {
    number: '17', ticket: '06', title: '消失的第三家合作社', file: 'october.sql',
    version: 'db-e17.1', heading: '实验五 · 高级查询', k: 'K175',
    initial: `SELECT c.ID, SUM(o.Amount) AS Total
FROM Coop c
LEFT JOIN MonthOrders o
  ON c.ID = o.CoopID
WHERE o.Status = '已支付'
GROUP BY c.ID;`,
    predictions: ['会出现 C 社', '会漏掉 C 社', '语句会报错'],
  },
} as const

// Use the same statement kind for the prediction prompt and the execution mode.
export function stripNotes(sql: string) {
  return sql.replace(/--[^\n]*|\/\*[\s\S]*?\*\//g, ' ').trim()
}
export function workVerb(sql: string) {
  return /^([a-z]+)\b/i.exec(stripNotes(sql))?.[1].toUpperCase()
}
export function workPredictions(lesson: WorkshopId, sql: string): readonly string[] {
  const verb = workVerb(sql)
  return lesson === 'price' && (verb === 'SELECT' || verb === 'WITH')
    ? ['只查一款', '查到三款', '其他结果'] : workshopInfo[lesson].predictions
}

export const products = [
  { id: 'P1', name: '黔阳冰糖橙', price: 2 },
  { id: 'P2', name: '湘西猕猴桃', price: 3 },
  { id: 'P3', name: '炎陵黄桃', price: 4 },
] as const
export const prices = products.map(p => p.price)
export const coops = ['A', 'B', 'C'] as const
export type MonthOrder = {
  id: number; coop: (typeof coops)[number]; date: string; amount: number; status: '已支付' | '已取消'
}
export const orders = [
  { id: 1, coop: 'A', date: '2026-10-05', amount: 100, status: '已支付' },
  { id: 2, coop: 'B', date: '2026-10-12', amount: 200, status: '已支付' },
  { id: 3, coop: 'C', date: '2026-10-19', amount: 60, status: '已取消' },
] as const satisfies readonly MonthOrder[]
const integer = z.number().int().nonnegative().max(1e9)
const priceList = z.array(integer).length(3)
const sql = z.string().max(4096)
export const workshopResultSchema = z.strictObject({
  status: z.enum(['ok', 'error', 'unsupported', 'failed', 'timeout', 'canceled']),
  message: z.string().max(512),
  columns: z.array(z.string().max(80)).max(6),
  rows: z.array(z.array(z.string().max(100).nullable()).max(6)).max(12),
  clipped: z.boolean(),
  affected: integer.nullable(),
  before: priceList.nullable(), after: priceList.nullable(),
  crossCheck: z.enum(['pass', 'different', 'none']),
})
export type WorkshopResult = z.infer<typeof workshopResultSchema>
export const workRunSchema = z.strictObject({
  id: integer.min(1), version: z.string().max(24), lesson: z.enum(workshopIds),
  sql, revision: integer, prediction: z.string().max(24), result: workshopResultSchema,
})
export type WorkRun = z.infer<typeof workRunSchema>
const sheetSchema = z.strictObject({
  sql, start: integer, end: integer, revision: integer, serial: integer,
  prediction: z.string().max(24), run: workRunSchema.nullable(),
  preserved: workRunSchema.nullable(),
  preview: workRunSchema.nullable().default(null),
  currentPrices: priceList,
  zero: z.array(z.enum(coops)).max(3),
  soldDenominator: z.string().max(2), allDenominator: z.string().max(2),
  explanation: z.string().max(240),
})
export type Sheet = z.infer<typeof sheetSchema>
export function blankSheet(key: WorkshopId): Sheet {
  return {
    sql: workshopInfo[key].initial, start: 0, end: 0, revision: 0, serial: 0,
    prediction: '', run: null, preserved: null, preview: null, currentPrices: [...prices],
    zero: [], soldDenominator: '', allDenominator: '', explanation: '',
  }
}
export const workshopSchema = z.strictObject({
  price: sheetSchema, monthly: sheetSchema,
  prerequisite: z.boolean(),
})
export function newWorkshop() {
  return { price: blankSheet('price'), monthly: blankSheet('monthly'), prerequisite: false }
}

function matchesLesson(run: WorkRun, lesson: WorkshopId) {
  return run.lesson === lesson && run.version === workshopInfo[lesson].version &&
    workPredictions(lesson, run.sql).includes(run.prediction)
}
export function activeRun(sheet: Sheet, key: WorkshopId): WorkRun | undefined {
  const run = sheet.run
  if (run && matchesLesson(run, key) && run.id === sheet.serial && run.prediction === sheet.prediction &&
      run.sql === sheet.sql && run.revision === sheet.revision) return run
}

export const reportRows = (result: WorkshopResult) => {
  if (result.status !== 'ok' || result.clipped || result.affected !== null ||
      result.rows.length === 0 || result.columns.length < 2) return
  const amounts = new Map<string, number>()
  for (const row of result.rows) {
    if (row.length !== result.columns.length) return
    const id = row[0]?.trim().replace(/\s*社$/, '')
    const value = row[1]
    if (!id || !coops.some(c => c === id) || amounts.has(id) ||
        value == null || !/^\d+(?:\.\d+)?$/.test(value.trim()) || !Number.isFinite(Number(value))) return
    amounts.set(id, Number(value))
  }
  const values = [...amounts.values()]
  const total = values.reduce((sum, x) => sum + x, 0)
  const paid = values.filter(x => x > 0).length
  return {
    amounts, total, count: values.length, paid,
    average: total / values.length, soldAverage: paid ? total / paid : null,
    zero: [...amounts].filter(([, amount]) => amount === 0).map(([c]) => c),
  }
}
export function completeReport(result: WorkshopResult, sample: readonly MonthOrder[] = orders) {
  const rows = reportRows(result)
  return !!rows && rows.count === coops.length && coops.every(id => rows.amounts.get(id) ===
    sample.filter(o => o.coop === id && o.status === '已支付').reduce((sum, o) => sum + o.amount, 0))
}
export function isMissingC(run?: WorkRun) {
  if (!run || !matchesLesson(run, 'monthly')) return false
  const rows = reportRows(run.result)
  return !!rows && rows.count === 2 && rows.amounts.get('A') === 100 && rows.amounts.get('B') === 200
}
export function isPriceMistake(run?: WorkRun | null) {
  if (!run || !matchesLesson(run, 'price') || workVerb(run.sql) !== 'UPDATE') return false
  const r = run.result
  return r.status === 'ok' && r.affected === 3 && r.before?.join() === prices.join() && r.after?.join() === '1,1,1'
}
export function isPricePreview(run?: WorkRun | null) {
  if (!run || !matchesLesson(run, 'price')) return false
  const verb = workVerb(run.sql)
  const r = run.result
  return (verb === 'SELECT' || verb === 'WITH') && r.status === 'ok' && r.affected === null && !r.clipped &&
    r.before?.join() === prices.join() && r.after?.join() === prices.join() &&
    r.rows.length === 1 && r.rows[0].length === r.columns.length &&
    r.rows[0][0] === products[0].id && /^\d+(?:\.\d+)?$/.test(r.rows[0][1]?.trim() ?? '') &&
    Number(r.rows[0][1]) === products[0].price
}
export function corrected(result: WorkshopResult) {
  return result.status === 'ok' && result.affected === 1 &&
    result.before?.join() === prices.join() && result.after?.join() === '1,3,4'
}
export function errorForDecision(sheet: Sheet, key: WorkshopId) {
  const r = activeRun(sheet, key)
  if (!r || r.result.status !== 'ok') return '请先运行当前语句并核对结果。'
  if (key === 'monthly') {
    if (!completeReport(r.result)) return '请核对签约名单、逐社金额和空值。'
    if (r.result.crossCheck !== 'pass') return '换一份订单后结果不符，请核对支付状态、订单笔数和签约社范围。'
    const rows = reportRows(r.result)!
    if (sheet.soldDenominator.trim() !== String(rows.paid) || sheet.allDenominator.trim() !== String(rows.count))
      return '请分别核对运营和县里要统计的合作社范围。'
    if (sheet.zero.join() !== rows.zero.join()) return '请按逐社成交额单独核对回访名单。'
  } else if (workVerb(r.sql) !== 'UPDATE' || !corrected(r.result) || sheet.currentPrices.join() !== '1,3,4') {
    return '请从起点只改 P1，并回查三款商品的价格。'
  } else if (!sheet.preview || !isPricePreview(sheet.preview) || sheet.preview.id + 1 !== r.id) {
    return '请复位，先只查出 P1 的编号和原价，下一次运行再改价。'
  }
  const prior = sheet.preserved
  if (prior && (prior.id >= r.id || !(key === 'monthly' ? isMissingC(prior) : isPriceMistake(prior))))
    return '请核对保留的对照是否来自本课此前的运行。'
  if (!sheet.explanation.trim()) return '请补上本班的简短说明。'
  return ''
}
export const workDecisionSchema = z.strictObject({ lesson: z.enum(workshopIds) })
export type WorkDecision = z.infer<typeof workDecisionSchema>
export type WorkReceipt = {
  id: number; when: string; lesson: WorkshopId; hero: 'chen' | 'tang' | null
  sheet: Sheet
}
export function workFailure(status: Exclude<WorkshopResult['status'], 'ok'>, message: string): WorkshopResult {
  return {
    status, message: message.slice(0, 512), columns: [], rows: [], clipped: false,
    affected: null, before: null, after: null, crossCheck: 'none',
  }
}
export const workStatus = { ok: '已执行', error: '执行出错', unsupported: '暂不支持', failed: '未完成', timeout: '已超时', canceled: '已取消' }

export function guidance(id: WorkshopId, run?: WorkRun): string[] {
  if (!run || !matchesLesson(run, id)) return [id === 'price' ? '现在还没运行。你准备改哪几行？' : '现在还没运行。C 社的取消单碰到筛选条件后，会留下来吗？']
  const r = run.result
  if (r.status !== 'ok') return ['这次没有可核对的结果。先看原始反馈，最先需要处理的是哪一处？']
  if (id === 'price') {
    if (r.affected === null) return ['选出的编号和计划改价的商品一致吗？', '对比查询条件与修改条件。', '先用相同条件查一次，数清目标行数。']
    if (corrected(r)) return ['另外两款的标价变了吗？', '结合影响行数和回查核实范围。', '在提交前，怎样向主管说明这一次只改了一行？']
    return ['原本要改几款，实际影响了几行？', 'UPDATE 的 WHERE 决定改动范围。', '先复位，再用商品编号筛选，确认只命中目标商品。']
  }
  if (isMissingC(run)) {
    const text = run.sql.replace(/'(?:''|[^'])*'|"(?:""|[^"])*"|--[^\n]*|\/\*[\s\S]*?\*\//g,
      token => token === "'已支付'" ? token : ' ')
    const filter = /\bleft\s+(?:outer\s+)?join\b/i.test(text) && /\bwhere\b[^;]*\bstatus\s*=\s*'已支付'/i.test(text)
    return ['签约有三家，结果只有两家。C 社的取消单走到了哪一步？',
      filter ? '已经用了左连接。再看看 WHERE 对右表支付状态做了什么筛选。' : '比较签约名单和订单筛选后的集合，谁先消失了？',
      '先筛当月已支付订单，再对照所有签约社。没有匹配金额的社还留着吗？']
  }
  if (completeReport(r) && r.crossCheck === 'pass') return ['哪一家需要回访？只给一个平均数，县里能知道吗？',
    '看分母。成交社和全部签约社是两个集合。', '把两种均值各自对应的人群写清，再单列本期零成交的合作社。']
  if (r.rows.some(row => row[0] === 'C' && row[1] === null)) return ['C 社有这一行了。它的金额是零，还是空值？',
    'AVG 会如何处理 NULL？', '检查没有匹配订单时 SUM 的结果，想想应如何补零。']
  return ['逐社对照签约清单和本月单据，哪一行需要核实？', '核对月份、支付状态、分组和重复行。', '每个签约社只留一行。社号放第一列，成交额放第二列。']
}
