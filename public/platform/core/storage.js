/**
 * AG11 全平台克制存档管理器（原生 ESM，localStorage + 内存回退）
 * 严格隔离：
 *   - 平台偏好：ag11:prefs
 *   - 课程设置：ag11:course:<courseId>:settings
 *   - 单课正式存档：ag11:save:official:<courseId>:<epId>
 *   - 单课预演存档：ag11:save:rehearsal:<courseId>:<epId>
 *   - 最近授课指针：ag11:last-official
 * 严禁写入明文密钥或学生个人隐私信息。
 */

export const STORAGE_SCHEMA_VERSION = 1;

export const KEYS = Object.freeze({
  PREFS: 'ag11:prefs',
  LAST_OFFICIAL: 'ag11:last-official',
  courseSettings: (courseId) => `ag11:course:${sanitizeSegment(courseId)}:settings`,
  officialSave: (courseId, epId) => `ag11:save:official:${sanitizeSegment(courseId)}:${sanitizeSegment(epId)}`,
  rehearsalSave: (courseId, epId) => `ag11:save:rehearsal:${sanitizeSegment(courseId)}:${sanitizeSegment(epId)}`,
});

export const DEFAULT_PREFS = Object.freeze({
  schemaVersion: STORAGE_SCHEMA_VERSION,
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
});

const FORBIDDEN_KEY_PATTERN = /(api[_-]?key|secret|access[_-]?token|password|passwd|credential|student[_-]?id|student[_-]?name|id[_-]?card|phone|mobile|score|grade)/i;
const FORBIDDEN_VALUE_SECRET_RE = /(?:sk-[a-zA-Z0-9_-]{16,}|Bearer\s+[a-zA-Z0-9._-]{16,}|(?:api[_-]?key|dashscope_api_key|deepseek_api_key)\s*[:=]\s*[^\s,"']+)/gi;

function sanitizeSegment(val) {
  return String(val ?? 'unknown').replace(/[^a-zA-Z0-9_-]/g, '_');
}

function stripSensitive(value, depth = 0) {
  if (depth > 8 || value === null || value === undefined) return value;
  if (typeof value === 'string') {
    return value.replace(FORBIDDEN_VALUE_SECRET_RE, '[已脱敏]');
  }
  if (typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    return value.map((item) => stripSensitive(item, depth + 1));
  }
  const clean = {};
  for (const [k, v] of Object.entries(value)) {
    if (FORBIDDEN_KEY_PATTERN.test(k)) continue;
    clean[k] = stripSensitive(v, depth + 1);
  }
  return clean;
}

function createMemoryBacking() {
  const map = new Map();
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
    removeItem(k) {
      map.delete(k);
    },
    keys() {
      return Array.from(map.keys());
    },
  };
}

function resolveBacking(customBacking) {
  if (customBacking) return customBacking;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const probeKey = '__ag11_probe__';
      window.localStorage.setItem(probeKey, '1');
      window.localStorage.removeItem(probeKey);
      return {
        getItem: (k) => window.localStorage.getItem(k),
        setItem: (k, v) => window.localStorage.setItem(k, v),
        removeItem: (k) => window.localStorage.removeItem(k),
        keys: () => Object.keys(window.localStorage),
      };
    }
  } catch (_) {
    // 浏览器隐私模式或受限环境自动回退内存存储
  }
  return createMemoryBacking();
}

