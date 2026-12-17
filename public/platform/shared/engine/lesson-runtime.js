/**
 * AG14 全平台统一单课运行引擎（零学科硬编码、零角色姓名硬编码）
 *
 * 职责：
 * - 统一驱动任意符合 ag14.lesson.v1 契约的课程（E01–E24、非数据库扩展插件等）；
 * - 打通「用户操作 → 学科插件计算结果 → 单课 lab-logic.js 真实判定 → 证据写入 → 业务影响校验 → 交接提交与导出 → 刷新续讲恢复」完整闭环；
 * - 严禁把任意无关 SQL（如 SELECT 120+35）、纯点击或跳幕补齐当作正式成绩；
 * - 管理双主角与邻座切换、{{hero.*}}/{{partner.*}} 实时模板插值；
 * - 严格实现 F7 安静模式（仅静音，不锁操作与提问）与 F8 完全暂停（冻结计时与新提交，已提交异步任务/SQL继续完成并在恢复时同步）；
 * - 切课或退出时通过 lifecycle-guard 彻底释放定时器、事件监听、音频与子模块，保证零残留。
 */

import { platformBus } from '../../core/platform-bus.js';
import { createLifecycleGuard } from '../../core/lifecycle-guard.js';
import { createLocalReservationAdapter } from '../../core/school-reservation.js';
import { resolveHeroPair, renderTemplateText, renderTemplateDeep } from '../../core/lesson-loader.js';

const UNKNOWN_ACTION_RE = /UNKNOWN_ACTION|未知动作|不支持的操作|unsupported.*action/i;
const SENSITIVE_VALUE_RE = /(?:sk-[a-zA-Z0-9_-]{16,}|Bearer\s+[a-zA-Z0-9._-]{16,})/gi;

function sanitizeText(val) {
  if (typeof val !== 'string') return val;
  return val.replace(SENSITIVE_VALUE_RE, '[已脱敏]');
}

function isUnknownActionResult(res) {
  if (!res || res.ok) return false;
  const errCode = String(res.errors?.[0]?.code || '');
  const errMsg = String(res.errors?.[0]?.message || res.businessMessage || '');
  return UNKNOWN_ACTION_RE.test(errCode) || UNKNOWN_ACTION_RE.test(errMsg);
}

function extractRowsSummary(result) {
  if (!result || typeof result !== 'object') return { rowCount: 0, sampleRows: [] };
  const firstSet = Array.isArray(result.results) && result.results.length
    ? result.results[result.results.length - 1]
    : (Array.isArray(result.resultSets) && result.resultSets.length
      ? result.resultSets[result.resultSets.length - 1]
      : null);
  const rows = Array.isArray(firstSet?.rows)
    ? firstSet.rows
    : (Array.isArray(result.rows)
      ? result.rows
      : (Array.isArray(result.outputs?.rows) ? result.outputs.rows : []));
  return {
    rowCount: rows.length,
    sampleRows: rows.slice(0, 6),
  };
}

