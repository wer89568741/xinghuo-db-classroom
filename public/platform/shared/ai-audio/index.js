/**
 * AG14 全平台统一角色 AI 与语音/音效桥接总入口（public/platform/shared/ai-audio/index.js）
 * 严格遵循 LESSON_CONTRACT_V1.md §5.2：
 * export function createAiAudioBridge(ctx) -> {
 *   askCharacter({ roleId, question }),
 *   playVoiceLine(lineIdOrSpec),
 *   setAiEnabled(bool),
 *   setQuiet(bool),
 *   setPaused(bool),
 *   stopAll(),
 *   getStatus(),
 *   destroy()
 * }
 */

import { createSfxEngine } from './sfx-engine.js';
import { createVoiceManager } from './voice-manager.js';
import { createAiClient } from './ai-client.js';

export function createAiAudioBridge(ctx = {}) {
  const bus = ctx.bus || null;
  const unsubs = [];
  let destroyed = false;

  const sfx = createSfxEngine({
    volume: ctx.volume ?? 0.75,
    quiet: Boolean(ctx.quiet),
    paused: Boolean(ctx.paused),
  });

  const voice = createVoiceManager({
    assetBase: ctx.assetBase,
    manifest: ctx.manifest,
    sfx,
    bus,
    voiceMode: ctx.voiceMode || 'cached_only',
    quiet: Boolean(ctx.quiet),
    paused: Boolean(ctx.paused),
    volume: ctx.volume ?? 0.8,
    ttsEndpoint: ctx.ttsEndpoint,
    onSubtitle: ctx.onSubtitle,
  });

  const ai = createAiClient({
    manifest: ctx.manifest,
    aiEndpoint: ctx.aiEndpoint,
    aiEnabled: ctx.aiEnabled !== false,
    fetchImpl: ctx.fetchImpl,
  });

  function setAiEnabled(enabled) {
    if (destroyed) return;
    ai.setAiEnabled(Boolean(enabled));
    bus?.emit?.('ai:enabled-changed', { aiEnabled: Boolean(enabled) });
  }

  function setQuiet(flag) {
    if (destroyed) return;
    const q = Boolean(flag);
    sfx.syncState({ quiet: q });
    voice.setQuiet(q);
  }

  function setPaused(flag) {
    if (destroyed) return;
    const p = Boolean(flag);
    sfx.syncState({ paused: p });
    voice.setPaused(p);
    if (p) ai.abortPending();
  }

  function setVoiceMode(mode) {
    if (destroyed) return;
    voice.setVoiceMode(mode);
  }

  function setVolume(vol) {
    if (destroyed) return;
    sfx.syncState({ volume: vol });
    voice.setVolume(vol);
  }

  function stopAll() {
    ai.abortPending();
    voice.stopAll();
    sfx.stopAll();
  }

  function playSfx(name) {
    if (destroyed) return false;
    if (name === 'msg') return sfx.playMsgPing();
    if (name === 'incident') return sfx.playIncidentPing();
    if (name === 'phone-ring') return sfx.playPhoneRing();
    if (name === 'phone-stop') { sfx.stopPhoneRing(); return true; }
    if (name === 'glass-door') return sfx.playGlassDoor();
    return false;
  }

  function setAmbient(mode) {
    if (destroyed) return 'off';
    return sfx.setAmbient(mode);
  }

  function getStatus() {
    return {
      ai: ai.getStatus(),
      voice: voice.getStatus(),
      sfx: sfx.getState(),
      destroyed,
    };
  }

  // 自动绑定平台事件总线，保证切课/F7/F8 立刻停止旧音频并防重叠
  if (bus && typeof bus.on === 'function') {
    const u1 = bus.on('teacher:quiet-changed', (p) => {
      if (typeof p?.quietMode === 'boolean') setQuiet(p.quietMode);
    });
    const u2 = bus.on('teacher:pause-changed', (p) => {
      if (typeof p?.paused === 'boolean') setPaused(p.paused);
    });
    const u3 = bus.on('lesson:unloading', () => {
      stopAll();
    });
    for (const u of [u1, u2, u3]) {
      if (typeof u === 'function') unsubs.push(u);
    }
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    while (unsubs.length) {
      const fn = unsubs.pop();
      try { fn(); } catch {}
    }
    stopAll();
    ai.destroy();
    voice.destroy();
    sfx.destroy();
  }

  return {
    askCharacter: (input) => ai.askCharacter(input),
    playVoiceLine: (lineIdOrSpec) => voice.playVoiceLine(lineIdOrSpec),
    setAiEnabled,
    setQuiet,
    setPaused,
    setVoiceMode,
    setVolume,
    playSfx,
    setAmbient,
    stopAll,
    getStatus,
    destroy,
  };
}

export { createSfxEngine } from './sfx-engine.js';
export { createVoiceManager } from './voice-manager.js';
export { createAiClient } from './ai-client.js';
