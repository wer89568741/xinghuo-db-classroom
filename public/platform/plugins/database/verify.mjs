#!/usr/bin/env node
/**
 * 星火数科数据库篇 · AG14 数据库学科插件、真实 sql.js 沙盒引擎与受控 db-adapter.mjs 独立自测脚本
 * 运行：node public/platform/plugins/database/verify.mjs
 * 零外部网络请求，零真实 SQL Server 连接（仅内置 sql.js WASM 与受控内存替身）。
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createPluginRegistry } from '../../core/plugin-registry.js';
import {
  DATABASE_PLUGIN,
  registerDatabasePlugin,
  DB_TOOL_IDS,
  createSqlSandbox,
  computeConflictSlips,
  createErModelerState,
  applyErModelerAction,
  testTypeBoundary,
  generateDataDictionary,
  runRelationalAlgebraPipeline,
  evaluateRelationalCalculus,
  diagnoseSqlContext,
  computeAttributeClosure,
  findCandidateKeys,
  verifyCandidateKey,
  testFunctionalDependencyOnRows,
  analyzeNormalForms,
  checkLosslessDecomposition,
  createAnomalyLabState,
  applyAnomalyLabAction,
  createCursorStepperState,
  applyCursorStepperAction,
  computeTsqlPrecision,
  analyzeTsqlBatchesAndFunctions,
  runStoredProcAndTriggerLab,
  createDualSessionTxState,
  applyDualSessionTxAction,
  validateBackupChain,
  compareFourDatabases,
  verifyPermissionMatrix,
} from './index.js';
import { createDbAdapter, createOfflineTestDoubleExecutor } from '../../server/db-adapter.mjs';

let passed = 0;
const results = [];

function check(name, fn) {
  fn();
  passed += 1;
  results.push(`PASS ${name}`);
}

async function checkAsync(name, fn) {
  await fn();
  passed += 1;
  results.push(`PASS ${name}`);
}

// 1. 插件注册表对齐与 12 工具全注册
check('01-plugin-registry-and-12-tools', () => {
  const reg = createPluginRegistry();
  registerDatabasePlugin(reg);
  assert.equal(reg.hasPlugin('database'), true);
  assert.equal(reg.hasPlugin('plugin-db-principles'), true);
  assert.equal(DATABASE_PLUGIN.id, 'database');
  assert.equal(DATABASE_PLUGIN.toolCatalog.length, 12);
  for (const id of Object.values(DB_TOOL_IDS)) {
    assert.ok(DATABASE_PLUGIN.tools[id], `missing registered tool: ${id}`);
  }
});

// 2. 真实 sql.js SQLite 3.54 WASM 沙盒全能力（DDL/约束拒写/JOIN/视图/索引/计划/影响行预览/GO批次/独立库复跑）
await checkAsync('02-sql-sandbox-real-compute', async () => {
  const sb = await createSqlSandbox({ initialDb: 'XN_E09_Test' });

  // 2a. 拦截保护五库建库/删库
  const pGuard = sb.execute('CREATE DATABASE XiangNong_Lab;');
  assert.equal(pGuard.ok, false);
  assert.equal(pGuard.errors[0].code, 'PROTECTED_DB_BLOCKED');

  const sysGuard = sb.execute('DROP DATABASE master;');
  assert.equal(sysGuard.ok, false);
  assert.equal(sysGuard.errors[0].code, 'PROTECTED_DB_BLOCKED');

  // 2b. 真实建表（PK/FK/CHECK/UNIQUE/NOT NULL）
  const ddl = sb.execute(`
    CREATE TABLE dbo.Customer (
      CustomerID VARCHAR(10) PRIMARY KEY,
      CustomerName NVARCHAR(40) NOT NULL UNIQUE
    );
    CREATE TABLE dbo.Product (
      ProductID VARCHAR(10) PRIMARY KEY,
      ProductName NVARCHAR(40) NOT NULL,
      Price DECIMAL(10,2) NOT NULL CHECK (Price >= 0),
      Stock INT NOT NULL CHECK (Stock >= 0)
    );
    CREATE TABLE dbo.Orders (
      OrderID INT PRIMARY KEY,
      CustomerID VARCHAR(10) NOT NULL REFERENCES dbo.Customer(CustomerID),
      ProductID VARCHAR(10) NOT NULL REFERENCES dbo.Product(ProductID),
      Qty INT NOT NULL CHECK (Qty > 0)
    );
    INSERT INTO dbo.Customer VALUES ('C1', N'陈明远'), ('C2', N'陈志强');
    INSERT INTO dbo.Product VALUES ('P1', N'黔阳冰糖橙', 38.00, 5), ('P2', N'麻阳礼盒', 58.00, 12);
    INSERT INTO dbo.Orders VALUES (1, 'C1', 'P1', 2), (2, 'C2', 'P1', 1);
  `);
  assert.equal(ddl.ok, true, JSON.stringify(ddl.errors));
  assert.equal(ddl.executionCategory, 'sandbox-compute');
  assert.equal(ddl.executionLabel, '沙盒实算');

  // 2c. 非法负库存 -5 触发真实 CHECK 约束拦截 Msg 547
  const badStock = sb.execute("UPDATE dbo.Product SET Stock = -5 WHERE ProductID = 'P1';");
  assert.equal(badStock.ok, false);
  assert.equal(badStock.errors[0].number, 547);

  // 2d. 不存在客户 C999 触发真实 FK 约束拦截 Msg 547
  const badFk = sb.execute("INSERT INTO dbo.Orders VALUES (99, 'C999', 'P1', 1);");
  assert.equal(badFk.ok, false);
  assert.equal(badFk.errors[0].number, 547);

  // 2e. 重复主键触发 Msg 2627，空值触发 Msg 515
  const dupPk = sb.execute("INSERT INTO dbo.Customer VALUES ('C1', N'重复');");
  assert.equal(dupPk.ok, false);
  assert.equal(dupPk.errors[0].number, 2627);
  const nullErr = sb.execute("INSERT INTO dbo.Customer VALUES ('C3', NULL);");
  assert.equal(nullErr.ok, false);
  assert.equal(nullErr.errors[0].number, 515);

  // 2f. 合法边界值 0 / 8 通过并真实重算
  assert.equal(sb.execute("UPDATE dbo.Product SET Stock = 0 WHERE ProductID = 'P1';").ok, true);
  assert.equal(sb.execute("UPDATE dbo.Product SET Stock = 8 WHERE ProductID = 'P1';").ok, true);
  const q1 = sb.execute("SELECT Stock FROM dbo.Product WHERE ProductID = 'P1';");
  assert.equal(q1.results[0].rows[0][0], 8);

  // 2g. 视图 + GROUP BY + HAVING + 索引前后真实 EXPLAIN QUERY PLAN 变化
  assert.equal(sb.execute('CREATE VIEW dbo.vw_Sales AS SELECT o.CustomerID, SUM(o.Qty) AS TotalQty FROM dbo.Orders o GROUP BY o.CustomerID HAVING SUM(o.Qty) >= 1;').ok, true);
  const vq = sb.execute('SELECT * FROM dbo.vw_Sales ORDER BY CustomerID;');
  assert.equal(vq.ok, true);
  assert.equal(vq.results[0].rows.length, 2);

  const planBefore = sb.explainPlan("SELECT * FROM dbo.Orders WHERE CustomerID = 'C1';");
  assert.equal(planBefore.ok, true);
  assert.equal(planBefore.usesIndex, false);
  assert.ok(planBefore.planSourceLabel.includes('沙盒实算'));

  assert.equal(sb.execute('CREATE NONCLUSTERED INDEX IX_Orders_Cust ON dbo.Orders(CustomerID);').ok, true);
  const planAfter = sb.explainPlan("SELECT * FROM dbo.Orders WHERE CustomerID = 'C1';");
  assert.equal(planAfter.ok, true);
  assert.equal(planAfter.usesIndex, true);

  // 2h. E12 影响行事前预览（SAVEPOINT 自动回滚，不破坏当前数据）
  const imp = sb.previewImpact('UPDATE dbo.Product SET Price = 1;');
  assert.equal(imp.ok, true);
  assert.equal(imp.dangerFullTable, true);
  assert.equal(imp.affectedCount, 2);
  assert.equal(sb.execute("SELECT Price FROM dbo.Product WHERE ProductID = 'P1';").results[0].rows[0][0], 38);

  // 2i. 真实事务 BEGIN TRAN / ROLLBACK
  assert.equal(sb.execute('BEGIN TRAN; UPDATE dbo.Product SET Price = 1;').ok, true);
  assert.equal(sb.execute("SELECT Price FROM dbo.Product WHERE ProductID = 'P1';").results[0].rows[0][0], 1);
  assert.equal(sb.execute('ROLLBACK TRAN;').ok, true);
  assert.equal(sb.execute("SELECT Price FROM dbo.Product WHERE ProductID = 'P1';").results[0].rows[0][0], 38);

  // 2j. GO 批处理变量作用域校验 Msg 137
  const goBad = sb.execute('DECLARE @Rate DECIMAL(4,2) = 0.85;\nGO\nSELECT @Rate AS R;');
  assert.equal(goBad.ok, false);
  assert.equal(goBad.errors[0].number, 137);
  const goGood = sb.execute('DECLARE @Rate DECIMAL(4,2) = 0.85; SELECT @Rate AS R;');
  assert.equal(goGood.ok, true);
  assert.equal(goGood.results[0].rows[0][0], 0.85);

  // 2k. E10 导出脚本并在独立空白库复跑核验
  const replay = sb.replayInFreshDatabase('XN_E09_Test', 'XN_E09_Replay');
  assert.equal(replay.ok, true);
  assert.equal(replay.diffs.length, 0);
  assert.equal(replay.tableCount, 3);

  // 2l. 语法检查不修改数据
  const synBad = sb.checkSyntax('SELECT * FORM dbo.Product;');
  assert.equal(synBad.ok, false);
  const synOk = sb.checkSyntax('SELECT TOP (5) * FROM dbo.Product;');
  assert.equal(synOk.ok, true);

  sb.destroy();
});

// 3. E01/E02 冲突单据与可信源比对器
check('03-conflict-slips-dynamic', () => {
  const r1 = computeConflictSlips();
  assert.equal(r1.ok, false);
  assert.ok(r1.conflictCount >= 2);
  const r2 = computeConflictSlips({
    sources: [
      { id: 'a', label: 'A', rows: [{ orderId: 'O1', customer: 'X', item: '橙', qty: 5, unitPrice: 38, status: 'Paid' }] },
      { id: 'b', label: 'B', rows: [{ orderId: 'O1', customer: 'X', item: '橙', qty: 5, unitPrice: 38, status: 'Paid' }] },
    ],
  });
  assert.equal(r2.ok, true);
  assert.equal(r2.amountSpread, 0);
});

// 4. E03/E04 交互式 E-R 图 + 转关系模式 + 规则检验
check('04-er-mapper-dynamic', () => {
  const st = createErModelerState();
  const badBridge = applyErModelerAction(st, { type: 'set_mn_bridge', useBridge: false });
  assert.equal(badBridge.result.ok, false);
  const blockMulti = applyErModelerAction(badBridge.state, { type: 'insert_sample_item', orderId: 'O101', productId: 'P3', qty: 1, dealPrice: 28 });
  assert.equal(blockMulti.result.ok, false);

  const fixed = applyErModelerAction(badBridge.state, { type: 'set_mn_bridge', useBridge: true });
  assert.equal(fixed.result.ok, true);
  const insOk = applyErModelerAction(fixed.state, { type: 'insert_sample_item', orderId: 'O101', productId: 'P3', qty: 2, dealPrice: 28 });
  assert.equal(insOk.result.ok, true);

  const drift = applyErModelerAction(insOk.state, { type: 'set_deal_price_location', location: 'Product' });
  assert.ok(drift.result.priceAudit.priceDistortion > 0);
});

// 5. E05 字段类型/长度/约束边界与数据字典生成器
check('05-type-boundary-and-dictionary', () => {
  assert.equal(testTypeBoundary({ type: 'TINYINT' }, 300).ok, false);
  assert.equal(testTypeBoundary({ type: 'TINYINT' }, 200).ok, true);
  assert.equal(testTypeBoundary({ type: 'VARCHAR', length: 4 }, '黔阳冰糖橙').ok, false);
  assert.equal(testTypeBoundary({ type: 'NVARCHAR', length: 5 }, '黔阳冰糖橙').ok, true);
  assert.equal(testTypeBoundary({ type: 'INT', checkMin: 0 }, -1).ok, false);
  const dict = generateDataDictionary('Product');
  assert.equal(dict.ok, true);
  assert.ok(dict.ddl.includes('CREATE TABLE dbo.Product'));
});

// 6. E06 关系代数分步执行器
check('06-relational-algebra-stepper', () => {
  const base = {
    Cooperative: [{ CoopID: 'COOP_A', CoopName: 'A' }, { CoopID: 'COOP_C', CoopName: 'C' }],
    Orders: [{ OrderID: 'O1', CoopID: 'COOP_A', Status: 'Paid' }, { OrderID: 'O2', CoopID: 'COOP_C', Status: 'Cancelled' }],
  };
  const incompat = runRelationalAlgebraPipeline(base, [{ op: 'difference', left: 'Cooperative', right: 'Orders' }]);
  assert.equal(incompat.ok, false);
  assert.equal(incompat.errors[0].code, 'UNION_INCOMPATIBLE');

  const ok = runRelationalAlgebraPipeline(base, [
    { op: 'project', input: 'Cooperative', columns: ['CoopID'], as: 'R' },
    { op: 'select', input: 'Orders', predicate: { field: 'Status', op: '=', value: 'Paid' }, as: 'P' },
    { op: 'project', input: 'P', columns: ['CoopID'], as: 'S' },
    { op: 'difference', left: 'R', right: 'S', as: 'Diff' },
  ]);
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.finalResult.rows, [{ CoopID: 'COOP_C' }]);
});

// 7. E07 关系演算安全性与反例证伪
check('07-relational-calculus-safety', () => {
  assert.equal(evaluateRelationalCalculus({ formulaId: 'unsafe_open_negation' }).isSafe, false);
  const ce = evaluateRelationalCalculus({
    formulaId: 'wrong_exists_not_paid',
    orders: [
      { OrderID: 'O1', CoopID: 'COOP_A', Status: 'Paid', Amount: 100 },
      { OrderID: 'O2', CoopID: 'COOP_A', Status: 'Cancelled', Amount: 20 },
    ],
  });
  assert.equal(ce.equivalentToRef, false);
  assert.ok(ce.falsePositives.includes('COOP_A'));
});

// 8. E08 实例/数据库/上下文诊断器（含动态 instances 配置与 XiangNong_Try 只读定位）
check('08-instance-context-diagnostician', () => {
  assert.equal(diagnoseSqlContext({ currentDb: 'master', queryAction: 'CREATE_TABLE' }).ok, false);
  assert.equal(diagnoseSqlContext({ currentDb: 'XiangNong_Lab', queryAction: 'CREATE_TABLE' }).ok, false);
  const good = diagnoseSqlContext({ currentDb: 'XN_E08_01', queryAction: 'SELECT_READONLY' });
  assert.equal(good.ok, true);
  assert.equal(good.executionCategory, 'teaching-simulation');

  // 实测 E08 manifest.lab.config.instances（LAB-HOST\XN_DEV_01 + XiangNong_Try）
  const m08 = JSON.parse(fs.readFileSync(new URL('../../courses/E08/manifest.json', import.meta.url), 'utf8'));
  const w08 = DATABASE_PLUGIN.mountTool(null, DB_TOOL_IDS.INSTANCE_DIAG, { episodeId: 'E08', config: m08.lab.config });
  const badObj = w08.runAction('diagnose', { instanceName: 'LAB-HOST\\XN_DEV_01', currentDb: 'master', targetObject: 'Product', queryAction: 'SELECT_READONLY' });
  assert.equal(badObj.ok, false);
  assert.equal(badObj.errors[0].code, 'INVALID_OBJECT_208');
  const tryOk = w08.runAction('diagnose', { instanceName: 'LAB-HOST\\XN_DEV_01', currentDb: 'XiangNong_Try', targetObject: 'Product', queryAction: 'SELECT_READONLY' });
  assert.equal(tryOk.ok, true, JSON.stringify(tryOk.errors));
  assert.equal(tryOk.rows.length, 3);
  w08.destroy();
});

// 9. E11/E13/E14 异常复现 + 属性闭包 + 候选码 + 范式 + 无损分解伪元组
check('09-fd-closure-keys-nf-lossless', () => {
  const anom = applyAnomalyLabAction(createAnomalyLabState(), { type: 'update_anomaly', newPhone: '0745-999' });
  assert.equal(anom.result.ok, false);
  assert.equal(anom.result.distinctPhones.length, 2);

  const closure = computeAttributeClosure(['ProductID']);
  assert.equal(closure.isSuperKey, false);
  assert.ok(closure.closure.includes('CoopPhone'));

  const keys = findCandidateKeys();
  assert.deepEqual(keys.candidateKeys, [['OrderID', 'ProductID']]);

  const nf = analyzeNormalForms();
  assert.equal(nf.highestNF, '1NF');
  assert.ok(nf.partialViolations.length > 0);
  assert.ok(nf.transitiveViolations.length > 0);

  const lossy = checkLosslessDecomposition({
    fragments: [{ name: 'R1', attrs: ['OrderID', 'County'] }, { name: 'R2', attrs: ['County', 'ProductID', 'CoopID'] }],
  });
  assert.equal(lossy.isLossless, false);
  assert.ok(lossy.spuriousCount > 0);

  const lossless = checkLosslessDecomposition({
    fragments: [{ name: 'R1', attrs: ['OrderID', 'ProductID'] }, { name: 'R2', attrs: ['ProductID', 'CoopID', 'County'] }],
  });
  assert.equal(lossless.isLossless, true);
  assert.equal(lossless.spuriousCount, 0);
});

// 10. E19 游标逐行状态机与集合式对比
check('10-cursor-lifecycle-stepper', () => {
  let st = createCursorStepperState();
  assert.equal(applyCursorStepperAction(st, { type: 'fetch_next' }).result.ok, false);
  st = applyCursorStepperAction(st, { type: 'open' }).state;
  st = applyCursorStepperAction(st, { type: 'fetch_next' }).state;
  st = applyCursorStepperAction(st, { type: 'fetch_next' }).state;
  st = applyCursorStepperAction(st, { type: 'fetch_next' }).state;
  const eof = applyCursorStepperAction(st, { type: 'fetch_next' });
  assert.equal(eof.result.fetchStatus, -1);
  assert.equal(eof.state.accGross, 157);
  assert.equal(eof.state.accNet, 118);
  st = applyCursorStepperAction(eof.state, { type: 'close' }).state;
  const done = applyCursorStepperAction(st, { type: 'deallocate' });
  assert.equal(done.result.lifecycleComplete, true);

  // 空集边界（rows: [] 不得回退默认 3 行，首次 FETCH 直接 @@FETCH_STATUS = -1）
  let emptySt = createCursorStepperState([]);
  assert.equal(emptySt.rows.length, 0);
  emptySt = applyCursorStepperAction(emptySt, { type: 'open' }).state;
  const emptyFetch = applyCursorStepperAction(emptySt, { type: 'fetch_next' });
  assert.equal(emptyFetch.result.fetchStatus, -1);
  assert.equal(emptyFetch.state.accNet, 0);
});

// 11. E20/E21/E22 T-SQL 精度 / GO 批次 / 存储过程与多行触发器
check('11-tsql-precision-batches-proc-trigger', () => {
  const p = computeTsqlPrecision({ numA: 5, numB: 2, unitPrice: 19.9, qty: 3, discount: 0.85, bonus: null });
  assert.equal(p.intDivision, 2);
  assert.equal(p.decimalDivision, 2.5);
  assert.equal(p.nullPropagated, null);

  // E20 DECIMAL(10,4) 精度（75/200 = 0.375，不强截 0.38）与括号运算顺序对比
  const p4 = computeTsqlPrecision({ numA: 75, numB: 200, scale: 4, unitPrice: 50, shipping: 10, discount: 0.8 });
  assert.equal(p4.decimalDivision, 0.375);
  assert.notEqual(p4.precedenceNoParens, p4.precedenceWithParens);

  const b = analyzeTsqlBatchesAndFunctions({
    sqlText: 'DECLARE @X INT = 1;\nGO\nSELECT @X;',
    whileConfig: { start: 5, step: 1 },
  });
  assert.equal(b.ok, false);
  assert.ok(b.errors.some((e) => e.code === 'MSG_137_SCOPE'));
  assert.ok(b.errors.some((e) => e.code === 'INFINITE_LOOP_GUARD'));

  const spBug = runStoredProcAndTriggerLab({ initialStock: 10, mode: 'naive_single_row_trigger' });
  assert.equal(spBug.ok, false);
  assert.equal(spBug.leakage, 2);
  const spOk = runStoredProcAndTriggerLab({ initialStock: 10, mode: 'set_based_proc' });
  assert.equal(spOk.ok, true);
  assert.equal(spOk.stockAfter, 5);
});

// 12. E23 双会话并发事务、锁阻塞、死锁 Msg 1205、超时退出 Msg 1222 与释放自有会话
check('12-dual-session-tx-lock-timeout-deadlock', () => {
  let st = createDualSessionTxState({ initialStock: 5, initialOrders: 4 });
  assert.equal(st.committedData.P1.Stock, 5);
  assert.equal(st.committedData.orderCount, 4);

  st = applyDualSessionTxAction(st, { session: 'S1', type: 'begin_tx' }).state;
  st = applyDualSessionTxAction(st, { session: 'S1', type: 'update_deduct', resource: 'P1', qty: 1 }).state;

  // READ COMMITTED 下 S2 读被阻塞
  const blk = applyDualSessionTxAction(st, { session: 'S2', type: 'select', resource: 'P1' });
  assert.equal(blk.result.blocked, true);

  // 超时退出 Msg 1222
  const to = applyDualSessionTxAction(blk.state, { session: 'S2', type: 'timeout_exit' });
  assert.equal(to.result.timedOut, true);
  assert.equal(to.result.code, 'MSG_1222_LOCK_TIMEOUT');

  // 死锁环路检测 Msg 1205
  st = applyDualSessionTxAction(to.state, { session: 'S2', type: 'begin_tx' }).state;
  st = applyDualSessionTxAction(st, { session: 'S2', type: 'update_deduct', resource: 'P4', qty: 1 }).state;
  st = applyDualSessionTxAction(st, { session: 'S2', type: 'update_deduct', resource: 'P1', qty: 1 }).state;
  const dl = applyDualSessionTxAction(st, { session: 'S1', type: 'update_deduct', resource: 'P4', qty: 1 });
  assert.equal(dl.result.deadlock, true);
  assert.equal(dl.result.errors[0].code, 'MSG_1205_DEADLOCK');

  // 主动释放自有会话
  const rel = applyDualSessionTxAction(dl.state, { session: 'S2', type: 'release_own_session' });
  assert.equal(rel.result.ok, true);
  assert.equal(rel.state.locks.P4.length, 0);
});

// 13. E24 四表备份恢复链、STOPAT、四库对比与六步最小权限
check('13-e24-backup-restore-perm', () => {
  const badChain = validateBackupChain([
    { type: 'FULL', recoveryMode: 'NORECOVERY' },
    { type: 'LOG', recoveryMode: 'NORECOVERY' },
    { type: 'DIFF', recoveryMode: 'RECOVERY' },
  ]);
  assert.equal(badChain.ok, false);

  const badStop = validateBackupChain([
    { type: 'FULL', recoveryMode: 'NORECOVERY' },
    { type: 'DIFF', recoveryMode: 'NORECOVERY' },
    { type: 'LOG', recoveryMode: 'RECOVERY' },
  ], { stopAt: '2026-12-16 14:35:00' });
  assert.equal(badStop.ok, false);

  const okChain = validateBackupChain([
    { type: 'FULL', recoveryMode: 'NORECOVERY' },
    { type: 'DIFF', recoveryMode: 'NORECOVERY' },
    { type: 'LOG', recoveryMode: 'RECOVERY' },
  ], { stopAt: '2026-12-16 14:31:00' });
  assert.equal(okChain.ok, true);
  const four = compareFourDatabases();
  assert.equal(four.databases.length, 4);
  const fullDb = four.databases.find((d) => d.key === 'full');
  const diffDb = four.databases.find((d) => d.key === 'diff');
  const timeDb = four.databases.find((d) => d.key === 'time');
  const origDb = four.databases.find((d) => d.key === 'origin');
  assert.deepEqual([fullDb.orderCount, fullDb.orderItemCount, fullDb.totalStock], [3, 4, 155]);
  assert.deepEqual([diffDb.orderCount, diffDb.orderItemCount, diffDb.totalStock], [4, 6, 152]);
  assert.deepEqual([timeDb.orderCount, timeDb.orderItemCount, timeDb.totalStock], [5, 8, 148]);
  assert.deepEqual(timeDb.prices, { P1: 59, P2: 39, P3: 88, P4: 68 });
  assert.equal(origDb.p1Price, 1);
  assert.equal(verifyPermissionMatrix().ok, true);
  assert.equal(verifyPermissionMatrix({ kefuBaseCustomerSelect: true }).ok, false);
});

// 14. 全部 12 个工具无头 mountTool + F8 暂停 + destroy() 验证
await checkAsync('14-mountTool-all-12-and-destroy', async () => {
  for (const id of Object.values(DB_TOOL_IDS)) {
    const inst = DATABASE_PLUGIN.mountTool(null, id, { episodeId: 'E10' });
    assert.equal(inst.toolId, id);
    inst.setPaused(true);
    const blocked = await inst.runAction('execute', { sql: 'SELECT 1;' });
    assert.equal(blocked.ok, false);
    inst.setPaused(false);
    inst.destroy();
  }
});

// 15. 后端 db-adapter.mjs 保护五库拦截、归属门禁、脱敏、路径收口与 F8 在途放行/新提交拒绝
await checkAsync('15-db-adapter-security-gates-and-f8', async () => {
  const offline = createDbAdapter({ allowLiveSql: false });
  for (const db of ['XiangNong_Lab', 'XiangNong_Lab_Full', 'XiangNong_Lab_Diff', 'XiangNong_Lab_Time', 'XN24_01', 'master']) {
    const r = await offline.executeControlled({ episodeId: 'E10', runMode: 'real', targetDb: db, sql: 'CREATE TABLE T1 (Id INT);' });
    assert.equal(r.ok, false, `must reject write on ${db}`);
    assert.equal(r.httpStatus, 403);
  }
  const xp = await offline.executeControlled({ episodeId: 'E10', runMode: 'real', targetDb: 'XH24_T_E10_01', sql: "EXEC xp_cmdshell 'dir';" });
  assert.equal(xp.ok, false);
  assert.equal(xp.code, 'FORBIDDEN_HOST_COMMAND');

  const unowned = await offline.executeControlled({ episodeId: 'E10', runMode: 'real', targetDb: 'OtherProdDb', sql: 'INSERT INTO T VALUES (1);' });
  assert.equal(unowned.ok, false);
  assert.equal(unowned.code, 'UNOWNED_DB_WRITE_DENIED');

  const cross = await offline.executeControlled({ episodeId: 'E10', runMode: 'real', targetDb: 'XH24_T_E12_01', sql: 'INSERT INTO T VALUES (1);' });
  assert.equal(cross.ok, false);
  assert.equal(cross.code, 'CROSS_LESSON_DB_DENIED');

  const offlineReal = await offline.executeControlled({ episodeId: 'E10', runMode: 'real', targetDb: 'XH24_T_E10_01', sql: 'SELECT 1;' });
  assert.equal(offlineReal.ok, false);
  assert.equal(offlineReal.code, 'LIVE_SQL_NOT_CONNECTED');

  const trav = offline.listVerifiedFiles({ runMode: 'real', subDir: '..\\Windows' });
  assert.equal(trav.ok, false);

  const sanitized = offline.sanitizeDbErrorMessage('Error sk-1234567890abcdef at C:\\Users\\teacher\\secret.bak');
  assert.ok(!sanitized.includes('sk-1234567890'));
  assert.ok(!sanitized.includes('teacher'));

  // 模拟受控测试替身验证 F8 暂停放行已提交在途 SQL + 拒绝新提交 + 恢复同步
  let finishInFlight;
  const mockLive = createDbAdapter({
    allowLiveSql: true,
    liveExecutorKind: 'offline-test-double',
    liveExecutor: ({ sql }) => new Promise((resolve) => {
      finishInFlight = () => resolve({ ok: true, results: [{ columns: ['Len'], rows: [[sql.length]] }], messages: [{ kind: 'info', text: 'ok' }] });
    }),
  });
  const inFlightP = mockLive.executeControlled({ sessionId: 's1', episodeId: 'E10', runMode: 'real', targetDb: 'XH24_T_E10_01', sql: 'SELECT 1;' });
  const pauseInfo = mockLive.setPaused('s1', true);
  assert.equal(pauseInfo.paused, true);
  assert.equal(pauseInfo.inFlightCount, 1);

  const rejectNew = await mockLive.executeControlled({ sessionId: 's1', episodeId: 'E10', runMode: 'real', targetDb: 'XH24_T_E10_01', sql: 'SELECT 2;' });
  assert.equal(rejectNew.ok, false);
  assert.equal(rejectNew.httpStatus, 423);
  assert.equal(rejectNew.code, 'PAUSED_REJECT_NEW');

  finishInFlight();
  const completed = await inFlightP;
  assert.equal(completed.ok, true);
  assert.equal(completed.completedDuringPause, true);
  assert.equal(completed.executionCategory, 'teaching-simulation');
  assert.equal(completed.isTestDouble, true);

  const resumed = mockLive.setPaused('s1', false);
  assert.equal(resumed.paused, false);
  assert.equal(resumed.syncedResults.length, 1);
  assert.equal(resumed.syncedResults[0].ok, true);

  offline.destroy();
  mockLive.destroy();
});

// 16. R2-01 真实 SSMS 初始化契约（E17 零缺表 / E10 严格空白 / E09 结构化初始化 / 续讲快照保留 / 初始化报错显式暴露）
await checkAsync('16-r2-01-ssms-init-contract', async () => {
  const readManifest = (ep) => JSON.parse(fs.readFileSync(new URL(`../../courses/${ep}/manifest.json`, import.meta.url), 'utf8'));

  // E17: 不手动灌表直接执行三社查询，绝不报 208
  const m17 = readManifest('E17');
  const w17 = DATABASE_PLUGIN.mountTool(null, DB_TOOL_IDS.SSMS, { episodeId: 'E17', runMode: 'simulation', config: m17.lab.config });
  await w17.ensureSandbox();
  assert.equal(w17.getState().initStatus, 'ready');
  const q17 = await w17.runAction('execute', { sql: 'SELECT CoopID, CoopName FROM Cooperative ORDER BY CoopID;' });
  assert.equal(q17.ok, true, JSON.stringify(q17.errors));
  assert.equal(q17.rows.length, 3);
  assert.equal(q17.rows[2].CoopID, 'COOP_C');
  w17.destroy();

  // E10: startBlank=true 必须保持 0 表空白库，绝不预先完成作业
  const m10 = readManifest('E10');
  const w10 = DATABASE_PLUGIN.mountTool(null, DB_TOOL_IDS.SSMS, { episodeId: 'E10', runMode: 'simulation', config: m10.lab.config });
  const sb10 = await w10.ensureSandbox();
  const db10 = sb10.getCatalog().databases.find((d) => d.name === sb10.currentDb);
  assert.equal(w10.getState().initStatus, 'blank');
  assert.equal(db10.tables.length, 0);
  // 建表后导出快照，模拟关闭重开窗口续讲 -> 保留学生已建表进度，不清空！
  await w10.runAction('execute', { sql: "CREATE TABLE Product (ProductID VARCHAR(10) PRIMARY KEY); INSERT INTO Product VALUES ('P1');" });
  const snap10 = w10.getState().__sandboxSnapshot;
  w10.destroy();

  const w10Resume = DATABASE_PLUGIN.mountTool(null, DB_TOOL_IDS.SSMS, {
    episodeId: 'E10',
    runMode: 'simulation',
    config: m10.lab.config,
    initialState: { __sandboxSnapshot: snap10 },
  });
  await w10Resume.ensureSandbox();
  assert.equal(w10Resume.getState().initStatus, 'restored');
  const resumeQ = await w10Resume.runAction('execute', { sql: 'SELECT COUNT(*) AS Cnt FROM Product;' });
  assert.equal(resumeQ.ok, true);
  assert.equal(resumeQ.rows[0].Cnt, 1);
  w10Resume.destroy();

  // E09: 负库存直接触发 CHECK 约束 547（而非 208 缺表）
  const m09 = readManifest('E09');
  const w09 = DATABASE_PLUGIN.mountTool(null, DB_TOOL_IDS.SSMS, { episodeId: 'E09', runMode: 'simulation', config: m09.lab.config });
  await w09.ensureSandbox();
  const r09 = await w09.runAction('execute', { sql: "UPDATE Product SET Stock = -5 WHERE ProductID = 'P1';" });
  assert.equal(r09.ok, false);
  assert.equal(r09.errors[0].number, 547);
  w09.destroy();

  // 初始化 SQL 语法错误必须显式报告 initStatus='failed'，绝不静默吞错
  const wBad = DATABASE_PLUGIN.mountTool(null, DB_TOOL_IDS.SSMS, {
    episodeId: 'E99',
    runMode: 'simulation',
    config: { initialDb: 'XN_BadInit', initSql: 'CREATE TABEL Broken (;' },
  });
  await wBad.ensureSandbox();
  assert.equal(wBad.getState().initStatus, 'failed');
  assert.ok(Array.isArray(wBad.getState().initError) && wBad.getState().initError.length > 0);
  wBad.destroy();
});

// 17. R2-02 回调富结构、同引用去重与 E11/E13/E14 db.fd-norm 补强验证
await checkAsync('17-r2-02-callback-dedup-and-fd-norm-fixes', async () => {
  // SSMS onResult & onComputeResult 同函数引用仅触发一次，且携带平铺 sql/rows/results/payload
  const seen = [];
  const cb = (res) => seen.push(res);
  const w = DATABASE_PLUGIN.mountTool(null, DB_TOOL_IDS.SSMS, {
    episodeId: 'E17',
    runMode: 'simulation',
    config: { initialDb: 'XN_CbTest', initSql: "CREATE TABLE T (Id INT PRIMARY KEY, Val INT); INSERT INTO T VALUES (1, 42);" },
    onResult: cb,
    onComputeResult: cb,
  });
  await w.ensureSandbox();
  await w.runAction('execute', { sql: 'SELECT Id, Val FROM T;' });
  assert.equal(seen.length, 1);
  assert.equal(seen[0].toolId, DB_TOOL_IDS.SSMS);
  assert.equal(seen[0].action, 'execute');
  assert.equal(seen[0].sql, 'SELECT Id, Val FROM T;');
  assert.equal(seen[0].rows[0].Val, 42);
  assert.equal(seen[0].payload.rows[0].Val, 42);
  w.destroy();

  // db.fd-norm: E11 test_fd / E13 verify_candidate_key / E14 custom ship_rule_bcnf
  const fdSeen = [];
  const fdCb = (res) => fdSeen.push(res);
  const fdWidget = DATABASE_PLUGIN.mountTool(null, DB_TOOL_IDS.FD_NORM, {
    episodeId: 'E13',
    onResult: fdCb,
    onComputeResult: fdCb,
  });
  // 挂载时不产生幽灵回调
  assert.equal(fdSeen.length, 0);

  // E11: ProductID -> UnitPrice 被数据反例证伪；(OrderID, ProductID) -> UnitPrice 成立
  const badFd = fdWidget.runAction('test_fd', { lhs: ['ProductID'], rhs: 'UnitPrice' });
  assert.equal(badFd.ok, false);
  assert.ok(badFd.counterexamples.length > 0);
  const goodFd = fdWidget.runAction('test_fd', { lhs: ['OrderID', 'ProductID'], rhs: 'UnitPrice' });
  assert.equal(goodFd.ok, true);

  // E13: 非极小超码 (OrderID, ProductID, CoopID) 必须被拒；(OrderID, ProductID) 通过
  const nonMinKey = fdWidget.runAction('verify_candidate_key', { proposedKey: ['OrderID', 'ProductID', 'CoopID'] });
  assert.equal(nonMinKey.ok, false);
  assert.equal(nonMinKey.errors[0].code, 'SUPERKEY_NOT_MINIMAL');
  const minKey = fdWidget.runAction('verify_candidate_key', { proposedKey: ['OrderID', 'ProductID'] });
  assert.equal(minKey.ok, true);
  assert.equal(minKey.isCandidateKey, true);

  // E14: ShipRule BCNF 分解无损但丢失依赖 (County, WarehouseCode) -> CoopID
  const shipRule = fdWidget.runAction('check_decomp', {
    presetId: 'ship_rule_bcnf',
    fragments: [
      { name: 'S1', attrs: ['CoopID', 'County'] },
      { name: 'S2', attrs: ['CoopID', 'WarehouseCode'] },
    ],
    fds: [
      { lhs: ['CoopID'], rhs: ['County'] },
      { lhs: ['County', 'WarehouseCode'], rhs: ['CoopID'] },
    ],
  });
  assert.equal(shipRule.isLossless, true, JSON.stringify(shipRule.errors));
  assert.equal(shipRule.preservesDependencies, false);
  assert.equal(shipRule.dependencyPreserving, false);
  assert.ok(shipRule.lostFds.length > 0);
  assert.equal(fdSeen.length, 5);
  fdWidget.destroy();
});

// 18. R2-05 真实模式无执行器禁止悄悄退回沙盒伪标实测 + 离线测试替身全 5 场景覆盖
await checkAsync('18-r2-05-honest-real-mode-and-offline-doubles', async () => {
  // SSMS 在 runMode='real' 且未提供 executeRemoteSql 时绝不冒充 sqlserver-live 且绝不悄悄执行本地 sql.js
  const wRealNoExec = DATABASE_PLUGIN.mountTool(null, DB_TOOL_IDS.SSMS, { episodeId: 'E17', runMode: 'real' });
  assert.notEqual(wRealNoExec.getState().executionCategory, 'sqlserver-live');
  const resNoExec = await wRealNoExec.runAction('execute', { sql: 'SELECT 1;' });
  assert.equal(resNoExec.ok, false);
  assert.equal(resNoExec.code, 'LIVE_SQL_NOT_CONNECTED');
  assert.notEqual(resNoExec.executionCategory, 'sqlserver-live');
  wRealNoExec.destroy();

  // 离线测试替身 1：连接成功但明确标注 isTestDouble=true & teaching-simulation（绝不伪标 SQL Server 实测）
  const adOk = createDbAdapter({ allowLiveSql: true, liveExecutor: createOfflineTestDoubleExecutor('connected_ok') });
  const okCheck = await adOk.checkConnection({ episodeId: 'E10', runMode: 'real', targetDb: 'XH24_T_E10_01' });
  assert.equal(okCheck.ok, true);
  assert.equal(okCheck.isTestDouble, true);
  assert.equal(okCheck.executionCategory, 'teaching-simulation');
  const okExec = await adOk.executeControlled({ episodeId: 'E10', runMode: 'real', targetDb: 'XH24_T_E10_01', sql: 'SELECT 1;' });
  assert.equal(okExec.ok, true);
  assert.equal(okExec.isTestDouble, true);
  assert.notEqual(okExec.executionCategory, 'sqlserver-live');
  adOk.destroy();

  // 离线测试替身 2：连接拒绝 -> 明确失败并建议切模拟
  const adRefused = createDbAdapter({ allowLiveSql: true, liveExecutor: createOfflineTestDoubleExecutor('connection_refused') });
  const refCheck = await adRefused.checkConnection({ episodeId: 'E10', runMode: 'real', targetDb: 'XH24_T_E10_01' });
  assert.equal(refCheck.ok, false);
  assert.equal(refCheck.code, 'LIVE_CONNECTION_REFUSED');
  assert.equal(refCheck.fallbackRecommended, true);
  adRefused.destroy();

  // 离线测试替身 3：权限拒绝 -> 403 + 建议回退
  const adPerm = createDbAdapter({ allowLiveSql: true, liveExecutor: createOfflineTestDoubleExecutor('permission_denied') });
  const permExec = await adPerm.executeControlled({ episodeId: 'E10', runMode: 'real', targetDb: 'XH24_T_E10_01', sql: 'SELECT 1;' });
  assert.equal(permExec.ok, false);
  assert.equal(permExec.httpStatus, 403);
  assert.equal(permExec.code, 'LIVE_PERMISSION_DENIED');
  adPerm.destroy();

  // 离线测试替身 4：执行超时 -> 504 LIVE_EXECUTION_TIMEOUT
  const adTimeout = createDbAdapter({ allowLiveSql: true, timeoutMs: 30, liveExecutor: createOfflineTestDoubleExecutor('timeout', { delayMs: 120 }) });
  const toExec = await adTimeout.executeControlled({ episodeId: 'E10', runMode: 'real', targetDb: 'XH24_T_E10_01', sql: 'SELECT 1;' });
  assert.equal(toExec.ok, false);
  assert.equal(toExec.httpStatus, 504);
  assert.equal(toExec.code, 'LIVE_EXECUTION_TIMEOUT');
  adTimeout.destroy();

  // 离线测试替身 5：F8 暂停期间在途 SQL 自然完成并在恢复时同步
  const slowExec = createOfflineTestDoubleExecutor('in_flight_slow');
  const adSlow = createDbAdapter({ allowLiveSql: true, liveExecutor: slowExec });
  const pSlow = adSlow.executeControlled({ sessionId: 'r2-f8', episodeId: 'E10', runMode: 'real', targetDb: 'XH24_T_E10_01', sql: 'SELECT 1;' });
  adSlow.setPaused('r2-f8', true);
  const blockedNew = await adSlow.executeControlled({ sessionId: 'r2-f8', episodeId: 'E10', runMode: 'real', targetDb: 'XH24_T_E10_01', sql: 'SELECT 2;' });
  assert.equal(blockedNew.httpStatus, 423);
  assert.equal(slowExec.completeInFlight(), true);
  const doneSlow = await pSlow;
  assert.equal(doneSlow.ok, true);
  assert.equal(doneSlow.completedDuringPause, true);
  assert.equal(adSlow.setPaused('r2-f8', false).syncedResults.length, 1);
  adSlow.destroy();
});

console.log(results.join('\n'));
console.log(`\n[db-sql-engine verify] ${passed}/${passed} PASS`);
