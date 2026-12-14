import { z } from 'zod'
import { GROUPS, people, type Hero } from './course.ts'

export const E01_MODULE_VERSION = 'e01-ag02.1'

export type E01Stage = 'prologue' | 'office' | 'desktop'
export type E01DesktopTab = 'ticket' | 'env'
export type E01JudgmentId = 'reship' | 'complete' | 'verify'
export type E01EnvStatus = 'pending' | 'verified' | 'unavailable'
export type E01EnvCheckId = 'sqlServer' | 'ssms' | 'instance' | 'connection'

export const E01_BEAT_SPEC = [
  { id: 'commute', isSelection: false, requiresHero: false, lineCount: () => 3 },
  { id: 'select', isSelection: true, requiresHero: false, lineCount: () => 1 },
  { id: 'perspective', isSelection: false, requiresHero: true, lineCount: (hero: Hero | null) => hero === 'tang' ? 4 : 3 },
  { id: 'glass-door', isSelection: false, requiresHero: true, lineCount: () => 2 },
  { id: 'reception', isSelection: false, requiresHero: true, lineCount: () => 5 },
  { id: 'handoff', isSelection: false, requiresHero: true, lineCount: () => 5 },
] as const

export const E01_ENV_CHECK_ITEMS: readonly { id: E01EnvCheckId; label: string }[] = [
  { id: 'sqlServer', label: 'SQL Server 数据库引擎' },
  { id: 'ssms', label: 'SSMS 客户端工具' },
  { id: 'instance', label: '目标实例与练习库范围' },
  { id: 'connection', label: '连接验证登记（人工核对）' },
]

export const E01_ENV_STATUS_LABELS: Record<E01EnvStatus, string> = {
  pending: '待验',
  verified: '已核对（人工登记）',
  unavailable: '暂不具备条件',
}

export const E01_JUDGMENT_TITLES: Record<E01JudgmentId, string> = {
  reship: '立即补发两箱',
  complete: '按“已发完”结单',
  verify: '暂缓处理，先核对',
}

export const E01_ALL_EVIDENCE: readonly { id: string; slip: 'coop' | 'warehouse'; label: string; value: string }[] = [
  { id: 'coop-date', slip: 'coop', label: '日期', value: '9 月 8 日' },
  { id: 'coop-org', slip: 'coop', label: '来源', value: '桥头合作社' },
  { id: 'coop-item', slip: 'coop', label: '商品', value: '黔阳冰糖橙' },
  { id: 'coop-qty', slip: 'coop', label: '数量', value: '5 箱' },
  { id: 'coop-person', slip: 'coop', label: '收货人', value: '陈老师' },
  { id: 'coop-no-id', slip: 'coop', label: '共同订单号', value: '（缺失）' },
  { id: 'wh-date', slip: 'warehouse', label: '日期', value: '9 月 8 日' },
  { id: 'wh-org', slip: 'warehouse', label: '来源', value: '桥头合作社' },
  { id: 'wh-item', slip: 'warehouse', label: '商品', value: '黔阳冰糖橙' },
  { id: 'wh-qty', slip: 'warehouse', label: '数量', value: '3 箱' },
  { id: 'wh-person', slip: 'warehouse', label: '收货人', value: '陈老师' },
  { id: 'wh-remark', slip: 'warehouse', label: '发货备注', value: '本车已发完' },
  { id: 'wh-no-id', slip: 'warehouse', label: '共同订单号', value: '（缺失）' },
]

const CREDENTIAL_PATTERN =
  /(?:password|passwd|pwd|secret|token|api[_-]?key|access[_-]?key|user\s*id|uid)\s*[:=]|(?:^|\s)sa\s*[:=/]|sk-[a-z0-9]{8,}/i
const CHINESE_CREDENTIAL_PATTERN = /(?:密码|口令|密钥|令牌)\s*[:：=]/u

