/**
 * AG14-B 实验环境管理中心统一界面组件（web/modules/env-center-ui.js）
 *
 * 三入口（教学准备 / Esc 教师控制台 / 系统设置）共享同一可复用模块：
 * - 零学科/课次/软件硬编码：所有模式名、资源标签、占位提示均由 env-center.js 与课程插件元数据驱动。
 * - 零开发术语：面向教师的可视区域仅展示通俗中文说明与可执行的下一步建议；
 *   物理路径、技术标识与诊断信息仅收纳于“查看详情”默认折叠的高级技术详情中。
 * - 游戏存档槽式交互：高对比度、教室投影可读，适配 1920×1080 / 1366×768 / 1024×768。
 *
 * 导出接口：
 *   export function mountEnvCenterUI(container, options = {})
 *   返回：{ refresh, update, destroy, openNewWizard, openCleanupModal, openDetailModal }
 */

import { envCenter as defaultEnvCenter } from '/core/env-center.js';
import { platformBus as defaultBus } from '/core/platform-bus.js';

const DEFAULT_PLACEHOLDERS = ['课前试讲', '软件2301班', '软件2302班', '第一次演示'];

const STATUS_META = {
  active: { label: '进行中', badgeClass: 'ec-badge--amber' },
  completed: { label: '已完成', badgeClass: 'ec-badge--teal' },
  preserved: { label: '已保留', badgeClass: 'ec-badge--blue' },
  archived: { label: '已归档', badgeClass: 'ec-badge--muted' },
};

const AUTO_NAMING_OPTIONS = [
  { value: 'datetime-lesson', label: '日期 + 时间 + 课次（推荐）' },
  { value: 'date-seq', label: '日期 + 序号 + 课次' },
  { value: 'lesson-time', label: '课次 + 时间' },
];

const BUS_EVENTS = [
  'env-center:changed',
  'env-center:experiment-created',
  'env-center:experiment-switched',
  'env-center:experiment-updated',
  'env-center:mode-switched',
  'env-center:preferences-updated',
  'env-center:cleanup-executed',
];

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toTeacherFriendlyMessage(err, fallback = '操作未能完成，请稍后重试。') {
  if (!err) return fallback;
  const raw = typeof err === 'string' ? err : (err.userMessage || err.message || '');
  const text = String(raw).trim();
  if (!text) return fallback;
  if (/REAL_DELETE_LOCKED/i.test(text)) {
    return '真实资源删除默认已关闭，本次仅支持生成清理计划预览，不会删除真实文件或数据。';
  }
  if (/adapter|context|sessionId|undefined|null|TypeError|ReferenceError|SyntaxError|fetch failed|ECONNREFUSED|ENOTFOUND|HTTP\s*\d{3}/i.test(text)) {
    return fallback;
  }
  return text;
}

