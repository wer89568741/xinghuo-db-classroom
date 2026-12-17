import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateLessonManifest } from '../../../../work/antigravity/ag14-swarm/contracts/validate-manifest.mjs';
import { DATABASE_PLUGIN } from '../../plugins/database/index.js';
import { createLessonRuntime } from '../../shared/engine/lesson-runtime.js';
import { createLessonLabLogic } from './lab-logic.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'manifest.json'), 'utf8'));

// 1. 契约校验
const validation = validateLessonManifest(manifest);
assert.equal(validation.valid, true, `E03 manifest 校验失败: ${validation.errors.join('; ')}`);
assert.equal(manifest.meta.episodeId, 'E03');
assert.equal(manifest.meta.pacing.hardCountdown, false);
assert.equal(manifest.realSql.applicability, 'not_applicable');

// 2. 双主角与占位符校验
assert.deepEqual(manifest.cast.heroes.map((h) => h.id).sort(), ['chen', 'tang']);
const rawText = JSON.stringify(manifest.acts) + JSON.stringify(manifest.apps);
assert.ok(rawText.includes('{{hero.name}}') || rawText.includes('{{hero.shortName}}'));
assert.ok(rawText.includes('{{partner.name}}'));

// 3. 跳幕铁律校验
for (const act of manifest.acts) {
  assert.equal(act.jumpInPatch.allowAutoReplayInRealEnv, false);
}

// 4. 动态计算：联系基数错误触发真实样例冲突 → 修正后通过
const logic = createLessonLabLogic({ manifest, heroId: 'tang', runMode: 'sandbox-compute' });
let state = logic.getInitialState();

// 反例 0：非法基数枚举（如 '99:99'）必须被拦截（QA-E03-001）
const invalidCard = logic.compute('set_cardinality', { relationId: 'rel_cust_order', cardinality: '99:99' }, state);
assert.equal(invalidCard.ok, false);
assert.equal(invalidCard.errors[0].code, 'E03_INVALID_CARDINALITY');
assert.equal(invalidCard.nextState.cardinalities.rel_cust_order, '1:N', '非法基数不得污染原状态');

// 反例 1：把 Customer—Orders 错设为 1:1，必须被 C1（O0301/O0304）样例实时撞出冲突
const badCard1 = logic.compute('set_cardinality', { relationId: 'rel_cust_order', cardinality: '1:1' }, state);
assert.equal(badCard1.ok, false);
assert.equal(badCard1.errors[0].code, 'E03_CARDINALITY_CONFLICT_1_TO_1');
assert.ok(badCard1.outputs.cardinalityEval.conflicts[0].violatingRows.includes('O0301'));
assert.ok(badCard1.outputs.cardinalityEval.conflicts[0].violatingRows.includes('O0304'));

// 反例 2：把 Orders—Product 错设为 1:N，必须触发 M:N 冲突
const badCard2 = logic.compute('set_cardinality', { relationId: 'rel_order_prod', cardinality: '1:N' }, badCard1.nextState);
assert.equal(badCard2.ok, false);
assert.ok(badCard2.errors.some((e) => e.code === 'E03_CARDINALITY_CONFLICT_MN_REQUIRED'));

// 修复：改回 1:N 与 M:N 后通过校验并产出 e03_error_fix 证据
const fix1 = logic.compute('set_cardinality', { relationId: 'rel_order_prod', cardinality: 'M:N' }, badCard2.nextState);
const fix2 = logic.compute('set_cardinality', { relationId: 'rel_cust_order', cardinality: '1:N' }, fix1.nextState);
assert.equal(fix2.ok, true);
assert.ok(fix2.evidencePatch.e03_error_fix, '修正后必须产出 e03_error_fix 证据');
state = fix2.nextState;

// 5. 改变输入重算断言：涨价模拟器随目录价变化动态重算
const badPrice59 = logic.compute('simulate_price_change', { newCatalogPriceYuan: 59, keepDealPriceInOrderItem: false }, state);
assert.equal(badPrice59.ok, false);
assert.equal(badPrice59.errors[0].code, 'E03_HISTORICAL_PRICE_DISTORTED');
assert.equal(badPrice59.outputs.priceSim.historicalTotal, 440);
assert.equal(badPrice59.outputs.priceSim.reportedTotal, 472);
assert.equal(badPrice59.outputs.priceSim.overchargeDelta, 32);

