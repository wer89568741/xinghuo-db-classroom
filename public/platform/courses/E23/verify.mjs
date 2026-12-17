#!/usr/bin/env node
/**
 * E23《事务与并发控制》（最后一箱冰糖橙 · 工单 T09）单课独立契约与动态计算自测脚本
 * 运行：node public/platform/courses/E23/verify.mjs
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '../../../..');

const validatorPath = path.join(repoRoot, 'work/antigravity/ag14-swarm/contracts/validate-manifest.mjs');
const { validateLessonManifest, scanSensitive } = await import(pathToFileURL(validatorPath).href);
const { createLessonLabLogic } = await import(pathToFileURL(path.join(__dirname, 'lab-logic.js')).href);

// 1. manifest.json 契约校验
const manifestRaw = fs.readFileSync(path.join(__dirname, 'manifest.json'), 'utf8');
const manifest = JSON.parse(manifestRaw);
const contractResult = validateLessonManifest(manifest);
assert.equal(contractResult.valid, true, `manifest 契约校验失败: ${contractResult.errors.join('; ')}`);
assert.equal(manifest.contractVersion, 'ag14.lesson.v1');
assert.equal(manifest.meta.episodeId, 'E23');
assert.equal(manifest.meta.lessonNo, 23);
assert.equal(manifest.meta.pacing.hardCountdown, false);
assert.deepEqual(manifest.meta.tickets, ['T09']);
assert.deepEqual(manifest.meta.knowledgePoints, ['K139', 'K140', 'K141', 'K142', 'K143']);

// 2. realSql 与角色剧情红线
assert.equal(manifest.realSql.applicability, 'applicable_pending_live');
assert.ok(manifest.realSql.rationale.includes('待验证'));
assert.ok(manifest.realSql.liveAdapterConfig.lessonPrefix.startsWith('XH24_T_E23'));

const luNpc = manifest.cast.npcs.find((n) => n.id === 'lu');
assert.ok(luNpc, 'E23 必须包含陆明远 NPC');
assert.equal(luNpc.presentInOffice, true, 'E23 陆工必须在岗协助，不能提前休假');
assert.equal(luNpc.phoneOnly, false);

// 3. 双主角切换与模板占位符渲染
assert.equal(manifest.cast.heroes.length, 2);
const heroIds = manifest.cast.heroes.map((h) => h.id).sort();
assert.deepEqual(heroIds, ['chen', 'tang']);
function renderTemplate(str, heroId) {
  const hero = manifest.cast.heroes.find((h) => h.id === heroId);
  const partner = manifest.cast.heroes.find((h) => h.id === hero.partnerId);
  return str
    .replaceAll('{{hero.name}}', hero.name)
    .replaceAll('{{hero.shortName}}', hero.shortName)
    .replaceAll('{{partner.name}}', partner.name)
    .replaceAll('{{partner.shortName}}', partner.shortName);
}
const sampleDlg = manifest.acts[0].dialogue[1].text;
assert.ok(renderTemplate(sampleDlg, 'chen').includes('陈一航'));
assert.ok(renderTemplate(sampleDlg, 'chen').includes('唐悦'));
assert.ok(renderTemplate(sampleDlg, 'tang').includes('唐悦'));
assert.ok(renderTemplate(sampleDlg, 'tang').includes('陈一航'));

// 4. 跳幕安全检查
for (const act of manifest.acts) {
  assert.equal(act.jumpInPatch.allowAutoReplayInRealEnv, false, `${act.id} 严禁真实环境自动补跑写操作`);
}

// 5. lab-logic.js 动态计算、反例、改变输入重算、阻塞超时与释放会话测试
const logic = createLessonLabLogic({ manifest, heroId: 'chen', runMode: 'sandbox-compute' });
let state = logic.getInitialState();
assert.equal(state.db.products.P1.stock, 1);
assert.equal(state.db.orders.length, 4);

// 5.1 预测步骤
const predRes = logic.compute('submit_prediction', { choiceId: 'pred-a' }, state);
assert.equal(predRes.ok, true);
assert.equal(predRes.evidencePatch.e23_prediction_done.passed, true);
state = predRes.nextState;

// 5.2 反例：先读后改导致超卖（最后一箱 1 箱卖出 2 单）
const unsafeRes = logic.compute('run_preset_comparison', {
  mode: 'unsafe_read_then_update',
  initialStock: 1,
  qtyA: 1,
  qtyB: 1,
}, state);
assert.equal(unsafeRes.ok, false);
assert.equal(unsafeRes.errors[0].code, 'E23_LOST_UPDATE_OVERSOLD');
assert.equal(unsafeRes.outputs.finalStock, 0);
assert.equal(unsafeRes.outputs.successOrders, 2);
assert.equal(unsafeRes.outputs.noticesSent, 2);
assert.equal(unsafeRes.outputs.oversoldQty, 1);
state = unsafeRes.nextState;

// 5.3 修复：条件扣减 + @@ROWCOUNT（1 箱严格成交 1 单）
const fixedRes = logic.compute('run_preset_comparison', {
  mode: 'guarded_conditional_update',
  initialStock: 1,
  qtyA: 1,
  qtyB: 1,
}, state);
assert.equal(fixedRes.ok, true);
assert.equal(fixedRes.outputs.finalStock, 0);
assert.equal(fixedRes.outputs.successOrders, 1);
assert.equal(fixedRes.outputs.noticesSent, 1);
assert.equal(fixedRes.outputs.oversoldQty, 0);
assert.equal(fixedRes.outputs.rowcountA, 1);
assert.equal(fixedRes.outputs.rowcountB, 0);
assert.equal(fixedRes.evidencePatch.e23_dual_tx_verified.passed, true);
assert.equal(fixedRes.evidencePatch.e23_error_and_fix_verified.passed, true);
state = fixedRes.nextState;

// 5.4 改变输入重算断言（证明绝非硬编码固定结果！）
const dynRes1 = logic.compute('run_preset_comparison', {
  mode: 'guarded_conditional_update',
  initialStock: 3,
  qtyA: 2,
  qtyB: 2,
}, state);
assert.equal(dynRes1.ok, true);
assert.equal(dynRes1.outputs.finalStock, 1, '3 箱各买 2 箱，A 成功后剩 1 箱，B 买 2 箱失败回滚');
assert.equal(dynRes1.outputs.successOrders, 1);
assert.equal(dynRes1.outputs.rowcountA, 1);
assert.equal(dynRes1.outputs.rowcountB, 0);

const dynRes2 = logic.compute('run_preset_comparison', {
  mode: 'guarded_conditional_update',
  initialStock: 5,
  qtyA: 2,
  qtyB: 2,
}, state);
assert.equal(dynRes2.ok, true);
assert.equal(dynRes2.outputs.finalStock, 1, '5 箱各买 2 箱，A/B 均应成功，最终剩 1 箱');
assert.equal(dynRes2.outputs.successOrders, 2);
assert.equal(dynRes2.outputs.rowcountA, 1);
assert.equal(dynRes2.outputs.rowcountB, 1);

// 5.5 分步双会话锁阻塞 + LOCK_TIMEOUT 超时退出 + 一键释放自有会话
let stepState = logic.compute('init_scenario', { scenario: 'last_box', p1Stock: 1 }, state).nextState;
stepState = logic.compute('set_lock_timeout', { session: 'B', lockTimeoutMs: 3000 }, stepState).nextState;
stepState = logic.compute('step_tx', { session: 'A', op: 'BEGIN_TRAN' }, stepState).nextState;
stepState = logic.compute('step_tx', { session: 'B', op: 'BEGIN_TRAN' }, stepState).nextState;
stepState = logic.compute('step_tx', { session: 'A', op: 'UPDATE_CONDITIONAL', productId: 'P1', qty: 1 }, stepState).nextState;
assert.equal(stepState.sessions.A.lastRowcount, 1);

const bBlockedRes = logic.compute('step_tx', { session: 'B', op: 'UPDATE_CONDITIONAL', productId: 'P1', qty: 1 }, stepState);
assert.equal(bBlockedRes.ok, true);
assert.equal(bBlockedRes.outputs.blocked, true);
stepState = bBlockedRes.nextState;
assert.equal(stepState.sessions.B.status, 'blocked');

// 触发超时退出
const timeoutRes = logic.compute('trigger_timeout', { session: 'B' }, stepState);
assert.equal(timeoutRes.ok, false);
assert.equal(timeoutRes.errors[0].code, 'E23_LOCK_TIMEOUT_1222');
assert.equal(timeoutRes.outputs.recoveredFromBlock, true);
stepState = timeoutRes.nextState;
assert.equal(stepState.sessions.B.status, 'timeout_exited');

// 重新让 B 阻塞并一键释放会话 A，验证解除阻塞且绝不卡死
stepState = logic.compute('step_tx', { session: 'B', op: 'BEGIN_TRAN' }, stepState).nextState;
stepState = logic.compute('step_tx', { session: 'B', op: 'UPDATE_CONDITIONAL', productId: 'P1', qty: 1 }, stepState).nextState;
assert.equal(stepState.sessions.B.status, 'blocked');
const releaseRes = logic.compute('release_session', { session: 'A' }, stepState);
assert.equal(releaseRes.ok, true);
assert.equal(releaseRes.outputs.unblockedOther, true);
assert.equal(releaseRes.nextState.sessions.A.status, 'idle');
assert.equal(releaseRes.nextState.sessions.B.status, 'active');

// 5.6 四种隔离级别对照（统一 5 箱 / 4 单基线 + 改输入动态重算）
const ruRes = logic.compute('run_isolation_matrix', { isolationLevel: 'READ UNCOMMITTED' }, state);
assert.equal(ruRes.ok, false);
assert.equal(ruRes.errors[0].code, 'E23_DIRTY_READ');
assert.equal(ruRes.outputs.dirtyRead, true);
assert.deepEqual(ruRes.outputs.bOrderCounts, [4, 5]);
assert.deepEqual(ruRes.outputs.bStockReads, [4, 3]);

const rcRes = logic.compute('run_isolation_matrix', { isolationLevel: 'READ COMMITTED' }, ruRes.nextState);
assert.equal(rcRes.ok, true);
assert.equal(rcRes.outputs.dirtyRead, false);
assert.equal(rcRes.outputs.nonRepeatableRead, true);
assert.equal(rcRes.outputs.phantomRead, true);

const rrRes = logic.compute('run_isolation_matrix', { isolationLevel: 'REPEATABLE READ' }, rcRes.nextState);
assert.equal(rrRes.outputs.nonRepeatableRead, false);
assert.equal(rrRes.outputs.phantomRead, true);
assert.deepEqual(rrRes.outputs.bStockReads, [4, 4]);

const serRes = logic.compute('run_isolation_matrix', { isolationLevel: 'SERIALIZABLE' }, rrRes.nextState);
assert.equal(serRes.outputs.phantomRead, false);
assert.deepEqual(serRes.outputs.bOrderCounts, [4, 4]);
assert.deepEqual(serRes.outputs.bStockReads, [5, 5]);

// 改变库存增量动态重算
const rcDynamic = logic.compute('run_isolation_matrix', {
  isolationLevel: 'READ COMMITTED',
  initialStock: 10,
  delta1: 3,
  delta2: 2,
}, serRes.nextState);
assert.deepEqual(rcDynamic.outputs.bStockReads, [7, 5]);

// 5.7 独立死锁实验组（P1=5, P2=5）：相反顺序触发 1205，统一升序消除死锁
const dlFail = logic.compute('run_deadlock_experiment', {
  p1Stock: 5,
  p2Stock: 5,
  orderA: ['P1', 'P2'],
  orderB: ['P2', 'P1'],
}, state);
assert.equal(dlFail.ok, false);
assert.equal(dlFail.errors[0].code, 'E23_DEADLOCK_1205');
assert.equal(dlFail.outputs.victim, 'B');
assert.deepEqual(dlFail.outputs.finalStock, { P1: 4, P2: 4 });

const dlFixed = logic.compute('run_deadlock_experiment', {
  p1Stock: 5,
  p2Stock: 5,
  orderA: ['P1', 'P2'],
  orderB: ['P1', 'P2'],
}, dlFail.nextState);
assert.equal(dlFixed.ok, true);
assert.equal(dlFixed.outputs.deadlockTriggered, false);
assert.equal(dlFixed.outputs.committedSessions, 2);
assert.deepEqual(dlFixed.outputs.finalStock, { P1: 3, P2: 3 });

// 5.8 业务影响解释与双分支交接单校验
const bizFail = logic.compute('submit_business_impact', { selectedPoints: ['three_proofs'] }, state);
assert.equal(bizFail.ok, false);
const bizOk = logic.compute('submit_business_impact', {
  selectedPoints: ['three_proofs', 'isolation_tradeoff', 'branch_boundary'],
}, state);
assert.equal(bizOk.ok, true);
state = bizOk.nextState;

const fakeVictimFail = logic.compute('submit_handoff', {
  branch: 'proactive_rehearsal',
  includesFakeOnlineVictims: true,
  ackLivePending: true,
}, state);
assert.equal(fakeVictimFail.ok, false);
assert.equal(fakeVictimFail.errors[0].code, 'E23_FABRICATED_VICTIM_FORBIDDEN');

const missingEnvFail = logic.compute('submit_handoff', {
  branch: 'proactive_rehearsal',
  includesFakeOnlineVictims: false,
  ackLivePending: false,
}, state);
assert.equal(missingEnvFail.ok, false);
assert.equal(missingEnvFail.errors[0].code, 'E23_MISSING_ENV_DECLARATION');

const handoffOk = logic.compute('submit_handoff', {
  branch: 'proactive_rehearsal',
  includesFakeOnlineVictims: false,
  ackLivePending: true,
}, state);
assert.equal(handoffOk.ok, true);
assert.equal(handoffOk.evidencePatch.e23_handoff_submitted.passed, true);
state = handoffOk.nextState;

// 验证全部五步闭环证据
for (const key of [
  'e23_prediction_done',
  'e23_dual_tx_verified',
  'e23_error_and_fix_verified',
  'e23_business_impact_explained',
  'e23_handoff_submitted',
]) {
  const check = logic.validateEvidence(key, state);
  assert.equal(check.passed, true, `证据 ${key} 应已通过`);
}

// 6. 跳幕模拟状态与 destroy() 检查
const jumpAct4 = logic.getJumpInLabState('act-4', state);
assert.equal(jumpAct4.scenario, 'isolation');
assert.equal(jumpAct4.db.products.P1.stock, 5);
assert.equal(jumpAct4.db.orders.length, 4);

logic.destroy();
const afterDestroy = logic.compute('init_scenario', {}, state);
assert.equal(afterDestroy.ok, false);
assert.equal(afterDestroy.errors[0].code, 'E23_LOGIC_DESTROYED');

// 7. 零敏感信息扫描
const sensitiveIssues = scanSensitive(manifest, 'E23.manifest', []);
assert.equal(sensitiveIssues.length, 0, `检测到敏感信息: ${sensitiveIssues.join('; ')}`);

// 8. R2 正式插件挂载链实测（零手动灌表：mountTool -> evaluatePluginResult -> runtime -> handoff）
const pluginPath = path.join(repoRoot, 'public/platform/plugins/database/index.js');
const runtimePath = path.join(repoRoot, 'public/platform/shared/engine/lesson-runtime.js');
const { mountTool } = await import(pathToFileURL(pluginPath).href);
const { createLessonRuntime } = await import(pathToFileURL(runtimePath).href);

const r2Logic = createLessonLabLogic({ manifest, heroId: 'chen', runMode: 'simulation' });
const runtime = createLessonRuntime({ manifest, labLogic: r2Logic });
let r2State = r2Logic.getInitialState();
const handlePluginResult = (payload) => {
  const evaluated = r2Logic.evaluatePluginResult(
    payload?.toolId || manifest.lab.primaryToolId,
    payload?.action || 'plugin_compute',
    payload,
    r2State,
  );
  r2State = evaluated.nextState;
  runtime.applyLabResult(manifest.lab.primaryToolId, payload?.action || 'plugin_compute', evaluated);
};

const widget = mountTool(null, manifest.lab.primaryToolId, {
  manifest,
  episodeId: 'E23',
  runMode: 'simulation',
  config: manifest.lab.config,
  runtime,
  onResult: handlePluginResult,
  onComputeResult: handlePluginResult,
});

// 8.1 首次打开即具备 5 箱 / 4 单基线，且无关 SQL（SELECT 120+35）不得写入任何证据
assert.equal(widget.getState().committedData.P1.Stock, 5);
assert.equal(widget.getState().committedData.orderCount, 4);
const fakeSqlEval = r2Logic.evaluatePluginResult('db.ssms', 'execute', {
  toolId: 'db.ssms',
  action: 'execute',
  result: { ok: true, results: [{ rows: [{ val: 155 }] }] },
}, r2State);
assert.deepEqual(fakeSqlEval.evidencePatch, {}, '无关 SQL 严禁写入任何 E23 证据');
assert.equal(runtime.submitDeliverable('仅有无关查询').ok, false, '未完成核心操作时交接必须被拒绝');

// 8.2 仅制造阻塞错误而未提交/释放时，提交交接必须被拒绝
runtime.recordPrediction('pred-a');
await widget.runAction('begin_tx', { session: 'S1' });
await widget.runAction('update_deduct', { session: 'S1', qty: 1 });
await widget.runAction('begin_tx', { session: 'S2' });
const blockRes = await widget.runAction('update_deduct', { session: 'S2', qty: 1 });
assert.equal(blockRes.blocked, true);
assert.equal(runtime.submitDeliverable('仅有阻塞错误未修复').ok, false, '仅复现阻塞未修复提交时交接必须被拒绝');

// 8.3 超时退出(1222) + S1 提交 + S2 释放自有会话 + 业务解释 -> 完整交接通过
const toRes = await widget.runAction('timeout_exit', { session: 'S2' });
assert.equal(toRes.timedOut, true);
const commitRes = await widget.runAction('commit', { session: 'S1' });
assert.equal(commitRes.ok, true);
assert.equal(widget.getState().committedData.P1.Stock, 4);
assert.equal(widget.getState().committedData.orderCount, 5);
const relRes = await widget.runAction('release_own_session', { session: 'S2' });
assert.equal(relRes.ok, true);

// 验证证据已真实写入且携带本轮实算数据
assert.equal(r2State.evidence.e23_dual_tx_verified?.passed, true);
assert.equal(r2State.evidence.e23_dual_tx_verified?.committedStock, 4);
assert.equal(r2State.evidence.e23_error_and_fix_verified?.passed, true);

const weakImpactRes = runtime.recordBusinessImpact('已经修好了，库存是对的。');
assert.equal(weakImpactRes.ok, false, '未覆盖隔离级别权衡与双分支边界的弱业务说明必须被拒绝');
const impactRes = runtime.recordBusinessImpact('三证齐查确认不超卖，默认 READ COMMITTED 兼顾大促吞吐，彩排不虚构受害者并标注隔离实库待验证。');
assert.equal(impactRes.ok, true);
const delivRes = runtime.submitDeliverable('E23 并发压测交接单：已验证双会话阻塞、1222 超时退出、提交与释放自有会话，库存 5→4、订单 4→5。');
assert.equal(delivRes.ok, true, `完整闭环后交接应通过，实际: ${delivRes.message}`);

widget.destroy();
runtime.destroy();

console.log(JSON.stringify({
  episodeId: 'E23',
  status: 'PASS',
  executionLabel: '沙盒实算',
  liveSqlStatus: '适用真实 SQL，隔离实库待验证',
  checksPassed: [
    'contract_v1_valid',
    'dual_hero_templates',
    'lu_on_duty_not_on_leave',
    'last_box_unsafe_vs_conditional_dynamic',
    'step_blocking_timeout_1222_and_release_session',
    'isolation_4_levels_5box_4orders_baseline',
    'deadlock_1205_and_ordered_lock_fix',
    'rehearsal_no_fake_victims_and_handoff',
    'destroy_cleanup_and_sensitive_scan',
    'r2_official_plugin_mount_to_handoff_chain',
  ],
}, null, 2));
