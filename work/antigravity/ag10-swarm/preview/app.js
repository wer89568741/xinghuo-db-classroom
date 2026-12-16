/**
 * 星火数科 · 湘农鲜达（AG10）全学期 24 课候选运行平台主控制器
 * 零外部依赖原生 ES Module，直接接入 /platform/platform-contracts.mjs 统一内核。
 */

import {
  PLATFORM_VERSION,
  DEFAULT_SOFTWARE_SLOTS,
  createPlatformHost,
} from '/platform/platform-contracts.mjs';

const LESSON_STEPS = [
  { tab: 'opening', label: '① 两页开场' },
  { tab: 'story', label: '② 剧情与办公台' },
  { tab: 'widget', label: '③ 专属互动实验' },
  { tab: 'materials', label: '④ 材料与脚本' },
];

const FONT_SCALES = [
  { id: 'normal', label: '标准', cls: 'font-normal' },
  { id: 'projector', label: '大字投屏', cls: 'font-projector' },
  { id: 'xlarge', label: '超大后排', cls: 'font-xlarge' },
];

const host = createPlatformHost({ allowRealSqlServer: false });

// 预注册 E24 陆工休假在岗约束（办公室与开场不出现本人/立绘/对白，仅结尾电话）
host.roles.setEpisodeAbsentRoles('E24', ['lu']);

const state = {
  tab: 'overview',
  viewMode: 'teacher', // student | teacher
  hero: 'chen',        // chen | tang
  fontScaleIdx: 0,
  cheatsheetOpen: false,
  inlineRecapOpen: false,

  coursesIndex: [],
  metadata: null,
  selectedId: 'E01',
  courseBundle: null,
  loadingCourse: false,

  // Overview filters
  filterStage: 'all',
  filterRoom: 'all',
  filterQuery: '',

  // Story & Materials state (reset on every lesson switch)
  activeActIdx: 0,
  activeCommTab: 'mail', // mail | im
  activeFilePath: null,
  activeFileContent: null,
  activeFileLoading: false,
  lastEvidence: null,

  // Gallery filter
  galleryEpisodeFilter: 'all',

  // Active plugin instances & episode timers (strictly cleaned on switch/reset)
  openingInstance: null,
  widgetInstance: null,
  episodeTimers: new Set(),

  // Dynamically loaded plugins
  openingsPlugin: null,
  widgetsPlugin: null,
};

const elRoot = document.getElementById('app-root');
const elModalRoot = document.getElementById('modal-root');
const elToastStack = document.getElementById('toast-stack');
const elQuickSelect = document.getElementById('quick-lesson-select');
const elStepper = document.getElementById('lesson-stepper');
const elInlineRecap = document.getElementById('inline-recap-panel');

function esc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showToast(msg, kind = 'info') {
  const div = document.createElement('div');
  div.className = `toast ${kind}`;
  div.textContent = msg;
  elToastStack.appendChild(div);
  setTimeout(() => div.remove(), 3400);
}

function registerEpisodeTimer(timerId) {
  state.episodeTimers.add(timerId);
  return timerId;
}

/**
 * 切课与重置时的彻底清理：销毁开场/互动实例、清空全部本课定时器与临时状态，确保零跨课污染
 */
function cleanupEpisodeContext(reason = 'switch') {
  if (state.openingInstance) {
    try {
      if (typeof state.openingInstance.destroy === 'function') state.openingInstance.destroy();
    } catch {
      // ignore plugin destroy error
    }
    state.openingInstance = null;
  }
  if (window.AG10Openings && typeof window.AG10Openings.destroy === 'function') {
    try {
      window.AG10Openings.destroy();
    } catch {
      // ignore
    }
  }
  if (state.widgetInstance) {
    try {
      if (typeof state.widgetInstance.destroy === 'function') state.widgetInstance.destroy();
    } catch {
      // ignore
    }
    state.widgetInstance = null;
  }
  for (const tid of state.episodeTimers) {
    clearTimeout(tid);
    clearInterval(tid);
  }
  state.episodeTimers.clear();
  host.courses.cleanupActiveEpisode(reason);

  state.activeActIdx = 0;
  state.activeCommTab = 'mail';
  state.activeFilePath = null;
  state.activeFileContent = null;
  state.lastEvidence = null;
}

/**
 * 动态加载 openings.js 与 widgets.js（兼容全局 window.AG10* 或 ES Module 导出）
 */
async function loadOptionalPlugins() {
  try {
    const mod = await import('./openings.js');
    state.openingsPlugin = window.AG10Openings || mod.default || mod;
  } catch {
    state.openingsPlugin = window.AG10Openings || null;
  }

  try {
    const mod = await import('./widgets.js');
    state.widgetsPlugin = window.AG10Widgets || mod.default || mod;
  } catch {
    state.widgetsPlugin = window.AG10Widgets || null;
  }
}

/* ============================================================================
 * 顶栏、隔离状态条与步进引导条同步
 * ============================================================================ */
