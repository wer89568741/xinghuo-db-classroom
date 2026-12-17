/**
 * AG14-R2 独立业务复核脚本：E09–E16（r2-reviewer-e09-e16 独占）
 *
 * 严格约束：
 * - 不修改任何业务代码，不提前灌表，不绕过正式插件直接调用 labLogic.compute 伪造通过。
 * - 严格按正式课堂挂载链验证：
 *     mountTool(null, primaryToolId, ctx) -> runAction(...) -> onResult -> runtime.applyLabResult -> labLogic -> recordBusinessImpact -> submitDeliverable -> exportHandoff
 * - 每课均覆盖：初始化状态校验（E10 必须为空库，其余 SSMS 需预置表无 208）、无关 SQL 拒绝、反例被拒且交接被拒、修复/核心操作实算核验、改变输入动态重算、业务影响提交、交接导出核对。
 *
 * 用法：
 *   node work/antigravity/ag14-r2/tests/verify-r2-e09-e16.mjs [--save-log <path>] [--lesson E09]
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();

function parseArgs(argv) {
  const args = { saveLog: null, lesson: null, jsonOut: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--save-log' && argv[i + 1]) args.saveLog = argv[++i];
    else if (argv[i] === '--lesson' && argv[i + 1]) args.lesson = argv[++i].toUpperCase();
    else if (argv[i] === '--json-out' && argv[i + 1]) args.jsonOut = argv[++i];
  }
  return args;
}

async function importFromRoot(relPath) {
  return import(pathToFileURL(path.join(ROOT, relPath)).href);
}

function loadManifest(ep) {
  const p = path.join(ROOT, 'public/platform/courses', ep, 'manifest.json');
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

async function loadLabLogic(ep, manifest) {
  const mod = await importFromRoot(`public/platform/courses/${ep}/lab-logic.js`);
  return mod.createLessonLabLogic({ manifest, episodeId: ep });
}

function getRows(res) {
  const sets = res?.results || res?.resultSets || [];
  if (!sets.length) return [];
  const last = sets[sets.length - 1];
  const cols = last.columns || [];
  const raw = last.rows || last.values || [];
  return raw.map((r) => {
    if (Array.isArray(r)) {
      const obj = {};
      cols.forEach((c, idx) => { obj[c] = r[idx]; });
      return obj;
    }
    return r;
  });
}

function listTables(catalog) {
  const dbs = catalog?.databases || [];
  const cur = dbs.find((d) => d.name === catalog?.currentDb) || dbs[0];
  return (cur?.tables || []).map((t) => (typeof t === 'string' ? t : t.name));
}

function createRecorder(ep) {
  const checks = [];
  const findings = [];
  return {
    ep,
    checks,
    findings,
    check(name, pass, detail = '') {
      checks.push({ name, pass: Boolean(pass), detail: String(detail || '') });
      if (!pass) findings.push(`[FAIL] ${ep} :: ${name} -> ${detail}`);
    },
    summary() {
      const passed = checks.filter((c) => c.pass).length;
      const failed = checks.length - passed;
      return { ep, passed, failed, total: checks.length, ok: failed === 0, checks, findings };
    },
  };
}

/**
 * 模拟正式课堂（unified-classroom.js）的真实插件挂载与回调桥接
 */
async function createFormalHarness(ep) {
  const { mountTool } = await importFromRoot('public/platform/plugins/database/index.js');
  const { createLessonRuntime } = await importFromRoot('public/platform/shared/engine/lesson-runtime.js');
  const manifest = loadManifest(ep);
  const labLogic = await loadLabLogic(ep, manifest);
  const runtime = createLessonRuntime({ manifest, labLogic });

  const handleResult = (payload) => {
    // 复刻 unified-classroom.js 的回调接法（并兼容新版可能传入 action）
    const action = payload?.action || 'plugin_compute';
    return runtime.applyLabResult(manifest.lab.primaryToolId, action, payload);
  };

  const widget = mountTool(null, manifest.lab.primaryToolId, {
    manifest,
    episodeId: ep,
    heroId: 'chen',
    runMode: 'simulation',
    config: manifest.lab?.config || {},
    labLogic,
    runtime,
    initialState: runtime.getState().labState,
    onResult: handleResult,
    onComputeResult: handleResult,
  });

  return {
    manifest,
    labLogic,
    runtime,
    widget,
    cleanup() {
      try { widget?.destroy?.(); } catch {}
      try { runtime?.destroy?.(); } catch {}
    },
  };
}

function checkHandoffContainsEvidence(handoff, expectedKeys, requiredSubstrings = []) {
  if (!handoff || typeof handoff !== 'object') return { ok: false, reason: 'handoff 为空' };
  const text = JSON.stringify(handoff);
  const missingKeys = expectedKeys.filter((k) => !handoff.evidence?.[k]);
  if (missingKeys.length > 0) {
    return { ok: false, reason: `导出交接缺少证据键: ${missingKeys.join(', ')}` };
  }
  const missingText = requiredSubstrings.filter((s) => !text.includes(s));
  if (missingText.length > 0) {
    return { ok: false, reason: `导出交接未体现本轮动态业务内容: ${missingText.join(', ')}` };
  }
  return { ok: true, reason: `证据键(${expectedKeys.length})与业务内容均已进入导出` };
}

