/**
 * AG11 全平台公共系统设置（web/modules/system-settings.js）
 *
 * 全平台公共模块：严禁硬编码任何具体学科、实验软件或课次内容；
 * 严禁在前端采集、展示或写入任何明文 API 密钥。
 *
 * 导出接口：
 *   export function mountSystemSettings(container, ctx)
 *   返回：{ setGroup, refresh, destroy }
 */

const GROUPS = [
  { id: 'general', label: '常规设置', desc: '全屏、界面缩放、鼠标高亮与投影可读性' },
  { id: 'av', label: '声音与画面', desc: '音量、字幕/代码/结果字号、画质与动效' },
  { id: 'ai-voice', label: 'AI 与语音', desc: '本机服务端托管状态与离线语音试听' },
  { id: 'environment', label: '实验环境', desc: '由当前课程环境适配器提供的专业设置' },
  { id: 'advanced', label: '高级设置', desc: '预演存档清理、恢复默认偏好与快捷键' },
];

const DEFAULT_PREFS = {
  uiScale: 100,
  subtitleSize: 'md', // sm | md | lg | xl
  codeFontSize: 15,
  resultFontSize: 14,
  quality: 'high', // high | standard | low
  animations: true,
  masterVolume: 80,
  voiceVolume: 85,
  sfxVolume: 65,
  subtitlesEnabled: true,
  clickHighlight: false,
  fullscreenPreferred: false,
  projectionHighContrast: false,
};

const VOICE_SAMPLES = [
  {
    id: 'chen',
    name: '陈序（离线 WAV）',
    role: '稳重细致 · 教学引导音色',
    src: '/assets/e24/voice/chenStart.wav',
    line: '点击试听现有离线配音资源，受主音量与角色音量联动控制。',
  },
  {
    id: 'tang',
    name: '唐糖（离线 WAV）',
    role: '活泼清晰 · 互动提示音色',
    src: '/assets/e24/voice/tangCall.wav',
    line: '点击试听现有离线配音资源，用于校验教室音响清晰度。',
  },
  {
    id: 'su',
    name: '苏总监（离线 WAV）',
    role: '沉稳干练 · 任务简报音色',
    src: '/assets/e24/voice/suStart.wav',
    line: '点击试听现有离线配音资源，适合大教室后排人声测试。',
  },
];

const SUBTITLE_PX_MAP = {
  sm: 16,
  md: 20,
  lg: 24,
  xl: 28,
};

const SUBTITLE_REM_MAP = {
  sm: '1rem',
  md: '1.25rem',
  lg: '1.48rem',
  xl: '1.72rem',
};

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizePrefs(raw) {
  return {
    ...DEFAULT_PREFS,
    ...(raw && typeof raw === 'object' ? raw : {}),
  };
}

function applyPrefsToDocument(prefs) {
  const root = document.documentElement;
  if (!root) return;
  const scale = Number(prefs.uiScale) || 100;
  root.style.setProperty('--ui-scale', String(scale / 100));
  root.style.setProperty('--subtitle-size', SUBTITLE_REM_MAP[prefs.subtitleSize] || SUBTITLE_REM_MAP.md);
  root.style.setProperty('--code-font-size', `${Number(prefs.codeFontSize) || 15}px`);
  root.style.setProperty('--result-font-size', `${Number(prefs.resultFontSize) || 14}px`);
  root.dataset.uiScale = String(scale);
  root.dataset.quality = prefs.quality || 'high';
  root.classList.toggle('low-perf', prefs.quality === 'low' || prefs.animations === false);
  root.classList.toggle('high-contrast', Boolean(prefs.projectionHighContrast));
}

