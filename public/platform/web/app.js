import {environmentReport,classroomEnvironment} from '/modules/e24-environment.js';
/**
 * AG11 全平台单页应用主壳（零学科硬编码）
 * 串联视图状态机：CourseHall ↔ LaunchScreen ↔ TeachingPrep（覆盖层）↔ SystemSettings（覆盖层）↔ ClassroomShell（含 EscConsole 悬浮层）
 * 统一接入 shortcut-manager（Esc 分层 / Alt+M / F7 安静 / F8 完全暂停）、storage（正式存档 vs 预演存档严格隔离）、
 * 鼠标点击高亮、投影字号缩放与低配模式切换。
 */

import { envCenter } from '/core/env-center.js';
import { platformBus } from '/core/platform-bus.js';
import { storage } from '/core/storage.js';
import { SaveManager } from '/core/save-manager.js';
import { createShortcutManager } from '/core/shortcut-manager.js';
import { pluginRegistry } from '/core/plugin-registry.js';
import { dbPluginDefinition } from '/adapters/db-env-adapter.js';
import { pythonPluginDefinition } from '/adapters/python-sample-adapter.js';
import { DUMMY_EXT_PLUGIN } from '/plugins/dummy-ext-test/index.js';

import { mountCourseHall } from '/modules/course-hall.js';
import { mountLaunchScreen } from '/modules/launch-screen.js';
import { mountTeachingPrep } from '/modules/teaching-prep.js';
import { mountEscConsole } from '/modules/esc-console.js';
import { mountSystemSettings } from '/modules/system-settings.js';
import { mountClassroomShell } from '/modules/classroom-shell.js';
import { audioFx } from '/modules/audio-fx.js';

// 注册已知课程插件（扩展新课程仅需新增插件注册，无需改公共逻辑）
if (!pluginRegistry.hasPlugin(dbPluginDefinition.id)) {
  pluginRegistry.registerPlugin(dbPluginDefinition);
}
if (!pluginRegistry.hasPlugin(pythonPluginDefinition.id)) {
  pluginRegistry.registerPlugin(pythonPluginDefinition);
}
if (!pluginRegistry.hasPlugin(DUMMY_EXT_PLUGIN.id)) {
  pluginRegistry.registerPlugin(DUMMY_EXT_PLUGIN);
}

const appRoot = document.getElementById('ag11-app');
const viewRoot = document.getElementById('view-root');
const prepOverlay = document.getElementById('overlay-prep');
const consoleOverlay = document.getElementById('overlay-console');
const settingsOverlay = document.getElementById('overlay-settings');
const freezeVeil = document.getElementById('freeze-veil');
const freezePendingNote = document.getElementById('freeze-pending-note');
const quietBadge = document.getElementById('quiet-badge');
const clickRippleLayer = document.getElementById('click-ripple-layer');
const toastHost = document.getElementById('toast-host');

const rawShortcut = createShortcutManager({ bus: platformBus, targetWindow: window, minIntervalMs: 100 });

// 兼容 pushEscLayer(id, fn) 与 pushEscLayer({ id, priority, onDismiss }) 两种签名
const shortcutManager = {
  ...rawShortcut,
  pushEscLayer(layerOrId, maybeFn, priority = 10) {
    if (typeof layerOrId === 'string' && typeof maybeFn === 'function') {
      return rawShortcut.pushEscLayer({ id: layerOrId, priority, onDismiss: maybeFn });
    }
    return rawShortcut.pushEscLayer(layerOrId);
  },
};

const SUBTITLE_SIZE_MAP = {
  sm: '1.05rem',
  md: '1.25rem',
  lg: '1.48rem',
  xl: '1.75rem',
};

const state = {
  view: 'hall', // 'hall' | 'launch' | 'classroom'
  devMode: new URLSearchParams(window.location.search).get('dev') === '1',
  catalog: null,
  course: null,
  episode: null,
  bundle: null,
  envCheckResult: null,
  classroomMode: 'official', // 'official' | 'rehearsal'
  latestSnapshot: null,
  prefs: storage.getPrefs(),
  instances: {
    hall: null,
    launch: null,
    prep: null,
    settings: null,
    console: null,
    classroom: null,
  },
};

function showToast(message, duration = 2600) {
  if (!toastHost || !message) return;
  const item = document.createElement('div');
  item.className = 'ag11-toast-item ag-anim-fade-up';
  item.textContent = String(message);
  toastHost.appendChild(item);
  setTimeout(() => {
    item.style.opacity = '0';
    item.style.transition = 'opacity 200ms ease';
    setTimeout(() => item.remove(), 220);
  }, duration);
}

