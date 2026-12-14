export type Hero = 'chen' | 'tang'
export type Actor = 'chen' | 'tang' | 'su' | 'lu' | 'xu' | 'zhou'
export type ClassId = 'A' | 'B' | 'C' | 'D'
export type HostLessonTarget = 'e09' | 'e10' | 'e12' | 'e17'
export type ModuleStage = 'prologue' | 'office' | 'desktop'
export type JudgmentId = 'reship' | 'complete' | 'verify'
export type EnvStatus = 'pending' | 'verified' | 'unavailable'
export type SceneArtId = 'encounter' | 'glass-door' | 'handoff'

export const MODULE_VERSION = 'e01-ag02.1'
export const FICTIONAL_CLASSES: readonly ClassId[] = ['A', 'B', 'C', 'D'] as const

export interface PersonMeta {
  id: Actor
  name: string
  job: string
  seat?: 'A' | 'B'
  position: string
  accent: string
  trait: string
}

export const PEOPLE: Record<Actor, PersonMeta> = {
  chen: {
    id: 'chen',
    name: '陈一航',
    job: '实习生',
    seat: 'A',
    position: '0% 0%',
    accent: '#2c5a8f',
    trait: '短翘黑发、灰蓝连帽外套 · 动手快，爱抢先出主意',
  },
  tang: {
    id: 'tang',
    name: '唐悦',
    job: '实习生',
    seat: 'B',
    position: '50% 0%',
    accent: '#c2543a',
    trait: '半扎黑发、珊瑚色发圈 · 反应快，盯住细节和分母',
  },
  su: {
    id: 'su',
    name: '苏瑾',
    job: '测试工程师',
    position: '100% 0%',
    accent: '#2b5e4b',
    trait: '齐耳短发、颈挂耳机 · 负责边界测试与漏洞复现',
  },
  lu: {
    id: 'lu',
    name: '陆工',
    job: '技术导师',
    position: '0% 100%',
    accent: '#345878',
    trait: '方框眼镜、蓝灰格子衫、保温杯 · 带教与事故复盘',
  },
  xu: {
    id: 'xu',
    name: '许岚',
    job: '研发主管',
    position: '50% 100%',
    accent: '#5d477a',
    trait: '低盘发、浅灰西装、蓝文件夹 · 派单、协调与上线把关',
  },
  zhou: {
    id: 'zhou',
    name: '老周',
    job: '产品经理',
    position: '100% 100%',
    accent: '#a95c20',
    trait: '棕色微卷发、橙色挂绳 · 对接合作社需求与排期',
  },
}

export function neighborOf(hero: Hero): Hero {
  return hero === 'chen' ? 'tang' : 'chen'
}

export function relationLabel(who: Actor, hero: Hero | null): string {
  if (hero && who === hero) return `我 · ${PEOPLE[who].seat} 桌`
  if (hero && (who === 'chen' || who === 'tang') && who !== hero) return `邻座 · ${PEOPLE[who].seat} 桌`
  return PEOPLE[who].job
}

export interface DialogueLine {
  who: Actor | 'narrator'
  speakerName?: string
  kind?: 'narration' | 'thought' | 'speech' | 'notice'
  text: string
}

export interface PrologueBeat {
  id: 'commute' | 'select' | 'perspective' | 'glass-door' | 'reception' | 'handoff'
  stepNumber: number
  timeBadge: string
  location: string
  heading: string
  sceneArt: SceneArtId
  silentCues: readonly string[]
  requiresHero: boolean
  isSelection?: boolean
  physicalSlipArrives?: boolean
  getLines: (hero: Hero | null) => readonly DialogueLine[]
}

