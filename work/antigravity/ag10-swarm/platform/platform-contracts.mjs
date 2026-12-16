/**
 * 星火数科统一虚拟实习平台 · 通用插件化架构契约（AG10 候选核心）
 *
 * 设计铁律：
 * 1. 本模块严禁硬编码任何具体学科（如数据库/SQL Server）业务知识。
 * 2. 课程包、专业软件（SSMS/Python/Java/Net/OS）、实验引擎、开场动画、语音播放均通过注册表插槽解耦。
 * 3. 教师控场严格区分 F7 安静模式（仅静音，不中断操作）与 F8 完全暂停（冻结动画/定时器/自动流转）。
 * 4. 严禁任何“每幕硬性倒计时”机制（依据 PRD v1.3 与 D-003）。
 * 5. 严禁存储真实学生身份、成绩或任何 API Key；语音仅规范阿里云百炼与离线字幕降级，无本地语音推理。
 */

export const PLATFORM_VERSION = '2.0.0-ag10-candidate';
export const ARCHIVE_SCHEMA_VERSION = 5;

/**
 * 互动组件与实验步骤的三种诚实运行类别（严禁将静态/预设冒充沙盒实算）
 */
export const EXECUTION_CATEGORIES = Object.freeze({
  SANDBOX_COMPUTE: 'sandbox-compute',         // [沙盒实时计算] 改输入必得新输出
  TEACHING_SIMULATION: 'teaching-simulation', // [教学模拟与预设推演] 教学流程演示/分步推演
  REAL_ENV_PENDING: 'real-env-pending',       // [SQL Server 真实执行(待实机接入)]
});

export const EXECUTION_CATEGORY_LABELS = Object.freeze({
  [EXECUTION_CATEGORIES.SANDBOX_COMPUTE]: '沙盒实时计算',
  [EXECUTION_CATEGORIES.TEACHING_SIMULATION]: '教学模拟与预设推演',
  [EXECUTION_CATEGORIES.REAL_ENV_PENDING]: '真实环境执行（待实机接入）',
});

/**
 * 通用专业软件扩展槽（跨专业可复用：数据库 / Python / Java / 计算机网络 / 操作系统）
 */
export const DEFAULT_SOFTWARE_SLOTS = Object.freeze([
  {
    slotId: 'ssms',
    domain: 'database',
    displayName: '数据库管理工具（SSMS 扩展槽）',
    accepts: ['.sql', '.bak', '.trn'],
    status: 'slot-reserved',
    referenceModule: 'AG06 public/e24/studio.js（独立演示，尚未正式合入）',
  },
  {
    slotId: 'python-ide',
    domain: 'python',
    displayName: 'Python 研发环境（扩展槽）',
    accepts: ['.py', '.ipynb', '.csv'],
    status: 'slot-reserved',
    referenceModule: '未来课程单独立项',
  },
  {
    slotId: 'java-ide',
    domain: 'java',
    displayName: 'Java 工程开发台（扩展槽）',
    accepts: ['.java', '.xml', '.properties'],
    status: 'slot-reserved',
    referenceModule: '未来课程单独立项',
  },
  {
    slotId: 'net-sim',
    domain: 'network',
    displayName: '网络拓扑与抓包仿真器（扩展槽）',
    accepts: ['.pkt', '.pcap', '.topo.json'],
    status: 'slot-reserved',
    referenceModule: '未来课程单独立项',
  },
  {
    slotId: 'os-lab',
    domain: 'os',
    displayName: '操作系统进程与内存实验台（扩展槽）',
    accepts: ['.c', '.sh', '.trace'],
    status: 'slot-reserved',
    referenceModule: '未来课程单独立项',
  },
]);

/**
 * 禁止写入共享档案与浏览器缓存的敏感字段清单（隐私与安全红线）
 */
const FORBIDDEN_PII_AND_SECRET_KEYS = new Set([
  'studentId',
  'studentName',
  'studentNumber',
  'idCard',
  'phone',
  'realScore',
  'grade',
  'apiKey',
  'DASHSCOPE_API_KEY',
  'DEEPSEEK_API_KEY',
  'password',
  'token',
]);

/**
 * 校验对象树中不含学生真实身份、成绩或 API Key
 */
