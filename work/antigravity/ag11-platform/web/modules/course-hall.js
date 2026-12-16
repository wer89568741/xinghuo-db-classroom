/**
 * AG11 全平台公共模块 · 课程大厅 (Course Hall)
 *
 * 严格红线：
 *   - 全模块零学科硬编码：所有开放课程、课次、阶段、工单、推荐课次、规划中课程、开发验收样例
 *     均动态读取自 /api/platform/courses。
 *   - 严禁强制按剧情顺序解锁、严禁强制完成前一课、严禁强制登录。
 *   - 规划中课程明确标注“规划中 / 暂未开放”，严禁伪装为正式课程。
 *   - 开发验收样例仅在 ?dev=1 或显式点击页脚“开发者多课架构验收”入口时展示于独立专区，
 *     严禁混入正式开放课程列表。
 *
 * 导出接口：
 *   export function mountCourseHall(container, ctx) -> { destroy(), refresh() }
 */

import { storage as defaultStorage } from '../../core/storage.js';
import { audioFx as defaultAudioFx } from './audio-fx.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatUpdatedAt(isoString) {
  if (!isoString) return '';
  try {
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return '';
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    return `${mm}-${dd} ${hh}:${mi}`;
  } catch {
    return '';
  }
}

function detectUrlDevMode() {
  try {
    if (typeof window === 'undefined' || !window.location) return false;
    const params = new URLSearchParams(window.location.search);
    return params.get('dev') === '1' || params.get('includeDevSamples') === '1';
  } catch {
    return false;
  }
}

function collectTickets(episodes) {
  const set = new Set();
  for (const ep of episodes || []) {
    if (Array.isArray(ep.tickets)) {
      for (const t of ep.tickets) {
        if (t && typeof t === 'string') set.add(t);
      }
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'zh-CN', { numeric: true }));
}

function getStatusBadgeMeta(statusObj) {
  const status = statusObj?.status || 'unstarted';
  if (status === 'in-progress') {
    return {
      status,
      label: statusObj.label || '进行中',
      badgeClass: 'ag-badge ag-badge-amber',
      withDot: true,
    };
  }
  if (status === 'rehearsed') {
    return {
      status,
      label: statusObj.label || '已演练',
      badgeClass: 'ag-badge ag-badge-teal',
      withDot: false,
    };
  }
  return {
    status: 'unstarted',
    label: statusObj?.label || '未开始',
    badgeClass: 'ag-badge ag-badge-muted',
    withDot: false,
  };
}

function renderBrandSvg() {
  return `
    <svg class="ag-brand-mark" viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="32" height="32" rx="9" fill="rgba(245, 166, 74, 0.14)" stroke="rgba(245, 166, 74, 0.65)" stroke-width="1.5"/>
      <path d="M18 7L21.2 14.8L29 18L21.2 21.2L18 29L14.8 21.2L7 18L14.8 14.8L18 7Z" fill="#f5a64a"/>
      <circle cx="18" cy="18" r="2.6" fill="#0d1826"/>
    </svg>
  `;
}

