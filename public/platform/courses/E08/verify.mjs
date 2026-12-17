#!/usr/bin/env node
/**
 * E08《SQL Server 实例与对象诊断》独立契约与正反例动态诊断自测脚本
 * 用法：node public/platform/courses/E08/verify.mjs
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
assert.equal(check.valid, true, `E08 manifest 校验失败: ${check.errors.join('; ')}`);
assert.equal(manifest.meta.episodeId, 'E08');
assert.equal(manifest.meta.pacing.hardCountdown, false);
assert.equal(manifest.realSql.applicability, 'applicable_pending_live');
assert.equal(manifest.realSql.liveAdapterConfig.allowWriteOps, false);
assert.ok(manifest.realSql.rationale.includes('适用真实 SQL，隔离实库待验证'));

// 2. 双主角、占位符与无陆工红线检查
assert.deepEqual(manifest.cast.heroes.map((h) => h.id).sort(), ['chen', 'tang']);
assert.equal(manifest.cast.npcs.some((n) => n.id === 'lu'), false, 'E08 不应安排陆工出场');
const rawText = fs.readFileSync(manifestPath, 'utf8');
assert.ok(rawText.includes('{{hero.name}}') && rawText.includes('{{partner.name}}'));

// 3. 五步闭环与跳幕规则
assert.equal(new Set(Object.values(manifest.fiveStepLoop).map((s) => s.evidenceKey)).size, 5);
for (const act of manifest.acts) {
  assert.equal(act.jumpInPatch.allowAutoReplayInRealEnv, false);
}

// 4. lab-logic.js 动态诊断、错误上下文复现、切库修复与重算验证
const logic = createLessonLabLogic({ manifest, heroId: 'chen', runMode: 'simulated' });
let state = logic.getInitialState();
assert.equal(state.currentContext.database, 'master');

// 4a. 连接四项元数据只读检查
const metaRes = logic.compute('run_readonly_query', { sql: 'SELECT @@SERVERNAME, DB_NAME(), SUSER_SNAME(), SCHEMA_NAME();' }, state);
assert.equal(metaRes.ok, true);
assert.equal(metaRes.executionCategory, 'teaching-simulation');
assert.equal(metaRes.outputs.rows[0].CurrentDatabase, 'master');
assert.equal(metaRes.outputs.isSystemDatabase, true);
state = metaRes.nextState;

// 4b. 写操作拦截（系统库红线）
const writeBlocked = logic.compute('run_readonly_query', { sql: 'CREATE TABLE dbo.TestHack(id INT);' }, state);
assert.equal(writeBlocked.ok, false);
assert.equal(writeBlocked.errors[0].code, 'SYSTEM_DATABASE_POLLUTION');

// 4c. 复现错误上下文：在 master 中查询 dbo.Product -> 报错 INVALID_OBJECT_NAME_WRONG_DB
const wrongDbErr = logic.compute('run_readonly_query', { sql: 'SELECT * FROM dbo.Product;' }, state);
assert.equal(wrongDbErr.ok, false);
assert.equal(wrongDbErr.errors[0].code, 'INVALID_OBJECT_NAME_WRONG_DB');
assert.ok(wrongDbErr.errors[0].message.includes('dbo.Product'));
state = wrongDbErr.nextState;

// 4d. 切回正确库上下文（USE XiangNong_Try;）并重查 dbo.Product -> 成功
const fixedRes = logic.compute('run_readonly_query', { sql: 'USE XiangNong_Try; SELECT * FROM dbo.Product;' }, state);
assert.equal(fixedRes.ok, true);
assert.equal(fixedRes.outputs.currentDatabase, 'XiangNong_Try');
assert.equal(fixedRes.outputs.rowCount, 3);
assert.ok(fixedRes.evidencePatch.e08_context_error_fix?.verified);
state = fixedRes.nextState;

// 4e. 对象定位（识别架构 dbo/staging、表与视图）
const inspectOk = logic.compute('inspect_objects', { instance: 'LAB-HOST\\XN_DEV_01', database: 'XiangNong_Try' }, state);
assert.equal(inspectOk.ok, true);
assert.ok(inspectOk.outputs.schemas.includes('dbo') && inspectOk.outputs.schemas.includes('staging'));
assert.ok(inspectOk.outputs.tables.some((t) => t.twoPartName === 'dbo.Product'));
assert.ok(inspectOk.outputs.views.some((v) => v.twoPartName === 'dbo.v_OnSaleProduct'));

// 4f. 改变输入动态重算：切换到另一实例 LAB-HOST\SQLEXPRESS 的同名库 -> 表数为 0（证明非硬编码）
const inspectOtherInst = logic.compute('inspect_objects', { instance: 'LAB-HOST\\SQLEXPRESS', database: 'XiangNong_Try' }, state);
assert.equal(inspectOtherInst.ok, true);
assert.equal(inspectOtherInst.outputs.tables.length, 0);

// 4g. 全部 5 组双窗口诊断案例逐一核对
for (const c of manifest.lab.config.diagnosticCases) {
  const diag = logic.compute('diagnose_pair', { caseId: c.caseId }, state);
  assert.equal(diag.ok, true);
  assert.equal(diag.outputs.rootCauseCode, c.expectedRootCauseCode, `案例 ${c.caseId} 归因不符`);
  state = diag.nextState;
}

// 4h. 交付脱敏环境巡检单（标明“适用真实 SQL，隔离实库待验证”）
const deliver = logic.compute('submit_inspection_report', {}, state);
assert.equal(deliver.ok, true);
assert.equal(deliver.outputs.realSqlStatusLabel, '适用真实 SQL，隔离实库待验证');
assert.ok(deliver.evidencePatch.e08_deliverable_report?.submitted);

// 5. 跳幕补齐与清理 + 零敏感检查
assert.equal(logic.getJumpInLabState('act-4', {}).contextFixed, true);
logic.destroy();
assert.equal(scanSensitive(manifest).length, 0);
assert.equal(/sk-[a-zA-Z0-9]{16,}/.test(fs.readFileSync(path.join(__dirname, 'lab-logic.js'), 'utf8')), false);

// 6. AG14-R2 正式插件挂载链验证（DATABASE_PLUGIN.mountTool -> labLogic -> runtime -> submitDeliverable）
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

// 初挂载静默渲染不应自动通过
assert.equal(rt.submitDeliverable('初挂载直接交接').ok, false, '初挂载不应自动通过交接');

// 在 master 下执行诊断报错：不可交接
tool.runAction('diagnose', { instanceName: '.\\SQLEXPRESS', currentDb: 'master', queryAction: 'CREATE_TABLE', serviceRunning: true });
assert.equal(rt.getState().labState.wrongContextTriggered, true);
assert.equal(rt.submitDeliverable('未切库直接交接').ok, false, '未修正 master 错误上下文不应允许交接');

// 切回独立练习库并改为只读查询：修复通过
tool.runAction('diagnose', { instanceName: '.\\SQLEXPRESS', currentDb: 'XN_E08_01', queryAction: 'SELECT_READONLY', serviceRunning: true });
assert.ok(rt.getState().evidence.e08_core_diag, '切库诊断通过必须写入 e08_core_diag');
assert.ok(rt.getState().evidence.e08_context_error_fix?.payload?.verified, '切库修复后必须写入 e08_context_error_fix');

// 补齐预测与业务影响后正式交接
rt.recordPrediction('pred-context-mismatch');
rt.recordBusinessImpact('严禁在master等四大系统库建业务表；不同命名实例完全隔离；坚持最小权限脱敏交接，DTA仅用于性能调优。');
const r2Deliver = rt.submitDeliverable('提交脱敏环境巡检单（适用真实 SQL，隔离实库待验证）');
assert.equal(r2Deliver.ok, true, `正式插件链交接失败: ${r2Deliver.message}`);
tool.destroy();
rt.destroy();

console.log('[E08 verify] PASS: 契约、双主角、五步闭环、连接与对象定位、正式插件挂载链与脱敏巡检单交付全部通过！');
