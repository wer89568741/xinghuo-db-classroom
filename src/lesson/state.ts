import { z } from 'zod'
import { cases, intro, sides, VERSION, type Case, type Side } from './course.ts'
import { e01WorkspaceSchema, newE01Workspace, type E01HandoffReceipt } from './e01.ts'
import { e02WorkspaceSchema, newE02Workspace, type E02HandoffReceipt } from './e02.ts'
import { newWorkshop, workshopSchema, type WorkReceipt } from './workshop.ts'

const number = z.number().int().nonnegative().max(1e9)
const sql = z.string().max(4096)
const note = z.string().max(200)
const guess = z.enum(['accept', 'reject', 'discuss'])
const observation = z.strictObject({
  stock: z.number().finite().nullable(),
  orders: number, customer: z.string().max(100).nullable(), orphanCount: number,
  customers: z.array(z.string().max(100)).max(8),
})
export type Observation = z.infer<typeof observation>

export const resultSchema = z.strictObject({
  status: z.enum(['ok', 'error', 'unsupported', 'failed', 'canceled', 'timeout']),
  message: z.string().max(512),
  affected: number.nullable(),
  actual: observation.nullable(),
  readError: z.string().max(512),
  columns: z.array(z.string().max(100)).max(6),
  rows: z.array(z.array(z.string().max(100)).max(6)).max(8),
  clipped: z.boolean(),
})
export type Result = z.infer<typeof resultSchema>
export const runSchema = z.strictObject({
  version: z.literal(VERSION),
  id: number.min(1), side: z.enum(sides), sample: z.enum(cases.map(item => item.id)),
  inputSql: sql, revision: number, guess, result: resultSchema,
})
export type Run = z.infer<typeof runSchema>
export type Guess = z.infer<typeof guess>
const trial = z.strictObject({
  sql, revision: number, start: number, end: number, focusSide: z.enum(sides),
  predictions: z.strictObject({ plain: guess.nullable(), guarded: guess.nullable() }),
  runs: z.strictObject({ plain: runSchema.nullable(), guarded: runSchema.nullable() }),
})
export type Trial = z.infer<typeof trial>
const proposal = z.strictObject({
  scope: z.enum(['hold', 'demo', 'sample']).nullable(),
  attachment: z.strictObject({
    sample: z.string().max(40), environment: z.string().max(60), verification: z.string().max(150),
  }).nullable(),
})
export function emptyProposal(): z.infer<typeof proposal> {
  return { scope: null, attachment: null }
}
export const workspaceSchema = z.strictObject({
  version: z.literal(VERSION),
  hero: z.enum(['chen', 'tang']).nullable(),
  scene: z.enum(['e01', 'e02', 'office', 'lab', 'report', 'assignment', 'price', 'monthly']),
  e01: e01WorkspaceSchema.default(newE01Workspace),
  e02: e02WorkspaceSchema.default(newE02Workspace),
  workshop: workshopSchema.default(newWorkshop),
  line: number.max(intro.length),
  step: number.max(cases.length - 1),
  serial: number,
  trials: z.array(trial).length(cases.length),
  briefDone: z.boolean(),
  notes: note, proposal: proposal.default(emptyProposal),
})
export type Workspace = z.infer<typeof workspaceSchema>
export type Scene = Workspace['scene']
export function blankTrial(item: Case): Trial {
  const pos = item.sql.indexOf(item.input)
  return {
    sql: item.sql, revision: 0, start: pos, end: pos + item.input.length,
    focusSide: 'plain', predictions: { plain: null, guarded: null },
    runs: { plain: null, guarded: null },
  }
}
export function newWorkspace(): Workspace {
  return {
    version: VERSION, hero: null, scene: 'e01', e01: newE01Workspace(), e02: newE02Workspace(), line: 0, step: 0,
    serial: 0, trials: cases.map(blankTrial), briefDone: false, notes: '', proposal: emptyProposal(),
    workshop: newWorkshop(),
  }
}
export function currentRun(t: Trial, side: Side): Run | null {
  const run = t.runs[side]
  return run && run.side === side && run.revision === t.revision && run.inputSql === t.sql ? run : null
}