export function isSensitiveE01Text(text: string): boolean {
  return CREDENTIAL_PATTERN.test(text) || CHINESE_CREDENTIAL_PATTERN.test(text)
}

const safeText = z.string().max(1000).refine(value => !isSensitiveE01Text(value))
const safeShort = z.string().max(120).refine(value => !isSensitiveE01Text(value))
const envEntrySchema = z.strictObject({
  status: z.enum(['pending', 'verified', 'unavailable']),
  note: safeText,
})
const judgmentSchema = z.enum(['reship', 'complete', 'verify']).nullable()
const nonNegInt = z.number().int().nonnegative().max(1e9)

const e01AnswersShape = {
  initialJudgment: judgmentSchema,
  currentJudgment: judgmentSchema,
  fact: safeText,
  assumption: safeText,
  missingField: safeText,
  recheckNote: safeText,
  questions: z.tuple([safeText, safeText, safeText]),
  circledEvidenceIds: z.array(safeShort).max(20),
  envChecks: z.strictObject({
    sqlServer: envEntrySchema,
    ssms: envEntrySchema,
    instance: envEntrySchema,
    connection: envEntrySchema,
  }),
}

export const e01WorkspaceSchema = z.strictObject({
  ...e01AnswersShape,
  version: z.literal(E01_MODULE_VERSION),
  stage: z.enum(['prologue', 'office', 'desktop']),
  prologueBeatIndex: z.number().int().min(0).max(E01_BEAT_SPEC.length - 1),
  line: nonNegInt.catch(0),
  prologueCompleted: z.boolean(),
  skippedPrologue: z.boolean(),
  physicalSlipReceived: z.boolean(),
  attachmentOpened: z.boolean(),
  tutorialSeen: z.boolean(),
  desktopTab: z.enum(['ticket', 'env']),
  desktopEntryCount: nonNegInt,
  sceneGeneration: nonNegInt,
  lastFocusId: safeShort.nullable(),
})

export type E01Workspace = z.infer<typeof e01WorkspaceSchema>

export const e01ReceiptSchema = z.strictObject({
  ...e01AnswersShape,
  id: z.number().int().positive(),
  classId: z.enum(GROUPS),
  hero: z.enum(['chen', 'tang']),
  submittedAt: z.string().max(64),
  seat: z.enum(['A', 'B']),
  status: z.enum(['complete', 'incomplete']),
  completedItems: z.array(z.string().max(200)).max(20),
  pendingItems: z.array(z.string().max(200)).max(20),
  fingerprint: z.string().max(8000),
})

export type E01HandoffReceipt = z.infer<typeof e01ReceiptSchema>

export type E01DesktopState = E01Workspace & { receipts: E01HandoffReceipt[] }

export function newE01Workspace(): E01Workspace {
  return {
    version: E01_MODULE_VERSION,
    stage: 'prologue',
    prologueBeatIndex: 0,
    line: 0,
    prologueCompleted: false,
    skippedPrologue: false,
    physicalSlipReceived: false,
    attachmentOpened: false,
    tutorialSeen: false,
    desktopTab: 'ticket',
    desktopEntryCount: 0,
    sceneGeneration: 0,
    circledEvidenceIds: [],
    initialJudgment: null,
    currentJudgment: null,
    recheckNote: '',
    fact: '',
    assumption: '',
    missingField: '',
    questions: ['', '', ''],
    envChecks: {
      sqlServer: { status: 'pending', note: '' },
      ssms: { status: 'pending', note: '' },
      instance: { status: 'pending', note: '' },
      connection: { status: 'pending', note: '' },
    },
    lastFocusId: null,
  }
}

export function isE01Blocked(e01: E01Workspace): boolean {
  return [
    e01.fact,
    e01.assumption,
    e01.missingField,
    e01.recheckNote,
    ...e01.questions,
    ...E01_ENV_CHECK_ITEMS.map(item => e01.envChecks[item.id].note),
  ].some(isSensitiveE01Text)
}