export const PROLOGUE_BEATS: readonly PrologueBeat[] = [
  {
    id: 'commute',
    stepNumber: 1,
    timeBadge: '08:56',
    location: '长沙 · 星火数科园区路口',
    heading: '差一分钟 · 转角相遇',
    sceneArt: 'encounter',
    silentCues: ['星火数科 · 实习报到', '09:00 前到前台登记', '当前时间 08:56'],
    requiresHero: false,
    getLines: () => [
      {
        who: 'narrator',
        kind: 'notice',
        text: '手机震动：星火数科 · 实习报到，请于 09:00 前到前台登记（08:56）。两位来自不同学校的实习生在转角撞了个满怀，两份一模一样的报到通知随风落地。',
      },
      {
        who: 'chen',
        kind: 'speech',
        text: '对不起！你也是来报到的？前台……顺着这边走就行。',
      },
      {
        who: 'tang',
        kind: 'speech',
        text: '我刚从那边过来。那是停车场。',
      },
    ],
  },
  {
    id: 'select',
    stepNumber: 2,
    timeBadge: '08:57',
    location: '转角定格 · 全班选角',
    heading: '今天，你是谁？',
    sceneArt: 'encounter',
    silentCues: ['陈一航 · A 桌（左）', '唐悦 · B 桌（右）', '无倒计时 · 教师确认后选定'],
    requiresHero: false,
    isSelection: true,
    getLines: () => [
      {
        who: 'narrator',
        kind: 'narration',
        text: '街景定格。点击人物可反复预览视角与座位，由教师第二次确认后选定本班主角。另一位同学会和你一起入职，坐在隔壁工位。',
      },
    ],
  },
  {
    id: 'perspective',
    stepNumber: 3,
    timeBadge: '08:58',
    location: '园区广场 · 再次起跑',
    heading: '从选定主角的眼睛继续',
    sceneArt: 'encounter',
    silentCues: ['第一人称视角接续', '共同奔向前台', '距 09:00 仅剩两分钟'],
    requiresHero: true,
    getLines: (hero) =>
      hero === 'tang'
        ? [
            {
              who: 'narrator',
              kind: 'narration',
              text: '唐悦低头，陈一航捡起她刚掉的证件套递回镜头前。',
            },
            {
              who: 'tang',
              kind: 'thought',
              text: '（内心）他指得那么肯定，我差点又回停车场了。',
            },
            {
              who: 'chen',
              kind: 'speech',
              text: '看见门厅了！找到前台了！',
            },
            {
              who: 'tang',
              kind: 'speech',
              text: '这次你先跑。',
            },
          ]
        : [
            {
              who: 'narrator',
              kind: 'narration',
              text: '陈一航低头，唐悦把他那份报到通知递回镜头前。',
            },
            {
              who: 'chen',
              kind: 'thought',
              text: '（内心）来公司第一件事，给新同事指错路。',
            },
            {
              who: 'tang',
              kind: 'speech',
              text: '看见玻璃门了。跟我跑，这次我认路。',
            },
          ],
  },
  {
    id: 'glass-door',
    stepNumber: 4,
    timeBadge: '08:59',
    location: '星火数科大楼玻璃门',
    heading: '门上印着一个「推」字',
    sceneArt: 'glass-door',
    silentCues: ['玻璃门标识：推', '两人同时外拉未动', '保密约定'],
    requiresHero: true,
    getLines: (hero) => {
      const neighbor = neighborOf(hero ?? 'chen')
      return [
        {
          who: 'narrator',
          kind: 'narration',
          text: '两人并肩跑到大门前，一人抓一边把手同时往外拉。门纹丝不动。两只手正中间，贴着一个清清楚楚的「推」字。',
        },
        {
          who: neighbor,
          kind: 'speech',
          text: '这事儿，咱俩谁也别写进周报啊。',
        },
      ]
    },
  },
  {
    id: 'reception',
    stepNumber: 5,
    timeBadge: '08:59',
    location: '星火数科前台',
    heading: '领工牌与初见主管许岚',
    sceneArt: 'handoff',
    silentCues: ['临时工牌：陈一航 / 唐悦', '研发主管：许岚（蓝文件夹）', '还有一分钟'],
    requiresHero: true,
    getLines: () => [
      {
        who: 'narrator',
        kind: 'notice',
        text: '前台：“研发一组的两位？先把气喘匀，还有一分钟呢。”打印机吐出两张临时工牌，两人第一次看到对方的名字。',
      },
      {
        who: 'chen',
        kind: 'speech',
        text: '陈一航。刚才指路那个。',
      },
      {
        who: 'tang',
        kind: 'speech',
        text: '唐悦。没听你的那个。',
      },
      {
        who: 'xu',
        kind: 'speech',
        text: '我是许岚，研发一组的主管。你们认识？',
      },
      {
        who: 'narrator',
        kind: 'narration',
        text: '两人对视一眼，同时回答：“刚认识。”',
      },
    ],
  },
  {
    id: 'handoff',
    stepNumber: 6,
    timeBadge: '09:00',
    location: '研发一组 · 咖啡台与工位交接',
    heading: '许岚派单 · 陆工带教 · 收到实体纸单',
    sceneArt: 'handoff',
    silentCues: ['许岚派发实体纸单（对折）', '陆工带教 · 苏瑾测试 · 老周对接客户', '下班前交三个问题'],
    requiresHero: true,
    physicalSlipArrives: true,
    getLines: () => [
      {
        who: 'xu',
        kind: 'speech',
        text: '周五给合作社看第一版。陆工，这两个新人交给你了。',
      },
      {
        who: 'lu',
        kind: 'speech',
        text: '放心，保证教会。吃早饭没？别紧张，我第一天也连错过库。',
      },
      {
        who: 'su',
        kind: 'speech',
        text: '陆工，那次你已经上班八年了。',
      },
      {
        who: 'lu',
        kind: 'speech',
        text: '那是那台服务器第一天上班。',
      },
      {
        who: 'xu',
        kind: 'speech',
        text: '这是苏瑾，负责测试。客户那边找老周。这张折好的纸单你们先拿着，坐回电脑前再看同单附件——下班前，带上三个还没弄明白的问题来找我。',
      },
    ],
  },
]

