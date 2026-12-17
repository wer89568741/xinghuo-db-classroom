/**
 * 星火数科数据库篇 · AG14 学科插件公共常量、运行口径与安全边界定义
 * 严格对齐 LESSON_CONTRACT_V1.md（ag14.lesson.v1）§0、§4、§5.2
 * 零外部依赖，纯 ESM，浏览器与 Node.js 双端共用。
 *
 * 严格区分三类运行方式标识（严禁混用或伪造实测）：
 * - sandbox-compute      → 沙盒实算（改输入必按真实规则重算）
 * - teaching-simulation  → 教学模拟（流程推演或估算演示，严禁伪造真实性能耗时）
 * - sqlserver-live       → SQL Server 实测（仅经受控后端 db-adapter.mjs 且归属门禁校验通过后返回）
 */

export const EXECUTION_CATEGORIES = Object.freeze({
  SANDBOX_COMPUTE: 'sandbox-compute',
  TEACHING_SIMULATION: 'teaching-simulation',
  SQLSERVER_LIVE: 'sqlserver-live',
});

// 兼容别名
export const EXECUTION_MODES = EXECUTION_CATEGORIES;

export const EXECUTION_LABELS = Object.freeze({
  [EXECUTION_CATEGORIES.SANDBOX_COMPUTE]: '沙盒实算',
  [EXECUTION_CATEGORIES.TEACHING_SIMULATION]: '教学模拟',
  [EXECUTION_CATEGORIES.SQLSERVER_LIVE]: 'SQL Server 实测',
});

export const EXECUTION_BADGES = Object.freeze({
  [EXECUTION_CATEGORIES.SANDBOX_COMPUTE]: {
    executionCategory: EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
    executionLabel: '沙盒实算',
    tag: '[沙盒实算]',
    tone: 'sandbox',
    description: '由内置真实 sql.js SQLite 3.54 WASM 或确定性关系算法实时重算，不触碰外部实库。',
  },
  [EXECUTION_CATEGORIES.TEACHING_SIMULATION]: {
    executionCategory: EXECUTION_CATEGORIES.TEACHING_SIMULATION,
    executionLabel: '教学模拟',
    tag: '[教学模拟]',
    tone: 'sim',
    description: '由受控教学模拟器按规则推演状态或估算代价，用于课堂演示与反例复现。',
  },
  [EXECUTION_CATEGORIES.SQLSERVER_LIVE]: {
    executionCategory: EXECUTION_CATEGORIES.SQLSERVER_LIVE,
    executionLabel: 'SQL Server 实测',
    tag: '[SQL Server 实测]',
    tone: 'live',
    description: '经本机后端 db-adapter.mjs 安全门禁与归属核验后由真实 SQL Server 返回。',
  },
});

export function describeExecutionCategory(category = EXECUTION_CATEGORIES.SANDBOX_COMPUTE) {
  return EXECUTION_BADGES[category] || EXECUTION_BADGES[EXECUTION_CATEGORIES.SANDBOX_COMPUTE];
}

export function withExecutionEnvelope(payload, category = EXECUTION_CATEGORIES.SANDBOX_COMPUTE, extra = {}) {
  const badge = describeExecutionCategory(category);
  return {
    ...payload,
    executionCategory: badge.executionCategory,
    executionLabel: badge.executionLabel,
    modeTag: badge.tag,
    runtimeMode: badge.tag,
    timestamp: new Date().toISOString(),
    ...extra,
  };
}

/**
 * 绝对受保护既有数据库与系统库黑名单（严禁删改、覆盖、改标记、改权限、写入或用 99 清理）
 */
export const PROTECTED_LEGACY_DBS = Object.freeze([
  'XiangNong_Lab',
  'XiangNong_Lab_Full',
  'XiangNong_Lab_Diff',
  'XiangNong_Lab_Time',
  'XN24_01',
]);

