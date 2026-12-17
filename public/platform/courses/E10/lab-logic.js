/**
 * E10《实验二 · 创建和管理数据库与表》动态实验逻辑（纯 ESM，零 DOM 依赖，Node/浏览器双端兼容）
 * 真实解析并执行 DDL / DML / 约束校验 / 无损 ALTER / 幂等守卫 / 双空白独立环境跨库复跑与结构数据比对。
 * 严禁硬编码固定成功；只读查询绝不修改表结构或伪造完成状态。
 */

const PROTECTED_DBS = new Set([
  'master',
  'model',
  'msdb',
  'tempdb',
  'xiangnong_lab',
  'xiangnong_lab_full',
  'xiangnong_lab_diff',
  'xiangnong_lab_time',
  'xn24_01',
]);

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function stripIdentifier(raw) {
  return String(raw || '')
    .trim()
    .replace(/^dbo\./i, '')
    .replace(/^\[|\]$/g, '')
    .replace(/^"|"$/g, '')
    .replace(/^`|`$/g, '')
    .trim();
}

function normalizeKey(name) {
  return stripIdentifier(name).toLowerCase();
}

function createBlankEnv(dbName) {
  return {
    dbName,
    tables: {}, // key: lowerTableName -> { name, columns: [{ name, type, notNull }], primaryKey: [], foreignKeys: [{ column, refTable, refColumn }], checks: [{ name, expr }], rows: [] }
    history: [],
  };
}

function parseSqlLiteral(raw) {
  const s = String(raw || '').trim();
  if (/^NULL$/i.test(s)) return null;
  if (/^N?'([\s\S]*)'$/i.test(s)) {
    return s.replace(/^N?'/i, '').replace(/'$/, '').replace(/''/g, "'");
  }
  if (/^-?\d+(\.\d+)?$/.test(s)) {
    return Number(s);
  }
  return s;
}

function splitTopLevelCommas(str) {
  const parts = [];
  let depth = 0;
  let inQuote = false;
  let cur = '';
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === "'" && str[i - 1] !== '\\') {
      inQuote = !inQuote;
      cur += ch;
      continue;
    }
    if (!inQuote) {
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      else if (ch === ',' && depth === 0) {
        if (cur.trim()) parts.push(cur.trim());
        cur = '';
        continue;
      }
    }
    cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

