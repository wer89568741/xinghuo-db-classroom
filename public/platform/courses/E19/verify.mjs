/**
 * E19《游标》独立契约与游标生命周期/集合对账动态重算自测脚本
 * 运行：node public/platform/courses/E19/verify.mjs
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
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'manifest.json'), 'utf8'));

// 1. 契约校验 + 真实 SQL 标注 + 无陆工越界
const validation = validateLessonManifest(manifest);
assert.equal(validation.valid, true, `manifest 契约校验失败:\n${validation.errors.join('\n')}`);
assert.equal(manifest.meta.episodeId, 'E19');
assert.equal(manifest.realSql.applicability, 'applicable_pending_live');
assert.equal(manifest.meta.pacing.hardCountdown, false);
assert.equal(manifest.lab.primaryToolId, 'db.cursor-stepper');
assert.equal(manifest.cast.npcs.some((n) => n.id === 'lu'), false, 'E19 不得出现陆工');

// 2. 双主角验证
const chen = manifest.cast.heroes.find((h) => h.id === 'chen');
const tang = manifest.cast.heroes.find((h) => h.id === 'tang');
assert.ok(chen && tang);
assert.equal(chen.partnerId, 'tang');
assert.equal(tang.partnerId, 'chen');

// 3. 游标完整五步生命周期 + 反例复现修复 + 集合式替代逐行一致性 + 动态重算验证
const logic = createLessonLabLogic({ manifest, heroId: 'chen', runMode: 'sandbox' });
let state = logic.getInitialState();

// 3.1 预测
const pred = logic.compute('submit_prediction', { choiceId: 'pred-e19-correct' }, state);
assert.equal(pred.ok, true);
state = pred.nextState;

// 3.2 DECLARE → OPEN → 3 次 FETCH NEXT (@@FETCH_STATUS=0) → 第 4 次 EOF (-1)
let r = logic.compute('declare_cursor', {}, state);
assert.equal(r.ok, true);
assert.equal(r.outputs.cursorStatus, 'DECLARED');
state = r.nextState;

// 3.3 复现反例 A：未 CLOSE/DEALLOCATE 再次 DECLARE 必须报 Msg 16915
const leak16915 = logic.compute('declare_cursor', {}, state);
assert.equal(leak16915.ok, false);
assert.equal(leak16915.errors[0].code, 'SQL_16915_CURSOR_ALREADY_EXISTS');
state = leak16915.nextState;

// 继续 OPEN 并逐行 FETCH NEXT
r = logic.compute('open_cursor', {}, state);
assert.equal(r.ok, true);
assert.equal(r.outputs.pointerIndex, -1);
state = r.nextState;

const f1 = logic.compute('fetch_next', {}, state);
assert.equal(f1.ok, true);
assert.equal(f1.outputs.fetchStatus, 0);
assert.deepEqual(f1.outputs.currentRow, { CoopID: 'COOP_A', CoopName: '桥头合作社', GrossAmount: 177, RefundAmount: 0, NetAmount: 177 });
state = f1.nextState;

const f2 = logic.compute('fetch_next', {}, state);
assert.equal(f2.ok, true);
assert.equal(f2.outputs.fetchStatus, 0);
assert.deepEqual(f2.outputs.currentRow, { CoopID: 'COOP_B', CoopName: '青溪合作社', GrossAmount: 39, RefundAmount: 39, NetAmount: 0 });
state = f2.nextState;

const f3 = logic.compute('fetch_next', {}, state);
assert.equal(f3.ok, true);
assert.equal(f3.outputs.fetchStatus, 0);
assert.deepEqual(f3.outputs.currentRow, { CoopID: 'COOP_C', CoopName: '山南合作社', GrossAmount: 88, RefundAmount: 0, NetAmount: 88 });
state = f3.nextState;

const f4 = logic.compute('fetch_next', {}, state);
assert.equal(f4.ok, true);
assert.equal(f4.outputs.fetchStatus, -1);
assert.equal(f4.outputs.loopTerminated, true);
state = f4.nextState;

// 3.4 CLOSE → DEALLOCATE 完整释放并产出核心证据
const cls = logic.compute('close_cursor', {}, state);
assert.equal(cls.ok, true);
assert.equal(cls.outputs.cursorStatus, 'CLOSED');
state = cls.nextState;

const dealloc = logic.compute('deallocate_cursor', {}, state);
assert.equal(dealloc.ok, true);
assert.equal(dealloc.outputs.cursorStatus, 'DEALLOCATED');
assert.equal(dealloc.outputs.completedFullLifecycle, true);
assert.ok(dealloc.evidencePatch.e19_core_cursor_lifecycle);
state = dealloc.nextState;

// 修复验证：DEALLOCATE 后再次 DECLARE 成功
const redeclareOk = logic.compute('declare_cursor', {}, state);
assert.equal(redeclareOk.ok, true);

// 3.5 复现反例 B：漏尾 FETCH NEXT 死循环
const loopBug = logic.compute('simulate_missing_tail_fetch', {}, state);
assert.equal(loopBug.ok, false);
assert.equal(loopBug.errors[0].code, 'E19_CURSOR_INFINITE_LOOP');
state = loopBug.nextState;

// 3.6 集合式 SQL 替代写法：先核对单笔 O1901（157 退 39 得 118），再核对全池（304 退 39 得 265），并测试 INNER JOIN 反例
const setO1901 = logic.compute('run_set_based_sql', { orderFilter: 'O1901' }, state);
assert.equal(setO1901.ok, true);
assert.equal(setO1901.outputs.grossTotal, 157);
assert.equal(setO1901.outputs.refundTotal, 39);
assert.equal(setO1901.outputs.netTotal, 118);

const innerBug = logic.compute('run_set_based_sql', { useInnerJoinRefund: true }, state);
assert.equal(innerBug.ok, false);
assert.equal(innerBug.errors[0].code, 'E19_INNER_JOIN_DROPPED_COOPS');
assert.equal(innerBug.outputs.rowCount, 1);

const setAll = logic.compute('run_set_based_sql', {}, state);
assert.equal(setAll.ok, true);
assert.equal(setAll.outputs.grossTotal, 304);
assert.equal(setAll.outputs.refundTotal, 39);
assert.equal(setAll.outputs.netTotal, 265);
state = setAll.nextState;

// 3.7 游标与集合式 SQL 逐行核对一致性
const cmp = logic.compute('compare_cursor_vs_set', {}, state);
assert.equal(cmp.ok, true);
assert.equal(cmp.outputs.exactMatch, true);
assert.equal(cmp.outputs.rowCount, 3);
assert.ok(cmp.evidencePatch.e19_error_fix_cursor_and_set_match);
state = cmp.nextState;

// 3.8 改输入动态重算：新增一笔 COOP_C (P3) 退货 20 元，集合式重算 COOP_C 净额由 88 变为 68（总净额 245）
const dynRefund = logic.compute('add_refund', { orderId: 'O1902', productId: 'P3', refundAmount: 20 }, state);
const setDyn = logic.compute('run_set_based_sql', {}, dynRefund.nextState);
assert.equal(setDyn.outputs.rows.find((x) => x.CoopID === 'COOP_C').NetAmount, 68);
assert.equal(setDyn.outputs.netTotal, 245);

// 3.9 业务影响与工作交接
const impactOk = logic.compute(
  'submit_business_impact',
  { explanation: '汇总统计与批量 UPDATE 必须优先采用集合式 SQL 避免 RBAR 逐行开销；仅在逐行调用存储过程做异常隔离时用游标兜底并确保成对释放。' },
  state
);
assert.equal(impactOk.ok, true);
state = impactOk.nextState;

const delivOk = logic.compute(
  'submit_deliverable',
  { handoffText: '已核平 O1901（净额 118：COOP_A=118, COOP_B=0）与两单三社全池（净额 265），游标与集合逐行一致，已登记 10 元优惠分摊尾差留待工单 08（E20）处理。' },
  state
);
assert.equal(delivOk.ok, true);

// 4. 跳幕与销毁检查
for (const act of manifest.acts) {
  assert.equal(act.jumpInPatch.allowAutoReplayInRealEnv, false);
  assert.ok(logic.getJumpInLabState(act.id, logic.getInitialState()));
}
logic.destroy();

// 5. AG14-R2 正式插件挂载链实测（mountTool db.cursor-stepper -> evaluatePluginResult -> runtime -> handoff）
{
  const labLogic2 = createLessonLabLogic({ manifest, heroId: 'chen', runMode: 'simulation' });
  const runtime = createLessonRuntime({ manifest, labLogic: labLogic2 });
  const onPluginResult = (payload) => {
    runtime.applyLabResult(manifest.lab.primaryToolId, 'plugin_compute', payload);
  };
  const widget = mountTool(null, manifest.lab.primaryToolId, {
    manifest,
    episodeId: 'E19',
    runMode: 'simulation',
    config: manifest.lab.config,
    runtime,
    onResult: onPluginResult,
    onComputeResult: onPluginResult,
  });

  assert.equal(runtime.recordPrediction('pred-e19-correct').ok, true);
  assert.equal(widget.getState().rows.length, 3);

  // 未执行前提交交接必被拒
  assert.equal(runtime.submitDeliverable('未执行游标试图直接交接').ok, false);

  // 反例：未 OPEN 直接 FETCH_NEXT 被拦截（记录反例复现）
  const errFetch = widget.runAction('fetch_next');
  assert.equal(errFetch.ok, false);
  assert.equal(runtime.submitDeliverable('只触发反例未完成游标释放').ok, false);

  // 正常驱动完整游标生命周期：OPEN -> 3x FETCH (0) -> EOF (-1) -> CLOSE -> DEALLOCATE
  assert.equal(widget.runAction('open').ok, true);
  assert.equal(widget.runAction('fetch_next').fetchStatus, 0);
  assert.equal(widget.runAction('fetch_next').fetchStatus, 0);
  assert.equal(widget.runAction('fetch_next').fetchStatus, 0);
  assert.equal(widget.runAction('fetch_next').fetchStatus, -1);

  // 反例：未 CLOSE 直接 DEALLOCATE 被拦截
  assert.equal(widget.runAction('deallocate').ok, false);

  // 修复：先 CLOSE 再 DEALLOCATE + 运行集合式 SQL 对照
  assert.equal(widget.runAction('close').ok, true);
  const deallocRes = widget.runAction('deallocate');
  assert.equal(deallocRes.ok, true);
  assert.equal(deallocRes.lifecycleComplete, true);
  assert.equal(deallocRes.matchesSetQuery, true);

  const setRes = widget.runAction('run_set_query');
  assert.equal(setRes.ok, true);
  assert.equal(setRes.setTotals.net, 265);

  // 业务影响与交接通过
  assert.equal(
    runtime.recordBusinessImpact('集合式 LEFT JOIN + GROUP BY 与游标结果完全一致（265 元），批量更新必须优先集合式避免 RBAR 逐行开销；仅在逐行调用存储过程或异常隔离时用游标兜底并成对释放。').ok,
    true
  );
  const deliv = runtime.submitDeliverable('核平 O1901=118 与全池三社=265，完成游标释放与集合一致核对，沉淀工单 08 样本。');
  assert.equal(deliv.ok, true, deliv.message);
  assert.ok(deliv.handoff?.evidence?.e19_core_cursor_lifecycle);
  assert.ok(deliv.handoff?.evidence?.e19_error_fix_cursor_and_set_match);

  widget.destroy();
  runtime.destroy();
}

console.log('[E19 verify.mjs] ALL CHECKS PASSED (contract + 5-step cursor lifecycle + 16915/infinite-loop + set-based match + R2 mountTool->runtime->handoff chain)');