function syncChromeUi() {
  const tc = host.teacherControl.getState();
  const scaleObj = FONT_SCALES[state.fontScaleIdx] || FONT_SCALES[0];

  document.body.classList.toggle('view-student', state.viewMode === 'student');
  document.body.classList.toggle('view-teacher', state.viewMode === 'teacher');
  document.body.classList.remove('font-normal', 'font-projector', 'font-xlarge');
  document.body.classList.add(scaleObj.cls);

  document.getElementById('btn-view-student').classList.toggle('active', state.viewMode === 'student');
  document.getElementById('btn-view-teacher').classList.toggle('active', state.viewMode === 'teacher');
  document.getElementById('btn-hero-chen').classList.toggle('active', state.hero === 'chen');
  document.getElementById('btn-hero-tang').classList.toggle('active', state.hero === 'tang');

  const btnQuiet = document.getElementById('btn-quiet');
  btnQuiet.classList.toggle('active-warn', tc.quietMode);
  btnQuiet.textContent = tc.quietMode ? '🔇 安静中 (F7)' : '🔇 F7 安静';
  document.getElementById('badge-quiet-state').classList.toggle('hidden', !tc.quietMode);

  const btnPause = document.getElementById('btn-pause');
  btnPause.classList.toggle('active-danger', tc.paused);
  btnPause.textContent = tc.paused ? '▶ 恢复 (F8)' : '⏸ F8 暂停';
  document.getElementById('pause-overlay').classList.toggle('hidden', !tc.paused);

  const btnFont = document.getElementById('btn-font-scale');
  btnFont.textContent = `🔤 字号: ${scaleObj.label}`;
  btnFont.classList.toggle('active-info', state.fontScaleIdx > 0);

  const cheatsheet = document.getElementById('teacher-cheatsheet');
  cheatsheet.classList.toggle('hidden', !state.cheatsheetOpen || state.viewMode !== 'teacher');

  const banner = document.getElementById('status-banner');
  const isoText = document.getElementById('isolation-text');
  banner.className = `status-banner ${state.viewMode}`;
  if (state.viewMode === 'student') {
    isoText.textContent = '【学生视图 · 安全隔离】已隐藏教师走课指南、参考答案与教师专用脚本，仅展示学生安全材料与沙盒互动';
  } else {
    isoText.textContent = '【教师控场视图】F7 安静模式与 F8 完全暂停严格分离 · 永久无每幕硬性倒计时 · 可随时任意跳课';
  }

  const loadedCount = state.coursesIndex.filter((c) => c.loaded).length;
  const badgeLoaded = document.getElementById('badge-loaded-count');
  if (badgeLoaded) badgeLoaded.textContent = `已加载课次：${loadedCount} / 24`;

  document.querySelectorAll('#main-tabs .tab-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === state.tab);
  });

  if (elQuickSelect.value !== state.selectedId) {
    elQuickSelect.value = state.selectedId;
  }

  // 更新课内线性步骤引导条
  const isLessonTab = LESSON_STEPS.some((s) => s.tab === state.tab);
  elStepper.classList.toggle('hidden', !isLessonTab);
  if (isLessonTab) {
    const meta = getCurrentCourseSummary();
    document.getElementById('stepper-episode-badge').textContent = state.selectedId;
    document.getElementById('stepper-episode-title').textContent = meta.title;
    const stepsEl = document.getElementById('stepper-steps');
    stepsEl.innerHTML = LESSON_STEPS.map((s) => `
      <button type="button" class="step-pill ${s.tab === state.tab ? 'active' : ''}" data-step-tab="${s.tab}">
        ${esc(s.label)}
      </button>
    `).join('');
    stepsEl.querySelectorAll('[data-step-tab]').forEach((b) => {
      b.addEventListener('click', () => setTab(b.dataset.stepTab));
    });

    const curIdx = LESSON_STEPS.findIndex((s) => s.tab === state.tab);
    const nextBtn = document.getElementById('btn-next-step');
    if (curIdx >= 0 && curIdx < LESSON_STEPS.length - 1) {
      nextBtn.textContent = `下一步：${LESSON_STEPS[curIdx + 1].label} →`;
      nextBtn.dataset.nextTab = LESSON_STEPS[curIdx + 1].tab;
    } else {
      nextBtn.textContent = '返回 24 课总览 →';
      nextBtn.dataset.nextTab = 'overview';
    }
    renderInlineRecap();
  } else {
    elInlineRecap.classList.add('hidden');
  }

  const meta = getCurrentCourseSummary();
  document.getElementById('taskbar-lesson-info').textContent =
    `${state.selectedId} · ${meta.title} · ${state.viewMode === 'student' ? '学生视图' : '教师视图'}`;
}

function getCurrentCourseSummary() {
  const idx = state.coursesIndex.find((c) => c.id === state.selectedId);
  const lesson = state.courseBundle?.data?.lesson || idx?.lesson || {};
  return {
    id: state.selectedId,
    title: lesson.title || lesson.name || `${state.selectedId} 数据库实战课`,
    storyTitle: lesson.storyTitle || lesson.episodeTitle || lesson.subtitle || '',
    stage: lesson.stage || lesson.stageId || '课程阶段',
    room: lesson.room || lesson.venue || '教室/机房',
    tickets: Array.isArray(lesson.tickets) ? lesson.tickets : (lesson.ticket ? [lesson.ticket] : []),
    loaded: Boolean(idx?.loaded || state.courseBundle?.loaded),
  };
}

function getJumpInRecapText(episodeId) {
  const recaps = state.metadata?.jumpInRecaps;
  if (recaps) {
    const list = Array.isArray(recaps) ? recaps : (recaps.episodes || recaps.recaps || recaps.items || []);
    if (Array.isArray(list)) {
      const found = list.find((r) => String(r.episodeId || r.id || r.episode).toUpperCase() === episodeId);
      if (found) return found;
    } else if (recaps[episodeId]) {
      return recaps[episodeId];
    }
  }
  const lesson = state.courseBundle?.data?.lesson;
  const story = state.courseBundle?.data?.story;
  return {
    summary: lesson?.jumpInRecap || story?.jumpInSummary || story?.premise || `欢迎直接切入 ${episodeId}！本课支持独立开讲，无需强制完成上一课即可理解当前湘农鲜达业务场景。`,
    businessState: story?.businessContext || lesson?.businessScenario || '湘农鲜达助农电商系统持续迭代中，本课聚焦当前工单的核心数据问题。',
    quickStart: lesson?.quickStartTip || '按顶部引导条依次体验：① 两页开场 → ② 剧情与办公台 → ③ 专属互动实验 → ④ 材料与脚本。',
  };
}

