/**
 * E16《实验四 · 简单查询》动态单表 SQL 沙盒与核验逻辑（纯 ESM，零 DOM 依赖）
 * 严格遵循 LESSON_CONTRACT_V1.md §3：改变输入必须按真实规则重算，严禁固定成功！
 */

const E16_TABLES = {
  cooperative: [
    { CoopID: 'COOP_A', CoopName: '桥头合作社', County: '黔阳县', ContactPhone: '0745-0000001' },
    { CoopID: 'COOP_B', CoopName: '青溪合作社', County: '麻阳县', ContactPhone: '0745-0000002' },
    { CoopID: 'COOP_C', CoopName: '山南合作社', County: '通道县', ContactPhone: '0745-0000003' },
  ],
  category: [
    { CategoryID: 'FR', CategoryName: '鲜果' },
    { CategoryID: 'DR', CategoryName: '果干' },
  ],
  product: [
    { ProductID: 'P1', ProductName: '黔阳冰糖橙', CoopID: 'COOP_A', CategoryID: 'FR', Origin: '黔阳', Price: 50.0, Stock: 40 },
    { ProductID: 'P2', ProductName: '麻阳冰糖橙礼盒', CoopID: 'COOP_B', CategoryID: 'FR', Origin: '麻阳', Price: 80.0, Stock: 25 },
    { ProductID: 'P3', ProductName: '湘西高山猕猴桃', CoopID: 'COOP_B', CategoryID: 'FR', Origin: '永顺', Price: 40.0, Stock: 60 },
    { ProductID: 'P4', ProductName: '山南生态蜜柚', CoopID: 'COOP_C', CategoryID: 'FR', Origin: '通道', Price: 60.0, Stock: 30 },
    { ProductID: 'P5', ProductName: '黔阳脐橙尝鲜装', CoopID: 'COOP_A', CategoryID: 'FR', Origin: null, Price: 50.0, Stock: 15 },
    { ProductID: 'P6', ProductName: '湘南红心橙干', CoopID: 'COOP_A', CategoryID: 'DR', Origin: null, Price: 35.0, Stock: 0 },
  ],
  orders: [
    { OrderID: 'O1601', CustomerID: 'C1', CoopID: 'COOP_A', OrderDate: '2026-10-03', OrderAmount: 60.0, Status: '已支付', DispatchNote: '已出库' },
    { OrderID: 'O1602', CustomerID: 'C2', CoopID: 'COOP_A', OrderDate: '2026-10-08', OrderAmount: 40.0, Status: '已支付', DispatchNote: '已出库' },
    { OrderID: 'O1603', CustomerID: 'C1', CoopID: 'COOP_B', OrderDate: '2026-10-10', OrderAmount: 120.0, Status: '已支付', DispatchNote: '已出库' },
    { OrderID: 'O1604', CustomerID: 'C3', CoopID: 'COOP_B', OrderDate: '2026-10-14', OrderAmount: 80.0, Status: '已支付', DispatchNote: null },
    { OrderID: 'O1605', CustomerID: 'C2', CoopID: 'COOP_C', OrderDate: '2026-10-19', OrderAmount: 60.0, Status: '已取消', DispatchNote: '客户取消' },
    { OrderID: 'O1606', CustomerID: 'C3', CoopID: 'COOP_A', OrderDate: '2026-10-21', OrderAmount: 150.0, Status: '待支付', DispatchNote: null },
    { OrderID: 'O1607', CustomerID: 'C1', CoopID: 'COOP_B', OrderDate: '2026-10-25', OrderAmount: 50.0, Status: '已退款', DispatchNote: '售后退回' },
    { OrderID: 'O1608', CustomerID: 'C2', CoopID: 'COOP_A', OrderDate: '2026-09-28', OrderAmount: 90.0, Status: '已支付', DispatchNote: '上月已结' },
  ],
};

function getField(row, name) {
  const target = name.trim().toLowerCase();
  for (const k of Object.keys(row)) {
    if (k.toLowerCase() === target) return row[k];
  }
  return undefined;
}

function parseLiteral(raw) {
  const s = raw.trim();
  if (/^NULL$/i.test(s)) return null;
  const strMatch = s.match(/^(?:N)?'([\s\S]*)'$/i);
  if (strMatch) return strMatch[1].replace(/''/g, "'");
  if (/^-?\d+(?:\.\d+)?$/.test(s)) return Number(s);
  return s;
}

function sqlLikeToRegex(pattern) {
  const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regexStr = '^' + escaped.replace(/%/g, '.*').replace(/_/g, '.') + '$';
  return new RegExp(regexStr);
}

