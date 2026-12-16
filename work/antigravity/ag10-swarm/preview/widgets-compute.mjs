/**
 * 星火数科 · 湘农鲜达（AG10）24 课课堂互动纯函数计算引擎
 * 零外部依赖、零 DOM 依赖、纯 ES Modules，可在浏览器与 Node.js 自动化测试中直接运行。
 *
 * 强制修复基线：
 * - AG10-P1-003 (E17): 分母严格等于实际返回行数（严禁人为替换为 1），全零 INNER JOIN 时返回 0/0 无法计算均值，
 *   清晰区分 4 种业务情景，取消订单金额与 E17/interactions.json 同步一致（默认 60 元）。
 * - AG10-P1-004 (E10): 真实动作状态机驱动，只点 check_tables 绝不改 schema 也不标记加列完成；全 24 课强制三类运行方式标识。
 * - AG10-P1-005 (E11/E13/E14): 按 episodeId 与专属引擎彻底隔离，绝不出现 E13 硬编码串台。
 */

export const RUNTIME_MODES = Object.freeze({
  SANDBOX_LIVE: '[沙盒实时计算]',
  TEACHING_SIM: '[教学模拟与预设推演]',
  SQLSERVER_PENDING: '[SQL Server 真实执行(待实机接入)]',
});

export const EPISODE_WIDGET_META = Object.freeze([
  { episode: 'E01', widgetType: 'e01_onboarding_triage', title: 'E01 · 入职首单字段对齐与连接参数实时核验台', runtimeMode: RUNTIME_MODES.SANDBOX_LIVE, secondaryMode: null, supportsLiveInput: true },
  { episode: 'E02', widgetType: 'excel_version_diff', title: 'E02 · 三份“最终版”台账覆盖回放与权限矩阵', runtimeMode: RUNTIME_MODES.TEACHING_SIM, secondaryMode: null, supportsLiveInput: false },
  { episode: 'E03', widgetType: 'entity_field_classifier', title: 'E03 · 纸单字段归类与历史成交价实时复算台', runtimeMode: RUNTIME_MODES.SANDBOX_LIVE, secondaryMode: null, supportsLiveInput: true },
  { episode: 'E04', widgetType: 'er_to_relation_mapper', title: 'E04 · E-R 图 M:N 转关系模式（PK/FK 与一单多品实算）', runtimeMode: RUNTIME_MODES.SANDBOX_LIVE, secondaryMode: null, supportsLiveInput: true },
  { episode: 'E05', widgetType: 'e05_logical_physical_impact', title: 'E05 · 逻辑设计与物理设计变更影响实时评估器', runtimeMode: RUNTIME_MODES.SANDBOX_LIVE, secondaryMode: null, supportsLiveInput: true },
  { episode: 'E06', widgetType: 'relational_algebra_stepper', title: 'E06 · 关系代数 σ/π/⋈/− 实时运算推演器（找回 COOP_C）', runtimeMode: RUNTIME_MODES.SANDBOX_LIVE, secondaryMode: null, supportsLiveInput: true },
  { episode: 'E07', widgetType: 'e07_relational_calculus_safety', title: 'E07 · 关系演算安全性判定与取消单反例证伪台', runtimeMode: RUNTIME_MODES.SANDBOX_LIVE, secondaryMode: null, supportsLiveInput: true },
  { episode: 'E08', widgetType: 'e08_sqlserver_conn_diag', title: 'E08 · SQL Server 连接环境诊断与排错决策器', runtimeMode: RUNTIME_MODES.TEACHING_SIM, secondaryMode: RUNTIME_MODES.SQLSERVER_PENDING, supportsLiveInput: true },
  { episode: 'E09', widgetType: 'constraint_contrast_lab', title: 'E09 · CHECK 约束 & 外键多组边界写入对照实验台', runtimeMode: RUNTIME_MODES.SANDBOX_LIVE, secondaryMode: RUNTIME_MODES.SQLSERVER_PENDING, supportsLiveInput: true },
  { episode: 'E10', widgetType: 'ddl_schema_evolution_lab', title: 'E10 · 实验二真实 DDL 状态机（建表顺序 / 无损加列 / 幂等复跑）', runtimeMode: RUNTIME_MODES.SANDBOX_LIVE, secondaryMode: RUNTIME_MODES.SQLSERVER_PENDING, supportsLiveInput: true },
  { episode: 'E11', widgetType: 'e11_anomaly_fd_lab', title: 'E11 · 宽表三类异常实测与属性闭包 X⁺ 实时计算器', runtimeMode: RUNTIME_MODES.SANDBOX_LIVE, secondaryMode: null, supportsLiveInput: true },
  { episode: 'E12', widgetType: 'dml_price_guard_lab', title: 'E12 · “全场一元”止损与 DML 事务安全实算沙盒', runtimeMode: RUNTIME_MODES.SANDBOX_LIVE, secondaryMode: RUNTIME_MODES.SQLSERVER_PENDING, supportsLiveInput: true },
  { episode: 'E13', widgetType: 'normalization_workbench', title: 'E13 · 候选码求解与 1NF→2NF→3NF/BCNF 范式分解工作台', runtimeMode: RUNTIME_MODES.SANDBOX_LIVE, secondaryMode: null, supportsLiveInput: true },
  { episode: 'E14', widgetType: 'decomposition_lossless_lab', title: 'E14 · 模式分解无损回连 R₁⋈R₂ 检验与七表定稿工作台', runtimeMode: RUNTIME_MODES.SANDBOX_LIVE, secondaryMode: null, supportsLiveInput: true },
  { episode: 'E15', widgetType: 'e15_multi_query_sandbox', title: 'E15 · 多表查询、子查询与双口径聚合实时沙盒', runtimeMode: RUNTIME_MODES.SANDBOX_LIVE, secondaryMode: null, supportsLiveInput: true },
  { episode: 'E16', widgetType: 'e16_single_table_null_lab', title: 'E16 · 实验四单表查询与三值逻辑 NULL 陷阱实验室', runtimeMode: RUNTIME_MODES.SANDBOX_LIVE, secondaryMode: RUNTIME_MODES.SQLSERVER_PENDING, supportsLiveInput: true },
  { episode: 'E17', widgetType: 'report_metric_comparator', title: 'E17 · 三家合作社月报统计口径实时对比器（150 vs 100）', runtimeMode: RUNTIME_MODES.SANDBOX_LIVE, secondaryMode: RUNTIME_MODES.SQLSERVER_PENDING, supportsLiveInput: true },
  { episode: 'E18', widgetType: 'e18_view_index_sargable_lab', title: 'E18 · 运营视图边界 × 索引扫描代价 × SARGable 改写对比台', runtimeMode: RUNTIME_MODES.SANDBOX_LIVE, secondaryMode: RUNTIME_MODES.SQLSERVER_PENDING, supportsLiveInput: true },
  { episode: 'E19', widgetType: 'e19_cursor_vs_set_lab', title: 'E19 · 跨社退货对账（157→118）游标步进 vs 集合查询实算台', runtimeMode: RUNTIME_MODES.SANDBOX_LIVE, secondaryMode: null, supportsLiveInput: true },
  { episode: 'E20', widgetType: 'e20_tsql_types_precision_lab', title: 'E20 · T-SQL 整数截断、FLOAT 漂移与 DECIMAL 0.01 元尾差试算器', runtimeMode: RUNTIME_MODES.SANDBOX_LIVE, secondaryMode: null, supportsLiveInput: true },
  { episode: 'E21', widgetType: 'tsql_batch_scope_sim', title: 'E21 · T-SQL GO 批次切分词法器与 CASE 退款边界实算台', runtimeMode: RUNTIME_MODES.SANDBOX_LIVE, secondaryMode: RUNTIME_MODES.SQLSERVER_PENDING, supportsLiveInput: true },
  { episode: 'E22', widgetType: 'e22_proc_trigger_lab', title: 'E22 · 存储过程防双扣（OUTPUT）与多行 inserted 触发器对账沙盒', runtimeMode: RUNTIME_MODES.SANDBOX_LIVE, secondaryMode: RUNTIME_MODES.SQLSERVER_PENDING, supportsLiveInput: true },
  { episode: 'E23', widgetType: 'concurrency_dual_session', title: 'E23 · 双会话并发争抢“最后一箱”时序步进器（5箱/4单基准）', runtimeMode: RUNTIME_MODES.TEACHING_SIM, secondaryMode: RUNTIME_MODES.SQLSERVER_PENDING, supportsLiveInput: true },
  { episode: 'E24', widgetType: 'e24_backup_restore_security_lab', title: 'E24 · 四表 XiangNong_Lab 备份恢复链校验与最小权限矩阵台', runtimeMode: RUNTIME_MODES.SANDBOX_LIVE, secondaryMode: RUNTIME_MODES.SQLSERVER_PENDING, supportsLiveInput: true },
]);

export const WIDGET_CATALOG = EPISODE_WIDGET_META.map((m) => ({
  episode: m.episode,
  widgetType: m.widgetType,
  title: m.title,
  verificationLabel: m.runtimeMode,
  runtimeMode: m.runtimeMode,
  secondaryMode: m.secondaryMode,
}));

export const EPISODE_WIDGET_MAP = Object.freeze(
  Object.fromEntries(EPISODE_WIDGET_META.map((m) => [m.episode, m.widgetType])),
);

export function getWidgetMeta(episodeIdOrType) {
  const key = String(episodeIdOrType || '').trim();
  const upper = key.toUpperCase();
  return (
    EPISODE_WIDGET_META.find((m) => m.episode === upper) ||
    EPISODE_WIDGET_META.find((m) => m.widgetType === key) ||
    null
  );
}

/**
 * 规范化课次默认组件解析：
 * 优先按 AG10 24 课专属映射返回，确保 E10 不退化为静态卡片流、E11/E14 不串台 E13。
 */
export function resolveWidgetType(episodeId, interactionsData) {
  const ep = String(episodeId || interactionsData?.episodeId || '').toUpperCase();
  if (ep && EPISODE_WIDGET_MAP[ep]) {
    return EPISODE_WIDGET_MAP[ep];
  }
  const declared = interactionsData?.primaryWidget?.widgetType;
  if (declared && EPISODE_WIDGET_META.some((m) => m.widgetType === declared)) {
    return declared;
  }
  return 'seven_step_card_flow';
}

export function normalizeRuntimeMode(rawMode, isLiveEngine = false) {
  if (!isLiveEngine) return RUNTIME_MODES.TEACHING_SIM;
  if (rawMode === RUNTIME_MODES.SQLSERVER_PENDING) return RUNTIME_MODES.SQLSERVER_PENDING;
  return RUNTIME_MODES.SANDBOX_LIVE;
}