export function getHeroPreviewMeta(hero: Hero) {
  const neighbor = neighborOf(hero)
  return {
    hero,
    name: PEOPLE[hero].name,
    seat: PEOPLE[hero].seat!,
    neighborName: PEOPLE[neighbor].name,
    neighborSeat: PEOPLE[neighbor].seat!,
    innerLine:
      hero === 'chen'
        ? '“来公司第一件事，给新同事指错路。”'
        : '“他指得那么肯定，我差点又回停车场了。”',
    firstMessageFrom: PEOPLE[neighbor].name,
    handoffAction:
      hero === 'chen'
        ? '唐悦把你的报到通知递回镜头前，由她带你跑向玻璃门'
        : '陈一航把你掉落的证件套递回镜头前，找到门厅后由你让他先跑',
  }
}

export function getFirstNeighborMessage(hero: Hero) {
  const sender = neighborOf(hero)
  return {
    from: sender,
    fromName: PEOPLE[sender].name,
    fromSeat: PEOPLE[sender].seat!,
    text: '门的事儿，说好了啊。',
    stickyNote: '便签（画着向前箭头）：工单 01 的同单附件在桌面，点开就能对照两张单据。',
  }
}

/**
 * 选角不改变谁提出补发：始终由陈一航提出“五减三补两箱”，唐悦反问“是同一单吗？”
 */
export const LU_TUTORIAL_LINES: readonly { who: Actor; text: string }[] = [
  {
    who: 'lu',
    text: '测试账号开好了。合作社说还差两箱。仓库说，发完了。两边都拍了照，你们先看看。',
  },
  {
    who: 'chen',
    text: '五减三，补两箱。这题我小学就会。',
  },
  {
    who: 'tang',
    text: '那你先告诉我，这两张单子……是同一单吗？',
  },
  {
    who: 'lu',
    text: '先别发货。下一通电话，你们打算问什么？',
  },
]

export interface EvidenceToken {
  id: string
  slip: 'coop' | 'warehouse'
  label: string
  value: string
  highlight?: boolean
}