export const SYSTEM_DBS = Object.freeze([
  'master',
  'model',
  'msdb',
  'tempdb',
  'resource',
  'distribution',
]);

const PROTECTED_LOWER = new Set(PROTECTED_LEGACY_DBS.map((n) => n.toLowerCase()));
const SYSTEM_LOWER = new Set(SYSTEM_DBS.map((n) => n.toLowerCase()));

export function isProtectedLegacyDb(name) {
  return typeof name === 'string' && PROTECTED_LOWER.has(name.trim().toLowerCase());
}

export function isSystemDb(name) {
  return typeof name === 'string' && SYSTEM_LOWER.has(name.trim().toLowerCase());
}

export function isProtectedOrSystemDb(name) {
  return isProtectedLegacyDb(name) || isSystemDb(name);
}

/**
 * 数据库学科插件标准 Tool ID 注册表（严格对齐 LESSON_CONTRACT_V1.md §4）
 */
export const DB_TOOL_IDS = Object.freeze({
  SSMS: 'db.ssms',
  CONFLICT_SLIPS: 'db.conflict-slips',
  ER_MAPPER: 'db.er-mapper',
  TYPE_BOUNDARY: 'db.type-boundary',
  REL_ALGEBRA: 'db.rel-algebra',
  REL_CALCULUS: 'db.rel-calculus',
  INSTANCE_DIAG: 'db.instance-diag',
  FD_NORM: 'db.fd-norm',
  CURSOR_STEPPER: 'db.cursor-stepper',
  TSQL_LAB: 'db.tsql-lab',
  DUAL_SESSION_TX: 'db.dual-session-tx',
  BACKUP_RESTORE_PERM: 'db.backup-restore-perm',
});

/**
 * 工具目录元信息（供插件注册、课堂壳、文档自动生成使用）
 */