export function mountSystemSettings(container, initialCtx = {}) {
  if (!container) {
    throw new Error('mountSystemSettings: container is required');
  }

  let ctx = { ...initialCtx };
  let activeGroup = ctx.initialGroup || 'general';
  let previewMode = 'back-row'; // front | back-row
  let fullscreenNotice = '';
  let voiceStatusText = '';
  let playingVoiceId = null;
  let audioPlayer = null;
  let confirmAction = null; // 'clear-rehearsal' | 'reset-prefs' | null
  let envCheckState = { loading: false, result: null, error: '' };
  let customEnvCleanup = null;

  const rootEl = document.createElement('div');
  rootEl.className = 'ag-settings-root';
  rootEl.dataset.testid = 'system-settings';
  container.appendChild(rootEl);

  const playSfx = (type) => {
    try {
      ctx.playSfx?.(type);
    } catch {
      // ignore
    }
  };

  const getPrefs = () => {
    const raw = typeof ctx.getPrefs === 'function' ? ctx.getPrefs() : ctx.prefs;
    return normalizePrefs(raw);
  };

  const updatePrefs = (patch) => {
    const next = { ...getPrefs(), ...patch };
    ctx.prefs = next;
    applyPrefsToDocument(next);
    if (typeof ctx.updatePrefs === 'function') {
      ctx.updatePrefs(patch, next);
    } else if (typeof ctx.onPrefsChange === 'function') {
      ctx.onPrefsChange(next);
    }
    render();
  };

  const stopVoice = () => {
    if (audioPlayer) {
      try {
        audioPlayer.pause();
        audioPlayer.currentTime = 0;
      } catch {
        // ignore
      }
      audioPlayer = null;
    }
    playingVoiceId = null;
  };

  const handleVoiceAudition = async (sampleId) => {
    const sample = VOICE_SAMPLES.find((v) => v.id === sampleId);
    if (!sample) return;

    if (playingVoiceId === sampleId) {
      stopVoice();
      voiceStatusText = '已停止试听。';
      render();
      return;
    }

    stopVoice();
    const prefs = getPrefs();
    const quiet = Boolean(
      typeof ctx.isQuietMode === 'function' ? ctx.isQuietMode() : ctx.quietMode
    );
    if (quiet) {
      voiceStatusText = '当前处于 F7 安静模式，试听前请先按 F7 解除静音或调高音量。';
      render();
      return;
    }

    const volume = Math.max(0, Math.min(1, (prefs.masterVolume / 100) * (prefs.voiceVolume / 100)));
    try {
      const audio = new Audio(sample.src);
      audio.volume = volume;
      audioPlayer = audio;
      playingVoiceId = sampleId;
      voiceStatusText = `正在播放离线语音：${sample.name}（有效音量 ${Math.round(volume * 100)}%）`;
      render();

      audio.addEventListener('ended', () => {
        if (playingVoiceId === sampleId) {
          playingVoiceId = null;
          voiceStatusText = `${sample.name} 试听完成。`;
          render();
        }
      });
      audio.addEventListener('error', () => {
        if (playingVoiceId === sampleId) {
          playingVoiceId = null;
          voiceStatusText = `离线音频 ${sample.src} 暂不可达，请确认本机预览服务已启动。`;
          render();
        }
      });

      await audio.play();
    } catch {
      playingVoiceId = null;
      voiceStatusText = '浏览器阻止了自动播放或音频文件不可达，请再次点击试听按钮。';
      render();
    }
  };

  const handleToggleFullscreen = async () => {
    fullscreenNotice = '';
    try {
      if (!document.fullscreenElement) {
        if (!document.documentElement.requestFullscreen) {
          throw new Error('Fullscreen unavailable');
        }
        await document.documentElement.requestFullscreen();
        updatePrefs({ fullscreenPreferred: true });
      } else {
        await document.exitFullscreen();
        updatePrefs({ fullscreenPreferred: false });
      }
    } catch {
      fullscreenNotice =
        '当前浏览器环境限制脚本触发全屏，您可以直接按键盘 F11 切换全屏显示。';
      render();
    }
  };

  const getAiStatus = () => {
    const info = typeof ctx.getAiStatus === 'function' ? ctx.getAiStatus() : (ctx.aiStatus || {});
    return {
      configured: Boolean(info.configured),
      providerLabel: info.providerLabel || '本机服务端托管（离线安全模式）',
      statusText: info.statusText || (info.configured ? '本机服务端已就绪' : '待接入 · 离线模式'),
      ttsStatusText: info.ttsStatusText || '离线预录 WAV 可用 · 在线语音合成待接入',
      detail:
        info.detail ||
        '为确保课堂隐私与密钥安全，本平台严禁在前端输入框采集或向浏览器 localStorage 写入任何明文 API 密钥。',
    };
  };

  const getEnvAdapters = () => {
    if (typeof ctx.getEnvAdapters === 'function') {
      const list = ctx.getEnvAdapters();
      if (Array.isArray(list) && list.length) return list;
    }
    if (Array.isArray(ctx.envAdapters) && ctx.envAdapters.length) {
      return ctx.envAdapters;
    }
    if (ctx.envAdapter) return [ctx.envAdapter];
    return [];
  };

  const getStorageSummary = () => {
    if (typeof ctx.getStorageSummary === 'function') {
      return ctx.getStorageSummary();
    }
    return {
      officialCount: Number(ctx.officialSaveCount ?? 0),
      rehearsalCount: Number(ctx.rehearsalSaveCount ?? 0),
      schemaVersion: 1,
    };
  };

  const cleanupEnvPanel = () => {
    if (typeof customEnvCleanup === 'function') {
      try {
        customEnvCleanup();
      } catch {
        // ignore
      }
      customEnvCleanup = null;
    }
  };

  const renderGeneralGroup = (prefs) => {
    const isFs = Boolean(document.fullscreenElement);
    const subPx = Math.round((SUBTITLE_PX_MAP[prefs.subtitleSize] || 20) * (prefs.uiScale / 100));
    const codePx = Math.round((Number(prefs.codeFontSize) || 15) * (prefs.uiScale / 100));
    const resPx = Math.round((Number(prefs.resultFontSize) || 14) * (prefs.uiScale / 100));

    return `
      <div class="ag-settings-card">
        <div class="ag-settings-card-head">
          <div>
            <h2 class="ag-settings-card-title">显示与课堂演示辅助</h2>
            <p class="ag-settings-card-sub">适配教室大屏投影与多分辨率机房显示器</p>
          </div>
        </div>

        <div class="ag-settings-row">
          <div class="ag-settings-row-info">
            <div class="ag-settings-label">屏幕全屏显示</div>
            <div class="ag-settings-desc">隐藏浏览器地址栏与标签页，提供沉浸式课堂画面；受限时可按 F11 回退。</div>
          </div>
          <button type="button" class="ag-set-btn ag-set-btn--primary" data-action="toggle-fullscreen">
            ${isFs ? '退出全屏' : '进入全屏'}
          </button>
        </div>
        ${fullscreenNotice ? `<div class="ag-set-notice">${escHtml(fullscreenNotice)}</div>` : ''}

        <div class="ag-settings-row">
          <div class="ag-settings-row-info">
            <div class="ag-settings-label">界面全局缩放</div>
            <div class="ag-settings-desc">按教室投影距离整体放大按钮与界面排版（即时生效）。</div>
          </div>
          <div class="ag-set-segmented">
            ${[100, 115, 125]
              .map(
                (s) => `
                  <button type="button" class="ag-set-seg-btn ${Number(prefs.uiScale) === s ? 'is-active' : ''}" data-action="set-pref" data-key="uiScale" data-val="${s}">
                    ${s}%
                  </button>
                `
              )
              .join('')}
          </div>
        </div>

        <div class="ag-settings-row">
          <div class="ag-settings-row-info">
            <div class="ag-settings-label">鼠标点击高亮反馈</div>
            <div class="ag-settings-desc">授课点击屏幕时显示柔和光圈，帮助教室后排学生看清教师操作位置。</div>
          </div>
          <button type="button" class="ag-set-switch" role="switch" aria-checked="${Boolean(prefs.clickHighlight)}" data-action="toggle-pref" data-key="clickHighlight" aria-label="鼠标点击高亮"></button>
        </div>

        <div class="ag-settings-row">
          <div class="ag-settings-row-info">
            <div class="ag-settings-label">强光投影高对比模式</div>
            <div class="ag-settings-desc">白天拉帘不足或投影仪亮度偏低时增强界面边框与文字对比度。</div>
          </div>
          <button type="button" class="ag-set-switch" role="switch" aria-checked="${Boolean(prefs.projectionHighContrast)}" data-action="toggle-pref" data-key="projectionHighContrast" aria-label="强光投影高对比模式"></button>
        </div>
      </div>

      <div class="ag-settings-card" data-testid="projection-readability-card">
        <div class="ag-settings-card-head">
          <div>
            <h2 class="ag-settings-card-title">投影可读性测试（教室后排模拟对比）</h2>
            <p class="ag-settings-card-sub">
              实时联动当前「界面缩放 ${prefs.uiScale}%」「字幕字号」「代码 ${prefs.codeFontSize}px」「结果 ${prefs.resultFontSize}px」
            </p>
          </div>
          <div class="ag-set-segmented">
            <button type="button" class="ag-set-seg-btn ${previewMode === 'front' ? 'is-active' : ''}" data-action="set-preview" data-val="front">讲台近景视角</button>
            <button type="button" class="ag-set-seg-btn ${previewMode === 'back-row' ? 'is-active' : ''}" data-action="set-preview" data-val="back-row">教室后排 8 米模拟</button>
          </div>
        </div>

        <div class="ag-projection-preview">
          <div class="ag-projection-bar">
            <span>${previewMode === 'back-row' ? '当前模拟：教室后排 8 米视角（缩小 + 环境光对比度衰减）' : '当前模拟：讲台与前排清晰视角'}</span>
            <span>有效渲染字号：字幕 ${subPx}px · 代码 ${codePx}px · 结果 ${resPx}px</span>
          </div>
          <div class="ag-projection-stage ${previewMode === 'back-row' ? 'is-back-row' : ''}">
            <div class="ag-projection-subtitle-sample" style="font-size: ${subPx}px;">
              <strong>【剧情字幕样本】</strong>请先核对工单中的原始记录，再执行下一步课堂演示操作。
            </div>
            <div class="ag-projection-code-sample" style="font-size: ${codePx}px;">// 课堂代码区字号样本（无学科耦合）
function verifyClassroomStep(stepId, mode) {
  return { stepId, mode, readable: true };
}</div>
            <div class="ag-projection-result-sample" style="font-size: ${resPx}px;">[结果面板样本] 状态：就绪 | 缩放：${prefs.uiScale}% | 建议：若后排辨认吃力，可调至 115% 或 125%</div>
          </div>
        </div>
      </div>
    `;
  };

  const renderAvGroup = (prefs) => `
    <div class="ag-settings-card">
      <div class="ag-settings-card-head">
        <div>
          <h2 class="ag-settings-card-title">声音与分轨音量</h2>
          <p class="ag-settings-card-sub">独立控制总音量、角色对白与界面/环境微音效（遵守 F7 安静模式）</p>
        </div>
      </div>

      ${[
        { key: 'masterVolume', label: '主音量', desc: '控制平台内所有语音与交互音效的总输出响度' },
        { key: 'voiceVolume', label: '角色对白音量', desc: '控制剧情角色配音与离线语音试听音量' },
        { key: 'sfxVolume', label: '环境与界面音效', desc: '控制悬停、点击、暂停菜单展开等克制微音效' },
      ]
        .map(
          (item) => `
            <div class="ag-settings-row">
              <div class="ag-settings-row-info">
                <div class="ag-settings-label">${item.label}</div>
                <div class="ag-settings-desc">${item.desc}</div>
              </div>
              <div class="ag-set-slider-wrap">
                <input type="range" class="ag-set-slider" min="0" max="100" value="${prefs[item.key]}" data-pref="${item.key}" aria-label="${item.label}" />
                <span class="ag-set-slider-val">${prefs[item.key]}%</span>
              </div>
            </div>
          `
        )
        .join('')}
    </div>

    <div class="ag-settings-card">
      <div class="ag-settings-card-head">
        <div>
          <h2 class="ag-settings-card-title">字幕、代码与结果字号</h2>
          <p class="ag-settings-card-sub">针对不同教室屏幕尺寸精细调节阅读字号</p>
        </div>
      </div>

      <div class="ag-settings-row">
        <div class="ag-settings-row-info">
          <div class="ag-settings-label">显示人物字幕</div>
          <div class="ag-settings-desc">关闭后隐藏剧情台词字幕条，建议教学场景保持开启。</div>
        </div>
        <button type="button" class="ag-set-switch" role="switch" aria-checked="${Boolean(prefs.subtitlesEnabled)}" data-action="toggle-pref" data-key="subtitlesEnabled" aria-label="显示人物字幕"></button>
      </div>

      <div class="ag-settings-row">
        <div class="ag-settings-row-info">
          <div class="ag-settings-label">字幕字号</div>
          <div class="ag-settings-desc">实时调整剧情对白字幕的字号阶梯。</div>
        </div>
        <div class="ag-set-segmented">
          ${[
            { v: 'sm', l: '紧凑' },
            { v: 'md', l: '标准' },
            { v: 'lg', l: '教室大号' },
            { v: 'xl', l: '投影超大' },
          ]
            .map(
              (o) => `
                <button type="button" class="ag-set-seg-btn ${prefs.subtitleSize === o.v ? 'is-active' : ''}" data-action="set-pref" data-key="subtitleSize" data-val="${o.v}">
                  ${o.l}
                </button>
              `
            )
            .join('')}
        </div>
      </div>

      <div class="ag-settings-row">
        <div class="ag-settings-row-info">
          <div class="ag-settings-label">代码字号</div>
          <div class="ag-settings-desc">控制实操代码编辑与示例展示区的等宽字号。</div>
        </div>
        <div class="ag-set-segmented">
          ${[14, 15, 16, 18, 20]
            .map(
              (px) => `
                <button type="button" class="ag-set-seg-btn ${Number(prefs.codeFontSize) === px ? 'is-active' : ''}" data-action="set-pref" data-key="codeFontSize" data-val="${px}">
                  ${px}px
                </button>
              `
            )
            .join('')}
        </div>
      </div>

      <div class="ag-settings-row">
        <div class="ag-settings-row-info">
          <div class="ag-settings-label">结果字号</div>
          <div class="ag-settings-desc">控制实验输出表格与状态反馈区的字号。</div>
        </div>
        <div class="ag-set-segmented">
          ${[13, 14, 16, 18]
            .map(
              (px) => `
                <button type="button" class="ag-set-seg-btn ${Number(prefs.resultFontSize) === px ? 'is-active' : ''}" data-action="set-pref" data-key="resultFontSize" data-val="${px}">
                  ${px}px
                </button>
              `
            )
            .join('')}
        </div>
      </div>
    </div>

    <div class="ag-settings-card">
      <div class="ag-settings-card-head">
        <div>
          <h2 class="ag-settings-card-title">画面质量与性能兼容</h2>
          <p class="ag-settings-card-sub">老旧机房电脑可一键切换低配模式，确保流畅无卡顿</p>
        </div>
      </div>

      <div class="ag-settings-row">
        <div class="ag-settings-row-info">
          <div class="ag-settings-label">画面质量预设</div>
          <div class="ag-settings-desc">「低配置兼容」会自动关闭毛玻璃模糊与复杂阴影动效，改用高对比实色深幕。</div>
        </div>
        <div class="ag-set-segmented">
          ${[
            { v: 'high', l: '高' },
            { v: 'standard', l: '标准' },
            { v: 'low', l: '低配置兼容' },
          ]
            .map(
              (o) => `
                <button type="button" class="ag-set-seg-btn ${prefs.quality === o.v ? 'is-active' : ''}" data-action="set-pref" data-key="quality" data-val="${o.v}">
                  ${o.l}
                </button>
              `
            )
            .join('')}
        </div>
      </div>

      <div class="ag-settings-row">
        <div class="ag-settings-row-info">
          <div class="ag-settings-label">界面过渡动画效果</div>
          <div class="ag-settings-desc">关闭后立即减少页面转场与微动效，适合性能受限设备。</div>
        </div>
        <button type="button" class="ag-set-switch" role="switch" aria-checked="${Boolean(prefs.animations)}" data-action="toggle-pref" data-key="animations" aria-label="界面过渡动画效果"></button>
      </div>
    </div>
  `;

  const renderAiVoiceGroup = () => {
    const ai = getAiStatus();
    return `
      <div class="ag-settings-card">
        <div class="ag-settings-card-head">
          <div>
            <h2 class="ag-settings-card-title">AI 服务本机托管状态</h2>
            <p class="ag-settings-card-sub">只读展示服务端托管状态，零明文密钥暴露</p>
          </div>
          <span class="ag-set-badge ${ai.configured ? 'ag-set-badge--ok' : 'ag-set-badge--offline'}">
            ${escHtml(ai.statusText)}
          </span>
        </div>

        <div class="ag-settings-row">
          <div class="ag-settings-row-info">
            <div class="ag-settings-label">服务托管方式</div>
            <div class="ag-settings-desc">${escHtml(ai.providerLabel)}</div>
          </div>
          <span class="ag-set-badge ag-set-badge--muted">只读状态</span>
        </div>

        <div class="ag-settings-row">
          <div class="ag-settings-row-info">
            <div class="ag-settings-label">语音合成（百炼在线能力）</div>
            <div class="ag-settings-desc">${escHtml(ai.ttsStatusText)}</div>
          </div>
          <span class="ag-set-badge ag-set-badge--offline">离线模式</span>
        </div>

        <div class="ag-set-notice ag-set-notice--info">
          🛡 ${escHtml(ai.detail)}
        </div>
      </div>

      <div class="ag-settings-card">
        <div class="ag-settings-card-head">
          <div>
            <h2 class="ag-settings-card-title">离线语音试听（复用既有 WAV 资源）</h2>
            <p class="ag-settings-card-sub">用于课前快速测试教室音响响度与人物音色清晰度</p>
          </div>
          <span class="ag-set-badge ag-set-badge--ok">离线可用</span>
        </div>

        <div class="ag-voice-grid">
          ${VOICE_SAMPLES.map((v) => {
            const isPlaying = playingVoiceId === v.id;
            return `
              <div class="ag-voice-card">
                <div class="ag-voice-head">
                  <span class="ag-voice-name">${escHtml(v.name)}</span>
                </div>
                <div class="ag-voice-line">${escHtml(v.role)}</div>
                <div class="ag-voice-line">${escHtml(v.line)}</div>
                <button type="button" class="ag-set-btn ${isPlaying ? 'ag-set-btn--primary' : ''}" data-action="audition-voice" data-voice-id="${v.id}">
                  ${isPlaying ? '■ 停止试听' : '▶ 试听语音'}
                </button>
              </div>
            `;
          }).join('')}
        </div>

        ${
          voiceStatusText
            ? `<div class="ag-set-notice">${escHtml(voiceStatusText)}</div>`
            : ''
        }
      </div>
    `;
  };

  const renderEnvironmentGroup = () => {
    const adapters = getEnvAdapters();

    const adaptersHtml = adapters.length
      ? adapters
          .map((adapter) => {
            const desc =
              typeof adapter.getConsoleDescriptor === 'function'
                ? adapter.getConsoleDescriptor({})
                : {
                    title: adapter.displayName || '课程实验环境适配器',
                    runModes: typeof adapter.getRunModes === 'function' ? adapter.getRunModes() : [],
                    honestNotice: '',
                  };
            const modes = Array.isArray(desc.runModes) ? desc.runModes : [];
            return `
              <div class="ag-settings-card">
                <div class="ag-settings-card-head">
                  <div>
                    <h2 class="ag-settings-card-title">${escHtml(desc.title || adapter.displayName || '课程实验环境')}</h2>
                    <p class="ag-settings-card-sub">适配器标识：${escHtml(adapter.id || desc.adapterId || 'default')}</p>
                  </div>
                  <span class="ag-set-badge ag-set-badge--ok">插件驱动</span>
                </div>

                ${
                  modes.length
                    ? modes
                        .map(
                          (m) => `
                            <div class="ag-settings-row">
                              <div class="ag-settings-row-info">
                                <div class="ag-settings-label">${escHtml(m.label)}</div>
                                <div class="ag-settings-desc">${escHtml(m.description || '')}</div>
                              </div>
                              <span class="ag-set-badge ${m.available ? 'ag-set-badge--ok' : 'ag-set-badge--offline'}">
                                ${escHtml(m.badgeText || (m.available ? '已就绪' : '待接入'))}
                              </span>
                            </div>
                          `
                        )
                        .join('')
                    : `<div class="ag-settings-desc">当前适配器未声明额外运行模式项。</div>`
                }

                ${
                  desc.honestNotice
                    ? `<div class="ag-set-notice">${escHtml(desc.honestNotice)}</div>`
                    : ''
                }
              </div>
            `;
          })
          .join('')
      : `
        <div class="ag-settings-card">
          <div class="ag-settings-card-head">
            <div>
              <h2 class="ag-settings-card-title">专业实验环境设置</h2>
              <p class="ag-settings-card-sub">具体实验配置随所选课程的环境适配器自动加载</p>
            </div>
            <span class="ag-set-badge ag-set-badge--muted">未选定课程</span>
          </div>
          <div class="ag-set-notice ag-set-notice--info">
            公共系统设置不硬编码任何具体学科软件。进入某门课程后，将自动展示该课程适配器提供的运行方式与只读环境检测。
          </div>
        </div>
      `;

    const checkResultHtml = envCheckState.result
      ? `
        <div class="ag-settings-card">
          <div class="ag-settings-card-head">
            <div>
              <h2 class="ag-settings-card-title">只读环境检测结果</h2>
              <p class="ag-settings-card-sub">${escHtml(envCheckState.result.statusBannerText || '检测完成')}</p>
            </div>
            <span class="ag-set-badge ${envCheckState.result.issueCount === 0 ? 'ag-set-badge--ok' : 'ag-set-badge--offline'}">
              ${envCheckState.result.issueCount === 0 ? '已就绪' : `需关注 ${envCheckState.result.issueCount} 项`}
            </span>
          </div>
          ${(envCheckState.result.checks || [])
            .map(
              (c) => `
                <div class="ag-settings-row">
                  <div class="ag-settings-row-info">
                    <div class="ag-settings-label">${escHtml(c.title)}</div>
                    <div class="ag-settings-desc">${escHtml(c.summary || c.detail || '')}</div>
                  </div>
                  <span class="ag-set-badge ${c.status === 'ready' ? 'ag-set-badge--ok' : 'ag-set-badge--offline'}">
                    ${c.status === 'ready' ? '正常' : c.status === 'warning' ? '提示' : '待处理'}
                  </span>
                </div>
              `
            )
            .join('')}
        </div>
      `
      : '';

    return `
      ${adaptersHtml}
      ${
        typeof ctx.runEnvCheck === 'function'
          ? `
            <div class="ag-settings-card">
              <div class="ag-settings-row">
                <div class="ag-settings-row-info">
                  <div class="ag-settings-label">执行安全只读环境自检</div>
                  <div class="ag-settings-desc">仅检查本机资源、服务与适配器状态，绝不修改任何外部环境。</div>
                </div>
                <button type="button" class="ag-set-btn ag-set-btn--primary" data-action="run-env-check" ${envCheckState.loading ? 'disabled' : ''}>
                  ${envCheckState.loading ? '检测中...' : '运行只读检测'}
                </button>
              </div>
              ${envCheckState.error ? `<div class="ag-set-notice">${escHtml(envCheckState.error)}</div>` : ''}
            </div>
          `
          : ''
      }
      ${checkResultHtml}
      <div data-slot="settings-env-adapter"></div>
    `;
  };

  const renderAdvancedGroup = () => {
    const summary = getStorageSummary();
    return `
      <div class="ag-settings-card">
        <div class="ag-settings-card-head">
          <div>
            <h2 class="ag-settings-card-title">本地存档空间管理</h2>
            <p class="ag-settings-card-sub">严格隔离正式课堂存档、预演存档与平台偏好，不存储任何学生个人隐私</p>
          </div>
          <span class="ag-set-badge ag-set-badge--muted">Schema v${summary.schemaVersion}</span>
        </div>

        <div class="ag-settings-row">
          <div class="ag-settings-row-info">
            <div class="ag-settings-label">当前存档概览</div>
            <div class="ag-settings-desc">
              正式授课存档：<strong>${summary.officialCount}</strong> 份 · 课堂预演存档：<strong>${summary.rehearsalCount}</strong> 份
            </div>
          </div>
        </div>

        <div class="ag-settings-row">
          <div class="ag-settings-row-info">
            <div class="ag-settings-label">清理全部「课堂预演」临时存档</div>
            <div class="ag-settings-desc">仅删除预演空间中的临时进度，<strong>绝不影响任何正式课堂存档</strong>。</div>
          </div>
          <button type="button" class="ag-set-btn ag-set-btn--danger" data-action="ask-confirm" data-confirm="clear-rehearsal">
            清理预演存档
          </button>
        </div>

        ${
          confirmAction === 'clear-rehearsal'
            ? `
              <div class="ag-set-confirm-inline">
                <span>确认清理全部课堂预演存档？（正式课堂存档将被完整保留）</span>
                <div>
                  <button type="button" class="ag-set-btn ag-set-btn--danger" data-action="confirm-clear-rehearsal">确认清理</button>
                  <button type="button" class="ag-set-btn" data-action="cancel-confirm">取消</button>
                </div>
              </div>
            `
            : ''
        }

        <div class="ag-settings-row">
          <div class="ag-settings-row-info">
            <div class="ag-settings-label">恢复默认显示与音量偏好</div>
            <div class="ag-settings-desc">将缩放、字号、画质与音量恢复为出厂推荐值，不删除任何教学进度存档。</div>
          </div>
          <button type="button" class="ag-set-btn" data-action="ask-confirm" data-confirm="reset-prefs">
            恢复默认偏好
          </button>
        </div>

        ${
          confirmAction === 'reset-prefs'
            ? `
              <div class="ag-set-confirm-inline">
                <span>确认恢复默认界面与音量设置？</span>
                <div>
                  <button type="button" class="ag-set-btn ag-set-btn--primary" data-action="confirm-reset-prefs">确认恢复</button>
                  <button type="button" class="ag-set-btn" data-action="cancel-confirm">取消</button>
                </div>
              </div>
            `
            : ''
        }
      </div>

      <div class="ag-settings-card">
        <div class="ag-settings-card-head">
          <div>
            <h2 class="ag-settings-card-title">课堂快捷键分层速查</h2>
            <p class="ag-settings-card-sub">全平台统一快捷键约定，避免课堂误触</p>
          </div>
        </div>
        <div class="ag-shortcut-grid">
          <div class="ag-shortcut-item">
            <span class="ag-kbd">Esc</span>
            <div class="ag-settings-label">分层关闭 / 教师菜单</div>
            <div class="ag-settings-desc">优先关闭当前内部弹窗或右键菜单；无内部弹层时呼出或收起游戏式教师控制台。</div>
          </div>
          <div class="ag-shortcut-item">
            <span class="ag-kbd">Alt + M</span>
            <div class="ag-settings-label">直达教师控制台</div>
            <div class="ag-settings-desc">无论当前处于何种操作层，直接打开或关闭游戏式教师控制台。</div>
          </div>
          <div class="ag-shortcut-item">
            <span class="ag-kbd">F7</span>
            <div class="ag-settings-label">安静模式</div>
            <div class="ag-settings-desc">一键静音角色语音并屏蔽主动打扰，不阻断教师与屏幕的正常操作。</div>
          </div>
          <div class="ag-shortcut-item">
            <span class="ag-kbd">F8</span>
            <div class="ag-settings-label">画面完全定格</div>
            <div class="ag-settings-desc">立即冻结剧情、动画与交互便于讲授分析，不自动弹出菜单，不改变 F7 状态。</div>
          </div>
        </div>
      </div>
    `;
  };

  const render = () => {
    cleanupEnvPanel();
    const prefs = getPrefs();

    let contentHtml = '';
    if (activeGroup === 'general') contentHtml = renderGeneralGroup(prefs);
    else if (activeGroup === 'av') contentHtml = renderAvGroup(prefs);
    else if (activeGroup === 'ai-voice') contentHtml = renderAiVoiceGroup();
    else if (activeGroup === 'environment') contentHtml = renderEnvironmentGroup();
    else contentHtml = renderAdvancedGroup();

    rootEl.innerHTML = `
      <header class="ag-settings-topbar">
        <div class="ag-settings-topbar-left">
          <button type="button" class="ag-settings-back-btn" data-action="back" data-testid="settings-back">
            ← 返回
          </button>
          <div class="ag-settings-title-wrap">
            <h1 class="ag-settings-title">全平台公共系统设置</h1>
            <p class="ag-settings-subtitle">星火数科教学平台 · 所有偏好自动保存并实时生效</p>
          </div>
        </div>
        <span class="ag-settings-save-badge">● 实时自动保存</span>
      </header>

      <div class="ag-settings-body">
        <nav class="ag-settings-sidebar" aria-label="系统设置分组">
          ${GROUPS.map(
            (g) => `
              <button
                type="button"
                class="ag-settings-tab ${activeGroup === g.id ? 'is-active' : ''}"
                data-group-id="${g.id}"
                data-testid="settings-group-${g.id}"
              >
                <span class="ag-settings-tab-name">${g.label}</span>
                <span class="ag-settings-tab-desc">${g.desc}</span>
              </button>
            `
          ).join('')}
        </nav>

        <main class="ag-settings-content" aria-live="polite">
          ${contentHtml}
        </main>
      </div>
    `;

    if (activeGroup === 'environment') {
      const slot = rootEl.querySelector('[data-slot="settings-env-adapter"]');
      const adapters = getEnvAdapters();
      const customAdapter = adapters.find((a) => typeof a.renderSettingsPanel === 'function');
      if (slot && customAdapter) {
        const res = customAdapter.renderSettingsPanel(slot, { refresh: render });
        if (typeof res === 'function') customEnvCleanup = res;
        else if (res && typeof res.destroy === 'function') customEnvCleanup = () => res.destroy();
      }
    }
  };

  const handleClick = async (e) => {
    const tabBtn = e.target.closest('[data-group-id]');
    if (tabBtn) {
      playSfx('click');
      activeGroup = tabBtn.dataset.groupId;
      confirmAction = null;
      render();
      return;
    }

    const actionEl = e.target.closest('[data-action]');
    if (!actionEl) return;
    const action = actionEl.dataset.action;
    playSfx('click');

    if (action === 'back') {
      stopVoice();
      ctx.onBack?.();
      return;
    }

    if (action === 'toggle-fullscreen') {
      await handleToggleFullscreen();
      return;
    }

    if (action === 'set-preview') {
      previewMode = actionEl.dataset.val === 'front' ? 'front' : 'back-row';
      render();
      return;
    }

    if (action === 'set-pref') {
      const key = actionEl.dataset.key;
      const val = actionEl.dataset.val;
      if (['uiScale', 'codeFontSize', 'resultFontSize'].includes(key)) {
        updatePrefs({ [key]: Number(val) });
      } else {
        updatePrefs({ [key]: val });
      }
      return;
    }

    if (action === 'toggle-pref') {
      const key = actionEl.dataset.key;
      const prefs = getPrefs();
      updatePrefs({ [key]: !prefs[key] });
      return;
    }

    if (action === 'audition-voice') {
      await handleVoiceAudition(actionEl.dataset.voiceId);
      return;
    }

    if (action === 'run-env-check' && typeof ctx.runEnvCheck === 'function') {
      envCheckState = { loading: true, result: envCheckState.result, error: '' };
      render();
      try {
        const result = await ctx.runEnvCheck();
        envCheckState = { loading: false, result, error: '' };
      } catch (err) {
        envCheckState = {
          loading: false,
          result: null,
          error: `环境检测暂未完成：${err?.message || '请确认本机预览服务运行中'}`,
        };
      }
      render();
      return;
    }

    if (action === 'ask-confirm') {
      confirmAction = actionEl.dataset.confirm || null;
      render();
      return;
    }

    if (action === 'cancel-confirm') {
      confirmAction = null;
      render();
      return;
    }

    if (action === 'confirm-clear-rehearsal') {
      confirmAction = null;
      ctx.clearAllRehearsalSaves?.();
      render();
      return;
    }

    if (action === 'confirm-reset-prefs') {
      confirmAction = null;
      if (typeof ctx.resetPrefs === 'function') {
        const resetVal = ctx.resetPrefs();
        ctx.prefs = normalizePrefs(resetVal);
        applyPrefsToDocument(ctx.prefs);
      } else {
        updatePrefs({ ...DEFAULT_PREFS });
      }
      render();
    }
  };

  const handleInput = (e) => {
    const slider = e.target.closest('input[data-pref]');
    if (!slider) return;
    const key = slider.dataset.pref;
    const val = Number(slider.value);
    const label = slider.parentElement?.querySelector('.ag-set-slider-val');
    if (label) label.textContent = `${val}%`;
    const next = { ...getPrefs(), [key]: val };
    ctx.prefs = next;
    if (typeof ctx.updatePrefs === 'function') {
      ctx.updatePrefs({ [key]: val }, next);
    } else if (typeof ctx.onPrefsChange === 'function') {
      ctx.onPrefsChange(next);
    }
  };

  const handleFullscreenChange = () => {
    if (activeGroup === 'general') render();
  };

  rootEl.addEventListener('click', handleClick);
  rootEl.addEventListener('input', handleInput);
  document.addEventListener('fullscreenchange', handleFullscreenChange);

  render();

  return {
    setGroup(groupId) {
      if (GROUPS.some((g) => g.id === groupId)) {
        activeGroup = groupId;
        confirmAction = null;
        render();
      }
    },
    refresh(partialCtx = {}) {
      ctx = { ...ctx, ...partialCtx };
      render();
    },
    destroy() {
      stopVoice();
      cleanupEnvPanel();
      rootEl.removeEventListener('click', handleClick);
      rootEl.removeEventListener('input', handleInput);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      rootEl.remove();
    },
  };
}