export function mountCourseHall(container, ctx = {}) {
  if (!container) {
    throw new Error('[course-hall] mountCourseHall requires a valid container element');
  }

  const storage = ctx.storage || defaultStorage;
  const audioFx = ctx.audioFx || defaultAudioFx;
  const apiBase = ctx.apiBase || '/api/platform/courses';

  const state = {
    destroyed: false,
    loading: true,
    error: null,
    devMode: Boolean(ctx.devMode || detectUrlDevMode()),
    hallHero: '/assets/hall-campus-hero.jpg',
    openCourses: [],
    plannedCourses: [],
    devSamples: [],
    activeCourseId: ctx.activeCourseId || null,
    selectedStage: 'all',
    selectedTicket: 'all',
    selectedStatus: 'all',
    searchQuery: '',
    abortController: null,
    scrollToDevOnNextRender: false,
  };

  function safePlay(method) {
    try {
      if (audioFx && typeof audioFx[method] === 'function') {
        audioFx[method]();
      }
    } catch {
      // 忽略音频不可用
    }
  }

  function invokeSelectEpisode(course, episode, options = {}) {
    if (!course || !episode) return;
    safePlay('click');
    const payload = {
      courseId: course.id,
      epId: episode.id,
      course,
      episode,
      ...options,
    };
    if (options.fromContinue && typeof ctx.onContinueTeaching === 'function') {
      ctx.onContinueTeaching(course, episode, payload);
      return;
    }
    if (typeof ctx.onSelectEpisode === 'function') {
      ctx.onSelectEpisode(course, episode, payload);
      return;
    }
    if (typeof ctx.onOpenLaunch === 'function') {
      ctx.onOpenLaunch(payload);
      return;
    }
    if (typeof ctx.openEpisode === 'function') {
      ctx.openEpisode(course.id, episode.id, payload);
      return;
    }
    if (ctx.bus && typeof ctx.bus.emit === 'function') {
      ctx.bus.emit('hall:select-episode', payload);
    }
  }

  function invokeOpenSettings() {
    safePlay('click');
    if (typeof ctx.onOpenSettings === 'function') {
      ctx.onOpenSettings();
      return;
    }
    if (ctx.bus && typeof ctx.bus.emit === 'function') {
      ctx.bus.emit('hall:open-settings', {});
    }
  }

  function getActiveCourse() {
    if (!state.openCourses.length) return null;
    const found = state.openCourses.find((c) => c.id === state.activeCourseId);
    return found || state.openCourses[0];
  }

  function findCourseAndEpisode(courseId, epId) {
    const allAccessible = [...state.openCourses, ...(state.devMode ? state.devSamples : [])];
    const course = allAccessible.find((c) => c.id === courseId);
    if (!course) return null;
    const episode = (course.episodes || []).find((e) => e.id === epId);
    if (!episode) return null;
    return { course, episode };
  }

  function getEpisodeStatusSafe(courseId, epId) {
    try {
      if (storage && typeof storage.getEpisodeStatus === 'function') {
        return storage.getEpisodeStatus(courseId, epId);
      }
    } catch {
      // 忽略存储读取异常
    }
    return { status: 'unstarted', label: '未开始', hasOfficial: false, hasRehearsal: false };
  }

  function getLastOfficialSafe() {
    try {
      if (storage && typeof storage.getLastOfficial === 'function') {
        return storage.getLastOfficial();
      }
    } catch {
      return null;
    }
    return null;
  }

  function applyCatalogPayload(data) {
    if (!data || typeof data !== 'object') return;
    state.hallHero = data.hallHero || '/assets/hall-campus-hero.jpg';
    // 严格隔离：正式开放列表绝不混入 planned 或 devSample
    state.openCourses = (Array.isArray(data.courses) ? data.courses : []).filter(
      (c) => c && !c.planned && !c.devSample && c.status !== 'planned' && c.status !== 'dev-sample'
    );
    state.plannedCourses = (Array.isArray(data.plannedCourses) ? data.plannedCourses : []).filter(Boolean);
    state.devSamples = state.devMode
      ? (Array.isArray(data.devSamples) ? data.devSamples : []).filter((c) => c && c.devSample)
      : [];

    if (!state.activeCourseId || !state.openCourses.some((c) => c.id === state.activeCourseId)) {
      state.activeCourseId = state.openCourses[0]?.id || null;
    }
  }

  async function fetchCatalog() {
    if (state.abortController) {
      state.abortController.abort();
    }
    state.abortController = new AbortController();
    state.loading = true;
    state.error = null;
    render();

    try {
      let data = null;
      if (typeof ctx.loadCourses === 'function') {
        data = await ctx.loadCourses({ includeDevSamples: state.devMode });
      } else {
        const url = state.devMode ? `${apiBase}?includeDevSamples=1` : apiBase;
        const res = await fetch(url, {
          cache: 'no-store',
          signal: state.abortController.signal,
        });
        if (!res.ok) {
          throw new Error(`课程目录加载失败（HTTP ${res.status}）`);
        }
        data = await res.json();
      }

      if (state.destroyed) return;
      applyCatalogPayload(data);
      state.loading = false;
      render();

      if (state.scrollToDevOnNextRender && state.devMode) {
        state.scrollToDevOnNextRender = false;
        const devEl = container.querySelector('[data-section="dev-samples"]');
        if (devEl && typeof devEl.scrollIntoView === 'function') {
          devEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      if (state.destroyed) return;
      state.loading = false;
      state.error = err?.message || '无法连接到本机教学服务，请确认服务已启动后重试。';
      render();
    }
  }

  function renderEpisodeCard(course, ep, { isDevSample = false } = {}) {
    const statusObj = getEpisodeStatusSafe(course.id, ep.id);
    const badge = getStatusBadgeMeta(statusObj);
    const isRecommended = !isDevSample && course.recommendedEpisodeId && ep.id === course.recommendedEpisodeId;
    const lessonNoText = Number.isFinite(ep.lessonNo) ? `第 ${ep.lessonNo} 课` : ep.id;
    const thumbSrc = ep.heroImage || course.heroImage || state.hallHero;
    const tickets = Array.isArray(ep.tickets) ? ep.tickets.slice(0, 2) : [];
    const formatText = [ep.format, ep.durationMinutes ? `${ep.durationMinutes} 分钟` : ''].filter(Boolean).join(' · ');

    const dataAttr = isDevSample
      ? `data-dev-episode-card="${escapeHtml(ep.id)}"`
      : `data-episode-card="${escapeHtml(ep.id)}"`;

    return `
      <button
        type="button"
        class="hall-ep-card ag-card ag-card-interactive${isRecommended ? ' is-recommended' : ''}"
        ${dataAttr}
        data-course-id="${escapeHtml(course.id)}"
        data-episode-id="${escapeHtml(ep.id)}"
        data-episode-status="${escapeHtml(badge.status)}"
        aria-label="${escapeHtml(`${lessonNoText} ${ep.storyTitle || ep.title || ''}，状态：${badge.label}`)}"
      >
        <div class="hall-ep-thumb">
          <img src="${escapeHtml(thumbSrc)}" alt="" loading="lazy" decoding="async" />
          <div class="hall-ep-thumb-scrim"></div>
          <div class="hall-ep-thumb-top">
            <span class="hall-ep-no">
              <span>${escapeHtml(lessonNoText)}</span>
              <span class="ag-mono" style="opacity:0.75">${escapeHtml(ep.id)}</span>
            </span>
            <span class="${badge.badgeClass}">
              ${badge.withDot ? '<span class="hall-status-dot ag-anim-status-dot" aria-hidden="true"></span>' : ''}
              <span>${escapeHtml(badge.label)}</span>
            </span>
          </div>
          <div class="hall-ep-thumb-bottom">
            <span class="hall-ep-format">${escapeHtml(formatText)}</span>
            ${isRecommended ? '<span class="ag-badge ag-badge-amber">推荐示例</span>' : ''}
          </div>
        </div>
        <div class="hall-ep-body">
          <h3 class="hall-ep-title">${escapeHtml(ep.storyTitle || ep.title || ep.id)}</h3>
          <p class="hall-ep-topic">${escapeHtml(ep.topic || ep.subtitle || '点击进入课程启动页')}</p>
          <div class="hall-ep-footer">
            <div class="hall-ep-tags">
              ${
                tickets.length
                  ? tickets.map((t) => `<span class="hall-ep-tag ag-mono">${escapeHtml(t)}</span>`).join('')
                  : `<span class="hall-ep-tag">${escapeHtml(ep.room || '课堂实景')}</span>`
              }
            </div>
            <span class="hall-ep-enter">进入启动页 →</span>
          </div>
        </div>
      </button>
    `;
  }

  function renderHero(activeCourse) {
    const heroImg = state.hallHero || activeCourse?.heroImage || '/assets/hall-campus-hero.jpg';
    const episodes = activeCourse?.episodes || [];

    // 统计进度
    let inProgressCount = 0;
    let rehearsedCount = 0;
    if (activeCourse) {
      for (const ep of episodes) {
        const st = getEpisodeStatusSafe(activeCourse.id, ep.id);
        if (st.status === 'in-progress') inProgressCount += 1;
        else if (st.status === 'rehearsed') rehearsedCount += 1;
      }
    }

    // 解析最近一次正式授课存档
    const lastOfficial = getLastOfficialSafe();
    const resolvedLast = lastOfficial ? findCourseAndEpisode(lastOfficial.courseId, lastOfficial.epId) : null;

    // 无正式存档时的推荐入口（动态取 recommendedEpisodeId 与首课，零硬编码）
    const recommendedEp =
      episodes.find((e) => e.id === activeCourse?.recommendedEpisodeId) || episodes[0] || null;
    const firstEp = episodes[0] || null;

    let primaryCtaHtml = '';
    let secondaryCtaHtml = '';

    if (resolvedLast) {
      const { course: lc, episode: le } = resolvedLast;
      const lessonLabel = Number.isFinite(le.lessonNo) ? `第 ${le.lessonNo} 课` : le.id;
      const stageMeta = lastOfficial.stageTitle ? `上次进度：${lastOfficial.stageTitle}` : '已保存课堂进度';
      const timeMeta = formatUpdatedAt(lastOfficial.updatedAt);
      const metaText = [stageMeta, timeMeta].filter(Boolean).join(' · ');

      primaryCtaHtml = `
        <button
          type="button"
          class="ag-btn ag-btn-primary ag-btn-lg hall-cta-continue"
          data-hall-action="continue-or-recommended"
          data-target-course="${escapeHtml(lc.id)}"
          data-target-episode="${escapeHtml(le.id)}"
          data-is-continue="1"
        >
          <span class="hall-cta-main">▶ 继续最近一次授课 · ${escapeHtml(lessonLabel)}《${escapeHtml(le.storyTitle || le.title)}》</span>
          <span class="hall-cta-meta">${escapeHtml(metaText)}</span>
        </button>
      `;

      if (recommendedEp && (recommendedEp.id !== le.id || activeCourse.id !== lc.id)) {
        const recNo = Number.isFinite(recommendedEp.lessonNo) ? `第 ${recommendedEp.lessonNo} 课` : recommendedEp.id;
        secondaryCtaHtml = `
          <button
            type="button"
            class="ag-btn ag-btn-secondary ag-btn-lg hall-cta-secondary"
            data-hall-action="quick-first"
            data-target-course="${escapeHtml(activeCourse.id)}"
            data-target-episode="${escapeHtml(recommendedEp.id)}"
          >
            快速进入 ${escapeHtml(recNo)}《${escapeHtml(recommendedEp.storyTitle || recommendedEp.title)}》
          </button>
        `;
      }
    } else if (recommendedEp && activeCourse) {
      const recNo = Number.isFinite(recommendedEp.lessonNo) ? `第 ${recommendedEp.lessonNo} 课` : recommendedEp.id;
      primaryCtaHtml = `
        <button
          type="button"
          class="ag-btn ag-btn-primary ag-btn-lg hall-cta-continue"
          data-hall-action="continue-or-recommended"
          data-target-course="${escapeHtml(activeCourse.id)}"
          data-target-episode="${escapeHtml(recommendedEp.id)}"
          data-is-continue="0"
        >
          <span class="hall-cta-main">▶ 推荐开讲 · ${escapeHtml(recNo)}《${escapeHtml(recommendedEp.storyTitle || recommendedEp.title)}》</span>
          <span class="hall-cta-meta">暂无授课存档 · 点击即刻进入课程启动页</span>
        </button>
      `;

      if (firstEp && firstEp.id !== recommendedEp.id) {
        const firstNo = Number.isFinite(firstEp.lessonNo) ? `第 ${firstEp.lessonNo} 课` : firstEp.id;
        secondaryCtaHtml = `
          <button
            type="button"
            class="ag-btn ag-btn-secondary ag-btn-lg hall-cta-secondary"
            data-hall-action="quick-first"
            data-target-course="${escapeHtml(activeCourse.id)}"
            data-target-episode="${escapeHtml(firstEp.id)}"
          >
            从 ${escapeHtml(firstNo)} 开始 · 《${escapeHtml(firstEp.storyTitle || firstEp.title)}》
          </button>
        `;
      }
    }

    return `
      <section class="hall-hero" aria-label="当前开放课程主视觉">
        <div class="hall-hero-bg">
          <img class="ag-anim-cinema-bg" src="${escapeHtml(heroImg)}" alt="" />
          <div class="ag-vignette-left"></div>
          <div class="ag-vignette-bottom"></div>
          <div class="ag-warm-sunlight ag-anim-warm-glow"></div>
        </div>

        <div class="hall-hero-inner">
          <div class="hall-hero-content ag-anim-slide-left">
            <div class="hall-hero-eyebrow-row">
              <span class="ag-eyebrow">${escapeHtml(activeCourse?.companyWorld || '星火数科 · 企业实景课堂')}</span>
              ${
                activeCourse?.statusLabel
                  ? `<span class="ag-badge ag-badge-amber">${escapeHtml(activeCourse.statusLabel)}</span>`
                  : ''
              }
            </div>
            <h1 class="ag-title-hero hall-hero-title">${escapeHtml(activeCourse?.title || '星火数科实景教学平台')}</h1>
            <p class="ag-subtitle hall-hero-subtitle">${escapeHtml(activeCourse?.subtitle || '沉浸式企业真实场景 · 教师随时自由跳课开讲')}</p>
            <div class="hall-hero-actions">
              ${primaryCtaHtml}
              ${secondaryCtaHtml}
            </div>
          </div>

          <aside class="hall-hero-summary ag-glass-soft ag-anim-fade-up" aria-label="授课进度概览">
            <div class="hall-summary-head">
              <span class="ag-eyebrow">授课进度概览</span>
              <span class="ag-badge ag-badge-teal">自由选课</span>
            </div>
            <div class="hall-summary-metrics">
              <div class="hall-metric-box">
                <span class="hall-metric-value">${episodes.length}</span>
                <span class="hall-metric-label">全部课次</span>
              </div>
              <div class="hall-metric-box">
                <span class="hall-metric-value is-amber">${inProgressCount}</span>
                <span class="hall-metric-label">授课中</span>
              </div>
              <div class="hall-metric-box">
                <span class="hall-metric-value is-teal">${rehearsedCount}</span>
                <span class="hall-metric-label">已演练</span>
              </div>
            </div>
            <div class="hall-summary-note">
              无需登录、无需按顺序解锁，点选任意课次即可进入启动页并开始授课；预演进度与正式课堂存档严格隔离。
            </div>
          </aside>
        </div>
      </section>
    `;
  }

  function renderEpisodesSection(activeCourse) {
    if (!activeCourse) return '';
    const allEpisodes = activeCourse.episodes || [];
    const stages = Array.isArray(activeCourse.stages) ? activeCourse.stages : [];
    const tickets = collectTickets(allEpisodes);
    const query = state.searchQuery.trim().toLowerCase();

    const filtered = allEpisodes.filter((ep) => {
      if (state.selectedStage !== 'all' && ep.stageId !== state.selectedStage) return false;
      if (state.selectedTicket !== 'all') {
        const epTickets = Array.isArray(ep.tickets) ? ep.tickets : [];
        if (!epTickets.includes(state.selectedTicket)) return false;
      }
      if (state.selectedStatus !== 'all') {
        const st = getEpisodeStatusSafe(activeCourse.id, ep.id);
        if (st.status !== state.selectedStatus) return false;
      }
      if (query) {
        const haystack = [
          ep.id,
          `第${ep.lessonNo}课`,
          ep.storyTitle,
          ep.title,
          ep.topic,
          ep.subtitle,
          ep.stageLabel,
          ...(Array.isArray(ep.tickets) ? ep.tickets : []),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });

    const courseTabsHtml =
      state.openCourses.length > 1
        ? `
          <div class="hall-course-tabs" role="tablist" aria-label="正式开放课程切换">
            ${state.openCourses
              .map(
                (c) => `
                <button
                  type="button"
                  role="tab"
                  class="hall-course-tab${c.id === activeCourse.id ? ' is-active' : ''}"
                  aria-selected="${c.id === activeCourse.id ? 'true' : 'false'}"
                  data-switch-course="${escapeHtml(c.id)}"
                >
                  ${escapeHtml(c.title)}
                </button>
              `
              )
              .join('')}
          </div>
        `
        : '';

    const stagePillsHtml = `
      <div class="hall-stage-pills" role="group" aria-label="按教学阶段筛选">
        <button
          type="button"
          class="hall-pill${state.selectedStage === 'all' ? ' is-active' : ''}"
          data-stage-filter="all"
        >
          全部阶段 (${allEpisodes.length})
        </button>
        ${stages
          .map((st) => {
            const shortLabel = String(st.label || st.id).replace(/^第[一二三四五六七八九十]+阶段\s*[·•]\s*/, '');
            const isActive = state.selectedStage === st.id;
            return `
              <button
                type="button"
                class="hall-pill${isActive ? ' is-active' : ''}"
                data-stage-filter="${escapeHtml(st.id)}"
                title="${escapeHtml(st.label || st.id)}"
              >
                ${escapeHtml(shortLabel)}
              </button>
            `;
          })
          .join('')}
      </div>
    `;

    const ticketSelectHtml = tickets.length
      ? `
        <select class="hall-select" data-filter-ticket aria-label="按工单编号筛选">
          <option value="all"${state.selectedTicket === 'all' ? ' selected' : ''}>全部工单</option>
          ${tickets
            .map(
              (t) =>
                `<option value="${escapeHtml(t)}"${state.selectedTicket === t ? ' selected' : ''}>工单 ${escapeHtml(t)}</option>`
            )
            .join('')}
        </select>
      `
      : '';

    const statusSelectHtml = `
      <select class="hall-select" data-filter-status aria-label="按授课进度筛选">
        <option value="all"${state.selectedStatus === 'all' ? ' selected' : ''}>全部进度</option>
        <option value="in-progress"${state.selectedStatus === 'in-progress' ? ' selected' : ''}>进行中</option>
        <option value="rehearsed"${state.selectedStatus === 'rehearsed' ? ' selected' : ''}>已演练</option>
        <option value="unstarted"${state.selectedStatus === 'unstarted' ? ' selected' : ''}>未开始</option>
      </select>
    `;

    const hasActiveFilters =
      state.selectedStage !== 'all' ||
      state.selectedTicket !== 'all' ||
      state.selectedStatus !== 'all' ||
      Boolean(query);

    const gridHtml = filtered.length
      ? `<div class="hall-episode-grid">${filtered.map((ep) => renderEpisodeCard(activeCourse, ep)).join('')}</div>`
      : `
        <div class="hall-empty ag-glass-soft">
          <p class="ag-title-md">没有符合当前筛选条件的课次</p>
          <p class="ag-caption">可以清除筛选条件，浏览本课程全部 ${allEpisodes.length} 次课。</p>
          <button type="button" class="ag-btn ag-btn-secondary ag-btn-sm" data-hall-action="reset-filters">
            显示全部课次
          </button>
        </div>
      `;

    return `
      <section class="hall-section" aria-label="全部课次浏览">
        <div class="hall-section-head">
          <div class="hall-section-title-group">
            <div class="hall-section-title-row">
              <h2 class="ag-title-lg">全部课次浏览</h2>
              <span class="ag-badge ag-badge-muted">显示 ${filtered.length} / ${allEpisodes.length} 课</span>
            </div>
            <p class="ag-caption">教师可按阶段或工单快速定位，亦可自由点击任意课次直接开讲。</p>
          </div>
          ${courseTabsHtml}
        </div>

        <div class="hall-filter-panel ag-glass-soft">
          <div class="hall-filter-row">
            ${stagePillsHtml}
            <div class="hall-filter-tools">
              ${ticketSelectHtml}
              ${statusSelectHtml}
              <input
                type="search"
                class="hall-search-input"
                data-filter-search
                value="${escapeHtml(state.searchQuery)}"
                placeholder="搜索课次、标题或主题…"
                aria-label="搜索课次、标题或主题"
              />
              ${
                hasActiveFilters
                  ? '<button type="button" class="ag-btn ag-btn-ghost ag-btn-sm" data-hall-action="reset-filters">重置</button>'
                  : ''
              }
            </div>
          </div>
        </div>

        ${gridHtml}
      </section>
    `;
  }

  function renderPlannedSection() {
    if (!state.plannedCourses.length) return '';
    return `
      <section class="hall-section hall-planned-section" aria-label="后续规划课程">
        <div class="hall-section-head">
          <div class="hall-section-title-group">
            <div class="hall-section-title-row">
              <h2 class="ag-title-lg">后续规划课程</h2>
              <span class="ag-badge ag-badge-muted">规划中 / 暂未开放</span>
            </div>
            <p class="ag-caption">以下专业课程正按统一平台架构规划建设中，当前暂未开放授课。</p>
          </div>
        </div>

        <div class="hall-planned-grid">
          ${state.plannedCourses
            .map(
              (course) => `
              <article
                class="hall-planned-card"
                data-planned-course="${escapeHtml(course.id)}"
                aria-disabled="true"
              >
                <div class="hall-planned-thumb">
                  ${
                    course.heroImage
                      ? `<img src="${escapeHtml(course.heroImage)}" alt="" loading="lazy" decoding="async" />`
                      : ''
                  }
                  <div class="hall-planned-badge-wrap">
                    <span class="ag-badge ag-badge-muted">${escapeHtml(course.statusLabel || '规划中 / 暂未开放')}</span>
                  </div>
                </div>
                <div class="hall-planned-body">
                  <h3 class="hall-planned-title">${escapeHtml(course.title)}</h3>
                  <p class="hall-planned-sub">${escapeHtml(course.subtitle || '后续开放 · 敬请期待')}</p>
                  ${
                    course.companyWorld
                      ? `<span class="hall-planned-world">${escapeHtml(course.companyWorld)}</span>`
                      : ''
                  }
                </div>
              </article>
            `
            )
            .join('')}
        </div>
      </section>
    `;
  }

  function renderDevSamplesSection() {
    if (!state.devMode) return '';
    return `
      <section class="hall-dev-section" data-section="dev-samples" aria-label="开发者多课架构验收专区">
        <div class="hall-section-head">
          <div class="hall-section-title-group">
            <div class="hall-section-title-row">
              <h2 class="ag-title-lg">开发者多课架构验收专区</h2>
              <span class="ag-badge ag-badge-blue">开发验收模式 · 非正式开放课程</span>
            </div>
            <p class="hall-dev-notice">
              本区域仅用于验证平台在不修改公共源码的情况下动态加载其他专业课程与环境适配器，不会混入正式开放课程列表。
            </p>
          </div>
          <button type="button" class="ag-btn ag-btn-secondary ag-btn-sm" data-hall-action="toggle-dev-samples">
            退出开发验收视图
          </button>
        </div>

        ${
          state.devSamples.length
            ? state.devSamples
                .map(
                  (devCourse) => `
                  <div class="hall-dev-course-block" data-dev-course="${escapeHtml(devCourse.id)}">
                    <div class="hall-dev-course-head">
                      <div>
                        <h3 class="ag-title-md">${escapeHtml(devCourse.title)}</h3>
                        <p class="ag-caption">${escapeHtml(devCourse.devSampleNotice || devCourse.subtitle || '')}</p>
                      </div>
                      <span class="ag-badge ag-badge-blue">${escapeHtml(devCourse.companyWorld || '开发验收样例')}</span>
                    </div>
                    <div class="hall-episode-grid">
                      ${(devCourse.episodes || [])
                        .map((ep) => renderEpisodeCard(devCourse, ep, { isDevSample: true }))
                        .join('')}
                    </div>
                  </div>
                `
                )
                .join('')
            : '<p class="ag-caption">当前服务端未返回开发验收样例课程。</p>'
        }
      </section>
    `;
  }

  function render() {
    if (state.destroyed) return;

    const activeCourse = getActiveCourse();
    const focusedSearch = container.querySelector('[data-filter-search]');
    const wasSearchFocused = focusedSearch && document.activeElement === focusedSearch;
    const selectionStart = wasSearchFocused ? focusedSearch.selectionStart : null;
    const selectionEnd = wasSearchFocused ? focusedSearch.selectionEnd : null;

    let bodyHtml = '';
    if (state.loading && !state.openCourses.length) {
      bodyHtml = `
        <main class="hall-main">
          <div class="hall-state-box ag-glass">
            <span class="ag-eyebrow">正在准备课程大厅</span>
            <h2 class="ag-title-lg">正在加载课程目录…</h2>
            <p class="ag-caption">正在从本机教学服务读取开放课程与课次信息。</p>
          </div>
        </main>
      `;
    } else if (state.error && !state.openCourses.length) {
      bodyHtml = `
        <main class="hall-main">
          <div class="hall-state-box ag-glass">
            <span class="ag-badge ag-badge-danger">课程目录加载失败</span>
            <h2 class="ag-title-lg">暂时无法获取课程列表</h2>
            <p class="ag-body">${escapeHtml(state.error)}</p>
            <button type="button" class="ag-btn ag-btn-primary" data-hall-action="retry-load">
              重新加载
            </button>
          </div>
        </main>
      `;
    } else {
      bodyHtml = `
        ${renderHero(activeCourse)}
        <main class="hall-main">
          ${renderEpisodesSection(activeCourse)}
          ${renderPlannedSection()}
          ${renderDevSamplesSection()}
        </main>
      `;
    }

    container.innerHTML = `
      <div class="hall-root ag-screen" data-view="course-hall">
        <header class="ag-topbar hall-topbar">
          <div class="hall-topbar-inner">
            <div class="ag-brand">
              ${renderBrandSvg()}
              <span>星火数科</span>
              <span class="hall-brand-sub">实景互动教学平台 · 课程大厅</span>
            </div>
            <div class="hall-topbar-actions">
              ${
                state.devMode
                  ? '<span class="ag-badge ag-badge-blue">开发验收视图</span>'
                  : ''
              }
              <button
                type="button"
                class="ag-btn ag-btn-secondary ag-btn-sm"
                data-hall-action="open-settings"
              >
                ⚙ 系统设置
              </button>
            </div>
          </div>
        </header>

        ${bodyHtml}

        <footer class="hall-footer">
          <div class="hall-footer-inner">
            <span class="ag-caption">星火数科实景互动教学平台 · 本机离线安全模式 · 任意课次自由开讲</span>
            <button
              type="button"
              class="hall-dev-trigger${state.devMode ? ' is-active' : ''}"
              data-hall-action="toggle-dev-samples"
              aria-pressed="${state.devMode ? 'true' : 'false'}"
            >
              ${state.devMode ? '✓ 开发者多课架构验收（已展开）' : '开发者多课架构验收'}
            </button>
          </div>
        </footer>
      </div>
    `;

    if (wasSearchFocused) {
      const nextSearch = container.querySelector('[data-filter-search]');
      if (nextSearch) {
        nextSearch.focus();
        if (selectionStart !== null && selectionEnd !== null) {
          try {
            nextSearch.setSelectionRange(selectionStart, selectionEnd);
          } catch {
            // 忽略不支持 selectionRange 的输入类型
          }
        }
      }
    }
  }

  function handleClick(event) {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;

    // 1. 顶部/主按钮操作
    const actionBtn = target.closest('[data-hall-action]');
    if (actionBtn) {
      const action = actionBtn.getAttribute('data-hall-action');
      if (action === 'open-settings') {
        invokeOpenSettings();
        return;
      }
      if (action === 'retry-load') {
        safePlay('click');
        fetchCatalog();
        return;
      }
      if (action === 'reset-filters') {
        safePlay('click');
        state.selectedStage = 'all';
        state.selectedTicket = 'all';
        state.selectedStatus = 'all';
        state.searchQuery = '';
        render();
        return;
      }
      if (action === 'toggle-dev-samples') {
        safePlay('click');
        state.devMode = !state.devMode;
        state.scrollToDevOnNextRender = state.devMode;
        if (typeof ctx.onDevModeChange === 'function') {
          ctx.onDevModeChange(state.devMode);
        }
        fetchCatalog();
        return;
      }
      if (action === 'continue-or-recommended' || action === 'quick-first') {
        const courseId = actionBtn.getAttribute('data-target-course');
        const epId = actionBtn.getAttribute('data-target-episode');
        const isContinue = actionBtn.getAttribute('data-is-continue') === '1';
        const resolved = findCourseAndEpisode(courseId, epId);
        if (resolved) {
          invokeSelectEpisode(resolved.course, resolved.episode, {
            fromContinue: isContinue,
            intent: isContinue ? 'continue' : 'launch',
            save: isContinue ? getLastOfficialSafe()?.save || null : null,
          });
        }
        return;
      }
    }

    // 2. 多正式课程切换
    const courseTab = target.closest('[data-switch-course]');
    if (courseTab) {
      const nextId = courseTab.getAttribute('data-switch-course');
      if (nextId && nextId !== state.activeCourseId) {
        safePlay('click');
        state.activeCourseId = nextId;
        state.selectedStage = 'all';
        state.selectedTicket = 'all';
        state.selectedStatus = 'all';
        state.searchQuery = '';
        render();
      }
      return;
    }

    // 3. 阶段筛选
    const stageBtn = target.closest('[data-stage-filter]');
    if (stageBtn) {
      const nextStage = stageBtn.getAttribute('data-stage-filter') || 'all';
      if (nextStage !== state.selectedStage) {
        safePlay('click');
        state.selectedStage = nextStage;
        render();
      }
      return;
    }

    // 4. 课次卡片（正式课程或开发验收样例）
    const epCard = target.closest('[data-episode-card], [data-dev-episode-card]');
    if (epCard) {
      const courseId = epCard.getAttribute('data-course-id');
      const epId = epCard.getAttribute('data-episode-id');
      const resolved = findCourseAndEpisode(courseId, epId);
      if (resolved) {
        invokeSelectEpisode(resolved.course, resolved.episode, {
          fromContinue: false,
          intent: 'launch',
          isDevSample: Boolean(resolved.course.devSample),
        });
      }
    }
  }

  function handleChange(event) {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;

    if (target.matches('[data-filter-ticket]')) {
      state.selectedTicket = target.value || 'all';
      render();
      return;
    }
    if (target.matches('[data-filter-status]')) {
      state.selectedStatus = target.value || 'all';
      render();
    }
  }

  function handleInput(event) {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;

    if (target.matches('[data-filter-search]')) {
      state.searchQuery = target.value || '';
      render();
    }
  }

  container.addEventListener('click', handleClick);
  container.addEventListener('change', handleChange);
  container.addEventListener('input', handleInput);

  // 初始化：若宿主已传入预加载目录且非 devMode 差异则先渲染，否则拉取服务端数据
  if (ctx.catalog && (!state.devMode || Array.isArray(ctx.catalog.devSamples))) {
    applyCatalogPayload(ctx.catalog);
    state.loading = false;
    render();
  } else {
    fetchCatalog();
  }

  return {
    refresh(options = {}) {
      if (state.destroyed) return Promise.resolve();
      if (typeof options.devMode === 'boolean') {
        state.devMode = options.devMode;
      }
      if (options.reRenderOnly && state.openCourses.length) {
        render();
        return Promise.resolve();
      }
      return fetchCatalog();
    },
    destroy() {
      state.destroyed = true;
      if (state.abortController) {
        state.abortController.abort();
        state.abortController = null;
      }
      container.removeEventListener('click', handleClick);
      container.removeEventListener('change', handleChange);
      container.removeEventListener('input', handleInput);
      container.innerHTML = '';
    },
  };
}

export default mountCourseHall;