export const DB_TOOL_CATALOG = Object.freeze([
  {
    id: DB_TOOL_IDS.SSMS,
    name: 'SSMS 共享工作台 + 真实 SQL 沙盒实算',
    episodes: ['E08', 'E09', 'E10', 'E12', 'E15', 'E16', 'E17', 'E18', 'E19', 'E20', 'E21', 'E22', 'E23', 'E24'],
    defaultExecutionCategory: EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
    description: '对象资源管理器、多标签 T-SQL 编辑器、语法检查、真实 sql.js 执行、影响行预览、执行计划对比与备份设备选择器。',
  },
  {
    id: DB_TOOL_IDS.CONFLICT_SLIPS,
    name: '冲突单据与可信源比对器',
    episodes: ['E01', 'E02'],
    defaultExecutionCategory: EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
    description: '实时比对多张业务纸单/多份台账版本，检测字段冲突、更新丢失与可信主数据权责矩阵。',
  },
  {
    id: DB_TOOL_IDS.ER_MAPPER,
    name: '交互式 E-R 图编辑器 + 转关系模式 + 样例规则检验器',
    episodes: ['E03', 'E04'],
    defaultExecutionCategory: EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
    description: '可视化维护实体、属性与 1:1/1:N/M:N 联系，自动转关系模式并实算检验一单多品、PK/FK 与历史成交价冻结。',
  },
  {
    id: DB_TOOL_IDS.TYPE_BOUNDARY,
    name: '字段类型/长度/约束边界测试与数据字典生成器',
    episodes: ['E05'],
    defaultExecutionCategory: EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
    description: '边界值实测（溢出、截断、精度漂移、字符集字节数、约束拒写）、逻辑/物理独立性评估与数据字典/DDL 导出。',
  },
  {
    id: DB_TOOL_IDS.REL_ALGEBRA,
    name: '关系代数分步执行器（σ/π/∪/∩/−/⋈）',
    episodes: ['E06'],
    defaultExecutionCategory: EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
    description: '对可编辑输入关系逐步执行选择、投影去重、集合运算（并相容性校验）与连接，实时呈现每步中间关系。',
  },
  {
    id: DB_TOOL_IDS.REL_CALCULUS,
    name: '关系演算安全表达与无界/不等价反例构造器',
    episodes: ['E07'],
    defaultExecutionCategory: EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
    description: '检测开放否定无界公式，实时对比安全表达与误写表达，支持增删反例元组证伪不等价关系演算。',
  },
  {
    id: DB_TOOL_IDS.INSTANCE_DIAG,
    name: '实例/数据库/对象与上下文诊断器',
    episodes: ['E08'],
    defaultExecutionCategory: EXECUTION_CATEGORIES.TEACHING_SIMULATION,
    description: '诊断实例服务、身份验证、目标库上下文（拦截 master/保护库）与只读对象定位，给出可解释排错清单。',
  },
  {
    id: DB_TOOL_IDS.FD_NORM,
    name: '异常复现、FD、闭包 X⁺、候选码、范式与无损分解引擎',
    episodes: ['E11', 'E13', 'E14'],
    defaultExecutionCategory: EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
    description: '复现插入/更新/删除异常，通用求解属性闭包、全部候选码、1NF/2NF/3NF/BCNF 违反项与无损连接伪元组检验。',
  },
  {
    id: DB_TOOL_IDS.CURSOR_STEPPER,
    name: '游标生命周期逐行状态机与集合式对比台',
    episodes: ['E19'],
    defaultExecutionCategory: EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
    description: '逐步演示 DECLARE/OPEN/FETCH NEXT/@@FETCH_STATUS/CLOSE/DEALLOCATE，并与集合式 SQL 结果实时核对。',
  },
  {
    id: DB_TOOL_IDS.TSQL_LAB,
    name: 'T-SQL 变量/类型/表达式/批处理/控制流/存储过程沙盒',
    episodes: ['E20', 'E21', 'E22'],
    defaultExecutionCategory: EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
    description: '实算整数截断、FLOAT 漂移与 DECIMAL 精度、GO 批次作用域 Msg 137、标量函数/控制流、带参存储过程 OUTPUT 与多行 inserted 触发器。',
  },
  {
    id: DB_TOOL_IDS.DUAL_SESSION_TX,
    name: '双会话分步事务、锁阻塞与超时释放引擎',
    episodes: ['E23'],
    defaultExecutionCategory: EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
    description: 'S1/S2 双会话分步执行真实事务，呈现 S/X 锁表、隔离级别差异、阻塞等待、死锁 Msg 1205、超时退出与主动释放自有会话。',
  },
  {
    id: DB_TOOL_IDS.BACKUP_RESTORE_PERM,
    name: '备份恢复链、四库对比与权限演示器',
    episodes: ['E24'],
    defaultExecutionCategory: EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
    description: '四表备份恢复链 LSN 校验、STOPAT 时间点恢复、四库对比、SSMS 逐层备份设备选择器与六步最小权限/REVERT 演示。',
  },
]);

/**
 * 每课次真实 SQL 适用性分类（对齐 LESSON_CONTRACT_V1.md §2.2）
 */