function playSfx(type) {
  switch (type) {
    case 'hover':
      audioFx.hover();
      break;
    case 'open':
    case 'menu-open':
      audioFx.menuOpen();
      break;
    case 'close':
    case 'menu-close':
      audioFx.menuClose();
      break;
    case 'notice':
      audioFx.notice();
      break;
    case 'click':
    default:
      audioFx.click();
      break;
  }
}

function applyPrefs(prefs) {
  state.prefs = { ...storage.getPrefs(), ...(prefs || {}) };
  const p = state.prefs;
  const root = document.documentElement;
  const scale = Number(p.uiScale || 100) / 100;
  const lowPerf = p.quality === 'low' || p.animations === false;

  root.style.setProperty('--ui-scale', String(scale));
  root.style.setProperty('--subtitle-size', SUBTITLE_SIZE_MAP[p.subtitleSize] || SUBTITLE_SIZE_MAP.md);
  root.style.setProperty('--code-font-size', `${Number(p.codeFontSize || 15)}px`);
  root.style.setProperty('--result-font-size', `${Number(p.resultFontSize || 14)}px`);
  root.classList.toggle('low-perf', lowPerf);
  root.classList.toggle('high-contrast', Boolean(p.projectionHighContrast));

  audioFx.configure({
    quiet: shortcutManager.getState().quietMode,
    masterVolume: Number(p.masterVolume ?? 80) / 100,
    sfxVolume: Number(p.sfxVolume ?? 65) / 100,
    lowPerf,
  });

  state.instances.classroom?.applyPrefs?.({
    voiceVolume: Number(p.voiceVolume ?? 85) / 100,
    masterVolume: Number(p.masterVolume ?? 80) / 100,
    voiceMode: p.subtitlesEnabled === false ? 'sub' : 'cached',
    uiScale: scale,
    lowPerf,
  });
}

function getEnvAdapterForCourse(course) {
  if (!course) return null;
  return (
    pluginRegistry.getEnvAdapter(course.pluginId) ||
    pluginRegistry.getEnvAdapter(course.id) ||
    null
  );
}

async function fetchCatalog({ includeDevSamples = state.devMode } = {}) {
  const url = `/api/platform/courses${includeDevSamples ? '?includeDevSamples=1' : ''}`;
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`课程列表加载失败 (${resp.status})`);
  const data = await resp.json();
  state.catalog = data;
  return data;
}

async function fetchEpisodeBundle(courseId, epId, view = 'teacher') {
  try {
    const resp = await fetch(
      `/api/courses/${encodeURIComponent(courseId)}/episodes/${encodeURIComponent(epId)}/bundle?view=${encodeURIComponent(view)}`
    );
    if (!resp.ok) return null;
    return await resp.json();
  } catch {
    return null;
  }
}

async function runEnvCheck({ courseId, epId, force = false } = {}) {
  const cid = courseId || state.course?.id;
  const eid = epId || state.episode?.id;
  if (!cid || !eid) return null;
  const resp = await fetch(
    `/api/courses/${encodeURIComponent(cid)}/episodes/${encodeURIComponent(eid)}/env-check`
  );
  if (!resp.ok) throw new Error(`环境检测失败 (${resp.status})`);
  let result = await resp.json();
  if(cid==='db-principles' && eid==='E24'){
    result=await environmentReport(result,force);
    if(!result.realConnected && force)state.nextEnvironment='simulation';
  }
  if(state.episode?.id===eid && state.course?.id===cid)state.envCheckResult = result;
  return result;
}

function getStorageSummary() {
  const courses = [
    ...(state.catalog?.courses || []),
    ...(state.catalog?.devSamples || []),
  ];
  let officialCount = 0;
  let rehearsalCount = 0;
  for (const c of courses) {
    const saves = storage.listSavesForCourse(c.id);
    officialCount += Object.keys(saves.official || {}).length;
    rehearsalCount += Object.keys(saves.rehearsal || {}).length;
  }
  return { officialCount, rehearsalCount };
}

function clearAllRehearsalSaves() {
  const courses = [
    ...(state.catalog?.courses || []),
    ...(state.catalog?.devSamples || []),
  ];
  for (const c of courses) {
    const saves = storage.listSavesForCourse(c.id);
    for (const epId of Object.keys(saves.rehearsal || {})) {
      storage.clearRehearsalSave(c.id, epId);
    }
  }
  showToast('已清理全部课堂预演记录（正式课堂存档未受影响）');
}