function splitSqlStatements(sqlText) {
  const cleaned = String(sqlText || '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split(/\r?\n/)
    .map((line) => line.replace(/--.*$/, ''))
    .join('\n');

  const batches = cleaned.split(/^\s*GO\s*$/gim);
  const rawStmts = [];
  for (const batch of batches) {
    let inQuote = false;
    let cur = '';
    for (let i = 0; i < batch.length; i++) {
      const ch = batch[i];
      if (ch === "'") inQuote = !inQuote;
      if (ch === ';' && !inQuote) {
        if (cur.trim()) rawStmts.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    if (cur.trim()) rawStmts.push(cur.trim());
  }

  // Merge standalone ELSE <stmt> back onto previous IF NOT EXISTS statement
  const merged = [];
  for (const stmt of rawStmts) {
    if (/^ELSE\b/i.test(stmt) && merged.length > 0 && /^IF\s+NOT\s+EXISTS\b/i.test(merged[merged.length - 1])) {
      merged[merged.length - 1] = `${merged[merged.length - 1]}\n${stmt}`;
    } else {
      merged.push(stmt);
    }
  }
  return merged;
}

function evalSimpleCheck(expr, row) {
  const m = String(expr || '')
    .trim()
    .match(/^\(?([A-Za-z_][A-Za-z0-9_]*)\s*(>=|<=|<>|!=|=|>|<)\s*(-?\d+(?:\.\d+)?|'[^']*')\)?$/);
  if (!m) return true;
  const colName = m[1];
  const op = m[2];
  const rhs = parseSqlLiteral(m[3]);
  const actualKey = Object.keys(row).find((k) => k.toLowerCase() === colName.toLowerCase());
  const lhs = actualKey ? row[actualKey] : undefined;
  if (lhs === null || lhs === undefined) return true;
  switch (op) {
    case '>=': return lhs >= rhs;
    case '>': return lhs > rhs;
    case '<=': return lhs <= rhs;
    case '<': return lhs < rhs;
    case '=': return lhs === rhs;
    case '<>':
    case '!=': return lhs !== rhs;
    default: return true;
  }
}

function matchWhereClause(whereText, row) {
  if (!whereText || !whereText.trim()) return true;
  const clauses = whereText.split(/\s+AND\s+/i);
  for (const rawClause of clauses) {
    const c = rawClause.trim().replace(/^\(|\)$/g, '').trim();
    let m = c.match(/^([A-Za-z_][A-Za-z0-9_]*)\s+IS\s+NULL$/i);
    if (m) {
      const k = Object.keys(row).find((x) => x.toLowerCase() === m[1].toLowerCase());
      if (k === undefined || row[k] !== null) return false;
      continue;
    }
    m = c.match(/^([A-Za-z_][A-Za-z0-9_]*)\s+IS\s+NOT\s+NULL$/i);
    if (m) {
      const k = Object.keys(row).find((x) => x.toLowerCase() === m[1].toLowerCase());
      if (k === undefined || row[k] === null) return false;
      continue;
    }
    m = c.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*(=|<>|!=|>=|<=|>|<)\s*(.+)$/);
    if (m) {
      const k = Object.keys(row).find((x) => x.toLowerCase() === m[1].toLowerCase());
      if (k === undefined) return false;
      const lhs = row[k];
      const rhs = parseSqlLiteral(m[3]);
      const op = m[2];
      const ok =
        op === '=' ? lhs === rhs
        : op === '<>' || op === '!=' ? lhs !== rhs
        : op === '>=' ? lhs >= rhs
        : op === '<=' ? lhs <= rhs
        : op === '>' ? lhs > rhs
        : op === '<' ? lhs < rhs
        : false;
      if (!ok) return false;
      continue;
    }
  }
  return true;
}

function findColumn(table, colName) {
  return table.columns.find((c) => c.name.toLowerCase() === String(colName || '').toLowerCase());
}

function validateRowAgainstTable(env, table, row, existingRowsToCheck) {
  // 1. NOT NULL
  for (const col of table.columns) {
    if (col.notNull && (row[col.name] === null || row[col.name] === undefined)) {
      return {
        code: 'SQL_515_NOT_NULL',
        message: `无法将 NULL 值插入表 ${table.name} 的非空列 ${col.name}。`,
        hint: `请为 ${col.name} 提供有效的非空值。`,
      };
    }
  }

  // 2. PRIMARY KEY uniqueness
  if (table.primaryKey.length > 0) {
    for (const pkCol of table.primaryKey) {
      if (row[pkCol] === null || row[pkCol] === undefined) {
        return {
          code: 'SQL_515_PK_NULL',
          message: `表 ${table.name} 主键列 ${pkCol} 不允许为 NULL。`,
          hint: '主键值必须非空且唯一。',
        };
      }
    }
    const dup = existingRowsToCheck.some((r) =>
      table.primaryKey.every((pkCol) => r[pkCol] === row[pkCol])
    );
    if (dup) {
      const pkVal = table.primaryKey.map((c) => `${c}=${row[c]}`).join(', ');
      return {
        code: 'SQL_2627_PK_VIOLATION',
        message: `违反 PRIMARY KEY 约束：表 ${table.name} 中已存在重复主键 (${pkVal})。`,
        hint: '同库重复执行脚本时，请使用 IF NOT EXISTS 守卫避免重复写入已有主键记录。',
      };
    }
  }

  // 3. CHECK constraints
  for (const chk of table.checks) {
    if (!evalSimpleCheck(chk.expr, row)) {
      return {
        code: 'SQL_547_CHECK',
        message: `语句与表 ${table.name} 的 CHECK 约束 (${chk.expr}) 冲突，操作已终止。`,
        hint: `请检查写入值是否满足业务边界规则：${chk.expr}。`,
      };
    }
  }

  // 4. FOREIGN KEY constraints
  for (const fk of table.foreignKeys) {
    const val = row[fk.column];
    if (val === null || val === undefined) continue;
    const parent = env.tables[normalizeKey(fk.refTable)];
    if (!parent) {
      return {
        code: 'SQL_1767_FK_TARGET_MISSING',
        message: `外键引用的父表 ${fk.refTable} 不存在。`,
        hint: `请先创建父表 ${fk.refTable}，再操作子表 ${table.name}。`,
      };
    }
    const parentCol = findColumn(parent, fk.refColumn)?.name || fk.refColumn;
    const existsInParent = parent.rows.some((r) => r[parentCol] === val);
    if (!existsInParent) {
      return {
        code: 'SQL_547_FK',
        message: `语句与 FOREIGN KEY 约束冲突：表 ${table.name}.${fk.column}=${val} 在父表 ${parent.name}.${parentCol} 中不存在对应记录。`,
        hint: `先向父表 ${parent.name} 写入对应主键记录，或核对子表外键值是否有效。`,
      };
    }
  }

  return null;
}

function executeSingleStatement(env, stmt) {
  const trimmed = stmt.trim();
  if (!trimmed || /^SET\s+NOCOUNT\b/i.test(trimmed) || /^SET\s+NOEXEC\b/i.test(trimmed)) {
    return { ok: true, kind: 'noop', message: '会话选项已应用', affectedRows: 0 };
  }

  // Guard: USE <db>
  let m = trimmed.match(/^USE\s+([A-Za-z0-9_\[\]]+)$/i);
  if (m) {
    const targetDb = stripIdentifier(m[1]);
    if (PROTECTED_DBS.has(targetDb.toLowerCase())) {
      return {
        ok: false,
        code: 'SQL_GUARD_PROTECTED_DB',
        message: `【安全守卫拦截】严禁在系统库或受保护五库（${targetDb}）中执行实验操作！`,
        hint: '请切换到个人空白独立练习库（如 XN_E10_ENV_A）。',
      };
    }
    env.dbName = targetDb;
    return { ok: true, kind: 'use', message: `已切换至独立练习库 ${targetDb}`, affectedRows: 0 };
  }

  // Guard: CREATE DATABASE <db>
  m = trimmed.match(/^CREATE\s+DATABASE\s+([A-Za-z0-9_\[\]]+)$/i);
  if (m) {
    const targetDb = stripIdentifier(m[1]);
    if (PROTECTED_DBS.has(targetDb.toLowerCase())) {
      return {
        ok: false,
        code: 'SQL_GUARD_PROTECTED_DB',
        message: `【安全守卫拦截】严禁使用系统库或受保护库名（${targetDb}）建库！`,
        hint: '请使用白名单个人练习库前缀，如 XN_E10_ENV_A。',
      };
    }
    env.dbName = targetDb;
    env.tables = {};
    return { ok: true, kind: 'create_database', message: `已创建空白独立数据库 ${targetDb}`, affectedRows: 0 };
  }

  // Guard: DROP TABLE / DROP DATABASE forbidden as lazy rerun shortcut
  if (/^DROP\s+(TABLE|DATABASE)\b/i.test(trimmed)) {
    return {
      ok: false,
      code: 'SQL_DESTRUCTIVE_DROP_FORBIDDEN',
      message: '【工程规范拦截】严禁使用 DROP TABLE / DROP DATABASE 粗暴清场，这会抹掉已有存量业务数据！',
      hint: '请使用 ALTER TABLE 保留数据演进结构，并用 IF OBJECT_ID / IF COL_LENGTH / IF NOT EXISTS 实现安全幂等重跑。',
    };
  }

  // Idempotent guard: IF OBJECT_ID('dbo.X', 'U') IS NULL CREATE TABLE ...
  m = trimmed.match(/^IF\s+OBJECT_ID\s*\(\s*N?'([^']+)'\s*,\s*N?'U'\s*\)\s+IS\s+NULL\s+(?:BEGIN\s+)?([\s\S]+?)(?:\s+END)?$/i);
  if (m) {
    const targetTable = normalizeKey(m[1]);
    if (env.tables[targetTable]) {
      return {
        ok: true,
        kind: 'guard_skip',
        message: `幂等守卫生效：表 ${stripIdentifier(m[1])} 已存在，安全跳过建表。`,
        affectedRows: 0,
      };
    }
    return executeSingleStatement(env, m[2].trim());
  }

  // Idempotent guard: IF COL_LENGTH('dbo.X', 'Col') IS NULL ALTER TABLE ...
  m = trimmed.match(/^IF\s+COL_LENGTH\s*\(\s*N?'([^']+)'\s*,\s*N?'([^']+)'\s*\)\s+IS\s+NULL\s+(?:BEGIN\s+)?([\s\S]+?)(?:\s+END)?$/i);
  if (m) {
    const tbl = env.tables[normalizeKey(m[1])];
    const colName = stripIdentifier(m[2]);
    if (tbl && findColumn(tbl, colName)) {
      return {
        ok: true,
        kind: 'guard_skip',
        message: `幂等守卫生效：列 ${tbl.name}.${colName} 已存在，安全跳过 ALTER TABLE。`,
        affectedRows: 0,
      };
    }
    return executeSingleStatement(env, m[3].trim());
  }

  // Idempotent guard: IF NOT EXISTS (SELECT ... FROM T WHERE ...) <INSERT> [ELSE <UPDATE>]
  m = trimmed.match(/^IF\s+NOT\s+EXISTS\s*\(\s*SELECT\s+[^)]+?\s+FROM\s+([A-Za-z0-9_.\[\]]+)\s+WHERE\s+([^)]+)\)\s+([\s\S]+)$/i);
  if (m) {
    const tbl = env.tables[normalizeKey(m[1])];
    if (!tbl) {
      return {
        ok: false,
        code: 'SQL_208_INVALID_OBJECT',
        message: `对象名 '${stripIdentifier(m[1])}' 无效（表不存在）。`,
        hint: '请先按顺序创建对应数据表。',
      };
    }
    const whereClause = m[2].trim();
    const rest = m[3].trim();
    const elseMatch = rest.match(/^([\s\S]+?)\s+ELSE\s+([\s\S]+)$/i);
    const thenStmt = elseMatch ? elseMatch[1].trim() : rest;
    const elseStmt = elseMatch ? elseMatch[2].trim() : null;
    const exists = tbl.rows.some((r) => matchWhereClause(whereClause, r));
    if (!exists) {
      return executeSingleStatement(env, thenStmt);
    }
    if (elseStmt) {
      return executeSingleStatement(env, elseStmt);
    }
    return {
      ok: true,
      kind: 'guard_skip',
      message: `幂等守卫生效：${tbl.name} 已存在满足 (${whereClause}) 的记录，跳过重复插入。`,
      affectedRows: 0,
    };
  }

  // CREATE TABLE
  m = trimmed.match(/^CREATE\s+TABLE\s+([A-Za-z0-9_.\[\]]+)\s*\(([\s\S]+)\)$/i);
  if (m) {
    const tableName = stripIdentifier(m[1]);
    const key = normalizeKey(tableName);
    if (env.tables[key]) {
      return {
        ok: false,
        code: 'SQL_2714_OBJECT_EXISTS',
        message: `数据库中已存在名为 '${tableName}' 的对象（SQL Server 错误 2714）。`,
        hint: '同库重复执行脚本时，请在建表语句前加 IF OBJECT_ID(\'dbo.' + tableName + '\', \'U\') IS NULL 幂等守卫。',
      };
    }
    const bodyParts = splitTopLevelCommas(m[2]);
    const columns = [];
    const primaryKey = [];
    const foreignKeys = [];
    const checks = [];

    for (const part of bodyParts) {
      // Table-level PRIMARY KEY
      let tm = part.match(/^(?:CONSTRAINT\s+\S+\s+)?PRIMARY\s+KEY\s*\(([^)]+)\)/i);
      if (tm) {
        const pkCols = tm[1].split(',').map((s) => stripIdentifier(s));
        primaryKey.push(...pkCols);
        continue;
      }
      // Table-level FOREIGN KEY
      tm = part.match(/^(?:CONSTRAINT\s+\S+\s+)?FOREIGN\s+KEY\s*\(([^)]+)\)\s+REFERENCES\s+([A-Za-z0-9_.\[\]]+)\s*\(([^)]+)\)/i);
      if (tm) {
        foreignKeys.push({
          column: stripIdentifier(tm[1]),
          refTable: stripIdentifier(tm[2]),
          refColumn: stripIdentifier(tm[3]),
        });
        continue;
      }
      // Table-level CHECK
      tm = part.match(/^(?:CONSTRAINT\s+(\S+)\s+)?CHECK\s*\(([\s\S]+)\)$/i);
      if (tm) {
        checks.push({ name: tm[1] || `CK_${tableName}_${checks.length + 1}`, expr: tm[2].trim() });
        continue;
      }

      // Column definition
      const cm = part.match(/^([A-Za-z_][A-Za-z0-9_\[\]]*)\s+([A-Za-z]+(?:\s*\([^)]*\))?)([\s\S]*)$/i);
      if (!cm) continue;
      const colName = stripIdentifier(cm[1]);
      const colType = cm[2].trim().toUpperCase();
      const rest = cm[3] || '';
      const isPk = /\bPRIMARY\s+KEY\b/i.test(rest);
      const notNull = isPk || /\bNOT\s+NULL\b/i.test(rest);
      columns.push({ name: colName, type: colType, notNull });
      if (isPk) primaryKey.push(colName);

      const fkInline = rest.match(/\bREFERENCES\s+([A-Za-z0-9_.\[\]]+)\s*\(([^)]+)\)/i);
      if (fkInline) {
        foreignKeys.push({
          column: colName,
          refTable: stripIdentifier(fkInline[1]),
          refColumn: stripIdentifier(fkInline[2]),
        });
      }
      const chkInline = rest.match(/\bCHECK\s*\(([^)]+)\)/i);
      if (chkInline) {
        checks.push({ name: `CK_${tableName}_${colName}`, expr: chkInline[1].trim() });
      }
    }

    // Verify all foreign key target tables already exist (enforces parent-first DDL order!)
    for (const fk of foreignKeys) {
      const parent = env.tables[normalizeKey(fk.refTable)];
      if (!parent) {
        return {
          ok: false,
          code: 'SQL_1767_FK_TARGET_MISSING',
          message: `外键引用失败：创建表 ${tableName} 时，引用的父表 '${fk.refTable}' 尚未创建（建表顺序倒置）。`,
          hint: `请调整 DDL 顺序，先创建父表 ${fk.refTable}，再创建子表 ${tableName}。`,
        };
      }
      if (!findColumn(parent, fk.refColumn)) {
        return {
          ok: false,
          code: 'SQL_1770_FK_COLUMN_MISSING',
          message: `外键引用失败：父表 ${parent.name} 中不存在列 '${fk.refColumn}'。`,
          hint: `请核对父表 ${parent.name} 的主键列名。`,
        };
      }
    }

    // Mark PK columns as notNull
    for (const pkCol of primaryKey) {
      const c = findColumn({ columns }, pkCol);
      if (c) c.notNull = true;
    }

    env.tables[key] = {
      name: tableName,
      columns,
      primaryKey,
      foreignKeys,
      checks,
      rows: [],
    };
    return {
      ok: true,
      kind: 'create_table',
      table: tableName,
      message: `已成功创建表 ${tableName}（${columns.length} 列，PK=[${primaryKey.join(',')}], FK=${foreignKeys.length}, CHECK=${checks.length}）。`,
      affectedRows: 0,
    };
  }

  // ALTER TABLE ... ADD ...
  m = trimmed.match(/^ALTER\s+TABLE\s+([A-Za-z0-9_.\[\]]+)\s+ADD\s+([A-Za-z_][A-Za-z0-9_]*)\s+([A-Za-z]+(?:\s*\([^)]*\))?)([\s\S]*)$/i);
  if (m) {
    const tbl = env.tables[normalizeKey(m[1])];
    if (!tbl) {
      return {
        ok: false,
        code: 'SQL_208_INVALID_OBJECT',
        message: `无法修改表 '${stripIdentifier(m[1])}'：该表不存在。`,
        hint: '请先建表再执行 ALTER TABLE。',
      };
    }
    const colName = stripIdentifier(m[2]);
    const colType = m[3].trim().toUpperCase();
    const rest = m[4] || '';
    const notNull = /\bNOT\s+NULL\b/i.test(rest);
    if (findColumn(tbl, colName)) {
      return {
        ok: false,
        code: 'SQL_2705_COLUMN_EXISTS',
        message: `表 ${tbl.name} 中的列名 '${colName}' 已存在（SQL Server 错误 2705）。`,
        hint: `请在 ALTER TABLE 前加 IF COL_LENGTH('dbo.${tbl.name}', '${colName}') IS NULL 守卫。`,
      };
    }
    if (notNull && tbl.rows.length > 0 && !/\bDEFAULT\b/i.test(rest)) {
      return {
        ok: false,
        code: 'SQL_4901_NOT_NULL_NO_DEFAULT',
        message: `表 ${tbl.name} 已有 ${tbl.rows.length} 行存量数据，新增 NOT NULL 列 ${colName} 时必须允许 NULL 或指定默认值。`,
        hint: `建议先用 ALTER TABLE ${tbl.name} ADD ${colName} ${colType} NULL 保留旧记录，再定向 UPDATE 回填。`,
      };
    }
    tbl.columns.push({ name: colName, type: colType, notNull });
    for (const r of tbl.rows) {
      r[colName] = null;
    }
    return {
      ok: true,
      kind: 'alter_table',
      table: tbl.name,
      addedColumn: colName,
      message: `已无损为表 ${tbl.name} 新增列 ${colName} (${colType})，保留原有 ${tbl.rows.length} 行记录（既有行 ${colName} 当前为 NULL）。`,
      affectedRows: 0,
    };
  }

  // INSERT INTO
  m = trimmed.match(/^INSERT\s+INTO\s+([A-Za-z0-9_.\[\]]+)\s*(?:\(([^)]+)\))?\s*VALUES\s*([\s\S]+)$/i);
  if (m) {
    const tbl = env.tables[normalizeKey(m[1])];
    if (!tbl) {
      return {
        ok: false,
        code: 'SQL_208_INVALID_OBJECT',
        message: `对象名 '${stripIdentifier(m[1])}' 无效（表不存在）。`,
        hint: '请先执行 CREATE TABLE 创建数据表。',
      };
    }
    const targetCols = m[2]
      ? m[2].split(',').map((c) => stripIdentifier(c))
      : tbl.columns.map((c) => c.name);

    const canonicalCols = [];
    for (const cName of targetCols) {
      const found = findColumn(tbl, cName);
      if (!found) {
        return {
          ok: false,
          code: 'SQL_207_INVALID_COLUMN',
          message: `列名 '${cName}' 在表 ${tbl.name} 中无效。`,
          hint: `请核对表 ${tbl.name} 当前实际列清单：[${tbl.columns.map((x) => x.name).join(', ')}]。`,
        };
      }
      canonicalCols.push(found.name);
    }

    // Extract one or more value tuples: (...), (...)
    const tupleMatches = [...m[3].matchAll(/\(([^)]+)\)/g)];
    if (tupleMatches.length === 0) {
      return {
        ok: false,
        code: 'SQL_102_SYNTAX',
        message: 'INSERT VALUES 语法错误：未找到有效值元组。',
        hint: '示例：INSERT INTO Customer (CustomerID) VALUES (\'C1\');',
      };
    }

    const stagedRows = deepClone(tbl.rows);
    for (const tm of tupleMatches) {
      const vals = splitTopLevelCommas(tm[1]).map(parseSqlLiteral);
      if (vals.length !== canonicalCols.length) {
        return {
          ok: false,
          code: 'SQL_213_VALUE_COUNT_MISMATCH',
          message: `表 ${tbl.name} 插入的列数 (${canonicalCols.length}) 与值个数 (${vals.length}) 不匹配。`,
          hint: '请检查列清单与 VALUES 中的值个数是否一一对应。',
        };
      }
      const newRow = {};
      for (const col of tbl.columns) newRow[col.name] = null;
      canonicalCols.forEach((colName, idx) => {
        newRow[colName] = vals[idx];
      });
      const err = validateRowAgainstTable(env, tbl, newRow, stagedRows);
      if (err) return { ok: false, ...err };
      stagedRows.push(newRow);
    }

    tbl.rows = stagedRows;
    return {
      ok: true,
      kind: 'insert',
      table: tbl.name,
      affectedRows: tupleMatches.length,
      message: `已向 ${tbl.name} 写入 ${tupleMatches.length} 行（当前总计 ${tbl.rows.length} 行）。`,
    };
  }

  // UPDATE
  m = trimmed.match(/^UPDATE\s+([A-Za-z0-9_.\[\]]+)\s+SET\s+([\s\S]+?)(?:\s+WHERE\s+([\s\S]+))?$/i);
  if (m) {
    const tbl = env.tables[normalizeKey(m[1])];
    if (!tbl) {
      return {
        ok: false,
        code: 'SQL_208_INVALID_OBJECT',
        message: `对象名 '${stripIdentifier(m[1])}' 无效（表不存在）。`,
        hint: '请先建表再执行 UPDATE。',
      };
    }
    const assignments = splitTopLevelCommas(m[2]).map((pair) => {
      const eq = pair.indexOf('=');
      return {
        col: stripIdentifier(pair.slice(0, eq)),
        val: parseSqlLiteral(pair.slice(eq + 1)),
      };
    });
    for (const a of assignments) {
      if (!findColumn(tbl, a.col)) {
        return {
          ok: false,
          code: 'SQL_207_INVALID_COLUMN',
          message: `列名 '${a.col}' 在表 ${tbl.name} 中无效。`,
          hint: `请先确认已通过 ALTER TABLE 添加列 ${a.col}。`,
        };
      }
    }
    const whereClause = m[3] || '';
    const nextRows = deepClone(tbl.rows);
    let affected = 0;
    for (let i = 0; i < nextRows.length; i++) {
      if (!matchWhereClause(whereClause, nextRows[i])) continue;
      const candidate = deepClone(nextRows[i]);
      for (const a of assignments) {
        const canonical = findColumn(tbl, a.col).name;
        candidate[canonical] = a.val;
      }
      const others = nextRows.filter((_, idx) => idx !== i);
      const err = validateRowAgainstTable(env, tbl, candidate, others);
      if (err) return { ok: false, ...err };
      nextRows[i] = candidate;
      affected++;
    }
    tbl.rows = nextRows;
    return {
      ok: true,
      kind: 'update',
      table: tbl.name,
      affectedRows: affected,
      message: `表 ${tbl.name} 更新完成，受影响行数：${affected}。`,
    };
  }

  // SELECT (strictly read-only — NEVER mutates env!)
  m = trimmed.match(/^SELECT\s+([\s\S]+?)(?:\s+FROM\s+([A-Za-z0-9_.\[\]]+)(?:\s+WHERE\s+([\s\S]+))?)?$/i);
  if (m) {
    const proj = m[1].trim();
    const fromTable = m[2] ? stripIdentifier(m[2]) : null;
    const whereClause = m[3] || '';

    if (!fromTable) {
      // Context metadata read-only check like SELECT DB_NAME()
      return {
        ok: true,
        kind: 'select',
        readOnly: true,
        columns: ['CurrentDB', 'CurrentDbId', 'SafePracticeEnv'],
        rows: [[env.dbName, 10, !PROTECTED_DBS.has(env.dbName.toLowerCase())]],
        affectedRows: 1,
        message: `只读环境核查：当前库=${env.dbName}（非系统库，安全可用）。`,
      };
    }

    const tbl = env.tables[normalizeKey(fromTable)];
    if (!tbl) {
      return {
        ok: false,
        code: 'SQL_208_INVALID_OBJECT',
        message: `对象名 '${fromTable}' 无效（表不存在）。`,
        hint: '请先执行建表语句。',
      };
    }
    const matched = tbl.rows.filter((r) => matchWhereClause(whereClause, r));
    if (/^COUNT\s*\(\s*\*\s*\)/i.test(proj)) {
      return {
        ok: true,
        kind: 'select',
        readOnly: true,
        columns: ['RowCount'],
        rows: [[matched.length]],
        affectedRows: 1,
        message: `只读查询 ${tbl.name}：共 ${matched.length} 行。`,
      };
    }
    const cols =
      proj === '*'
        ? tbl.columns.map((c) => c.name)
        : splitTopLevelCommas(proj).map((p) => stripIdentifier(p.split(/\s+AS\s+/i)[0]));

    const canonicalCols = [];
    for (const cName of cols) {
      const found = findColumn(tbl, cName);
      if (!found) {
        return {
          ok: false,
          code: 'SQL_207_INVALID_COLUMN',
          message: `列名 '${cName}' 在表 ${tbl.name} 中无效（该列尚未添加）。`,
          hint: `表 ${tbl.name} 当前列清单为：[${tbl.columns.map((x) => x.name).join(', ')}]。`,
        };
      }
      canonicalCols.push(found.name);
    }

    const resultRows = matched.map((r) => canonicalCols.map((c) => r[c]));
    return {
      ok: true,
      kind: 'select',
      readOnly: true,
      columns: canonicalCols,
      rows: resultRows,
      affectedRows: resultRows.length,
      message: `只读查询 ${tbl.name} 返回 ${resultRows.length} 行（未修改任何表结构或数据）。`,
    };
  }

  return {
    ok: false,
    code: 'SQL_UNSUPPORTED_STATEMENT',
    message: `无法解析或暂不支持的语句：${trimmed.slice(0, 80)}`,
    hint: '本课沙盒支持 CREATE DATABASE / USE / CREATE TABLE / ALTER TABLE / INSERT / UPDATE / SELECT 及 IF OBJECT_ID / IF COL_LENGTH / IF NOT EXISTS 幂等守卫。',
  };
}