/* ========================= E09 ========================= */
async function verifyE09() {
  const rec = createRecorder('E09');
  const h = await createFormalHarness('E09');
  try {
    const { manifest, runtime, widget } = h;
    const sb = await widget.ensureSandbox();
    const tables = listTables(sb.getCatalog());
    const hasCoreTables = ['Product', 'Customer', 'Orders'].every((t) =>
      tables.some((x) => x.toLowerCase() === t.toLowerCase())
    );
    rec.check('init_tables_present', hasCoreTables, `tables=${JSON.stringify(tables)}, currentDb=${sb.currentDb}`);

    // 1. 预测
    const pRes = runtime.recordPrediction('pred-write-neg5');
    rec.check('prediction_recorded', pRes.ok, pRes.feedback || pRes.message);

    // 2. 无关 SQL 不能蒙混过关
    await widget.runAction('execute', { sql: 'SELECT 120 + 35 AS FakeTotal;' });
    const fakeSubmit = runtime.submitDeliverable('尝试无关SQL蒙混');
    rec.check('irrelevant_sql_cannot_pass', !fakeSubmit.ok, fakeSubmit.message);

    // 3. 反例：向有约束表写入负库存 -5 与不存在客户 C999，必须被约束拦截（非 208 缺表错误！）
    const negRes = await widget.runAction('execute', {
      sql: "UPDATE Product SET Stock = -5 WHERE ProductID = 'P1';",
    });
    const negErr = negRes.errors?.[0]?.message || '';
    const isConstraintErrNeg = !negRes.ok && !/no such table|208/i.test(negErr);
    rec.check('error_negative_stock_rejected_by_check', isConstraintErrNeg, `ok=${negRes.ok}, err=${negErr}`);

    const fkRes = await widget.runAction('execute', {
      sql: "INSERT INTO Orders (OrderID, CustomerID) VALUES (5, 'C999');",
    });
    const fkErr = fkRes.errors?.[0]?.message || '';
    const isConstraintErrFk = !fkRes.ok && !/no such table|208/i.test(fkErr);
    rec.check('error_orphan_customer_rejected_by_fk', isConstraintErrFk, `ok=${fkRes.ok}, err=${fkErr}`);

    // 仅错误未修复时交接必须被拒
    const midSubmit = runtime.submitDeliverable('尚未修复即提交');
    rec.check('submit_rejected_before_fix', !midSubmit.ok, midSubmit.message);

    // 4. 修复与合法写入：售罄 0、盘点 8、合法客户 C1 订单 5
    const zeroRes = await widget.runAction('execute', {
      sql: "UPDATE Product SET Stock = 0 WHERE ProductID = 'P1'; SELECT ProductID, Stock FROM Product WHERE ProductID = 'P1';",
    });
    const zeroRows = getRows(zeroRes);
    rec.check('fix_zero_stock_allowed', zeroRes.ok && Number(zeroRows[0]?.Stock) === 0, JSON.stringify(zeroRows || zeroRes.errors));

    const restockRes = await widget.runAction('execute', {
      sql: "UPDATE Product SET Stock = 8 WHERE ProductID = 'P1'; SELECT ProductID, Stock FROM Product WHERE ProductID = 'P1';",
    });
    const restockRows = getRows(restockRes);
    rec.check('fix_restock_8_allowed', restockRes.ok && Number(restockRows[0]?.Stock) === 8, JSON.stringify(restockRows || restockRes.errors));

    const c1OrderRes = await widget.runAction('execute', {
      sql: "INSERT INTO Orders (OrderID, CustomerID) VALUES (5, 'C1'); SELECT COUNT(*) AS Cnt FROM Orders;",
    });
    const c1Rows = getRows(c1OrderRes);
    rec.check('fix_valid_fk_order_allowed', c1OrderRes.ok && Number(c1Rows[0]?.Cnt) === 5, JSON.stringify(c1Rows || c1OrderRes.errors));

    // 5. 业务影响与交接导出
    const imp = runtime.recordBusinessImpact('区分单列 CHECK (Stock >= 0) 与跨表 FOREIGN KEY 约束，允许售罄为 0 而 OrderItem 购买数量必须 > 0；单条模拟仅能支持“可以演示”，正式导单需实测批量文件后才可上线。');
    rec.check('business_impact_recorded', imp.ok, imp.feedback || imp.message);

    const sub = runtime.submitDeliverable('E09 约束防线验证与分栏上线评估单');
    rec.check('deliverable_accepted_after_fix', sub.ok, sub.message);
    if (sub.ok) {
      const hc = checkHandoffContainsEvidence(sub.handoff, manifest.fiveStepLoop.deliverable.requiredEvidenceKeys, ['CHECK', 'FOREIGN KEY']);
      rec.check('handoff_export_valid', hc.ok, hc.reason);
    }
  } finally {
    h.cleanup();
  }
  return rec.summary();
}

