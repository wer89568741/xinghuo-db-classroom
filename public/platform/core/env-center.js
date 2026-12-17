/**
 * AG14-B 全平台统一实验环境管理中心核心服务（原生 ESM，浏览器与 Node 双端兼容，零学科硬编码）
 *
 * 职责：
 * - 统一管理各学科课程的实验记录生命周期（新建、继续、重命名、标记重要、归档、隐藏、切换模式、三种重开语义）
 * - 通过插件注册表（pluginRegistry）与课程环境适配器协同，所有学科文案、空间命名、文件过滤与保护规则均由插件提供
 * - 支持服务端持久化（/api/env-center/*）与本机离线回退（localStorage / 内存），刷新或重启后状态自动恢复
 * - 预留未来学校内网服务器字段（teacherId / classId / courseId / experimentOwner / tenantScope）
 * - 真实实验资源删除默认永久锁定关闭（REAL_DELETE_ENABLED = false），不可被参数绕过
 */

import { belongsToExperiment } from './experiment-scope.js';
import { platformBus } from './platform-bus.js';
import { pluginRegistry } from './plugin-registry.js';
import {
  DEFAULT_UI_META,
  REAL_DELETE_ENABLED,
  evaluateDefaultCleanupPlan,
} from '../adapters/env-adapter-interface.js';

export { REAL_DELETE_ENABLED };

export const EXP_STATUS = Object.freeze({
  ACTIVE: 'active',
  COMPLETED: 'completed',
  PRESERVED: 'preserved',
  ARCHIVED: 'archived',
});

export const EXP_STATUS_LABELS = Object.freeze({
  active: '进行中',
  completed: '已完成',
  preserved: '已保留',
  archived: '已归档',
});

export const CLEANUP_CATEGORIES = Object.freeze({
  SIM: 'sim',
  HISTORY: 'history',
  REAL: 'real',
});

export const DEFAULT_ENV_PREFERENCES = Object.freeze({
  schemaVersion: 1,
  defaultEnvMode: 'simulation',
  autoSaveBeforeNewRun: true,
  defaultFilterCurrentRunFiles: true,
  autoNamingFormat: 'datetime-lesson', // 'datetime-lesson' | 'date-seq' | 'lesson-time'
  showArchivedByDefault: false,
  showHiddenByDefault: false,
  realResourceDeletionEnabled: false,
  updatedAt: null,
});

const LOCAL_MIRROR_KEY = 'ag14b:env-center:state:v1';
const FORBIDDEN_FIELD_RE = /(api[_-]?key|secret|access[_-]?token|password|passwd|credential|student[_-]?id|student[_-]?name|id[_-]?card|phone|mobile|score|grade)/i;

function stripSensitive(value, depth = 0) {
  if (depth > 8 || value === null || value === undefined) return value;
  if (typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((item) => stripSensitive(item, depth + 1));
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    if (FORBIDDEN_FIELD_RE.test(k)) continue;
    out[k] = stripSensitive(v, depth + 1);
  }
  return out;
}

function deepClone(value) {
  if (value === null || value === undefined) return value;
  return JSON.parse(JSON.stringify(value));
}

function scopeKey(courseId, episodeId) {
  return `${String(courseId || 'default')}::${String(episodeId || 'default')}`;
}

function generateExperimentId() {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `exp_${ts}_${rand}`;
}

function formatReadableName({ episodeTitle, episodeId, format = 'datetime-lesson', seq = 1, now = new Date() }) {
  const pad = (n) => String(n).padStart(2, '0');
  const datePart = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const timePart = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const lessonPart = String(episodeTitle || episodeId || '当前课次').trim();

  if (format === 'date-seq') {
    return `${datePart} · 第 ${seq} 次实验（${lessonPart}）`;
  }
  if (format === 'lesson-time') {
    return `${lessonPart} · ${timePart}`;
  }
  return `${datePart} ${timePart} · ${lessonPart}`;
}

export function createSchoolReservationFields({
  teacherId = null,
  classId = null,
  courseId = '',
  experimentOwner = 'local-teacher',
  tenantScope = 'local-loopback',
} = {}) {
  return {
    teacherId: teacherId ?? null,
    classId: classId ?? null,
    courseId: String(courseId || ''),
    experimentOwner: String(experimentOwner || 'local-teacher'),
    tenantScope: String(tenantScope || 'local-loopback'),
  };
}

function createMemoryMirror() {
  let raw = null;
  return {
    read() {
      return raw ? JSON.parse(raw) : null;
    },
    write(obj) {
      raw = JSON.stringify(stripSensitive(obj));
    },
  };
}

