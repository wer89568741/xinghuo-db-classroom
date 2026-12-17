#!/usr/bin/env node
/**
 * 第 24 课《陆工休假的一天》独立契约与动态重算自测脚本（LESSON_CONTRACT_V1 §7）
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..', '..', '..', '..');

const manifestPath = path.join(__dirname, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

// 1. 契约 v1 通用校验
const validatorPath = path.join(repoRoot, 'work', 'antigravity', 'ag14-swarm', 'contracts', 'validate-manifest.mjs');
const { validateLessonManifest } = await import(pathToFileURL(validatorPath).href);
const val = validateLessonManifest(manifest, { courseDir: __dirname });
assert.equal(val.valid, true, `manifest 契约校验失败：${val.errors.join('; ')}`);
assert.equal(manifest.contractVersion, 'ag14.lesson.v1');
assert.equal(manifest.meta.pacing.hardCountdown, false);
assert.equal(manifest.meta.knowledgePoints.length, 21, 'E24 必须覆盖全部 21 个 K 号（K144–K156, K163–K170）');
console.log('PASS [1/7] manifest schema & 21 K-points');

// 2. 真实 SQL 适用性与安全红线
assert.ok(['applicable_pending_live', 'applicable_verified_live'].includes(manifest.realSql.applicability));
assert.ok(manifest.realSql.rationale.length >= 20);
assert.ok(manifest.realSql.liveAdapterConfig.lessonPrefix && !/^XiangNong_Lab|^XN24_01$/i.test(manifest.realSql.liveAdapterConfig.lessonPrefix));
console.log('PASS [2/7] realSql applicability & protected-DB guard');

// 3. 双主角与陆工红线（仅结尾电话出现）
const chen = manifest.cast.heroes.find((h) => h.id === 'chen');
const tang = manifest.cast.heroes.find((h) => h.id === 'tang');
assert.ok(chen && tang && chen.partnerId === 'tang' && tang.partnerId === 'chen');
const lu = manifest.cast.npcs.find((n) => n.id === 'lu');
assert.ok(lu && lu.presentInOffice === false && lu.phoneOnly === true, 'E24 陆工必须声明 presentInOffice:false 且 phoneOnly:true');
console.log('PASS [3/7] dual-hero & Lu Gong phone-only redline');

// 4. 五步闭环与跳幕禁自动写实库
const loop = manifest.fiveStepLoop;
const keys = [
  loop.prediction?.evidenceKey,
  loop.coreAction?.evidenceKey,
  loop.reproducibleErrorAndFix?.evidenceKey,
  loop.businessImpact?.evidenceKey,
  loop.deliverable?.evidenceKey,
];
assert.equal(new Set(keys.filter(Boolean)).size, 5, '五步闭环必须具有 5 个唯一 evidenceKey');
assert.equal(manifest.acts.length, 9, 'E24 必须保留完整九幕');
for (const act of manifest.acts) {
  assert.equal(act.jumpInPatch.allowAutoReplayInRealEnv, false);
}
console.log('PASS [4/7] five-step loop & 9 acts jump-in guard');

// 5. lab-logic.js 正例 / 反例 / 改变输入重算 / 修复复测
const { createLessonLabLogic } = await import(pathToFileURL(path.join(__dirname, 'lab-logic.js')).href);
const logic = createLessonLabLogic({ manifest, heroId: 'chen', runMode: 'sandbox-compute' });
let st = logic.getInitialState();
assert.equal(st.luPresentInOffice, false);

// 5a. 反例：缺 NORECOVERY + STOPAT 晚于事故
const errRes = logic.compute('verify_backup_and_four_db', loop.reproducibleErrorAndFix.errorInput, st);
assert.equal(errRes.ok, false);
assert.ok(errRes.errors.some((e) => e.code === 'MISSING_NORECOVERY'));
st = errRes.nextState;

// 5b. 反例：简单恢复模式试图做日志备份
const simpleRes = logic.compute('verify_backup_and_four_db', {
  ...loop.coreAction.sampleValidInput,
  recoveryModel: 'SIMPLE',
}, st);
assert.equal(simpleRes.ok, false);
assert.ok(simpleRes.errors.some((e) => e.code === 'SIMPLE_RECOVERY_NO_LOG'));

// 5c. 反例：试图写入受保护五库 XiangNong_Lab
const protRes = logic.compute('verify_backup_and_four_db', {
  ...loop.coreAction.sampleValidInput,
  targetDb: 'XiangNong_Lab',
}, st);
assert.equal(protRes.ok, false);
assert.ok(protRes.errors.some((e) => e.code === 'PROTECTED_LEGACY_DB_READONLY'));

// 5d. 正例修复：完整链 + 精准 STOPAT
const fixRes = logic.compute('verify_backup_and_four_db', loop.reproducibleErrorAndFix.fixedInput, st);
assert.equal(fixRes.ok, true);
assert.equal(fixRes.outputs.fourDb.liOrderAmount, 206);
assert.equal(fixRes.outputs.fourDb.wangOrderAmount, 185);
assert.equal(fixRes.outputs.fourDb.databases[3].orders, 5);
assert.equal(fixRes.outputs.fourDb.databases[3].prices[0], 59);
assert.ok(fixRes.evidencePatch.e24_four_db_compare?.verified);
assert.ok(fixRes.evidencePatch.e24_error_fix?.fixed);
st = fixRes.nextState;

// 5e. 改变输入重算断言：改变商品单价 + 改变 STOPAT 早于王五下单
const dynamicPriceRes = logic.compute('verify_backup_and_four_db', {
  ...loop.coreAction.sampleValidInput,
  prices: [70, 45, 90, 80],
}, st);
assert.equal(dynamicPriceRes.ok, true);
assert.equal(dynamicPriceRes.outputs.fourDb.liOrderAmount, 230, '改变输入单价后李四订单总额必须重算为 2*70+90=230');
assert.equal(dynamicPriceRes.outputs.fourDb.wangOrderAmount, 215, '改变输入单价后王五订单总额必须重算为 3*45+80=215');

const earlyStopRes = logic.compute('verify_backup_and_four_db', {
  ...loop.coreAction.sampleValidInput,
  stopAt: '2026-12-16 14:25:00',
}, st);
assert.equal(earlyStopRes.ok, false);
assert.ok(earlyStopRes.errors.some((e) => e.code === 'STOPAT_BEFORE_ORDER5'));
assert.equal(earlyStopRes.outputs.fourDb.databases[3].wangOrder, 0, '早于下单时间的 STOPAT 必须重算显示丢失王五订单');

// 5f. 08 最小权限六步正反例
const badPerm = logic.compute('verify_permissions', { kefuBaseCustomerSelect: true, revokedAfter: false }, st);
assert.equal(badPerm.ok, false);
assert.ok(badPerm.errors.length >= 2);
const okPerm = logic.compute('verify_permissions', { kefuViewSelect: true, kefuBaseCustomerSelect: false, kefuOrdersUpdate: false, auditReader: true, auditDelete: false, revokedAfter: true }, st);
assert.equal(okPerm.ok, true);
assert.deepEqual(okPerm.outputs.steps.map((s) => s.code), [0, 229, 229, 0, 229, 229]);
assert.equal(okPerm.outputs.revertVerified.afterRevertUser, 'dbo');

// 5g. 业务影响与交接（触发陆工结尾电话）
const badImpact = logic.compute('submit_business_impact', { explanation: '做好了' }, st);
assert.equal(badImpact.ok, false);
const okImpact = logic.compute('submit_business_impact', {
  explanation: '_Time 时间点恢复保住王五 185 元并恢复原价，最小权限脱敏视图拦截 229，分车发货边界待仓库核实。',
}, st);
assert.equal(okImpact.ok, true);

const badHandoff = logic.compute('submit_handoff', { optionId: 'reply-e24-overwrite-bad' }, st);
assert.equal(badHandoff.ok, false);
const okHandoff = logic.compute('submit_handoff', { optionId: 'reply-e24-boundary-ok' }, st);
assert.equal(okHandoff.ok, true);
assert.equal(okHandoff.outputs.luEndingPhone.phoneOnly, true);
assert.equal(okHandoff.outputs.luEndingPhone.presentInOffice, false);
console.log('PASS [5/7] lab-logic positive/negative/recompute/permissions/handoff');

// 6. 正式插件 mountTool -> createLessonRuntime -> labLogic 真实链路验收（R2-01/R2-02 零预灌表/零改内部状态）
const { mountTool } = await import(pathToFileURL(path.join(repoRoot, 'public', 'platform', 'plugins', 'database', 'index.js')).href);
const { createLessonRuntime } = await import(pathToFileURL(path.join(repoRoot, 'public', 'platform', 'shared', 'engine', 'lesson-runtime.js')).href);
const rtLogic = createLessonLabLogic({ manifest, heroId: 'chen', runMode: 'sandbox-compute' });
const runtime = createLessonRuntime({ manifest, labLogic: rtLogic });
const handlePluginResult = (res) => runtime.applyLabResult(manifest.lab.primaryToolId, res?.action || 'plugin_compute', res);
const widget = mountTool(null, manifest.lab.primaryToolId, {
  manifest,
  episodeId: 'E24',
  runMode: 'sandbox-compute',
  config: manifest.lab.config,
  runtime,
  onResult: handlePluginResult,
  onComputeResult: handlePluginResult,
});
runtime.recordPrediction('pred-chain-needed');
// 先执行反例（DIFF 排在 LOG 之后）→ 不可交接
const badChainWidgetRes = widget.runAction('set_chain', {
  chain: [
    { type: 'FULL', recoveryMode: 'NORECOVERY' },
    { type: 'LOG', recoveryMode: 'NORECOVERY' },
    { type: 'DIFF', recoveryMode: 'RECOVERY' },
  ],
  stopAt: '2026-12-16 14:31:00',
});
assert.equal(badChainWidgetRes.ok, false, '正式插件必须拦截 DIFF 排在 LOG 之后');
assert.equal(runtime.submitDeliverable('仅有反例试图交接').ok, false, '仅跑反例时必须拒绝交接');
// 再执行修复后的正确恢复链 + STOPAT → 写入证据
const goodChainWidgetRes = widget.runAction('set_chain', {
  chain: [
    { type: 'FULL', recoveryMode: 'NORECOVERY' },
    { type: 'DIFF', recoveryMode: 'NORECOVERY' },
    { type: 'LOG', recoveryMode: 'RECOVERY' },
  ],
  stopAt: '2026-12-16 14:31:00',
});
assert.equal(goodChainWidgetRes.ok, true);
assert.ok(runtime.getState().evidence.e24_four_db_compare, '正式插件正确执行后必须写入 e24_four_db_compare');
assert.ok(runtime.getState().evidence.e24_error_fix, '反例后再修复必须写入 e24_error_fix');
assert.equal(runtime.recordBusinessImpact('_Time 时间点恢复保住王五 185 元并恢复原价，最小权限脱敏视图 229 拦截且同连接 REVERT，发货车次待仓库核实。').ok, true);
const submitRes = runtime.submitDeliverable('提交四库对比、STOPAT 修复与权限回收交接单，触发陆工结尾电话');
assert.equal(submitRes.ok, true, `完整链后应成功交接，实际：${submitRes.message}`);
widget.destroy();
runtime.destroy();

const jumpState = logic.getJumpInLabState('act-9', logic.getInitialState());
assert.equal(jumpState.luPresentInOffice, false);
assert.equal(jumpState.fourDbVerified, true);
logic.destroy();
const afterDestroy = logic.compute('verify_permissions', {}, st);
assert.equal(afterDestroy.ok, false);
console.log('PASS [6/7] formal mountTool->runtime->handoff chain, jump-in & destroy cleanup');

// 7. 零敏感信息检查
const rawAll = fs.readFileSync(manifestPath, 'utf8') + fs.readFileSync(path.join(__dirname, 'lab-logic.js'), 'utf8');
assert.equal(/\bsk-[A-Za-z0-9_-]{16,}\b/.test(rawAll), false, '不得包含明文 API Key');
assert.equal(/(?<![0-9a-fA-F])1[3-9]\d{9}(?![0-9a-fA-F])/.test(rawAll), false, '不得包含疑似真实手机号');
console.log('PASS [7/7] zero secrets & PII');
console.log('ALL E24 CONTRACT & DYNAMIC COMPUTE CHECKS PASSED');
