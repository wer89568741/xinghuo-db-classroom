/**
 * AG11 全平台统一课堂运行壳（零学科硬编码）
 * - 当课次配置声明 runtimeType === 'e24-iframe' 时，挂载专属桥接适配层 e24-bridge.js；
 * - 其余全部课次（任意专业、任意课次及开发验收样例课程）统一运行于同一套两页电影开场 + 章节互动舞台；
 * - 全面联动 F7 安静模式、F8 完全暂停、Esc 教师控制台、存档快照同步与低配降级。
 */

import { mountE24Bridge } from './e24-bridge.js';
import { audioFx } from './audio-fx.js';
import { envCenter } from '/core/env-center.js';
import { platformBus } from '/core/platform-bus.js';
import { mountUnifiedClassroom } from '/classroom/unified-classroom.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDuration(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function normalizeStages(episode, bundle) {
  const raw =
    episode?.stages ||
    episode?.acts ||
    bundle?.stages ||
    bundle?.acts ||
    [];
  if (Array.isArray(raw) && raw.length > 0) {
    return raw.map((item, idx) => ({
      index: idx + 1,
      id: item.id || `stage-${idx + 1}`,
      title: item.title || item.name || `阶段 ${idx + 1}`,
      task: item.task || item.objective || item.summary || '完成本阶段课堂任务与互动演示',
      speaker: item.speaker || episode?.defaultSpeaker || '研发组同事',
      portrait: item.portrait || episode?.defaultPortrait || '',
      dialogue:
        item.dialogue ||
        item.script ||
        item.description ||
        `进入「${item.title || `阶段 ${idx + 1}`}」，请结合右侧任务卡与课堂互动面板完成本节推进。`,
      snippet: item.snippet || item.code || item.sample || '',
      snippetLang: item.snippetLang || episode?.codeLanguage || 'text',
      workOrder: item.workOrder || item.mail || item.prompt || '',
    }));
  }

  // 根据课次目标自动构建标准化教学阶段（通用兜底，不含任何学科硬编码）
  const goals = Array.isArray(episode?.goals) && episode.goals.length
    ? episode.goals
    : Array.isArray(episode?.opening?.goals) && episode.opening.goals.length
      ? episode.opening.goals
      : ['理解本课核心业务情境与问题背景', '完成关键方法推演与互动实践', '总结复盘并形成可交付结果'];

  return [
    {
      index: 1,
      id: 'stage-1',
      title: '情境导入与任务接收',
      task: goals[0] || '明确本课背景与核心任务',
      speaker: episode?.characters?.[0]?.name || '项目组导师',
      portrait: episode?.characters?.[0]?.portrait || episode?.portrait || '',
      dialogue: episode?.opening?.hook || episode?.summary || `欢迎来到《${episode?.title || '本课'}》。我们先梳理今天的任务背景与交付标准。`,
      snippet: episode?.sampleCode || '',
      snippetLang: episode?.codeLanguage || 'text',
      workOrder: episode?.workOrderSummary || `任务主题：${episode?.topic || episode?.title || '课堂综合任务'}`,
    },
    {
      index: 2,
      id: 'stage-2',
      title: '核心实践与沙盒推演',
      task: goals[1] || '完成课堂核心演示与互动练习',
      speaker: episode?.characters?.[1]?.name || episode?.characters?.[0]?.name || '实习生搭档',
      portrait: episode?.characters?.[1]?.portrait || episode?.characters?.[0]?.portrait || episode?.portrait || '',
      dialogue: `接下来进入核心演练环节。教师可点击下方互动面板演示关键步骤，或随时按 F7 静音、F8 定格讲解、Esc 调出教师控制台。`,
      snippet: episode?.sampleCode || '# 本课教学沙盒演示区\n# 支持按阶段逐步演示与课堂提问',
      snippetLang: episode?.codeLanguage || 'text',
      workOrder: `重点关注：${goals[1] || '关键操作步骤与常见误区对比'}`,
    },
    {
      index: 3,
      id: 'stage-3',
      title: '结果核验与课堂复盘',
      task: goals[2] || '核对预期产出并总结要点',
      speaker: episode?.characters?.[0]?.name || '项目组导师',
      portrait: episode?.characters?.[0]?.portrait || episode?.portrait || '',
      dialogue: `本课核心节点已完成。可通过 Esc 控制台快速跳转任意阶段复盘，或安全返回课程启动页。`,
      snippet: episode?.summaryCode || '',
      snippetLang: episode?.codeLanguage || 'text',
      workOrder: `复盘检查：${goals[2] || '确认本课交付要点并衔接后续课程'}`,
    },
  ];
}

