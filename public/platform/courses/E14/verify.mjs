#!/usr/bin/env node
/**
 * E14《模式分解》独立契约与动态计算自测脚本
 * 运行方式：node public/platform/courses/E14/verify.mjs
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateLessonManifest, scanSensitive } from '../../../../work/antigravity/ag14-swarm/contracts/validate-manifest.mjs';
import { mountTool } from '../../plugins/database/index.js';
import { createLessonRuntime } from '../../shared/engine/lesson-runtime.js';
import { createLessonLabLogic, runChaseAlgorithm, checkDependencyPreservation, synthesize3NF } from './lab-logic.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'manifest.json'), 'utf8'));

// 1. 契约完整校验
const validation = validateLessonManifest(manifest);
assert.equal(validation.valid, true, `E14 manifest 校验失败: ${validation.errors.join('; ')}`);
assert.equal(manifest.meta.episodeId, 'E14');
assert.equal(manifest.meta.pacing.hardCountdown, false);
assert.deepEqual(manifest.meta.knowledgePoints, ['K057', 'K058', 'K059']);

// 2. realSql 适用性与安全边界
assert.equal(manifest.realSql.applicability, 'not_applicable');
assert.ok(manifest.realSql.rationale.length >= 10);

// 3. 双主角与占位符渲染验证
const chen = manifest.cast.heroes.find((h) => h.id === 'chen');
const tang = manifest.cast.heroes.find((h) => h.id === 'tang');
assert.ok(chen && tang);
const sampleLine = manifest.acts[0].dialogue[0].text;
const renderedTang = sampleLine
  .replaceAll('{{hero.shortName}}', tang.shortName)
  .replaceAll('{{partner.shortName}}', chen.shortName);
assert.ok(renderedTang.includes('唐悦') && renderedTang.includes('一航') && !renderedTang.includes('{{'));

// 4. 五步闭环证据键唯一
const loop = manifest.fiveStepLoop;
const keys = [
  loop.prediction.evidenceKey,
  loop.coreAction.evidenceKey,
  loop.reproducibleErrorAndFix.evidenceKey,
  loop.businessImpact.evidenceKey,
  loop.deliverable.evidenceKey,
];
assert.equal(new Set(keys).size, 5);

// 5. lab-logic.js 动态重算、虚假元组反例、修复、Chase、依赖保持与七表回连
const logic = createLessonLabLogic({ manifest, heroId: 'tang', runMode: 'sandbox' });
let state = logic.getInitialState();
const evidence = {};

// 5.1 预测
const predRes = logic.compute('record_prediction', { choiceId: 'pred-4-spurious' }, state);
assert.equal(predRes.ok, true);
state = predRes.nextState;
Object.assign(evidence, predRes.evidencePatch);

// 5.2 反例：按 CategoryName 拆表 → 2 行变 4 行（2 条虚假元组）+ E14_LOSSY_SPURIOUS_TUPLES
const lossyRes = logic.compute('test_lossless_decomposition', { presetId: 'lossy_category_split' }, state);
assert.equal(lossyRes.ok, false);
assert.equal(lossyRes.errors[0].code, 'E14_LOSSY_SPURIOUS_TUPLES');
assert.equal(lossyRes.outputs.originalRowCount, 2);
assert.equal(lossyRes.outputs.joinedRowCount, 4);
assert.equal(lossyRes.outputs.spuriousCount, 2);
assert.equal(lossyRes.outputs.chase.isLossless, false);
state = lossyRes.nextState;

// 5.3 修复：改以 CoopID 作为公共属性 → 严格无损且 0 虚假元组
const fixedRes = logic.compute('test_lossless_decomposition', { presetId: 'lossless_coop_split' }, state);
assert.equal(fixedRes.ok, true);
assert.equal(fixedRes.outputs.joinedRowCount, 2);
assert.equal(fixedRes.outputs.spuriousCount, 0);
assert.equal(fixedRes.outputs.chase.isLossless, true);
state = fixedRes.nextState;
Object.assign(evidence, fixedRes.evidencePatch);

// 5.4 K058 丢依赖反例：ShipRule 硬拆 BCNF（无损但丢依赖 → E14_DEPENDENCY_LOST）
const depLossRes = logic.compute('test_lossless_decomposition', { presetId: 'ship_rule_bcnf' }, state);
assert.equal(depLossRes.ok, false);
assert.equal(depLossRes.errors[0].code, 'E14_DEPENDENCY_LOST');
assert.equal(depLossRes.outputs.chase.isLossless, true);
assert.equal(depLossRes.outputs.dependencyPreservation.preservesDependencies, false);

// 5.5 完整七表核心 6 表 Chase 无损 + 6 组 FD 依赖保持
const sevenCoreRes = logic.compute('test_lossless_decomposition', { presetId: 'seven_table_core' }, state);
assert.equal(sevenCoreRes.ok, true);
assert.equal(sevenCoreRes.outputs.chase.isLossless, true);
assert.equal(sevenCoreRes.outputs.dependencyPreservation.preservesDependencies, true);
assert.equal(sevenCoreRes.outputs.dependencyPreservation.preservedFds.length, 6);
state = sevenCoreRes.nextState;
Object.assign(evidence, sevenCoreRes.evidencePatch);

// 5.6 改变输入动态重算：自定义无损 vs 有损分解 + 3NF 合成算法
const customBad = runChaseAlgorithm(['A', 'B', 'C'], [['A', 'B'], ['B', 'C']], [{ lhs: ['A'], rhs: ['B'] }]);
const customGood = runChaseAlgorithm(['A', 'B', 'C'], [['A', 'B'], ['B', 'C']], [{ lhs: ['B'], rhs: ['C'] }]);
assert.equal(customBad.isLossless, false);
assert.equal(customGood.isLossless, true);

const synthRes = logic.compute('synthesize_3nf', {}, state);
assert.equal(synthRes.ok, true);
assert.equal(synthRes.outputs.subSchemas.length, 6);
assert.equal(synthRes.outputs.isLossless, true);
assert.equal(synthRes.outputs.preservesDependencies, true);

// 5.7 七表回连 O1401：删 UnitPrice 错算 157 元（偏差 +8）vs 保留 UnitPrice 严格 149 元
const badRejoin = logic.compute('rejoin_seven_tables', { orderId: 'O1401', includeUnitPriceInOrderItem: false }, state);
assert.equal(badRejoin.ok, false);
assert.equal(badRejoin.errors[0].code, 'E14_UNIT_PRICE_FD_LOST');
assert.equal(badRejoin.outputs.computedTotal, 157);
assert.equal(badRejoin.outputs.drift, 8);

const goodRejoin = logic.compute('rejoin_seven_tables', { orderId: 'O1401', includeUnitPriceInOrderItem: true }, state);
assert.equal(goodRejoin.ok, true);
assert.equal(goodRejoin.outputs.computedTotal, 149);
assert.equal(goodRejoin.outputs.settlementSum, 149);
assert.equal(goodRejoin.outputs.drift, 0);
state = goodRejoin.nextState;
Object.assign(evidence, goodRejoin.evidencePatch);

// 5.8 联合署名交付反例与正例
const badSign = logic.compute('submit_deliverable', { optionId: 'reply-e14-bad' }, state);
assert.equal(badSign.ok, false);
const goodSign = logic.compute('submit_deliverable', { optionId: 'reply-e14-signoff' }, state);
assert.equal(goodSign.ok, true);
Object.assign(evidence, goodSign.evidencePatch);

for (const stepId of ['prediction', 'coreAction', 'reproducibleErrorAndFix', 'businessImpact', 'deliverable']) {
  const chk = logic.validateEvidence(stepId, state, evidence);
  assert.equal(chk.passed, true, `步骤 ${stepId} 证据校验未通过: ${chk.reason}`);
}

// 5.9 R2 正式挂载链验证：mountTool('db.fd-norm') -> createLessonRuntime -> labLogic.evaluatePluginResult -> submitDeliverable -> exportHandoff
const rtLogic = createLessonLabLogic({ manifest, heroId: 'tang', runMode: 'sandbox' });
const runtime = createLessonRuntime({ manifest, labLogic: rtLogic, runMode: 'simulation', initialHeroId: 'tang' });
const fdWidget = mountTool(null, 'db.fd-norm', {
  episodeId: 'E14',
  heroId: 'tang',
  runMode: 'simulation',
  config: manifest.lab.config,
  onResult: (evt) => runtime.applyLabResult(evt),
});
assert.equal(runtime.recordPrediction('pred-4-spurious').ok, true);
const r2LossyRaw = await fdWidget.runAction('check_decomp', { mode: 'lossy', presetId: 'lossy_category_split' });
runtime.applyLabResult('db.fd-norm', 'check_decomp', { ...r2LossyRaw, input: { mode: 'lossy', presetId: 'lossy_category_split' } });
assert.equal(runtime.submitDeliverable('有损未修复提交').ok, false, '仅有损分解未修复前交接必须被拒绝');

const r2FixedRaw = await fdWidget.runAction('check_decomp', { mode: 'lossless', presetId: 'lossless_coop_split' });
runtime.applyLabResult('db.fd-norm', 'check_decomp', { ...r2FixedRaw, input: { mode: 'lossless', presetId: 'lossless_coop_split' } });
assert.equal(runtime.recordBusinessImpact('按非码 CategoryName 拆表产生 2 条虚假跨社元组，改以超码 CoopID 分解后无损且保持依赖并守住 O1401 149 元。').ok, true);
const r2Sub = runtime.submitDeliverable('E14 正式链路交接单');
assert.equal(r2Sub.ok, true, `E14 修复后交接应通过: ${r2Sub.message}`);
assert.ok(r2Sub.handoff && r2Sub.handoff.evidence);
fdWidget.destroy();
runtime.destroy();

// 6. 跳幕补齐校验
for (const act of manifest.acts) {
  assert.equal(act.jumpInPatch.allowAutoReplayInRealEnv, false);
  const patched = logic.getJumpInLabState(act.id, logic.getInitialState());
  assert.equal(typeof patched, 'object');
}

// 7. 零敏感信息检查
const logicText = fs.readFileSync(path.join(__dirname, 'lab-logic.js'), 'utf8');
const sensitiveIssues = [...scanSensitive(manifest, 'manifest'), ...scanSensitive(logicText, 'lab-logic.js')];
assert.equal(sensitiveIssues.length, 0, `敏感信息检查失败: ${sensitiveIssues.join('; ')}`);

logic.destroy();
console.log('[E14 VERIFY PASS] 契约/双主角/五步闭环/虚假元组2→4行反例与修正/Chase无损/依赖保持/3NF合成/O1401 149元闭环全部通过');