function runScriptOnEnv(env, sqlText) {
  const working = deepClone(env);
  const stmts = splitSqlStatements(sqlText);
  if (stmts.length === 0) {
    return {
      ok: false,
      env: working,
      results: [],
      error: {
        code: 'SQL_EMPTY_SCRIPT',
        message: 'SQL 脚本为空，未执行任何语句。',
        hint: '请输入有效的建表、改表、写入或查询 SQL。',
      },
    };
  }
  const results = [];
  for (let i = 0; i < stmts.length; i++) {
    const res = executeSingleStatement(working, stmts[i]);
    results.push({ index: i + 1, sql: stmts[i], ...res });
    if (!res.ok) {
      return {
        ok: false,
        env: working,
        results,
        failedAt: i + 1,
        error: {
          code: res.code,
          message: res.message,
          hint: res.hint,
          statementIndex: i + 1,
          statement: stmts[i],
        },
      };
    }
  }
  return { ok: true, env: working, results, error: null };
}

function summarizeEnv(env) {
  const tableNames = Object.values(env.tables).map((t) => t.name).sort();
  const counts = {};
  const schema = {};
  for (const t of Object.values(env.tables)) {
    counts[t.name] = t.rows.length;
    schema[t.name] = {
      columns: t.columns.map((c) => c.name),
      primaryKey: [...t.primaryKey],
      foreignKeys: t.foreignKeys.map((fk) => `${fk.column}->${fk.refTable}.${fk.refColumn}`),
      checks: t.checks.map((ck) => ck.expr),
    };
  }
  const prod = env.tables.product;
  const p1 = prod ? prod.rows.find((r) => r.ProductID === 'P1') || null : null;
  const hasOriginColumn = Boolean(prod && findColumn(prod, 'Origin'));
  return {
    dbName: env.dbName,
    tableNames,
    counts,
    schema,
    hasOriginColumn,
    p1Snapshot: p1 ? deepClone(p1) : null,
  };
}