export function assertNoSensitiveData(payload, pathPrefix = 'root') {
  if (!payload || typeof payload !== 'object') return true;
  if (Array.isArray(payload)) {
    payload.forEach((item, idx) => assertNoSensitiveData(item, `${pathPrefix}[${idx}]`));
    return true;
  }
  for (const [key, value] of Object.entries(payload)) {
    if (FORBIDDEN_PII_AND_SECRET_KEYS.has(key) && value !== null && value !== undefined && value !== '') {
      throw new Error(`[安全拦截] 禁止在平台档案或配置中存储敏感字段: ${pathPrefix}.${key}`);
    }
    if (typeof value === 'string' && /sk-[a-zA-Z0-9]{16,}/.test(value)) {
      throw new Error(`[安全拦截] 检测到疑似明文密钥: ${pathPrefix}.${key}`);
    }
    if (value && typeof value === 'object') {
      assertNoSensitiveData(value, `${pathPrefix}.${key}`);
    }
  }
  return true;
}

/**
 * 严禁每幕硬性倒计时校验（PRD v1.3 / D-003）
 */
export function assertNoHardCountdown(config) {
  if (!config || typeof config !== 'object') return true;
  if (config.hardCountdown === true || config.forceActCountdown === true || config.autoAdvanceOnTimeout === true) {
    throw new Error('[教学契约拒绝] 严禁启用每幕硬性倒计时或超时强制切幕（违反 PRD v1.3 与 D-003）。');
  }
  return true;
}

/**
 * 创建轻量级事件总线（用于跨模块解耦通信，支持按命名空间彻底清理）
 */
export function createEventBus() {
  const listeners = new Map();

  function on(eventName, handler, scope = 'global') {
    if (typeof handler !== 'function') throw new TypeError('handler must be a function');
    if (!listeners.has(eventName)) listeners.set(eventName, new Set());
    const entry = { handler, scope };
    listeners.get(eventName).add(entry);
    return () => listeners.get(eventName)?.delete(entry);
  }

  function emit(eventName, detail) {
    const set = listeners.get(eventName);
    if (!set) return 0;
    let count = 0;
    for (const entry of [...set]) {
      entry.handler(detail);
      count += 1;
    }
    return count;
  }

  function clearScope(scope) {
    if (!scope || scope === 'global') return;
    for (const set of listeners.values()) {
      for (const entry of [...set]) {
        if (entry.scope === scope) set.delete(entry);
      }
    }
  }

  return { on, emit, clearScope };
}

/**
 * 创建统一平台宿主实例（覆盖 11 大通用子系统契约）
 */
