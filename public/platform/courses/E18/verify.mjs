/**
 * E18《视图与索引》独立契约与动态重算自测脚本
 * 运行：node public/platform/courses/E18/verify.mjs
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateLessonManifest } from '../../../../work/antigravity/ag14-swarm/contracts/validate-manifest.mjs';
import { mountTool } from '../../plugins/database/index.js';
import { createLessonRuntime } from '../../shared/engine/lesson-runtime.js';
import { createLessonLabLogic } from './lab-logic.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'manifest.json'), 'utf8'));

// 1. 契约校验 + 真实 SQL 标注 + 禁止伪造毫秒性能数据检查
const validation = validateLessonManifest(manifest);
assert.equal(validation.valid, true, `manifest 契约校验失败:\n${validation.errors.join('\n')}`);
assert.equal(manifest.meta.episodeId, 'E18');
assert.equal(manifest.realSql.applicability, 'applicable_pending_live');
assert.equal(manifest.meta.pacing.hardCountdown, false);
assert.equal(/\d+\s*(ms|毫秒)/i.test(JSON.stringify(manifest.apps.businessViewer)), false, 'E18 业务对比表严禁伪造毫秒级性能数据');

// 2. 双主角与占位符验证（无陆工越界）
const chen = manifest.cast.heroes.find((h) => h.id === 'chen');
const tang = manifest.cast.heroes.find((h) => h.id === 'tang');
assert.ok(chen && tang);
assert.equal(chen.partnerId, 'tang');
assert.equal(tang.partnerId, 'chen');
assert.equal(manifest.cast.npcs.some((n) => n.id === 'lu'), false, 'E18 不得出现陆工');

// 3. lab-logic 动态视图、实时同步、更新限制、索引访问对比与非 SARGable 改写验证
const logic = createLessonLabLogic({ manifest, heroId: 'tang', runMode: 'sandbox' });
let state = logic.getInitialState();

// 3.1 预测
const pred = logic.compute('submit_prediction', { choiceId: 'pred-e18-correct' }, state);
assert.equal(pred.ok, true);
assert.ok(pred.evidencePatch.e18_predict_view_and_index);
state = pred.nextState;

// 3.2 创建运营月报视图与脱敏视图（沙盒实算：100/200/0，隐藏明文 Phone）
const vMonthly = logic.compute('create_view', { viewName: 'vw_CoopMonthlySales' }, state);
assert.equal(vMonthly.ok, true);
assert.deepEqual(
  vMonthly.outputs.rows.map((r) => [r.CoopID, r.PaidAmount]),
  [['COOP_A', 100], ['COOP_B', 200], ['COOP_C', 0]]
);
state = vMonthly.nextState;

const vMasked = logic.compute('create_view', { viewName: 'vw_CoopOrderMasked' }, state);
assert.equal(vMasked.ok, true);
assert.equal(vMasked.outputs.exposesRawPhone, false);
assert.ok(vMasked.outputs.rows[0].MaskedPhone.includes('****'));
state = vMasked.nextState;

// 3.3 改输入动态重算：往基表写入一条 COOP_C 的 10 月已支付新单（2×45=90），视图查询立即重算为 COOP_C=90！
const ins = logic.compute('insert_base_order', { orderId: 'O1899', productId: 'P4', quantity: 2, orderTime: '2026-10-22T11:00:00', status: '已支付' }, state);
assert.equal(ins.ok, true);
const vMonthlyAfter = logic.compute('query_view', { viewName: 'vw_CoopMonthlySales' }, ins.nextState);
assert.equal(vMonthlyAfter.outputs.rows.find((r) => r.CoopID === 'COOP_C').PaidAmount, 90);
// 保持原基线 state 继续后续测试（不污染 100/200/0）

// 3.4 视图更新反例：聚合视图报 4406 + WITH CHECK OPTION 报 550 vs 无 CHECK OPTION 行消失
const updAgg = logic.compute('update_view', { viewName: 'vw_CoopMonthlySales', newAmount: 200 }, state);
assert.equal(updAgg.ok, false);
assert.equal(updAgg.errors[0].code, 'SQL_4406_AGG_VIEW_READONLY');
state = updAgg.nextState;

const vActiveNoCheck = logic.compute('create_view', { viewName: 'vw_ActiveProduct', withCheckOption: false }, state);
const disappearRes = logic.compute('update_view', { viewName: 'vw_ActiveProduct', productId: 'P1', newPrice: 1.0 }, vActiveNoCheck.nextState);
assert.equal(disappearRes.ok, true);
assert.equal(disappearRes.outputs.disappearedFromView, true);

const vActiveCheck = logic.compute('create_view', { viewName: 'vw_ActiveProduct', withCheckOption: true }, state);
const blockedCheck = logic.compute('update_view', { viewName: 'vw_ActiveProduct', productId: 'P1', newPrice: 1.0 }, vActiveCheck.nextState);
assert.equal(blockedCheck.ok, false);
assert.equal(blockedCheck.errors[0].code, 'SQL_550_CHECK_OPTION_VIOLATION');

// 3.5 建索引前 vs 建索引（无 INCLUDE）vs 建覆盖索引（含 INCLUDE）访问方式对比，且严分“教学模拟估算”与“真实执行计划”
const rangeSql = "SELECT OrderID, CustomerID, OrderTime FROM dbo.Orders WHERE Status = N'已支付' AND OrderTime >= '2026-10-01' AND OrderTime < '2026-11-01';";

const planBefore = logic.compute('analyze_query_plan', { sql: rangeSql, estimatedTableRows: 50000 }, state);
assert.equal(planBefore.ok, true);
assert.equal(planBefore.executionCategory, 'teaching-simulation');
assert.equal(planBefore.outputs.sandboxRowCount, 3);
assert.ok(planBefore.outputs.accessMethod.includes('Clustered Index Scan'));
assert.equal(planBefore.outputs.estimatedScannedRows, 50000);
assert.ok(planBefore.outputs.planEstimateLabel.includes('教学模拟估算'));
assert.ok(planBefore.outputs.realPlanStatus.includes('真实执行计划'));
assert.equal(/\d+\s*(ms|毫秒)/i.test(JSON.stringify(planBefore.outputs)), false);

// 建第二个聚集索引必须拦截
const badClustered = logic.compute('create_index', { indexName: 'CIX_Second', table: 'Orders', type: 'CLUSTERED', keyColumns: ['OrderTime'] }, state);
assert.equal(badClustered.ok, false);
assert.equal(badClustered.errors[0].code, 'SQL_1902_SECOND_CLUSTERED_INDEX');

// 建无 INCLUDE 非聚集索引 → Index Seek + Key Lookup
const idxNoInc = logic.compute('create_index', { indexName: 'IX_Orders_Status_OrderTime', table: 'Orders', keyColumns: ['Status', 'OrderTime'], includeColumns: [] }, state);
const planNoInc = logic.compute('analyze_query_plan', { sql: rangeSql, estimatedTableRows: 50000 }, idxNoInc.nextState);
assert.equal(planNoInc.outputs.sandboxRowCount, 3);
assert.equal(planNoInc.outputs.keyLookupRequired, true);
assert.equal(planNoInc.outputs.estimatedScannedRows, 3000);

// 改规模为 100000 行动态重算估算扫描行数（6000 行）
const planScale = logic.compute('analyze_query_plan', { sql: rangeSql, estimatedTableRows: 100000 }, idxNoInc.nextState);
assert.equal(planScale.outputs.estimatedScannedRows, 6000);

// 升级为覆盖索引 INCLUDE (CustomerID) → Index Seek 且消除回表
const idxCov = logic.compute('create_index', { indexName: 'IX_Orders_Status_OrderTime', table: 'Orders', keyColumns: ['Status', 'OrderTime'], includeColumns: ['CustomerID'] }, state);
state = idxCov.nextState;
const planCov = logic.compute('analyze_query_plan', { sql: rangeSql, estimatedTableRows: 50000 }, state);
assert.equal(planCov.ok, true);
assert.equal(planCov.outputs.keyLookupRequired, false);
assert.equal(planCov.outputs.sandboxRowCount, 3);
assert.ok(planCov.evidencePatch.e18_core_view_and_index_plan);
state = planCov.nextState;

// 3.6 反例复现与修复：YEAR(OrderTime)=2026 索引失效 → 改写半开区间恢复 Index Seek
const nonSarg = logic.compute(
  'analyze_query_plan',
  { sql: "SELECT OrderID, CustomerID, OrderTime FROM dbo.Orders WHERE Status = N'已支付' AND YEAR(OrderTime) = 2026 AND MONTH(OrderTime) = 10;" },
  state
);
assert.equal(nonSarg.ok, false);
assert.equal(nonSarg.errors[0].code, 'E18_NON_SARGABLE_INDEX_SCAN');
assert.equal(nonSarg.outputs.sandboxRowCount, 3);
assert.equal(nonSarg.outputs.estimatedScannedRows, 50000);
state = nonSarg.nextState;

const fixedSarg = logic.compute('analyze_query_plan', { sql: rangeSql }, state);
assert.equal(fixedSarg.ok, true);
assert.equal(fixedSarg.outputs.estimatedScannedRows, 3000);
assert.ok(fixedSarg.evidencePatch.e18_error_fix_nonsarg_and_4406);
state = fixedSarg.nextState;

// 3.7 铁律校验：报告中伪造毫秒数必须拦截！
const fakeMsImpact = logic.compute('submit_business_impact', { explanation: '建索引后从 85ms 降到 2ms，大幅提升写入和查询。' }, state);
assert.equal(fakeMsImpact.ok, false);
assert.equal(fakeMsImpact.errors[0].code, 'E18_FORBIDDEN_FAKE_MS');

const honestImpact = logic.compute(
  'submit_business_impact',
  { explanation: '不能全列建索引，否则高频 INSERT/UPDATE 写入维护代价过高；本次访问方式变化属教学模拟估算，真实执行计划需在机房实测。' },
  state
);
assert.equal(honestImpact.ok, true);
state = honestImpact.nextState;

const delivOk = logic.compute(
  'submit_deliverable',
  { proposalText: '交付 vw_CoopMonthlySales 与 vw_CoopOrderMasked 两个视图及 2 个核心索引，已完成非 SARGable 改写；访问方式为教学模拟估算，真实执行计划待机房验证。' },
  state
);
assert.equal(delivOk.ok, true);

// 4. 跳幕与销毁检查
for (const act of manifest.acts) {
  assert.equal(act.jumpInPatch.allowAutoReplayInRealEnv, false);
  assert.ok(logic.getJumpInLabState(act.id, logic.getInitialState()));
}
logic.destroy();

// 5. AG14-R2 正式插件挂载链实测（不手动灌表！mountTool -> evaluatePluginResult -> runtime -> handoff）
{
  const labLogic2 = createLessonLabLogic({ manifest, heroId: 'tang', runMode: 'simulation' });
  const runtime = createLessonRuntime({ manifest, labLogic: labLogic2 });
  const onPluginResult = (payload) => {
    runtime.applyLabResult(manifest.lab.primaryToolId, 'plugin_compute', payload);
  };
  const wb = mountTool(null, manifest.lab.primaryToolId, {
    manifest,
    episodeId: 'E18',
    runMode: 'simulation',
    config: manifest.lab.config,
    runtime,
    onResult: onPluginResult,
    onComputeResult: onPluginResult,
  });
  await wb.ensureSandbox();

  assert.equal(runtime.recordPrediction('pred-e18-correct').ok, true);

  // 无关查询 SELECT 120+35 严禁产出核心证据，交接必被拒
  const junk = await wb.runAction('execute', { sql: 'SELECT 120 + 35 AS SumVal;' });
  assert.equal(junk.ok, true);
  assert.equal(runtime.submitDeliverable('试图用无关算式交接').ok, false);

  // 1) 创建并查询运营月报视图（零 208，精确返回 COOP_A=100, COOP_B=200, COOP_C=0）
  const rView = await wb.runAction('execute', { sql: manifest.lab.config.scripts[0].sql });
  assert.equal(rView.ok, true);
  assert.equal(rView.results[0].rows.length, 3);

  // 2) 反例复现：UPDATE 聚合视图被真实 SQLite 拦截，交接仍被拒
  const rErr = await wb.runAction('execute', { sql: manifest.lab.config.scripts[1].sql });
  assert.equal(rErr.ok, false);
  assert.equal(runtime.submitDeliverable('只跑了反例未完成索引对比修复').ok, false);

  // 3) 创建索引并运行 SARGable 范围查询（返回 3 笔，严禁伪造毫秒数）
  const rIdx = await wb.runAction('execute', { sql: manifest.lab.config.scripts[2].sql });
  assert.equal(rIdx.ok, true);
  assert.equal(rIdx.results[0].rows.length, 3);

  // 4) 业务影响与交接通过
  assert.equal(
    runtime.recordBusinessImpact('全列建索引会增加高频 INSERT/UPDATE 写入代价；本课访问方式为教学模拟估算，真实执行计划待机房 SQL Server 实测。').ok,
    true
  );
  const deliv = runtime.submitDeliverable('交付 2 视图 + 2 精准索引，严分教学模拟估算与真实执行计划。');
  assert.equal(deliv.ok, true, deliv.message);
  assert.ok(deliv.handoff?.evidence?.e18_core_view_and_index_plan);
  assert.ok(deliv.handoff?.evidence?.e18_error_fix_nonsarg_and_4406);

  wb.destroy();
  runtime.destroy();
}

console.log('[E18 verify.mjs] ALL CHECKS PASSED (contract + views + 4406/550 + index scan vs seek + honest label + R2 mountTool->runtime->handoff chain)');