export const COOP_EVIDENCE: readonly EvidenceToken[] = [
  { id: 'coop-date', slip: 'coop', label: '日期', value: '9 月 8 日' },
  { id: 'coop-org', slip: 'coop', label: '来源', value: '桥头合作社' },
  { id: 'coop-item', slip: 'coop', label: '商品', value: '黔阳冰糖橙' },
  { id: 'coop-qty', slip: 'coop', label: '数量', value: '5 箱', highlight: true },
  { id: 'coop-person', slip: 'coop', label: '收货人', value: '陈老师', highlight: true },
  { id: 'coop-no-id', slip: 'coop', label: '共同订单号', value: '（缺失）', highlight: true },
]

export const WAREHOUSE_EVIDENCE: readonly EvidenceToken[] = [
  { id: 'wh-date', slip: 'warehouse', label: '日期', value: '9 月 8 日' },
  { id: 'wh-org', slip: 'warehouse', label: '来源', value: '桥头合作社' },
  { id: 'wh-item', slip: 'warehouse', label: '商品', value: '黔阳冰糖橙' },
  { id: 'wh-qty', slip: 'warehouse', label: '数量', value: '3 箱', highlight: true },
  { id: 'wh-person', slip: 'warehouse', label: '收货人', value: '陈老师', highlight: true },
  { id: 'wh-remark', slip: 'warehouse', label: '发货备注', value: '本车已发完', highlight: true },
  { id: 'wh-no-id', slip: 'warehouse', label: '共同订单号', value: '（缺失）', highlight: true },
]

export const ALL_EVIDENCE: readonly EvidenceToken[] = [...COOP_EVIDENCE, ...WAREHOUSE_EVIDENCE]

export interface JudgmentMeta {
  id: JudgmentId
  title: string
  shortLabel: string
  prompt: string
  getFollowup: (hero: Hero) => { who: Actor; text: string; tip: string }
}

/**
 * 三种课堂判断。严禁在 E01 提前揭示 E02 的回电结论（“确认同日有两位陈老师”）。
 */
export const JUDGMENT_OPTIONS: readonly JudgmentMeta[] = [
  {
    id: 'reship',
    title: '立即补发两箱',
    shortLabel: '先补发 2 箱',
    prompt: '按 5 箱减 3 箱的差额，先给收货人补发 2 箱。',
    getFollowup: () => ({
      who: 'zhou',
      text: '要是另外两箱已经在下一车上了呢？万一两张纸不是同一笔单，现在直接补发，货发重了或者发错人怎么办？',
      tip: '原判断已保留，不扣分。可以在下方补查或调整判断，并整理待确认清单。',
    }),
  },
  {
    id: 'complete',
    title: '按“已发完”结单',
    shortLabel: '认定已发完',
    prompt: '仓库登记写了“本车已发完”，暂不补发。',
    getFollowup: (hero) => ({
      who: neighborOf(hero),
      text: '你指着“本车”这两个字再读一遍——这辆车装完发走，就等于整笔订单全部发完了吗？',
      tip: '原判断已保留，不扣分。可以继续圈选证据、补充核查意见，再整理三个问题。',
    }),
  },
  {
    id: 'verify',
    title: '暂缓处理，先核对',
    shortLabel: '先核对再决定',
    prompt: '先不贸然补发也不直接结单，整理好要问的事实与缺失字段再回电核实。',
    getFollowup: () => ({
      who: 'lu',
      text: '好，那假设下一通电话打过去：只报“9 月 8 日、陈老师”，对方凭什么确定我们在查哪一笔？如果当天还有别的同名收货人、或同一人下了不止一单，你准备补问哪些字段？',
      tip: '先保护客户免受误处理，保留核查悬念，正式回电核实将在第 02 次课展开。',
    }),
  },
]

