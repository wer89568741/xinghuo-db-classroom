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
assert.equal(manifest.meta.episodeId, 'E22');
assert.equal(manifest.meta.pacing.hardCountdown, false);
assert.equal(manifest.realSql.applicability, 'applicable_pending_live');

// 2. 双主角占位符检查
assert.deepEqual(manifest.cast.heroes.map((h) => h.id), ['chen', 'tang']);
const mailTpl = manifest.apps.mail.inbox[0].body;
const chenMail = mailTpl.replaceAll('{{hero.name}}', '陈一航').replaceAll('{{partner.name}}', '唐悦');
const tangMail = mailTpl.replaceAll('{{hero.name}}', '唐悦').replaceAll('{{partner.name}}', '陈一航');
assert.notEqual(chenMail, tangMail);

// 3. 跳幕不自动执行实库写操作
for (const act of manifest.acts) {
  assert.equal(act.jumpInPatch.allowAutoReplayInRealEnv, false);
}

// 4. lab-logic 动态计算测试
const lab = createLessonLabLogic({ manifest, heroId: 'chen', runMode: 'sandbox' });
const initState = lab.getInitialState();

const o2201Items = [
  { productId: 'P1', qty: 2, unitPrice: 59 },
  { productId: 'P2', qty: 3, unitPrice: 39 },
];

// 4.1 双扣缺陷反例（40/60 -> 36/54）
const rDouble = lab.compute('exec_place_order', {
  orderId: 'O2201',
  items: o2201Items,
  triggerMode: 'double_deduct',
}, initState);
assert.equal(rDouble.ok, false);
assert.deepEqual(rDouble.outputs.finalStock, { P1: 36, P2: 54 });
assert.equal(rDouble.errors[0].code, 'E22_DOUBLE_STOCK_DEDUCTION');

// 4.2 标量触发器多行漏行反例（38/60 漏 COOP_B）
const rScalar = lab.compute('exec_place_order', {
  orderId: 'O2201',
  items: o2201Items,
  triggerMode: 'scalar_first',
}, initState);
assert.equal(rScalar.ok, false);
assert.deepEqual(rScalar.outputs.finalStock, { P1: 38, P2: 60 });
assert.equal(rScalar.outputs.settlementTotal, 118);
assert.equal(rScalar.errors[0].code, 'E22_SCALAR_TRIGGER_ROW_LOSS');

// 4.3 EXEC 漏写 OUTPUT 关键字反例
const rNoOutput = lab.compute('exec_place_order', {
  orderId: 'O2201',
  items: o2201Items,
  callerIncludesOutputKeyword: false,
  triggerMode: 'set_audit_only',
}, initState);
assert.equal(rNoOutput.ok, false);
assert.equal(rNoOutput.outputs.outputParams.resultCode, null);
assert.equal(rNoOutput.errors[0].code, 'E22_MISSING_OUTPUT_KEYWORD');

// 4.4 业务校验拦截（非法单价 / 首行缺货）
const rBadPrice = lab.compute('exec_place_order', {
  orderId: 'O2209',
  items: [{ productId: 'P1', qty: 2, unitPrice: -10 }],
  triggerMode: 'set_audit_only',
}, initState);
assert.equal(rBadPrice.ok, false);
assert.equal(rBadPrice.errors[0].code, 'E22_INVALID_ORDER_PARAM');
assert.deepEqual(rBadPrice.outputs.finalStock, { P1: 40, P2: 60 });

// 4.5 正常 O2201 唯一扣减 + 集合触发器三方对账闭合 + 改输入动态重算
const rOk = lab.compute('exec_place_order', {
  orderId: 'O2201',
  items: o2201Items,
  callerIncludesOutputKeyword: true,
  useTryCatchTransaction: true,
  triggerMode: 'set_audit_only',
}, initState);
assert.equal(rOk.ok, true);
assert.deepEqual(rOk.outputs.finalStock, { P1: 38, P2: 57 });
assert.deepEqual(rOk.outputs.settlementByCoop, { COOP_A: 118, COOP_B: 117 });
assert.equal(rOk.outputs.orderTotal, 235);
assert.equal(rOk.outputs.outputParams.resultCode, 0);
assert.ok(rOk.evidencePatch.e22_proc_and_multirow_ok);