function renderInlineRecap() {
  if (!state.inlineRecapOpen) {
    elInlineRecap.classList.add('hidden');
    return;
  }
  const recap = getJumpInRecapText(state.selectedId);
  const lesson = state.courseBundle?.data?.lesson || {};
  const isObj = recap && typeof recap === 'object';

  const hookText = isObj ? (recap.oneLineHook || recap.hook || '') : '';
  const summaryText = typeof recap === 'string'
    ? recap
    : (recap.standaloneBackground || recap.recap || recap.summary || recap.background || lesson.skipEntry?.quickRecap30s || lesson.summary || `欢迎直接切入 ${state.selectedId}！本课支持独立开讲，无需强制完成上一课即可理解当前湘农鲜达业务场景。`);
  const spokenText = isObj ? (recap.teacherSpoken1Min || '') : '';
  const stateText = isObj ? (recap.seedPackSummary || recap.businessState || recap.currentState || recap.startingPoint || '') : '';
  const luStatus = isObj ? (recap.luStatus || '') : '';
  const suppressed = isObj && Array.isArray(recap.suppressedCallbacks) ? recap.suppressedCallbacks : [];
  const tipText = isObj ? (recap.quickStart || recap.studentTip || recap.entryGuide || '按顶部引导条依次体验：① 两页开场 → ② 剧情与办公台 → ③ 专属互动实验 → ④ 材料与脚本。') : '';

  elInlineRecap.classList.remove('hidden');
  elInlineRecap.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:8px;flex-wrap:wrap;">
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <strong>📖 ${esc(state.selectedId)} · 30 秒前情速览（跳课/缺席学生快速衔接）</strong>
        ${luStatus ? `<span class="badge ${state.selectedId === 'E24' ? 'badge-warn' : 'badge-teal'}">陆工状态：${esc(luStatus)}</span>` : ''}
      </div>
      <button type="button" class="btn btn-sm" id="btn-close-recap">收起</button>
    </div>
    ${hookText ? `<p style="margin:0 0 6px;font-weight:700;color:var(--primary);">${esc(hookText)}</p>` : ''}
    <p style="margin:0 0 6px;"><strong>独立前情背景：</strong>${esc(summaryText)}</p>
    ${stateText ? `<p style="margin:0 0 6px;color:var(--text-muted);"><strong>本课起点与样例：</strong>${esc(stateText)}</p>` : ''}
    ${spokenText && state.viewMode === 'teacher' ? `<p style="margin:0 0 6px;color:var(--text-muted);"><strong>教师 1 分钟口播参考：</strong>${esc(spokenText)}</p>` : ''}
    ${suppressed.length > 0 ? `<p style="margin:0 0 6px;color:var(--text-subtle);"><strong>跳课免前置说明：</strong>${esc(suppressed.join('；'))}</p>` : ''}
    ${tipText ? `<p style="margin:0;color:var(--teal);"><strong>上手提示：</strong>${esc(tipText)}</p>` : ''}
  `;
  document.getElementById('btn-close-recap')?.addEventListener('click', () => {
    state.inlineRecapOpen = false;
    elInlineRecap.classList.add('hidden');
  });
}

/* ============================================================================
 * 数据拉取
 * ============================================================================ */
async function fetchInitialData() {
  try {
    const [coursesRes, metaRes] = await Promise.all([
      fetch('/api/courses').then((r) => r.json()),
      fetch('/api/metadata').then((r) => r.json()).catch(() => null),
    ]);
    state.coursesIndex = Array.isArray(coursesRes?.courses) ? coursesRes.courses : [];
    state.metadata = metaRes;
    populateQuickSelect();
    await loadCourse(state.selectedId, { silent: true });
  } catch (err) {
    elRoot.innerHTML = `
      <div class="card">
        <h2 class="card-title">无法连接本地预览服务</h2>
        <p>请通过 <code>启动预览.cmd</code> 或 <code>node preview/serve.mjs --port 4310</code> 启动后访问。错误信息：${esc(err?.message || err)}</p>
      </div>
    `;
  }
}

function populateQuickSelect() {
  elQuickSelect.innerHTML = state.coursesIndex.map((c) => {
    const title = c.lesson?.title || c.lesson?.name || '待加载';
    const mark = c.loaded ? '●' : '○';
    return `<option value="${esc(c.id)}">${mark} ${esc(c.id)} · ${esc(title)}</option>`;
  }).join('');
  elQuickSelect.value = state.selectedId;
}

async function loadCourse(episodeId, { silent = false } = {}) {
  const id = String(episodeId || 'E01').toUpperCase();
  cleanupEpisodeContext(`load:${id}`);
  state.selectedId = id;
  state.loadingCourse = true;
  syncChromeUi();

  try {
    const res = await fetch(`/api/course/${encodeURIComponent(id)}?view=${encodeURIComponent(state.viewMode)}`);
    const bundle = await res.json();
    state.courseBundle = bundle;
    if (!silent) {
      showToast(`已切换至 ${id}（已彻底清理上一课状态）`, 'info');
    }
  } catch (err) {
    state.courseBundle = null;
    showToast(`加载 ${id} 失败：${err?.message || err}`, 'danger');
  } finally {
    state.loadingCourse = false;
    syncChromeUi();
    renderCurrentTab();
  }
}

function setTab(tabName) {
  if (state.tab === 'opening' && tabName !== 'opening' && state.openingInstance) {
    try {
      state.openingInstance.destroy?.();
    } catch {
      // ignore
    }
    state.openingInstance = null;
  }
  if (state.tab === 'widget' && tabName !== 'widget' && state.widgetInstance) {
    try {
      state.widgetInstance.destroy?.();
    } catch {
      // ignore
    }
    state.widgetInstance = null;
  }
  state.tab = tabName;
  syncChromeUi();
  renderCurrentTab();
}

/* ============================================================================
 * 7 大视图渲染
 * ============================================================================ */
function renderCurrentTab() {
  switch (state.tab) {
    case 'overview':
      renderOverview();
      break;
    case 'opening':
      renderOpening();
      break;
    case 'story':
      renderStoryDesk();
      break;
    case 'widget':
      renderWidgetLab();
      break;
    case 'materials':
      renderMaterials();
      break;
    case 'gallery':
      renderArtGallery();
      break;
    case 'readiness':
      renderReadiness();
      break;
    default:
      renderOverview();
  }
}

/* ---------- ① 24 课总览 ---------- */
function renderOverview() {
  const loadedCount = state.coursesIndex.filter((c) => c.loaded).length;
  const stages = [...new Set(state.coursesIndex.map((c) => c.lesson?.stage || c.lesson?.stageId).filter(Boolean))];
  const rooms = [...new Set(state.coursesIndex.map((c) => c.lesson?.room || c.lesson?.venue).filter(Boolean))];

  const filtered = state.coursesIndex.filter((c) => {
    const stage = c.lesson?.stage || c.lesson?.stageId || '';
    const room = c.lesson?.room || c.lesson?.venue || '';
    const text = `${c.id} ${c.lesson?.title || ''} ${c.lesson?.storyTitle || ''} ${stage} ${room}`.toLowerCase();
    if (state.filterStage !== 'all' && stage !== state.filterStage) return false;
    if (state.filterRoom !== 'all' && room !== state.filterRoom) return false;
    if (state.filterQuery && !text.includes(state.filterQuery.toLowerCase())) return false;
    return true;
  });

  elRoot.innerHTML = `
    <section class="card">
      <div class="card-header">
        <div>
          <h1 class="card-title">全学期 24 课总导航 · 星火数科「湘农鲜达」</h1>
          <div style="color:var(--text-muted);margin-top:4px;">点击任意课次即可直接进入课堂（支持任意跳课、内置 30 秒前情速览、零跨课状态污染）</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <span class="badge badge-blue">24 课 / 48 学时</span>
          <span class="badge badge-green">已就绪课次：${loadedCount} / 24</span>
          <span class="badge badge-teal">离线候选平台 v${esc(PLATFORM_VERSION)}</span>
        </div>
      </div>

      <div class="filter-bar">
        <select id="ov-filter-stage" aria-label="按阶段筛选">
          <option value="all">全部阶段</option>
          ${stages.map((s) => `<option value="${esc(s)}" ${state.filterStage === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}
        </select>
        <select id="ov-filter-room" aria-label="按场地筛选">
          <option value="all">全部场地</option>
          ${rooms.map((r) => `<option value="${esc(r)}" ${state.filterRoom === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}
        </select>
        <input id="ov-filter-query" type="search" placeholder="搜索课次（如 E17、E24、索引、备份、1NF）…" value="${esc(state.filterQuery)}" />
        <button id="ov-filter-reset" type="button" class="btn btn-sm">清空筛选</button>
      </div>

      <div class="course-grid">
        ${filtered.map((c) => {
          const title = c.lesson?.title || c.lesson?.name || `${c.id} 课程包待落盘`;
          const story = c.lesson?.storyTitle || c.lesson?.episodeTitle || c.lesson?.subtitle || '点击查看本课详情';
          const room = c.lesson?.room || c.lesson?.venue || '待定场地';
          const isSelected = c.id === state.selectedId;
          return `
            <article class="course-card ${isSelected ? 'selected' : ''}" data-open-course="${esc(c.id)}" tabindex="0" role="button">
              <div class="course-card-head">
                <span class="badge badge-blue">${esc(c.id)}</span>
                <span class="badge ${c.loaded ? 'badge-green' : 'badge-warn'}">${c.loaded ? '已加载' : '待落盘'}</span>
              </div>
              <div class="course-card-title">${esc(title)}</div>
              <div class="course-card-sub">${esc(story)}</div>
              <div class="course-card-meta">
                <span class="badge badge-gray">${esc(room)}</span>
                ${c.hasStudentHandbook ? '<span class="badge badge-teal">学生安全手册</span>' : ''}
                ${c.labFileCount > 0 ? `<span class="badge badge-purple">实验脚本 ${c.labFileCount}</span>` : ''}
              </div>
              <div style="display:flex;gap:8px;margin-top:4px;">
                <button type="button" class="btn btn-sm btn-primary" data-enter-opening="${esc(c.id)}">进入开场</button>
                <button type="button" class="btn btn-sm" data-enter-widget="${esc(c.id)}">直达互动</button>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    </section>
  `;

  document.getElementById('ov-filter-stage')?.addEventListener('change', (e) => {
    state.filterStage = e.target.value;
    renderOverview();
  });
  document.getElementById('ov-filter-room')?.addEventListener('change', (e) => {
    state.filterRoom = e.target.value;
    renderOverview();
  });
  document.getElementById('ov-filter-query')?.addEventListener('input', (e) => {
    state.filterQuery = e.target.value;
    renderOverview();
  });
  document.getElementById('ov-filter-reset')?.addEventListener('click', () => {
    state.filterStage = 'all';
    state.filterRoom = 'all';
    state.filterQuery = '';
    renderOverview();
  });

  elRoot.querySelectorAll('[data-enter-opening]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await loadCourse(btn.dataset.enterOpening);
      setTab('opening');
    });
  });
  elRoot.querySelectorAll('[data-enter-widget]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await loadCourse(btn.dataset.enterWidget);
      setTab('widget');
    });
  });
  elRoot.querySelectorAll('[data-open-course]').forEach((card) => {
    card.addEventListener('click', async () => {
      await loadCourse(card.dataset.openCourse);
      setTab('opening');
    });
  });
}