function diffEnvironments(primaryEnv, peerEnv) {
  const sumA = summarizeEnv(primaryEnv);
  const sumB = summarizeEnv(peerEnv);
  const differences = [];

  if (sumA.dbName === sumB.dbName) {
    differences.push(`两环境库名相同 (${sumA.dbName})，未能证明跨独立环境复跑。`);
  }
  const allTables = Array.from(new Set([...sumA.tableNames, ...sumB.tableNames])).sort();
  for (const tName of allTables) {
    const sA = sumA.schema[tName];
    const sB = sumB.schema[tName];
    if (!sA) {
      differences.push(`主环境缺少表 ${tName}，复跑环境存在该表。`);
      continue;
    }
    if (!sB) {
      differences.push(`复跑环境缺少表 ${tName}。`);
      continue;
    }
    const colsA = sA.columns.join(',');
    const colsB = sB.columns.join(',');
    if (colsA !== colsB) {
      differences.push(`表 ${tName} 列结构不一致：主环境 [${colsA}] vs 复跑环境 [${colsB}]。`);
    }
    if (sA.foreignKeys.join(';') !== sB.foreignKeys.join(';')) {
      differences.push(`表 ${tName} 外键约束不一致：主环境 [${sA.foreignKeys.join(';')}] vs 复跑环境 [${sB.foreignKeys.join(';')}]。`);
    }
    if (sA.checks.join(';') !== sB.checks.join(';')) {
      differences.push(`表 ${tName} CHECK 约束不一致：主环境 [${sA.checks.join(';')}] vs 复跑环境 [${sB.checks.join(';')}]。`);
    }
    if (sumA.counts[tName] !== sumB.counts[tName]) {
      differences.push(`表 ${tName} 行数不一致：主环境 ${sumA.counts[tName]} 行 vs 复跑环境 ${sumB.counts[tName]} 行。`);
    }
  }
  if (JSON.stringify(sumA.p1Snapshot) !== JSON.stringify(sumB.p1Snapshot)) {
    differences.push(`P1 商品记录不一致：主环境 ${JSON.stringify(sumA.p1Snapshot)} vs 复跑环境 ${JSON.stringify(sumB.p1Snapshot)}。`);
  }

  return {
    identical: differences.length === 0,
    differences,
    primary: sumA,
    peer: sumB,
  };
}

function isCoreBaselineReady(env) {
  const sum = summarizeEnv(env);
  const has3Tables = ['Product', 'Customer', 'Orders'].every((t) => sum.tableNames.includes(t));
  const countsOk = sum.counts.Product === 1 && sum.counts.Customer === 2 && sum.counts.Orders === 4;
  const fkOk = (sum.schema.Orders?.foreignKeys || []).some((fk) => /CustomerID->Customer\.CustomerID/i.test(fk));
  const checkOk = (sum.schema.Product?.checks || []).some((ck) => /Stock\s*>=\s*0/i.test(ck));
  const p1Ok = sum.hasOriginColumn && sum.p1Snapshot?.Stock === 5 && sum.p1Snapshot?.Origin === '黔阳';
  return {
    ready: has3Tables && countsOk && fkOk && checkOk && p1Ok,
    has3Tables,
    countsOk,
    fkOk,
    checkOk,
    p1Ok,
    summary: sum,
  };
}

const DEFAULT_PRIMARY_SQL_BASELINE = `
CREATE TABLE Product (ProductID VARCHAR(10) PRIMARY KEY, ProductName NVARCHAR(50) NOT NULL, Stock INT NOT NULL CHECK (Stock >= 0));
CREATE TABLE Customer (CustomerID VARCHAR(10) PRIMARY KEY);
CREATE TABLE Orders (OrderID INT PRIMARY KEY, CustomerID VARCHAR(10) NOT NULL REFERENCES Customer(CustomerID));
INSERT INTO Product (ProductID, ProductName, Stock) VALUES ('P1', '黔阳冰糖橙', 5);
INSERT INTO Customer (CustomerID) VALUES ('C1');
INSERT INTO Customer (CustomerID) VALUES ('C2');
INSERT INTO Orders (OrderID, CustomerID) VALUES (1, 'C1');
INSERT INTO Orders (OrderID, CustomerID) VALUES (2, 'C2');
INSERT INTO Orders (OrderID, CustomerID) VALUES (3, 'C1');
INSERT INTO Orders (OrderID, CustomerID) VALUES (4, 'C2');
`;

