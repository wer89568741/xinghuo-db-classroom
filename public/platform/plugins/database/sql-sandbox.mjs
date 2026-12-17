/**
 * 星火数科数据库篇 · AG14 真实 SQL 沙盒实算引擎（sql.js SQLite 3.54.1 WASM + T-SQL 兼容层）
 * 双端兼容：浏览器原生 ESM 与 Node.js ESM 均可直接运行，零外部网络依赖。
 *
 * 核心能力：
 * - 多库隔离（CREATE DATABASE / USE / DROP DATABASE，硬编码拦截系统库与受保护五库）
 * - 真实 DDL/DML/查询：PK/FK/CHECK/UNIQUE/NOT NULL/DEFAULT、ALTER TABLE、JOIN、GROUP BY、HAVING、子查询、视图、索引
 * - T-SQL 批处理（GO 分批、DECLARE/SET 批次变量作用域 Msg 137、PRINT、TOP、ISNULL、GETDATE、dbo. 前缀）
 * - 真实事务（BEGIN TRAN / COMMIT / ROLLBACK / @@TRANCOUNT）
 * - 影响行事前预览（SAVEPOINT 实算前后差异后自动回滚，绝不破坏当前数据）
 * - 真实查询计划（SQLite EXPLAIN QUERY PLAN，与教学模拟代价估算严格区分标注）
 * - 结构导出与跨独立库复跑比对（E10 空白库复跑核验）
 */

import {
  EXECUTION_CATEGORIES,
  isProtectedLegacyDb,
  isSystemDb,
  withExecutionEnvelope,
} from './modes.mjs';

let cachedSqlPromise = null;

/**
 * 统一加载离线内联 sql.js（自动兼容浏览器与 Node.js ESM）
 */
export async function loadSqlJs() {
  if (cachedSqlPromise) return cachedSqlPromise;

  cachedSqlPromise = (async () => {
    // 浏览器环境
    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      if (typeof globalThis.initSqlJs === 'function') {
        return globalThis.initSqlJs();
      }
      const scriptUrl = new URL('./vendor/sql-wasm-inline.js', import.meta.url).href;
      await new Promise((resolve, reject) => {
        const existing = document.querySelector(`script[data-ag14-sqljs="1"]`);
        if (existing) {
          if (typeof globalThis.initSqlJs === 'function') return resolve();
          existing.addEventListener('load', () => resolve(), { once: true });
          existing.addEventListener('error', (e) => reject(new Error('加载离线 sql.js 失败')), { once: true });
          return;
        }
        const s = document.createElement('script');
        s.src = scriptUrl;
        s.async = true;
        s.dataset.ag14Sqljs = '1';
        s.onload = () => resolve();
        s.onerror = () => reject(new Error(`无法加载离线 SQL 引擎：${scriptUrl}`));
        document.head.appendChild(s);
      });
      if (typeof globalThis.initSqlJs !== 'function') {
        throw new Error('sql-wasm-inline.js 加载完成但未暴露 initSqlJs');
      }
      return globalThis.initSqlJs();
    }

    // Node.js ESM 环境（通过 vm 安全加载内联 UMD 模块，零外网请求）
    const [{ readFileSync }, vm, { createRequire }, { fileURLToPath }] = await Promise.all([
      import('node:fs'),
      import('node:vm'),
      import('node:module'),
      import('node:url'),
    ]);
    const vendorPath = fileURLToPath(new URL('./vendor/sql-wasm-inline.js', import.meta.url));
    const code = readFileSync(vendorPath, 'utf8');
    const req = createRequire(import.meta.url);
    const mod = { exports: {} };
    const ctx = vm.createContext({
      module: mod,
      exports: mod.exports,
      require: req,
      console,
      process,
      Buffer,
      Uint8Array,
      Int8Array,
      Uint16Array,
      Int16Array,
      Uint32Array,
      Int32Array,
      Float32Array,
      Float64Array,
      ArrayBuffer,
      DataView,
      WebAssembly,
      TextDecoder,
      TextEncoder,
      setTimeout,
      clearTimeout,
      URL,
      crypto: globalThis.crypto,
      performance: globalThis.performance,
    });
    vm.runInContext(code, ctx, { filename: 'sql-wasm-inline.js' });
    const initSqlJs = typeof mod.exports === 'function' ? mod.exports : mod.exports.default;
    if (typeof initSqlJs !== 'function') {
      throw new Error('Node 环境未能解析 sql-wasm-inline.js 的 initSqlJs 导出');
    }
    return initSqlJs();
  })();

  return cachedSqlPromise;
}

/**
 * 按 T-SQL 独立行 GO 切分批处理，保留起始行号
 */
export function splitTsqlBatches(sqlText = '') {
  const lines = String(sqlText ?? '').replace(/^\uFEFF/, '').split(/\r?\n/);
  const batches = [];
  let buf = [];
  let startLine = 1;

  const flush = () => {
    const joined = buf.join('\n');
    const meaningful = joined.replace(/--[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '').trim();
    if (meaningful) {
      batches.push({ batchNo: batches.length + 1, startLine, sql: joined });
    }
    buf = [];
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (/^\s*GO(?:\s+\d+)?\s*(?:--.*)?$/i.test(line)) {
      flush();
      startLine = i + 2;
    } else {
      if (buf.length === 0) startLine = i + 1;
      buf.push(line);
    }
  }
  flush();
  return batches;
}

/**
 * 将单个批次按分号拆分为语句（正确忽略单引号字符串与注释内的分号）
 */
export function splitSqlStatements(batchSql = '') {
  const statements = [];
  let cur = '';
  let inSingle = false;
  let inDouble = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < batchSql.length; i += 1) {
    const ch = batchSql[i];
    const next = batchSql[i + 1];

    if (inLineComment) {
      cur += ch;
      if (ch === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      cur += ch;
      if (ch === '*' && next === '/') {
        cur += next;
        i += 1;
        inBlockComment = false;
      }
      continue;
    }
    if (inSingle) {
      cur += ch;
      if (ch === "'" && next === "'") {
        cur += next;
        i += 1;
      } else if (ch === "'") {
        inSingle = false;
      }
      continue;
    }
    if (inDouble) {
      cur += ch;
      if (ch === '"') inDouble = false;
      continue;
    }

    if (ch === '-' && next === '-') {
      inLineComment = true;
      cur += ch;
      continue;
    }
    if (ch === '/' && next === '*') {
      inBlockComment = true;
      cur += ch;
      continue;
    }
    if (ch === "'") {
      inSingle = true;
      cur += ch;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      cur += ch;
      continue;
    }
    if (ch === ';') {
      const trimmed = cur.trim();
      if (trimmed) statements.push(trimmed);
      cur = '';
      continue;
    }
    cur += ch;
  }
  const rest = cur.trim();
  if (rest) statements.push(rest);
  return statements;
}

function stripSqlComments(sql) {
  return String(sql || '')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--[^\n]*/g, ' ')
    .trim();
}

