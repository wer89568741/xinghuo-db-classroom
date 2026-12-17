#!/usr/bin/env node
/**
 * E11《为什么一个电话要改八遍》单课独立契约与动态算法自测脚本
 * 运行：node public/platform/courses/E11/verify.mjs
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
assert.ok(fs.existsSync(manifestPath), 'E11 manifest.json 不存在');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

// 1. 通用契约校验
const check = validateLessonManifest(manifest);
assert.equal(check.valid, true, `manifest 契约校验失败: ${check.errors.join('; ')}`);
assert.equal(manifest.contractVersion, 'ag14.lesson.v1');
assert.equal(manifest.meta.episodeId, 'E11');
assert.equal(manifest.meta.pacing.hardCountdown, false);

// 2. 真实 SQL 适用性标注
assert.equal(manifest.realSql.applicability, 'not_applicable');
assert.ok(manifest.realSql.rationale.length >= 10);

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

// 5. lab-logic.js 动态实算、三类异常、FD 反例与修复、闭包/最小覆盖/候选码
const logic = createLessonLabLogic({ manifest, heroId: 'tang', runMode: 'sandbox' });
let state = logic.getInitialState();
assert.equal(state.rows.length, 10);

// 5a. 更新异常：仅改 O1101 的 COOP_A 电话，检测到矛盾号码
let res = logic.compute('trigger_update_anomaly', { coopId: 'COOP_A', newPhone: '0745-9999999', targetOrderIds: ['O1101'] }, state);
state = res.nextState;
assert.equal(res.ok, false);
assert.equal(res.errors[0].code, 'FD_VIOLATION_UPDATE_ANOMALY');
assert.ok(res.outputs.distinctPhones.includes('0745-9999999'));
assert.ok(res.outputs.distinctPhones.length >= 3);

// 5b. 插入异常：无订单新社 COOP_D（OrderID=null）被拒
res = logic.compute('trigger_insert_anomaly', { OrderID: null, ProductID: null, CoopID: 'COOP_D', CoopName: '辰溪助农社', CoopPhone: '0745-0000401' }, state);
state = res.nextState;
assert.equal(res.ok, false);
assert.equal(res.errors[0].code, 'PK_NULL_INSERT_ANOMALY');

// 5c. 删除异常：删除 O1110 后 COOP_C 彻底丢失
res = logic.compute('trigger_delete_anomaly', { orderId: 'O1110' }, state);
state = res.nextState;
assert.equal(res.ok, true);
assert.equal(res.outputs.remainingRows, 9);
assert.equal(res.outputs.coopRemainingRows, 0);
assert.equal(res.outputs.coopInfoLost, true);

// 5d. 重置宽表恢复 10 行
res = logic.compute('reset_table', {}, state);
state = res.nextState;
assert.equal(res.outputs.totalRows, 10);

// 5e. FD 反例与修复：ProductID -> UnitPrice 被 O1101(59)/O1107(55) 证伪；CustomerName -> CustomerID 被语义拦截
const badFd = logic.compute('test_fd', { lhs: ['ProductID'], rhs: 'UnitPrice' }, state);
state = badFd.nextState;
assert.equal(badFd.ok, false);
assert.equal(badFd.errors[0].code, 'FD_COUNTEREXAMPLE_FOUND');
assert.ok(badFd.outputs.violations.length > 0);

const semanticTrap = logic.compute('test_fd', { lhs: ['CustomerName'], rhs: 'CustomerID' }, state);
assert.equal(semanticTrap.ok, false);
assert.equal(semanticTrap.errors[0].code, 'FD_SEMANTIC_TRAP');

// 修复为完全函数依赖 (OrderID, ProductID) -> UnitPrice
res = logic.compute('test_fd', { lhs: ['OrderID', 'ProductID'], rhs: 'UnitPrice' }, state);
state = res.nextState;
assert.equal(res.ok, true);

// 5f. 动态重算闭包 X+（改变输入，输出真实变化）
const clProd = logic.compute('compute_closure', { attrs: ['ProductID'] }, state);
const clOrder = logic.compute('compute_closure', { attrs: ['OrderID'] }, state);
const clKey = logic.compute('compute_closure', { attrs: ['OrderID', 'ProductID'] }, state);
assert.equal(clProd.outputs.size, 7);
assert.equal(clOrder.outputs.size, 4);
assert.equal(clKey.outputs.size, 13);
assert.equal(clKey.outputs.coversAll13, true);
assert.equal(clProd.outputs.coversAll13, false);

// 5g. 最小覆盖 Fm = 11 条 & 候选码求解（含 Barcode 双候选码动态重算）
res = logic.compute('compute_minimal_cover', {}, state);
state = res.nextState;
assert.equal(res.ok, true);
assert.equal(res.outputs.minimalCount, 11);

res = logic.compute('find_candidate_keys', {}, state);
state = res.nextState;
assert.equal(res.ok, true);
assert.deepEqual(res.outputs.candidateKeys, [['OrderID', 'ProductID']]);

const multiKey = logic.compute('find_candidate_keys', {
  attributes: ['ProductID', 'Barcode', 'ProductName', 'CoopID'],
  fds: [
    { lhs: ['ProductID'], rhs: ['Barcode', 'ProductName', 'CoopID'] },
    { lhs: ['Barcode'], rhs: ['ProductID'] },
  ],
}, state);
assert.equal(multiKey.outputs.candidateKeys.length, 2, '改输入为含 Barcode 模式必须动态算出 2 个候选码');

// 5h. 提交诊断交付（反例退回 vs 正例通过）
const badDiag = logic.compute('submit_diagnostic', { blameStaffOnly: true, recommendsDecomposition: false }, state);
assert.equal(badDiag.ok, false);
res = logic.compute('submit_diagnostic', { blameStaffOnly: false, recommendsDecomposition: true }, state);
state = res.nextState;
assert.equal(res.ok, true);
assert.ok(res.evidencePatch.e11_core_anomalies?.passed);
assert.ok(res.evidencePatch.e11_fd_counterexample?.passed);
assert.ok(res.evidencePatch.e11_business_impact?.passed);
assert.ok(res.evidencePatch.e11_deliverable?.passed);

// 6. 跳幕补齐检查
for (const act of manifest.acts) {
  assert.equal(act.jumpInPatch.allowAutoReplayInRealEnv, false);
}
const jumpState = logic.getJumpInLabState('act-4', logic.getInitialState());
assert.equal(jumpState.checks.minimalCoverVerified, true);

// 7. 零敏感信息与 destroy()
const logicSrc = fs.readFileSync(path.join(__dirname, 'lab-logic.js'), 'utf8');
assert.equal(scanSensitive(manifest).length, 0);
assert.equal(scanSensitive(logicSrc).length, 0);
logic.destroy();
assert.equal(logic.compute('reset_table', {}, state).ok, false);

// 8. AG14-R2 正式插件 db.fd-norm 挂载链验证（mountTool -> labLogic -> runtime -> handoff）
{
  const plugLogic = createLessonLabLogic({ manifest, heroId: 'tang', runMode: 'simulation' });
  const runtime = createLessonRuntime({ manifest, labLogic: plugLogic, runMode: 'simulation' });
  const handleResult = (ev) => runtime.applyLabResult('db.fd-norm', 'plugin_compute', ev);
  const widget = mountTool(null, 'db.fd-norm', {
    manifest,
    episodeId: 'E11',
    runMode: 'simulation',
    config: manifest.lab.config,
    runtime,
    onResult: handleResult,
  });

  // 8a. 仅执行 reset 绝不产生证据，交接必拒
  widget.runAction('reset', {});
  assert.equal(runtime.submitDeliverable('未实操尝试交接').ok, false, '仅 reset 必须拒绝交接');

  // 8b. 通过正式插件依次复现更新/插入/删除异常与反例/无损分析
  widget.runAction('update_anomaly', {});
  widget.runAction('insert_anomaly', {});
  widget.runAction('delete_anomaly', {});
  widget.runAction('check_decomp', { mode: 'lossy' });
  widget.runAction('check_decomp', { mode: 'lossless' });
  widget.runAction('analyze_nf', {});

  runtime.recordPrediction('pred-lose-coop');
  assert.equal(runtime.recordBusinessImpact('唯一候选码为 (OrderID, ProductID)，存在部分依赖与传递依赖 ProductID->CoopID->CoopPhone，必须拆分独立表消除三类异常。').ok, true);
  const deliv = runtime.submitDeliverable('E11 宽表三类异常与函数依赖诊断交接');
  assert.equal(deliv.ok, true, `完整实操后交接应通过: ${deliv.message}`);
  widget.destroy();
  runtime.destroy();
  plugLogic.destroy();
}

console.log('[E11 verify] PASS - 契约、双主角、三类异常、FD反例、闭包/最小覆盖/候选码与正式db.fd-norm挂载链全部通过！');
