/**
 * 星火数科数据库篇 · AG14 受控后端真实 SQL 适配与安全门禁模块
 * 文件：public/platform/server/db-adapter.mjs（db-sql-engine 独占）
 * 严格对齐 LESSON_CONTRACT_V1.md §5.2 #7、§6 与 AG14.md §六。
 *
 * 【绝对安全红线】：
 * 1. 硬编码拒绝任何对受保护五库（XiangNong_Lab、XiangNong_Lab_Full、XiangNong_Lab_Diff、
 *    XiangNong_Lab_Time、XN24_01）及 XiangNong_Lab* 前缀、系统库（master/model/msdb/tempdb）的
 *    写入、建表、改表、删表、备份覆盖、改标记、改权限或 99 清理操作！
 * 2. 写操作仅认归属明确的白名单测试/课级前缀（XH24_T* / XN24_S* / XN_E##_* / StudentLab_E##_*）。
 * 3. 默认离线安全模式（allowLiveSql = false），绝不擅自连接教师机 SQL Server，绝不伪造“实库已通过”。
 * 4. 绝不执行前端传来的任意系统命令、无边界路径或高危存储过程（xp_cmdshell / sp_configure / OPENROWSET）。
 * 5. 配合 F8 课堂暂停：暂停后立即拒绝新提交（PAUSED_REJECT_NEW），允许已提交在途 SQL 完成并在恢复时同步结果。
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  EXECUTION_CATEGORIES,
  PROTECTED_LEGACY_DBS,
  SYSTEM_DBS,
  LESSON_LIVE_SQL_APPLICABILITY,
  isProtectedLegacyDb,
  isSystemDb,
  withExecutionEnvelope,
} from '../plugins/database/modes.mjs';

const PROTECTED_PREFIX_RE = /^xiangnong_lab(?:$|[_-])/i;
const OWNED_WRITABLE_DB_RE = /^(?:XH24_T[A-Z0-9_]{1,40}|XN24_S[1-9]\d{0,3}|XN_E(?:0[1-9]|1\d|2[0-4])_[A-Za-z0-9_]{1,32}|StudentLab_E(?:0[1-9]|1\d|2[0-4])_[A-Za-z0-9_]{1,32})$/i;

// 禁止前端提交的任意宿主机命令、高危扩展过程与 99 清理特征
const FORBIDDEN_HOST_SQL_RE = /\b(?:xp_cmdshell|sp_OACreate|sp_OAMethod|sp_configure|RECONFIGURE|OPENROWSET|OPENDATASOURCE|BULK\s+INSERT|SHUTDOWN|DBCC\s+WRITEPAGE|xp_regwrite|xp_dirtree|xp_fileexist)\b/i;
const WRITE_SQL_RE = /\b(?:CREATE|ALTER|DROP|INSERT|UPDATE|DELETE|TRUNCATE|MERGE|GRANT|REVOKE|DENY|BACKUP|RESTORE|EXEC\s+sys\.sp_addextendedproperty|EXEC\s+sys\.sp_updateextendedproperty|EXEC\s+sys\.sp_dropextendedproperty)\b/i;
const PROTECTED_REF_IN_SQL_RE = /\b(?:XiangNong_Lab(?:_Full|_Diff|_Time)?|XN24_01)\b/i;

const APPROVED_BACKUP_EXT = new Set(['.bak', '.trn']);
const CLASSROOM_BACKUP_FILE_RE = /^(?:XiangNong_Lab|XN24_01|XN24_S[1-9]\d{0,3}|XH24_T[A-Z0-9_]+|XN_E(?:0[1-9]|1\d|2[0-4])_[A-Za-z0-9_]+)(?:[._-][A-Za-z0-9._\-\u4e00-\u9fff]{1,64})?\.(?:bak|trn)$/i;

/**
 * 课堂报错脱敏：去除宿主机绝对路径、连接串、登录名和任何疑似 API Key
 */
export function sanitizeDbErrorMessage(rawMessage) {
  let msg = String(rawMessage || '数据库操作未能完成。');
  msg = msg.replace(/sk-[A-Za-z0-9_-]{8,}/g, '[已脱敏密钥]');
  msg = msg.replace(/(?:Server|Data Source|User ID|Password|Pwd)\s*=\s*[^;]+/gi, '[已脱敏连接参数]');
  if (/[A-Za-z]:\\(?:Users|Windows|Program Files)\\/i.test(msg)) {
    if (/access is denied|拒绝访问|EACCES|EPERM/i.test(msg)) {
      return '当前账号缺少目标目录读取权限，请检查课堂目录权限。';
    }
    if (/ENOENT|cannot find|找不到|不存在/i.test(msg)) {
      return '找不到指定的课堂目录或备份文件，请刷新清单核对。';
    }
    return '本机环境返回系统路径异常，已脱敏拦截；请核对实例配置或切换模拟模式。';
  }
  return msg;
}

