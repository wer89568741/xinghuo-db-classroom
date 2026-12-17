#!/usr/bin/env node
/**
 * E13《范式与候选码》独立契约与动态计算自测脚本
 * 运行方式：node public/platform/courses/E13/verify.mjs
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateLessonManifest, scanSensitive } from '../../../../work/antigravity/ag14-swarm/contracts/validate-manifest.mjs';
import { mountTool } from '../../plugins/database/index.js';
import { createLessonRuntime } from '../../shared/engine/lesson-runtime.js';
import { createLessonLabLogic, computeClosure, findCandidateKeys, analyzeNormalForm } from './lab-logic.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const manifestPath = path.join(__dirname, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

// 1. 契约完整校验
const validation = validateLessonManifest(manifest);
assert.equal(validation.valid, true, `E13 manifest 校验失败: ${validation.errors.join('; ')}`);
assert.equal(manifest.meta.episodeId, 'E13');
assert.equal(manifest.meta.pacing.hardCountdown, false);
assert.deepEqual(manifest.meta.knowledgePoints, ['K052', 'K053', 'K054', 'K055', 'K056']);

// 2. realSql 适用性与安全边界
assert.equal(manifest.realSql.applicability, 'not_applicable');
assert.ok(manifest.realSql.rationale.length >= 10);

// 3. 双主角与占位符渲染验证
const chen = manifest.cast.heroes.find((h) => h.id === 'chen');
const tang = manifest.cast.heroes.find((h) => h.id === 'tang');
assert.ok(chen && tang, '必须声明陈一航与唐悦双主角');
assert.equal(chen.partnerId, 'tang');
assert.equal(tang.partnerId, 'chen');

function renderTemplate(str, hero, partner) {
  return String(str)
    .replaceAll('{{hero.name}}', hero.name)
    .replaceAll('{{hero.shortName}}', hero.shortName || hero.name)
    .replaceAll('{{hero.seat}}', hero.seat)
    .replaceAll('{{partner.name}}', partner.name)
    .replaceAll('{{partner.shortName}}', partner.shortName || partner.name)
    .replaceAll('{{partner.seat}}', partner.seat);
}

const sampleLine = manifest.acts[0].dialogue[0].text;
const renderedChen = renderTemplate(sampleLine, chen, tang);
const renderedTang = renderTemplate(sampleLine, tang, chen);
assert.ok(renderedChen.includes('一航') && renderedChen.includes('唐悦'));
assert.ok(renderedTang.includes('唐悦') && renderedTang.includes('一航'));
assert.ok(!renderedChen.includes('{{') && !renderedTang.includes('{{'));

// 4. 五步闭环与证据键唯一性
const loop = manifest.fiveStepLoop;
const keys = [
  loop.prediction.evidenceKey,
  loop.coreAction.evidenceKey,
  loop.reproducibleErrorAndFix.evidenceKey,
  loop.businessImpact.evidenceKey,
  loop.deliverable.evidenceKey,
];
assert.equal(new Set(keys).size, 5, '五步闭环 evidenceKey 必须唯一');

// 5. lab-logic.js 动态重算、正例、反例、修复后重试
const logic = createLessonLabLogic({ manifest, heroId: 'chen', runMode: 'sandbox' });
let state = logic.getInitialState();
const evidence = {};

// 5.1 预测
const predRes = logic.compute('record_prediction', { choiceId: 'pred-cannot' }, state);
assert.equal(predRes.ok, true);
state = predRes.nextState;
Object.assign(evidence, predRes.evidencePatch);

// 5.2 动态闭包：不同输入产生不同闭包长度（验证非硬编码）
const clOrder = logic.compute('compute_closure', { schemaId: 'raw_order_sheet', targetAttrs: ['OrderID'] }, state);
const clProd = logic.compute('compute_closure', { schemaId: 'raw_order_sheet', targetAttrs: ['ProductID'] }, state);
const clBoth = logic.compute('compute_closure', { schemaId: 'raw_order_sheet', targetAttrs: ['OrderID', 'ProductID'] }, state);
assert.equal(clOrder.outputs.closure.length, 5);
assert.equal(clOrder.outputs.isSuperkey, false);
assert.equal(clProd.outputs.closure.length, 7);
assert.equal(clProd.outputs.isSuperkey, false);
assert.equal(clBoth.outputs.closure.length, 14);
assert.equal(clBoth.outputs.isSuperkey, true);

// 5.3 反例 1：不完整候选码 (OrderID) → E13_KEY_INCOMPLETE
const badIncomplete = logic.compute('verify_candidate_key', { schemaId: 'raw_order_sheet', proposedKey: ['OrderID'] }, state);
assert.equal(badIncomplete.ok, false);
assert.equal(badIncomplete.errors[0].code, 'E13_KEY_INCOMPLETE');
state = badIncomplete.nextState;

// 5.4 反例 2：三列长主键 (OrderID, ProductID, CoopID) → E13_KEY_NOT_MINIMAL
const badLongKey = logic.compute('verify_candidate_key', { schemaId: 'raw_order_sheet', proposedKey: ['OrderID', 'ProductID', 'CoopID'] }, state);
assert.equal(badLongKey.ok, false);
assert.equal(badLongKey.errors[0].code, 'E13_KEY_NOT_MINIMAL');
assert.ok(badLongKey.outputs.redundantAttrs.includes('CoopID'));
state = badLongKey.nextState;

// 5.5 修复后重试：唯一候选码 (OrderID, ProductID) → 通过并产出双证据
const goodKey = logic.compute('verify_candidate_key', { schemaId: 'raw_order_sheet', proposedKey: ['OrderID', 'ProductID'] }, state);
assert.equal(goodKey.ok, true);
assert.deepEqual(goodKey.outputs.candidateKeys, [['OrderID', 'ProductID']]);
assert.equal(goodKey.outputs.primeAttributes.length, 2);
assert.equal(goodKey.outputs.nonPrimeAttributes.length, 12);
state = goodKey.nextState;
Object.assign(evidence, goodKey.evidencePatch);

// 5.6 范式逐级判定：RawOrderSheet=1NF, OrderWithCustomer=2NF, OrderItem=BCNF, CoopWarehouseDispatch=3NF(非BCNF)
const nfRaw = logic.compute('analyze_normal_form', { schemaId: 'raw_order_sheet' }, state);
assert.equal(nfRaw.outputs.highestNF, '1NF');
assert.ok(nfRaw.outputs.partialViolations.length >= 2);

const nf2 = logic.compute('analyze_normal_form', { schemaId: 'order_with_customer_2nf' }, state);
assert.equal(nf2.outputs.highestNF, '2NF');
assert.ok(nf2.outputs.transitiveViolations.length >= 1);

const nfItem = logic.compute('analyze_normal_form', { schemaId: 'order_item_3nf' }, state);
assert.equal(nfItem.outputs.highestNF, 'BCNF');

const nfBcnfCounter = logic.compute('analyze_normal_form', { schemaId: 'coop_warehouse_dispatch' }, state);
assert.equal(nfBcnfCounter.outputs.highestNF, '3NF');
assert.equal(nfBcnfCounter.outputs.is3NF, true);
assert.equal(nfBcnfCounter.outputs.isBCNF, false);
assert.equal(nfBcnfCounter.outputs.candidateKeys.length, 2);
assert.equal(nfBcnfCounter.outputs.bcnfViolations[0].lhs[0], 'WarehouseID');

// 5.7 自定义 FD 输入动态重算测试（证明任意输入均真重算）
const customNf = analyzeNormalForm(
  ['A', 'B', 'C'],
  [
    { lhs: ['A'], rhs: ['B', 'C'] },
    { lhs: ['B'], rhs: ['A'] },
  ],
  true
);
assert.equal(customNf.candidateKeys.length, 2);
assert.equal(customNf.highestNF, 'BCNF');

// 5.8 业务异常量化与历史价反例/修正
const driftRes = logic.compute('simulate_anomaly_impact', { schemaStage: 'split_3nf', useCurrentPriceForO1301: true }, state);
assert.equal(driftRes.ok, false);
assert.equal(driftRes.errors[0].code, 'E13_HISTORICAL_PRICE_DRIFT');
assert.equal(driftRes.outputs.o1301ComputedTotal, 157);
assert.equal(driftRes.outputs.priceDrift, 8);

const wideImpact = logic.compute('simulate_anomaly_impact', { schemaStage: 'wide_1nf', useCurrentPriceForO1301: false }, state);
assert.equal(wideImpact.outputs.coopAPhoneUpdateRows, 8);
assert.equal(wideImpact.outputs.c1PhoneUpdateRows, 6);

const impact3nf = logic.compute('simulate_anomaly_impact', { schemaStage: 'split_3nf', useCurrentPriceForO1301: false }, state);
assert.equal(impact3nf.ok, true);
assert.equal(impact3nf.outputs.coopAPhoneUpdateRows, 1);
assert.equal(impact3nf.outputs.c1PhoneUpdateRows, 1);
assert.equal(impact3nf.outputs.o1301ComputedTotal, 149);
state = impact3nf.nextState;
Object.assign(evidence, impact3nf.evidencePatch);

// 5.9 交付反例（含已知错项与任意非法 optionId 白名单拦截）与正例
const badDel = logic.compute('submit_deliverable', { optionId: 'reply-e13-bad-key' }, state);
assert.equal(badDel.ok, false);
const unknownDel = logic.compute('submit_deliverable', { optionId: 'hack-arbitrary-option' }, state);
assert.equal(unknownDel.ok, false);
assert.equal(unknownDel.errors[0].code, 'E13_DELIVERABLE_REJECTED');
const goodDel = logic.compute('submit_deliverable', { optionId: 'reply-e13-good' }, state);
assert.equal(goodDel.ok, true);
Object.assign(evidence, goodDel.evidencePatch);

for (const stepId of ['prediction', 'coreAction', 'reproducibleErrorAndFix', 'businessImpact', 'deliverable']) {
  const chk = logic.validateEvidence(stepId, state, evidence);
  assert.equal(chk.passed, true, `步骤 ${stepId} 证据校验未通过: ${chk.reason}`);
}

// 5.10 R2 正式挂载链验证：mountTool('db.fd-norm') -> createLessonRuntime -> labLogic.evaluatePluginResult -> submitDeliverable -> exportHandoff
const rtLogic = createLessonLabLogic({ manifest, heroId: 'chen', runMode: 'sandbox' });
const runtime = createLessonRuntime({ manifest, labLogic: rtLogic, runMode: 'simulation', initialHeroId: 'chen' });
const fdWidget = mountTool(null, 'db.fd-norm', {
  episodeId: 'E13',
  heroId: 'chen',
  runMode: 'simulation',
  config: manifest.lab.config,
  onResult: (evt) => runtime.applyLabResult(evt),
});
assert.equal(runtime.recordPrediction('pred-cannot').ok, true);
const badKeyRaw = await fdWidget.runAction('verify_candidate_key', { schemaId: 'raw_order_sheet', proposedKey: ['OrderID', 'ProductID', 'CoopID'] });
runtime.applyLabResult('db.fd-norm', 'verify_candidate_key', { ...badKeyRaw, input: { schemaId: 'raw_order_sheet', proposedKey: ['OrderID', 'ProductID', 'CoopID'] } });
assert.equal(runtime.submitDeliverable('未修复前提交').ok, false, '未修复前交接必须被拒绝');

const goodKeyRaw = await fdWidget.runAction('verify_candidate_key', { schemaId: 'raw_order_sheet', proposedKey: ['OrderID', 'ProductID'] });
runtime.applyLabResult('db.fd-norm', 'verify_candidate_key', { ...goodKeyRaw, input: { schemaId: 'raw_order_sheet', proposedKey: ['OrderID', 'ProductID'] } });
assert.equal(runtime.recordBusinessImpact('RawOrderSheet 唯一候选码为 (OrderID, ProductID)，消除部分依赖与传递依赖后可达到 3NF 并守住 O1301 149 元历史单价。').ok, true);
const r2Sub = runtime.submitDeliverable('E13 正式链路交接单');
assert.equal(r2Sub.ok, true, `E13 修复后交接应通过: ${r2Sub.message}`);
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
console.log('[E13 VERIFY PASS] 契约/双主角/五步闭环/闭包与候选码/1NF-BCNF/自定义FD重算/O1301 149元与反例拦截全部通过');
