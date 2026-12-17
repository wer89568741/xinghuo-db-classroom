/**
 * E16《实验四 · 简单查询》独立契约与动态重算自测脚本
 * 运行：node public/platform/courses/E16/verify.mjs
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateLessonManifest } from '../../../../work/antigravity/ag14-swarm/contracts/validate-manifest.mjs';
import { mountTool } from '../../plugins/database/index.js';
import { createLessonRuntime } from '../../shared/engine/lesson-runtime.js';
import { createLessonLabLogic } from './lab-logic.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const manifestPath = path.join(__dirname, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

// 1. 契约校验（含硬性倒计时禁用、真实 SQL 标注、五步闭环、跳幕不自动写库、零敏感信息）
const validation = validateLessonManifest(manifest);
assert.equal(validation.valid, true, `manifest 契约校验失败:\n${validation.errors.join('\n')}`);
assert.equal(manifest.meta.episodeId, 'E16');
assert.equal(manifest.realSql.applicability, 'applicable_pending_live');
assert.equal(manifest.meta.pacing.hardCountdown, false);

// 2. 双主角与占位符渲染验证（陈一航 / 唐悦互为邻座，无陆工越界出现）
const chen = manifest.cast.heroes.find((h) => h.id === 'chen');
const tang = manifest.cast.heroes.find((h) => h.id === 'tang');
assert.ok(chen && tang, '必须声明陈一航与唐悦双主角');
assert.equal(chen.partnerId, 'tang');
assert.equal(tang.partnerId, 'chen');
assert.equal(manifest.cast.npcs.some((n) => n.id === 'lu'), false, 'E16 不得出现陆工');

function renderHeroTemplate(text, hero, partner) {
  return text
    .replaceAll('{{hero.name}}', hero.name)
    .replaceAll('{{hero.seat}}', hero.seat)
    .replaceAll('{{partner.name}}', partner.name);
}
const sampleText = manifest.acts[0].dialogue[0].text;
assert.ok(renderHeroTemplate(sampleText, chen, tang).includes('陈一航'));
assert.ok(renderHeroTemplate(sampleText, tang, chen).includes('唐悦'));

// 3. lab-logic 动态计算、正例、反例、改输入重算与修复验证
const logic = createLessonLabLogic({ manifest, heroId: 'chen', runMode: 'sandbox' });
let state = logic.getInitialState();

// 3.1 预测步骤
const predRes = logic.compute('submit_prediction', { choiceId: 'pred-correct' }, state);
assert.equal(predRes.ok, true);
assert.ok(predRes.evidencePatch.e16_predict_null_where_having);
state = predRes.nextState;

// 3.2 正例：10 月已支付订单（4 笔 300 元，排除 9 月 O1608）
const octPaid = logic.compute(
  'run_sql',
  {
    sql: "SELECT OrderID, CoopID, OrderDate, OrderAmount, Status FROM dbo.Orders WHERE Status = N'已支付' AND OrderDate >= '2026-10-01' AND OrderDate < '2026-11-01' ORDER BY OrderDate ASC, OrderID ASC;",
  },
  state
);
assert.equal(octPaid.ok, true);
assert.equal(octPaid.executionCategory, 'sandbox-compute');
assert.equal(octPaid.outputs.rowCount, 4);
assert.equal(octPaid.evidencePatch.e16_core_boundary_queries.totalAmount, 300);
state = octPaid.nextState;

// 3.3 改输入动态重算：去掉日期边界会漏入 9 月 O1608（5 笔 390 元）
const leakSep = logic.compute(
  'run_sql',
  { sql: "SELECT OrderID, OrderAmount FROM dbo.Orders WHERE Status = N'已支付' ORDER BY OrderDate ASC;" },
  state
);
assert.equal(leakSep.ok, true);
assert.equal(leakSep.outputs.rowCount, 5);
assert.equal(leakSep.outputs.rows.reduce((s, r) => s + r.OrderAmount, 0), 390);

// 3.4 改输入动态重算：BETWEEN 闭区间 vs 开区间，TOP 3 vs TOP 2，LIKE '%橙%' vs '%冰糖橙%'，COUNT(*) vs COUNT(Origin)
const betweenClosed = logic.compute('run_sql', { sql: 'SELECT ProductID, Price FROM dbo.Product WHERE Price BETWEEN 40 AND 60;' }, state);
const betweenOpen = logic.compute('run_sql', { sql: 'SELECT ProductID, Price FROM dbo.Product WHERE Price > 40 AND Price < 60;' }, state);
assert.equal(betweenClosed.outputs.rowCount, 4);
assert.equal(betweenOpen.outputs.rowCount, 2);

const top3 = logic.compute('run_sql', { sql: 'SELECT TOP 3 ProductID, Price FROM dbo.Product ORDER BY Price DESC, ProductID ASC;' }, state);
const top2 = logic.compute('run_sql', { sql: 'SELECT TOP 2 ProductID, Price FROM dbo.Product ORDER BY Price DESC, ProductID ASC;' }, state);
assert.deepEqual(top3.outputs.rows.map((r) => r.ProductID), ['P2', 'P4', 'P1']);
assert.deepEqual(top2.outputs.rows.map((r) => r.ProductID), ['P2', 'P4']);

const likeWide = logic.compute('run_sql', { sql: "SELECT ProductID FROM dbo.Product WHERE ProductName LIKE N'%橙%';" }, state);
const likeExact = logic.compute('run_sql', { sql: "SELECT ProductID FROM dbo.Product WHERE ProductName LIKE N'%冰糖橙%';" }, state);
assert.equal(likeWide.outputs.rowCount, 4);
assert.equal(likeExact.outputs.rowCount, 2);

const countDiff = logic.compute('run_sql', { sql: 'SELECT COUNT(*) AS TotalRows, COUNT(Origin) AS NonNullOrigin FROM dbo.Product;' }, state);
assert.deepEqual(countDiff.outputs.rows[0], { TotalRows: 6, NonNullOrigin: 4 });

// 3.5 优先级错乱动态重算：未加括号漏入 9 月 O1608（5 行）vs 加括号仅 10 月（5 行中排除 O1608 得 5 vs 5? 10月已支付4+待支付1=5，未加括号多O1608=6）
const precBug = logic.compute(
  'run_sql',
  { sql: "SELECT OrderID FROM dbo.Orders WHERE Status = N'已支付' OR Status = N'待支付' AND OrderDate >= '2026-10-01';" },
  state
);
const precFix = logic.compute(
  'run_sql',
  { sql: "SELECT OrderID FROM dbo.Orders WHERE (Status = N'已支付' OR Status = N'待支付') AND OrderDate >= '2026-10-01';" },
  state
);
assert.equal(precBug.outputs.rowCount, 6);
assert.equal(precFix.outputs.rowCount, 5);

// 3.6 反例复现与修复：WHERE Origin = NULL (0 行 + 报错) → WHERE Origin IS NULL (2 行 P5/P6)
const nullBug = logic.compute('run_sql', { sql: 'SELECT ProductID, Origin FROM dbo.Product WHERE Origin = NULL;' }, state);
assert.equal(nullBug.ok, false);
assert.equal(nullBug.outputs.rowCount, 0);
assert.equal(nullBug.errors[0].code, 'E16_NULL_EQ_ZERO_ROWS');
state = nullBug.nextState;

const nullFix = logic.compute('run_sql', { sql: 'SELECT ProductID, Origin FROM dbo.Product WHERE Origin IS NULL ORDER BY ProductID ASC;' }, state);
assert.equal(nullFix.ok, true);
assert.deepEqual(nullFix.outputs.rows.map((r) => r.ProductID), ['P5', 'P6']);
assert.ok(nullFix.evidencePatch.e16_error_fix_null_and_where);
state = nullFix.nextState;

// 3.7 WHERE vs HAVING 反例与修复 + 改阈值重算
const whereBug = logic.compute(
  'run_sql',
  {
    sql: "SELECT CoopID, COUNT(*) AS OrderCount, SUM(OrderAmount) AS TotalAmount FROM dbo.Orders WHERE Status = N'已支付' AND OrderDate >= '2026-10-01' AND OrderDate < '2026-11-01' AND OrderAmount >= 100 GROUP BY CoopID;",
    expectTask: 'monthly_gte_100',
  },
  state
);
assert.equal(whereBug.ok, false);
assert.equal(whereBug.errors[0].code, 'E16_WHERE_HAVING_CONFUSION');
assert.equal(whereBug.outputs.rowCount, 1);
assert.equal(whereBug.outputs.rows[0].TotalAmount, 120);

const havingFix = logic.compute(
  'run_sql',
  {
    sql: "SELECT CoopID, COUNT(*) AS OrderCount, SUM(OrderAmount) AS TotalAmount FROM dbo.Orders WHERE Status = N'已支付' AND OrderDate >= '2026-10-01' AND OrderDate < '2026-11-01' GROUP BY CoopID HAVING SUM(OrderAmount) >= 100 ORDER BY CoopID ASC;",
  },
  state
);
assert.equal(havingFix.ok, true);
assert.equal(havingFix.outputs.rowCount, 2);

const havingGt100 = logic.compute(
  'run_sql',
  {
    sql: "SELECT CoopID, SUM(OrderAmount) AS TotalAmount FROM dbo.Orders WHERE Status = N'已支付' AND OrderDate >= '2026-10-01' AND OrderDate < '2026-11-01' GROUP BY CoopID HAVING SUM(OrderAmount) > 100;",
  },
  state
);
assert.equal(havingGt100.outputs.rowCount, 1);
assert.equal(havingGt100.outputs.rows[0].CoopID, 'COOP_B');

// 3.8 业务影响解释与工作交接
const impactRes = logic.compute(
  'submit_business_impact',
  { explanation: 'WHERE 在分组前过滤导致满百统计失真，且单查 Orders 表漏掉仅有取消单的 COOP_C 山南合作社，需在 E17 用多表联查补全。' },
  state
);
assert.equal(impactRes.ok, true);
state = impactRes.nextState;

const delivFail = logic.compute('submit_deliverable', { replyText: '月报300元没问题已发。' }, state);
assert.equal(delivFail.ok, false);
const delivOk = logic.compute(
  'submit_deliverable',
  { replyText: '已核对 10 月已支付 4 笔共 300 元，完成 NULL 与 WHERE/HAVING 修正，声明单表仅覆盖已成交 2 社，COOP_C 山南合作社待 E17 联表核实。' },
  state
);
assert.equal(delivOk.ok, true);

// 4. 跳幕状态补齐与销毁检查
for (const act of manifest.acts) {
  assert.equal(act.jumpInPatch.allowAutoReplayInRealEnv, false);
  const patched = logic.getJumpInLabState(act.id, logic.getInitialState());
  assert.ok(patched && typeof patched === 'object');
}
logic.destroy();

// 5. AG14-R2 正式插件挂载链实测（不手动灌表！mountTool -> evaluatePluginResult -> runtime -> handoff）
{
  const labLogic2 = createLessonLabLogic({ manifest, heroId: 'chen', runMode: 'simulation' });
  const runtime = createLessonRuntime({ manifest, labLogic: labLogic2 });
  const onPluginResult = (payload) => {
    runtime.applyLabResult(manifest.lab.primaryToolId, 'plugin_compute', payload);
  };
  const wb = mountTool(null, manifest.lab.primaryToolId, {
    manifest,
    episodeId: 'E16',
    runMode: 'simulation',
    config: manifest.lab.config,
    runtime,
    onResult: onPluginResult,
    onComputeResult: onPluginResult,
  });
  await wb.ensureSandbox();

  // 5.1 预测
  assert.equal(runtime.recordPrediction('pred-correct').ok, true);

  // 5.2 无关查询 SELECT 120+35 严禁产出核心证据，交接必被拒
  const junk = await wb.runAction('execute', { sql: 'SELECT 120 + 35 AS SumVal;' });
  assert.equal(junk.ok, true);
  assert.equal(runtime.submitDeliverable('试图用无关算式蒙混过关').ok, false);

  // 5.3 首次打开即具备基线表（零 208）：执行 10 月已支付明细（4 笔 300 元）
  const rCore = await wb.runAction('execute', { sql: manifest.lab.config.scripts[0].sql });
  assert.equal(rCore.ok, true);
  assert.equal(rCore.results[0].rows.length, 4);

  // 5.4 反例复现：Origin = NULL 返回 0 行 → 尚缺修复证据，交接仍被拒
  const rBug = await wb.runAction('execute', { sql: manifest.lab.config.scripts[1].sql });
  assert.equal(rBug.results[0].rows.length, 0);
  assert.equal(runtime.submitDeliverable('只跑了反例未修复').ok, false);

  // 5.5 修正：Origin IS NULL 返回 2 行（P5/P6）+ HAVING SUM >= 100
  const rFix = await wb.runAction('execute', { sql: manifest.lab.config.scripts[2].sql });
  assert.equal(rFix.ok, true);
  assert.equal(rFix.results[0].rows.length, 2);

  // 5.6 业务影响与工作交接 → 通过并导出完整证据
  assert.equal(
    runtime.recordBusinessImpact('WHERE 过滤单行导致 COOP_A 消失，单查 Orders 表漏掉仅有取消单的 COOP_C 山南合作社，须留待 E17 多表联查补全。').ok,
    true
  );
  const deliv = runtime.submitDeliverable('已核对 10 月已支付 4 笔共 300 元，修复 NULL 反例并明示 COOP_C 单表统计边界。');
  assert.equal(deliv.ok, true, deliv.message);
  assert.ok(deliv.handoff?.evidence?.e16_core_boundary_queries);
  assert.ok(deliv.handoff?.evidence?.e16_error_fix_null_and_where);

  wb.destroy();
  runtime.destroy();
}

console.log('[E16 verify.mjs] ALL CHECKS PASSED (contract + dual-hero + dynamic SQL + R2 real mountTool->runtime->handoff chain)');