export const fileCheck = z.strictObject({
  sample: z.string().trim().min(1).max(40),
  environment: z.string().trim().min(1).max(60),
  verification: z.string().trim().min(1).max(150),
})
export const decisionSchema = z.strictObject({
  scope: z.enum(['hold', 'demo', 'sample']),
  file: fileCheck.nullable(),
})
export type Decision = z.infer<typeof decisionSchema>
export type Receipt = Decision & {
  id: number
  when: string
  hero: Workspace['hero']
  completed: number[]
  pending: number[]
  notes: string
  runs: Run[]
}
export type ClassData = {
  workspace: Workspace; revision: number; receipts: Receipt[]; confirmed?: number
  records: WorkReceipt[]; e01Receipts: E01HandoffReceipt[]; e02Receipts: E02HandoffReceipt[]
}

// The ten checks are for the identified E09 samples. A successful unrelated write
// or a different constraint failure is evidence for discussion, never a pass.
export function sampleMatches(item: Case, text: string) {
  const simplified = (s: string) => s.replace(/--[^\r\n]*|\/\*[\s\S]*?\*\//g, ' ')
    .replace(/'[^']*'|[^']+/g, m => m.startsWith("'") ? m : m.replace(/\s/g, '').toLowerCase())
    .replace(/;$/, '')
  return simplified(item.sql) === simplified(text)
}

export function verifiesSide(item: Case, t: Trial, side: Side) {
  const run = currentRun(t, side)
  if (!run || run.sample !== item.id || run.version !== VERSION || !sampleMatches(item, t.sql)) return false
  const { actual, affected, status, message, readError } = run.result
  if (!actual || readError || actual.customers.join(',') !== 'C1,C2') return false
  const guarded = side === 'guarded'
  const rejected = guarded && (item.id === 'negative' || item.id === 'unknown')
  if (rejected) {
    const error = item.id === 'negative' ? 'CHECK constraint failed: Stock_nonnegative' : 'FOREIGN KEY constraint failed'
    if (status !== 'error' || message !== error || affected !== null) return false
  } else if (status !== 'ok' || affected !== 1) return false

  if (item.kind === 'stock') {
    return actual.stock === (rejected ? 5 : Number(item.input)) && actual.orders === 4 &&
      actual.customer === null && actual.orphanCount === 0
  }
  return actual.stock === 5 && actual.orders === (rejected ? 4 : 5) &&
    actual.customer === (rejected ? null : item.input) &&
    actual.orphanCount === (item.id === 'unknown' && !guarded ? 1 : 0)
}

export function completedCases(ws: Workspace) {
  return cases.flatMap((item, i) => {
    const t = ws.trials[i]
    return sides.every(s => verifiesSide(item, t, s)) && t.runs.plain!.id !== t.runs.guarded!.id ? [i] : []
  })
}
export function collectRuns(ws: Workspace): Run[] {
  return ws.trials.flatMap(t => sides.map(s => currentRun(t, s)).filter((r): r is Run => !!r))
}
export function decisionError(ws: Workspace, d: Decision): string {
  if (!ws.hero) return '请先确认本班主角。'
  if (d.scope !== 'hold' && completedCases(ws).length !== cases.length) return '五组标准对照还没有全部核实。'
  if (d.scope === 'sample' && !d.file) return '请另附合成文件的实际导入和回查依据。'
  return ''
}
export const scopeLabels = { hold: '暂缓开放', demo: '仅限演示', sample: '仅开放已核样本范围' }
export function nextBrief(receipt?: Receipt) {
  if (!receipt) return { who: 'lu', text: '给你一台空电脑，从需求开始。换个人也能照着说明跑起来吗？' } as const
  if (receipt.scope === 'hold') return { who: 'su', text: '上次决定暂缓开放。今天从空库重建，按清单核对证据。' } as const
  if (receipt.file) return { who: 'zhou', text: '老师已核过外部样本的复测记录。今天换一份空库，看看同伴能不能独立复跑。' } as const
  return { who: 'su', text: '数据库的两关过了，仓库文件还要补测。今天换台空电脑，自己建表再验证一次。' } as const
}