/** 递归下降解析 WHERE 布尔表达式（支持括号、AND 优先于 OR、IS [NOT] NULL、BETWEEN、IN、LIKE、比较运算与三值逻辑） */
function splitTopLevelKeyword(expr, keyword) {
  const parts = [];
  let depth = 0;
  let inQuote = false;
  let lastIdx = 0;
  const upper = expr.toUpperCase();
  const kw = keyword.toUpperCase();
  let inBetween = false;

  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (ch === "'" && expr[i - 1] !== '\\') {
      inQuote = !inQuote;
      continue;
    }
    if (inQuote) continue;
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    else if (depth === 0) {
      if (upper.slice(i, i + 7) === 'BETWEEN' && (i === 0 || /\s/.test(expr[i - 1])) && /\s/.test(expr[i + 7] || ' ')) {
        inBetween = true;
      }
      if (
        upper.slice(i, i + kw.length) === kw &&
        (i === 0 || /[\s)]/.test(expr[i - 1])) &&
        /[\s(]/.test(expr[i + kw.length] || ' ')
      ) {
        if (kw === 'AND' && inBetween) {
          inBetween = false;
          continue;
        }
        parts.push(expr.slice(lastIdx, i).trim());
        lastIdx = i + kw.length;
        i += kw.length - 1;
      }
    }
  }
  parts.push(expr.slice(lastIdx).trim());
  return parts;
}

function stripOuterParens(expr) {
  let s = expr.trim();
  while (s.startsWith('(') && s.endsWith(')')) {
    let depth = 0;
    let inQuote = false;
    let wrapsAll = true;
    for (let i = 0; i < s.length; i++) {
      if (s[i] === "'") inQuote = !inQuote;
      if (inQuote) continue;
      if (s[i] === '(') depth++;
      else if (s[i] === ')') depth--;
      if (depth === 0 && i < s.length - 1) {
        wrapsAll = false;
        break;
      }
    }
    if (!wrapsAll) break;
    s = s.slice(1, -1).trim();
  }
  return s;
}

function evalPredicate(expr, row) {
  const s = stripOuterParens(expr);
  if (!s) return true;

  // OR has lower precedence than AND
  const orParts = splitTopLevelKeyword(s, 'OR');
  if (orParts.length > 1) {
    return orParts.some((p) => evalPredicate(p, row));
  }

  const andParts = splitTopLevelKeyword(s, 'AND');
  if (andParts.length > 1) {
    return andParts.every((p) => evalPredicate(p, row));
  }

  // IS NOT NULL / IS NULL
  let m = s.match(/^([A-Za-z_][A-Za-z0-9_]*)\s+IS\s+NOT\s+NULL$/i);
  if (m) return getField(row, m[1]) !== null && getField(row, m[1]) !== undefined;

  m = s.match(/^([A-Za-z_][A-Za-z0-9_]*)\s+IS\s+NULL$/i);
  if (m) return getField(row, m[1]) === null;

  // BETWEEN a AND b (closed interval [a, b])
  m = s.match(/^([A-Za-z_][A-Za-z0-9_]*)\s+BETWEEN\s+(.+?)\s+AND\s+(.+)$/i);
  if (m) {
    const val = getField(row, m[1]);
    if (val === null || val === undefined) return false;
    const lo = parseLiteral(m[2]);
    const hi = parseLiteral(m[3]);
    return val >= lo && val <= hi;
  }

  // [NOT] IN (...)
  m = s.match(/^([A-Za-z_][A-Za-z0-9_]*)\s+(NOT\s+)?IN\s*\(([\s\S]+)\)$/i);
  if (m) {
    const val = getField(row, m[1]);
    if (val === null || val === undefined) return false;
    const isNot = Boolean(m[2]);
    const items = m[3].split(',').map((x) => parseLiteral(x));
    const hasNull = items.some((x) => x === null);
    const matched = items.some((x) => x !== null && x === val);
    if (isNot) {
      if (hasNull) return false; // SQL NOT IN with NULL yields UNKNOWN
      return !matched;
    }
    return matched;
  }

  // [NOT] LIKE
  m = s.match(/^([A-Za-z_][A-Za-z0-9_]*)\s+(NOT\s+)?LIKE\s+((?:N)?'[\s\S]*')$/i);
  if (m) {
    const val = getField(row, m[1]);
    if (val === null || val === undefined) return false;
    const isNot = Boolean(m[2]);
    const pat = parseLiteral(m[3]);
    const hit = sqlLikeToRegex(String(pat)).test(String(val));
    return isNot ? !hit : hit;
  }

  // Comparison operators (=, !=, <>, >=, <=, >, <) with SQL 3VL for NULL
  m = s.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*(=|!=|<>|>=|<=|>|<)\s*(.+)$/);
  if (m) {
    const val = getField(row, m[1]);
    const op = m[2];
    const rhs = parseLiteral(m[3]);
    // SQL 3-valued logic: any comparison with NULL returns UNKNOWN -> false in WHERE
    if (val === null || val === undefined || rhs === null) return false;
    if (op === '=') return val === rhs;
    if (op === '!=' || op === '<>') return val !== rhs;
    if (op === '>=') return val >= rhs;
    if (op === '<=') return val <= rhs;
    if (op === '>') return val > rhs;
    if (op === '<') return val < rhs;
  }

  throw new Error(`无法解析条件表达式: ${s}`);
}