/* ---------- ② 两页电影感动态开场 ---------- */
function renderOpening() {
  const meta = getCurrentCourseSummary();
  const tc = host.teacherControl.getState();
  const api = window.AG10Openings || state.openingsPlugin;
  const hasNativePlayer = Boolean(api && typeof api.mount === 'function');

  elRoot.innerHTML = `
    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">${esc(state.selectedId)} · 两页电影感动态开场</h2>
          <div style="color:var(--text-muted);">${esc(meta.title)} ${meta.storyTitle ? `｜${esc(meta.storyTitle)}` : ''}</div>
        </div>
        ${hasNativePlayer
          ? '<span class="badge badge-teal">使用下方播放器统一控制（支持 F7 安静 / F8 暂停）</span>'
          : `<div style="display:flex;gap:8px;flex-wrap:wrap;">
               <button type="button" class="btn btn-sm btn-primary" id="op-btn-skip">跳过进入剧情 →</button>
             </div>`}
      </div>

      ${state.selectedId === 'E24' ? `
        <div style="background:#fef3c7;border:1px solid #f59e0b;border-radius:8px;padding:10px 14px;margin-bottom:12px;color:#92400e;">
          <strong>E24 角色在岗约束已生效：</strong>《陆工休假的一天》开场与办公室场景严禁出现陆工本人、头像、立绘或对白，仅以空工位、交接便签与保温杯叙事（陆工仅在结尾电话出现）。
        </div>
      ` : ''}

      <div id="opening-stage-mount" class="opening-stage-host"></div>
    </section>
  `;

  const mountEl = document.getElementById('opening-stage-mount');

  if (hasNativePlayer) {
    try {
      const mountResult = api.mount(mountEl, state.selectedId, {
        data: state.metadata?.openingsData || undefined,
        dataUrl: '/data/openings/openings-data.json',
        quiet: tc.quietMode,
        autoPlay: !tc.paused,
        bindKeyboard: false,
        showControls: true,
        hero: state.hero,
        onComplete: () => showToast(`${state.selectedId} 开场播放完成，可点击“下一步”进入剧情。`, 'success'),
        onSkip: () => setTab('story'),
      });
      state.openingInstance = api;
      host.animation.attachOpeningPlayer(api);
      Promise.resolve(mountResult).then(() => {
        const curTc = host.teacherControl.getState();
        if (curTc.quietMode && typeof api.setQuiet === 'function') api.setQuiet(true);
        if (curTc.paused && typeof api.pause === 'function') api.pause();
      }).catch((err) => {
        renderFallbackOpening(mountEl, `AG10Openings 异步挂载异常（已降级展示）：${err?.message || err}`);
      });
    } catch (err) {
      renderFallbackOpening(mountEl, `AG10Openings 挂载异常（已降级展示）：${err?.message || err}`);
    }
  } else {
    renderFallbackOpening(mountEl, '等待 openings-24 组落盘 preview/openings.js，当前显示基于课程数据的离线双页预览。');
    document.getElementById('op-btn-skip')?.addEventListener('click', () => setTab('story'));
  }
}

function renderFallbackOpening(container, note) {
  const lesson = state.courseBundle?.data?.lesson || {};
  const story = state.courseBundle?.data?.story || {};
  const objRaw = state.courseBundle?.data?.objectives;
  const objectives = Array.isArray(objRaw?.objectives)
    ? objRaw.objectives
    : (Array.isArray(objRaw?.items) ? objRaw.items : (Array.isArray(objRaw) ? objRaw : []));

  container.innerHTML = `
    <div style="padding:26px;display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:18px;">
      <div style="background:rgba(30,41,59,0.92);border:1px solid #334155;border-radius:12px;padding:20px;">
        <span class="badge badge-blue">第 1 页 · 情境与悬念开场</span>
        <h3 style="margin:12px 0 8px;color:#f8fafc;">${esc(lesson.title || state.selectedId)}</h3>
        <p style="color:#cbd5e1;margin:0 0 12px;">${esc(story.premise || story.openingHook || lesson.storyTitle || '湘农鲜达研发部新工单已抵达，请进入办公台查看业务现场。')}</p>
        <div style="color:#94a3b8;font-size:13.5px;">${esc(note)}</div>
      </div>
      <div style="background:rgba(15,23,42,0.95);border:1px solid #334155;border-radius:12px;padding:20px;">
        <span class="badge badge-teal">第 2 页 · 任务与三条学习目标</span>
        <ul style="margin:12px 0 0;padding-left:20px;color:#e2e8f0;">
          ${objectives.length > 0
            ? objectives.slice(0, 3).map((o) => `<li style="margin-bottom:8px;">${esc(typeof o === 'string' ? o : (o.text || o.title || o.description || JSON.stringify(o)))}</li>`).join('')
            : '<li>理解本课核心业务冲突与数据库建模/操作原理</li><li>在沙盒中对比正确方案与错误反例的真实差异</li><li>产出可复核的本课实验证据与交付结论</li>'}
        </ul>
      </div>
    </div>
  `;
}

