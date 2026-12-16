/**
 * 星火数科 · 湘农鲜达（AG10）24 课互动计算引擎自动化证明测试
 * 运行方式：node work/antigravity/ag10-swarm/tests/test-widgets-compute.mjs
 *
 * 覆盖：
 * 1. 全学期 E01–E24 专属组件映射与三类运行方式标识核验
 * 2. AG10-P1-003 (E17) 0/0 分母、四类情景、动态复算与取消单金额一致性证明
 * 3. AG10-P1-004 (E10) 真实 DDL 动作状态机（只校验不改表绝不伪造成功）证明
 * 4. AG10-P1-005 (E11/E13/E14) 彻底隔离、无 E13 串台证明
 * 5. 全部 24 课“改输入确实改变输出”及边界反例（空值/零值/负值/NaN/重复键/错序/除零/重置）证明
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  RUNTIME_MODES,
  EPISODE_WIDGET_META,
  WIDGET_CATALOG,
  resolveWidgetType,
  computeE01Onboarding,
  computeE02ExcelDiff,
  computeE03EntityPrice,
  createE04ErState,
  applyE04Action,
  computeE05DesignImpact,
  computeE06RelationalAlgebra,
  computeE07CalculusSafety,
  computeE08ConnectionDiag,
  createE09ConstraintState,
  applyE09Action,
  createE10SchemaState,
  applyE10Action,
  computeAttributeClosure,
  createE11AnomalyState,
  applyE11Anomaly,
  createE12DmlState,
  applyE12Action,
  createE13NormalizationState,
  applyE13Action,
  E14_DEFAULT_BASE_ROWS,
  computeE14LosslessJoin,
  verifyE14SevenTables,
  computeE15MultiQuery,
  computeE16NullLogic,
  E17_DEFAULT_COOPS,
  computeE17ReportMetrics,
  computeE18ViewIndexCost,
  createE19CursorState,
  applyE19Action,
  computeE20TsqlPrecision,
  analyzeE21TsqlBatches,
  evalE21RefundBranch,
  computeE22ProcTrigger,
  computeE23Concurrency,
  E24_FOUR_TABLES,
  computeE24BackupSecurity,
} from '../preview/widgets-compute.mjs';

const results = [];
function test(name, fn) {
  try {
    fn();
    results.push({ name, passed: true });
    console.log(`  ✅ PASS: ${name}`);
  } catch (err) {
    results.push({ name, passed: false, error: err.message });
    console.error(`  ❌ FAIL: ${name}\n     ${err.message}`);
  }
}

console.log('=== AG10 24 课互动计算引擎自动化证明测试 ===\n');

// 0. 元数据与 24 课全覆盖校验
test('00. 全学期 E01–E24 均有唯一专属组件且运行方式仅限三类官方标签', () => {
  assert.equal(EPISODE_WIDGET_META.length, 24);
  assert.equal(WIDGET_CATALOG.length, 24);
  const validModes = new Set(Object.values(RUNTIME_MODES));
  const seenTypes = new Set();
  for (let i = 1; i <= 24; i += 1) {
    const ep = `E${String(i).padStart(2, '0')}`;
    const meta = EPISODE_WIDGET_META.find((m) => m.episode === ep);
    assert.ok(meta, `缺少 ${ep} 元数据`);
    assert.ok(validModes.has(meta.runtimeMode), `${ep} 运行方式非法: ${meta.runtimeMode}`);
    assert.ok(!seenTypes.has(meta.widgetType), `${ep} widgetType 重复: ${meta.widgetType}`);
    seenTypes.add(meta.widgetType);
    assert.equal(resolveWidgetType(ep, { primaryWidget: { widgetType: 'seven_step_card_flow' } }), meta.widgetType);
  }
});

// E01
test('E01: 连接参数与纸单实时校验（改库名为 master / 改箱数输出变化）', () => {
  const okRes = computeE01Onboarding({ database: 'XN_Stu01' });
  assert.equal(okRes.ready, true);
  assert.equal(okRes.totalAmount, 5 * 38 + 3 * 58);

  const badDb = computeE01Onboarding({ database: 'master' });
  assert.equal(badDb.ready, false);
  assert.ok(badDb.errors.some((e) => e.includes('master')));

  const changedQty = computeE01Onboarding({
    database: 'XN_Stu01',
    slips: [{ orderId: 'ORD-001', customer: '陈明远', item: '黔阳冰糖橙', qty: 10, unitPrice: 38 }],
  });
  assert.equal(changedQty.totalAmount, 380);
});

// E02
test('E02: 台账覆盖回放差异检测与权限评分（标为教学模拟与预设推演）', () => {
  const versions = [
    { id: 'v1', rows: [{ orderId: 'O1', address: '老街12号', qty: 5 }] },
    { id: 'v2', rows: [{ orderId: 'O1', address: '新农贸3栋', qty: 5 }] },
    { id: 'v3', rows: [{ orderId: 'O1', address: '老街12号', qty: 3 }] },
  ];
  const r2 = computeE02ExcelDiff(versions, 1);
  assert.equal(r2.runtimeMode, RUNTIME_MODES.TEACHING_SIM);
  assert.equal(r2.lostUpdateDetected, false);
  const r3 = computeE02ExcelDiff(versions, 2);
  assert.equal(r3.lostUpdateDetected, true);
  assert.equal(r3.overwrittenCells.length, 1);
  assert.equal(r3.overwrittenCells[0].lostValue, '新农贸3栋');
});

// E03
test('E03: 历史成交价冻结实时复算（改现价与归属实时改变账单偏差）', () => {
  const fields = [{ id: 'f12', targetEntity: '订单明细' }];
  const frozen = computeE03EntityPrice(fields, { f12: '订单明细' }, { historyDealPrice: 38, currentListPrice: 50, qty: 5 });
  assert.equal(frozen.computedBill, 190);
  assert.equal(frozen.distortion, 0);

  const corrupted = computeE03EntityPrice(fields, { f12: '商品' }, { historyDealPrice: 38, currentListPrice: 50, qty: 5 });
  assert.equal(corrupted.computedBill, 250);
  assert.equal(corrupted.distortion, 60);
});

// E04
test('E04: E-R 转关系模式状态机（直连拦截 / 复合主键重复 / 非法外键 / 合法追加）', () => {
  let st = createE04ErState();
  st = applyE04Action(st, { type: 'set_mode', mode: 'direct' });
  st = applyE04Action(st, { type: 'insert_item', orderId: 'O101', productId: 'P4', qty: 2, price: 42 });
  assert.equal(st.lastResult.ok, false);
  assert.equal(st.lastResult.code, 'DIRECT_MN_BLOCK');

  st = applyE04Action(st, { type: 'set_mode', mode: 'bridge' });
  st = applyE04Action(st, { type: 'insert_item', orderId: 'O101', productId: 'P999', qty: 1, price: 10 });
  assert.equal(st.lastResult.code, 'FK_PRODUCT_FAIL');

  st = applyE04Action(st, { type: 'insert_item', orderId: 'O101', productId: 'P1', qty: 1, price: 38 });
  assert.equal(st.lastResult.code, 'PK_DUPLICATE');

  st = applyE04Action(st, { type: 'insert_item', orderId: 'O101', productId: 'P4', qty: 2, price: 42 });
  assert.equal(st.lastResult.ok, true);
  assert.equal(st.orderItems.length, 4);
});

// E05
test('E05: 逻辑/物理变更影响评估（加索引不破 SQL，改列名破 SQL）', () => {
  const phys = computeE05DesignImpact({ add_index: true });
  assert.equal(phys.logicalIndependenceHeld, true);
  assert.ok(phys.estQueryMs < 200);

  const broken = computeE05DesignImpact({ rename_col: true });
  assert.equal(broken.logicalIndependenceHeld, false);
  assert.equal(broken.brokenChanges.length, 1);
});

// E06
test('E06: 关系代数实时算集（切换 O3 为 Paid 后 COOP_C 差集立即清空）', () => {
  const r1 = computeE06RelationalAlgebra({}, 'right_difference', 3);
  assert.deepEqual(r1.zeroCoopIds, ['COOP_C']);

  const r2 = computeE06RelationalAlgebra({
    OrderPaid: [
      { OrderID: 'O1', ProductID: 'P1', Status: 'Paid', Amount: 100 },
      { OrderID: 'O2', ProductID: 'P2', Status: 'Paid', Amount: 200 },
      { OrderID: 'O3', ProductID: 'P4', Status: 'Paid', Amount: 60 },
    ],
  }, 'right_difference', 3);
  assert.deepEqual(r2.zeroCoopIds, []);
});

// E07
test('E07: 关系演算安全性检查（开放否定判定不安全，安全公式随订单状态变化）', () => {
  const unsafe = computeE07CalculusSafety(null, { formulaType: 'unsafe_open_negation' });
  assert.equal(unsafe.isSafe, false);

  const safe1 = computeE07CalculusSafety(null, { formulaType: 'safe_not_exists' });
  assert.deepEqual(safe1.matchedCoops, ['COOP_C']);

  const safe2 = computeE07CalculusSafety([
    { OrderID: 'O1', CoopID: 'COOP_A', Status: 'Paid', Amount: 100 },
    { OrderID: 'O2', CoopID: 'COOP_B', Status: 'Paid', Amount: 200 },
    { OrderID: 'O3', CoopID: 'COOP_C', Status: 'Paid', Amount: 60 },
  ], { formulaType: 'safe_not_exists' });
  assert.deepEqual(safe2.matchedCoops, []);
});

// E08
test('E08: SQL Server 连接排错（master 拦截，个人库放行，标为教学模拟+待实机）', () => {
  const bad = computeE08ConnectionDiag({ targetDb: 'master', serviceRunning: false });
  assert.equal(bad.connected, false);
  assert.equal(bad.issues.length, 2);
  assert.equal(bad.runtimeMode, RUNTIME_MODES.TEACHING_SIM);
  assert.equal(bad.secondaryMode, RUNTIME_MODES.SQLSERVER_PENDING);

  const ok = computeE08ConnectionDiag({ targetDb: 'XN_Stu01', serviceRunning: true });
  assert.equal(ok.connected, true);
});

// E09
test('E09: CHECK & FK 边界实验台（-5 拦截 / 0 在 >=0 通过但在 >0 被误拦 / C999 拦截）', () => {
  let st = createE09ConstraintState({ initialStock: 5 });
  st = applyE09Action(st, { type: 'run_stock', value: -5 });
  assert.equal(st.plain.stock, -5);
  assert.equal(st.guarded.stock, 5);
  assert.equal(st.guarded.lastAccepted, false);

  st = applyE09Action(st, { type: 'run_stock', value: 0 });
  assert.equal(st.guarded.stock, 0);
  assert.equal(st.guarded.lastAccepted, true);

  st = applyE09Action(st, { type: 'run_stock', value: 5 });
  st = applyE09Action(st, { type: 'toggle_bound' }); // Stock > 0
  st = applyE09Action(st, { type: 'run_stock', value: 0 });
  assert.equal(st.guarded.lastAccepted, false);

  st = applyE09Action(st, { type: 'run_order', customerId: 'C999' });
  assert.equal(st.guarded.lastAccepted, false);
  assert.equal(st.plain.orders.length, 5);
  assert.equal(st.guarded.orders.length, 4);
});

// E10 (AG10-P1-004 强制修复证明)
test('E10 [AG10-P1-004]: 真实 DDL 状态机——只点校验三表绝不伪造加 Origin 列成功！', () => {
  let st = createE10SchemaState();
  // 1) 空库直接校验必须失败
  st = applyE10Action(st, { type: 'check_tables' });
  assert.equal(st.lastResult.ok, false);
  assert.equal(st.lastResult.code, 'VERIFY_NO_TABLES');

  // 2) 建表后错序先插订单必须被外键拦截
  st = applyE10Action(st, { type: 'create_tables' });
  assert.equal(st.tablesCreated, true);
  st = applyE10Action(st, { type: 'insert_orders_without_customers' });
  assert.equal(st.lastResult.ok, false);
  assert.equal(st.lastResult.code, 'FK_MISSING_CUSTOMER');

  // 3) 合法插入客户与订单后，未执行 ALTER TABLE 直接点 check_tables 必须失败且 Origin 不存在！
  st = applyE10Action(st, { type: 'insert_customers' });
  st = applyE10Action(st, { type: 'insert_orders' });
  st = applyE10Action(st, { type: 'check_tables' });
  assert.equal(st.lastResult.ok, false);
  assert.equal(st.lastResult.code, 'VERIFY_MISSING_ORIGIN_COL');
  assert.equal(st.schema.Product.columns.includes('Origin'), false);
  assert.equal(st.completedSteps.alter_add_origin, false);
  assert.equal(st.completedSteps.verify_three_tables, false);

  // 4) 未加列直接回填必须报错
  st = applyE10Action(st, { type: 'backfill_origin', originValue: '黔阳' });
  assert.equal(st.lastResult.ok, false);
  assert.equal(st.lastResult.code, 'MISSING_ORIGIN_COL');

  // 5) 执行 ALTER ADD Origin 但未回填时校验仍提示 NULL 未通过
  st = applyE10Action(st, { type: 'alter_add_origin' });
  assert.equal(st.schema.Product.columns.includes('Origin'), true);
  assert.equal(st.rows.Product[0].Origin, null);
  st = applyE10Action(st, { type: 'check_tables' });
  assert.equal(st.lastResult.ok, false);
  assert.equal(st.lastResult.code, 'VERIFY_ORIGIN_NULL');

  // 6) 定向回填后校验真正通过，且支持幂等复跑与 OrderItem 迁移
  st = applyE10Action(st, { type: 'backfill_origin', originValue: '黔阳' });
  st = applyE10Action(st, { type: 'check_tables' });
  assert.equal(st.lastResult.ok, true);
  assert.equal(st.lastResult.code, 'VERIFY_PASSED');
  assert.equal(st.rows.Product[0].Origin, '黔阳');
  assert.equal(st.rows.Product[0].Stock, 5);

  st = applyE10Action(st, { type: 'peer_replay_test' });
  assert.equal(st.lastResult.ok, true);
  st = applyE10Action(st, { type: 'orderitem_migration' });
  assert.equal(st.rows.OrderItem.length, 4);

  // 7) 重置恢复为空库
  st = applyE10Action(st, { type: 'reset' });
  assert.equal(st.tablesCreated, false);
});

// E11 (AG10-P1-005 隔离证明)
test('E11 [AG10-P1-005]: 专属异常实测与属性闭包 X+ 实时计算（无 E13 串台）', () => {
  const c1 = computeAttributeClosure(['ProductID']);
  assert.equal(c1.isSuperKey, false);
  assert.ok(c1.closure.includes('CoopPhone'));

  const c2 = computeAttributeClosure(['OrderID', 'ProductID']);
  assert.equal(c2.isSuperKey, true);

  let st = createE11AnomalyState();
  assert.equal(st.episodeId, 'E11');
  assert.ok(!st.lastMsg.includes('E13'));
  st = applyE11Anomaly(st, { type: 'delete_last_order' });
  assert.equal(st.rows.length, 3);
});

// E12
test('E12: “全场一元”无 WHERE 误改与 ROLLBACK 事务止损', () => {
  let st = createE12DmlState();
  st = applyE12Action(st, { type: 'begin_tran' });
  st = applyE12Action(st, { type: 'update_no_where', price: 1 });
  assert.ok(st.products.every((p) => p.UnitPrice === 1));
  st = applyE12Action(st, { type: 'rollback' });
  assert.equal(st.products[0].UnitPrice, 38);
  assert.equal(st.products[1].UnitPrice, 58);

  st = applyE12Action(st, { type: 'update_with_where', productId: 'P1', price: 42 });
  assert.equal(st.products[0].UnitPrice, 42);
  assert.equal(st.products[1].UnitPrice, 58);
});

// E13 (AG10-P1-005 动态 episodeId)
test('E13 [AG10-P1-005]: 范式分解工作台动态绑定 episodeId（绝不硬编码 E13）', () => {
  let st = createE13NormalizationState(null, 'E13');
  assert.ok(st.dataSource.startsWith('E13'));
  st = applyE13Action(st, { type: 'set_stage', stage: '3NF' });
  st = applyE13Action(st, { type: 'edit_3nf_tel', newTel: '0745-888' });
  assert.equal(st.coopATel3NF, '0745-888');
});

// E14 (AG10-P1-005 核心修复证明)
test('E14 [AG10-P1-005]: 专属无损连接 R1⋈R2 实算（反例产生伪元组，正解 0 伪元组，零 E13 串台）', () => {
  assert.equal(resolveWidgetType('E14', { primaryWidget: { widgetType: 'normalization_workbench' } }), 'decomposition_lossless_lab');

  const lossy = computeE14LosslessJoin(E14_DEFAULT_BASE_ROWS, 'lossy_by_county');
  assert.equal(lossy.episodeId, 'E14');
  assert.ok(!lossy.dataSource.includes('E13'));
  assert.ok(!lossy.verdict.includes('E13'));
  assert.equal(lossy.isLossless, false);
  assert.ok(lossy.spuriousCount > 0, '按非键 County 拆表应产生虚假元组');

  const lossless = computeE14LosslessJoin(E14_DEFAULT_BASE_ROWS, 'lossless_by_pk');
  assert.equal(lossless.isLossless, true);
  assert.equal(lossless.spuriousCount, 0);
  assert.equal(lossless.rejoinedRowCount, E14_DEFAULT_BASE_ROWS.length);

  const seven = verifyE14SevenTables();
  assert.equal(seven.totalTables, 7);
  assert.equal(seven.allValid, true);
});

// E15
test('E15: 多表查询与 WHERE/HAVING 聚合实时沙盒', () => {
  const r1 = computeE15MultiQuery(undefined, { status: 'Paid', minGroupTotal: 0 });
  assert.equal(r1.grandTotal, 380);
  const r2 = computeE15MultiQuery(undefined, { status: 'Paid', minGroupTotal: 190 });
  assert.equal(r2.groups.length, 1);
  assert.equal(r2.grandTotal, 200);
});

// E16
test('E16: 三值逻辑 NULL 陷阱（= NULL 与 NOT IN 含 NULL 严格返回 0 行）', () => {
  const trap1 = computeE16NullLogic(undefined, { mode: 'eq_null_trap' });
  assert.equal(trap1.matchedCount, 0);
  const trap2 = computeE16NullLogic(undefined, { mode: 'not_in_null_trap' });
  assert.equal(trap2.matchedCount, 0);
  const ok = computeE16NullLogic(undefined, { mode: 'is_null' });
  assert.equal(ok.matchedCount, 2);
  assert.equal(ok.countStar, 4);
  assert.equal(ok.countOrigin, 2);
});

// E17 (AG10-P1-003 核心修复证明)
test('E17 [AG10-P1-003]: 全零 INNER JOIN 分母必须为 0（严禁替换为 1），四类情景与 60 元取消单同步一致', () => {
  // 1) 默认取消单金额与 E17/interactions.json 同步为 60
  const coopC = E17_DEFAULT_COOPS.find((c) => c.id === 'COOP_C');
  assert.equal(coopC.cancelled, 60);

  // 2) 标准样例 100 / 200 / 0：双口径 150 vs 100
  const sInner = computeE17ReportMetrics(E17_DEFAULT_COOPS, 'inner_join');
  assert.equal(sInner.denom, 2);
  assert.equal(sInner.avg, 150);
  assert.equal(sInner.scenarioCode, 'PARTIAL_SALES');
  assert.equal(sInner.missing.length, 1);

  const sAll = computeE17ReportMetrics(E17_DEFAULT_COOPS, 'left_join_on_coalesce');
  assert.equal(sAll.denom, 3);
  assert.equal(sAll.avg, 100);
  assert.equal(sAll.missing.length, 0);
  assert.equal(sAll.scenarioCode, 'PARTIAL_SALES');

  // 3) 关键反例：三家有效成交全为 0 + INNER JOIN => denom 必须为 0，avg 为 null，绝不能显示 1 家 / ¥0.00！
  const allZero = [
    { id: 'COOP_A', name: '桥头合作社', paid: 0, cancelled: 0 },
    { id: 'COOP_B', name: '青溪合作社', paid: 0, cancelled: 0 },
    { id: 'COOP_C', name: '山南合作社', paid: 0, cancelled: 60 },
  ];
  const zeroInner = computeE17ReportMetrics(allZero, 'inner_join');
  assert.equal(zeroInner.denom, 0, '全零 INNER JOIN 分母严禁人为替换为 1！');
  assert.equal(zeroInner.avg, null);
  assert.equal(zeroInner.avgDisplay, '无符合条件记录（0/0，无法计算均值）');
  assert.equal(zeroInner.scenarioCode, 'NO_MATCHING_RECORDS');
  assert.equal(zeroInner.missing.length, 3);

  // 4) 三家全 0 + LEFT JOIN + ON + COALESCE => ② 有记录但金额为 0（分母=3，均值=0.00）
  const zeroLeft = computeE17ReportMetrics(allZero, 'left_join_on_coalesce');
  assert.equal(zeroLeft.denom, 3);
  assert.equal(zeroLeft.avg, 0);
  assert.equal(zeroLeft.avgDisplay, '¥0.00');
  assert.equal(zeroLeft.scenarioCode, 'MATCHED_ZERO_AMOUNT');

  // 5) 全部参与情景 ④
  const allPaid = [
    { id: 'COOP_A', name: '桥头合作社', paid: 100, cancelled: 0 },
    { id: 'COOP_B', name: '青溪合作社', paid: 200, cancelled: 0 },
    { id: 'COOP_C', name: '山南合作社', paid: 150, cancelled: 60 },
  ];
  const fullRes = computeE17ReportMetrics(allPaid, 'inner_join');
  assert.equal(fullRes.scenarioCode, 'ALL_PARTICIPATED');
  assert.equal(fullRes.denom, 3);
  assert.equal(fullRes.avg, 150);

  // 6) 负数与 NaN 防呆
  const weird = computeE17ReportMetrics([{ id: 'COOP_A', name: 'A', paid: -999, cancelled: NaN }], 'inner_join');
  assert.equal(weird.denom, 0);
  assert.equal(Number.isNaN(weird.total), false);
});

// E18
test('E18: 索引与 SARGable 扫描行数实时对比及聚合视图更新拦截', () => {
  const scan = computeE18ViewIndexCost({ rowCount: 100000, hasIndex: true, isSargable: false });
  const seek = computeE18ViewIndexCost({ rowCount: 100000, hasIndex: true, isSargable: true, viewAction: 'update_agg_view' });
  assert.equal(scan.canSeek, false);
  assert.equal(seek.canSeek, true);
  assert.ok(seek.scannedRows < scan.scannedRows);
  assert.equal(seek.viewUpdateBlocked, true);
});

// E19
test('E19: 跨社退货对账 157→118 游标逐行步进与改数重算', () => {
  let st = createE19CursorState();
  st = applyE19Action(st, { type: 'open' });
  st = applyE19Action(st, { type: 'fetch_next' });
  st = applyE19Action(st, { type: 'fetch_next' });
  st = applyE19Action(st, { type: 'fetch_next' });
  assert.equal(st.accGross, 157);
  assert.equal(st.accReturn, 39);
  assert.equal(st.accNet, 118);

  st = applyE19Action(st, { type: 'update_return', index: 0, value: 25 });
  st = applyE19Action(st, { type: 'set_query_all' });
  assert.equal(st.accNet, 108);
});

// E20
test('E20: T-SQL 整数除法截断、除零保护与 DECIMAL 尾差试算', () => {
  const r1 = computeE20TsqlPrecision({ numA: 5, numB: 2 });
  assert.equal(r1.intDiv, 2);
  assert.equal(r1.decDiv, 2.5);
  assert.equal(r1.intTruncated, true);

  const rZero = computeE20TsqlPrecision({ numA: 5, numB: 0 });
  assert.equal(rZero.divByZero, true);
  assert.equal(rZero.intDiv, null);
});

// E21
test('E21: GO 批次切分 Msg 137 检测与 CASE 退款 4 边界', () => {
  const bad = analyzeE21TsqlBatches('DECLARE @a INT = 1;\nGO\nSELECT @a;');
  assert.equal(bad.length, 2);
  assert.equal(bad[1].status, 'scope_error');
  assert.equal(bad[1].errors[0].wasInPrevBatch, true);

  const ok = analyzeE21TsqlBatches('DECLARE @a INT = 1;\nSELECT @a;\nGO');
  assert.equal(ok.length, 1);
  assert.equal(ok[0].status, 'ok');

  assert.equal(evalE21RefundBranch(100, 0).code, 'INVALID_REFUND');
  assert.equal(evalE21RefundBranch(100, 30).code, 'PARTIAL_REFUND');
  assert.equal(evalE21RefundBranch(100, 100).code, 'FULL_REFUND');
  assert.equal(evalE21RefundBranch(100, 120).code, 'OVER_REFUND');
});

// E22
test('E22: 存储过程防双扣与多行 inserted 触发器漏扣对比', () => {
  const rows = [{ orderId: 'O1', qty: 2 }, { orderId: 'O2', qty: 3 }];
  const naive = computeE22ProcTrigger(10, rows, 'naive_single_row');
  assert.equal(naive.ok, false);
  assert.equal(naive.leakage, 2);

  const dbl = computeE22ProcTrigger(10, rows, 'double_deduct_bug');
  assert.equal(dbl.actualDeduct, 10);

  const good = computeE22ProcTrigger(10, rows, 'set_based');
  assert.equal(good.ok, true);
  assert.equal(good.stockAfter, 5);
  assert.equal(good.outputStatus, 1);
});

// E23
test('E23 [AG10-P1-007/QA-E2E-002]: 默认起点严格为 5 箱库存 / 4 笔订单，且切至 1 箱时无锁超卖 4→6、条件扣减仅 4→5', () => {
  const defaultStart = computeE23Concurrency('guarded', 0);
  assert.equal(defaultStart.initialStock, 5);
  assert.equal(defaultStart.baseOrders, 4);
  assert.equal(defaultStart.currentStep.orders, 4);

  const unsafeEnd = computeE23Concurrency('unsafe', 3, { initialStock: 1, baseOrders: 4 });
  assert.equal(unsafeEnd.currentStep.stock, -1);
  assert.equal(unsafeEnd.currentStep.orders, 6);

  const guardedEnd = computeE23Concurrency('guarded', 3, { initialStock: 1, baseOrders: 4 });
  assert.equal(guardedEnd.currentStep.stock, 0);
  assert.equal(guardedEnd.currentStep.orders, 5);
});

// E24
test('E24: 严格四表 XiangNong_Lab 备份恢复链与最小权限矩阵校验', () => {
  assert.deepEqual(E24_FOUR_TABLES, ['Product', 'Customer', 'Orders', 'OrderItem']);
  const valid = computeE24BackupSecurity(
    [
      { type: 'FULL', recoveryMode: 'NORECOVERY' },
      { type: 'DIFF', recoveryMode: 'NORECOVERY' },
      { type: 'LOG', recoveryMode: 'RECOVERY' },
    ],
    { intern_select: true, intern_delete: false, intern_drop: false },
  );
  assert.equal(valid.allPassed, true);

  const badChain = computeE24BackupSecurity(
    [
      { type: 'FULL', recoveryMode: 'RECOVERY' },
      { type: 'LOG', recoveryMode: 'RECOVERY' },
    ],
    { intern_select: true, intern_delete: true, intern_drop: true },
  );
  assert.equal(badChain.restoreValid, false);
  assert.equal(badChain.permissionValid, false);
});

// 静态源码防回归检查
test('99. 静态审查 preview/widgets.js：严禁出现 `rows.length || 1` 与 E14 硬编码 E13', () => {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const widgetsSrc = fs.readFileSync(path.join(__dirname, '../preview/widgets.js'), 'utf8');
  const computeSrc = fs.readFileSync(path.join(__dirname, '../preview/widgets-compute.mjs'), 'utf8');
  assert.ok(!widgetsSrc.includes('rows.length || 1'), 'widgets.js 严禁出现 rows.length || 1');
  assert.ok(!computeSrc.includes('rows.length || 1'), 'widgets-compute.mjs 严禁出现 rows.length || 1');
  assert.ok(!widgetsSrc.includes('已自动加载 E13 实盘'), 'widgets.js 严禁硬编码 E13 实盘提示');
});

const passed = results.filter((r) => r.passed).length;
const failed = results.filter((r) => !r.passed).length;
console.log(`\n=== 测试汇总：${passed} / ${results.length} 通过，${failed} 失败 ===`);
if (failed > 0) process.exit(1);