function evalAggExpr(expr, rows) {
  const s = expr.trim();
  if (/^COUNT\s*\(\s*\*\s*\)$/i.test(s)) return rows.length;
  let m = s.match(/^COUNT\s*\(\s*([A-Za-z_][A-Za-z0-9_]*)\s*\)$/i);
  if (m) return rows.filter((r) => getField(r, m[1]) !== null && getField(r, m[1]) !== undefined).length;
  m = s.match(/^SUM\s*\(\s*([A-Za-z_][A-Za-z0-9_]*)\s*\)$/i);
  if (m) return Number(rows.reduce((acc, r) => acc + (Number(getField(r, m[1])) || 0), 0).toFixed(2));
  m = s.match(/^AVG\s*\(\s*([A-Za-z_][A-Za-z0-9_]*)\s*\)$/i);
  if (m) {
    const vals = rows.map((r) => getField(r, m[1])).filter((v) => v !== null && v !== undefined).map(Number);
    return vals.length ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2)) : null;
  }
  m = s.match(/^MAX\s*\(\s*([A-Za-z_][A-Za-z0-9_]*)\s*\)$/i);
  if (m) {
    const vals = rows.map((r) => getField(r, m[1])).filter((v) => v !== null && v !== undefined);
    return vals.length ? vals.reduce((a, b) => (a > b ? a : b)) : null;
  }
  m = s.match(/^MIN\s*\(\s*([A-Za-z_][A-Za-z0-9_]*)\s*\)$/i);
  if (m) {
    const vals = rows.map((r) => getField(r, m[1])).filter((v) => v !== null && v !== undefined);
    return vals.length ? vals.reduce((a, b) => (a < b ? a : b)) : null;
  }
  if (/^SUM\s*\(\s*CASE\s+WHEN\s+Stock\s*=\s*0\s+THEN\s+1\s+ELSE\s+0\s+END\s*\)$/i.test(s)) {
    return rows.filter((r) => Number(getField(r, 'Stock')) === 0).length;
  }
  return undefined;
}

function evalHaving(havingExpr, groupRows) {
  const andParts = splitTopLevelKeyword(havingExpr, 'AND');
  return andParts.every((part) => {
    const m = part.trim().match(/^(.+?)\s*(>=|<=|!=|<>|=|>|<)\s*(-?\d+(?:\.\d+)?)$/);
    if (!m) throw new Error(`无法解析 HAVING 条件: ${part}`);
    const lhs = evalAggExpr(m[1], groupRows);
    const op = m[2];
    const rhs = Number(m[3]);
    if (lhs === null || lhs === undefined) return false;
    if (op === '>=') return lhs >= rhs;
    if (op === '<=') return lhs <= rhs;
    if (op === '>') return lhs > rhs;
    if (op === '<') return lhs < rhs;
    if (op === '=') return lhs === rhs;
    return lhs !== rhs;
  });
}