export const COURSE_GOALS_K001 = {
  code: 'K001',
  section: '1.1 课程定位、考核方式与学习方法',
  deliveryGoal:
    '这门课结束时，学生应当能把一张业务单据变成一个别人能运行、能验证、能接手的数据库项目，并说清自己的设计会影响谁。',
  milestones: [
    { version: 'V1.0 接到第一单', range: 'E01–E07', desc: '读原始纸单、建模画 E-R 图、用关系运算解释业务问题' },
    { version: 'V2.0 试运行', range: 'E08–E17', desc: '建表约束、安全改价、规范化七表与三社月报口径' },
    { version: 'V3.0 直播前夜', range: 'E18–E23', desc: '索引优化、分社结算、下单封装与最后一箱并发控制' },
    { version: 'V4.0 交付下一位', range: 'E24 结课', desc: '权限核验、恢复演练，同事照着手册独立接手项目' },
  ],
  e01Task: '明确「湘农鲜达」助农平台的交付目标，整理工单 01 三个待问问题，并登记连接环境核对状态。',
  assessmentNote: '课堂内不自动打分、不替代任课教师成绩考核；具体考核构成与实验要求以本校教学大纲为准。',
} as const

export interface EnvCheckDefinition {
  id: 'sqlServer' | 'ssms' | 'instance' | 'connection'
  label: string
  guidance: string
  placeholder: string
}

export const ENV_CHECK_ITEMS: readonly EnvCheckDefinition[] = [
  {
    id: 'sqlServer',
    label: 'SQL Server 数据库引擎',
    guidance: '核对安装版本与本地/机房服务状态',
    placeholder: '例：待机房确认版本号（勿填密码）',
  },
  {
    id: 'ssms',
    label: 'SSMS 客户端工具',
    guidance: '核对能否正常打开查询窗口',
    placeholder: '例：待核对 SSMS 版本',
  },
  {
    id: 'instance',
    label: '目标实例与练习库范围',
    guidance: '区分课堂离线沙盒与机房 SQL Server 实例',
    placeholder: '例：待确认练习实例名称（勿填生产地址）',
  },
  {
    id: 'connection',
    label: '连接验证登记（人工核对）',
    guidance: '无真实数据库连接，仅登记人工核验结论',
    placeholder: '例：待上机演示后登记连通结果',
  },
]

export const ENV_STATUS_LABELS: Record<EnvStatus, string> = {
  pending: '待验',
  verified: '已核对（人工登记）',
  unavailable: '暂不具备条件',
}

export const HOST_LESSONS: readonly {
  id: HostLessonTarget
  number: string
  title: string
  summary: string
}[] = [
  { id: 'e09', number: '09', title: '数据库的完整性', summary: '库存检查约束与订单外键对照（0.2.0 已有）' },
  { id: 'e10', number: '10', title: '个人任务单', summary: '空库独立建表、交换复跑与迁移（0.2.0 已有）' },
  { id: 'e12', number: '12', title: '全场一元 · 改价复位', summary: 'UPDATE 范围核查、先查后改与副本复位（0.2.0 已有）' },
  { id: 'e17', number: '17', title: '消失的第三家合作社', summary: '左外连接、分母口径与零成交核对（0.2.0 已有）' },
]

export interface EnvCheckEntry {
  status: EnvStatus
  note: string
}

export interface E01HandoffReceipt {
  id: number
  submittedAt: string
  classId: string
  hero: Hero
  seat: 'A' | 'B'
  status: 'complete' | 'incomplete'
  initialJudgment: JudgmentId | null
  currentJudgment: JudgmentId | null
  recheckNote: string
  circledEvidenceIds: string[]
  fact: string
  assumption: string
  missingField: string
  questions: [string, string, string]
  envChecks: Record<EnvCheckDefinition['id'], EnvCheckEntry>
  completedItems: string[]
  pendingItems: string[]
  fingerprint: string
}

export interface E01ClassState {
  version: string
  stage: ModuleStage
  prologueBeatIndex: number
  prologueCompleted: boolean
  skippedPrologue: boolean
  physicalSlipReceived: boolean
  attachmentOpened: boolean
  tutorialSeen: boolean
  desktopTab: 'ticket' | 'env'
  desktopEntryCount: number
  sceneGeneration: number
  circledEvidenceIds: string[]
  initialJudgment: JudgmentId | null
  currentJudgment: JudgmentId | null
  recheckNote: string
  fact: string
  assumption: string
  missingField: string
  questions: [string, string, string]
  envChecks: Record<EnvCheckDefinition['id'], EnvCheckEntry>
  lastFocusId: string | null
  receipts: E01HandoffReceipt[]
}