let viewEpoch = 0;
function destroyMainView() {
  viewEpoch++;
  state.instances.hall?.destroy?.();
  state.instances.hall = null;
  state.instances.launch?.destroy?.();
  state.instances.launch = null;
  state.instances.classroom?.destroy?.();
  runningLab = null;
  state.instances.classroom = null;
  destroyEscConsole();
  viewRoot.innerHTML = '';
  viewRoot.classList.remove('is-classroom');
}

function closeTeachingPrep() {
  if (!state.instances.prep) return;
  state.instances.prep.destroy?.();
  state.instances.prep = null;
  prepOverlay.classList.remove('is-open');
  prepOverlay.setAttribute('aria-hidden', 'true');
  prepOverlay.innerHTML = '';
  shortcutManager.popEscLayer('ag11-teaching-prep');
  state.instances.launch?.refreshStatus?.();
  state.instances.launch?.updateSaveState?.();
}

function openTeachingPrep({ initialTab = 'materials' } = {}) {
  closeTeachingPrep();
  if (!state.course || !state.episode) return;
  prepOverlay.classList.add('is-open');
  prepOverlay.setAttribute('aria-hidden', 'false');
  const courseSettings = storage.getCourseSettings(state.course.id);

  state.instances.prep = mountTeachingPrep(prepOverlay, {
    course: state.course,
    episode: state.episode,
    initialTab,
    envCheckResult: state.envCheckResult,
    hasLocalSql:state.episode.runtimeType==='e24-iframe',
    envMode:state.nextEnvironment || courseSettings.runMode || 'simulation',
    runEnvCheck,
    onSelectEnvMode(modeId) {
      if(state.episode.runtimeType==='e24-iframe'){
        state.nextEnvironment=modeId;
        showToast(modeId==='real'?'开始授课将连接教师机，预演仍用模拟数据库':'开始授课将使用模拟数据库');
        return;
      }
      state.nextEnvironment = modeId;
      storage.setCourseSettings(state.course.id, { runMode: modeId });
      showToast(modeId === 'real' ? '仅可使用已配置的受控数据库，连接失败时请切回教学模拟。' : '已选择教学模拟');
    },
    getRehearsalSave: (cid, eid) => storage.getRehearsalSave(cid, eid),
    clearRehearsalSave: (cid, eid) => storage.clearRehearsalSave(cid, eid),
    shortcutManager,
    playSfx,
    onBack() {
      playSfx('close');
      closeTeachingPrep();
    },
    startRehearsal({ actIndex, stageIndex, fromStart, resume } = {}) {
      const targetStage = Number(actIndex ?? stageIndex ?? 0) + 1;
      const record = resume && storage.getRehearsalSave(state.course.id, state.episode.id);
      closeTeachingPrep();
      enterClassroom({
        mode: 'rehearsal',
        startMode: record ? 'resume' : fromStart ? 'opening' : 'jump',
        initialSnapshot: record?.snapshot || null,
        initialStage: targetStage,
      });
    },
  });

  shortcutManager.pushEscLayer({
    id: 'ag11-teaching-prep',
    priority: 15,
    onDismiss: () => closeTeachingPrep(),
  });
}

function closeSystemSettings() {
  if (!state.instances.settings) return;
  state.instances.settings.destroy?.();
  state.instances.settings = null;
  settingsOverlay.classList.remove('is-open');
  settingsOverlay.setAttribute('aria-hidden', 'true');
  settingsOverlay.innerHTML = '';
  shortcutManager.popEscLayer('ag11-system-settings');
}

function openSystemSettings({ initialGroup = 'general' } = {}) {
  closeSystemSettings();
  settingsOverlay.classList.add('is-open');
  settingsOverlay.setAttribute('aria-hidden', 'false');
  const adapters = pluginRegistry
    .listPlugins()
    .map((p) => p.envAdapter)
    .filter(Boolean);

  state.instances.settings = mountSystemSettings(settingsOverlay, {
    initialGroup,
    getPrefs: () => storage.getPrefs(),
    updatePrefs(patch) {
      const next = storage.setPrefs(patch);
      applyPrefs(next);
      return next;
    },
    resetPrefs() {
      const next = storage.resetPrefs();
      applyPrefs(next);
      return next;
    },
    isQuietMode: () => shortcutManager.getState().quietMode,
    getAiStatus: () => ({
      configured: false,
      mode: 'offline-safe',
      label: '本机离线安全模式（未接入外部在线密钥）',
    }),
    getEnvAdapters: () => adapters,
    envAdapter: getEnvAdapterForCourse(state.course),
    runEnvCheck,
    getStorageSummary,
    clearAllRehearsalSaves,
    playSfx,
    onBack() {
      playSfx('close');
      closeSystemSettings();
    },
  });

  shortcutManager.pushEscLayer({
    id: 'ag11-system-settings',
    priority: 25,
    onDismiss: () => closeSystemSettings(),
  });
}

