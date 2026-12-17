/**
 * AG14 全平台统一两页动态开场组件（public/platform/shared/opening/index.js）
 * 严格遵循 LESSON_CONTRACT_V1.md §0、§2.3、§5.2：
 * - 零学科/角色姓名/课号硬编码，全部按 manifest 驱动
 * - 首帧同步绘制 Canvas 与语义 DOM，直接可投影，严禁黑块、闪白或未加载占位
 * - 第 1 页课题封面 + 第 2 页三条可观察学习目标
 * - 支持双主角实时切换、跳过(S)、重播(R)、F7 安静模式、F8 暂停定格、destroy() 彻底清理
 */

import { drawThemeBackdrop, resolveOpeningTheme } from './canvas-themes.js';

const STYLE_LINK_ID = 'ag14-shared-opening-css';

let cachedVisualCatalog = null;
let visualCatalogPromise = null;

function loadVisualCatalog(assetBase) {
  if (cachedVisualCatalog) return Promise.resolve(cachedVisualCatalog);
  if (!visualCatalogPromise && typeof fetch === 'function') {
    visualCatalogPromise = fetch(new URL('opening/opening-visual-catalog.json', assetBase).href)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        cachedVisualCatalog = data || { episodes: {}, genericHeroPaths: [] };
        return cachedVisualCatalog;
      })
      .catch(() => {
        cachedVisualCatalog = { episodes: {}, genericHeroPaths: [] };
        return cachedVisualCatalog;
      });
  }
  return visualCatalogPromise || Promise.resolve({ episodes: {}, genericHeroPaths: [] });
}

function esc(val) {
  return String(val == null ? '' : val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function ensureStylesheet() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_LINK_ID)) return;
  const link = document.createElement('link');
  link.id = STYLE_LINK_ID;
  link.rel = 'stylesheet';
  link.href = new URL('./opening.css', import.meta.url).href;
  document.head.appendChild(link);
}

function resolveHeroPair(manifest, heroId) {
  const heroes = Array.isArray(manifest?.cast?.heroes) ? manifest.cast.heroes : [];
  if (!heroes.length) return { hero: null, partner: null };
  const hero = heroes.find((h) => h.id === heroId) || heroes[0];
  const partner =
    (hero.partnerId && heroes.find((h) => h.id === hero.partnerId)) ||
    heroes.find((h) => h.id !== hero.id) ||
    null;
  return { hero, partner };
}

function pickPage2Npc(manifest) {
  const npcs = Array.isArray(manifest?.cast?.npcs) ? manifest.cast.npcs : [];
  // 严格遵守缺席/仅电话角色不得出现在开场画面中的红线
  return (
    npcs.find((n) => n && n.presentInOffice !== false && !n.phoneOnly && n.portrait) ||
    null
  );
}

function renderTemplateText(text, hero, partner) {
  if (typeof text !== 'string') return '';
  return text
    .replace(/\{\{\s*hero\.name\s*\}\}/g, hero?.name || '')
    .replace(/\{\{\s*hero\.shortName\s*\}\}/g, hero?.shortName || hero?.name || '')
    .replace(/\{\{\s*hero\.seat\s*\}\}/g, hero?.seat || '')
    .replace(/\{\{\s*partner\.name\s*\}\}/g, partner?.name || '')
    .replace(/\{\{\s*partner\.shortName\s*\}\}/g, partner?.shortName || partner?.name || '')
    .replace(/\{\{\s*partner\.seat\s*\}\}/g, partner?.seat || '');
}

/**
 * 挂载统一两页动态开场组件
 * @param {HTMLElement} container
 * @param {object} ctx - { manifest, heroId?, bus?, quiet?, paused?, brandName?, onComplete?, onSkip?, onPageChange? }
 */