export function createBlankEnvChecks(): Record<EnvCheckDefinition['id'], EnvCheckEntry> {
  return {
    sqlServer: { status: 'pending', note: '' },
    ssms: { status: 'pending', note: '' },
    instance: { status: 'pending', note: '' },
    connection: { status: 'pending', note: '' },
  }
}

export function createInitialE01State(): E01ClassState {
  return {
    version: MODULE_VERSION,
    stage: 'prologue',
    prologueBeatIndex: 0,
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
    envChecks: createBlankEnvChecks(),
    lastFocusId: null,
    receipts: [],
  }
}

export function cloneE01State(state: E01ClassState): E01ClassState {
  return {
    ...state,
    circledEvidenceIds: [...state.circledEvidenceIds],
    questions: [state.questions[0], state.questions[1], state.questions[2]],
    envChecks: {
      sqlServer: { ...state.envChecks.sqlServer },
      ssms: { ...state.envChecks.ssms },
      instance: { ...state.envChecks.instance },
      connection: { ...state.envChecks.connection },
    },
    receipts: state.receipts.map((r) => ({
      ...r,
      circledEvidenceIds: [...r.circledEvidenceIds],
      questions: [r.questions[0], r.questions[1], r.questions[2]],
      envChecks: {
        sqlServer: { ...r.envChecks.sqlServer },
        ssms: { ...r.envChecks.ssms },
        instance: { ...r.envChecks.instance },
        connection: { ...r.envChecks.connection },
      },
      completedItems: [...r.completedItems],
      pendingItems: [...r.pendingItems],
    })),
  }
}

const CREDENTIAL_PATTERN =
  /(?:password|passwd|pwd|secret|token|api[_-]?key|access[_-]?key|user\s*id|uid)\s*[:=]|(?:^|\s)sa\s*[:=/]|sk-[a-z0-9]{8,}/i

export function containsSensitiveCredential(text: string): boolean {
  return CREDENTIAL_PATTERN.test(text)
}

export function buildSceneKey(
  classId: string,
  hero: Hero,
  externalSceneVersion: number,
  sceneGeneration: number,
): string {
  return `${classId}:e01:${hero}:${externalSceneVersion}:${sceneGeneration}`
}

export interface HandoffEvaluation {
  status: 'complete' | 'incomplete'
  completedItems: string[]
  pendingItems: string[]
  filledQuestionCount: number
  pendingEnvCount: number
  hasAnyInput: boolean
  fingerprint: string
}