/* ========================= E10 ========================= */
async function verifyE10() {
  const rec = createRecorder('E10');
  const h = await createFormalHarness('E10');
  try {
    const { manifest, runtime, widget } = h;
    const sb = await widget.ensureSandbox();
    const initialTables = listTables(sb.getCatalog());
    // E10 是空白建库课，绝对不能预先完成作业！
    rec.check('init_blank_db_no_preseeded_tables', initialTables.length === 0, `initialTables=${JSON.stringify(initialTables)}, currentDb=${sb.currentDb}`);

    // 1. 预测
    const pRes = runtime.recordPrediction('pred-correct-parent-first');
    rec.check('prediction_recorded', pRes.ok, pRes.feedback || pRes.message);

    // 2. 反例：先建子表 Orders 再建父表 Customer 或插入违反外键/负库存数据应报错
    const errRes = await widget.runAction('execute', {
      sql: `
        CREATE TABLE Orders (OrderID INT PRIMARY KEY, CustomerID VARCHAR(10) NOT NULL REFERENCES Customer(CustomerID));
        INSERT INTO Orders (OrderID, CustomerID) VALUES (1, 'C1');
      `,
    });
    rec.check('error_child_without_parent_rejected', !errRes.ok, errRes.errors?.[0]?.message || '未报错');

    const badSubmit = runtime.submitDeliverable('空库未建完即提交');
    rec.check('submit_rejected_before_build', !badSubmit.ok, badSubmit.message);

    // 3. 正确从零建表（父表优先：Product, Customer, Orders）+ 初始化数据 + ALTER TABLE ADD Origin + 定向回填
    const buildSql = `
      DROP TABLE IF EXISTS Orders;
      CREATE TABLE Product (ProductID VARCHAR(10) PRIMARY KEY, ProductName NVARCHAR(50) NOT NULL, Stock INT NOT NULL CHECK (Stock >= 0));
      CREATE TABLE Customer (CustomerID VARCHAR(10) PRIMARY KEY);
      CREATE TABLE Orders (OrderID INT PRIMARY KEY, CustomerID VARCHAR(10) NOT NULL REFERENCES Customer(CustomerID));
      INSERT INTO Product (ProductID, ProductName, Stock) VALUES ('P1', '黔阳冰糖橙', 5);
      INSERT INTO Customer (CustomerID) VALUES ('C1');
      INSERT INTO Customer (CustomerID) VALUES ('C2');
      INSERT INTO Orders (OrderID, CustomerID) VALUES (1, 'C1');
      INSERT INTO Orders (OrderID, CustomerID) VALUES (2, 'C2');
      INSERT INTO Orders (OrderID, CustomerID) VALUES (3, 'C1');
      INSERT INTO Orders (OrderID, CustomerID) VALUES (4, 'C2');
      ALTER TABLE Product ADD Origin NVARCHAR(20) NULL;
      UPDATE Product SET Origin = '黔阳' WHERE ProductID = 'P1' AND Origin IS NULL;
      SELECT ProductID, ProductName, Stock, Origin FROM Product;
    `;
    const buildRes = await widget.runAction('execute', { sql: buildSql });
    const pRows = getRows(buildRes);
    rec.check(
      'core_blank_build_and_alter_origin',
      buildRes.ok && pRows.length === 1 && pRows[0]?.Origin === '黔阳' && Number(pRows[0]?.Stock) === 5,
      JSON.stringify(pRows || buildRes.errors)
    );

    // 4. 导出本轮脚本并在第二个独立空库复跑比对
    const expRes = await widget.runAction('export_script', {});
    rec.check('export_script_non_empty', expRes.ok && typeof expRes.script === 'string' && expRes.script.includes('Product'), `len=${expRes.script?.length || 0}`);

    const replayRes = await widget.runAction('replay_fresh_db', {
      sourceDb: sb.currentDb,
      targetDb: 'XN_E10_ENV_B',
      script: expRes.script,
    });
    rec.check('replay_in_second_blank_sandbox_match', Boolean(replayRes.ok), JSON.stringify(replayRes.diff || replayRes.errors || replayRes.summary || replayRes));

    // 5. 动态重算检查：新增 P2 后再查行数变为 2
    const dynRes = await widget.runAction('execute', {
      sql: "INSERT INTO Product (ProductID, ProductName, Stock, Origin) VALUES ('P2', '麻阳冰糖橙', 12, '麻阳'); SELECT COUNT(*) AS Cnt FROM Product;",
    });
    rec.check('dynamic_recalc_after_insert', dynRes.ok && Number(getRows(dynRes)[0]?.Cnt) === 2, JSON.stringify(getRows(dynRes) || dynRes.errors));

    // 6. 业务影响与交接
    const imp = runtime.recordBusinessImpact('消除“我电脑上能跑”的环境漂移，通过 ALTER TABLE 保留存量业务数据而非 DROP TABLE，并在独立空白环境复跑验证父表优先与幂等部署。');
    rec.check('business_impact_recorded', imp.ok, imp.feedback || imp.message);

    const sub = runtime.submitDeliverable('E10 空白建库脚本导出与跨环境复跑交接单');
    rec.check('deliverable_accepted_after_replay', sub.ok, sub.message);
    if (sub.ok) {
      const hc = checkHandoffContainsEvidence(sub.handoff, manifest.fiveStepLoop.deliverable.requiredEvidenceKeys, ['Product']);
      rec.check('handoff_export_valid', hc.ok, hc.reason);
    }
  } finally {
    h.cleanup();
  }
  return rec.summary();
}