export function acceptsE01Line(
  e01: Pick<E01Workspace, 'stage' | 'prologueBeatIndex'>,
  hero: Hero | null,
  index: number,
): boolean {
  if (e01.stage !== 'prologue' || !Number.isInteger(index) || index < 0) return false
  const beat = E01_BEAT_SPEC[e01.prologueBeatIndex]
  if (!beat || beat.isSelection || (beat.requiresHero && !hero)) return false
  return index < beat.lineCount(hero)
}

export function normalizeE01Workspace(e01: E01Workspace, hero: Hero | null): E01Workspace {
  const stage = !hero && e01.stage !== 'prologue' ? 'prologue' : e01.stage
  const prologueBeatIndex = !hero && e01.prologueBeatIndex >= 2 ? 1 : e01.prologueBeatIndex
  const line = acceptsE01Line({ stage, prologueBeatIndex }, hero, e01.line) ? e01.line : 0
  return { ...e01, stage, prologueBeatIndex, line }
}

export function evaluateE01Handoff(state: E01Workspace, hero: Hero) {
  const completedItems: string[] = []
  const pendingItems: string[] = []

  if (state.circledEvidenceIds.length > 0) {
    completedItems.push(`已圈选 ${state.circledEvidenceIds.length} 处纸单证据`)
  } else {
    pendingItems.push('尚未圈选纸单证据')
  }

  if (state.currentJudgment) {
    completedItems.push(`课堂判断：${E01_JUDGMENT_TITLES[state.currentJudgment]}`)
  } else {
    pendingItems.push('尚未选择课堂初步判断')
  }

  if (state.fact.trim()) completedItems.push('已填写已知事实')
  else pendingItems.push('尚未填写已知事实')

  if (state.assumption.trim()) completedItems.push('已填写未证实假设')
  else pendingItems.push('尚未填写未证实假设')

  if (state.missingField.trim()) completedItems.push('已填写待补记字段')
  else pendingItems.push('尚未填写待补记字段')

  const filledQuestionCount = state.questions.filter(q => q.trim().length > 0).length
  if (filledQuestionCount === 3) {
    completedItems.push('已整理 3 个交给许岚的问题')
  } else {
    pendingItems.push(`交给许岚的三个问题尚缺 ${3 - filledQuestionCount} 项`)
  }

  const pendingEnvCount = E01_ENV_CHECK_ITEMS.filter(item => state.envChecks[item.id].status === 'pending').length
  if (pendingEnvCount === 0) {
    completedItems.push('连接环境核对栏已全部人工登记')
  } else {
    pendingItems.push(`连接环境核对栏尚有 ${pendingEnvCount} 项待验（非机房实测）`)
  }

  const coreComplete = Boolean(
    state.currentJudgment &&
    state.fact.trim() &&
    state.assumption.trim() &&
    state.missingField.trim() &&
    filledQuestionCount === 3,
  )

  const normalized = {
    hero,
    initialJudgment: state.initialJudgment,
    currentJudgment: state.currentJudgment,
    recheckNote: state.recheckNote.trim(),
    circled: [...state.circledEvidenceIds].sort(),
    fact: state.fact.trim(),
    assumption: state.assumption.trim(),
    missingField: state.missingField.trim(),
    questions: state.questions.map(q => q.trim()),
    envChecks: E01_ENV_CHECK_ITEMS.map(i => ({
      id: i.id,
      status: state.envChecks[i.id].status,
      note: state.envChecks[i.id].note.trim(),
    })),
  }

  return {
    status: coreComplete ? 'complete' as const : 'incomplete' as const,
    completedItems,
    pendingItems,
    filledQuestionCount,
    pendingEnvCount,
    fingerprint: JSON.stringify(normalized),
  }
}

