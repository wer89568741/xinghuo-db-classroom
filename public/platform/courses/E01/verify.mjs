#!/usr/bin/env node
/**
 * E01《入职报到与冲突纸单》独立契约与动态计算自测脚本
 * 运行：node public/platform/courses/E01/verify.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateLessonManifest, scanSensitive } from '../../../../work/antigravity/ag14-swarm/contracts/validate-manifest.mjs';
import { DATABASE_PLUGIN } from '../../plugins/database/index.js';
import { createLessonRuntime } from '../../shared/engine/lesson-runtime.js';
import { createLessonLabLogic } from './lab-logic.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MANIFEST_PATH = path.join(__dirname, 'manifest.json');
const LAB_LOGIC_PATH = path.join(__dirname, 'lab-logic.js');

let passed = 0;
const failures = [];

function assert(cond, label, detail = '') {
  if (cond) {
    passed += 1;
  } else {
    failures.push(`${label}${detail ? `: ${detail}` : ''}`);
  }
}

function renderTemplate(str, hero, partner) {
  return String(str || '')
    .replaceAll('{{hero.name}}', hero.name)
    .replaceAll('{{hero.shortName}}', hero.shortName || hero.name)
    .replaceAll('{{hero.seat}}', hero.seat)
    .replaceAll('{{partner.name}}', partner.name)
    .replaceAll('{{partner.shortName}}', partner.shortName || partner.name)
    .replaceAll('{{partner.seat}}', partner.seat);
}

// 1. manifest.json 契约与基础元信息校验
assert(fs.existsSync(MANIFEST_PATH), 'manifest.json 存在');
const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
const validation = validateLessonManifest(manifest);
assert(validation.valid, 'validateLessonManifest 通过', validation.errors.join(' | '));
assert(manifest.contractVersion === 'ag14.lesson.v1', 'contractVersion === ag14.lesson.v1');
assert(manifest.meta.episodeId === 'E01' && manifest.meta.lessonNo === 1, 'episodeId=E01, lessonNo=1');
assert(JSON.stringify(manifest.meta.tickets) === JSON.stringify(['T01']), 'tickets 精确为 ["T01"]');
assert(JSON.stringify(manifest.meta.knowledgePoints) === JSON.stringify(['K001', 'K002']), 'knowledgePoints 精确为 ["K001", "K002"]');
assert(manifest.meta.durationMinutes === 90, 'durationMinutes === 90');
assert(manifest.meta.pacing.firstHalfMinutes === 45 && manifest.meta.pacing.secondHalfMinutes === 45, '45+45 分钟节奏');
assert(manifest.meta.pacing.hardCountdown === false, 'hardCountdown === false');

const totalActMin = manifest.acts.reduce((sum, a) => sum + a.suggestedMinutes, 0);
const half1Min = manifest.acts.filter((a) => a.half === 1).reduce((sum, a) => sum + a.suggestedMinutes, 0);
const half2Min = manifest.acts.filter((a) => a.half === 2).reduce((sum, a) => sum + a.suggestedMinutes, 0);
assert(totalActMin === 90 && half1Min === 45 && half2Min === 45, '四幕时长精确合计 45+45=90 分钟', `actual=${half1Min}+${half2Min}=${totalActMin}`);

// 2. 真实 SQL 适用性标注与安全边界校验
assert(manifest.realSql.applicability === 'not_applicable', 'E01 realSql.applicability === not_applicable');
assert(manifest.realSql.rationale.length >= 20, 'E01 realSql.rationale 给出充分教学目标依据');
assert(manifest.realSql.sandboxLabel === '沙盒实算', 'E01 realSql.sandboxLabel === 沙盒实算');

// 3. 双主角切换与占位符渲染检查（陈一航 / 唐悦）
const chen = manifest.cast.heroes.find((h) => h.id === 'chen');
const tang = manifest.cast.heroes.find((h) => h.id === 'tang');
assert(Boolean(chen && tang), 'cast.heroes 包含陈一航与唐悦双主角');
assert(chen?.partnerId === 'tang' && tang?.partnerId === 'chen', '双主角 partnerId 互指');
assert(chen?.seat === 'A' && tang?.seat === 'B', '陈一航 A 桌 / 唐悦 B 桌');

const sampleActText = manifest.acts[0].summary;
const renderedChen = renderTemplate(sampleActText, chen, tang);
const renderedTang = renderTemplate(sampleActText, tang, chen);
assert(renderedChen.includes('陈一航') && renderedChen.includes('唐悦') && !renderedChen.includes('{{'), '陈一航视角占位符渲染无残留');
assert(renderedTang.includes('唐悦') && renderedTang.includes('陈一航') && !renderedTang.includes('{{'), '唐悦视角占位符渲染无残留');
assert(renderedChen !== renderedTang, '双主角渲染文本随所选主角真实切换');

// 4. 五步教学闭环与唯一 evidenceKey 检查
const loopKeys = ['prediction', 'coreAction', 'reproducibleErrorAndFix', 'businessImpact', 'deliverable'];
const seenKeys = new Set();
for (const k of loopKeys) {
  const step = manifest.fiveStepLoop[k];
  assert(Boolean(step && step.evidenceKey), `fiveStepLoop.${k}.evidenceKey 非空`);
  seenKeys.add(step.evidenceKey);
}
assert(seenKeys.size === 5, 'fiveStepLoop 5 个 evidenceKey 全部唯一');

// 5. lab-logic.js 动态计算、反例拦截、改输入重算、修复重试与双主角实测
for (const heroId of ['chen', 'tang']) {
  const logic = createLessonLabLogic({ manifest, heroId, runMode: 'simulation' });
  let state = logic.getInitialState();
  assert(state.heroId === heroId, `[${heroId}] 初始主角正确`);
  assert(state.partnerId === (heroId === 'chen' ? 'tang' : 'chen'), `[${heroId}] 初始邻座正确`);

  // 5.1 反例预测：立即补发 2 箱必须报错拦截
  const badPred = logic.compute('submit_prediction', { choiceId: 'reship_now' }, state);
  assert(badPred.ok === false, `[${heroId}] 预测选立即补发必须返回 ok=false`);
  assert(badPred.errors[0]?.code === 'ERR_E01_UNVERIFIED_RESHIP', `[${heroId}] 返回预期错误码 ERR_E01_UNVERIFIED_RESHIP`);
  state = badPred.nextState;

  // 5.2 反例预测：直接结单必须报错拦截
  const badClose = logic.compute('submit_prediction', { choiceId: 'close_complete' }, state);
  assert(badClose.ok === false && badClose.errors[0]?.code === 'ERR_E01_PREMATURE_CLOSE', `[${heroId}] 预测选直接结单触发 ERR_E01_PREMATURE_CLOSE`);
  state = badClose.nextState;

  // 5.3 修正预测：选择暂缓核对通过
  const okPred = logic.compute('submit_prediction', { choiceId: 'hold_and_verify' }, state);
  assert(okPred.ok === true && Boolean(okPred.evidencePatch.e01_prediction_done), `[${heroId}] 修正预测通过并产出 e01_prediction_done`);
  state = okPred.nextState;

  // 5.4 反例纸单操作：漏圈关键缺口必须失败且返回动态覆盖率
  const partialSlip = logic.compute('verify_slips', {
    markedTokens: ['coop_qty', 'wh_qty'],
    decision: 'hold_and_verify',
  }, state);
  assert(partialSlip.ok === false && partialSlip.errors[0]?.code === 'ERR_E01_INCOMPLETE_EVIDENCE', `[${heroId}] 漏圈关键缺口触发 ERR_E01_INCOMPLETE_EVIDENCE`);
  assert(partialSlip.outputs.coveragePercent === 25, `[${heroId}] 仅圈数量时动态覆盖率为 25%`, `actual=${partialSlip.outputs.coveragePercent}`);
  state = partialSlip.nextState;

  // 5.5 改变输入动态重算断言（变更纸单数量与勾选集合，结果必须真实变化）
  const changedInputSlip = logic.compute('verify_slips', {
    markedTokens: ['coop_qty', 'wh_qty', 'coop_missing_order_id', 'wh_remark_truck', 'wh_missing_signoff'],
    decision: 'hold_and_verify',
    coopBoxes: 8,
    warehouseBoxes: 3,
  }, state);
  assert(changedInputSlip.ok === true, `[${heroId}] 补齐关键证据并暂缓核对通过`);
  assert(changedInputSlip.outputs.apparentGap === 5, `[${heroId}] 改输入 8-3 动态重算差额=5`, `actual=${changedInputSlip.outputs.apparentGap}`);
  assert(changedInputSlip.outputs.coveragePercent === 100, `[${heroId}] 全类别圈选后动态覆盖率为 100%`, `actual=${changedInputSlip.outputs.coveragePercent}`);
  assert(Boolean(changedInputSlip.evidencePatch.e01_slips_verified && changedInputSlip.evidencePatch.e01_error_fixed), `[${heroId}] 修复后同时产出 e01_slips_verified 与 e01_error_fixed`);
  state = changedInputSlip.nextState;

  // 5.6 Excel 覆盖模拟：状态 0/1/2 动态表数据与单元格差分校验
  const ex0 = logic.compute('step_excel_overwrite', { step: 0 }, state);
  const ex1 = logic.compute('step_excel_overwrite', { step: 1 }, ex0.nextState);
  const ex2Bad = logic.compute('step_excel_overwrite', { step: 2, identifiedLostRow: 2, identifiedLostColumn: 'orderedBoxes' }, ex1.nextState);
  const ex2Ok = logic.compute('step_excel_overwrite', { step: 2, identifiedLostRow: 1, identifiedLostColumn: 'productName' }, ex2Bad.nextState);
  assert(ex0.outputs.totalBoxes === 7 && ex1.outputs.inconsistentProductIds.includes('P1'), `[${heroId}] Excel 状态 0/1 动态计算正确`);
  assert(ex2Bad.ok === false && ex2Bad.errors[0]?.code === 'ERR_E01_WRONG_DIFF_CELL', `[${heroId}] 指错丢失单元格被拦截`);
  assert(ex2Ok.ok === true && ex2Ok.outputs.totalBoxes === 9 && Boolean(ex2Ok.evidencePatch.e01_excel_overwrite_verified), `[${heroId}] 准确定位第 1 行 productName 丢失通过`);
  state = ex2Ok.nextState;

  // 5.7 SSMS 首次连接脱敏样本辨认（教学模拟）：误判 master 为安全必须拦截，全部辨认正确通过
  const ssmsBad = logic.compute('check_ssms_samples', {
    verdicts: {
      CONN_OK_01: { isSafe: true },
      CONN_ERR_01: { isSafe: true }, // 错误：把 master 判为安全
      CONN_ERR_02: { isSafe: false },
      CONN_ERR_03: { isSafe: false },
      CONN_ERR_04: { isSafe: false },
    },
  }, state);
  assert(ssmsBad.ok === false && ssmsBad.executionCategory === 'teaching-simulation', `[${heroId}] SSMS 误判 master 为安全被拦截且标为教学模拟`);

  const ssmsOk = logic.compute('check_ssms_samples', {
    verdicts: {
      CONN_OK_01: { isSafe: true },
      CONN_ERR_01: { isSafe: false, reasonCode: 'version_not_dbname' },
      CONN_ERR_02: { isSafe: false, reasonCode: 'master_forbidden' },
      CONN_ERR_03: { isSafe: false, reasonCode: 'engine_missing_or_stopped' },
      CONN_ERR_04: { isSafe: false, reasonCode: 'credential_leak' },
    },
  }, ssmsBad.nextState);
  assert(ssmsOk.ok === true && ssmsOk.executionLabel === '教学模拟' && Boolean(ssmsOk.evidencePatch.e01_ssms_samples_verified), `[${heroId}] SSMS 5 组脱敏样本全对通过`);
  state = ssmsOk.nextState;

  // 5.8 业务影响解释（含 QA-E01-001 sk-proj_ 脱敏拦截）
  const secretImpact = logic.compute('explain_business_impact', {
    selectedPoints: ['no_blind_reship', 'batch_semantics'],
    summaryText: '测试误贴密钥 sk-proj_abc1234567890XYZ_99',
  }, state);
  assert(secretImpact.ok === false && secretImpact.errors[0]?.code === 'ERR_E01_SECRET_DETECTED', `[${heroId}] QA-E01-001 业务解释拦截 sk-proj_ 格式密钥`);

  const impactBad = logic.compute('explain_business_impact', { selectedPoints: ['no_blind_reship'] }, state);
  const impactOk = logic.compute('explain_business_impact', {
    selectedPoints: ['no_blind_reship', 'batch_semantics', 'lost_update_dbms'],
    summaryText: '先核共同订单号与分车批次，再以 DBMS 防止共享台账静默覆盖。',
  }, impactBad.nextState);
  assert(impactBad.ok === false && impactBad.errors[0]?.code === 'ERR_E01_IMPACT_INCOMPLETE', `[${heroId}] 业务影响要点不足 2 条被拦截`);
  assert(impactOk.ok === true && Boolean(impactOk.evidencePatch.e01_business_impact_explained), `[${heroId}] 业务影响解释通过`);
  state = impactOk.nextState;

  // 5.9 工作交接回信：sk-proj_ 密钥 / 虚报实测 / 缺维度必须拦截，完整三问通过
  const secretReply = logic.compute('submit_handover_reply', {
    knownFact: '合作社写 5 箱，仓库写 3 箱（附 sk-proj_abc1234567890XYZ_99）',
    unverifiedAssumption: '假设两张单是同一订单',
    missingField: '共同订单号',
    questions: [
      '这两张单是否是同一张订单号和同一位陈老师？',
      '本车已发完是否指分车发货，还有第二车吗？',
      '陈老师实际签收了几箱，有没有签收凭据？',
    ],
    decision: 'hold_and_verify',
    envStatus: 'pending_lab_verification',
  }, state);
  assert(secretReply.ok === false && secretReply.errors[0]?.code === 'ERR_E01_SECRET_DETECTED', `[${heroId}] QA-E01-001 回信草稿拦截 sk-proj_ 格式密钥`);
  const dishonestReply = logic.compute('submit_handover_reply', {
    knownFact: '合作社写 5 箱，仓库写 3 箱',
    unverifiedAssumption: '假设两张单是同一订单',
    missingField: '共同订单号',
    questions: [
      '这两张单是否是同一张订单号和同一位陈老师？',
      '本车已发完是否指分车发货，还有第二车吗？',
      '陈老师实际签收了几箱，有没有签收凭据？',
    ],
    decision: 'hold_and_verify',
    envStatus: 'claimed_live_verified',
  }, state);
  assert(dishonestReply.ok === false && dishonestReply.errors[0]?.code === 'ERR_E01_HONESTY_VIOLATION', `[${heroId}] 虚报实库实测触发 ERR_E01_HONESTY_VIOLATION`);

  const incompleteReply = logic.compute('submit_handover_reply', {
    knownFact: '合作社写 5 箱，仓库写 3 箱',
    unverifiedAssumption: '假设两张单是同一订单',
    missingField: '共同订单号',
    questions: ['到底少没少发两箱？'],
    decision: 'hold_and_verify',
    envStatus: 'pending_lab_verification',
  }, state);
  assert(incompleteReply.ok === false && incompleteReply.errors[0]?.code === 'ERR_E01_HANDOVER_INCOMPLETE', `[${heroId}] 核实问题不足且缺维度触发 ERR_E01_HANDOVER_INCOMPLETE`);

  const okReply = logic.compute('submit_handover_reply', {
    knownFact: '9月8日桥头合作社纸条记 5 箱，仓库登记记 3 箱且备注本车已发完',
    unverifiedAssumption: '默认两张纸单属于同一位陈老师的同一笔订单且整单只发一车',
    missingField: '共同订单号与签收凭据',
    questions: [
      '合作社 5 箱与仓库 3 箱是否属于同一张订单号、同一位陈老师？',
      '仓库备注“本车已发完”是指整单发完，还是分车发货另有第二车？',
      '收货人陈老师实际签收了几箱，是否有签收凭据？',
    ],
    decision: 'hold_and_verify',
    envStatus: 'pending_lab_verification',
  }, state);
  assert(okReply.ok === true && Boolean(okReply.evidencePatch.e01_handover_sent), `[${heroId}] 完整三问回信交接通过`);

  // 验证 validateEvidence 全部 5 步通过
  const allEvidence = {
    ...okPred.evidencePatch,
    ...changedInputSlip.evidencePatch,
    ...impactOk.evidencePatch,
    ...okReply.evidencePatch,
  };
  for (const stepKey of loopKeys) {
    const ev = logic.validateEvidence(stepKey, okReply.nextState, allEvidence);
    assert(ev.passed === true, `[${heroId}] validateEvidence(${stepKey}) 通过`, ev.reason);
  }

  // 验证 destroy() 后不再接受计算
  logic.destroy();
  const afterDestroy = logic.compute('submit_prediction', { choiceId: 'hold_and_verify' }, okReply.nextState);
  assert(afterDestroy.ok === false && afterDestroy.errors[0]?.code === 'ERR_E01_DESTROYED', `[${heroId}] destroy() 卸载生效`);
}

// 5.10 正式插件挂载链验证：mountTool('db.conflict-slips') -> createLessonRuntime -> lab-logic.js -> submitDeliverable
{
  const plugLogic = createLessonLabLogic({ manifest, heroId: 'chen', runMode: 'simulation' });
  const runtime = createLessonRuntime({
    manifest,
    labLogic: plugLogic,
    heroId: 'chen',
    runMode: 'simulation',
    persist: false,
  });
  let lastCallback = null;
  const toolInst = DATABASE_PLUGIN.mountTool(null, manifest.lab.primaryToolId, {
    manifest,
    episodeId: 'E01',
    config: manifest.lab.config,
    runtime,
    labLogic: plugLogic,
    onResult(payload) {
      lastCallback = payload;
      runtime.applyLabResult(manifest.lab.primaryToolId, payload?.action || 'plugin_compute', payload);
    },
  });

  // 初始状态禁止提前交接
  const early = runtime.submitDeliverable('未核查直接交接');
  assert(early.ok === false, '正式链初始未核查交接必须被拒绝');

  // 预测 + 散管模式触发越权反例 -> 交接必须被拒绝
  runtime.recordPrediction(manifest.fiveStepLoop.prediction.choices[0].id);
  toolInst.runAction('test_role_action', { role: 'warehouse', op: 'update_price' });
  assert(Boolean(lastCallback && lastCallback.toolId === 'db.conflict-slips'), 'mountTool 回调携带 db.conflict-slips');
  runtime.recordBusinessImpact('两张纸单存在 5 箱与 3 箱表观差额且缺少共同订单号，不能盲目补发 2 箱，必须保留原始纸单先核实三问。');
  const submitOnErr = runtime.submitDeliverable('散管越权未拦截时强行交接');
  assert(submitOnErr.ok === false, '散管越权反例未修正前提交交接必须被拒绝');

  // 保留原始 5箱 vs 3箱 纸单未篡改，切入集中 DBMS 受控模式并验证权限拦截 -> 产出证据并成功交接
  toolInst.runAction('set_mode', { mode: 'central_dbms' });
  toolInst.runAction('test_role_action', { role: 'warehouse', op: 'update_price' });
  const keepQtys = (toolInst.getState().sources || []).flatMap((s) => (s.rows || []).map((r) => r.qty)).sort((a, b) => a - b);
  assert(keepQtys[0] === 3 && keepQtys[1] === 5, '保留原始纸单 3 箱 vs 5 箱未篡改');
  const submitOk = runtime.submitDeliverable('保留原始 5 箱与 3 箱冲突纸单，不擅自改平原单，已列三问交老周回电核实。');
  assert(submitOk.ok === true, '保留原始冲突纸单并在集中模式完成核查后正式链交接通过', submitOk.message || '');

  toolInst.destroy();
  runtime.destroy();
}

// 6. 教师跳幕补齐检查
const jumpLogic = createLessonLabLogic({ manifest, heroId: 'chen', runMode: 'simulation' });
for (const act of manifest.acts) {
  assert(act.jumpInPatch.allowAutoReplayInRealEnv === false, `act ${act.id} allowAutoReplayInRealEnv === false`);
  const patched = jumpLogic.getJumpInLabState(act.id, jumpLogic.getInitialState());
  assert(patched && typeof patched === 'object', `getJumpInLabState(${act.id}) 返回合法状态对象`);
}
const jumpAct4 = jumpLogic.getJumpInLabState('act-4', jumpLogic.getInitialState());
assert(jumpAct4.slipVerified === true && jumpAct4.excelDiffVerified === true && jumpAct4.ssmsVerified === true, '跳入 act-4 正确补齐前置模拟状态');
jumpLogic.destroy();

// 7. 零敏感信息检查（manifest + lab-logic.js 原文）
const sensitiveIssues = scanSensitive(manifest, 'E01/manifest.json', []);
const logicSource = fs.readFileSync(LAB_LOGIC_PATH, 'utf8');
if (/sk-[a-zA-Z0-9_-]{16,}/.test(logicSource)) {
  sensitiveIssues.push('lab-logic.js 检测到疑似明文密钥');
}
assert(sensitiveIssues.length === 0, '零敏感信息与明文密钥检查通过', sensitiveIssues.join(' | '));

if (failures.length > 0) {
  console.error(`[E01 verify] FAILED (${failures.length} 项失败，${passed} 项通过):`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}

console.log(`[E01 verify] PASS (${passed}/${passed} 项断言全部通过；覆盖契约、双主角、正反例、动态重算、Excel覆盖、SSMS脱敏样本、三问回信与跳幕补齐)`);
process.exit(0);
