import { z } from 'zod'
import { GROUPS, people, type Hero } from './course.ts'
import { isSensitiveE01Text } from './e01.ts'

export const E02_MODULE_VERSION = 'e02-v1'

export type E02Tab = 'conflict' | 'dbms'
export type E02JudgmentId = 'use-v3' | 'use-v2' | 'use-dbms'
export type E02ProblemCategoryId = 'overwrite' | 'duplicate' | 'permission'
export type E02DbmsCapId = 'concurrency' | 'integrity' | 'security' | 'definition' | 'recovery'

export interface E02TimelineStep {
  readonly index: number
  readonly time: string
  readonly actor: string
  readonly title: string
  readonly summary: string
  readonly activeFiles: readonly ('v1' | 'v2' | 'v3')[]
}

export const E02_TIMELINE_STEPS: readonly E02TimelineStep[] = [
  {
    index: 0,
    time: '09:00',
    actor: '陆工',
    title: '导出初始底表',
    summary: '陆工把上午的进销存底表发进群里：桥头合作社 · 黔阳冰糖橙 · 5 箱 · 麓山南路 18 号。',
    activeFiles: ['v1'],
  },
  {
    index: 1,
    time: '09:18',
    actor: '老周',
    title: '老周另存并改地址',
    summary: '老周基于 09:00 底表把收货地址改为“梅溪湖路 66 号”，顺手把合作社通讯录整行贴进表里，保存为“最终版_v2_改地址”。',
    activeFiles: ['v1', 'v2'],
  },
  {
    index: 2,
    time: '09:24',
    actor: '仓库',
    title: '仓库同时改数量',
    summary: '仓库不知道老周已改地址，同样基于 09:00 底表把数量改成 3 箱并写“本车已发完”，还误删了另一条待发草稿，保存为“真的最终版”。',
    activeFiles: ['v1', 'v2', 'v3'],
  },
  {
    index: 3,
    time: '09:30',
    actor: '老周',
    title: '群里三份“最终版”撞车',
    summary: '老周一口气把三份文件全发给了研发一组。改地址版数量是旧的，改数量版地址是旧的——新旧文件各对一半，直接覆盖任何一份都会丢数据。',
    activeFiles: ['v1', 'v2', 'v3'],
  },
] as const

export interface E02ExcelRow {
  readonly id: string
  readonly orderHint: string
  readonly coop: string
  readonly phone: string
  readonly item: string
  readonly qty: string
  readonly receiver: string
  readonly address: string
  readonly price: string
  readonly note: string
  readonly conflictId?: string
  readonly status?: 'normal' | 'changed' | 'stale' | 'duplicate' | 'deleted'
}

export interface E02ExcelFile {
  readonly id: 'v1' | 'v2' | 'v3'
  readonly filename: string
  readonly savedAt: string
  readonly editor: string
  readonly badge: string
  readonly rows: readonly E02ExcelRow[]
}

export const E02_EXCEL_FILES: readonly E02ExcelFile[] = [
  {
    id: 'v1',
    filename: '湘农鲜达_进销存_最终版.xlsx',
    savedAt: '09:00',
    editor: '陆工（底表）',
    badge: '初始底表',
    rows: [
      {
        id: 'v1-r1',
        orderHint: '09-08 陈老师单',
        coop: '桥头合作社',
        phone: '138-0000-0101',
        item: '黔阳冰糖橙',
        qty: '5 箱',
        receiver: '陈老师',
        address: '麓山南路 18 号',
        price: '¥ 58 / 箱',
        note: '合作社已接单',
        status: 'normal',
      },
      {
        id: 'v1-r2',
        orderHint: '09-08 待发草稿',
        coop: '桥头合作社',
        phone: '138-0000-0101',
        item: '麻阳冰糖橙',
        qty: '2 箱',
        receiver: '林老师',
        address: '橘子洲街道 9 号',
        price: '¥ 52 / 箱',
        note: '待下午确认',
        status: 'normal',
      },
    ],
  },
  {
    id: 'v2',
    filename: '湘农鲜达_进销存_最终版_v2_改地址.xlsx',
    savedAt: '09:18',
    editor: '老周（运营）',
    badge: '地址新 · 数量旧',
    rows: [
      {
        id: 'v2-r1',
        orderHint: '09-08 陈老师单',
        coop: '桥头合作社',
        phone: '138-0000-0101',
        item: '黔阳冰糖橙',
        qty: '5 箱（未同步）',
        receiver: '陈老师',
        address: '梅溪湖路 66 号（已改）',
        price: '¥ 58 / 箱',
        note: '客户新地址已核',
        conflictId: 'addr-vs-qty',
        status: 'changed',
      },
      {
        id: 'v2-r2',
        orderHint: '09-08 通讯录粘贴',
        coop: '桥头合作社',
        phone: '138-0000-9999（新号）',
        item: '麻阳冰糖橙',
        qty: '2 箱',
        receiver: '林老师',
        address: '橘子洲街道 9 号',
        price: '¥ 52 / 箱',
        note: '同一合作社两行电话不一致',
        conflictId: 'dup-phone',
        status: 'duplicate',
      },
    ],
  },
  {
    id: 'v3',
    filename: '湘农鲜达_进销存_真的最终版.xlsx',
    savedAt: '09:24',
    editor: '仓库值班员',
    badge: '数量新 · 地址旧',
    rows: [
      {
        id: 'v3-r1',
        orderHint: '09-08 陈老师单',
        coop: '桥头合作社',
        phone: '138-0000-0101',
        item: '黔阳冰糖橙',
        qty: '3 箱（已改）',
        receiver: '陈老师',
        address: '麓山南路 18 号（旧址）',
        price: '¥ 50 / 箱（误改）',
        note: '本车已发完',
        conflictId: 'qty-vs-addr',
        status: 'stale',
      },
      {
        id: 'v3-r2',
        orderHint: '（原第 2 行被整行删除）',
        coop: '—',
        phone: '—',
        item: '—',
        qty: '—',
        receiver: '—',
        address: '—',
        price: '—',
        note: '无权限拦截、无删除留痕',
        conflictId: 'perm-delete',
        status: 'deleted',
      },
    ],
  },
] as const

