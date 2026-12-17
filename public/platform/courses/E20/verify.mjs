#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateLessonManifest } from '../../../../work/antigravity/ag14-swarm/contracts/validate-manifest.mjs';
import { mountTool } from '../../plugins/database/index.js';
import { createLessonLabLogic } from './lab-logic.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const manifestPath = path.join(__dirname, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

// 1. 契约完整校验 + 敏感信息扫描
const check = validateLessonManifest(manifest);
assert.equal(check.valid, true, `manifest 契约校验失败: ${check.errors.join('; ')}`);
assert.equal(manifest.meta.episodeId, 'E20');
assert.equal(manifest.meta.pacing.hardCountdown, false);
assert.equal(manifest.realSql.applicability, 'applicable_pending_live');

// 2. 双主角切换与占位符渲染检查
const heroIds = manifest.cast.heroes.map((h) => h.id);
assert.deepEqual(heroIds, ['chen', 'tang']);
const renderHero = (tpl, hero) => {
  const partner = manifest.cast.heroes.find((h) => h.id === hero.partnerId);
  return tpl
    .replaceAll('{{hero.name}}', hero.name)
    .replaceAll('{{hero.shortName}}', hero.shortName)
    .replaceAll('{{partner.name}}', partner.name)
    .replaceAll('{{partner.shortName}}', partner.shortName);
};
const mailBodyChen = renderHero(manifest.apps.mail.inbox[0].body, manifest.cast.heroes[0]);
const mailBodyTang = renderHero(manifest.apps.mail.inbox[0].body, manifest.cast.heroes[1]);
assert.ok(mailBodyChen.includes('陈一航') && mailBodyChen.includes('唐悦'));
assert.ok(mailBodyTang.includes('唐悦') && mailBodyTang.includes('陈一航'));
assert.notEqual(mailBodyChen, mailBodyTang);

// 3. 教师跳幕补齐检查
for (const act of manifest.acts) {
  assert.equal(act.jumpInPatch.allowAutoReplayInRealEnv, false);
}

// 4. lab-logic 动态计算：正例、反例、改输入重算、修复重试
const lab = createLessonLabLogic({ manifest, heroId: 'chen', runMode: 'sandbox' });
let state = lab.getInitialState();

// 4.1 整数除法反例 -> DECIMAL 修复 -> 改输入动态重算
const rIntBug = lab.compute('eval_ratio', { numerator: 60, denominator: 100, calcType: 'INT' }, state);
assert.equal(rIntBug.ok, false);
assert.equal(rIntBug.outputs.result, 0);
assert.equal(rIntBug.errors[0].code, 'E20_INT_DIV_TRUNCATION');

const rDecFix = lab.compute('eval_ratio', { numerator: 60, denominator: 100, calcType: 'DECIMAL', scale: 4 }, rIntBug.nextState);
assert.equal(rDecFix.ok, true);
assert.equal(rDecFix.outputs.result, 0.6);
assert.equal(rDecFix.outputs.formatted, '0.6000');
assert.ok(rDecFix.evidencePatch.e20_ratio_fixed);

// 改输入重算：75 / 200 必须得出 0.3750（证明非固定值）
const rDecAlt = lab.compute('eval_ratio', { numerator: 75, denominator: 200, calcType: 'DECIMAL', scale: 4 }, rDecFix.nextState);
assert.equal(rDecAlt.ok, true);
assert.equal(rDecAlt.outputs.result, 0.375);
assert.notEqual(rDecAlt.outputs.result, rDecFix.outputs.result);

// 4.2 10 元分 3 份尾差反例与修复 + 改输入重算（20 元分 3 份）
const rDrop = lab.compute('split_coupon', { totalAmount: 10, shares: 3, remainderPolicy: 'drop' }, rDecAlt.nextState);
assert.equal(rDrop.ok, false);
assert.equal(rDrop.outputs.naiveSum, 9.99);
assert.equal(rDrop.outputs.remainder, 0.01);
assert.equal(rDrop.errors[0].code, 'E20_PENNY_REMAINDER_DROPPED');

// QA-E20-002 回归：非法尾差策略必须严格拦截，不得置 couponSplitClosed=true
const rInvalidPolicy = lab.compute('split_coupon', { totalAmount: 10, shares: 3, remainderPolicy: 'invalid_steal' }, rDrop.nextState);
assert.equal(rInvalidPolicy.ok, false);
assert.equal(rInvalidPolicy.errors[0].code, 'E20_INVALID_REMAINDER_POLICY');
assert.equal(rInvalidPolicy.nextState.couponSplitClosed, false);

const rFirst = lab.compute('split_coupon', { totalAmount: 10, shares: 3, remainderPolicy: 'first' }, rInvalidPolicy.nextState);
assert.equal(rFirst.ok, true);
assert.deepEqual(rFirst.outputs.allocations, [3.34, 3.33, 3.33]);
assert.equal(rFirst.outputs.closedSum, 10);

const rFirst20 = lab.compute('split_coupon', { totalAmount: 20, shares: 3, remainderPolicy: 'last' }, rFirst.nextState);
assert.equal(rFirst20.ok, true);
assert.deepEqual(rFirst20.outputs.allocations, [6.66, 6.66, 6.68]);
assert.equal(rFirst20.outputs.closedSum, 20);