// 改输入重算：P1×5、P2×4 -> 库存 35/56，金额 295+156=451
const rOkAlt = lab.compute('exec_place_order', {
  orderId: 'O2205',
  items: [
    { productId: 'P1', qty: 5, unitPrice: 59 },
    { productId: 'P2', qty: 4, unitPrice: 39 },
  ],
  callerIncludesOutputKeyword: true,
  useTryCatchTransaction: true,
  triggerMode: 'set_audit_only',
}, initState);
assert.equal(rOkAlt.ok, true);
assert.deepEqual(rOkAlt.outputs.finalStock, { P1: 35, P2: 56 });
assert.equal(rOkAlt.outputs.orderTotal, 451);
assert.notEqual(rOkAlt.outputs.orderTotal, rOk.outputs.orderTotal);

// 4.6 多行中途异常：无事务部分写入不一致 -> 加 TRY/CATCH 事务原子回滚修复
const midFailItems = [
  { productId: 'P1', qty: 2, unitPrice: 59 },
  { productId: 'P2', qty: 999, unitPrice: 39 }, // 第 2 行缺货触发中途失败
];
const rPartialBug = lab.compute('exec_place_order', {
  orderId: 'O2202',
  items: midFailItems,
  useTryCatchTransaction: false,
  triggerMode: 'set_audit_only',
}, initState);
assert.equal(rPartialBug.ok, false);
assert.equal(rPartialBug.errors[0].code, 'E22_PARTIAL_WRITE_INCONSISTENCY');
assert.deepEqual(rPartialBug.outputs.finalStock, { P1: 38, P2: 60 }); // P1 被误扣留脏账

const rTxRollback = lab.compute('exec_place_order', {
  orderId: 'O2202',
  items: midFailItems,
  useTryCatchTransaction: true,
  triggerMode: 'set_audit_only',
}, rPartialBug.nextState);
assert.equal(rTxRollback.ok, true);
assert.equal(rTxRollback.outputs.atomicConsistent, true);
assert.deepEqual(rTxRollback.outputs.finalStock, { P1: 40, P2: 60 }); // 原子回滚复原
assert.ok(rTxRollback.evidencePatch.e22_tx_atomic_rollback_verified);

// 4.7 DDL 触发器拦截 DROP TABLE + ON DATABASE 卸载检查
const rDdlBlock = lab.compute('eval_ddl_guard', {
  ddlGuardEnabled: true,
  attemptedDdl: 'DROP TABLE dbo.OrderItem',
}, rTxRollback.nextState);
assert.equal(rDdlBlock.ok, true);
assert.equal(rDdlBlock.outputs.blocked, true);

const rDdlDropNoScope = lab.compute('eval_ddl_guard', {
  isCleanup: true,
  hasOnDatabase: false,
}, rDdlBlock.nextState);
assert.equal(rDdlDropNoScope.ok, false);
assert.equal(rDdlDropNoScope.errors[0].code, 'E22_DDL_DROP_MISSING_SCOPE');

const rDdlDropOk = lab.compute('eval_ddl_guard', {
  isCleanup: true,
  hasOnDatabase: true,
}, rDdlDropNoScope.nextState);
assert.equal(rDdlDropOk.ok, true);

// 4.8 R22 彩排前瞻拦截（不捏造线上受害者）
const rR22 = lab.compute('submit_business_impact', {
  proactiveCatchOneBox: true,
  summary: '100箱双窗通过不能证明1箱并发安全，已在彩排清单登记1箱并发拦截项交E23彩排验证。',
}, rDdlDropOk.nextState);
assert.equal(rR22.ok, true);
assert.equal(rR22.outputs.e23RouteHint, 'E23_PROACTIVE_REHEARSAL');
assert.equal(rR22.nextState.e22EarlyConcurrencyFound, true);