export interface E02ConflictItem {
  readonly id: string
  readonly category: E02ProblemCategoryId
  readonly label: string
  readonly detail: string
}

export const E02_CONFLICT_ITEMS: readonly E02ConflictItem[] = [
  {
    id: 'addr-vs-qty',
    category: 'overwrite',
    label: '改地址版保留了旧数量（5 箱）',
    detail: '老周 09:18 改完梅溪湖路地址后，直接覆盖发送会把仓库 09:24 的发货数量冲掉。',
  },
  {
    id: 'qty-vs-addr',
    category: 'overwrite',
    label: '改数量版保留了旧地址（麓山南路）',
    detail: '仓库 09:24 改为 3 箱“本车已发完”，但把老周更新后的收货地址盖回了旧址。',
  },
  {
    id: 'dup-phone',
    category: 'duplicate',
    label: '同一合作社在多份表/多行里电话不一致',
    detail: '桥头合作社信息重复抄录在每条订单行，改了一行新电话，其余副本与行仍是旧号码。',
  },
  {
    id: 'perm-delete',
    category: 'permission',
    label: '全员可改单价且误删待发草稿无留痕',
    detail: 'Excel 副本不区分运营、仓库、实习生权限，误改单价为 50 元、整行误删都无人拦截也无法追责。',
  },
] as const

export const E02_PROBLEM_CATEGORIES: readonly {
  readonly id: E02ProblemCategoryId
  readonly title: string
  readonly tag: string
  readonly prompt: string
}[] = [
  {
    id: 'overwrite',
    title: '覆盖冲突（并发修改）',
    tag: '覆盖',
    prompt: '两人基于同一底表各自保存，为什么“谁后保存就听谁的”一定会丢一半修改？',
  },
  {
    id: 'duplicate',
    title: '数据重复与不一致（冗余副本）',
    tag: '重复',
    prompt: '三份“最终版”和同一合作社多行电话，会带来哪些对账与修改漏洞？',
  },
  {
    id: 'permission',
    title: '权限失控与无审计（安全边界）',
    tag: '权限',
    prompt: '为什么不能让所有岗位拿到同一张可随意删改单价与订单的表格？',
  },
] as const

export const E02_JUDGMENT_OPTIONS: readonly {
  readonly id: E02JudgmentId
  readonly title: string
  readonly desc: string
  readonly feedback: string
}[] = [
  {
    id: 'use-v3',
    title: '直接按“真的最终版”发给仓库',
    desc: '保住 3 箱发货记录，但会丢掉老周刚核实的新地址和被误删的待发草稿。',
    feedback: '风险提示：按最新保存时间覆盖，会把老周 09:18 改好的收货地址盖回旧址，还会把第 2 行草稿彻底抹掉。',
  },
  {
    id: 'use-v2',
    title: '直接按“v2_改地址”发给仓库',
    desc: '保住梅溪湖路新地址，但数量退回 5 箱，仓库“本车已发完”的记录丢失。',
    feedback: '风险提示：直接采用改地址版，仓库刚登记的 3 箱实发记录会消失，现场容易重复发货。',
  },
  {
    id: 'use-dbms',
    title: '先逐项核对差异，再改由 DBMS 统一管表',
    desc: '人工对齐本笔单据的正确地址与数量，同时停止群传多份副本，明确需要数据库管理系统统一控制。',
    feedback: '方向一致：先保住当前两半真实修改，再把覆盖、重复与权限问题交由数据库管理系统（DBMS）的并发、完整性与权限机制解决。',
  },
] as const