/* ---------- ③ 剧情、角色对话与企业办公台 ---------- */
function renderStoryDesk() {
  const bundle = state.courseBundle;
  const story = bundle?.data?.story || {};
  const dialogue = bundle?.data?.dialogue || {};
  const mail = bundle?.data?.mail || {};
  const im = bundle?.data?.im || {};

  const acts = Array.isArray(story.acts) ? story.acts : (Array.isArray(story.scenes) ? story.scenes : []);
  const lines = Array.isArray(dialogue.lines)
    ? dialogue.lines
    : (Array.isArray(dialogue.dialogues) ? dialogue.dialogues : (Array.isArray(dialogue) ? dialogue : []));
  const mails = Array.isArray(mail.messages) ? mail.messages : (Array.isArray(mail.mails) ? mail.mails : (Array.isArray(mail) ? mail : []));
  const imList = Array.isArray(im.messages) ? im.messages : (Array.isArray(im.channels) ? im.channels : (Array.isArray(im) ? im : []));

  const luPresent = host.roles.isRolePresentInOffice(state.selectedId, 'lu');
  const heroLabel = state.hero === 'chen' ? '陈一航（A座视角）' : '唐悦（B座视角）';

  elRoot.innerHTML = `
    <div class="story-shell">
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${esc(state.selectedId)} · 剧情与角色对话</h2>
            <div style="color:var(--text-muted);">当前视角：<strong>${esc(heroLabel)}</strong>｜离线字幕模式已就绪</div>
          </div>
          <span class="badge ${luPresent ? 'badge-teal' : 'badge-warn'}">${luPresent ? '全员在岗' : 'E24 陆工休假（仅结尾电话）'}</span>
        </div>

        ${acts.length > 0 ? `
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px;">
            ${acts.map((act, idx) => `
              <button type="button" class="btn btn-sm ${idx === state.activeActIdx ? 'btn-primary' : ''}" data-act-idx="${idx}">
                ${esc(act.title || act.name || `第 ${idx + 1} 幕`)}
              </button>
            `).join('')}
          </div>
          <div style="background:var(--surface-tint);border:1px solid var(--border);border-radius:8px;padding:12px 14px;margin-bottom:14px;">
            <strong>${esc(acts[state.activeActIdx]?.title || `第 ${state.activeActIdx + 1} 幕`)}</strong>
            <p style="margin:6px 0 0;color:var(--text-muted);">${esc(acts[state.activeActIdx]?.summary || acts[state.activeActIdx]?.description || acts[state.activeActIdx]?.objective || '')}</p>
          </div>
        ` : ''}

        <div id="dialogue-list">
          ${lines.length > 0 ? lines.slice(0, 18).map((line) => {
            const speaker = line.speakerName || line.speaker || line.role || '同事';
            const text = (line.heroVariant && line.heroVariant[state.hero]) || line.text || line.content || line.line || '';
            const emotion = line.emotion || line.tone || '';
            return `
              <div class="dialogue-bubble">
                <div class="dialogue-speaker">
                  <span>${esc(speaker)}</span>
                  ${emotion ? `<span class="badge badge-gray">${esc(emotion)}</span>` : ''}
                  <span class="badge badge-teal">字幕降级可用</span>
                </div>
                <div>${esc(text)}</div>
              </div>
            `;
          }).join('') : '<p style="color:var(--text-muted);">本课暂无独立 dialogue.json 对白，可点击“下一步”直接进入专属互动实验或查看材料。</p>'}
        </div>
      </section>

      <aside class="card">
        <div class="card-header">
          <h2 class="card-title">星火办公台 · 邮箱 &amp; 企业 IM</h2>
          <div style="display:flex;gap:6px;">
            <button type="button" class="btn btn-sm ${state.activeCommTab === 'mail' ? 'btn-primary' : ''}" id="comm-tab-mail">📧 邮箱 (${mails.length})</button>
            <button type="button" class="btn btn-sm ${state.activeCommTab === 'im' ? 'btn-primary' : ''}" id="comm-tab-im">💬 IM (${imList.length})</button>
          </div>
        </div>

        ${state.activeCommTab === 'mail' ? (
          mails.length > 0 ? mails.map((m) => `
            <div class="comm-item">
              <div style="font-weight:700;margin-bottom:4px;">${esc(m.subject || m.title || '工作邮件')}</div>
              <div style="color:var(--text-subtle);font-size:13.5px;margin-bottom:6px;">发件人：${esc(m.from || m.sender || '星火业务部')}</div>
              <div style="white-space:pre-wrap;">${esc(m.body || m.content || m.summary || '')}</div>
            </div>
          `).join('') : '<p style="color:var(--text-muted);">本课无邮件通知。</p>'
        ) : (
          imList.length > 0 ? imList.map((msg) => `
            <div class="comm-item">
              <div style="font-weight:700;margin-bottom:4px;">${esc(msg.sender || msg.speaker || msg.channelName || '项目群')}</div>
              <div style="white-space:pre-wrap;">${esc(msg.text || msg.content || msg.summary || (Array.isArray(msg.messages) ? msg.messages.map((x) => `${x.sender || ''}: ${x.text || ''}`).join('\n') : ''))}</div>
            </div>
          `).join('') : '<p style="color:var(--text-muted);">本课无企业 IM 记录。</p>'
        )}
      </aside>
    </div>
  `;

  elRoot.querySelectorAll('[data-act-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeActIdx = Number(btn.dataset.actIdx) || 0;
      renderStoryDesk();
    });
  });
  document.getElementById('comm-tab-mail')?.addEventListener('click', () => {
    state.activeCommTab = 'mail';
    renderStoryDesk();
  });
  document.getElementById('comm-tab-im')?.addEventListener('click', () => {
    state.activeCommTab = 'im';
    renderStoryDesk();
  });
}

/* ---------- ④ 课内专属互动实验 ---------- */
function renderWidgetLab() {
  const interactions = state.courseBundle?.data?.interactions || {};
  const api = window.AG10Widgets || state.widgetsPlugin;
  const widgetMeta = api && typeof api.getWidgetMeta === 'function' ? api.getWidgetMeta(state.selectedId) : null;
  const resolvedType = api && typeof api.resolveWidgetType === 'function'
    ? api.resolveWidgetType(state.selectedId, interactions)
    : (interactions.widgetType || interactions.type || 'auto');
  const executionMode = widgetMeta?.runtimeMode || interactions.executionModeLabel || interactions.executionMode || interactions.verificationLabel || '待组件自声明运行方式';

  elRoot.innerHTML = `
    <section class="card">
      <div class="widget-host-banner">
        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;">
          <h2 class="card-title" style="margin:0;">${esc(state.selectedId)} · 课内专属互动实验台</h2>
          <span class="badge badge-purple" id="widget-exec-badge">${esc(executionMode)}</span>
          <span class="badge badge-gray">组件：${esc(resolvedType)}</span>
        </div>
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn btn-sm" id="btn-reset-widget">↺ 重置本课互动</button>
        </div>
      </div>

      <div id="widget-mount-root"></div>
    </section>
  `;

  const mountEl = document.getElementById('widget-mount-root');

  const ctx = {
    episodeId: state.selectedId,
    viewMode: state.viewMode,
    hero: state.hero,
    bundle: state.courseBundle,
    interactions,
    interactionsData: interactions,
    lesson: state.courseBundle?.data?.lesson || {},
    onEvidence: (ev) => {
      state.lastEvidence = ev;
      showToast(`${state.selectedId} 互动证据已更新`, 'success');
    },
  };

  if (api) {
    try {
      if (typeof api.mountWidget === 'function') {
        state.widgetInstance = api.mountWidget(mountEl, resolvedType, ctx);
      } else if (typeof api.mount === 'function') {
        state.widgetInstance = api.mount(mountEl, state.selectedId, ctx);
      } else {
        renderFallbackWidget(mountEl, 'AG10Widgets 已加载但未导出 mountWidget/mount，显示课程互动说明。', interactions);
      }
    } catch (err) {
      renderFallbackWidget(mountEl, `互动组件挂载异常：${err?.message || err}`, interactions);
    }
  } else {
    renderFallbackWidget(mountEl, '等待 widgets-engine 组落盘 preview/widgets.js，当前展示本课互动数据摘要。', interactions);
  }

  document.getElementById('btn-reset-widget')?.addEventListener('click', () => {
    if (state.widgetInstance?.reset) {
      try {
        state.widgetInstance.reset();
        showToast(`${state.selectedId} 互动状态已重置`, 'info');
        return;
      } catch { /* fallback to full remount */ }
    }
    if (state.widgetInstance?.destroy) {
      try { state.widgetInstance.destroy(); } catch { /* ignore */ }
    }
    state.widgetInstance = null;
    renderWidgetLab();
    showToast(`${state.selectedId} 互动状态已重置`, 'info');
  });
}

