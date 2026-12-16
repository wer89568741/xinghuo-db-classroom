/**
 * AG11 全平台克制 UI 交互微音效模块（Web Audio API 合成，零外部音频依赖）
 * 严格遵守 F7 安静模式与主音量 / 音效音量偏好设置。
 */

let ctx = null;

const state = {
  quiet: false,
  muted: false,
  masterVolume: 0.75,
  sfxVolume: 0.65,
  lowPerf: false,
};

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!ctx) {
    try {
      ctx = new AudioCtx();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

function effectiveGain(base) {
  if (state.quiet || state.muted || state.lowPerf) return 0;
  const vol = Math.max(0, Math.min(1, state.masterVolume)) * Math.max(0, Math.min(1, state.sfxVolume));
  return base * vol;
}

function tone({ freqStart, freqEnd, duration = 0.05, type = 'sine', gain = 0.06, delay = 0 }) {
  const g = effectiveGain(gain);
  if (g <= 0.0005) return;
  const ac = getAudioContext();
  if (!ac) return;
  try {
    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const amp = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd && freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }
    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.exponentialRampToValueAtTime(g, now + Math.min(0.012, duration * 0.3));
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(amp);
    amp.connect(ac.destination);
    osc.start(now);
    osc.stop(now + duration + 0.015);
  } catch {
    // 忽略无音频设备或浏览器自动播放策略拦截
  }
}

export function configureAudioFx(next = {}) {
  if (typeof next.quiet === 'boolean') state.quiet = next.quiet;
  if (typeof next.muted === 'boolean') state.muted = next.muted;
  if (typeof next.masterVolume === 'number') state.masterVolume = next.masterVolume;
  if (typeof next.sfxVolume === 'number') state.sfxVolume = next.sfxVolume;
  if (typeof next.lowPerf === 'boolean') state.lowPerf = next.lowPerf;
}

export function getAudioFxState() {
  return { ...state };
}

export function playHover() {
  tone({ freqStart: 880, freqEnd: 1080, duration: 0.026, type: 'sine', gain: 0.025 });
}

export function playClick() {
  tone({ freqStart: 520, freqEnd: 690, duration: 0.044, type: 'triangle', gain: 0.05 });
}

export function playMenuOpen() {
  tone({ freqStart: 350, freqEnd: 460, duration: 0.08, type: 'sine', gain: 0.048, delay: 0 });
  tone({ freqStart: 520, freqEnd: 660, duration: 0.11, type: 'sine', gain: 0.042, delay: 0.045 });
}

export function playMenuClose() {
  tone({ freqStart: 480, freqEnd: 340, duration: 0.085, type: 'sine', gain: 0.04 });
}

export function playNotice() {
  tone({ freqStart: 620, freqEnd: 620, duration: 0.075, type: 'sine', gain: 0.04 });
  tone({ freqStart: 930, freqEnd: 930, duration: 0.095, type: 'sine', gain: 0.032, delay: 0.055 });
}

export function playFreeze(paused) {
  if (paused) {
    tone({ freqStart: 280, freqEnd: 170, duration: 0.09, type: 'sine', gain: 0.045 });
  } else {
    tone({ freqStart: 220, freqEnd: 360, duration: 0.08, type: 'sine', gain: 0.04 });
  }
}

export const audioFx = {
  configure: configureAudioFx,
  getState: getAudioFxState,
  hover: playHover,
  click: playClick,
  menuOpen: playMenuOpen,
  menuClose: playMenuClose,
  notice: playNotice,
  freeze: playFreeze,
};

export default audioFx;