const DEFAULT_V2_IDEMPOTENT_SQL = `
IF OBJECT_ID('dbo.Product', 'U') IS NULL
CREATE TABLE Product (ProductID VARCHAR(10) PRIMARY KEY, ProductName NVARCHAR(50) NOT NULL, Stock INT NOT NULL CHECK (Stock >= 0));
IF OBJECT_ID('dbo.Customer', 'U') IS NULL
CREATE TABLE Customer (CustomerID VARCHAR(10) PRIMARY KEY);
IF OBJECT_ID('dbo.Orders', 'U') IS NULL
CREATE TABLE Orders (OrderID INT PRIMARY KEY, CustomerID VARCHAR(10) NOT NULL REFERENCES Customer(CustomerID));
IF COL_LENGTH('dbo.Product', 'Origin') IS NULL
ALTER TABLE Product ADD Origin NVARCHAR(20) NULL;
IF NOT EXISTS (SELECT 1 FROM Product WHERE ProductID = 'P1')
INSERT INTO Product (ProductID, ProductName, Stock, Origin) VALUES ('P1', '黔阳冰糖橙', 5, '黔阳');
ELSE
UPDATE Product SET Origin = '黔阳' WHERE ProductID = 'P1' AND Origin IS NULL;
IF NOT EXISTS (SELECT 1 FROM Customer WHERE CustomerID = 'C1')
INSERT INTO Customer (CustomerID) VALUES ('C1');
IF NOT EXISTS (SELECT 1 FROM Customer WHERE CustomerID = 'C2')
INSERT INTO Customer (CustomerID) VALUES ('C2');
IF NOT EXISTS (SELECT 1 FROM Orders WHERE OrderID = 1)
INSERT INTO Orders (OrderID, CustomerID) VALUES (1, 'C1');
IF NOT EXISTS (SELECT 1 FROM Orders WHERE OrderID = 2)
INSERT INTO Orders (OrderID, CustomerID) VALUES (2, 'C2');
IF NOT EXISTS (SELECT 1 FROM Orders WHERE OrderID = 3)
INSERT INTO Orders (OrderID, CustomerID) VALUES (3, 'C1');
IF NOT EXISTS (SELECT 1 FROM Orders WHERE OrderID = 4)
INSERT INTO Orders (OrderID, CustomerID) VALUES (4, 'C2');
`;