function destroyEscConsole() {
  if (!state.instances.console) return;
  state.instances.console.destroy?.();
  state.instances.console = null;
  consoleOverlay.classList.remove('is-open');
  consoleOverlay.setAttribute('aria-hidden', 'true');
  consoleOverlay.innerHTML = '';
}

function buildConsoleChapters() {
  const ep = state.episode || {};
  const bundle = state.bundle || {};
  const raw =
    ep.stages ||
    ep.acts ||
    bundle.story?.acts ||
    bundle.lesson?.acts ||
    [];
  if (Array.isArray(raw) && raw.length > 0) {
    return raw.map((a, idx) => ({
      index: idx,
      step: idx + 1,
      id: a.id || `act-${idx + 1}`,
      title: a.title || a.name || `阶段 ${idx + 1}`,
      task: a.task || a.objective || a.summary || '完成本阶段课堂任务',
      thumbnail: a.thumbnail || ep.launchHero || ep.heroImage || ep.thumbnail || '',
    }));
  }
  return [
    { index: 0, step: 1, id: 'stage-1', title: '情境导入与任务接收', task: ep.topic || '明确本课任务与背景', thumbnail: ep.launchHero || ep.heroImage || '' },
    { index: 1, step: 2, id: 'stage-2', title: '核心实践与沙盒推演', task: '完成关键演示与课堂互动', thumbnail: ep.launchHero || ep.heroImage || '' },
    { index: 2, step: 3, id: 'stage-3', title: '结果核验与课堂复盘', task: '总结交付要点与常见误区', thumbnail: ep.launchHero || ep.heroImage || '' },
  ];
}

function buildConsoleHeroes() {
  const cast = state.episode?.cast || state.bundle?.cast || [];
  if (Array.isArray(cast) && cast.length > 0) {
    return cast
      .filter((c) => !c.absent)
      .map((c) => ({
        id: c.id || c.key || c.name,
        name: c.name || '角色',
        role: c.role || c.title || '研发组',
        portrait: c.portrait || c.avatar || '',
      }));
  }
  return [];
}