const badPrice65 = logic.compute('simulate_price_change', { newCatalogPriceYuan: 65, keepDealPriceInOrderItem: false }, state);
assert.equal(badPrice65.ok, false);
assert.equal(badPrice65.outputs.priceSim.reportedTotal, 520, '目录价改为 65 时应实时重算为 8*65=520');
assert.equal(badPrice65.outputs.priceSim.overchargeDelta, 80, '偏差应实时重算为 +80');

// 6. 三类完整性守门员实测（K022 / K023 / K024）
const ig1 = logic.compute('test_integrity_record', { table: 'Customer', record: { CustomerID: null, CustomerName: '王老师' } }, state);
assert.equal(ig1.ok, false);
assert.equal(ig1.errors[0].code, 'E03_ENTITY_INTEGRITY_NULL_PK');

const ig2 = logic.compute('test_integrity_record', { table: 'Orders', record: { OrderID: 'O0301', CustomerID: 'C2' } }, ig1.nextState);
assert.equal(ig2.ok, false);
assert.equal(ig2.errors[0].code, 'E03_ENTITY_INTEGRITY_DUP_PK');

const ig3 = logic.compute('test_integrity_record', { table: 'Orders', record: { OrderID: 'O0303', CustomerID: 'C999' } }, ig2.nextState);
assert.equal(ig3.ok, false);
assert.equal(ig3.errors[0].code, 'E03_REFERENTIAL_INTEGRITY_ORPHAN_FK');

const ig4 = logic.compute('test_integrity_record', { table: 'OrderItem', record: { OrderID: 'O0301', ProductID: 'P1', Quantity: -2, DealUnitPriceYuan: 55 } }, ig3.nextState);
assert.equal(ig4.ok, false);
assert.equal(ig4.errors[0].code, 'E03_USER_DEFINED_INTEGRITY_QTY');

// 合法记录写入应成功并改变表行数
const igValid = logic.compute('test_integrity_record', { table: 'Customer', record: { CustomerID: 'C3', CustomerName: '林老师', Address: '橘子洲街道9号' } }, ig4.nextState);
assert.equal(igValid.ok, true);
assert.equal(igValid.outputs.rowCount, 3);

// 7. 完整模型联合验收
const fullOk = logic.compute('validate_full_model', manifest.fiveStepLoop.coreAction.sampleValidInput, igValid.nextState);
assert.equal(fullOk.ok, true);
assert.ok(fullOk.evidencePatch.e03_core_action);
assert.equal(logic.validateEvidence('e03_core_action', fullOk.nextState, fullOk.evidencePatch).passed, true);

logic.destroy();

// 8. R2 正式插件挂载链闭环测试（mountTool -> runtime -> labLogic -> submitDeliverable）
const rtLogic = createLessonLabLogic({ manifest, heroId: 'chen', runMode: 'simulation' });
const runtime = createLessonRuntime({ manifest, labLogic: rtLogic, mode: 'official', runMode: 'simulation', initialHeroId: 'chen' });
const tool = DATABASE_PLUGIN.mountTool(null, manifest.lab.primaryToolId, {
  manifest,
  episodeId: 'E03',
  heroId: 'chen',
  runtime,
  config: manifest.lab.config,
  labLogic: rtLogic,
  onResult: (res) => runtime.applyLabResult(manifest.lab.primaryToolId, 'plugin_compute', res),
});
assert.equal(runtime.submitDeliverable('未操作交接').ok, false);
runtime.recordPrediction(manifest.fiveStepLoop.prediction.choices[0].id);
await tool.runAction('set_mn_bridge', { useBridge: false });
const badInsert = await tool.runAction('insert_sample_item', { orderId: 'O101', productId: 'P3', qty: 2, dealPrice: 28 });
assert.equal(badInsert.ok, false);
runtime.recordBusinessImpact('顾客与订单为 1:N，订单与商品为 M:N 必须拆出 OrderItem 并冻结成交单价，避免涨价篡改 440 元历史账目。');
assert.equal(runtime.submitDeliverable('错例未修交接').ok, false);
await tool.runAction('set_mn_bridge', { useBridge: true });
await tool.runAction('set_deal_price_location', { location: 'OrderItem' });
const goodInsert = await tool.runAction('insert_sample_item', { orderId: 'O101', productId: 'P3', qty: 2, dealPrice: 28 });
assert.equal(goodInsert.ok, true);
const finalSubmit = runtime.submitDeliverable('已修复 M:N 拆出 OrderItem 并通过一单多品与成交价冻结检验。');
assert.equal(finalSubmit.ok, true, `正式链交接失败: ${finalSubmit.message}`);
tool.destroy();
runtime.destroy();

console.log('[PASS] E03 verify.mjs 全部契约、真实样例规则重算与正式插件挂载链断言通过！');
