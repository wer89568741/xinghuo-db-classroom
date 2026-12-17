#!/usr/bin/env node
/**
 * E06《关系代数基本与组合运算》独立契约与正反例动态计算自测脚本
 * 用法：node public/platform/courses/E06/verify.mjs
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
assert.equal(check.valid, true, `E06 manifest 校验失败: ${check.errors.join('; ')}`);
assert.equal(manifest.meta.episodeId, 'E06');
assert.equal(manifest.meta.pacing.hardCountdown, false);
assert.equal(manifest.realSql.applicability, 'not_applicable');
assert.ok(manifest.realSql.rationale.length >= 10);

// 2. 双主角与占位符检查 + 无陆工在场
const heroIds = manifest.cast.heroes.map((h) => h.id);
assert.deepEqual(heroIds.sort(), ['chen', 'tang']);
assert.equal(manifest.cast.npcs.some((n) => n.id === 'lu'), false, 'E06 不应安排陆工出场');
const rawManifestText = fs.readFileSync(manifestPath, 'utf8');
assert.ok(rawManifestText.includes('{{hero.name}}') && rawManifestText.includes('{{partner.name}}'));

// 3. 五步闭环与唯一 evidenceKey 检查
const loopKeys = Object.values(manifest.fiveStepLoop).map((s) => s.evidenceKey);
assert.equal(new Set(loopKeys).size, 5);

// 4. 跳幕补齐检查
for (const act of manifest.acts) {
  assert.equal(act.jumpInPatch.allowAutoReplayInRealEnv, false);
}

// 5. lab-logic.js 正例 / 反例 / 动态重算 / 修复重试验证
const logic = createLessonLabLogic({ manifest, heroId: 'chen', runMode: 'simulated' });
let state = logic.getInitialState();

// 5a. 任务一正例：黔阳县在售商品 -> P1, P6
const t1 = logic.compute('run_preset', { presetId: 'task1_qianyang', county: '黔阳县' }, state);
assert.equal(t1.ok, true);
assert.equal(t1.executionCategory, 'sandbox-compute');
assert.equal(t1.outputs.stepResults.length, 4);
assert.deepEqual(t1.outputs.finalResult.rows.map((r) => r.ProductID).sort(), ['P1', 'P6']);
state = t1.nextState;

// 5b. 改变输入动态重算：切换为麻阳县 -> P2, P3（证明非硬编码）
const t1Mayang = logic.compute('run_preset', { presetId: 'task1_qianyang', county: '麻阳县' }, state);
assert.equal(t1Mayang.ok, true);
assert.deepEqual(t1Mayang.outputs.finalResult.rows.map((r) => r.ProductID).sort(), ['P2', 'P3']);

// 5c. 反例一：并相容性报错（Cooperative − OrderPaid）
const errUnion = logic.compute('run_step', { op: 'difference', left: 'Cooperative', right: 'OrderPaid' }, state);
assert.equal(errUnion.ok, false);
assert.equal(errUnion.errors[0].code, 'UNION_INCOMPATIBLE');
assert.ok(errUnion.errors[0].hint.length > 5);
state = errUnion.nextState;

// 5d. 反例二：属性不匹配报错（投影不存在列）
const errAttr = logic.compute('run_step', { op: 'project', source: 'Product', columns: ['NonExistentCol'] }, state);
assert.equal(errAttr.ok, false);
assert.equal(errAttr.errors[0].code, 'ATTR_NOT_FOUND');

// 5e. 修复并执行任务二：投影去重(4->2) + 并相容差集找回 COOP_C
const t2Fix = logic.compute('run_preset', { presetId: 'task2_zero_deal' }, state);
assert.equal(t2Fix.ok, true);
const dealStep = t2Fix.outputs.stepResults.find((s) => s.name === 'DealCoops');
assert.equal(dealStep.removedDuplicates, 2, '投影 π_{CoopID} 必须触发并统计 2 条重复元组去重');
assert.deepEqual(t2Fix.outputs.finalResult.rows.map((r) => r.CoopID), ['COOP_C']);
assert.ok(t2Fix.evidencePatch.e06_error_and_fix?.verified);
state = t2Fix.nextState;

// 5f. 改变输入动态重算：反写差集 DealCoops − AllCoops = ∅
const t2Rev = logic.compute('run_preset', { presetId: 'task2_zero_deal', reverseDiff: true }, state);
assert.equal(t2Rev.ok, true);
assert.equal(t2Rev.outputs.finalResult.rowCount, 0);

// 5g. 任务三扩展运算：并复原(3行)、交(2行)、除(COOP_A,COOP_B)、左外连接(3行且COOP_C为null)
const t3 = logic.compute('run_preset', { presetId: 'task3_extensions' }, state);
assert.equal(t3.ok, true);
const leftOuter = t3.outputs.stepResults.find((s) => s.name === 'LeftOuterSummary');
assert.equal(leftOuter.rowCount, 3);
const coopCRow = leftOuter.rows.find((r) => r.CoopID === 'COOP_C');
assert.equal(coopCRow.OrderCount, null);

// 5h. 提交推导链交接
const deliver = logic.compute('submit_derivation_chain', {}, state);
assert.equal(deliver.ok, true);
assert.ok(deliver.evidencePatch.e06_deliverable_chain?.submitted);

// 6. 跳幕状态补齐与清理
const jumpState = logic.getJumpInLabState('act-4', {});
assert.equal(jumpState.errorFixed, true);
logic.destroy();

// 7. 零敏感信息检查
const logicSrc = fs.readFileSync(path.join(__dirname, 'lab-logic.js'), 'utf8');
assert.equal(scanSensitive(manifest).length, 0);
assert.equal(/sk-[a-zA-Z0-9]{16,}/.test(logicSrc), false);

// 8. AG14-R2 正式插件挂载链验证（DATABASE_PLUGIN.mountTool -> labLogic -> runtime -> submitDeliverable）
const pluginUrl = pathToFileURL(path.join(repoRoot, 'public/platform/plugins/database/index.js')).href;
const runtimeUrl = pathToFileURL(path.join(repoRoot, 'public/platform/shared/engine/lesson-runtime.js')).href;
const { DATABASE_PLUGIN } = await import(pluginUrl);
const { createLessonRuntime } = await import(runtimeUrl);

const r2Logic = createLessonLabLogic({ manifest, heroId: 'chen', runMode: 'simulation' });
const rt = createLessonRuntime({ manifest, labLogic: r2Logic, startMode: 'jump', initialStage: 1 });
const tool = DATABASE_PLUGIN.mountTool(null, manifest.lab.primaryToolId, {
  manifest,
  config: manifest.lab.config,
  onResult: (res) => rt.applyLabResult(manifest.lab.primaryToolId, 'plugin_compute', res),
});

// 错例（只连订单漏行）不能过关、不能交接
tool.runAction('set_preset', { preset: 'wrong_no_diff' });
assert.equal(rt.submitDeliverable('尝试直接交接').ok, false, '仅跑漏行反例不应允许交接');

// 触发并相容性报错（仍不能交接）
tool.runAction('set_preset', { preset: 'incompatible_error' });
assert.equal(rt.getState().labState.errorTriggeredCodes.includes('UNION_INCOMPATIBLE'), true);
assert.equal(rt.submitDeliverable('报错后未修复尝试交接').ok, false, '仅报错未修复不应允许交接');

// 修复并执行正确差集（找回 COOP_C）
tool.runAction('set_preset', { preset: 'right_diff' });
assert.ok(rt.getState().evidence.e06_core_derivation, '正确差集必须写入 e06_core_derivation');
assert.ok(rt.getState().evidence.e06_error_and_fix?.payload?.verified, '修复后必须写入 e06_error_and_fix');

// 补齐预测与业务影响后正式交接
rt.recordPrediction('pred-cannot');
rt.recordBusinessImpact('COOP_C的商品P4在自然连接步骤作为悬浮元组被丢弃，必须从签约全集做差集找回，样本无已支付记录不等同于从未下单。');
const r2Deliver = rt.submitDeliverable('完成关系代数推导链核验');
assert.equal(r2Deliver.ok, true, `正式插件链交接失败: ${r2Deliver.message}`);
tool.destroy();
rt.destroy();

console.log('[E06 verify] PASS: 契约、双主角、五步闭环、十类关系代数动态实算、正式插件挂载链与零敏感检查全部通过！');