function ensureEscConsoleMounted() {
  if (state.instances.console) return state.instances.console;
  const adapter = getEnvAdapterForCourse(state.course);
  const consoleCtx = {
    initialOpen: false,
    getCourseInfo: () => state.course || {},
    getEpisodeInfo: () => state.episode || {},
    isRehearsal: () => state.classroomMode === 'rehearsal',
    getChapters: () => buildConsoleChapters(),
    getSaves: () => state.instances.classroom?.getSaves?.() || null,
    getCurrentStageIndex: () => Math.max(0, Number(state.latestSnapshot?.step || 1) - 1),
    getHeroes: () => buildConsoleHeroes(),
    getActiveHeroId: () => state.latestSnapshot?.hero || buildConsoleHeroes()[0]?.id || '',
    getRuntimeFlags: () => ({
      quiet: shortcutManager.getState().quietMode,
      paused: shortcutManager.getState().frozen,
      elapsedSeconds: Number(state.latestSnapshot?.seconds || 0),
    }),
    getElapsedSeconds: () => Number(state.latestSnapshot?.seconds || 0),
    getPrefs: () => storage.getPrefs(),
    updatePrefs(patch) {
      const next = storage.setPrefs(patch);
      applyPrefs(next);
      return next;
    },
    getAiStatus: () => ({
      configured: !!state.latestSnapshot?.hasAI,
      label: state.latestSnapshot?.hasAI?'在线优先，失败时使用本地对白':'本地对白',
    }),
    envAdapter: adapter,
    getEnvInfo: () => state.instances.classroom?.type==='e24-iframe' ?
      classroomEnvironment(state.instances.classroom.getSnapshot(),state.classroomMode==='rehearsal') : ({
      runMode: storage.getCourseSettings(state.course?.id || 'default').runMode || 'simulation',
      envCheck: state.envCheckResult,
      modes: state.bundle?.envRunModes || adapter?.getRunModes?.() || [],
      descriptor: state.bundle?.envConsoleDescriptor || adapter?.getConsoleDescriptor?.() || null,
    }),
    openLessonTools:state.instances.classroom?.type==='e24-iframe'?()=>{
      if(shortcutManager.getState().frozen || state.instances.classroom.getSnapshot().busy){showToast('请先解除暂停，或等本轮操作完成。');return;}
      shortcutManager.setMenuOpen(false,'lesson-tools');
      state.instances.classroom.requestEnvironment('tools');
    }:null,
    setEnvMode(modeId) {
      const classroom=state.instances.classroom;
      if(classroom?.type==='e24-iframe'){
        if(state.classroomMode==='rehearsal' || shortcutManager.getState().frozen || classroom.getSnapshot().busy)return;
        shortcutManager.setMenuOpen(false,'environment');
        classroom.requestEnvironment(modeId);
        return;
      }
      if (state.course?.id) {
        storage.setCourseSettings(state.course.id, { runMode: modeId });
      }
      showToast('已更新当前课程实验运行方式');
    },
    jumpToStage(chapter, index) {
      const step = Number(chapter?.step || (Number.isFinite(index) ? index + 1 : 1));
      state.instances.classroom?.jumpStage?.(step);
      shortcutManager.setMenuOpen(false, 'jump-stage');
      showToast(`已切换至：${chapter?.title || `阶段 ${step}`}`);
    },
    switchHero(heroId) {
      state.instances.classroom?.switchHero?.(heroId);
      showToast('已切换当前视角角色');
    },
    setQuietMode(nextQuiet) {
      shortcutManager.toggleQuiet(Boolean(nextQuiet), { bypassThrottle: true, source: 'console' });
    },
    openSystemSettings() {
      openSystemSettings({ initialGroup: 'av' });
    },
    restartStory() {
      state.instances.classroom?.restartStory?.({ resetLab: false });
      shortcutManager.setMenuOpen(false, 'restart-story');
      showToast('已重新开始本课剧情');
    },
    resetSimulatedEnv() {
      if(state.instances.classroom?.getSnapshot()?.runMode==='real')return;
      state.instances.classroom?.restartStory?.({ resetLab: true });
      shortcutManager.setMenuOpen(false, 'reset-sim');
      showToast('已重置本课模拟实验环境');
    },
    saveBeforeExit() {
      persistClassroomSnapshot(state.instances.classroom?.getSnapshot?.() || state.latestSnapshot, true);
    },
    exitToLaunch() {
      shortcutManager.setMenuOpen(false, 'exit-to-launch');
      openLaunchView(state.course, state.episode);
    },
    exitToHall() {
      shortcutManager.setMenuOpen(false, 'exit-to-hall');
      openHallView();
    },
    onClose() {
      shortcutManager.setMenuOpen(false, 'console-resume');
    },
    playSfx,
  };

  state.instances.console = mountEscConsole(consoleOverlay, consoleCtx);
  return state.instances.console;
}

const unified = ep => ep?.runtimeType === 'unified-classroom';
const activeLab = () => envCenter.getActiveExperiment(state.course.id, state.episode.id);

function labSave(courseId, epId) {
  if (!unified(state.episode)) return storage.getOfficialSave(courseId, epId);
  const lab = activeLab();
  if (!lab) return storage.getOfficialSave(courseId, epId);
  const saved = storage.getOfficialSave(courseId, epId, lab.id);
  if (saved) return { ...saved, stageTitle: [lab.name, saved.stageTitle].filter(Boolean).join(' · ') };
  const snap = lab.simSnapshot;
  if (snap?.episodeId === epId && snap.courseId === courseId && snap.experimentId === lab.id) {
    return { classId: lab.id, snapshot: snap, stageIndex: snap.step, stageTitle: snap.stageTitle, updatedAt: lab.updatedAt };
  }
  return null;
}

// Bind writes to the running instance until it has finished saving. Selecting a
// new lab updates the environment centre before the old classroom is unmounted.
let runningLab = null;
let lastSync = 0;
let savingFailed = false;
function persistClassroomSnapshot(snapshot, flush = false) {
  if (!snapshot || !state.course || !state.episode) return;
  state.latestSnapshot = snapshot;
  const meta = {
    courseTitle: state.course.title || '',
    episodeTitle: state.episode.title || '',
    stageIndex: Number(snapshot.step || 1),
    stageTitle: snapshot.stageTitle || `阶段 ${snapshot.step || 1}`,
    elapsedSeconds: Number(snapshot.seconds || 0),
  };
  if (state.classroomMode === 'rehearsal') {
    storage.saveRehearsal(state.course.id, state.episode.id, snapshot, meta);
  } else {
    if (runningLab && unified(state.episode)) {
      meta.classId = runningLab.id;
      snapshot = { ...snapshot, experimentId: runningLab.id };
    }
    const saved = storage.saveOfficial(state.course.id, state.episode.id, snapshot, meta);
    if (!saved && !savingFailed) showToast('浏览器存储空间不足，本次进度未能保存到本机。');
    savingFailed = !saved;
    if (saved && meta.classId && (flush || Date.now() - lastSync > 4000)) {
      lastSync = Date.now();
      envCenter.saveExperimentProgress(meta.classId, {
        progress: { actIndex: meta.stageIndex - 1, actTitle: meta.stageTitle, elapsedSeconds: meta.elapsedSeconds },
        ...(snapshot.runMode === 'simulation' ? {simSnapshot: saved.snapshot} : {}),
      }).catch(() => showToast('本机已保存，实验中心同步暂未完成。'));
    }
  }
}

