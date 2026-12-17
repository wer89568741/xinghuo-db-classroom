#!/usr/bin/env node
/**
 * E09《仓库欠我们五箱橙子》单课独立契约与正反例动态计算自测脚本
 * 运行：node public/platform/courses/E09/verify.mjs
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
assert.ok(fs.existsSync(manifestPath), 'E09 manifest.json 不存在');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

// 1. 通用契约校验
const check = validateLessonManifest(manifest);
assert.equal(check.valid, true, `manifest 契约校验失败: ${check.errors.join('; ')}`);
assert.equal(manifest.contractVersion, 'ag14.lesson.v1');
assert.equal(manifest.meta.episodeId, 'E09');
assert.equal(manifest.meta.pacing.hardCountdown, false);

// 2. 真实 SQL 适用性标注与安全边界
assert.equal(manifest.realSql.applicability, 'applicable_pending_live');
assert.ok(manifest.realSql.rationale.length >= 10);
assert.equal(manifest.realSql.liveAdapterConfig.lessonPrefix, 'XH24_T_E09_');

// 3. 双主角切换与占位符渲染
assert.equal(manifest.cast.heroes.length, 2);
const chen = manifest.cast.heroes.find((h) => h.id === 'chen');
const tang = manifest.cast.heroes.find((h) => h.id === 'tang');
assert.ok(chen && tang, '必须声明陈一航与唐悦双主角');
const sampleActSummary = manifest.acts[0].summary;
const asChen = renderHeroTemplate(sampleActSummary, chen, tang);
const asTang = renderHeroTemplate(sampleActSummary, tang, chen);
assert.ok(asChen.includes('陈一航') && asChen.includes('唐悦') && !asChen.includes('{{'));
assert.ok(asTang.includes('唐悦') && asTang.includes('陈一航') && !asTang.includes('{{'));
assert.notEqual(asChen, asTang, '双主角渲染结果应体现视角切换');

// 4. 五步闭环与唯一 evidenceKey
const loopKeys = Object.values(manifest.fiveStepLoop).map((s) => s.evidenceKey);
assert.equal(new Set(loopKeys).size, 5, '五步闭环 evidenceKey 必须唯一');

// 5. lab-logic.js 动态计算、反例、改变输入重算与修复验证
const logic = createLessonLabLogic({ manifest, heroId: 'chen', runMode: 'sandbox' });
let state = logic.getInitialState();
assert.equal(state.plain.products[0].Stock, 5);
assert.equal(state.guarded.products[0].Stock, 5);

// 5a. 反例：写入 -5（无约束变成 -5，有约束拒绝并回查仍为 5）
let res = logic.compute('update_stock', { productId: 'P1', newStock: -5, targetCopy: 'both', autoResetBeforeRun: true }, state);
state = res.nextState;
assert.equal(res.ok, false, '有约束副本写入 -5 必须返回 ok=false');
assert.equal(res.errors[0].code, 'CK_Product_Stock');
assert.equal(res.outputs.plain.p1Stock, -5, '无约束副本必须被写入 -5');
assert.equal(res.outputs.guarded.p1Stock, 5, '有约束副本拒绝后回查 P1 必须仍为 5');

// 5b. 边界正例：0（售罄）与 8（补货）合法放行
res = logic.compute('update_stock', { productId: 'P1', newStock: 0, targetCopy: 'both', autoResetBeforeRun: true }, state);
state = res.nextState;
assert.equal(res.ok, true, '库存 0 必须合法放行');
assert.equal(res.outputs.guarded.p1Stock, 0);

// 5c. 误写反例：CHECK (Stock > 0) 会误杀 0
const gt0Res = logic.compute('update_stock', { productId: 'P1', newStock: 0, targetCopy: 'guarded', checkOperator: '>', autoResetBeforeRun: true }, state);
assert.equal(gt0Res.ok, false);
assert.equal(gt0Res.errors[0].code, 'CK_Product_Stock_GT0');

// 5d. 正例：8 放行（覆盖赋值，非 5+8=13）
res = logic.compute('update_stock', { productId: 'P1', newStock: 8, targetCopy: 'both', autoResetBeforeRun: true }, state);
state = res.nextState;
assert.equal(res.ok, true);
assert.equal(res.outputs.guarded.p1Stock, 8);

// 5e. 改变输入动态重算：改为 17，确认结果真实变化为 17
const dynamicRes = logic.compute('run_sql', { sql: "UPDATE Product SET Stock = 17 WHERE ProductID = 'P1';", targetCopy: 'guarded', autoResetBeforeRun: true }, state);
assert.equal(dynamicRes.ok, true);
assert.equal(dynamicRes.outputs.guarded.p1Stock, 17, '改变输入为 17 后必须真实重算为 17');

// 5f. 外键反例 C999 vs 正例 C1
res = logic.compute('insert_order', { orderId: 5, customerId: 'C999', targetCopy: 'both', autoResetBeforeRun: true }, state);
state = res.nextState;
assert.equal(res.ok, false);
assert.equal(res.errors[0].code, 'FK_Orders_Customer');
assert.equal(res.outputs.plain.orderCount, 5);
assert.equal(res.outputs.plain.orphanOrderCount, 1);
assert.equal(res.outputs.guarded.orderCount, 4);
assert.equal(res.outputs.guarded.orphanOrderCount, 0);

res = logic.compute('insert_order', { orderId: 5, customerId: 'C1', targetCopy: 'both', autoResetBeforeRun: true }, state);
state = res.nextState;
assert.equal(res.ok, true);
assert.equal(res.outputs.guarded.orderCount, 5);
assert.equal(res.outputs.guarded.orphanOrderCount, 0);

// 5g. OrderItem 迁移检验与蓝文件夹两栏决策防越界
const badMig = logic.compute('evaluate_migration', { quantityConstraint: 'CHECK (Quantity >= 0)', productConstraint: 'CHECK (ProductID IS NOT NULL)' }, state);
assert.equal(badMig.ok, false);
const badMigNoSpace = logic.compute('evaluate_migration', { quantityConstraint: 'CHECK(Quantity>=0)', productConstraint: 'FOREIGN KEY(ProductID) REFERENCES Product(ProductID)' }, state);
assert.equal(badMigNoSpace.ok, false, 'CHECK(Quantity>=0) 必须被拦截');
const goodMigNoSpace = logic.compute('evaluate_migration', { quantityConstraint: 'CHECK(Quantity>0)', productConstraint: 'FOREIGN KEY(ProductID) REFERENCES Product(ProductID)' }, state);
assert.equal(goodMigNoSpace.ok, true, '合法无空格写法 CHECK(Quantity>0) 必须通过 (QA-E09-001)');
res = logic.compute('evaluate_migration', { quantityConstraint: 'CHECK (Quantity > 0)', productConstraint: 'FOREIGN KEY (ProductID) REFERENCES Product(ProductID)' }, state);
state = res.nextState;
assert.equal(res.ok, true);

const overclaim = logic.compute('submit_decision', { canDemo: true, canGoLive: true, batchFileTested: false }, state);
assert.equal(overclaim.ok, false);
assert.equal(overclaim.errors[0].code, 'OVERCLAIM_GO_LIVE');

res = logic.compute('submit_decision', { canDemo: true, canGoLive: false, batchFileTested: false }, state);
state = res.nextState;
assert.equal(res.ok, true);
assert.ok(res.evidencePatch.e09_core_constraints?.passed);
assert.ok(res.evidencePatch.e09_error_and_fix?.passed);
assert.ok(res.evidencePatch.e09_business_impact?.passed);
assert.ok(res.evidencePatch.e09_deliverable?.passed);

// 6. 跳幕补齐检查
for (const act of manifest.acts) {
  assert.equal(act.jumpInPatch.allowAutoReplayInRealEnv, false);
}
const jumpState = logic.getJumpInLabState('act-4', logic.getInitialState());
assert.equal(jumpState.checks.negativeIntercepted, true);
assert.equal(jumpState.checks.c999Intercepted, true);

// 7. 零敏感信息检查与 destroy()
const logicSrc = fs.readFileSync(path.join(__dirname, 'lab-logic.js'), 'utf8');
assert.equal(scanSensitive(manifest).length, 0);
assert.equal(scanSensitive(logicSrc).length, 0);
logic.destroy();
const afterDestroy = logic.compute('reset_clean', {}, state);
assert.equal(afterDestroy.ok, false);
assert.equal(afterDestroy.errors[0].code, 'LOGIC_DESTROYED');

// 8. AG14-R2 正式插件挂载链验证（不手动灌表：mountTool -> labLogic -> runtime -> handoff）
{
  const plugLogic = createLessonLabLogic({ manifest, heroId: 'chen', runMode: 'simulation' });
  const runtime = createLessonRuntime({ manifest, labLogic: plugLogic, runMode: 'simulation' });
  const handleResult = (ev) => runtime.applyLabResult('db.ssms', 'plugin_compute', ev);
  const wb = mountTool(null, 'db.ssms', {
    manifest,
    episodeId: 'E09',
    runMode: 'simulation',
    config: manifest.lab.config,
    runtime,
    onResult: handleResult,
  });
  await wb.ensureSandbox();

  // 8a. 无关查询 SELECT 120+35 绝不产生任何证据，交接必拒
  const junk = await wb.runAction('execute', { sql: 'SELECT 120+35 AS Answer;' });
  assert.equal(junk.ok, true);
  assert.equal(runtime.submitDeliverable('尝试蒙混交接').ok, false, '仅执行 SELECT 120+35 必须拒绝交接');

  // 8b. 首次打开即具备 Product/Customer/Orders 表（零缺表 208）
  const initCheck = await wb.runAction('execute', { sql: "SELECT Stock FROM Product WHERE ProductID = 'P1';" });
  assert.equal(initCheck.ok, true);
  assert.equal(initCheck.results[0].rows[0][0], 5, '首次打开必须自动预置 P1=5');

  // 8c. 真实反例：-5 与 C999 均被约束拒绝且回查无污染
  const neg = await wb.runAction('execute', { sql: "UPDATE Product SET Stock = -5 WHERE ProductID = 'P1';" });
  assert.equal(neg.ok, false);
  const c999 = await wb.runAction('execute', { sql: "INSERT INTO Orders (OrderID, CustomerID) VALUES (5, 'C999');" });
  assert.equal(c999.ok, false);
  assert.equal(runtime.submitDeliverable('只做了反例未做边界放行').ok, false, '缺少合法边界验证必须拒绝交接');

  // 8d. 合法边界 0、8 与 C1 均放行
  assert.equal((await wb.runAction('execute', { sql: "UPDATE Product SET Stock = 0 WHERE ProductID = 'P1'; SELECT ProductID, Stock FROM Product WHERE ProductID = 'P1';" })).ok, true);
  assert.equal((await wb.runAction('execute', { sql: "UPDATE Product SET Stock = 8 WHERE ProductID = 'P1'; SELECT ProductID, Stock FROM Product WHERE ProductID = 'P1';" })).ok, true);
  assert.equal((await wb.runAction('execute', { sql: "INSERT INTO Orders (OrderID, CustomerID) VALUES (5, 'C1'); SELECT OrderID, CustomerID FROM Orders;" })).ok, true);

  runtime.recordPrediction('pred-write-neg5');
  assert.equal(runtime.recordBusinessImpact('区分单列范围检查 CHECK (Stock >= 0) 与跨表参照完整性 FOREIGN KEY，明确单条写入模拟不能替代真实批量导入文件验证，区分可以演示与可以上线。').ok, true);
  const deliv = runtime.submitDeliverable('E09 五组对照与两栏上线评估交接');
  assert.equal(deliv.ok, true, `完整实操后交接应通过: ${deliv.message}`);
  wb.destroy();
  runtime.destroy();
  plugLogic.destroy();
}

console.log('[E09 verify] PASS - 契约、双主角、五组边界对照(-5/0/8/C999/C1)、动态重算、正式SSMS挂载链与交接全部通过！');