export function createPlatformHost(options = {}) {
  const bus = createEventBus();

  // 1. 课程加载与生命周期管理（确保切课零状态污染）
  const coursePackages = new Map();
  let activeCourse = null;
  let activeEpisodeId = null;
  const episodeDisposers = new Set();

  const courses = {
    registerPackage(pkg) {
      if (!pkg?.courseId || !pkg?.title || !Array.isArray(pkg.episodes)) {
        throw new Error('无效课程包：必须包含 courseId、title、episodes[]');
      }
      assertNoHardCountdown(pkg);
      coursePackages.set(pkg.courseId, pkg);
      bus.emit('course:registered', { courseId: pkg.courseId, episodeCount: pkg.episodes.length });
      return pkg;
    },
    listPackages() {
      return [...coursePackages.values()];
    },
    getPackage(courseId) {
      return coursePackages.get(courseId) || null;
    },
    registerEpisodeDisposer(fn) {
      if (typeof fn === 'function') episodeDisposers.add(fn);
    },
    cleanupActiveEpisode(reason = 'switch') {
      for (const dispose of [...episodeDisposers]) {
        try {
          dispose(reason);
        } catch {
          // 单个插件清理异常不得阻塞整体切课隔离
        }
      }
      episodeDisposers.clear();
      bus.clearScope('episode');
      story.dropExpiredQueue(reason);
      animation.stop();
      audio.stopAll();
      bus.emit('episode:cleaned', { episodeId: activeEpisodeId, reason });
    },
    activateEpisode(courseId, episodeId) {
      const pkg = coursePackages.get(courseId);
      if (!pkg) throw new Error(`未注册的课程包: ${courseId}`);
      const ep = pkg.episodes.find((e) => e.id === episodeId);
      if (!ep) throw new Error(`课程 ${courseId} 中不存在课次: ${episodeId}`);
      if (activeEpisodeId) {
        this.cleanupActiveEpisode(`switch:${activeEpisodeId}->${episodeId}`);
      }
      activeCourse = pkg;
      activeEpisodeId = episodeId;
      bus.emit('episode:activated', { courseId, episodeId, episode: ep });
      return ep;
    },
    getActive() {
      return { courseId: activeCourse?.courseId || null, episodeId: activeEpisodeId };
    },
  };

  // 2. 剧情事件与消息队列系统
  const storyQueue = [];
  const jumpInRecaps = new Map();
  const story = {
    registerJumpInRecap(episodeId, recap) {
      jumpInRecaps.set(episodeId, recap);
    },
    getJumpInRecap(episodeId) {
      return jumpInRecaps.get(episodeId) || null;
    },
    enqueueEvent(evt) {
      if (!evt?.id || !evt?.type) throw new Error('剧情事件必须包含 id 与 type');
      storyQueue.push({ ...evt, enqueuedAt: Date.now() });
      bus.emit('story:enqueued', evt);
      return storyQueue.length;
    },
    consumeNext() {
      if (teacherControl.getState().paused) {
        return { blocked: true, reason: 'paused-by-f8', event: null };
      }
      const next = storyQueue.shift() || null;
      if (next) bus.emit('story:consumed', next);
      return { blocked: false, event: next };
    },
    dropExpiredQueue(reason = 'manual') {
      const dropped = storyQueue.length;
      storyQueue.length = 0;
      bus.emit('story:queue-dropped', { dropped, reason });
      return dropped;
    },
    pendingCount() {
      return storyQueue.length;
    },
  };

  // 3. 角色与双主角视角系统（支持课次级在岗约束，如 E24 陆工休假）
  const roleMap = new Map();
  const episodeAbsentRoles = new Map();
  let currentHero = 'chen';
  const roles = {
    registerRole(role) {
      if (!role?.id || !role?.name) throw new Error('角色必须包含 id 与 name');
      roleMap.set(role.id, { ...role });
      return role;
    },
    setEpisodeAbsentRoles(episodeId, absentRoleIds = []) {
      episodeAbsentRoles.set(episodeId, new Set(absentRoleIds));
    },
    isRolePresentInOffice(episodeId, roleId) {
      const absent = episodeAbsentRoles.get(episodeId);
      return !(absent && absent.has(roleId));
    },
    setHero(heroId) {
      currentHero = heroId;
      bus.emit('roles:hero-changed', { heroId });
      return currentHero;
    },
    getHero() {
      return currentHero;
    },
    listRoles() {
      return [...roleMap.values()];
    },
  };

  // 4. 虚拟桌面壳层契约（Win11 企业虚拟办公桌面）
  const windows = new Map();
  let zCounter = 10;
  const desktop = {
    openWindow(winId, meta = {}) {
      zCounter += 1;
      const win = { id: winId, title: meta.title || winId, zIndex: zCounter, minimized: false, ...meta };
      windows.set(winId, win);
      bus.emit('desktop:window-opened', win);
      return win;
    },
    closeWindow(winId) {
      const removed = windows.delete(winId);
      if (removed) bus.emit('desktop:window-closed', { id: winId });
      return removed;
    },
    focusWindow(winId) {
      const win = windows.get(winId);
      if (!win) return null;
      zCounter += 1;
      win.zIndex = zCounter;
      win.minimized = false;
      bus.emit('desktop:window-focused', win);
      return win;
    },
    listWindows() {
      return [...windows.values()].sort((a, b) => a.zIndex - b.zIndex);
    },
    clearWindows() {
      windows.clear();
    },
  };

  // 5. 专业软件注册表（不硬编码数据库，预置 SSMS/Python/Java/Net/OS 扩展槽）
  const softwareRegistry = new Map();
  const extToSoftware = new Map();
  for (const slot of DEFAULT_SOFTWARE_SLOTS) {
    softwareRegistry.set(slot.slotId, { ...slot, registered: false });
  }
  const software = {
    register(descriptor) {
      if (!descriptor?.id || !/^[a-z][a-z0-9-]*$/.test(descriptor.id)) {
        throw new Error(`无效专业软件 ID: ${descriptor?.id}`);
      }
      if (typeof descriptor.mount !== 'function') {
        throw new Error(`专业软件 ${descriptor.id} 必须实现 mount() 方法`);
      }
      const entry = {
        ...descriptor,
        slotId: descriptor.id,
        accepts: Array.isArray(descriptor.accepts) ? descriptor.accepts.map((e) => e.toLowerCase()) : [],
        registered: true,
        status: descriptor.status || 'active',
      };
      softwareRegistry.set(entry.id, entry);
      for (const ext of entry.accepts) {
        extToSoftware.set(ext, entry.id);
      }
      bus.emit('software:registered', { id: entry.id, domain: entry.domain });
      return entry;
    },
    resolveByFileName(fileName) {
      const lower = String(fileName || '').toLowerCase();
      for (const [ext, appId] of extToSoftware.entries()) {
        if (lower.endsWith(ext)) return softwareRegistry.get(appId) || null;
      }
      return null;
    },
    get(id) {
      return softwareRegistry.get(id) || null;
    },
    list() {
      return [...softwareRegistry.values()];
    },
  };

  // 6. 实验运行适配器（严格隔离离线沙盒/教学模拟/待接入真实环境）
  const labAdapters = new Map();
  const labs = {
    registerAdapter(engineId, adapter) {
      if (!engineId || !adapter || typeof adapter.execute !== 'function') {
        throw new Error('实验适配器必须包含 engineId 与 execute()');
      }
      if (adapter.mode === 'real-live-sqlserver' && !options.allowRealSqlServer) {
        throw new Error('[安全红线] AG10 候选平台严禁直接连接真实 SQL Server，仅允许 sandbox 或 teaching-simulation。');
      }
      labAdapters.set(engineId, {
        engineId,
        mode: adapter.mode || EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
        ...adapter,
      });
      return labAdapters.get(engineId);
    },
    getAdapter(engineId) {
      return labAdapters.get(engineId) || null;
    },
    listAdapters() {
      return [...labAdapters.values()];
    },
  };

  // 7. 文件资源与师生隔离服务
  const resources = {
    filterForView(fileList = [], viewMode = 'student') {
      if (viewMode === 'teacher') return [...fileList];
      return fileList.filter((item) => {
        if (!item) return false;
        if (item.isTeacherOnly === true) return false;
        const p = String(item.path || item.name || '').toLowerCase();
        if (p.includes('teacher-guide') || p.includes('teacher-runbook') || p.includes('answer') || p.includes('rubric')) {
          return false;
        }
        return true;
      });
    },
  };

  // 8. 学生实验记录（按作用域分离 story / practice / view，严禁 PII 与密钥）
  const memoryStore = new Map();
  const records = {
    createSnapshot({ courseId, episodeId, mode = 'sandbox', storyState = {}, practiceState = {}, viewState = {} }) {
      const snap = {
        schema: ARCHIVE_SCHEMA_VERSION,
        savedAt: new Date().toISOString(),
        scope: {
          courseId,
          episodeId,
          mode,
          // 学校版预留空槽（本期严禁填写真实学生信息）
          term: null,
          classId: null,
          sectionId: null,
          workspaceId: null,
        },
        story: storyState,
        practice: practiceState,
        view: viewState,
      };
      assertNoSensitiveData(snap);
      return snap;
    },
    save(key, snapshot) {
      assertNoSensitiveData(snapshot);
      memoryStore.set(key, JSON.parse(JSON.stringify(snapshot)));
      return true;
    },
    load(key, expectedCourseId, expectedEpisodeId) {
      const raw = memoryStore.get(key);
      if (!raw) return null;
      if (raw.schema !== ARCHIVE_SCHEMA_VERSION) return null;
      if (expectedCourseId && raw.scope?.courseId !== expectedCourseId) return null;
      if (expectedEpisodeId && raw.scope?.episodeId !== expectedEpisodeId) return null;
      return JSON.parse(JSON.stringify(raw));
    },
    clear(key) {
      memoryStore.delete(key);
    },
  };

  // 9. 教师控场控制器（F7 安静模式 vs F8 完全暂停严格分离，严禁每幕硬性倒计时）
  const controlState = {
    viewMode: 'teacher',      // 'student' | 'teacher'
    quietMode: false,         // F7: 仅静音语音/SFX/IM提醒，不暂停教学与互动操作
    paused: false,            // F8: 完全定格动画/开场/定时器/自动播报
    fontScale: 'normal',      // 'normal' | 'projector' | 'xlarge'
    hardCountdownEnabled: false, // 永久 false，不可开启
  };
  const teacherControl = {
    getState() {
      return { ...controlState };
    },
    setViewMode(mode) {
      if (mode !== 'student' && mode !== 'teacher') throw new Error(`无效视图模式: ${mode}`);
      controlState.viewMode = mode;
      bus.emit('teacher:view-changed', { viewMode: mode });
      return this.getState();
    },
    setQuiet(enabled) {
      controlState.quietMode = Boolean(enabled);
      // 关键：F7 安静绝不改变 F8 暂停状态
      audio.setMuted(controlState.quietMode);
      animation.setQuiet(controlState.quietMode);
      bus.emit('teacher:quiet-changed', { quietMode: controlState.quietMode, paused: controlState.paused });
      return this.getState();
    },
    toggleQuiet() {
      return this.setQuiet(!controlState.quietMode);
    },
    setPaused(enabled) {
      controlState.paused = Boolean(enabled);
      // 关键：F8 完全暂停冻结动画与语音播放，但不篡改 F7 安静开关
      if (controlState.paused) {
        animation.pause();
        audio.pause();
      } else {
        animation.resume();
        audio.resume();
      }
      bus.emit('teacher:pause-changed', { paused: controlState.paused, quietMode: controlState.quietMode });
      return this.getState();
    },
    togglePause() {
      return this.setPaused(!controlState.paused);
    },
    setFontScale(scale) {
      if (!['normal', 'projector', 'xlarge'].includes(scale)) throw new Error(`无效字号档位: ${scale}`);
      controlState.fontScale = scale;
      bus.emit('teacher:font-changed', { fontScale: scale });
      return this.getState();
    },
    configure(cfg) {
      assertNoHardCountdown(cfg);
      if (cfg.viewMode) this.setViewMode(cfg.viewMode);
      if (cfg.fontScale) this.setFontScale(cfg.fontScale);
      return this.getState();
    },
  };

  // 10. 动画与双页开场播放控制器（挂接 window.AG10Openings 或自定义播放器）
  let openingPlayer = null;
  const animation = {
    attachOpeningPlayer(player) {
      openingPlayer = player;
      if (player && controlState.quietMode && typeof player.setQuiet === 'function') {
        player.setQuiet(true);
      }
      if (player && controlState.paused && typeof player.pause === 'function') {
        player.pause();
      }
    },
    pause() {
      if (openingPlayer && typeof openingPlayer.pause === 'function') openingPlayer.pause();
    },
    resume() {
      if (openingPlayer && typeof openingPlayer.resume === 'function') openingPlayer.resume();
    },
    setQuiet(flag) {
      if (openingPlayer && typeof openingPlayer.setQuiet === 'function') openingPlayer.setQuiet(Boolean(flag));
    },
    stop() {
      if (openingPlayer && typeof openingPlayer.destroy === 'function') {
        try {
          openingPlayer.destroy();
        } catch {
          // ignore
        }
      }
      openingPlayer = null;
    },
  };

  // 11. 语音播放与离线字幕降级控制器（仅百炼规范，严禁本地语音推理）
  const audioState = {
    provider: 'alibaba-bailian-tts-only',
    localInferenceAllowed: false,
    muted: false,
    paused: false,
    onlineAvailable: false,
    lastSubtitle: null,
  };
  const audio = {
    getStatus() {
      return { ...audioState };
    },
    setMuted(muted) {
      audioState.muted = Boolean(muted);
      bus.emit('audio:muted-changed', { muted: audioState.muted });
    },
    pause() {
      audioState.paused = true;
      bus.emit('audio:paused', { paused: true });
    },
    resume() {
      audioState.paused = false;
      bus.emit('audio:resumed', { paused: false });
    },
    stopAll() {
      audioState.lastSubtitle = null;
      bus.emit('audio:stopped', {});
    },
    playLine({ lineId, speaker, text, pregeneratedWavUrl = null }) {
      if (audioState.paused) {
        return { mode: 'blocked-paused', lineId, subtitle: text };
      }
      audioState.lastSubtitle = { lineId, speaker, text };
      if (audioState.muted) {
        bus.emit('audio:subtitle', { lineId, speaker, text, reason: 'quiet-f7' });
        return { mode: 'subtitle-quiet-f7', lineId, subtitle: text };
      }
      if (pregeneratedWavUrl) {
        bus.emit('audio:play-wav', { lineId, speaker, text, url: pregeneratedWavUrl });
        return { mode: 'pregenerated-wav', lineId, url: pregeneratedWavUrl, subtitle: text };
      }
      // 离线或未合成时自动降级为字幕（严禁本地语音推理或非百炼 TTS）
      bus.emit('audio:subtitle', { lineId, speaker, text, reason: 'offline-fallback' });
      return { mode: 'subtitle-offline-fallback', lineId, subtitle: text };
    },
  };

  return {
    version: PLATFORM_VERSION,
    bus,
    courses,
    story,
    roles,
    desktop,
    software,
    labs,
    resources,
    records,
    teacherControl,
    animation,
    audio,
  };
}
