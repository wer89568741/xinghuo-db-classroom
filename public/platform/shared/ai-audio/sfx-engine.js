/**
 * AG14 纯离线 WebAudio 课堂音效与环境声引擎（public/platform/shared/ai-audio/sfx-engine.js）
 * 零外部依赖、零全局状态污染、严格遵守 F7 安静模式 / F8 暂停 / 音量上限 / 语音闪避（ducking）
 */

const SFX_MASTER_CAP = 0.26;
const AMBIENT_MASTER_CAP = 0.042;
const VOICE_DUCK_FACTOR = 0.32;

function clamp01(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

export function createSfxEngine(initial = {}) {
  let ctx = null;
  let sfxBus = null;
  let ambientBus = null;
  let noiseBuffer = null;
  let destroyed = false;

  const state = {
    volume: clamp01(initial.volume ?? 0.7),
    quiet: Boolean(initial.quiet),
    paused: Boolean(initial.paused),
    ambientMode: 'off',
    ringing: false,
    ducked: false,
    hidden: typeof document !== 'undefined' ? Boolean(document.hidden) : false,
  };

  const amb = { source: null, filter: null, gain: null, keyTimer: null };
  const ring = { timer: null, nodes: new Set() };

  function canEmitSfx() {
    return !destroyed && !state.quiet && !state.paused && !state.hidden && state.volume > 0.001;
  }

  function canEmitAmbient() {
    return canEmitSfx() && state.ambientMode !== 'off';
  }

  function ensureContext() {
    if (destroyed) return null;
    if (ctx) return ctx;
    const Ctor = typeof globalThis !== 'undefined' && (globalThis.AudioContext || globalThis.webkitAudioContext);
    if (!Ctor) return null;
    try {
      ctx = new Ctor();
      sfxBus = ctx.createGain();
      ambientBus = ctx.createGain();
      sfxBus.gain.value = state.volume * SFX_MASTER_CAP;
      ambientBus.gain.value = computeAmbientGain();
      sfxBus.connect(ctx.destination);
      ambientBus.connect(ctx.destination);
    } catch {
      ctx = null;
      return null;
    }
    return ctx;
  }

  function unlockAndResume() {
    const c = ensureContext();
    if (!c || state.paused || state.hidden) return c;
    if (c.state === 'suspended') {
      try { c.resume().catch(() => {}); } catch {}
    }
    return c;
  }

  function computeAmbientGain() {
    if (!canEmitAmbient()) return 0;
    const modeScale =
      state.ambientMode === 'normal' ? 1.0 : state.ambientMode === 'tense' ? 0.55 : state.ambientMode === 'dusk' ? 0.62 : 0;
    const duck = state.ducked ? VOICE_DUCK_FACTOR : 1.0;
    return state.volume * AMBIENT_MASTER_CAP * modeScale * duck;
  }

  function updateBusGains(rampSec = 0.12) {
    if (!ctx || !sfxBus || !ambientBus) return;
    const now = ctx.currentTime;
    const sfxTarget = canEmitSfx() ? state.volume * SFX_MASTER_CAP : 0;
    const ambTarget = computeAmbientGain();
    try {
      sfxBus.gain.cancelScheduledValues(now);
      sfxBus.gain.setTargetAtTime(sfxTarget, now, Math.max(0.015, rampSec * 0.35));
      ambientBus.gain.cancelScheduledValues(now);
      ambientBus.gain.setTargetAtTime(ambTarget, now, Math.max(0.03, rampSec * 0.5));
    } catch {}
  }

  function getPinkNoiseBuffer(c) {
    if (noiseBuffer && noiseBuffer.sampleRate === c.sampleRate) return noiseBuffer;
    const length = c.sampleRate * 3;
    const buf = c.createBuffer(1, length, c.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
      b6 = white * 0.115926;
    }
    noiseBuffer = buf;
    return buf;
  }

  function tone(c, dest, { type = 'sine', freq = 660, start = 0, dur = 0.15, gain = 0.35, attack = 0.008, filterFreq = 0 }) {
    const osc = c.createOscillator();
    const env = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(gain, start + Math.min(attack, dur * 0.4));
    env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    if (filterFreq > 0) {
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(filterFreq, start);
      osc.connect(lp);
      lp.connect(env);
    } else {
      osc.connect(env);
    }
    env.connect(dest);
    osc.start(start);
    osc.stop(start + dur + 0.02);
    return osc;
  }

  function playMsgPing() {
    if (!canEmitSfx()) return false;
    const c = unlockAndResume();
    if (!c) return false;
    updateBusGains(0.02);
    const now = c.currentTime + 0.005;
    tone(c, sfxBus, { type: 'sine', freq: 659.25, start: now, dur: 0.11, gain: 0.32, attack: 0.006, filterFreq: 2200 });
    tone(c, sfxBus, { type: 'sine', freq: 880.0, start: now + 0.075, dur: 0.17, gain: 0.28, attack: 0.006, filterFreq: 2400 });
    return true;
  }

  function playIncidentPing() {
    if (!canEmitSfx()) return false;
    const c = unlockAndResume();
    if (!c) return false;
    updateBusGains(0.02);
    const now = c.currentTime + 0.005;
    tone(c, sfxBus, { type: 'triangle', freq: 587.33, start: now, dur: 0.11, gain: 0.36, attack: 0.007, filterFreq: 1650 });
    tone(c, sfxBus, { type: 'triangle', freq: 440.0, start: now + 0.135, dur: 0.21, gain: 0.38, attack: 0.008, filterFreq: 1500 });
    return true;
  }

  function clearRingNodes() {
    for (const node of ring.nodes) {
      try { node.stop?.(); } catch {}
      try { node.disconnect?.(); } catch {}
    }
    ring.nodes.clear();
  }

  function emitOnePhoneBurst() {
    if (!state.ringing || !canEmitSfx()) return;
    const c = unlockAndResume();
    if (!c) return;
    updateBusGains(0.02);
    const now = c.currentTime + 0.01;
    const dur = 1.05;
    const osc1 = c.createOscillator();
    const osc2 = c.createOscillator();
    const lfo = c.createOscillator();
    const lfoGain = c.createGain();
    const bp = c.createBiquadFilter();
    const env = c.createGain();

    osc1.type = 'sine';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(440, now);
    osc2.frequency.setValueAtTime(480, now);
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(18, now);
    lfoGain.gain.setValueAtTime(0.11, now);
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(520, now);
    bp.Q.setValueAtTime(1.4, now);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.26, now + 0.03);
    env.gain.setValueAtTime(0.26, now + dur - 0.05);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    lfo.connect(lfoGain);
    lfoGain.connect(env.gain);
    osc1.connect(bp);
    osc2.connect(bp);
    bp.connect(env);
    env.connect(sfxBus);

    const tracked = [osc1, osc2, lfo, lfoGain, bp, env];
    tracked.forEach((n) => ring.nodes.add(n));
    osc1.onended = () => {
      tracked.forEach((n) => {
        try { n.disconnect(); } catch {}
        ring.nodes.delete(n);
      });
    };
    osc1.start(now);
    osc2.start(now);
    lfo.start(now);
    osc1.stop(now + dur + 0.02);
    osc2.stop(now + dur + 0.02);
    lfo.stop(now + dur + 0.02);
  }

  function scheduleNextRing() {
    clearTimeout(ring.timer);
    if (!state.ringing || destroyed) return;
    ring.timer = setTimeout(() => {
      if (!state.ringing || destroyed) return;
      if (canEmitSfx()) emitOnePhoneBurst();
      scheduleNextRing();
    }, 3100);
  }

  function playPhoneRing() {
    stopPhoneRing();
    if (destroyed) return false;
    state.ringing = true;
    if (canEmitSfx()) emitOnePhoneBurst();
    scheduleNextRing();
    return true;
  }

  function stopPhoneRing() {
    state.ringing = false;
    clearTimeout(ring.timer);
    ring.timer = null;
    clearRingNodes();
  }

  function playGlassDoor() {
    if (!canEmitSfx()) return false;
    const c = unlockAndResume();
    if (!c) return false;
    updateBusGains(0.02);
    const now = c.currentTime + 0.005;
    const chimes = [
      { f: 1318.51, t: 0.08, d: 0.78, g: 0.18 },
      { f: 1661.22, t: 0.19, d: 0.85, g: 0.15 },
      { f: 1975.53, t: 0.32, d: 1.05, g: 0.13 },
    ];
    for (const ch of chimes) {
      tone(c, sfxBus, { type: 'sine', freq: ch.f, start: now + ch.t, dur: ch.d, gain: ch.g, attack: 0.005 });
    }
    return true;
  }

  function stopAmbientNodes() {
    clearTimeout(amb.keyTimer);
    amb.keyTimer = null;
    for (const key of ['source', 'filter', 'gain']) {
      if (amb[key]) {
        try { amb[key].stop?.(); } catch {}
        try { amb[key].disconnect?.(); } catch {}
        amb[key] = null;
      }
    }
  }

  function startAmbientBed() {
    if (!canEmitAmbient()) {
      updateBusGains(0.15);
      return;
    }
    const c = unlockAndResume();
    if (!c) return;
    if (!amb.source) {
      const src = c.createBufferSource();
      src.buffer = getPinkNoiseBuffer(c);
      src.loop = true;
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      const gNode = c.createGain();
      gNode.gain.value = 1.0;
      src.connect(filter);
      filter.connect(gNode);
      gNode.connect(ambientBus);
      src.start();
      amb.source = src;
      amb.filter = filter;
      amb.gain = gNode;
    }
    const cutoff = state.ambientMode === 'tense' ? 210 : state.ambientMode === 'dusk' ? 280 : 420;
    try { amb.filter.frequency.setTargetAtTime(cutoff, c.currentTime, 0.25); } catch {}
    updateBusGains(0.28);
  }

  function setAmbient(mode) {
    const valid = ['normal', 'tense', 'dusk', 'off'];
    const next = valid.includes(mode) ? mode : 'off';
    state.ambientMode = next;
    if (next === 'off') {
      stopAmbientNodes();
      updateBusGains(0.18);
      return next;
    }
    startAmbientBed();
    return next;
  }

  function setDucking(active) {
    const next = Boolean(active);
    if (state.ducked === next) return;
    state.ducked = next;
    updateBusGains(0.14);
  }

  function syncState(patch = {}) {
    if (destroyed) return getState();
    if (typeof patch.volume === 'number' && Number.isFinite(patch.volume)) state.volume = clamp01(patch.volume);
    if (typeof patch.quiet === 'boolean') state.quiet = patch.quiet;
    if (typeof patch.paused === 'boolean') state.paused = patch.paused;

    if (state.paused || state.hidden) {
      clearTimeout(amb.keyTimer);
      amb.keyTimer = null;
      clearRingNodes();
      if (ctx && ctx.state === 'running') {
        try { ctx.suspend().catch(() => {}); } catch {}
      }
      return getState();
    }
    if (ctx && ctx.state === 'suspended') {
      try { ctx.resume().catch(() => {}); } catch {}
    }
    if (state.quiet) {
      clearRingNodes();
      updateBusGains(0.08);
    } else if (state.ambientMode !== 'off') {
      startAmbientBed();
    } else {
      updateBusGains(0.1);
    }
    return getState();
  }

  function stopAll() {
    stopPhoneRing();
    setAmbient('off');
    setDucking(false);
  }

  function getState() {
    return {
      volume: state.volume,
      quiet: state.quiet,
      paused: state.paused,
      ambientMode: state.ambientMode,
      ringing: state.ringing,
      ducked: state.ducked,
    };
  }

  function handleVisibility() {
    state.hidden = Boolean(document.hidden);
    syncState();
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibility);
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    stopAll();
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibility);
    }
    if (ctx) {
      try { ctx.close().catch(() => {}); } catch {}
      ctx = null;
      sfxBus = null;
      ambientBus = null;
    }
  }

  return {
    playMsgPing,
    playIncidentPing,
    playPhoneRing,
    stopPhoneRing,
    playGlassDoor,
    setAmbient,
    setDucking,
    syncState,
    stopAll,
    getState,
    destroy,
  };
}