export function evaluateE01Handoff(state: E01ClassState, hero: Hero): HandoffEvaluation {
  const completedItems: string[] = []
  const pendingItems: string[] = []

  if (state.circledEvidenceIds.length > 0) {
    completedItems.push(`已圈选 ${state.circledEvidenceIds.length} 处纸单证据`)
  } else {
    pendingItems.push('尚未圈选纸单证据')
  }

  if (state.currentJudgment) {
    const label = JUDGMENT_OPTIONS.find((j) => j.id === state.currentJudgment)?.title ?? state.currentJudgment
    completedItems.push(`课堂判断：${label}`)
  } else {
    pendingItems.push('尚未选择课堂初步判断')
  }

  if (state.fact.trim()) completedItems.push('已填写已知事实')
  else pendingItems.push('尚未填写已知事实')

  if (state.assumption.trim()) completedItems.push('已填写未证实假设')
  else pendingItems.push('尚未填写未证实假设')

  if (state.missingField.trim()) completedItems.push('已填写待补记字段')
  else pendingItems.push('尚未填写待补记字段')

  const filledQuestionCount = state.questions.filter((q) => q.trim().length > 0).length
  if (filledQuestionCount === 3) {
    completedItems.push('已整理 3 个交给许岚的问题')
  } else {
    pendingItems.push(`交给许岚的三个问题尚缺 ${3 - filledQuestionCount} 项`)
  }

  const pendingEnvCount = ENV_CHECK_ITEMS.filter(
    (item) => state.envChecks[item.id].status === 'pending',
  ).length
  if (pendingEnvCount === 0) {
    completedItems.push('连接环境核对栏已全部人工登记')
  } else {
    pendingItems.push(`连接环境核对栏尚有 ${pendingEnvCount} 项待验（非机房实测）`)
  }

  const coreComplete =
    Boolean(state.currentJudgment) &&
    Boolean(state.fact.trim()) &&
    Boolean(state.assumption.trim()) &&
    Boolean(state.missingField.trim()) &&
    filledQuestionCount === 3

  const hasAnyInput =
    state.circledEvidenceIds.length > 0 ||
    Boolean(state.currentJudgment) ||
    Boolean(state.recheckNote.trim()) ||
    Boolean(state.fact.trim()) ||
    Boolean(state.assumption.trim()) ||
    Boolean(state.missingField.trim()) ||
    filledQuestionCount > 0 ||
    ENV_CHECK_ITEMS.some((i) => state.envChecks[i.id].status !== 'pending' || state.envChecks[i.id].note.trim() !== '')

  const normalized = {
    hero,
    initialJudgment: state.initialJudgment,
    currentJudgment: state.currentJudgment,
    recheckNote: state.recheckNote.trim(),
    circled: [...state.circledEvidenceIds].sort(),
    fact: state.fact.trim(),
    assumption: state.assumption.trim(),
    missingField: state.missingField.trim(),
    questions: state.questions.map((q) => q.trim()),
    envChecks: ENV_CHECK_ITEMS.map((i) => ({
      id: i.id,
      status: state.envChecks[i.id].status,
      note: state.envChecks[i.id].note.trim(),
    })),
  }

  return {
    status: coreComplete ? 'complete' : 'incomplete',
    completedItems,
    pendingItems,
    filledQuestionCount,
    pendingEnvCount,
    hasAnyInput,
    fingerprint: JSON.stringify(normalized),
  }
}

export function createHandoffReceipt(
  classId: string,
  hero: Hero,
  state: E01ClassState,
): { receipt: E01HandoffReceipt; duplicate: boolean } {
  const evaluation = evaluateE01Handoff(state, hero)
  const latest = state.receipts[0]
  if (latest && latest.fingerprint === evaluation.fingerprint) {
    return { receipt: latest, duplicate: true }
  }
  const nextId = state.receipts.length + 1
  const receipt: E01HandoffReceipt = {
    id: nextId,
    submittedAt: new Date().toISOString(),
    classId,
    hero,
    seat: PEOPLE[hero].seat!,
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

export function formatReceiptText(receipt: E01HandoffReceipt): string {
  const heroName = PEOPLE[receipt.hero].name
  const judgmentLabel = (id: JudgmentId | null) =>
    id ? (JUDGMENT_OPTIONS.find((j) => j.id === id)?.title ?? id) : '未选定（待补查）'
  const evidenceLabels = receipt.circledEvidenceIds
    .map((id) => ALL_EVIDENCE.find((e) => e.id === id))
    .filter((e): e is EvidenceToken => Boolean(e))
    .map((e) => `[${e.slip === 'coop' ? '合作社' : '仓库'}] ${e.label}：${e.value}`)

  const envLines = ENV_CHECK_ITEMS.map((item) => {
    const entry = receipt.envChecks[item.id]
    return `- ${item.label}：${ENV_STATUS_LABELS[entry.status]}${entry.note ? `（${entry.note}）` : ''}`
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
    ...(evidenceLabels.length ? evidenceLabels.map((l) => `- ${l}`) : ['- （未圈选）']),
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
    ...(receipt.pendingItems.length ? receipt.pendingItems.map((p) => `- ${p}`) : ['- 无']),
  ].join('\n')
}
