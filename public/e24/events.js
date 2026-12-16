// 平台级可复用业务事件驱动引擎（与具体课程解耦，可复用于多课次）。
// 严格遵守：仅凭已验证结果触发、按 runId(S.sid) 隔离、去重持久化、可控延迟与输入态、
// 尊重 autoStory / F7 安静模式 / F8 完全暂停、绝不抢焦点或关闭当前讲解窗口。
;(function (g) {
'use strict'

const MAX_HISTORY = 200
const DEFAULT_HOOKS = {
  onMessage: null,               // (msg, ctx) => void
  onBadgePulse: null,            // (target, opts, ctx) => void
  onToast: null,                 // (notice, ctx) => void
  onSound: null,                 // (soundKey, opts, ctx) => void
  onVoice: null,                 // (cue, opts, ctx) => void
  onMood: null,                  // (stage, opts, ctx) => void
  onTyping: null,                // (typingInfo | null, ctx) => void
  onNextSuggestion: null,        // (suggestion | null, ctx) => void
  onTeacherTriggerPending: null, // (trigger, ctx) => void
  onRender: null,                // () => void
  onSave: null                   // () => void
}

function nowIso() {
  if (g.X24 && typeof g.X24.clock === 'function') return g.X24.clock()
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19).replace('T', ' ')
}

function makeId(prefix = 'ev') {
  if (g.crypto && typeof g.crypto.randomUUID === 'function') return prefix + '_' + g.crypto.randomUUID().slice(0, 8)
  return prefix + '_' + Math.random().toString(36).slice(2, 10)
}

function cloneSafe(obj) {
  if (obj == null) return obj
  try { return JSON.parse(JSON.stringify(obj)) } catch { return {} }
}

/**
 * 归一化运行环境：严格区分教学模拟(C)与真实 SQL 实测(A/B)，绝不伪造真实结果。
 */
function resolveEnv(payload, state, runtime) {
  const path = payload?.path || state?.path || 'C'
  const sqlReady = typeof payload?.sqlReady === 'boolean'
    ? payload.sqlReady
    : (typeof runtime?.sqlReady === 'boolean' ? runtime.sqlReady : path === 'C')
  const mode = payload?.mode || (path === 'C' ? 'simulation' : (sqlReady ? 'real-sql' : 'unverified-real'))
  return {
    path,
    mode,
    sqlReady,
    isSimulation: mode === 'simulation' || path === 'C',
    isRealSql: mode === 'real-sql' && path !== 'C' && sqlReady
  }
}

/**
 * 校验业务事件是否满足“已验证结果”前置条件。
 * 失败、取消、中止或未验证的残缺结果绝不误触发。
 */
function isVerifiedOutcome(payload) {
  if (!payload || typeof payload !== 'object') return false
  if (payload.verified !== true) return false
  if (payload.cancelled === true || payload.canceled === true) return false
  if (payload.error === true || payload.aborted === true) return false
  if (payload.partial === true) return false
  return true
}

function createEventBus() {
  const rules = new Map()         // ruleId -> rule
  let hooks = { ...DEFAULT_HOOKS }
  let boundState = null
  let boundRuntime = null
  let paused = false
  let generation = 0              // 切幕/重进/切轮次时递增，彻底作废旧回调
  let activeRunId = ''
  let activeTyping = null         // { channel, roleId, label, itemId }
  const queue = []                // 进行中的延迟步骤队列

  function getState(ctx) {
    return ctx?.state || boundState || g.UI24?.S || null
  }

  function getRuntime(ctx) {
    return ctx?.runtime || boundRuntime || g.UI24?.R || null
  }

  function isQuiet(ctx) {
    if (typeof ctx?.isQuiet === 'function') return !!ctx.isQuiet()
    const r = getRuntime(ctx)
    const s = getState(ctx)
    return !!(r?.quiet || s?.quiet)
  }

  function isPaused(ctx) {
    if (paused) return true
    if (typeof ctx?.isPaused === 'function') return !!ctx.isPaused()
    const r = getRuntime(ctx)
    return !!r?.paused
  }

  function isAutoStoryEnabled(ctx) {
    if (typeof ctx?.autoStory === 'boolean') return ctx.autoStory
    const s = getState(ctx)
    if (s && typeof s.autoStory === 'boolean') return s.autoStory
    return true
  }

  /**
   * 确保 state.eventLog 存在且严格绑定到当前 runId(S.sid)。
   * 切换轮次时自动重置日志并取消上一轮的延迟队列，绝不串用。
   */
  function ensureRunLog(state) {
    if (!state) return null
    const runId = String(state.sid || 'default')
    if (activeRunId && activeRunId !== runId) {
      cancelPending('run-switch')
    }
    activeRunId = runId
    if (!state.eventLog || typeof state.eventLog !== 'object' || state.eventLog.runId !== runId) {
      state.eventLog = {
        runId,
        fired: {},
        history: [],
        pendingTriggers: [],
        nextSuggestion: null
      }
    }
    if (!state.eventLog.fired || typeof state.eventLog.fired !== 'object') state.eventLog.fired = {}
    if (!Array.isArray(state.eventLog.history)) state.eventLog.history = []
    if (!Array.isArray(state.eventLog.pendingTriggers)) state.eventLog.pendingTriggers = []
    return state.eventLog
  }

  function recordHistory(log, entry) {
    if (!log) return
    log.history.push({ id: makeId('log'), at: nowIso(), ...entry })
    if (log.history.length > MAX_HISTORY) {
      log.history.splice(0, log.history.length - MAX_HISTORY)
    }
  }

  function callHook(name, ...args) {
    const fn = hooks[name]
    if (typeof fn !== 'function') return
    try { fn(...args) } catch (err) {
      if (g.console && typeof g.console.warn === 'function') {
        g.console.warn('[Events24] hook error in ' + name + ':', err)
      }
    }
  }

  function clearTypingIfOwned(itemId, ctx) {
    if (activeTyping && (!itemId || activeTyping.itemId === itemId)) {
      activeTyping = null
      callHook('onTyping', null, ctx)
    }
  }

  function safeSave(ctx) {
    if (typeof hooks.onSave === 'function') callHook('onSave', ctx)
    else if (g.UI24 && typeof g.UI24.save === 'function') g.UI24.save()
  }

  function safeRender(ctx) {
    if (isPaused(ctx)) return
    if (typeof hooks.onRender === 'function') callHook('onRender', ctx)
    else if (g.UI24 && typeof g.UI24.render === 'function') g.UI24.render()
  }

  /**
   * 执行单个步骤效果（声明式或自定义函数）。
   * 绝不抢焦点、绝不关闭当前正在讲解的窗口或自动跳幕。
   */
  function executeStep(step, payload, ctx) {
    const quiet = isQuiet(ctx)
    const state = getState(ctx)
    const log = ensureRunLog(state)

    if (typeof step.action === 'function') {
      step.action(payload, ctx, { quiet, emitEffect: desc => executeStep(desc, payload, ctx) })
      return
    }

    switch (step.type) {
      case 'message': {
        // F7 安静模式下允许静默记录群消息/私信（不弹窗、不发声），以便教师需要时打开查看
        if (quiet && step.skipInQuiet === true) return
        const msg = {
          channel: step.channel || 'group',
          roleId: step.roleId || 'group',
          body: typeof step.body === 'function' ? step.body(payload, ctx) : step.body,
          origin: step.origin || '',
          cue: step.cue || '',
          silent: quiet || !!step.silent,
          meta: step.meta || null
        }
        if (!msg.body) return
        callHook('onMessage', msg, ctx)
        if (!quiet && step.toast !== false) {
          callHook('onToast', {
            kind: 'im',
            id: msg.channel,
            title: step.toastTitle || '',
            text: msg.body
          }, ctx)
        }
        if (!quiet && step.pulse !== false) {
          callHook('onBadgePulse', 'im', { channel: msg.channel, urgent: !!step.urgent }, ctx)
        }
        if (!quiet && step.sound) {
          callHook('onSound', step.sound, { channel: msg.channel }, ctx)
        }
        if (!quiet && msg.cue && step.playVoice) {
          callHook('onVoice', msg.cue, { roleId: msg.roleId }, ctx)
        }
        safeRender(ctx)
        safeSave(ctx)
        break
      }
      case 'toast': {
        if (quiet) return
        callHook('onToast', {
          kind: step.kind || 'info',
          id: step.id || '',
          title: step.title || '',
          text: typeof step.text === 'function' ? step.text(payload, ctx) : step.text
        }, ctx)
        safeRender(ctx)
        break
      }
      case 'badge': {
        if (quiet) return
        callHook('onBadgePulse', step.target || 'im', { urgent: !!step.urgent, count: step.count }, ctx)
        break
      }
      case 'sound': {
        if (quiet) return
        callHook('onSound', step.sound || 'msg-ping', step.opts || {}, ctx)
        break
      }
      case 'mood': {
        callHook('onMood', step.stage || 'normal', { quiet, reason: step.reason || '' }, ctx)
        break
      }
      case 'next-suggestion': {
        const suggestion = {
          step: step.step,
          title: step.title || '',
          reason: typeof step.reason === 'function' ? step.reason(payload, ctx) : (step.reason || ''),
          fromEvent: ctx.eventType || '',
          at: nowIso()
        }
        if (log) log.nextSuggestion = suggestion
        callHook('onNextSuggestion', suggestion, ctx)
        safeRender(ctx)
        safeSave(ctx)
        break
      }
      case 'custom': {
        if (typeof step.run === 'function') step.run(payload, ctx, { quiet })
        break
      }
      default:
        break
    }
  }

  /**
   * 可控延迟队列调度器（支持输入态 typingMs、F8 暂停/恢复精确续播、切幕取消）。
   */
  function scheduleQueueItem(item) {
    if (item.cancelled) return
    if (paused || isPaused(item.ctx)) {
      item.waitingResume = true
      return
    }
    item.waitingResume = false
    item.dueAt = Date.now() + Math.max(0, item.remainingMs)
    item.timerId = setTimeout(() => {
      item.timerId = null
      if (item.cancelled || item.generation !== generation) return
      const curState = getState(item.ctx)
      if (curState && String(curState.sid || 'default') !== item.runId) return
      if (paused || isPaused(item.ctx)) {
        item.remainingMs = 0
        item.waitingResume = true
        return
      }
      onItemReady(item)
    }, Math.max(0, item.remainingMs))
  }

  function onItemReady(item) {
    const idx = queue.indexOf(item)
    if (idx === -1) return

    // 阶段 1：如配置了 typingMs 且当前不在安静模式，先展示输入态，再进入最终发送阶段
    if (item.phase === 'delay' && item.typingMs > 0 && !isQuiet(item.ctx)) {
      item.phase = 'typing'
      item.remainingMs = item.typingMs
      const target = item.step.typingTarget || {
        channel: item.step.channel || 'group',
        roleId: item.step.roleId || 'group',
        label: item.step.typingLabel || ''
      }
      activeTyping = { ...target, itemId: item.id }
      callHook('onTyping', activeTyping, item.ctx)
      scheduleQueueItem(item)
      return
    }

    // 阶段 2：移除队列项，清除输入态并执行步骤
    queue.splice(idx, 1)
    clearTypingIfOwned(item.id, item.ctx)
    executeStep(item.step, item.payload, item.ctx)

    // 继续调度同序列的下一步
    if (item.sequence && item.seqIndex + 1 < item.sequence.length) {
      enqueueSequenceStep(item.sequence, item.seqIndex + 1, item.payload, item.ctx, item.runId, item.generation)
    }
  }

  function enqueueSequenceStep(steps, index, payload, ctx, runId, gen) {
    if (index >= steps.length) return
    const step = steps[index]
    if (!step) {
      enqueueSequenceStep(steps, index + 1, payload, ctx, runId, gen)
      return
    }
    const quiet = isQuiet(ctx)
    const delayMs = quiet ? Math.min(step.delayMs || 0, 120) : Math.max(0, Number(step.delayMs) || 0)
    const typingMs = quiet ? 0 : Math.max(0, Number(step.typingMs) || 0)

    // 0 延迟且无输入态且未暂停时立即同步执行，保证响应干脆
    if (delayMs === 0 && typingMs === 0 && !paused && !isPaused(ctx)) {
      executeStep(step, payload, ctx)
      enqueueSequenceStep(steps, index + 1, payload, ctx, runId, gen)
      return
    }

    const item = {
      id: makeId('q'),
      runId,
      generation: gen,
      phase: 'delay',
      remainingMs: delayMs,
      typingMs,
      dueAt: 0,
      timerId: null,
      waitingResume: false,
      cancelled: false,
      step,
      payload,
      ctx,
      sequence: steps,
      seqIndex: index
    }
    queue.push(item)
    scheduleQueueItem(item)
  }

  function matchRuleEvent(rule, eventType) {
    if (rule.event === '*') return true
    if (Array.isArray(rule.event)) return rule.event.includes(eventType)
    return rule.event === eventType
  }

  function computeEventKey(rule, eventType, payload, ctx) {
    if (typeof rule.eventKey === 'function') return String(rule.eventKey(payload, ctx))
    if (payload && payload.eventKey) return `${rule.id}::${payload.eventKey}`
    return `${rule.id}::${eventType}`
  }

  function dispatchRule(rule, eventType, payload, ctx, log, eventKey) {
    const built = typeof rule.build === 'function' ? rule.build(payload, ctx) : null
    const steps = Array.isArray(built?.steps)
      ? built.steps
      : (Array.isArray(rule.steps) ? rule.steps : [])

    if (built?.nextSuggestion) {
      steps.push({ type: 'next-suggestion', ...built.nextSuggestion })
    }
    if (built?.mood) {
      steps.unshift({ type: 'mood', stage: built.mood, delayMs: 0 })
    }

    if (rule.once !== false && log) {
      log.fired[eventKey] = {
        ruleId: rule.id,
        eventType,
        at: nowIso(),
        mode: ctx.env.mode,
        step: ctx.state?.step ?? null
      }
    }

    recordHistory(log, {
      eventType,
      eventKey,
      ruleId: rule.id,
      mode: ctx.env.mode,
      verified: payload?.verified === true,
      status: 'dispatched',
      stepCount: steps.length
    })

    if (steps.length > 0) {
      enqueueSequenceStep(steps, 0, payload, ctx, log ? log.runId : activeRunId, generation)
    }
    safeSave(ctx)
  }

  function register(rule) {
    if (!rule || !rule.id || !rule.event) {
      throw new Error('Events24.register requires { id, event }')
    }
    rules.set(rule.id, { priority: 0, once: true, ...rule })
    return rule.id
  }

  function registerAll(list) {
    if (!Array.isArray(list)) return []
    return list.map(register)
  }

  function unregister(ruleId) {
    return rules.delete(ruleId)
  }

  function clearRules() {
    rules.clear()
  }

  function getRules() {
    return [...rules.values()].sort((a, b) => (b.priority || 0) - (a.priority || 0))
  }

  function setHooks(nextHooks = {}) {
    hooks = { ...hooks, ...nextHooks }
  }

  function bind(state, runtime, nextHooks) {
    boundState = state || boundState
    boundRuntime = runtime || boundRuntime
    if (nextHooks) setHooks(nextHooks)
    if (boundState) ensureRunLog(boundState)
  }

  /**
   * 触发业务事件（核心入口）。
   * 返回 { matched, dispatched, queuedTriggers, skipped } 便于调用方与测试断言。
   */
  function emit(eventType, payload = {}, extraCtx = {}) {
    const state = getState(extraCtx)
    const runtime = getRuntime(extraCtx)
    const log = ensureRunLog(state)
    const env = resolveEnv(payload, state, runtime)
    const ctx = {
      ...extraCtx,
      eventType,
      state,
      runtime,
      env,
      bus: api
    }

    const outcome = { eventType, matched: [], dispatched: [], queuedTriggers: [], skipped: [] }
    const candidates = getRules().filter(r => matchRuleEvent(r, eventType))
    if (!candidates.length) {
      recordHistory(log, { eventType, mode: env.mode, verified: payload?.verified === true, status: 'unmatched' })
      return outcome
    }

    const verifiedOk = isVerifiedOutcome(payload)
    const autoOn = isAutoStoryEnabled(ctx)

    for (const rule of candidates) {
      outcome.matched.push(rule.id)

      // 1. 严格校验已验证业务结果
      if (!rule.allowUnverified && !verifiedOk) {
        outcome.skipped.push({ ruleId: rule.id, reason: 'unverified-or-failed' })
        recordHistory(log, {
          eventType,
          ruleId: rule.id,
          mode: env.mode,
          verified: false,
          status: 'blocked-unverified'
        })
        continue
      }

      // 2. 条件守卫
      if (typeof rule.when === 'function') {
        let pass = false
        try { pass = !!rule.when(payload, ctx) } catch { pass = false }
        if (!pass) {
          outcome.skipped.push({ ruleId: rule.id, reason: 'condition-false' })
          continue
        }
      }

      // 3. 按 runId 去重检查（刷新/续轮绝不重复触发）
      const eventKey = computeEventKey(rule, eventType, payload, ctx)
      if (rule.once !== false && log && log.fired[eventKey]) {
        outcome.skipped.push({ ruleId: rule.id, reason: 'already-fired', eventKey })
        continue
      }

      // 4. 重大事故/关键转场/结尾电话：由教师决定触发时机
      const needTeacher = typeof rule.requiresTeacherTrigger === 'function'
        ? !!rule.requiresTeacherTrigger(payload, ctx)
        : !!rule.requiresTeacherTrigger

      if (needTeacher && !extraCtx.teacherTriggered) {
        if (log && !log.pendingTriggers.some(t => t.eventKey === eventKey)) {
          const trigger = {
            id: makeId('trg'),
            ruleId: rule.id,
            eventType,
            eventKey,
            label: typeof rule.triggerLabel === 'function' ? rule.triggerLabel(payload, ctx) : (rule.triggerLabel || rule.id),
            description: typeof rule.triggerDescription === 'function' ? rule.triggerDescription(payload, ctx) : (rule.triggerDescription || ''),
            createdAt: nowIso(),
            mode: env.mode,
            payloadSnapshot: cloneSafe(payload)
          }
          log.pendingTriggers.push(trigger)
          outcome.queuedTriggers.push(trigger)
          recordHistory(log, { eventType, eventKey, ruleId: rule.id, mode: env.mode, verified: true, status: 'pending-teacher-trigger' })
          callHook('onTeacherTriggerPending', trigger, ctx)
          safeRender(ctx)
          safeSave(ctx)
        } else {
          outcome.skipped.push({ ruleId: rule.id, reason: 'trigger-already-queued', eventKey })
        }
        continue
      }

      // 5. 尊重 autoStory 开关（教师关闭自动剧情后，不自动派发，但保留手动触发能力）
      if (!autoOn && !extraCtx.teacherTriggered && !rule.ignoreAutoStory) {
        outcome.skipped.push({ ruleId: rule.id, reason: 'autoStory-off', eventKey })
        recordHistory(log, { eventType, eventKey, ruleId: rule.id, mode: env.mode, verified: true, status: 'deferred-autoStory-off' })
        continue
      }

      // 6. 派发规则
      dispatchRule(rule, eventType, payload, ctx, log, eventKey)
      outcome.dispatched.push({ ruleId: rule.id, eventKey })
    }

    return outcome
  }

  /**
   * 教师主动触发已挂起的关键剧情（如重大事故/结尾电话）。
   */
  function firePendingTrigger(triggerId, extraCtx = {}) {
    const state = getState(extraCtx)
    const runtime = getRuntime(extraCtx)
    const log = ensureRunLog(state)
    if (!log) return false
    const idx = log.pendingTriggers.findIndex(t => t.id === triggerId || t.ruleId === triggerId || t.eventKey === triggerId)
    if (idx === -1) return false
    const [trigger] = log.pendingTriggers.splice(idx, 1)
    const rule = rules.get(trigger.ruleId)
    if (!rule) return false
    const env = resolveEnv(trigger.payloadSnapshot, state, runtime)
    const ctx = { ...extraCtx, eventType: trigger.eventType, state, runtime, env, bus: api, teacherTriggered: true }
    dispatchRule(rule, trigger.eventType, trigger.payloadSnapshot || {}, ctx, log, trigger.eventKey)
    return true
  }

  function dismissPendingTrigger(triggerId, extraCtx = {}) {
    const state = getState(extraCtx)
    const log = ensureRunLog(state)
    if (!log) return false
    const before = log.pendingTriggers.length
    log.pendingTriggers = log.pendingTriggers.filter(t => t.id !== triggerId && t.ruleId !== triggerId)
    if (log.pendingTriggers.length !== before) {
      safeSave({ state })
      safeRender({ state })
      return true
    }
    return false
  }

  function getPendingTriggers(state) {
    const log = ensureRunLog(state || boundState || g.UI24?.S)
    return log ? [...log.pendingTriggers] : []
  }

  function getNextSuggestion(state) {
    const log = ensureRunLog(state || boundState || g.UI24?.S)
    return log ? log.nextSuggestion : null
  }

  function clearNextSuggestion(state) {
    const s = state || boundState || g.UI24?.S
    const log = ensureRunLog(s)
    if (log && log.nextSuggestion) {
      log.nextSuggestion = null
      safeSave({ state: s })
      safeRender({ state: s })
    }
  }

  /**
   * 取消当前所有未发出的延迟事件（切幕/重试/重进/切轮次时调用）。
   */
  function cancelPending(reason = 'cancelled') {
    generation++
    while (queue.length) {
      const item = queue.pop()
      item.cancelled = true
      if (item.timerId) clearTimeout(item.timerId)
      item.timerId = null
    }
    clearTypingIfOwned(null, { state: boundState, runtime: boundRuntime, reason })
  }

  /**
   * F8 完全暂停：冻结所有延迟计时器并记录剩余时间，恢复后续播。
   */
  function pause() {
    if (paused) return
    paused = true
    const now = Date.now()
    for (const item of queue) {
      if (item.timerId) {
        clearTimeout(item.timerId)
        item.timerId = null
        item.remainingMs = Math.max(0, item.dueAt - now)
        item.waitingResume = true
      }
    }
  }

  function resume() {
    if (!paused) return
    paused = false
    const curRun = String((boundState || g.UI24?.S)?.sid || 'default')
    for (const item of [...queue]) {
      if (item.cancelled || item.generation !== generation || item.runId !== curRun) continue
      if (item.waitingResume) scheduleQueueItem(item)
    }
  }

  /**
   * 切换轮次或刷新恢复时同步状态：不重放已完成事件，清理过期队列。
   */
  function restoreState(state, runtime) {
    cancelPending('restore-state')
    paused = !!runtime?.paused
    boundState = state || boundState
    boundRuntime = runtime || boundRuntime
    return ensureRunLog(boundState)
  }

  function hasFired(eventKey, state) {
    const log = ensureRunLog(state || boundState || g.UI24?.S)
    return !!(log && log.fired[eventKey])
  }

  function getTyping() {
    return activeTyping ? { ...activeTyping } : null
  }

  function getStatus() {
    return {
      runId: activeRunId,
      paused,
      generation,
      ruleCount: rules.size,
      pendingQueueCount: queue.length,
      typing: getTyping()
    }
  }

  const api = {
    version: '1.0.0',
    createBus: createEventBus,
    bind,
    setHooks,
    register,
    registerAll,
    unregister,
    clearRules,
    getRules,
    emit,
    firePendingTrigger,
    dismissPendingTrigger,
    getPendingTriggers,
    getNextSuggestion,
    clearNextSuggestion,
    cancelPending,
    pause,
    resume,
    restoreState,
    ensureRunLog,
    hasFired,
    getTyping,
    getStatus,
    isVerifiedOutcome,
    resolveEnv
  }

  return api
}

g.Events24 = createEventBus()
})(globalThis)
