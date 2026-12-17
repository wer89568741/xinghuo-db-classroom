#!/usr/bin/env node
/**
 * AG14 E04《实验一 · E-R 图转关系模型》单课契约与动态实算自测脚本
 * 运行方式：node public/platform/courses/E04/verify.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateLessonManifest, scanSensitive } from '../../../../work/antigravity/ag14-swarm/contracts/validate-manifest.mjs';
import { DATABASE_PLUGIN } from '../../plugins/database/index.js';
import { createLessonLabLogic, STANDARD_ER_MODEL } from './lab-logic.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let passed = 0;
const failures = [];

function assert(cond, msg) {
  if (cond) {
    passed += 1;
  } else {
    failures.push(msg);
  }
}

function renderTemplate(str, hero, partner) {
  return String(str || '')
    .replace(/\{\{hero\.name\}\}/g, hero.name)
    .replace(/\{\{hero\.shortName\}\}/g, hero.shortName || hero.name)
    .replace(/\{\{hero\.seat\}\}/g, hero.seat)
    .replace(/\{\{partner\.name\}\}/g, partner.name)
    .replace(/\{\{partner\.shortName\}\}/g, partner.shortName || partner.name)
    .replace(/\{\{partner\.seat\}\}/g, partner.seat);
}

// 1. manifest.json 读取与 AG14 v1 通用契约校验
const manifestPath = path.join(__dirname, 'manifest.json');
assert(fs.existsSync(manifestPath), 'manifest.json 存在');
const manifestRaw = fs.readFileSync(manifestPath, 'utf8');
const manifest = JSON.parse(manifestRaw);

const contractRes = validateLessonManifest(manifest);
assert(contractRes.valid, `AG14 统一契约校验通过: ${contractRes.errors.join(' | ')}`);
assert(manifest.contractVersion === 'ag14.lesson.v1', 'contractVersion 为 ag14.lesson.v1');
assert(manifest.meta.episodeId === 'E04' && manifest.meta.lessonNo === 4, 'episodeId=E04 且 lessonNo=4');
assert(manifest.meta.tickets.includes('T01') && manifest.meta.knowledgePoints.includes('K171'), '工单 T01 与知识点 K171 精确匹配');
assert(manifest.meta.pacing.hardCountdown === false, 'pacing.hardCountdown === false');
assert(
  manifest.meta.pacing.firstHalfMinutes === 45 &&
    manifest.meta.pacing.secondHalfMinutes === 45 &&
    manifest.meta.durationMinutes === 90,
  '节奏严格为 45+45=90 分钟'
);
const actsMinutes = manifest.acts.reduce((s, a) => s + a.suggestedMinutes, 0);
assert(actsMinutes === 90, `全部幕次建议时长之和为 90 分钟（实际 ${actsMinutes}）`);

// 2. 真实 SQL 适用性与安全红线检查
assert(manifest.realSql.applicability === 'not_applicable', 'E04 明确标注 realSql.applicability = not_applicable');
assert(manifest.realSql.rationale.length >= 10, 'E04 写明不适用真实 SQL 的教学目标依据');
assert(manifest.realSql.sandboxLabel === '沙盒实算', 'realSql.sandboxLabel 为 沙盒实算');

// 3. 双主角（陈一航 / 唐悦）切换与占位符渲染验证
const chen = manifest.cast.heroes.find((h) => h.id === 'chen');
const tang = manifest.cast.heroes.find((h) => h.id === 'tang');
assert(Boolean(chen && tang), 'cast.heroes 包含陈一航(chen)与唐悦(tang)双主角');
assert(chen.partnerId === 'tang' && tang.partnerId === 'chen', '双主角 partnerId 互为邻座');
assert(chen.seat === 'A' && tang.seat === 'B', '双主角工位 A/B 正确');

const sampleMailBody = manifest.apps.mail.inbox[0].body;
const renderedForChen = renderTemplate(sampleMailBody, chen, tang);
const renderedForTang = renderTemplate(sampleMailBody, tang, chen);
assert(renderedForChen.includes('一航') && !renderedForChen.includes('{{'), '陈一航视角占位符渲染无残留');
assert(renderedForTang.includes('唐悦') && !renderedForTang.includes('{{'), '唐悦视角占位符渲染无残留');
assert(renderedForChen !== renderedForTang, '切换双主角时邮件称呼真实变化');

// 4. 五步闭环与交接验收台对齐检查
const loopKeys = [
  manifest.fiveStepLoop.prediction.evidenceKey,
  manifest.fiveStepLoop.coreAction.evidenceKey,
  manifest.fiveStepLoop.reproducibleErrorAndFix.evidenceKey,
  manifest.fiveStepLoop.businessImpact.evidenceKey,
  manifest.fiveStepLoop.deliverable.evidenceKey,
];
assert(new Set(loopKeys).size === 5, 'fiveStepLoop 5 个 evidenceKey 全部唯一非空');
const handoffKeys = new Set(manifest.apps.handoffDesk.checklist.map((c) => c.evidenceKey));
for (const k of loopKeys) {
  assert(handoffKeys.has(k), `handoffDesk.checklist 包含闭环证据键 ${k}`);
}

// 5. lab-logic.js 正反例、改输入重算与修复闭环全量实测
const lab = createLessonLabLogic({ manifest, heroId: 'chen', runMode: 'sandbox' });
let state = lab.getInitialState();
const evidence = {};

// 5.1 预测步骤（反例与正例）
const badPred = lab.compute('submit_prediction', { choiceId: '' }, state);
assert(badPred.ok === false && badPred.errors[0]?.code === 'ERR_INVALID_PREDICTION', '空预测被拦截');
const predRes = lab.compute('submit_prediction', { choiceId: 'overflow_and_cross_col' }, state);
assert(predRes.ok === true && Boolean(predRes.evidencePatch.e04_prediction_done), '合法预测提交成功并产出证据');
state = predRes.nextState;
Object.assign(evidence, predRes.evidencePatch);

// 5.2 反例 1：初始组织架构树（未拆 M:N）报错拦截
const orgTreeRes = lab.compute('convert_er', {}, state);
assert(
  orgTreeRes.ok === false && orgTreeRes.errors.some((e) => e.code === 'ERR_MN_NOT_SPLIT'),
  '反例 1（未拆 M:N 组织架构图）被动态检验器以 ERR_MN_NOT_SPLIT 拦截'
);
state = orgTreeRes.nextState;

// 5.3 反例 2：Orders 硬塞重复列报错拦截
const repeatRes = lab.compute('test_anti_pattern', { presetId: 'repeat_columns' }, state);
assert(
  repeatRes.ok === false && repeatRes.errors.some((e) => e.code === 'ERR_REPEAT_COLUMNS'),
  '反例 2（Orders 重复列）被动态检验器以 ERR_REPEAT_COLUMNS 拦截'
);
state = repeatRes.nextState;

// 5.4 反例 3：OrderItem 漏设复合主码（仅 OrderID 单列主码）报错拦截一单多品
const missingPkRes = lab.compute('test_anti_pattern', { presetId: 'missing_composite_pk' }, state);
assert(
  missingPkRes.ok === false && missingPkRes.errors.some((e) => e.code === 'ERR_MISSING_COMPOSITE_PK'),
  '反例 3（OrderItem 仅 OrderID 单列主码）在一单多品写入时以 ERR_MISSING_COMPOSITE_PK 拦截'
);

// 5.5 反例 4：OrderItem 仅 ProductID 单列主码报错拦截一品多单
const singleProdPkRes = lab.compute(
  'convert_er',
  {
    erModel: {
      ...STANDARD_ER_MODEL,
      schemaOverrides: { OrderItem: { primaryKey: ['ProductID'] } },
    },
  },
  state
);
assert(
  singleProdPkRes.ok === false && singleProdPkRes.errors.some((e) => e.code === 'ERR_MISSING_COMPOSITE_PK'),
  '反例 4（OrderItem 仅 ProductID 单列主码）在一品多单写入时以 ERR_MISSING_COMPOSITE_PK 拦截'
);

// 5.6 反例 5：OrderItem 漏存 UnitPrice 触发 391 vs 371 偏差拦截
const missingPriceRes = lab.compute('test_anti_pattern', { presetId: 'missing_unitprice' }, state);
assert(
  missingPriceRes.ok === false &&
    missingPriceRes.errors.some((e) => e.code === 'ERR_MISSING_UNITPRICE') &&
    missingPriceRes.outputs.metrics.o0401.effectiveTotal === 391,
  '反例 5（漏存 UnitPrice）触发 ERR_MISSING_UNITPRICE 且复算错账 391 元'
);

// 5.7 反例 6：漏设外码触发 ERR_BROKEN_FK
const missingFkRes = lab.compute(
  'convert_er',
  {
    erModel: {
      ...STANDARD_ER_MODEL,
      schemaOverrides: { OrderItem: { foreignKeys: [] } },
    },
  },
  state
);
assert(
  missingFkRes.ok === false && missingFkRes.errors.some((e) => e.code === 'ERR_BROKEN_FK'),
  '反例 6（OrderItem 漏设外码）触发 ERR_BROKEN_FK'
);

// 5.8 修复后正例通过：改为标准五表关系模式
const fixedRes = lab.compute('convert_er', { erModel: STANDARD_ER_MODEL }, state);
assert(fixedRes.ok === true, `修正为五表关系模式后动态检验通过: ${JSON.stringify(fixedRes.errors)}`);
assert(fixedRes.outputs.schemas.length === 5, '转换输出恰好 5 张关系模式');
assert(fixedRes.outputs.metrics.validFkCount === 4, '4 条外码参照全部闭合');
assert(fixedRes.outputs.metrics.o0401.historicalTotal === 371, 'O0401 历史成交总额动态实算为 371 元');
assert(fixedRes.outputs.metrics.o0401.currentPriceTotal === 391, 'O0401 现价对照金额为 391 元');
assert(fixedRes.outputs.metrics.o0402.historicalTotal === 216, 'O0402 历史成交总额为 216 元');
assert(fixedRes.outputs.metrics.p1Metrics.totalBoxes === 8, 'P1 跨两单累计 8 箱');
assert(Boolean(fixedRes.evidencePatch.e04_er_convert_passed), '产出 e04_er_convert_passed 证据');
assert(Boolean(fixedRes.evidencePatch.e04_counterexample_fixed), '前置报错后修复自动产出 e04_counterexample_fixed 证据');
state = fixedRes.nextState;
Object.assign(evidence, fixedRes.evidencePatch);

// 5.9 改输入真实重算断言（证明绝非硬编码固定返回 371/8）
const dynamicItems = [
  ...manifest.lab.config.sampleData.orderItems,
  { OrderID: 'O0401', ProductID: 'P3', Quantity: 2, UnitPrice: 39 }, // O0401 动态加购第 3 种水果 P3 (+78元)
];
const recalcRes = lab.compute(
  'convert_er',
  {
    erModel: STANDARD_ER_MODEL,
    customOrderItems: dynamicItems,
    priceOverrides: { P1: 65 }, // P1 现价动态改为 65 元
  },
  state
);
assert(recalcRes.ok === true, '五表模式无缝支持 O0401 动态加购第 3 种水果 P3');
assert(
  recalcRes.outputs.metrics.o0401.distinctProducts === 3 &&
    recalcRes.outputs.metrics.o0401.historicalTotal === 449 &&
    recalcRes.outputs.metrics.o0401.currentPriceTotal === 499,
  `改输入真实重算成功：O0401 3种水果历史总额=${recalcRes.outputs.metrics.o0401.historicalTotal}(期望449), 现价=${recalcRes.outputs.metrics.o0401.currentPriceTotal}(期望499)`
);

// 5.9.1 非法数值输入防御（非数字/负值拦截，避免 NaN）
const badNumericRes = lab.compute(
  'convert_er',
  {
    erModel: STANDARD_ER_MODEL,
    customOrderItems: [{ OrderID: 'O0401', ProductID: 'P1', Quantity: 'abc', UnitPrice: -5 }],
  },
  state
);
assert(
  badNumericRes.ok === false && badNumericRes.errors.some((e) => e.code === 'ERR_INVALID_NUMERIC_INPUT'),
  '非法数值输入（Quantity="abc" / UnitPrice=-5）被 ERR_INVALID_NUMERIC_INPUT 拦截'
);

// 5.10 业务影响解释（缺要点拦截 + 完整通过）
const badImpact = lab.compute('submit_business_impact', { explanation: '拆表很好' }, state);
assert(badImpact.ok === false && badImpact.errors[0]?.code === 'ERR_INCOMPLETE_BUSINESS_IMPACT', '不完整业务影响解释被拦截');
const goodImpact = lab.compute(
  'submit_business_impact',
  {
    explanation:
      'OrderItem 通过复合主码支持一单多品和一品多单（P1 两单共 8 箱），UnitPrice 冻结 O0401 历史总额 371 元避免涨价错算为 391 元；多批发货（首车 3 箱 + 次车 2 箱）不在五表内，单列 Shipment 扩展边界并向仓库核实。',
  },
  state
);
assert(goodImpact.ok === true && Boolean(goodImpact.evidencePatch.e04_business_impact_explained), '完整业务影响解释通过');
state = goodImpact.nextState;
Object.assign(evidence, goodImpact.evidencePatch);

// 5.11 交接提交（缺边界拦截 + 完整交接通过）
const noBoundaryDeliver = lab.compute('submit_deliverable', { evidence, includeMultiBatchBoundary: false }, state);
assert(noBoundaryDeliver.ok === false && noBoundaryDeliver.errors[0]?.code === 'ERR_MISSING_BOUNDARY_NOTE', '漏标多批发货边界被拦截');
const deliverRes = lab.compute('submit_deliverable', { evidence, includeMultiBatchBoundary: true }, state);
assert(deliverRes.ok === true && Boolean(deliverRes.evidencePatch.e04_handover_submitted), '完整交接提交成功');
Object.assign(evidence, deliverRes.evidencePatch);

for (const step of ['prediction', 'coreAction', 'reproducibleErrorAndFix', 'businessImpact', 'deliverable']) {
  const v = lab.validateEvidence(step, deliverRes.nextState, evidence);
  assert(v.passed === true, `validateEvidence(${step}) 通过`);
}

// 6. 正式插件挂载链实测（DATABASE_PLUGIN.mountTool('db.er-mapper') -> evaluatePluginResult -> 错例拦截 -> 修复通过）
{
  const chainLab = createLessonLabLogic({ manifest, heroId: 'chen', runMode: 'sandbox' });
  let chainState = chainLab.getInitialState();
  const chainEvidence = {};
  let lastEval = null;

  const toolHost = DATABASE_PLUGIN.mountTool(null, 'db.er-mapper', {
    manifest,
    episodeId: 'E04',
    heroId: 'chen',
    config: manifest.lab.config,
    onResult: (payload) => {
      lastEval = chainLab.evaluatePluginResult(payload.toolId, payload.action, payload, chainState);
      chainState = lastEval.nextState;
      Object.assign(chainEvidence, lastEval.evidencePatch || {});
    },
  });

  // 刚挂载（初始 convert）不得自动放行核心证据
  assert(!chainEvidence.e04_er_convert_passed, '插件初始挂载不自动授予 e04_er_convert_passed');

  // 触发真实反例：不拆中间表 + 插入一单多品被拒
  toolHost.runAction('set_mn_bridge', { useBridge: false });
  assert(lastEval?.ok === false && !chainEvidence.e04_er_convert_passed, '正式插件不拆 M:N 触发真实报错且不给通过证据');
  toolHost.runAction('insert_sample_item', { orderId: 'O101', productId: 'P3', qty: 2, dealPrice: 28 });
  assert(lastEval?.ok === false && !chainEvidence.e04_counterexample_fixed, '未拆表写入一单多品被正式插件拒绝');

  // 触发反例：历史成交价放错到 Product 导致漂移
  toolHost.runAction('set_deal_price_location', { location: 'Product' });
  assert(lastEval?.ok === false && lastEval?.outputs?.priceAudit?.priceDistortion !== 0, '正式插件 DealPrice 放错位置触发历史价漂移报错');

  // 仅错例状态下提交交接必须被拒绝
  const errDeliver = chainLab.compute('submit_deliverable', { evidence: chainEvidence, includeMultiBatchBoundary: true }, chainState);
  assert(errDeliver.ok === false, '仅触发错例未修复时交接提交必须被拒绝');

  // 逐项修复：启用 M:N 拆 OrderItem + 冻结 DealPrice + 合法写入一单多品
  toolHost.runAction('set_mn_bridge', { useBridge: true });
  toolHost.runAction('set_deal_price_location', { location: 'OrderItem' });
  toolHost.runAction('insert_sample_item', { orderId: 'O101', productId: 'P3', qty: 2, dealPrice: 28 });
  assert(lastEval?.ok === true, '正式插件修复并写入一单多品后通过校验');
  assert(Boolean(chainEvidence.e04_er_convert_passed), '正式插件回调产出 e04_er_convert_passed');
  assert(Boolean(chainEvidence.e04_counterexample_fixed), '正式插件回调在先错后修后产出 e04_counterexample_fixed');

  toolHost.destroy();
  chainLab.destroy();
}

// 7. 教师跳幕补齐检查
for (const act of manifest.acts) {
  assert(act.jumpInPatch.allowAutoReplayInRealEnv === false, `${act.id} jumpInPatch.allowAutoReplayInRealEnv === false`);
  const jumped = lab.getJumpInLabState(act.id, lab.getInitialState());
  assert(Boolean(jumped && Array.isArray(jumped.schemas)), `${act.id} getJumpInLabState 返回合法状态`);
}
lab.destroy();

// 7. 零敏感信息与零绝对路径检查
const secIssues = scanSensitive(manifest, 'manifest', []);
assert(secIssues.length === 0, `零敏感隐私/密钥字段: ${secIssues.join('; ')}`);
const logicRaw = fs.readFileSync(path.join(__dirname, 'lab-logic.js'), 'utf8');
for (const [name, txt] of [
  ['manifest.json', manifestRaw],
  ['lab-logic.js', logicRaw],
]) {
  assert(!/sk-[a-zA-Z0-9]{16,}/.test(txt), `${name} 无明文 API Key`);
  assert(!/(?<!\d)1[3-9]\d{9}(?!\d)/.test(txt), `${name} 无真实手机号`);
  assert(!/([A-Za-z]:\\|file:\/\/\/[A-Za-z]:)/.test(txt), `${name} 无本机绝对路径`);
}

if (failures.length > 0) {
  console.error(`[E04 verify FAIL] 通过 ${passed} 项，失败 ${failures.length} 项：`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}

console.log(`[E04 verify PASS] 全部 ${passed} 项单课契约与正反例动态实算校验通过！`);