function formatSqlLiteral(val) {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : 'NULL';
  if (typeof val === 'boolean') return val ? '1' : '0';
  return `'${String(val).replaceAll("'", "''")}'`;
}

/**
 * 在表达式/语句中安全求值简单的 T-SQL 标量表达式（配合沙盒 SQLite SELECT 求值）
 */
function substituteBatchVariables(sql, varsMap, systemVars) {
  // 检查未声明的用户标量变量（跳过 @@ 系统变量和字符串字面量）
  let out = '';
  let inSingle = false;
  let i = 0;
  const missing = [];

  while (i < sql.length) {
    const ch = sql[i];
    if (inSingle) {
      out += ch;
      if (ch === "'" && sql[i + 1] === "'") {
        out += sql[i + 1];
        i += 2;
        continue;
      }
      if (ch === "'") inSingle = false;
      i += 1;
      continue;
    }
    if (ch === "'") {
      inSingle = true;
      out += ch;
      i += 1;
      continue;
    }
    if (ch === '@') {
      const sysMatch = /^@@([A-Za-z_][A-Za-z0-9_]*)/.exec(sql.slice(i));
      if (sysMatch) {
        const key = sysMatch[0].toUpperCase();
        if (Object.prototype.hasOwnProperty.call(systemVars, key)) {
          out += formatSqlLiteral(systemVars[key]);
        } else {
          out += 'NULL';
        }
        i += sysMatch[0].length;
        continue;
      }
      const varMatch = /^@([A-Za-z_][A-Za-z0-9_]*)/.exec(sql.slice(i));
      if (varMatch) {
        const name = varMatch[0];
        const lower = name.toLowerCase();
        if (!varsMap.has(lower)) {
          missing.push(name);
          out += name;
        } else {
          out += formatSqlLiteral(varsMap.get(lower).value);
        }
        i += name.length;
        continue;
      }
    }
    out += ch;
    i += 1;
  }

  return { sql: out, missing };
}

/**
 * 将常见 T-SQL 语法转为 SQLite 兼容 SQL（保留全部约束语义：PK/FK/CHECK/UNIQUE/NOT NULL）
 */
