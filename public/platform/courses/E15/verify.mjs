#!/usr/bin/env node
/**
 * E15《简单查询、连接、子查询与统计》独立契约与真实 SQL 沙盒自测脚本
 * 运行方式：node public/platform/courses/E15/verify.mjs
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateLessonManifest, scanSensitive } from '../../../../work/antigravity/ag14-swarm/contracts/validate-manifest.mjs';
import { createSqlSandbox } from '../../plugins/database/sql-sandbox.mjs';
import { mountTool } from '../../plugins/database/index.js';
import { createLessonRuntime } from '../../shared/engine/lesson-runtime.js';
import { createLessonLabLogic } from './lab-logic.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'manifest.json'), 'utf8'));

// 1. 契约完整校验
const validation = validateLessonManifest(manifest);
assert.equal(validation.valid, true, `E15 manifest 校验失败: ${validation.errors.join('; ')}`);
assert.equal(manifest.meta.episodeId, 'E15');
assert.equal(manifest.meta.pacing.hardCountdown, false);
assert.equal(manifest.meta.knowledgePoints.length, 19);

// 2. realSql 适用性与安全边界（适用真实 SQL，隔离实库待验证）
assert.equal(manifest.realSql.applicability, 'applicable_pending_live');
assert.equal(manifest.realSql.liveAdapterConfig.lessonPrefix, 'XH24_T_E15_');
assert.equal(manifest.realSql.liveAdapterConfig.allowWriteOps, false);

// 3. 双主角与占位符渲染验证
const chen = manifest.cast.heroes.find((h) => h.id === 'chen');
const tang = manifest.cast.heroes.find((h) => h.id === 'tang');
assert.ok(chen && tang);
const sampleLine = manifest.acts[0].dialogue[0].text;
const renderedChen = sampleLine
  .replaceAll('{{hero.shortName}}', chen.shortName)
  .replaceAll('{{partner.shortName}}', tang.shortName);
assert.ok(renderedChen.includes('一航') && renderedChen.includes('唐悦') && !renderedChen.includes('{{'));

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

// 5. lab-logic.js 真实 SQLite 沙盒实算：正例、漏行反例、一对多翻倍反例、动态改输入重算与修复
const logic = createLessonLabLogic({ manifest, heroId: 'chen', runMode: 'sandbox' });
let state = logic.getInitialState();
const evidence = {};

// 5.1 预测
const predRes = logic.compute('record_prediction', { choiceId: 'pred-vanish' }, state);
assert.equal(predRes.ok, true);
state = predRes.nextState;
Object.assign(evidence, predRes.evidencePatch);

// 5.2 反例 1：LEFT JOIN 后在 WHERE 筛选右表导致退化漏行（丢 COOP_C → E15_MISSING_ROW_ZERO_COOP）
const badLeft = logic.compute('run_sql', {
  checkMode: 'county_all_coops',
  sql: manifest.lab.config.presets.degraded_left_join,
}, state);
assert.equal(badLeft.ok, false);
assert.equal(badLeft.errors[0].code, 'E15_MISSING_ROW_ZERO_COOP');
assert.equal(badLeft.outputs.rowCount, 2);
state = badLeft.nextState;

// 5.3 反例 2：一对多直接 JOIN 汇总导致重复统计翻倍（COOP_B 200 → 400 → E15_ONE_TO_MANY_SUM_INFLATED）
const badInflate = logic.compute('run_sql', {
  checkMode: 'avoid_sum_inflation',
  sql: manifest.lab.config.presets.inflated_sum_join,
}, state);
assert.equal(badInflate.ok, false);
assert.equal(badInflate.errors[0].code, 'E15_ONE_TO_MANY_SUM_INFLATED');
assert.equal(badInflate.outputs.actualCoopB, 400);
state = badInflate.nextState;

// 5.4 修复：先聚合派生表再 LEFT JOIN + COALESCE 补零 → 完整返回 3 行（100/200/0，均 100）
const fixedLeft = logic.compute('run_sql', {
  checkMode: 'county_all_coops',
  sql: manifest.lab.config.presets.fixed_left_join,
}, state);
assert.equal(fixedLeft.ok, true);
assert.equal(fixedLeft.outputs.rowCount, 3);
assert.equal(fixedLeft.outputs.byCoop.COOP_A, 100);
assert.equal(fixedLeft.outputs.byCoop.COOP_B, 200);
assert.equal(fixedLeft.outputs.byCoop.COOP_C, 0);
assert.equal(fixedLeft.outputs.countyAvg, 100);
state = fixedLeft.nextState;
Object.assign(evidence, fixedLeft.evidencePatch);

// 5.5 额外反例验证：NULL 陷阱 (= NULL 返回 0 行 vs IS NULL 返回 1 行) 与 WHERE 误砍 80 元明细
const nullBad = logic.compute('run_sql', {
  checkMode: 'null_check',
  sql: 'SELECT OrderID FROM Orders WHERE Remark = NULL;',
}, state);
assert.equal(nullBad.ok, false);
assert.equal(nullBad.errors[0].code, 'E15_NULL_EQUALITY_TRAP');

const nullGood = logic.compute('run_sql', {
  checkMode: 'null_check',
  sql: 'SELECT OrderID FROM Orders WHERE Remark IS NULL;',
}, state);
assert.equal(nullGood.ok, true);
assert.equal(nullGood.outputs.rowCount, 1);
assert.equal(nullGood.outputs.rows[0].OrderID, 'O1502');

// 5.6 改变 SQL 输入动态重算测试（不同 WHERE 条件输出不同真实行数，证明绝非伪 SQL）
const dynHigh = logic.compute('run_sql', {
  sql: 'SELECT ProductID, Price FROM Product WHERE Price >= 60 ORDER BY Price DESC;',
}, state);
const dynLow = logic.compute('run_sql', {
  sql: 'SELECT ProductID, Price FROM Product WHERE Price < 60 ORDER BY Price ASC;',
}, state);
assert.equal(dynHigh.ok, true);
assert.equal(dynLow.ok, true);
assert.equal(dynHigh.outputs.rowCount, 2); // P2(100), P4(60)
assert.equal(dynLow.outputs.rowCount, 2);  // P3(40), P1(50)
assert.notDeepEqual(dynHigh.outputs.rows, dynLow.outputs.rows);

// 5.7 同题对比 JOIN、相关子查询与聚合查询
const cmpRes = logic.compute('compare_query_methods', {}, state);
assert.equal(cmpRes.ok, true);
assert.equal(cmpRes.outputs.innerJoin.opsAvg, 150);
assert.equal(cmpRes.outputs.fixedLeftJoin.countyAvg, 100);
assert.equal(cmpRes.outputs.joinMatchesSubquery, true);
assert.equal(cmpRes.outputs.notExistsZeroCoop.rows[0].CoopID, 'COOP_C');
assert.equal(cmpRes.outputs.inflatedOneToManySum.inflatedCoopB, 400);
state = cmpRes.nextState;
Object.assign(evidence, cmpRes.evidencePatch);

// 5.8 业务影响解释与交付反例/正例
const badImpact = logic.compute('record_business_impact', { opsAvg: 150, countyAvg: 150, missingCoop: '' }, state);
assert.equal(badImpact.ok, false);
const goodImpact = logic.compute('record_business_impact', { opsAvg: 150, countyAvg: 100, missingCoop: 'COOP_C' }, state);
assert.equal(goodImpact.ok, true);
state = goodImpact.nextState;
Object.assign(evidence, goodImpact.evidencePatch);

const badDel = logic.compute('submit_deliverable', { optionId: 'reply-e15-single' }, state);
assert.equal(badDel.ok, false);
const unknownDel = logic.compute('submit_deliverable', { optionId: 'invalid-option' }, state);
assert.equal(unknownDel.ok, false);
const goodDel = logic.compute('submit_deliverable', { optionId: 'reply-e15-dual' }, state);
assert.equal(goodDel.ok, true);
Object.assign(evidence, goodDel.evidencePatch);

for (const stepId of ['prediction', 'coreAction', 'reproducibleErrorAndFix', 'businessImpact', 'deliverable']) {
  const chk = logic.validateEvidence(stepId, state, evidence);
  assert.equal(chk.passed, true, `步骤 ${stepId} 证据校验未通过: ${chk.reason}`);
}

// 5.9 R2 正式插件挂载链验证：mountTool('db.ssms') 自动执行 manifest.lab.config.seedSql（绝不手动预灌表！）→ createLessonRuntime → labLogic.evaluatePluginResult → submitDeliverable
const logicChain = createLessonLabLogic({ manifest, heroId: 'tang', runMode: 'sandbox' });
const runtime = createLessonRuntime({ manifest, labLogic: logicChain, runMode: 'simulation', initialHeroId: 'tang' });
const ssmsTool = mountTool(null, 'db.ssms', {
  episodeId: 'E15',
  heroId: 'tang',
  runMode: 'simulation',
  config: manifest.lab.config,
  onResult: (evt) => runtime.applyLabResult(evt.toolId || 'db.ssms', evt.action || 'execute', evt),
});
assert.equal(runtime.recordPrediction('pred-vanish').ok, true);

// 5.9.1 无关查询 SELECT 120+35 严禁写入任何过关证据
const trivialSql = 'SELECT 120 + 35 AS FakeSum;';
const trivialExec = await ssmsTool.runAction('execute', { sql: trivialSql });
assert.equal(trivialExec.ok, true);
assert.equal(Boolean(runtime.getSnapshot().evidence.e15_core_compare_queries), false, 'SELECT 120+35 绝不允许产生过关证据');

// 5.9.2 正式 SSMS 插件首次执行即已自动建表：反例退化左连接漏掉 COOP_C → 拦截且未修复前不可交接
const degradedExec = await ssmsTool.runAction('execute', { sql: manifest.lab.config.presets.degraded_left_join });
assert.equal(degradedExec.ok, true, 'E15 首次打开 SSMS 不应缺表 208');
assert.equal(runtime.submitDeliverable('未修复前提交').ok, false, '仅有反例未修复前交接必须被拒绝');

// 5.9.3 正式 SSMS 插件执行修正 SQL → 产生真实业务证据与修复证据 → 填写业务影响 → 提交交接通过
const fixedExec = await ssmsTool.runAction('execute', { sql: manifest.lab.config.presets.fixed_left_join });
assert.equal(fixedExec.ok, true);
assert.ok(runtime.getSnapshot().evidence.e15_core_compare_queries, '修正 SQL 后应写入 e15_core_compare_queries');
assert.ok(runtime.getSnapshot().evidence.e15_error_and_fix, '修正 SQL 后应写入 e15_error_and_fix');
assert.equal(runtime.recordBusinessImpact('运营口径 INNER JOIN 分母=2 均 150 元，县助农办口径 LEFT JOIN 分母=3 均 100 元保住 COOP_C；一对多直接 JOIN 使 COOP_B 翻倍至 400 元，须先聚合再连接。').ok, true);
const r2Sub = runtime.submitDeliverable('E15 正式链路交接单');
assert.equal(r2Sub.ok, true, `E15 修复后交接应通过: ${r2Sub.message}`);
assert.ok(r2Sub.handoff && r2Sub.handoff.evidence);
ssmsTool.destroy();
runtime.destroy();

// 5.10 兼容空库 createSqlSandbox() 注入自动初始化验证（QA-E15-001）
const sharedSandbox = await createSqlSandbox({ initialDb: 'XN_E15_BrowserCompatTest' });
const logicWithSandbox = createLessonLabLogic({ manifest, heroId: 'tang', runMode: 'sandbox', sqlSandbox: sharedSandbox });
const sbCmp = logicWithSandbox.compute('compare_query_methods', {}, logicWithSandbox.getInitialState());
assert.equal(sbCmp.ok, true);
assert.equal(sbCmp.outputs.innerJoin.opsAvg, 150);
assert.equal(sbCmp.outputs.fixedLeftJoin.countyAvg, 100);
assert.equal(sbCmp.outputs.inflatedOneToManySum.inflatedCoopB, 400);
logicWithSandbox.destroy();
sharedSandbox.destroy();

// 6. 跳幕补齐校验 + 只读安全守卫拦截校验
for (const act of manifest.acts) {
  assert.equal(act.jumpInPatch.allowAutoReplayInRealEnv, false);
  const patched = logic.getJumpInLabState(act.id, logic.getInitialState());
  assert.equal(typeof patched, 'object');
}
const dropAttempt = logic.compute('run_sql', { sql: 'DROP TABLE Orders;' }, state);
assert.equal(dropAttempt.ok, false);
assert.equal(dropAttempt.errors[0].code, 'E15_READONLY_GUARD');

// 7. 零敏感信息检查
const logicText = fs.readFileSync(path.join(__dirname, 'lab-logic.js'), 'utf8');
const sensitiveIssues = [...scanSensitive(manifest, 'manifest'), ...scanSensitive(logicText, 'lab-logic.js')];
assert.equal(sensitiveIssues.length, 0, `敏感信息检查失败: ${sensitiveIssues.join('; ')}`);

logic.destroy();
console.log('[E15 VERIFY PASS] 契约/双主角/五步闭环/真实SQL沙盒/漏行与一对多SUM翻倍反例及修复/JOIN-子查询-聚合对比/双口径150vs100全部通过');
