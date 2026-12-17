#!/usr/bin/env node
/**
 * E07《关系演算、安全性与等价性》独立契约与正反例动态计算自测脚本
 * 用法：node public/platform/courses/E07/verify.mjs
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '../../../..');

const validatorUrl = pathToFileURL(
  path.join(repoRoot, 'work/antigravity/ag14-swarm/contracts/validate-manifest.mjs')
).href;
const { validateLessonManifest, scanSensitive } = await import(validatorUrl);
const { createLessonLabLogic } = await import(pathToFileURL(path.join(__dirname, 'lab-logic.js')).href);

// 1. manifest.json 契约校验
const manifestPath = path.join(__dirname, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const check = validateLessonManifest(manifest);
assert.equal(check.valid, true, `E07 manifest 校验失败: ${check.errors.join('; ')}`);
assert.equal(manifest.meta.episodeId, 'E07');
assert.equal(manifest.meta.pacing.hardCountdown, false);
assert.equal(manifest.realSql.applicability, 'not_applicable');

// 2. 双主角、占位符与无陆工红线检查
assert.deepEqual(manifest.cast.heroes.map((h) => h.id).sort(), ['chen', 'tang']);
assert.equal(manifest.cast.npcs.some((n) => n.id === 'lu'), false, 'E07 不应安排陆工出场');
const rawText = fs.readFileSync(manifestPath, 'utf8');
assert.ok(rawText.includes('{{hero.name}}') && rawText.includes('{{partner.name}}'));

// 3. 五步闭环与跳幕规则
assert.equal(new Set(Object.values(manifest.fiveStepLoop).map((s) => s.evidenceKey)).size, 5);
for (const act of manifest.acts) {
  assert.equal(act.jumpInPatch.allowAutoReplayInRealEnv, false);
}

// 4. lab-logic.js 动态求值、安全性反例与等价性证伪验证
const logic = createLessonLabLogic({ manifest, heroId: 'tang', runMode: 'simulated' });
let state = logic.getInitialState();

// 4a. Dataset A 极简样本：两规则结果碰巧一致且 TRC/DRC/代数三引擎一致
const evalA = logic.compute('evaluate_equivalence', { useDataset: 'datasetA' }, state);
assert.equal(evalA.ok, true);
assert.equal(evalA.executionCategory, 'sandbox-compute');
assert.equal(evalA.outputs.allThreeEnginesMatch, true);
assert.equal(evalA.outputs.areEqual, true);
assert.deepEqual(evalA.outputs.trc.ruleA, ['COOP_TEST_ZERO']);
state = evalA.nextState;

// 4b. 安全性反例（按 manifest 声明驱动）：省略 Cooperative(t) -> 触发 UNSAFE_UNBOUNDED_EXPRESSION 并检出表外幻影元组
const errSpec = manifest.fiveStepLoop.reproducibleErrorAndFix;
assert.equal(errSpec.errorInput.action, 'check_safety', 'errorInput 必须显式声明 action: check_safety');
assert.equal(errSpec.fixedInput.action, 'check_safety', 'fixedInput 必须显式声明 action: check_safety');
const unsafeRes = logic.compute(errSpec.errorInput.action, errSpec.errorInput, state);
assert.equal(unsafeRes.ok, false);
assert.equal(unsafeRes.errors[0].code, errSpec.expectedErrorCode);
assert.equal(unsafeRes.outputs.leakedPhantoms.length, 2);
assert.ok(unsafeRes.outputs.leakedPhantoms.includes('COOP_99999'));
state = unsafeRes.nextState;

// 4c. 安全性修复（按 manifest 声明驱动）：补加 Cooperative(t) -> 通过且零幻影元组
const safeRes = logic.compute(errSpec.fixedInput.action, errSpec.fixedInput, state);
assert.equal(safeRes.ok, true);
assert.equal(safeRes.outputs.isSafe, true);
assert.equal(safeRes.outputs.leakedPhantoms.length, 0);
assert.ok(safeRes.evidencePatch.e07_safety_error_fix?.verified);
state = safeRes.nextState;

// 4d. 注入取消单反例 Dataset B -> 规则甲(1行) vs 规则乙(2行)，分叉 COOP_TEST_CANCEL
const evalB = logic.compute('evaluate_equivalence', { useDataset: 'datasetB' }, state);
assert.equal(evalB.ok, true);
assert.equal(evalB.outputs.allThreeEnginesMatch, true);
assert.equal(evalB.outputs.areEqual, false);
assert.deepEqual(evalB.outputs.trc.ruleA, ['COOP_TEST_ZERO']);
assert.deepEqual(evalB.outputs.trc.ruleB, ['COOP_TEST_CANCEL', 'COOP_TEST_ZERO']);
assert.deepEqual(evalB.outputs.divergingCoopIds, ['COOP_TEST_CANCEL']);
assert.ok(evalB.evidencePatch.e07_core_calculus?.allThreeEnginesMatch);
state = evalB.nextState;

// 4e. 改变输入动态重算：将 O703 状态改为“已支付” -> 分叉消失（证明真实动态求值）
const evalChanged = logic.compute(
  'evaluate_equivalence',
  { updateOrderStatus: { OrderID: 'O703', Status: '已支付' } },
  state
);
assert.equal(evalChanged.ok, true);
assert.equal(evalChanged.outputs.areEqual, true);
assert.deepEqual(evalChanged.outputs.divergingCoopIds, []);

// 4f. 验证选择下推等价变换（中间行缩减且结果完全一致）
const pushdown = logic.compute('verify_pushdown', { targetStatus: '已支付' }, state);
assert.equal(pushdown.ok, true);
assert.equal(pushdown.outputs.identical, true);
assert.ok(pushdown.outputs.intermediateRowsAfterPushdown < pushdown.outputs.intermediateRowsBeforePushdown);
state = pushdown.nextState;

// 4g. 提交反例归档卡
const submit = logic.compute('submit_counterexample_card', {}, state);
assert.equal(submit.ok, true);
assert.ok(submit.evidencePatch.e07_deliverable_card?.submitted);

// 5. 跳幕补齐与清理 + 零敏感检查
assert.equal(logic.getJumpInLabState('act-4', {}).counterexampleFound, true);
logic.destroy();
assert.equal(scanSensitive(manifest).length, 0);
assert.equal(/sk-[a-zA-Z0-9]{16,}/.test(fs.readFileSync(path.join(__dirname, 'lab-logic.js'), 'utf8')), false);

// 6. AG14-R2 正式插件挂载链验证（DATABASE_PLUGIN.mountTool -> labLogic -> runtime -> submitDeliverable）
const pluginUrl = pathToFileURL(path.join(repoRoot, 'public/platform/plugins/database/index.js')).href;
const runtimeUrl = pathToFileURL(path.join(repoRoot, 'public/platform/shared/engine/lesson-runtime.js')).href;
const { DATABASE_PLUGIN } = await import(pluginUrl);
const { createLessonRuntime } = await import(runtimeUrl);

const r2Logic = createLessonLabLogic({ manifest, heroId: 'tang', runMode: 'simulation' });
const rt = createLessonRuntime({ manifest, labLogic: r2Logic, startMode: 'jump', initialStage: 1 });
const tool = DATABASE_PLUGIN.mountTool(null, manifest.lab.primaryToolId, {
  manifest,
  config: manifest.lab.config,
  onResult: (res) => rt.applyLabResult(manifest.lab.primaryToolId, 'plugin_compute', res),
});

// 初挂载不应自动通过
assert.equal(rt.submitDeliverable('初挂载直接交接').ok, false, '初挂载不应自动通过交接');

// 触发无界不安全反例（仍不可交接）
tool.runAction('set_formula', { formulaId: 'unsafe_open_negation' });
assert.equal(rt.getState().labState.unsafeTriggered, true);
assert.equal(rt.submitDeliverable('触发不安全后未修复').ok, false);

// 构造不等价反例（加取消单并切错公式）
tool.runAction('add_counterexample_order', { coopId: 'COOP_A', status: 'Cancelled' });
tool.runAction('set_formula', { formulaId: 'wrong_exists_not_paid' });
assert.ok(rt.getState().evidence.e07_core_calculus, '检出不等价反例后必须写入 e07_core_calculus');

// 修正为安全等价公式
tool.runAction('set_formula', { formulaId: 'safe_not_exists' });
assert.ok(rt.getState().evidence.e07_safety_error_fix?.payload?.verified, '修复为安全等价公式后必须写入 e07_safety_error_fix');

// 补齐预测与业务影响后正式交接
rt.recordPrediction('pred-not-equiv');
rt.recordBusinessImpact('不安全否定表达式会泄漏表外非法编码；用规则甲替代规则乙会漏掉仅取消单合作社；本反例不臆测真实COOP_C状态。');
const r2Deliver = rt.submitDeliverable('完成安全关系演算与反例归档');
assert.equal(r2Deliver.ok, true, `正式插件链交接失败: ${r2Deliver.message}`);
tool.destroy();
rt.destroy();

console.log('[E07 verify] PASS: 契约、双主角、五步闭环、TRC/DRC/代数三引擎实算、正式插件挂载链与零敏感检查全部通过！');