export function createLessonRuntime({
  manifest,
  labLogic = null,
  bus = platformBus,
  mode = 'official',
  runMode = 'simulation',
  initialSnapshot = null,
  initialHeroId = null,
  initialStage = 1,
  startMode = 'opening',
  quiet = false,
  paused = false,
  onStateChange = () => {},
} = {}) {
  if (!manifest || !manifest.meta) {
    throw new Error('[lesson-runtime] valid ag14.lesson.v1 manifest is required');
  }

  const lifecycle = createLifecycleGuard(`lesson:${manifest.meta.episodeId}`);
  const busScope = bus.createScope();
  const reservation = createLocalReservationAdapter();

  const acts = Array.isArray(manifest.acts) ? manifest.acts : [];
  const initialPair = resolveHeroPair(manifest, initialSnapshot?.hero || initialHeroId);
  const initialLabState = labLogic?.getInitialState ? labLogic.getInitialState() : {};

  function buildInitialVfs() {
    const rawFiles = Array.isArray(manifest.desktop?.vfs?.files) ? manifest.desktop.vfs.files : [];
    return {
      driveLabel: manifest.desktop?.vfs?.virtualDriveLabel || '模拟工作盘 (V:)',
      folders: Array.isArray(manifest.desktop?.vfs?.folders) ? manifest.desktop.vfs.folders.map((f) => ({ ...f })) : [],
      files: rawFiles.map((f) => ({ ...f, isVirtual: f.isVirtual !== false })),
      recycleBin: [],
    };
  }

  const state = {
    courseId: manifest.meta.courseId,
    episodeId: manifest.meta.episodeId,
    mode,
    runMode: mode === 'rehearsal' ? 'simulation' : (runMode === 'real' ? 'real' : 'simulation'),
    phase: startMode === 'resume' && initialSnapshot?.phase
      ? initialSnapshot.phase
      : startMode === 'jump'
        ? 'desktop'
        : 'opening',
    openingPage: 1,
    actIndex: startMode === 'resume' && Number.isFinite(initialSnapshot?.step)
      ? Math.max(0, Math.min(Math.max(0, acts.length - 1), Number(initialSnapshot.step) - 1))
      : startMode === 'jump'
        ? Math.max(0, Math.min(Math.max(0, acts.length - 1), Number(initialStage || 1) - 1))
        : 0,
    heroId: initialPair.hero.id,
    hero: initialPair.hero,
    partner: initialPair.partner,
    elapsedSeconds: Number(initialSnapshot?.seconds || 0),
    quiet: Boolean(quiet),
    paused: Boolean(paused),
    evidence: initialSnapshot?.evidence && typeof initialSnapshot.evidence === 'object'
      ? { ...initialSnapshot.evidence }
      : {},
    labState: initialSnapshot?.labState && typeof initialSnapshot.labState === 'object'
      ? { ...initialLabState, ...initialSnapshot.labState }
      : initialLabState,
    mailReplies: initialSnapshot?.mailReplies && typeof initialSnapshot.mailReplies === 'object'
      ? { ...initialSnapshot.mailReplies }
      : {},
    operationLog: Array.isArray(initialSnapshot?.operationLog)
      ? initialSnapshot.operationLog.slice(-50)
      : [],
    chatLog: [],
    deliveredChatIds: new Set(),
    vfs: buildInitialVfs(),
    completedHandbookChecks: new Set(Array.isArray(initialSnapshot?.completedHandbookChecks) ? initialSnapshot.completedHandbookChecks : []),
    jumpInNotice: null,
    lastLabResult: null,
    inFlightTasks: new Map(),
    deferredSyncResults: [],
    eventSeq: 0,
    lastDedupKey: '',
    lastDedupAt: 0,
    destroyed: false,
  };

  function getTemplateCtx() {
    return { hero: state.hero, partner: state.partner, meta: manifest.meta };
  }

  function renderText(text) {
    return renderTemplateText(text, getTemplateCtx());
  }

  function renderObj(obj) {
    return renderTemplateDeep(obj, getTemplateCtx());
  }

  function getCurrentAct() {
    return acts[state.actIndex] || acts[0] || null;
  }

  function seedActChatMessages(actId) {
    const rawMsgs = Array.isArray(manifest.apps?.chat?.messages) ? manifest.apps.chat.messages : [];
    for (const msg of rawMsgs) {
      if (state.deliveredChatIds.has(msg.id)) continue;
      if (msg.triggerOn === 'event') continue;
      if (!msg.actId || msg.actId === actId) {
        state.deliveredChatIds.add(msg.id);
        state.chatLog.push({
          ...msg,
          text: renderText(msg.text),
          deliveredAt: new Date().toISOString(),
        });
      }
    }
  }

  function pushDynamicChatMessage({ channelId = null, senderRoleId = 'system', text, mood = 'info' }) {
    const defaultChannel = manifest.apps?.chat?.channels?.[0]?.id || 'main';
    const entry = {
      id: `dyn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      channelId: channelId || defaultChannel,
      senderRoleId,
      text: renderText(text),
      mood,
      deliveredAt: new Date().toISOString(),
    };
    state.chatLog.push(entry);
    busScope.emit('app:chat-send', { channelId: entry.channelId, message: entry });
    return entry;
  }

  function triggerEventChatMessages(eventKey) {
    if (!eventKey) return;
    const rawMsgs = Array.isArray(manifest.apps?.chat?.messages) ? manifest.apps.chat.messages : [];
    for (const msg of rawMsgs) {
      if (msg.triggerEvent === eventKey && !state.deliveredChatIds.has(msg.id)) {
        state.deliveredChatIds.add(msg.id);
        const entry = {
          ...msg,
          text: renderText(msg.text),
          deliveredAt: new Date().toISOString(),
        };
        state.chatLog.push(entry);
        busScope.emit('app:chat-send', { channelId: entry.channelId, message: entry });
      }
    }
  }

  function recordEvidence(key, payload = {}, meta = {}) {
    if (!key || state.destroyed) return;
    const isJumpPatch = Boolean(payload && typeof payload === 'object' && payload.autoPatchedOnJumpIn);
    const entry = {
      key,
      recordedAt: new Date().toISOString(),
      executionCategory: meta.executionCategory || manifest.lab?.executionCategory || 'teaching-simulation',
      executionLabel: meta.executionLabel || manifest.realSql?.sandboxLabel || '教学模拟',
      passed: isJumpPatch ? false : (meta.passed !== false),
      autoPatchedOnJumpIn: isJumpPatch,
      label: meta.label || '',
      detail: meta.detail || '',
      payload,
    };
    state.evidence[key] = entry;
    reservation.recordAudit({
      courseId: state.courseId,
      episodeId: state.episodeId,
      action: `evidence:${key}`,
      executionCategory: entry.executionCategory,
    });
    busScope.emit('lesson:evidence-updated', {
      evidenceKey: key,
      entry,
      summary: getFiveStepStatus(),
    });
  }

  function getFiveStepStatus() {
    const loop = manifest.fiveStepLoop || {};
    const keys = [
      { id: 'prediction', label: '预测', key: loop.prediction?.evidenceKey },
      { id: 'coreAction', label: '核心操作', key: loop.coreAction?.evidenceKey },
      { id: 'reproducibleErrorAndFix', label: '错误与修正', key: loop.reproducibleErrorAndFix?.evidenceKey },
      { id: 'businessImpact', label: '业务影响解释', key: loop.businessImpact?.evidenceKey },
      { id: 'deliverable', label: '工作交付', key: loop.deliverable?.evidenceKey },
    ];
    const items = keys.map((item) => {
      const ev = item.key ? (state.evidence[item.key] || null) : null;
      // 跳幕补齐项（autoPatchedOnJumpIn）不得冒充本轮实操成绩
      const done = Boolean(ev && ev.passed !== false && !ev.autoPatchedOnJumpIn);
      return {
        ...item,
        done,
        entry: ev,
      };
    });
    const completedCount = items.filter((i) => i.done).length;
    return {
      total: items.length,
      completedCount,
      allDone: completedCount === items.length,
      items,
    };
  }

  function getSnapshot() {
    const act = getCurrentAct();
    return {
      courseId: state.courseId,
      episodeId: state.episodeId,
      phase: state.phase,
      openingPage: state.openingPage,
      step: state.actIndex + 1,
      totalSteps: acts.length,
      actId: act?.id || '',
      stageTitle: act ? renderText(act.title) : '',
      hero: state.heroId,
      partner: state.partner?.id || null,
      seconds: state.elapsedSeconds,
      quiet: state.quiet,
      paused: state.paused,
      mode: state.mode,
      runMode: state.runMode,
      fiveStep: getFiveStepStatus(),
      evidence: { ...state.evidence },
      labState: state.labState,
      mailReplies: { ...state.mailReplies },
      operationLog: state.operationLog.slice(-50),
      completedHandbookChecks: Array.from(state.completedHandbookChecks),
      inFlightCount: state.inFlightTasks.size,
      jumpInNotice: state.jumpInNotice,
    };
  }

  function emitSnapshot() {
    if (state.destroyed) return;
    onStateChange(getSnapshot());
  }

  // 弹性 45+45 计时器（绝无硬性倒计时自动切幕）
  lifecycle.setInterval(() => {
    if (state.destroyed || state.paused) return;
    state.elapsedSeconds += 1;
    busScope.emit('lesson:tick', {
      elapsedSeconds: state.elapsedSeconds,
      firstHalfMinutes: manifest.meta.pacing?.firstHalfMinutes || 45,
      secondHalfMinutes: manifest.meta.pacing?.secondHalfMinutes || 45,
    });
    if (state.elapsedSeconds % 10 === 0) {
      emitSnapshot();
    }
  }, 1000);

  function setPhase(nextPhase) {
    if (state.destroyed) return;
    state.phase = nextPhase;
    busScope.emit('lesson:phase-changed', { phase: nextPhase });
    emitSnapshot();
  }

  function setOpeningPage(pageNum) {
    if (state.destroyed) return;
    state.openingPage = pageNum === 2 ? 2 : 1;
    emitSnapshot();
  }

  function setHero(nextHeroId) {
    if (state.destroyed) return;
    const pair = resolveHeroPair(manifest, nextHeroId);
    state.heroId = pair.hero.id;
    state.hero = pair.hero;
    state.partner = pair.partner;
    busScope.emit('lesson:hero-changed', {
      heroId: state.heroId,
      hero: state.hero,
      partner: state.partner,
    });
    emitSnapshot();
  }

  function setRunMode(nextRunMode) {
    if (state.destroyed) return;
    const target = state.mode === 'rehearsal' ? 'simulation' : (nextRunMode === 'real' ? 'real' : 'simulation');
    state.runMode = target;
    busScope.emit('lesson:runmode-changed', { runMode: state.runMode });
    emitSnapshot();
  }

  function jumpToAct(targetIndexOrStep, { isJumpIn = true } = {}) {
    if (state.destroyed || !acts.length) return null;
    const idx = Math.max(0, Math.min(acts.length - 1, Number(targetIndexOrStep)));
    state.actIndex = idx;
    const act = acts[idx];
    const patch = act?.jumpInPatch || null;

    if (isJumpIn && patch) {
      if (state.runMode === 'real') {
        // 安全铁律：真实环境严禁自动补跑任何写操作
        state.jumpInNotice = patch.realEnvNotice
          || '真实环境模式下跳幕禁止自动补跑前置写操作；如需快速演示前置状态，请切换回教学模拟模式或按手册手工确认。';
      } else {
        state.jumpInNotice = renderText(patch.recapText || `已跳转至第 ${idx + 1} 幕并补齐模拟前置演示状态（不计作本轮实操成绩）。`);
        const simPatch = patch.simulatedStatePatch || {};
        if (Array.isArray(simPatch.completedSteps)) {
          for (const key of simPatch.completedSteps) {
            if (!state.evidence[key]) {
              recordEvidence(key, { autoPatchedOnJumpIn: true, actId: act.id }, {
                executionCategory: 'teaching-simulation',
                executionLabel: '教学模拟（跳幕演示，不计成绩）',
                passed: false,
              });
            }
          }
        }
        if (labLogic?.getJumpInLabState) {
          state.labState = labLogic.getJumpInLabState(act.id, state.labState);
        } else if (simPatch.labStatePatch && typeof simPatch.labStatePatch === 'object') {
          state.labState = { ...state.labState, ...simPatch.labStatePatch };
        }
      }
    } else {
      state.jumpInNotice = null;
    }

    seedActChatMessages(act.id);
    if (act.location === 'office' && state.phase === 'opening') {
      state.phase = 'office';
    } else if (act.location === 'desktop' && state.phase === 'opening') {
      state.phase = 'desktop';
    }

    busScope.emit('lesson:act-changed', {
      actId: act.id,
      actIndex: idx,
      act: renderObj(act),
      isJumpIn,
      runMode: state.runMode,
      jumpInNotice: state.jumpInNotice,
    });
    emitSnapshot();
    return act;
  }

  function recordPrediction(choiceId) {
    if (state.paused) return { ok: false, blockedByPause: true, message: '课堂已按 F8 暂停，恢复后再提交预测。' };
    const pred = manifest.fiveStepLoop?.prediction;
    if (!pred) return { ok: false, message: '当前课次未配置预测环节' };
    const choice = (pred.choices || []).find((c) => c.id === choiceId);
    if (!choice) return { ok: false, message: '未找到对应预测选项' };

    // 若单课 lab-logic.js 维护预测状态，同步通知它（如 submit_prediction / record_prediction）
    if (labLogic && typeof labLogic.compute === 'function') {
      for (const actName of ['submit_prediction', 'record_prediction']) {
        try {
          const r = labLogic.compute(actName, { choiceId: choice.id, choice: choice.id, prediction: choice.id }, state.labState);
          if (r && typeof r.then !== 'function' && !isUnknownActionResult(r)) {
            if (r.nextState && typeof r.nextState === 'object') state.labState = r.nextState;
            break;
          }
        } catch {
          // ignore
        }
      }
    }

    recordEvidence(pred.evidenceKey, {
      choiceId: choice.id,
      label: renderText(choice.label),
      isRecommended: Boolean(choice.isRecommended),
      feedback: renderText(choice.feedback || ''),
    }, {
      executionCategory: 'teaching-simulation',
      executionLabel: '教学模拟',
      label: `预测：${renderText(choice.label)}`,
      detail: renderText(choice.feedback || ''),
    });
    emitSnapshot();
    return {
      ok: true,
      choice: renderObj(choice),
      feedback: renderText(choice.feedback || ''),
    };
  }

  function unwrapPluginPayload(toolId, action, rawPayload) {
    if (rawPayload && typeof rawPayload === 'object' && rawPayload.result && typeof rawPayload.result === 'object') {
      const inner = rawPayload.result;
      const sql = rawPayload.sql ?? inner.sql ?? rawPayload.input?.sql ?? inner.input?.sql ?? null;
      const input = rawPayload.input ?? inner.input ?? null;
      return {
        toolId: rawPayload.toolId || toolId,
        action: rawPayload.action || action,
        sql: typeof sql === 'string' ? sql : null,
        input: input && typeof input === 'object' ? input : null,
        result: inner,
        eventId: rawPayload.eventId || null,
      };
    }
    const sql = rawPayload?.sql ?? rawPayload?.input?.sql ?? null;
    const input = rawPayload?.input ?? null;
    return {
      toolId: rawPayload?.toolId || toolId,
      action: rawPayload?.action || action,
      sql: typeof sql === 'string' ? sql : null,
      input: input && typeof input === 'object' ? input : null,
      result: rawPayload || {},
      eventId: rawPayload?.eventId || null,
    };
  }

  function invokeLabLogicEvaluation(unwrapped) {
    if (!labLogic) return null;
    const { toolId, action, sql, input, result } = unwrapped;
    const hasExistingPatch = result.evidencePatch && typeof result.evidencePatch === 'object' && Object.keys(result.evidencePatch).length > 0;
    if (hasExistingPatch) return null;

    const evalPayload = {
      ...(input || {}),
      toolId,
      pluginAction: action,
      sql: sql || undefined,
      pluginResult: result,
      result,
      results: result.results || result.resultSets || [],
      rows: extractRowsSummary(result).sampleRows,
      allRows: (Array.isArray(result.results) && result.results.length ? result.results[result.results.length - 1]?.rows : result.rows) || [],
      outputs: result.outputs || {},
      ok: Boolean(result.ok),
      errors: Array.isArray(result.errors) ? result.errors : [],
      datasetId: state.labState?.activeDatasetId || state.labState?.datasetId || undefined,
    };

    // 优先调用 R2 标准插件结果判定钩子 evaluatePluginResult（兼容含默认参数的 4 参 (toolId, action, payload, state) 与 2 参 (payload, state) 两种签名）
    if (typeof labLogic.evaluatePluginResult === 'function') {
      try {
        const fnSrc = Function.prototype.toString.call(labLogic.evaluatePluginResult);
        const paramMatch = fnSrc.match(/^[^(]*\(([^)]*)\)/);
        const params = paramMatch ? paramMatch[1].split(',').map((s) => s.trim()).filter(Boolean) : [];
        const firstParam = params[0] || '';
        const isPositional4 = params.length >= 3 || /^tool/i.test(firstParam);
        const res = isPositional4
          ? labLogic.evaluatePluginResult(toolId, action, evalPayload, state.labState)
          : labLogic.evaluatePluginResult(evalPayload, state.labState, state);
        if (res) {
          if (typeof res.then === 'function') {
            return res.then((resolved) => (isUnknownActionResult(resolved) ? null : resolved)).catch(() => null);
          }
          if (!isUnknownActionResult(res)) return res;
        }
      } catch (err) {
        console.warn('[lesson-runtime] evaluatePluginResult error:', err?.message || err);
      }
    }

    if (typeof labLogic.compute !== 'function') return null;

    // 按优先级依次探测单课 lab-logic.compute() 动作名（严格不硬编码任何课号）
    const candidates = [];
    if (action && action !== 'plugin_compute' && action !== 'inspect') {
      candidates.push(action);
    }
    if (sql && !candidates.includes('run_sql')) {
      candidates.push('run_sql');
    }
    if (!candidates.includes('evaluate_plugin_result')) {
      candidates.push('evaluate_plugin_result');
    }
    if (!candidates.includes('plugin_compute')) {
      candidates.push('plugin_compute');
    }

    for (const cand of candidates) {
      try {
        const res = labLogic.compute(cand, evalPayload, state.labState);
        if (!res) continue;
        if (typeof res.then === 'function') {
          return res.then((resolved) => (isUnknownActionResult(resolved) ? null : resolved)).catch(() => null);
        }
        if (!isUnknownActionResult(res)) {
          return res;
        }
      } catch {
        // 尝试下一候选动作
      }
    }
    return null;
  }

  function commitEvaluatedResult(unwrapped, evalRes, seq) {
    if (state.destroyed) return unwrapped.result;
    // 防陈旧异步结果覆盖更新状态
    if (seq < state.eventSeq && evalRes && !evalRes.evidencePatch) return unwrapped.result;

    const { toolId, action, sql, result } = unwrapped;
    const effective = evalRes || result;
    const rowsInfo = extractRowsSummary(result);

    if (effective.nextState && typeof effective.nextState === 'object') {
      state.labState = effective.nextState;
    }
    if (result?.sandboxSnapshot && typeof result.sandboxSnapshot === 'object') {
      state.labState = { ...(state.labState || {}), __sandboxSnapshot: result.sandboxSnapshot };
    }

    const combined = {
      ...result,
      evaluatedByLessonLogic: Boolean(evalRes),
      lessonOk: evalRes ? Boolean(evalRes.ok) : Boolean(result.ok),
      lessonErrors: evalRes?.errors || result.errors || [],
      evidencePatch: evalRes?.evidencePatch || result.evidencePatch || {},
      businessMessage: evalRes?.businessMessage || result.businessMessage || '',
      chatTriggerEvent: evalRes?.chatTriggerEvent || result.chatTriggerEvent || null,
    };
    state.lastLabResult = combined;

    // 写入真实操作审计日志（供交接台展示与导出文件真实落盘）
    const logEntry = {
      seq,
      at: new Date().toISOString(),
      toolId,
      action,
      sql: sql ? sanitizeText(sql.slice(0, 600)) : undefined,
      ok: Boolean(combined.lessonOk),
      pluginOk: Boolean(result.ok),
      executionCategory: combined.executionCategory || result.executionCategory || manifest.lab?.executionCategory || 'sandbox-compute',
      executionLabel: combined.executionLabel || result.executionLabel || manifest.realSql?.sandboxLabel || '沙盒实算',
      rowCount: rowsInfo.rowCount,
      sampleRows: rowsInfo.sampleRows,
      errors: (combined.lessonErrors || []).slice(0, 3).map((e) => ({
        code: e.code || 'ERR',
        message: sanitizeText(String(e.message || e)),
      })),
      businessMessage: sanitizeText(String(combined.businessMessage || '')),
      evidenceKeysGranted: Object.keys(combined.evidencePatch || {}),
    };
    state.operationLog.push(logEntry);
    if (state.operationLog.length > 50) state.operationLog.shift();

    // 仅接受由单课 lab-logic.js 真实判定给出的 evidencePatch（绝不凭空造假通过）
    if (combined.evidencePatch && typeof combined.evidencePatch === 'object') {
      for (const [k, v] of Object.entries(combined.evidencePatch)) {
        const enrichedPayload = (v && typeof v === 'object' && !Array.isArray(v))
          ? {
              ...v,
              _roundProof: {
                seq,
                toolId,
                action,
                sql: sql ? sanitizeText(sql.slice(0, 400)) : undefined,
                rowCount: rowsInfo.rowCount,
                sampleRows: rowsInfo.sampleRows,
              },
            }
          : { value: v, _roundProof: { seq, toolId, action, rowCount: rowsInfo.rowCount } };

        recordEvidence(k, enrichedPayload, {
          executionCategory: logEntry.executionCategory,
          executionLabel: logEntry.executionLabel,
          passed: v?.passed !== false,
          label: sanitizeText(combined.businessMessage || `${toolId}:${action}`),
          detail: sql ? `SQL(${rowsInfo.rowCount}行): ${sanitizeText(sql.slice(0, 120))}` : sanitizeText(combined.businessMessage || ''),
        });
      }
    }

    if (combined.chatTriggerEvent) {
      triggerEventChatMessages(combined.chatTriggerEvent);
    } else if (combined.businessMessage) {
      const leadNpc = manifest.cast?.npcs?.find((n) => n.presentInOffice)?.id || 'system';
      pushDynamicChatMessage({
        senderRoleId: leadNpc,
        text: `[${logEntry.executionLabel}] ${combined.businessMessage}`,
        mood: combined.lessonOk ? 'positive' : 'alert',
      });
    }

    busScope.emit('lab:compute-result', {
      toolId,
      action,
      sql,
      result: combined,
      evaluated: true,
    });
    emitSnapshot();
    return combined;
  }

  function applyLabResult(toolId, action, rawPayload) {
    if (state.destroyed || !rawPayload) return rawPayload;
    const unwrapped = unwrapPluginPayload(toolId, action, rawPayload);

    // 事件去重（避免同一插件回调被重复触发；纳入真实 action 与 input 指纹，绝不误吞快速连续的不同动作或不同输入）
    const now = Date.now();
    const rowsInfo = extractRowsSummary(unwrapped.result);
    let inputFp = '';
    try {
      inputFp = unwrapped.input ? JSON.stringify(unwrapped.input).slice(0, 200) : '';
    } catch {
      inputFp = '';
    }
    let outFp = '';
    try {
      outFp = unwrapped.result?.outputs ? JSON.stringify(unwrapped.result.outputs).slice(0, 160) : '';
    } catch {
      outFp = '';
    }
    const dedupKey = unwrapped.eventId
      || `${unwrapped.toolId}|${unwrapped.action}|${unwrapped.sql || ''}|${inputFp}|${Boolean(unwrapped.result?.ok)}|${rowsInfo.rowCount}|${JSON.stringify(unwrapped.result?.errors?.[0]?.code || '')}|${outFp}`;
    if (dedupKey === state.lastDedupKey && (now - state.lastDedupAt) < 25) {
      return state.lastLabResult || unwrapped.result;
    }
    state.lastDedupKey = dedupKey;
    state.lastDedupAt = now;

    state.eventSeq += 1;
    const seq = state.eventSeq;
    const evalOut = invokeLabLogicEvaluation(unwrapped);

    if (evalOut && typeof evalOut.then === 'function') {
      return evalOut.then((resolved) => commitEvaluatedResult(unwrapped, resolved, seq));
    }
    return commitEvaluatedResult(unwrapped, evalOut, seq);
  }

  async function runLabAction(action, input = {}, { toolId = manifest.lab?.primaryToolId, asyncRunner = null } = {}) {
    if (state.destroyed) return { ok: false, message: '课堂已卸载' };
    // F8 暂停规则：拒绝新提交，但已提交的异步任务/SQL继续完成并在恢复时同步
    if (state.paused) {
      return {
        ok: false,
        blockedByPause: true,
        executionCategory: manifest.lab?.executionCategory || 'sandbox-compute',
        executionLabel: '已暂停（F8）',
        errors: [{ code: 'PAUSED_REJECT_NEW', message: '当前处于 F8 暂停状态，已拒绝新提交；已提交任务将继续完成并在恢复时同步。' }],
      };
    }

    const taskId = `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    state.inFlightTasks.set(taskId, { id: taskId, action, toolId, startedAt: Date.now() });
    busScope.emit('lab:task-started', { taskId, action, toolId });

    try {
      let result;
      if (typeof asyncRunner === 'function') {
        result = await asyncRunner(action, input, state.labState);
      } else if (labLogic && typeof labLogic.compute === 'function') {
        result = await labLogic.compute(action, input, state.labState);
      } else {
        result = {
          ok: false,
          executionCategory: 'teaching-simulation',
          executionLabel: '教学模拟',
          errors: [{ code: 'NO_LOGIC_ENGINE', message: '未加载本课动态计算模块' }],
        };
      }

      if (state.destroyed) return result;
      const wrapped = { toolId, action, input, sql: input?.sql, result };
      if (state.paused) {
        // 任务在暂停前已提交并现已完成：暂存结果，待 F8 恢复时立即同步！
        state.deferredSyncResults.push(wrapped);
        busScope.emit('lab:task-completed-while-paused', { taskId, toolId, action });
        return { ...result, deferredUntilResume: true };
      }
      return await applyLabResult(toolId, action, wrapped);
    } finally {
      state.inFlightTasks.delete(taskId);
      busScope.emit('lab:task-finished', { taskId, remaining: state.inFlightTasks.size });
    }
  }

  function recordBusinessImpact(explanationText) {
    if (state.paused) return { ok: false, blockedByPause: true, message: '暂停状态下不可提交。' };
    const spec = manifest.fiveStepLoop?.businessImpact;
    if (!spec) return { ok: false, message: '未配置业务影响解释环节' };
    const text = String(explanationText || '').trim();
    if (SENSITIVE_VALUE_RE.test(text)) {
      SENSITIVE_VALUE_RE.lastIndex = 0;
      return { ok: false, message: '检测到疑似密钥/令牌，已拦截，严禁写入业务说明。' };
    }
    if (text.length < 6) {
      return { ok: false, message: '请结合本课操作结果，至少填写一句完整的业务影响说明（不少于 6 字）。' };
    }

    // 优先交由单课 lab-logic.js 执行本课专属业务影响口径核验（支持 validateBusinessImpact / evaluateBusinessImpact / compute 动作）
    if (labLogic && typeof labLogic.validateBusinessImpact === 'function') {
      try {
        const v = labLogic.validateBusinessImpact(text, state.labState);
        if (v && v.ok === false) {
          const errMsg = v.errors?.[0]?.message || v.reason || v.message || '业务影响说明尚未覆盖关键业务要点，请补充后重试。';
          return { ok: false, errors: v.errors || [], message: errMsg, feedback: errMsg };
        }
      } catch {
        // ignore
      }
    }
    if (labLogic && typeof labLogic.compute === 'function') {
      for (const actName of ['submit_business_explanation', 'submit_business_impact', 'record_business_impact']) {
        try {
          const r = labLogic.compute(actName, { explanation: text, summary: text, text, impact: text, content: text }, state.labState);
          if (r && typeof r.then !== 'function' && !isUnknownActionResult(r)) {
            if (r.nextState && typeof r.nextState === 'object') state.labState = r.nextState;
            if (!r.ok) {
              const errMsg = r.errors?.[0]?.message || r.businessMessage || '业务影响说明尚未覆盖关键业务要点，请补充后重试。';
              return { ok: false, errors: r.errors || [], message: errMsg, feedback: errMsg };
            }
            if (r.evidencePatch && typeof r.evidencePatch === 'object' && Object.keys(r.evidencePatch).length > 0) {
              for (const [k, v] of Object.entries(r.evidencePatch)) {
                recordEvidence(k, { ...(typeof v === 'object' ? v : { value: v }), explanation: text }, {
                  executionCategory: 'teaching-simulation',
                  executionLabel: '业务影响研判',
                  label: '业务影响说明已核验',
                  detail: text.slice(0, 140),
                });
              }
            } else {
              recordEvidence(spec.evidenceKey, { explanation: text, acceptedByLessonLogic: true }, {
                executionCategory: 'teaching-simulation',
                executionLabel: '业务影响研判',
                label: '业务影响说明已核验',
                detail: text.slice(0, 140),
              });
            }
            emitSnapshot();
            return { ok: true, feedback: r.businessMessage || '业务影响解释已通过本课要点核验！' };
          }
        } catch {
          // 尝试下一个动作名
        }
      }
    }

    const rubric = Array.isArray(spec.rubricPoints) ? spec.rubricPoints : [];
    const matched = rubric.filter((pt) => {
      const tokens = String(pt).split(/[，。、；\s/（()）]+/).filter((t) => t.length >= 2);
      return tokens.some((tok) => text.includes(tok));
    });
    if (rubric.length > 0 && matched.length === 0 && text.length < 16) {
      return {
        ok: false,
        message: `业务说明未体现本课关键业务后果，请结合操作结果补充说明（参考要点：${rubric.slice(0, 2).join('；')}）。`,
      };
    }

    recordEvidence(spec.evidenceKey, {
      explanation: text,
      matchedRubricCount: matched.length,
      totalRubricCount: rubric.length,
    }, {
      executionCategory: 'teaching-simulation',
      executionLabel: '业务影响研判',
      label: '业务影响说明',
      detail: text.slice(0, 140),
    });
    emitSnapshot();
    return {
      ok: true,
      matchedRubricCount: matched.length,
      totalRubricCount: rubric.length,
      feedback: matched.length > 0
        ? `已采纳！准确覆盖 ${matched.length}/${rubric.length} 项业务要点。`
        : '已记录你的业务影响解释，建议对照手册要点进一步补充数据与业务后果关联。',
    };
  }

  function replyMail(mailId, optionId, customNote = '') {
    if (state.paused) return { ok: false, blockedByPause: true, message: '暂停状态下不可回信。' };
    const inbox = Array.isArray(manifest.apps?.mail?.inbox) ? manifest.apps.mail.inbox : [];
    const mail = inbox.find((m) => m.id === mailId);
    if (!mail) return { ok: false, message: '邮件不存在' };
    const opt = (mail.replyOptions || []).find((o) => o.id === optionId);
    if (!opt) return { ok: false, message: '回复选项不存在' };

    const record = {
      mailId,
      optionId,
      label: renderText(opt.label),
      isCorrect: Boolean(opt.isCorrect),
      feedback: renderText(opt.feedback || ''),
      customNote: sanitizeText(String(customNote || '').trim()),
      repliedAt: new Date().toISOString(),
    };
    state.mailReplies[mailId] = record;

    if (opt.effects?.evidenceKey && opt.isCorrect) {
      recordEvidence(opt.effects.evidenceKey, record, {
        executionCategory: 'teaching-simulation',
        executionLabel: '邮件回信证据',
        label: `回信：${record.label}`,
      });
    }
    if (opt.effects?.chatTriggerEvent) {
      triggerEventChatMessages(opt.effects.chatTriggerEvent);
    }
    busScope.emit('app:mail-replied', record);
    emitSnapshot();
    return { ok: true, ...record };
  }

  function submitDeliverable(summaryNote = '') {
    if (state.paused) return { ok: false, blockedByPause: true, message: '暂停状态下不可提交交接。' };
    const deliv = manifest.fiveStepLoop?.deliverable;
    if (!deliv) return { ok: false, message: '未配置工作交付环节' };
    const note = String(summaryNote || '').trim();
    if (SENSITIVE_VALUE_RE.test(note)) {
      SENSITIVE_VALUE_RE.lastIndex = 0;
      return { ok: false, message: '交接备注包含疑似密钥/敏感令牌，已拒绝提交。' };
    }

    const reqKeys = Array.isArray(deliv.requiredEvidenceKeys) ? deliv.requiredEvidenceKeys : [];
    const missing = reqKeys.filter((k) => {
      const ev = state.evidence[k];
      return !ev || ev.passed === false || ev.autoPatchedOnJumpIn === true;
    });
    if (missing.length > 0) {
      return {
        ok: false,
        missingKeys: missing,
        message: `尚有 ${missing.length} 项前置关键证据未通过实操核验（${missing.join(', ')}），请先完成对应实操与修复后再提交交接。`,
      };
    }

    // 二次校验：调用单课 lab-logic.validateEvidence 确认核心操作/错误修复/业务影响均真通过（兼容 evidenceKey 与逻辑步骤名两种键）
    if (labLogic && typeof labLogic.validateEvidence === 'function') {
      const checkSteps = ['coreAction', 'reproducibleErrorAndFix', 'businessImpact'];
      const failedReasons = [];
      for (const stId of checkSteps) {
        try {
          const evKey = manifest.fiveStepLoop?.[stId]?.evidenceKey || '';
          let check = evKey
            ? labLogic.validateEvidence(evKey, state.labState, state.evidence)
            : null;
          if (!check || (check.passed === false && evKey && /未知|unknown/i.test(String(check.reason || '')))) {
            check = labLogic.validateEvidence(stId, state.labState, state.evidence);
          }
          if (check && check.passed === false && evKey) {
            const alt = labLogic.validateEvidence(stId, state.labState, state.evidence);
            if (alt && alt.passed === true) check = alt;
          }
          if (check && check.passed === false) {
            failedReasons.push(check.reason || stId);
          }
        } catch {
          // ignore
        }
      }
      if (failedReasons.length > 0) {
        return {
          ok: false,
          failedReasons,
          message: `本课业务验收未通过：${failedReasons.join('；')}。`,
        };
      }
    }

    // 若单课 lab-logic 实现 submit_handoff / submit_deliverable，亦同步通过其状态机校验（透传完整 evidence）
    if (labLogic && typeof labLogic.compute === 'function') {
      for (const actName of ['submit_handoff', 'submit_deliverable']) {
        try {
          const r = labLogic.compute(actName, {
            summary: note,
            summaryNote: note,
            note,
            evidence: { ...state.evidence },
          }, state.labState);
          if (r && typeof r.then !== 'function' && !isUnknownActionResult(r)) {
            if (!r.ok) {
              return {
                ok: false,
                errors: r.errors || [],
                message: r.errors?.[0]?.message || r.businessMessage || '单课交接校验未通过，请补齐前置步骤。',
              };
            }
            if (r.nextState && typeof r.nextState === 'object') state.labState = r.nextState;
            break;
          }
        } catch {
          // ignore
        }
      }
    }

    recordEvidence(deliv.evidenceKey, {
      title: renderText(deliv.title),
      targetRoleId: deliv.targetRoleId,
      summaryNote: note || '已完成全部核验并提交交接',
      verifiedEvidenceKeys: reqKeys,
      operationCount: state.operationLog.length,
      lastOperation: state.operationLog[state.operationLog.length - 1] || null,
    }, {
      executionCategory: manifest.lab?.executionCategory || 'sandbox-compute',
      executionLabel: manifest.realSql?.sandboxLabel || '沙盒实算',
      label: `工作交付：${renderText(deliv.title)}`,
      detail: note || '全部实操证据已核验签收',
    });
    emitSnapshot();
    const handoff = exportHandoff();
    return {
      ok: true,
      handoff,
      message: `工作交付《${renderText(deliv.title)}》已通过检查并生成交接单！`,
    };
  }

  function deleteVirtualFile(fileId) {
    if (state.paused) return { ok: false, message: '暂停状态下不可操作文件' };
    const idx = state.vfs.files.findIndex((f) => f.id === fileId);
    if (idx < 0) return { ok: false, message: '文件不存在' };
    const file = state.vfs.files[idx];
    if (!file.deletableInRecycleBin) {
      return { ok: false, message: '该文件受保护（仅许可的虚拟练习文件可移入回收站）。' };
    }
    state.vfs.files.splice(idx, 1);
    state.vfs.recycleBin.push({ ...file, deletedAt: new Date().toISOString() });
    busScope.emit('desktop:vfs-changed', { vfs: state.vfs });
    return { ok: true, file };
  }

  function restoreVirtualFile(fileId) {
    if (state.paused) return { ok: false, message: '暂停状态下不可操作文件' };
    const idx = state.vfs.recycleBin.findIndex((f) => f.id === fileId);
    if (idx < 0) return { ok: false, message: '回收站中无此文件' };
    const [file] = state.vfs.recycleBin.splice(idx, 1);
    delete file.deletedAt;
    state.vfs.files.push(file);
    busScope.emit('desktop:vfs-changed', { vfs: state.vfs });
    return { ok: true, file };
  }

  function toggleHandbookCheck(checkId) {
    if (state.completedHandbookChecks.has(checkId)) {
      state.completedHandbookChecks.delete(checkId);
    } else {
      state.completedHandbookChecks.add(checkId);
    }
    emitSnapshot();
  }

  function setQuiet(nextQuiet) {
    state.quiet = Boolean(nextQuiet);
    if (state.quiet) {
      lifecycle.stopAllAudio();
    }
    busScope.emit('teacher:quiet-changed', { quietMode: state.quiet });
    emitSnapshot();
  }

  function setPaused(nextPaused) {
    const prev = state.paused;
    state.paused = Boolean(nextPaused);
    if (state.paused) {
      lifecycle.stopAllAudio();
    } else if (prev && !state.paused && state.deferredSyncResults.length > 0) {
      // F8 恢复时将暂停期间完成的已提交异步任务结果同步到界面与证据
      const pending = state.deferredSyncResults.splice(0);
      for (const item of pending) {
        applyLabResult(item.toolId, item.action, item);
      }
    }
    busScope.emit('teacher:pause-changed', {
      paused: state.paused,
      pendingTasks: Array.from(state.inFlightTasks.values()),
    });
    emitSnapshot();
  }

  function restart({ resetLab = false } = {}) {
    if (state.destroyed) return;
    state.phase = 'opening';
    state.openingPage = 1;
    state.actIndex = 0;
    state.elapsedSeconds = 0;
    state.jumpInNotice = null;
    state.chatLog = [];
    state.deliveredChatIds.clear();
    if (resetLab) {
      state.evidence = {};
      state.mailReplies = {};
      state.operationLog = [];
      state.completedHandbookChecks.clear();
      state.labState = labLogic?.getInitialState ? labLogic.getInitialState() : {};
      state.vfs = buildInitialVfs();
      state.lastLabResult = null;
    }
    seedActChatMessages(acts[0]?.id);
    busScope.emit('lesson:restarted', { resetLab });
    emitSnapshot();
  }

  function exportHandoff() {
    const status = getFiveStepStatus();
    const act = getCurrentAct();
    const impactKey = manifest.fiveStepLoop?.businessImpact?.evidenceKey;
    const delivKey = manifest.fiveStepLoop?.deliverable?.evidenceKey;
    return {
      contractVersion: manifest.contractVersion,
      exportedAt: new Date().toISOString(),
      courseId: state.courseId,
      episodeId: state.episodeId,
      title: manifest.meta.title,
      storyTitle: manifest.meta.storyTitle,
      mode: state.mode,
      runMode: state.runMode,
      executionLabel: state.runMode === 'real' ? '真实环境（受控）' : (manifest.realSql?.sandboxLabel || '沙盒实算'),
      realSqlStatus: manifest.realSql,
      hero: { id: state.hero.id, name: state.hero.name, seat: state.hero.seat },
      partner: state.partner ? { id: state.partner.id, name: state.partner.name, seat: state.partner.seat } : null,
      currentAct: act ? { id: act.id, index: act.index, title: renderText(act.title) } : null,
      elapsedSeconds: state.elapsedSeconds,
      fiveStepSummary: status,
      businessImpact: impactKey ? (state.evidence[impactKey]?.payload || null) : null,
      deliverable: delivKey ? (state.evidence[delivKey]?.payload || null) : null,
      mailReplies: { ...state.mailReplies },
      operationLog: state.operationLog.slice(-50),
      evidence: { ...state.evidence },
      auditTrail: reservation.getAuditTrail(),
    };
  }

  function destroy(reason = 'unload') {
    if (state.destroyed) return;
    state.destroyed = true;
    busScope.emit('lesson:unloading', { courseId: state.courseId, episodeId: state.episodeId, reason });
    try {
      labLogic?.destroy?.();
    } catch {
      // ignore
    }
    state.inFlightTasks.clear();
    state.deferredSyncResults.length = 0;
    reservation.clearAuditTrail();
    busScope.dispose();
    lifecycle.dispose(reason);
  }

  // 初始化首幕群聊并广播已加载
  seedActChatMessages(getCurrentAct()?.id);
  busScope.emit('lesson:loaded', {
    courseId: state.courseId,
    episodeId: state.episodeId,
    manifest,
    heroId: state.heroId,
    runMode: state.runMode,
  });

  return {
    manifest,
    lifecycle,
    busScope,
    getState: () => state,
    getSnapshot,
    renderText,
    renderObj,
    getCurrentAct,
    getFiveStepStatus,
    setPhase,
    setOpeningPage,
    setHero,
    setRunMode,
    jumpToAct,
    recordPrediction,
    runLabAction,
    applyLabResult,
    recordBusinessImpact,
    replyMail,
    submitDeliverable,
    deleteVirtualFile,
    restoreVirtualFile,
    toggleHandbookCheck,
    pushDynamicChatMessage,
    setQuiet,
    setPaused,
    restart,
    exportHandoff,
    destroy,
  };
}

export default createLessonRuntime;