export const E02_DBMS_CAPABILITIES: readonly {
  readonly id: E02DbmsCapId
  readonly code: string
  readonly title: string
  readonly solves: E02ProblemCategoryId
  readonly desc: string
}[] = [
  {
    id: 'concurrency',
    code: 'K009 · 并发控制',
    title: '事务与并发控制（防覆盖）',
    solves: 'overwrite',
    desc: '多人同时读写同一份集中数据时由 DBMS 协调顺序与加锁，避免后写直接盖掉先写。',
  },
  {
    id: 'definition',
    code: 'K004 / K009 · 共享与低冗余',
    title: '集中存储与数据定义（减重复）',
    solves: 'duplicate',
    desc: '所有岗位共用一份受控数据库，合作社信息与订单拆分维护，减少多副本拷贝和口径打架。',
  },
  {
    id: 'integrity',
    code: 'K009 · 完整性控制',
    title: '规则校验与约束（防错改）',
    solves: 'duplicate',
    desc: '通过主键、外键和取值检查挡住非法单价、缺失单号和不一致记录。',
  },
  {
    id: 'security',
    code: 'K008 / K009 · 安全性与 DBA',
    title: '角色权限与 DBA 管理（控权限）',
    solves: 'permission',
    desc: '由数据库管理员（DBA，如陆工）按岗位分配读写权限：仓库记发货、运营核地址，禁止越权改单价或删单。',
  },
  {
    id: 'recovery',
    code: 'K009 · 故障恢复与日志',
    title: '日志留痕与恢复机制（可追责）',
    solves: 'permission',
    desc: '关键修改有日志可回溯、误操作可按备份与日志恢复，不再靠群聊天翻找“最终版”。',
  },
] as const

export const E02_KNOWLEDGE_CARDS: readonly {
  readonly code: string
  readonly section: string
  readonly name: string
  readonly note: string
}[] = [
  { code: 'K003', section: '2.1', name: '数据', note: '描述事物的符号记录（如箱数、地址、电话），脱离语义与校验容易产生歧义。' },
  { code: 'K004', section: '2.1', name: '数据库（DB）', note: '长期存储在计算机内、有组织、可共享的大量相关数据集合。' },
  { code: 'K005', section: '2.1', name: '数据库管理系统（DBMS）', note: '位于用户与操作系统之间的数据管理软件，负责科学组织存储并高效获取与维护数据。' },
  { code: 'K006', section: '2.1', name: '数据库系统（DBS）', note: '在计算机系统中引入数据库后的整体系统。' },
  { code: 'K007', section: '2.2', name: '数据库系统的组成', note: '由数据库、数据库管理系统（及其开发工具）、应用程序和数据库管理员等组成。' },
  { code: 'K008', section: '2.2', name: '数据库管理员（DBA）', note: '负责数据库规划、权限分配、运行监控、备份恢复与性能调优（如研发一组的陆工）。' },
  { code: 'K009', section: '2.3', name: 'DBMS 的功能', note: '数据定义、数据组织存储管理、数据操纵、事务与运行管理（并发/完整性/安全性/恢复）、建立和维护。' },
] as const

const VALID_CONFLICT_IDS = new Set<string>(E02_CONFLICT_ITEMS.map(c => c.id))
const VALID_CAP_IDS = new Set<string>(E02_DBMS_CAPABILITIES.map(c => c.id))

const e02JudgmentSchema = z.enum(['use-v3', 'use-v2', 'use-dbms'])

export const e02WorkspaceSchema = z.strictObject({
  version: z.string().max(32).default(E02_MODULE_VERSION),
  activeTab: z.enum(['conflict', 'dbms']).default('conflict'),
  timelineStep: z.number().int().min(0).max(E02_TIMELINE_STEPS.length - 1).default(0),
  markedConflictIds: z.array(z.string().max(40)).max(20).default([]),
  initialJudgment: e02JudgmentSchema.nullable().default(null),
  currentJudgment: e02JudgmentSchema.nullable().default(null),
  problemNotes: z.strictObject({
    overwrite: z.string().max(400).default(''),
    duplicate: z.string().max(400).default(''),
    permission: z.string().max(400).default(''),
  }).default({ overwrite: '', duplicate: '', permission: '' }),
  selectedCapabilities: z.array(z.string().max(40)).max(10).default([]),
  dbmsSummary: z.string().max(600).default(''),
  epilogueUnlocked: z.boolean().default(false),
})