export function createLessonLabLogic(context = {}) {
  const cfg = context.manifest?.lab?.config || {};
  const primaryDbName = cfg.primaryDbName || 'XN_E10_ENV_A';
  const peerDbName = cfg.peerDbName || 'XN_E10_ENV_B';

  let destroyed = false;

  function getInitialState() {
    return {
      envs: {
        primary: createBlankEnv(primaryDbName),
        peer: createBlankEnv(peerDbName),
      },
      prediction: null,
      exportedScript: null,
      observedError: null,
      peerReplayReport: null,
      idempotentRerunReport: null,
      orderItemMigration: null,
      businessImpact: null,
      handoff: null,
      evidence: {},
    };
  }

  function compute(action, input = {}, prevState = null) {
    if (destroyed) {
      return {
        ok: false,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState: prevState || getInitialState(),
        outputs: {},
        errors: [{ code: 'LOGIC_DESTROYED', message: '当前实验实例已销毁，请重新加载课次。', hint: '重新进入 E10 即可恢复。' }],
        evidencePatch: {},
        businessMessage: '',
        chatTriggerEvent: null,
      };
    }

    const state = deepClone(prevState || getInitialState());

    if (action === 'reset_env') {
      const target = input.env || 'all';
      if (target === 'primary' || target === 'all') state.envs.primary = createBlankEnv(primaryDbName);
      if (target === 'peer' || target === 'all') state.envs.peer = createBlankEnv(peerDbName);
      return {
        ok: true,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState: state,
        outputs: { primary: summarizeEnv(state.envs.primary), peer: summarizeEnv(state.envs.peer) },
        errors: [],
        evidencePatch: {},
        businessMessage: `已重置 ${target} 沙盒环境为空白起点。`,
        chatTriggerEvent: null,
      };
    }

    if (action === 'predict_order' || action === 'submit_prediction' || action === 'record_prediction') {
      const choiceId = String(input.choiceId || input.choice || input.prediction || '').trim();
      const isCorrect = choiceId === 'pred-correct-parent-first';
      state.prediction = {
        choiceId,
        isCorrect,
        recordedAt: new Date().toISOString(),
      };
      const evidencePatch = choiceId
        ? {
            e10_prediction_order: {
              choiceId,
              isCorrect,
              summary: isCorrect
                ? '正确预测：先建/写父表 Customer 再建/写子表 Orders；ALTER TABLE 加列后历史行默认为 NULL 需定向回填。'
                : `已记录初始预测(${choiceId})，将在后续沙盒实操中用真实报错检验。`,
            },
          }
        : {};
      Object.assign(state.evidence, evidencePatch);
      return {
        ok: Boolean(choiceId),
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState: state,
        outputs: { prediction: state.prediction },
        errors: choiceId ? [] : [{ code: 'PREDICTION_REQUIRED', message: '请先选择一项预测结论。', hint: '先预测再执行 SQL。' }],
        evidencePatch,
        businessMessage: isCorrect
          ? '预测准确！接下来进入空白独立环境用真实 DDL 检验。'
          : '已锁定你的预测，马上用 SSMS 真实执行结果对照验证！',
        chatTriggerEvent: null,
      };
    }

    if (action === 'inspect_schema') {
      // Strictly read-only: NEVER mutates env or claims Origin added if absent!
      const envKey = input.env === 'peer' ? 'peer' : 'primary';
      const summary = summarizeEnv(state.envs[envKey]);
      return {
        ok: true,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState: state,
        outputs: {
          env: envKey,
          readOnly: true,
          mutatesSchema: false,
          summary,
          originStatus: !summary.tableNames.includes('Product')
            ? '未建表'
            : !summary.hasOriginColumn
            ? '缺列（尚未执行 ALTER TABLE ADD Origin）'
            : summary.p1Snapshot?.Origin === null
            ? '已加列但未回填（Origin=NULL）'
            : `已回填（Origin=${summary.p1Snapshot?.Origin}）`,
        },
        errors: [],
        evidencePatch: {},
        businessMessage: `只读结构核查(${summary.dbName})：表=${summary.tableNames.join('/') || '空库'}，Origin列=${summary.hasOriginColumn ? '存在' : '缺失'}。`,
        chatTriggerEvent: null,
      };
    }

    if (action === 'run_sql') {
      const envKey = input.env === 'peer' ? 'peer' : 'primary';
      const sql = String(input.sql || '');
      const exec = runScriptOnEnv(state.envs[envKey], sql);
      state.envs[envKey] = exec.env;
      const summary = summarizeEnv(state.envs[envKey]);

      if (!exec.ok) {
        if (['SQL_1767_FK_TARGET_MISSING', 'SQL_547_FK', 'SQL_2714_OBJECT_EXISTS', 'SQL_2627_PK_VIOLATION'].includes(exec.error.code)) {
          state.observedError = {
            env: envKey,
            code: exec.error.code,
            message: exec.error.message,
            statementIndex: exec.error.statementIndex,
          };
        }
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: { env: envKey, results: exec.results, summary },
          errors: [exec.error],
          evidencePatch: {},
          businessMessage: `执行失败 [${exec.error.code}]：${exec.error.message}`,
          chatTriggerEvent:
            exec.error.code === 'SQL_1767_FK_TARGET_MISSING' || exec.error.code === 'SQL_547_FK'
              ? 'e10:fk_order_error'
              : null,
        };
      }

      const evidencePatch = {};
      let chatTriggerEvent = null;
      if (envKey === 'primary') {
        const readyCheck = isCoreBaselineReady(state.envs.primary);
        if (readyCheck.ready) {
          evidencePatch.e10_core_ddl_build = {
            dbName: summary.dbName,
            counts: summary.counts,
            p1: summary.p1Snapshot,
            hasOriginColumn: summary.hasOriginColumn,
            executionLabel: '沙盒实算',
          };
          Object.assign(state.evidence, evidencePatch);
          chatTriggerEvent = 'e10:origin_backfilled';
        }
      }

      return {
        ok: true,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState: state,
        outputs: { env: envKey, results: exec.results, summary },
        errors: [],
        evidencePatch,
        businessMessage: `在 ${summary.dbName} 执行 ${exec.results.length} 条语句成功（表：${summary.tableNames.join(', ') || '空库'}）。`,
        chatTriggerEvent,
      };
    }

    if (action === 'export_script') {
      const sql = String(input.sql || '').trim();
      const version = String(input.version || 'v2.0').trim();
      if (!sql) {
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: {},
          errors: [{ code: 'EXPORT_EMPTY', message: '导出脚本内容不能为空。', hint: '请先编写可复跑 DDL/DML 脚本再导出。' }],
          evidencePatch: {},
          businessMessage: '',
          chatTriggerEvent: null,
        };
      }
      state.exportedScript = {
        version,
        sql,
        exportedAt: new Date().toISOString(),
        hasIdempotentGuards: /IF\s+OBJECT_ID/i.test(sql) && /IF\s+COL_LENGTH/i.test(sql) && /IF\s+NOT\s+EXISTS/i.test(sql),
        includesOriginAlter: /ALTER\s+TABLE\s+(?:dbo\.)?Product\s+ADD\s+Origin/i.test(sql),
      };
      return {
        ok: true,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState: state,
        outputs: { exportedScript: state.exportedScript },
        errors: [],
        evidencePatch: {},
        businessMessage: `已导出脚本 ${version}（含幂等守卫=${state.exportedScript.hasIdempotentGuards ? '是' : '否'}，含Origin改表=${state.exportedScript.includesOriginAlter ? '是' : '否'}）。`,
        chatTriggerEvent: null,
      };
    }

    if (action === 'replay_in_peer_env') {
      const mode = input.mode || 'clean_peer_and_idempotent'; // 'clean_peer' | 'same_db_rerun' | 'clean_peer_and_idempotent'
      const sql = String(input.sql || state.exportedScript?.sql || '').trim();
      if (!sql) {
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: {},
          errors: [{ code: 'REPLAY_NO_SCRIPT', message: '未提供待复跑的 SQL 脚本。', hint: '请传入脚本或先执行 export_script。' }],
          evidencePatch: {},
          businessMessage: '',
          chatTriggerEvent: null,
        };
      }

      if (mode === 'clean_peer' || mode === 'clean_peer_and_idempotent') {
        state.envs.peer = createBlankEnv(peerDbName);
      }

      const firstRun = runScriptOnEnv(state.envs.peer, sql);
      state.envs.peer = firstRun.env;
      if (!firstRun.ok) {
        state.observedError = {
          env: 'peer',
          mode,
          code: firstRun.error.code,
          message: firstRun.error.message,
          statementIndex: firstRun.error.statementIndex,
        };
        state.peerReplayReport = {
          passed: false,
          mode,
          failedAt: firstRun.failedAt,
          error: firstRun.error,
          diff: diffEnvironments(state.envs.primary, state.envs.peer),
        };
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: { replayReport: state.peerReplayReport, results: firstRun.results },
          errors: [firstRun.error],
          evidencePatch: {},
          businessMessage: `第二空白环境复跑失败 [${firstRun.error.code}]：${firstRun.error.message}`,
          chatTriggerEvent: 'e10:peer_replay_failed',
        };
      }

      const diffAfterFirst = diffEnvironments(state.envs.primary, state.envs.peer);
      if (!diffAfterFirst.identical) {
        state.observedError = {
          env: 'peer',
          mode,
          code: 'PEER_DIFF_MISMATCH',
          message: diffAfterFirst.differences.join(' | '),
        };
        state.peerReplayReport = {
          passed: false,
          mode,
          diff: diffAfterFirst,
        };
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: { replayReport: state.peerReplayReport, results: firstRun.results },
          errors: [
            {
              code: 'PEER_DIFF_MISMATCH',
              message: `第二空白环境执行未报错，但与主环境比对存在差异：${diffAfterFirst.differences.join('；')}`,
              hint: '检查脚本是否遗漏了 ALTER TABLE ADD Origin、定向回填或部分约束定义。',
            },
          ],
          evidencePatch: {},
          businessMessage: `跨环境比对发现差异：${diffAfterFirst.differences[0]}`,
          chatTriggerEvent: 'e10:peer_replay_failed',
        };
      }

      let idempotentCheck = null;
      if (mode === 'clean_peer_and_idempotent' || mode === 'same_db_rerun') {
        const secondRun = runScriptOnEnv(state.envs.peer, sql);
        state.envs.peer = secondRun.env;
        if (!secondRun.ok) {
          state.observedError = {
            env: 'peer',
            mode: 'same_db_rerun',
            code: secondRun.error.code,
            message: secondRun.error.message,
          };
          state.idempotentRerunReport = { passed: false, error: secondRun.error };
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState: state,
            outputs: { replayReport: { passed: false, firstRunOk: true, secondRunError: secondRun.error, diff: diffAfterFirst } },
            errors: [secondRun.error],
            evidencePatch: {},
            businessMessage: `异库首跑通过，但同库二次复跑失败 [${secondRun.error.code}]：${secondRun.error.message}`,
            chatTriggerEvent: 'e10:peer_replay_failed',
          };
        }
        const diffAfterSecond = diffEnvironments(state.envs.primary, state.envs.peer);
        idempotentCheck = {
          passed: diffAfterSecond.identical,
          statementCount: secondRun.results.length,
          diff: diffAfterSecond,
        };
        state.idempotentRerunReport = idempotentCheck;
      }

      state.peerReplayReport = {
        passed: true,
        mode,
        diff: diffAfterFirst,
        idempotentCheck,
        executionLabel: '沙盒实算',
      };

      const evidencePatch = {
        e10_error_fix_peer_replay: {
          observedErrorBeforeFix: state.observedError,
          peerDbName: state.envs.peer.dbName,
          primaryDbName: state.envs.primary.dbName,
          identical: true,
          idempotentPassed: Boolean(idempotentCheck?.passed ?? true),
          executionLabel: '沙盒实算',
        },
      };
      Object.assign(state.evidence, evidencePatch);

      return {
        ok: true,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState: state,
        outputs: { replayReport: state.peerReplayReport, diff: diffAfterFirst, idempotentCheck },
        errors: [],
        evidencePatch,
        businessMessage: `跨环境复跑与同库幂等比对全部通过！${state.envs.primary.dbName} 与 ${state.envs.peer.dbName} 结构与数据零差异。`,
        chatTriggerEvent: 'e10:peer_replay_passed',
      };
    }

    if (action === 'verify_orderitem_migration') {
      const ddlSql = String(input.ddlSql || '').trim();
      const testEnv = deepClone(state.envs.primary);
      if (!testEnv.tables.product || !testEnv.tables.orders) {
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: {},
          errors: [{ code: 'BASELINE_MISSING', message: '请先在主环境完成三表建表与基线写入，再测试 OrderItem 迁移。', hint: '先运行三表建表脚本。' }],
          evidencePatch: {},
          businessMessage: '',
          chatTriggerEvent: null,
        };
      }
      const createRes = runScriptOnEnv(testEnv, ddlSql);
      if (!createRes.ok) {
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: { createRes },
          errors: [createRes.error],
          evidencePatch: {},
          businessMessage: `OrderItem 建表失败：${createRes.error.message}`,
          chatTriggerEvent: null,
        };
      }
      const envAfterCreate = createRes.env;
      const validCase = runScriptOnEnv(envAfterCreate, `INSERT INTO OrderItem (OrderID, ProductID, Quantity) VALUES (1, 'P1', 2);`);
      const zeroQtyCase = runScriptOnEnv(validCase.env, `INSERT INTO OrderItem (OrderID, ProductID, Quantity) VALUES (2, 'P1', 0);`);
      const missingProdCase = runScriptOnEnv(validCase.env, `INSERT INTO OrderItem (OrderID, ProductID, Quantity) VALUES (2, 'P999', 1);`);

      const passed = validCase.ok && !zeroQtyCase.ok && zeroQtyCase.error?.code === 'SQL_547_CHECK' && !missingProdCase.ok && missingProdCase.error?.code === 'SQL_547_FK';
      const issues = [];
      if (!validCase.ok) issues.push({ code: 'ORDERITEM_VALID_FAILED', message: `合法样本 (1,'P1',2) 写入失败：${validCase.error?.message}`, hint: '检查 OrderItem 列名与外键定义。' });
      if (zeroQtyCase.ok) issues.push({ code: 'ORDERITEM_ZERO_NOT_BLOCKED', message: '反例 Quantity=0 竟然写入成功！', hint: '订单购买数量必须严格大于 0：CHECK (Quantity > 0)，不能照抄 Stock >= 0。' });
      if (missingProdCase.ok) issues.push({ code: 'ORDERITEM_MISSING_PRODUCT_NOT_BLOCKED', message: "反例 ProductID='P999' 竟然写入成功！", hint: '必须为 OrderItem.ProductID 建立指向 Product(ProductID) 的外键约束。' });

      state.orderItemMigration = {
        passed,
        validOk: validCase.ok,
        zeroQtyBlocked: !zeroQtyCase.ok,
        zeroQtyErrorCode: zeroQtyCase.error?.code || null,
        missingProductBlocked: !missingProdCase.ok,
        missingProductErrorCode: missingProdCase.error?.code || null,
      };
      return {
        ok: passed,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState: state,
        outputs: { orderItemMigration: state.orderItemMigration },
        errors: issues,
        evidencePatch: {},
        businessMessage: passed
          ? 'OrderItem 迁移三组测试全部通过：合法行成功，Quantity=0 被 CHECK 拦截，P999 被外键拦截！'
          : issues.map((i) => i.message).join('；'),
        chatTriggerEvent: null,
      };
    }

    if (action === 'submit_business_impact' || action === 'record_business_impact') {
      const choiceId = String(input.choiceId || '').trim();
      const explanation = String(input.explanation || input.text || input.content || '').trim();
      const isGood = choiceId === 'impact-complete' || (explanation.length >= 16 && /(漂移|幂等|存量|重复部署|交接|复跑)/.test(explanation));
      if (!isGood) {
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: {},
          errors: [
            {
              code: 'IMPACT_EXPLANATION_INSUFFICIENT',
              message: '业务影响说明尚不充分：请结合跨环境复跑证据说明“环境漂移 / 保护存量数据 / 幂等可重复部署”对团队交付的影响。',
              hint: '可选择推荐结论或写出不少于 16 字的业务解释。',
            },
          ],
          evidencePatch: {},
          businessMessage: '',
          chatTriggerEvent: null,
        };
      }
      state.businessImpact = {
        choiceId: choiceId || 'custom',
        explanation: explanation || '可重复部署脚本把建表顺序、无损改表和幂等守卫固化为单一事实源，防止环境漂移并保护存量数据。',
      };
      const evidencePatch = { e10_business_impact_deploy: state.businessImpact };
      Object.assign(state.evidence, evidencePatch);
      return {
        ok: true,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState: state,
        outputs: { businessImpact: state.businessImpact },
        errors: [],
        evidencePatch,
        businessMessage: '业务影响说明已收录，可前往交接台提交最终交付单。',
        chatTriggerEvent: null,
      };
    }

    if (action === 'submit_handoff') {
      const mergedEvidence = { ...(state.evidence || {}), ...(input.evidence || {}) };
      const requiredKeys = [
        'e10_prediction_order',
        'e10_core_ddl_build',
        'e10_error_fix_peer_replay',
        'e10_business_impact_deploy',
      ];
      const missing = requiredKeys.filter((k) => {
        const v = mergedEvidence[k];
        return !v || v.passed === false || v.payload?.autoPatchedOnJumpIn;
      });
      if (missing.length > 0) {
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: { missingEvidenceKeys: missing },
          errors: [
            {
              code: 'HANDOFF_INCOMPLETE',
              message: `交接证据尚未齐备，缺少：${missing.join(', ')}`,
              hint: '请先完成预测、空白主环境建表加列、跨环境复跑比对与业务影响说明。',
            },
          ],
          evidencePatch: {},
          businessMessage: '',
          chatTriggerEvent: null,
        };
      }
      state.handoff = {
        submittedAt: new Date().toISOString(),
        scriptVersion: state.exportedScript?.version || 'v2.0',
        primaryDb: state.envs.primary.dbName,
        peerDb: state.envs.peer.dbName,
        diffIdentical: Boolean(state.peerReplayReport?.passed),
        executionScope: '沙盒实算（适用真实 SQL，隔离实库待验证）',
      };
      const evidencePatch = { e10_handoff_script_diff: state.handoff };
      Object.assign(state.evidence, evidencePatch);
      return {
        ok: true,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState: state,
        outputs: { handoff: state.handoff },
        errors: [],
        evidencePatch,
        businessMessage: 'E10 交接单已提交至许岚主管与苏瑾测试组！',
        chatTriggerEvent: null,
      };
    }

    if (action === 'plugin_compute' || action === 'execute' || action === 'replay_fresh_db' || action === 'evaluate_plugin_result') {
      return evaluatePluginResult({ action, ...(input || {}) }, state);
    }

    return {
      ok: false,
      executionCategory: 'sandbox-compute',
      executionLabel: '沙盒实算',
      nextState: state,
      outputs: {},
      errors: [{ code: 'UNKNOWN_ACTION', message: `未知实验动作：${action}`, hint: '请检查调用的动作名。' }],
      evidencePatch: {},
      businessMessage: '',
      chatTriggerEvent: null,
    };
  }

  /**
   * 正式插件回调真实判定入口（供 unified-classroom / lesson-runtime / ssms-workbench 直接调用）
   * 严禁把任意无关 SELECT（如 SELECT 120+35）或错误结果当成通过！
   */
  function evaluatePluginResult(payload = {}, prevState = null) {
    const state = deepClone(prevState || getInitialState());
    const rawAction = String(payload.pluginAction || payload.action || payload.kind || 'execute');
    const res = payload.result && typeof payload.result === 'object' ? payload.result : payload;
    const sqlText = String(payload.sql || res.sql || '');
    const catalog = payload.catalog || res.catalog || null;
    const dbName = String(res.db || res.sourceDb || catalog?.currentDb || primaryDbName);
    const executionCategory = res.executionCategory || 'sandbox-compute';
    const executionLabel = res.executionLabel || '沙盒实算';

    // 1. 导出脚本回调：记录脚本，不提前标记复跑完成
    if (rawAction === 'export_script' && res.ok && typeof res.script === 'string' && res.script.trim()) {
      state.exportedScript = {
        version: 'v2.0',
        db: res.db || dbName,
        sql: res.script,
        exportedAt: new Date().toISOString(),
        fromSsms: true,
      };
      return {
        ok: true,
        executionCategory,
        executionLabel,
        nextState: state,
        outputs: { exportedScript: state.exportedScript },
        errors: [],
        evidencePatch: {},
        businessMessage: `已从 SSMS 导出 ${state.exportedScript.db} 的建表与数据脚本（${res.script.length} 字符），请继续在第二独立空白库复跑比对。`,
        chatTriggerEvent: null,
      };
    }

    // 2. 跨库复跑回调（replay_fresh_db）：真实核验 sourceDb !== targetDb、tableCount >= 3、diffs === 0
    if (rawAction === 'replay_fresh_db') {
      const sourceDb = String(res.sourceDb || primaryDbName);
      const targetDb = String(res.targetDb || '');
      const diffs = Array.isArray(res.diffs) ? res.diffs : (Array.isArray(res.diff) ? res.diff : []);
      const tableCount = Number(res.tableCount || 0);
      const passed = Boolean(res.ok && targetDb && sourceDb.toLowerCase() !== targetDb.toLowerCase() && tableCount >= 3 && diffs.length === 0);

      if (!passed) {
        const errMsg = res.errors?.[0]?.message || res.summary || `第二独立库复跑未通过（表数=${tableCount}, 差异数=${diffs.length}）`;
        state.observedError = {
          env: 'peer',
          sourceDb,
          targetDb,
          code: res.errors?.[0]?.code || 'PEER_REPLAY_FAILED',
          message: errMsg,
        };
        state.peerReplayReport = { passed: false, sourceDb, targetDb, tableCount, diffs, summary: errMsg };
        return {
          ok: false,
          executionCategory,
          executionLabel,
          nextState: state,
          outputs: { replayReport: state.peerReplayReport },
          errors: [{ code: state.observedError.code, message: errMsg, hint: '请修正建表顺序、补齐缺失表/列后重新导出并在独立空白库复跑。' }],
          evidencePatch: {},
          businessMessage: `跨环境复跑失败：${errMsg}`,
          chatTriggerEvent: 'e10:peer_replay_failed',
        };
      }

      state.peerReplayReport = {
        passed: true,
        sourceDb,
        targetDb,
        tableCount,
        diffs: [],
        summary: res.summary || `独立库 ${targetDb} 复跑与 ${sourceDb} 完全一致`,
        executionLabel,
      };
      const evidencePatch = {
        e10_error_fix_peer_replay: {
          sourceDb,
          targetDb,
          tableCount,
          diffs: [],
          identical: true,
          observedErrorBeforeFix: state.observedError,
          summary: state.peerReplayReport.summary,
          executionLabel,
        },
      };
      Object.assign(state.evidence, evidencePatch);
      return {
        ok: true,
        executionCategory,
        executionLabel,
        nextState: state,
        outputs: { replayReport: state.peerReplayReport },
        errors: [],
        evidencePatch,
        businessMessage: `跨环境复跑零差异通过（${sourceDb} → ${targetDb}，共 ${tableCount} 张表完全一致）！`,
        chatTriggerEvent: 'e10:peer_replay_passed',
      };
    }

    // 3. 普通 SQL 执行回调（execute / run_sql）
    if (res.ok === false || (Array.isArray(res.errors) && res.errors.length > 0)) {
      const firstErr = res.errors?.[0] || { code: 'SQL_EXEC_ERROR', message: res.message || 'SQL 执行失败' };
      state.observedError = {
        env: dbName,
        code: String(firstErr.code || firstErr.number || 'SQL_ERROR'),
        message: String(firstErr.message || firstErr.text || 'SQL 执行报错'),
        sql: sqlText.slice(0, 200),
      };
      return {
        ok: false,
        executionCategory,
        executionLabel,
        nextState: state,
        outputs: { observedError: state.observedError },
        errors: [firstErr],
        evidencePatch: {},
        businessMessage: `已真实触发并记录约束/建表错误：${state.observedError.message}`,
        chatTriggerEvent: /FOREIGN KEY|547|1767/i.test(state.observedError.message) ? 'e10:fk_order_error' : null,
      };
    }

    // 维护本轮在正式 SSMS 中已真实执行成功的 DDL 进度（用于未透传 catalog 时的精准辅助判定）
    state.ssmsProgress = state.ssmsProgress || {
      createdProduct: false,
      createdCustomer: false,
      createdOrdersWithFk: false,
      addedOrigin: false,
    };
    if (/CREATE\s+TABLE\s+(?:dbo\.)?Product\b/i.test(sqlText)) state.ssmsProgress.createdProduct = true;
    if (/CREATE\s+TABLE\s+(?:dbo\.)?Customer\b/i.test(sqlText)) state.ssmsProgress.createdCustomer = true;
    if (/CREATE\s+TABLE\s+(?:dbo\.)?Orders\b[\s\S]*?REFERENCES\s+(?:dbo\.)?Customer/i.test(sqlText)) {
      state.ssmsProgress.createdOrdersWithFk = true;
    }
    if (/ALTER\s+TABLE\s+(?:dbo\.)?Product\s+ADD\s+Origin\b/i.test(sqlText)) {
      state.ssmsProgress.addedOrigin = true;
    }

    // 检查 catalog（若透传）或 ssmsProgress 中是否真实存在 Product / Customer / Orders 三表、Origin 列与 Orders 外键
    const dbEntry = catalog?.databases?.find((d) => d.name.toLowerCase() === dbName.toLowerCase())
      || catalog?.databases?.find((d) => !d.isSystem && !d.readOnly)
      || null;
    const tablesLower = (dbEntry?.tables || []).map((t) => String(t).toLowerCase());
    const has3Tables = dbEntry
      ? ['product', 'customer', 'orders'].every((t) => tablesLower.includes(t))
      : (state.ssmsProgress.createdProduct && state.ssmsProgress.createdCustomer && state.ssmsProgress.createdOrdersWithFk);

    const prodTableName = (dbEntry?.tables || []).find((t) => String(t).toLowerCase() === 'product');
    const ordersTableName = (dbEntry?.tables || []).find((t) => String(t).toLowerCase() === 'orders');
    const prodCols = (prodTableName && dbEntry?.columns?.[prodTableName]) || [];
    const hasOriginCol = dbEntry
      ? prodCols.some((c) => String(c.name).toLowerCase() === 'origin')
      : state.ssmsProgress.addedOrigin;
    const ordersFks = (ordersTableName && dbEntry?.foreignKeys?.[ordersTableName]) || [];
    const hasCustomerFk = dbEntry
      ? ordersFks.some((fk) => String(fk.refTable).toLowerCase() === 'customer')
      : state.ssmsProgress.createdOrdersWithFk;

    // 检查结果集中是否真实回查到了 P1（Stock=5 且 Origin='黔阳'）
    const resultSets = Array.isArray(res.results) ? res.results : (Array.isArray(res.resultSets) ? res.resultSets : []);
    let sawP1WithOrigin = false;
    let p1RowSnapshot = null;
    for (const rs of resultSets) {
      const cols = (rs.columns || []).map((c) => String(c).toLowerCase());
      const pidIdx = cols.indexOf('productid');
      const stockIdx = cols.indexOf('stock');
      const originIdx = cols.indexOf('origin');
      if (pidIdx >= 0 && stockIdx >= 0 && originIdx >= 0) {
        for (const row of rs.rows || []) {
          const pidVal = Array.isArray(row) ? row[pidIdx] : row.ProductID;
          const stockVal = Array.isArray(row) ? row[stockIdx] : row.Stock;
          const originVal = Array.isArray(row) ? row[originIdx] : row.Origin;
          if (String(pidVal) === 'P1' && Number(stockVal) === 5 && String(originVal) === '黔阳') {
            sawP1WithOrigin = true;
            p1RowSnapshot = { ProductID: 'P1', Stock: 5, Origin: '黔阳' };
          }
        }
      }
    }

    const evidencePatch = {};
    let chatTriggerEvent = null;
    let businessMessage = `在 ${dbName} 执行 SQL 成功（未满足三表建库+Origin回填验收条件，不提前标记完成）。`;

    if (has3Tables && hasOriginCol && hasCustomerFk && sawP1WithOrigin) {
      evidencePatch.e10_core_ddl_build = {
        dbName,
        tables: dbEntry?.tables || ['Product', 'Customer', 'Orders'],
        hasOriginColumn: true,
        hasCustomerFk: true,
        p1: p1RowSnapshot,
        executionLabel,
        verifiedBy: 'db.ssms',
      };
      Object.assign(state.evidence, evidencePatch);
      chatTriggerEvent = 'e10:origin_backfilled';
      businessMessage = `主库 ${dbName} 已验证三表结构（含外键与 Origin 列）且 P1 库存=5、产地='黔阳'，核心建表与无损增列证据已收录！`;
    } else if (has3Tables && !hasOriginCol) {
      businessMessage = `主库 ${dbName} 已建立三张基础表，但 Product 尚未通过 ALTER TABLE 增加 Origin 列（只读查询不伪造加列完成）。`;
    } else if (has3Tables && hasOriginCol && !sawP1WithOrigin) {
      businessMessage = `主库 ${dbName} 已包含 Origin 列，请执行定向 UPDATE 回填“黔阳”并 SELECT ProductID, ProductName, Stock, Origin FROM Product 回查留证。`;
    }

    return {
      ok: true,
      executionCategory,
      executionLabel,
      nextState: state,
      outputs: {
        dbName,
        has3Tables,
        hasOriginCol,
        hasCustomerFk,
        sawP1WithOrigin,
        results: resultSets,
      },
      errors: [],
      evidencePatch,
      businessMessage,
      chatTriggerEvent,
    };
  }

  function getJumpInLabState(actId, currentState) {
    const base = deepClone(currentState || getInitialState());
    if (actId === 'act-2') {
      base.prediction = { choiceId: 'pred-correct-parent-first', isCorrect: true };
      base.evidence.e10_prediction_order = base.prediction;
    } else if (actId === 'act-3') {
      base.prediction = { choiceId: 'pred-correct-parent-first', isCorrect: true };
      base.evidence.e10_prediction_order = base.prediction;
      base.envs.primary = runScriptOnEnv(createBlankEnv(primaryDbName), DEFAULT_PRIMARY_SQL_BASELINE).env;
    } else if (actId === 'act-4') {
      base.prediction = { choiceId: 'pred-correct-parent-first', isCorrect: true };
      base.evidence.e10_prediction_order = base.prediction;
      base.envs.primary = runScriptOnEnv(createBlankEnv(primaryDbName), DEFAULT_V2_IDEMPOTENT_SQL).env;
      base.evidence.e10_core_ddl_build = { dbName: primaryDbName, counts: { Product: 1, Customer: 2, Orders: 4 }, executionLabel: '沙盒实算' };
    } else if (actId === 'act-5') {
      base.prediction = { choiceId: 'pred-correct-parent-first', isCorrect: true };
      base.evidence.e10_prediction_order = base.prediction;
      base.envs.primary = runScriptOnEnv(createBlankEnv(primaryDbName), DEFAULT_V2_IDEMPOTENT_SQL).env;
      base.envs.peer = runScriptOnEnv(createBlankEnv(peerDbName), DEFAULT_V2_IDEMPOTENT_SQL).env;
      base.evidence.e10_core_ddl_build = { dbName: primaryDbName, counts: { Product: 1, Customer: 2, Orders: 4 }, executionLabel: '沙盒实算' };
      base.evidence.e10_error_fix_peer_replay = { primaryDbName, peerDbName, identical: true, idempotentPassed: true, executionLabel: '沙盒实算' };
      base.peerReplayReport = { passed: true, diff: diffEnvironments(base.envs.primary, base.envs.peer) };
    }
    return base;
  }

  function validateEvidence(stepId, state, evidence) {
    const ev = evidence || state?.evidence || {};
    const map = {
      prediction: 'e10_prediction_order',
      coreAction: 'e10_core_ddl_build',
      reproducibleErrorAndFix: 'e10_error_fix_peer_replay',
      businessImpact: 'e10_business_impact_deploy',
      deliverable: 'e10_handoff_script_diff',
      'step-e10-predict': 'e10_prediction_order',
      'step-e10-core-ddl': 'e10_core_ddl_build',
      'step-e10-error-fix': 'e10_error_fix_peer_replay',
      'step-e10-impact': 'e10_business_impact_deploy',
      'step-e10-handoff': 'e10_handoff_script_diff',
    };
    const key = map[stepId] || stepId;
    const entry = ev[key];
    if (entry && entry.passed !== false && !entry.payload?.autoPatchedOnJumpIn) {
      return { passed: true, reason: `已具备有效证据 ${key}` };
    }
    return { passed: false, reason: `尚未收集证据 ${key}` };
  }

  function destroy() {
    destroyed = true;
  }

  return {
    getInitialState,
    compute,
    evaluatePluginResult,
    evaluateToolResult: evaluatePluginResult,
    getJumpInLabState,
    validateEvidence,
    destroy,
  };
}

export default createLessonLabLogic;