// 5. 正式插件挂载链验证（db.tsql-lab -> evaluatePluginResult -> 证据闭环）
let lastPluginRes = null;
const toolInst = mountTool(null, 'db.tsql-lab', {
  episodeId: 'E22',
  config: manifest.lab.config,
  onResult: (r) => { lastPluginRes = r; },
});
assert.equal(toolInst.getState().tab, 'proc');
toolInst.runAction('run_proc', { mode: 'double_deduct_bug' });
const pErr = lab.evaluatePluginResult('db.tsql-lab', 'run_proc', lastPluginRes, initState);
assert.equal(pErr.ok, false);
assert.equal(Object.keys(pErr.evidencePatch).length, 0);

toolInst.runAction('run_proc', { mode: 'set_based_proc', initialStock: 10, batchRows: [{ orderId: 'O2201', qty: 2 }, { orderId: 'O2202', qty: 3 }] });
const pOk = lab.evaluatePluginResult('db.tsql-lab', 'run_proc', lastPluginRes, pErr.nextState);
assert.equal(pOk.ok, true);
assert.ok(pOk.evidencePatch.e22_proc_and_multirow_ok);

toolInst.runAction('run_proc', { mode: 'set_based_proc', initialStock: 10, batchRows: [{ orderId: 'O2201', qty: 2 }, { orderId: 'O2202', qty: -1 }] });
const pRollback = lab.evaluatePluginResult('db.tsql-lab', 'run_proc', lastPluginRes, pOk.nextState);
assert.equal(pRollback.ok, true);
assert.ok(pRollback.evidencePatch.e22_tx_atomic_rollback_verified);

// 兼容 INSUFFICIENT_STOCK + rolledBack: true 原子回滚校验
const pInsuffRollback = lab.evaluatePluginResult('db.tsql-lab', 'run_proc', {
  ok: false,
  mode: 'set_based_proc',
  initialStock: 10,
  stockAfter: 10,
  rolledBack: true,
  errors: [{ code: 'INSUFFICIENT_STOCK', message: '库存不足，事务已回滚' }],
}, pOk.nextState);
assert.equal(pInsuffRollback.ok, true);
assert.ok(pInsuffRollback.evidencePatch.e22_tx_atomic_rollback_verified);
toolInst.destroy();

// 兼容 runtime.recordBusinessImpact 传入 explanation 字段
const rImpact = lab.compute('submit_business_impact', { explanation: '无事务回滚会导致部分写入脏账，100 箱双窗不能担保 1 箱并发安全。' }, pInsuffRollback.nextState);
assert.equal(rImpact.ok, true);
assert.ok(rImpact.evidencePatch.e22_business_impact_done);

// 6. 跳幕与 destroy 清理
const jump = lab.getJumpInLabState('act-5', initState);
assert.equal(jump.procValidated, true);
assert.equal(jump.txRollbackVerified, true);
lab.destroy();
const dead = lab.compute('exec_place_order', { items: o2201Items }, initState);
assert.equal(dead.ok, false);
assert.equal(dead.errors[0].code, 'LAB_DESTROYED');

console.log(JSON.stringify({
  episodeId: 'E22',
  status: 'PASS',
  checks: [
    'manifest_contract_v1',
    'dual_hero_templates',
    'jump_in_no_auto_replay',
    'double_deduction_and_scalar_trigger_counterexamples',
    'output_keyword_and_validation_intercept',
    'o2201_set_reconciliation_and_dynamic_recompute',
    'mid_failure_partial_write_and_try_catch_rollback_fix',
    'ddl_guard_and_on_database_cleanup',
    'r22_proactive_rehearsal_route',
    'destroy_cleanup',
  ],
}, null, 2));