export type E02Workspace = z.infer<typeof e02WorkspaceSchema>

export const e02ReceiptSchema = z.strictObject({
  id: z.number().int().positive(),
  group: z.enum(GROUPS),
  hero: z.enum(['chen', 'tang']).nullable(),
  confirmedAt: z.string().max(64),
  status: z.enum(['complete', 'incomplete']),
  fingerprint: z.string().max(4096),
  markedConflictIds: z.array(z.string().max(40)).max(20),
  initialJudgment: e02JudgmentSchema.nullable(),
  currentJudgment: e02JudgmentSchema.nullable(),
  problemNotes: z.strictObject({
    overwrite: z.string().max(400),
    duplicate: z.string().max(400),
    permission: z.string().max(400),
  }),
  selectedCapabilities: z.array(z.string().max(40)).max(10),
  dbmsSummary: z.string().max(600),
  pendingItems: z.array(z.string().max(200)).max(16),
})

export type E02HandoffReceipt = z.infer<typeof e02ReceiptSchema>

export function newE02Workspace(): E02Workspace {
  return {
    version: E02_MODULE_VERSION,
    activeTab: 'conflict',
    timelineStep: 0,
    markedConflictIds: [],
    initialJudgment: null,
    currentJudgment: null,
    problemNotes: {
      overwrite: '',
      duplicate: '',
      permission: '',
    },
    selectedCapabilities: [],
    dbmsSummary: '',
    epilogueUnlocked: false,
  }
}

export function isE02Blocked(e02: E02Workspace): boolean {
  return [
    e02.problemNotes.overwrite,
    e02.problemNotes.duplicate,
    e02.problemNotes.permission,
    e02.dbmsSummary,
  ].some(isSensitiveE01Text)
}

export function normalizeE02Workspace(raw: E02Workspace): E02Workspace {
  const marked = [...new Set(raw.markedConflictIds.filter(id => VALID_CONFLICT_IDS.has(id)))]
  const caps = [...new Set(raw.selectedCapabilities.filter(id => VALID_CAP_IDS.has(id)))]
  return {
    ...raw,
    version: E02_MODULE_VERSION,
    timelineStep: Math.max(0, Math.min(E02_TIMELINE_STEPS.length - 1, Math.trunc(raw.timelineStep))),
    markedConflictIds: marked,
    selectedCapabilities: caps,
  }
}

export interface E02HandoffEvaluation {
  status: 'complete' | 'incomplete'
  markedCount: number
  filledProblemCount: number
  selectedCapCount: number
  hasSummary: boolean
  hasAnyInput: boolean
  pendingItems: string[]
  fingerprint: string
}

export function evaluateE02Handoff(raw: E02Workspace, hero: Hero | null): E02HandoffEvaluation {
  const state = normalizeE02Workspace(raw)
  const problemList = [
    state.problemNotes.overwrite.trim(),
    state.problemNotes.duplicate.trim(),
    state.problemNotes.permission.trim(),
  ]
  const filledProblemCount = problemList.filter(Boolean).length
  const hasSummary = state.dbmsSummary.trim().length > 0
  const pendingItems: string[] = []

  if (state.markedConflictIds.length === 0) pendingItems.push('尚未在三份“最终版”中圈选冲突证据')
  if (!state.currentJudgment) pendingItems.push('尚未记录全班处置判断')
  if (filledProblemCount < 3) pendingItems.push(`覆盖/重复/权限三类问题已记录 ${filledProblemCount} / 3 项`)
  if (state.selectedCapabilities.length === 0) pendingItems.push('尚未勾选对应的 DBMS 核心功能')
  if (!hasSummary) pendingItems.push('尚未填写“为什么要用 DBMS”的课堂结论')

  const isComplete =
    state.markedConflictIds.length > 0 &&
    filledProblemCount === 3 &&
    state.selectedCapabilities.length > 0 &&
    hasSummary

  const hasAnyInput =
    state.markedConflictIds.length > 0 ||
    state.currentJudgment !== null ||
    filledProblemCount > 0 ||
    state.selectedCapabilities.length > 0 ||
    hasSummary

  const fingerprint = JSON.stringify({
    hero,
    markedConflictIds: [...state.markedConflictIds].sort(),
    initialJudgment: state.initialJudgment,
    currentJudgment: state.currentJudgment,
    problemNotes: {
      overwrite: state.problemNotes.overwrite.trim(),
      duplicate: state.problemNotes.duplicate.trim(),
      permission: state.problemNotes.permission.trim(),
    },
    selectedCapabilities: [...state.selectedCapabilities].sort(),
    dbmsSummary: state.dbmsSummary.trim(),
  })

  return {
    status: isComplete ? 'complete' : 'incomplete',
    markedCount: state.markedConflictIds.length,
    filledProblemCount,
    selectedCapCount: state.selectedCapabilities.length,
    hasSummary,
    hasAnyInput,
    pendingItems,
    fingerprint,
  }
}

