#!/usr/bin/env node
/**
 * E12《全场一元，老板知道吗》单课独立契约与 DML/事务沙盒自测脚本
 * 运行：node public/platform/courses/E12/verify.mjs
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateLessonManifest, scanSensitive } from '../../../../work/antigravity/ag14-swarm/contracts/validate-manifest.mjs';
import { mountTool } from '../../plugins/database/index.js';
import { createLessonRuntime } from '../../shared/engine/lesson-runtime.js';
import { createLessonLabLogic } from './lab-logic.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function renderHeroTemplate(text, hero, partner) {
  return String(text || '')
    .replaceAll('{{hero.name}}', hero.name)
    .replaceAll('{{hero.shortName}}', hero.shortName || hero.name)
    .replaceAll('{{hero.seat}}', hero.seat)
    .replaceAll('{{partner.name}}', partner.name)
    .replaceAll('{{partner.shortName}}', partner.shortName || partner.name)
    .replaceAll('{{partner.seat}}', partner.seat);
}

const manifestPath = path.join(__dirname, 'manifest.json');
assert.ok(fs.existsSync(manifestPath), 'E12 manifest.json 不存在');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

// 1. 通用契约校验
const check = validateLessonManifest(manifest);
assert.equal(check.valid, true, `manifest 契约校验失败: ${check.errors.join('; ')}`);
assert.equal(manifest.contractVersion, 'ag14.lesson.v1');
assert.equal(manifest.meta.episodeId, 'E12');
assert.equal(manifest.meta.pacing.hardCountdown, false);

// 2. 真实 SQL 适用性标注与隔离前缀
assert.equal(manifest.realSql.applicability, 'applicable_pending_live');
assert.equal(manifest.realSql.liveAdapterConfig.lessonPrefix, 'XH24_T_E12_');

// 3. 双主角切换与占位符
const chen = manifest.cast.heroes.find((h) => h.id === 'chen');
const tang = manifest.cast.heroes.find((h) => h.id === 'tang');
assert.ok(chen && tang);
const asChen = renderHeroTemplate(manifest.acts[0].summary, chen, tang);
const asTang = renderHeroTemplate(manifest.acts[0].summary, tang, chen);
assert.ok(asChen.includes('陈一航') && asChen.includes('唐悦') && !asChen.includes('{{'));
assert.notEqual(asChen, asTang);

// 4. 五步闭环与唯一 evidenceKey
const loopKeys = Object.values(manifest.fiveStepLoop).map((s) => s.evidenceKey);
assert.equal(new Set(loopKeys).size, 5);

// 5. lab-logic.js 动态实算、显式事务回滚、先查后改、增删闭环与反例拦截
const logic = createLessonLabLogic({ manifest, heroId: 'chen', runMode: 'sandbox' });
let state = logic.getInitialState();
assert.deepEqual(state.products.map((p) => p.Price), [2, 3, 4]);

// 5a. 开启显式事务 + 漏写 WHERE 误改（3 行受影响 -> [1,1,1]）+ ROLLBACK 恢复 [2,3,4]
let res = logic.compute('run_sql', { sql: 'BEGIN TRANSACTION;' }, state);
state = res.nextState;
assert.equal(res.ok, true);
assert.equal(res.outputs.txDepth, 1);

res = logic.compute('run_sql', { sql: 'UPDATE Product SET Price = 1;' }, state);
state = res.nextState;
assert.equal(res.ok, false, '漏写 WHERE 误改必须触发 OVERBROAD_UPDATE_MISTAKE');
assert.equal(res.errors[0].code, 'OVERBROAD_UPDATE_MISTAKE');
assert.equal(res.outputs.affectedRows, 3);
assert.deepEqual(res.outputs.afterPrices, [1, 1, 1]);

res = logic.compute('run_sql', { sql: 'ROLLBACK TRANSACTION;' }, state);
state = res.nextState;
assert.equal(res.ok, true);
assert.deepEqual(res.outputs.afterPrices, [2, 3, 4], 'ROLLBACK 后必须精确恢复 (2,3,4)');

// 5b. 条件过宽反例：WHERE Price >= 2 同样命中 3 行
let overbroadCond = logic.compute('run_sql', { sql: 'BEGIN TRANSACTION;' }, state);
overbroadCond = logic.compute('run_sql', { sql: 'UPDATE Product SET Price = 1 WHERE Price >= 2;' }, overbroadCond.nextState);
assert.equal(overbroadCond.ok, false);
assert.equal(overbroadCond.outputs.affectedRows, 3);

// 5c. 先查后改：SELECT 锁定 P1 (1 行) -> 定向 UPDATE P1=1 -> [1,3,4]
res = logic.compute('run_sql', { sql: "SELECT ProductID, ProductName, Price FROM Product WHERE ProductID = 'P1';" }, state);
state = res.nextState;
assert.equal(res.ok, true);
assert.equal(res.outputs.matchedCount, 1);
assert.equal(res.outputs.rows[0].ProductID, 'P1');

res = logic.compute('run_sql', { sql: "UPDATE Product SET Price = 1 WHERE ProductID = 'P1';" }, state);
state = res.nextState;
assert.equal(res.ok, true);
assert.equal(res.outputs.affectedRows, 1);
assert.equal(res.outputs.previewMatchedBeforeUpdate, true);
assert.deepEqual(res.outputs.afterPrices, [1, 3, 4]);

// 5d. 改变输入动态重算：更新 P2=9 确认输出真实变化为 [1,9,4]（在独立临时分支测）
const dynRes = logic.compute('run_sql', { sql: "UPDATE Product SET Price = 9 WHERE ProductID = 'P2';" }, state);
assert.equal(dynRes.ok, true);
assert.deepEqual(dynRes.outputs.afterPrices, [1, 9, 4], '改输入为 P2=9 必须动态重算为 [1,9,4]');

// 5e. 显式列名 INSERT P4 (3->4 行) + 主键重复 P1 / 负价 -2 拦截
res = logic.compute('run_sql', { sql: "INSERT INTO Product (ProductID, ProductName, Price) VALUES ('P4', '山南生态蜜柚', 5);" }, state);
state = res.nextState;
assert.equal(res.ok, true);
assert.equal(res.outputs.rowCount, 4);

const dupPk = logic.compute('run_sql', { sql: "INSERT INTO Product (ProductID, ProductName, Price) VALUES ('P1', '重复橙子', 6);" }, state);
assert.equal(dupPk.ok, false);
assert.equal(dupPk.errors[0].code, 'PK_Product_Duplicate');

const negPrice = logic.compute('run_sql', { sql: "INSERT INTO Product (ProductID, ProductName, Price) VALUES ('P5', '非法负价', -2);" }, state);
assert.equal(negPrice.ok, false);
assert.equal(negPrice.errors[0].code, 'CK_Product_Price_NonNeg');

// 5f. 先查待删 + 定向 DELETE P4 (4->3 行) + 无 WHERE DELETE 事务救回
res = logic.compute('run_sql', { sql: "SELECT ProductID, ProductName, Price FROM Product WHERE ProductID = 'P4';" }, state);
state = res.nextState;
assert.equal(res.outputs.matchedCount, 1);

res = logic.compute('run_sql', { sql: "DELETE FROM Product WHERE ProductID = 'P4';" }, state);
state = res.nextState;
assert.equal(res.ok, true);
assert.equal(res.outputs.rowCount, 3);
assert.deepEqual(res.outputs.prices, [1, 3, 4]);

let delAll = logic.compute('run_sql', { sql: 'BEGIN TRANSACTION;' }, state);
delAll = logic.compute('run_sql', { sql: 'DELETE FROM Product;' }, delAll.nextState);
assert.equal(delAll.ok, false);
assert.equal(delAll.errors[0].code, 'OVERBROAD_DELETE_MISTAKE');
assert.equal(delAll.outputs.rowCount, 0);
delAll = logic.compute('run_sql', { sql: 'ROLLBACK TRANSACTION;' }, delAll.nextState);
assert.equal(delAll.ok, true);
assert.equal(delAll.outputs.rowCount, 3);

// 5g. 四要素回执校验
const badReport = logic.compute('submit_four_elements', { isolatedCopyOnly: true, acknowledgedThreeRows: false, attachedBeforeAfterEvidence: true, updatedDutyHandbook: true }, state);
assert.equal(badReport.ok, false);
res = logic.compute('submit_four_elements', { isolatedCopyOnly: true, acknowledgedThreeRows: true, attachedBeforeAfterEvidence: true, updatedDutyHandbook: true }, state);
state = res.nextState;
assert.equal(res.ok, true);
assert.ok(res.evidencePatch.e12_core_dml?.passed);
assert.ok(res.evidencePatch.e12_error_and_fix?.passed);
assert.ok(res.evidencePatch.e12_business_impact?.passed);
assert.ok(res.evidencePatch.e12_deliverable?.passed);

// 6. 跳幕补齐检查
for (const act of manifest.acts) {
  assert.equal(act.jumpInPatch.allowAutoReplayInRealEnv, false);
}
const jumpState = logic.getJumpInLabState('act-4', logic.getInitialState());
assert.equal(jumpState.products[0].Price, 1);

// 7. 零敏感信息与 destroy()
const logicSrc = fs.readFileSync(path.join(__dirname, 'lab-logic.js'), 'utf8');
assert.equal(scanSensitive(manifest).length, 0);
assert.equal(scanSensitive(logicSrc).length, 0);
logic.destroy();
assert.equal(logic.compute('reset_copy', {}, state).ok, false);

// 8. AG14-R2 正式插件 db.ssms 挂载链验证（不手动灌表：mountTool -> labLogic -> runtime -> handoff）
{
  const plugLogic = createLessonLabLogic({ manifest, heroId: 'chen', runMode: 'simulation' });
  const runtime = createLessonRuntime({ manifest, labLogic: plugLogic, runMode: 'simulation' });
  const handleResult = (ev) => runtime.applyLabResult('db.ssms', 'plugin_compute', ev);
  const wb = mountTool(null, 'db.ssms', {
    manifest,
    episodeId: 'E12',
    runMode: 'simulation',
    config: manifest.lab.config,
    runtime,
    onResult: handleResult,
  });
  await wb.ensureSandbox();

  // 8a. 无关查询 SELECT 120+35 绝不产生证据，交接必拒
  const junk = await wb.runAction('execute', { sql: 'SELECT 120+35 AS Answer;' });
  assert.equal(junk.ok, true);
  assert.equal(runtime.submitDeliverable('尝试蒙混交接').ok, false, '仅 SELECT 120+35 必须拒绝交接');

  // 8b. 显式事务复现无 WHERE 误改 (1,1,1) 并 ROLLBACK 复原 (2,3,4)
  await wb.runAction('execute', { sql: 'BEGIN TRANSACTION;' });
  await wb.runAction('execute', { sql: 'UPDATE Product SET Price = 1; SELECT ProductID, Price FROM Product ORDER BY ProductID;' });
  assert.equal(runtime.submitDeliverable('未回滚也未定向修复尝试交接').ok, false, '仅有误改不能交接');
  await wb.runAction('execute', { sql: 'ROLLBACK TRANSACTION; SELECT ProductID, Price FROM Product ORDER BY ProductID;' });

  // 8c. 先查后改 + 显式列名 INSERT P4 + 定向 DELETE P4
  await wb.runAction('execute', { sql: "SELECT ProductID, ProductName, Price FROM Product WHERE ProductID = 'P1';" });
  await wb.runAction('execute', { sql: "UPDATE Product SET Price = 1 WHERE ProductID = 'P1'; SELECT ProductID, Price FROM Product ORDER BY ProductID;" });
  await wb.runAction('execute', { sql: "INSERT INTO Product (ProductID, ProductName, Price) VALUES ('P4', '山南生态蜜柚', 5); SELECT ProductID, Price FROM Product ORDER BY ProductID;" });
  await wb.runAction('execute', { sql: "DELETE FROM Product WHERE ProductID = 'P4'; SELECT ProductID, Price FROM Product ORDER BY ProductID;" });

  runtime.recordPrediction('pred-all-three');
  assert.equal(runtime.recordBusinessImpact('区分语法无报错与修改范围符合业务预期，显式事务 ROLLBACK 比凭记忆手改更安全，先查与后改必须复用一致的 WHERE。').ok, true);
  const deliv = runtime.submitDeliverable('E12 增删改查与误操作止损四要素交接');
  assert.equal(deliv.ok, true, `完整实操后交接应通过: ${deliv.message}`);
  wb.destroy();
  runtime.destroy();
  plugLogic.destroy();
}

console.log('[E12 verify] PASS - 契约、双主角、无WHERE误改与ROLLBACK、先查后改(1,3,4)、INSERT/DELETE闭环与正式SSMS挂载链全部通过！');
