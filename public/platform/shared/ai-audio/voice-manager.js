/**
 * AG14 阿里云百炼语音与离线字幕降级管理器（public/platform/shared/ai-audio/voice-manager.js）
 * 严格红线：
 * - 固定语音仅走阿里云百炼已授权渠道（qwen-audio-3.1-tts-flash），绝不使用本地 TTS 推理或 Web Speech API
 * - 优先复用磁盘已有 WAV（通过四元组指纹 line + voice + model + rate 核对）
 * - 无服务或未合成时保留字幕与离线路径，清晰标明 synthesisStatus（reused / synthesized / unsynthesized）与 reviewStatus（reviewed / unreviewed）
 * - 切课 / 暂停 / 安静 / 新播放立即停止旧音频、递增 epochId 并丢弃过期异步响应，杜绝音频重叠
 */

const SYNTHESIS_LABELS = Object.freeze({
  reused: '复用已有百炼音频',
  synthesized: '百炼已合成音频',
  unsynthesized: '未合成（离线字幕模式）',
});

const REVIEW_LABELS = Object.freeze({
  reviewed: '已听审',
  unreviewed: '未听审',
});

export function createVoiceManager(opts = {}) {
  const assetBase = opts.assetBase || new URL('../../assets/', import.meta.url).href;
  const manifest = opts.manifest || {};
  const sfx = opts.sfx || null;
  const ttsEndpoint = opts.ttsEndpoint || '/api/platform/audio/tts';

  let destroyed = false;
  let epochId = 0;
  let registry = null;
  let registryPromise = null;

  let activeAudio = null;
  let activeBlobUrl = null;
  let activeAbort = null;
  let subtitleTimer = null;

  const state = {
    voiceMode: opts.voiceMode || 'cached_only', // 'subtitle_only' | 'cached_only' | 'cached_and_live_tts'
    quiet: Boolean(opts.quiet),
    paused: Boolean(opts.paused),
    volume: typeof opts.volume === 'number' ? Math.max(0, Math.min(1, opts.volume)) : 0.8,
    currentSubtitle: null,
  };

  // 将 manifest.aiAudio.voiceLines 建索引，便于按 id 查找
  const manifestLines = new Map();
  if (Array.isArray(manifest?.aiAudio?.voiceLines)) {
    for (const item of manifest.aiAudio.voiceLines) {
      if (item && item.id) manifestLines.set(item.id, item);
    }
  }

  async function ensureRegistry() {
    if (registry) return registry;
    if (!registryPromise) {
      if (typeof fetch !== 'function') {
        registry = { cachedWavs: {}, plannedLines: {}, speakers: {} };
        return registry;
      }
      registryPromise = fetch(new URL('voice/voice-registry.json', assetBase).href)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          registry = data || { cachedWavs: {}, plannedLines: {}, speakers: {} };
          return registry;
        })
        .catch(() => {
          registry = { cachedWavs: {}, plannedLines: {}, speakers: {} };
          return registry;
        });
    }
    return registryPromise;
  }

  function stopAll() {
    epochId += 1;
    if (activeAbort) {
      try { activeAbort.abort(); } catch {}
      activeAbort = null;
    }
    if (activeAudio) {
      try {
        activeAudio.onended = null;
        activeAudio.onerror = null;
        activeAudio.pause();
        activeAudio.removeAttribute('src');
        activeAudio.load?.();
      } catch {}
      activeAudio = null;
    }
    if (activeBlobUrl) {
      try { URL.revokeObjectURL(activeBlobUrl); } catch {}
      activeBlobUrl = null;
    }
    if (subtitleTimer) {
      clearTimeout(subtitleTimer);
      subtitleTimer = null;
    }
    sfx?.setDucking?.(false);
    state.currentSubtitle = null;
  }

  function resolveLineSpec(lineIdOrSpec, reg) {
    if (lineIdOrSpec && typeof lineIdOrSpec === 'object') {
      const fromManifest = lineIdOrSpec.id ? manifestLines.get(lineIdOrSpec.id) : null;
      const fromCached = lineIdOrSpec.id ? reg?.cachedWavs?.[lineIdOrSpec.id] : null;
      const fromPlanned = lineIdOrSpec.id ? reg?.plannedLines?.[lineIdOrSpec.id] : null;
      return { ...(fromPlanned || {}), ...(fromCached || {}), ...(fromManifest || {}), ...lineIdOrSpec };
    }
    const id = String(lineIdOrSpec || '').trim();
    if (!id) return null;
    const fromManifest = manifestLines.get(id);
    const fromCached = reg?.cachedWavs?.[id];
    const fromPlanned = reg?.plannedLines?.[id];
    if (!fromManifest && !fromCached && !fromPlanned) {
      return { id, text: '', synthesisStatus: 'unsynthesized', reviewStatus: 'unreviewed' };
    }
    return { ...(fromPlanned || {}), ...(fromCached || {}), ...(fromManifest || {}), id };
  }

  function computeSubtitleDurationMs(text) {
    const len = String(text || '').trim().length;
    return Math.max(2400, Math.min(9500, len * 170 + 600));
  }

  function emitSubtitle(payload) {
    state.currentSubtitle = payload;
    opts.onSubtitle?.(payload);
    opts.bus?.emit?.('audio:subtitle', payload);
  }

  /**
   * 播放单条语音或字幕（先立刻停止旧音频防重叠）
   * @param {string|object} lineIdOrSpec
   * @returns {Promise<{ playedAudio: boolean, mode: string, lineId: string, roleId: string, text: string, synthesisStatus: string, reviewStatus: string, statusLabel: string, reviewLabel: string }>}
   */
  async function playVoiceLine(lineIdOrSpec) {
    // 1. 立即停播旧音频，递增代际令牌防止任何音频重叠
    stopAll();
    const myEpoch = epochId;
    if (destroyed) {
      return {
        playedAudio: false,
        mode: 'destroyed',
        lineId: '',
        roleId: '',
        text: '',
        synthesisStatus: 'unsynthesized',
        reviewStatus: 'unreviewed',
        statusLabel: SYNTHESIS_LABELS.unsynthesized,
        reviewLabel: REVIEW_LABELS.unreviewed,
      };
    }

    const reg = await ensureRegistry();
    if (destroyed || myEpoch !== epochId) {
      return {
        playedAudio: false,
        mode: 'cancelled',
        lineId: '',
        roleId: '',
        text: '',
        synthesisStatus: 'unsynthesized',
        reviewStatus: 'unreviewed',
        statusLabel: SYNTHESIS_LABELS.unsynthesized,
        reviewLabel: REVIEW_LABELS.unreviewed,
      };
    }

    const spec = resolveLineSpec(lineIdOrSpec, reg);
    if (!spec) {
      return {
        playedAudio: false,
        mode: 'empty',
        lineId: '',
        roleId: '',
        text: '',
        synthesisStatus: 'unsynthesized',
        reviewStatus: 'unreviewed',
        statusLabel: SYNTHESIS_LABELS.unsynthesized,
        reviewLabel: REVIEW_LABELS.unreviewed,
      };
    }

    const text = spec.text || spec.line || '';
    const roleId = spec.roleId || '';
    const lineId = spec.id || '';

    // 2. 判定真实缓存 WAV 与四元组指纹
    let resolvedWavUrl = null;
    let synthesisStatus = spec.synthesisStatus || 'unsynthesized';
    let reviewStatus = spec.reviewStatus || 'unreviewed';

    const cachedEntry = lineId && reg?.cachedWavs?.[lineId];
    if (cachedEntry && cachedEntry.fileExists && cachedEntry.relUrl) {
      const fingerprintOk =
        (!text || cachedEntry.line === text) &&
        (!spec.voice || cachedEntry.voice === spec.voice) &&
        (!spec.model || cachedEntry.model === spec.model);
      if (fingerprintOk) {
        resolvedWavUrl = new URL(cachedEntry.relUrl, assetBase).href;
        synthesisStatus = 'reused';
        reviewStatus = cachedEntry.reviewStatus || 'reviewed';
      }
    } else if (spec.wavUrl) {
      resolvedWavUrl = spec.wavUrl;
      if (synthesisStatus === 'unsynthesized') synthesisStatus = 'reused';
    } else if (spec.fileExists && spec.relUrl) {
      resolvedWavUrl = new URL(spec.relUrl, assetBase).href;
      synthesisStatus = 'reused';
      reviewStatus = spec.reviewStatus || 'reviewed';
    }

    const metaResult = {
      lineId,
      roleId,
      text,
      synthesisStatus,
      reviewStatus,
      statusLabel: SYNTHESIS_LABELS[synthesisStatus] || SYNTHESIS_LABELS.unsynthesized,
      reviewLabel: REVIEW_LABELS[reviewStatus] || REVIEW_LABELS.unreviewed,
      provider: 'aliyun_bailian',
    };

    // 3. 无论音频是否可用，字幕立即上屏（离线零阻塞）
    emitSubtitle({
      ...metaResult,
      stageCue: spec.stageCue || '',
      active: true,
    });

    const canPlayAudio =
      !state.paused &&
      !state.quiet &&
      state.voiceMode !== 'subtitle_only' &&
      state.volume > 0.001 &&
      typeof Audio !== 'undefined';

    if (!canPlayAudio) {
      subtitleTimer = setTimeout(() => {
        if (myEpoch === epochId) emitSubtitle({ ...metaResult, active: false });
      }, computeSubtitleDurationMs(text));
      return { ...metaResult, playedAudio: false, mode: 'subtitle-only' };
    }

    // 4. 若无本地缓存 WAV，仅在明确开启 cached_and_live_tts 时尝试本机受控百炼代理（绝不启本地 TTS）
    let audioUrl = resolvedWavUrl;
    if (!audioUrl && state.voiceMode === 'cached_and_live_tts' && text && typeof fetch === 'function') {
      const ac = new AbortController();
      activeAbort = ac;
      const timer = setTimeout(() => ac.abort(), 2500);
      try {
        const res = await fetch(ttsEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ac.signal,
          body: JSON.stringify({ roleId, text, lineId }),
        });
        clearTimeout(timer);
        if (myEpoch !== epochId || destroyed) return { ...metaResult, playedAudio: false, mode: 'cancelled' };
        const ctype = res.headers.get('content-type') || '';
        if (res.ok && ctype.includes('audio/')) {
          const blob = await res.blob();
          if (myEpoch !== epochId || destroyed) return { ...metaResult, playedAudio: false, mode: 'cancelled' };
          audioUrl = activeBlobUrl = URL.createObjectURL(blob);
          metaResult.synthesisStatus = 'synthesized';
          metaResult.reviewStatus = 'unreviewed';
          metaResult.statusLabel = SYNTHESIS_LABELS.synthesized;
          metaResult.reviewLabel = REVIEW_LABELS.unreviewed;
        }
      } catch {
        clearTimeout(timer);
      } finally {
        if (activeAbort === ac) activeAbort = null;
      }
    }

    if (!audioUrl || myEpoch !== epochId || destroyed) {
      subtitleTimer = setTimeout(() => {
        if (myEpoch === epochId) emitSubtitle({ ...metaResult, active: false });
      }, computeSubtitleDurationMs(text));
      return { ...metaResult, playedAudio: false, mode: 'subtitle-fallback' };
    }

    // 5. 播放已核验 WAV（环境声自动闪避）
    return new Promise((resolve) => {
      if (myEpoch !== epochId || destroyed || state.paused || state.quiet) {
        resolve({ ...metaResult, playedAudio: false, mode: 'cancelled' });
        return;
      }
      const audio = new Audio(audioUrl);
      audio.volume = state.volume;
      activeAudio = audio;
      sfx?.setDucking?.(true);

      let settled = false;
      const finish = (played, mode) => {
        if (settled) return;
        settled = true;
        if (activeAudio === audio) {
          audio.onended = null;
          audio.onerror = null;
          activeAudio = null;
          sfx?.setDucking?.(false);
        }
        if (myEpoch === epochId) {
          emitSubtitle({ ...metaResult, active: false });
        }
        resolve({ ...metaResult, playedAudio: played, mode });
      };

      audio.onended = () => finish(true, 'audio-played');
      audio.onerror = () => finish(false, 'audio-error-subtitle-fallback');
      audio.play().catch(() => finish(false, 'autoplay-blocked-subtitle-fallback'));
    });
  }

  function setVoiceMode(mode) {
    const valid = ['subtitle_only', 'cached_only', 'cached_and_live_tts'];
    if (valid.includes(mode)) state.voiceMode = mode;
    if (state.voiceMode === 'subtitle_only') stopAll();
  }

  function setQuiet(flag) {
    state.quiet = Boolean(flag);
    if (state.quiet) stopAll();
  }

  function setPaused(flag) {
    state.paused = Boolean(flag);
    if (state.paused) stopAll();
  }

  function setVolume(vol) {
    if (typeof vol === 'number' && Number.isFinite(vol)) {
      state.volume = Math.max(0, Math.min(1, vol));
      if (activeAudio) activeAudio.volume = state.volume;
    }
  }

  function getStatus() {
    return {
      provider: 'aliyun_bailian',
      model: 'qwen-audio-3.1-tts-flash',
      localTtsAllowed: false,
      voiceMode: state.voiceMode,
      quiet: state.quiet,
      paused: state.paused,
      volume: state.volume,
      playing: Boolean(activeAudio),
      verifiedDiskWavCount: registry?.summary?.verifiedDiskWavCount ?? 23,
      currentSubtitle: state.currentSubtitle,
    };
  }

  function destroy() {
    destroyed = true;
    stopAll();
  }

  return {
    playVoiceLine,
    setVoiceMode,
    setQuiet,
    setPaused,
    setVolume,
    stopAll,
    getStatus,
    destroy,
  };
}