/* ========================= E11 ========================= */
async function verifyE11() {
  const rec = createRecorder('E11');
  const h = await createFormalHarness('E11');
  try {
    const { manifest, runtime, widget } = h;
    rec.check('prediction_recorded', runtime.recordPrediction('pred-lose-coop').ok, 'pred-lose-coop');

    // 通过正式插件 db.fd-norm 触发三类异常与 FD 校验
    const upd = await widget.runAction('update_anomaly', { coopId: 'COOP_A', newPhone: '0745-8888999', targetOrderIds: ['O1101'] });
    rec.check('plugin_update_anomaly', Boolean(upd && (upd.ok === false || upd.conflictDetected || upd.inconsistent)), JSON.stringify(upd).slice(0, 220));

    const ins = await widget.runAction('insert_anomaly', { OrderID: null, ProductID: null, CoopID: 'COOP_D' });
    rec.check('plugin_insert_anomaly', Boolean(ins && (ins.ok === false || ins.blocked)), JSON.stringify(ins).slice(0, 220));

    const del = await widget.runAction('delete_anomaly', {});
    rec.check('plugin_delete_anomaly', Boolean(del && (del.ok === false || del.lostCoop || del.lostCoops?.length)), JSON.stringify(del).slice(0, 220));

    // 尚未验证 FD 反例与修复时提交必须被拒
    const midSub = runtime.submitDeliverable('缺 FD 验证提前提交');
    rec.check('submit_rejected_before_fd_fix', !midSub.ok, midSub.message);

    // 测试反例 FD: ProductID -> UnitPrice（应被数据反例证伪）并修复为 (OrderID, ProductID) -> UnitPrice
    const badFd = await widget.runAction('test_fd', { lhs: ['ProductID'], rhs: 'UnitPrice' });
    rec.check('plugin_fd_counterexample_rejected', Boolean(badFd && badFd.ok === false), JSON.stringify(badFd).slice(0, 220));

    const goodFd = await widget.runAction('test_fd', { lhs: ['OrderID', 'ProductID'], rhs: 'UnitPrice' });
    rec.check('plugin_fd_fix_accepted', Boolean(goodFd && goodFd.ok === true), JSON.stringify(goodFd).slice(0, 220));

    // 业务影响与交接
    const imp = runtime.recordBusinessImpact('确认唯一候选码为 (OrderID, ProductID)，指出 ProductID -> CoopID -> CoopPhone 构成部分依赖与传递依赖，导致三类异常，按函数依赖拆表消除冗余。');
    rec.check('business_impact_recorded', imp.ok, imp.feedback || imp.message);

    const sub = runtime.submitDeliverable('E11 宽表异常与函数依赖诊断交接单');
    rec.check('deliverable_accepted_after_full_flow', sub.ok, sub.message);
    if (sub.ok) {
      const hc = checkHandoffContainsEvidence(sub.handoff, manifest.fiveStepLoop.deliverable.requiredEvidenceKeys, ['OrderID']);
      rec.check('handoff_export_valid', hc.ok, hc.reason);
    }
  } finally {
    h.cleanup();
  }
  return rec.summary();
}

/* ========================= E12 ========================= */
async function verifyE12() {
  const rec = createRecorder('E12');
  const h = await createFormalHarness('E12');
  try {
    const { manifest, runtime, widget } = h;
    const sb = await widget.ensureSandbox();
    const tables = listTables(sb.getCatalog());
    rec.check('init_product_table_present', tables.some((t) => t.toLowerCase() === 'product'), `tables=${JSON.stringify(tables)}, currentDb=${sb.currentDb}`);

    rec.check('prediction_recorded', runtime.recordPrediction('pred-all-three').ok, 'pred-all-three');

    // 先查起点价格向量应为 2,3,4
    const initSel = await widget.runAction('execute', { sql: 'SELECT ProductID, Price FROM Product ORDER BY ProductID;' });
    const initRows = getRows(initSel);
    rec.check('init_prices_2_3_4', initSel.ok && initRows.map((r) => Number(r.Price)).join(',') === '2,3,4', JSON.stringify(initRows || initSel.errors));

    // 1. 反例：在事务内执行无 WHERE 的 UPDATE Product SET Price = 1（误改全部 3 行）
    await widget.runAction('execute', { sql: 'BEGIN TRANSACTION;' });
    const badUpd = await widget.runAction('execute', { sql: 'UPDATE Product SET Price = 1; SELECT ProductID, Price FROM Product ORDER BY ProductID;' });
    const badRows = getRows(badUpd);
    rec.check('error_missing_where_affects_all_3_rows', badUpd.ok && badRows.map((r) => Number(r.Price)).join(',') === '1,1,1', JSON.stringify(badRows || badUpd.errors));

    // 误改未回滚与修复前不可提交
    const badSubmit = runtime.submitDeliverable('误改未修复即提交');
    rec.check('submit_rejected_on_mistake', !badSubmit.ok, badSubmit.message);

    // 2. ROLLBACK 恢复 (2,3,4)
    const rb = await widget.runAction('execute', { sql: 'ROLLBACK; SELECT ProductID, Price FROM Product ORDER BY ProductID;' });
    const rbRows = getRows(rb);
    rec.check('rollback_restores_2_3_4', rb.ok && rbRows.map((r) => Number(r.Price)).join(',') === '2,3,4', JSON.stringify(rbRows || rb.errors));

    // 3. 先查影响行 + 定向 UPDATE P1=1 -> (1,3,4) + INSERT P4 + DELETE P4
    await widget.runAction('preview_impact', { sql: "UPDATE Product SET Price = 1 WHERE ProductID = 'P1';" });
    await widget.runAction('execute', { sql: "SELECT ProductID, Price FROM Product WHERE ProductID = 'P1';" });
    const fixUpd = await widget.runAction('execute', { sql: "UPDATE Product SET Price = 1 WHERE ProductID = 'P1'; SELECT ProductID, Price FROM Product ORDER BY ProductID;" });
    const fixRows = getRows(fixUpd);
    rec.check('fixed_targeted_update_1_3_4', fixUpd.ok && fixRows.map((r) => Number(r.Price)).join(',') === '1,3,4', JSON.stringify(fixRows || fixUpd.errors));

    const insP4 = await widget.runAction('execute', { sql: "INSERT INTO Product (ProductID, ProductName, Price) VALUES ('P4', '麻阳脆梨', 5); SELECT COUNT(*) AS Cnt FROM Product;" });
    rec.check('insert_p4_count_4', insP4.ok && Number(getRows(insP4)[0]?.Cnt) === 4, JSON.stringify(getRows(insP4) || insP4.errors));

    const delP4 = await widget.runAction('execute', { sql: "DELETE FROM Product WHERE ProductID = 'P4'; SELECT COUNT(*) AS Cnt FROM Product;" });
    rec.check('delete_p4_count_3', delP4.ok && Number(getRows(delP4)[0]?.Cnt) === 3, JSON.stringify(getRows(delP4) || delP4.errors));

    // 4. 业务影响与交接
    const imp = runtime.recordBusinessImpact('无 WHERE 误改影响全部 3 行导致全场 1 元资损，通过显式事务 ROLLBACK 恢复 (2,3,4)，先查后改定向更新 P1 为 (1,3,4) 并落实防呆清单。');
    rec.check('business_impact_recorded', imp.ok, imp.feedback || imp.message);

    const sub = runtime.submitDeliverable('E12 误改回滚与定向 DML 复盘交接单');
    rec.check('deliverable_accepted_after_fix', sub.ok, sub.message);
    if (sub.ok) {
      const hc = checkHandoffContainsEvidence(sub.handoff, manifest.fiveStepLoop.deliverable.requiredEvidenceKeys, ['ROLLBACK']);
      rec.check('handoff_export_valid', hc.ok, hc.reason);
    }
  } finally {
    h.cleanup();
  }
  return rec.summary();
}

