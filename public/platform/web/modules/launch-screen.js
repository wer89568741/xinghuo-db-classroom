/**
 * AG11 全平台公共课程启动页主模块 (launch-screen.js)
 * 维护者：ui-launch (AG11)
 * 契约：
 *   export function mountLaunchScreen(container, ctx)
 *   返回 { destroy(), refreshStatus(), updateSaveState() }
 * 红线：
 *   - 严格零学科/课次硬编码，全部由 course 与 episode 配置驱动
 *   - 严格仅保留 5 个主要菜单入口：开始授课 / 继续授课 / 教学准备 / 系统设置 / 返回课程大厅
 *   - 底部极简环境状态条自动调用无破坏性环境检测，正常时绝不堆砌技术参数
 *   - 绝不自动删除或覆盖真实实验数据；继续授课严格按 courseId + epId 隔离
 */

import { createLaunchStage } from './launch-stage.js';

function formatEpisodeTitle(episode) {
  const raw = String(episode?.storyTitle || episode?.title || '').trim();
  if (!raw) return '';
  if (raw.startsWith('《') && raw.endsWith('》')) return raw;
  return `《${raw}》`;
}

function formatEpisodePrefix(episode) {
  if (episode?.lessonNo !== undefined && episode?.lessonNo !== null && episode.lessonNo !== '') {
    return `第${episode.lessonNo}课`;
  }
  if (episode?.openingBadge) {
    return String(episode.openingBadge).replace(/\s+/g, '');
  }
  return episode?.id ? String(episode.id) : '';
}

function buildWorldLine(course) {
  if (course?.subtitle) return String(course.subtitle);
  const parts = [course?.companyWorld, course?.title].filter(Boolean);
  return parts.join(' · ');
}

function resolveOfficialSave(ctx, course, episode) {
  if (!course?.id || !episode?.id) return null;
  let save = null;
  if (typeof ctx?.getOfficialSave === 'function') {
    save = ctx.getOfficialSave(course.id, episode.id);
  } else if (ctx?.storage && typeof ctx.storage.getOfficialSave === 'function') {
    save = ctx.storage.getOfficialSave(course.id, episode.id);
  } else if (ctx?.officialSave) {
    save = ctx.officialSave;
  }
  if (!save || typeof save !== 'object') return null;
  // 严格防止跨课程、跨课次误恢复
  if (save.courseId && save.courseId !== course.id) return null;
  if (save.epId && save.epId !== episode.id) return null;
  return save;
}

function formatSaveSummary(save) {
  if (!save) return '本课暂无课堂存档';
  if (save.stageTitle) {
    return `恢复进度：${save.stageTitle}`;
  }
  if (Number.isFinite(save.stageIndex) && save.stageIndex > 0) {
    return `恢复至第 ${save.stageIndex + 1} 阶段`;
  }
  return '恢复本课已有正式进度';
}

function createMenuButton({ action, title, sub, isPrimary = false, stagger = 1 }) {
  const li = document.createElement('li');
  li.className = `ag-anim-slide-left ag-stagger-${stagger}`;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `ag-ls-menu-btn${isPrimary ? ' is-primary' : ''}`;
  btn.dataset.action = action;

  const group = document.createElement('span');
  group.className = 'ag-ls-menu-label-group';

  const titleEl = document.createElement('span');
  titleEl.className = 'ag-ls-menu-title';
  titleEl.textContent = title;

  const subEl = document.createElement('span');
  subEl.className = 'ag-ls-menu-sub';
  subEl.textContent = sub;

  group.append(titleEl, subEl);

  const arrow = document.createElement('span');
  arrow.className = 'ag-ls-menu-arrow';
  arrow.setAttribute('aria-hidden', 'true');
  arrow.textContent = '→';

  btn.append(group, arrow);
  li.appendChild(btn);

  return { li, btn, titleEl, subEl };
}

/**
 * 挂载全平台公共课程启动页
 * @param {HTMLElement} container
 * @param {object} ctx
 * @returns {{ destroy: Function, refreshStatus: Function, updateSaveState: Function }}
 */
