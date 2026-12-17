import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateLessonManifest } from '../../../../work/antigravity/ag14-swarm/contracts/validate-manifest.mjs';
import { DATABASE_PLUGIN } from '../../plugins/database/index.js';
import { createLessonRuntime } from '../../shared/engine/lesson-runtime.js';
import { createLessonLabLogic } from './lab-logic.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const manifestPath = path.join(__dirname, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

// 1. 契约与元数据校验
const validation = validateLessonManifest(manifest);
assert.equal(validation.valid, true, `E02 manifest 校验失败: ${validation.errors.join('; ')}`);
assert.equal(manifest.meta.episodeId, 'E02');
assert.equal(manifest.meta.pacing.hardCountdown, false);
assert.equal(manifest.realSql.applicability, 'not_applicable');

// 2. 双主角切换与占位符检查
const heroIds = manifest.cast.heroes.map((h) => h.id);
assert.deepEqual(heroIds.sort(), ['chen', 'tang']);
const rawText = JSON.stringify(manifest.acts) + JSON.stringify(manifest.apps);
assert.ok(rawText.includes('{{hero.name}}') || rawText.includes('{{hero.shortName}}'), '缺少 {{hero}} 占位符');
assert.ok(rawText.includes('{{partner.name}}'), '缺少 {{partner.name}} 占位符');

// 3. 跳幕铁律检查
for (const act of manifest.acts) {
  assert.equal(act.jumpInPatch.allowAutoReplayInRealEnv, false);
}

// 4. 动态计算与正反例测试
const logic = createLessonLabLogic({ manifest, heroId: 'chen', runMode: 'sandbox-compute' });
let state = logic.getInitialState();

// 初始状态应准确识别 5 处冲突、波及 R01/R02、总额 394 vs 150（差额 244）
assert.equal(state.analysis.conflictCount, 5, `预期初始 5 处冲突，实际 ${state.analysis.conflictCount}`);
assert.deepEqual(state.analysis.affectedOrders.sort(), ['R01', 'R02']);
assert.equal(state.analysis.totals.v1TotalYuan, 394);
assert.equal(state.analysis.totals.v3TotalYuan, 150);
assert.equal(state.analysis.totals.dropTotalYuan, 244);
assert.equal(state.analysis.totals.breakdown.closedCheck, true);

// 反例 1：盲选 v3 必须失败并返回预期错误码
const errBlind = logic.compute('apply_version_blindly', { versionId: 'v3' }, state);
assert.equal(errBlind.ok, false);
assert.equal(errBlind.errors[0].code, 'E02_BLIND_OVERWRITE_LOSS');
state = errBlind.nextState;

// 反例 1.5：edit_cell 非法数值（"abc" 与负数）必须被拦截且不产生 NaN（QA-E02-003）
const badNum1 = logic.compute('edit_cell', { versionId: 'v3', orderId: 'R01', field: 'qty', value: 'abc' }, state);
assert.equal(badNum1.ok, false);
assert.equal(badNum1.errors[0].code, 'E02_INVALID_NUMERIC_VALUE');
assert.equal(Number.isNaN(badNum1.nextState.analysis.totals.v3TotalYuan), false);

const badNum2 = logic.compute('edit_cell', { versionId: 'v3', orderId: 'R01', field: 'unitPrice', value: -10 }, state);
assert.equal(badNum2.ok, false);
assert.equal(badNum2.errors[0].code, 'E02_INVALID_NUMERIC_VALUE');

// 改变输入重算断言：动态修改 v3.R01.unitPrice 为 58，冲突数与总额必须实时重算变化
const editRes1 = logic.compute('edit_cell', { versionId: 'v3', orderId: 'R01', field: 'unitPrice', value: 58 }, state);
assert.equal(editRes1.ok, true);
assert.equal(editRes1.outputs.conflictCount, 4, '改回单价后冲突数应从 5 实时降至 4');
assert.equal(editRes1.outputs.totals.v3TotalYuan, 174, '3*58 应实时重算为 174');
assert.equal(editRes1.outputs.totals.dropTotalYuan, 220, '394-174 应实时重算为 220');

// 再修改 v2.R01.coopPhone 与 R02 一致，冗余冲突应实时消除
const editRes2 = logic.compute('edit_cell', { versionId: 'v2', orderId: 'R01', field: 'coopPhone', value: '模拟专线-0999' }, editRes1.nextState);
assert.equal(editRes2.ok, true);
assert.equal(editRes2.outputs.conflictCount, 3, '同步合作社电话后冲突数应实时降至 3');

// 切换集中 DBMS 模式，测试仓库越权改价与硬删订单被实时拦截
const swRes = logic.compute('switch_mode', { mode: 'centralized_dbms' }, state);
assert.equal(swRes.ok, true);
state = swRes.nextState;

const blockPrice = logic.compute('edit_cell', { versionId: 'v3', orderId: 'R01', field: 'unitPrice', value: 45, actorRole: 'warehouse' }, state);
assert.equal(blockPrice.ok, false);
assert.equal(blockPrice.errors[0].code, 'E02_PERMISSION_DENIED_PRICE');

const blockDelete = logic.compute('delete_row', { versionId: 'v3', orderId: 'R02', actorRole: 'warehouse' }, blockPrice.nextState);
assert.equal(blockDelete.ok, false);
assert.equal(blockDelete.errors[0].code, 'E02_PERMISSION_DENIED_DELETE');