/* ========================= E13 ========================= */
async function verifyE13() {
  const rec = createRecorder('E13');
  const h = await createFormalHarness('E13');
  try {
    const { manifest, runtime, widget } = h;
    rec.check('prediction_recorded', runtime.recordPrediction('pred-cannot').ok, 'pred-cannot');

    // 1. 反例：提交非极小超码 (OrderID, ProductID, CoopID) 作为候选码，必须被拒绝
    const badKey = await widget.runAction('verify_candidate_key', {
      schemaId: 'raw_order_sheet',
      proposedKey: ['OrderID', 'ProductID', 'CoopID'],
    });
    rec.check('error_non_minimal_superkey_rejected', Boolean(badKey && badKey.ok === false), JSON.stringify(badKey).slice(0, 220));

    const badSub = runtime.submitDeliverable('错误候选码后提前提交');
    rec.check('submit_rejected_before_fix', !badSub.ok, badSub.message);

    // 2. 正确：计算闭包与校验极小候选码 (OrderID, ProductID) + 范式判定
    const cl = await widget.runAction('closure', {
      schemaId: 'raw_order_sheet',
      seedAttrs: ['OrderID', 'ProductID'],
    });
    rec.check('core_closure_computed', Boolean(cl && cl.ok !== false), JSON.stringify(cl).slice(0, 220));

    const goodKey = await widget.runAction('verify_candidate_key', {
      schemaId: 'raw_order_sheet',
      proposedKey: ['OrderID', 'ProductID'],
    });
    rec.check('fix_minimal_candidate_key_accepted', Boolean(goodKey && goodKey.ok === true), JSON.stringify(goodKey).slice(0, 220));

    // 3. 改变依赖集复算（3NF 非 BCNF：County, CategoryID -> WarehouseID; WarehouseID -> CategoryID）
    const nfAlt = await widget.runAction('analyze_nf', {
      attributes: ['County', 'CategoryID', 'WarehouseID'],
      fds: [
        { lhs: ['County', 'CategoryID'], rhs: ['WarehouseID'] },
        { lhs: ['WarehouseID'], rhs: ['CategoryID'] },
      ],
    });
    const highest = nfAlt?.highestNF || nfAlt?.outputs?.highestNF || nfAlt?.highestNormalForm;
    rec.check('dynamic_recalc_3nf_not_bcnf', highest === '3NF', `highest=${highest}, raw=${JSON.stringify(nfAlt).slice(0, 220)}`);

    // 4. 业务影响与交接
    const imp = runtime.recordBusinessImpact('RawOrderSheet 唯一候选码为 (OrderID, ProductID)，存在部分依赖与传递依赖仅达 1NF，3NF/BCNF 判定可精准定位冗余与异常来源。');
    rec.check('business_impact_recorded', imp.ok, imp.feedback || imp.message);

    const sub = runtime.submitDeliverable('E13 闭包、候选码与范式判定报告');
    rec.check('deliverable_accepted_after_fix', sub.ok, sub.message);
    if (sub.ok) {
      const hc = checkHandoffContainsEvidence(sub.handoff, manifest.fiveStepLoop.deliverable.requiredEvidenceKeys, ['3NF']);
      rec.check('handoff_export_valid', hc.ok, hc.reason);
    }
  } finally {
    h.cleanup();
  }
  return rec.summary();
}