export function mountLaunchScreen(container, ctx = {}) {
  if (!container) {
    throw new Error('[launch-screen] container is required');
  }

  let destroyed = false;
  const course = ctx.course || {};
  const episode = ctx.episode || {};
  let currentSave = null;
  let envCheckToken = 0;

  container.innerHTML = '';

  const root = document.createElement('section');
  root.className = 'ag-launch-screen';
  root.dataset.view = 'launch-screen';
  if (course.id) root.dataset.courseId = String(course.id);
  if (episode.id) root.dataset.episodeId = String(episode.id);
  root.setAttribute('aria-label', `${episode.storyTitle || episode.title || '课程'}启动页`);

  // 主体双栏构图：左侧标题与 5 入口菜单 | 右侧角色立绘与氛围意象
  const mainEl = document.createElement('div');
  mainEl.className = 'ag-ls-main';

  const leftEl = document.createElement('div');
  leftEl.className = 'ag-ls-left';

  const rightEl = document.createElement('div');
  rightEl.className = 'ag-ls-right';

  // ---- 标题层级区（全部由课程/课次配置驱动） ----
  const headerEl = document.createElement('header');
  headerEl.className = 'ag-ls-header ag-anim-fade-up';

  const brandRow = document.createElement('div');
  brandRow.className = 'ag-ls-brand-row';

  if (course.brandLogo) {
    const logoImg = document.createElement('img');
    logoImg.className = 'ag-ls-brand-mark';
    logoImg.src = course.brandLogo;
    logoImg.alt = '';
    logoImg.onerror = () => logoImg.remove();
    brandRow.appendChild(logoImg);
  } else {
    const markWrap = document.createElement('span');
    markWrap.className = 'ag-ls-brand-mark';
    markWrap.setAttribute('aria-hidden', 'true');
    markWrap.innerHTML =
      '<svg viewBox="0 0 32 32" width="26" height="26" fill="none">' +
      '<rect x="2" y="2" width="28" height="28" rx="8" fill="rgba(245,166,74,0.18)" stroke="rgba(245,166,74,0.65)" stroke-width="1.5"/>' +
      '<path d="M16 7L18.4 13.6L25 16L18.4 18.4L16 25L13.6 18.4L7 16L13.6 13.6L16 7Z" fill="#f5a64a"/>' +
      '</svg>';
    brandRow.appendChild(markWrap);
  }

  const worldLineText = buildWorldLine(course);
  if (worldLineText) {
    const worldSpan = document.createElement('span');
    worldSpan.className = 'ag-ls-world-line';
    worldSpan.textContent = worldLineText;
    brandRow.appendChild(worldSpan);
  }

  if (course.devSample) {
    const devBadge = document.createElement('span');
    devBadge.className = 'ag-badge ag-badge-amber';
    devBadge.textContent = '开发验收样例';
    brandRow.appendChild(devBadge);
  }

  headerEl.appendChild(brandRow);

  const titleEl = document.createElement('h1');
  titleEl.className = 'ag-ls-episode-title';
  const prefixText = formatEpisodePrefix(episode);
  const titleText = formatEpisodeTitle(episode);
  if (prefixText) {
    const numSpan = document.createElement('span');
    numSpan.className = 'ag-ls-episode-num';
    numSpan.textContent = prefixText;
    titleEl.appendChild(numSpan);
  }
  titleEl.appendChild(document.createTextNode(titleText || course.title || '课程启动'));
  headerEl.appendChild(titleEl);

  const topicText = episode.topic || episode.subtitle || '';
  if (topicText) {
    const topicRow = document.createElement('div');
    topicRow.className = 'ag-ls-topic-row';
    const topicPill = document.createElement('span');
    topicPill.className = 'ag-ls-topic-pill';
    topicPill.innerHTML = '<span class="ag-ls-topic-dot" aria-hidden="true"></span>';
    topicPill.appendChild(document.createTextNode(topicText));
    topicRow.appendChild(topicPill);
    headerEl.appendChild(topicRow);
  }

  if (episode.summary) {
    const summaryEl = document.createElement('p');
    summaryEl.className = 'ag-ls-summary';
    summaryEl.textContent = episode.summary;
    headerEl.appendChild(summaryEl);
  }

  // ---- 严格 5 入口主菜单 ----
  const navEl = document.createElement('nav');
  navEl.setAttribute('aria-label', '课程主菜单');

  const menuList = document.createElement('ul');
  menuList.className = 'ag-ls-menu';

  const startItem = createMenuButton({
    action: 'start-teaching',
    title: '开始授课',
    sub: '进入正式开场与课堂教学',
    isPrimary: true,
    stagger: 1,
  });

  const continueItem = createMenuButton({
    action: 'continue-teaching',
    title: '继续授课',
    sub: '本课暂无课堂存档',
    isPrimary: false,
    stagger: 2,
  });

  const prepItem = createMenuButton({
    action: 'open-prep',
    title: '教学准备',
    sub: '教学资料 · 学生资料 · 环境检测 · 课堂预演',
    isPrimary: false,
    stagger: 3,
  });

  const settingsItem = createMenuButton({
    action: 'open-settings',
    title: '系统设置',
    sub: '显示缩放 · 声音画面 · 机房兼容模式',
    isPrimary: false,
    stagger: 4,
  });

  const hallItem = createMenuButton({
    action: 'back-to-hall',
    title: '返回课程大厅',
    sub: '切换其他课次或专业课程',
    isPrimary: false,
    stagger: 5,
  });

  const menuItems = [startItem, continueItem, prepItem, settingsItem, hallItem];
  for (const item of menuItems) {
    menuList.appendChild(item.li);
  }
  navEl.appendChild(menuList);
  if (ctx.legacy && ctx.importLegacy) {
    const old = createMenuButton({action:'recover-old',title:'读取旧版课堂',sub:'另存为独立模拟副本，保留原档',stagger:6});
    old.btn.addEventListener('click', () => ctx.importLegacy(ctx.legacy));
    menuList.appendChild(old.li);
    menuItems.push(old);
  }

  leftEl.append(headerEl, navEl);
  mainEl.append(leftEl, rightEl);

  // ---- 底部极简环境状态提示条 ----
  const footerEl = document.createElement('footer');
  footerEl.className = 'ag-ls-footer';

  const envPill = document.createElement('button');
  envPill.type = 'button';
  envPill.className = 'ag-ls-env-pill is-checking';
  envPill.dataset.action = 'open-env-check';
  envPill.setAttribute('aria-live', 'polite');

  const envDot = document.createElement('span');
  envDot.className = 'ag-ls-env-dot';
  envDot.setAttribute('aria-hidden', 'true');

  const envText = document.createElement('span');
  envText.className = 'ag-ls-env-text';
  envText.textContent = '正在检测教学环境…';

  const envAction = document.createElement('span');
  envAction.className = 'ag-ls-env-action';
  envAction.textContent = '';

  envPill.append(envDot, envText, envAction);

  const footerMeta = document.createElement('div');
  footerMeta.className = 'ag-ls-footer-meta';
  const metaParts = [];
  if (episode.format) metaParts.push(episode.format);
  if (episode.durationMinutes) metaParts.push(`${episode.durationMinutes} 分钟`);
  if (episode.stageLabel) metaParts.push(episode.stageLabel);
  footerMeta.textContent = metaParts.join(' · ');

  footerEl.append(envPill, footerMeta);
  root.append(mainEl, footerEl);
  container.appendChild(root);

  // ---- 挂载动态电影舞台层 ----
  const excludeCharacters = [
    ...(Array.isArray(episode.excludeCharacters) ? episode.excludeCharacters : []),
    ...(Array.isArray(episode.absentCharacters) ? episode.absentCharacters : []),
    ...(episode.luAbsentRule ? ['lu'] : []),
  ];

  const stage = createLaunchStage(root, rightEl, {
    backdropUrl: episode.launchHero || episode.heroImage || episode.coverImage || course.heroImage || '',
    accentColor: episode.accentColor || course.accentColor || '',
    characters: Array.isArray(episode.cast) ? episode.cast : (Array.isArray(episode.characters) ? episode.characters : []),
    excludeCharacters,
    sceneCue: episode.sceneCue || episode.handoffNote || null,
    lowPerf: typeof ctx.lowPerf === 'boolean' ? ctx.lowPerf : undefined,
  });

  // ---- 存档状态同步 ----
  function updateSaveState() {
    if (destroyed) return null;
    currentSave = resolveOfficialSave(ctx, course, episode);
    const hasSave = Boolean(currentSave);
    continueItem.btn.disabled = !hasSave;
    continueItem.btn.setAttribute('aria-disabled', hasSave ? 'false' : 'true');
    continueItem.subEl.textContent = formatSaveSummary(currentSave);
    return currentSave;
  }

  // ---- 无破坏性后台环境检测 ----
  function applyEnvResult(result) {
    if (destroyed) return;
    const checks = Array.isArray(result?.checks) ? result.checks : [];
    const issueCount = Number.isFinite(result?.issueCount)
      ? result.issueCount
      : checks.filter((c) => c && c.status && c.status !== 'ready' && c.affectsTeaching !== false).length;

    envPill.classList.remove('is-checking', 'is-ready', 'is-warn');
    if (issueCount > 0) {
      envPill.classList.add('is-warn');
      envText.textContent = `有 ${issueCount} 项需要处理`;
      envAction.textContent = '查看详情';
      envPill.title = '点击进入教学准备查看环境检测详情';
    } else {
      envPill.classList.add('is-ready');
      envText.textContent = '教学环境已就绪';
      envAction.textContent = '';
      envPill.title = '点击查看教学环境检测详情';
    }
  }

  async function refreshStatus() {
    if (destroyed) return null;
    const token = ++envCheckToken;
    envPill.classList.remove('is-ready', 'is-warn');
    envPill.classList.add('is-checking');
    envText.textContent = '正在检测教学环境…';
    envAction.textContent = '';

    try {
      let result = null;
      if (typeof ctx.runEnvCheck === 'function') {
        result = await ctx.runEnvCheck({ courseId: course.id, epId: episode.id, course, episode });
      } else if (course.id && episode.id && typeof fetch === 'function') {
        const res = await fetch(
          `/api/courses/${encodeURIComponent(course.id)}/episodes/${encodeURIComponent(episode.id)}/env-check`,
          { cache: 'no-store' }
        );
        if (res.ok) {
          result = await res.json();
        }
      }
      if (destroyed || token !== envCheckToken) return null;
      if (result) {
        applyEnvResult(result);
      } else {
        applyEnvResult({ issueCount: 1 });
      }
      return result;
    } catch (_) {
      if (destroyed || token !== envCheckToken) return null;
      applyEnvResult({ issueCount: 1 });
      return null;
    }
  }

  // ---- 交互事件绑定 ----
  const audioFx = ctx.audioFx || null;

  function playHover() {
    try {
      audioFx?.hover?.();
    } catch (_) {
      // 静默忽略音频异常
    }
  }

  function playClick() {
    try {
      audioFx?.click?.();
    } catch (_) {
      // 静默忽略音频异常
    }
  }

  function openPrep(initialTab = 'materials') {
    if (typeof ctx.onOpenPrep === 'function') {
      ctx.onOpenPrep({ course, episode, initialTab });
    } else if (typeof ctx.openTeachingPrep === 'function') {
      ctx.openTeachingPrep(initialTab);
    }
  }

  startItem.btn.addEventListener('click', () => {
    playClick();
    if (typeof ctx.onStartTeaching === 'function') {
      ctx.onStartTeaching({ course, episode });
    } else if (typeof ctx.startTeaching === 'function') {
      ctx.startTeaching({ course, episode });
    }
  });

  continueItem.btn.addEventListener('click', () => {
    if (continueItem.btn.disabled || !currentSave) return;
    playClick();
    if (typeof ctx.onContinueTeaching === 'function') {
      ctx.onContinueTeaching({ course, episode, save: currentSave });
    } else if (typeof ctx.continueTeaching === 'function') {
      ctx.continueTeaching({ course, episode, save: currentSave });
    }
  });

  prepItem.btn.addEventListener('click', () => {
    playClick();
    openPrep('materials');
  });

  settingsItem.btn.addEventListener('click', () => {
    playClick();
    if (typeof ctx.onOpenSettings === 'function') {
      ctx.onOpenSettings({ course, episode });
    } else if (typeof ctx.openSystemSettings === 'function') {
      ctx.openSystemSettings();
    }
  });

  hallItem.btn.addEventListener('click', () => {
    playClick();
    if (typeof ctx.onBackToHall === 'function') {
      ctx.onBackToHall();
    } else if (typeof ctx.backToHall === 'function') {
      ctx.backToHall();
    }
  });

  envPill.addEventListener('click', () => {
    playClick();
    if (typeof ctx.onOpenEnvCheck === 'function') {
      ctx.onOpenEnvCheck({ course, episode });
    } else {
      openPrep('env');
    }
  });

  for (const item of menuItems) {
    item.btn.addEventListener('mouseenter', () => {
      if (!item.btn.disabled) playHover();
    });
  }

  // 键盘上下方向键快速切换主菜单焦点
  function handleMenuKeydown(e) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const enabledBtns = menuItems.map((m) => m.btn).filter((b) => !b.disabled);
    if (enabledBtns.length === 0) return;
    const idx = enabledBtns.indexOf(document.activeElement);
    if (idx === -1) return;
    e.preventDefault();
    const nextIdx = e.key === 'ArrowDown'
      ? (idx + 1) % enabledBtns.length
      : (idx - 1 + enabledBtns.length) % enabledBtns.length;
    enabledBtns[nextIdx].focus();
    playHover();
  }

  menuList.addEventListener('keydown', handleMenuKeydown);

  // 初始化存档态与后台环境检测
  updateSaveState();
  refreshStatus();

  function destroy() {
    destroyed = true;
    envCheckToken += 1;
    menuList.removeEventListener('keydown', handleMenuKeydown);
    stage.destroy();
    root.remove();
  }

  return {
    destroy,
    refreshStatus,
    updateSaveState,
  };
}

export default mountLaunchScreen;