function executeSingleTableSql(rawSql) {
  const sql = String(rawSql || '').trim().replace(/;+\s*$/, '').replace(/\s+/g, ' ');
  if (!sql) throw new Error('SQL 不能为空');

  const match = sql.match(
    /^SELECT\s+(DISTINCT\s+)?(?:TOP\s+(\d+)\s+)?(.+?)\s+FROM\s+(?:dbo\.)?([A-Za-z_][A-Za-z0-9_]*)(?:\s+WHERE\s+(.+?))?(?:\s+GROUP\s+BY\s+([A-Za-z_][A-Za-z0-9_]*))?(?:\s+HAVING\s+(.+?))?(?:\s+ORDER\s+BY\s+(.+?))?(?:\s+LIMIT\s+(\d+))?$/i
  );
  if (!match) {
    throw new Error('仅支持单表 SELECT 查询（SELECT [DISTINCT] [TOP N] ... FROM 表 [WHERE ...] [GROUP BY ...] [HAVING ...] [ORDER BY ...]）');
  }

  const isDistinct = Boolean(match[1]);
  const topN = match[2] ? Number(match[2]) : match[9] ? Number(match[9]) : null;
  const selectPart = match[3].trim();
  const tableKey = match[4].toLowerCase();
  const wherePart = match[5] ? match[5].trim() : '';
  const groupByCol = match[6] ? match[6].trim() : '';
  const havingPart = match[7] ? match[7].trim() : '';
  const orderByPart = match[8] ? match[8].trim() : '';

  const baseRows = E16_TABLES[tableKey];
  if (!baseRows) {
    throw new Error(`未知表名: ${match[4]}（可用表：Cooperative, Category, Product, Orders）`);
  }

  const filtered = wherePart ? baseRows.filter((r) => evalPredicate(wherePart, r)) : [...baseRows];

  // Parse SELECT expressions
  const selectItems = selectPart === '*'
    ? Object.keys(baseRows[0]).map((c) => ({ expr: c, alias: c }))
    : selectPart.split(',').map((seg) => {
        const s = seg.trim();
        const asMatch = s.match(/^(.+?)\s+AS\s+([A-Za-z_][A-Za-z0-9_]*)$/i);
        if (asMatch) return { expr: asMatch[1].trim(), alias: asMatch[2].trim() };
        return { expr: s, alias: s };
      });

  const hasAggregate = selectItems.some((it) => /\b(COUNT|SUM|AVG|MIN|MAX)\s*\(/i.test(it.expr));

  let resultRows = [];
  if (groupByCol || hasAggregate) {
    const groups = new Map();
    if (groupByCol) {
      for (const r of filtered) {
        const key = getField(r, groupByCol);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(r);
      }
    } else {
      groups.set('__ALL__', filtered);
    }

    for (const [gKey, gRows] of groups.entries()) {
      if (havingPart && !evalHaving(havingPart, gRows)) continue;
      const out = {};
      for (const it of selectItems) {
        if (groupByCol && it.expr.toLowerCase() === groupByCol.toLowerCase()) {
          out[it.alias] = gKey;
        } else {
          const aggVal = evalAggExpr(it.expr, gRows);
          out[it.alias] = aggVal !== undefined ? aggVal : getField(gRows[0] || {}, it.expr);
        }
      }
      resultRows.push(out);
    }
  } else {
    resultRows = filtered.map((r) => {
      const out = {};
      for (const it of selectItems) {
        out[it.alias] = getField(r, it.expr);
      }
      return out;
    });
  }

  if (isDistinct) {
    const seen = new Set();
    resultRows = resultRows.filter((r) => {
      const sig = JSON.stringify(r);
      if (seen.has(sig)) return false;
      seen.add(sig);
      return true;
    });
  }

  if (orderByPart) {
    const orderSpecs = orderByPart.split(',').map((seg) => {
      const parts = seg.trim().split(/\s+/);
      return { col: parts[0], dir: (parts[1] || 'ASC').toUpperCase() === 'DESC' ? -1 : 1 };
    });
    resultRows.sort((a, b) => {
      for (const spec of orderSpecs) {
        const va = getField(a, spec.col);
        const vb = getField(b, spec.col);
        if (va === vb) continue;
        if (va === null || va === undefined) return -1 * spec.dir;
        if (vb === null || vb === undefined) return 1 * spec.dir;
        return (va > vb ? 1 : -1) * spec.dir;
      }
      return 0;
    });
  }

  if (topN !== null && Number.isFinite(topN)) {
    resultRows = resultRows.slice(0, topN);
  }

  return {
    table: tableKey,
    wherePart,
    groupByCol,
    havingPart,
    rows: resultRows,
    rowCount: resultRows.length,
  };
}

function normalizeResultSet(rs) {
  if (!rs) return { columns: [], rows: [] };
  const cols = Array.isArray(rs.columns) ? rs.columns : [];
  const rawRows = Array.isArray(rs.rows) ? rs.rows : [];
  const rows = rawRows.map((r) => {
    if (Array.isArray(r)) {
      const obj = {};
      cols.forEach((c, i) => {
        obj[String(c).toLowerCase()] = r[i];
      });
      return obj;
    }
    const obj = {};
    for (const [k, v] of Object.entries(r || {})) {
      obj[String(k).toLowerCase()] = v;
    }
    return obj;
  });
  return { columns: cols.map((c) => String(c).toLowerCase()), rows };
}

function evaluateSsmsPluginResult(payload, nextState) {
  const inner = payload?.result || payload || {};
  const sql = String(payload?.sql || inner?.sql || '').trim();
  const rsList = Array.isArray(inner.results) && inner.results.length
    ? inner.results
    : Array.isArray(inner.resultSets)
      ? inner.resultSets
      : [];

  if (!inner.ok) {
    return {
      ok: false,
      executionCategory: inner.executionCategory || 'sandbox-compute',
      executionLabel: inner.executionLabel || '沙盒实算',
      nextState,
      outputs: { results: rsList },
      errors: Array.isArray(inner.errors) && inner.errors.length
        ? inner.errors
        : [{ code: 'E16_SQL_ERROR', message: inner.error || 'SQL 执行失败', hint: '请检查语法与表名后重试。' }],
      evidencePatch: {},
      businessMessage: inner.errors?.[0]?.message || 'SQL 执行未通过，未写入核验证据。',
      chatTriggerEvent: null,
    };
  }

  const evidencePatch = {};
  const messages = [];
  let logicalError = null;

  for (const rawRs of rsList) {
    const { columns, rows } = normalizeResultSet(rawRs);

    // 1. Check 10月已支付订单 4 笔（O1601-O1604, 合计 300）
    if (columns.includes('orderid') && rows.length === 4) {
      const ids = rows.map((r) => String(r.orderid || '')).sort();
      const total = rows.reduce((s, r) => s + Number(r.orderamount || 0), 0);
      if (JSON.stringify(ids) === JSON.stringify(['O1601', 'O1602', 'O1603', 'O1604']) && (total === 300 || !columns.includes('orderamount'))) {
        nextState.verifiedOctoberPaid = true;
        evidencePatch.e16_core_boundary_queries = {
          rowCount: 4,
          totalAmount: 300,
          orderIds: ids,
          verifiedBy: 'ssms-sandbox',
        };
        messages.push('核验通过：精准返回 2026-10 已支付订单 4 笔（O1601–O1604，合计 300.00 元），排除 9 月跨月单 O1608。');
      }
    }

    // 2. Check cross-month leak (5 rows including O1608)
    if (columns.includes('orderid') && rows.length === 5 && rows.some((r) => String(r.orderid) === 'O1608')) {
      nextState.reproducedCrossMonthLeak = true;
      logicalError = {
        code: 'E16_CROSS_MONTH_LEAK',
        message: '检测到结果混入 9 月跨月单 O1608（总额虚增至 390 元），请补全左闭右开日期区间 [2026-10-01, 2026-11-01)。',
        hint: "添加 AND OrderDate >= '2026-10-01' AND OrderDate < '2026-11-01'。",
      };
    }

    // 3. Check reproducible error: Origin = NULL returns 0 rows
    if (columns.includes('productid') && columns.includes('origin') && rows.length === 0) {
      nextState.reproducedNullEqBug = true;
      logicalError = {
        code: 'E16_NULL_EQ_ZERO_ROWS',
        message: '成功复现空值判等陷阱（返回 0 行）：SQL 三值逻辑中 `= NULL` 得 UNKNOWN！请改用 `WHERE Origin IS NULL`。',
        hint: '将 `= NULL` 改为 `IS NULL` 查出 P5、P6 两款待补产地商品。',
      };
    }

    // 4. Check fix: Origin IS NULL returns P5 & P6
    if (columns.includes('productid') && columns.includes('origin') && rows.length === 2) {
      const ids = rows.map((r) => String(r.productid || '')).sort();
      if (JSON.stringify(ids) === JSON.stringify(['P5', 'P6']) && rows.every((r) => r.origin === null)) {
        nextState.fixedNullIsNull = true;
        messages.push('空值修正通过：Origin IS NULL 精准命中 P5、P6 两款待补产地商品。');
      }
    }

    // 5. Check WHERE OrderAmount >= 100 bug (1 row: COOP_B = 120)
    if (columns.includes('coopid') && rows.length === 1 && String(rows[0].coopid) === 'COOP_B') {
      const amt = Number(rows[0].totalamount ?? rows[0].paidtotal ?? Object.values(rows[0]).find((v) => Number(v) === 120) ?? 0);
      if (amt === 120) {
        nextState.reproducedWhereHavingBug = true;
        logicalError = {
          code: 'E16_WHERE_HAVING_CONFUSION',
          message: '成功复现 WHERE 错滤满百社反例：COOP_A(60+40) 被整组过滤，COOP_B 错算为 120 元！请改用 HAVING SUM(OrderAmount) >= 100。',
          hint: '将金额门槛从 WHERE 移到 GROUP BY CoopID HAVING SUM(OrderAmount) >= 100。',
        };
      }
    }

    // 6. Check HAVING SUM(OrderAmount) >= 100 fix (2 rows: COOP_A=100, COOP_B=200)
    if (columns.includes('coopid') && rows.length === 2) {
      const map = new Map(rows.map((r) => [String(r.coopid), Number(r.totalamount ?? r.paidtotal ?? Object.values(r).find((v) => v === 100 || v === 200) ?? 0)]));
      if (map.get('COOP_A') === 100 && map.get('COOP_B') === 200) {
        nextState.fixedHavingQuery = true;
        messages.push('HAVING 修正通过：COOP_A=100.00、COOP_B=200.00（同时印证单表仍缺 COOP_C）。');
      }
    }
  }

  if (/=\s*NULL\b/i.test(sql)) {
    nextState.reproducedNullEqBug = true;
    logicalError = logicalError || {
      code: 'E16_NULL_EQ_ZERO_ROWS',
      message: '检测到 WHERE 使用 `= NULL`，请改用 `IS NULL`。',
      hint: '改写为 `WHERE Origin IS NULL`。',
    };
  }

  if ((nextState.reproducedNullEqBug || nextState.reproducedWhereHavingBug || nextState.reproducedCrossMonthLeak) && (nextState.fixedNullIsNull || nextState.fixedHavingQuery)) {
    evidencePatch.e16_error_fix_null_and_where = {
      reproducedNullEqBug: Boolean(nextState.reproducedNullEqBug),
      reproducedWhereHavingBug: Boolean(nextState.reproducedWhereHavingBug),
      fixedNullIsNull: Boolean(nextState.fixedNullIsNull),
      fixedHavingQuery: Boolean(nextState.fixedHavingQuery),
      verifiedBy: 'ssms-sandbox',
    };
  }

  if (logicalError) {
    return {
      ok: false,
      executionCategory: 'sandbox-compute',
      executionLabel: '沙盒实算',
      nextState,
      outputs: { results: rsList },
      errors: [logicalError],
      evidencePatch,
      businessMessage: logicalError.message,
      chatTriggerEvent: null,
    };
  }

  return {
    ok: true,
    executionCategory: 'sandbox-compute',
    executionLabel: '沙盒实算',
    nextState,
    outputs: { results: rsList },
    errors: [],
    evidencePatch,
    businessMessage: messages.length ? messages.join(' ') : '查询已执行（沙盒实算）；仅符合本课业务核验目标的结果才会记入交接证据。',
    chatTriggerEvent: null,
  };
}

export function createLessonLabLogic() {
  return {
    getInitialState() {
      return {
        phase: 'prediction',
        predictionChoice: null,
        verifiedOctoberPaid: false,
        reproducedNullEqBug: false,
        fixedNullIsNull: false,
        reproducedWhereHavingBug: false,
        fixedHavingQuery: false,
        businessImpactSubmitted: false,
        deliverableSubmitted: false,
        queryHistory: [],
      };
    },

    compute(action, input = {}, state = {}) {
      const nextState = {
        ...this.getInitialState(),
        ...state,
        queryHistory: Array.isArray(state.queryHistory) ? [...state.queryHistory] : [],
      };

      if (action === 'plugin_compute' || action === 'evaluate_plugin_result' || action === 'execute') {
        if (input && (input.result || input.results || input.resultSets || input.toolId)) {
          return evaluateSsmsPluginResult(input, nextState);
        }
        if (input && typeof input.sql === 'string') {
          return this.compute('run_sql', input, nextState);
        }
      }

      if (action === 'submit_prediction') {
        const choiceId = input.choiceId || '';
        const isCorrect = choiceId === 'pred-correct';
        nextState.predictionChoice = choiceId;
        nextState.phase = 'core_queries';
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: { choiceId, isCorrect },
          errors: [],
          evidencePatch: {
            e16_predict_null_where_having: { choiceId, isCorrect, recordedAt: 'sandbox' },
          },
          businessMessage: isCorrect
            ? '预测准确：= NULL 得 0 行，COUNT(*)=6 而 COUNT(Origin)=4。现在到 SSMS 沙盒实测核验。'
            : '已记录你的预测，接下来在 SSMS 沙盒用真实数据验证你的猜测！',
          chatTriggerEvent: null,
        };
      }

      if (action === 'run_sql') {
        const sql = String(input.sql || '');
        try {
          const res = executeSingleTableSql(sql);
          nextState.queryHistory.push({ sql, rowCount: res.rowCount });

          const usesEqNull = /=\s*NULL\b/i.test(res.wherePart);
          const usesIsNull = /\bIS\s+NULL\b/i.test(res.wherePart);
          const isOctoberPaidQuery =
            res.table === 'orders' &&
            !res.groupByCol &&
            res.rowCount === 4 &&
            res.rows.every((r) => r.Status === '已支付' && String(r.OrderDate).startsWith('2026-10'));
          const isWhereAmountBug =
            res.table === 'orders' &&
            res.groupByCol.toLowerCase() === 'coopid' &&
            /OrderAmount\s*>=\s*100/i.test(res.wherePart) &&
            !res.havingPart;
          const isHavingFix =
            res.table === 'orders' &&
            res.groupByCol.toLowerCase() === 'coopid' &&
            /SUM\s*\(\s*OrderAmount\s*\)\s*>=\s*100/i.test(res.havingPart) &&
            res.rowCount === 2;

          // Detect reproducible error: WHERE col = NULL
          if (usesEqNull) {
            nextState.reproducedNullEqBug = true;
            return {
              ok: false,
              executionCategory: 'sandbox-compute',
              executionLabel: '沙盒实算',
              nextState,
              outputs: {
                rows: res.rows,
                rowCount: res.rowCount,
                table: res.table,
              },
              errors: [
                {
                  code: 'E16_NULL_EQ_ZERO_ROWS',
                  message: '检测到 WHERE 条件使用 `= NULL`，SQL 三值逻辑返回 UNKNOWN，结果集为 0 行！',
                  hint: '判空必须改用 `IS NULL`（例如 `WHERE Origin IS NULL`），才能找出 P5、P6 两款待补产地商品。',
                },
              ],
              evidencePatch: {},
              businessMessage: '成功复现苏瑾的第一道暗礁：`= NULL` 查不到任何空值行，返回 0 行！请改用 `IS NULL` 修正。',
              chatTriggerEvent: 'e16:null_bug_reproduced',
            };
          }

          // Detect reproducible error: WHERE OrderAmount >= 100 when expecting monthly HAVING
          if (isWhereAmountBug && input.expectTask === 'monthly_gte_100') {
            nextState.reproducedWhereHavingBug = true;
            return {
              ok: false,
              executionCategory: 'sandbox-compute',
              executionLabel: '沙盒实算',
              nextState,
              outputs: {
                rows: res.rows,
                rowCount: res.rowCount,
                table: res.table,
              },
              errors: [
                {
                  code: 'E16_WHERE_HAVING_CONFUSION',
                  message: '将“整月合计满 100 元”错写进 WHERE OrderAmount >= 100，导致 COOP_A(60+40) 整组消失、COOP_B 错算为 120 元！',
                  hint: 'WHERE 在分组前过滤单笔订单；请移除 WHERE 中的 OrderAmount 条件，改用 `HAVING SUM(OrderAmount) >= 100`。',
                },
              ],
              evidencePatch: {},
              businessMessage: '已复现 WHERE 错滤满百社反例：仅剩 COOP_B=120 元。请改用 HAVING SUM(OrderAmount) >= 100 修正。',
              chatTriggerEvent: 'e16:where_bug_reproduced',
            };
          }

          const evidencePatch = {};
          let businessMessage = `沙盒实算完成：查询 ${res.table} 表返回 ${res.rowCount} 行。`;

          if (isOctoberPaidQuery) {
            const total = res.rows.reduce((s, r) => s + Number(r.OrderAmount || 0), 0);
            nextState.verifiedOctoberPaid = true;
            evidencePatch.e16_core_boundary_queries = {
              rowCount: res.rowCount,
              totalAmount: total,
              orderIds: res.rows.map((r) => r.OrderID),
            };
            businessMessage = `核验通过：2026-10 已支付订单共 ${res.rowCount} 笔，合计 ${total.toFixed(2)} 元，已成功排除 9 月跨月单 O1608。`;
          }

          if (usesIsNull && res.table === 'product' && res.rowCount === 2) {
            nextState.fixedNullIsNull = true;
            evidencePatch.e16_error_fix_null_and_where = {
              fixedSql: sql,
              matchedIds: res.rows.map((r) => r.ProductID),
              reproducedNullEqBug: nextState.reproducedNullEqBug,
            };
            businessMessage = `空值修复成功：WHERE Origin IS NULL 精准定位 2 款待补产地商品（${res.rows.map((r) => r.ProductID).join(', ')}）。`;
          }

          if (isHavingFix) {
            nextState.fixedHavingQuery = true;
            evidencePatch.e16_error_fix_null_and_where = {
              ...(evidencePatch.e16_error_fix_null_and_where || {}),
              havingVerified: true,
              coops: res.rows.map((r) => r.CoopID),
            };
            businessMessage = 'HAVING 修正成功：整月合计 >= 100 元精准保留 COOP_A(100) 与 COOP_B(200) 两家合作社。';
          }

          return {
            ok: true,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {
              rows: res.rows,
              rowCount: res.rowCount,
              table: res.table,
            },
            errors: [],
            evidencePatch,
            businessMessage,
            chatTriggerEvent: null,
          };
        } catch (err) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: { rows: [], rowCount: 0 },
            errors: [
              {
                code: 'E16_SQL_SYNTAX_ERROR',
                message: err.message,
                hint: '请检查 SQL 关键字拼写与表名（可用表：Product, Orders, Cooperative, Category）。',
              },
            ],
            evidencePatch: {},
            businessMessage: `查询执行失败：${err.message}`,
            chatTriggerEvent: null,
          };
        }
      }

      if (action === 'submit_business_impact') {
        const text = String(input.explanation || input.explanationText || input.text || input.summaryNote || '').trim();
        const mentionsScope = /COOP_C|山南|单表|三家|取消/.test(text);
        const mentionsWhereHaving = /WHERE|HAVING|分组|单笔|跨月/.test(text);
        if (!mentionsScope || !mentionsWhereHaving) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: { passed: false },
            errors: [
              {
                code: 'E16_IMPACT_INCOMPLETE',
                message: '业务影响说明缺少关键维度。',
                hint: '请同时说明 WHERE/HAVING（或跨月边界）导致的金额失真，以及单查 Orders 表为何漏掉 COOP_C（山南合作社）。',
              },
            ],
            evidencePatch: {},
            businessMessage: '请补充说明 WHERE/HAVING 差异与 COOP_C 单表统计边界。',
            chatTriggerEvent: null,
          };
        }
        nextState.businessImpactSubmitted = true;
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: { passed: true },
          errors: [],
          evidencePatch: {
            e16_business_impact_scope: { explanation: text, verified: true },
          },
          businessMessage: '业务影响分析完整清晰，已记入交接证据。',
          chatTriggerEvent: null,
        };
      }

      if (action === 'submit_deliverable') {
        const reply = String(input.replyText || input.summaryNote || input.text || input.note || '').trim();
        if (reply.length < 15 || !/COOP_C|山南/.test(reply)) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: { accepted: false },
            errors: [
              {
                code: 'E16_DELIVERABLE_MISSING_SCOPE',
                message: '月报核对回信未显式声明统计范围边界（缺少 COOP_C 山南合作社说明）。',
                hint: '请在回信中明确写出“仅覆盖已成交 2 社，COOP_C 待 E17 多表联查补全”。',
              },
            ],
            evidencePatch: {},
            businessMessage: '许岚退回提醒：回信必须明确写出 COOP_C 边界声明后再提交！',
            chatTriggerEvent: null,
          };
        }
        nextState.deliverableSubmitted = true;
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: { accepted: true },
          errors: [],
          evidencePatch: {
            e16_handoff_report_reply: { replyText: reply, acceptedBy: 'xu' },
          },
          businessMessage: '许岚已签收工单 T05 单表自查回信，确认暂缓发全口径报告并衔接 E17 多表联查！',
          chatTriggerEvent: 'e16:handoff_accepted',
        };
      }

      return {
        ok: false,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState,
        outputs: {},
        errors: [{ code: 'E16_UNKNOWN_ACTION', message: `未知动作: ${action}`, hint: '支持 run_sql / submit_prediction / submit_business_impact / submit_deliverable' }],
        evidencePatch: {},
        businessMessage: '',
        chatTriggerEvent: null,
      };
    },

    evaluatePluginResult(arg0, arg1, arg2, arg3) {
      const payload = typeof arg0 === 'string' ? arg2 : arg0;
      const state = (typeof arg0 === 'string' ? arg3 : arg1) || {};
      const nextState = {
        ...this.getInitialState(),
        ...state,
        queryHistory: Array.isArray(state.queryHistory) ? [...state.queryHistory] : [],
      };
      return evaluateSsmsPluginResult(payload, nextState);
    },

    getJumpInLabState(actId, currentState = {}) {
      const base = { ...this.getInitialState(), ...currentState };
      if (actId === 'act-2') return { ...base, phase: 'core_queries', predictionChoice: 'pred-correct' };
      if (actId === 'act-3') return { ...base, phase: 'counterexamples', predictionChoice: 'pred-correct', verifiedOctoberPaid: true };
      if (actId === 'act-4') return { ...base, phase: 'where_vs_having', predictionChoice: 'pred-correct', verifiedOctoberPaid: true, reproducedNullEqBug: true, fixedNullIsNull: true };
      if (actId === 'act-5') return { ...base, phase: 'handoff', predictionChoice: 'pred-correct', verifiedOctoberPaid: true, reproducedNullEqBug: true, fixedNullIsNull: true, fixedHavingQuery: true, businessImpactSubmitted: true };
      return base;
    },

    validateEvidence(stepId, state = {}, evidence = {}) {
      if (stepId === 'prediction') return { passed: Boolean(evidence.e16_predict_null_where_having), reason: '需完成课前预测' };
      if (stepId === 'coreAction') return { passed: Boolean(evidence.e16_core_boundary_queries), reason: '需完成 10 月已支付明细边界核验' };
      if (stepId === 'reproducibleErrorAndFix') return { passed: Boolean(evidence.e16_error_fix_null_and_where), reason: '需完成反例复现与修正' };
      if (stepId === 'businessImpact') return { passed: Boolean(evidence.e16_business_impact_scope), reason: '需完成单表边界业务影响解释' };
      if (stepId === 'deliverable') return { passed: Boolean(evidence.e16_handoff_report_reply), reason: '需提交带范围声明的核对回信' };
      return { passed: false, reason: `未知步骤 ${stepId}` };
    },

    destroy() {},
  };
}

export default createLessonLabLogic;
