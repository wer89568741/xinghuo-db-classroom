/**
 * AG11 游戏式 Esc 教师控制台（web/modules/esc-console.js）
 *
 * 全平台公共模块：严禁硬编码任何具体学科、实验软件或课次内容。
 * 实验环境面板与重新开始选项统一接入实验环境管理中心（env-center / env-center-ui）。
 *
 * 导出接口：
 *   export function mountEscConsole(container, ctx)
 *   返回：{ open, close, toggle, isOpen, setSection, update, destroy }
 */

import { saveMenu, createSaveConsole } from './save-console.js';
import { envCenter } from '/core/env-center.js';
import { mountEnvCenterUI } from './env-center-ui.js';

const MENU_ITEMS = [
  { id: 'resume', num: '01', label: '继续授课', hint: 'Esc', primary: true },
  { id: 'progress', num: '02', label: '教学进度', hint: '章节跳转' },
  { id: 'interaction', num: '03', label: '角色与互动', hint: 'F7 联动' },
  { id: 'environment', num: '04', label: '实验环境', hint: '管理实验' },
  { id: 'av', num: '05', label: '声音与画面', hint: '投影/全屏' },
  { id: 'restart', num: '06', label: '重新开始', hint: '4 项可选' },
  { id: 'exit', num: '07', label: '返回课程大厅', hint: '保存退出' },
];