/**
 * 校验目标数据库归属与读写权限
 */
export function evaluateDatabaseAccess(dbName, { write = false, episodeId = '' } = {}) {
  const clean = String(dbName || '').trim().replace(/^\[|\]$/g, '');
  if (!clean) {
    return {
      allowed: false,
      status: 'unowned_db',
      code: 'EMPTY_TARGET_DB',
      message: '目标数据库名为空，请指定明确归属的课级练习库（如 XH24_T_E10_01 或 XN_E10_01）。',
    };
  }

  // 1. 绝对保护既有五库与 XiangNong_Lab* 前缀
  if (isProtectedLegacyDb(clean) || PROTECTED_PREFIX_RE.test(clean)) {
    if (write) {
      return {
        allowed: false,
        status: 'legacy_readonly',
        code: 'PROTECTED_LEGACY_DB_WRITE_DENIED',
        message: `【绝对安全红线拦截】"${clean}" 属于受保护既有实验库，已锁定只读保护！严禁写入、建表、覆盖、改标记、改权限或清理。`,
      };
    }
    return {
      allowed: true,
      readOnly: true,
      status: 'legacy_readonly',
      code: 'LEGACY_DB_READONLY',
      message: `提示：同名既有库 "${clean}" 处于只读保护状态，仅允许只读核查。`,
    };
  }

  // 2. 系统库保护
  if (isSystemDb(clean)) {
    if (write) {
      return {
        allowed: false,
        status: 'system_readonly',
        code: 'SYSTEM_DB_WRITE_DENIED',
        message: `【安全守卫拦截】严禁在系统库 "${clean}" 中执行写入、建表或修改操作！请先切换至独立练习库。`,
      };
    }
    return {
      allowed: true,
      readOnly: true,
      status: 'system_readonly',
      code: 'SYSTEM_DB_READONLY',
      message: `系统库 "${clean}" 仅允许受控只读元数据查询。`,
    };
  }

  // 3. 写操作强制白名单归属门禁
  if (write) {
    if (!OWNED_WRITABLE_DB_RE.test(clean)) {
      return {
        allowed: false,
        status: 'unowned_db',
        code: 'UNOWNED_DB_WRITE_DENIED',
        message: `【归属门禁拦截】数据库 "${clean}" 不符合允许写入的隔离前缀规范（XH24_T* / XN24_S* / XN_E##_* / StudentLab_E##_*），归属不明，拒绝写入！`,
      };
    }
    // 若指定课次且数据库名含课次段，校验跨课串库
    const epNorm = String(episodeId || '').toUpperCase();
    const dbEpMatch = /_(E(?:0[1-9]|1\d|2[0-4]))_/i.exec(clean);
    if (epNorm && dbEpMatch && dbEpMatch[1].toUpperCase() !== epNorm) {
      return {
        allowed: false,
        status: 'lesson_mismatch',
        code: 'CROSS_LESSON_DB_DENIED',
        message: `【课级隔离拦截】当前课次为 ${epNorm}，禁止写入归属于 ${dbEpMatch[1].toUpperCase()} 的独立库 "${clean}"！`,
      };
    }
  }

  return {
    allowed: true,
    readOnly: false,
    status: 'owned_writable',
    code: 'OWNERSHIP_VERIFIED',
    message: `独立练习库 "${clean}" 归属核验通过。`,
  };
}

/**
 * 扫描 SQL 文本，拦截任何高危系统命令、99 清理特征或对保护五库的写操作
 */
