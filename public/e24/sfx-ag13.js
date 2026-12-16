// AG13 纯离线 WebAudio 克制课堂音效引擎（零外部依赖，严格遵守 F7 安静与 F8 暂停）
;(function (g) {
  'use strict'

  const SFX_MASTER_CAP = 0.26      // 主动音效上限：清晰但绝不压过教师讲课
  const AMBIENT_MASTER_CAP = 0.042 // 环境底噪上限：极轻自然，不干扰语音
  const VOICE_DUCK_FACTOR = 0.32   // 人物语音播报时环境声自动闪避系数
  const VOICE_GAP_MS = 220         // 连续语音队列之间的自然呼吸停顿

  let ctx = null
  let sfxBus = null
  let ambientBus = null
  let noiseBuffer = null

  const state = {
    volume: 0.7,
    quiet: false,
    paused: false,
    voiceMode: 'cached',
    ambientMode: 'off',
    ringing: false,
    ducked: false,
    hidden: typeof document !== 'undefined' ? !!document.hidden : false
  }

  // 环境声节点与定时器
  const amb = {
    source: null,
    filter: null,
    gain: null,
    keyTimer: null
  }

  // 电话铃声定时器与活动振荡器
  const ring = {
    timer: null,
    nodes: new Set()
  }

  // 语音防重叠队列
  const voiceQ = {
    active: null,   // { id, cancel, audio }
    queue: [],      // [{ id, run, resolve, reject }]
    gapTimer: null,
    seq: 0
  }

  function readHostState() {
    const ui = g.UI24
    if (!ui) return
    const S = ui.S || {}
    const R = ui.R || {}
    if (typeof S.volume === 'number' && Number.isFinite(S.volume)) {
      state.volume = clamp01(S.volume)
    }
    if (typeof R.quiet === 'boolean') state.quiet = R.quiet
    else if (typeof S.quiet === 'boolean') state.quiet = S.quiet
    if (typeof R.paused === 'boolean') state.paused = R.paused
    if (typeof S.voice === 'string') state.voiceMode = S.voice
  }

  function clamp01(v) {
    const n = Number(v)
    if (!Number.isFinite(n)) return 0
    return Math.max(0, Math.min(1, n))
  }

  function canEmitSfx() {
    readHostState()
    return !state.quiet && !state.paused && !state.hidden && state.volume > 0.001
  }

  function canEmitAmbient() {
    readHostState()
    return !state.quiet && !state.paused && !state.hidden && state.volume > 0.001 && state.ambientMode !== 'off'
  }

  function ensureContext() {
    if (ctx) return ctx
    const Ctor = g.AudioContext || g.webkitAudioContext
    if (!Ctor) return null
    try {
      ctx = new Ctor()
      sfxBus = ctx.createGain()
      ambientBus = ctx.createGain()
      sfxBus.gain.value = state.volume * SFX_MASTER_CAP
      ambientBus.gain.value = computeAmbientGain()
      sfxBus.connect(ctx.destination)
      ambientBus.connect(ctx.destination)
    } catch {
      ctx = null
      return null
    }
    return ctx
  }

  function unlockAndResume() {
    const c = ensureContext()
    if (!c) return null
    if (state.paused || state.hidden) return c
    if (c.state === 'suspended') {
      try { c.resume().catch(() => {}) } catch {}
    }
    return c
  }

  function computeAmbientGain() {
    if (!canEmitAmbient()) return 0
    const modeScale =
      state.ambientMode === 'normal' ? 1.0 :
      state.ambientMode === 'tense' ? 0.55 :
      state.ambientMode === 'dusk' ? 0.62 : 0
    const duck = state.ducked ? VOICE_DUCK_FACTOR : 1.0
    return state.volume * AMBIENT_MASTER_CAP * modeScale * duck
  }

  function updateBusGains(rampSec = 0.12) {
    if (!ctx || !sfxBus || !ambientBus) return
    const now = ctx.currentTime
    const sfxTarget = canEmitSfx() ? state.volume * SFX_MASTER_CAP : 0
    const ambTarget = computeAmbientGain()
    try {
      sfxBus.gain.cancelScheduledValues(now)
      sfxBus.gain.setTargetAtTime(sfxTarget, now, Math.max(0.015, rampSec * 0.35))
      ambientBus.gain.cancelScheduledValues(now)
      ambientBus.gain.setTargetAtTime(ambTarget, now, Math.max(0.03, rampSec * 0.5))
    } catch {}
  }

  function getPinkNoiseBuffer(c) {
    if (noiseBuffer && noiseBuffer.sampleRate === c.sampleRate) return noiseBuffer
    const length = c.sampleRate * 3
    const buf = c.createBuffer(1, length, c.sampleRate)
    const data = buf.getChannelData(0)
    // Paul Kellet 柔和粉红噪声滤波，避免刺耳高频嘶声
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1
      b0 = 0.99886 * b0 + white * 0.0555179
      b1 = 0.99332 * b1 + white * 0.0750759
      b2 = 0.96900 * b2 + white * 0.1538520
      b3 = 0.86650 * b3 + white * 0.3104856
      b4 = 0.55000 * b4 + white * 0.5329522
      b5 = -0.7616 * b5 - white * 0.0168980
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045
      b6 = white * 0.115926
    }
    noiseBuffer = buf
    return buf
  }

  function tone(c, dest, { type = 'sine', freq = 660, freqEnd = null, start = 0, dur = 0.15, gain = 0.35, attack = 0.008, filterFreq = 0 }) {
    const osc = c.createOscillator()
    const env = c.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, start)
    if (freqEnd && freqEnd !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), start + dur)
    }
    env.gain.setValueAtTime(0.0001, start)
    env.gain.linearRampToValueAtTime(gain, start + Math.min(attack, dur * 0.4))
    env.gain.exponentialRampToValueAtTime(0.0001, start + dur)

    if (filterFreq > 0) {
      const lp = c.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.setValueAtTime(filterFreq, start)
      osc.connect(lp)
      lp.connect(env)
    } else {
      osc.connect(env)
    }
    env.connect(dest)
    osc.start(start)
    osc.stop(start + dur + 0.02)
    return osc
  }

  // 1. 企业 IM 工作消息轻柔提示音（温暖双音，克制不打断讲课）
  function playMsgPing() {
    if (!canEmitSfx()) return false
    const c = unlockAndResume()
    if (!c) return false
    updateBusGains(0.02)
    const now = c.currentTime + 0.005
    // 柔和 E5 -> A5 木琴质感双音
    tone(c, sfxBus, { type: 'sine', freq: 659.25, start: now, dur: 0.11, gain: 0.32, attack: 0.006, filterFreq: 2200 })
    tone(c, sfxBus, { type: 'triangle', freq: 659.25 * 2, start: now, dur: 0.055, gain: 0.06, attack: 0.004, filterFreq: 2600 })
    tone(c, sfxBus, { type: 'sine', freq: 880.0, start: now + 0.075, dur: 0.17, gain: 0.28, attack: 0.006, filterFreq: 2400 })
    return true
  }

  // 2. 事故短促双音提示（紧迫但不刺耳，禁止警报声与循环噪音）
  function playIncidentPing() {
    if (!canEmitSfx()) return false
    const c = unlockAndResume()
    if (!c) return false
    updateBusGains(0.02)
    const now = c.currentTime + 0.005
    // 沉稳短促的下行小三度/四度双提示（D5 -> A4），低通收敛高频
    tone(c, sfxBus, { type: 'triangle', freq: 587.33, start: now, dur: 0.11, gain: 0.36, attack: 0.007, filterFreq: 1650 })
    tone(c, sfxBus, { type: 'sine', freq: 293.66, start: now, dur: 0.11, gain: 0.16, attack: 0.007 })
    tone(c, sfxBus, { type: 'triangle', freq: 440.0, start: now + 0.135, dur: 0.21, gain: 0.38, attack: 0.008, filterFreq: 1500 })
    tone(c, sfxBus, { type: 'sine', freq: 220.0, start: now + 0.135, dur: 0.21, gain: 0.18, attack: 0.008 })
    return true
  }

  // 3. 陆工来电：柔和真实的办公座机/内线电话铃声（可随时 stopPhoneRing 中断）
  function clearRingNodes() {
    for (const node of ring.nodes) {
      try { node.stop?.() } catch {}
      try { node.disconnect?.() } catch {}
    }
    ring.nodes.clear()
  }

  function emitOnePhoneBurst() {
    if (!state.ringing || !canEmitSfx()) return
    const c = unlockAndResume()
    if (!c) return
    updateBusGains(0.02)
    const now = c.currentTime + 0.01
    const dur = 1.05

    const osc1 = c.createOscillator()
    const osc2 = c.createOscillator()
    const lfo = c.createOscillator()
    const lfoGain = c.createGain()
    const bp = c.createBiquadFilter()
    const env = c.createGain()

    // 经典办公内线双频 440Hz + 480Hz，经 18Hz 柔和颤音调制 + 带通滤波
    osc1.type = 'sine'
    osc2.type = 'sine'
    osc1.frequency.setValueAtTime(440, now)
    osc2.frequency.setValueAtTime(480, now)

    lfo.type = 'sine'
    lfo.frequency.setValueAtTime(18, now)
    lfoGain.gain.setValueAtTime(0.11, now)

    bp.type = 'bandpass'
    bp.frequency.setValueAtTime(520, now)
    bp.Q.setValueAtTime(1.4, now)

    env.gain.setValueAtTime(0.0001, now)
    env.gain.linearRampToValueAtTime(0.26, now + 0.03)
    env.gain.setValueAtTime(0.26, now + dur - 0.05)
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur)

    lfo.connect(lfoGain)
    lfoGain.connect(env.gain)

    osc1.connect(bp)
    osc2.connect(bp)
    bp.connect(env)
    env.connect(sfxBus)

    const tracked = [osc1, osc2, lfo, lfoGain, bp, env]
    tracked.forEach(n => ring.nodes.add(n))

    osc1.onended = () => {
      tracked.forEach(n => {
        try { n.disconnect() } catch {}
        ring.nodes.delete(n)
      })
    }

    osc1.start(now)
    osc2.start(now)
    lfo.start(now)
    osc1.stop(now + dur + 0.02)
    osc2.stop(now + dur + 0.02)
    lfo.stop(now + dur + 0.02)
  }

  function scheduleNextRing() {
    clearTimeout(ring.timer)
    if (!state.ringing) return
    ring.timer = setTimeout(() => {
      if (!state.ringing) return
      if (!state.paused && !state.quiet && !state.hidden) {
        emitOnePhoneBurst()
      }
      scheduleNextRing()
    }, 3100)
  }

  function playPhoneRing() {
    stopPhoneRing()
    state.ringing = true
    if (canEmitSfx()) {
      emitOnePhoneBurst()
    }
    scheduleNextRing()
    return true
  }

  function stopPhoneRing() {
    state.ringing = false
    clearTimeout(ring.timer)
    ring.timer = null
    clearRingNodes()
  }

  // 4. 下班推开玻璃门的轻脆风铃与门声
  function playGlassDoor() {
    if (!canEmitSfx()) return false
    const c = unlockAndResume()
    if (!c) return false
    updateBusGains(0.02)
    const now = c.currentTime + 0.005

    // 轻柔推门气流/阻尼声（带通粉红噪声）
    const src = c.createBufferSource()
    src.buffer = getPinkNoiseBuffer(c)
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.setValueAtTime(420, now)
    bp.frequency.exponentialRampToValueAtTime(760, now + 0.28)
    bp.Q.setValueAtTime(1.8, now)
    const nGain = c.createGain()
    nGain.gain.setValueAtTime(0.0001, now)
    nGain.gain.linearRampToValueAtTime(0.22, now + 0.08)
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42)
    src.connect(bp)
    bp.connect(nGain)
    nGain.connect(sfxBus)
    src.start(now)
    src.stop(now + 0.45)

    // 门框轻脆风铃三音（E6 -> G#6 -> B6，晶莹克制）
    const chimes = [
      { f: 1318.51, t: 0.08, d: 0.78, g: 0.18 },
      { f: 1661.22, t: 0.19, d: 0.85, g: 0.15 },
      { f: 1975.53, t: 0.32, d: 1.05, g: 0.13 }
    ]
    for (const ch of chimes) {
      tone(c, sfxBus, { type: 'sine', freq: ch.f, start: now + ch.t, dur: ch.d, gain: ch.g, attack: 0.005 })
      tone(c, sfxBus, { type: 'sine', freq: ch.f * 2.003, start: now + ch.t, dur: ch.d * 0.45, gain: ch.g * 0.18, attack: 0.004 })
    }
    return true
  }

  // 5. 极轻键盘轻敲（仅在 normal 氛围偶发，绝不干扰讲课）
  function playSoftKeyClick() {
    if (state.ambientMode !== 'normal' || !canEmitAmbient() || state.ducked) return
    const c = ctx
    if (!c || c.state !== 'running') return
    const now = c.currentTime + 0.004
    const count = 2 + Math.floor(Math.random() * 4)
    let offset = 0
    for (let i = 0; i < count; i++) {
      const src = c.createBufferSource()
      src.buffer = getPinkNoiseBuffer(c)
      const bp = c.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.setValueAtTime(1650 + Math.random() * 550, now + offset)
      bp.Q.setValueAtTime(3.2, now + offset)
      const gNode = c.createGain()
      gNode.gain.setValueAtTime(0.0001, now + offset)
      gNode.gain.linearRampToValueAtTime(0.18, now + offset + 0.003)
      gNode.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.022)
      src.connect(bp)
      bp.connect(gNode)
      gNode.connect(ambientBus)
      src.start(now + offset, Math.random() * 1.5, 0.03)
      offset += 0.085 + Math.random() * 0.095
    }
  }

  function scheduleAmbientKeys() {
    clearTimeout(amb.keyTimer)
    amb.keyTimer = null
    if (state.ambientMode !== 'normal' || state.paused || state.quiet || state.hidden) return
    const delay = 4200 + Math.random() * 5800
    amb.keyTimer = setTimeout(() => {
      playSoftKeyClick()
      scheduleAmbientKeys()
    }, delay)
  }

  function stopAmbientNodes() {
    clearTimeout(amb.keyTimer)
    amb.keyTimer = null
    if (amb.source) {
      try { amb.source.stop() } catch {}
      try { amb.source.disconnect() } catch {}
      amb.source = null
    }
    if (amb.filter) {
      try { amb.filter.disconnect() } catch {}
      amb.filter = null
    }
    if (amb.gain) {
      try { amb.gain.disconnect() } catch {}
      amb.gain = null
    }
  }

  function startAmbientBed() {
    if (!canEmitAmbient()) {
      updateBusGains(0.15)
      return
    }
    const c = unlockAndResume()
    if (!c) return
    if (!amb.source) {
      const src = c.createBufferSource()
      src.buffer = getPinkNoiseBuffer(c)
      src.loop = true

      const filter = c.createBiquadFilter()
      filter.type = 'lowpass'

      const gNode = c.createGain()
      gNode.gain.value = 1.0

      src.connect(filter)
      filter.connect(gNode)
      gNode.connect(ambientBus)
      src.start()

      amb.source = src
      amb.filter = filter
      amb.gain = gNode
    }

    // 根据阶段微调低通截止频率：normal 清爽室内、tense 低沉屏息、dusk 柔和暖暗
    const cutoff =
      state.ambientMode === 'tense' ? 210 :
      state.ambientMode === 'dusk' ? 280 : 420
    try {
      amb.filter.frequency.setTargetAtTime(cutoff, c.currentTime, 0.25)
    } catch {}
    updateBusGains(0.28)
    scheduleAmbientKeys()
  }

  function setAmbient(mode) {
    const valid = ['normal', 'tense', 'dusk', 'off']
    const next = valid.includes(mode) ? mode : 'off'
    state.ambientMode = next
    if (next === 'off') {
      stopAmbientNodes()
      updateBusGains(0.18)
      return next
    }
    startAmbientBed()
    return next
  }

  // 6. 人物语音防重叠队列与环境声自动闪避（ducking）
  function setDucking(active) {
    const next = !!active
    if (state.ducked === next) return
    state.ducked = next
    updateBusGains(0.14)
  }

  function pumpVoiceQueue() {
    if (voiceQ.active || state.paused) return
    const item = voiceQ.queue.shift()
    if (!item) {
      setDucking(false)
      return
    }
    setDucking(true)
    const token = { id: item.id, cancel: null, audio: null, cancelled: false }
    voiceQ.active = token

    const finish = (val, isErr = false) => {
      if (voiceQ.active !== token) return
      voiceQ.active = null
      if (isErr) item.reject(val)
      else item.resolve(val)
      clearTimeout(voiceQ.gapTimer)
      if (voiceQ.queue.length > 0 && !state.paused) {
        voiceQ.gapTimer = setTimeout(pumpVoiceQueue, VOICE_GAP_MS)
      } else {
        setDucking(false)
      }
    }

    try {
      const result = item.run({
        onCancel(fn) { token.cancel = fn },
        attachAudio(audioEl) { token.audio = audioEl },
        isCancelled: () => token.cancelled
      })
      Promise.resolve(result).then(v => finish(v, false), err => finish(err, true))
    } catch (err) {
      finish(err, true)
    }
  }

  /**
   * 排队播放人物语音，防止多个角色语音同时重叠。
   * @param {Function} taskFn - 返回 Promise 的语音播放函数，参数提供 { onCancel, attachAudio, isCancelled }
   * @param {{ priority?: 'queue'|'interrupt' }} opts
   */
  function enqueueVoice(taskFn, opts = {}) {
    if (typeof taskFn !== 'function') return Promise.resolve()
    if (opts.priority === 'interrupt') {
      cancelVoiceQueue()
    }
    return new Promise((resolve, reject) => {
      const id = ++voiceQ.seq
      voiceQ.queue.push({ id, run: taskFn, resolve, reject })
      pumpVoiceQueue()
    })
  }

  /**
   * 便捷封装：按队列播放一段 Audio URL，自动绑定音量与 F8 暂停/恢复
   */
  function playVoiceUrl(url, opts = {}) {
    readHostState()
    if (!url || state.paused || state.voiceMode === 'sub' || state.volume <= 0.001) {
      return Promise.resolve(false)
    }
    return enqueueVoice(({ onCancel, attachAudio, isCancelled }) => new Promise((resolve) => {
      if (isCancelled() || state.paused) { resolve(false); return }
      const audio = new Audio(url)
      audio.volume = clamp01(opts.volume ?? state.volume)
      attachAudio(audio)
      let done = false
      const cleanup = (ok) => {
        if (done) return
        done = true
        audio.onended = null
        audio.onerror = null
        resolve(ok)
      }
      onCancel(() => {
        try { audio.pause(); audio.removeAttribute('src') } catch {}
        cleanup(false)
      })
      audio.onended = () => cleanup(true)
      audio.onerror = () => cleanup(false)
      audio.play().catch(() => cleanup(false))
    }), opts)
  }

  function cancelVoiceQueue() {
    clearTimeout(voiceQ.gapTimer)
    voiceQ.gapTimer = null
    while (voiceQ.queue.length) {
      const pending = voiceQ.queue.shift()
      pending.resolve(false)
    }
    if (voiceQ.active) {
      const cur = voiceQ.active
      voiceQ.active = null
      cur.cancelled = true
      try { cur.cancel?.() } catch {}
      if (cur.audio) {
        try { cur.audio.pause(); cur.audio.removeAttribute('src') } catch {}
      }
    }
    setDucking(false)
  }

  function isVoiceActive() {
    return !!voiceQ.active || voiceQ.queue.length > 0
  }

  // 7. 与宿主 F7 / F8 / 音量 / 页面可见性联动
  function syncState(patch = {}) {
    readHostState()
    if (typeof patch.volume === 'number' && Number.isFinite(patch.volume)) {
      state.volume = clamp01(patch.volume)
    }
    if (typeof patch.quiet === 'boolean') state.quiet = patch.quiet
    if (typeof patch.paused === 'boolean') state.paused = patch.paused
    if (typeof patch.voiceMode === 'string') state.voiceMode = patch.voiceMode

    // F8 完全暂停：挂起 AudioContext 并暂停活动语音/铃声定时器
    if (state.paused || state.hidden) {
      clearTimeout(amb.keyTimer)
      amb.keyTimer = null
      clearRingNodes()
      if (voiceQ.active?.audio) {
        try { voiceQ.active.audio.pause() } catch {}
      }
      if (ctx && ctx.state === 'running') {
        try { ctx.suspend().catch(() => {}) } catch {}
      }
      return getState()
    }

    // 恢复运行
    if (ctx && ctx.state === 'suspended') {
      try { ctx.resume().catch(() => {}) } catch {}
    }
    if (voiceQ.active?.audio && voiceQ.active.audio.paused) {
      try { voiceQ.active.audio.volume = state.volume; voiceQ.active.audio.play().catch(() => {}) } catch {}
    } else if (!voiceQ.active && voiceQ.queue.length > 0) {
      pumpVoiceQueue()
    }

    // F7 安静模式：静默所有主动音效与环境声
    if (state.quiet) {
      clearTimeout(amb.keyTimer)
      amb.keyTimer = null
      clearRingNodes()
      updateBusGains(0.08)
    } else {
      if (state.ambientMode !== 'off') {
        startAmbientBed()
      } else {
        updateBusGains(0.1)
      }
    }
    return getState()
  }

  function stopAll() {
    stopPhoneRing()
    cancelVoiceQueue()
    setAmbient('off')
  }

  function getState() {
    return {
      volume: state.volume,
      quiet: state.quiet,
      paused: state.paused,
      voiceMode: state.voiceMode,
      ambientMode: state.ambientMode,
      ringing: state.ringing,
      ducked: state.ducked,
      voiceActive: isVoiceActive(),
      voiceQueueLength: voiceQ.queue.length,
      contextState: ctx ? ctx.state : 'uninitialized'
    }
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      state.hidden = !!document.hidden
      syncState()
    })
  }

  g.SFX24 = Object.freeze({
    playMsgPing,
    playIncidentPing,
    playPhoneRing,
    stopPhoneRing,
    playGlassDoor,
    setAmbient,
    enqueueVoice,
    playVoiceUrl,
    cancelVoiceQueue,
    isVoiceActive,
    setDucking,
    syncState,
    stopAll,
    getState
  })
})(globalThis)
