#!/usr/bin/env node
/**
 * AG14-R2 E17（多表高级查询与三社月报统计）单课独立契约与正式插件链实测脚本
 * 严禁手动预灌 initSql！全部通过正式 mountTool('db.ssms') -> labLogic -> runtime 链路验收。
 * 运行方式：node public/platform/courses/E17/verify.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../../..');

const checks = [];
function assertCheck(name, passed, detail) {
  checks.push({ name, passed: Boolean(passed), detail });
  console.log(`[${passed ? 'PASS' : 'FAIL'}] ${name}: ${detail}`);
}

// 1. 加载 manifest.json 并调用共享契约校验器 validateLessonManifest
const manifestPath = path.join(__dirname, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

const validatorUrl = pathToFileURL(
  path.join(REPO_ROOT, 'work/antigravity/ag14-swarm/contracts/validate-manifest.mjs')
).href;
const { validateLessonManifest, scanSensitive } = await import(validatorUrl);
const validation = validateLessonManifest(manifest);
assertCheck(
  '01-契约Schema与敏感信息校验',
  validation.valid &&
    manifest.contractVersion === 'ag14.lesson.v1' &&
    manifest.meta.pacing.hardCountdown === false &&
    Boolean(manifest.lab?.config?.seedSql) &&
    manifest.lab?.config?.startBlank === false,
  validation.valid
    ? `valid=true, episode=${manifest.meta.episodeId}, initialDb=${manifest.lab.config.initialDb}, hasSeedSql=true`
    : `errors=${JSON.stringify(validation.errors)}`
);

// 2. 校验 realSql 受控实库适配元数据与 K175/K089/K090 口径
const realSqlOk =
  manifest.realSql?.applicability === 'applicable_pending_live' &&
  manifest.realSql?.sandboxLabel === '沙盒实算' &&
  manifest.realSql?.liveAdapterConfig?.lessonPrefix === 'XH24_T_E17_' &&
  manifest.realSql?.liveAdapterConfig?.allowWriteOps === false &&
  manifest.meta.tickets?.includes('T06') &&
  manifest.meta.knowledgePoints?.includes('K175') &&
  manifest.meta.reviewKnowledgePoints?.includes('K089') &&
  manifest.meta.reviewKnowledgePoints?.includes('K090');
assertCheck(
  '02-真实SQL适配元数据与K175/K089/K090口径',
  realSqlOk,
  `applicability=${manifest.realSql?.applicability}, prefix=${manifest.realSql?.liveAdapterConfig?.lessonPrefix}, K=${JSON.stringify(manifest.meta.knowledgePoints)}, review=${JSON.stringify(manifest.meta.reviewKnowledgePoints)}`
);

// 3. 校验双主角（陈一航/唐悦）切换与占位符渲染
function renderTemplate(str, hero, partner) {
  return String(str || '')
    .replaceAll('{{hero.name}}', hero.name)
    .replaceAll('{{hero.shortName}}', hero.shortName)
    .replaceAll('{{hero.seat}}', hero.seat)
    .replaceAll('{{partner.name}}', partner.name)
    .replaceAll('{{partner.shortName}}', partner.shortName)
    .replaceAll('{{partner.seat}}', partner.seat);
}
const chen = manifest.cast.heroes.find((h) => h.id === 'chen');
const tang = manifest.cast.heroes.find((h) => h.id === 'tang');
const renderedChen = renderTemplate(manifest.acts[0].summary, chen, tang);
const renderedTang = renderTemplate(manifest.acts[0].summary, tang, chen);
const dualHeroOk =
  Boolean(chen && tang && chen.partnerId === 'tang' && tang.partnerId === 'chen') &&
  renderedChen.includes('陈一航') &&
  renderedChen.includes('唐悦') &&
  renderedTang.includes('唐悦') &&
  renderedTang.includes('陈一航') &&
  !renderedChen.includes('{{') &&
  !renderedTang.includes('{{');
assertCheck(
  '03-双主角切换与模板占位符渲染',
  dualHeroOk,
  `chen=${chen?.name}/${chen?.seat}, tang=${tang?.name}/${tang?.seat}`
);

// 4. 校验五步教学闭环、唯一 evidenceKey 与跳幕禁预填成绩
const loop = manifest.fiveStepLoop;
const stepKeys = ['prediction', 'coreAction', 'reproducibleErrorAndFix', 'businessImpact', 'deliverable'].map(
  (k) => loop[k]?.evidenceKey
);
const noJumpPreFill = manifest.acts.every(
  (a) =>
    a.jumpInPatch?.allowAutoReplayInRealEnv === false &&
    (!Array.isArray(a.jumpInPatch?.simulatedStatePatch?.completedSteps) ||
      a.jumpInPatch.simulatedStatePatch.completedSteps.length === 0)
);
assertCheck(
  '04-五步闭环与跳幕禁预填成绩',
  stepKeys.length === 5 && new Set(stepKeys.filter(Boolean)).size === 5 && noJumpPreFill,
  `evidenceKeys=${JSON.stringify(stepKeys)}, noJumpPreFill=${noJumpPreFill}`
);

// 5. 走真实正式插件挂载链（严禁手动灌 initSql！）：mountTool('db.ssms') -> labLogic.evaluatePluginResult -> runtime
const { createLessonLabLogic, SQL_PRESETS } = await import(pathToFileURL(path.join(__dirname, 'lab-logic.js')).href);
const { mountTool } = await import(
  pathToFileURL(path.join(REPO_ROOT, 'public/platform/plugins/database/index.js')).href
);
const { createLessonRuntime } = await import(
  pathToFileURL(path.join(REPO_ROOT, 'public/platform/shared/engine/lesson-runtime.js')).href
);

const labLogic = createLessonLabLogic({ manifest, heroId: 'chen', runMode: 'simulation' });
const runtime = createLessonRuntime({ manifest, labLogic });
let lastEval = null;

const handlePluginResult = (evt) => {
  // 每次从运行器取当前状态，保留工作台之外提交的预测和业务解释。
  const evaluated = labLogic.evaluatePluginResult(evt?.toolId || 'db.ssms', evt?.action || 'execute', evt, runtime.getState().labState);
  lastEval = evaluated;
  runtime.applyLabResult(manifest.lab.primaryToolId, evt?.action || 'execute', evaluated);
};

const wb = mountTool(null, manifest.lab.primaryToolId, {
  manifest,
  episodeId: 'E17',
  runMode: 'simulation',
  config: manifest.lab.config,
  runtime,
  onResult: handlePluginResult,
  onComputeResult: handlePluginResult,
});

// 5a. 首次打开零手工灌表，直接查询 Cooperative 确认初始 3 社存在（彻底消除 R2-01 208 缺表）
await wb.ensureSandbox();
const rInitCheck = await wb.runAction('execute', { sql: 'SELECT CoopID, CoopName FROM dbo.Cooperative ORDER BY CoopID;' });
const initRows = rInitCheck?.results?.[0]?.rows || [];
assertCheck(
  '05a-R2-01首次打开零手工灌表即具初始三社表',
  rInitCheck?.ok === true && initRows.length === 3 && initRows[2][0] === 'COOP_C',
  `ok=${rInitCheck?.ok}, rows=${JSON.stringify(initRows)}`
);

// 5b. 预测记录
const pred = runtime.recordPrediction('pred-miss-c');
assertCheck('05b-步骤1预测记录', pred?.ok === true && runtime.getState().labState.predictionChoice === 'pred-miss-c', `ok=${pred?.ok}`);

// 5c. 任意无关查询 SELECT 120+35 必须被拒绝且不写入核心证据
const rIrrelevant = await wb.runAction('execute', { sql: 'SELECT 120 + 35 AS SumVal;' });
const irrelevantRejected =
  lastEval?.ok === false &&
  lastEval?.errors?.some((e) => e.code === 'E17_ERR_IRRELEVANT_QUERY') &&
  !lastEval?.evidencePatch?.e17_core_sql_done;
assertCheck(
  '05c-R2-02无关查询(SELECT 120+35)必拒且无证据',
  rIrrelevant?.ok === true && irrelevantRejected,
  `evalOk=${lastEval?.ok}, err=${lastEval?.errors?.[0]?.code}`
);

// 5d. 执行错误 LEFT JOIN + WHERE 过滤（只剩 A/B 两社、均值 150），此时提交必须被拒绝！
const rTrap = await wb.runAction('execute', { sql: SQL_PRESETS.left_join_where_trap });
const trapRows = rTrap?.results?.[0]?.rows || [];
const submitWhileBroken = runtime.submitDeliverable('仅有错误查询尝试交接');
assertCheck(
  '05d-R2-02错误LEFT_JOIN+WHERE返回2行150元且提交必拒',
  trapRows.length === 2 &&
    lastEval?.ok === false &&
    lastEval?.metrics?.average === undefined &&
    lastEval?.outputs?.metrics?.average === 150 &&
    !submitWhileBroken?.ok,
  `trapRows=${trapRows.length}, avg=${lastEval?.outputs?.metrics?.average}, err=${lastEval?.errors?.[0]?.code}, submitBlocked=${!submitWhileBroken?.ok}`
);

// 5e. 等价正确查询写法 1（CTE + LEFT JOIN + COALESCE）
const rFixCte = await wb.runAction('execute', { sql: SQL_PRESETS.correct_cte_coalesce });
const cteMap = lastEval?.outputs?.byCoop || {};
assertCheck(
  '05e-R2-02修复后CTE+LEFT_JOIN+COALESCE查出100/200/0均值100',
  rFixCte?.ok === true &&
    lastEval?.ok === true &&
    cteMap.COOP_A === 100 &&
    cteMap.COOP_B === 200 &&
    cteMap.COOP_C === 0 &&
    lastEval?.outputs?.metrics?.average === 100 &&
    Boolean(lastEval?.evidencePatch?.e17_core_sql_done) &&
    Boolean(lastEval?.evidencePatch?.e17_error_and_fix_done),
  `byCoop=${JSON.stringify(cteMap)}, avg=${lastEval?.outputs?.metrics?.average}`
);

// 5f. 等价正确查询写法 2（相关标量子查询 + COALESCE，绝不只认一条 SQL 字符串！）
const equivScalarSql = `SELECT c.CoopID AS 合作社,
  COALESCE((
    SELECT SUM(oi.Quantity * oi.UnitPrice)
    FROM dbo.Product p
    INNER JOIN dbo.OrderItem oi ON p.ProductID = oi.ProductID
    INNER JOIN dbo.Orders o ON oi.OrderID = o.OrderID
    WHERE p.CoopID = c.CoopID AND o.Status = N'已支付'
      AND o.OrderTime >= '2026-10-01' AND o.OrderTime < '2026-11-01'
  ), 0) AS 月成交额
FROM dbo.Cooperative c
ORDER BY c.CoopID;`;
const rEquiv = await wb.runAction('execute', { sql: equivScalarSql });
assertCheck(
  '05f-R2-02等价相关标量子查询写法同样通过',
  rEquiv?.ok === true &&
    lastEval?.ok === true &&
    lastEval?.outputs?.byCoop?.COOP_A === 100 &&
    lastEval?.outputs?.byCoop?.COOP_B === 200 &&
    lastEval?.outputs?.byCoop?.COOP_C === 0,
  `equivByCoop=${JSON.stringify(lastEval?.outputs?.byCoop)}`
);

// 5g. 零成交回访名单 NOT EXISTS 唯一命中 COOP_C
const rZero = await wb.runAction('execute', { sql: SQL_PRESETS.zero_sales_not_exists });
assertCheck(
  '05g-R2-02零成交回访名单命中COOP_C',
  rZero?.ok === true &&
    lastEval?.ok === true &&
    lastEval?.outputs?.zeroCoopsReturned?.join(',') === 'COOP_C',
  `zeroList=${JSON.stringify(lastEval?.outputs?.zeroCoopsReturned)}`
);

// 5h. 业务影响说明校验（不完整必拒；完整通过并可完成最终交接）
const badImpact = labLogic.validateBusinessImpact('100元是对的');
const goodImpactText =
  '运营口径分母=2（已成交2社），均值150元；县助农办全量签约社口径分母=3，均值100元。WHERE 过滤漏掉了仅有取消单的山南合作社（COOP_C），应单列回访名单。';
const goodImpactCheck = labLogic.validateBusinessImpact(goodImpactText);
const impactRec = runtime.recordBusinessImpact(goodImpactText);
const finalSubmit = runtime.submitDeliverable('交接 2026-10 三社双口径月报与 COOP_C 零成交回访名单');
assertCheck(
  '05h-R2-02双口径业务说明校验与正式交接通过',
  !badImpact.ok && goodImpactCheck.ok && impactRec?.ok && finalSubmit?.ok,
  `badRejected=${!badImpact.ok}, impactOk=${impactRec?.ok}, submitOk=${finalSubmit?.ok}, msg=${finalSubmit?.message}`
);

wb.destroy();
runtime.destroy();

// 6. 交叉数据集（A=122, B=0, C=207）、含缺项/并列/重复集、NULL 陷阱、重复翻倍、零行分母=0 与改数据实时重算
const logic = createLessonLabLogic({ manifest, heroId: 'chen', runMode: 'simulation' });
let st = logic.getInitialState();

const dupRes = logic.compute('run_sql', { sql: SQL_PRESETS.duplicate_fanout_trap, datasetId: 'standard' }, st);
const nullRes = logic.compute('run_sql', { sql: SQL_PRESETS.null_avg_trap, datasetId: 'standard' }, st);
const altRes = logic.compute('switch_dataset', { datasetId: 'cross_alt', sql: SQL_PRESETS.correct_cte_coalesce }, st);
const altMap = Object.fromEntries((altRes.outputs.objects || []).map((r) => [r.CoopID, r.PaidAmount]));
const tieDupRes = logic.compute(
  'switch_dataset',
  { datasetId: 'cross_missing_tie_dup', sql: SQL_PRESETS.correct_cte_coalesce },
  st
);
const tieDupMap = Object.fromEntries((tieDupRes.outputs.objects || []).map((r) => [r.CoopID, r.PaidAmount]));
const zeroInner = logic.compute('run_sql', { sql: SQL_PRESETS.inner_join_150, datasetId: 'zero_all' }, st);
const zeroLeft = logic.compute('run_sql', { sql: SQL_PRESETS.correct_cte_coalesce, datasetId: 'zero_all' }, st);
const mutateRes = logic.compute(
  'mutate_orders',
  {
    datasetId: 'standard',
    updateOrderStatus: { orderId: 'O1703', status: '已支付' },
    sql: SQL_PRESETS.correct_cte_coalesce,
  },
  st
);
const mutMap = Object.fromEntries((mutateRes.outputs.objects || []).map((r) => [r.CoopID, r.PaidAmount]));

assertCheck(
  '06a-反例重复关联翻倍与NULL均值陷阱',
  !dupRes.ok &&
    dupRes.errors.some((e) => e.code === 'E17_ERR_DUPLICATE_FANOUT') &&
    !nullRes.ok &&
    nullRes.errors.some((e) => e.code === 'E17_ERR_NULL_NOT_COALESCED'),
  `dupErr=${dupRes.errors[0]?.code}, nullErr=${nullRes.errors[0]?.code}`
);
assertCheck(
  '06b-交叉数据集A=122/B=0/C=207与含缺项/并列/重复复核集',
  altRes.ok &&
    altMap.COOP_A === 122 &&
    altMap.COOP_B === 0 &&
    altMap.COOP_C === 207 &&
    tieDupRes.ok &&
    tieDupMap.COOP_A === 150 &&
    tieDupMap.COOP_B === 0 &&
    tieDupMap.COOP_C === 150 &&
    tieDupMap.COOP_D === 0,
  `alt=${JSON.stringify(altMap)}, tieDup=${JSON.stringify(tieDupMap)}`
);
assertCheck(
  '06c-零行边界(分母=0绝不替1)与改输入实时重算(C=60/均120)',
  zeroInner.outputs.rowCount === 0 &&
    zeroInner.outputs.metrics.denominator === 0 &&
    zeroInner.outputs.metrics.average === null &&
    zeroLeft.ok &&
    zeroLeft.outputs.metrics.average === 0 &&
    mutateRes.ok &&
    mutMap.COOP_C === 60 &&
    mutateRes.outputs.metrics.average === 120,
  `zeroInnerDenom=${zeroInner.outputs.metrics.denominator}, zeroInnerAvg=${zeroInner.outputs.metrics.average}, mutatedC=${mutMap.COOP_C}, mutatedAvg=${mutateRes.outputs.metrics.average}`
);

// 7. 零密钥与零真实学生隐私扫描
const logicSrc = fs.readFileSync(path.join(__dirname, 'lab-logic.js'), 'utf8');
const secretIssues = [...scanSensitive(manifest, 'manifest'), ...scanSensitive(logicSrc, 'lab-logic.js')];
assertCheck(
  '07-零密钥与零真实学生隐私扫描',
  secretIssues.length === 0,
  secretIssues.length === 0 ? '未检出任何疑似密钥或敏感隐私字段' : secretIssues.join('; ')
);

logic.destroy();

const failed = checks.filter((c) => !c.passed);
console.log(`\n[E17 R2 verify] 总结: ${checks.length - failed.length}/${checks.length} PASS`);
process.exitCode = failed.length === 0 ? 0 : 1;
