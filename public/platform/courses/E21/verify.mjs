#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateLessonManifest } from '../../../../work/antigravity/ag14-swarm/contracts/validate-manifest.mjs';
import { mountTool } from '../../plugins/database/index.js';
import { createLessonLabLogic } from './lab-logic.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'manifest.json'), 'utf8'));

// 1. 契约完整校验
const check = validateLessonManifest(manifest);
assert.equal(check.valid, true, `manifest 契约校验失败: ${check.errors.join('; ')}`);
assert.equal(manifest.meta.episodeId, 'E21');
assert.equal(manifest.meta.pacing.hardCountdown, false);
assert.equal(manifest.realSql.applicability, 'applicable_pending_live');

// 2. 双主角占位符检查
assert.deepEqual(manifest.cast.heroes.map((h) => h.id), ['chen', 'tang']);
const tpl = manifest.apps.mail.inbox[1].body;
const chenText = tpl.replaceAll('{{hero.shortName}}', '一航').replaceAll('{{partner.shortName}}', '唐悦');
const tangText = tpl.replaceAll('{{hero.shortName}}', '唐悦').replaceAll('{{partner.shortName}}', '一航');
assert.notEqual(chenText, tangText);

// 3. 跳幕不自动执行实库写操作
for (const act of manifest.acts) {
  assert.equal(act.jumpInPatch.allowAutoReplayInRealEnv, false);
}

// 4. lab-logic 动态计算测试
const lab = createLessonLabLogic({ manifest, heroId: 'tang', runMode: 'sandbox' });
const initState = lab.getInitialState();

// 4.1 GO 跨批变量作用域反例 -> 合并批次修复 -> 改输入重算
const rGoBug = lab.compute('eval_batch_scope', { splitWithGo: true, paidAmount: 100, discountRate: 0.1 }, initState);
assert.equal(rGoBug.ok, false);
assert.equal(rGoBug.outputs.batchCount, 2);
assert.equal(rGoBug.errors[0].code, 'E21_GO_SCOPE_ERROR_137');

const rGoFix = lab.compute('eval_batch_scope', { splitWithGo: false, paidAmount: 100, discountRate: 0.1 }, rGoBug.nextState);
assert.equal(rGoFix.ok, true);
assert.equal(rGoFix.outputs.batchCount, 1);
assert.equal(rGoFix.outputs.netBase, 90);
assert.ok(rGoFix.evidencePatch.e21_batch_scope_fixed);

// 改输入重算：paidAmount=250, discountRate=0.2 -> NetBase=200
const rGoAlt = lab.compute('eval_batch_scope', { splitWithGo: false, paidAmount: 250, discountRate: 0.2 }, rGoFix.nextState);
assert.equal(rGoAlt.ok, true);
assert.equal(rGoAlt.outputs.netBase, 200);
assert.notEqual(rGoAlt.outputs.netBase, rGoFix.outputs.netBase);

// 4.2 IF 缺 BEGIN...END 与 CASE 100.00 等号边界反例 -> 修复
const fourCases = [
  { paidAmount: 100, refundAmount: 0 },
  { paidAmount: 100, refundAmount: 30 },
  { paidAmount: 100, refundAmount: 100 },
  { paidAmount: 100, refundAmount: 100.01 },
];
const rCfBug = lab.compute('eval_control_flow', { cases: fourCases, hasBeginEnd: false, hasEqualBranch: false }, rGoAlt.nextState);
assert.equal(rCfBug.ok, false);
assert.ok(rCfBug.errors.some((e) => e.code === 'E21_CASE_MISSING_EQUAL_BOUNDARY'));
assert.ok(rCfBug.errors.some((e) => e.code === 'E21_IF_MISSING_BEGIN_END'));

const rCfFix = lab.compute('eval_control_flow', { cases: fourCases, hasBeginEnd: true, hasEqualBranch: true, guardNull: true }, rCfBug.nextState);
assert.equal(rCfFix.ok, true);
assert.equal(rCfFix.outputs.passedCount, 4);
assert.equal(rCfFix.outputs.results[1].actualAlertRows, 0);
assert.equal(rCfFix.outputs.results[2].actualBranch, '整单退款');
assert.ok(rCfFix.evidencePatch.e21_control_flow_fixed);

// 4.3 WHILE 死循环护栏反例 -> 步进修复 -> 改数组重算
const rWhileBug = lab.compute('eval_while_loop', { items: [20, 30, 50], hasStepIncrement: false, maxGuard: 20 }, rCfFix.nextState);
assert.equal(rWhileBug.ok, false);
assert.equal(rWhileBug.outputs.guardTriggered, true);
assert.equal(rWhileBug.errors[0].code, 'E21_WHILE_INFINITE_LOOP');