// 4.3 NULL 传播 + 运算优先级反例与修复
const rNullBug = lab.compute('eval_null_and_precedence', {
  orderAmount: 100,
  couponValue: null,
  useCoalesce: false,
  coopName: '桥头社',
  remarkValue: null,
  useParentheses: false,
}, rFirst20.nextState);
assert.equal(rNullBug.ok, false);
assert.equal(rNullBug.outputs.payableAmount, null);
assert.ok(rNullBug.errors.some((e) => e.code === 'E20_NULL_PROPAGATION'));
assert.ok(rNullBug.errors.some((e) => e.code === 'E20_PRECEDENCE_LEAK'));
assert.ok(rNullBug.outputs.leakedOrderIds.includes('O2001'));

const rNullFix = lab.compute('eval_null_and_precedence', {
  orderAmount: 100,
  couponValue: null,
  useCoalesce: true,
  coopName: '桥头社',
  remarkValue: null,
  useParentheses: true,
}, rNullBug.nextState);
assert.equal(rNullFix.ok, true);
assert.equal(rNullFix.outputs.payableAmount, 100);
assert.equal(rNullFix.outputs.leakedOrderIds.length, 0);
assert.ok(rNullFix.evidencePatch.e20_null_precedence_fixed);

// 4.4 SELECT 0 行残留旧值反例 -> SET 修复
const rSelectBug = lab.compute('eval_var_assignment', {
  prevAmount: 200,
  queryOrderId: 'O9999',
  assignMode: 'SELECT',
  resetBeforeQuery: false,
  textSample: '黔阳冰糖橙',
  charType: 'VARCHAR',
  charLen: 4,
}, rNullFix.nextState);
assert.equal(rSelectBug.ok, false);
assert.equal(rSelectBug.outputs.resultAmount, 200);
assert.ok(rSelectBug.errors.some((e) => e.code === 'E20_SELECT_STALE_VAR'));
assert.ok(rSelectBug.errors.some((e) => e.code === 'E20_VARCHAR_TRUNCATION'));

const rSetFix = lab.compute('eval_var_assignment', {
  prevAmount: 200,
  queryOrderId: 'O9999',
  assignMode: 'SET',
  textSample: '黔阳冰糖橙',
  charType: 'NVARCHAR',
  charLen: 10,
}, rSelectBug.nextState);
assert.equal(rSetFix.ok, true);
assert.equal(rSetFix.outputs.resultAmount, null);

// 5. 正式插件挂载链验证（db.tsql-lab -> evaluatePluginResult -> 证据闭环）
let lastPluginRes = null;
const toolInst = mountTool(null, 'db.tsql-lab', {
  episodeId: 'E20',
  config: manifest.lab.config,
  onResult: (r) => { lastPluginRes = r; },
});
assert.equal(toolInst.getState().tab, 'precision');
toolInst.runAction('eval_precision', { numA: 60, numB: 0, unitPrice: 19.9, qty: 3, discount: 0.85, bonus: null });
const pErr = lab.evaluatePluginResult('db.tsql-lab', 'eval_precision', lastPluginRes, state);
assert.equal(pErr.ok, false);
assert.equal(Object.keys(pErr.evidencePatch).length, 0);

toolInst.runAction('eval_precision', { numA: 60, numB: 100, unitPrice: 19.9, qty: 3, discount: 0.85, bonus: null });
// 仅跑 INT 反例或 useCoalesce:false 反例时不得提前写入修复证据
const pIntOnly = lab.evaluatePluginResult('db.tsql-lab', 'eval_precision', { ...lastPluginRes, result: { ...lastPluginRes.result, calcType: 'INT' } }, pErr.nextState);
assert.equal(pIntOnly.ok, false);
assert.equal(Object.keys(pIntOnly.evidencePatch).length, 0);

const pNullOnly = lab.evaluatePluginResult('db.tsql-lab', 'eval_precision', { ...lastPluginRes, result: { ...lastPluginRes.result, useCoalesce: false } }, pErr.nextState);
assert.equal(pNullOnly.ok, false);
assert.equal(Object.keys(pNullOnly.evidencePatch).length, 0);

const pOk = lab.evaluatePluginResult('db.tsql-lab', 'eval_precision', lastPluginRes, pErr.nextState);
assert.equal(pOk.ok, true);
assert.ok(pOk.evidencePatch.e20_ratio_fixed);
assert.ok(pOk.evidencePatch.e20_null_precedence_fixed);
toolInst.destroy();

// 兼容 runtime.recordBusinessImpact 传入 explanation 字段
const rImpact = lab.compute('submit_business_impact', { explanation: '60/100 属于技术截断须改 DECIMAL，10/3 尾差须报许岚确认归属。' }, pOk.nextState);
assert.equal(rImpact.ok, true);
assert.ok(rImpact.evidencePatch.e20_business_impact_done);

// 6. 跳幕状态补齐与 destroy 清理
const jumpState = lab.getJumpInLabState('act-4', state);
assert.equal(jumpState.ratioFixed, true);
assert.equal(jumpState.nullPrecedenceFixed, true);
lab.destroy();
const afterDestroy = lab.compute('eval_ratio', { numerator: 60, denominator: 100, calcType: 'DECIMAL' }, state);
assert.equal(afterDestroy.ok, false);
assert.equal(afterDestroy.errors[0].code, 'LAB_DESTROYED');

console.log(JSON.stringify({
  episodeId: 'E20',
  status: 'PASS',
  checks: [
    'manifest_contract_v1',
    'dual_hero_templates',
    'jump_in_no_auto_replay',
    'int_div_truncation_and_decimal_fix',
    'dynamic_recompute_verified',
    'penny_remainder_split_and_close',
    'null_propagation_and_precedence_fix',
    'select_stale_var_and_varchar_fix',
    'destroy_cleanup',
  ],
}, null, 2));