function renderFallbackWidget(container, note, interactions) {
  container.innerHTML = `
    <div style="padding:16px;background:var(--surface-alt);border:1px solid var(--border);border-radius:10px;">
      <p style="margin:0 0 10px;color:var(--warn);"><strong>${esc(note)}</strong></p>
      <p style="margin:0 0 8px;"><strong>互动标题：</strong>${esc(interactions.title || interactions.name || state.selectedId)}</p>
      <p style="margin:0;"><strong>互动说明：</strong>${esc(interactions.description || interactions.summary || '本课互动配置已就绪，待 widgets.js 接入后激活实时交互。')}</p>
    </div>
  `;
}

/* ---------- ⑤ 学生材料、实验脚本与教师走课指南（严格师生隔离） ---------- */
async function renderMaterials() {
  const bundle = state.courseBundle;
  const docs = Object.values(bundle?.docs || {});
  const labFiles = bundle?.subdirs?.lab || [];
  const allFiles = [
    ...docs.map((d) => ({ name: `${d.label || d.filename} (${d.filename})`, path: d.path, isTeacherOnly: d.isTeacherOnly, inlineContent: d.content })),
    ...labFiles.map((f) => ({ name: f.name, path: f.path, isTeacherOnly: f.isTeacherOnly, inlineContent: null })),
  ];

  if (!state.activeFilePath && allFiles.length > 0) {
    state.activeFilePath = allFiles[0].path;
    if (allFiles[0].inlineContent !== null) {
      state.activeFileContent = allFiles[0].inlineContent;
    } else {
      await fetchFilePreview(allFiles[0].path);
      return;
    }
  }

  const activeFile = allFiles.find((f) => f.path === state.activeFilePath) || null;
  const isCode = activeFile && /\.(sql|json|csv|mjs|js)$/i.test(activeFile.path);

  elRoot.innerHTML = `
    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">${esc(state.selectedId)} · ${state.viewMode === 'student' ? '学生安全材料与实验脚本' : '全套材料与教师走课指南'}</h2>
          <div style="color:var(--text-muted);">
            ${state.viewMode === 'student'
              ? '当前为学生视图：已严格剥离教师指南、参考答案与教师专用脚本；所有 SQL 均须先确认个人练习库归属。'
              : '当前为教师视图：已解锁 teacher-guide.md 与 90 分钟弹性节奏（绝无硬性每幕倒计时）。'}
          </div>
        </div>
        <span class="badge ${state.viewMode === 'student' ? 'badge-blue' : 'badge-warn'}">
          ${state.viewMode === 'student' ? '学生安全隔离已启用' : '教师全量视图'}
        </span>
      </div>

      <div class="grid-2" style="grid-template-columns:minmax(240px,0.9fr) minmax(0,2.1fr);">
        <div class="file-list">
          ${allFiles.length > 0 ? allFiles.map((f) => `
            <button type="button" class="file-row ${f.path === state.activeFilePath ? 'active' : ''}" data-file-path="${esc(f.path)}">
              <span style="overflow:hidden;text-overflow:ellipsis;">${esc(f.name)}</span>
              ${f.isTeacherOnly ? '<span class="badge badge-warn">仅教师</span>' : '<span class="badge badge-teal">学生安全</span>'}
            </button>
          `).join('') : '<p style="color:var(--text-muted);">本课暂无可预览材料文件。</p>'}
        </div>

        <div>
          ${activeFile ? `
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:8px;flex-wrap:wrap;">
              <strong>${esc(activeFile.path)}</strong>
              <span class="badge badge-gray">${isCode ? '脚本/数据只读预览（不直连真实 SQL Server）' : '文档预览'}</span>
            </div>
            ${state.activeFileLoading
              ? '<div class="md-preview">正在加载文件内容……</div>'
              : (isCode
                ? `<pre class="code-block">${esc(state.activeFileContent || '')}</pre>`
                : `<div class="md-preview">${esc(state.activeFileContent || '')}</div>`)}
          ` : '<div class="md-preview">请从左侧选择一份手册或实验脚本进行只读预览。</div>'}
        </div>
      </div>
    </section>
  `;

  elRoot.querySelectorAll('[data-file-path]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const targetPath = btn.dataset.filePath;
      const found = allFiles.find((f) => f.path === targetPath);
      state.activeFilePath = targetPath;
      if (found?.inlineContent !== null && found?.inlineContent !== undefined) {
        state.activeFileContent = found.inlineContent;
        renderMaterials();
      } else {
        await fetchFilePreview(targetPath);
      }
    });
  });
}

async function fetchFilePreview(relPath) {
  state.activeFileLoading = true;
  renderMaterials();
  try {
    const res = await fetch(`/api/file?path=${encodeURIComponent(relPath)}&view=${encodeURIComponent(state.viewMode)}`);
    const json = await res.json();
    state.activeFileContent = json.ok ? json.content : `无法预览：${json.error || '受限文件'}`;
  } catch (err) {
    state.activeFileContent = `读取失败：${err?.message || err}`;
  } finally {
    state.activeFileLoading = false;
    renderMaterials();
  }
}