export const LESSON_LIVE_SQL_APPLICABILITY = Object.freeze({
  E01: { applicability: 'not_applicable', rationale: '入职认知与冲突单据核验课，以业务纸单比对为主，不要求写入 SQL Server 实库。' },
  E02: { applicability: 'not_applicable', rationale: '文件管理与集中数据库管理对比课，属概念与权责推演，不适用实库操作。' },
  E03: { applicability: 'not_applicable', rationale: '实体、属性、联系与基数辨认课，以概念建模与样例规则检验为主，不适用实库操作。' },
  E04: { applicability: 'not_applicable', rationale: 'E-R 图绘制与转关系模式课，以逻辑模式转化与一单多品检验为主，不适用实库操作。' },
  E05: { applicability: 'not_applicable', rationale: '字段类型、长度、约束边界与数据字典设计课，以边界试算与字典交付为主，不要求实库接入。' },
  E06: { applicability: 'not_applicable', rationale: '关系代数 σ/π/∪/∩/−/⋈ 分步执行课，属数学关系运算，不适用 SQL Server 实库。' },
  E07: { applicability: 'not_applicable', rationale: '关系演算安全性与反例构造课，属逻辑推演，不适用 SQL Server 实库。' },
  E08: { applicability: 'applicable_pending_live', lessonPrefix: 'XH24_T_E08_', allowWriteOps: false, rationale: '实例/数据库/上下文诊断与只读查询，适用独立隔离环境只读连接检查。' },
  E09: { applicability: 'applicable_pending_live', lessonPrefix: 'XH24_T_E09_', allowWriteOps: true, rationale: '建库建表与主外键/CHECK/UNIQUE 约束拒写实验，适用独立个人练习库实测。' },
  E10: { applicability: 'applicable_pending_live', lessonPrefix: 'XH24_T_E10_', allowWriteOps: true, rationale: '空白独立环境建库建表、无损加列与另一独立环境复跑比对，适用实库隔离实验。' },
  E11: { applicability: 'not_applicable', rationale: '异常复现与函数依赖/属性闭包理论课，不适用实库操作。' },
  E12: { applicability: 'applicable_pending_live', lessonPrefix: 'XH24_T_E12_', allowWriteOps: true, rationale: 'DML 增删改查、影响行预览与隔离事务回滚纠错，适用独立练习库实测。' },
  E13: { applicability: 'not_applicable', rationale: '属性闭包、候选码求解与范式判定理论课，不适用实库操作。' },
  E14: { applicability: 'not_applicable', rationale: '模式分解无损连接与伪元组检验理论课，不适用实库操作。' },
  E15: { applicability: 'applicable_pending_live', lessonPrefix: 'XH24_T_E15_', allowWriteOps: true, rationale: '多表连接、子查询与聚合对比查询，适用独立练习库实测。' },
  E16: { applicability: 'applicable_pending_live', lessonPrefix: 'XH24_T_E16_', allowWriteOps: true, rationale: '单表筛选、排序、NULL 三值逻辑与边界查询，适用独立练习库实测。' },
  E17: { applicability: 'applicable_pending_live', lessonPrefix: 'XH24_T_E17_', allowWriteOps: true, rationale: '多表高级查询与三社月报口径统计，适用独立练习库实测。' },
  E18: { applicability: 'applicable_pending_live', lessonPrefix: 'XH24_T_E18_', allowWriteOps: true, rationale: '视图创建、索引对比与执行计划分析，适用独立练习库实测（真实计划需实库）。' },
  E19: { applicability: 'applicable_pending_live', lessonPrefix: 'XH24_T_E19_', allowWriteOps: true, rationale: '游标生命周期与集合式替代写法核对，适用独立练习库实测。' },
  E20: { applicability: 'applicable_pending_live', lessonPrefix: 'XH24_T_E20_', allowWriteOps: true, rationale: 'T-SQL 变量、类型精度与表达式求值，适用独立练习库实测。' },
  E21: { applicability: 'applicable_pending_live', lessonPrefix: 'XH24_T_E21_', allowWriteOps: true, rationale: 'GO 批处理边界、控制流与用户自定义函数，适用独立练习库实测。' },
  E22: { applicability: 'applicable_pending_live', lessonPrefix: 'XH24_T_E22_', allowWriteOps: true, rationale: '带参存储过程、触发器多行 inserted 与事务一致性校验，适用独立练习库实测。' },
  E23: { applicability: 'applicable_pending_live', lessonPrefix: 'XH24_T_E23_', allowWriteOps: true, rationale: '双会话事务隔离、行锁阻塞、超时退出与释放会话，适用独立练习库实测。' },
  E24: { applicability: 'applicable_pending_live', lessonPrefix: 'XN24_S', allowWriteOps: true, rationale: '四表备份恢复链、STOPAT 时间点恢复与最小权限演示，沿用既有独立空间规范。' },
});