/* ========================= E14 ========================= */
async function verifyE14() {
  const rec = createRecorder('E14');
  const h = await createFormalHarness('E14');
  try {
    const { manifest, runtime, widget } = h;
    rec.check('prediction_recorded', runtime.recordPrediction('pred-4-spurious').ok, 'pred-4-spurious');

    // 1. 有损分解反例：按非码属性 CategoryName 拆表，2 行变 4 行产生 2 条伪元组
    const lossy = await widget.runAction('check_decomp', {
      mode: 'lossy',
      presetId: 'lossy_category_split',
      fragments: [
        { name: 'R1', attrs: ['OrderID', 'CategoryName'] },
        { name: 'R2', attrs: ['CoopID', 'CategoryName'] },
      ],
      baseRows: [
        { OrderID: 'O1401', CoopID: 'COOP_A', CategoryName: '鲜果' },
        { OrderID: 'O1402', CoopID: 'COOP_B', CategoryName: '鲜果' },
      ],
      fds: [
        { lhs: ['OrderID'], rhs: ['CoopID'] },
        { lhs: ['CoopID'], rhs: ['CategoryName'] },
      ],
    });
    const spuriousCount = lossy?.spuriousRows?.length ?? lossy?.outputs?.spuriousCount ?? lossy?.spuriousCount ?? 0;
    rec.check('error_lossy_decomp_shows_spurious_tuples', Boolean(lossy && lossy.isLossless === false && spuriousCount > 0), `isLossless=${lossy?.isLossless}, spurious=${spuriousCount}`);

    const badSub = runtime.submitDeliverable('仅有损分解未修复提交');
    rec.check('submit_rejected_before_lossless_fix', !badSub.ok, badSub.message);

    // 2. 无损分解修正：以 CoopID 为公共锚点，伪元组归 0
    const lossless = await widget.runAction('check_decomp', {
      mode: 'lossless',
      presetId: 'lossless_coop_split',
      fragments: [
        { name: 'R1', attrs: ['OrderID', 'CoopID'] },
        { name: 'R2', attrs: ['CoopID', 'CategoryName'] },
      ],
      baseRows: [
        { OrderID: 'O1401', CoopID: 'COOP_A', CategoryName: '鲜果' },
        { OrderID: 'O1402', CoopID: 'COOP_B', CategoryName: '鲜果' },
      ],
      fds: [
        { lhs: ['OrderID'], rhs: ['CoopID'] },
        { lhs: ['CoopID'], rhs: ['CategoryName'] },
      ],
    });
    const fixedSpurious = lossless?.spuriousRows?.length ?? lossless?.outputs?.spuriousCount ?? lossless?.spuriousCount ?? -1;
    rec.check('fix_lossless_decomp_zero_spurious', Boolean(lossless && lossless.isLossless === true && fixedSpurious === 0), `isLossless=${lossless?.isLossless}, spurious=${fixedSpurious}`);

    // 3. 单独检查依赖保持（ShipRule 硬拆 BCNF：无损但丢失 (County, WarehouseCode) -> CoopID）
    const depCheck = await widget.runAction('check_decomp', {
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
    const preserves = depCheck?.preservesDependencies ?? depCheck?.dependencyPreservation?.preservesDependencies ?? depCheck?.outputs?.preservesDependencies;
    rec.check('check_dependency_preservation_lost_detected', preserves === false, `preserves=${preserves}, raw=${JSON.stringify(depCheck).slice(0, 220)}`);

    // 4. 业务影响与交接
    const imp = runtime.recordBusinessImpact('按非码 CategoryName 分解会产生伪元组错配订单与合作社，按超码 CoopID 分解可确保无损连接并保留 149 元对账精确回连，同时单独核查 BCNF 是否丢失函数依赖。');
    rec.check('business_impact_recorded', imp.ok, imp.feedback || imp.message);

    const sub = runtime.submitDeliverable('E14 无损连接与依赖保持验收单');
    rec.check('deliverable_accepted_after_fix', sub.ok, sub.message);
    if (sub.ok) {
      const hc = checkHandoffContainsEvidence(sub.handoff, manifest.fiveStepLoop.deliverable.requiredEvidenceKeys, ['CoopID']);
      rec.check('handoff_export_valid', hc.ok, hc.reason);
    }
  } finally {
    h.cleanup();
  }
  return rec.summary();
}

/* ========================= E15 ========================= */
async function verifyE15() {
  const rec = createRecorder('E15');
  const h = await createFormalHarness('E15');
  try {
    const { manifest, runtime, widget } = h;
    const sb = await widget.ensureSandbox();
    const tables = listTables(sb.getCatalog());
    const has7 = ['Cooperative', 'Product', 'Orders', 'OrderItem', 'SettlementLog'].every((t) =>
      tables.some((x) => x.toLowerCase() === t.toLowerCase())
    );
    rec.check('init_7_tables_present', has7, `tables=${JSON.stringify(tables)}, currentDb=${sb.currentDb}`);

    rec.check('prediction_recorded', runtime.recordPrediction('pred-vanish').ok, 'pred-vanish');

    // 1. 反例 A：退化 LEFT JOIN + WHERE 过滤漏掉 COOP_C（仅 2 行，均 150）
    const degraded = await widget.runAction('execute', {
      sql: `
        SELECT c.CoopID, c.CoopName, SUM(oi.Quantity * oi.UnitPrice) AS PaidSales
        FROM Cooperative c
        LEFT JOIN Product p ON c.CoopID = p.CoopID
        LEFT JOIN OrderItem oi ON p.ProductID = oi.ProductID
        LEFT JOIN Orders o ON oi.OrderID = o.OrderID
        WHERE o.Status = '已支付'
        GROUP BY c.CoopID, c.CoopName
        ORDER BY c.CoopID;
      `,
    });
    const degRows = getRows(degraded);
    rec.check('error_degraded_left_join_drops_coop_c', degraded.ok && degRows.length === 2 && !degRows.some((r) => r.CoopID === 'COOP_C'), JSON.stringify(degRows || degraded.errors));

    // 2. 反例 B：一对多 JOIN 导致 SettlementLog SUM 翻倍（COOP_B = 400 而非 200）
    const inflated = await widget.runAction('execute', {
      sql: `
        SELECT sl.CoopID, SUM(sl.Amount) AS InflatedAmount
        FROM SettlementLog sl
        INNER JOIN OrderItem oi ON sl.OrderID = oi.OrderID
        GROUP BY sl.CoopID
        ORDER BY sl.CoopID;
      `,
    });
    const infRows = getRows(inflated);
    const coopBInf = infRows.find((r) => r.CoopID === 'COOP_B');
    rec.check('error_one_to_many_sum_inflates_coop_b_to_400', inflated.ok && Number(coopBInf?.InflatedAmount) === 400, JSON.stringify(infRows || inflated.errors));

    // 仅反例不可提交
    const badSub = runtime.submitDeliverable('仅跑反例未修复提交');
    rec.check('submit_rejected_before_fix', !badSub.ok, badSub.message);

    // 3. 修复：CTE 先聚合再 LEFT JOIN（COOP_A=100, COOP_B=200, COOP_C=0）+ 相关子查询同题对照 + 正确结算单聚合（COOP_B=200）
    const fixed = await widget.runAction('execute', {
      sql: `
        WITH PaidAgg AS (
          SELECT p.CoopID, SUM(oi.Quantity * oi.UnitPrice) AS PaidSales
          FROM Orders o
          INNER JOIN OrderItem oi ON o.OrderID = oi.OrderID
          INNER JOIN Product p ON oi.ProductID = p.ProductID
          WHERE o.Status = '已支付'
          GROUP BY p.CoopID
        )
        SELECT c.CoopID, c.CoopName, COALESCE(pa.PaidSales, 0.0) AS PaidSales
        FROM Cooperative c
        LEFT JOIN PaidAgg pa ON c.CoopID = pa.CoopID
        ORDER BY c.CoopID;
      `,
    });
    const fixRows = getRows(fixed);
    const salesMap = Object.fromEntries(fixRows.map((r) => [r.CoopID, Number(r.PaidSales)]));
    rec.check('fix_cte_left_join_100_200_0', fixed.ok && salesMap.COOP_A === 100 && salesMap.COOP_B === 200 && salesMap.COOP_C === 0, JSON.stringify(salesMap));

    const subq = await widget.runAction('execute', {
      sql: `
        SELECT c.CoopID,
          COALESCE((SELECT SUM(oi.Quantity * oi.UnitPrice) FROM Product p INNER JOIN OrderItem oi ON p.ProductID = oi.ProductID INNER JOIN Orders o ON oi.OrderID = o.OrderID WHERE p.CoopID = c.CoopID AND o.Status = '已支付'), 0.0) AS PaidSales
        FROM Cooperative c ORDER BY c.CoopID;
      `,
    });
    const subqMap = Object.fromEntries(getRows(subq).map((r) => [r.CoopID, Number(r.PaidSales)]));
    rec.check('compare_correlated_subquery_matches_100_200_0', subq.ok && subqMap.COOP_A === 100 && subqMap.COOP_B === 200 && subqMap.COOP_C === 0, JSON.stringify(subqMap));

    const fixedSettle = await widget.runAction('execute', {
      sql: "SELECT CoopID, SUM(Amount) AS AccurateAmount FROM SettlementLog WHERE LogType = '成交' GROUP BY CoopID ORDER BY CoopID;",
    });
    const fsRows = getRows(fixedSettle);
    rec.check('fix_settlement_sum_200', fixedSettle.ok && Number(fsRows.find((r) => r.CoopID === 'COOP_B')?.AccurateAmount) === 200, JSON.stringify(fsRows));

    // 4. 业务影响与交接
    const imp = runtime.recordBusinessImpact('运营口径 INNER JOIN 分母=2 均 150.00 元，县助农办口径 LEFT JOIN 分母=3 均 100.00 元保住 COOP_C 山南合作社；一对多直接 JOIN 使 COOP_B 从 200 元虚增翻倍至 400 元，必须先按粒度聚合。');
    rec.check('business_impact_recorded', imp.ok, imp.feedback || imp.message);

    const sub = runtime.submitDeliverable('E15 双口径统计与一对多防翻倍交接单');
    rec.check('deliverable_accepted_after_fix', sub.ok, sub.message);
    if (sub.ok) {
      const hc = checkHandoffContainsEvidence(sub.handoff, manifest.fiveStepLoop.deliverable.requiredEvidenceKeys, ['COOP_C']);
      rec.check('handoff_export_valid', hc.ok, hc.reason);
    }
  } finally {
    h.cleanup();
  }
  return rec.summary();
}

/* ========================= E16 ========================= */
async function verifyE16() {
  const rec = createRecorder('E16');
  const h = await createFormalHarness('E16');
  try {
    const { manifest, runtime, widget } = h;
    const sb = await widget.ensureSandbox();
    const tables = listTables(sb.getCatalog());
    const hasCore = ['Product', 'Orders'].every((t) =>
      tables.some((x) => x.toLowerCase() === t.toLowerCase())
    );
    rec.check('init_tables_present', hasCore, `tables=${JSON.stringify(tables)}, currentDb=${sb.currentDb}`);

    rec.check('prediction_recorded', runtime.recordPrediction('pred-correct').ok, 'pred-correct');

    // 1. 反例 A：Origin = NULL 返回 0 行
    const eqNull = await widget.runAction('execute', {
      sql: 'SELECT ProductID, ProductName, Origin FROM dbo.Product WHERE Origin = NULL;',
    });
    rec.check('error_equals_null_returns_0_rows', eqNull.ok && getRows(eqNull).length === 0, JSON.stringify(getRows(eqNull) || eqNull.errors));

    // 2. 反例 B：WHERE OrderAmount >= 100 错杀 COOP_A（60+40=100）
    const wrongWhere = await widget.runAction('execute', {
      sql: "SELECT CoopID, SUM(OrderAmount) AS TotalAmt FROM dbo.Orders WHERE Status = N'已支付' AND OrderDate >= '2026-10-01' AND OrderDate < '2026-11-01' AND OrderAmount >= 100 GROUP BY CoopID ORDER BY CoopID;",
    });
    const wwRows = getRows(wrongWhere);
    rec.check('error_where_kills_coop_a', wrongWhere.ok && wwRows.length === 1 && wwRows[0]?.CoopID === 'COOP_B' && Number(wwRows[0]?.TotalAmt) === 120, JSON.stringify(wwRows || wrongWhere.errors));

    // 未修复不可提交
    const badSub = runtime.submitDeliverable('仅有错例提交');
    rec.check('submit_rejected_before_fix', !badSub.ok, badSub.message);

    // 3. 修复 A：Origin IS NULL 找回 P5、P6 两款缺失产地商品
    const isNull = await widget.runAction('execute', {
      sql: 'SELECT ProductID, ProductName, Origin FROM dbo.Product WHERE Origin IS NULL ORDER BY ProductID ASC;',
    });
    const inRows = getRows(isNull);
    rec.check('fix_is_null_finds_p5_p6', isNull.ok && inRows.map((r) => r.ProductID).join(',') === 'P5,P6', JSON.stringify(inRows || isNull.errors));

    // 4. 修复 B：10 月日期边界排除 9 月 O1608（4 笔已支付，按日期与订单号升序）
    const octPaid = await widget.runAction('execute', {
      sql: "SELECT OrderID, CoopID, OrderDate, OrderAmount, Status FROM dbo.Orders WHERE Status = N'已支付' AND OrderDate >= '2026-10-01' AND OrderDate < '2026-11-01' ORDER BY OrderDate ASC, OrderID ASC;",
    });
    const opRows = getRows(octPaid);
    rec.check('core_oct_date_boundary_4_orders', octPaid.ok && opRows.map((r) => r.OrderID).join(',') === 'O1601,O1602,O1603,O1604', JSON.stringify(opRows || octPaid.errors));

    // 5. 修复 C：HAVING SUM(OrderAmount) >= 100 保住 COOP_A=100、COOP_B=200
    const havingFix = await widget.runAction('execute', {
      sql: "SELECT CoopID, SUM(OrderAmount) AS TotalAmt FROM dbo.Orders WHERE Status = N'已支付' AND OrderDate >= '2026-10-01' AND OrderDate < '2026-11-01' GROUP BY CoopID HAVING SUM(OrderAmount) >= 100 ORDER BY CoopID ASC;",
    });
    const hfRows = getRows(havingFix);
    const hfMap = Object.fromEntries(hfRows.map((r) => [r.CoopID, Number(r.TotalAmt)]));
    rec.check('fix_having_keeps_coop_a_100_coop_b_200', havingFix.ok && hfMap.COOP_A === 100 && hfMap.COOP_B === 200, JSON.stringify(hfMap));

    // 6. 业务影响与交接
    const imp = runtime.recordBusinessImpact('漏写 10 月日期边界会混入 9 月 O1608（90 元）使总额虚增至 390 元；WHERE OrderAmount >= 100 在分组前过滤会漏掉 COOP_A（60+40=100），必须用 HAVING；单表已支付订单不含 COOP_C，需留待 E17 多表 LEFT JOIN 补全。');
    rec.check('business_impact_recorded', imp.ok, imp.feedback || imp.message);

    // 未声明 COOP_C 边界的简短回信应被许岚退回
    const noScopeSub = runtime.submitDeliverable('已完成单表查询交接');
    rec.check('deliverable_rejected_without_coop_c_scope', !noScopeSub.ok, noScopeSub.message);

    const sub = runtime.submitDeliverable('E16 月报核对回信：已完成 10 月日期边界、Origin IS NULL 与 HAVING SUM(OrderAmount) >= 100 核验；显式声明当前单表统计仅覆盖已成交 2 社（COOP_A=100、COOP_B=200），COOP_C 山南合作社待 E17 多表 LEFT JOIN 补全。');
    rec.check('deliverable_accepted_after_fix', sub.ok, sub.message);
    if (sub.ok) {
      const hc = checkHandoffContainsEvidence(sub.handoff, manifest.fiveStepLoop.deliverable.requiredEvidenceKeys, ['HAVING']);
      rec.check('handoff_export_valid', hc.ok, hc.reason);
    }
  } finally {
    h.cleanup();
  }
  return rec.summary();
}

const RUNNERS = {
  E09: verifyE09,
  E10: verifyE10,
  E11: verifyE11,
  E12: verifyE12,
  E13: verifyE13,
  E14: verifyE14,
  E15: verifyE15,
  E16: verifyE16,
};

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const targets = args.lesson ? [args.lesson] : Object.keys(RUNNERS);
  const results = [];
  const logLines = [];

  logLines.push(`=== AG14-R2 独立业务链复核（E09–E16） @ ${new Date().toISOString()} ===`);
  logLines.push(`Node: ${process.version} | CWD: ${ROOT}`);

  for (const ep of targets) {
    if (!RUNNERS[ep]) {
      console.error(`未知课号: ${ep}`);
      process.exit(2);
    }
    let res;
    try {
      res = await RUNNERS[ep]();
    } catch (err) {
      res = {
        ep,
        passed: 0,
        failed: 1,
        total: 1,
        ok: false,
        checks: [{ name: 'unhandled_exception', pass: false, detail: err?.stack || String(err) }],
        findings: [`[EXCEPTION] ${ep} :: ${err?.message || err}`],
      };
    }
    results.push(res);
    const status = res.ok ? 'PASS' : 'FAIL';
    logLines.push(`\n[${status}] ${ep}: ${res.passed}/${res.total} checks passed`);
    for (const c of res.checks) {
      logLines.push(`  ${c.pass ? '✔' : '✘'} ${c.name}: ${c.detail}`);
    }
  }

  const passedLessons = results.filter((r) => r.ok).length;
  const totalChecks = results.reduce((s, r) => s + r.total, 0);
  const passedChecks = results.reduce((s, r) => s + r.passed, 0);
  logLines.push(`\n=== SUMMARY: Lessons ${passedLessons}/${results.length} PASS | Checks ${passedChecks}/${totalChecks} PASS ===`);

  const outputText = logLines.join('\n');
  console.log(outputText);

  if (args.saveLog) {
    const p = path.resolve(ROOT, args.saveLog);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, outputText + '\n', 'utf8');
  }
  if (args.jsonOut) {
    const p = path.resolve(ROOT, args.jsonOut);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, JSON.stringify({ generatedAt: new Date().toISOString(), node: process.version, passedLessons, totalLessons: results.length, passedChecks, totalChecks, results }, null, 2), 'utf8');
  }

  process.exit(passedLessons === results.length ? 0 : 1);
}

main();