/* ---------- ⑥ 美术与动画资产画廊 ---------- */
function renderArtGallery() {
  const registry = state.metadata?.artRegistry;
  const generatedFiles = state.metadata?.manifests?.artGenerated || [];
  const animationFiles = state.metadata?.manifests?.animationFiles || [];
  const hasAnimGallery = animationFiles.some((f) => f.path === 'animation/index.html');

  let items = [];
  if (registry) {
    const rawList = Array.isArray(registry) ? registry : (registry.assets || registry.items || []);
    items = rawList.map((a) => ({
      id: a.id || a.assetId || a.name,
      episode: a.episode || a.episodeId || '通用',
      title: a.scene ? `${a.id} · ${a.scene}` : (a.title || a.name || a.id),
      status: a.status || a.generationStatus || '已登记',
      usage: a.usage || a.category || a.type || '原画资产',
      source: a.source || '',
      previewUrl: a.previewPath || a.path ? `/data/${String(a.previewPath || a.path).replace(/^\/+/, '')}` : null,
    }));
  }

  // 若注册表尚未落盘或为空，直接诚实展示 art/generated/ 下已实盘落地的原画
  if (items.length === 0 && generatedFiles.length > 0) {
    items = generatedFiles
      .filter((f) => /\.(png|jpg|jpeg|webp)$/i.test(f.name))
      .map((f) => ({
        id: f.name,
        episode: (f.name.match(/e(\d{2})/i)?.[0] || '全学期').toUpperCase(),
        title: f.name,
        status: '已落盘原画（等待 ASSET_REGISTRY.json 登记）',
        usage: '16:9 现代都市国漫原画',
        previewUrl: `/data/${f.path}`,
      }));
  }

  const filtered = state.galleryEpisodeFilter === 'all'
    ? items
    : items.filter((i) => String(i.episode).toUpperCase().includes(state.galleryEpisodeFilter));

  elRoot.innerHTML = `
    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">美术原画与 24 课动画资产画廊</h2>
          <div style="color:var(--text-muted);">读取 <code>art/ASSET_REGISTRY.json</code> 与 <code>art/generated/</code> 真实磁盘资产（绝不虚构未生成图）</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${hasAnimGallery ? '<a class="btn btn-sm btn-teal" href="/data/animation/index.html" target="_blank" rel="noopener">🎬 打开 24 课动态动画画廊</a>' : ''}
          <select id="gallery-ep-filter" aria-label="按课次筛选资产">
            <option value="all">全部资产 (${items.length})</option>
            ${Array.from({ length: 24 }, (_, idx) => `E${String(idx + 1).padStart(2, '0')}`).map((id) => `
              <option value="${id}" ${state.galleryEpisodeFilter === id ? 'selected' : ''}>${id}</option>
            `).join('')}
          </select>
        </div>
      </div>

      ${filtered.length > 0 ? `
        <div class="gallery-grid">
          ${filtered.map((item) => `
            <article class="art-card">
              ${item.previewUrl && /\.(png|jpg|jpeg|webp|svg)$/i.test(item.previewUrl)
                ? `<img class="art-thumb" src="${esc(item.previewUrl)}" alt="${esc(item.title)}" loading="lazy" data-zoom-img="${esc(item.previewUrl)}" data-zoom-title="${esc(item.title)}" style="cursor:zoom-in;" />`
                : `<div class="art-thumb" style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;color:#e2e8f0;padding:14px;text-align:center;">
                    <span>${esc(item.usage)}</span>
                    ${item.previewUrl && /\.html$/i.test(item.previewUrl) ? `<a class="btn btn-sm btn-primary" href="${esc(item.previewUrl)}" target="_blank" rel="noopener">▶ 打开独立动画场景</a>` : ''}
                  </div>`}
              <div class="art-body">
                <div style="display:flex;justify-content:space-between;gap:6px;align-items:center;">
                  <span class="badge badge-blue">${esc(item.episode)}</span>
                  <span class="badge badge-teal">${esc(item.status)}</span>
                </div>
                <strong>${esc(item.title)}</strong>
                <span style="color:var(--text-muted);font-size:13.5px;">${esc(item.usage)}</span>
              </div>
            </article>
          `).join('')}
        </div>
      ` : '<p style="color:var(--text-muted);">当前筛选条件下暂无已登记的美术原画资产。</p>'}
    </section>
  `;

  document.getElementById('gallery-ep-filter')?.addEventListener('change', (e) => {
    state.galleryEpisodeFilter = e.target.value;
    renderArtGallery();
  });

  elRoot.querySelectorAll('[data-zoom-img]').forEach((img) => {
    img.addEventListener('click', () => {
      openImageModal(img.dataset.zoomImg, img.dataset.zoomTitle);
    });
  });
}

function openImageModal(src, title) {
  elModalRoot.innerHTML = `
    <div class="modal-backdrop" id="img-modal-bg">
      <div class="modal-panel">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <strong>${esc(title)}</strong>
          <button type="button" class="btn btn-sm" id="img-modal-close">关闭</button>
        </div>
        <img src="${esc(src)}" alt="${esc(title)}" style="width:100%;height:auto;border-radius:8px;display:block;" />
      </div>
    </div>
  `;
  const close = () => { elModalRoot.innerHTML = ''; };
  document.getElementById('img-modal-close')?.addEventListener('click', close);
  document.getElementById('img-modal-bg')?.addEventListener('click', (e) => {
    if (e.target.id === 'img-modal-bg') close();
  });
}

/* ---------- ⑦ 全学期真实实现程度清单（严禁笼统 100%） ---------- */
function renderReadiness() {
  const loadedCount = state.coursesIndex.filter((c) => c.loaded).length;
  const studentHbCount = state.coursesIndex.filter((c) => c.hasStudentHandbook).length;
  const teacherGuideCount = state.coursesIndex.filter((c) => c.hasTeacherGuide).length;
  const artGenCount = (state.metadata?.manifests?.artGenerated || []).filter((f) => /\.(png|jpg|jpeg|webp)$/i.test(f.name)).length;
  const audioStatus = state.metadata?.audioStatus;

  elRoot.innerHTML = `
    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">全学期真实实现程度清单（诚实分层声明）</h2>
          <div style="color:var(--text-muted);">严格区分：离线已实现 / 独立演示待合入 / 待配额生成 / 待真实环境实测，严禁笼统宣称 100% 完成</div>
        </div>
        <span class="badge badge-blue">AG10 候选版 v${esc(PLATFORM_VERSION)}</span>
      </div>

      <div class="grid-4" style="margin-bottom:16px;">
        <div class="card" style="margin:0;background:var(--surface-alt);">
          <div style="color:var(--text-muted);font-size:13.5px;">课程数据包实盘加载</div>
          <div style="font-size:1.5em;font-weight:800;color:var(--primary);">${loadedCount} / 24 课</div>
        </div>
        <div class="card" style="margin:0;background:var(--surface-alt);">
          <div style="color:var(--text-muted);font-size:13.5px;">独立学生安全手册</div>
          <div style="font-size:1.5em;font-weight:800;color:var(--teal);">${studentHbCount} / 24 课</div>
        </div>
        <div class="card" style="margin:0;background:var(--surface-alt);">
          <div style="color:var(--text-muted);font-size:13.5px;">教师 90 分钟走课指南</div>
          <div style="font-size:1.5em;font-weight:800;color:var(--purple);">${teacherGuideCount} / 24 课</div>
        </div>
        <div class="card" style="margin:0;background:var(--surface-alt);">
          <div style="color:var(--text-muted);font-size:13.5px;">16:9 原画落盘数量</div>
          <div style="font-size:1.5em;font-weight:800;color:var(--success);">${artGenCount} 张</div>
        </div>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>平台维度 / 模块</th>
              <th>真实状态</th>
              <th>诚实边界与说明</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>统一平台内核与课程加载器</strong>（<code>platform/</code>）</td>
              <td><span class="badge badge-green">已实现（契约测试通过）</span></td>
              <td>不硬编码数据库知识，预置 ${DEFAULT_SOFTWARE_SLOTS.length} 个专业软件扩展槽（SSMS/Python/Java/Net/OS），强制 F7/F8 分离与零硬性倒计时。</td>
            </tr>
            <tr>
              <td><strong>AG06 虚拟桌面与网页 SSMS</strong>（<code>public/e24/</code>）</td>
              <td><span class="badge badge-warn">独立交付，尚未正式合入</span></td>
              <td>保留原目录只读参考；接口映射已在 <code>AG06_AG07_AG08_INTEGRATION_GUIDE.md</code> 定义。</td>
            </tr>
            <tr>
              <td><strong>AG07 动态办公室</strong>（<code>LivingOfficeCanvas</code>）</td>
              <td><span class="badge badge-warn">独立演示，尚未正式合入</span></td>
              <td>保留 <code>work/antigravity/ag07-living-office/</code> 独立可运行产物，待后续主干整合。</td>
            </tr>
            <tr>
              <td><strong>AG08 过肩推镜转场</strong>（<code>CinematicTransitionStage</code>）</td>
              <td><span class="badge badge-warn">独立演示，尚未正式合入</span></td>
              <td>保留 <code>work/antigravity/ag08-transition/</code> 独立可运行产物，通过 <code>#desktop</code> 插槽对接。</td>
            </tr>
            <tr>
              <td><strong>阿里云百炼语音合成</strong>（<code>audio/</code>）</td>
              <td><span class="badge badge-purple">离线字幕降级（部分待生成）</span></td>
              <td>${audioStatus ? '已读取 AUDIO_GENERATION_STATUS.json；' : ''}复用已有合规 WAV + 断网字幕降级；其余台词待教师授权百炼配额后合成，严禁本地语音推理。</td>
            </tr>
            <tr>
              <td><strong>真实 SQL Server 与真实机房验证</strong></td>
              <td><span class="badge badge-danger">未实测（安全红线禁止直连）</span></td>
              <td>AG10 候选平台严禁连接真实 SQL Server 或触碰保护五库；真实机房试讲与实机 SQL Server 留待课前受控实测。</td>
            </tr>
            <tr>
              <td><strong>学校服务器与多班级内网部署</strong></td>
              <td><span class="badge badge-gray">仅架构预留，未开发公网版</span></td>
              <td>已在 <code>schema:5</code> 预留 <code>term/classId/workspaceId</code> 空槽，严禁存储真实学生身份或成绩。</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  `;
}