export function mountClassroomShell(container, ctx = {}) {
  const {
    course = {},
    episode = {},
    bundle = null,
    mode = 'official', // 'official' | 'rehearsal'
    startMode = 'opening', // 'opening' | 'resume' | 'jump'
    initialSnapshot = null,
    initialStage = 1,
    quiet = false,
    paused = false,
    prefs = {},
    shortcutManager = null,
    onStateChange = () => {},
    onRequestEscConsole = () => {},
    onRequestToggleQuiet = () => {},
    onRequestTogglePause = () => {},
    onExitToLaunch = () => {},
  } = ctx;

  const courseId = course?.id || 'default';
  const episodeId = episode?.id || episode?.code || 'E01';

  const matchesThisLesson = (payload) => {
    const exp = payload?.experiment || payload;
    if (!exp) return true;
    const pCourse = exp.courseId || payload?.courseId;
    const pEp = exp.episodeId || payload?.episodeId;
    if (pCourse && pCourse !== courseId) return false;
    if (pEp && pEp !== episodeId) return false;
    return true;
  };

  // 1. 专属精细版 iframe 适配分支（由课次配置驱动，非硬编码课号判断）
  const useIframeBridge =
    episode?.runtimeType === 'e24-iframe' ||
    episode?.bridge === 'e24' ||
    episode?.runtime?.type === 'e24-iframe';

  if (useIframeBridge) {
    const active = mode === 'official' ? envCenter.getActiveExperiment?.(courseId, episodeId) : null;
    const activeExp = active && active.mode === (prefs.runMode || 'simulation') ? active : null;
    let copying = false;
    let currentExperimentId = activeExp?.id || initialSnapshot?.experimentId || initialSnapshot?.sid || '';
    let lastProgressSyncAt = 0;

    const syncProgressToEnvCenter = (snap, force = false) => {
      if (mode !== 'official' || !snap) return;
      const expId = snap.experimentId || currentExperimentId;
      if (!expId) return;
      currentExperimentId = expId;
      const now = Date.now();
      if (!force && now - lastProgressSyncAt < 5000) return;
      lastProgressSyncAt = now;
      Promise.resolve(
        envCenter.saveExperimentProgress?.(expId, {
          progress: {
            actIndex: Math.max(0, Number(snap.step || 1) - 1),
            elapsedSeconds: Number(snap.seconds || 0),
          },
        })
      ).catch(() => {});
    };

    const effectiveRunMode =
      mode === 'rehearsal'
        ? 'simulation'
        : prefs.runMode || activeExp?.mode || initialSnapshot?.runMode || 'simulation';

    const bridge = mountE24Bridge(container, {
      runMode: effectiveRunMode,
      experimentId: mode === 'official' ? currentExperimentId : '',
      experimentName: mode === 'official' ? activeExp?.name || '' : '',
      mode,
      startMode,
      initialSnapshot,
      initialStep: initialStage,
      initialHero: initialSnapshot?.hero || episode?.defaultHero || 'chen',
      quiet,
      paused,
      settings: {
        voiceVolume: prefs.voiceVolume ?? prefs.masterVolume ?? 0.75,
        voiceMode: prefs.voiceMode || 'cached',
        uiScale: prefs.uiScale || 1,
        lowPerf: !!prefs.lowPerf,
      },
      onReady(snap) {
        if (snap?.experimentId) currentExperimentId = snap.experimentId;
        onStateChange(snap);
        syncProgressToEnvCenter(snap, true);
      },
      onStateChange(snap) {
        if (snap?.experimentId) currentExperimentId = snap.experimentId;
        onStateChange(snap);
        syncProgressToEnvCenter(snap, false);
      },
      onEscMenu() {
        onRequestEscConsole();
      },
      onToggleMenu() {
        onRequestEscConsole();
      },
      onToggleQuiet() {
        onRequestToggleQuiet();
      },
      onTogglePause() {
        onRequestTogglePause();
      },
    });

    // 异步从服务端同步实验中心状态（保障刷新/重启后一致）
    if (mode === 'official') {
      Promise.resolve(envCenter.init?.({ courseId, episodeId })).catch(() => {});
    }

    // 订阅实验环境管理中心事件，双向联动 E24 iframe
    const busScope = platformBus.createScope();
    busScope.on('env-center:restart-story', (payload) => {
      if (mode === 'rehearsal' || copying || !matchesThisLesson(payload)) return;
      bridge.restartStoryOnly();
    });
    busScope.on('env-center:restart-experiment', (payload) => {
      if (mode === 'rehearsal' || copying || !matchesThisLesson(payload)) return;
      const exp = payload?.experiment;
      if (exp?.id) currentExperimentId = exp.id;
      bridge.saveNow();
      bridge.restartExperiment({
        experimentId: exp?.id,
        name: exp?.name,
        mode: mode === 'rehearsal' ? 'simulation' : exp?.mode || effectiveRunMode,
        keepStep: true,
      });
    });
    busScope.on('env-center:restart-lesson', (payload) => {
      if (mode === 'rehearsal' || copying || !matchesThisLesson(payload)) return;
      const exp = payload?.experiment;
      if (exp?.id) currentExperimentId = exp.id;
      bridge.saveNow();
      bridge.restartWholeLesson({
        experimentId: exp?.id,
        name: exp?.name,
        mode: mode === 'rehearsal' ? 'simulation' : exp?.mode || effectiveRunMode,
      });
    });
    busScope.on('env-center:experiment-created', (payload) => {
      if (mode === 'rehearsal' || copying || !matchesThisLesson(payload)) return;
      const exp = payload?.experiment;
      if (!exp || exp.id === currentExperimentId) return;
      currentExperimentId = exp.id;
      bridge.saveNow();
      bridge.restartExperiment({
        experimentId: exp.id,
        name: exp.name,
        mode: mode === 'rehearsal' ? 'simulation' : exp.mode || 'simulation',
        keepStep: false,
      });
    });
    busScope.on('env-center:experiment-switched', (payload) => {
      if (mode === 'rehearsal' || copying || !matchesThisLesson(payload)) return;
      const exp = payload?.experiment;
      if (!exp || exp.id === currentExperimentId) return;
      currentExperimentId = exp.id;
      bridge.saveNow();
      bridge.loadExperiment({
        experimentId: exp.id,
        name: exp.name,
        mode: mode === 'rehearsal' ? 'simulation' : exp.mode || 'simulation',
        snapshot: exp.simSnapshot || null,
        spaceId: exp.workspace?.spaceId || '',
      });
    });
    busScope.on('env-center:mode-switched', (payload) => {
      if (mode === 'rehearsal' || !matchesThisLesson(payload)) return;
      const exp = payload?.experiment;
      const nextMode = payload?.mode || exp?.mode || 'simulation';
      if (exp?.id) currentExperimentId = exp.id;
      bridge.saveNow();
      bridge.switchEnvMode(nextMode, {
        experimentId: exp?.id,
        name: exp?.name,
      });
    });

    return {
      type: 'e24-iframe',
      getSaves() {
        const saves = bridge.getIframe().contentWindow?.ClassSaves;
        if (!saves || !saves.real) return saves;
        return {
          real: true, chapters: saves.chapters, step: saves.step, points: [],
          async chapter(step) {
            saves.checkReady();
            if (copying) throw Error('正在创建模拟副本。');
            copying = true;
            try {
              const {experiment} = await envCenter.createExperiment({
                courseId, episodeId, mode: 'simulation', name: '第 ' + step + ' 幕 · 独立教学模拟'
              });
              await saves.copyChapter(step, experiment.id, experiment.name);
              currentExperimentId = experiment.id;
            } finally { copying = false; }
          }
        };
      },
      requestEnvironment: bridge.requestEnvironment,
      getSnapshot: () => bridge.getSnapshot(),
      setPause: (p) => bridge.setPause(p),
      setQuiet: (q) => bridge.setQuiet(q),
      jumpStage(step, phase) {
        bridge.jumpAct({ step, phase });
      },
      switchHero: (hero) => bridge.switchHero(hero),
      restartStory: (opts) => bridge.restartStory(opts),
      restartStoryOnly: () => bridge.restartStoryOnly(),
      restartExperiment: (opts) => bridge.restartExperiment(opts),
      restartWholeLesson: (opts) => bridge.restartWholeLesson(opts),
      loadExperiment: (opts) => bridge.loadExperiment(opts),
      applyPrefs(nextPrefs) {
        bridge.setSettings({
          volume: nextPrefs.voiceVolume ?? nextPrefs.masterVolume ?? 0.75,
          voice: nextPrefs.voiceMode || 'cached',
          font: nextPrefs.uiScale || 1,
          lowPerf: !!nextPrefs.lowPerf,
        });
      },
      focusContent: () => bridge.focusFrame(),
      destroy() {
        syncProgressToEnvCenter(bridge.getSnapshot(), true);
        busScope.dispose();
        bridge.destroy();
      },
    };
  }

  // 1b. AG14 统一正式课堂运行壳（E01–E24 与多学科扩展插件统一共用）
  if (episode?.runtimeType === 'unified-classroom' || episode?.formalClassroom) {
    return mountUnifiedClassroom(container, {
      course,
      episode,
      bundle,
      mode,
      startMode,
      initialSnapshot,
      initialStage,
      quiet,
      paused,
      prefs,
      shortcutManager,
      onStateChange,
      onRequestEscConsole,
      onRequestToggleQuiet,
      onRequestTogglePause,
      onExitToLaunch,
    });
  }

  // 2. 全平台通用课堂运行器（适配其余全部课次与多学科扩展样例）
  const stages = normalizeStages(episode, bundle);
  const characters = Array.isArray(episode?.characters) && episode.characters.length
    ? episode.characters
    : [{ id: 'lead', name: stages[0]?.speaker || '主讲角色', portrait: stages[0]?.portrait || '' }];

  const state = {
    phase:
      startMode === 'resume' && initialSnapshot?.phase
        ? initialSnapshot.phase
        : startMode === 'jump'
          ? 'stage'
          : 'cover',
    step:
      startMode === 'resume' && initialSnapshot?.step
        ? Math.max(1, Math.min(stages.length, Number(initialSnapshot.step)))
        : startMode === 'jump'
          ? Math.max(1, Math.min(stages.length, Number(initialStage || 1)))
          : 1,
    hero: initialSnapshot?.hero || characters[0]?.id || 'lead',
    seconds: Number(initialSnapshot?.seconds || 0),
    quiet: !!quiet,
    paused: !!paused,
    activeTab: 'task', // 'task' | 'sandbox' | 'notes'
    sandboxOutput: '',
    destroyed: false,
  };

  let timerId = null;

  function emitSnapshot() {
    if (state.destroyed) return;
    const currentStage = stages[state.step - 1] || stages[0];
    onStateChange({
      phase: state.phase,
      step: state.step,
      totalSteps: stages.length,
      stageTitle: currentStage?.title || '',
      hero: state.hero,
      seconds: state.seconds,
      quiet: state.quiet,
      paused: state.paused,
      mode,
    });
  }

  function startClock() {
    if (timerId) clearInterval(timerId);
    timerId = setInterval(() => {
      if (state.destroyed || state.paused) return;
      state.seconds += 1;
      const clockEl = container.querySelector('[data-classroom-clock]');
      if (clockEl) clockEl.textContent = formatDuration(state.seconds);
      if (state.seconds % 10 === 0) emitSnapshot();
    }, 1000);
  }

  function getBackdropUrl() {
    return (
      episode?.heroImage ||
      episode?.coverImage ||
      episode?.opening?.backdrop ||
      episode?.thumbnail ||
      ''
    );
  }

  function getGoalsList() {
    const g = episode?.opening?.goals || episode?.goals || [];
    if (Array.isArray(g) && g.length > 0) return g.slice(0, 4);
    return stages.map((s) => s.task).slice(0, 3);
  }

  function render() {
    if (state.destroyed) return;
    const backdropUrl = getBackdropUrl();
    const bgStyle = backdropUrl
      ? `background-image:linear-gradient(115deg,rgba(12,24,42,0.88) 0%,rgba(16,32,54,0.72) 55%,rgba(12,24,42,0.86) 100%),url('${escapeHtml(backdropUrl)}');background-size:cover;background-position:center;`
      : 'background:radial-gradient(ellipse at 20% 20%,rgba(245,166,74,0.16),transparent 52%),linear-gradient(135deg,#0d1b2e 0%,#162b47 55%,#0e1a2c 100%);';

    const modeBadge =
      mode === 'rehearsal'
        ? '<span class="ag-badge ag-badge-amber">课堂预演 · 独立模拟空间</span>'
        : '<span class="ag-badge ag-badge-teal">正式授课</span>';

    if (state.phase === 'cover') {
      container.innerHTML = `
        <section class="ag-screen ag-anim-fade-in" data-classroom-phase="cover" style="position:relative;width:100%;height:100%;display:flex;flex-direction:column;justify-content:space-between;padding:clamp(24px,4vw,56px);${bgStyle}">
          <div class="ag-warm-sunlight" aria-hidden="true"></div>
          <header style="position:relative;z-index:2;display:flex;align-items:center;justify-content:space-between;gap:16px;">
            <div style="display:flex;align-items:center;gap:12px;">
              <span class="ag-eyebrow">${escapeHtml(course.company || '星火数科')} · ${escapeHtml(course.title || '实训课程')}</span>
              ${modeBadge}
            </div>
            <div style="display:flex;align-items:center;gap:10px;">
              <button type="button" class="ag-btn ag-btn-ghost ag-btn-sm" data-cs-act="skip-opening">跳过开场</button>
              <button type="button" class="ag-btn ag-btn-secondary ag-btn-sm" data-cs-act="open-console">教师控制台 <kbd class="ag-kbd">Esc</kbd></button>
            </div>
          </header>

          <div style="position:relative;z-index:2;max-width:860px;margin:auto 0;">
            <div class="ag-badge ag-badge-amber" style="margin-bottom:16px;">${escapeHtml(episode.label || episode.id || '本课开场')} · 开场 1 / 2</div>
            <h1 class="ag-title-hero" style="margin:0 0 14px;">${escapeHtml(episode.title || '课堂启程')}</h1>
            <p class="ag-subtitle" style="margin:0 0 22px;color:var(--ag-accent-amber,#f5a64a);">${escapeHtml(episode.topic || episode.subtitle || '')}</p>
            <p class="ag-body" style="font-size:clamp(1rem,1.35vw,1.25rem);line-height:1.75;max-width:740px;color:var(--ag-text-primary,#faf6ee);margin:0 0 32px;">
              ${escapeHtml(episode.opening?.hook || episode.summary || '新的一天开始了，请带领学生进入本课情境并开启核心任务。')}
            </p>
            <div style="display:flex;flex-wrap:wrap;gap:14px;align-items:center;">
              <button type="button" class="ag-btn ag-btn-primary ag-btn-lg" data-cs-act="to-goals">下一页：本课学习目标 →</button>
              <button type="button" class="ag-btn ag-btn-ghost" data-cs-act="exit-launch">返回课程启动页</button>
            </div>
          </div>

          <footer style="position:relative;z-index:2;display:flex;justify-content:space-between;align-items:center;font-size:13px;color:var(--ag-text-muted,#9eb0cc);">
            <span>按 <kbd class="ag-kbd">→</kbd> 或 <kbd class="ag-kbd">Space</kbd> 继续开场 · <kbd class="ag-kbd">F7</kbd> 安静 · <kbd class="ag-kbd">F8</kbd> 定格</span>
            <span>开场动画（第 1 页 / 共 2 页）</span>
          </footer>
        </section>
      `;
    } else if (state.phase === 'goals') {
      const goals = getGoalsList();
      container.innerHTML = `
        <section class="ag-screen ag-anim-fade-in" data-classroom-phase="goals" style="position:relative;width:100%;height:100%;display:flex;flex-direction:column;justify-content:space-between;padding:clamp(24px,4vw,56px);${bgStyle}">
          <header style="position:relative;z-index:2;display:flex;align-items:center;justify-content:space-between;gap:16px;">
            <div style="display:flex;align-items:center;gap:12px;">
              <span class="ag-eyebrow">${escapeHtml(episode.label || episode.id || '')} · ${escapeHtml(episode.title || '')}</span>
              ${modeBadge}
            </div>
            <div style="display:flex;align-items:center;gap:10px;">
              <button type="button" class="ag-btn ag-btn-ghost ag-btn-sm" data-cs-act="to-cover">← 重看封面</button>
              <button type="button" class="ag-btn ag-btn-secondary ag-btn-sm" data-cs-act="open-console">教师控制台 <kbd class="ag-kbd">Esc</kbd></button>
            </div>
          </header>

          <div style="position:relative;z-index:2;max-width:1040px;width:100%;margin:auto 0;">
            <div class="ag-badge ag-badge-teal" style="margin-bottom:14px;">学习目标 · 开场 2 / 2</div>
            <h2 class="ag-title-xl" style="margin:0 0 24px;">本课要解决的核心任务</h2>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:18px;margin-bottom:32px;">
              ${goals
                .map(
                  (goal, i) => `
                <article class="ag-glass" style="padding:22px 24px;border-radius:16px;border:1px solid var(--ag-border-default,rgba(255,255,255,0.12));">
                  <div style="font-size:13px;font-weight:700;letter-spacing:0.08em;color:var(--ag-accent-amber,#f5a64a);margin-bottom:8px;">目标 0${i + 1}</div>
                  <div style="font-size:clamp(1rem,1.2vw,1.15rem);line-height:1.6;color:var(--ag-text-primary,#faf6ee);">${escapeHtml(typeof goal === 'string' ? goal : goal.text || goal.title || '')}</div>
                </article>
              `
                )
                .join('')}
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:14px;align-items:center;">
              <button type="button" class="ag-btn ag-btn-primary ag-btn-lg" data-cs-act="enter-stage">正式进入课堂舞台 →</button>
              <button type="button" class="ag-btn ag-btn-secondary" data-cs-act="to-cover">返回上一页</button>
            </div>
          </div>

          <footer style="position:relative;z-index:2;display:flex;justify-content:space-between;align-items:center;font-size:13px;color:var(--ag-text-muted,#9eb0cc);">
            <span>已就绪：${stages.length} 个课堂阶段 · 随时按 <kbd class="ag-kbd">Esc</kbd> 调出教学进度与控场菜单</span>
            <span>开场动画（第 2 页 / 共 2 页）</span>
          </footer>
        </section>
      `;
    } else {
      const currentStage = stages[state.step - 1] || stages[0];
      const activeChar = characters.find((c) => c.id === state.hero) || characters[0];
      const portraitSrc = currentStage.portrait || activeChar?.portrait || '';

      container.innerHTML = `
        <section class="ag-screen ag-anim-fade-in" data-classroom-phase="stage" style="position:relative;width:100%;height:100%;display:flex;flex-direction:column;${bgStyle}">
          <header class="ag-topbar" style="position:relative;z-index:2;display:flex;align-items:center;justify-content:space-between;padding:12px 24px;background:rgba(12,24,42,0.82);border-bottom:1px solid var(--ag-border-default,rgba(255,255,255,0.1));gap:12px;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:12px;min-width:0;">
              <span class="ag-badge ag-badge-amber">${escapeHtml(episode.label || episode.id || '课堂')}</span>
              <strong style="font-size:16px;color:var(--ag-text-primary,#faf6ee);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(episode.title || '')}</strong>
              <span style="color:var(--ag-text-muted,#9eb0cc);font-size:14px;">· 阶段 ${state.step}/${stages.length}：${escapeHtml(currentStage.title)}</span>
              ${modeBadge}
            </div>
            <div style="display:flex;align-items:center;gap:10px;">
              <span class="ag-mono" style="font-size:13px;color:var(--ag-text-secondary,#d6dfed);" data-classroom-clock>${formatDuration(state.seconds)}</span>
              <button type="button" class="ag-btn ag-btn-secondary ag-btn-sm" data-cs-act="open-console">控制台 <kbd class="ag-kbd">Esc</kbd></button>
            </div>
          </header>

          <div style="position:relative;z-index:2;flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:20px;padding:20px 24px;overflow:auto;">
            <div style="display:flex;flex-direction:column;gap:18px;min-width:0;">
              <!-- 剧情与角色对话舞台 -->
              <div class="ag-glass-strong" style="border-radius:18px;padding:22px 24px;display:grid;grid-template-columns:${portraitSrc ? '148px minmax(0,1fr)' : 'minmax(0,1fr)'};gap:20px;align-items:center;">
                ${
                  portraitSrc
                    ? `<div class="ag-portrait-frame" style="width:148px;height:186px;border-radius:14px;overflow:hidden;border:1px solid var(--ag-border-amber,rgba(245,166,74,0.35));background:rgba(12,24,42,0.6);">
                        <img src="${escapeHtml(portraitSrc)}" alt="${escapeHtml(currentStage.speaker)}" style="width:100%;height:100%;object-fit:cover;object-position:center 15%;">
                      </div>`
                    : ''
                }
                <div style="min-width:0;">
                  <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;">
                    <span class="ag-badge ag-badge-amber">${escapeHtml(currentStage.speaker)}</span>
                    <span style="font-size:13px;color:var(--ag-text-muted,#9eb0cc);">${state.quiet ? '安静模式已开启（已停止主动打扰）' : '剧情引导进行中'}</span>
                  </div>
                  <p style="margin:0 0 18px;font-size:var(--subtitle-size,1.2rem);line-height:1.7;color:var(--ag-text-primary,#faf6ee);">
                    ${escapeHtml(currentStage.dialogue)}
                  </p>
                  <div style="display:flex;flex-wrap:wrap;gap:10px;">
                    <button type="button" class="ag-btn ag-btn-secondary ag-btn-sm" data-cs-act="prev-stage" ${state.step <= 1 ? 'disabled' : ''}>← 上一阶段</button>
                    <button type="button" class="ag-btn ag-btn-primary ag-btn-sm" data-cs-act="next-stage" ${state.step >= stages.length ? 'disabled' : ''}>下一阶段 →</button>
                    <button type="button" class="ag-btn ag-btn-ghost ag-btn-sm" data-cs-act="replay-opening">重看两页开场</button>
                  </div>
                </div>
              </div>

              <!-- 互动工作区（工单 / 教学沙盒 / 课堂要点） -->
              <div class="ag-glass" style="flex:1;min-height:240px;border-radius:18px;padding:18px 22px;display:flex;flex-direction:column;gap:14px;">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;border-bottom:1px solid var(--ag-border-default,rgba(255,255,255,0.1));padding-bottom:10px;">
                  <div style="display:flex;gap:8px;">
                    <button type="button" class="ag-btn ${state.activeTab === 'task' ? 'ag-btn-primary' : 'ag-btn-ghost'} ag-btn-sm" data-cs-tab="task">教学任务卡</button>
                    <button type="button" class="ag-btn ${state.activeTab === 'sandbox' ? 'ag-btn-primary' : 'ag-btn-ghost'} ag-btn-sm" data-cs-tab="sandbox">互动演示沙盒</button>
                    <button type="button" class="ag-btn ${state.activeTab === 'notes' ? 'ag-btn-primary' : 'ag-btn-ghost'} ag-btn-sm" data-cs-tab="notes">课堂提示</button>
                  </div>
                  <span style="font-size:12px;color:var(--ag-text-muted,#9eb0cc);">安全沙盒模拟 · 不改动真实外部环境</span>
                </div>

                ${
                  state.activeTab === 'task'
                    ? `<div style="display:flex;flex-direction:column;gap:12px;">
                        <div style="font-size:15px;font-weight:600;color:var(--ag-accent-amber,#f5a64a);">当前任务目标</div>
                        <div style="font-size:16px;line-height:1.7;color:var(--ag-text-primary,#faf6ee);">${escapeHtml(currentStage.task)}</div>
                        <div style="padding:14px 16px;border-radius:12px;background:rgba(10,20,36,0.55);border:1px solid var(--ag-border-default,rgba(255,255,255,0.08));font-size:14px;line-height:1.65;color:var(--ag-text-secondary,#d6dfed);">
                          ${escapeHtml(currentStage.workOrder || '按阶段目标完成课堂演示与师生互动。')}
                        </div>
                      </div>`
                    : state.activeTab === 'sandbox'
                      ? `<div style="display:flex;flex-direction:column;gap:12px;flex:1;">
                          <pre class="ag-mono" style="margin:0;padding:14px 16px;border-radius:12px;background:rgba(7,14,26,0.78);border:1px solid var(--ag-border-default,rgba(255,255,255,0.1));color:#e2ecff;font-size:var(--code-font-size,14px);line-height:1.6;overflow:auto;max-height:220px;">${escapeHtml(currentStage.snippet || '# 当前阶段暂无示例脚本，可结合任务卡进行口头推演与互动演示。')}</pre>
                          <div style="display:flex;align-items:center;gap:10px;">
                            <button type="button" class="ag-btn ag-btn-primary ag-btn-sm" data-cs-act="run-sandbox">运行教学模拟演示</button>
                            <span style="font-size:12px;color:var(--ag-text-muted,#9eb0cc);">仅在前端模拟沙盒运行，安全可控</span>
                          </div>
                          ${
                            state.sandboxOutput
                              ? `<div class="ag-mono" style="padding:12px 14px;border-radius:10px;background:rgba(18,52,58,0.45);border:1px solid rgba(56,189,148,0.35);font-size:var(--result-font-size,14px);color:#b7f4dc;white-space:pre-wrap;">${escapeHtml(state.sandboxOutput)}</div>`
                              : ''
                          }
                        </div>`
                      : `<div style="font-size:15px;line-height:1.75;color:var(--ag-text-secondary,#d6dfed);">
                          <p style="margin:0 0 10px;">· 按 <kbd class="ag-kbd">Esc</kbd> 或 <kbd class="ag-kbd">Alt+M</kbd> 随时唤起游戏式教师控制台，支持任意阶段跳转与画面/声音调节。</p>
                          <p style="margin:0 0 10px;">· 按 <kbd class="ag-kbd">F7</kbd> 开启/关闭安静模式（静音且停止主动发言，不阻断操作）。</p>
                          <p style="margin:0;">· 按 <kbd class="ag-kbd">F8</kbd> 完全定格当前课堂画面与时间线，适合现场板书或提问讨论。</p>
                        </div>`
                }
              </div>
            </div>

            <!-- 右侧：教学阶段进度面板 -->
            <aside class="ag-glass" style="border-radius:18px;padding:18px;display:flex;flex-direction:column;gap:12px;align-self:start;">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <strong style="font-size:15px;color:var(--ag-text-primary,#faf6ee);">本课教学阶段</strong>
                <span style="font-size:12px;color:var(--ag-text-muted,#9eb0cc);">${state.step} / ${stages.length}</span>
              </div>
              <div style="display:flex;flex-direction:column;gap:8px;">
                ${stages
                  .map((st) => {
                    const active = st.index === state.step;
                    return `
                    <button type="button" data-cs-jump="${st.index}" style="text-align:left;padding:12px 14px;border-radius:12px;cursor:pointer;border:1px solid ${active ? 'var(--ag-accent-amber,#f5a64a)' : 'var(--ag-border-default,rgba(255,255,255,0.08))'};background:${active ? 'rgba(245,166,74,0.16)' : 'rgba(12,24,42,0.45)'};color:var(--ag-text-primary,#faf6ee);transition:all 150ms ease;">
                      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                        <span style="font-size:12px;font-weight:700;color:${active ? 'var(--ag-accent-amber,#f5a64a)' : 'var(--ag-text-muted,#9eb0cc)'};">阶段 ${st.index}</span>
                        ${active ? '<span class="ag-badge ag-badge-amber" style="font-size:11px;">当前</span>' : ''}
                      </div>
                      <div style="font-size:14px;font-weight:600;margin-bottom:3px;">${escapeHtml(st.title)}</div>
                      <div style="font-size:12px;color:var(--ag-text-muted,#9eb0cc);line-height:1.45;">${escapeHtml(st.task)}</div>
                    </button>
                  `;
                  })
                  .join('')}
              </div>
            </aside>
          </div>
        </section>
      `;
    }

    const rootSection = container.querySelector('section');
    if (rootSection) {
      rootSection.inert = !!state.paused;
    }
  }

  function handleClick(e) {
    if (state.paused) return;
    const btn = e.target.closest('[data-cs-act],[data-cs-tab],[data-cs-jump]');
    if (!btn || btn.disabled) return;
    audioFx.click();

    if (btn.dataset.csTab) {
      state.activeTab = btn.dataset.csTab;
      render();
      return;
    }

    if (btn.dataset.csJump) {
      const idx = Math.max(1, Math.min(stages.length, Number(btn.dataset.csJump)));
      state.phase = 'stage';
      state.step = idx;
      state.sandboxOutput = '';
      render();
      emitSnapshot();
      return;
    }

    switch (btn.dataset.csAct) {
      case 'to-goals':
        state.phase = 'goals';
        render();
        emitSnapshot();
        break;
      case 'to-cover':
      case 'replay-opening':
        state.phase = 'cover';
        render();
        emitSnapshot();
        break;
      case 'skip-opening':
      case 'enter-stage':
        state.phase = 'stage';
        render();
        emitSnapshot();
        break;
      case 'prev-stage':
        if (state.step > 1) {
          state.step -= 1;
          state.sandboxOutput = '';
          render();
          emitSnapshot();
        }
        break;
      case 'next-stage':
        if (state.step < stages.length) {
          state.step += 1;
          state.sandboxOutput = '';
          render();
          emitSnapshot();
        }
        break;
      case 'run-sandbox': {
        const cur = stages[state.step - 1] || stages[0];
        state.sandboxOutput = `[模拟运行完成] 阶段 ${cur.index}「${cur.title}」教学演示输出正常（零外部副作用）。`;
        render();
        break;
      }
      case 'open-console':
        onRequestEscConsole();
        break;
      case 'exit-launch':
        onExitToLaunch();
        break;
      default:
        break;
    }
  }

  function handleKeydown(e) {
    if (state.destroyed || state.paused) return;
    if (state.phase === 'cover' || state.phase === 'goals') {
      if (e.key === 'ArrowRight' || (e.key === ' ' && !e.target.matches('button,input,textarea'))) {
        e.preventDefault();
        if (state.phase === 'cover') state.phase = 'goals';
        else state.phase = 'stage';
        render();
        emitSnapshot();
      } else if (e.key === 'ArrowLeft' && state.phase === 'goals') {
        e.preventDefault();
        state.phase = 'cover';
        render();
        emitSnapshot();
      }
    }
  }

  container.addEventListener('click', handleClick);
  window.addEventListener('keydown', handleKeydown);

  const genericBusScope = platformBus.createScope();
  genericBusScope.on('env-center:restart-story', (payload) => {
    if (mode === 'rehearsal' || copying || !matchesThisLesson(payload)) return;
    state.phase = 'cover';
    state.step = 1;
    render();
    emitSnapshot();
  });
  genericBusScope.on('env-center:restart-experiment', (payload) => {
    if (mode === 'rehearsal' || copying || !matchesThisLesson(payload)) return;
    state.sandboxOutput = '';
    render();
    emitSnapshot();
  });
  genericBusScope.on('env-center:restart-lesson', (payload) => {
    if (mode === 'rehearsal' || copying || !matchesThisLesson(payload)) return;
    state.phase = 'cover';
    state.step = 1;
    state.seconds = 0;
    state.sandboxOutput = '';
    render();
    emitSnapshot();
  });
  genericBusScope.on('env-center:experiment-switched', (payload) => {
    if (mode === 'rehearsal' || copying || !matchesThisLesson(payload)) return;
    const exp = payload?.experiment;
    if (exp?.progress?.actIndex != null) {
      state.step = Math.max(1, Math.min(stages.length, Number(exp.progress.actIndex) + 1));
    }
    if (typeof exp?.progress?.elapsedSeconds === 'number') {
      state.seconds = exp.progress.elapsedSeconds;
    }
    state.sandboxOutput = '';
    render();
    emitSnapshot();
  });

  render();
  startClock();
  emitSnapshot();

  return {
    type: 'generic-shell',
    getSnapshot() {
      const currentStage = stages[state.step - 1] || stages[0];
      return {
        phase: state.phase,
        step: state.step,
        totalSteps: stages.length,
        stageTitle: currentStage?.title || '',
        hero: state.hero,
        seconds: state.seconds,
        quiet: state.quiet,
        paused: state.paused,
        mode,
      };
    },
    setPause(nextPaused) {
      state.paused = !!nextPaused;
      const rootSection = container.querySelector('section');
      if (rootSection) rootSection.inert = state.paused;
      emitSnapshot();
    },
    setQuiet(nextQuiet) {
      state.quiet = !!nextQuiet;
      render();
      emitSnapshot();
    },
    jumpStage(step, phase) {
      if (phase === 'cover' || phase === 'goals') {
        state.phase = phase;
      } else {
        state.phase = 'stage';
        state.step = Math.max(1, Math.min(stages.length, Number(step || 1)));
      }
      state.sandboxOutput = '';
      render();
      emitSnapshot();
    },
    switchHero(heroId) {
      state.hero = heroId || state.hero;
      render();
      emitSnapshot();
    },
    restartStory() {
      state.phase = 'cover';
      state.step = 1;
      state.sandboxOutput = '';
      render();
      emitSnapshot();
    },
    applyPrefs() {
      // 通用壳自动响应 CSS 变量（--ui-scale / --subtitle-size / html.low-perf）
    },
    focusContent() {
      container.querySelector('button')?.focus?.({ preventScroll: true });
    },
    destroy() {
      state.destroyed = true;
      genericBusScope.dispose();
      if (timerId) clearInterval(timerId);
      container.removeEventListener('click', handleClick);
      window.removeEventListener('keydown', handleKeydown);
      container.innerHTML = '';
    },
  };
}