export function inspectSqlSafety(sqlText, { targetDb = '', episodeId = '', action = 'query' } = {}) {
  const sql = String(sqlText || '').trim();
  if (!sql) {
    return { ok: false, code: 'EMPTY_SQL', message: 'SQL 语句为空。' };
  }
  if (FORBIDDEN_HOST_SQL_RE.test(sql)) {
    return {
      ok: false,
      code: 'FORBIDDEN_HOST_COMMAND',
      message: '【安全门禁拦截】检测到禁止的宿主机命令或高危系统过程（如 xp_cmdshell / sp_configure / OPENROWSET），已拒绝执行！',
    };
  }
  if (/99-教师专用清理|DROP\s+DATABASE\s+\[?(?:XiangNong_Lab|XN24_01|master|model|msdb|tempdb)/i.test(sql)) {
    return {
      ok: false,
      code: 'PROTECTED_CLEANUP_FORBIDDEN',
      message: '【绝对安全红线拦截】严禁执行 99 清理脚本或删除受保护五库/系统库！',
    };
  }

  const isWrite = action === 'write' || WRITE_SQL_RE.test(sql);

  // 检查 SQL 内部是否显式 USE 或操作了受保护五库
  if (isWrite && PROTECTED_REF_IN_SQL_RE.test(sql)) {
    return {
      ok: false,
      code: 'PROTECTED_LEGACY_DB_SQL_REF_DENIED',
      message: '【绝对安全红线拦截】SQL 中包含对受保护既有五库（XiangNong_Lab* / XN24_01）的写/DDL/备份/权限引用，已拒绝执行！',
    };
  }

  const dbAccess = evaluateDatabaseAccess(targetDb, { write: isWrite, episodeId });
  if (!dbAccess.allowed) {
    return { ok: false, code: dbAccess.code, status: dbAccess.status, message: dbAccess.message };
  }

  // 检查课次是否允许写操作（如 E08 仅限只读诊断）
  const epNorm = String(episodeId || '').toUpperCase();
  const lessonMeta = LESSON_LIVE_SQL_APPLICABILITY[epNorm];
  if (isWrite && lessonMeta && lessonMeta.allowWriteOps === false) {
    return {
      ok: false,
      code: 'LESSON_READONLY_ONLY',
      message: `【课级门禁拦截】${epNorm} 在真实环境中仅允许只读诊断与查询，禁止执行写操作。`,
    };
  }

  return { ok: true, isWrite, dbAccess };
}

/**
 * 路径收口：验证目标目录或文件严格位于获准根目录内，并区分无权限/缺失/空目录/正常
 */
function inspectApprovedDirectory(rootDir, subDir = '', io = fs) {
  if (!rootDir || typeof rootDir !== 'string') {
    return {
      ok: false,
      status: 'not_configured',
      code: 'BACKUP_ROOT_NOT_CONFIGURED',
      message: '尚未配置获准的本机备份目录；模拟模式下仅展示虚拟练习路径（V:\\星火实训\\Backup\\）。',
      files: [],
    };
  }

  // 禁止路径穿越字符
  if (subDir && (subDir.includes('..') || /[<>:"|?*\0]/.test(subDir))) {
    return {
      ok: false,
      status: 'path_escape_denied',
      code: 'PATH_TRAVERSAL_DENIED',
      message: '【路径门禁拦截】禁止访问超出获准目录范围的任意路径！',
      files: [],
    };
  }

  let realRoot;
  try {
    const st = io.lstatSync(rootDir);
    if (st.isSymbolicLink?.() || !st.isDirectory()) {
      return { ok: false, status: 'no_permission', code: 'SYMLINK_REJECTED', message: '获准目录不可为符号链接或非目录对象。', files: [] };
    }
    realRoot = io.realpathSync(rootDir);
  } catch (e) {
    if (e?.code === 'EACCES' || e?.code === 'EPERM') {
      return { ok: false, status: 'no_permission', code: 'DIR_NO_PERMISSION', message: '当前账号缺少获准目录的读取权限（无权限）。', files: [] };
    }
    return { ok: false, status: 'missing_dir', code: 'DIR_NOT_FOUND', message: '获准目录不存在或尚未初始化。', files: [] };
  }

  const targetDir = subDir ? path.resolve(realRoot, subDir) : realRoot;
  if (targetDir !== realRoot && !targetDir.startsWith(realRoot + path.sep)) {
    return { ok: false, status: 'path_escape_denied', code: 'PATH_OUTSIDE_ROOT', message: '目标子目录超出获准根目录范围，已拒绝访问。', files: [] };
  }

  let entries;
  try {
    const realTarget = io.realpathSync(targetDir);
    if (realTarget !== realRoot && !realTarget.startsWith(realRoot + path.sep)) {
      return { ok: false, status: 'path_escape_denied', code: 'REALPATH_OUTSIDE_ROOT', message: '解析后路径超出获准目录范围，已拒绝访问。', files: [] };
    }
    entries = io.readdirSync(realTarget);
  } catch (e) {
    if (e?.code === 'EACCES' || e?.code === 'EPERM') {
      return { ok: false, status: 'no_permission', code: 'DIR_NO_PERMISSION', message: '当前账号无权读取该目录内容（权限不足）。', files: [] };
    }
    return { ok: false, status: 'missing_dir', code: 'DIR_NOT_FOUND', message: '指定子目录不存在。', files: [] };
  }

  const files = [];
  for (const raw of entries) {
    const name = typeof raw === 'string' ? raw : raw?.name;
    if (!name) continue;
    const ext = path.extname(name).toLowerCase();
    if (!APPROVED_BACKUP_EXT.has(ext) || !CLASSROOM_BACKUP_FILE_RE.test(name)) continue;
    const full = path.join(targetDir, name);
    try {
      const st = io.lstatSync(full);
      if (st.isSymbolicLink?.() || !st.isFile()) continue;
      const isProtectedFile = /^(?:XiangNong_Lab|XN24_01)(?:[._-]|\.)/i.test(name);
      files.push({
        name,
        displayPath: `获准备份目录\\${subDir ? subDir + '\\' : ''}${name}`,
        ext,
        bytes: st.size,
        modifiedAt: st.mtime ? st.mtime.toISOString() : '',
        readOnly: true,
        isProtectedLegacy: isProtectedFile,
        status: st.size > 0 ? 'ok' : 'empty_file',
      });
    } catch { /* 跳过不可读条目 */ }
  }

  if (files.length === 0) {
    return {
      ok: true,
      status: 'empty_dir',
      code: 'DIR_GENUINELY_EMPTY',
      message: '获准目录存在且可读，但目录确实为空（0 个受识别的课堂备份文件）。',
      files: [],
    };
  }

  return {
    ok: true,
    status: 'ok',
    code: 'FILES_VERIFIED',
    message: `已核实 ${files.length} 个受识别的课堂备份文件（受保护旧备份已标为只读）。`,
    files,
  };
}

/**
 * 受控离线测试替身执行器工厂（R2-05：覆盖连接成功 / 拒绝 / 超时 / 权限不足 / F8 在途完成）
 * 严格约束：离线测试替身绝不连接真实 SQL Server，且返回永远标记 isTestDouble=true，绝不冒充“SQL Server 实测”！
 */
export function createOfflineTestDoubleExecutor(scenario = 'connected_ok', opts = {}) {
  let pendingResolve = null;
  const executor = async (req = {}) => {
    if (scenario === 'connection_refused') {
      const err = new Error('SQL Server 实例拒绝连接（ECONNREFUSED / 服务未启动，离线测试替身）。');
      err.code = 'LIVE_CONNECTION_REFUSED';
      throw err;
    }
    if (scenario === 'permission_denied') {
      const err = new Error('消息 18456：当前登录身份缺少目标库访问权限（离线测试替身）。');
      err.code = 'LIVE_PERMISSION_DENIED';
      throw err;
    }
    if (scenario === 'timeout') {
      const delayMs = Number(opts.delayMs || 120);
      await new Promise((r) => setTimeout(r, delayMs));
      return { ok: true, results: [], messages: [{ kind: 'info', text: 'slow-finished' }] };
    }
    if (scenario === 'in_flight_slow') {
      if (req.kind === 'preflight') {
        return { ok: true, targetDb: req.targetDb, message: '受控测试替身前置检查通过（非真实 SQL Server）。' };
      }
      return new Promise((resolve) => {
        pendingResolve = () => resolve({
          ok: true,
          results: [{ columns: ['JobId', 'SqlLen'], rows: [[req.jobId || 'job', String(req.sql || '').length]] }],
          messages: [{ kind: 'info', text: '受控测试替身在途 SQL 已自然完成（非真实 SQL Server）。' }],
        });
      });
    }
    // connected_ok
    if (req.kind === 'preflight') {
      return { ok: true, targetDb: req.targetDb, message: '受控测试替身连接检查通过（离线测试替身，非真实 SQL Server）。' };
    }
    return {
      ok: true,
      results: [{ columns: ['EchoDb', 'SqlLength'], rows: [[req.targetDb || 'XH24_T_TEST', String(req.sql || '').length]] }],
      messages: [{ kind: 'info', text: '受控测试替身执行完成（仅用于离线链路核验，非真实 SQL Server 实测）。' }],
    };
  };
  executor.executorKind = 'offline-test-double';
  executor.scenario = scenario;
  executor.completeInFlight = () => {
    if (typeof pendingResolve === 'function') {
      const fn = pendingResolve;
      pendingResolve = null;
      fn();
      return true;
    }
    return false;
  };
  return executor;
}

/**
 * 创建受控后端数据库适配器实例（对齐 LESSON_CONTRACT_V1.md §5.2 #7 与 AG14-R2 §R2-05）
 * @param {object} options
 * @param {boolean} [options.allowLiveSql=false] - 默认严格关闭，严禁擅自连接教师机 SQL Server
 * @param {string} [options.approvedBackupRoot=''] - 获准只读扫描的备份根目录
 * @param {Function} [options.authorizeLiveTarget] - 服务端同步核验实验、课次、目标库与本次操作，明确返回 true 才放行实库
 * @param {Function} [options.liveExecutor=null] - 受控实库或测试替身执行器（仅在 allowLiveSql=true 时调用）
 * @param {string} [options.liveExecutorKind] - 'none' | 'offline-test-double' | 'controlled-live'
 * @param {number} [options.timeoutMs=15000] - 受控执行超时上限（毫秒）
 * @param {object} [options.io=fs] - 可注入文件系统用于受控单测
 */
export function createDbAdapter(options = {}) {
  let allowLiveSql = Boolean(options.allowLiveSql);
  const approvedBackupRoot = options.approvedBackupRoot ? String(options.approvedBackupRoot) : '';
  let liveExecutor = typeof options.liveExecutor === 'function' ? options.liveExecutor : null;
  let liveExecutorKind = liveExecutor
    ? (options.liveExecutorKind || liveExecutor.executorKind || 'controlled-live')
    : 'none';
  const defaultTimeoutMs = Math.max(20, Number(options.timeoutMs || 15000));
  const io = options.io || fs;

  /** @type {Set<string>} */
  const pausedSessions = new Set();
  /** @type {Map<string, Set<string>>} */
  const inFlightBySession = new Map();
  /** @type {Map<string, Array<object>>} */
  const completedWhilePaused = new Map();
  let jobSeq = 0;

  function normSession(sessionId) {
    return String(sessionId || 'default-session').trim() || 'default-session';
  }

  function getInFlightCount(sessionId) {
    return inFlightBySession.get(normSession(sessionId))?.size || 0;
  }

  const configured = () => Boolean(allowLiveSql && liveExecutor &&
    (liveExecutorKind === 'offline-test-double' || typeof options.authorizeLiveTarget === 'function'));

  function deniedTarget(req, episodeId, targetDb, kind) {
    if (!allowLiveSql || !liveExecutor || liveExecutorKind === 'offline-test-double') return null;
    const sessionId = normSession(req.sessionId);
    const experimentId = String(req.experimentId || '').trim();
    if (Object.hasOwn(LESSON_LIVE_SQL_APPLICABILITY, episodeId) && targetDb && experimentId &&
        sessionId !== 'default-session' && configured()) {
      try {
        if (options.authorizeLiveTarget({kind, sessionId, experimentId, episodeId, targetDb,
            sql: kind === 'execute' ? String(req.sql || '') : ''}) === true) return null;
      } catch { /* Unavailable authorization must fail closed. */ }
    }
    return withExecutionEnvelope({ok:false, connected:false, httpStatus:403, code:'LIVE_SCOPE_MISMATCH',
      message:'真实实验、课次或目标库未获授权。请核对所选实验。'}, EXECUTION_CATEGORIES.TEACHING_SIMULATION);
  }

  function resolveLiveCategory() {
    if (!configured()) return EXECUTION_CATEGORIES.TEACHING_SIMULATION;
    if (liveExecutorKind === 'offline-test-double') return EXECUTION_CATEGORIES.TEACHING_SIMULATION;
    return EXECUTION_CATEGORIES.SQLSERVER_LIVE;
  }

  function resolveLiveLabel() {
    if (!configured()) return '教学模拟（真实实库未接入）';
    if (liveExecutorKind === 'offline-test-double') return '教学模拟（受控测试替身）';
    return 'SQL Server 实测';
  }

  function registerLiveExecutor(fn, meta = {}) {
    if (typeof fn !== 'function') throw new Error('liveExecutor 必须为函数');
    liveExecutor = fn;
    liveExecutorKind = meta.kind || fn.executorKind || 'offline-test-double';
    if (meta.allowLiveSql !== undefined) allowLiveSql = Boolean(meta.allowLiveSql);
    return getStatus();
  }

  function clearLiveExecutor() {
    liveExecutor = null;
    liveExecutorKind = 'none';
    allowLiveSql = false;
    return getStatus();
  }

  async function runWithTimeout(promise, timeoutMs) {
    let timer;
    const limit = Math.max(10, Number(timeoutMs || defaultTimeoutMs));
    try {
      return await Promise.race([
        promise,
        new Promise((_, reject) => {
          timer = setTimeout(() => {
            const err = new Error(`受控 SQL 执行超过 ${limit}ms 超时上限，已安全中止等待。`);
            err.code = 'LIVE_EXECUTION_TIMEOUT';
            reject(err);
          }, limit);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function setPaused(sessionId, paused) {
    const sid = normSession(sessionId);
    if (paused) {
      pausedSessions.add(sid);
      return {
        sessionId: sid,
        paused: true,
        inFlightCount: getInFlightCount(sid),
        message: '已进入 F8 暂停状态：新 SQL 提交将被拒绝，已提交的在途任务允许自然完成并在恢复时同步。',
      };
    }
    pausedSessions.delete(sid);
    const syncedResults = completedWhilePaused.get(sid) || [];
    completedWhilePaused.delete(sid);
    return {
      sessionId: sid,
      paused: false,
      inFlightCount: getInFlightCount(sid),
      syncedResults,
      message: syncedResults.length
        ? `已恢复授课并同步 ${syncedResults.length} 条暂停期间完成的在途 SQL 结果。`
        : '已恢复授课，允许提交新 SQL。',
    };
  }

  function getStatus() {
    const available = configured();
    const isDouble = available && liveExecutorKind === 'offline-test-double';
    return {
      adapterId: 'ag14-db-adapter',
      allowLiveSql,
      liveSqlConfigured: Boolean(liveExecutor),
      liveSqlAvailable: available,
      liveConnected: available && !isDouble,
      liveExecutorKind,
      isTestDouble: isDouble,
      defaultRunMode: 'simulation',
      executionCategory: resolveLiveCategory(),
      executionLabel: resolveLiveLabel(),
      protectedLegacyDbs: [...PROTECTED_LEGACY_DBS],
      systemDbs: [...SYSTEM_DBS],
      allowedWritePrefixes: ['XH24_T*', 'XN24_S*', 'XN_E##_*', 'StudentLab_E##_*'],
      pausedSessions: [...pausedSessions],
      fallbackNotice: available && !isDouble
        ? '已启用受控隔离实库适配器（受保护五库硬编码锁定只读）。'
        : '当前真实数据库不可用（离线验证模式未配置实库执行器）；若切换至「模拟数据库（沙盒实算）」，所有结果均明确标注为「沙盒实算/教学模拟」，绝不标为「SQL Server 实测」。',
      honestNotice: available
        ? (isDouble
            ? '当前挂载的是离线受控测试替身（非真实 SQL Server），仅用于验证连接/拒绝/超时/F8 暂停链路。'
            : '已启用受控隔离实库适配器（仅允许归属白名单隔离库操作，受保护五库硬编码锁定只读）。')
        : '当前处于离线安全验证模式（未连接教师机 SQL Server，绝不触碰任何既有库；所有适用实库课次标为“实现完成，实库待验证”）。',
    };
  }

  async function checkConnection(lessonCtx = {}) {
    const epId = String(lessonCtx.episodeId || '').toUpperCase();
    const targetDb = String(lessonCtx.targetDb || lessonCtx.spaceId || '').trim();
    const runMode = lessonCtx.runMode === 'real' ? 'real' : 'simulation';
    const applicability = LESSON_LIVE_SQL_APPLICABILITY[epId] || null;

    if (applicability && applicability.applicability === 'not_applicable') {
      return withExecutionEnvelope({
        ok: true,
        episodeId: epId,
        applicability: 'not_applicable',
        connected: false,
        canUseSimulation: true,
        message: `本课（${epId}）属理论/建模/关系运算课，不适用 SQL Server 实库：${applicability.rationale}`,
      }, EXECUTION_CATEGORIES.TEACHING_SIMULATION);
    }

    if (runMode === 'simulation') {
      return withExecutionEnvelope({
        ok: true,
        episodeId: epId,
        applicability: applicability?.applicability || 'applicable_pending_live',
        connected: true,
        canUseSimulation: true,
        message: '内置 sql.js 沙盒实算与教学模拟已就绪，不会触碰外部 SQL Server。',
      }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
    }

    const denied = deniedTarget(lessonCtx, epId, targetDb, 'preflight');
    if (denied) return denied;
    // 真实模式前置检查
    if (targetDb) {
      const dbCheck = evaluateDatabaseAccess(targetDb, { write: Boolean(applicability?.allowWriteOps), episodeId: epId });
      if (!dbCheck.allowed) {
        return withExecutionEnvelope({
          ok: false,
          episodeId: epId,
          connected: false,
          status: dbCheck.status,
          code: dbCheck.code,
          fallbackRecommended: true,
          message: dbCheck.message,
        }, EXECUTION_CATEGORIES.TEACHING_SIMULATION);
      }
    }

    if (!allowLiveSql || !liveExecutor) {
      return withExecutionEnvelope({
        ok: false,
        episodeId: epId,
        applicability: 'applicable_pending_live',
        connected: false,
        liveSqlAvailable: false,
        fallbackRecommended: true,
        status: 'offline_disabled',
        code: 'LIVE_SQL_NOT_CONNECTED',
        message: '真实数据库当前不可用（实现完成，实库待验证）：本轮离线模式未连接教师机 SQL Server。教师可主动切换至「模拟数据库（沙盒实算）」继续授课。',
      }, EXECUTION_CATEGORIES.TEACHING_SIMULATION);
    }

    try {
      const probe = await runWithTimeout(
        liveExecutor({ kind: 'preflight', episodeId: epId, targetDb,
          sessionId: normSession(lessonCtx.sessionId), experimentId: String(lessonCtx.experimentId || '').trim() }),
        lessonCtx.timeoutMs || defaultTimeoutMs,
      );
      const isDouble = liveExecutorKind === 'offline-test-double';
      return withExecutionEnvelope({
        ok: Boolean(probe?.ok),
        episodeId: epId,
        connected: Boolean(probe?.ok) && !isDouble,
        isTestDouble: isDouble,
        liveExecutorKind,
        status: probe?.ok ? (isDouble ? 'test_double_ready' : 'live_ready') : 'live_error',
        targetDb: probe?.targetDb || targetDb,
        message: sanitizeDbErrorMessage(probe?.message || (probe?.ok ? '隔离实库连接与归属前置核验通过。' : '实库连接未就绪。')),
      }, resolveLiveCategory(), isDouble ? { executionLabel: '教学模拟（受控测试替身）' } : {});
    } catch (err) {
      const code = err?.code || 'LIVE_PREFLIGHT_FAILED';
      return withExecutionEnvelope({
        ok: false,
        episodeId: epId,
        connected: false,
        fallbackRecommended: true,
        status: code === 'LIVE_EXECUTION_TIMEOUT' ? 'timeout' : 'live_error',
        code,
        message: `${sanitizeDbErrorMessage(err?.message || err)}（已保持未连接状态，可由教师手动切回模拟数据库，不会把沙盒结果标为实测）。`,
      }, EXECUTION_CATEGORIES.TEACHING_SIMULATION);
    }
  }

  /**
   * 受控 SQL 执行入口（强制归属门禁 + 保护五库拦截 + 超时保护 + F8 暂停放行在途/拒绝新提交）
   */
  async function executeControlled(req = {}) {
    const sid = normSession(req.sessionId);
    const epId = String(req.episodeId || '').toUpperCase();
    const runMode = req.runMode === 'real' ? 'real' : 'simulation';
    const targetDb = String(req.targetDb || req.spaceId || req.db || '').trim();
    const sql = String(req.sql || '');
    const action = String(req.action || 'query');
    const isPaused = Boolean(req.paused) || pausedSessions.has(sid);

    // 1. F8 暂停检查：拒绝新提交，绝不影响已在途任务
    if (isPaused) {
      return withExecutionEnvelope({
        ok: false,
        httpStatus: 423,
        paused: true,
        inFlightCount: getInFlightCount(sid),
        code: 'PAUSED_REJECT_NEW',
        errors: [{ code: 'PAUSED_REJECT_NEW', message: '课堂已暂停（F8）：拒绝接收新的 SQL 提交；此前已提交的在途任务将继续完成并在恢复时同步。' }],
      }, runMode === 'real' ? resolveLiveCategory() : EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
    }

    // 2. 强制 SQL 安全与保护五库/归属门禁检查（无论模拟还是实库均严格拦截！）
    const safety = inspectSqlSafety(sql, { targetDb: targetDb || 'XN_Lab_Sandbox', episodeId: epId, action });
    if (!safety.ok) {
      return withExecutionEnvelope({
        ok: false,
        httpStatus: 403,
        code: safety.code,
        status: safety.status || 'blocked',
        errors: [{ code: safety.code, message: safety.message }],
      }, runMode === 'real' ? resolveLiveCategory() : EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
    }

    // 3. 理论课不适用实库执行
    const lessonMeta = LESSON_LIVE_SQL_APPLICABILITY[epId];
    if (runMode === 'real' && lessonMeta?.applicability === 'not_applicable') {
      return withExecutionEnvelope({
        ok: false,
        httpStatus: 400,
        code: 'THEORY_LESSON_NO_LIVE_SQL',
        errors: [{ code: 'THEORY_LESSON_NO_LIVE_SQL', message: `${epId} 属纯理论/建模课，不适用 SQL Server 实库执行。` }],
      }, EXECUTION_CATEGORIES.TEACHING_SIMULATION);
    }

    // 4. 若未开放实库执行器，诚实返回离线待验证（绝不伪造成功）
    if (runMode === 'real' && (!allowLiveSql || !liveExecutor)) {
      return withExecutionEnvelope({
        ok: false,
        httpStatus: 503,
        code: 'LIVE_SQL_NOT_CONNECTED',
        status: 'offline_disabled',
        fallbackRecommended: true,
        errors: [{
          code: 'LIVE_SQL_NOT_CONNECTED',
          message: '实现完成，实库待验证：本轮离线验证环境未连接真实 SQL Server（未伪造执行成功），请由教师知情切换至模拟数据库（沙盒实算）。',
        }],
      }, EXECUTION_CATEGORIES.TEACHING_SIMULATION);
    }

    if (runMode === 'real') {
      const denied = deniedTarget(req, epId, targetDb, 'execute');
      if (denied) return denied;
    }

    // 5. 登记在途任务（确保执行期间若教师按 F8 暂停，本任务仍自然完成并暂存待恢复同步）
    jobSeq += 1;
    const jobId = `job-${jobSeq}`;
    if (!inFlightBySession.has(sid)) inFlightBySession.set(sid, new Set());
    inFlightBySession.get(sid).add(jobId);

    try {
      let rawResult;
      const isDouble = runMode === 'real' && liveExecutorKind === 'offline-test-double';
      if (runMode === 'real' && liveExecutor) {
        rawResult = await runWithTimeout(
          liveExecutor({
            kind: 'execute',
            sessionId: sid,
            experimentId: String(req.experimentId || '').trim(),
            jobId,
            episodeId: epId,
            targetDb,
            sql,
            params: req.params || {},
          }),
          req.timeoutMs || defaultTimeoutMs,
        );
      } else {
        rawResult = {
          ok: true,
          results: [],
          messages: [{ kind: 'info', text: '安全门禁已放行：模拟模式下请由本地 sql.js 沙盒实算引擎执行。' }],
        };
      }

      const category = runMode === 'real' ? resolveLiveCategory() : EXECUTION_CATEGORIES.SANDBOX_COMPUTE;
      const envelope = withExecutionEnvelope({
        ok: Boolean(rawResult?.ok),
        jobId,
        episodeId: epId,
        targetDb,
        isTestDouble: isDouble,
        liveExecutorKind: runMode === 'real' ? liveExecutorKind : 'sandbox',
        results: Array.isArray(rawResult?.results) ? rawResult.results : [],
        messages: (rawResult?.messages || []).map((m) => ({
          ...m,
          text: sanitizeDbErrorMessage(m.text),
        })),
        errors: (rawResult?.errors || []).map((e) => ({
          ...e,
          message: sanitizeDbErrorMessage(e.message),
        })),
      }, category, isDouble ? { executionLabel: '教学模拟（受控测试替身）' } : {});

      // 若任务执行期间教师按了 F8 暂停，记录结果待恢复同步
      if (pausedSessions.has(sid)) {
        if (!completedWhilePaused.has(sid)) completedWhilePaused.set(sid, []);
        completedWhilePaused.get(sid).push(envelope);
        return { ...envelope, completedDuringPause: true, deferredUntilResume: true };
      }
      return envelope;
    } catch (err) {
      const code = err?.code || 'EXECUTION_FAILED';
      const httpStatus = code === 'LIVE_EXECUTION_TIMEOUT' ? 504 : code === 'LIVE_PERMISSION_DENIED' ? 403 : 502;
      return withExecutionEnvelope({
        ok: false,
        httpStatus,
        jobId,
        code,
        fallbackRecommended: true,
        errors: [{ code, message: `${sanitizeDbErrorMessage(err?.message || err)}（可由教师手动切回模拟数据库继续授课，绝不伪标实测）。` }],
      }, EXECUTION_CATEGORIES.TEACHING_SIMULATION);
    } finally {
      inFlightBySession.get(sid)?.delete(jobId);
    }
  }

  /**
   * 核实文件清单（严格路径收口；模拟模式明确标虚拟路径，真实模式区分无权限/空目录/受保护只读）
   */
  function listVerifiedFiles(lessonCtx = {}) {
    const runMode = lessonCtx.runMode === 'real' ? 'real' : 'simulation';
    if (runMode !== 'real') {
      return withExecutionEnvelope({
        ok: true,
        status: 'virtual_simulation',
        virtualRoot: 'V:\\星火实训\\Backup\\',
        message: '当前为教学模拟模式，以下为虚拟练习路径（并非宿主机真实磁盘文件）。',
        files: [
          { name: 'XN_Lab_Full.bak', displayPath: 'V:\\星火实训\\Backup\\XN_Lab_Full.bak', isVirtual: true, readOnly: true, bytes: 2516582 },
          { name: 'XN_Lab_Diff.bak', displayPath: 'V:\\星火实训\\Backup\\XN_Lab_Diff.bak', isVirtual: true, readOnly: true, bytes: 524288 },
          { name: 'XN_Lab_Log.trn', displayPath: 'V:\\星火实训\\Backup\\XN_Lab_Log.trn', isVirtual: true, readOnly: true, bytes: 188416 },
        ],
      }, EXECUTION_CATEGORIES.TEACHING_SIMULATION);
    }

    const res = inspectApprovedDirectory(approvedBackupRoot, lessonCtx.subDir || '', io);
    return withExecutionEnvelope(res, allowLiveSql ? EXECUTION_CATEGORIES.SQLSERVER_LIVE : EXECUTION_CATEGORIES.TEACHING_SIMULATION);
  }

  function getBackupHistory(lessonCtx = {}) {
    const filesRes = listVerifiedFiles(lessonCtx);
    return withExecutionEnvelope({
      ok: filesRes.ok,
      status: filesRes.status,
      message: filesRes.message,
      history: (filesRes.files || []).map((f, idx) => ({
        id: idx + 1,
        file: f.displayPath,
        type: f.name.endsWith('.trn') ? 'L' : /diff/i.test(f.name) ? 'I' : 'D',
        readOnly: true,
        isVirtual: Boolean(f.isVirtual),
      })),
    }, filesRes.executionCategory);
  }

  function getLessonRealSqlMatrix() {
    return Object.entries(LESSON_LIVE_SQL_APPLICABILITY).map(([episodeId, info]) => ({
      episodeId,
      ...info,
      liveVerified: false,
      liveAvailableNow: Boolean(configured() && liveExecutorKind !== 'offline-test-double'),
    }));
  }

  function destroy() {
    pausedSessions.clear();
    inFlightBySession.clear();
    completedWhilePaused.clear();
  }

  return {
    getStatus,
    checkConnection,
    executeControlled,
    listVerifiedFiles,
    getBackupHistory,
    setPaused,
    registerLiveExecutor,
    clearLiveExecutor,
    getLessonRealSqlMatrix,
    inspectSqlSafety,
    evaluateDatabaseAccess,
    sanitizeDbErrorMessage,
    destroy,
  };
}

export default createDbAdapter;