function toFiniteNumber(val, fallback = 0) {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function clampNonNeg(val, max = 1e9) {
  const n = toFiniteNumber(val, 0);
  if (n < 0) return 0;
  if (n > max) return max;
  return n;
}

function round2(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/* ============================================================================
 * E01: 入职首单字段对齐与连接参数实时核验台
 * ============================================================================ */
export function computeE01Onboarding(input = {}) {
  const server = String(input.server ?? '.\\SQLEXPRESS').trim();
  const database = String(input.database ?? 'XN_Stu01').trim();
  const authMode = String(input.authMode ?? 'windows');
  const slips = Array.isArray(input.slips) && input.slips.length
    ? input.slips
    : [
        { orderId: 'ORD-001', customer: '陈明远', item: '黔阳冰糖橙', qty: 5, unitPrice: 38 },
        { orderId: 'ORD-002', customer: '陈志强', item: '麻阳冰糖橙礼盒', qty: 3, unitPrice: 58 },
      ];

  const PROTECTED = new Set(['master', 'model', 'msdb', 'tempdb', 'xiangnong_lab', 'xiangnong_lab_full', 'xiangnong_lab_diff', 'xiangnong_lab_time', 'xn24_01']);
  const errors = [];
  if (!server) errors.push('服务器实例名不能为空');
  if (!database) errors.push('目标数据库名不能为空');
  if (PROTECTED.has(database.toLowerCase())) {
    errors.push(`禁止在系统库或保护基线库 "${database}" 中直接练习，请切换为个人练习库（如 XN_Stu01）`);
  }
  if (authMode === 'sql' && !String(input.username || '').trim()) {
    errors.push('SQL Server 身份验证必须填写登录名');
  }

  let totalQty = 0;
  let totalAmount = 0;
  const duplicateIds = [];
  const seen = new Set();
  for (const s of slips) {
    const id = String(s.orderId || '').trim();
    if (seen.has(id)) duplicateIds.push(id);
    seen.add(id);
    const q = clampNonNeg(s.qty);
    const p = clampNonNeg(s.unitPrice);
    totalQty += q;
    totalAmount += q * p;
    if (!id) errors.push('存在缺少订单号的纸单记录');
    if (toFiniteNumber(s.qty, 0) <= 0) errors.push(`订单 ${id || '(空)'} 数量必须大于 0`);
  }
  if (duplicateIds.length) {
    errors.push(`发现重复订单号：${[...new Set(duplicateIds)].join('、')}`);
  }

  return {
    runtimeMode: RUNTIME_MODES.SANDBOX_LIVE,
    ready: errors.length === 0,
    server,
    database,
    authMode,
    slipCount: slips.length,
    totalQty,
    totalAmount: round2(totalAmount),
    duplicateIds: [...new Set(duplicateIds)],
    errors,
  };
}

/* ============================================================================
 * E02: 三份“最终版”台账版本差异计算与权限评分
 * ============================================================================ */
export function computeE02ExcelDiff(versions, stepIdx = 0, answers = {}, permissionQuestions = []) {
  const safeVersions = Array.isArray(versions) && versions.length ? versions : [];
  const clampedIdx = Math.max(0, Math.min(safeVersions.length - 1, Number(stepIdx) || 0));
  const cur = safeVersions[clampedIdx] || { id: 'empty', rows: [] };
  const prev = clampedIdx > 0 ? safeVersions[clampedIdx - 1] : null;
  const base = safeVersions[0] || null;

  const overwrittenCells = [];
  const changedCells = [];
  const missingRows = [];

  if (prev) {
    for (const row of cur.rows || []) {
      const prevRow = (prev.rows || []).find((r) => r.orderId && r.orderId === row.orderId);
      const baseRow = (base?.rows || []).find((r) => r.orderId && r.orderId === row.orderId);
      if (!prevRow) continue;
      for (const key of Object.keys(row)) {
        if (row[key] !== prevRow[key]) {
          if (clampedIdx === safeVersions.length - 1 && baseRow && row[key] === baseRow[key] && prevRow[key] !== baseRow[key]) {
            overwrittenCells.push({ orderId: row.orderId, field: key, lostValue: prevRow[key], revertedTo: row[key] });
          } else {
            changedCells.push({ orderId: row.orderId, field: key, from: prevRow[key], to: row[key] });
          }
        }
      }
    }
    for (const pr of prev.rows || []) {
      if (pr.orderId && !(cur.rows || []).some((cr) => cr.orderId === pr.orderId)) {
        missingRows.push(pr);
      }
    }
  }

  let permCorrect = 0;
  let permAnswered = 0;
  for (const q of permissionQuestions || []) {
    if (answers[q.id] !== undefined) {
      permAnswered += 1;
      const expected = Number.isInteger(q.answerIndex) ? q.answerIndex : 0;
      if (answers[q.id] === expected) permCorrect += 1;
    }
  }

  return {
    runtimeMode: RUNTIME_MODES.TEACHING_SIM,
    stepIdx: clampedIdx,
    currentVersionId: cur.id,
    lostUpdateDetected: overwrittenCells.length > 0 || missingRows.length > 0,
    overwrittenCells,
    changedCells,
    missingRows,
    permAnswered,
    permCorrect,
    permTotal: (permissionQuestions || []).length,
  };
}

/* ============================================================================
 * E03: 纸单字段归类与历史成交价冻结复算
 * ============================================================================ */
export function computeE03EntityPrice(fields = [], placed = {}, priceConfig = {}) {
  const total = fields.length;
  const assigned = fields.filter((f) => Boolean(placed[f.id])).length;
  const correct = fields.filter((f) => placed[f.id] === f.targetEntity).length;

  const historyDealPrice = clampNonNeg(priceConfig.historyDealPrice ?? 38);
  const currentListPrice = clampNonNeg(priceConfig.currentListPrice ?? (priceConfig.priceHiked ? 45 : 38));
  const qty = clampNonNeg(priceConfig.qty ?? 5);
  const dealPriceInOrderItem = placed.f12 ? placed.f12 === '订单明细' : Boolean(priceConfig.dealPriceFrozen ?? true);

  const trueBill = round2(historyDealPrice * qty);
  const computedBill = round2((dealPriceInOrderItem ? historyDealPrice : currentListPrice) * qty);
  const distortion = round2(computedBill - trueBill);

  return {
    runtimeMode: RUNTIME_MODES.SANDBOX_LIVE,
    assigned,
    correct,
    total,
    allCorrect: total > 0 && correct === total,
    historyDealPrice,
    currentListPrice,
    qty,
    dealPriceInOrderItem,
    trueBill,
    computedBill,
    distortion,
    hasPriceDistortion: distortion !== 0,
  };
}

/* ============================================================================
 * E04: E-R 图 M:N 转关系模式（PK/FK 与一单多品实算状态机）
 * ============================================================================ */
export const E04_SCHEMA_DEF = [
  { table: 'Customer（顾客）', cols: [{ name: 'CustomerID', expected: 'PK' }, { name: 'CustomerName', expected: 'NONE' }] },
  { table: 'Cooperative（合作社）', cols: [{ name: 'CoopID', expected: 'PK' }, { name: 'CoopName', expected: 'NONE' }] },
  { table: 'Product（商品）', cols: [{ name: 'ProductID', expected: 'PK' }, { name: 'ProductName', expected: 'NONE' }, { name: 'CoopID', expected: 'FK' }] },
  { table: 'Orders（订单）', cols: [{ name: 'OrderID', expected: 'PK' }, { name: 'CustomerID', expected: 'FK' }, { name: 'OrderDate', expected: 'NONE' }] },
  {
    table: 'OrderItem（订单明细 · M:N联系转化表）',
    cols: [
      { name: 'OrderID', expected: 'PK+FK' },
      { name: 'ProductID', expected: 'PK+FK' },
      { name: 'Quantity', expected: 'NONE' },
      { name: 'DealPrice', expected: 'NONE' },
    ],
  },
];

export function createE04ErState() {
  const userTags = {};
  for (const t of E04_SCHEMA_DEF) {
    for (const c of t.cols) {
      userTags[`${t.table}.${c.name}`] = 'NONE';
    }
  }
  return {
    mode: 'bridge',
    userTags,
    validProducts: ['P1', 'P2', 'P3', 'P4'],
    validOrders: ['O101', 'O102'],
    orderItems: [
      { orderId: 'O101', productId: 'P1', productName: '黔阳冰糖橙', qty: 2, price: 38 },
      { orderId: 'O101', productId: 'P2', productName: '麻阳冰糖橙礼盒', qty: 1, price: 58 },
      { orderId: 'O102', productId: 'P1', productName: '黔阳冰糖橙', qty: 3, price: 38 },
    ],
    checkedKeys: false,
    lastResult: { ok: true, message: '等待测试一单多品写入或标定 PK/FK。' },
  };
}

export function applyE04Action(state, action) {
  const next = {
    ...state,
    userTags: { ...state.userTags },
    orderItems: state.orderItems.map((r) => ({ ...r })),
  };
  if (action.type === 'set_mode') {
    next.mode = action.mode === 'direct' ? 'direct' : 'bridge';
    next.lastResult = { ok: true, message: next.mode === 'direct' ? '已切换至错误直连模式（无 OrderItem 中间表）。' : '已切换至正确 OrderItem 中间表模式。' };
    return next;
  }
  if (action.type === 'cycle_tag') {
    const cycle = ['NONE', 'PK', 'FK', 'PK+FK'];
    const cur = next.userTags[action.key] || 'NONE';
    next.userTags[action.key] = cycle[(cycle.indexOf(cur) + 1) % cycle.length];
    next.checkedKeys = false;
    return next;
  }
  if (action.type === 'fill_keys') {
    for (const t of E04_SCHEMA_DEF) {
      for (const c of t.cols) next.userTags[`${t.table}.${c.name}`] = c.expected;
    }
    next.checkedKeys = true;
    next.lastResult = { ok: true, message: '已标出全部标准 PK/FK。' };
    return next;
  }
  if (action.type === 'check_keys') {
    next.checkedKeys = true;
    return next;
  }
  if (action.type === 'insert_item') {
    const orderId = String(action.orderId || '').trim();
    const productId = String(action.productId || '').trim();
    const productName = String(action.productName || productId).trim();
    const qty = toFiniteNumber(action.qty, 0);
    const price = toFiniteNumber(action.price, 0);

    if (next.mode === 'direct') {
      next.lastResult = { ok: false, code: 'DIRECT_MN_BLOCK', message: '❌ 错误直连模式下 Orders 表无法记录一单多品，请先拆分 OrderItem 中间表。' };
      return next;
    }
    if (!next.validOrders.includes(orderId)) {
      next.lastResult = { ok: false, code: 'FK_ORDER_FAIL', message: `❌ 外键拦截：Orders 表中不存在 OrderID=${orderId}。` };
      return next;
    }
    if (!next.validProducts.includes(productId)) {
      next.lastResult = { ok: false, code: 'FK_PRODUCT_FAIL', message: `❌ 外键拦截：Product 表中不存在 ProductID=${productId}，参照完整性拒绝写入！` };
      return next;
    }
    if (qty <= 0 || price < 0) {
      next.lastResult = { ok: false, code: 'CHECK_FAIL', message: '❌ 域约束拦截：数量必须 > 0 且单价不能为负。' };
      return next;
    }
    if (next.orderItems.some((x) => x.orderId === orderId && x.productId === productId)) {
      next.lastResult = { ok: false, code: 'PK_DUPLICATE', message: `❌ 实体完整性拦截：复合主码 (${orderId}, ${productId}) 已存在！` };
      return next;
    }
    next.orderItems.push({ orderId, productId, productName, qty, price });
    next.lastResult = { ok: true, code: 'INSERT_OK', message: `✅ 写入成功：订单 ${orderId} 新增明细 (${productId} ${productName})。` };
    return next;
  }
  if (action.type === 'reset') return createE04ErState();
  return next;
}

/* ============================================================================
 * E05: 逻辑设计与物理设计变更影响实时评估器
 * ============================================================================ */
export function computeE05DesignImpact(changes = {}) {
  const items = [
    { id: 'add_index', layer: 'physical', label: '在 Orders(OrderTime) 新建非聚集索引', breaksLogical: false, breaksAppSql: false, perfDelta: -68 },
    { id: 'move_filegroup', layer: 'physical', label: '迁移历史订单表至独立文件组/SSD', breaksLogical: false, breaksAppSql: false, perfDelta: -25 },
    { id: 'compress_page', layer: 'physical', label: '启用 PAGE 数据页压缩', breaksLogical: false, breaksAppSql: false, perfDelta: -10 },
    { id: 'rename_col', layer: 'logical', label: '将 Product.UnitPrice 直接改名为 ListPrice（未建视图兼容）', breaksLogical: true, breaksAppSql: true, perfDelta: 0 },
    { id: 'split_table_with_view', layer: 'logical', label: '拆分表结构并通过外模式视图保持旧查询接口', breaksLogical: true, breaksAppSql: false, perfDelta: 5 },
    { id: 'drop_fk_col', layer: 'logical', label: '删除 Orders.CustomerID 外键列', breaksLogical: true, breaksAppSql: true, perfDelta: 0 },
  ];

  const selected = items.filter((it) => Boolean(changes[it.id]));
  const physicalChanges = selected.filter((it) => it.layer === 'physical');
  const logicalChanges = selected.filter((it) => it.layer === 'logical');
  const brokenApps = selected.filter((it) => it.breaksAppSql);
  const baseQueryMs = 200;
  const estQueryMs = Math.max(15, Math.round(baseQueryMs * (1 + selected.reduce((s, x) => s + x.perfDelta, 0) / 100)));

  return {
    runtimeMode: RUNTIME_MODES.SANDBOX_LIVE,
    selectedCount: selected.length,
    physicalCount: physicalChanges.length,
    logicalCount: logicalChanges.length,
    physicalIndependenceHeld: physicalChanges.every((x) => !x.breaksAppSql),
    logicalIndependenceHeld: brokenApps.length === 0,
    brokenChanges: brokenApps.map((x) => x.label),
    estQueryMs,
    verdict:
      selected.length === 0
        ? '请勾选至少一项物理或逻辑变更，实时观察三层模式独立性与查询耗时变化。'
        : brokenApps.length === 0
          ? `✅ 外部应用 SQL 保持兼容（物理独立性=${physicalChanges.length > 0 ? '已验证' : '未触发'}，逻辑独立性=保持），预估查询耗时 ${estQueryMs} ms。`
          : `❌ 发现 ${brokenApps.length} 项破坏性逻辑变更导致上层应用 SQL 报错，必须通过外模式视图或同步改造应用代码！`,
  };
}

/* ============================================================================
 * E06: 关系代数 σ / π / ⋈ / − 实时运算推演引擎
 * ============================================================================ */
export function computeE06RelationalAlgebra(baseRelations = {}, mode = 'right_difference', stepIdx = 0) {
  const coops = Array.isArray(baseRelations.Cooperative) && baseRelations.Cooperative.length
    ? baseRelations.Cooperative
    : [
        { CoopID: 'COOP_A', CoopName: '桥头合作社', County: '黔阳县' },
        { CoopID: 'COOP_B', CoopName: '青溪合作社', County: '麻阳县' },
        { CoopID: 'COOP_C', CoopName: '山南合作社', County: '通道县' },
      ];
  const products = Array.isArray(baseRelations.Product) && baseRelations.Product.length
    ? baseRelations.Product
    : [
        { ProductID: 'P1', ProductName: '黔阳冰糖橙', CoopID: 'COOP_A', OnSale: '在售' },
        { ProductID: 'P2', ProductName: '麻阳冰糖橙礼盒', CoopID: 'COOP_B', OnSale: '在售' },
        { ProductID: 'P4', ProductName: '山南生态蜜柚', CoopID: 'COOP_C', OnSale: '在售' },
      ];
  const orders = Array.isArray(baseRelations.OrderPaid) && baseRelations.OrderPaid.length
    ? baseRelations.OrderPaid
    : [
        { OrderID: 'O1', ProductID: 'P1', Status: 'Paid', Amount: 100 },
        { OrderID: 'O2', ProductID: 'P2', Status: 'Paid', Amount: 200 },
        { OrderID: 'O3', ProductID: 'P4', Status: 'Cancelled', Amount: 60 },
      ];

  // 实时执行 σ, ⋈, π, −
  const paidOrders = orders.filter((o) => String(o.Status) === 'Paid' || String(o.Status) === '已支付');
  const joined = [];
  for (const o of paidOrders) {
    const p = products.find((pr) => pr.ProductID === o.ProductID);
    if (p) {
      joined.push({
        OrderID: o.OrderID,
        ProductID: o.ProductID,
        ProductName: p.ProductName,
        CoopID: p.CoopID,
        Amount: o.Amount,
      });
    }
  }
  const soldCoopIds = [...new Set(joined.map((r) => r.CoopID))];
  const soldCoopRows = soldCoopIds.map((id) => ({ CoopID: id }));
  const allCoopRows = coops.map((c) => ({ CoopID: c.CoopID, CoopName: c.CoopName }));
  const diffRows = coops
    .filter((c) => !soldCoopIds.includes(c.CoopID))
    .map((c) => ({ CoopID: c.CoopID, CoopName: c.CoopName, Verdict: '零成交待回访' }));

  const wrongSteps = [
    { op: 'σ 选择', formula: "σ_{Status='Paid'}(Orders)", rows: paidOrders, note: `筛出有效已支付订单共 ${paidOrders.length} 笔，取消/未付订单被排除。` },
    { op: '⋈ 自然连接', formula: "σ_{Status='Paid'}(Orders) ⋈ Product", rows: joined, note: `与 Product 自然连接得到 ${joined.length} 行，无已支付单的商品不会出现。` },
    { op: 'π 投影', formula: "π_{CoopID}(σ_{Status='Paid'}(Orders) ⋈ Product)", rows: soldCoopRows, note: `仅保留有成交的 ${soldCoopRows.length} 家合作社，漏掉 ${diffRows.length} 家零成交社！` },
  ];

  const rightSteps = [
    { op: 'π 投影（全集 R）', formula: 'R = π_{CoopID,CoopName}(Cooperative)', rows: allCoopRows, note: `先从主表提取全部 ${allCoopRows.length} 家签约合作社作为全集 R。` },
    { op: 'σ 选择', formula: "S1 = σ_{Status='Paid'}(Orders)", rows: paidOrders, note: `筛出有效已支付订单共 ${paidOrders.length} 笔。` },
    { op: '⋈ 连接 + π 投影（已成交 S）', formula: "S = π_{CoopID}(σ_{Status='Paid'}(Orders) ⋈ Product)", rows: soldCoopRows, note: `求出本月已成交合作社集合 S（${soldCoopRows.length} 家）。` },
    { op: '− 差运算（R − S）', formula: 'Result = π_{CoopID}(Cooperative) − π_{CoopID}(σ_{Status="Paid"}(Orders) ⋈ Product)', rows: diffRows, note: diffRows.length ? `差集精准找回 ${diffRows.length} 家零成交社：${diffRows.map((d) => d.CoopID).join('、')}！` : '本月全部签约合作社均有有效成交，差集为空 ∅。' },
  ];

  const steps = (mode === 'wrong_order_first' ? wrongSteps : rightSteps).map((s) => ({
    ...s,
    hasCoopC: s.rows.some((r) => Object.values(r).some((v) => String(v).includes('COOP_C'))),
  }));
  const idx = Math.max(0, Math.min(steps.length - 1, Number(stepIdx) || 0));

  return {
    runtimeMode: RUNTIME_MODES.SANDBOX_LIVE,
    mode,
    stepIdx: idx,
    steps,
    currentStep: steps[idx],
    soldCoopIds,
    zeroCoopIds: diffRows.map((r) => r.CoopID),
  };
}

/* ============================================================================
 * E07: 关系演算安全性判定与取消单反例证伪台
 * ============================================================================ */
export function computeE07CalculusSafety(orders = [], options = {}) {
  const list = Array.isArray(orders) && orders.length
    ? orders
    : [
        { OrderID: 'O1', CoopID: 'COOP_A', Status: 'Paid', Amount: 100 },
        { OrderID: 'O2', CoopID: 'COOP_B', Status: 'Paid', Amount: 200 },
        { OrderID: 'O3', CoopID: 'COOP_C', Status: 'Cancelled', Amount: 60 },
      ];
  const formulaType = options.formulaType || 'safe_not_exists';
  const coops = ['COOP_A', 'COOP_B', 'COOP_C'];

  if (formulaType === 'unsafe_open_negation') {
    return {
      runtimeMode: RUNTIME_MODES.SANDBOX_LIVE,
      formulaType,
      isSafe: false,
      formula: '{ t | ¬(t ∈ Orders) }',
      resultCount: Infinity,
      matchedCoops: [],
      verdict: '❌ 不安全演算公式：未限定域范围，不在 Orders 中的元组有无穷多个，DBMS 无法有限求值！',
    };
  }
  if (formulaType === 'wrong_status_negation') {
    // 误写：存在非 Paid 订单的合作社（无法发现根本没下过单的合作社，且若某社既有 Paid 又有 Cancelled 会误判！）
    const matched = coops.filter((cid) => list.some((o) => o.CoopID === cid && o.Status !== 'Paid'));
    return {
      runtimeMode: RUNTIME_MODES.SANDBOX_LIVE,
      formulaType,
      isSafe: true,
      formula: "{ c.CoopID | c ∈ Cooperative ∧ ∃o ∈ Orders (o.CoopID = c.CoopID ∧ o.Status ≠ 'Paid') }",
      resultCount: matched.length,
      matchedCoops: matched,
      verdict: `⚠ 语法安全但业务语义错误：仅找到有“非已支付单”的合作社（${matched.join('、') || '无'}），会漏掉无任何订单的合作社，也会误报既有已支付又有取消单的合作社！`,
    };
  }
  // safe_not_exists: 正确安全公式
  const matched = coops.filter((cid) => !list.some((o) => o.CoopID === cid && o.Status === 'Paid'));
  return {
    runtimeMode: RUNTIME_MODES.SANDBOX_LIVE,
    formulaType: 'safe_not_exists',
    isSafe: true,
    formula: "{ c.CoopID | c ∈ Cooperative ∧ ¬∃o ∈ Orders (o.CoopID = c.CoopID ∧ o.Status = 'Paid') }",
    resultCount: matched.length,
    matchedCoops: matched,
    verdict: matched.length
      ? `✅ 安全且等价于关系代数差运算：精准锁定无有效已支付单的合作社（${matched.join('、')}）。`
      : '✅ 安全公式求值完毕：当前所有合作社均存在已支付订单，零成交名单为空 ∅。',
  };
}

/* ============================================================================
 * E08: SQL Server 连接环境诊断与排错决策器
 * ============================================================================ */
export function computeE08ConnectionDiag(params = {}) {
  const serviceRunning = params.serviceRunning !== false;
  const instanceName = String(params.instanceName ?? '.\\SQLEXPRESS').trim();
  const authType = String(params.authType ?? 'windows');
  const targetDb = String(params.targetDb ?? 'XN_Stu01').trim();
  const issues = [];
  if (!serviceRunning) issues.push({ code: 'SVC_STOPPED', fix: '打开 SQL Server 配置管理器，启动 SQL Server (SQLEXPRESS) 服务。' });
  if (!instanceName) issues.push({ code: 'EMPTY_INSTANCE', fix: '填写本机实例名（如 .\\SQLEXPRESS 或 localhost）。' });
  if (authType === 'sql' && !params.hasPassword) issues.push({ code: 'LOGIN_FAILED_18456', fix: '错误 18456：检查登录名密码或切换为 Windows 身份验证。' });
  if (['master', 'model', 'msdb', 'tempdb', 'xiangnong_lab'].includes(targetDb.toLowerCase())) {
    issues.push({ code: 'WRONG_TARGET_DB', fix: `当前选中 "${targetDb}"，严禁在系统库/基线库练习，请先执行 USE 个人练习库。` });
  }
  return {
    runtimeMode: RUNTIME_MODES.TEACHING_SIM,
    secondaryMode: RUNTIME_MODES.SQLSERVER_PENDING,
    connected: issues.length === 0,
    issues,
    summary: issues.length === 0
      ? `✅ 模拟诊断通过：实例 ${instanceName} 已就绪，目标个人库 ${targetDb} 安全可用（真实连接请以机房 SSMS 实测为准）。`
      : `❌ 发现 ${issues.length} 项连接/环境阻塞，请按排错清单逐项修复。`,
  };
}

/* ============================================================================
 * E09: CHECK 约束 & 外键多组写入对照实验台
 * ============================================================================ */
export function createE09ConstraintState(opts = {}) {
  const initialStock = toFiniteNumber(opts.initialStock, 5);
  const customers = Array.isArray(opts.customers) && opts.customers.length ? [...opts.customers] : ['C1', 'C2'];
  const freshDb = () => ({
    stock: initialStock,
    orders: [
      { OrderID: 1, CustomerID: 'C1' },
      { OrderID: 2, CustomerID: 'C2' },
      { OrderID: 3, CustomerID: 'C1' },
      { OrderID: 4, CustomerID: 'C2' },
    ],
    lastMsg: '等待执行写入测试……',
    lastAccepted: null,
  });
  return {
    initialStock,
    customers,
    checkStrictGtZero: false,
    plain: freshDb(),
    guarded: freshDb(),
    history: [],
    lastCase: null,
  };
}

export function applyE09Action(state, action) {
  if (action.type === 'reset') return createE09ConstraintState({ initialStock: state.initialStock, customers: state.customers });
  const next = {
    ...state,
    customers: [...state.customers],
    plain: { ...state.plain, orders: state.plain.orders.map((o) => ({ ...o })) },
    guarded: { ...state.guarded, orders: state.guarded.orders.map((o) => ({ ...o })) },
    history: [...state.history],
  };
  if (action.type === 'toggle_bound') {
    next.checkStrictGtZero = !next.checkStrictGtZero;
    return next;
  }
  if (action.type === 'run_stock') {
    const val = toFiniteNumber(action.value, NaN);
    if (!Number.isFinite(val)) {
      next.guarded.lastAccepted = false;
      next.guarded.lastMsg = '❌ 输入非法：库存必须为有效数值。';
      return next;
    }
    next.plain.stock = val;
    next.plain.lastAccepted = true;
    next.plain.lastMsg = `✅ (1 row affected) 无约束库直接将 P1 库存改写为 ${val} 箱！`;

    const ok = next.checkStrictGtZero ? val > 0 : val >= 0;
    if (ok) {
      next.guarded.stock = val;
      next.guarded.lastAccepted = true;
      next.guarded.lastMsg = `✅ (1 row affected) 满足 ${next.checkStrictGtZero ? 'CHECK (Stock > 0)' : 'CHECK (Stock >= 0)'}，P1 库存更新为 ${val} 箱。`;
    } else {
      next.guarded.lastAccepted = false;
      next.guarded.lastMsg = `❌ Msg 547 拦截：与 CHECK 约束 ${next.checkStrictGtZero ? '(Stock > 0)' : '(Stock >= 0)'} 冲突，P1 保持 ${next.guarded.stock} 箱！`;
    }
    next.lastCase = { kind: 'stock', value: val, label: action.label || `库存写入(${val})` };
    next.history.unshift({ label: next.lastCase.label, plainStock: next.plain.stock, guardedStock: next.guarded.stock, guardedOk: next.guarded.lastAccepted });
    if (next.history.length > 8) next.history.pop();
    return next;
  }
  if (action.type === 'run_order') {
    const cid = String(action.customerId || '').trim();
    const pNextId = Math.max(0, ...next.plain.orders.map((o) => o.OrderID)) + 1;
    next.plain.orders.push({ OrderID: pNextId, CustomerID: cid || '(NULL)' });
    next.plain.lastAccepted = true;
    next.plain.lastMsg = `✅ (1 row affected) 无外键库写入订单 #${pNextId}（客户 ${cid || 'NULL'}${next.customers.includes(cid) ? '' : ' · 孤儿订单！'}）。`;

    if (next.customers.includes(cid)) {
      const gNextId = Math.max(0, ...next.guarded.orders.map((o) => o.OrderID)) + 1;
      next.guarded.orders.push({ OrderID: gNextId, CustomerID: cid });
      next.guarded.lastAccepted = true;
      next.guarded.lastMsg = `✅ (1 row affected) 客户 ${cid} 存在，外键放行写入订单 #${gNextId}。`;
    } else {
      next.guarded.lastAccepted = false;
      next.guarded.lastMsg = `❌ Msg 547 拦截：INSERT 与 FOREIGN KEY 约束 "FK_Orders_Customer" 冲突，客户 "${cid || 'NULL'}" 不存在！`;
    }
    next.lastCase = { kind: 'order', value: cid, label: action.label || `客户下单(${cid || 'NULL'})` };
    next.history.unshift({ label: next.lastCase.label, plainStock: next.plain.stock, guardedStock: next.guarded.stock, guardedOk: next.guarded.lastAccepted });
    if (next.history.length > 8) next.history.pop();
    return next;
  }
  return next;
}

/* ============================================================================
 * E10 (AG10-P1-004 核心修复): 实验二真实 DDL 动作状态机
 * 铁律：只点 check_tables 绝不修改 schema，也不得显示加字段成功或标记步骤完成！
 * ============================================================================ */
export function createE10SchemaState(opts = {}) {
  return {
    dbName: String(opts.dbName || 'XN_Stu01_Lab02'),
    tablesCreated: false,
    schema: {
      Product: { exists: false, columns: [] },
      Customer: { exists: false, columns: [] },
      Orders: { exists: false, columns: [] },
      OrderItem: { exists: false, columns: [] },
    },
    rows: {
      Product: [],
      Customer: [],
      Orders: [],
      OrderItem: [],
    },
    completedSteps: {
      create_tables: false,
      seed_customers: false,
      seed_orders: false,
      alter_add_origin: false,
      backfill_origin: false,
      verify_three_tables: false,
      peer_replay_test: false,
      orderitem_migration: false,
    },
    peerReplayCount: 0,
    lastAction: 'init',
    lastResult: {
      ok: true,
      code: 'INIT_EMPTY',
      message: '个人空练习库已初始化：尚未建表，请按真实顺序执行 DDL 与 DML。',
    },
    log: [],
  };
}

export function applyE10Action(state, action) {
  if (action.type === 'reset') return createE10SchemaState({ dbName: state.dbName });

  const next = {
    ...state,
    schema: {
      Product: { exists: state.schema.Product.exists, columns: [...state.schema.Product.columns] },
      Customer: { exists: state.schema.Customer.exists, columns: [...state.schema.Customer.columns] },
      Orders: { exists: state.schema.Orders.exists, columns: [...state.schema.Orders.columns] },
      OrderItem: { exists: state.schema.OrderItem.exists, columns: [...state.schema.OrderItem.columns] },
    },
    rows: {
      Product: state.rows.Product.map((r) => ({ ...r })),
      Customer: state.rows.Customer.map((r) => ({ ...r })),
      Orders: state.rows.Orders.map((r) => ({ ...r })),
      OrderItem: state.rows.OrderItem.map((r) => ({ ...r })),
    },
    completedSteps: { ...state.completedSteps },
    log: [...state.log],
  };

  const record = (ok, code, message) => {
    next.lastAction = action.type;
    next.lastResult = { ok, code, message };
    next.log.unshift({ action: action.type, ok, code, message });
    if (next.log.length > 10) next.log.pop();
    return next;
  };

  switch (action.type) {
    case 'create_tables': {
      if (next.tablesCreated) {
        return record(true, 'TABLES_ALREADY_EXIST', 'ℹ 幂等守卫生效：Product / Customer / Orders 三表已存在，跳过重复建表，保留现有数据。');
      }
      next.tablesCreated = true;
      next.schema.Product = { exists: true, columns: ['ProductID', 'ProductName', 'Stock'] };
      next.schema.Customer = { exists: true, columns: ['CustomerID', 'CustomerName'] };
      next.schema.Orders = { exists: true, columns: ['OrderID', 'CustomerID', 'ProductID', 'Quantity'] };
      next.rows.Product = [{ ProductID: 'P1', ProductName: '黔阳冰糖橙', Stock: 5 }];
      next.completedSteps.create_tables = true;
      return record(true, 'TABLES_CREATED', '✅ 已建立三表（Product / Customer / Orders）并写入商品 P1（库存 5 箱，尚无 Origin 列）。');
    }

    case 'insert_orders_without_customers': {
      if (!next.tablesCreated) {
        return record(false, 'NO_TABLES', '❌ 错序拦截：尚未建表，无法写入 Orders！请先执行 CREATE TABLE。');
      }
      if (next.rows.Customer.length === 0) {
        return record(false, 'FK_MISSING_CUSTOMER', '❌ 外键拦截（反例复现）：Customer 表为空，外键 FK_Orders_Customer 拒绝写入 4 笔订单！必须先写入客户再写订单。');
      }
      return record(false, 'CUSTOMERS_ALREADY_EXIST', 'ℹ 当前 Customer 表已有客户记录，如需复现外键顺序反例请先重置为空库。');
    }

    case 'insert_customers': {
      if (!next.tablesCreated) {
        return record(false, 'NO_TABLES', '❌ 错序拦截：请先建表再写入 Customer。');
      }
      if (next.rows.Customer.length === 0) {
        next.rows.Customer = [
          { CustomerID: 'C1', CustomerName: '陈明远' },
          { CustomerID: 'C2', CustomerName: '陈志强' },
        ];
      }
      next.completedSteps.seed_customers = true;
      return record(true, 'CUSTOMERS_INSERTED', '✅ 已写入 2 位客户（C1、C2），满足 Orders 外键前置条件。');
    }

    case 'insert_orders': {
      if (!next.tablesCreated) {
        return record(false, 'NO_TABLES', '❌ 错序拦截：尚未建表，无法插入 Orders。');
      }
      if (next.rows.Customer.length < 2) {
        return record(false, 'FK_MISSING_CUSTOMER', '❌ 外键拦截：尚未写入 Customer(C1, C2)，4 笔订单被拒绝写入！');
      }
      if (next.rows.Orders.length === 0) {
        next.rows.Orders = [
          { OrderID: 1, CustomerID: 'C1', ProductID: 'P1', Quantity: 1 },
          { OrderID: 2, CustomerID: 'C2', ProductID: 'P1', Quantity: 1 },
          { OrderID: 3, CustomerID: 'C1', ProductID: 'P1', Quantity: 1 },
          { OrderID: 4, CustomerID: 'C2', ProductID: 'P1', Quantity: 1 },
        ];
      }
      next.completedSteps.seed_orders = true;
      return record(true, 'ORDERS_INSERTED', '✅ 已合法写入 4 笔订单（1/2/4 基准行数就绪）。');
    }

    case 'alter_add_origin': {
      if (!next.tablesCreated) {
        return record(false, 'NO_TABLES', '❌ 无法执行 ALTER TABLE：Product 表尚未创建！');
      }
      if (next.schema.Product.columns.includes('Origin')) {
        next.completedSteps.alter_add_origin = true;
        return record(true, 'ORIGIN_ALREADY_EXISTS', 'ℹ 幂等守卫生效：Product.Origin 列已存在，未重复添加，历史数据完好。');
      }
      next.schema.Product.columns.push('Origin');
      next.rows.Product = next.rows.Product.map((p) => ({ ...p, Origin: null }));
      next.completedSteps.alter_add_origin = true;
      next.completedSteps.verify_three_tables = false;
      return record(true, 'ALTER_ADDED_ORIGIN', '✅ 已执行 ALTER TABLE Product ADD Origin NVARCHAR(20) NULL：列已新增，历史行 P1 当前 Origin = NULL（尚需定向 UPDATE 回填）。');
    }

    case 'backfill_origin': {
      if (!next.tablesCreated) {
        return record(false, 'NO_TABLES', '❌ 尚未建表，无法回填产地。');
      }
      if (!next.schema.Product.columns.includes('Origin')) {
        return record(false, 'MISSING_ORIGIN_COL', '❌ SQL 报错（Invalid column name Origin）：Product 表尚无 Origin 列！请先执行 ALTER TABLE ADD Origin。');
      }
      const originVal = String(action.originValue ?? '黔阳').trim() || '黔阳';
      next.rows.Product = next.rows.Product.map((p) => (p.Origin == null ? { ...p, Origin: originVal } : p));
      next.completedSteps.backfill_origin = true;
      return record(true, 'ORIGIN_BACKFILLED', `✅ 已定向回填历史行产地：P1.Origin = '${originVal}'，原有库存（${next.rows.Product[0]?.Stock ?? 0} 箱）与三表行数保持不变。`);
    }

    case 'check_tables': {
      // 绝对只读核查！严禁修改任何 schema 或 rows，也不得伪造 alter_add_origin 完成！
      if (!next.tablesCreated) {
        next.completedSteps.verify_three_tables = false;
        return record(false, 'VERIFY_NO_TABLES', '❌ 校验未通过：当前为空库，Product / Customer / Orders 三表均不存在！');
      }
      const counts = {
        Product: next.rows.Product.length,
        Customer: next.rows.Customer.length,
        Orders: next.rows.Orders.length,
      };
      const hasOrigin = next.schema.Product.columns.includes('Origin');
      const p1 = next.rows.Product[0];
      const p1Origin = hasOrigin ? p1?.Origin : undefined;

      if (counts.Product !== 1 || counts.Customer !== 2 || counts.Orders !== 4) {
        next.completedSteps.verify_three_tables = false;
        return record(false, 'VERIFY_COUNT_MISMATCH', `❌ 校验未通过：当前行数 ${counts.Product}/${counts.Customer}/${counts.Orders}，尚未达到基准 1/2/4！`);
      }
      if (!hasOrigin) {
        next.completedSteps.verify_three_tables = false;
        // 明确不标记 alter_add_origin 完成！
        return record(false, 'VERIFY_MISSING_ORIGIN_COL', '❌ 校验未通过：三表行数 1/2/4 正确，但 Product 表尚未执行 ALTER TABLE ADD Origin，缺少 Origin 列！');
      }
      if (p1Origin == null || p1Origin === '') {
        next.completedSteps.verify_three_tables = false;
        return record(false, 'VERIFY_ORIGIN_NULL', '⚠ 校验未完全通过：Product.Origin 列已添加，但 P1 的 Origin 仍为 NULL，请执行定向 UPDATE 回填产地！');
      }
      next.completedSteps.verify_three_tables = true;
      return record(true, 'VERIFY_PASSED', `✅ 三表完整校验通过：行数 1/2/4 闭合，P1 库存=${p1.Stock} 箱，Origin='${p1Origin}'，结构与旧数据完全一致！`);
    }

    case 'peer_replay_test': {
      if (!next.completedSteps.verify_three_tables) {
        return record(false, 'REPLAY_PRECONDITION_FAIL', '❌ 同库幂等复跑未通过：当前脚本尚未完成建表、1/2/4 写入、加 Origin 列与回填校验，请先补齐缺失步骤！');
      }
      next.peerReplayCount += 1;
      next.completedSteps.peer_replay_test = true;
      return record(true, 'REPLAY_IDEMPOTENT_OK', `✅ 幂等复跑第 ${next.peerReplayCount} 次通过：行数仍为 1/2/4（无重复写入），P1.Origin='${next.rows.Product[0]?.Origin}' 完好无损。`);
    }

    case 'orderitem_migration': {
      if (!next.completedSteps.verify_three_tables) {
        return record(false, 'MIGRATION_PRECONDITION_FAIL', '❌ 请先完成三表基准与 Origin 无损改表校验，再执行 OrderItem 明细迁移。');
      }
      next.schema.OrderItem = { exists: true, columns: ['OrderID', 'ProductID', 'Quantity', 'UnitPrice'] };
      next.rows.OrderItem = next.rows.Orders.map((o) => ({
        OrderID: o.OrderID,
        ProductID: o.ProductID,
        Quantity: o.Quantity,
        UnitPrice: 38,
      }));
      next.completedSteps.orderitem_migration = true;
      return record(true, 'ORDERITEM_MIGRATED', `✅ 已创建 OrderItem 表并迁移 ${next.rows.OrderItem.length} 条订单明细（复合主键 (OrderID, ProductID) 就绪）。`);
    }

    default:
      return next;
  }
}

/* ============================================================================
 * E11 (AG10-P1-005 独立引擎): 宽表三类异常实测与属性闭包 X+ 实时计算器
 * ============================================================================ */
export const E11_DEFAULT_FDS = [
  { lhs: ['OrderID', 'ProductID'], rhs: ['Qty', 'UnitPrice'] },
  { lhs: ['ProductID'], rhs: ['ProductName', 'CoopID'] },
  { lhs: ['CoopID'], rhs: ['CoopName', 'CoopPhone'] },
];

export function computeAttributeClosure(seedAttrs = [], fds = E11_DEFAULT_FDS) {
  const closure = new Set((seedAttrs || []).map((a) => String(a).trim()).filter(Boolean));
  const trace = [];
  let changed = true;
  let guard = 0;
  while (changed && guard < 32) {
    changed = false;
    guard += 1;
    for (const fd of fds) {
      if (fd.lhs.every((a) => closure.has(a))) {
        const added = fd.rhs.filter((r) => !closure.has(r));
        if (added.length > 0) {
          added.forEach((r) => closure.add(r));
          trace.push(`应用 ${fd.lhs.join(',')} → ${fd.rhs.join(',')}，新增 {${added.join(', ')}}`);
          changed = true;
        }
      }
    }
  }
  const allAttrs = ['OrderID', 'ProductID', 'Qty', 'UnitPrice', 'ProductName', 'CoopID', 'CoopName', 'CoopPhone'];
  const isSuperKey = allAttrs.every((a) => closure.has(a));
  return {
    runtimeMode: RUNTIME_MODES.SANDBOX_LIVE,
    seed: [...new Set(seedAttrs)],
    closure: [...closure],
    trace,
    isSuperKey,
    missingAttrs: allAttrs.filter((a) => !closure.has(a)),
  };
}

export function createE11AnomalyState(customRows) {
  const baseRows = Array.isArray(customRows) && customRows.length
    ? customRows.map((r) => ({
        OrderID: r.OrderID,
        ProductID: r.ProductID,
        Qty: r.Quantity ?? r.Qty ?? 1,
        UnitPrice: r.UnitPrice ?? r.DealPrice ?? 38,
        ProductName: r.ProductName || '',
        CoopID: r.CoopID || '',
        CoopName: r.CoopName || '',
        CoopPhone: r.CoopPhone || r.CoopTel || '',
      }))
    : [
        { OrderID: 'O101', ProductID: 'P1', Qty: 2, UnitPrice: 38, ProductName: '黔阳冰糖橙', CoopID: 'COOP_A', CoopName: '桥头合作社', CoopPhone: '0745-801' },
        { OrderID: 'O102', ProductID: 'P1', Qty: 5, UnitPrice: 38, ProductName: '黔阳冰糖橙', CoopID: 'COOP_A', CoopName: '桥头合作社', CoopPhone: '0745-801' },
        { OrderID: 'O103', ProductID: 'P1', Qty: 3, UnitPrice: 38, ProductName: '黔阳冰糖橙', CoopID: 'COOP_A', CoopName: '桥头合作社', CoopPhone: '0745-801' },
        { OrderID: 'O104', ProductID: 'P2', Qty: 1, UnitPrice: 58, ProductName: '麻阳冰糖橙礼盒', CoopID: 'COOP_B', CoopName: '青溪合作社', CoopPhone: '0745-802' },
      ];
  return {
    episodeId: 'E11',
    rows: baseRows,
    lastMsg: 'E11 宽表异常诊断就绪：点击三类异常按钮或在下方勾选属性实时计算属性闭包 X⁺。',
    anomalyCount: 0,
  };
}

export function applyE11Anomaly(state, action) {
  const next = { ...state, rows: state.rows.map((r) => ({ ...r })) };
  if (action.type === 'update_single') {
    const idx = next.rows.findIndex((r) => r.CoopID === 'COOP_A');
    const newPhone = String(action.newPhone || '0745-999');
    if (idx >= 0) next.rows[idx].CoopPhone = newPhone;
    const distinctPhones = new Set(next.rows.filter((r) => r.CoopID === 'COOP_A').map((r) => r.CoopPhone));
    next.anomalyCount += 1;
    next.lastMsg = `⚠ 更新异常（E11）：仅改第 1 条 COOP_A 电话为 ${newPhone}，当前 COOP_A 存在 ${distinctPhones.size} 个冲突号码！`;
    return next;
  }
  if (action.type === 'insert_no_order') {
    next.anomalyCount += 1;
    next.lastMsg = '❌ 插入异常（E11）：新签约 COOP_D 无订单与商品，主码 (OrderID, ProductID) 不能为 NULL，档案被拒绝写入！';
    return next;
  }
  if (action.type === 'delete_last_order') {
    const target = next.rows.find((r) => r.CoopID === 'COOP_B') || next.rows[next.rows.length - 1];
    if (!target) {
      next.lastMsg = '当前宽表已无记录可删，请点击重置。';
      return next;
    }
    next.rows = next.rows.filter((r) => r.OrderID !== target.OrderID);
    next.anomalyCount += 1;
    next.lastMsg = `❌ 删除异常（E11）：删除 ${target.CoopID} 唯一订单 ${target.OrderID} 后，该合作社档案随订单一起消失！`;
    return next;
  }
  return next;
}

/* ============================================================================
 * E12: “全场一元”止损与 DML 事务安全实算沙盒
 * ============================================================================ */
export function createE12DmlState(customProducts) {
  const base = Array.isArray(customProducts) && customProducts.length
    ? customProducts.map((p) => ({ ...p }))
    : [
        { ProductID: 'P1', ProductName: '黔阳冰糖橙', UnitPrice: 38, Stock: 5 },
        { ProductID: 'P2', ProductName: '麻阳冰糖橙礼盒', UnitPrice: 58, Stock: 12 },
        { ProductID: 'P3', ProductName: '靖州杨梅干', UnitPrice: 28, Stock: 20 },
      ];
  return {
    products: base,
    snapshotBeforeTx: null,
    inTransaction: false,
    lastAffected: 0,
    lastResult: { ok: true, message: 'E12 价格演练台就绪：可先开启事务，测试无 WHERE 误改全场一元并回滚止损。' },
  };
}

export function applyE12Action(state, action) {
  if (action.type === 'reset') return createE12DmlState();
  const next = {
    ...state,
    products: state.products.map((p) => ({ ...p })),
    snapshotBeforeTx: state.snapshotBeforeTx ? state.snapshotBeforeTx.map((p) => ({ ...p })) : null,
  };
  if (action.type === 'begin_tran') {
    if (!next.inTransaction) {
      next.inTransaction = true;
      next.snapshotBeforeTx = next.products.map((p) => ({ ...p }));
    }
    next.lastResult = { ok: true, message: '✅ BEGIN TRAN 已开启事务快照，后续 DML 支持 ROLLBACK 止损。' };
    return next;
  }
  if (action.type === 'update_no_where') {
    const price = clampNonNeg(action.price ?? 1);
    next.products.forEach((p) => { p.UnitPrice = price; });
    next.lastAffected = next.products.length;
    next.lastResult = {
      ok: false,
      code: 'MASS_UPDATE_ACCIDENT',
      message: `⚠ 事故！执行 UPDATE Product SET UnitPrice = ${price}（缺少 WHERE）影响了全部 ${next.lastAffected} 行商品！${next.inTransaction ? '当前在事务内，可立即 ROLLBACK 止损！' : '未开启事务，已直接落盘！'}`,
    };
    return next;
  }
  if (action.type === 'update_with_where') {
    const pid = String(action.productId || 'P1').trim();
    const price = clampNonNeg(action.price ?? 42);
    const hits = next.products.filter((p) => p.ProductID === pid);
    hits.forEach((p) => { p.UnitPrice = price; });
    next.lastAffected = hits.length;
    next.lastResult = hits.length
      ? { ok: true, code: 'TARGETED_UPDATE_OK', message: `✅ 精准更新：仅 ${pid} 价格调整为 ${price} 元（受影响 ${hits.length} 行，其余商品未波及）。` }
      : { ok: false, code: 'NO_ROW_MATCH', message: `ℹ WHERE ProductID='${pid}' 命中 0 行，无数据变动。` };
    return next;
  }
  if (action.type === 'insert_product') {
    const pid = String(action.productId || 'P4').trim();
    if (next.products.some((p) => p.ProductID === pid)) {
      next.lastAffected = 0;
      next.lastResult = { ok: false, code: 'PK_DUP', message: `❌ 主键冲突：ProductID='${pid}' 已存在。` };
      return next;
    }
    next.products.push({
      ProductID: pid,
      ProductName: String(action.productName || '山南生态蜜柚'),
      UnitPrice: clampNonNeg(action.price ?? 42),
      Stock: clampNonNeg(action.stock ?? 10),
    });
    next.lastAffected = 1;
    next.lastResult = { ok: true, code: 'INSERT_OK', message: `✅ 成功新增商品 ${pid}（当前共 ${next.products.length} 款商品）。` };
    return next;
  }
  if (action.type === 'delete_product') {
    const pid = String(action.productId || 'P4').trim();
    const before = next.products.length;
    next.products = next.products.filter((p) => p.ProductID !== pid);
    next.lastAffected = before - next.products.length;
    next.lastResult = next.lastAffected > 0
      ? { ok: true, code: 'DELETE_OK', message: `✅ 已按 WHERE 条件删除 ${pid}（受影响 ${next.lastAffected} 行）。` }
      : { ok: false, code: 'DELETE_MISS', message: `ℹ 未找到 ${pid}，删除 0 行。` };
    return next;
  }
  if (action.type === 'rollback') {
    if (!next.inTransaction || !next.snapshotBeforeTx) {
      next.lastResult = { ok: false, code: 'NO_ACTIVE_TRAN', message: '❌ 当前没有活动事务，无法 ROLLBACK！' };
      return next;
    }
    next.products = next.snapshotBeforeTx.map((p) => ({ ...p }));
    next.snapshotBeforeTx = null;
    next.inTransaction = false;
    next.lastAffected = 0;
    next.lastResult = { ok: true, code: 'ROLLBACK_OK', message: '✅ ROLLBACK TRAN 止损成功：全部商品价格已恢复到事务前快照！' };
    return next;
  }
  if (action.type === 'commit') {
    if (!next.inTransaction) {
      next.lastResult = { ok: false, code: 'NO_ACTIVE_TRAN', message: 'ℹ 当前无待提交事务。' };
      return next;
    }
    next.snapshotBeforeTx = null;
    next.inTransaction = false;
    next.lastResult = { ok: true, code: 'COMMIT_OK', message: '✅ COMMIT TRAN 已确认提交当前合法变更。' };
    return next;
  }
  return next;
}

/* ============================================================================
 * E13 (AG10-P1-005 修复): 范式分解工作台（动态绑定 episodeId，绝不硬编码 E13）
 * ============================================================================ */
export function createE13NormalizationState(customRows, episodeId = 'E13') {
  const ep = String(episodeId || 'E13').toUpperCase();
  const hasDiskRows = Array.isArray(customRows) && customRows.length > 0;
  const rows = hasDiskRows
    ? customRows.map((r) => ({
        OrderID: r.OrderID,
        ProductID: r.ProductID,
        Qty: r.Quantity ?? r.Qty ?? 1,
        DealPrice: r.UnitPrice ?? r.DealPrice ?? 0,
        ProductName: r.ProductName || '',
        CoopID: r.CoopID || '',
        CoopName: r.CoopName || '',
        CoopTel: r.CoopPhone || r.CoopTel || '',
      }))
    : [
        { OrderID: 'O101', ProductID: 'P1', Qty: 2, DealPrice: 38, ProductName: '黔阳冰糖橙', CoopID: 'COOP_A', CoopName: '桥头合作社', CoopTel: '分机 801' },
        { OrderID: 'O102', ProductID: 'P1', Qty: 5, DealPrice: 38, ProductName: '黔阳冰糖橙', CoopID: 'COOP_A', CoopName: '桥头合作社', CoopTel: '分机 801' },
        { OrderID: 'O103', ProductID: 'P1', Qty: 3, DealPrice: 38, ProductName: '黔阳冰糖橙', CoopID: 'COOP_A', CoopName: '桥头合作社', CoopTel: '分机 801' },
        { OrderID: 'O104', ProductID: 'P2', Qty: 1, DealPrice: 58, ProductName: '麻阳冰糖橙礼盒', CoopID: 'COOP_B', CoopName: '青溪合作社', CoopTel: '分机 802' },
      ];
  const coopACount = rows.filter((r) => r.CoopID === 'COOP_A').length;
  const firstCoopATel = rows.find((r) => r.CoopID === 'COOP_A')?.CoopTel || '分机 801';
  return {
    episodeId: ep,
    dataSource: hasDiskRows ? `${ep}/interactions.json (${rows.length}行实盘)` : `${ep} 内置基线样本 (${rows.length}行)`,
    stage: '1NF',
    baseRows: rows.map((r) => ({ ...r })),
    wideRows: rows.map((r) => ({ ...r })),
    coopATel3NF: firstCoopATel,
    anomalyLog: hasDiskRows
      ? `已加载 ${ep} 实盘 ${rows.length} 行宽表（COOP_A 重复 ${coopACount} 行）。可触发三类异常并对比 1NF→2NF→3NF 分解。`
      : `已加载 ${ep} 基线 ${rows.length} 行宽表，点击三类异常按钮实测并对比 1NF→2NF→3NF 分解。`,
  };
}

export function applyE13Action(state, action) {
  const next = { ...state, wideRows: state.wideRows.map((r) => ({ ...r })) };
  if (action.type === 'set_stage') {
    next.stage = ['1NF', '2NF', '3NF'].includes(action.stage) ? action.stage : '1NF';
    return next;
  }
  if (action.type === 'anom_update') {
    const idx = next.wideRows.findIndex((r) => r.CoopID === 'COOP_A');
    if (idx >= 0) next.wideRows[idx].CoopTel = String(action.newTel || '0745-0000888');
    const c = next.wideRows.filter((r) => r.CoopID === 'COOP_A').length;
    next.anomalyLog = `⚠ 更新异常：只修改第 1 行 COOP_A 电话，其余 ${Math.max(0, c - 1)} 行仍保留旧号码。`;
    return next;
  }
  if (action.type === 'anom_insert') {
    next.anomalyLog = '❌ 插入异常：新签约 COOP_D 尚无订单与商品，主码 (OrderID, ProductID) 不能为空，无法入表！';
    return next;
  }
  if (action.type === 'anom_delete') {
    const target = next.wideRows.find((r) => r.CoopID === 'COOP_C') || next.wideRows.find((r) => r.CoopID === 'COOP_B') || next.wideRows[next.wideRows.length - 1];
    if (target) {
      next.wideRows = next.wideRows.filter((r) => r.OrderID !== target.OrderID);
      next.anomalyLog = `❌ 删除异常：删除订单 ${target.OrderID} 后，${target.CoopID} 档案信息随之蒸发！`;
    }
    return next;
  }
  if (action.type === 'edit_3nf_tel') {
    const orig = next.baseRows.find((r) => r.CoopID === 'COOP_A')?.CoopTel || '分机 801';
    next.coopATel3NF = next.coopATel3NF === orig ? String(action.newTel || '0745-0000888（单点更新）') : orig;
    return next;
  }
  if (action.type === 'reset') {
    return createE13NormalizationState(state.baseRows, state.episodeId);
  }
  return next;
}

/* ============================================================================
 * E14 (AG10-P1-005 核心修复): 模式分解无损连接检验 R1⋈R2 + 七表定稿工作台
 * 专属 E14，绝不引用 E13 文案或数据源！
 * ============================================================================ */
export const E14_DEFAULT_BASE_ROWS = [
  { OrderID: 'O101', ProductID: 'P1', CoopID: 'COOP_A', County: '黔阳县' },
  { OrderID: 'O102', ProductID: 'P2', CoopID: 'COOP_B', County: '麻阳县' },
  { OrderID: 'O103', ProductID: 'P5', CoopID: 'COOP_A', County: '黔阳县' },
];

export const E14_SEVEN_TABLES = [
  { name: 'Cooperative', pk: ['CoopID'], fks: [], purpose: '合作社主档' },
  { name: 'Customer', pk: ['CustomerID'], fks: [], purpose: '顾客档案' },
  { name: 'Product', pk: ['ProductID'], fks: ['CoopID→Cooperative'], purpose: '农产品目录' },
  { name: 'Orders', pk: ['OrderID'], fks: ['CustomerID→Customer'], purpose: '订单单头' },
  { name: 'OrderItem', pk: ['OrderID', 'ProductID'], fks: ['OrderID→Orders', 'ProductID→Product'], purpose: '订单明细（一单多品）' },
  { name: 'Shipment', pk: ['ShipmentID'], fks: ['OrderID→Orders'], purpose: '冷链发货履约' },
  { name: 'ReturnRecord', pk: ['ReturnID'], fks: ['OrderID→Orders', 'ProductID→Product'], purpose: '退货与售后冲减' },
];

export function computeE14LosslessJoin(baseRows = E14_DEFAULT_BASE_ROWS, decompositionMode = 'lossless_by_pk') {
  const rows = Array.isArray(baseRows) && baseRows.length ? baseRows : E14_DEFAULT_BASE_ROWS;

  // 自然连接辅助函数
  const naturalJoin = (r1, r2, commonKeys) => {
    const out = [];
    const seen = new Set();
    for (const a of r1) {
      for (const b of r2) {
        if (commonKeys.every((k) => a[k] === b[k])) {
          const merged = { ...a, ...b };
          const sig = JSON.stringify(merged);
          if (!seen.has(sig)) {
            seen.add(sig);
            out.push(merged);
          }
        }
      }
    }
    return out;
  };

  let r1 = [];
  let r2 = [];
  let commonKeys = [];
  let schemaDesc = '';

  if (decompositionMode === 'lossy_by_county') {
    // 反例：按非键属性 County 拆分 → R1(OrderID, County) 与 R2(County, ProductID, CoopID)
    // 同县(黔阳县)有两笔不同订单 O101(P1) 与 O103(P5)，自然连接产生 2×2=4 行伪元组！
    const uniq = (arr) => [...new Map(arr.map((x) => [JSON.stringify(x), x])).values()];
    r1 = uniq(rows.map((r) => ({ OrderID: r.OrderID, County: r.County })));
    r2 = uniq(rows.map((r) => ({ County: r.County, ProductID: r.ProductID, CoopID: r.CoopID })));
    commonKeys = ['County'];
    schemaDesc = '反例分解：R₁(OrderID, County) ⋈ R₂(County, ProductID, CoopID)（公共属性 County 非任一分表候选码）';
  } else {
    // 正确无损分解：R1(OrderID, ProductID) 与 R2(ProductID, CoopID, County)，公共属性 ProductID 是 R2 候选码
    const uniq = (arr) => [...new Map(arr.map((x) => [JSON.stringify(x), x])).values()];
    r1 = uniq(rows.map((r) => ({ OrderID: r.OrderID, ProductID: r.ProductID })));
    r2 = uniq(rows.map((r) => ({ ProductID: r.ProductID, CoopID: r.CoopID, County: r.County })));
    commonKeys = ['ProductID'];
    schemaDesc = '正确分解：R₁(OrderID, ProductID) ⋈ R₂(ProductID, CoopID, County)（公共属性 ProductID → R₂ 全部属性）';
  }

  const rejoined = naturalJoin(r1, r2, commonKeys);
  const baseSigSet = new Set(rows.map((r) => `${r.OrderID}|${r.ProductID}|${r.CoopID}|${r.County}`));
  const spuriousRows = rejoined.filter((r) => !baseSigSet.has(`${r.OrderID}|${r.ProductID}|${r.CoopID}|${r.County}`));
  const isLossless = rejoined.length === rows.length && spuriousRows.length === 0;

  return {
    runtimeMode: RUNTIME_MODES.SANDBOX_LIVE,
    episodeId: 'E14',
    dataSource: 'E14 模式分解专属沙盒数据集',
    decompositionMode,
    schemaDesc,
    commonKeys,
    baseRowCount: rows.length,
    r1,
    r2,
    rejoined,
    rejoinedRowCount: rejoined.length,
    spuriousCount: spuriousRows.length,
    spuriousRows,
    isLossless,
    verdict: isLossless
      ? `✅ 无损连接成立：回连恰好还原 ${rejoined.length} 行（0 条伪元组），满足 E14 七表定稿无损标准。`
      : `❌ 有损分解（行膨胀！）：原表 ${rows.length} 行，回连膨胀为 ${rejoined.length} 行，凭空多出 ${spuriousRows.length} 条虚假订单-商品组合！`,
  };
}

export function verifyE14SevenTables(tables = E14_SEVEN_TABLES) {
  const names = tables.map((t) => t.name);
  const required = ['Cooperative', 'Customer', 'Product', 'Orders', 'OrderItem', 'Shipment', 'ReturnRecord'];
  const missing = required.filter((n) => !names.includes(n));
  return {
    totalTables: tables.length,
    missing,
    allValid: missing.length === 0 && tables.every((t) => Array.isArray(t.pk) && t.pk.length > 0),
  };
}

/* ============================================================================
 * E15: 多表查询、子查询与双口径聚合实时沙盒
 * ============================================================================ */
export const E15_DEFAULT_ORDERS = [
  { OrderID: 'O1501', CoopID: 'COOP_A', CoopName: '桥头合作社', Status: 'Paid', Amount: 100 },
  { OrderID: 'O1502', CoopID: 'COOP_B', CoopName: '青溪合作社', Status: 'Paid', Amount: 200 },
  { OrderID: 'O1503', CoopID: 'COOP_C', CoopName: '山南合作社', Status: 'Cancelled', Amount: 60 },
  { OrderID: 'O1504', CoopID: 'COOP_A', CoopName: '桥头合作社', Status: 'Paid', Amount: 80 },
];

export function computeE15MultiQuery(dataset = E15_DEFAULT_ORDERS, filter = {}) {
  const rows = Array.isArray(dataset) && dataset.length ? dataset : E15_DEFAULT_ORDERS;
  const statusFilter = filter.status || 'Paid'; // 'ALL' | 'Paid' | 'Cancelled'
  const minGroupTotal = clampNonNeg(filter.minGroupTotal ?? 0);

  const filtered = statusFilter === 'ALL' ? rows : rows.filter((r) => r.Status === statusFilter);
  const groupsMap = new Map();
  for (const r of filtered) {
    if (!groupsMap.has(r.CoopID)) {
      groupsMap.set(r.CoopID, { CoopID: r.CoopID, CoopName: r.CoopName, OrderCount: 0, TotalAmount: 0 });
    }
    const g = groupsMap.get(r.CoopID);
    g.OrderCount += 1;
    g.TotalAmount = round2(g.TotalAmount + toFiniteNumber(r.Amount, 0));
  }
  const allGroups = [...groupsMap.values()];
  const havingGroups = allGroups.filter((g) => g.TotalAmount >= minGroupTotal);
  const grandTotal = round2(havingGroups.reduce((s, g) => s + g.TotalAmount, 0));

  return {
    runtimeMode: RUNTIME_MODES.SANDBOX_LIVE,
    statusFilter,
    minGroupTotal,
    filteredCount: filtered.length,
    groupCountBeforeHaving: allGroups.length,
    groups: havingGroups,
    grandTotal,
  };
}

/* ============================================================================
 * E16: 实验四单表查询与三值逻辑 NULL 陷阱实验室
 * ============================================================================ */
export const E16_DEFAULT_PRODUCTS = [
  { ProductID: 'P1', ProductName: '黔阳冰糖橙', Origin: '黔阳', Stock: 5, Price: 38 },
  { ProductID: 'P2', ProductName: '麻阳冰糖橙礼盒', Origin: '麻阳', Stock: 12, Price: 58 },
  { ProductID: 'P3', ProductName: '山南生态蜜柚', Origin: null, Stock: 0, Price: 42 },
  { ProductID: 'P4', ProductName: '测试待补录样品', Origin: null, Stock: null, Price: 30 },
];

export function computeE16NullLogic(rows = E16_DEFAULT_PRODUCTS, querySpec = {}) {
  const data = Array.isArray(rows) && rows.length ? rows : E16_DEFAULT_PRODUCTS;
  const mode = querySpec.mode || 'is_null'; // 'eq_null_trap' | 'is_null' | 'not_in_null_trap' | 'not_exists_safe' | 'count_compare'
  const minPrice = clampNonNeg(querySpec.minPrice ?? 0);
  const priced = data.filter((r) => toFiniteNumber(r.Price, 0) >= minPrice);

  let matched = [];
  let explain = '';
  if (mode === 'eq_null_trap') {
    matched = []; // SQL 三值逻辑：Origin = NULL 恒为 UNKNOWN，WHERE 返回 0 行！
    explain = '❌ 三值逻辑陷阱：在 SQL 中 `Origin = NULL` 的求值结果恒为 UNKNOWN（非 TRUE），WHERE 严格返回 0 行！';
  } else if (mode === 'is_null') {
    matched = priced.filter((r) => r.Origin === null || r.Origin === undefined);
    explain = `✅ 正确写法 \`Origin IS NULL\` 命中 ${matched.length} 行产地缺失商品。`;
  } else if (mode === 'not_in_null_trap') {
    const excludeList = ['黔阳', null];
    matched = excludeList.includes(null) ? [] : priced.filter((r) => !excludeList.includes(r.Origin));
    explain = "❌ NOT IN 含 NULL 陷阱：`Origin NOT IN ('黔阳', NULL)` 等价于 `Origin <> '黔阳' AND Origin <> NULL`，整句恒为 UNKNOWN，返回 0 行！";
  } else {
    matched = priced.filter((r) => r.Origin !== '黔阳');
    explain = `✅ 安全排除（ISNULL/NOT EXISTS）：返回非黔阳产地（含 NULL）共 ${matched.length} 行。`;
  }

  const countStar = priced.length;
  const countOrigin = priced.filter((r) => r.Origin !== null && r.Origin !== undefined).length;
  const countStock = priced.filter((r) => r.Stock !== null && r.Stock !== undefined).length;

  return {
    runtimeMode: RUNTIME_MODES.SANDBOX_LIVE,
    mode,
    minPrice,
    matched,
    matchedCount: matched.length,
    countStar,
    countOrigin,
    countStock,
    explain,
  };
}

/* ============================================================================
 * E17 (AG10-P1-003 核心修复): 三家合作社月报统计口径实时对比器
 * - 分母严格等于实际返回行数（rows.length），绝不用 `|| 1`！
 * - 当 rows.length === 0 时：denom = 0, avg = null, avgDisplay = '无符合条件记录（0/0，无法计算均值）'
 * - 清晰区分 4 种业务情景：① 无符合条件记录 ② 有记录但金额为0 ③ 部分成交 ④ 全部参与
 * - 取消订单金额默认 COOP_C = 60（与 E17/interactions.json 同步一致）
 * ============================================================================ */
export const E17_DEFAULT_COOPS = [
  { id: 'COOP_A', name: '桥头合作社', paid: 100, cancelled: 0 },
  { id: 'COOP_B', name: '青溪合作社', paid: 200, cancelled: 0 },
  { id: 'COOP_C', name: '山南合作社', paid: 0, cancelled: 60 },
];

export function normalizeE17Coops(rawCoops) {
  const src = Array.isArray(rawCoops) && rawCoops.length ? rawCoops : E17_DEFAULT_COOPS;
  return src.map((c, idx) => ({
    id: String(c.id || `COOP_${idx + 1}`),
    name: String(c.name || `合作社${idx + 1}`),
    paid: clampNonNeg(c.paid ?? c.paidAmount ?? 0),
    cancelled: clampNonNeg(c.cancelled ?? c.cancelledAmount ?? 0),
  }));
}

export function computeE17ReportMetrics(rawCoops = E17_DEFAULT_COOPS, mode = 'left_join_where_trap') {
  const coops = normalizeE17Coops(rawCoops);
  const validMode = ['inner_join', 'left_join_where_trap', 'left_join_on_coalesce'].includes(mode)
    ? mode
    : 'left_join_where_trap';
  const keepAll = validMode === 'left_join_on_coalesce';

  const rows = coops
    .filter((c) => keepAll || c.paid > 0)
    .map((c) => ({ ...c, shownAmount: c.paid }));

  const total = round2(rows.reduce((s, r) => s + r.shownAmount, 0));
  const denom = rows.length; // 严禁在返回 0 行时把分母伪造为 1！
  const avg = denom === 0 ? null : round2(total / denom);
  const avgDisplay = denom === 0 ? '无符合条件记录（0/0，无法计算均值）' : `¥${avg.toFixed(2)}`;

  const missing = coops
    .filter((c) => !rows.some((r) => r.id === c.id))
    .map((c) => `${c.id}(${c.name})`);
  const zeroRows = rows.filter((r) => r.shownAmount === 0).map((r) => `${r.id}(${r.name})`);
  const paidCoops = coops.filter((c) => c.paid > 0);
  const totalCancelled = round2(coops.reduce((s, c) => s + c.cancelled, 0));

  // 四类业务情景清晰判定
  let scenarioCode = '';
  let scenarioLabel = '';
  let scenarioExplain = '';
  if (denom === 0) {
    scenarioCode = 'NO_MATCHING_RECORDS';
    scenarioLabel = '① 无符合条件记录';
    scenarioExplain = `当前口径（${validMode === 'inner_join' ? 'INNER JOIN' : 'LEFT JOIN + WHERE 陷阱'}）过滤后返回 0 行，分母为 0 家，0/0 无法计算均值；漏报全部 ${missing.length} 家签约社（取消单合计 ${totalCancelled} 元不计入有效成交）。`;
  } else if (total === 0) {
    scenarioCode = 'MATCHED_ZERO_AMOUNT';
    scenarioLabel = '② 有记录但金额为 0';
    scenarioExplain = `当前口径保留了全部 ${denom} 家签约合作社，但本月有效成交总额为 0 元（取消单合计 ${totalCancelled} 元不计入），社均 = 0 / ${denom} = ¥0.00，全部 ${denom} 家进入零成交回访名单。`;
  } else if (paidCoops.length < coops.length) {
    scenarioCode = 'PARTIAL_SALES';
    scenarioLabel = '③ 部分成交';
    scenarioExplain = keepAll
      ? `全量签约社口径保留全部 ${denom} 家（总成交 ¥${total.toFixed(2)}），社均 = ¥${avg.toFixed(2)}，显式标出零成交社：${zeroRows.join('、')}。`
      : `仅统计已成交的 ${denom} 家（总成交 ¥${total.toFixed(2)}），社均 = ¥${avg.toFixed(2)}，但漏报了 ${missing.length} 家零成交签约社：${missing.join('、')}！`;
  } else {
    scenarioCode = 'ALL_PARTICIPATED';
    scenarioLabel = '④ 全部参与';
    scenarioExplain = `全部 ${coops.length} 家签约合作社均有有效成交（总成交 ¥${total.toFixed(2)}），两类口径分母均为 ${denom} 家、社均均为 ¥${avg.toFixed(2)}，无漏报社。`;
  }

  // 动态计算对照双口径摘要（绝不硬编码 150 / 100！）
  const soldDenom = paidCoops.length;
  const soldTotal = round2(paidCoops.reduce((s, c) => s + c.paid, 0));
  const soldAvgDisplay = soldDenom === 0 ? '无符合条件记录（0/0，无法计算均值）' : `¥${round2(soldTotal / soldDenom).toFixed(2)}`;
  const allDenom = coops.length;
  const allAvgDisplay = allDenom === 0 ? '无符合条件记录（0/0）' : `¥${round2(soldTotal / allDenom).toFixed(2)}`;

  return {
    runtimeMode: RUNTIME_MODES.SANDBOX_LIVE,
    mode: validMode,
    coops,
    rows,
    total,
    denom,
    avg,
    avgDisplay,
    missing,
    zeroRows,
    totalCancelled,
    scenarioCode,
    scenarioLabel,
    scenarioExplain,
    dynamicComparison: {
      soldDenom,
      soldAvgDisplay,
      allDenom,
      allAvgDisplay,
    },
  };
}

/* ============================================================================
 * E18: 运营视图边界 × 索引扫描代价 × 非 SARGable 改写实时对比台
 * ============================================================================ */
export function computeE18ViewIndexCost(params = {}) {
  const rowCount = Math.max(100, Math.min(10000000, Math.round(toFiniteNumber(params.rowCount, 100000))));
  const hasIndex = params.hasIndex !== false;
  const isSargable = params.isSargable !== false;
  const selectivity = Math.max(0.001, Math.min(1, toFiniteNumber(params.selectivity, 0.05)));
  const viewAction = String(params.viewAction || 'select'); // 'select' | 'update_agg_view'

  const canSeek = hasIndex && isSargable;
  const scannedRows = canSeek ? Math.max(1, Math.round(rowCount * selectivity)) : rowCount;
  const logicalReads = canSeek ? Math.max(3, Math.ceil(Math.log2(rowCount)) + Math.ceil(scannedRows / 200)) : Math.ceil(rowCount / 80);
  const planType = canSeek ? 'Index Seek（索引查找）' : hasIndex ? 'Index/Table Scan（非 SARGable 导致索引失效！）' : 'Table Scan（全表扫描）';
  const viewUpdateBlocked = viewAction === 'update_agg_view';

  return {
    runtimeMode: RUNTIME_MODES.SANDBOX_LIVE,
    rowCount,
    hasIndex,
    isSargable,
    canSeek,
    planType,
    scannedRows,
    logicalReads,
    viewUpdateBlocked,
    viewMessage: viewUpdateBlocked
      ? '❌ Msg 4406 拦截：含 GROUP BY / SUM 聚合的运营汇总视图不可直接 UPDATE，必须回基表修改或走标准业务流程！'
      : '✅ 运营视图 SELECT 只读聚合查询通过，屏蔽底层七表连接复杂度。',
  };
}

/* ============================================================================
 * E19: 跨社退货对账（157→118）游标步进 vs 集合查询实算台
 * ============================================================================ */
export const E19_DEFAULT_ROWS = [
  { id: 'R1', coop: 'COOP_A 桥头合作社', grossAmount: 65, returnAmount: 15 },
  { id: 'R2', coop: 'COOP_B 青溪合作社', grossAmount: 52, returnAmount: 14 },
  { id: 'R3', coop: 'COOP_C 山南合作社', grossAmount: 40, returnAmount: 10 },
];

export function createE19CursorState(customRows) {
  const rows = Array.isArray(customRows) && customRows.length
    ? customRows.map((r) => ({ ...r, grossAmount: clampNonNeg(r.grossAmount), returnAmount: clampNonNeg(r.returnAmount) }))
    : E19_DEFAULT_ROWS.map((r) => ({ ...r }));
  return {
    rows,
    cursorStatus: 'CLOSED', // CLOSED | OPEN | FETCHING | DONE
    cursorPos: -1,
    accGross: 0,
    accReturn: 0,
    accNet: 0,
    fetchCount: 0,
  };
}

export function applyE19Action(state, action) {
  if (action.type === 'reset') return createE19CursorState(state.rows);
  const next = { ...state, rows: state.rows.map((r) => ({ ...r })) };
  if (action.type === 'update_return') {
    const idx = Number(action.index);
    if (idx >= 0 && idx < next.rows.length) {
      next.rows[idx].returnAmount = clampNonNeg(action.value);
    }
    // 重置游标游走以防口径错位
    return createE19CursorState(next.rows);
  }
  if (action.type === 'open') {
    next.cursorStatus = 'OPEN';
    next.cursorPos = -1;
    next.accGross = 0;
    next.accReturn = 0;
    next.accNet = 0;
    next.fetchCount = 0;
    return next;
  }
  if (action.type === 'fetch_next') {
    if (next.cursorStatus === 'CLOSED') {
      next.cursorStatus = 'OPEN';
    }
    const nextIdx = next.cursorPos + 1;
    if (nextIdx >= next.rows.length) {
      next.cursorStatus = 'DONE';
      return next;
    }
    next.cursorPos = nextIdx;
    next.cursorStatus = 'FETCHING';
    next.fetchCount += 1;
    const row = next.rows[nextIdx];
    next.accGross = round2(next.accGross + row.grossAmount);
    next.accReturn = round2(next.accReturn + row.returnAmount);
    next.accNet = round2(next.accGross - next.accReturn);
    return next;
  }
  if (action.type === 'set_query_all') {
    next.cursorStatus = 'DONE';
    next.cursorPos = next.rows.length - 1;
    next.accGross = round2(next.rows.reduce((s, r) => s + r.grossAmount, 0));
    next.accReturn = round2(next.rows.reduce((s, r) => s + r.returnAmount, 0));
    next.accNet = round2(next.accGross - next.accReturn);
    return next;
  }
  return next;
}

/* ============================================================================
 * E20: T-SQL 整数除法截断、FLOAT 漂移与 DECIMAL 0.01 元尾差试算器
 * ============================================================================ */
export function computeE20TsqlPrecision(params = {}) {
  const numA = toFiniteNumber(params.numA, 5);
  const numB = toFiniteNumber(params.numB, 2);
  const unitPrice = clampNonNeg(params.unitPrice ?? 19.9);
  const qty = clampNonNeg(params.qty ?? 3);
  const discount = Math.max(0, Math.min(1, toFiniteNumber(params.discount, 0.85)));

  const intDiv = numB === 0 ? null : Math.trunc(Math.trunc(numA) / Math.trunc(numB));
  const decDiv = numB === 0 ? null : round2(numA / numB);
  const floatRaw = unitPrice * qty * discount;
  const decimalExact = round2(unitPrice * qty * discount);
  const tailDiff = Number(Math.abs(floatRaw - decimalExact).toFixed(6));

  return {
    runtimeMode: RUNTIME_MODES.SANDBOX_LIVE,
    numA,
    numB,
    divByZero: numB === 0,
    intDiv,
    decDiv,
    intTruncated: numB !== 0 && intDiv !== decDiv,
    unitPrice,
    qty,
    discount,
    floatRaw: Number(floatRaw.toPrecision(12)),
    decimalExact,
    tailDiff,
  };
}

/* ============================================================================
 * E21: T-SQL GO 批次切分词法器与 CASE 退款边界实算台
 * ============================================================================ */
export function analyzeE21TsqlBatches(sqlText = '') {
  const lines = String(sqlText || '').split(/\r?\n/);
  const batches = [];
  let currentLines = [];
  for (const line of lines) {
    if (/^\s*GO\s*(?:--.*)?$/i.test(line)) {
      if (currentLines.some((l) => l.trim() && !l.trim().startsWith('--'))) {
        batches.push(currentLines.join('\n'));
      }
      currentLines = [];
    } else {
      currentLines.push(line);
    }
  }
  if (currentLines.some((l) => l.trim() && !l.trim().startsWith('--'))) {
    batches.push(currentLines.join('\n'));
  }

  const seenInPrevBatches = new Set();
  return batches.map((bCode, idx) => {
    const stripped = bCode.replace(/--.*$/gm, '');
    const declared = new Set();
    const declRegex = /DECLARE\s+(@[A-Za-z_][A-Za-z0-9_]*)/gi;
    let m;
    while ((m = declRegex.exec(stripped)) !== null) {
      declared.add(m[1].toLowerCase());
    }
    const refRegex = /(@[A-Za-z_][A-Za-z0-9_]*)/g;
    const missing = [];
    const referenced = new Set();
    while ((m = refRegex.exec(stripped)) !== null) {
      const name = m[1];
      if (name.startsWith('@@')) continue;
      const lower = name.toLowerCase();
      referenced.add(name);
      if (!declared.has(lower) && !missing.includes(name)) {
        missing.push(name);
      }
    }
    const errors = missing.map((v) => ({
      varName: v,
      wasInPrevBatch: seenInPrevBatches.has(v.toLowerCase()),
      msg: `Msg 137, Level 15, State 2: 必须声明标量变量 "${v}"。`,
    }));
    declared.forEach((d) => seenInPrevBatches.add(d));
    return {
      batchNo: idx + 1,
      code: bCode,
      declared: [...declared],
      referenced: [...referenced],
      status: errors.length ? 'scope_error' : 'ok',
      errors,
    };
  });
}

export function evalE21RefundBranch(paid, refund) {
  const p = toFiniteNumber(paid, 0);
  const r = toFiniteNumber(refund, 0);
  if (p < 0) return { code: 'INVALID_PAID', branch: '异常实付额（paid < 0）', badge: 'badge-red' };
  if (r <= 0) return { code: 'INVALID_REFUND', branch: '无效退款（<= 0）', badge: 'badge-gray' };
  if (r < p) return { code: 'PARTIAL_REFUND', branch: '部分退款（0 < refund < paid）', badge: 'badge-blue' };
  if (r === p) return { code: 'FULL_REFUND', branch: '恰好退完 · 全额退款（refund = paid）', badge: 'badge-green' };
  return { code: 'OVER_REFUND', branch: '超额退款拦截（refund > paid）', badge: 'badge-red' };
}

/* ============================================================================
 * E22: 存储过程防双扣（OUTPUT）与触发器多行 inserted 批量对账沙盒
 * ============================================================================ */
export function computeE22ProcTrigger(initialStock = 10, batchRows = [], triggerMode = 'set_based') {
  const stock0 = clampNonNeg(initialStock);
  const rows = Array.isArray(batchRows) && batchRows.length
    ? batchRows.map((r) => ({ orderId: r.orderId, qty: clampNonNeg(r.qty) }))
    : [
        { orderId: 'O2201', qty: 2 },
        { orderId: 'O2202', qty: 3 },
      ];
  const trueDeduct = rows.reduce((s, r) => s + r.qty, 0);

  if (triggerMode === 'naive_single_row') {
    // 反例：触发器里写 SELECT @qty = Quantity FROM inserted（多行插入时只抓到最后一行，漏扣！）
    const onlyLast = rows.length ? rows[rows.length - 1].qty : 0;
    const stockAfter = stock0 - onlyLast;
    return {
      runtimeMode: RUNTIME_MODES.SANDBOX_LIVE,
      triggerMode,
      initialStock: stock0,
      rowCount: rows.length,
      expectedDeduct: trueDeduct,
      actualDeduct: onlyLast,
      stockAfter,
      leakage: trueDeduct - onlyLast,
      ok: trueDeduct === onlyLast,
      verdict:
        rows.length > 1
          ? `❌ 多行 inserted 触发器缺陷：批量插入 ${rows.length} 行共需扣 ${trueDeduct} 箱，但标量赋值仅扣减最后一行 ${onlyLast} 箱，漏扣 ${trueDeduct - onlyLast} 箱！`
          : `⚠ 单行测试恰好掩盖缺陷（只扣 ${onlyLast} 箱），请增加到 2 行以上批量插入暴露多行 Bug！`,
    };
  }
  if (triggerMode === 'double_deduct_bug') {
    // 反例：存储过程和触发器同时扣库存导致双扣！
    const actualDeduct = trueDeduct * 2;
    return {
      runtimeMode: RUNTIME_MODES.SANDBOX_LIVE,
      triggerMode,
      initialStock: stock0,
      rowCount: rows.length,
      expectedDeduct: trueDeduct,
      actualDeduct,
      stockAfter: stock0 - actualDeduct,
      leakage: -trueDeduct,
      ok: false,
      verdict: `❌ 双扣事故：存储过程已扣 ${trueDeduct} 箱，触发器又重复扣 ${trueDeduct} 箱，合计多扣 ${trueDeduct} 箱！`,
    };
  }
  // set_based 正确模式：单一职责（由存储过程原子扣减并返回 OUTPUT 参数，或集合型触发器统一 SUM）
  const insufficient = trueDeduct > stock0;
  return {
    runtimeMode: RUNTIME_MODES.SANDBOX_LIVE,
    triggerMode: 'set_based',
    initialStock: stock0,
    rowCount: rows.length,
    expectedDeduct: trueDeduct,
    actualDeduct: insufficient ? 0 : trueDeduct,
    stockAfter: insufficient ? stock0 : stock0 - trueDeduct,
    leakage: 0,
    outputStatus: insufficient ? -1 : 1,
    ok: !insufficient,
    verdict: insufficient
      ? `❌ 库存不足拦截（@OutStatus = -1）：需扣 ${trueDeduct} 箱 > 当前库存 ${stock0} 箱，事务整体回滚，库存保持 ${stock0} 箱。`
      : `✅ 集合式单次扣减通过（@OutStatus = 1）：共扣 ${trueDeduct} 箱，剩余库存 ${stock0 - trueDeduct} 箱，零漏扣、零双扣。`,
  };
}

/* ============================================================================
 * E23: 双会话并发争抢“最后一箱”时序步进器（对齐 AG10-P1-007：5箱库存/4笔起始订单口径）
 * ============================================================================ */
export function computeE23Concurrency(mode = 'guarded', stepIdx = 0, options = {}) {
  const baseOrders = Math.max(0, Math.round(toFiniteNumber(options.baseOrders, 4)));
  const initialStock = Math.max(1, Math.round(toFiniteNumber(options.initialStock, 5)));
  const isolation = String(options.isolation || 'READ COMMITTED');

  const timelines = {
    unsafe: [
      { t: 'T1', s1: `SELECT Stock FROM Product WHERE ProductID='P1' → 读到 ${initialStock} 箱`, s2: '（等待接入）', stock: initialStock, orders: baseOrders, notices: 0, lock: '无锁', alert: `起始基线：订单 ${baseOrders} 笔，P1 可售 ${initialStock} 箱。S1 读取通过。` },
      { t: 'T2', s1: '应用层校验通过，准备扣减', s2: `SELECT Stock FROM Product WHERE ProductID='P1' → 也读到 ${initialStock} 箱！`, stock: initialStock, orders: baseOrders, notices: 0, lock: '无锁', alert: '⚠ 危险窗口：S2 在 S1 扣减前读到同一旧库存！' },
      { t: 'T3', s1: 'UPDATE Product SET Stock = Stock - 1; INSERT Orders', s2: '应用层校验通过，准备扣减', stock: initialStock - 1, orders: baseOrders + 1, notices: 1, lock: '无事务保护', alert: `S1 写入第 ${baseOrders + 1} 笔订单并发送成功通知。` },
      { t: 'T4', s1: '结束', s2: 'UPDATE Product SET Stock = Stock - 1; INSERT Orders', stock: initialStock - 2, orders: baseOrders + 2, notices: 2, lock: '无条件扣减', alert: initialStock === 1 ? `❌ 超卖事故！最后一箱卖出 2 单（总单数 ${baseOrders}→${baseOrders + 2}），库存跌至 -1！` : `并发双扣完成：库存 ${initialStock}→${initialStock - 2}，总订单 ${baseOrders + 2} 笔。` },
    ],
    guarded: [
      { t: 'T1', s1: "BEGIN TRAN; UPDATE Product SET Stock=Stock-1 WHERE ProductID='P1' AND Stock>=1", s2: 'BEGIN TRAN; 准备执行条件扣减', stock: initialStock - 1, orders: baseOrders, notices: 0, lock: 'S1 持 P1 排他锁 (X)', alert: 'S1 原子化检查并扣减成功（@@ROWCOUNT=1），锁住 P1 行。' },
      { t: 'T2', s1: `INSERT Orders(#${baseOrders + 1}); 准备 COMMIT`, s2: '执行 UPDATE ... WHERE Stock>=1 → 阻塞等待 (LCK_M_X)', stock: initialStock - 1, orders: baseOrders + 1, notices: 0, lock: 'S1 持 X 锁 / S2 阻塞等待', alert: 'S2 被数据库行锁阻塞，读不到未提交中间态。' },
      { t: 'T3', s1: 'COMMIT TRAN 释锁并发送 1 条成功通知', s2: initialStock === 1 ? '获锁后扫描 P1：Stock=0，不满足 Stock>=1！' : `获锁后扫描 P1：Stock=${initialStock - 1}>=1，继续扣减`, stock: initialStock === 1 ? 0 : initialStock - 2, orders: initialStock === 1 ? baseOrders + 1 : baseOrders + 2, notices: 1, lock: 'S1 已提交释锁', alert: initialStock === 1 ? 'S2 收到 @@ROWCOUNT=0，触发 ROLLBACK 并提示售罄。' : '库存充足时 S2 顺次成交。' },
      { t: 'T4', s1: '归档完成', s2: initialStock === 1 ? 'ROLLBACK TRAN（提示售罄）' : 'COMMIT TRAN', stock: initialStock === 1 ? 0 : initialStock - 2, orders: initialStock === 1 ? baseOrders + 1 : baseOrders + 2, notices: initialStock === 1 ? 1 : 2, lock: '全部释放', alert: initialStock === 1 ? `✅ 守住最后一箱：订单 ${baseOrders}→${baseOrders + 1}（仅增 1 笔），最终库存 0，零超卖！` : `✅ 双会话有序扣减：库存 ${initialStock}→${initialStock - 2}，订单 ${baseOrders}→${baseOrders + 2}，无负库存。` },
    ],
    deadlock: [
      { t: 'T1', s1: "BEGIN TRAN; UPDATE Product ... WHERE ProductID='P1'", s2: "BEGIN TRAN; UPDATE Product ... WHERE ProductID='P4'", stock: initialStock, orders: baseOrders, notices: 0, lock: 'S1→P1, S2→P4', alert: '两会话反向持锁。' },
      { t: 'T2', s1: '尝试 UPDATE P4 → 等待 S2', s2: '尝试 UPDATE P1 → 等待 S1', stock: initialStock, orders: baseOrders, notices: 0, lock: '循环等待（死锁形成）', alert: '❌ 形成等待环路！' },
      { t: 'T3', s1: '继续执行并 COMMIT', s2: 'Msg 1205 死锁牺牲品回滚重试', stock: initialStock, orders: baseOrders + 1, notices: 1, lock: '死锁解除', alert: '✅ 预防铁律：所有事务按统一主键升序（先 P1 后 P4）加锁即可打破死锁环。' },
    ],
  };

  const steps = timelines[mode] || timelines.guarded;
  const idx = Math.max(0, Math.min(steps.length - 1, Number(stepIdx) || 0));
  return {
    runtimeMode: RUNTIME_MODES.TEACHING_SIM,
    secondaryMode: RUNTIME_MODES.SQLSERVER_PENDING,
    mode,
    isolation,
    baseOrders,
    initialStock,
    stepIdx: idx,
    steps,
    currentStep: steps[idx],
  };
}

/* ============================================================================
 * E24: 四表 XiangNong_Lab 备份恢复链校验与最小权限矩阵台
 * 严格四表口径：Product / Customer / Orders / OrderItem（绝不恢复七表）
 * ============================================================================ */
export const E24_FOUR_TABLES = Object.freeze(['Product', 'Customer', 'Orders', 'OrderItem']);

export function computeE24BackupSecurity(restoreChain = [], permissionGrants = {}) {
  const chain = Array.isArray(restoreChain) ? restoreChain : [];
  const errors = [];

  if (chain.length === 0) {
    errors.push('恢复链为空，请先按顺序添加 FULL → DIFF（可选）→ LOG 备份步骤。');
  } else {
    if (chain[0].type !== 'FULL') {
      errors.push('恢复链第 1 步必须为 FULL（完整备份），不能直接从 DIFF 或 LOG 起步！');
    }
    let seenDiff = false;
    let seenLog = false;
    for (let i = 0; i < chain.length; i += 1) {
      const step = chain[i];
      const isLast = i === chain.length - 1;
      if (i > 0 && step.type === 'FULL') {
        errors.push(`第 ${i + 1} 步重复出现 FULL 备份，会覆盖前面的恢复进度。`);
      }
      if (step.type === 'DIFF') {
        if (seenLog) errors.push(`第 ${i + 1} 步顺序错误：DIFF 差异备份不能放在 LOG 日志备份之后！`);
        seenDiff = true;
      }
      if (step.type === 'LOG') seenLog = true;

      if (!isLast && step.recoveryMode !== 'NORECOVERY') {
        errors.push(`第 ${i + 1} 步（${step.type}）不是最后一步，必须使用 WITH NORECOVERY，否则后续备份无法追加还原！`);
      }
      if (isLast && step.recoveryMode !== 'RECOVERY') {
        errors.push(`最后一步（第 ${i + 1} 步 ${step.type}）必须使用 WITH RECOVERY 才能让数据库上线可读！`);
      }
    }
  }

  // 最小权限矩阵校验：intern_analyst 只允许 SELECT，禁止 DROP / DELETE / ALTER
  const internSelect = Boolean(permissionGrants.intern_select ?? true);
  const internDelete = Boolean(permissionGrants.intern_delete ?? false);
  const internDrop = Boolean(permissionGrants.intern_drop ?? false);
  const permIssues = [];
  if (!internSelect) permIssues.push('实习分析师缺少 SELECT 权限，无法完成月报对账。');
  if (internDelete) permIssues.push('违反最小权限原则：实习分析师不应拥有 DELETE 删数据权限！');
  if (internDrop) permIssues.push('高危越权：实习分析师严禁拥有 DROP TABLE / ALTER 结构破坏权限！');

  return {
    runtimeMode: RUNTIME_MODES.SANDBOX_LIVE,
    secondaryMode: RUNTIME_MODES.SQLSERVER_PENDING,
    schemaEdition: 'XiangNong_Lab 四表终极口径（Product / Customer / Orders / OrderItem）',
    fourTables: E24_FOUR_TABLES,
    restoreValid: errors.length === 0,
    restoreErrors: errors,
    permissionValid: permIssues.length === 0,
    permissionIssues: permIssues,
    allPassed: errors.length === 0 && permIssues.length === 0,
  };
}