export function createStorageManager(customBacking) {
  const backing = resolveBacking(customBacking);

  function readJson(key) {
    try {
      const raw = backing.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function writeJson(key, data) {
    const safe = stripSensitive(data);
    try {
      backing.setItem(key, JSON.stringify(safe));
      return true;
    } catch (_) {
      return false;
    }
  }

  function getPrefs() {
    const stored = readJson(KEYS.PREFS);
    if (!stored) return { ...DEFAULT_PREFS };
    return {
      ...DEFAULT_PREFS,
      ...stored,
      schemaVersion: stored.schemaVersion ?? STORAGE_SCHEMA_VERSION,
    };
  }

  function setPrefs(patch) {
    const next = {
      ...getPrefs(),
      ...stripSensitive(patch || {}),
      schemaVersion: STORAGE_SCHEMA_VERSION,
      updatedAt: new Date().toISOString(),
    };
    writeJson(KEYS.PREFS, next);
    return next;
  }

  function resetPrefs() {
    const next = { ...DEFAULT_PREFS, updatedAt: new Date().toISOString() };
    writeJson(KEYS.PREFS, next);
    return next;
  }

  function getCourseSettings(courseId) {
    const stored = readJson(KEYS.courseSettings(courseId));
    return {
      schemaVersion: stored?.schemaVersion ?? STORAGE_SCHEMA_VERSION,
      courseId,
      runMode: stored?.runMode ?? null,
      classId: stored?.classId ?? null,
      term: stored?.term ?? null,
      schoolServer: stored?.schoolServer ?? null,
      extra: stored?.extra ?? {},
    };
  }

  function setCourseSettings(courseId, patch) {
    const current = getCourseSettings(courseId);
    const next = {
      ...current,
      ...stripSensitive(patch || {}),
      courseId,
      schemaVersion: STORAGE_SCHEMA_VERSION,
      updatedAt: new Date().toISOString(),
    };
    writeJson(KEYS.courseSettings(courseId), next);
    return next;
  }

  function normalizeSaveRecord(raw, expectedCourseId, expectedEpId, mode) {
    if (!raw || typeof raw !== 'object') return null;
    // 严格防止跨课程、跨课次串档
    if (raw.courseId && raw.courseId !== expectedCourseId) return null;
    if (raw.epId && raw.epId !== expectedEpId) return null;
    return {
      schemaVersion: raw.schemaVersion ?? 0,
      courseId: expectedCourseId,
      epId: expectedEpId,
      mode,
      updatedAt: raw.updatedAt || null,
      stageIndex: Number.isFinite(raw.stageIndex) ? raw.stageIndex : 0,
      stageTitle: raw.stageTitle || '',
      elapsedSeconds: Number.isFinite(raw.elapsedSeconds) ? raw.elapsedSeconds : 0,
      classId: raw.classId ?? null,
      term: raw.term ?? null,
      schoolServer: raw.schoolServer ?? null,
      snapshot: raw.snapshot && typeof raw.snapshot === 'object' ? raw.snapshot : {},
      legacyCompatible: (raw.schemaVersion ?? 0) < STORAGE_SCHEMA_VERSION,
    };
  }

  // Keep the legacy key intact. A pointer selects the latest named experiment
  // for hall callers that don't pass a scope. Explicit reads never fall through.
  function officialKey(courseId, epId, scope) {
    const base = KEYS.officialSave(courseId, epId);
    return scope ? base + ':experiment:' + encodeURIComponent(scope) : base;
  }

  function getOfficialSave(courseId, epId, scope = undefined) {
    const base = KEYS.officialSave(courseId, epId);
    const id = scope === undefined ? readJson(base + ':selected') : scope;
    let raw = readJson(officialKey(courseId, epId, id));
    if (!raw && id) {
      const legacy = readJson(base);
      if (legacy?.classId === id) raw = legacy;
    }
    return normalizeSaveRecord(raw, courseId, epId, 'official');
  }

  function saveOfficial(courseId, epId, snapshot, meta = {}) {
    const scope = meta.classId || null;
    const prev = getOfficialSave(courseId, epId, scope);
    const now = new Date().toISOString();
    const record = {
      schemaVersion: STORAGE_SCHEMA_VERSION,
      courseId,
      epId,
      mode: 'official',
      updatedAt: now,
      stageIndex: Number.isFinite(meta.stageIndex) ? meta.stageIndex : (prev?.stageIndex ?? 0),
      stageTitle: meta.stageTitle ?? prev?.stageTitle ?? '',
      elapsedSeconds: Number.isFinite(meta.elapsedSeconds) ? meta.elapsedSeconds : (prev?.elapsedSeconds ?? 0),
      classId: meta.classId ?? prev?.classId ?? null,
      term: meta.term ?? prev?.term ?? null,
      schoolServer: meta.schoolServer ?? prev?.schoolServer ?? null,
      snapshot: stripSensitive(snapshot || {}),
    };
    const base = KEYS.officialSave(courseId, epId);
    if (!writeJson(officialKey(courseId, epId, scope), record)) return null;
    if (scope) writeJson(base + ':selected', scope);
    else backing.removeItem(base + ':selected');
    writeJson(KEYS.LAST_OFFICIAL, {
      schemaVersion: STORAGE_SCHEMA_VERSION,
      courseId,
      epId,
      courseTitle: meta.courseTitle || '',
      episodeTitle: meta.episodeTitle || '',
      stageIndex: record.stageIndex,
      stageTitle: record.stageTitle,
      updatedAt: now,
    });
    return record;
  }

  function clearOfficialSave(courseId, epId, scope = undefined) {
    const base = KEYS.officialSave(courseId, epId);
    const selected = readJson(base + ':selected');
    const id = scope === undefined ? selected : scope;
    backing.removeItem(officialKey(courseId, epId, id));
    if (id !== selected) return;
    backing.removeItem(base + ':selected');
    const last = readJson(KEYS.LAST_OFFICIAL);
    if (last && last.courseId === courseId && last.epId === epId) {
      backing.removeItem(KEYS.LAST_OFFICIAL);
    }
  }

  function getRehearsalSave(courseId, epId) {
    const raw = readJson(KEYS.rehearsalSave(courseId, epId));
    return normalizeSaveRecord(raw, courseId, epId, 'rehearsal');
  }

  function saveRehearsal(courseId, epId, snapshot, meta = {}) {
    // 预演存档绝不写入 officialSave 与 last-official
    const prev = getRehearsalSave(courseId, epId);
    const now = new Date().toISOString();
    const record = {
      schemaVersion: STORAGE_SCHEMA_VERSION,
      courseId,
      epId,
      mode: 'rehearsal',
      updatedAt: now,
      stageIndex: Number.isFinite(meta.stageIndex) ? meta.stageIndex : (prev?.stageIndex ?? 0),
      stageTitle: meta.stageTitle ?? prev?.stageTitle ?? '',
      elapsedSeconds: Number.isFinite(meta.elapsedSeconds) ? meta.elapsedSeconds : (prev?.elapsedSeconds ?? 0),
      classId: meta.classId ?? prev?.classId ?? null,
      term: meta.term ?? prev?.term ?? null,
      schoolServer: meta.schoolServer ?? prev?.schoolServer ?? null,
      snapshot: stripSensitive(snapshot || {}),
    };
    writeJson(KEYS.rehearsalSave(courseId, epId), record);
    return record;
  }

  function clearRehearsalSave(courseId, epId) {
    backing.removeItem(KEYS.rehearsalSave(courseId, epId));
  }

  function getLastOfficial() {
    const raw = readJson(KEYS.LAST_OFFICIAL);
    if (!raw || !raw.courseId || !raw.epId) return null;
    // 核验对应正式存档仍存在
    const save = getOfficialSave(raw.courseId, raw.epId);
    if (!save) return null;
    return {
      ...raw,
      save,
    };
  }

  function clearLastOfficial() {
    backing.removeItem(KEYS.LAST_OFFICIAL);
  }

  function getEpisodeStatus(courseId, epId) {
    const official = getOfficialSave(courseId, epId);
    const rehearsal = getRehearsalSave(courseId, epId);
    let label = '未开始';
    let status = 'unstarted';
    if (official) {
      label = '进行中';
      status = 'in-progress';
    } else if (rehearsal) {
      label = '已演练';
      status = 'rehearsed';
    }
    return {
      status,
      label,
      hasOfficial: Boolean(official),
      hasRehearsal: Boolean(rehearsal),
      officialUpdatedAt: official?.updatedAt || null,
      rehearsalUpdatedAt: rehearsal?.updatedAt || null,
      official,
      rehearsal,
    };
  }

  function listSavesForCourse(courseId) {
    const prefixOff = `ag11:save:official:${sanitizeSegment(courseId)}:`;
    const prefixReh = `ag11:save:rehearsal:${sanitizeSegment(courseId)}:`;
    const official = {};
    const rehearsal = {};
    for (const k of backing.keys()) {
      if (k.startsWith(prefixOff)) {
        const epId = k.slice(prefixOff.length);
        const rec = getOfficialSave(courseId, epId);
        if (rec) official[epId] = rec;
      } else if (k.startsWith(prefixReh)) {
        const epId = k.slice(prefixReh.length);
        const rec = getRehearsalSave(courseId, epId);
        if (rec) rehearsal[epId] = rec;
      }
    }
    return { official, rehearsal };
  }

  function exportHandoffBundle({ courseId, epId, mode = 'official', handoff = {} } = {}) {
    const save = mode === 'rehearsal'
      ? getRehearsalSave(courseId, epId)
      : getOfficialSave(courseId, epId);
    return stripSensitive({
      schemaVersion: STORAGE_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      courseId,
      episodeId: epId,
      mode,
      schoolReservationScope: {
        term: save?.term ?? null,
        classId: save?.classId ?? null,
        workspaceId: null,
      },
      progress: save ? {
        stageIndex: save.stageIndex,
        stageTitle: save.stageTitle,
        elapsedSeconds: save.elapsedSeconds,
        updatedAt: save.updatedAt,
      } : null,
      handoff,
    });
  }

  return {
    SCHEMA_VERSION: STORAGE_SCHEMA_VERSION,
    KEYS,
    getPrefs,
    setPrefs,
    resetPrefs,
    getCourseSettings,
    setCourseSettings,
    getOfficialSave,
    saveOfficial,
    clearOfficialSave,
    getRehearsalSave,
    saveRehearsal,
    clearRehearsalSave,
    getLastOfficial,
    clearLastOfficial,
    getEpisodeStatus,
    listSavesForCourse,
    exportHandoffBundle,
  };
}

export const storage = createStorageManager();
export default storage;