function openHallView() {
  closeTeachingPrep();
  closeSystemSettings();
  shortcutManager.setClassroomActive(false);
  destroyMainView();

  state.view = 'hall';
  appRoot.dataset.view = 'hall';

  state.instances.hall = mountCourseHall(viewRoot, {
    storage,
    audioFx,
    bus: platformBus,
    devMode: state.devMode,
    catalog: state.catalog,
    loadCourses: (opts) => fetchCatalog(opts),
    onDevModeChange(nextDev) {
      state.devMode = Boolean(nextDev);
    },
    onSelectEpisode(course, episode) {
      playSfx('click');
      openLaunchView(course, episode);
    },
    onContinueTeaching(course, episode) {
      playSfx('click');
      openLaunchView(course, episode);
    },
    onOpenSettings() {
      playSfx('open');
      openSystemSettings({ initialGroup: 'general' });
    },
  });
}

function openLaunchView(course, episode) {
  closeTeachingPrep();
  closeSystemSettings();
  shortcutManager.setClassroomActive(false);
  destroyMainView();

  state.view = 'launch';
  state.course = course;
  state.episode = episode;
  state.bundle = null;
  state.envCheckResult = null;
  state.nextEnvironment='simulation';
  appRoot.dataset.view = 'launch';

  // A fresh browser has no local shortcut. Look up the last formal simulation on this host.
  if (episode.runtimeType==='e24-iframe' && !storage.getOfficialSave(course.id,episode.id)) {
    SaveManager.recent('database/'+episode.id,'official').then(last=>{
      if (!last || state.view!=='launch' || state.episode!==episode || storage.getOfficialSave(course.id,episode.id)) return;
      storage.saveOfficial(course.id,episode.id,{
        sid:last.id, experimentId:last.id, runMode:'simulation', step:last.step
      },{stageIndex:last.step,stageTitle:'第 '+last.step+' 幕 · 本机教学模拟',
        courseTitle:course.title,episodeTitle:episode.title});
      state.instances.launch?.updateSaveState();
    }).catch(err=>showToast(err.message));
  }
  // 后台静默预取本课 bundle，供控制台与课堂运行壳秒开使用
  fetchEpisodeBundle(course.id, episode.id, 'teacher').then((b) => {
    if (state.course?.id === course.id && state.episode?.id === episode.id) {
      state.bundle = b;
    }
  });

  state.instances.launch = mountLaunchScreen(viewRoot, {
    getOfficialSave: labSave,
    legacy: unified(episode) && storage.getOfficialSave(course.id, episode.id, null),
    async importLegacy(record) {
      if (state.starting || state.view !== 'launch' || state.episode !== episode) return;
      if (record.snapshot.runMode === 'real') {
        showToast('旧档使用真实环境，请在实验环境中核对原库。');
        return;
      }
      state.starting = true;
      try {
        const {experiment} = await envCenter.createExperiment({
          courseId:course.id, episodeId:episode.id, mode:'simulation', name:'旧版课堂副本',
          courseTitle:course.title, episodeTitle:episode.title,
        });
        if (state.view !== 'launch' || state.episode !== episode || activeLab()?.id !== experiment.id) return;
        await enterClassroom({mode:'official', startMode:'resume',
          initialSnapshot:{...record.snapshot, experimentId:experiment.id, runMode:'simulation'}});
      } finally { state.starting = false; }
    },
    course,
    episode,
    storage,
    audioFx,
    lowPerf: state.prefs.quality === 'low' || state.prefs.animations === false,
    runEnvCheck,
    async onStartTeaching() {
      if (state.starting) return;
      state.starting = true;
      try {
        playSfx('click');
        const lab = activeLab();
        if (unified(episode) || episode.runtimeType === 'e24-iframe') {
          const runMode = state.nextEnvironment || 'simulation';
          if (!lab || lab.mode !== runMode || lab.archived || lab.hidden ||
              (unified(episode) && labSave(course.id, episode.id))) {
            await envCenter.createExperiment({courseId:course.id, episodeId:episode.id,
              courseTitle:course.title, episodeTitle:episode.title, mode:runMode});
          }
        }
        if (state.view === 'launch' && state.episode === episode)
          await enterClassroom({ mode: 'official', startMode: 'opening' });
      } finally { state.starting = false; }
    },
    onContinueTeaching({ save } = {}) {
      playSfx('click');
      const rec = labSave(course.id, episode.id);
      if (!rec) {
        showToast('本课暂无课堂存档，请点击「开始授课」');
        return;
      }
      enterClassroom({
        mode: 'official',
        startMode: 'resume',
        initialSnapshot: rec.snapshot || null,
      });
    },
    onOpenPrep({ initialTab = 'materials' } = {}) {
      playSfx('open');
      openTeachingPrep({ initialTab });
    },
    onOpenEnvCheck() {
      playSfx('open');
      openTeachingPrep({ initialTab: 'env' });
    },
    onOpenSettings() {
      playSfx('open');
      openSystemSettings({ initialGroup: 'general' });
    },
    onBackToHall() {
      playSfx('close');
      openHallView();
    },
  });
}