const rWhileFix = lab.compute('eval_while_loop', { items: [20, 30, 50], hasStepIncrement: true }, rWhileBug.nextState);
assert.equal(rWhileFix.ok, true);
assert.equal(rWhileFix.outputs.loopSum, 100);
assert.equal(rWhileFix.outputs.matchesSetQuery, true);

const rWhileAlt = lab.compute('eval_while_loop', { items: [15.5, 44.5, 60], hasStepIncrement: true }, rWhileFix.nextState);
assert.equal(rWhileAlt.ok, true);
assert.equal(rWhileAlt.outputs.loopSum, 120);

// 4.4 三类自定义函数动态实算（标量 / 内联表值保留 COOP_C / 多语句表值）
const rScalar = lab.compute('eval_udf', { udfType: 'scalar', paidAmount: 100, refundAmount: 100 }, rWhileAlt.nextState);
assert.equal(rScalar.ok, true);
assert.equal(rScalar.outputs.returnValue, '整单退款');

const rInline = lab.compute('eval_udf', { udfType: 'inline_tvf', startDate: '2026-10-01', endDate: '2026-10-31' }, rScalar.nextState);
assert.equal(rInline.ok, true);
assert.equal(rInline.outputs.rowCount, 3);
const coopC = rInline.outputs.rows.find((r) => r.coopId === 'COOP_C');
assert.equal(coopC.validOrderCount, 0);
assert.equal(coopC.netSettlement, 0);

const rMulti = lab.compute('eval_udf', { udfType: 'multi_tvf', coopId: 'COOP_B' }, rInline.nextState);
assert.equal(rMulti.ok, true);
assert.equal(rMulti.outputs.rowCount, 1);

// 5. 正式插件挂载链验证（db.tsql-lab -> evaluatePluginResult -> 证据闭环）
let lastPluginRes = null;
const toolInst = mountTool(null, 'db.tsql-lab', {
  episodeId: 'E21',
  config: manifest.lab.config,
  onResult: (r) => { lastPluginRes = r; },
});
assert.equal(toolInst.getState().tab, 'batches');
toolInst.runAction('analyze_batches', { sqlText: 'DECLARE @Rate DECIMAL(4,2) = 0.10;\nGO\nSELECT 100 * @Rate AS Net;' });
const pErr = lab.evaluatePluginResult('db.tsql-lab', 'analyze_batches', lastPluginRes, initState);
assert.equal(pErr.ok, false);
assert.equal(Object.keys(pErr.evidencePatch).length, 0);

toolInst.runAction('analyze_batches', { sqlText: 'DECLARE @Rate DECIMAL(4,2) = 0.10;\nSELECT 100 * (1 - @Rate) AS Net;' });
const pOk = lab.evaluatePluginResult('db.tsql-lab', 'analyze_batches', lastPluginRes, pErr.nextState);
assert.equal(pOk.ok, true);
assert.ok(pOk.evidencePatch.e21_batch_scope_fixed);
toolInst.destroy();

// 兼容 runtime.recordBusinessImpact 传入 explanation 字段
const rImpact = lab.compute('submit_business_impact', { explanation: '漏写等号会让整单退款掉进 ELSE，漏 BEGIN...END 会误插告警日志。' }, pOk.nextState);
assert.equal(rImpact.ok, true);
assert.ok(rImpact.evidencePatch.e21_business_impact_done);

// 6. 跳幕与 destroy 清理
const jump = lab.getJumpInLabState('act-5', initState);
assert.equal(jump.batchScopeFixed, true);
assert.equal(jump.controlFlowFixed, true);
lab.destroy();
const dead = lab.compute('eval_batch_scope', { splitWithGo: false }, initState);
assert.equal(dead.ok, false);
assert.equal(dead.errors[0].code, 'LAB_DESTROYED');

console.log(JSON.stringify({
  episodeId: 'E21',
  status: 'PASS',
  checks: [
    'manifest_contract_v1',
    'dual_hero_templates',
    'jump_in_no_auto_replay',
    'go_batch_scope_msg137_and_fix',
    'dynamic_recompute_verified',
    'if_begin_end_and_case_equal_boundary_fix',
    'while_infinite_loop_guard_and_set_compare',
    'three_udf_types_verified',
    'destroy_cleanup',
  ],
}, null, 2));