export function createE01HandoffReceipt(
  classId: (typeof GROUPS)[number],
  hero: Hero,
  state: E01Workspace,
  existing: readonly E01HandoffReceipt[],
): { receipt: E01HandoffReceipt; duplicate: boolean } {
  const evaluation = evaluateE01Handoff(state, hero)
  const latest = existing[0]
  if (latest && latest.fingerprint === evaluation.fingerprint) {
    return { receipt: latest, duplicate: true }
  }
  const nextId = Math.max(existing.length, latest?.id ?? 0) + 1
  const receipt: E01HandoffReceipt = {
    id: nextId,
    submittedAt: new Date().toISOString(),
    classId,
    hero,
    seat: people[hero].seat,
    status: evaluation.status,
    initialJudgment: state.initialJudgment,
    currentJudgment: state.currentJudgment,
    recheckNote: state.recheckNote.trim(),
    circledEvidenceIds: [...state.circledEvidenceIds],
    fact: state.fact.trim(),
    assumption: state.assumption.trim(),
    missingField: state.missingField.trim(),
    questions: [state.questions[0].trim(), state.questions[1].trim(), state.questions[2].trim()],
    envChecks: {
      sqlServer: { ...state.envChecks.sqlServer, note: state.envChecks.sqlServer.note.trim() },
      ssms: { ...state.envChecks.ssms, note: state.envChecks.ssms.note.trim() },
      instance: { ...state.envChecks.instance, note: state.envChecks.instance.note.trim() },
      connection: { ...state.envChecks.connection, note: state.envChecks.connection.note.trim() },
    },
    completedItems: evaluation.completedItems,
    pendingItems: evaluation.pendingItems,
    fingerprint: evaluation.fingerprint,
  }
  return { receipt, duplicate: false }
}

export function formatE01ReceiptText(receipt: E01HandoffReceipt): string {
  const heroName = people[receipt.hero].name
  const judgmentLabel = (id: E01JudgmentId | null) =>
    id ? E01_JUDGMENT_TITLES[id] : '未选定（待补查）'
  const evidenceLabels = receipt.circledEvidenceIds
    .map(id => E01_ALL_EVIDENCE.find(e => e.id === id))
    .filter((e): e is (typeof E01_ALL_EVIDENCE)[number] => Boolean(e))
    .map(e => `[${e.slip === 'coop' ? '合作社' : '仓库'}] ${e.label}：${e.value}`)

  const envLines = E01_ENV_CHECK_ITEMS.map(item => {
    const entry = receipt.envChecks[item.id]
    return `- ${item.label}：${E01_ENV_STATUS_LABELS[entry.status]}${entry.note ? `（${entry.note}）` : ''}`
  })

  return [
    `星火数科 · 第 01 次课 · 工单 01 交接记录 #${receipt.id}`,
    `班级：${receipt.classId} 班｜视角：${heroName}（${receipt.seat} 桌）｜交接状态：${receipt.status === 'complete' ? '已完成三问交接' : '未完成项保留收课'}`,
    `确认时间：${receipt.submittedAt}`,
    '',
    `初步判断：${judgmentLabel(receipt.initialJudgment)}`,
    `当前判断：${judgmentLabel(receipt.currentJudgment)}`,
    receipt.recheckNote ? `补查说明：${receipt.recheckNote}` : '补查说明：（无）',
    '',
    '圈选证据：',
    ...(evidenceLabels.length ? evidenceLabels.map(l => `- ${l}`) : ['- （未圈选）']),
    '',
    `已知事实：${receipt.fact || '（待补）'}`,
    `未证实假设：${receipt.assumption || '（待补）'}`,
    `待补记字段：${receipt.missingField || '（待补）'}`,
    '',
    '交给许岚的三个问题：',
    ...receipt.questions.map((q, idx) => `${idx + 1}. ${q || '（待补）'}`),
    '',
    '连接环境核对栏（K002 · 人工登记，非机房实测）：',
    ...envLines,
    '',
    '待补事项：',
    ...(receipt.pendingItems.length ? receipt.pendingItems.map(p => `- ${p}`) : ['- 无']),
  ].join('\n')
}