async function enterClassroom({
  mode = 'official',
  startMode = 'opening',
  initialSnapshot = null,
  initialStage = 1,
} = {}) {
  if (!state.course || !state.episode) return;
  if (startMode==='resume' && initialSnapshot?.runMode==='real' && state.nextEnvironment!=='real'){
    showToast('此存档使用真实数据库，请先在教学准备中检测并选用本机 SQL Server。');
    openTeachingPrep({initialTab:'env'});
    return;
  }
  closeTeachingPrep();
  closeSystemSettings();
  destroyMainView();

  const epoch = viewEpoch;
  state.view = 'classroom';
  state.classroomMode = mode;
  if (mode === 'official' && unified(state.episode)) {
    runningLab = activeLab();
    lastSync = 0;
  }
  state.latestSnapshot = initialSnapshot || { phase: 'cover', step: initialStage || 1, seconds: 0 };
  appRoot.dataset.view = 'classroom';
  viewRoot.classList.add('is-classroom');

  if (!state.bundle) {
    const bundle = await fetchEpisodeBundle(state.course.id, state.episode.id, 'teacher');
    if (viewEpoch !== epoch) return;
    state.bundle = bundle;
  }

  shortcutManager.setClassroomActive(true);
  // F7 belongs to the classroom controls, outside portable experiment saves.
  if (startMode === 'resume' && initialSnapshot?.quiet && !shortcutManager.getState().quietMode) {
    shortcutManager.toggleQuiet(true, { bypassThrottle: true, source: 'resume' });
  }
  const scState = shortcutManager.getState();

  state.instances.classroom = mountClassroomShell(viewRoot, {
    course: state.course,
    episode: state.episode,
    bundle: state.bundle,
    mode,
    startMode,
    initialSnapshot,
    initialStage,
    quiet: scState.quietMode,
    paused: scState.frozen,
    shortcutManager,
    prefs: {
      runMode:mode==='rehearsal'?'simulation':(startMode==='resume'?initialSnapshot?.runMode:state.nextEnvironment),
      voiceVolume: Number(state.prefs.voiceVolume ?? 85) / 100,
      masterVolume: Number(state.prefs.masterVolume ?? 80) / 100,
      voiceMode: state.prefs.subtitlesEnabled === false ? 'sub' : 'cached',
      uiScale: Number(state.prefs.uiScale || 100) / 100,
      lowPerf: state.prefs.quality === 'low' || state.prefs.animations === false,
    },
    onStateChange(snapshot) {
      if (viewEpoch !== epoch) return;
      persistClassroomSnapshot(snapshot);
      state.instances.console?.update?.();
    },
    onRequestEscConsole() {
      shortcutManager.triggerEsc({ bypassThrottle: false });
    },
    onRequestToggleQuiet() {
      shortcutManager.toggleQuiet(undefined, { source: 'iframe-f7' });
    },
    onRequestTogglePause() {
      shortcutManager.toggleFreeze(undefined, { source: 'iframe-f8' });
    },
    onExitToLaunch() {
      persistClassroomSnapshot(state.instances.classroom?.getSnapshot?.() || state.latestSnapshot, true);
      openLaunchView(state.course, state.episode);
    },
  });

  ensureEscConsoleMounted();
}