export function createE02HandoffReceipt(
  group: (typeof GROUPS)[number],
  hero: Hero | null,
  raw: E02Workspace,
  existing: readonly E02HandoffReceipt[],
): { duplicate: boolean; receipt: E02HandoffReceipt } {
  const state = normalizeE02Workspace(raw)
  const evaluation = evaluateE02Handoff(state, hero)
  const latest = existing[0]
  if (latest && latest.fingerprint === evaluation.fingerprint) {
    return { duplicate: true, receipt: latest }
  }
  const nextId = existing.reduce((max, r) => Math.max(max, r.id), 0) + 1
  const receipt: E02HandoffReceipt = {
    id: nextId,
    group,
    hero,
    confirmedAt: new Date().toISOString(),
    status: evaluation.status,
    fingerprint: evaluation.fingerprint,
    markedConflictIds: [...state.markedConflictIds],
    initialJudgment: state.initialJudgment,
    currentJudgment: state.currentJudgment,
    problemNotes: {
      overwrite: state.problemNotes.overwrite.trim(),
      duplicate: state.problemNotes.duplicate.trim(),
      permission: state.problemNotes.permission.trim(),
    },
    selectedCapabilities: [...state.selectedCapabilities],
    dbmsSummary: state.dbmsSummary.trim(),
    pendingItems: [...evaluation.pendingItems],
  }
  return { duplicate: false, receipt }
}

const JUDGMENT_LABELS: Record<E02JudgmentId, string> = {
  'use-v3': '直接按“真的最终版”发给仓库',
  'use-v2': '直接按“v2_改地址”发给仓库',
  'use-dbms': '先逐项核对差异，再改由 DBMS 统一管表',
}

export function formatE02ReceiptText(receipt: E02HandoffReceipt): string {
  const heroLabel = receipt.hero
    ? `${people[receipt.hero].name}（${receipt.hero === 'chen' ? 'A' : 'B'} 桌）`
    : '未指定视角'
  const conflictLines = receipt.markedConflictIds.length
    ? receipt.markedConflictIds.map(id => {
      const item = E02_CONFLICT_ITEMS.find(c => c.id === id)
      return item ? `- ${item.label}` : `- ${id}`
    })
    : ['- （尚未圈选冲突证据）']
  const capLines = receipt.selectedCapabilities.length
    ? receipt.selectedCapabilities.map(id => {
      const cap = E02_DBMS_CAPABILITIES.find(c => c.id === id)
      return cap ? `- [${cap.code}] ${cap.title}` : `- ${id}`
    })
    : ['- （尚未勾选 DBMS 功能）']
  const pendingLines = receipt.pendingItems.length
    ? receipt.pendingItems.map(item => `- ${item}`)
    : ['- 无']

  return [
    `星火数科 · 第 02 次课 · 到底听谁的 Excel 课堂记录 #${receipt.id}`,
    `班级：${receipt.group} 班｜视角：${heroLabel}｜状态：${receipt.status === 'complete' ? '已完成三类问题与 DBMS 说明' : '未完成项保留收课'}`,
    `确认时间：${receipt.confirmedAt}`,
    '',
    `初步判断：${receipt.initialJudgment ? JUDGMENT_LABELS[receipt.initialJudgment] : '（未选）'}`,
    `当前判断：${receipt.currentJudgment ? JUDGMENT_LABELS[receipt.currentJudgment] : '（未选）'}`,
    '',
    '圈选的 Excel 冲突证据：',
    ...conflictLines,
    '',
    '三类问题记录：',
    `- 覆盖冲突：${receipt.problemNotes.overwrite || '（未填）'}`,
    `- 重复与不一致：${receipt.problemNotes.duplicate || '（未填）'}`,
    `- 权限失控：${receipt.problemNotes.permission || '（未填）'}`,
    '',
    '对应的 DBMS 能力（K003–K009）：',
    ...capLines,
    '',
    `为什么要用 DBMS：${receipt.dbmsSummary || '（未填）'}`,
    '',
    '待补事项：',
    ...pendingLines,
  ].join('\n')
}