export function transpileTsqlToSqlite(rawSql, context = {}) {
  let sql = String(rawSql || '').trim();
  const dbName = context.currentDb || 'master';

  // 去掉 Unicode N'...' 前缀（避免误伤标识符末尾的 N）
  sql = sql.replace(/(^|[^A-Za-z0-9_])N'/g, "$1'");

  // [dbo].[Table] / dbo.Table 规范化
  sql = sql.replace(/\[dbo\]\.\[([^\]]+)\]/gi, '"$1"');
  sql = sql.replace(/\bdbo\.\[([^\]]+)\]/gi, '"$1"');
  sql = sql.replace(/\bdbo\.([A-Za-z_][A-Za-z0-9_]*)/gi, '"$1"');

  // 方括号标识符转为双引号标识符（不改单引号内文本）
  {
    let res = '';
    let inSingle = false;
    for (let i = 0; i < sql.length; i += 1) {
      const c = sql[i];
      if (inSingle) {
        res += c;
        if (c === "'" && sql[i + 1] === "'") {
          res += sql[i + 1];
          i += 1;
        } else if (c === "'") {
          inSingle = false;
        }
      } else if (c === "'") {
        inSingle = true;
        res += c;
      } else if (c === '[') {
        const close = sql.indexOf(']', i + 1);
        if (close > i) {
          res += `"${sql.slice(i + 1, close)}"`;
          i = close;
        } else {
          res += c;
        }
      } else {
        res += c;
      }
    }
    sql = res;
  }

  // IF OBJECT_ID(..., 'U') IS NULL CREATE TABLE ... -> CREATE TABLE IF NOT EXISTS ...
  sql = sql.replace(
    /^IF\s+OBJECT_ID\s*\([^)]+\)\s+IS\s+NULL\s+(?:BEGIN\s+)?CREATE\s+TABLE\s+/i,
    'CREATE TABLE IF NOT EXISTS ',
  );
  sql = sql.replace(/\s+END$/i, (m) => (/^CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS/i.test(sql) ? '' : m));

  // IDENTITY(1,1)
  sql = sql.replace(/\b(?:BIG|SMALL|TINY)?INT\s+IDENTITY\s*\(\s*\d+\s*,\s*\d+\s*\)\s+PRIMARY\s+KEY\b/gi, 'INTEGER PRIMARY KEY AUTOINCREMENT');
  sql = sql.replace(/\bIDENTITY\s*\(\s*\d+\s*,\s*\d+\s*\)/gi, '');

  // CREATE [NONCLUSTERED|CLUSTERED] INDEX
  sql = sql.replace(/\bCREATE\s+(UNIQUE\s+)?(?:NONCLUSTERED|CLUSTERED)\s+INDEX\b/gi, 'CREATE $1INDEX');

  // 数据类型映射（仅在 DDL 语句内替换常见 T-SQL 类型）
  if (/^\s*(?:CREATE|ALTER)\s+TABLE\b/i.test(sql)) {
    sql = sql
      .replace(/\bN?VARCHAR\s*\(\s*(?:\d+|MAX)\s*\)/gi, 'TEXT')
      .replace(/\bN?CHAR\s*\(\s*\d+\s*\)/gi, 'TEXT')
      .replace(/\bSYSNAME\b/gi, 'TEXT')
      .replace(/\b(?:SMALL)?DATETIME2?(?:\s*\(\s*\d+\s*\))?\b/gi, 'TEXT')
      .replace(/\b(?:SMALL)?MONEY\b/gi, 'REAL')
      .replace(/\b(?:DECIMAL|NUMERIC)\s*\(\s*\d+(?:\s*,\s*\d+)?\s*\)/gi, 'REAL')
      .replace(/\bBIT\b/gi, 'INTEGER')
      .replace(/\b(?:TINYINT|SMALLINT|BIGINT|INT)\b/gi, 'INTEGER');
  }

  // T-SQL 标量函数映射
  sql = sql
    .replace(/\bISNULL\s*\(/gi, 'IFNULL(')
    .replace(/\bLEN\s*\(/gi, 'LENGTH(')
    .replace(/\b(?:GETDATE|SYSDATETIME|CURRENT_TIMESTAMP)\s*\(\s*\)/gi, "datetime('now','localtime')")
    .replace(/\bDB_NAME\s*\(\s*\)/gi, formatSqlLiteral(dbName))
    .replace(/\bUSER_NAME\s*\(\s*\)/gi, "'dbo'");

  // SELECT TOP (n) / SELECT TOP n -> SELECT ... LIMIT n
  const topMatch = /^\s*SELECT\s+(DISTINCT\s+)?TOP\s*\(?\s*(\d+)\s*\)?\s+([\s\S]+)$/i.exec(sql);
  if (topMatch && !/\bLIMIT\s+\d+/i.test(sql)) {
    const distinct = topMatch[1] || '';
    const n = topMatch[2];
    const body = topMatch[3];
    sql = `SELECT ${distinct}${body} LIMIT ${n}`;
  }

  // 事务别名
  if (/^\s*BEGIN\s+TRAN(?:SACTION)?\b/i.test(sql)) return 'BEGIN TRANSACTION';
  if (/^\s*COMMIT\s*(?:TRAN(?:SACTION)?)?\s*$/i.test(sql)) return 'COMMIT';
  if (/^\s*ROLLBACK\s*(?:TRAN(?:SACTION)?)?\s*$/i.test(sql)) return 'ROLLBACK';

  return sql;
}

/**
 * 将 SQLite 真实异常映射为带编号与中文教学解释的 SQL 报错
 */
function formatSqlError(err, line = 1) {
  const raw = String(err?.message || err || '执行失败');
  if (/FOREIGN KEY constraint failed/i.test(raw)) {
    return {
      number: 547,
      severity: 16,
      line,
      code: 'FK_VIOLATION',
      kind: 'error',
      text: `消息 547，级别 16：语句与 FOREIGN KEY 外键约束冲突，引用父记录不存在或仍被子表引用。(${raw})`,
    };
  }
  if (/CHECK constraint failed/i.test(raw)) {
    return {
      number: 547,
      severity: 16,
      line,
      code: 'CHECK_VIOLATION',
      kind: 'error',
      text: `消息 547，级别 16：语句与 CHECK 约束冲突，写入被数据库拒绝。(${raw})`,
    };
  }
  if (/UNIQUE constraint failed|PRIMARY KEY constraint failed/i.test(raw)) {
    return {
      number: 2627,
      severity: 14,
      line,
      code: 'PK_UNIQUE_VIOLATION',
      kind: 'error',
      text: `消息 2627，级别 14：违反 PRIMARY KEY 或 UNIQUE 约束，不能插入重复键值。(${raw})`,
    };
  }
  if (/NOT NULL constraint failed/i.test(raw)) {
    return {
      number: 515,
      severity: 16,
      line,
      code: 'NOT_NULL_VIOLATION',
      kind: 'error',
      text: `消息 515，级别 16：不能将值 NULL 插入不允许为空的列。(${raw})`,
    };
  }
  if (/no such table/i.test(raw)) {
    return {
      number: 208,
      severity: 16,
      line,
      code: 'INVALID_OBJECT',
      kind: 'error',
      text: `消息 208，级别 16：对象名无效（表或视图不存在，请确认已切换正确数据库并已建表）。(${raw})`,
    };
  }
  if (/no such column/i.test(raw)) {
    return {
      number: 207,
      severity: 16,
      line,
      code: 'INVALID_COLUMN',
      kind: 'error',
      text: `消息 207，级别 16：列名无效，请核对表结构字段名。(${raw})`,
    };
  }
  if (/already exists/i.test(raw)) {
    return {
      number: 2714,
      severity: 16,
      line,
      code: 'OBJECT_EXISTS',
      kind: 'error',
      text: `消息 2714，级别 16：数据库中已存在同名对象。(${raw})`,
    };
  }
  if (/syntax error|incomplete input/i.test(raw)) {
    return {
      number: 102,
      severity: 15,
      line,
      code: 'SYNTAX_ERROR',
      kind: 'error',
      text: `消息 102，级别 15：SQL 语法错误。(${raw})`,
    };
  }
  return {
    number: 50000,
    severity: 16,
    line,
    code: 'SQL_RUNTIME_ERROR',
    kind: 'error',
    text: raw,
  };
}

/**
 * 创建独立的真实 SQL 沙盒实例（每次课独立，切课调用 destroy() 释放 WASM 内存）
 */
export async function createSqlSandbox(options = {}) {
  const SQL = await loadSqlJs();
  const initialDbName = String(options.initialDb || 'XN_Lab_Sandbox').trim() || 'XN_Lab_Sandbox';
  const protectLegacyNames = options.protectLegacyNames !== false;

  /** @type {Map<string, { name: string, db: any, readOnly: boolean, createdAt: string, tranCount: number }>} */
  const dbs = new Map();
  let currentDb = initialDbName;
  let lastRowCount = 0;
  let disposed = false;

  function ensureOpen() {
    if (disposed) throw new Error('SQL 沙盒实例已销毁（切课后资源已释放）。');
  }

  function createDatabaseInternal(name, { readOnly = false } = {}) {
    const clean = String(name || '').trim().replace(/^\[|\]$/g, '');
    if (!clean) throw new Error('数据库名称不能为空。');
    if (dbs.has(clean.toLowerCase())) {
      return dbs.get(clean.toLowerCase());
    }
    const db = new SQL.Database();
    db.run('PRAGMA foreign_keys = ON;');
    const entry = {
      name: clean,
      db,
      readOnly: Boolean(readOnly),
      createdAt: new Date().toISOString(),
      tranCount: 0,
    };
    dbs.set(clean.toLowerCase(), entry);
    return entry;
  }

  // 初始化 master 与默认练习库
  createDatabaseInternal('master', { readOnly: true });
  if (!isSystemDb(initialDbName)) {
    createDatabaseInternal(initialDbName, { readOnly: false });
  } else {
    currentDb = 'master';
  }

  function getActiveEntry() {
    ensureOpen();
    return dbs.get(currentDb.toLowerCase()) || dbs.get('master');
  }

  function execRawSelect(entry, sql) {
    const res = entry.db.exec(sql);
    return res.map((r) => ({
      columns: [...r.columns],
      rows: r.values.map((row) => row.map((cell) => (cell === undefined ? null : cell))),
    }));
  }

  function evalScalarExpr(entry, exprSql, varsMap, systemVars) {
    const sub = substituteBatchVariables(exprSql, varsMap, systemVars);
    if (sub.missing.length) {
      throw {
        number: 137,
        severity: 15,
        code: 'UNDECLARED_VAR',
        message: `消息 137，级别 15：必须声明标量变量 "${sub.missing[0]}"（注意：GO 批处理边界会清空上一批局部变量）。`,
      };
    }
    const translated = transpileTsqlToSqlite(`SELECT (${sub.sql}) AS __v`, { currentDb: entry.name });
    const rs = entry.db.exec(translated);
    return rs?.[0]?.values?.[0]?.[0] ?? null;
  }

  /**
   * 执行完整 T-SQL 脚本（支持多批次 GO、变量、DDL、DML、SELECT、事务）
   */
  function execute(sqlText, opts = {}) {
    ensureOpen();
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const targetDb = opts.db ? String(opts.db).trim() : null;
    if (targetDb) {
      const found = dbs.get(targetDb.toLowerCase());
      if (!found) {
        return withExecutionEnvelope({
          ok: false,
          db: currentDb,
          results: [],
          rowsAffected: 0,
          tranCount: getActiveEntry().tranCount,
          elapsedMs: 0,
          messages: [{ number: 911, severity: 16, line: 1, kind: 'error', code: 'DB_NOT_FOUND', text: `消息 911：数据库 "${targetDb}" 不存在。` }],
          errors: [{ code: 'DB_NOT_FOUND', message: `数据库 "${targetDb}" 不存在。` }],
        }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
      }
      currentDb = found.name;
    }

    const batches = splitTsqlBatches(sqlText);
    const results = [];
    const messages = [];
    const errors = [];
    let totalRowsAffected = 0;

    if (batches.length === 0) {
      return withExecutionEnvelope({
        ok: true,
        db: currentDb,
        results: [],
        rowsAffected: 0,
        tranCount: getActiveEntry().tranCount,
        elapsedMs: 0,
        messages: [{ kind: 'info', text: '命令已成功完成（无可执行语句）。' }],
        errors: [],
      }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
    }

    for (const batch of batches) {
      // 每个 GO 批次独立局部变量作用域
      const batchVars = new Map();
      const stmts = splitSqlStatements(batch.sql);

      for (const rawStmt of stmts) {
        const clean = stripSqlComments(rawStmt);
        if (!clean) continue;

        const entry = getActiveEntry();
        const sysVars = {
          '@@ROWCOUNT': lastRowCount,
          '@@TRANCOUNT': entry.tranCount,
          '@@VERSION': '星火沙盒实算引擎 (SQLite 3.54.1 WASM · T-SQL 教学兼容层)',
        };

        try {
          // 1. SET NOCOUNT ON/OFF
          if (/^SET\s+NOCOUNT\s+(ON|OFF)\s*$/i.test(clean)) {
            continue;
          }

          // 2. USE <db>
          const useMatch = /^USE\s+\[?([A-Za-z0-9_\u4e00-\u9fff-]+)\]?\s*$/i.exec(clean);
          if (useMatch) {
            const reqName = useMatch[1];
            const found = dbs.get(reqName.toLowerCase());
            if (!found) {
              throw { number: 911, severity: 16, code: 'DB_NOT_FOUND', message: `消息 911，级别 16：数据库 "${reqName}" 不存在，无法切换上下文。` };
            }
            currentDb = found.name;
            messages.push({ kind: 'info', text: `已将数据库上下文更改为 "${found.name}"。` });
            continue;
          }

          // 3. CREATE DATABASE <name>
          const createDbMatch = /^CREATE\s+DATABASE\s+(?:IF\s+NOT\s+EXISTS\s+)?\[?([A-Za-z0-9_\u4e00-\u9fff-]+)\]?/i.exec(clean);
          if (createDbMatch) {
            const dbName = createDbMatch[1];
            if (protectLegacyNames && (isProtectedLegacyDb(dbName) || isSystemDb(dbName))) {
              throw {
                number: 51001,
                severity: 16,
                code: 'PROTECTED_DB_BLOCKED',
                message: `【安全守卫拦截】禁止创建或覆盖系统库/受保护既有库 "${dbName}"，请使用个人练习库命名（如 XN_E09_01 / XN_Lab_01）。`,
              };
            }
            if (dbs.has(dbName.toLowerCase())) {
              if (/IF\s+NOT\s+EXISTS/i.test(clean)) {
                messages.push({ kind: 'info', text: `数据库 "${dbName}" 已存在，幂等跳过。` });
                continue;
              }
              throw { number: 1801, severity: 16, code: 'DB_EXISTS', message: `消息 1801，级别 16：数据库 "${dbName}" 已存在，请选用其他数据库名。` };
            }
            createDatabaseInternal(dbName, { readOnly: false });
            messages.push({ kind: 'info', text: `已创建独立沙盒数据库 "${dbName}"（外键约束已启用）。` });
            continue;
          }

          // 4. DROP DATABASE <name>
          const dropDbMatch = /^DROP\s+DATABASE\s+(?:IF\s+EXISTS\s+)?\[?([A-Za-z0-9_\u4e00-\u9fff-]+)\]?/i.exec(clean);
          if (dropDbMatch) {
            const dbName = dropDbMatch[1];
            if (isSystemDb(dbName) || (protectLegacyNames && isProtectedLegacyDb(dbName))) {
              throw {
                number: 3708,
                severity: 16,
                code: 'PROTECTED_DB_BLOCKED',
                message: `【安全守卫拦截】严禁删除系统库或受保护数据库 "${dbName}"！`,
              };
            }
            const target = dbs.get(dbName.toLowerCase());
            if (!target) {
              if (/IF\s+EXISTS/i.test(clean)) continue;
              throw { number: 3701, severity: 16, code: 'DB_NOT_FOUND', message: `消息 3701：无法删除数据库 "${dbName}"，因为它不存在。` };
            }
            if (currentDb.toLowerCase() === dbName.toLowerCase()) {
              currentDb = 'master';
            }
            target.db.close();
            dbs.delete(dbName.toLowerCase());
            messages.push({ kind: 'info', text: `已删除沙盒数据库 "${dbName}"。` });
            continue;
          }

          // 5. DECLARE @var TYPE [= expr] (, @var2 TYPE [= expr])
          if (/^DECLARE\s+@/i.test(clean)) {
            const body = clean.replace(/^DECLARE\s+/i, '');
            const declParts = body.split(/,(?=\s*@)/);
            for (const part of declParts) {
              const dm = /^\s*(@[A-Za-z_][A-Za-z0-9_]*)\s+([A-Za-z0-9_]+(?:\s*\([^)]+\))?)(?:\s*=\s*([\s\S]+))?$/i.exec(part.trim());
              if (!dm) {
                throw { number: 102, severity: 15, code: 'SYNTAX_ERROR', message: `DECLARE 语法错误：${part.trim()}` };
              }
              const varName = dm[1];
              const varType = dm[2].toUpperCase();
              let value = null;
              if (dm[3] !== undefined) {
                value = evalScalarExpr(entry, dm[3].trim(), batchVars, sysVars);
                value = coerceTsqlType(value, varType);
              }
              batchVars.set(varName.toLowerCase(), { name: varName, type: varType, value });
            }
            continue;
          }

          // 6. SET @var = expr
          const setVarMatch = /^SET\s+(@[A-Za-z_][A-Za-z0-9_]*)\s*=\s*([\s\S]+)$/i.exec(clean);
          if (setVarMatch) {
            const varName = setVarMatch[1];
            const slot = batchVars.get(varName.toLowerCase());
            if (!slot) {
              throw {
                number: 137,
                severity: 15,
                code: 'UNDECLARED_VAR',
                message: `消息 137，级别 15：必须声明标量变量 "${varName}"。`,
              };
            }
            const val = evalScalarExpr(entry, setVarMatch[2].trim(), batchVars, sysVars);
            slot.value = coerceTsqlType(val, slot.type);
            continue;
          }

          // 7. PRINT expr
          const printMatch = /^PRINT\s+([\s\S]+)$/i.exec(clean);
          if (printMatch) {
            const val = evalScalarExpr(entry, printMatch[1].trim(), batchVars, sysVars);
            messages.push({ kind: 'print', text: val === null ? '(NULL)' : String(val) });
            continue;
          }

          // 8. 保护只读库（master 或只读挂载库拒绝 DDL/DML 写操作）
          const isWriteStmt = /^\s*(?:CREATE|ALTER|DROP|INSERT|UPDATE|DELETE|TRUNCATE|REPLACE)\b/i.test(clean);
          if (isWriteStmt && entry.readOnly) {
            throw {
              number: 51002,
              severity: 16,
              code: 'READONLY_CONTEXT_BLOCKED',
              message: `【安全守卫拦截】当前位于只读或系统库 "${entry.name}"，禁止执行建表或写入操作！请先 USE 个人练习库。`,
            };
          }

          // 9. 变量替换与作用域校验
          const sub = substituteBatchVariables(clean, batchVars, sysVars);
          if (sub.missing.length > 0) {
            throw {
              number: 137,
              severity: 15,
              code: 'UNDECLARED_VAR',
              message: `消息 137，级别 15：必须声明标量变量 "${sub.missing[0]}"（若在上一 GO 批次声明，批处理边界已终止其作用域）。`,
            };
          }

          // 10. 事务状态跟踪
          const sqliteSql = transpileTsqlToSqlite(sub.sql, { currentDb: entry.name });
          if (sqliteSql === 'BEGIN TRANSACTION') {
            if (entry.tranCount === 0) {
              entry.db.run('BEGIN TRANSACTION;');
            } else {
              entry.db.run(`SAVEPOINT sp_${entry.tranCount};`);
            }
            entry.tranCount += 1;
            messages.push({ kind: 'info', text: `事务已开启（当前 @@TRANCOUNT = ${entry.tranCount}）。` });
            continue;
          }
          if (sqliteSql === 'COMMIT') {
            if (entry.tranCount <= 0) {
              throw { number: 3902, severity: 16, code: 'NO_ACTIVE_TRAN', message: '消息 3902：COMMIT TRANSACTION 请求没有对应的 BEGIN TRANSACTION。' };
            }
            entry.tranCount -= 1;
            if (entry.tranCount === 0) {
              entry.db.run('COMMIT;');
            } else {
              entry.db.run(`RELEASE SAVEPOINT sp_${entry.tranCount};`);
            }
            messages.push({ kind: 'info', text: `事务已提交（当前 @@TRANCOUNT = ${entry.tranCount}）。` });
            continue;
          }
          if (sqliteSql === 'ROLLBACK') {
            if (entry.tranCount <= 0) {
              throw { number: 3903, severity: 16, code: 'NO_ACTIVE_TRAN', message: '消息 3903：ROLLBACK TRANSACTION 请求没有对应的 BEGIN TRANSACTION。' };
            }
            entry.db.run('ROLLBACK;');
            entry.tranCount = 0;
            messages.push({ kind: 'info', text: '事务已全部回滚（当前 @@TRANCOUNT = 0）。' });
            continue;
          }

          // 11. 真实 SQLite WASM 执行
          if (/^\s*(?:SELECT|WITH|PRAGMA|EXPLAIN)\b/i.test(sqliteSql)) {
            const rsList = execRawSelect(entry, sqliteSql);
            for (const rs of rsList) {
              results.push(rs);
              lastRowCount = rs.rows.length;
              messages.push({ kind: 'info', text: `(${rs.rows.length} 行受影响 / 返回)` });
            }
            if (rsList.length === 0) {
              // 空结果集但合法 SELECT：提取列名
              const stmt = entry.db.prepare(sqliteSql);
              const cols = stmt.getColumnNames();
              stmt.free();
              results.push({ columns: cols, rows: [] });
              lastRowCount = 0;
              messages.push({ kind: 'info', text: '(0 行返回)' });
            }
          } else {
            entry.db.run(sqliteSql);
            const changed = entry.db.getRowsModified();
            lastRowCount = changed;
            totalRowsAffected += changed;
            if (/^\s*(?:INSERT|UPDATE|DELETE|REPLACE)\b/i.test(sqliteSql)) {
              messages.push({ kind: 'info', text: `(${changed} 行受影响)` });
            } else {
              messages.push({ kind: 'info', text: '命令已成功完成。' });
            }
          }
        } catch (err) {
          const formatted = err?.number
            ? {
                number: err.number,
                severity: err.severity || 16,
                line: batch.startLine,
                code: err.code || 'TSQL_ERROR',
                kind: 'error',
                text: err.message,
              }
            : formatSqlError(err, batch.startLine);
          messages.push(formatted);
          errors.push({ code: formatted.code, number: formatted.number, line: formatted.line, message: formatted.text });
        }
      }
    }

    const elapsedMs = Math.max(0, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0));
    const ok = errors.length === 0;
    return withExecutionEnvelope({
      ok,
      error: !ok,
      db: currentDb,
      results,
      resultSets: results,
      rowsAffected: totalRowsAffected,
      tranCount: getActiveEntry().tranCount,
      elapsedMs,
      messages,
      errors,
    }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
  }

  /**
   * 仅做语法与作用域检查（不改动任何表与数据）
   */
  function checkSyntax(sqlText) {
    ensureOpen();
    const entry = getActiveEntry();
    const batches = splitTsqlBatches(sqlText);
    const errors = [];
    const spName = `sp_syntax_${Date.now()}`;
    entry.db.run(`SAVEPOINT ${spName};`);
    try {
      for (const batch of batches) {
        const vars = new Map();
        const stmts = splitSqlStatements(batch.sql);
        for (const rawStmt of stmts) {
          const clean = stripSqlComments(rawStmt);
          if (!clean) continue;
          if (/^(?:SET\s+NOCOUNT|USE\s+|CREATE\s+DATABASE|DROP\s+DATABASE|BEGIN\s+TRAN|COMMIT|ROLLBACK|PRINT\s+)/i.test(clean)) {
            continue;
          }
          if (/^DECLARE\s+@/i.test(clean)) {
            const m = /^DECLARE\s+(@[A-Za-z_][A-Za-z0-9_]*)/i.exec(clean);
            if (m) vars.set(m[1].toLowerCase(), { value: 0 });
            continue;
          }
          if (/^SET\s+@/i.test(clean)) {
            const m = /^SET\s+(@[A-Za-z_][A-Za-z0-9_]*)/i.exec(clean);
            if (m && !vars.has(m[1].toLowerCase())) {
              errors.push({ code: 'UNDECLARED_VAR', line: batch.startLine, message: `消息 137：必须声明标量变量 "${m[1]}"。` });
            }
            continue;
          }
          const sub = substituteBatchVariables(clean, vars, { '@@ROWCOUNT': 0, '@@TRANCOUNT': 0 });
          if (sub.missing.length) {
            errors.push({ code: 'UNDECLARED_VAR', line: batch.startLine, message: `消息 137：必须声明标量变量 "${sub.missing[0]}"。` });
            continue;
          }
          const sqliteSql = transpileTsqlToSqlite(sub.sql, { currentDb: entry.name });
          try {
            const stmt = entry.db.prepare(sqliteSql);
            stmt.free();
          } catch (e) {
            // 仅语法错误直接报；若因前序建表语句未落盘导致 no such table，跳过对象存在性错误
            if (!/no such table/i.test(String(e.message || ''))) {
              const fe = formatSqlError(e, batch.startLine);
              errors.push({ code: fe.code, line: batch.startLine, message: fe.text });
            }
          }
        }
      }
    } finally {
      entry.db.run(`ROLLBACK TO ${spName};`);
      entry.db.run(`RELEASE ${spName};`);
    }

    return withExecutionEnvelope({
      ok: errors.length === 0,
      db: entry.name,
      batchCount: batches.length,
      errors,
      message: errors.length === 0
        ? `语法检查通过（共 ${batches.length} 个批次，未发现语法或跨批次变量错误）。`
        : `语法检查发现 ${errors.length} 处问题。`,
    }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
  }

  /**
   * 影响行事前预览（E12 / SSMS 必备）：在 SAVEPOINT 内真实执行并对比受影响行，随后回滚！
   */
  function previewImpact(sqlText) {
    ensureOpen();
    const entry = getActiveEntry();
    const clean = stripSqlComments(sqlText).replace(/;\s*$/, '');
    const dmlMatch = /^\s*(UPDATE|DELETE)\s+(?:FROM\s+)?(?:(?:\[?dbo\]?\.)?\[?([A-Za-z_][A-Za-z0-9_]*)\]?)/i.exec(clean);
    if (!dmlMatch) {
      return withExecutionEnvelope({
        ok: false,
        supported: false,
        message: '影响行预览适用于单条 UPDATE 或 DELETE 语句。',
        errors: [{ code: 'NOT_UPDATE_DELETE', message: '请提供 UPDATE 或 DELETE 语句进行影响行预览。' }],
      }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
    }

    const op = dmlMatch[1].toUpperCase();
    const tableName = dmlMatch[2];
    const hasWhere = /\bWHERE\b/i.test(clean);
    const sp = `sp_preview_${Date.now()}`;

    try {
      const beforeRs = execRawSelect(entry, `SELECT rowid AS __rid, * FROM "${tableName}"`);
      const beforeRows = beforeRs[0]?.rows || [];
      const columns = (beforeRs[0]?.columns || []).slice(1);
      const beforeByRid = new Map(beforeRows.map((r) => [r[0], r.slice(1)]));

      entry.db.run(`SAVEPOINT ${sp};`);
      const sqliteSql = transpileTsqlToSqlite(clean, { currentDb: entry.name });
      entry.db.run(sqliteSql);
      const affectedCount = entry.db.getRowsModified();
      const afterRs = execRawSelect(entry, `SELECT rowid AS __rid, * FROM "${tableName}"`);
      const afterRows = afterRs[0]?.rows || [];
      const afterByRid = new Map(afterRows.map((r) => [r[0], r.slice(1)]));

      entry.db.run(`ROLLBACK TO ${sp};`);
      entry.db.run(`RELEASE ${sp};`);

      const diffs = [];
      for (const [rid, before] of beforeByRid.entries()) {
        const after = afterByRid.get(rid);
        if (!after) {
          diffs.push({ kind: 'DELETE', before, after: null });
        } else if (JSON.stringify(before) !== JSON.stringify(after)) {
          diffs.push({ kind: 'UPDATE', before, after });
        }
      }

      const dangerFullTable = !hasWhere && beforeRows.length > 0 && affectedCount === beforeRows.length;
      return withExecutionEnvelope({
        ok: true,
        supported: true,
        op,
        tableName,
        hasWhere,
        dangerFullTable,
        totalRowsInTable: beforeRows.length,
        affectedCount,
        columns,
        diffs,
        warning: dangerFullTable
          ? `高危预警：该 ${op} 语句缺少 WHERE 条件，将影响 ${tableName} 表全部 ${affectedCount} 行！本次预览已自动回滚，尚未写入。`
          : `安全预览完成：预计影响 ${tableName} 表 ${affectedCount} / ${beforeRows.length} 行（尚未提交落盘）。`,
      }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
    } catch (err) {
      try {
        entry.db.run(`ROLLBACK TO ${sp};`);
        entry.db.run(`RELEASE ${sp};`);
      } catch { /* ignore */ }
      const fe = formatSqlError(err, 1);
      return withExecutionEnvelope({
        ok: false,
        supported: true,
        errors: [{ code: fe.code, message: fe.text }],
        message: fe.text,
      }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
    }
  }

  /**
   * 查询计划：真实 SQLite EXPLAIN QUERY PLAN（沙盒实算）+ 明确分开标注的教学估算提示
   */
  function explainPlan(sqlText) {
    ensureOpen();
    const entry = getActiveEntry();
    const clean = stripSqlComments(sqlText).replace(/;\s*$/, '');
    const sqliteSql = transpileTsqlToSqlite(clean, { currentDb: entry.name });
    try {
      const rs = execRawSelect(entry, `EXPLAIN QUERY PLAN ${sqliteSql}`);
      const planRows = (rs[0]?.rows || []).map((r) => ({
        id: r[0],
        parent: r[1],
        notused: r[2],
        detail: String(r[3] ?? ''),
      }));
      const usesIndex = planRows.some((p) => /SEARCH\b.*\bUSING\b.*INDEX/i.test(p.detail));
      const fullScan = planRows.some((p) => /\bSCAN\b/i.test(p.detail));
      return withExecutionEnvelope({
        ok: true,
        db: entry.name,
        planSourceLabel: '沙盒实算（SQLite EXPLAIN QUERY PLAN）· 非 SQL Server 真实物理计划',
        usesIndex,
        fullScan,
        accessPattern: usesIndex ? 'INDEX SEARCH（索引查找）' : fullScan ? 'TABLE SCAN（全表扫描）' : 'OTHER',
        steps: planRows,
        simulationNote: '提示：如需观察 SQL Server 真实逻辑读与缓冲池计划，请于隔离实库中运行 SET STATISTICS IO ON。',
      }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
    } catch (err) {
      const fe = formatSqlError(err, 1);
      return withExecutionEnvelope({
        ok: false,
        db: entry.name,
        errors: [{ code: fe.code, message: fe.text }],
        steps: [],
      }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
    }
  }

  /**
   * 读取实时对象资源管理器目录（表、列、主键、外键、视图、索引）
   */
  function getCatalog() {
    ensureOpen();
    const databases = [];
    for (const entry of dbs.values()) {
      const tables = [];
      const views = [];
      const indexes = [];
      const columns = {};
      const foreignKeys = {};

      const masterRows = entry.db.exec(
        `SELECT type, name, tbl_name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type, name;`
      )[0]?.values || [];

      for (const [type, name, tblName, sql] of masterRows) {
        if (type === 'table') {
          tables.push(name);
          const colRes = entry.db.exec(`PRAGMA table_info("${name}");`)[0]?.values || [];
          columns[name] = colRes.map((c) => ({
            cid: c[0],
            name: c[1],
            type: c[2] || 'TEXT',
            notNull: Boolean(c[3]),
            defaultValue: c[4],
            isPk: Boolean(c[5]),
          }));
          const fkRes = entry.db.exec(`PRAGMA foreign_key_list("${name}");`)[0]?.values || [];
          foreignKeys[name] = fkRes.map((f) => ({
            from: f[3],
            refTable: f[2],
            refCol: f[4],
          }));
        } else if (type === 'view') {
          views.push(name);
          const colRes = entry.db.exec(`PRAGMA table_info("${name}");`)[0]?.values || [];
          columns[name] = colRes.map((c) => ({
            cid: c[0],
            name: c[1],
            type: c[2] || 'TEXT',
            notNull: Boolean(c[3]),
            defaultValue: c[4],
            isPk: false,
          }));
        } else if (type === 'index') {
          indexes.push({ name, table: tblName, sql });
        }
      }

      databases.push({
        name: entry.name,
        state: 'ONLINE',
        readOnly: entry.readOnly,
        isSystem: isSystemDb(entry.name),
        tranCount: entry.tranCount,
        tables,
        views,
        indexes,
        columns,
        foreignKeys,
      });
    }

    return withExecutionEnvelope({
      currentDb,
      databases,
    }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
  }

  /**
   * 导出指定数据库的建表/视图/索引 DDL 与数据 INSERT 脚本（E10 导出脚本与跨库复跑）
   */
  function exportSchemaScript(dbName = currentDb) {
    ensureOpen();
    const entry = dbs.get(String(dbName || currentDb).toLowerCase());
    if (!entry) throw new Error(`数据库 "${dbName}" 不存在`);
    const lines = [`-- 导出自沙盒数据库：${entry.name}`, `-- 导出时间：${new Date().toISOString()}`, ''];
    const objs = entry.db.exec(
      `SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY CASE type WHEN 'table' THEN 1 WHEN 'index' THEN 2 WHEN 'view' THEN 3 ELSE 4 END, rowid;`
    )[0]?.values || [];

    const tableNames = [];
    for (const [type, name, sql] of objs) {
      lines.push(`${sql};`);
      if (type === 'table') tableNames.push(name);
    }
    lines.push('');
    for (const tbl of tableNames) {
      const rs = execRawSelect(entry, `SELECT * FROM "${tbl}"`)[0];
      if (!rs || !rs.rows.length) continue;
      const colList = rs.columns.map((c) => `"${c}"`).join(', ');
      for (const row of rs.rows) {
        const vals = row.map(formatSqlLiteral).join(', ');
        lines.push(`INSERT INTO "${tbl}" (${colList}) VALUES (${vals});`);
      }
    }
    return lines.join('\n');
  }

  /**
   * 在另一独立空白沙盒库复跑导出脚本并逐表核对结构与行数（E10 核心验收）
   */
  function replayInFreshDatabase(sourceDbName, targetDbName, scriptOverride) {
    ensureOpen();
    const src = dbs.get(String(sourceDbName || currentDb).toLowerCase());
    if (!src) {
      return withExecutionEnvelope({
        ok: false,
        errors: [{ code: 'SOURCE_NOT_FOUND', message: `源库 "${sourceDbName}" 不存在。` }],
      }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
    }
    const cleanTarget = String(targetDbName || `${src.name}_Replay`).trim();
    if (dbs.has(cleanTarget.toLowerCase())) {
      dbs.get(cleanTarget.toLowerCase()).db.close();
      dbs.delete(cleanTarget.toLowerCase());
    }
    const script = scriptOverride ?? exportSchemaScript(src.name);
    createDatabaseInternal(cleanTarget, { readOnly: false });
    const prevDb = currentDb;
    const execRes = execute(script, { db: cleanTarget });
    currentDb = prevDb;

    // 逐表比对结构与行数
    const catalog = getCatalog();
    const srcInfo = catalog.databases.find((d) => d.name === src.name);
    const dstInfo = catalog.databases.find((d) => d.name === cleanTarget);
    const diffs = [];
    for (const tbl of srcInfo?.tables || []) {
      const sCount = execRawSelect(src, `SELECT COUNT(*) FROM "${tbl}"`)[0]?.rows?.[0]?.[0] ?? 0;
      const dEntry = dbs.get(cleanTarget.toLowerCase());
      const dHas = dstInfo?.tables?.includes(tbl);
      const dCount = dHas ? (execRawSelect(dEntry, `SELECT COUNT(*) FROM "${tbl}"`)[0]?.rows?.[0]?.[0] ?? 0) : -1;
      const sCols = (srcInfo.columns[tbl] || []).map((c) => c.name).join(',');
      const dCols = (dstInfo?.columns?.[tbl] || []).map((c) => c.name).join(',');
      if (!dHas || sCount !== dCount || sCols !== dCols) {
        diffs.push({ table: tbl, sourceRows: sCount, targetRows: dCount, sourceCols: sCols, targetCols: dCols });
      }
    }

    return withExecutionEnvelope({
      ok: execRes.ok && diffs.length === 0,
      sourceDb: src.name,
      targetDb: cleanTarget,
      tableCount: srcInfo?.tables?.length || 0,
      diffs,
      execResult: execRes,
      summary: execRes.ok && diffs.length === 0
        ? `✅ 独立库 "${cleanTarget}" 复跑比对完全一致（${srcInfo?.tables?.length || 0} 张表结构与行数 100% 吻合）。`
        : `❌ 复跑存在差异或错误：${execRes.errors?.[0]?.message || `${diffs.length} 张表不一致`}`,
    }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
  }

  /**
   * 检查指定库是否已存在任何用户表或视图（用于防重开窗口重复灌库）
   */
  function hasUserObjects(dbName = currentDb) {
    ensureOpen();
    const entry = dbs.get(String(dbName || currentDb).toLowerCase());
    if (!entry) return false;
    const rows = entry.db.exec(
      `SELECT COUNT(*) FROM sqlite_master WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%';`
    )[0]?.values;
    return Number(rows?.[0]?.[0] || 0) > 0;
  }

  /**
   * 重置指定独立沙盒库为空白（或按新脚本重建，例如切换交叉数据集时调用；禁止重置 master）
   */
  function resetDatabase(dbName = currentDb, seedSql = '') {
    ensureOpen();
    const clean = String(dbName || currentDb).trim();
    if (isSystemDb(clean) || (protectLegacyNames && isProtectedLegacyDb(clean))) {
      return withExecutionEnvelope({
        ok: false,
        errors: [{ code: 'PROTECTED_DB_BLOCKED', message: `禁止重置系统库或受保护库 "${clean}"。` }],
      }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
    }
    const key = clean.toLowerCase();
    const old = dbs.get(key);
    if (old) {
      try { old.db.close(); } catch { /* ignore */ }
      dbs.delete(key);
    }
    createDatabaseInternal(clean, { readOnly: false });
    currentDb = clean;
    if (seedSql && String(seedSql).trim()) {
      return execute(seedSql, { db: clean });
    }
    return withExecutionEnvelope({
      ok: true,
      db: clean,
      results: [],
      resultSets: [],
      rowsAffected: 0,
      messages: [{ kind: 'info', text: `沙盒数据库 "${clean}" 已重置为空白状态。` }],
      errors: [],
    }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
  }

  /**
   * 导出所有用户沙盒库快照（SQL 脚本格式，便于续讲恢复与切课隔离）
   */
  function exportSnapshot() {
    ensureOpen();
    const dbScripts = {};
    for (const entry of dbs.values()) {
      if (isSystemDb(entry.name)) continue;
      dbScripts[entry.name] = exportSchemaScript(entry.name);
    }
    return { currentDb, dbScripts };
  }

  /**
   * 从快照恢复用户沙盒库状态（仅在空库或显式恢复时执行，不覆盖系统库）
   */
  function importSnapshot(snapshot) {
    ensureOpen();
    if (!snapshot || typeof snapshot !== 'object' || !snapshot.dbScripts) return { ok: false };
    for (const [name, script] of Object.entries(snapshot.dbScripts)) {
      if (isSystemDb(name) || (protectLegacyNames && isProtectedLegacyDb(name))) continue;
      resetDatabase(name, script);
    }
    if (snapshot.currentDb && dbs.has(String(snapshot.currentDb).toLowerCase())) {
      currentDb = dbs.get(String(snapshot.currentDb).toLowerCase()).name;
    }
    return { ok: true, currentDb };
  }

  function destroy() {
    if (disposed) return;
    disposed = true;
    for (const entry of dbs.values()) {
      try {
        entry.db.close();
      } catch { /* ignore */ }
    }
    dbs.clear();
  }

  return {
    get currentDb() { return currentDb; },
    execute,
    query: (sql, opts) => execute(sql, opts),
    checkSyntax,
    previewImpact,
    explainPlan,
    getCatalog,
    hasUserObjects,
    resetDatabase,
    exportSchemaScript,
    replayInFreshDatabase,
    exportSnapshot,
    importSnapshot,
    listDatabases: () => Array.from(dbs.values()).map((d) => d.name),
    switchDatabase: (name) => execute(`USE [${name}];`),
    destroy,
  };
}

/**
 * 简单 T-SQL 标量类型强转（用于 E20 变量与精度演示）
 */
function coerceTsqlType(val, typeStr) {
  if (val === null || val === undefined) return null;
  const upper = String(typeStr || '').toUpperCase();
  if (/^(?:BIG|SMALL|TINY)?INT\b/.test(upper)) {
    const n = Number(val);
    return Number.isFinite(n) ? Math.trunc(n) : 0;
  }
  const decMatch = /^(?:DECIMAL|NUMERIC)\s*\(\s*(\d+)\s*,\s*(\d+)\s*\)/.exec(upper);
  if (decMatch) {
    const scale = Number(decMatch[2]);
    const n = Number(val);
    if (!Number.isFinite(n)) return 0;
    const factor = 10 ** scale;
    return Math.round((n + Number.EPSILON) * factor) / factor;
  }
  if (/^BIT\b/.test(upper)) {
    return Number(val) ? 1 : 0;
  }
  return val;
}