/* ============================================================================
 * 控件事件绑定 & F7 / F8 全局快捷键
 * ============================================================================ */
function bindGlobalControls() {
  document.getElementById('btn-view-student').addEventListener('click', () => {
    if (state.viewMode === 'student') return;
    state.viewMode = 'student';
    state.cheatsheetOpen = false;
    host.teacherControl.setViewMode('student');
    loadCourse(state.selectedId, { silent: true });
    showToast('已切换至学生视图（教师指南与专用脚本已严格隐藏）', 'info');
  });

  document.getElementById('btn-view-teacher').addEventListener('click', () => {
    if (state.viewMode === 'teacher') return;
    state.viewMode = 'teacher';
    host.teacherControl.setViewMode('teacher');
    loadCourse(state.selectedId, { silent: true });
    showToast('已切换至教师控场视图', 'info');
  });

  document.getElementById('btn-hero-chen').addEventListener('click', () => {
    state.hero = 'chen';
    host.roles.setHero('chen');
    syncChromeUi();
    if (state.tab === 'story' || state.tab === 'opening') renderCurrentTab();
  });

  document.getElementById('btn-hero-tang').addEventListener('click', () => {
    state.hero = 'tang';
    host.roles.setHero('tang');
    syncChromeUi();
    if (state.tab === 'story' || state.tab === 'opening') renderCurrentTab();
  });

  document.getElementById('btn-quiet').addEventListener('click', () => toggleQuietMode());
  document.getElementById('btn-pause').addEventListener('click', () => togglePauseMode());
  document.getElementById('btn-resume-pause').addEventListener('click', () => {
    if (host.teacherControl.getState().paused) togglePauseMode();
  });

  document.getElementById('btn-font-scale').addEventListener('click', () => {
    state.fontScaleIdx = (state.fontScaleIdx + 1) % FONT_SCALES.length;
    host.teacherControl.setFontScale(FONT_SCALES[state.fontScaleIdx].id);
    syncChromeUi();
  });

  document.getElementById('btn-reset-lesson').addEventListener('click', () => {
    loadCourse(state.selectedId, { silent: true });
    showToast(`已重置 ${state.selectedId} 全部课内状态与定时器`, 'warn');
  });

  document.getElementById('btn-teacher-cheatsheet').addEventListener('click', () => {
    state.cheatsheetOpen = !state.cheatsheetOpen;
    syncChromeUi();
  });

  document.querySelectorAll('#main-tabs .tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => setTab(btn.dataset.tab));
  });

  elQuickSelect.addEventListener('change', (e) => {
    loadCourse(e.target.value);
  });

  document.getElementById('btn-refresh-courses').addEventListener('click', async () => {
    await fetchInitialData();
    showToast('已重新扫描磁盘 24 课数据与元数据', 'success');
  });

  document.getElementById('btn-toggle-recap').addEventListener('click', () => {
    state.inlineRecapOpen = !state.inlineRecapOpen;
    renderInlineRecap();
  });

  document.getElementById('btn-next-step').addEventListener('click', (e) => {
    const nextTab = e.currentTarget.dataset.nextTab || 'overview';
    setTab(nextTab);
  });

  // 全局 F7（安静模式）与 F8（完全暂停）快捷键
  window.addEventListener('keydown', (e) => {
    if (e.key === 'F7') {
      e.preventDefault();
      toggleQuietMode();
    } else if (e.key === 'F8') {
      e.preventDefault();
      togglePauseMode();
    }
  });
}

function toggleQuietMode() {
  const next = host.teacherControl.toggleQuiet();
  syncChromeUi();
  showToast(
    next.quietMode
      ? '【F7 安静模式已开启】语音与提示音已静音并切为字幕；课堂与互动操作不受影响。'
      : '【F7 安静模式已关闭】已恢复语音/音效播放状态。',
    next.quietMode ? 'warn' : 'info',
  );
}

function togglePauseMode() {
  const next = host.teacherControl.togglePause();
  syncChromeUi();
  showToast(
    next.paused
      ? '【F8 完全暂停】已冻结动态开场与队列流转（不影响 F7 安静开关）。'
      : '【F8 恢复授课】已恢复播放与交互。',
    next.paused ? 'danger' : 'success',
  );
}

function startTaskbarClock() {
  const elClock = document.getElementById('taskbar-clock');
  const tick = () => {
    const now = new Date();
    elClock.textContent = now.toTimeString().slice(0, 5);
  };
  tick();
  setInterval(tick, 30000);
}

// 暴露只读检查与测试辅助接口给 E2E/模拟学生验收
window.__AG10_PLATFORM__ = {
  version: PLATFORM_VERSION,
  getState: () => ({
    tab: state.tab,
    viewMode: state.viewMode,
    hero: state.hero,
    selectedId: state.selectedId,
    teacherControl: host.teacherControl.getState(),
    loadedCount: state.coursesIndex.filter((c) => c.loaded).length,
    hasOpeningsPlugin: Boolean(window.AG10Openings || state.openingsPlugin),
    hasWidgetsPlugin: Boolean(window.AG10Widgets || state.widgetsPlugin),
  }),
  selectLesson: (id) => loadCourse(id, { silent: true }),
  setTab,
  toggleQuiet: toggleQuietMode,
  togglePause: togglePauseMode,
  registerEpisodeTimer,
};

async function bootstrap() {
  bindGlobalControls();
  startTaskbarClock();
  await loadOptionalPlugins();
  await fetchInitialData();
}

bootstrap();