function formatDateTime(iso) {
  if (!iso) return '刚刚';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '刚刚';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatBytes(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return '0 B';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function buildAutoNamePreview(format, { episodeTitle, courseTitle }) {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const datePart = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const timePart = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const lessonPart = episodeTitle || courseTitle || '当前课次';
  if (format === 'date-seq') {
    return `${datePart} · 第 1 次实验（${lessonPart}）`;
  }
  if (format === 'lesson-time') {
    return `${lessonPart} · ${timePart}`;
  }
  return `${datePart} ${timePart} · ${lessonPart}`;
}

function getModeLabel(mode, adapterLabels) {
  const labels = adapterLabels?.modeLabels || {};
  if (mode === 'real') return labels.real || '真实实验环境';
  return labels.simulation || '教学模拟';
}

function getStatusInfo(exp) {
  if (!exp) return { label: '待开始', badgeClass: 'ec-badge--muted' };
  if (exp.archived) return STATUS_META.archived;
  return STATUS_META[exp.status] || STATUS_META.preserved;
}

function summarizeProgress(exp) {
  if (!exp || !exp.progress) return '尚未记录进度';
  const p = exp.progress;
  const parts = [];
  if (p.actTitle) parts.push(p.actTitle);
  else if (typeof p.actIndex === 'number' && p.actIndex > 0) parts.push(`第 ${p.actIndex + 1} 阶段`);
  if (typeof p.percent === 'number' && p.percent > 0) parts.push(`${Math.min(100, Math.round(p.percent))}%`);
  const stepsCount = Array.isArray(p.completedSteps)
    ? p.completedSteps.length
    : (typeof p.completedSteps === 'number' ? p.completedSteps : 0);
  if (stepsCount > 0) parts.push(`已完成 ${stepsCount} 步`);
  return parts.length > 0 ? parts.join(' · ') : '已就绪，可随时继续';
}

function summarizeResources(exp) {
  const ws = exp?.workspace;
  if (!ws) return '独立实验空间';
  const count = Array.isArray(ws.resources) ? ws.resources.length : 0;
  if (ws.displayLabel && count > 0) return `${ws.displayLabel}（${count} 项记录）`;
  if (ws.displayLabel) return ws.displayLabel;
  if (count > 0) return `已关联 ${count} 项实验资源`;
  return exp.mode === 'real' ? '独立真实实验空间' : '独立教学模拟空间';
}

export function mountEnvCenterUI(container, initialOptions = {}) {
  if (!container) {
    throw new Error('mountEnvCenterUI: container is required');
  }

  let opts = { ...initialOptions };
  const service = opts.envCenter || defaultEnvCenter;
  const bus = opts.bus || defaultBus;

  const state = {
    loading: true,
    busy: false,
    errorNotice: '',
    adapterLabels: {},
    experiments: [],
    activeExperimentId: null,
    activeExperiment: null,
    counts: { total: 0, active: 0, archived: 0, hidden: 0 },
    preferences: {
      defaultEnvMode: 'simulation',
      autoSaveBeforeNewRun: true,
      defaultFilterCurrentRunFiles: true,
      autoNamingFormat: 'datetime-lesson',
      showArchivedByDefault: false,
      showHiddenByDefault: false,
      realResourceDeletionEnabled: false,
    },
    showArchivedHidden: false,
    openMoreMenuId: null,
    renamingId: null,
    renameDraft: '',
    modal: null, // null | { type: 'new-wizard' | 'detail' | 'cleanup', ... }
  };

  let destroyed = false;
  let refreshSeq = 0;

  const rootEl = document.createElement('div');
  rootEl.className = 'ec-root';
  rootEl.dataset.testid = 'env-center-ui';
  rootEl.dataset.entry = opts.entry || 'teaching-prep';
  rootEl.dataset.mode = opts.mode || 'full';
  container.appendChild(rootEl);

  const modalHost = document.createElement('div');
  modalHost.className = 'ec-modal-portal';
  document.body.appendChild(modalHost);

  const playSfx = (type) => {
    try {
      opts.playSfx?.(type);
    } catch {
      // 音效不可用时静默忽略
    }
  };

  const notify = (msg) => {
    if (!msg) return;
    try {
      opts.onToast?.(msg);
    } catch {
      // ignore
    }
  };

  const getContextIds = () => ({
    courseId: opts.courseId || undefined,
    episodeId: opts.episodeId || undefined,
  });

  async function loadAllData({ silent = false } = {}) {
    const seq = ++refreshSeq;
    if (!silent) {
      state.loading = true;
      renderMain();
    }
    try {
      const ctxIds = getContextIds();
      if (typeof service.getAdapterLabels === 'function') {
        state.adapterLabels = await Promise.resolve(service.getAdapterLabels(ctxIds.courseId)) || {};
      }
      if (typeof service.getPreferences === 'function') {
        const prefs = await service.getPreferences();
        if (prefs && typeof prefs === 'object') {
          state.preferences = { ...state.preferences, ...prefs, realResourceDeletionEnabled: false };
          if (state.loading && (prefs.showArchivedByDefault || prefs.showHiddenByDefault)) {
            state.showArchivedHidden = true;
          }
        }
      }
      if (typeof service.listExperiments === 'function') {
        const res = await service.listExperiments({
          courseId: ctxIds.courseId,
          episodeId: ctxIds.episodeId,
          includeArchived: state.showArchivedHidden,
          includeHidden: state.showArchivedHidden,
        });
        if (seq !== refreshSeq || destroyed) return;
        state.experiments = Array.isArray(res?.experiments) ? res.experiments : [];
        state.activeExperimentId = res?.activeExperimentId || res?.activeExperiment?.id || null;
        state.activeExperiment =
          res?.activeExperiment ||
          state.experiments.find((e) => e.id === state.activeExperimentId) ||
          null;
        state.counts = res?.counts || {
          total: state.experiments.length,
          active: state.experiments.filter((e) => !e.archived && !e.hidden).length,
          archived: state.experiments.filter((e) => e.archived).length,
          hidden: state.experiments.filter((e) => e.hidden).length,
        };
      }
      state.errorNotice = '';
    } catch (err) {
      if (seq !== refreshSeq || destroyed) return;
      state.errorNotice = toTeacherFriendlyMessage(
        err,
        '暂时无法读取最新实验记录，请点击“刷新”重试，或直接开始新实验。'
      );
    } finally {
      if (seq === refreshSeq && !destroyed) {
        state.loading = false;
        renderMain();
        renderModal();
      }
    }
  }

  function getCurrentMode() {
    if (state.activeExperiment?.mode) return state.activeExperiment.mode;
    if (opts.activeRunMode) return opts.activeRunMode;
    return state.preferences.defaultEnvMode || 'simulation';
  }

  function getCourseDisplayTitle() {
    return opts.courseTitle || state.adapterLabels?.courseDisplayName || '当前实训课程';
  }

  function getEpisodeDisplayTitle() {
    return opts.episodeTitle || state.activeExperiment?.episodeTitle || '';
  }

  function getResumableExperiment() {
    if (state.activeExperiment && !state.activeExperiment.archived && !state.activeExperiment.hidden) {
      return state.activeExperiment;
    }
    return state.experiments.find((e) => !e.archived && !e.hidden) || state.experiments[0] || null;
  }

  /* ========================================================================
     操作处理（全部调用 env-center.js 契约方法）
     ======================================================================== */
  async function handleSwitchMode(targetMode) {
    if (state.busy || !targetMode) return;
    const currentMode = getCurrentMode();
    if (targetMode === currentMode && state.activeExperiment) {
      notify(`当前已处于${getModeLabel(targetMode, state.adapterLabels)}模式`);
      return;
    }
    state.busy = true;
    playSfx('click');
    renderMain();
    try {
      const ctxIds = getContextIds();
      const res = await service.switchMode(targetMode, {
        courseId: ctxIds.courseId,
        episodeId: ctxIds.episodeId,
        courseTitle: getCourseDisplayTitle(),
        episodeTitle: getEpisodeDisplayTitle(),
        createNew: true,
        autoSaveCurrent: state.preferences.autoSaveBeforeNewRun !== false,
      });
      const label = getModeLabel(targetMode, state.adapterLabels);
      notify(`已切换至「${label}」，原实验进度已自动保留`);
      opts.onModeSwitched?.(targetMode, res?.experiment || null);
      if (res?.experiment) {
        opts.onExperimentActivated?.(res.experiment, 'switch-mode');
      }
      await loadAllData({ silent: true });
    } catch (err) {
      notify(toTeacherFriendlyMessage(err, '切换实验环境失败，请检查环境状态后重试。'));
    } finally {
      state.busy = false;
      if (!destroyed) renderMain();
    }
  }

  async function handleContinueExperiment(experimentId) {
    if (state.busy || !experimentId) return;
    state.busy = true;
    state.openMoreMenuId = null;
    playSfx('click');
    renderMain();
    try {
      const res = await service.continueExperiment(experimentId, {
        autoSaveCurrent: state.preferences.autoSaveBeforeNewRun !== false,
      });
      const exp = res?.experiment || state.experiments.find((e) => e.id === experimentId);
      notify(`已切换并继续实验「${exp?.name || '已选实验'}」`);
      if (exp) {
        opts.onExperimentActivated?.(exp, 'continue');
      }
      await loadAllData({ silent: true });
    } catch (err) {
      notify(toTeacherFriendlyMessage(err, '无法继续该实验，请刷新列表后重试。'));
    } finally {
      state.busy = false;
      if (!destroyed) renderMain();
    }
  }

  async function handleSaveRename(experimentId) {
    const trimmed = String(state.renameDraft || '').trim();
    if (!trimmed) {
      notify('实验名称不能为空，请输入易于辨认的名称（如“软件2301班”）。');
      return;
    }
    state.busy = true;
    playSfx('click');
    renderMain();
    try {
      await service.renameExperiment(experimentId, trimmed);
      state.renamingId = null;
      state.renameDraft = '';
      notify(`已重命名为「${trimmed}」`);
      await loadAllData({ silent: true });
    } catch (err) {
      notify(toTeacherFriendlyMessage(err, '重命名失败，请稍后重试。'));
    } finally {
      state.busy = false;
      if (!destroyed) renderMain();
    }
  }

  async function handleToggleImportant(exp) {
    if (!exp || state.busy) return;
    state.busy = true;
    state.openMoreMenuId = null;
    playSfx('click');
    try {
      await service.toggleImportant(exp.id, !exp.important);
      notify(!exp.important ? `已将「${exp.name}」标记为重要实验` : `已取消「${exp.name}」的重要标记`);
      await loadAllData({ silent: true });
    } catch (err) {
      notify(toTeacherFriendlyMessage(err, '更新重要标记失败，请稍后重试。'));
    } finally {
      state.busy = false;
      if (!destroyed) renderMain();
    }
  }

  async function handleToggleArchive(exp) {
    if (!exp || state.busy) return;
    state.busy = true;
    state.openMoreMenuId = null;
    playSfx('click');
    try {
      const next = !exp.archived;
      await service.archiveExperiment(exp.id, next);
      notify(next ? `已归档「${exp.name}」，数据仍安全保留` : `已从归档中恢复「${exp.name}」`);
      await loadAllData({ silent: true });
    } catch (err) {
      notify(toTeacherFriendlyMessage(err, '归档操作失败，请稍后重试。'));
    } finally {
      state.busy = false;
      if (!destroyed) renderMain();
    }
  }

  async function handleToggleHide(exp) {
    if (!exp || state.busy) return;
    state.busy = true;
    state.openMoreMenuId = null;
    playSfx('click');
    try {
      const next = !exp.hidden;
      await service.hideExperiment(exp.id, next);
      notify(next ? `已隐藏「${exp.name}」的列表记录（未删除任何真实数据）` : `已恢复显示「${exp.name}」`);
      await loadAllData({ silent: true });
    } catch (err) {
      notify(toTeacherFriendlyMessage(err, '隐藏记录失败，请稍后重试。'));
    } finally {
      state.busy = false;
      if (!destroyed) renderMain();
    }
  }

  async function handleSavePreference(patch, toastText) {
    state.busy = true;
    playSfx('click');
    try {
      const updated = await service.savePreferences(patch);
      if (updated && typeof updated === 'object') {
        state.preferences = { ...state.preferences, ...updated, realResourceDeletionEnabled: false };
      } else {
        state.preferences = { ...state.preferences, ...patch, realResourceDeletionEnabled: false };
      }
      notify(toastText || '实验环境默认偏好已保存');
    } catch (err) {
      notify(toTeacherFriendlyMessage(err, '保存偏好设置失败，请稍后重试。'));
    } finally {
      state.busy = false;
      if (!destroyed) renderMain();
    }
  }

  /* ========================================================================
     三大弹窗：开始新实验向导 / 查看详情 / 资源管理与清理
     ======================================================================== */
  const MODAL_ESC_LAYER_ID = `ag14b-env-center-modal-${Math.random().toString(36).slice(2, 7)}`;

  function pushModalEscLayer() {
    const sm = opts.shortcutManager;
    if (!sm || typeof sm.pushEscLayer !== 'function') return;
    try {
      sm.pushEscLayer({
        id: MODAL_ESC_LAYER_ID,
        priority: 95,
        onDismiss: () => {
          closeModal();
        },
      });
    } catch {
      // ignore
    }
  }

  function popModalEscLayer() {
    const sm = opts.shortcutManager;
    if (!sm || typeof sm.popEscLayer !== 'function') return;
    try {
      sm.popEscLayer(MODAL_ESC_LAYER_ID);
    } catch {
      // ignore
    }
  }

  function openNewWizard(presetMode) {
    playSfx('open');
    state.openMoreMenuId = null;
    const initialMode = presetMode || getCurrentMode() || state.preferences.defaultEnvMode || 'simulation';
    state.modal = {
      type: 'new-wizard',
      selectedMode: initialMode,
      name: '',
      submitting: false,
      error: '',
    };
    pushModalEscLayer();
    renderModal();
  }

  async function openDetailModal(experimentId) {
    if (!experimentId) return;
    playSfx('open');
    state.openMoreMenuId = null;
    const fallbackExp = state.experiments.find((e) => e.id === experimentId) || state.activeExperiment;
    state.modal = {
      type: 'detail',
      experimentId,
      loading: true,
      detail: fallbackExp ? { experiment: fallbackExp } : null,
      error: '',
    };
    pushModalEscLayer();
    renderModal();
    try {
      const detail = await service.getExperimentDetail(experimentId);
      if (!destroyed && state.modal?.type === 'detail' && state.modal.experimentId === experimentId) {
        state.modal.detail = detail || { experiment: fallbackExp };
        state.modal.loading = false;
        renderModal();
      }
    } catch (err) {
      if (!destroyed && state.modal?.type === 'detail' && state.modal.experimentId === experimentId) {
        state.modal.loading = false;
        state.modal.error = toTeacherFriendlyMessage(err, '未能获取更多详细信息，当前展示已缓存的记录摘要。');
        renderModal();
      }
    }
  }

  async function openCleanupModal({ experimentIds = null, initialTab = 'sim' } = {}) {
    playSfx('open');
    state.openMoreMenuId = null;
    state.modal = {
      type: 'cleanup',
      activeTab: initialTab, // 'sim' | 'history' | 'real'
      targetExperimentIds: Array.isArray(experimentIds) ? experimentIds : null,
      loading: true,
      plan: null,
      selectedSimIds: new Set(),
      selectedHistoryIds: new Set(),
      selectedRealIds: new Set(),
      confirmStep: null, // null | 'sim' | 'history' | 'real-plan'
      submitting: false,
      resultNotice: '',
      error: '',
    };
    pushModalEscLayer();
    renderModal();
    try {
      const ctxIds = getContextIds();
      const plan = await service.getCleanupPlan(experimentIds || undefined, {
        courseId: ctxIds.courseId,
        episodeId: ctxIds.episodeId,
        category: 'all',
      });
      if (!destroyed && state.modal?.type === 'cleanup') {
        state.modal.plan = plan;
        state.modal.loading = false;
        renderModal();
      }
    } catch (err) {
      if (!destroyed && state.modal?.type === 'cleanup') {
        state.modal.loading = false;
        state.modal.error = toTeacherFriendlyMessage(err, '暂时无法生成资源清理计划，请稍后重试。');
        renderModal();
      }
    }
  }

  function closeModal() {
    if (!state.modal) return;
    playSfx('close');
    state.modal = null;
    popModalEscLayer();
    renderModal();
  }

  async function submitNewExperiment() {
    const m = state.modal;
    if (!m || m.type !== 'new-wizard' || m.submitting) return;
    m.submitting = true;
    m.error = '';
    renderModal();
    try {
      const ctxIds = getContextIds();
      const res = await service.createExperiment({
        courseId: ctxIds.courseId,
        episodeId: ctxIds.episodeId,
        courseTitle: getCourseDisplayTitle(),
        episodeTitle: getEpisodeDisplayTitle(),
        mode: m.selectedMode,
        name: String(m.name || '').trim() || undefined,
        autoSaveCurrent: state.preferences.autoSaveBeforeNewRun !== false,
      });
      const created = res?.experiment;
      closeModal();
      notify(`已开始新实验「${created?.name || '新实验'}」，原实验进度已自动保存`);
      if (created) {
        opts.onExperimentActivated?.(created, 'create');
      }
      await loadAllData({ silent: true });
    } catch (err) {
      m.submitting = false;
      m.error = toTeacherFriendlyMessage(err, '创建新实验失败，请检查当前环境或稍后重试。');
      renderModal();
    }
  }

  async function executeCleanupAction(action) {
    const m = state.modal;
    if (!m || m.type !== 'cleanup' || m.submitting) return;
    const ids = action === 'clear_sim_data'
      ? Array.from(m.selectedSimIds)
      : Array.from(m.selectedHistoryIds);
    if (ids.length === 0) {
      m.error = '请先勾选至少一条记录。';
      renderModal();
      return;
    }
    m.submitting = true;
    m.error = '';
    m.resultNotice = '';
    renderModal();
    try {
      await service.executeCleanupSimOrHide({
        action,
        experimentIds: ids,
        confirmed: true,
      });
      m.submitting = false;
      m.confirmStep = null;
      if (action === 'clear_sim_data') {
        m.selectedSimIds.clear();
        m.resultNotice = `已安全清除 ${ids.length} 项教学模拟实验数据，真实环境数据与文件未受任何影响。`;
      } else {
        m.selectedHistoryIds.clear();
        m.resultNotice = `已从历史列表中隐藏 ${ids.length} 条显示记录，真实实验数据与文件均保持完整。`;
      }
      notify(m.resultNotice);
      await loadAllData({ silent: true });
      // 刷新清理计划列表
      const ctxIds = getContextIds();
      m.plan = await service.getCleanupPlan(m.targetExperimentIds || undefined, {
        courseId: ctxIds.courseId,
        episodeId: ctxIds.episodeId,
        category: 'all',
      });
      renderModal();
    } catch (err) {
      m.submitting = false;
      m.error = toTeacherFriendlyMessage(err, '执行清理操作失败，请稍后重试。');
      renderModal();
    }
  }

  /* ========================================================================
     主视图渲染
     ======================================================================== */
  function renderPreferencesCard() {
    const prefs = state.preferences;
    const simLabel = getModeLabel('simulation', state.adapterLabels);
    const realLabel = getModeLabel('real', state.adapterLabels);
    return `
      <section class="ec-section" data-testid="env-center-preferences">
        <div class="ec-section-head">
          <div class="ec-section-title-group">
            <h3 class="ec-section-title">跨课程实验环境默认偏好</h3>
            <span class="ec-badge ec-badge--blue">全平台生效</span>
          </div>
          <span class="ec-badge ec-badge--teal">真实删除保护：已锁定关闭</span>
        </div>

        <div class="ec-pref-list">
          <div class="ec-pref-row">
            <div class="ec-pref-info">
              <div class="ec-pref-label">默认实验环境</div>
              <div class="ec-pref-desc">新开实验或首次进入课程时优先选用的环境方式，随时可在课堂中切换。</div>
            </div>
            <div class="ec-mode-switcher" role="group" aria-label="默认实验环境">
              <button type="button" class="ec-mode-btn ${prefs.defaultEnvMode === 'simulation' ? 'is-active' : ''}" data-mode="simulation" data-pref-mode="simulation" data-testid="pref-default-mode-simulation">
                <span class="ec-mode-dot"></span>${escHtml(simLabel)}
              </button>
              <button type="button" class="ec-mode-btn ${prefs.defaultEnvMode === 'real' ? 'is-active' : ''}" data-mode="real" data-pref-mode="real" data-testid="pref-default-mode-real">
                <span class="ec-mode-dot"></span>${escHtml(realLabel)}
              </button>
            </div>
          </div>

          <div class="ec-pref-row">
            <div class="ec-pref-info">
              <div class="ec-pref-label">开始新实验前自动保存当前进度</div>
              <div class="ec-pref-desc">开启后，每次开始新实验或切换班级演示前都会先自动保存当前实验，避免误丢进度。</div>
            </div>
            <button type="button" class="ec-switch" role="switch" aria-checked="${prefs.autoSaveBeforeNewRun !== false ? 'true' : 'false'}" aria-label="开始新实验前自动保存当前进度" data-pref-switch="autoSaveBeforeNewRun" data-testid="pref-auto-save"></button>
          </div>

          <div class="ec-pref-row">
            <div class="ec-pref-info">
              <div class="ec-pref-label">${escHtml(state.adapterLabels?.defaultFileFilterLabel || '实验文件区默认仅显示本次实验文件')}</div>
              <div class="ec-pref-desc">保持清爽的课堂文件视图，隐藏过往实验产生的旧文件；需要时可随时勾选查看历史文件。</div>
            </div>
            <button type="button" class="ec-switch" role="switch" aria-checked="${prefs.defaultFilterCurrentRunFiles !== false ? 'true' : 'false'}" aria-label="默认仅显示本次实验文件" data-pref-switch="defaultFilterCurrentRunFiles" data-testid="pref-filter-current-files"></button>
          </div>

          <div class="ec-pref-row">
            <div class="ec-pref-info">
              <div class="ec-pref-label">未填写名称时的自动命名格式</div>
              <div class="ec-pref-desc">开始新实验若未手填名称，系统将按此格式自动生成清晰可读的中文名称。</div>
            </div>
            <select class="ec-select" aria-label="自动命名格式" data-pref-select="autoNamingFormat" data-testid="pref-auto-naming">
              ${AUTO_NAMING_OPTIONS.map(
                (o) => `<option value="${escHtml(o.value)}" ${prefs.autoNamingFormat === o.value ? 'selected' : ''}>${escHtml(o.label)}</option>`
              ).join('')}
            </select>
          </div>
        </div>
      </section>
    `;
  }

  function renderHeroSummary() {
    const active = state.activeExperiment;
    const resumable = getResumableExperiment();
    const currentMode = getCurrentMode();
    const simLabel = getModeLabel('simulation', state.adapterLabels);
    const realLabel = getModeLabel('real', state.adapterLabels);
    const currentModeLabel = active?.modeLabel || getModeLabel(currentMode, state.adapterLabels);
    const statusInfo = getStatusInfo(active);
    const courseTitle = getCourseDisplayTitle();
    const episodeTitle = getEpisodeDisplayTitle();

    return `
      <section class="ec-hero-card" data-testid="env-center-summary">
        <div class="ec-hero-top">
          <div class="ec-hero-info">
            <div class="ec-hero-eyebrow">
              <span>当前课程</span>
              <span class="ec-course-label" data-testid="env-center-course">${escHtml(courseTitle)}${episodeTitle ? ` · ${escHtml(episodeTitle)}` : ''}</span>
              <span class="ec-badge ${currentMode === 'real' ? 'ec-badge--teal' : 'ec-badge--blue'}" data-testid="env-center-mode-badge">${escHtml(currentModeLabel)}</span>
              ${opts.isRehearsal ? '<span class="ec-badge ec-badge--amber">预演模式</span>' : ''}
            </div>

            <div class="ec-hero-title-row">
              <h2 class="ec-hero-title" data-testid="env-center-active-name">
                ${active ? escHtml(active.name) : '尚未开始本次课程实验'}
              </h2>
              <span class="ec-badge ${statusInfo.badgeClass}" data-testid="env-center-active-status">${escHtml(statusInfo.label)}</span>
              ${active?.important ? '<span class="ec-badge ec-badge--amber">★ 重要实验</span>' : ''}
            </div>

            <div class="ec-hero-meta">
              ${
                active
                  ? `
                    <span class="ec-hero-meta-item">最近访问：${escHtml(formatDateTime(active.lastAccessedAt || active.updatedAt))}</span>
                    <span class="ec-hero-meta-item">当前进度：${escHtml(summarizeProgress(active))}</span>
                    <span class="ec-hero-meta-item">关联空间：${escHtml(summarizeResources(active))}</span>
                  `
                  : `<span class="ec-hero-meta-item">${escHtml(state.adapterLabels?.emptyStateHint || '点击下方“开始新实验”即可为本节课创建独立实验存档，历史记录互不覆盖。')}</span>`
              }
            </div>
          </div>

          <div class="ec-mode-switcher" role="group" aria-label="切换实验环境" data-testid="env-center-mode-switcher">
            <button
              type="button"
              class="ec-mode-btn ${currentMode === 'simulation' ? 'is-active' : ''}"
              data-mode="simulation"
              data-action="switch-mode"
              data-testid="env-center-switch-sim"
              ${state.busy ? 'disabled' : ''}
            >
              <span class="ec-mode-dot"></span>${escHtml(simLabel)}
            </button>
            <button
              type="button"
              class="ec-mode-btn ${currentMode === 'real' ? 'is-active' : ''}"
              data-mode="real"
              data-action="switch-mode"
              data-testid="env-center-switch-real"
              ${state.busy ? 'disabled' : ''}
            >
              <span class="ec-mode-dot"></span>${escHtml(realLabel)}
            </button>
          </div>
        </div>

        <div class="ec-hero-actions">
          <div class="ec-cta-group">
            <button
              type="button"
              class="ec-btn ec-btn--hero"
              data-action="open-new-wizard"
              data-testid="env-center-new-btn"
              ${state.busy ? 'disabled' : ''}
            >
              ✦ 开始新实验
            </button>
            <button
              type="button"
              class="ec-btn ec-btn--primary"
              data-action="continue-last"
              data-exp-id="${escHtml(resumable?.id || '')}"
              data-testid="env-center-continue-btn"
              ${!resumable || state.busy ? 'disabled' : ''}
            >
              ▶ 继续上次实验
            </button>
          </div>

          <div class="ec-cta-group">
            <button
              type="button"
              class="ec-btn ec-btn--sm"
              data-action="open-cleanup"
              data-testid="env-center-cleanup-btn"
              ${state.busy ? 'disabled' : ''}
            >
              🗂 资源管理与清理
            </button>
            <button
              type="button"
              class="ec-btn ec-btn--ghost ec-btn--sm"
              data-action="refresh"
              data-testid="env-center-refresh-btn"
              ${state.busy ? 'disabled' : ''}
            >
              ↻ 刷新
            </button>
          </div>
        </div>
      </section>
    `;
  }

  function renderSlotItem(exp) {
    const isCurrent = exp.id === state.activeExperimentId;
    const statusInfo = getStatusInfo(exp);
    const modeLabel = exp.modeLabel || getModeLabel(exp.mode, state.adapterLabels);
    const isRenaming = state.renamingId === exp.id;
    const isMoreOpen = state.openMoreMenuId === exp.id;

    const slotClasses = [
      'ec-slot',
      isCurrent ? 'is-current' : '',
      exp.important ? 'is-important' : '',
      exp.archived ? 'is-archived' : '',
      exp.hidden ? 'is-hidden' : '',
      isMoreOpen ? 'is-menu-open' : '',
    ]
      .filter(Boolean)
      .join(' ');

    return `
      <article class="${slotClasses}" data-exp-id="${escHtml(exp.id)}" data-testid="env-slot-${escHtml(exp.id)}">
        <div class="ec-slot-top">
          <div class="ec-slot-identity">
            <div class="ec-slot-title-row">
              ${exp.important ? '<span class="ec-slot-star" title="重要实验">★</span>' : ''}
              <span class="ec-slot-name" data-testid="env-slot-name">${escHtml(exp.name)}</span>
              ${isCurrent ? '<span class="ec-badge ec-badge--amber">当前实验</span>' : ''}
              <span class="ec-badge ${exp.mode === 'real' ? 'ec-badge--teal' : 'ec-badge--blue'}">${escHtml(modeLabel)}</span>
              <span class="ec-badge ${statusInfo.badgeClass}">${escHtml(statusInfo.label)}</span>
              ${exp.hidden ? '<span class="ec-badge ec-badge--muted">已隐藏</span>' : ''}
            </div>
            <div class="ec-slot-meta">
              <span>创建：${escHtml(formatDateTime(exp.createdAt))}</span>
              <span>最近访问：${escHtml(formatDateTime(exp.lastAccessedAt || exp.updatedAt))}</span>
              <span>${escHtml(summarizeProgress(exp))}</span>
              <span>${escHtml(summarizeResources(exp))}</span>
            </div>
          </div>

          <div class="ec-slot-actions">
            <button
              type="button"
              class="ec-btn ec-btn--sm ${isCurrent ? 'ec-btn--teal' : 'ec-btn--primary'}"
              data-action="continue-exp"
              data-exp-id="${escHtml(exp.id)}"
              data-testid="env-slot-continue"
              ${state.busy ? 'disabled' : ''}
            >
              ${isCurrent ? '进入当前实验' : '继续实验'}
            </button>
            <button
              type="button"
              class="ec-btn ec-btn--sm"
              data-action="detail-exp"
              data-exp-id="${escHtml(exp.id)}"
              data-testid="env-slot-detail"
            >
              查看详情
            </button>
            <button
              type="button"
              class="ec-btn ec-btn--sm"
              data-action="start-rename"
              data-exp-id="${escHtml(exp.id)}"
              data-testid="env-slot-rename"
            >
              重命名
            </button>

            <div class="ec-more-wrap">
              <button
                type="button"
                class="ec-btn ec-btn--sm"
                data-action="toggle-more"
                data-exp-id="${escHtml(exp.id)}"
                data-testid="env-slot-more"
                aria-expanded="${isMoreOpen ? 'true' : 'false'}"
              >
                更多操作 ▾
              </button>
              ${
                isMoreOpen
                  ? `
                    <div class="ec-more-menu" role="menu" data-testid="env-slot-more-menu">
                      <button type="button" class="ec-more-item" role="menuitem" data-action="toggle-important" data-exp-id="${escHtml(exp.id)}" data-testid="env-more-important">
                        ${exp.important ? '☆ 取消重要标记' : '★ 标记为重要'}
                      </button>
                      <button type="button" class="ec-more-item" role="menuitem" data-action="toggle-archive" data-exp-id="${escHtml(exp.id)}" data-testid="env-more-archive">
                        ${exp.archived ? '↩ 取消归档' : '📦 归档此实验'}
                      </button>
                      <button type="button" class="ec-more-item" role="menuitem" data-action="toggle-hide" data-exp-id="${escHtml(exp.id)}" data-testid="env-more-hide">
                        ${exp.hidden ? '👁 恢复列表显示' : '🙈 隐藏此记录'}
                      </button>
                      <button type="button" class="ec-more-item ec-more-item--warn" role="menuitem" data-action="slot-cleanup-plan" data-exp-id="${escHtml(exp.id)}" data-testid="env-more-cleanup">
                        🧹 资源清理计划
                      </button>
                    </div>
                  `
                  : ''
              }
            </div>
          </div>
        </div>

        ${
          isRenaming
            ? `
              <div class="ec-rename-row" data-testid="env-rename-form">
                <input
                  type="text"
                  class="ec-input"
                  value="${escHtml(state.renameDraft)}"
                  placeholder="输入新实验名称，如：软件2301班"
                  data-role="rename-input"
                  data-exp-id="${escHtml(exp.id)}"
                  data-testid="env-rename-input"
                  maxlength="60"
                />
                <button type="button" class="ec-btn ec-btn--primary ec-btn--sm" data-action="confirm-rename" data-exp-id="${escHtml(exp.id)}" data-testid="env-rename-save">保存名称</button>
                <button type="button" class="ec-btn ec-btn--ghost ec-btn--sm" data-action="cancel-rename" data-testid="env-rename-cancel">取消</button>
              </div>
            `
            : ''
        }
      </article>
    `;
  }

  function renderHistorySection() {
    const visibleExps = state.experiments;
    const hiddenOrArchivedCount = (state.counts.archived || 0) + (state.counts.hidden || 0);

    return `
      <section class="ec-section" data-testid="env-center-history">
        <div class="ec-section-head">
          <div class="ec-section-title-group">
            <h3 class="ec-section-title">历史实验存档</h3>
            <span class="ec-badge ec-badge--muted">共 ${visibleExps.length} 条</span>
          </div>

          <div class="ec-section-controls">
            <label class="ec-toggle-label" data-testid="env-center-toggle-archived-label">
              <input
                type="checkbox"
                data-action="toggle-show-archived"
                data-testid="env-center-toggle-archived"
                ${state.showArchivedHidden ? 'checked' : ''}
              />
              <span>显示已归档与隐藏记录${hiddenOrArchivedCount > 0 ? `（${hiddenOrArchivedCount}）` : ''}</span>
            </label>
          </div>
        </div>

        ${
          state.loading
            ? `<div class="ec-empty"><div class="ec-empty-title">正在读取历史实验记录…</div></div>`
            : visibleExps.length === 0
              ? `
                <div class="ec-empty" data-testid="env-center-empty">
                  <div class="ec-empty-title">暂无可显示的历史实验记录</div>
                  <p class="ec-empty-desc">点击上方「开始新实验」即可创建新的独立实验存档；每次新实验都会自动保留历史记录。</p>
                </div>
              `
              : `<div class="ec-slots-list">${visibleExps.map((exp) => renderSlotItem(exp)).join('')}</div>`
        }
      </section>
    `;
  }

  function renderMain() {
    if (destroyed) return;
    if (opts.isRehearsal && opts.mode !== 'preferences') {
      rootEl.textContent = '预演进度独立保存。请返回教学准备后再管理正式实验。';
      return;
    }
    const isPrefsMode = opts.mode === 'preferences';
    rootEl.dataset.entry = opts.entry || 'teaching-prep';
    rootEl.dataset.mode = opts.mode || 'full';

    rootEl.innerHTML = `
      ${
        state.errorNotice
          ? `
            <div class="ec-notice ec-notice--warn" role="alert" data-testid="env-center-error">
              <span class="ec-notice-icon">⚠</span>
              <div class="ec-notice-body">${escHtml(state.errorNotice)}</div>
            </div>
          `
          : ''
      }
      ${isPrefsMode ? renderPreferencesCard() : ''}
      ${renderHeroSummary()}
      ${renderHistorySection()}
    `;

    // 若正处于行内重命名，自动聚焦输入框
    if (state.renamingId) {
      const input = rootEl.querySelector('[data-role="rename-input"]');
      if (input) {
        input.focus();
        input.setSelectionRange(input.value.length, input.value.length);
      }
    }
  }

  /* ========================================================================
     弹窗渲染
     ======================================================================== */
  function renderNewWizardModal(m) {
    const simLabel = getModeLabel('simulation', state.adapterLabels);
    const realLabel = getModeLabel('real', state.adapterLabels);
    const simDesc =
      state.adapterLabels?.simDescription ||
      '在独立模拟空间中完整演示课堂流程，零外部依赖、随开随练，适合试讲与常规课堂演示。';
    const realDesc =
      state.adapterLabels?.realDescription ||
      '连接本机真实实验环境并自动分配独立实验空间，原有数据与历史实验均受保护不被覆盖。';
    const placeholders =
      Array.isArray(state.adapterLabels?.namePlaceholders) && state.adapterLabels.namePlaceholders.length > 0
        ? state.adapterLabels.namePlaceholders
        : DEFAULT_PLACEHOLDERS;

    const autoPreview = buildAutoNamePreview(state.preferences.autoNamingFormat, {
      episodeTitle: getEpisodeDisplayTitle(),
      courseTitle: getCourseDisplayTitle(),
      modeLabel: getModeLabel(m.selectedMode, state.adapterLabels),
    });

    return `
      <div class="ec-modal-backdrop" data-modal-backdrop="true" data-testid="env-new-wizard-modal">
        <div class="ec-modal" role="dialog" aria-modal="true" aria-labelledby="ec-wizard-title">
          <div class="ec-modal-head">
            <div>
              <h3 class="ec-modal-title" id="ec-wizard-title">开始新实验</h3>
              <p class="ec-modal-subtitle">为本次授课或试讲创建全新的独立实验存档，历史记录不受影响。</p>
            </div>
            <button type="button" class="ec-modal-close" data-modal-action="close" aria-label="关闭">✕</button>
          </div>

          <div class="ec-modal-body">
            ${
              m.error
                ? `<div class="ec-notice ec-notice--danger" role="alert"><span class="ec-notice-icon">⚠</span><div class="ec-notice-body">${escHtml(m.error)}</div></div>`
                : ''
            }

            <div class="ec-field">
              <div class="ec-field-label">第一步：选择实验环境</div>
              <div class="ec-mode-cards">
                <button
                  type="button"
                  class="ec-mode-card ${m.selectedMode === 'simulation' ? 'is-selected' : ''}"
                  data-modal-action="select-mode"
                  data-mode="simulation"
                  data-testid="wizard-mode-simulation"
                >
                  <div class="ec-mode-card-head">
                    <span class="ec-mode-card-title">${escHtml(simLabel)}</span>
                    <span class="ec-badge ec-badge--blue">推荐 · 随时可用</span>
                  </div>
                  <div class="ec-mode-card-desc">${escHtml(simDesc)}</div>
                </button>

                <button
                  type="button"
                  class="ec-mode-card ${m.selectedMode === 'real' ? 'is-selected' : ''}"
                  data-modal-action="select-mode"
                  data-mode="real"
                  data-testid="wizard-mode-real"
                >
                  <div class="ec-mode-card-head">
                    <span class="ec-mode-card-title">${escHtml(realLabel)}</span>
                    <span class="ec-badge ec-badge--teal">独立隔离空间</span>
                  </div>
                  <div class="ec-mode-card-desc">${escHtml(realDesc)}</div>
                </button>
              </div>
            </div>

            <div class="ec-field">
              <label class="ec-field-label" for="ec-wizard-name-input">第二步：为本次实验命名（可选）</label>
              <input
                id="ec-wizard-name-input"
                type="text"
                class="ec-input"
                value="${escHtml(m.name)}"
                placeholder="例如：课前试讲 / 软件2301班 / 软件2302班 / 第一次演示"
                data-modal-role="wizard-name"
                data-testid="wizard-name-input"
                maxlength="60"
              />
              <div class="ec-chips">
                <span class="ec-field-hint">快捷填入：</span>
                ${placeholders
                  .map(
                    (p) => `<button type="button" class="ec-chip" data-modal-action="fill-name" data-fill-value="${escHtml(p)}">${escHtml(p)}</button>`
                  )
                  .join('')}
              </div>
              <div class="ec-field-hint">
                留空时将自动命名为：<strong>${escHtml(autoPreview)}</strong>
              </div>
            </div>

            <div class="ec-notice ec-notice--ok" data-testid="wizard-autosave-notice">
              <span class="ec-notice-icon">🛡</span>
              <div class="ec-notice-body">
                <div class="ec-notice-title">当前实验进度会自动保存并保留</div>
                <div>开始新实验不会覆盖或删除已有实验数据；课后或换班时，您可以随时在历史实验列表中一键切回继续。</div>
              </div>
            </div>
          </div>

          <div class="ec-modal-foot">
            <button type="button" class="ec-btn ec-btn--ghost" data-modal-action="close" ${m.submitting ? 'disabled' : ''}>取消</button>
            <button type="button" class="ec-btn ec-btn--hero" data-modal-action="submit-new" data-testid="wizard-submit-btn" ${m.submitting ? 'disabled' : ''}>
              ${m.submitting ? '正在准备新实验…' : '✦ 确认开始新实验'}
            </button>
          </div>
        </div>
      </div>
    `;
  }

  function renderDetailModal(m) {
    const detail = m.detail || {};
    const exp = detail.experiment || state.experiments.find((e) => e.id === m.experimentId) || {};
    const statusInfo = getStatusInfo(exp);
    const modeLabel = exp.modeLabel || getModeLabel(exp.mode, detail.adapterLabels || state.adapterLabels);
    const protectionText =
      detail.protectionStatus?.summary ||
      exp.workspace?.protectionReason ||
      (exp.workspace?.protected
        ? '已开启数据保护，系统不会覆盖或删除此实验关联的资源。'
        : '独立实验存档，历史记录与真实资源均默认受保护。');

    const techEntries = [];
    const rawTech = detail.technicalDetails || exp.workspace?.technicalDetails || {};
    if (exp.id) techEntries.push(['实验标识', exp.id]);
    if (exp.workspace?.spaceId) techEntries.push(['实验空间编号', exp.workspace.spaceId]);
    if (exp.workspace?.ownership) techEntries.push(['空间归属策略', exp.workspace.ownership]);
    Object.entries(rawTech).forEach(([k, v]) => {
      if (v === undefined || v === null || v === '') return;
      const valText = typeof v === 'object' ? JSON.stringify(v, null, 2) : String(v);
      techEntries.push([k, valText]);
    });

    return `
      <div class="ec-modal-backdrop" data-modal-backdrop="true" data-testid="env-detail-modal">
        <div class="ec-modal" role="dialog" aria-modal="true" aria-labelledby="ec-detail-title">
          <div class="ec-modal-head">
            <div>
              <h3 class="ec-modal-title" id="ec-detail-title">实验详情 · ${escHtml(exp.name || '未命名实验')}</h3>
              <p class="ec-modal-subtitle">查看本次实验的课堂基本信息与资源保护状态。</p>
            </div>
            <button type="button" class="ec-modal-close" data-modal-action="close" aria-label="关闭">✕</button>
          </div>

          <div class="ec-modal-body">
            ${
              m.error
                ? `<div class="ec-notice ec-notice--warn"><span class="ec-notice-icon">⚠</span><div class="ec-notice-body">${escHtml(m.error)}</div></div>`
                : ''
            }

            <div class="ec-detail-grid" data-testid="detail-basic-grid">
              <div class="ec-detail-item">
                <div class="ec-detail-label">实验名称</div>
                <div class="ec-detail-value">${escHtml(exp.name || '未命名实验')}</div>
              </div>
              <div class="ec-detail-item">
                <div class="ec-detail-label">所属课程</div>
                <div class="ec-detail-value">${escHtml(exp.courseTitle || getCourseDisplayTitle())}${exp.episodeTitle ? ` · ${escHtml(exp.episodeTitle)}` : ''}</div>
              </div>
              <div class="ec-detail-item">
                <div class="ec-detail-label">创建时间</div>
                <div class="ec-detail-value">${escHtml(formatDateTime(exp.createdAt))}</div>
              </div>
              <div class="ec-detail-item">
                <div class="ec-detail-label">最近访问</div>
                <div class="ec-detail-value">${escHtml(formatDateTime(exp.lastAccessedAt || exp.updatedAt))}</div>
              </div>
              <div class="ec-detail-item">
                <div class="ec-detail-label">实验环境</div>
                <div class="ec-detail-value">
                  <span class="ec-badge ${exp.mode === 'real' ? 'ec-badge--teal' : 'ec-badge--blue'}">${escHtml(modeLabel)}</span>
                  <span class="ec-badge ${statusInfo.badgeClass}" style="margin-left:6px;">${escHtml(statusInfo.label)}</span>
                </div>
              </div>
              <div class="ec-detail-item">
                <div class="ec-detail-label">完成进度</div>
                <div class="ec-detail-value">${escHtml(summarizeProgress(exp))}</div>
              </div>
              <div class="ec-detail-item ec-detail-item--full">
                <div class="ec-detail-label">关联资源摘要</div>
                <div class="ec-detail-value">${escHtml(summarizeResources(exp))}</div>
              </div>
              <div class="ec-detail-item ec-detail-item--full">
                <div class="ec-detail-label">保护状态</div>
                <div class="ec-detail-value">🛡 ${escHtml(protectionText)}</div>
              </div>
            </div>

            <details class="ec-tech-accordion" data-testid="detail-tech-accordion">
              <summary class="ec-tech-summary" data-testid="detail-tech-summary">
                <span>高级技术详情（供故障排查与技术支持查看，默认折叠）</span>
                <span>展开 ▾</span>
              </summary>
              <div class="ec-tech-body" data-testid="detail-tech-body">
                ${
                  techEntries.length === 0
                    ? '<div>当前实验暂无额外技术诊断字段。</div>'
                    : techEntries
                        .map(
                          ([k, v]) => `
                            <div class="ec-tech-row">
                              <span class="ec-tech-key">${escHtml(k)}</span>
                              <div class="ec-tech-val">${escHtml(v)}</div>
                            </div>
                          `
                        )
                        .join('')
                }
              </div>
            </details>
          </div>

          <div class="ec-modal-foot">
            <button type="button" class="ec-btn ec-btn--sm" data-modal-action="detail-to-cleanup" data-exp-id="${escHtml(exp.id || '')}">查看资源清理计划</button>
            <button type="button" class="ec-btn ec-btn--primary" data-modal-action="close">关闭</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderCleanupModal(m) {
    const plan = m.plan || {};
    const simItems = plan?.categories?.sim?.items || state.experiments.filter((e) => e.mode === 'simulation');
    const historyItems = plan?.categories?.history?.items || state.experiments.filter((e) => !e.hidden);
    const realCat = plan?.categories?.real || { locked: true, items: [] };
    const realItems = Array.isArray(realCat.items) ? realCat.items : [];

    const selectedRealList = realItems.filter((item) => m.selectedRealIds.has(item.id) && item.eligible && !item.protected);
    const selectedRealBytes = selectedRealList.reduce((acc, item) => acc + (Number(item.sizeBytes) || 0), 0);

    let tabBody = '';
    if (m.loading) {
      tabBody = `<div class="ec-empty"><div class="ec-empty-title">正在整理可管理的实验资源清单…</div></div>`;
    } else if (m.activeTab === 'sim') {
      tabBody = `
        <div class="ec-cleanup-panel" data-testid="cleanup-panel-sim">
          <div class="ec-notice ec-notice--info">
            <span class="ec-notice-icon">ℹ</span>
            <div class="ec-notice-body">
              <div class="ec-notice-title">仅清理教学模拟数据</div>
              <div>此操作只清除所选模拟实验的临时操作快照，<strong>绝不会影响任何真实实验环境或本机文件</strong>。</div>
            </div>
          </div>

          ${
            simItems.length === 0
              ? `<div class="ec-empty"><div class="ec-empty-title">当前没有可清除的模拟实验数据</div></div>`
              : `
                <div class="ec-resource-list">
                  ${simItems
                    .map((item) => {
                      const id = item.experimentId || item.id;
                      const checked = m.selectedSimIds.has(id);
                      return `
                        <label class="ec-resource-item">
                          <div class="ec-resource-left">
                            <input type="checkbox" data-cleanup-check="sim" value="${escHtml(id)}" ${checked ? 'checked' : ''} />
                            <div>
                              <div class="ec-resource-name">${escHtml(item.label || item.name || '模拟实验')}</div>
                              <div class="ec-resource-sub">${escHtml(item.description || summarizeProgress(item))}</div>
                            </div>
                          </div>
                          <div class="ec-resource-right">
                            <span class="ec-badge ec-badge--blue">教学模拟</span>
                          </div>
                        </label>
                      `;
                    })
                    .join('')}
                </div>
              `
          }

          ${
            m.confirmStep === 'sim'
              ? `
                <div class="ec-confirm-step" data-testid="cleanup-confirm-sim">
                  <div><strong>请二次确认：</strong>确定清除已勾选的 ${m.selectedSimIds.size} 项教学模拟实验数据吗？真实实验数据完全不受影响。</div>
                  <div class="ec-cta-group">
                    <button type="button" class="ec-btn ec-btn--danger ec-btn--sm" data-modal-action="exec-sim" data-testid="cleanup-exec-sim" ${m.submitting ? 'disabled' : ''}>确认清除模拟数据</button>
                    <button type="button" class="ec-btn ec-btn--ghost ec-btn--sm" data-modal-action="cancel-confirm">取消</button>
                  </div>
                </div>
              `
              : `
                <div class="ec-cta-group">
                  <button type="button" class="ec-btn ec-btn--primary" data-modal-action="ask-confirm-sim" data-testid="cleanup-ask-sim" ${m.selectedSimIds.size === 0 ? 'disabled' : ''}>
                    清除已选模拟数据（已选 ${m.selectedSimIds.size} 项）
                  </button>
                </div>
              `
          }
        </div>
      `;
    } else if (m.activeTab === 'history') {
      tabBody = `
        <div class="ec-cleanup-panel" data-testid="cleanup-panel-history">
          <div class="ec-notice ec-notice--info">
            <span class="ec-notice-icon">ℹ</span>
            <div class="ec-notice-body">
              <div class="ec-notice-title">仅移除历史列表显示记录</div>
              <div>勾选的实验将从默认历史列表中隐藏，<strong>不会删除任何底层真实数据或文件</strong>；随时可勾选“显示已归档与隐藏记录”找回。</div>
            </div>
          </div>

          ${
            historyItems.length === 0
              ? `<div class="ec-empty"><div class="ec-empty-title">当前没有可隐藏的历史显示记录</div></div>`
              : `
                <div class="ec-resource-list">
                  ${historyItems
                    .map((item) => {
                      const id = item.experimentId || item.id;
                      const checked = m.selectedHistoryIds.has(id);
                      const modeLabel = item.modeLabel || getModeLabel(item.mode, state.adapterLabels);
                      return `
                        <label class="ec-resource-item">
                          <div class="ec-resource-left">
                            <input type="checkbox" data-cleanup-check="history" value="${escHtml(id)}" ${checked ? 'checked' : ''} />
                            <div>
                              <div class="ec-resource-name">${escHtml(item.label || item.name || '历史实验')}</div>
                              <div class="ec-resource-sub">最近访问：${escHtml(formatDateTime(item.lastAccessedAt || item.updatedAt))}</div>
                            </div>
                          </div>
                          <div class="ec-resource-right">
                            <span class="ec-badge ec-badge--muted">${escHtml(modeLabel)}</span>
                          </div>
                        </label>
                      `;
                    })
                    .join('')}
                </div>
              `
          }

          ${
            m.confirmStep === 'history'
              ? `
                <div class="ec-confirm-step" data-testid="cleanup-confirm-history">
                  <div><strong>请二次确认：</strong>确定从历史列表中隐藏已勾选的 ${m.selectedHistoryIds.size} 条记录吗？真实资源不会被删除。</div>
                  <div class="ec-cta-group">
                    <button type="button" class="ec-btn ec-btn--primary ec-btn--sm" data-modal-action="exec-history" data-testid="cleanup-exec-history" ${m.submitting ? 'disabled' : ''}>确认隐藏记录</button>
                    <button type="button" class="ec-btn ec-btn--ghost ec-btn--sm" data-modal-action="cancel-confirm">取消</button>
                  </div>
                </div>
              `
              : `
                <div class="ec-cta-group">
                  <button type="button" class="ec-btn ec-btn--primary" data-modal-action="ask-confirm-history" data-testid="cleanup-ask-history" ${m.selectedHistoryIds.size === 0 ? 'disabled' : ''}>
                    隐藏已选显示记录（已选 ${m.selectedHistoryIds.size} 项）
                  </button>
                </div>
              `
          }
        </div>
      `;
    } else {
      tabBody = `
        <div class="ec-cleanup-panel" data-testid="cleanup-panel-real">
          <div class="ec-notice ec-notice--warn" data-testid="cleanup-real-locked-banner">
            <span class="ec-notice-icon">🔒</span>
            <div class="ec-notice-body">
              <div class="ec-notice-title">真实资源删除默认已关闭（仅生成清理计划，不执行真实删除）</div>
              <div>${escHtml(realCat.lockedReason || '为确保教学与已有真实数据绝对安全，本平台默认锁定关闭真实资源删除能力。您可在此逐项核对空间占用并生成清理计划预览。')}</div>
            </div>
          </div>

          ${
            realItems.length === 0
              ? `
                <div class="ec-empty" data-testid="cleanup-real-empty">
                  <div class="ec-empty-title">当前未检测到需要规划清理的真实实验资源</div>
                  <p class="ec-empty-desc">仅当存在已核验归属的真实实验资源时，才会在此逐项列出供您核对。</p>
                </div>
              `
              : `
                <div class="ec-resource-list" data-testid="cleanup-real-list">
                  ${realItems
                    .map((item) => {
                      const isBlocked = Boolean(item.protected) || item.eligible === false;
                      const checked = !isBlocked && m.selectedRealIds.has(item.id);
                      return `
                        <label class="ec-resource-item ${isBlocked ? 'is-protected' : ''}" data-testid="cleanup-real-item">
                          <div class="ec-resource-left">
                            <input
                              type="checkbox"
                              data-cleanup-check="real"
                              value="${escHtml(item.id)}"
                              ${checked ? 'checked' : ''}
                              ${isBlocked ? 'disabled' : ''}
                            />
                            <div>
                              <div class="ec-resource-name">${escHtml(item.label || item.id)}</div>
                              <div class="ec-resource-sub">
                                类型：${escHtml(item.kindLabel || item.kind || '实验资源')}
                                · 预计占用：${escHtml(formatBytes(item.sizeBytes))}
                                ${item.verifiedOwnership ? ' · 已核验为平台创建' : ''}
                              </div>
                              ${
                                isBlocked && item.blockReason
                                  ? `<div class="ec-resource-sub" style="color:#ffd89b;">保护原因：${escHtml(item.blockReason)}</div>`
                                  : ''
                              }
                            </div>
                          </div>
                          <div class="ec-resource-right">
                            <span class="ec-badge ${isBlocked ? 'ec-badge--blue' : 'ec-badge--amber'}">
                              ${isBlocked ? '🛡 受保护 · 不可清理' : '可列入计划'}
                            </span>
                          </div>
                        </label>
                      `;
                    })
                    .join('')}
                </div>

                <div class="ec-plan-summary" data-testid="cleanup-real-summary">
                  <div>
                    已勾选 <strong>${selectedRealList.length}</strong> 项可规划资源 · 预计可释放空间 <strong>${escHtml(formatBytes(selectedRealBytes))}</strong>
                  </div>
                  <span class="ec-badge ec-badge--amber">仅计划预览 · 未开启真实删除</span>
                </div>

                ${
                  m.confirmStep === 'real-plan'
                    ? `
                      <div class="ec-confirm-step" data-testid="cleanup-confirm-real-plan">
                        <div><strong>第二步确认（清理计划预览）：</strong>已核对 ${selectedRealList.length} 项资源（约 ${escHtml(formatBytes(selectedRealBytes))}）。因真实资源删除默认已关闭，确认后仅完成计划核对记录，<strong>不会执行任何真实删除</strong>。</div>
                        <div class="ec-cta-group">
                          <button type="button" class="ec-btn ec-btn--primary ec-btn--sm" data-modal-action="ack-real-plan" data-testid="cleanup-ack-real-plan">确认清理计划（仅预览，不删除）</button>
                          <button type="button" class="ec-btn ec-btn--ghost ec-btn--sm" data-modal-action="cancel-confirm">返回修改勾选</button>
                        </div>
                      </div>
                    `
                    : `
                      <div class="ec-cta-group">
                        <button type="button" class="ec-btn ec-btn--primary" data-modal-action="ask-confirm-real-plan" data-testid="cleanup-ask-real-plan" ${selectedRealList.length === 0 ? 'disabled' : ''}>
                          生成清理计划预览（默认不删除）
                        </button>
                      </div>
                    `
                }
              `
          }
        </div>
      `;
    }

    return `
      <div class="ec-modal-backdrop" data-modal-backdrop="true" data-testid="env-cleanup-modal">
        <div class="ec-modal ec-modal--wide" role="dialog" aria-modal="true" aria-labelledby="ec-cleanup-title">
          <div class="ec-modal-head">
            <div>
              <h3 class="ec-modal-title" id="ec-cleanup-title">资源管理与清理</h3>
              <p class="ec-modal-subtitle">严格区分模拟数据、列表记录与真实实验资源，默认开启最高级别防误删保护。</p>
            </div>
            <button type="button" class="ec-modal-close" data-modal-action="close" aria-label="关闭">✕</button>
          </div>

          <div class="ec-modal-body">
            <div class="ec-cleanup-tabs" role="tablist">
              <button type="button" role="tab" aria-selected="${m.activeTab === 'sim'}" class="ec-cleanup-tab ${m.activeTab === 'sim' ? 'is-active' : ''}" data-modal-action="cleanup-tab" data-tab="sim" data-testid="cleanup-tab-sim">
                A. 清除模拟实验数据
              </button>
              <button type="button" role="tab" aria-selected="${m.activeTab === 'history'}" class="ec-cleanup-tab ${m.activeTab === 'history' ? 'is-active' : ''}" data-modal-action="cleanup-tab" data-tab="history" data-testid="cleanup-tab-history">
                B. 移除历史显示记录
              </button>
              <button type="button" role="tab" aria-selected="${m.activeTab === 'real'}" class="ec-cleanup-tab ${m.activeTab === 'real' ? 'is-active' : ''}" data-modal-action="cleanup-tab" data-tab="real" data-testid="cleanup-tab-real">
                C. 真实实验资源清理计划
              </button>
            </div>

            ${
              m.error
                ? `<div class="ec-notice ec-notice--danger" role="alert"><span class="ec-notice-icon">⚠</span><div class="ec-notice-body">${escHtml(m.error)}</div></div>`
                : ''
            }
            ${
              m.resultNotice
                ? `<div class="ec-notice ec-notice--ok" role="status"><span class="ec-notice-icon">✓</span><div class="ec-notice-body">${escHtml(m.resultNotice)}</div></div>`
                : ''
            }

            ${tabBody}
          </div>

          <div class="ec-modal-foot">
            <button type="button" class="ec-btn" data-modal-action="close">关闭</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderModal() {
    if (destroyed) return;
    if (!state.modal) {
      modalHost.innerHTML = '';
      return;
    }
    if (state.modal.type === 'new-wizard') {
      modalHost.innerHTML = renderNewWizardModal(state.modal);
      return;
    }
    if (state.modal.type === 'detail') {
      modalHost.innerHTML = renderDetailModal(state.modal);
      return;
    }
    if (state.modal.type === 'cleanup') {
      modalHost.innerHTML = renderCleanupModal(state.modal);
    }
  }

  /* ========================================================================
     事件委托
     ======================================================================== */
  const onRootClick = (e) => {
    const target = e.target;
    if (!(target instanceof Element)) return;

    // 偏好模式按钮
    const prefModeBtn = target.closest('[data-pref-mode]');
    if (prefModeBtn) {
      const nextMode = prefModeBtn.getAttribute('data-pref-mode');
      handleSavePreference(
        { defaultEnvMode: nextMode },
        `已将默认实验环境设为「${getModeLabel(nextMode, state.adapterLabels)}」`
      );
      return;
    }

    // 偏好开关
    const prefSwitch = target.closest('[data-pref-switch]');
    if (prefSwitch) {
      const key = prefSwitch.getAttribute('data-pref-switch');
      const nextVal = prefSwitch.getAttribute('aria-checked') !== 'true';
      handleSavePreference({ [key]: nextVal }, '实验环境默认偏好已更新');
      return;
    }

    const actionEl = target.closest('[data-action]');
    if (!actionEl) {
      if (state.openMoreMenuId) {
        state.openMoreMenuId = null;
        renderMain();
      }
      return;
    }

    const action = actionEl.getAttribute('data-action');
    const expId = actionEl.getAttribute('data-exp-id');
    const exp = expId ? state.experiments.find((x) => x.id === expId) : null;

    switch (action) {
      case 'switch-mode':
        handleSwitchMode(actionEl.getAttribute('data-mode'));
        break;
      case 'open-new-wizard':
        openNewWizard();
        break;
      case 'continue-last':
        if (expId) handleContinueExperiment(expId);
        break;
      case 'continue-exp':
        if (expId) handleContinueExperiment(expId);
        break;
      case 'detail-exp':
        if (expId) openDetailModal(expId);
        break;
      case 'start-rename':
        if (exp) {
          state.openMoreMenuId = null;
          state.renamingId = exp.id;
          state.renameDraft = exp.name || '';
          renderMain();
        }
        break;
      case 'confirm-rename':
        if (expId) handleSaveRename(expId);
        break;
      case 'cancel-rename':
        state.renamingId = null;
        state.renameDraft = '';
        renderMain();
        break;
      case 'toggle-more':
        state.openMoreMenuId = state.openMoreMenuId === expId ? null : expId;
        renderMain();
        break;
      case 'toggle-important':
        handleToggleImportant(exp);
        break;
      case 'toggle-archive':
        handleToggleArchive(exp);
        break;
      case 'toggle-hide':
        handleToggleHide(exp);
        break;
      case 'slot-cleanup-plan':
        openCleanupModal({ experimentIds: expId ? [expId] : null, initialTab: 'real' });
        break;
      case 'open-cleanup':
        openCleanupModal({ initialTab: 'sim' });
        break;
      case 'refresh':
        playSfx('click');
        loadAllData({ silent: false });
        break;
      default:
        break;
    }
  };

  const onRootChange = (e) => {
    const target = e.target;
    if (!(target instanceof Element)) return;

    if (target.getAttribute('data-action') === 'toggle-show-archived') {
      state.showArchivedHidden = Boolean(target.checked);
      loadAllData({ silent: true });
      return;
    }

    const prefSelect = target.getAttribute('data-pref-select');
    if (prefSelect) {
      handleSavePreference({ [prefSelect]: target.value }, '自动命名格式已保存');
    }
  };

  const onRootInput = (e) => {
    const target = e.target;
    if (target instanceof HTMLInputElement && target.getAttribute('data-role') === 'rename-input') {
      state.renameDraft = target.value;
    }
  };

  const onRootKeydown = (e) => {
    const target = e.target;
    if (target instanceof HTMLInputElement && target.getAttribute('data-role') === 'rename-input') {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleSaveRename(target.getAttribute('data-exp-id'));
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        state.renamingId = null;
        state.renameDraft = '';
        renderMain();
      }
    }
  };

  const onModalClick = (e) => {
    const target = e.target;
    if (!(target instanceof Element)) return;

    if (target.getAttribute('data-modal-backdrop') === 'true') {
      closeModal();
      return;
    }

    const actionEl = target.closest('[data-modal-action]');
    if (!actionEl) return;

    const action = actionEl.getAttribute('data-modal-action');
    const m = state.modal;
    if (!m) return;

    switch (action) {
      case 'close':
        closeModal();
        break;
      case 'select-mode':
        if (m.type === 'new-wizard') {
          m.selectedMode = actionEl.getAttribute('data-mode') || 'simulation';
          renderModal();
        }
        break;
      case 'fill-name':
        if (m.type === 'new-wizard') {
          m.name = actionEl.getAttribute('data-fill-value') || '';
          renderModal();
          const input = modalHost.querySelector('[data-modal-role="wizard-name"]');
          input?.focus();
        }
        break;
      case 'submit-new':
        submitNewExperiment();
        break;
      case 'detail-to-cleanup': {
        const expId = actionEl.getAttribute('data-exp-id');
        openCleanupModal({ experimentIds: expId ? [expId] : null, initialTab: 'real' });
        break;
      }
      case 'cleanup-tab':
        if (m.type === 'cleanup') {
          m.activeTab = actionEl.getAttribute('data-tab') || 'sim';
          m.confirmStep = null;
          m.error = '';
          m.resultNotice = '';
          renderModal();
        }
        break;
      case 'ask-confirm-sim':
        if (m.type === 'cleanup' && m.selectedSimIds.size > 0) {
          m.confirmStep = 'sim';
          renderModal();
        }
        break;
      case 'ask-confirm-history':
        if (m.type === 'cleanup' && m.selectedHistoryIds.size > 0) {
          m.confirmStep = 'history';
          renderModal();
        }
        break;
      case 'ask-confirm-real-plan':
        if (m.type === 'cleanup' && m.selectedRealIds.size > 0) {
          m.confirmStep = 'real-plan';
          renderModal();
        }
        break;
      case 'cancel-confirm':
        if (m.type === 'cleanup') {
          m.confirmStep = null;
          renderModal();
        }
        break;
      case 'exec-sim':
        executeCleanupAction('clear_sim_data');
        break;
      case 'exec-history':
        executeCleanupAction('hide_history');
        break;
      case 'ack-real-plan':
        if (m.type === 'cleanup') {
          m.confirmStep = null;
          m.resultNotice = '清理计划预览已确认。因真实资源删除默认已关闭，未执行任何真实删除操作。';
          notify(m.resultNotice);
          renderModal();
        }
        break;
      default:
        break;
    }
  };

  const onModalInput = (e) => {
    const target = e.target;
    if (
      target instanceof HTMLInputElement &&
      target.getAttribute('data-modal-role') === 'wizard-name' &&
      state.modal?.type === 'new-wizard'
    ) {
      state.modal.name = target.value;
    }
  };

  const onModalChange = (e) => {
    const target = e.target;
    if (!(target instanceof HTMLInputElement) || state.modal?.type !== 'cleanup') return;
    const checkKind = target.getAttribute('data-cleanup-check');
    if (!checkKind) return;
    const val = target.value;
    const targetSet =
      checkKind === 'sim'
        ? state.modal.selectedSimIds
        : checkKind === 'history'
          ? state.modal.selectedHistoryIds
          : state.modal.selectedRealIds;
    if (target.checked) targetSet.add(val);
    else targetSet.delete(val);
    state.modal.confirmStep = null;
    renderModal();
  };

  const onWindowKeydown = (e) => {
    if (e.key === 'Escape' && state.modal) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      closeModal();
    }
  };

  rootEl.addEventListener('click', onRootClick);
  rootEl.addEventListener('change', onRootChange);
  rootEl.addEventListener('input', onRootInput);
  rootEl.addEventListener('keydown', onRootKeydown);
  modalHost.addEventListener('click', onModalClick);
  modalHost.addEventListener('input', onModalInput);
  modalHost.addEventListener('change', onModalChange);
  window.addEventListener('keydown', onWindowKeydown, true);

  // 订阅 env-center 总线事件，保证三入口状态实时同步
  const unsubscribers = [];
  if (bus && typeof bus.on === 'function') {
    const onBusSync = () => {
      if (!destroyed) loadAllData({ silent: true });
    };
    BUS_EVENTS.forEach((evt) => {
      const unsub = bus.on(evt, onBusSync);
      if (typeof unsub === 'function') unsubscribers.push(unsub);
    });
  }

  // 初始加载
  loadAllData({ silent: false });

  return {
    refresh() {
      return loadAllData({ silent: false });
    },
    update(nextOptions = {}) {
      opts = { ...opts, ...nextOptions };
      return loadAllData({ silent: true });
    },
    openNewWizard(presetMode) {
      openNewWizard(presetMode);
    },
    openCleanupModal(cleanupOpts) {
      openCleanupModal(cleanupOpts);
    },
    openDetailModal(experimentId) {
      openDetailModal(experimentId);
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      popModalEscLayer();
      rootEl.removeEventListener('click', onRootClick);
      rootEl.removeEventListener('change', onRootChange);
      rootEl.removeEventListener('input', onRootInput);
      rootEl.removeEventListener('keydown', onRootKeydown);
      modalHost.removeEventListener('click', onModalClick);
      modalHost.removeEventListener('input', onModalInput);
      modalHost.removeEventListener('change', onModalChange);
      window.removeEventListener('keydown', onWindowKeydown, true);
      unsubscribers.forEach((fn) => {
        try {
          fn();
        } catch {
          // ignore
        }
      });
      rootEl.remove();
      modalHost.remove();
    },
  };
}