export function mountOpening(container, ctx = {}) {
  if (!container) {
    throw new Error('mountOpening requires a valid container element');
  }
  ensureStylesheet();

  const manifest = ctx.manifest || {};
  const meta = manifest.meta || {};
  const openingSpec = manifest.opening || {};
  const page1 = openingSpec.page1 || {};
  const page2 = openingSpec.page2 || {};
  const assetBase = ctx.assetBase || new URL('../../assets/', import.meta.url).href;
  const epCatalogSync = cachedVisualCatalog?.episodes?.[meta.episodeId] || null;
  let activeTheme = resolveOpeningTheme(epCatalogSync?.theme || page1.theme, { stageId: meta.stageId });
  let activeSceneTag = epCatalogSync?.sceneTag || '';
  let activeLayoutVariant = epCatalogSync?.layoutVariant || 'editorial-left';
  const genericSet = new Set(cachedVisualCatalog?.genericHeroPaths || []);
  let activeHeroImage =
    epCatalogSync?.artwork && (!page1.heroImage || (!epCatalogSync.preserveCustomHero && genericSet.has(page1.heroImage)))
      ? epCatalogSync.artwork
      : page1.heroImage || '';
  const bus = ctx.bus || null;

  const PAGE_DURATIONS = [0, 8.5, 6.0];
  const reduceMotionQuery =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : { matches: false };

  const state = {
    page: 1,
    elapsed: 0,
    heroId: ctx.heroId || manifest?.cast?.heroes?.[0]?.id || '',
    quiet: Boolean(ctx.quiet),
    paused: Boolean(ctx.paused),
    holding: false,
    destroyed: false,
    heroImageLoaded: false,
    heroImageFailed: false,
  };

  let rafId = 0;
  let lastTick = 0;
  let lastDraw = 0;
  const unsubs = [];

  // 构建主结构
  const root = document.createElement('section');
  root.className = 'ag14-op-root';
  root.dataset.openingReady = 'true';
  root.dataset.page = '1';
  root.dataset.paused = String(state.paused);
  root.dataset.quiet = String(state.quiet);

  function applyThemeVars() {
    root.dataset.theme = activeTheme.id;
    root.dataset.layout = activeLayoutVariant;
    root.style.setProperty('--op-bg', activeTheme.bg);
    root.style.setProperty('--op-bg2', activeTheme.bg2);
    root.style.setProperty('--op-accent', activeTheme.accent);
    root.style.setProperty('--op-accent2', activeTheme.accent2);
    root.style.setProperty('--op-text', activeTheme.text);
    root.style.setProperty('--op-muted', activeTheme.muted);
  }
  applyThemeVars();

  const canvas = document.createElement('canvas');
  canvas.className = 'ag14-op-canvas';
  canvas.setAttribute('aria-hidden', 'true');

  const bgArt = document.createElement('div');
  bgArt.className = 'ag14-op-bg-art';
  bgArt.setAttribute('aria-hidden', 'true');

  const scrim = document.createElement('div');
  scrim.className = 'ag14-op-scrim';
  scrim.setAttribute('aria-hidden', 'true');

  const shell = document.createElement('div');
  shell.className = 'ag14-op-shell';

  root.append(canvas, bgArt, scrim, shell);
  container.replaceChildren(root);

  const canvasCtx = canvas.getContext('2d', { alpha: false });

  // 预加载封面底图（不阻塞首帧投影，加载完成后柔和淡入，失败静默保持 Canvas 主题）
  let bgImgEl = null;
  function attachHeroImage(src) {
    if (!src || state.destroyed) return;
    if (bgImgEl && bgImgEl.dataset.src === src) return;
    bgArt.replaceChildren();
    state.heroImageLoaded = false;
    state.heroImageFailed = false;
    const img = document.createElement('img');
    img.alt = '';
    img.decoding = 'async';
    img.dataset.src = src;
    img.onload = () => {
      if (state.destroyed || img.dataset.src !== activeHeroImage) return;
      state.heroImageLoaded = true;
      img.classList.add('is-loaded');
      const cardImg = shell.querySelector('.ag14-op-cover-card img');
      if (cardImg) {
        if (cardImg.getAttribute('src') !== src) cardImg.src = src;
        cardImg.classList.add('is-loaded');
      }
    };
    img.onerror = () => {
      if (img.dataset.src !== activeHeroImage) return;
      state.heroImageFailed = true;
      img.remove();
    };
    img.src = src;
    bgImgEl = img;
    bgArt.appendChild(img);
  }
  if (activeHeroImage) attachHeroImage(activeHeroImage);

  // 异步载入 24 课差异化视觉目录（首次加载约 3ms 后全局缓存，确保不同课次呈现专属关键帧与主题视觉）
  if (!cachedVisualCatalog) {
    loadVisualCatalog(assetBase).then((catalog) => {
      if (state.destroyed || !catalog?.episodes) return;
      const entry = catalog.episodes[meta.episodeId];
      if (!entry) return;
      let changed = false;
      if (entry.theme) {
        const nextTheme = resolveOpeningTheme(entry.theme, { stageId: meta.stageId });
        if (nextTheme.id !== activeTheme.id) {
          activeTheme = nextTheme;
          changed = true;
        }
      }
      if (entry.sceneTag && entry.sceneTag !== activeSceneTag) {
        activeSceneTag = entry.sceneTag;
        changed = true;
      }
      if (entry.layoutVariant && entry.layoutVariant !== activeLayoutVariant) {
        activeLayoutVariant = entry.layoutVariant;
        changed = true;
      }
      const gSet = new Set(catalog.genericHeroPaths || []);
      const shouldUpgradeArt =
        entry.artwork && (!page1.heroImage || (!entry.preserveCustomHero && gSet.has(page1.heroImage)));
      if (shouldUpgradeArt && entry.artwork !== activeHeroImage) {
        activeHeroImage = entry.artwork;
        attachHeroImage(activeHeroImage);
        changed = true;
      }
      if (changed) {
        applyThemeVars();
        renderShell();
        paintCanvas();
      }
    });
  }

  function resizeCanvas() {
    if (state.destroyed || !canvasCtx) return;
    const rect = root.getBoundingClientRect();
    const w = Math.max(640, Math.round(rect.width || container.clientWidth || 1280));
    const h = Math.max(360, Math.round(rect.height || container.clientHeight || 720));
    // 低配置流畅：限制内部画布最大 1280×720，视觉经 CSS 拉满清晰无锯齿
    const scale = Math.min(1, 1280 / w, 720 / h);
    const cw = Math.max(480, Math.round(w * scale));
    const ch = Math.max(270, Math.round(h * scale));
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    paintCanvas();
  }

  function paintCanvas() {
    if (state.destroyed || !canvasCtx) return;
    drawThemeBackdrop(canvasCtx, canvas.width, canvas.height, activeTheme.id, state.elapsed, {
      quiet: state.quiet || reduceMotionQuery.matches,
      fallbackHints: { stageId: meta.stageId },
    });
  }

  function updateProgressDom() {
    const fill = shell.querySelector('.ag14-op-progress-fill');
    if (fill) {
      const dur = PAGE_DURATIONS[state.page] || 6;
      const pct = Math.min(100, Math.round((state.elapsed / dur) * 100));
      fill.style.width = `${pct}%`;
    }
    const label = shell.querySelector('.ag14-op-progress-text');
    if (label) {
      label.textContent = `第 ${state.page} / 2 页${state.holding ? ' · 已就绪' : ''}`;
    }
  }

  function renderShell() {
    if (state.destroyed) return;
    const { hero, partner } = resolveHeroPair(manifest, state.heroId);
    const brandName = ctx.brandName || meta.company || '星火数科';
    const stageSub = meta.stageLabel || meta.subtitle || '';
    const formatChip = [meta.format, meta.room, meta.durationMinutes ? `${meta.durationMinutes} 分钟` : '']
      .filter(Boolean)
      .join(' · ');

    const headerHtml = `
      <header class="ag14-op-header">
        <div class="ag14-op-brand">
          <span class="ag14-op-brand-mark" aria-hidden="true">✦</span>
          <span>${esc(brandName)}</span>
          ${stageSub ? `<span class="ag14-op-brand-sub">${esc(stageSub)}</span>` : ''}
        </div>
        <div class="ag14-op-status-pills">
          ${formatChip ? `<span class="ag14-op-pill">${esc(formatChip)}</span>` : ''}
          ${state.quiet ? '<span class="ag14-op-pill is-quiet" data-testid="opening-quiet-badge">F7 安静模式</span>' : ''}
          ${state.paused ? '<span class="ag14-op-pill is-paused" data-testid="opening-paused-badge">F8 已暂停</span>' : ''}
        </div>
      </header>
    `;

    let stageHtml = '';
    if (state.page === 1) {
      const titleText = renderTemplateText(page1.title || meta.storyTitle || meta.title || '课程开场', hero, partner);
      const subtitleText = renderTemplateText(page1.subtitle || meta.title || '', hero, partner);
      const taglineText = renderTemplateText(page1.tagline || '', hero, partner);
      const badgeText = renderTemplateText(page1.badge || `${meta.episodeId || ''}`, hero, partner);
      const hasCard = Boolean(activeHeroImage && !state.heroImageFailed);

      const dutyChips = [];
      if (hero) {
        dutyChips.push(
          `<span class="ag14-op-duty-chip is-hero" data-testid="opening-hero-chip">主角：<strong>${esc(hero.name)}</strong>（${esc(hero.deskLabel || hero.seat || '')}）</span>`
        );
      }
      if (partner) {
        dutyChips.push(
          `<span class="ag14-op-duty-chip" data-testid="opening-partner-chip">邻座：${esc(partner.name)}（${esc(partner.deskLabel || partner.seat || '')}）</span>`
        );
      }

      stageHtml = `
        <div class="ag14-op-stage" data-testid="opening-page-1">
          <div class="ag14-op-cover ${hasCard ? '' : 'is-single-col'} is-${esc(activeLayoutVariant)}">
            <div>
              <div class="ag14-op-badge-row">
                ${badgeText ? `<div class="ag14-op-badge">${esc(badgeText)}</div>` : ''}
                ${activeSceneTag ? `<div class="ag14-op-scene-tag">${esc(activeSceneTag)}</div>` : ''}
              </div>
              <h1 class="ag14-op-title">${esc(titleText)}</h1>
              ${subtitleText ? `<h2 class="ag14-op-subtitle">${esc(subtitleText)}</h2>` : ''}
              ${taglineText ? `<p class="ag14-op-tagline">${esc(taglineText)}</p>` : ''}
              ${dutyChips.length ? `<div class="ag14-op-duty-bar">${dutyChips.join('')}</div>` : ''}
            </div>
            ${
              hasCard
                ? `<div class="ag14-op-cover-card">
                    <img src="${esc(activeHeroImage)}" alt="${esc(titleText)}" class="${state.heroImageLoaded ? 'is-loaded' : ''}">
                    <div class="ag14-op-cover-card-meta">
                      <span>${esc(meta.episodeId || '')} · ${esc(meta.title || '')}</span>
                      <span>${Array.isArray(meta.tickets) && meta.tickets.length ? esc(meta.tickets.join(' / ')) : ''}</span>
                    </div>
                  </div>`
                : ''
            }
          </div>
        </div>
      `;
    } else {
      const heading = renderTemplateText(page2.heading || '本课可观察学习目标', hero, partner);
      const objectives = Array.isArray(page2.objectives) ? page2.objectives.slice(0, 3) : [];
      const leadNpc = pickPage2Npc(manifest);

      const listHtml = objectives
        .map((obj, idx) => {
          const text = renderTemplateText(obj?.text || '', hero, partner);
          const evidence = renderTemplateText(obj?.observableEvidence || '', hero, partner);
          const kps = Array.isArray(obj?.knowledgePoints) ? obj.knowledgePoints : [];
          return `
            <li class="ag14-op-goal-item" data-testid="opening-objective-${idx + 1}">
              <div class="ag14-op-goal-num">${idx + 1}</div>
              <div>
                <div class="ag14-op-goal-text">${esc(text)}</div>
                <div class="ag14-op-goal-meta">
                  ${evidence ? `<span class="ag14-op-goal-evidence">可观察证据：${esc(evidence)}</span>` : ''}
                  ${kps.map((k) => `<span class="ag14-op-k-chip">${esc(k)}</span>`).join('')}
                </div>
              </div>
            </li>
          `;
        })
        .join('');

      stageHtml = `
        <div class="ag14-op-stage" data-testid="opening-page-2">
          <div class="ag14-op-goals-wrap ${leadNpc ? '' : 'is-no-portrait'}">
            <div>
              <div class="ag14-op-badge">本课学习目标 · 3 项可核验交付</div>
              <h1 class="ag14-op-goals-heading">${esc(heading)}</h1>
              <ol class="ag14-op-goals-list">${listHtml}</ol>
            </div>
            ${
              leadNpc
                ? `<figure class="ag14-op-portrait-card">
                    <img src="${esc(leadNpc.portrait)}" alt="${esc(leadNpc.name)}" onerror="this.closest('figure').style.display='none'">
                    <figcaption class="ag14-op-portrait-caption">
                      ${esc(leadNpc.name)}
                      <small>${esc(leadNpc.title || '')}</small>
                    </figcaption>
                  </figure>`
                : ''
            }
          </div>
        </div>
      `;
    }

    const footerHtml = `
      <footer class="ag14-op-footer">
        <div class="ag14-op-progress-wrap">
          <div class="ag14-op-progress-track" aria-hidden="true">
            <div class="ag14-op-progress-fill"></div>
          </div>
          <span class="ag14-op-progress-text">第 ${state.page} / 2 页</span>
        </div>
        <div class="ag14-op-actions">
          <button type="button" class="ag14-op-btn" data-op-action="replay" title="重播本页 (R)">重播</button>
          <button type="button" class="ag14-op-btn" data-op-action="skip" data-testid="opening-skip" title="跳过开场 (S)">跳过开场</button>
          ${state.page === 2 ? '<button type="button" class="ag14-op-btn" data-op-action="prev" data-testid="opening-prev">‹ 上一页</button>' : ''}
          <button type="button" class="ag14-op-btn is-primary" data-op-action="next" data-testid="opening-next">
            ${state.page === 1 ? '查看学习目标 ›' : '进入办公室 ›'}
          </button>
        </div>
      </footer>
    `;

    shell.innerHTML = headerHtml + stageHtml + footerHtml;
    root.dataset.page = String(state.page);
    root.dataset.paused = String(state.paused);
    root.dataset.quiet = String(state.quiet);
    updateProgressDom();
  }

  function isTicking() {
    if (state.destroyed || state.paused) return false;
    if (typeof document !== 'undefined' && document.hidden) return false;
    if (reduceMotionQuery.matches) return false;
    return !state.quiet || !state.holding;
  }

  function tick(now) {
    rafId = 0;
    if (!isTicking()) return;
    const dt = Math.min(0.12, Math.max(0, (now - lastTick) / 1000));
    lastTick = now;
    const dur = PAGE_DURATIONS[state.page] || 6;
    state.elapsed += dt;
    if (state.elapsed >= dur && !state.holding) {
      state.holding = true;
    }
    // 限制约 30fps 重绘，保证低配置机房流畅无卡顿
    if (now - lastDraw >= 32) {
      paintCanvas();
      updateProgressDom();
      lastDraw = now;
    }
    if (isTicking()) {
      rafId = requestAnimationFrame(tick);
    }
  }

  function syncClock() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (isTicking()) {
      lastTick = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  }

  function emitPageChange() {
    const snap = getState();
    ctx.onPageChange?.(snap);
    bus?.emit?.('opening:page-changed', snap);
  }

  function completeOpening(reason = 'advance') {
    const snap = { ...getState(), reason };
    ctx.onComplete?.(snap);
    bus?.emit?.('opening:completed', snap);
  }

  function play() {
    if (state.destroyed) return;
    state.paused = false;
    state.holding = false;
    renderShell();
    paintCanvas();
    syncClock();
  }

  function nextPage() {
    if (state.destroyed) return;
    if (state.page === 1) {
      state.page = 2;
      state.elapsed = reduceMotionQuery.matches ? PAGE_DURATIONS[2] : 0;
      state.holding = reduceMotionQuery.matches;
      renderShell();
      paintCanvas();
      syncClock();
      emitPageChange();
    } else {
      completeOpening('advance');
    }
  }

  function prevPage() {
    if (state.destroyed || state.page === 1) return;
    state.page = 1;
    state.elapsed = PAGE_DURATIONS[1];
    state.holding = true;
    renderShell();
    paintCanvas();
    syncClock();
    emitPageChange();
  }

  function skip() {
    if (state.destroyed) return;
    state.elapsed = PAGE_DURATIONS[state.page] || 6;
    state.holding = true;
    paintCanvas();
    updateProgressDom();
    ctx.onSkip?.(getState());
    completeOpening('skip');
  }

  function replay() {
    if (state.destroyed) return;
    state.elapsed = 0;
    state.holding = false;
    renderShell();
    paintCanvas();
    syncClock();
  }

  function pause() {
    if (state.destroyed) return;
    state.paused = true;
    root.dataset.paused = 'true';
    renderShell();
    syncClock();
  }

  function resume() {
    if (state.destroyed) return;
    state.paused = false;
    root.dataset.paused = 'false';
    renderShell();
    syncClock();
  }

  function setQuiet(flag) {
    if (state.destroyed) return;
    state.quiet = Boolean(flag);
    root.dataset.quiet = String(state.quiet);
    renderShell();
    paintCanvas();
    syncClock();
  }

  function setHero(heroId) {
    if (state.destroyed || !heroId || state.heroId === heroId) return;
    state.heroId = heroId;
    renderShell();
  }

  function getState() {
    return {
      page: state.page,
      totalPages: 2,
      elapsed: Number(state.elapsed.toFixed(2)),
      holding: state.holding,
      paused: state.paused,
      quiet: state.quiet,
      heroId: state.heroId,
      episodeId: meta.episodeId || '',
      ready: true,
    };
  }

  function handleClick(e) {
    const btn = e.target.closest('[data-op-action]');
    if (!btn) return;
    const act = btn.dataset.opAction;
    if (act === 'next') nextPage();
    else if (act === 'prev') prevPage();
    else if (act === 'skip') skip();
    else if (act === 'replay') replay();
  }

  function handleKeydown(e) {
    if (state.destroyed || state.paused) return;
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/i.test(e.target.tagName)) return;
    if (e.key === 's' || e.key === 'S') {
      e.preventDefault();
      skip();
    } else if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      replay();
    }
  }

  function handleVisibility() {
    syncClock();
  }

  shell.addEventListener('click', handleClick);
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', handleKeydown);
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibility);
  }

  let resizeObserver = null;
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => resizeCanvas());
    resizeObserver.observe(root);
  }

  // 事件总线联动
  if (bus && typeof bus.on === 'function') {
    const u1 = bus.on('lesson:hero-changed', (p) => {
      if (p?.heroId) setHero(p.heroId);
    });
    const u2 = bus.on('teacher:quiet-changed', (p) => {
      if (typeof p?.quietMode === 'boolean') setQuiet(p.quietMode);
    });
    const u3 = bus.on('teacher:pause-changed', (p) => {
      if (typeof p?.paused === 'boolean') (p.paused ? pause() : resume());
    });
    for (const u of [u1, u2, u3]) {
      if (typeof u === 'function') unsubs.push(u);
    }
  }

  // 首帧同步渲染：直接绘制第 1 帧 Canvas 与 DOM，零闪白、零黑块、零加载占位
  renderShell();
  resizeCanvas();
  syncClock();

  function destroy() {
    if (state.destroyed) return;
    state.destroyed = true;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }
    shell.removeEventListener('click', handleClick);
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', handleKeydown);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibility);
    }
    while (unsubs.length) {
      const fn = unsubs.pop();
      try { fn(); } catch {}
    }
    container.replaceChildren();
  }

  return {
    play,
    nextPage,
    prevPage,
    skip,
    replay,
    pause,
    resume,
    setQuiet,
    setHero,
    getState,
    destroy,
  };
}