// 反例 2：错误权限配置（仓库改价 / 实习生高危写权限 / 老周越权改实发数）与越权替业务拍板均须被拒绝（QA-E02-002）
const badPerm = logic.compute('reconcile_and_configure', {
  mode: 'centralized_dbms',
  trustedSelections: { 'R01.address': 'v2', 'R01.unitPrice': 'v1', 'R01.qty': 'v3', 'R01.coopPhone': 'v2', 'R02.row': 'restore_from_v1' },
  rolePermissions: {
    zhou: ['address', 'coopPhone', 'qty'],
    warehouse: ['qty', 'status', 'unitPrice'],
    lu: ['schema_ddl', 'role_grants', 'backup_restore'],
    xu: ['read_audit'],
    intern: ['read_sandbox', 'unitPrice'],
  },
}, blockDelete.nextState);
assert.equal(badPerm.ok, false);
assert.ok(badPerm.errors.some((e) => e.code === 'E02_OVERPRIVILEGED_WAREHOUSE'));
assert.ok(badPerm.errors.some((e) => e.code === 'E02_OVERPRIVILEGED_ZHOU'));
assert.ok(badPerm.errors.some((e) => e.code === 'E02_OVERPRIVILEGED_INTERN'));
assert.ok(badPerm.errors.some((e) => e.code === 'E02_UNAUTHORIZED_BUSINESS_DECISION'));

// 正例修复：完整可信源合并 + 最小权限配置通过
const goodRes = logic.compute('reconcile_and_configure', manifest.fiveStepLoop.coreAction.sampleValidInput, blockDelete.nextState);
assert.equal(goodRes.ok, true);
assert.ok(goodRes.evidencePatch.e02_core_action, '必须产出 e02_core_action 证据');
assert.equal(goodRes.evidencePatch.e02_core_action.remainingTechnicalConflicts, 0);
assert.equal(logic.validateEvidence('e02_core_action', goodRes.nextState, goodRes.evidencePatch).passed, true);

// 跳幕与销毁检查
const jumpState = logic.getJumpInLabState('act-3', logic.getInitialState());
assert.equal(jumpState.managementMode, 'centralized_dbms');
logic.destroy();

// 5. E02-LOGIC-01：未先复现错误时直接 reconcile_and_configure 不得误发 e02_error_fix
const freshLogic = createLessonLabLogic({ manifest, heroId: 'chen', runMode: 'sandbox-compute' });
const skipErrRes = freshLogic.compute('reconcile_and_configure', manifest.fiveStepLoop.coreAction.sampleValidInput);
assert.equal(skipErrRes.ok, true);
assert.equal(Boolean(skipErrRes.evidencePatch.e02_error_fix), false, '未复现错误时不得误授予 e02_error_fix');
freshLogic.destroy();

// 6. R2 正式插件挂载链闭环测试（mountTool -> runtime -> labLogic -> submitDeliverable）
const rtLogic = createLessonLabLogic({ manifest, heroId: 'chen', runMode: 'simulation' });
const runtime = createLessonRuntime({ manifest, labLogic: rtLogic, mode: 'official', runMode: 'simulation', initialHeroId: 'chen' });
const tool = DATABASE_PLUGIN.mountTool(null, manifest.lab.primaryToolId, {
  manifest,
  episodeId: 'E02',
  heroId: 'chen',
  runtime,
  config: manifest.lab.config,
  labLogic: rtLogic,
  onResult: (res) => runtime.applyLabResult(manifest.lab.primaryToolId, 'plugin_compute', res),
});
assert.equal(runtime.submitDeliverable('未操作交接').ok, false);
runtime.recordPrediction(manifest.fiveStepLoop.prediction.choices[0].id);
await tool.runAction('set_mode', { mode: 'file_chaos' });
await tool.runAction('test_role_action', { role: 'warehouse', op: 'update_price' });
runtime.recordBusinessImpact('文件共享模式无并发锁和列级权限，v3 覆盖 v2 导致地址丢失、越权改价、R02 漏单，账面减少 244 元。');
assert.equal(runtime.submitDeliverable('错例未修交接').ok, false);
await tool.runAction('set_mode', { mode: 'central_dbms' });
await tool.runAction('test_role_action', { role: 'warehouse', op: 'update_price' });
const stNow = tool.getState();
for (const refRow of stNow.sources[0].rows) {
  await tool.runAction('edit_cell', { sourceId: stNow.sources[1].id, orderId: refRow.orderId, field: 'qty', value: refRow.qty });
  await tool.runAction('edit_cell', { sourceId: stNow.sources[1].id, orderId: refRow.orderId, field: 'unitPrice', value: refRow.unitPrice });
  await tool.runAction('edit_cell', { sourceId: stNow.sources[1].id, orderId: refRow.orderId, field: 'status', value: refRow.status });
}
const finalSubmit = runtime.submitDeliverable('已完成集中 DBMS 权限拦截与多版本可信源核对，保留 4 项待业务确认项。');
assert.equal(finalSubmit.ok, true, `正式链交接失败: ${finalSubmit.message}`);
tool.destroy();
runtime.destroy();

console.log('[PASS] E02 verify.mjs 全部契约、动态重算与正式插件挂载链断言通过！');