// E24 handles its own iframe transitions. Shared lessons remount their engine
// so that pending callbacks, windows and lab state cannot cross experiments.
for (const event of ['env-center:experiment-created', 'env-center:experiment-switched']) {
  envCenter.subscribe(event, ({experiment: lab}) => {
    if (!lab || !unified(state.episode) || lab.courseId !== state.course.id || lab.episodeId !== state.episode.id) return;
    if (state.view === 'launch') {
      state.instances.launch?.updateSaveState();
      return;
    }
    if (state.view !== 'classroom' || state.classroomMode !== 'official' || runningLab?.id === lab.id) return;
    const previous = state.instances.classroom;
    setTimeout(() => {
      if (!previous || previous !== state.instances.classroom || lab.id !== activeLab()?.id) return;
      persistClassroomSnapshot(previous.getSnapshot(), true);
      const rec = labSave(lab.courseId, lab.episodeId);
      state.nextEnvironment = lab.mode;
      shortcutManager.setMenuOpen(false, 'experiment-change');
      enterClassroom({ mode:'official', startMode:rec ? 'resume' : 'opening', initialSnapshot:rec?.snapshot || null });
    }, 0);
  });
}

// 绑定全局快捷键状态机响应（Esc 控制台 / F7 安静 / F8 完全暂停）
shortcutManager.subscribe((scState, eventName) => {
  if (eventName === 'shortcut:quiet') {
    document.documentElement.classList.toggle('is-quiet', scState.quietMode);
    quietBadge.classList.toggle('is-active', scState.quietMode);
    audioFx.configure({ quiet: scState.quietMode });
    state.instances.classroom?.setQuiet?.(scState.quietMode);
    state.instances.console?.update?.();
    showToast(scState.quietMode ? '已开启安静模式（F7）· 静音且停止主动打扰' : '已退出安静模式（F7）');
  }

  if (eventName === 'shortcut:freeze') {
    document.documentElement.classList.toggle('is-frozen', scState.frozen);
    freezeVeil.classList.toggle('is-active', scState.frozen);
    state.instances.classroom?.setPause?.(scState.frozen);
    state.instances.console?.update?.();
    audioFx.freeze(scState.frozen);
    if (scState.pendingTasks?.length > 0 && scState.frozen) {
      freezePendingNote.textContent = `提示：有 ${scState.pendingTasks.length} 项后台任务仍在运行，定格不会撤销已提交操作。`;
      freezePendingNote.style.display = 'block';
    } else {
      freezePendingNote.style.display = 'none';
    }
    if (!scState.frozen && !scState.menuOpen) {
      state.instances.classroom?.focusContent?.();
    }
  }

  if (eventName === 'shortcut:esc-menu') {
    if (scState.menuOpen) {
      const inst = ensureEscConsoleMounted();
      consoleOverlay.classList.add('is-open');
      consoleOverlay.setAttribute('aria-hidden', 'false');
      inst.update?.();
      inst.open?.();
      playSfx('menu-open');
    } else {
      state.instances.console?.close?.();
      consoleOverlay.classList.remove('is-open');
      consoleOverlay.setAttribute('aria-hidden', 'true');
      playSfx('menu-close');
      // 若仍处于 F8 定格状态，保持定格遮罩不变；否则将焦点交回课堂内容
      if (!scState.frozen) {
        state.instances.classroom?.focusContent?.();
      }
    }
  }
});

// F8 定格遮罩上的快捷按钮
document.getElementById('btn-freeze-resume')?.addEventListener('click', () => {
  shortcutManager.toggleFreeze(false, { bypassThrottle: true, source: 'freeze-btn' });
});
document.getElementById('btn-freeze-console')?.addEventListener('click', () => {
  shortcutManager.setMenuOpen(true, 'freeze-btn');
});

// 全局鼠标点击高亮
window.addEventListener(
  'pointerdown',
  (e) => {
    if (!state.prefs.clickHighlight || !clickRippleLayer) return;
    const ring = document.createElement('div');
    ring.className = 'ag11-click-ring';
    ring.style.left = `${e.clientX}px`;
    ring.style.top = `${e.clientY}px`;
    clickRippleLayer.appendChild(ring);
    setTimeout(() => ring.remove(), 460);
  },
  true
);

// 暴露只读调试探针（仅用于自动化验收检查，不含任何敏感数据）
window.__AG11_APP__ = {
  getView: () => state.view,
  getShortcutState: () => shortcutManager.getState(),
  getPrefs: () => ({ ...state.prefs }),
};

// 启动初始化
applyPrefs(state.prefs);
shortcutManager.attach();
openHallView();