const DEFAULT_PREFS = {
  masterVolume: 80,
  voiceVolume: 85,
  sfxVolume: 65,
  subtitlesEnabled: true,
  subtitleSize: 'md', // sm | md | lg | xl
  codeFontSize: 15,
  resultFontSize: 14,
  quality: 'standard', // high | standard | low
  uiScale: 100,        // 100 | 115 | 125
  animations: true,
  clickHighlight: false,
  projectionHighContrast: false,
};

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDuration(totalSeconds) {
  const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function normalizePrefs(raw) {
  return {
    ...DEFAULT_PREFS,
    ...(raw && typeof raw === 'object' ? raw : {}),
  };
}

function applyQuickDisplayPrefs(prefs) {
  const root = document.documentElement;
  if (!root) return;
  const scale = Number(prefs.uiScale) || 100;
  root.style.setProperty('--ui-scale', String(scale / 100));
  root.dataset.uiScale = String(scale);
  root.dataset.quality = prefs.quality || 'standard';
  root.classList.toggle('low-perf', prefs.quality === 'low');

  const subMap = {
    sm: '1rem',
    md: '1.25rem',
    lg: '1.45rem',
    xl: '1.7rem',
    standard: '1.1rem',
    large: '1.35rem',
    xlarge: '1.6rem',
  };
  root.style.setProperty('--subtitle-size', subMap[prefs.subtitleSize] || subMap.md);
  root.classList.toggle('high-contrast', Boolean(prefs.projectionHighContrast));
}

export function mountEscConsole(container, initialCtx = {}) {
  if (!container) {
    throw new Error('mountEscConsole: container is required');
  }

  let ctx = { ...initialCtx };
  let isOpenState = Boolean(ctx.initialOpen);
  let activeSection = 'overview'; // overview | progress | interaction | environment | av | restart | exit
  let pendingJumpIndex = null;
  let pendingRestartType = null;  // 'story' | 'experiment' | 'whole-lesson' | null
  let pendingEnvActionId = null;
  let fullscreenNotice = '';
  let toastTimer = null;
  let tickTimer = null;
  let envCenterUiInstance = null;
  let customAdapterCleanup = null;

  const rootEl = document.createElement('div');
  rootEl.className = 'ag-esc-overlay';
  rootEl.setAttribute('role', 'dialog');
  rootEl.setAttribute('aria-modal', 'true');
  rootEl.setAttribute('aria-label', '游戏式教师控制台');
  rootEl.dataset.testid = 'esc-console';
  container.appendChild(rootEl);

  const playSfx = (type) => {
    try {
      ctx.playSfx?.(type);
    } catch {
      // 音效不可用时静默忽略
    }
  };

  const getPrefs = () => {
    const fromCtx = typeof ctx.getPrefs === 'function' ? ctx.getPrefs() : ctx.prefs;
    return normalizePrefs(fromCtx);
  };

  const updatePrefs = (patch) => {
    const next = { ...getPrefs(), ...patch };
    ctx.prefs = next;
    applyQuickDisplayPrefs(next);
    if (typeof ctx.updatePrefs === 'function') {
      ctx.updatePrefs(patch, next);
    } else if (typeof ctx.onPrefsChange === 'function') {
      ctx.onPrefsChange(next);
    }
    syncLowPerfClass();
    render();
  };

  const syncLowPerfClass = () => {
    const prefs = getPrefs();
    const isLow = prefs.quality === 'low' || document.documentElement.classList.contains('low-perf');
    rootEl.classList.toggle('is-low-perf', isLow);
  };

  const getCourseInfo = () => {
    const course = typeof ctx.getCourseInfo === 'function' ? ctx.getCourseInfo() : (ctx.course || {});
    const episode = typeof ctx.getEpisodeInfo === 'function' ? ctx.getEpisodeInfo() : (ctx.episode || {});
    return {
      courseId: course.id || ctx.courseId || 'default',
      episodeId: episode.id || episode.code || ctx.episodeCode || 'E01',
      courseTitle: course.title || ctx.courseTitle || '当前授课课程',
      episodeCode: episode.code || episode.id || ctx.episodeCode || '',
      episodeTitle: episode.title || ctx.episodeTitle || '进行中的教学课时',
      brandName: ctx.brandName || '星火数科 · 实习教学平台',
      brandLogo: ctx.brandLogo || '/assets/e24/assets/spark.svg',
      isRehearsal: Boolean(
        typeof ctx.isRehearsal === 'function' ? ctx.isRehearsal() : ctx.isRehearsal
      ),
    };
  };

  const getChapters = () => {
    const raw = typeof ctx.getChapters === 'function' ? ctx.getChapters() : (ctx.chapters || []);
    const currentIndex = Number(
      typeof ctx.getCurrentStageIndex === 'function'
        ? ctx.getCurrentStageIndex()
        : (ctx.currentStageIndex ?? 0)
    );
    return (Array.isArray(raw) ? raw : []).map((item, idx) => {
      const status =
        item.status ||
        (idx === currentIndex ? 'current' : idx < currentIndex ? 'completed' : 'upcoming');
      return {
        id: item.id ?? `stage-${idx + 1}`,
        index: item.index ?? idx,
        title: item.title || item.name || `教学阶段 ${idx + 1}`,
        task: item.task || item.objective || item.summary || '按课堂引导推进本阶段教学任务',
        thumbnail: item.thumbnail || item.thumb || '',
        badge: item.badge || `0${idx + 1}`.slice(-2),
        status,
      };
    });
  };

  const getHeroes = () => {
    const list = typeof ctx.getHeroes === 'function' ? ctx.getHeroes() : (ctx.heroes || []);
    const activeId =
      typeof ctx.getActiveHeroId === 'function'
        ? ctx.getActiveHeroId()
        : (ctx.activeHeroId || (list[0] && list[0].id) || '');
    const normalized = (Array.isArray(list) ? list : []).map((h) => ({
      id: h.id,
      name: h.name || '当前主角',
      role: h.role || h.title || '岗位实习生',
      portrait: h.portrait || h.avatar || '/assets/e24/assets/portrait-chen.jpg',
      avatar: h.avatar || h.portrait || '/assets/e24/assets/avatar-chen.jpg',
      tagline: h.tagline || '',
    }));
    const current = normalized.find((h) => h.id === activeId) || normalized[0] || {
      id: 'default',
      name: '实习生主角',
      role: '星火数科实习岗位',
      portrait: '/assets/e24/assets/portrait-chen.jpg',
      avatar: '/assets/e24/assets/avatar-chen.jpg',
      tagline: '随时按 Esc 暂停控场，安心掌控课堂节奏。',
    };
    return { list: normalized, current };
  };

  const getRuntimeFlags = () => {
    const flags = typeof ctx.getRuntimeFlags === 'function' ? ctx.getRuntimeFlags() : {};
    return {
      quiet: Boolean(flags.quiet ?? ctx.quietMode ?? false),
      paused: Boolean(flags.paused ?? ctx.hardPaused ?? false),
      elapsedSeconds: Number(
        typeof ctx.getElapsedSeconds === 'function'
          ? ctx.getElapsedSeconds()
          : (flags.elapsedSeconds ?? ctx.elapsedSeconds ?? 0)
      ),
    };
  };

  const getAiStatus = () => {
    const info = typeof ctx.getAiStatus === 'function' ? ctx.getAiStatus() : (ctx.aiStatus || {});
    return {
      configured: Boolean(info.configured),
      modeLabel: info.modeLabel || (info.configured ? '本机服务端已托管' : '离线模式 · 待接入'),
      detail:
        info.detail ||
        'AI 问答与语音合成均由本机服务端统一托管，教师控制台不展示、不采集任何明文 API 密钥。',
    };
  };

  const getEnvDescriptor = () => {
    const adapter = ctx.envAdapter || null;
    const descriptor =
      typeof ctx.getEnvInfo === 'function'
        ? ctx.getEnvInfo()
        : typeof adapter?.getConsoleDescriptor === 'function'
          ? adapter.getConsoleDescriptor({
              courseId: ctx.course?.id || ctx.courseId,
              epId: ctx.episode?.id || ctx.episodeCode,
            })
          : typeof adapter?.getSummary === 'function'
            ? adapter.getSummary()
            : (ctx.envInfo || {});

    const rawModes = Array.isArray(descriptor.modes)
      ? descriptor.modes
      : Array.isArray(descriptor.runModes)
        ? descriptor.runModes
        : typeof adapter?.getRunModes === 'function'
          ? adapter.getRunModes()
          : [];

    const activeModeId =
      ctx.currentRunMode ||
      descriptor.currentModeId ||
      descriptor.defaultRunMode ||
      adapter?.defaultRunMode ||
      (rawModes.find((m) => m.active || m.recommended || m.available)?.id ?? 'simulation');

    const modes = rawModes.map((m) => ({
      id: m.id,
      label: m.label,
      description: m.description || m.reason || '',
      active: m.active !== undefined ? Boolean(m.active) : m.id === activeModeId,
      selectable: m.selectable !== undefined ? Boolean(m.selectable) : Boolean(m.available),
      disabled: m.disabled !== undefined ? Boolean(m.disabled) : !m.available,
      statusText: m.statusText || m.badgeText || (m.available ? '已就绪' : '待接入'),
    }));

    const activeModeObj = modes.find((m) => m.active) || modes[0] || null;
    const isReal = Boolean(descriptor.isReal || activeModeId === 'real');
    const modeLabel =
      descriptor.modeLabel ||
      descriptor.currentModeLabel ||
      activeModeObj?.label ||
      (isReal ? '真实数据库' : '教学模拟');

    return {
      adapter,
      canManage: descriptor.canManage !== false,
      currentModeId: isReal ? 'real' : 'simulation',
      isReal,
      connected: Boolean(descriptor.connected),
      busy: Boolean(descriptor.busy),
      paused: Boolean(descriptor.paused),
      experimentId: descriptor.experimentId || '',
      experimentName: descriptor.experimentName || '',
      spaceId: descriptor.spaceId || '',
      realResetHint:
        descriptor.realResetHint ||
        '当前正在使用真实数据库。如需重新实验，可以创建新的独立实验，原有数据库和备份文件将继续保留。',
      adapterName: descriptor.adapterName || descriptor.title || '实验环境管理中心',
      modeLabel,
      status: descriptor.status || (activeModeObj && !activeModeObj.disabled ? 'simulated-ready' : 'offline'),
      statusLabel: descriptor.statusLabel || activeModeObj?.statusText || '教学模拟已就绪',
      description:
        descriptor.description ||
        descriptor.honestNotice ||
        '可在教学模拟与真实环境之间安全切换，新建或切换实验前会自动保存当前进度。',
      modes,
      actions: Array.isArray(descriptor.actions) ? descriptor.actions : [],
      supportsSimReset:
        descriptor.supportsSimReset !== undefined
          ? Boolean(descriptor.supportsSimReset)
          : !isReal,
    };
  };

  const showToast = (message) => {
    if (!message) return;
    let toast = rootEl.querySelector('.ag-esc-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'ag-esc-toast';
      toast.setAttribute('role', 'status');
      rootEl.appendChild(toast);
    }
    toast.textContent = message;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast?.remove();
    }, 2600);
  };

  const handleToggleFullscreen = async () => {
    fullscreenNotice = '';
    try {
      if (!document.fullscreenElement) {
        if (!document.documentElement.requestFullscreen) {
          throw new Error('Fullscreen API unavailable');
        }
        await document.documentElement.requestFullscreen();
        showToast('已进入全屏授课显示');
      } else {
        await document.exitFullscreen();
        showToast('已退出全屏显示');
      }
    } catch {
      fullscreenNotice =
        '当前浏览器窗口或嵌入环境限制了自动全屏，请直接按键盘 F11 切换整屏显示。';
      showToast('自动全屏受限，可按 F11 切换全屏');
    }
    render();
  };

  const cleanupAdapterPanel = () => {
    if (envCenterUiInstance) {
      try {
        envCenterUiInstance.destroy?.();
      } catch {
        // ignore
      }
      envCenterUiInstance = null;
    }
    if (typeof customAdapterCleanup === 'function') {
      try {
        customAdapterCleanup();
      } catch {
        // ignore
      }
      customAdapterCleanup = null;
    }
  };

  const renderShowcase = (course, chapters, heroInfo, envInfo, flags) => {
    const currentChapter =
      chapters.find((c) => c.status === 'current') || chapters[0] || null;
    const stageTitle = currentChapter
      ? currentChapter.title
      : course.episodeTitle;
    const stageTask = currentChapter
      ? currentChapter.task
      : '点击左侧菜单切换教学进度、调整角色互动或检查实验环境。';

    return `
      <div class="ag-esc-hero-showcase">
        <div class="ag-esc-hero-copy">
          <div class="ag-esc-corp-badge">
            <img class="ag-esc-corp-logo" src="${escHtml(course.brandLogo)}" alt="星火数科标志" />
            <span class="ag-esc-corp-name">${escHtml(course.brandName)}</span>
          </div>

          <div class="ag-esc-stage-summary">
            <div class="ag-esc-stage-kicker">
              ${course.episodeCode ? `${escHtml(course.episodeCode)} · ` : ''}${escHtml(course.episodeTitle)}
            </div>
            <h2 class="ag-esc-stage-title">${escHtml(stageTitle)}</h2>
            <p class="ag-esc-stage-desc">${escHtml(stageTask)}</p>
          </div>

          <div class="ag-esc-quick-cards">
            <div class="ag-esc-metric-card">
              <div class="ag-esc-metric-label">当前实验运行方式</div>
              <div class="ag-esc-metric-value">${escHtml(envInfo.modeLabel)}</div>
            </div>
            <div class="ag-esc-metric-card">
              <div class="ag-esc-metric-label">课堂控场状态</div>
              <div class="ag-esc-metric-value">
                ${flags.paused ? 'F8 画面定格中' : flags.quiet ? 'F7 安静模式' : '正常授课中'}
              </div>
            </div>
          </div>
        </div>

        <div class="ag-esc-hero-visual">
          <img
            class="ag-esc-hero-portrait"
            src="${escHtml(heroInfo.current.portrait)}"
            alt="${escHtml(heroInfo.current.name)}定稿立绘"
          />
          <div class="ag-esc-hero-caption">
            <div class="ag-esc-hero-name">${escHtml(heroInfo.current.name)}</div>
            <div class="ag-esc-hero-role">${escHtml(heroInfo.current.role)}</div>
          </div>
        </div>
      </div>
    `;
  };

  const renderProgressPanel = (chapters) => {
    const selectedChapter =
      pendingJumpIndex !== null ? chapters[pendingJumpIndex] : null;

    const cardsHtml = chapters.length
      ? chapters
          .map((ch, idx) => {
            const statusText =
              ch.status === 'current'
                ? '当前所处'
                : ch.status === 'completed'
                  ? '已推进'
                  : '待讲授';
            const thumbInner = ch.thumbnail
              ? `<img src="${escHtml(ch.thumbnail)}" alt="${escHtml(ch.title)}" />`
              : `<span>${escHtml(ch.badge)}</span>`;
            return `
              <button
                type="button"
                class="ag-esc-chapter-card ${ch.status === 'current' ? 'is-current' : ''} ${pendingJumpIndex === idx ? 'is-selected' : ''}"
                data-action="select-stage"
                data-stage-index="${idx}"
              >
                <div class="ag-esc-chapter-top">
                  <div class="ag-esc-chapter-thumb">${thumbInner}</div>
                  <div class="ag-esc-chapter-head">
                    <div class="ag-esc-chapter-name">${escHtml(ch.title)}</div>
                    <span class="ag-esc-chapter-status ag-esc-chapter-status--${escHtml(ch.status)}">
                      ${statusText}
                    </span>
                  </div>
                </div>
                <div class="ag-esc-chapter-task">${escHtml(ch.task)}</div>
              </button>
            `;
          })
          .join('')
      : `<div class="ag-esc-notice ag-esc-notice--info">
           <span class="ag-esc-notice-icon">ℹ</span>
           <span>当前课时暂未配置多阶段章节目录，可直接点击左侧「继续授课」。</span>
         </div>`;

    const confirmHtml = selectedChapter
      ? `
        <div class="ag-esc-confirm-box" data-testid="esc-jump-confirm">
          <div class="ag-esc-confirm-title">确认跳转至：${escHtml(selectedChapter.title)}</div>
          <div class="ag-esc-confirm-desc">
            跳转仅切换剧情节点，不会伪造已完成实验结果或修改真实数据。确认后将立即切入该阶段并收起控制台。
          </div>
          <div class="ag-esc-confirm-actions">
            <button type="button" class="ag-esc-btn ag-esc-btn--primary" data-action="confirm-jump">
              确认切换剧情节点
            </button>
            <button type="button" class="ag-esc-btn ag-esc-btn--ghost" data-action="cancel-jump">
              取消
            </button>
          </div>
        </div>
      `
      : '';

    return `
      <div class="ag-esc-panel" data-panel="progress">
        <div class="ag-esc-panel-header">
          <div class="ag-esc-panel-title-wrap">
            <h2 class="ag-esc-panel-title">教学进度与章节跳转</h2>
            <p class="ag-esc-panel-subtitle">按本课剧情节点与教学任务任意切换，方便课堂回顾或跳过已讲段落</p>
          </div>
          <span class="ag-esc-pill">共 ${chapters.length} 个阶段</span>
        </div>
        <div class="ag-esc-panel-body">
          <div class="ag-esc-notice">
            <span class="ag-esc-notice-icon">⚠</span>
            <span><strong>诚实教学提示：</strong>跳转仅切换剧情节点，不会伪造已完成实验结果或修改真实数据。</span>
          </div>
          ${confirmHtml}
          <div class="ag-esc-stage-grid">${cardsHtml}</div>
        </div>
      </div>
    `;
  };

  const renderInteractionPanel = (heroInfo, flags, aiStatus, prefs) => {
    const heroSwitchHtml =
      heroInfo.list.length > 1
        ? `
          <div class="ag-esc-hero-picker">
            ${heroInfo.list
              .map(
                (h) => `
                  <button
                    type="button"
                    class="ag-esc-hero-option ${h.id === heroInfo.current.id ? 'is-selected' : ''}"
                    data-action="switch-hero"
                    data-hero-id="${escHtml(h.id)}"
                  >
                    <img class="ag-esc-hero-avatar" src="${escHtml(h.avatar)}" alt="${escHtml(h.name)}" />
                    <div>
                      <div class="ag-esc-row-label">${escHtml(h.name)}</div>
                      <div class="ag-esc-row-desc">${escHtml(h.role)}</div>
                    </div>
                  </button>
                `
              )
              .join('')}
          </div>
        `
        : `
          <div class="ag-esc-row">
            <div class="ag-esc-row-info">
              <div class="ag-esc-row-label">${escHtml(heroInfo.current.name)}（${escHtml(heroInfo.current.role)}）</div>
              <div class="ag-esc-row-desc">当前课时为单主角固定叙事视角，无需切换主角。</div>
            </div>
            <span class="ag-esc-pill">固定视角</span>
          </div>
        `;

    return `
      <div class="ag-esc-panel" data-panel="interaction">
        <div class="ag-esc-panel-header">
          <div class="ag-esc-panel-title-wrap">
            <h2 class="ag-esc-panel-title">角色与课堂互动</h2>
            <p class="ag-esc-panel-subtitle">管理主角视角、角色主动打扰（联动 F7）以及 AI 与语音字幕状态</p>
          </div>
        </div>
        <div class="ag-esc-panel-body">
          <div class="ag-esc-section-card">
            <h3 class="ag-esc-section-title">
              <span>主角视角</span>
              <span class="ag-esc-pill">${escHtml(heroInfo.current.name)}</span>
            </h3>
            ${heroSwitchHtml}
          </div>

          <div class="ag-esc-section-card">
            <h3 class="ag-esc-section-title">
              <span>角色主动互动与安静模式</span>
              <span class="ag-esc-pill ${flags.quiet ? 'ag-esc-pill--warn' : 'ag-esc-pill--ok'}">
                ${flags.quiet ? 'F7 安静模式已开启' : '角色互动已开启'}
              </span>
            </h3>
            <div class="ag-esc-row">
              <div class="ag-esc-row-info">
                <div class="ag-esc-row-label">允许角色主动发言与提示</div>
                <div class="ag-esc-row-desc">
                  关闭后等同于按下 <strong>F7 安静模式</strong>：静音角色语音并暂停主动弹窗打扰，仍保持全部操作能力。
                </div>
              </div>
              <button
                type="button"
                class="ag-esc-switch"
                role="switch"
                aria-checked="${!flags.quiet}"
                aria-label="切换角色主动互动"
                data-action="toggle-quiet"
              ></button>
            </div>
            <div class="ag-esc-row">
              <div class="ag-esc-row-info">
                <div class="ag-esc-row-label">课堂字幕显示</div>
                <div class="ag-esc-row-desc">建议教室投影时保持开启，配合大号字幕便于后排阅读。</div>
              </div>
              <button
                type="button"
                class="ag-esc-switch"
                role="switch"
                aria-checked="${Boolean(prefs.subtitlesEnabled)}"
                aria-label="切换课堂字幕"
                data-action="toggle-subtitles"
              ></button>
            </div>
          </div>

          <div class="ag-esc-section-card">
            <h3 class="ag-esc-section-title">
              <span>AI 问答与语音服务状态</span>
              <span class="ag-esc-pill ${aiStatus.configured ? 'ag-esc-pill--ok' : 'ag-esc-pill--offline'}">
                ${escHtml(aiStatus.modeLabel)}
              </span>
            </h3>
            <div class="ag-esc-notice ag-esc-notice--info">
              <span class="ag-esc-notice-icon">🛡</span>
              <span>${escHtml(aiStatus.detail)}</span>
            </div>
          </div>
        </div>
      </div>
    `;
  };

  const renderEnvironmentPanel = (envInfo, course, flags) => {
    const statusPillClass =
      envInfo.status === 'ready' || envInfo.status === 'simulated-ready'
        ? 'ag-esc-pill--ok'
        : envInfo.status === 'warning'
          ? 'ag-esc-pill--warn'
          : 'ag-esc-pill--offline';

    const pauseNotice = flags.paused
      ? `
        <div class="ag-esc-notice">
          <span class="ag-esc-notice-icon">⏸</span>
          <span>当前课堂处于 <strong>F8 完全暂停</strong> 状态，已冻结画面与新操作。请先按 F8 解除暂停后再切换或新建实验。</span>
        </div>
      `
      : envInfo.busy
        ? `
          <div class="ag-esc-notice">
            <span class="ag-esc-notice-icon">⏳</span>
            <span>当前有实验操作正在执行，请等待本次操作完成后再切换或新建实验。</span>
          </div>
        `
        : '';

    return `
      <div class="ag-esc-panel" data-panel="environment">
        <div class="ag-esc-panel-header">
          <div class="ag-esc-panel-title-wrap">
            <h2 class="ag-esc-panel-title">实验环境与实验管理</h2>
            <p class="ag-esc-panel-subtitle">统一管理教学模拟与真实环境，自动保存并保留所有历史实验</p>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            ${
              ctx.openLessonTools
                ? '<button type="button" class="ag-esc-btn" data-action="lesson-tools">本课工具</button>'
                : ''
            }
            <span class="ag-esc-pill ${statusPillClass}">${escHtml(envInfo.statusLabel)}</span>
          </div>
        </div>
        <div class="ag-esc-panel-body">
          ${pauseNotice}
          <div class="ag-esc-env-center-slot" data-slot="esc-env-center" data-testid="esc-env-center"></div>
          <div class="ag-esc-adapter-slot" data-slot="env-adapter"></div>
        </div>
      </div>
    `;
  };

  const renderAvPanel = (prefs) => {
    const isFs = Boolean(document.fullscreenElement);
    return `
      <div class="ag-esc-panel" data-panel="av">
        <div class="ag-esc-panel-header">
          <div class="ag-esc-panel-title-wrap">
            <h2 class="ag-esc-panel-title">声音与画面</h2>
            <p class="ag-esc-panel-subtitle">实时调节课堂音量、画面质量、投影缩放与全屏显示</p>
          </div>
          ${
            typeof ctx.openSystemSettings === 'function'
              ? `<button type="button" class="ag-esc-btn" data-action="open-settings">完整系统设置</button>`
              : ''
          }
        </div>
        <div class="ag-esc-panel-body">
          <div class="ag-esc-section-card">
            <h3 class="ag-esc-section-title"><span>音量控制</span></h3>
            <div class="ag-esc-row">
              <div class="ag-esc-row-info">
                <div class="ag-esc-row-label">主音量</div>
              </div>
              <div class="ag-esc-slider-wrap">
                <input type="range" class="ag-esc-slider" min="0" max="100" value="${prefs.masterVolume}" data-pref="masterVolume" aria-label="主音量" />
                <span class="ag-esc-slider-val">${prefs.masterVolume}%</span>
              </div>
            </div>
            <div class="ag-esc-row">
              <div class="ag-esc-row-info">
                <div class="ag-esc-row-label">人物对白音量</div>
              </div>
              <div class="ag-esc-slider-wrap">
                <input type="range" class="ag-esc-slider" min="0" max="100" value="${prefs.voiceVolume}" data-pref="voiceVolume" aria-label="人物对白音量" />
                <span class="ag-esc-slider-val">${prefs.voiceVolume}%</span>
              </div>
            </div>
            <div class="ag-esc-row">
              <div class="ag-esc-row-info">
                <div class="ag-esc-row-label">环境与界面音效</div>
              </div>
              <div class="ag-esc-slider-wrap">
                <input type="range" class="ag-esc-slider" min="0" max="100" value="${prefs.sfxVolume}" data-pref="sfxVolume" aria-label="环境与界面音效" />
                <span class="ag-esc-slider-val">${prefs.sfxVolume}%</span>
              </div>
            </div>
          </div>

          <div class="ag-esc-section-card">
            <h3 class="ag-esc-section-title"><span>画面与投影显示</span></h3>
            <div class="ag-esc-row">
              <div class="ag-esc-row-info">
                <div class="ag-esc-row-label">字幕显示</div>
                <div class="ag-esc-row-desc">开启或关闭课堂人物台词字幕条</div>
              </div>
              <button
                type="button"
                class="ag-esc-switch"
                role="switch"
                aria-checked="${Boolean(prefs.subtitlesEnabled)}"
                data-action="toggle-subtitles"
                aria-label="切换字幕"
              ></button>
            </div>
            <div class="ag-esc-row">
              <div class="ag-esc-row-info">
                <div class="ag-esc-row-label">画面质量</div>
                <div class="ag-esc-row-desc">老旧机房建议选择「低配置兼容」，自动关闭模糊与重动效</div>
              </div>
              <div class="ag-esc-segmented">
                ${[
                  { v: 'high', l: '高' },
                  { v: 'standard', l: '标准' },
                  { v: 'low', l: '低配置兼容' },
                ]
                  .map(
                    (o) => `
                      <button type="button" class="ag-esc-seg-btn ${prefs.quality === o.v ? 'is-active' : ''}" data-action="set-pref" data-key="quality" data-val="${o.v}">
                        ${o.l}
                      </button>
                    `
                  )
                  .join('')}
              </div>
            </div>
            <div class="ag-esc-row">
              <div class="ag-esc-row-info">
                <div class="ag-esc-row-label">显示缩放</div>
                <div class="ag-esc-row-desc">放大界面字号以适应教室大屏投影</div>
              </div>
              <div class="ag-esc-segmented">
                ${[100, 115, 125]
                  .map(
                    (s) => `
                      <button type="button" class="ag-esc-seg-btn ${Number(prefs.uiScale) === s ? 'is-active' : ''}" data-action="set-pref" data-key="uiScale" data-val="${s}">
                        ${s}%
                      </button>
                    `
                  )
                  .join('')}
              </div>
            </div>
            <div class="ag-esc-row">
              <div class="ag-esc-row-info">
                <div class="ag-esc-row-label">整个平台全屏</div>
                <div class="ag-esc-row-desc">沉浸式全屏讲课；若浏览器受限可随时按 F11 回退</div>
              </div>
              <button type="button" class="ag-esc-btn ag-esc-btn--primary" data-action="toggle-fullscreen">
                ${isFs ? '退出全屏' : '进入全屏'}
              </button>
            </div>
            ${
              fullscreenNotice
                ? `<div class="ag-esc-notice"><span class="ag-esc-notice-icon">ℹ</span><span>${escHtml(fullscreenNotice)}</span></div>`
                : ''
            }
          </div>
        </div>
      </div>
    `;
  };

  const renderRestartPanel = (course, envInfo, flags) => {
    const isBlockedByPause = Boolean(flags.paused);
    const isBlockedByBusy = Boolean(envInfo.busy);
    const labRestartLocked = isBlockedByPause || isBlockedByBusy;

    const storyConfirm =
      pendingRestartType === 'story'
        ? `
          <div class="ag-esc-confirm-box" data-testid="esc-restart-story-confirm">
            <div class="ag-esc-confirm-title">确认重新开始本课剧情？</div>
            <div class="ag-esc-confirm-desc">
              ${
                course.isRehearsal
                  ? '当前处于「课堂预演」模式，仅从开场重新播放预演剧情，不影响正式课堂存档，当前实验数据与备份成果也会继续保留。'
                  : '将从本课开场重新播放剧情，当前实验数据、数据库状态与备份成果都会被安全保留。'
              }
            </div>
            <div class="ag-esc-confirm-actions">
              <button type="button" class="ag-esc-btn ag-esc-btn--primary" data-action="confirm-restart-story">
                确认重新开始剧情
              </button>
              <button type="button" class="ag-esc-btn ag-esc-btn--ghost" data-action="cancel-restart">
                取消
              </button>
            </div>
          </div>
        `
        : '';

    const experimentConfirm =
      pendingRestartType === 'experiment'
        ? `
          <div class="ag-esc-confirm-box" data-testid="esc-restart-experiment-confirm">
            <div class="ag-esc-confirm-title">确认创建干净的新实验环境？</div>
            <div class="ag-esc-confirm-desc">
              ${
                envInfo.isReal
                  ? escHtml(envInfo.realResetHint)
                  : '系统将先自动保存当前实验进度与成果，再为您创建一个全新的干净实验环境，不会删除任何历史实验记录。'
              }
            </div>
            <div class="ag-esc-confirm-actions">
              <button type="button" class="ag-esc-btn ag-esc-btn--primary" data-action="confirm-restart-experiment">
                确认创建新实验
              </button>
              <button type="button" class="ag-esc-btn ag-esc-btn--ghost" data-action="cancel-restart">
                取消
              </button>
            </div>
          </div>
        `
        : '';

    const wholeLessonConfirm =
      pendingRestartType === 'whole-lesson'
        ? `
          <div class="ag-esc-confirm-box" data-testid="esc-restart-lesson-confirm">
            <div class="ag-esc-confirm-title">确认重新开始整节课？</div>
            <div class="ag-esc-confirm-desc">
              系统会先安全保存当前课堂记录与已有实验，随后重新开始本课剧情、创建干净的新实验环境并重置课堂计时。原有数据库和备份文件将继续保留。
            </div>
            <div class="ag-esc-confirm-actions">
              <button type="button" class="ag-esc-btn ag-esc-btn--danger" data-action="confirm-restart-whole-lesson">
                确认重新开始整节课
              </button>
              <button type="button" class="ag-esc-btn ag-esc-btn--ghost" data-action="cancel-restart">
                取消
              </button>
            </div>
          </div>
        `
        : '';

    const blockedReasonText = isBlockedByPause
      ? '当前课堂已按 F8 完全暂停，请先解除暂停后再执行此操作。'
      : isBlockedByBusy
        ? '当前有实验操作正在执行，请等待本次操作完成后再试。'
        : '';

    return `
      <div class="ag-esc-panel" data-panel="restart">
        <div class="ag-esc-panel-header">
          <div class="ag-esc-panel-title-wrap">
            <h2 class="ag-esc-panel-title">重新开始</h2>
            <p class="ag-esc-panel-subtitle">所有重开操作都会自动保护历史实验与已有备份，请按课堂需要选择</p>
          </div>
        </div>
        <div class="ag-esc-panel-body">
          ${
            blockedReasonText
              ? `<div class="ag-esc-notice"><span class="ag-esc-notice-icon">ℹ</span><span>${escHtml(blockedReasonText)}</span></div>`
              : ''
          }

          <div class="ag-esc-section-card" data-testid="esc-restart-option-story">
            <h3 class="ag-esc-section-title">
              <span>① 重新开始剧情</span>
              <span class="ag-esc-pill ag-esc-pill--ok">保留实验数据</span>
            </h3>
            <div class="ag-esc-row">
              <div class="ag-esc-row-info">
                <div class="ag-esc-row-label">从本课开场重新播放</div>
                <div class="ag-esc-row-desc">
                  从本课开场重新播放，保留当前实验数据和备份成果。
                </div>
              </div>
              <button type="button" class="ag-esc-btn" data-action="ask-restart-story">
                重新开始剧情
              </button>
            </div>
            ${storyConfirm}
          </div>

          <div class="ag-esc-section-card" data-testid="esc-restart-option-experiment">
            <h3 class="ag-esc-section-title">
              <span>② 重新开始实验</span>
              <span class="ag-esc-pill ${envInfo.isReal ? 'ag-esc-pill--warn' : 'ag-esc-pill--ok'}">
                ${envInfo.isReal ? '新建独立实验' : '保留历史实验'}
              </span>
            </h3>
            <div class="ag-esc-row">
              <div class="ag-esc-row-info">
                <div class="ag-esc-row-label">创建干净的新实验环境</div>
                <div class="ag-esc-row-desc">
                  ${
                    envInfo.isReal
                      ? escHtml(envInfo.realResetHint)
                      : '保留历史实验，创建干净的新实验环境。'
                  }
                </div>
              </div>
              <button
                type="button"
                class="ag-esc-btn"
                data-action="ask-restart-experiment"
                ${labRestartLocked ? 'disabled' : ''}
              >
                重新开始实验
              </button>
            </div>
            ${experimentConfirm}
          </div>

          <div class="ag-esc-section-card" data-testid="esc-restart-option-lesson">
            <h3 class="ag-esc-section-title">
              <span>③ 重新开始整节课</span>
              <span class="ag-esc-pill ag-esc-pill--warn">自动保存原课堂</span>
            </h3>
            <div class="ag-esc-row">
              <div class="ag-esc-row-info">
                <div class="ag-esc-row-label">保存当前课堂并全新开始</div>
                <div class="ag-esc-row-desc">
                  保存当前课堂，重新开始剧情、实验和课堂计时。
                </div>
              </div>
              <button
                type="button"
                class="ag-esc-btn ag-esc-btn--danger"
                data-action="ask-restart-whole-lesson"
                ${labRestartLocked ? 'disabled' : ''}
              >
                重新开始整节课
              </button>
            </div>
            ${wholeLessonConfirm}
          </div>

          <div class="ag-esc-section-card" data-testid="esc-restart-option-history">
            <h3 class="ag-esc-section-title">
              <span>④ 管理历史实验</span>
              <span class="ag-esc-pill ag-esc-pill--ok">实验环境管理中心</span>
            </h3>
            <div class="ag-esc-row">
              <div class="ag-esc-row-info">
                <div class="ag-esc-row-label">打开历史实验列表与环境管理</div>
                <div class="ag-esc-row-desc">
                  查看、继续、重命名、归档或管理已有实验。
                </div>
              </div>
              <button type="button" class="ag-esc-btn ag-esc-btn--primary" data-action="open-history-manager">
                管理历史实验
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  };

  const renderExitPanel = (course) => `
    <div class="ag-esc-panel" data-panel="exit">
      <div class="ag-esc-panel-header">
        <div class="ag-esc-panel-title-wrap">
          <h2 class="ag-esc-panel-title">安全保存并退出课堂</h2>
          <p class="ag-esc-panel-subtitle">离开前自动保存本课独立进度，下次可从课程启动页「继续授课」无缝接续</p>
        </div>
      </div>
      <div class="ag-esc-panel-body">
        <div class="ag-esc-notice ag-esc-notice--info">
          <span class="ag-esc-notice-icon">💾</span>
          <span>
            ${
              course.isRehearsal
                ? '当前为「课堂预演」模式，退出时仅保存至独立预演空间，绝不污染正式课堂存档。'
                : '当前为「正式授课」模式，退出时自动保存本课当前剧情节点与角色选择至独立课时存档。'
            }
          </span>
        </div>

        <div class="ag-esc-section-card">
          <div class="ag-esc-row">
            <div class="ag-esc-row-info">
              <div class="ag-esc-row-label">返回本课启动页</div>
              <div class="ag-esc-row-desc">回到当前课程的启动主菜单，可查看教学资料、检测环境或切换课次。</div>
            </div>
            <button type="button" class="ag-esc-btn ag-esc-btn--primary" data-action="exit-launch">
              保存并返回启动页
            </button>
          </div>
          <div class="ag-esc-row">
            <div class="ag-esc-row-info">
              <div class="ag-esc-row-label">返回全平台课程大厅</div>
              <div class="ag-esc-row-desc">保存当前进度后退回课程大厅，选择其他课程或打开平台系统设置。</div>
            </div>
            <button type="button" class="ag-esc-btn" data-action="exit-hall">
              保存并返回课程大厅
            </button>
          </div>
        </div>
      </div>
    </div>
  `;

  const getSaves = () => ctx.getSaves?.();
  const saves = createSaveConsole(rootEl, escHtml, getSaves, () => close(), id => setSection(id),
    showToast, () => getRuntimeFlags().paused);

  const render = () => {
    cleanupAdapterPanel();
    syncLowPerfClass();

    const course = getCourseInfo();
    const chapters = getChapters();
    const heroInfo = getHeroes();
    const flags = getRuntimeFlags();
    const aiStatus = getAiStatus();
    const envInfo = getEnvDescriptor();
    const prefs = getPrefs();

    const currentChapter =
      chapters.find((c) => c.status === 'current') || chapters[0] || null;

    const api = getSaves();
    const savePanel = saves.view(activeSection,api,course);
    rootEl.classList.toggle('has-saves', Boolean(api));
    let rightHtml = '';
    if (savePanel) {
      rightHtml = savePanel;
    } else if (activeSection === 'progress') {
      rightHtml = renderProgressPanel(chapters);
    } else if (activeSection === 'interaction') {
      rightHtml = renderInteractionPanel(heroInfo, flags, aiStatus, prefs);
    } else if (activeSection === 'environment') {
      rightHtml = renderEnvironmentPanel(envInfo, course, flags);
    } else if (activeSection === 'av') {
      rightHtml = renderAvPanel(prefs);
    } else if (activeSection === 'restart') {
      rightHtml = renderRestartPanel(course, envInfo, flags);
    } else if (activeSection === 'exit') {
      rightHtml = renderExitPanel(course);
    } else {
      rightHtml = renderShowcase(course, chapters, heroInfo, envInfo, flags);
    }

    rootEl.classList.toggle('is-open', isOpenState);
    rootEl.setAttribute('aria-hidden', String(!isOpenState));

    rootEl.innerHTML = `
      <div class="ag-esc-main">
        <aside class="ag-esc-rail" aria-label="教师暂停主菜单">
          <div>
            <div class="ag-esc-brand">
              <div class="ag-esc-eyebrow">PAUSE · 教师控制台</div>
              <h1 class="ag-esc-heading">${escHtml(course.courseTitle)}</h1>
              <div class="ag-esc-submeta">
                <span>${course.episodeCode ? `${escHtml(course.episodeCode)} ` : ''}${escHtml(course.episodeTitle)}</span>
                ${
                  course.isRehearsal
                    ? '<span class="ag-esc-pill ag-esc-pill--rehearsal">预演模式 · 不影响正式存档</span>'
                    : ''
                }
              </div>
            </div>

            <nav class="ag-esc-nav">
              ${saveMenu(MENU_ITEMS, api).map((item) => {
                const isActive =
                  (item.id === 'resume' && activeSection === 'overview') ||
                  activeSection === item.id;
                return `
                  <button
                    type="button"
                    class="ag-esc-nav-item ${item.primary ? 'ag-esc-nav-item--primary' : ''} ${isActive ? 'is-active' : ''}"
                    data-menu-id="${item.id}"
                    data-testid="esc-menu-${item.id}"
                  >
                    <span class="ag-esc-nav-left">
                      <span class="ag-esc-nav-num">${item.num}</span>
                      <span class="ag-esc-nav-label">${item.label}</span>
                    </span>
                    ${item.hint ? '<span class="ag-esc-nav-hint">' + escHtml(item.hint) + '</span>' : ''}
                  </button>
                `;
              }).join('')}
            </nav>
          </div>

          <div class="ag-esc-rail-footer">
            <span>按 Esc 返回课堂</span>
            <span>Alt+M 随时开关</span>
          </div>
        </aside>

        <section class="ag-esc-stage" aria-live="polite">
          ${rightHtml}
        </section>
      </div>

      <footer class="ag-esc-statusbar" data-testid="esc-statusbar">
        <div class="ag-esc-status-group">
          <span class="ag-esc-status-item"><strong>${escHtml(course.courseTitle)}</strong></span>
          <span class="ag-esc-status-item">阶段：${escHtml(currentChapter ? currentChapter.title : course.episodeTitle)}</span>
          <span class="ag-esc-status-item" data-role="elapsed">授课累计：${formatDuration(flags.elapsedSeconds)}</span>
        </div>
        <div class="ag-esc-status-group">
          <span class="ag-esc-status-item">
            <span class="ag-esc-status-dot is-ok"></span>
            运行方式：${escHtml(envInfo.modeLabel)}${course.isRehearsal ? '（预演）' : ''}
          </span>
          <span class="ag-esc-status-item">
            <span class="ag-esc-status-dot ${flags.quiet ? 'is-on' : ''}"></span>
            F7 安静：${flags.quiet ? '开启' : '关闭'}
          </span>
          <span class="ag-esc-status-item">
            <span class="ag-esc-status-dot ${flags.paused ? 'is-warn' : ''}"></span>
            F8 定格：${flags.paused ? '已定格' : '运行'}
          </span>
        </div>
      </footer>
    `;

    if (savePanel && isOpenState) saves.afterRender(activeSection);

    // 若处于实验环境面板，统一挂载公共实验环境管理中心（env-center-ui）
    if (activeSection === 'environment') {
      const centerSlot = rootEl.querySelector('[data-slot="esc-env-center"]');
      if (centerSlot) {
        envCenterUiInstance = mountEnvCenterUI(centerSlot, {
          envCenter,
          courseId: course.courseId,
          episodeId: course.episodeId,
          courseTitle: course.courseTitle,
          episodeTitle: course.episodeTitle,
          entry: 'esc-console',
          mode: 'full',
          isRehearsal: course.isRehearsal,
          activeRunMode: envInfo.currentModeId,
          realConnected: envInfo.connected,
          shortcutManager: ctx.shortcutManager,
          onExperimentActivated(exp, action) {
            ctx.saveBeforeExit?.();
            const label = exp?.name || '已选实验';
            showToast(
              action === 'create'
                ? `已创建新实验「${label}」，正在进入干净实验环境`
                : `已切换至历史实验「${label}」`
            );
            close();
          },
          onModeSwitched(mode) {
            if (typeof ctx.setEnvMode === 'function') {
              ctx.setEnvMode(mode);
            }
          },
          onToast: showToast,
          playSfx,
        });
      }
      const slot = rootEl.querySelector('[data-slot="env-adapter"]');
      if (slot && typeof envInfo.adapter?.renderConsolePanel === 'function') {
        const res = envInfo.adapter.renderConsolePanel(slot, {
          course,
          showToast,
          refresh: render,
        });
        if (typeof res === 'function') {
          customAdapterCleanup = res;
        } else if (res && typeof res.destroy === 'function') {
          customAdapterCleanup = () => res.destroy();
        }
      }
    }
  };

  // 事件委托
  const handleClick = (e) => {
    if (saves.busy) return;
    const command = e.target.closest('[data-sv]');
    if (command) {
      playSfx('click');
      saves.run(command.dataset.sv, command.dataset.key);
      return;
    }
    const menuBtn = e.target.closest('[data-menu-id]');
    if (menuBtn) {
      const id = menuBtn.dataset.menuId;
      playSfx('click');
      pendingJumpIndex = null;
      pendingRestartType = null;
      pendingEnvActionId = null;
      if (id === 'resume') {
        close();
        return;
      }
      if (id === 'previous' || id === 'replay') {
        saves.run(id);
        return;
      }
      activeSection = id;
      render();
      return;
    }

    const actionEl = e.target.closest('[data-action]');
    if (!actionEl) return;

    const action = actionEl.dataset.action;
    playSfx('click');

    if (action === 'select-stage') {
      const idx = Number(actionEl.dataset.stageIndex);
      pendingJumpIndex = Number.isFinite(idx) ? idx : null;
      render();
      return;
    }

    if (action === 'cancel-jump') {
      pendingJumpIndex = null;
      render();
      return;
    }

    if (action === 'confirm-jump') {
      const chapters = getChapters();
      const target = pendingJumpIndex !== null ? chapters[pendingJumpIndex] : null;
      if (target) {
        if (typeof ctx.jumpToStage === 'function') {
          ctx.jumpToStage(target, pendingJumpIndex);
        } else if (typeof ctx.onJumpStage === 'function') {
          ctx.onJumpStage(target, pendingJumpIndex);
        }
        pendingJumpIndex = null;
        showToast(`已切换至：${target.title}`);
        close();
      }
      return;
    }

    if (action === 'switch-hero') {
      const heroId = actionEl.dataset.heroId;
      if (heroId) {
        ctx.activeHeroId = heroId;
        ctx.switchHero?.(heroId);
        showToast('已切换当前主角视角');
        render();
      }
      return;
    }

    if (action === 'toggle-quiet') {
      const flags = getRuntimeFlags();
      const nextQuiet = !flags.quiet;
      ctx.quietMode = nextQuiet;
      if (typeof ctx.setQuietMode === 'function') {
        ctx.setQuietMode(nextQuiet);
      } else if (typeof ctx.toggleQuietMode === 'function') {
        ctx.toggleQuietMode();
      }
      showToast(nextQuiet ? '已开启 F7 安静模式' : '已恢复角色主动互动');
      render();
      return;
    }

    if (action === 'toggle-subtitles') {
      const prefs = getPrefs();
      updatePrefs({ subtitlesEnabled: !prefs.subtitlesEnabled });
      return;
    }

    if (action === 'set-pref') {
      const key = actionEl.dataset.key;
      const val = actionEl.dataset.val;
      if (key === 'uiScale') {
        updatePrefs({ uiScale: Number(val) || 100 });
      } else if (key) {
        updatePrefs({ [key]: val });
      }
      return;
    }

    if (action === 'toggle-fullscreen') {
      handleToggleFullscreen();
      return;
    }

    if (action === 'open-settings') {
      close();
      ctx.openSystemSettings?.();
      return;
    }

    if(action==='lesson-tools'){ctx.openLessonTools?.();return;}
    if (action === 'select-env-mode') {
      const modeId = actionEl.dataset.modeId;
      const envInfo = getEnvDescriptor();
      if (typeof ctx.setEnvMode === 'function') {
        ctx.setEnvMode(modeId);
        return;
      } else if (typeof envInfo.adapter?.setMode === 'function') {
        envInfo.adapter.setMode(modeId);
      }
      showToast('已更新实验运行方式');
      render();
      return;
    }

    if (action === 'trigger-env-action') {
      const actId = actionEl.dataset.envActionId;
      const envInfo = getEnvDescriptor();
      const target = envInfo.actions.find((a) => a.id === actId);
      if (!target || target.disabled) return;
      if (target.requireConfirm) {
        pendingEnvActionId = actId;
        render();
      } else {
        target.onRun?.();
        ctx.onEnvAction?.(actId, target);
        showToast(`已执行：${target.label}`);
        render();
      }
      return;
    }

    if (action === 'cancel-env-action') {
      pendingEnvActionId = null;
      render();
      return;
    }

    if (action === 'confirm-env-action') {
      const actId = actionEl.dataset.envActionId;
      const envInfo = getEnvDescriptor();
      const target = envInfo.actions.find((a) => a.id === actId);
      pendingEnvActionId = null;
      if (target) {
        target.onRun?.();
        ctx.onEnvAction?.(actId, target);
        showToast(`已执行：${target.label}`);
      }
      render();
      return;
    }

    if (action === 'ask-restart-story') {
      pendingRestartType = 'story';
      render();
      return;
    }

    if (action === 'ask-restart-experiment') {
      pendingRestartType = 'experiment';
      render();
      return;
    }

    if (action === 'ask-restart-whole-lesson') {
      pendingRestartType = 'whole-lesson';
      render();
      return;
    }

    if (action === 'open-history-manager') {
      pendingRestartType = null;
      activeSection = 'environment';
      render();
      return;
    }

    if (action === 'cancel-restart') {
      pendingRestartType = null;
      render();
      return;
    }

    if (action === 'confirm-restart-story') {
      pendingRestartType = null;
      const course = getCourseInfo();
      if (course.isRehearsal || !ctx.openLessonTools) {
        ctx.restartStory?.();
        close();
        return;
      }
      Promise.resolve(
        envCenter.restartStoryOnly({
          courseId: course.courseId,
          episodeId: course.episodeId,
        })
      ).catch(() => {
        if (typeof ctx.restartStoryOnly === 'function') {
          ctx.restartStoryOnly();
        } else {
          ctx.restartStory?.();
        }
      });
      showToast('已重新开始本课剧情（当前实验数据与备份成果已保留）');
      close();
      return;
    }

    if (action === 'confirm-restart-experiment') {
      pendingRestartType = null;
      const course = getCourseInfo();
      const envInfo = getEnvDescriptor();
      ctx.saveBeforeExit?.();
      if (course.isRehearsal) {
        ctx.resetSimulatedEnv?.();
        close();
        return;
      }
      Promise.resolve(
        envCenter.restartExperiment({
          courseId: course.courseId,
          episodeId: course.episodeId,
          mode: course.isRehearsal ? 'simulation' : envInfo.currentModeId,
        })
      ).catch(() => {
        if (!envInfo.isReal && typeof ctx.resetSimulatedEnv === 'function') {
          ctx.resetSimulatedEnv();
        }
      });
      showToast('已保存当前实验，正在创建干净的新实验环境');
      close();
      return;
    }

    if (action === 'confirm-restart-whole-lesson') {
      pendingRestartType = null;
      const course = getCourseInfo();
      const envInfo = getEnvDescriptor();
      ctx.saveBeforeExit?.();
      if (course.isRehearsal) {
        ctx.resetSimulatedEnv?.();
        close();
        return;
      }
      Promise.resolve(
        envCenter.restartWholeLesson({
          courseId: course.courseId,
          episodeId: course.episodeId,
          mode: course.isRehearsal ? 'simulation' : envInfo.currentModeId,
        })
      ).catch(() => {
        ctx.restartStory?.();
      });
      showToast('已保存当前课堂，正在重新开始整节课');
      close();
      return;
    }

    if (action === 'exit-launch') {
      ctx.saveBeforeExit?.();
      close();
      if (typeof ctx.exitToLaunch === 'function') {
        ctx.exitToLaunch();
      } else if (typeof ctx.exitToHall === 'function') {
        ctx.exitToHall();
      }
      return;
    }

    if (action === 'exit-hall') {
      ctx.saveBeforeExit?.();
      close();
      ctx.exitToHall?.();
    }
  };

  const handleInput = (e) => {
    const slider = e.target.closest('input[data-pref]');
    if (!slider) return;
    const key = slider.dataset.pref;
    const val = Number(slider.value);
    const valSpan = slider.parentElement?.querySelector('.ag-esc-slider-val');
    if (valSpan) valSpan.textContent = `${val}%`;
    const next = { ...getPrefs(), [key]: val };
    ctx.prefs = next;
    if (typeof ctx.updatePrefs === 'function') {
      ctx.updatePrefs({ [key]: val }, next);
    } else if (typeof ctx.onPrefsChange === 'function') {
      ctx.onPrefsChange(next);
    }
  };

  const handleMouseOver = (e) => {
    if (e.target.closest('.ag-esc-nav-item')) {
      playSfx('hover');
    }
  };

  const handleKeyDown = (e) => {
    if (!isOpenState) return;
    if (e.key === 'Enter' && !e.isComposing && e.target.matches('[name="save-name"]')) {
      e.preventDefault();
      e.target.nextElementSibling.click();
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const items = Array.from(rootEl.querySelectorAll('.ag-esc-nav-item'));
      const currentIdx = items.indexOf(document.activeElement);
      if (currentIdx !== -1) {
        e.preventDefault();
        const nextIdx =
          e.key === 'ArrowDown'
            ? (currentIdx + 1) % items.length
            : (currentIdx - 1 + items.length) % items.length;
        items[nextIdx]?.focus();
      }
    }
  };

  const handleFullscreenChange = () => {
    if (isOpenState && activeSection === 'av') {
      render();
    }
  };

  rootEl.addEventListener('click', handleClick);
  rootEl.addEventListener('input', handleInput);
  rootEl.addEventListener('mouseover', handleMouseOver);
  rootEl.addEventListener('keydown', handleKeyDown);
  document.addEventListener('fullscreenchange', handleFullscreenChange);

  const startElapsedTicker = () => {
    if (tickTimer) clearInterval(tickTimer);
    tickTimer = setInterval(() => {
      if (!isOpenState) return;
      const el = rootEl.querySelector('[data-role="elapsed"]');
      if (el) {
        const flags = getRuntimeFlags();
        el.textContent = `授课累计：${formatDuration(flags.elapsedSeconds)}`;
      }
    }, 1000);
  };

  const stopElapsedTicker = () => {
    if (tickTimer) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
  };

  const open = (section = 'overview') => {
    activeSection = section || 'overview';
    pendingJumpIndex = null;
    pendingRestartType = null;
    pendingEnvActionId = null;
    fullscreenNotice = '';
    isOpenState = true;
    playSfx('open');
    render();
    startElapsedTicker();
    ctx.onOpen?.();
    requestAnimationFrame(() => {
      rootEl.querySelector('.ag-esc-nav-item--primary')?.focus();
    });
  };

  const close = () => {
    if (!isOpenState) return;
    saves.reset();
    isOpenState = false;
    pendingJumpIndex = null;
    pendingRestartType = null;
    pendingEnvActionId = null;
    stopElapsedTicker();
    playSfx('close');
    render();
    ctx.onClose?.();
  };

  const toggle = () => {
    if (isOpenState) close();
    else open('overview');
  };

  const setSection = (sectionId) => {
    activeSection = sectionId || 'overview';
    render();
  };

  const update = (partialCtx = {}) => {
    ctx = { ...ctx, ...partialCtx };
    // Keep a focused input, open file picker, or scroll position during classroom ticks.
    if (isOpenState && rootEl.querySelector('.sv-panel') && getSaves() && !Object.keys(partialCtx).length) {
      const flags = getRuntimeFlags();
      const status = rootEl.querySelectorAll('.ag-esc-status-group:last-child .ag-esc-status-item');
      for (const [idx,label,on,cls] of [[1,'F7 安静',flags.quiet,'is-on'],[2,'F8 定格',flags.paused,'is-warn']]) {
        status[idx].querySelector('.ag-esc-status-dot').classList.toggle(cls,on);
        status[idx].lastChild.textContent = ' ' + label + '：' + (idx===1 ? (on?'开启':'关闭') : (on?'已定格':'运行'));
      }
      return;
    }
    if (isOpenState) {
      render();
    }
  };

  const destroy = () => {
    stopElapsedTicker();
    cleanupAdapterPanel();
    if (toastTimer) clearTimeout(toastTimer);
    rootEl.removeEventListener('click', handleClick);
    rootEl.removeEventListener('input', handleInput);
    rootEl.removeEventListener('mouseover', handleMouseOver);
    rootEl.removeEventListener('keydown', handleKeyDown);
    document.removeEventListener('fullscreenchange', handleFullscreenChange);
    rootEl.remove();
  };

  render();
  if (isOpenState) {
    startElapsedTicker();
  }

  return {
    open,
    close,
    toggle,
    isOpen: () => isOpenState,
    setSection,
    update,
    destroy,
  };
}