function resolveLocalMirror(customMirror) {
  if (customMirror) return customMirror;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return {
        read() {
          try {
            const raw = window.localStorage.getItem(LOCAL_MIRROR_KEY);
            return raw ? JSON.parse(raw) : null;
          } catch (_) {
            return null;
          }
        },
        write(obj) {
          try {
            window.localStorage.setItem(LOCAL_MIRROR_KEY, JSON.stringify(stripSensitive(obj)));
          } catch (_) {
            // 忽略隐私模式或配额限制
          }
        },
      };
    }
  } catch (_) {
    // 非浏览器环境回退内存
  }
  return createMemoryMirror();
}

export function createEnvCenter(options = {}) {
  const bus = options.bus || platformBus;
  const registry = options.pluginRegistry || pluginRegistry;
  const apiBase = typeof options.apiBase === 'string' ? options.apiBase.replace(/\/+$/, '') : '/api/env-center';
  const useServer = options.useServer !== false && (typeof options.fetchImpl === 'function' || typeof globalThis.fetch === 'function');
  const fetchImpl = options.fetchImpl || (typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null);
  const mirror = resolveLocalMirror(options.mirror);

  const state = {
    experiments: [],
    activeByScope: {},
    preferences: { ...DEFAULT_ENV_PREFERENCES },
    lastSyncedAt: null,
    online: true,
  };

  // 从本机镜像恢复初始缓存
  const cached = mirror.read();
  if (cached && typeof cached === 'object') {
    if (Array.isArray(cached.experiments)) state.experiments = cached.experiments;
    if (cached.activeByScope && typeof cached.activeByScope === 'object') state.activeByScope = cached.activeByScope;
    if (cached.preferences && typeof cached.preferences === 'object') {
      state.preferences = {
        ...DEFAULT_ENV_PREFERENCES,
        ...cached.preferences,
        realResourceDeletionEnabled: false,
      };
    }
  }

  function persistMirror() {
    mirror.write({
      experiments: state.experiments,
      activeByScope: state.activeByScope,
      preferences: { ...state.preferences, realResourceDeletionEnabled: false },
      lastSyncedAt: state.lastSyncedAt,
    });
  }

  function findAdapterForCourse(courseId) {
    if (!registry || typeof registry.listPlugins !== 'function') return null;
    const all = registry.listPlugins({ includeDevSamples: true });
    for (const plugin of all) {
      const adapter = plugin?.envAdapter;
      if (!adapter) continue;
      if (adapter.courseId === courseId || plugin.id === courseId) {
        return adapter;
      }
    }
    return null;
  }

  function getAdapterLabels(courseId) {
    const adapter = findAdapterForCourse(courseId);
    if (adapter && typeof adapter.getUiMeta === 'function') {
      return adapter.getUiMeta();
    }
    return DEFAULT_UI_META;
  }

  function resolveModeLabel(courseId, mode) {
    const meta = getAdapterLabels(courseId);
    if (meta?.modeLabels && meta.modeLabels[mode]) {
      return meta.modeLabels[mode];
    }
    return mode === 'real' ? '真实环境' : '教学模拟';
  }

  async function requestServer(method, relPath, body = null) {
    if (!useServer || !fetchImpl || !apiBase) {
      return { ok: false, offline: true, data: null };
    }
    try {
      const init = {
        method,
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
      };
      if (body !== null && method !== 'GET' && method !== 'HEAD') {
        init.body = JSON.stringify(stripSensitive(body));
      }
      const resp = await fetchImpl(`${apiBase}${relPath}`, init);
      const data = await resp.json().catch(() => null);
      state.online = true;
      return { ok: resp.ok, status: resp.status, offline: false, data };
    } catch (_) {
      state.online = false;
      return { ok: false, offline: true, data: null };
    }
  }

  function upsertLocalExperiment(exp) {
    if (!exp || !exp.id) return null;
    const idx = state.experiments.findIndex((item) => item.id === exp.id);
    if (idx >= 0) {
      state.experiments[idx] = exp;
    } else {
      state.experiments.unshift(exp);
    }
    return exp;
  }

  function emitChange(eventName, payload) {
    if (eventName) {
      bus.emit(eventName, payload);
    }
    bus.emit('env-center:changed', {
      event: eventName || 'sync',
      ...payload,
    });
  }

  async function syncFromServer(filter = {}) {
    const params = new URLSearchParams();
    if (filter.courseId) params.set('courseId', filter.courseId);
    if (filter.episodeId) params.set('episodeId', filter.episodeId);
    params.set('includeArchived', '1');
    params.set('includeHidden', '1');
    const query = params.toString() ? `?${params.toString()}` : '';
    const res = await requestServer('GET', `/experiments${query}`);
    if (res.ok && res.data && Array.isArray(res.data.experiments)) {
      if (!filter.courseId && !filter.episodeId) {
        state.experiments = res.data.experiments;
      } else {
        for (const item of res.data.experiments) {
          upsertLocalExperiment(item);
        }
      }
      if (res.data.activeByScope && typeof res.data.activeByScope === 'object') {
        state.activeByScope = { ...state.activeByScope, ...res.data.activeByScope };
      }
      if (res.data.preferences && typeof res.data.preferences === 'object') {
        state.preferences = {
          ...DEFAULT_ENV_PREFERENCES,
          ...res.data.preferences,
          realResourceDeletionEnabled: false,
        };
      }
      state.lastSyncedAt = new Date().toISOString();
      persistMirror();
    }
    return {
      online: state.online,
      experiments: deepClone(state.experiments),
      activeByScope: deepClone(state.activeByScope),
      preferences: deepClone(state.preferences),
    };
  }

  async function init(scope = {}) {
    return syncFromServer(scope);
  }

  function getActiveExperiment(courseId, episodeId) {
    const key = scopeKey(courseId, episodeId);
    const activeId = state.activeByScope[key];
    if (activeId) {
      const found = state.experiments.find((e) => e.id === activeId);
      if (found) return deepClone(found);
    }
    const fallback = state.experiments.find(
      (e) => (!courseId || e.courseId === courseId)
        && (!episodeId || e.episodeId === episodeId)
        && !e.hidden
        && !e.archived
    );
    return fallback ? deepClone(fallback) : null;
  }

  async function createExperiment(opts = {}) {
    const courseId = String(opts.courseId || 'default-course');
    const episodeId = String(opts.episodeId || 'default-episode');
    const key = scopeKey(courseId, episodeId);
    const now = new Date();
    const nowIso = now.toISOString();
    const adapter = findAdapterForCourse(courseId);
    const mode = opts.mode || state.preferences.defaultEnvMode || adapter?.defaultRunMode || 'simulation';
    const existingCount = state.experiments.filter(
      (e) => e.courseId === courseId && e.episodeId === episodeId
    ).length;

    const trimmedName = typeof opts.name === 'string' ? opts.name.trim() : '';
    const autoNamed = !trimmedName;
    const name = trimmedName || formatReadableName({
      episodeTitle: opts.episodeTitle,
      episodeId,
      format: state.preferences.autoNamingFormat,
      seq: existingCount + 1,
      now,
    });

    const expId = String(opts.id || '').trim() ||
      (mode === 'real' ? crypto.randomUUID() : generateExperimentId());
    if (state.experiments.some(e => e.id === expId)) throw new Error('实验编号已存在。');
    if (!belongsToExperiment({id:expId, courseId, episodeId, mode}, opts.simSnapshot)) throw new Error('快照与实验环境不匹配。');
    const existingSpaces = state.experiments
      .filter((e) => e.courseId === courseId && e.workspace?.spaceId)
      .map((e) => e.workspace.spaceId);

    const workspace = opts.workspace
      ? deepClone(opts.workspace)
      : (adapter && typeof adapter.createWorkspaceDescriptor === 'function'
        ? adapter.createWorkspaceDescriptor({
            mode,
            courseId,
            episodeId,
            experimentId: expId,
            existingSpaces,
          })
        : {
            spaceId: `${mode}_${expId}`,
            displayLabel: resolveModeLabel(courseId, mode),
            ownership: mode === 'simulation' ? 'simulation' : 'platform_created',
            readOnly: false,
            protected: false,
            protectionReason: '',
            resources: [],
            technicalDetails: { mode },
          });

    // 自动保存并保留同课程课次的当前进行中实验
    let previousExperiment = null;
    const prevActiveId = state.activeByScope[key];
    if (opts.autoSaveCurrent !== false && prevActiveId) {
      const prev = state.experiments.find((e) => e.id === prevActiveId);
      if (prev) {
        previousExperiment = deepClone(prev);
        if (previousExperiment.status === EXP_STATUS.ACTIVE) previousExperiment.status = EXP_STATUS.PRESERVED;
        previousExperiment.updatedAt = nowIso;
      }
    }

    const record = stripSensitive({
      id: expId,
      courseId,
      episodeId,
      courseTitle: opts.courseTitle || getAdapterLabels(courseId).courseDisplayName || courseId,
      episodeTitle: opts.episodeTitle || episodeId,
      name,
      autoNamed,
      mode,
      modeLabel: resolveModeLabel(courseId, mode),
      status: EXP_STATUS.ACTIVE,
      important: Boolean(opts.important),
      archived: false,
      hidden: false,
      createdAt: nowIso,
      updatedAt: nowIso,
      lastAccessedAt: nowIso,
      progress: {
        actIndex: 0,
        actTitle: '',
        percent: 0,
        completedSteps: [],
        elapsedSeconds: 0,
        ...(opts.progress || {}),
      },
      workspace,
      simSnapshot: mode === 'simulation' ? (opts.simSnapshot ? deepClone(opts.simSnapshot) : null) : null,
      reservation: createSchoolReservationFields({
        ...(opts.reservation || {}),
        courseId,
      }),
    });

    const serverRes = await requestServer('POST', '/experiments', {
      ...record,
      autoSaveCurrent: opts.autoSaveCurrent !== false,
    });

    if (!serverRes.ok && !serverRes.offline) throw new Error(serverRes.data?.message || '创建实验失败。');
    if (serverRes.offline && previousExperiment) upsertLocalExperiment(previousExperiment);
    const finalExp = (serverRes.ok && serverRes.data?.experiment) ? serverRes.data.experiment : record;
    if (serverRes.ok && serverRes.data?.previousExperiment) {
      upsertLocalExperiment(serverRes.data.previousExperiment);
      previousExperiment = deepClone(serverRes.data.previousExperiment);
    }
    upsertLocalExperiment(finalExp);
    state.activeByScope[key] = finalExp.id;
    persistMirror();

    emitChange('env-center:experiment-created', {
      experiment: deepClone(finalExp),
      previousExperiment,
      offlineFallback: serverRes.offline,
    });

    return {
      experiment: deepClone(finalExp),
      previousExperiment,
      offlineFallback: serverRes.offline,
    };
  }

  async function continueExperiment(experimentId, opts = {}) {
    const target = state.experiments.find((e) => e.id === experimentId);
    const serverRes = await requestServer('POST', `/experiments/${encodeURIComponent(experimentId)}/continue`, {
      autoSaveCurrent: opts.autoSaveCurrent !== false,
    });

    let finalExp = serverRes.ok && serverRes.data?.experiment ? serverRes.data.experiment : null;
    let previousExperiment = serverRes.ok && serverRes.data?.previousExperiment
      ? deepClone(serverRes.data.previousExperiment)
      : null;

    if (!finalExp) {
      if (!target) {
        throw new Error('未找到指定的历史实验记录。');
      }
      const nowIso = new Date().toISOString();
      const key = scopeKey(target.courseId, target.episodeId);
      const prevId = state.activeByScope[key];
      if (opts.autoSaveCurrent !== false && prevId && prevId !== target.id) {
        const prev = state.experiments.find((e) => e.id === prevId);
        if (prev) {
          if (prev.status === EXP_STATUS.ACTIVE) prev.status = EXP_STATUS.PRESERVED;
          prev.updatedAt = nowIso;
          previousExperiment = deepClone(prev);
        }
      }
      target.status = EXP_STATUS.ACTIVE;
      target.archived = false;
      target.hidden = false;
      target.lastAccessedAt = nowIso;
      target.updatedAt = nowIso;
      finalExp = target;
    } else {
      if (previousExperiment) upsertLocalExperiment(previousExperiment);
      upsertLocalExperiment(finalExp);
    }

    const key = scopeKey(finalExp.courseId, finalExp.episodeId);
    state.activeByScope[key] = finalExp.id;
    persistMirror();

    emitChange('env-center:experiment-switched', {
      experiment: deepClone(finalExp),
      previousExperiment,
      offlineFallback: serverRes.offline,
    });

    return {
      experiment: deepClone(finalExp),
      previousExperiment,
      offlineFallback: serverRes.offline,
    };
  }

  async function listExperiments(filter = {}) {
    if (filter.refresh !== false) {
      await syncFromServer({
        courseId: filter.courseId,
        episodeId: filter.episodeId,
      });
    }

    const includeArchived = Boolean(filter.includeArchived ?? state.preferences.showArchivedByDefault);
    const includeHidden = Boolean(filter.includeHidden ?? state.preferences.showHiddenByDefault);

    const scopedAll = state.experiments.filter((e) => {
      if (filter.courseId && e.courseId !== filter.courseId) return false;
      if (filter.episodeId && e.episodeId !== filter.episodeId) return false;
      if (filter.mode && e.mode !== filter.mode) return false;
      return true;
    });

    const filtered = scopedAll
      .filter((e) => (includeArchived || !e.archived) && (includeHidden || !e.hidden))
      .sort((a, b) => {
        if (a.status === EXP_STATUS.ACTIVE && b.status !== EXP_STATUS.ACTIVE) return -1;
        if (b.status === EXP_STATUS.ACTIVE && a.status !== EXP_STATUS.ACTIVE) return 1;
        if (a.important && !b.important) return -1;
        if (b.important && !a.important) return 1;
        return String(b.lastAccessedAt || b.updatedAt || '').localeCompare(String(a.lastAccessedAt || a.updatedAt || ''));
      });

    const active = filter.courseId && filter.episodeId
      ? getActiveExperiment(filter.courseId, filter.episodeId)
      : (filtered.find((e) => e.status === EXP_STATUS.ACTIVE) || null);

    return {
      activeExperimentId: active?.id || null,
      activeExperiment: active ? deepClone(active) : null,
      experiments: deepClone(filtered),
      counts: {
        total: scopedAll.length,
        visible: filtered.length,
        archived: scopedAll.filter((e) => e.archived).length,
        hidden: scopedAll.filter((e) => e.hidden).length,
        important: scopedAll.filter((e) => e.important).length,
      },
    };
  }

  async function getExperimentDetail(experimentId) {
    let exp = state.experiments.find((e) => e.id === experimentId) || null;
    const serverRes = await requestServer('GET', `/experiments/${encodeURIComponent(experimentId)}`);
    if (serverRes.ok && serverRes.data?.experiment) {
      exp = serverRes.data.experiment;
      upsertLocalExperiment(exp);
      persistMirror();
    }
    if (!exp) {
      throw new Error('未找到指定的实验记录。');
    }

    const adapterLabels = getAdapterLabels(exp.courseId);
    const resources = Array.isArray(exp.workspace?.resources) ? exp.workspace.resources : [];
    const protectedCount = resources.filter((r) => r.protected).length;

    return {
      experiment: deepClone(exp),
      adapterLabels,
      summaryFields: {
        name: exp.name,
        courseTitle: exp.courseTitle || adapterLabels.courseDisplayName,
        episodeTitle: exp.episodeTitle || exp.episodeId,
        createdAt: exp.createdAt,
        lastAccessedAt: exp.lastAccessedAt,
        mode: exp.mode,
        modeLabel: exp.modeLabel || resolveModeLabel(exp.courseId, exp.mode),
        status: exp.status,
        statusLabel: EXP_STATUS_LABELS[exp.status] || '已保留',
        progressPercent: Number(exp.progress?.percent || 0),
        actTitle: exp.progress?.actTitle || '尚未进入剧情阶段',
        workspaceLabel: exp.workspace?.displayLabel || resolveModeLabel(exp.courseId, exp.mode),
        resourceSummary: resources.length > 0
          ? `共 ${resources.length} 项关联资源${protectedCount > 0 ? `（其中 ${protectedCount} 项受保护）` : ''}`
          : (exp.mode === 'simulation' ? '教学模拟独立快照（不占用真实环境资源）' : '尚未产生外部关联资源'),
      },
      protectionStatus: {
        protected: Boolean(exp.workspace?.protected || protectedCount > 0),
        reason: exp.workspace?.protectionReason
          || (protectedCount > 0 ? '包含受保护的既有教学资源，系统禁止覆盖或删除。' : '独立实验记录，自动保存不互相覆盖。'),
      },
      technicalDetails: {
        experimentId: exp.id,
        spaceId: exp.workspace?.spaceId || null,
        ownership: exp.workspace?.ownership || 'unknown',
        readOnly: Boolean(exp.workspace?.readOnly),
        resources: deepClone(resources),
        extra: deepClone(exp.workspace?.technicalDetails || {}),
        reservation: deepClone(exp.reservation || createSchoolReservationFields({ courseId: exp.courseId })),
      },
    };
  }

  async function patchExperiment(experimentId, patch, actionName) {
    const target = state.experiments.find((e) => e.id === experimentId);
    if (target && !belongsToExperiment(target, patch.simSnapshot)) throw new Error('快照与实验环境不匹配。');
    const serverRes = await requestServer('PATCH', `/experiments/${encodeURIComponent(experimentId)}`, patch);
    if (!serverRes.ok && !serverRes.offline) throw new Error(serverRes.data?.message || '保存实验失败。');

    let updated = serverRes.ok && serverRes.data?.experiment ? serverRes.data.experiment : null;
    if (!updated) {
      if (!target) throw new Error('未找到指定的实验记录。');
      const nowIso = new Date().toISOString();
      Object.assign(target, stripSensitive(patch), { updatedAt: nowIso });
      updated = target;
    } else {
      upsertLocalExperiment(updated);
    }

    persistMirror();
    emitChange('env-center:experiment-updated', {
      experiment: deepClone(updated),
      action: actionName,
      offlineFallback: serverRes.offline,
    });
    return { experiment: deepClone(updated), offlineFallback: serverRes.offline };
  }

  async function renameExperiment(experimentId, newName) {
    const cleaned = String(newName || '').trim();
    if (!cleaned) {
      throw new Error('实验名称不能为空。');
    }
    return patchExperiment(experimentId, { name: cleaned, autoNamed: false }, 'rename');
  }

  async function toggleImportant(experimentId, important) {
    const current = state.experiments.find((e) => e.id === experimentId);
    const nextVal = typeof important === 'boolean' ? important : !current?.important;
    return patchExperiment(experimentId, { important: nextVal }, 'toggle-important');
  }

  async function archiveExperiment(experimentId, archived = true) {
    const nextArchived = Boolean(archived);
    const patch = {
      archived: nextArchived,
      status: nextArchived ? EXP_STATUS.ARCHIVED : EXP_STATUS.PRESERVED,
    };
    return patchExperiment(experimentId, patch, nextArchived ? 'archive' : 'unarchive');
  }

  async function hideExperiment(experimentId, hidden = true) {
    return patchExperiment(experimentId, { hidden: Boolean(hidden) }, hidden ? 'hide' : 'unhide');
  }

  async function saveExperimentProgress(experimentId, patch = {}) {
    const safePatch = {};
    if (patch.progress && typeof patch.progress === 'object') {
      const current = state.experiments.find((e) => e.id === experimentId);
      safePatch.progress = { ...(current?.progress || {}), ...patch.progress };
    }
    if (patch.workspace && typeof patch.workspace === 'object') {
      const current = state.experiments.find((e) => e.id === experimentId);
      safePatch.workspace = { ...(current?.workspace || {}), ...patch.workspace };
    }
    if (patch.simSnapshot !== undefined) {
      safePatch.simSnapshot = patch.simSnapshot;
    }
    if (patch.status) {
      safePatch.status = patch.status;
    }
    safePatch.lastAccessedAt = new Date().toISOString();
    return patchExperiment(experimentId, safePatch, 'save-progress');
  }

  async function switchMode(mode, opts = {}) {
    const courseId = String(opts.courseId || 'default-course');
    const episodeId = String(opts.episodeId || 'default-episode');
    const targetMode = String(mode || 'simulation');

    let result;
    if (opts.createNew !== false || getActiveExperiment(courseId, episodeId)?.mode !== targetMode) {
      result = await createExperiment({
        ...opts,
        courseId,
        episodeId,
        mode: targetMode,
        autoSaveCurrent: opts.autoSaveCurrent !== false,
      });
    } else {
      const active = getActiveExperiment(courseId, episodeId);
      if (active) {
        const patched = await patchExperiment(
          active.id,
          { mode: targetMode, modeLabel: resolveModeLabel(courseId, targetMode) },
          'switch-mode'
        );
        result = { experiment: patched.experiment, previousExperiment: active };
      } else {
        result = await createExperiment({ ...opts, courseId, episodeId, mode: targetMode });
      }
    }

    emitChange('env-center:mode-switched', {
      courseId,
      episodeId,
      mode: targetMode,
      experiment: result.experiment,
      previousExperiment: result.previousExperiment,
    });

    return {
      mode: targetMode,
      experiment: result.experiment,
      previousExperiment: result.previousExperiment,
    };
  }

  async function restartStoryOnly(opts = {}) {
    const courseId = String(opts.courseId || 'default-course');
    const episodeId = String(opts.episodeId || 'default-episode');
    let active = opts.experimentId
      ? state.experiments.find((e) => e.id === opts.experimentId)
      : getActiveExperiment(courseId, episodeId);

    if (!active) {
      const created = await createExperiment({ courseId, episodeId, mode: opts.mode });
      active = created.experiment;
    }

    const serverRes = await requestServer('POST', `/experiments/${encodeURIComponent(active.id)}/restart`, {
      kind: 'story-only',
    });

    let updated = serverRes.ok && serverRes.data?.experiment ? serverRes.data.experiment : null;
    if (!updated) {
      const local = state.experiments.find((e) => e.id === active.id);
      if (local) {
        local.progress = {
          ...(local.progress || {}),
          actIndex: 0,
          actTitle: '',
          percent: 0,
        };
        local.updatedAt = new Date().toISOString();
        updated = local;
      } else {
        updated = active;
      }
    } else {
      upsertLocalExperiment(updated);
    }

    persistMirror();
    emitChange('env-center:restart-story', {
      courseId,
      episodeId,
      experiment: deepClone(updated),
      preservesLabData: true,
    });

    return {
      experiment: deepClone(updated),
      preservesLabData: true,
    };
  }

  async function restartExperiment(opts = {}) {
    const courseId = String(opts.courseId || 'default-course');
    const episodeId = String(opts.episodeId || 'default-episode');
    const current = getActiveExperiment(courseId, episodeId);
    const created = await createExperiment({
      ...opts,
      courseId,
      episodeId,
      mode: opts.mode || current?.mode || state.preferences.defaultEnvMode,
      courseTitle: opts.courseTitle || current?.courseTitle,
      episodeTitle: opts.episodeTitle || current?.episodeTitle,
      autoSaveCurrent: true,
    });

    emitChange('env-center:restart-experiment', {
      courseId,
      episodeId,
      experiment: created.experiment,
      previousExperiment: created.previousExperiment,
    });

    return created;
  }

  async function restartWholeLesson(opts = {}) {
    const courseId = String(opts.courseId || 'default-course');
    const episodeId = String(opts.episodeId || 'default-episode');
    const current = getActiveExperiment(courseId, episodeId);
    const created = await createExperiment({
      ...opts,
      courseId,
      episodeId,
      mode: opts.mode || current?.mode || state.preferences.defaultEnvMode,
      courseTitle: opts.courseTitle || current?.courseTitle,
      episodeTitle: opts.episodeTitle || current?.episodeTitle,
      autoSaveCurrent: true,
      progress: {
        actIndex: 0,
        actTitle: '',
        percent: 0,
        completedSteps: [],
        elapsedSeconds: 0,
      },
    });

    emitChange('env-center:restart-lesson', {
      courseId,
      episodeId,
      experiment: created.experiment,
      previousExperiment: created.previousExperiment,
      resetStory: true,
      resetLab: true,
      resetTimer: true,
    });

    return {
      ...created,
      resetStory: true,
      resetLab: true,
      resetTimer: true,
    };
  }

  async function getCleanupPlan(experimentIds = null, opts = {}) {
    const targetIds = Array.isArray(experimentIds) && experimentIds.length > 0
      ? experimentIds
      : null;

    const serverRes = await requestServer('POST', '/cleanup-plan', {
      experimentIds: targetIds,
      courseId: opts.courseId || null,
      episodeId: opts.episodeId || null,
      category: opts.category || 'all',
    });

    if (serverRes.ok && serverRes.data?.plan) {
      return deepClone(serverRes.data.plan);
    }

    // 离线回退：由对应学科适配器或平台通用评估器本地生成只读清理计划
    const scoped = state.experiments.filter((e) => {
      if (targetIds && !targetIds.includes(e.id)) return false;
      if (opts.courseId && e.courseId !== opts.courseId) return false;
      if (opts.episodeId && e.episodeId !== opts.episodeId) return false;
      return true;
    });

    const activeIds = Object.values(state.activeByScope).filter(Boolean);
    const courseId = opts.courseId || scoped[0]?.courseId;
    const adapter = findAdapterForCourse(courseId);
    const plan = adapter && typeof adapter.evaluateCleanupPlan === 'function'
      ? adapter.evaluateCleanupPlan(scoped, { allExperiments: state.experiments, activeExperimentIds: activeIds })
      : evaluateDefaultCleanupPlan(scoped, { allExperiments: state.experiments, activeExperimentIds: activeIds });

    return deepClone({
      ...plan,
      realDeleteEnabled: REAL_DELETE_ENABLED,
    });
  }

  async function executeCleanupSimOrHide(opts = {}) {
    const action = String(opts.action || '');
    const experimentIds = Array.isArray(opts.experimentIds) ? opts.experimentIds : [];

    // 硬安全拦截：禁止任何真实资源删除动作
    if (action !== 'clear_sim_data' && action !== 'hide_history') {
      return {
        ok: false,
        errorCode: 'REAL_DELETE_LOCKED',
        message: '真实实验资源删除功能默认已关闭，仅支持清理教学模拟数据或隐藏历史显示记录。',
        affectedIds: [],
      };
    }

    if (!opts.confirmed) {
      return {
        ok: false,
        errorCode: 'CONFIRMATION_REQUIRED',
        message: '请先确认清理操作后再执行。',
        affectedIds: [],
      };
    }

    const serverRes = await requestServer('POST', '/cleanup-execute', {
      action,
      experimentIds,
      confirmed: true,
    });

    if (serverRes.ok && serverRes.data) {
      await syncFromServer();
      emitChange('env-center:cleanup-executed', {
        action,
        affectedIds: serverRes.data.affectedIds || [],
        result: serverRes.data,
      });
      return deepClone(serverRes.data);
    }

    if (!serverRes.offline && serverRes.data) {
      return deepClone(serverRes.data);
    }

    // 离线回退执行（仅限 A 模拟数据清空 / B 隐藏历史记录）
    const activeSet = new Set(Object.values(state.activeByScope).filter(Boolean));
    const affectedIds = [];
    const skipped = [];

    for (const id of experimentIds) {
      const exp = state.experiments.find((e) => e.id === id);
      if (!exp) continue;
      if (activeSet.has(exp.id) || exp.status === EXP_STATUS.ACTIVE) {
        skipped.push({ id: exp.id, reason: '当前正在使用该实验，已跳过。' });
        continue;
      }
      if (action === 'clear_sim_data') {
        if (exp.mode !== 'simulation') {
          skipped.push({ id: exp.id, reason: '非教学模拟实验，已跳过。' });
          continue;
        }
        exp.simSnapshot = null;
        exp.updatedAt = new Date().toISOString();
        affectedIds.push(exp.id);
      } else if (action === 'hide_history') {
        if (exp.important) {
          skipped.push({ id: exp.id, reason: '已标记为重要实验，已跳过。' });
          continue;
        }
        exp.hidden = true;
        exp.updatedAt = new Date().toISOString();
        affectedIds.push(exp.id);
      }
    }

    persistMirror();
    const result = {
      ok: true,
      action,
      affectedIds,
      skipped,
      offlineFallback: true,
      message: action === 'clear_sim_data'
        ? `已清除 ${affectedIds.length} 条教学模拟数据（未触碰任何真实资源）。`
        : `已隐藏 ${affectedIds.length} 条历史显示记录（真实数据完整保留）。`,
    };

    emitChange('env-center:cleanup-executed', { action, affectedIds, result });
    return result;
  }

  async function getPreferences() {
    const serverRes = await requestServer('GET', '/preferences');
    if (serverRes.ok && serverRes.data?.preferences) {
      state.preferences = {
        ...DEFAULT_ENV_PREFERENCES,
        ...serverRes.data.preferences,
        realResourceDeletionEnabled: false,
      };
      persistMirror();
    }
    return deepClone({
      ...state.preferences,
      realResourceDeletionEnabled: false,
    });
  }

  async function savePreferences(patch = {}) {
    const sanitized = stripSensitive(patch);
    // 永久锁定真实删除开关为 false
    sanitized.realResourceDeletionEnabled = false;

    const next = {
      ...state.preferences,
      ...sanitized,
      realResourceDeletionEnabled: false,
      updatedAt: new Date().toISOString(),
    };

    const serverRes = await requestServer('PATCH', '/preferences', next);
    state.preferences = serverRes.ok && serverRes.data?.preferences
      ? {
          ...DEFAULT_ENV_PREFERENCES,
          ...serverRes.data.preferences,
          realResourceDeletionEnabled: false,
        }
      : next;
    persistMirror();

    emitChange('env-center:preferences-updated', {
      preferences: deepClone(state.preferences),
      offlineFallback: serverRes.offline,
    });

    return deepClone(state.preferences);
  }

  function getSchoolReservationScope() {
    return Object.freeze({
      deploymentMode: 'local-loopback-only',
      schoolServerDeployed: false,
      fields: ['teacherId', 'classId', 'courseId', 'experimentOwner', 'tenantScope'],
      currentScope: createSchoolReservationFields(),
      honestNotice: '当前运行于教师机本机回环模式；学校内网服务器、多教师多班级与统一身份字段已按契约预留，暂未接入校内服务端。',
    });
  }

  function subscribe(eventName, handler) {
    return bus.on(eventName, handler);
  }

  return {
    REAL_DELETE_ENABLED,
    EXP_STATUS,
    EXP_STATUS_LABELS,
    init,
    syncFromServer,
    createExperiment,
    continueExperiment,
    listExperiments,
    getExperimentDetail,
    renameExperiment,
    toggleImportant,
    archiveExperiment,
    hideExperiment,
    saveExperimentProgress,
    switchMode,
    restartStoryOnly,
    restartExperiment,
    restartWholeLesson,
    getCleanupPlan,
    executeCleanupSimOrHide,
    getPreferences,
    savePreferences,
    getActiveExperiment,
    getAdapterLabels,
    getSchoolReservationScope,
    subscribe,
  };
}

export const envCenter = createEnvCenter();
export default envCenter;
