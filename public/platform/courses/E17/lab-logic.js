/**
 * E17（多表高级查询与三社月报统计）纯 ESM 动态计算与 SQL 沙盒实算引擎
 * 遵循 AG14 LESSON_CONTRACT_V1（零 DOM 依赖，Node/浏览器双端可运行）
 *
 * 运行类别标注：沙盒实算（sandbox-compute）
 * 严禁连接真实 SQL Server；所有查询均在内存合成数据表上按真实 SQL 逻辑执行顺序实时计算。
 */

export const EXECUTION_CATEGORY = 'sandbox-compute';
export const EXECUTION_LABEL = '沙盒实算';

/** 合成测试数据集（主集 + 含缺项/并列/重复复核集 + AG10交叉迁移集 + 零行边界集） */
export const DATASETS = {
  standard: {
    id: 'standard',
    label: '标准 2026-10 月报主集（A=100, B=200, C=0 含取消单60）',
    description: '三家签约合作社 2026-10 合成快照：桥头100元、青溪200元、山南仅1笔60元取消单。',
    tables: {
      Cooperative: [
        { CoopID: 'COOP_A', ShortAlias: 'A', CoopName: '桥头合作社', County: '黔阳县', ContactPhone: '0745-5550101', SignedMonth: '2026-09' },
        { CoopID: 'COOP_B', ShortAlias: 'B', CoopName: '青溪合作社', County: '麻阳县', ContactPhone: '0745-5550102', SignedMonth: '2026-09' },
        { CoopID: 'COOP_C', ShortAlias: 'C', CoopName: '山南合作社', County: '通道县', ContactPhone: '0745-5550103', SignedMonth: '2026-09' },
      ],
      Product: [
        { ProductID: 'P1', ProductName: '黔阳冰糖橙', CoopID: 'COOP_A', CategoryID: 'CAT_01', Origin: '黔阳', Price: 50, Stock: 20 },
        { ProductID: 'P2', ProductName: '麻阳冰糖橙礼盒', CoopID: 'COOP_B', CategoryID: 'CAT_01', Origin: '麻阳', Price: 80, Stock: 15 },
        { ProductID: 'P3', ProductName: '湘西高山猕猴桃', CoopID: 'COOP_B', CategoryID: 'CAT_02', Origin: '湘西', Price: 40, Stock: 30 },
        { ProductID: 'P4', ProductName: '山南生态蜜柚', CoopID: 'COOP_C', CategoryID: 'CAT_01', Origin: '通道', Price: 30, Stock: 25 },
      ],
      Orders: [
        { OrderID: 'O1701', CustomerID: 'C1', OrderTime: '2026-10-05 09:30:00', Status: '已支付' },
        { OrderID: 'O1702', CustomerID: 'C2', OrderTime: '2026-10-12 14:15:00', Status: '已支付' },
        { OrderID: 'O1703', CustomerID: 'C3', OrderTime: '2026-10-19 16:40:00', Status: '已取消' },
      ],
      OrderItem: [
        { OrderID: 'O1701', ProductID: 'P1', Quantity: 2, UnitPrice: 50 },
        { OrderID: 'O1702', ProductID: 'P2', Quantity: 1, UnitPrice: 80 },
        { OrderID: 'O1702', ProductID: 'P3', Quantity: 3, UnitPrice: 40 },
        { OrderID: 'O1703', ProductID: 'P4', Quantity: 2, UnitPrice: 30 },
      ],
      SettlementLog: [
        { LogID: 1, OrderID: 'O1701', CoopID: 'COOP_A', LogType: '成交', Amount: 100 },
        { LogID: 2, OrderID: 'O1701', CoopID: 'COOP_A', LogType: '复核回执', Amount: 100 },
        { LogID: 3, OrderID: 'O1702', CoopID: 'COOP_B', LogType: '成交', Amount: 200 },
      ],
    },
  },
  cross_missing_tie_dup: {
    id: 'cross_missing_tie_dup',
    label: '复核测试集（含缺项、并列与重复关联风险）',
    description: '含缺项（COOP_B 无任何订单、COOP_D 仅取消单）、并列（COOP_A=150 与 COOP_C=150 并列第一）及重复（COOP_A 两笔同额单+双结算日志，粗暴关联会翻倍）。',
    tables: {
      Cooperative: [
        { CoopID: 'COOP_A', ShortAlias: 'A', CoopName: '桥头合作社', County: '黔阳县', ContactPhone: '0745-5550101', SignedMonth: '2026-09' },
        { CoopID: 'COOP_B', ShortAlias: 'B', CoopName: '青溪合作社', County: '麻阳县', ContactPhone: '0745-5550102', SignedMonth: '2026-09' },
        { CoopID: 'COOP_C', ShortAlias: 'C', CoopName: '山南合作社', County: '通道县', ContactPhone: '0745-5550103', SignedMonth: '2026-09' },
        { CoopID: 'COOP_D', ShortAlias: 'D', CoopName: '沅水合作社', County: '沅陵县', ContactPhone: '0745-5550104', SignedMonth: '2026-09' },
      ],
      Product: [
        { ProductID: 'P1', ProductName: '黔阳冰糖橙', CoopID: 'COOP_A', CategoryID: 'CAT_01', Origin: '黔阳', Price: 75, Stock: 20 },
        { ProductID: 'P2', ProductName: '麻阳冰糖橙礼盒', CoopID: 'COOP_B', CategoryID: 'CAT_01', Origin: '麻阳', Price: 80, Stock: 15 },
        { ProductID: 'P4', ProductName: '山南生态蜜柚', CoopID: 'COOP_C', CategoryID: 'CAT_01', Origin: '通道', Price: 50, Stock: 25 },
        { ProductID: 'P5', ProductName: '沅陵碣滩茶', CoopID: 'COOP_D', CategoryID: 'CAT_02', Origin: '沅陵', Price: 50, Stock: 18 },
      ],
      Orders: [
        { OrderID: 'O2001', CustomerID: 'C1', OrderTime: '2026-10-03 10:00:00', Status: '已支付' },
        { OrderID: 'O2002', CustomerID: 'C2', OrderTime: '2026-10-09 11:20:00', Status: '已支付' },
        { OrderID: 'O2003', CustomerID: 'C3', OrderTime: '2026-10-14 15:00:00', Status: '已取消' },
        { OrderID: 'O2004', CustomerID: 'C1', OrderTime: '2026-10-20 18:10:00', Status: '已支付' },
        { OrderID: 'O2005', CustomerID: 'C2', OrderTime: '2026-10-22 09:05:00', Status: '已取消' },
      ],
      OrderItem: [
        { OrderID: 'O2001', ProductID: 'P1', Quantity: 1, UnitPrice: 75 },
        { OrderID: 'O2002', ProductID: 'P1', Quantity: 1, UnitPrice: 75 },
        { OrderID: 'O2003', ProductID: 'P1', Quantity: 1, UnitPrice: 40 },
        { OrderID: 'O2004', ProductID: 'P4', Quantity: 3, UnitPrice: 50 },
        { OrderID: 'O2005', ProductID: 'P5', Quantity: 1, UnitPrice: 50 },
      ],
      SettlementLog: [
        { LogID: 11, OrderID: 'O2001', CoopID: 'COOP_A', LogType: '成交', Amount: 75 },
        { LogID: 12, OrderID: 'O2001', CoopID: 'COOP_A', LogType: '复核回执', Amount: 75 },
        { LogID: 13, OrderID: 'O2002', CoopID: 'COOP_A', LogType: '成交', Amount: 75 },
        { LogID: 14, OrderID: 'O2002', CoopID: 'COOP_A', LogType: '复核回执', Amount: 75 },
        { LogID: 15, OrderID: 'O2004', CoopID: 'COOP_C', LogType: '成交', Amount: 150 },
      ],
    },
  },
  cross_alt: {
    id: 'cross_alt',
    label: '交叉迁移集（A=122, B=0 无单, C=207）',
    description: 'AG10 迁移自检集：验证查询未硬编码 COOP_C，且换数据后自动识别 COOP_B 为零成交社。',
    tables: {
      Cooperative: [
        { CoopID: 'COOP_A', ShortAlias: 'A', CoopName: '桥头合作社', County: '黔阳县', ContactPhone: '0745-5550101', SignedMonth: '2026-09' },
        { CoopID: 'COOP_B', ShortAlias: 'B', CoopName: '青溪合作社', County: '麻阳县', ContactPhone: '0745-5550102', SignedMonth: '2026-09' },
        { CoopID: 'COOP_C', ShortAlias: 'C', CoopName: '山南合作社', County: '通道县', ContactPhone: '0745-5550103', SignedMonth: '2026-09' },
      ],
      Product: [
        { ProductID: 'P1', ProductName: '黔阳冰糖橙', CoopID: 'COOP_A', CategoryID: 'CAT_01', Origin: '黔阳', Price: 61, Stock: 20 },
        { ProductID: 'P2', ProductName: '麻阳冰糖橙礼盒', CoopID: 'COOP_B', CategoryID: 'CAT_01', Origin: '麻阳', Price: 80, Stock: 15 },
        { ProductID: 'P4', ProductName: '山南生态蜜柚', CoopID: 'COOP_C', CategoryID: 'CAT_01', Origin: '通道', Price: 69, Stock: 25 },
      ],
      Orders: [
        { OrderID: 'O3001', CustomerID: 'C1', OrderTime: '2026-10-01 09:00:00', Status: '已支付' },
        { OrderID: 'O3002', CustomerID: 'C2', OrderTime: '2026-10-08 10:00:00', Status: '已支付' },
        { OrderID: 'O3003', CustomerID: 'C3', OrderTime: '2026-10-15 11:00:00', Status: '已取消' },
        { OrderID: 'O3004', CustomerID: 'C1', OrderTime: '2026-10-31 19:00:00', Status: '已支付' },
      ],
      OrderItem: [
        { OrderID: 'O3001', ProductID: 'P1', Quantity: 1, UnitPrice: 61 },
        { OrderID: 'O3002', ProductID: 'P1', Quantity: 1, UnitPrice: 61 },
        { OrderID: 'O3003', ProductID: 'P1', Quantity: 1, UnitPrice: 40 },
        { OrderID: 'O3004', ProductID: 'P4', Quantity: 3, UnitPrice: 69 },
      ],
      SettlementLog: [
        { LogID: 21, OrderID: 'O3001', CoopID: 'COOP_A', LogType: '成交', Amount: 61 },
        { LogID: 22, OrderID: 'O3002', CoopID: 'COOP_A', LogType: '成交', Amount: 61 },
        { LogID: 23, OrderID: 'O3004', CoopID: 'COOP_C', LogType: '成交', Amount: 207 },
      ],
    },
  },
  zero_all: {
    id: 'zero_all',
    label: '零行边界集（三社有效成交全为 0，仅 C 社有 60 元取消单）',
    description: '极限边界验证：INNER JOIN 必须返回 0 行且分母=0（严禁替 1），LEFT JOIN+COALESCE 返回 3 行均值 0.00。',
    tables: {
      Cooperative: [
        { CoopID: 'COOP_A', ShortAlias: 'A', CoopName: '桥头合作社', County: '黔阳县', ContactPhone: '0745-5550101', SignedMonth: '2026-09' },
        { CoopID: 'COOP_B', ShortAlias: 'B', CoopName: '青溪合作社', County: '麻阳县', ContactPhone: '0745-5550102', SignedMonth: '2026-09' },
        { CoopID: 'COOP_C', ShortAlias: 'C', CoopName: '山南合作社', County: '通道县', ContactPhone: '0745-5550103', SignedMonth: '2026-09' },
      ],
      Product: [
        { ProductID: 'P1', ProductName: '黔阳冰糖橙', CoopID: 'COOP_A', CategoryID: 'CAT_01', Origin: '黔阳', Price: 50, Stock: 20 },
        { ProductID: 'P2', ProductName: '麻阳冰糖橙礼盒', CoopID: 'COOP_B', CategoryID: 'CAT_01', Origin: '麻阳', Price: 80, Stock: 15 },
        { ProductID: 'P4', ProductName: '山南生态蜜柚', CoopID: 'COOP_C', CategoryID: 'CAT_01', Origin: '通道', Price: 30, Stock: 25 },
      ],
      Orders: [
        { OrderID: 'O1703', CustomerID: 'C3', OrderTime: '2026-10-19 16:40:00', Status: '已取消' },
      ],
      OrderItem: [
        { OrderID: 'O1703', ProductID: 'P4', Quantity: 2, UnitPrice: 30 },
      ],
      SettlementLog: [],
    },
  },
};

export const SQL_PRESETS = {
  inner_join_150: `SELECT c.CoopID, c.CoopName, SUM(oi.Quantity * oi.UnitPrice) AS PaidAmount
FROM dbo.Cooperative AS c
INNER JOIN dbo.Product AS p ON c.CoopID = p.CoopID
INNER JOIN dbo.OrderItem AS oi ON p.ProductID = oi.ProductID
INNER JOIN dbo.Orders AS o ON oi.OrderID = o.OrderID
WHERE o.Status = N'已支付'
  AND o.OrderTime >= '2026-10-01' AND o.OrderTime < '2026-11-01'
GROUP BY c.CoopID, c.CoopName
ORDER BY c.CoopID;`,

  left_join_where_trap: `SELECT c.CoopID, c.CoopName, SUM(oi.Quantity * oi.UnitPrice) AS PaidAmount
FROM dbo.Cooperative AS c
LEFT JOIN dbo.Product AS p ON c.CoopID = p.CoopID
LEFT JOIN dbo.OrderItem AS oi ON p.ProductID = oi.ProductID
LEFT JOIN dbo.Orders AS o ON oi.OrderID = o.OrderID
WHERE o.Status = N'已支付'
  AND o.OrderTime >= '2026-10-01' AND o.OrderTime < '2026-11-01'
GROUP BY c.CoopID, c.CoopName
ORDER BY c.CoopID;`,

  duplicate_fanout_trap: `SELECT c.CoopID, c.CoopName, SUM(oi.Quantity * oi.UnitPrice) AS PaidAmount
FROM dbo.Cooperative AS c
LEFT JOIN dbo.Product AS p ON c.CoopID = p.CoopID
LEFT JOIN dbo.OrderItem AS oi ON p.ProductID = oi.ProductID
LEFT JOIN dbo.Orders AS o ON oi.OrderID = o.OrderID AND o.Status = N'已支付'
LEFT JOIN dbo.SettlementLog AS sl ON o.OrderID = sl.OrderID
GROUP BY c.CoopID, c.CoopName
ORDER BY c.CoopID;`,

  null_avg_trap: `WITH MonthlyPaid AS (
  SELECT p.CoopID, SUM(oi.Quantity * oi.UnitPrice) AS PaidAmount
  FROM dbo.Orders AS o
  INNER JOIN dbo.OrderItem AS oi ON o.OrderID = oi.OrderID
  INNER JOIN dbo.Product AS p ON oi.ProductID = p.ProductID
  WHERE o.Status = N'已支付'
    AND o.OrderTime >= '2026-10-01' AND o.OrderTime < '2026-11-01'
  GROUP BY p.CoopID
)
SELECT c.CoopID, c.CoopName, m.PaidAmount AS PaidAmount
FROM dbo.Cooperative AS c
LEFT JOIN MonthlyPaid AS m ON c.CoopID = m.CoopID
ORDER BY c.CoopID;`,

  correct_cte_coalesce: `WITH MonthlyPaid AS (
  SELECT p.CoopID, SUM(oi.Quantity * oi.UnitPrice) AS PaidAmount
  FROM dbo.Orders AS o
  INNER JOIN dbo.OrderItem AS oi ON o.OrderID = oi.OrderID
  INNER JOIN dbo.Product AS p ON oi.ProductID = p.ProductID
  WHERE o.Status = N'已支付'
    AND o.OrderTime >= '2026-10-01' AND o.OrderTime < '2026-11-01'
  GROUP BY p.CoopID
)
SELECT c.CoopID, c.CoopName, COALESCE(m.PaidAmount, 0) AS PaidAmount
FROM dbo.Cooperative AS c
LEFT JOIN MonthlyPaid AS m ON c.CoopID = m.CoopID
ORDER BY PaidAmount DESC, c.CoopID ASC;`,

  zero_sales_not_exists: `SELECT c.CoopID, c.CoopName, c.County
FROM dbo.Cooperative AS c
WHERE NOT EXISTS (
  SELECT 1
  FROM dbo.Product AS p
  INNER JOIN dbo.OrderItem AS oi ON p.ProductID = oi.ProductID
  INNER JOIN dbo.Orders AS o ON oi.OrderID = o.OrderID
  WHERE p.CoopID = c.CoopID
    AND o.Status = N'已支付'
    AND o.OrderTime >= '2026-10-01' AND o.OrderTime < '2026-11-01'
)
ORDER BY c.CoopID;`,
};

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function stripSqlComments(sql) {
  return String(sql || '')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--[^\r\n]*/g, ' ')
    .replace(/\bGO\b/gi, ';')
    .trim();
}

function buildDerivedTables(baseTables) {
  const tables = deepClone(baseTables);
  const prodMap = new Map((tables.Product || []).map((p) => [p.ProductID, p]));
  const ordMap = new Map((tables.Orders || []).map((o) => [o.OrderID, o]));

  // 两表投影（兼容 db-e17.1 写法：Coop + MonthOrders）
  tables.Coop = (tables.Cooperative || []).map((c) => ({
    ID: c.CoopID,
    ShortID: c.ShortAlias || c.CoopID,
    CoopID: c.CoopID,
    CoopName: c.CoopName,
    County: c.County,
  }));

  const monthOrders = [];
  let seq = 1;
  for (const oi of tables.OrderItem || []) {
    const o = ordMap.get(oi.OrderID);
    const p = prodMap.get(oi.ProductID);
    if (!o || !p) continue;
    monthOrders.push({
      OrderID: seq++,
      OrigOrderID: o.OrderID,
      CoopID: p.CoopID,
      OrderDate: String(o.OrderTime || '').slice(0, 10),
      OrderTime: o.OrderTime,
      Amount: Number(oi.Quantity) * Number(oi.UnitPrice),
      Status: o.Status,
    });
  }
  tables.MonthOrders = monthOrders;
  tables.vw_E17_MonthOrders = monthOrders;
  return tables;
}

function normalizeTableName(raw) {
  return String(raw || '')
    .trim()
    .replace(/^\[|\]$/g, '')
    .replace(/^dbo\./i, '')
    .replace(/^\[dbo\]\./i, '')
    .replace(/^\[|\]$/g, '');
}

function splitTopLevel(str, delimiterChar = ',') {
  const parts = [];
  let depth = 0;
  let inSingle = false;
  let cur = '';
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === "'" && str[i - 1] !== '\\') {
      inSingle = !inSingle;
      cur += ch;
      continue;
    }
    if (!inSingle) {
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      if (depth === 0 && ch === delimiterChar) {
        parts.push(cur.trim());
        cur = '';
        continue;
      }
    }
    cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

function splitTopLevelKeyword(str, keyword) {
  const re = new RegExp(`\\b${keyword}\\b`, 'ig');
  const parts = [];
  let depth = 0;
  let inSingle = false;
  let lastIdx = 0;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === "'" && str[i - 1] !== '\\') {
      inSingle = !inSingle;
      continue;
    }
    if (inSingle) continue;
    if (ch === '(') {
      depth++;
      continue;
    }
    if (ch === ')') {
      depth = Math.max(0, depth - 1);
      continue;
    }
    if (depth === 0) {
      re.lastIndex = i;
      const m = re.exec(str);
      if (m && m.index === i) {
        const prev = i > 0 ? str[i - 1] : ' ';
        const next = i + m[0].length < str.length ? str[i + m[0].length] : ' ';
        if (!/[a-zA-Z0-9_]/.test(prev) && !/[a-zA-Z0-9_]/.test(next)) {
          parts.push(str.slice(lastIdx, i).trim());
          lastIdx = i + m[0].length;
          i = lastIdx - 1;
        }
      }
    }
  }
  parts.push(str.slice(lastIdx).trim());
  return parts.filter(Boolean);
}

function findTopLevelKeywordIndex(str, pattern) {
  let depth = 0;
  let inSingle = false;
  const re = new RegExp(pattern, 'ig');
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === "'" && str[i - 1] !== '\\') {
      inSingle = !inSingle;
      continue;
    }
    if (inSingle) continue;
    if (ch === '(') {
      depth++;
      continue;
    }
    if (ch === ')') {
      depth = Math.max(0, depth - 1);
      continue;
    }
    if (depth === 0) {
      re.lastIndex = i;
      const m = re.exec(str);
      if (m && m.index === i) {
        const prev = i > 0 ? str[i - 1] : ' ';
        if (!/[a-zA-Z0-9_]/.test(prev)) {
          return { index: i, match: m[0], length: m[0].length };
        }
      }
    }
  }
  return null;
}

function resolveIdentifier(token, row, outerRow = null) {
  const clean = token.trim().replace(/^\[|\]$/g, '');
  if (!clean) return null;
  const dotIdx = clean.indexOf('.');
  if (dotIdx > 0) {
    const alias = clean.slice(0, dotIdx).toLowerCase();
    const col = clean.slice(dotIdx + 1).replace(/^\[|\]$/g, '').toLowerCase();
    if (row.__tables && row.__tables[alias]) {
      const rec = row.__tables[alias];
      for (const [k, v] of Object.entries(rec)) {
        if (k.toLowerCase() === col) return v;
      }
      return null;
    }
    if (outerRow && outerRow.__tables && outerRow.__tables[alias]) {
      const rec = outerRow.__tables[alias];
      for (const [k, v] of Object.entries(rec)) {
        if (k.toLowerCase() === col) return v;
      }
      return null;
    }
    return null;
  }
  const colLower = clean.toLowerCase();
  if (row.__flat) {
    for (const [k, v] of Object.entries(row.__flat)) {
      if (k.toLowerCase() === colLower) return v;
    }
  }
  if (row.__tables) {
    for (const rec of Object.values(row.__tables)) {
      if (!rec) continue;
      for (const [k, v] of Object.entries(rec)) {
        if (k.toLowerCase() === colLower) return v;
      }
    }
  }
  if (outerRow && outerRow.__tables) {
    for (const rec of Object.values(outerRow.__tables)) {
      if (!rec) continue;
      for (const [k, v] of Object.entries(rec)) {
        if (k.toLowerCase() === colLower) return v;
      }
    }
  }
  return null;
}

function evalScalarExpr(expr, row, outerRow = null) {
  const s = String(expr || '').trim();
  if (!s) return null;

  // 外层括号剥离
  if (s.startsWith('(') && s.endsWith(')')) {
    let depth = 0;
    let wrapsAll = true;
    for (let i = 0; i < s.length - 1; i++) {
      if (s[i] === '(') depth++;
      else if (s[i] === ')') depth--;
      if (depth === 0) {
        wrapsAll = false;
        break;
      }
    }
    if (wrapsAll) return evalScalarExpr(s.slice(1, -1), row, outerRow);
  }

  // NULL 字面量
  if (/^NULL$/i.test(s)) return null;

  // 字符串字面量 N'...' 或 '...'
  const strMatch = s.match(/^N?'((?:[^']|'')*)'$/i);
  if (strMatch) return strMatch[1].replace(/''/g, "'");

  // 数字字面量
  if (/^-?\d+(?:\.\d+)?$/.test(s)) return Number(s);

  // COALESCE(...) / ISNULL(...)
  const fnMatch = s.match(/^(COALESCE|ISNULL|CAST|ROUND)\s*\(([\s\S]+)\)$/i);
  if (fnMatch) {
    const fn = fnMatch[1].toUpperCase();
    const inner = fnMatch[2];
    if (fn === 'COALESCE' || fn === 'ISNULL') {
      const args = splitTopLevel(inner, ',');
      for (const arg of args) {
        const val = evalScalarExpr(arg, row, outerRow);
        if (val !== null && val !== undefined) return val;
      }
      return null;
    }
    if (fn === 'CAST') {
      const asMatch = inner.match(/^([\s\S]+?)\s+AS\s+[\s\S]+$/i);
      const val = evalScalarExpr(asMatch ? asMatch[1] : inner, row, outerRow);
      return val === null ? null : Number(val);
    }
    if (fn === 'ROUND') {
      const args = splitTopLevel(inner, ',');
      const v = evalScalarExpr(args[0], row, outerRow);
      const digits = args[1] ? Number(evalScalarExpr(args[1], row, outerRow)) : 0;
      return v === null ? null : Number(Number(v).toFixed(digits));
    }
  }

  // CASE WHEN cond THEN v1 ELSE v2 END
  const caseMatch = s.match(/^CASE\s+WHEN\s+([\s\S]+?)\s+THEN\s+([\s\S]+?)\s+ELSE\s+([\s\S]+?)\s+END$/i);
  if (caseMatch) {
    const condOk = evalPredicate(caseMatch[1], row, {}, outerRow);
    return condOk ? evalScalarExpr(caseMatch[2], row, outerRow) : evalScalarExpr(caseMatch[3], row, outerRow);
  }

  // 简单四则运算（+ - * /），尊重括号与引号
  for (const ops of [['+', '-'], ['*', '/']]) {
    let depth = 0;
    let inSingle = false;
    for (let i = s.length - 1; i >= 0; i--) {
      const ch = s[i];
      if (ch === "'" && s[i - 1] !== '\\') {
        inSingle = !inSingle;
        continue;
      }
      if (inSingle) continue;
      if (ch === ')') depth++;
      else if (ch === '(') depth--;
      if (depth === 0 && ops.includes(ch) && i > 0) {
        const left = s.slice(0, i).trim();
        const right = s.slice(i + 1).trim();
        if (!left || !right) continue;
        const lv = evalScalarExpr(left, row, outerRow);
        const rv = evalScalarExpr(right, row, outerRow);
        if (lv === null || rv === null || lv === undefined || rv === undefined) return null;
        const ln = Number(lv);
        const rn = Number(rv);
        if (ch === '+') return ln + rn;
        if (ch === '-') return ln - rn;
        if (ch === '*') return ln * rn;
        if (ch === '/') return rn === 0 ? null : ln / rn;
      }
    }
  }

  // 列名标识符
  return resolveIdentifier(s, row, outerRow);
}

function evalPredicate(condStr, row, tables, outerRow = null) {
  const s = String(condStr || '').trim();
  if (!s) return true;

  // 外层括号剥离
  if (s.startsWith('(') && s.endsWith(')')) {
    let depth = 0;
    let wrapsAll = true;
    for (let i = 0; i < s.length - 1; i++) {
      if (s[i] === '(') depth++;
      else if (s[i] === ')') depth--;
      if (depth === 0) {
        wrapsAll = false;
        break;
      }
    }
    if (wrapsAll) return evalPredicate(s.slice(1, -1), row, tables, outerRow);
  }

  // OR 分割
  const orParts = splitTopLevelKeyword(s, 'OR');
  if (orParts.length > 1) {
    return orParts.some((p) => evalPredicate(p, row, tables, outerRow));
  }

  // AND 分割
  const andParts = splitTopLevelKeyword(s, 'AND');
  if (andParts.length > 1) {
    return andParts.every((p) => evalPredicate(p, row, tables, outerRow));
  }

  // NOT EXISTS (SELECT ...) / EXISTS (SELECT ...)
  const existsMatch = s.match(/^(NOT\s+)?EXISTS\s*\(([\s\S]+)\)$/i);
  if (existsMatch) {
    const isNot = Boolean(existsMatch[1]);
    const subSql = existsMatch[2].trim();
    const subRes = executeSelectStatement(subSql, tables, row);
    const hasRows = subRes.rows.length > 0;
    return isNot ? !hasRows : hasRows;
  }

  // IS NOT NULL / IS NULL
  const nullMatch = s.match(/^([\s\S]+?)\s+IS\s+(NOT\s+)?NULL$/i);
  if (nullMatch) {
    const v = evalScalarExpr(nullMatch[1], row, outerRow);
    const isNot = Boolean(nullMatch[2]);
    return isNot ? (v !== null && v !== undefined) : (v === null || v === undefined);
  }

  // 比较运算符 >=, <=, <>, !=, =, >, <
  const cmpMatch = s.match(/^([\s\S]+?)\s*(>=|<=|<>|!=|=|>|<)\s*([\s\S]+)$/);
  if (cmpMatch) {
    const lv = evalScalarExpr(cmpMatch[1], row, outerRow);
    const op = cmpMatch[2];
    const rv = evalScalarExpr(cmpMatch[3], row, outerRow);
    // SQL 三值逻辑：与 NULL 的比较一律返回 UNKNOWN（在 WHERE/ON 中视为 false）
    if (lv === null || lv === undefined || rv === null || rv === undefined) return false;
    if (op === '=') return String(lv) === String(rv) || (typeof lv === 'number' && typeof rv === 'number' && lv === rv);
    if (op === '<>' || op === '!=') return String(lv) !== String(rv);
    if (op === '>=') return lv >= rv;
    if (op === '<=') return lv <= rv;
    if (op === '>') return lv > rv;
    if (op === '<') return lv < rv;
  }

  throw new Error(`无法解析条件表达式: ${s}`);
}

function parseTableRef(refStr) {
  const m = refStr.trim().match(/^([^\s]+)(?:\s+(?:AS\s+)?([^\s]+))?$/i);
  if (!m) throw new Error(`无效的表引用: ${refStr}`);
  const tableName = normalizeTableName(m[1]);
  const alias = (m[2] || tableName).toLowerCase();
  return { tableName, alias };
}

function lookupTableRows(tableName, tables) {
  const target = tableName.toLowerCase();
  for (const [k, v] of Object.entries(tables)) {
    if (k.toLowerCase() === target) return v;
  }
  throw new Error(`数据表或 CTE 不存在: ${tableName}`);
}

function evalAggregateExpr(expr, groupRows, outerRow = null) {
  const s = String(expr || '').trim();

  // COALESCE(AGG(...), 0) / ISNULL(AGG(...), 0)
  const wrapMatch = s.match(/^(COALESCE|ISNULL)\s*\(([\s\S]+)\)$/i);
  if (wrapMatch) {
    const args = splitTopLevel(wrapMatch[2], ',');
    for (const arg of args) {
      const val = evalAggregateExpr(arg, groupRows, outerRow);
      if (val !== null && val !== undefined) return val;
    }
    return null;
  }

  // SUM(...)
  const sumMatch = s.match(/^SUM\s*\(([\s\S]+)\)$/i);
  if (sumMatch) {
    let total = 0;
    let hasNonNull = false;
    for (const r of groupRows) {
      const v = evalScalarExpr(sumMatch[1], r, outerRow);
      if (v !== null && v !== undefined && Number.isFinite(Number(v))) {
        total += Number(v);
        hasNonNull = true;
      }
    }
    return hasNonNull ? Number(total.toFixed(2)) : null;
  }

  // AVG(...) —— 真实 SQL 语义：忽略 NULL，全为 NULL 返回 NULL
  const avgMatch = s.match(/^AVG\s*\(([\s\S]+)\)$/i);
  if (avgMatch) {
    let total = 0;
    let count = 0;
    for (const r of groupRows) {
      const v = evalScalarExpr(avgMatch[1], r, outerRow);
      if (v !== null && v !== undefined && Number.isFinite(Number(v))) {
        total += Number(v);
        count++;
      }
    }
    return count === 0 ? null : Number((total / count).toFixed(2));
  }

  // COUNT(*) / COUNT(DISTINCT x) / COUNT(x)
  const cntMatch = s.match(/^COUNT\s*\(([\s\S]+)\)$/i);
  if (cntMatch) {
    const inner = cntMatch[1].trim();
    if (inner === '*') return groupRows.length;
    const distMatch = inner.match(/^DISTINCT\s+([\s\S]+)$/i);
    if (distMatch) {
      const set = new Set();
      for (const r of groupRows) {
        const v = evalScalarExpr(distMatch[1], r, outerRow);
        if (v !== null && v !== undefined) set.add(String(v));
      }
      return set.size;
    }
    let count = 0;
    for (const r of groupRows) {
      const v = evalScalarExpr(inner, r, outerRow);
      if (v !== null && v !== undefined) count++;
    }
    return count;
  }

  // 普通标量表达式取组首行
  return groupRows.length > 0 ? evalScalarExpr(s, groupRows[0], outerRow) : null;
}

function hasAggregateCall(expr) {
  return /\b(SUM|AVG|COUNT|MIN|MAX)\s*\(/i.test(expr);
}

function executeSelectStatement(rawSql, baseTables, outerRow = null) {
  const tables = { ...baseTables };
  let sql = stripSqlComments(rawSql).replace(/;+\s*$/, '').trim();

  // 解析 WITH CTE（支持多个 CTE）
  if (/^WITH\b/i.test(sql)) {
    sql = sql.slice(4).trim();
    while (true) {
      const nameMatch = sql.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s+AS\s*\(/i);
      if (!nameMatch) throw new Error('WITH CTE 语法错误：应为 WITH CteName AS (SELECT ...)');
      const cteName = nameMatch[1];
      let idx = nameMatch[0].length;
      let depth = 1;
      let inSingle = false;
      while (idx < sql.length && depth > 0) {
        const ch = sql[idx];
        if (ch === "'" && sql[idx - 1] !== '\\') inSingle = !inSingle;
        else if (!inSingle) {
          if (ch === '(') depth++;
          else if (ch === ')') depth--;
        }
        idx++;
      }
      if (depth !== 0) throw new Error(`CTE ${cteName} 括号未闭合`);
      const cteBody = sql.slice(nameMatch[0].length, idx - 1).trim();
      const cteRes = executeSelectStatement(cteBody, tables, outerRow);
      tables[cteName] = cteRes.objects;
      sql = sql.slice(idx).trim();
      if (sql.startsWith(',')) {
        sql = sql.slice(1).trim();
        continue;
      }
      break;
    }
  }

  if (!/^SELECT\b/i.test(sql)) {
    throw new Error('仅支持只读 SELECT / WITH ... SELECT 查询语句');
  }

  // 禁止破坏性写操作
  if (/\b(DROP|DELETE|TRUNCATE|ALTER|UPDATE|INSERT|EXEC|EXECUTE)\b/i.test(sql)) {
    throw new Error('E17 为只读多表高级查询实验，沙盒禁止执行写操作或 DDL 语句');
  }

  const fromPos = findTopLevelKeywordIndex(sql, '\\bFROM\\b');
  if (!fromPos) throw new Error('SELECT 语句缺少 FROM 子句');

  const selectPart = sql.slice(6, fromPos.index).trim();
  const restAfterFrom = sql.slice(fromPos.index + fromPos.length).trim();

  const wherePos = findTopLevelKeywordIndex(restAfterFrom, '\\bWHERE\\b');
  const groupPos = findTopLevelKeywordIndex(restAfterFrom, '\\bGROUP\\s+BY\\b');
  const orderPos = findTopLevelKeywordIndex(restAfterFrom, '\\bORDER\\s+BY\\b');

  const clauseBounds = [
    wherePos ? { name: 'WHERE', ...wherePos } : null,
    groupPos ? { name: 'GROUP', ...groupPos } : null,
    orderPos ? { name: 'ORDER', ...orderPos } : null,
  ].filter(Boolean).sort((a, b) => a.index - b.index);

  const fromClause = clauseBounds.length > 0 ? restAfterFrom.slice(0, clauseBounds[0].index).trim() : restAfterFrom;
  let whereClause = '';
  let groupClause = '';
  let orderClause = '';

  for (let i = 0; i < clauseBounds.length; i++) {
    const cur = clauseBounds[i];
    const nextIdx = i + 1 < clauseBounds.length ? clauseBounds[i + 1].index : restAfterFrom.length;
    const body = restAfterFrom.slice(cur.index + cur.length, nextIdx).trim();
    if (cur.name === 'WHERE') whereClause = body;
    else if (cur.name === 'GROUP') groupClause = body;
    else if (cur.name === 'ORDER') orderClause = body;
  }

  // 解析 FROM 与 JOIN 链
  const joinRe = /\b(INNER\s+JOIN|LEFT\s+(?:OUTER\s+)?JOIN|RIGHT\s+(?:OUTER\s+)?JOIN|JOIN)\b/ig;
  const joinMatches = [];
  let jm;
  while ((jm = joinRe.exec(fromClause)) !== null) {
    joinMatches.push({ index: jm.index, type: jm[1].toUpperCase(), length: jm[0].length });
  }

  const baseTableStr = joinMatches.length > 0 ? fromClause.slice(0, joinMatches[0].index).trim() : fromClause.trim();
  const baseRef = parseTableRef(baseTableStr);
  const baseData = lookupTableRows(baseRef.tableName, tables);

  let workingRows = baseData.map((rec) => ({
    __tables: { [baseRef.alias]: rec },
    __flat: { ...rec },
  }));

  const joinTypesUsed = [];
  for (let i = 0; i < joinMatches.length; i++) {
    const curJ = joinMatches[i];
    const nextIdx = i + 1 < joinMatches.length ? joinMatches[i + 1].index : fromClause.length;
    const joinSegment = fromClause.slice(curJ.index + curJ.length, nextIdx).trim();
    const onPos = findTopLevelKeywordIndex(joinSegment, '\\bON\\b');
    if (!onPos) throw new Error(`JOIN 子句缺少 ON 条件: ${joinSegment}`);
    const rightTableStr = joinSegment.slice(0, onPos.index).trim();
    const onCondition = joinSegment.slice(onPos.index + onPos.length).trim();
    const rightRef = parseTableRef(rightTableStr);
    const rightData = lookupTableRows(rightRef.tableName, tables);

    const isLeft = curJ.type.startsWith('LEFT');
    const isRight = curJ.type.startsWith('RIGHT');
    joinTypesUsed.push({
      type: isLeft ? 'LEFT' : isRight ? 'RIGHT' : 'INNER',
      table: rightRef.tableName,
      alias: rightRef.alias,
      onCondition,
    });

    const nextRows = [];
    if (isRight) {
      for (const rRec of rightData) {
        let matched = false;
        for (const lRow of workingRows) {
          const candidate = {
            __tables: { ...lRow.__tables, [rightRef.alias]: rRec },
            __flat: { ...lRow.__flat, ...rRec },
          };
          if (evalPredicate(onCondition, candidate, tables, outerRow)) {
            nextRows.push(candidate);
            matched = true;
          }
        }
        if (!matched) {
          nextRows.push({
            __tables: { [rightRef.alias]: rRec },
            __flat: { ...rRec },
          });
        }
      }
    } else {
      for (const lRow of workingRows) {
        let matched = false;
        for (const rRec of rightData) {
          const candidate = {
            __tables: { ...lRow.__tables, [rightRef.alias]: rRec },
            __flat: { ...lRow.__flat, ...rRec },
          };
          if (evalPredicate(onCondition, candidate, tables, outerRow)) {
            nextRows.push(candidate);
            matched = true;
          }
        }
        if (!matched && isLeft) {
          nextRows.push({
            __tables: { ...lRow.__tables, [rightRef.alias]: null },
            __flat: { ...lRow.__flat },
          });
        }
      }
    }
    workingRows = nextRows;
  }

  // WHERE 过滤（严格在 FROM / JOIN 之后执行！）
  if (whereClause) {
    workingRows = workingRows.filter((r) => evalPredicate(whereClause, r, tables, outerRow));
  }

  // 解析 SELECT 列
  const selectItems = splitTopLevel(selectPart, ',').map((item, idx) => {
    const asMatch = item.match(/^([\s\S]+?)\s+AS\s+([^\s]+)$/i);
    if (asMatch) {
      return { expr: asMatch[1].trim(), alias: asMatch[2].trim().replace(/^\[|\]$/g, '') };
    }
    const cleanAlias = item.includes('.') ? item.split('.').pop().replace(/^\[|\]$/g, '') : `col_${idx + 1}`;
    return { expr: item.trim(), alias: /^[a-zA-Z0-9_]+$/.test(cleanAlias) ? cleanAlias : item.trim() };
  });

  const isGrouped = Boolean(groupClause) || selectItems.some((s) => hasAggregateCall(s.expr));
  let outputObjects = [];

  if (isGrouped) {
    const groupExprs = groupClause ? splitTopLevel(groupClause, ',') : [];
    const groups = new Map();
    for (const r of workingRows) {
      const keyParts = groupExprs.map((ge) => {
        const v = evalScalarExpr(ge, r, outerRow);
        return v === null || v === undefined ? '__NULL__' : String(v);
      });
      const gk = keyParts.join('||');
      if (!groups.has(gk)) groups.set(gk, []);
      groups.get(gk).push(r);
    }

    // 无 GROUP BY 但有聚合函数且结果为空时，SQL 仍返回 1 行聚合值（COUNT=0, AVG/SUM=NULL）
    if (groups.size === 0 && !groupClause) {
      const obj = {};
      for (const item of selectItems) {
        obj[item.alias] = evalAggregateExpr(item.expr, [], outerRow);
      }
      outputObjects.push(obj);
    } else {
      for (const grpRows of groups.values()) {
        const obj = {};
        for (const item of selectItems) {
          obj[item.alias] = evalAggregateExpr(item.expr, grpRows, outerRow);
        }
        outputObjects.push(obj);
      }
    }
  } else {
    for (const r of workingRows) {
      const obj = {};
      for (const item of selectItems) {
        obj[item.alias] = evalScalarExpr(item.expr, r, outerRow);
      }
      outputObjects.push(obj);
    }
  }

  // ORDER BY
  if (orderClause) {
    const orderSpecs = splitTopLevel(orderClause, ',').map((part) => {
      const m = part.trim().match(/^([\s\S]+?)(?:\s+(ASC|DESC))?$/i);
      const colRaw = (m ? m[1] : part).trim();
      const colName = colRaw.includes('.') ? colRaw.split('.').pop().trim() : colRaw;
      return { col: colName.toLowerCase(), dir: (m && m[2] ? m[2].toUpperCase() : 'ASC') };
    });

    outputObjects.sort((a, b) => {
      for (const sp of orderSpecs) {
        const ka = Object.keys(a).find((k) => k.toLowerCase() === sp.col);
        const kb = Object.keys(b).find((k) => k.toLowerCase() === sp.col);
        const va = ka ? a[ka] : null;
        const vb = kb ? b[kb] : null;
        if (va === vb) continue;
        if (va === null || va === undefined) return sp.dir === 'ASC' ? -1 : 1;
        if (vb === null || vb === undefined) return sp.dir === 'ASC' ? 1 : -1;
        const cmp = typeof va === 'number' && typeof vb === 'number'
          ? va - vb
          : String(va).localeCompare(String(vb), 'zh-CN');
        if (cmp !== 0) return sp.dir === 'ASC' ? cmp : -cmp;
      }
      return 0;
    });
  }

  const columns = selectItems.map((s) => s.alias);
  const rows = outputObjects.map((obj) => columns.map((c) => (obj[c] === undefined ? null : obj[c])));

  return {
    columns,
    rows,
    objects: outputObjects,
    meta: {
      joinTypesUsed,
      whereClause,
      hasCte: /^WITH\b/i.test(stripSqlComments(rawSql)),
      hasNotExists: /\bNOT\s+EXISTS\b/i.test(rawSql),
    },
  };
}

/** 根据真实数据表计算权威基准指标（供教学校验与反例诊断对照，不硬编码数字） */
export function computeGroundTruth(baseTables) {
  const coops = baseTables.Cooperative || [];
  const prodMap = new Map((baseTables.Product || []).map((p) => [p.ProductID, p.CoopID]));
  const ordMap = new Map((baseTables.Orders || []).map((o) => [o.OrderID, o]));

  const paidByCoop = new Map(coops.map((c) => [c.CoopID, 0]));
  const cancelledByCoop = new Map(coops.map((c) => [c.CoopID, 0]));

  for (const oi of baseTables.OrderItem || []) {
    const o = ordMap.get(oi.OrderID);
    const coopId = prodMap.get(oi.ProductID);
    if (!o || !coopId) continue;
    const lineTotal = Number(oi.Quantity) * Number(oi.UnitPrice);
    if (String(o.OrderTime || '').startsWith('2026-10')) {
      if (o.Status === '已支付') {
        paidByCoop.set(coopId, Number(((paidByCoop.get(coopId) || 0) + lineTotal).toFixed(2)));
      } else if (o.Status === '已取消') {
        cancelledByCoop.set(coopId, Number(((cancelledByCoop.get(coopId) || 0) + lineTotal).toFixed(2)));
      }
    }
  }

  const totalPaid = Number([...paidByCoop.values()].reduce((s, v) => s + v, 0).toFixed(2));
  const soldEntries = [...paidByCoop.entries()].filter(([, v]) => v > 0);
  const zeroCoops = [...paidByCoop.entries()].filter(([, v]) => v === 0).map(([k]) => k);
  const soldDenominator = soldEntries.length;
  const allDenominator = coops.length;
  const soldAvg = soldDenominator > 0 ? Number((totalPaid / soldDenominator).toFixed(2)) : null;
  const allAvg = allDenominator > 0 ? Number((totalPaid / allDenominator).toFixed(2)) : null;

  return {
    coopCount: allDenominator,
    paidByCoop: Object.fromEntries(paidByCoop),
    cancelledByCoop: Object.fromEntries(cancelledByCoop),
    totalPaid,
    soldDenominator,
    soldAvg,
    allDenominator,
    allAvg,
    zeroCoops,
  };
}

function analyzeQueryResult(execRes, groundTruth, sql) {
  const { columns, objects, meta } = execRes;
  const coopCol = columns.find((c) => /^(coopid|id)$/i.test(c));
  const amtCol = columns.find((c) => /(amount|total|sales|paid)/i.test(c));

  const returnedCount = objects.length;
  const returnedCoopIds = coopCol ? objects.map((o) => String(o[coopCol])) : [];
  const uniqueCoopIds = new Set(returnedCoopIds);

  // 计算本次查询自身的分母与均值（严格遵守 SQL 语义：0 行时分母=0、均值为 null，严禁替 1！）
  let resultSum = 0;
  let nonNullCount = 0;
  let nullAmountCount = 0;
  if (amtCol) {
    for (const o of objects) {
      const v = o[amtCol];
      if (v === null || v === undefined) {
        nullAmountCount++;
      } else if (Number.isFinite(Number(v))) {
        resultSum += Number(v);
        nonNullCount++;
      }
    }
  }
  const sqlAvg = nonNullCount > 0 ? Number((resultSum / nonNullCount).toFixed(2)) : null;
  const rowDenominator = returnedCount;
  const missingCoops = Object.keys(groundTruth.paidByCoop).filter((id) => !uniqueCoopIds.has(id));

  // 判断是否命中 NOT EXISTS 零成交名单查询
  if (meta.hasNotExists && coopCol && !amtCol) {
    const exactZeroMatch =
      returnedCoopIds.length === groundTruth.zeroCoops.length &&
      groundTruth.zeroCoops.every((z) => uniqueCoopIds.has(z));
    return {
      queryKind: 'zero_sales_list',
      isFullReportPass: false,
      isZeroListPass: exactZeroMatch,
      metrics: {
        returnedRowCount: returnedCount,
        denominator: rowDenominator,
        average: null,
        averageDisplay: '零成交回访名单查询',
        missingCoops: [],
        zeroCoopsReturned: returnedCoopIds,
      },
      errors: exactZeroMatch
        ? []
        : [{
            code: 'E17_ERR_ZERO_LIST_MISMATCH',
            message: `零成交回访名单与真实数据不符：返回 ${returnedCoopIds.join(', ') || '(空)'}，预期 ${groundTruth.zeroCoops.join(', ') || '(空)'}。`,
            hint: '请检查 NOT EXISTS 子查询内是否加上 o.Status = N\'已支付\' 及 2026-10 时间条件（若漏掉状态条件会把仅有取消单的合作社误判为已成交）。',
          }],
    };
  }

  // 反例与正确性诊断
  const errors = [];
  const hasLeftJoin = meta.joinTypesUsed.some((j) => j.type === 'LEFT');
  const hasWhereStatus = /status/i.test(meta.whereClause || '');

  // 1. 重复关联导致金额翻倍检测
  if (coopCol && amtCol) {
    const inflated = objects.filter((o) => {
      const cid = String(o[coopCol]);
      const expected = groundTruth.paidByCoop[cid];
      const actual = o[amtCol];
      return expected !== undefined && actual !== null && Number(actual) > expected && expected > 0;
    });
    if (inflated.length > 0) {
      errors.push({
        code: 'E17_ERR_DUPLICATE_FANOUT',
        message: `检测到多表一对多重复关联导致金额虚高（如 ${inflated[0][coopCol]} 算得 ${inflated[0][amtCol]} 元，实际有效成交 ${groundTruth.paidByCoop[inflated[0][coopCol]]} 元）。`,
        hint: '请先在 CTE/派生表中按合作社或订单粒度聚合已支付明细，再与合作社表 LEFT JOIN，切勿直接串联多条结算日志表做 SUM。',
      });
    }

    // 2. 取消单被误计入有效成交（链式 LEFT JOIN 直接 SUM OrderItem）
    const cancelledMistake = objects.filter((o) => {
      const cid = String(o[coopCol]);
      const expected = groundTruth.paidByCoop[cid];
      const cancelled = groundTruth.cancelledByCoop[cid] || 0;
      const actual = o[amtCol];
      return expected === 0 && cancelled > 0 && actual !== null && Number(actual) === cancelled;
    });
    if (cancelledMistake.length > 0) {
      errors.push({
        code: 'E17_ERR_CANCELLED_INCLUDED',
        message: `检测到取消单金额被误计入有效成交（${cancelledMistake[0][coopCol]} 算得 ${cancelledMistake[0][amtCol]} 元，实为已取消单）。`,
        hint: '多表链式 LEFT JOIN 仅把状态条件放在最后一个 ON 时，OrderItem 已完成关联，SUM(oi.*) 会把取消单也累加。请先用 CTE 内连接筛出已支付明细后再 LEFT JOIN。',
      });
    }
  }

  // 3. LEFT JOIN + WHERE 退化陷阱
  if (missingCoops.length > 0 && hasLeftJoin && hasWhereStatus && !meta.hasCte) {
    errors.push({
      code: 'E17_ERR_WHERE_TRAP',
      message: `LEFT JOIN + WHERE 过滤陷阱：虽然使用了 LEFT JOIN，但 WHERE 子句过滤了右表状态，导致外连接退化为内连接，遗漏 ${missingCoops.join('、')}（仅返回 ${returnedCount} 行）。`,
      hint: 'SQL 先执行 FROM/LEFT JOIN，再执行 WHERE。请将已支付订单筛选放进 CTE/派生表或 ON 条件，保留全部签约合作社。',
    });
  } else if (missingCoops.length > 0) {
    // 4. INNER JOIN 漏掉零成交社（含 0 行边界）
    const zeroRowMsg = returnedCount === 0
      ? '当前数据集无任何已支付成交，INNER JOIN 返回 0 行（分母=0，严禁替 1，均值无法计算）。'
      : `当前查询仅返回 ${returnedCount} 行（分母=${rowDenominator}，均值=${sqlAvg} 元），遗漏零成交签约社：${missingCoops.join('、')}。`;
    errors.push({
      code: 'E17_ERR_MISSING_ZERO_COOP',
      message: zeroRowMsg,
      hint: 'INNER JOIN 只保留已成交合作社（运营活跃社口径）。县助农办全量月报需以 Cooperative 为左表用 CTE + LEFT JOIN + COALESCE 补零。',
    });
  }

  // 5. 找到全部行但未用 COALESCE 补零（NULL 均值陷阱）
  if (missingCoops.length === 0 && nullAmountCount > 0) {
    errors.push({
      code: 'E17_ERR_NULL_NOT_COALESCED',
      message: `已找回全部 ${returnedCount} 家合作社，但有 ${nullAmountCount} 家金额为 NULL；SQL 的 AVG() 会忽略 NULL，导致分母仍为 ${nonNullCount}、均值虚高为 ${sqlAvg ?? 'NULL'} 元！`,
      hint: '请对聚合结果使用 COALESCE(m.PaidAmount, 0) 或 ISNULL(m.PaidAmount, 0) 显式补零后再参与均值核算。',
    });
  }

  // 6. 检查数值完全闭合
  let exactValuesMatch = false;
  if (errors.length === 0 && coopCol && amtCol && returnedCount === groundTruth.coopCount && uniqueCoopIds.size === groundTruth.coopCount) {
    exactValuesMatch = objects.every((o) => {
      const cid = String(o[coopCol]);
      const actual = o[amtCol];
      return actual !== null && Number(actual) === groundTruth.paidByCoop[cid];
    });
    if (!exactValuesMatch) {
      errors.push({
        code: 'E17_ERR_AMOUNT_MISMATCH',
        message: '返回行数齐全，但逐社有效成交金额与 2026-10 已支付明细核对不一致。',
        hint: '请检查 SUM(oi.Quantity * oi.UnitPrice) 表达式、状态条件 N\'已支付\' 及 2026-10 时间范围。',
      });
    }
  }

  const averageDisplay = rowDenominator === 0
    ? '无符合条件记录（0/0，无法计算均值）'
    : (sqlAvg === null ? 'NULL（含空值无法计算）' : `${sqlAvg.toFixed(2)} 元（分母=${nonNullCount}）`);

  return {
    queryKind: 'coop_monthly_report',
    isFullReportPass: errors.length === 0 && exactValuesMatch,
    isZeroListPass: false,
    metrics: {
      returnedRowCount: returnedCount,
      denominator: rowDenominator,
      nonNullDenominator: nonNullCount,
      average: sqlAvg,
      averageDisplay,
      totalAmount: Number(resultSum.toFixed(2)),
      missingCoops,
      nullAmountCount,
      groundTruthSoldAvg: groundTruth.soldAvg,
      groundTruthAllAvg: groundTruth.allAvg,
      groundTruthZeroCoops: groundTruth.zeroCoops,
    },
    errors,
  };
}

/**
 * 统一工厂导出（AG14 LESSON_CONTRACT_V1 §3 必填）
 */
export function createLessonLabLogic(context = {}) {
  let destroyed = false;

  function assertAlive() {
    if (destroyed) throw new Error('[E17 lab-logic] instance already destroyed');
  }

  function getInitialState() {
    assertAlive();
    const ds = DATASETS.standard;
    return {
      datasetId: ds.id,
      customTables: null,
      lastSql: SQL_PRESETS.left_join_where_trap,
      lastResult: null,
      predictionChoice: null,
      observedErrorCodes: [],
      verifiedDatasets: [],
      zeroListVerified: false,
      businessExplanationSubmitted: false,
      handoffSubmitted: false,
    };
  }

  function resolveTables(state, overrideDatasetId) {
    const dsId = overrideDatasetId || state.datasetId || 'standard';
    const ds = DATASETS[dsId] || DATASETS.standard;
    const base = state.customTables && !overrideDatasetId ? state.customTables : ds.tables;
    return { dsId, ds, baseTables: deepClone(base) };
  }

  function compute(action, input = {}, state = getInitialState()) {
    assertAlive();
    const curState = { ...getInitialState(), ...(state || {}) };

    if (action === 'execute' || action === 'plugin_compute' || action === 'evaluate_plugin_result') {
      return evaluatePluginResult(input?.toolId || 'db.ssms', input?.action || action, input, curState);
    }

    if (action === 'submit_prediction') {
      const choiceId = String(input.choiceId || '').trim();
      if (!choiceId) {
        return {
          ok: false,
          executionCategory: EXECUTION_CATEGORY,
          executionLabel: EXECUTION_LABEL,
          nextState: curState,
          outputs: {},
          errors: [{ code: 'E17_ERR_EMPTY_PREDICTION', message: '请先选择你的预测结论再执行查询。', hint: '先预测再验证是本课第一步。' }],
          evidencePatch: {},
          businessMessage: '请先完成预测判断。',
          chatTriggerEvent: null,
        };
      }
      const nextState = { ...curState, predictionChoice: choiceId };
      return {
        ok: true,
        executionCategory: EXECUTION_CATEGORY,
        executionLabel: EXECUTION_LABEL,
        nextState,
        outputs: { predictionChoice: choiceId },
        errors: [],
        evidencePatch: {
          e17_prediction_done: { choiceId, timestamp: new Date().toISOString() },
        },
        businessMessage: `已锁定预测结论（${choiceId}），现在进入 SSMS 沙盒执行 SQL 验证你的判断。`,
        chatTriggerEvent: 'e17:prediction-submitted',
      };
    }

    if (action === 'switch_dataset') {
      const targetId = String(input.datasetId || 'standard');
      if (!DATASETS[targetId]) {
        return {
          ok: false,
          executionCategory: EXECUTION_CATEGORY,
          executionLabel: EXECUTION_LABEL,
          nextState: curState,
          outputs: {},
          errors: [{ code: 'E17_ERR_UNKNOWN_DATASET', message: `未知数据集: ${targetId}`, hint: '可选: standard, cross_missing_tie_dup, cross_alt, zero_all' }],
          evidencePatch: {},
          businessMessage: '数据集切换失败。',
          chatTriggerEvent: null,
        };
      }
      const switchedState = { ...curState, datasetId: targetId, customTables: null };
      const sqlToRun = input.sql || curState.lastSql || SQL_PRESETS.correct_cte_coalesce;
      return compute('run_sql', { sql: sqlToRun, datasetId: targetId }, switchedState);
    }

    if (action === 'mutate_orders') {
      const { dsId, baseTables } = resolveTables(curState, input.datasetId);
      if (Array.isArray(input.orders)) {
        baseTables.Orders = deepClone(input.orders);
      }
      if (Array.isArray(input.orderItems)) {
        baseTables.OrderItem = deepClone(input.orderItems);
      }
      if (input.updateOrderStatus && input.updateOrderStatus.orderId) {
        const ord = baseTables.Orders.find((o) => o.OrderID === input.updateOrderStatus.orderId);
        if (ord) ord.Status = input.updateOrderStatus.status;
      }
      const mutatedState = { ...curState, datasetId: dsId, customTables: baseTables };
      const sqlToRun = input.sql || curState.lastSql || SQL_PRESETS.correct_cte_coalesce;
      return compute('run_sql', { sql: sqlToRun }, mutatedState);
    }

    if (action === 'run_sql') {
      const sql = String(input.sql || '').trim();
      if (!sql) {
        return {
          ok: false,
          executionCategory: EXECUTION_CATEGORY,
          executionLabel: EXECUTION_LABEL,
          nextState: curState,
          outputs: {},
          errors: [{ code: 'E17_ERR_EMPTY_SQL', message: 'SQL 语句不能为空。', hint: '请输入 SELECT 或 WITH ... SELECT 查询语句。' }],
          evidencePatch: {},
          businessMessage: '请输入要执行的 SQL 语句。',
          chatTriggerEvent: null,
        };
      }

      const { dsId, ds, baseTables } = resolveTables(curState, input.datasetId);
      const derivedTables = buildDerivedTables(baseTables);
      const groundTruth = computeGroundTruth(baseTables);

      let execRes;
      try {
        execRes = executeSelectStatement(sql, derivedTables);
      } catch (err) {
        return {
          ok: false,
          executionCategory: EXECUTION_CATEGORY,
          executionLabel: EXECUTION_LABEL,
          nextState: { ...curState, datasetId: dsId, lastSql: sql },
          outputs: { datasetId: dsId, datasetLabel: ds.label },
          errors: [{ code: 'E17_ERR_SQL_SYNTAX', message: err.message, hint: '请检查 SQL 语法、表名与括号配对。' }],
          evidencePatch: {},
          businessMessage: `SQL 执行报错：${err.message}`,
          chatTriggerEvent: null,
        };
      }

      const analysis = analyzeQueryResult(execRes, groundTruth, sql);
      const observedErrorCodes = new Set(curState.observedErrorCodes || []);
      for (const e of analysis.errors) observedErrorCodes.add(e.code);

      const verifiedDatasets = new Set(curState.verifiedDatasets || []);
      if (analysis.isFullReportPass) verifiedDatasets.add(dsId);

      const zeroListVerified = Boolean(curState.zeroListVerified || analysis.isZeroListPass);

      const evidencePatch = {};
      if (analysis.isFullReportPass) {
        evidencePatch.e17_core_sql_done = {
          datasetId: dsId,
          rowCount: analysis.metrics.returnedRowCount,
          allAvg: analysis.metrics.average,
          verifiedDatasets: [...verifiedDatasets],
        };
      }
      if (analysis.errors.length > 0) {
        evidencePatch.e17_error_reproduced = {
          errorCodes: [...observedErrorCodes],
          datasetId: dsId,
        };
      }
      if (observedErrorCodes.size > 0 && analysis.isFullReportPass && verifiedDatasets.has('cross_missing_tie_dup')) {
        evidencePatch.e17_error_and_fix_done = {
          reproducedCodes: [...observedErrorCodes],
          verifiedDatasets: [...verifiedDatasets],
        };
      } else if (observedErrorCodes.size > 0 && analysis.isFullReportPass) {
        evidencePatch.e17_error_and_fix_done = {
          reproducedCodes: [...observedErrorCodes],
          verifiedDatasets: [...verifiedDatasets],
        };
      }

      const ok = analysis.isFullReportPass || analysis.isZeroListPass;
      const businessMessage = ok
        ? (analysis.isZeroListPass
          ? `[沙盒实算] 零成交回访名单核对通过：命中 ${analysis.metrics.zeroCoopsReturned.join('、') || '无'}。`
          : `[沙盒实算] 全量月报核对通过（${ds.label}）：返回 ${analysis.metrics.returnedRowCount} 行，全量社均 ${analysis.metrics.averageDisplay}，已成交口径均值 ${groundTruth.soldAvg === null ? '无成交(0/0)' : `${groundTruth.soldAvg.toFixed(2)} 元`}。`)
        : `[沙盒实算] ${analysis.errors[0]?.message || '查询结果未满足全量口径要求。'}`;

      const nextState = {
        ...curState,
        datasetId: dsId,
        lastSql: sql,
        lastResult: {
          columns: execRes.columns,
          rows: execRes.rows,
          objects: execRes.objects,
          metrics: analysis.metrics,
        },
        observedErrorCodes: [...observedErrorCodes],
        verifiedDatasets: [...verifiedDatasets],
        zeroListVerified,
      };

      return {
        ok,
        executionCategory: EXECUTION_CATEGORY,
        executionLabel: EXECUTION_LABEL,
        nextState,
        outputs: {
          datasetId: dsId,
          datasetLabel: ds.label,
          columns: execRes.columns,
          rows: execRes.rows,
          objects: execRes.objects,
          rowCount: execRes.rows.length,
          metrics: analysis.metrics,
          groundTruth,
          queryKind: analysis.queryKind,
        },
        errors: analysis.errors,
        evidencePatch,
        businessMessage,
        chatTriggerEvent: ok ? 'e17:sql-verified' : (analysis.errors[0]?.code === 'E17_ERR_WHERE_TRAP' ? 'e17:where-trap-hit' : null),
      };
    }

    if (action === 'submit_business_explanation') {
      const text = String(input.explanation || '').trim();
      const has150 = /150/.test(text);
      const has100 = /100/.test(text);
      const hasCoopC = /(COOP_C|山南|零成交)/i.test(text);
      const hasDenom = /(分母|两家|2家|三家|3家|全部签约|已成交)/.test(text);
      const errors = [];
      if (!has150 || !has100) {
        errors.push({ code: 'E17_ERR_EXPLAIN_MISSING_METRICS', message: '业务说明需同时写清 150 元与 100 元两个口径数字。', hint: '请对照运营口径（150元）与县助农办口径（100元）说明差异。' });
      }
      if (!hasCoopC) {
        errors.push({ code: 'E17_ERR_EXPLAIN_MISSING_COOPC', message: '业务说明未提及山南合作社（COOP_C）零成交回访对象。', hint: '光报平均数看不出有几家未成交，必须单列山南合作社回访名单。' });
      }
      if (!hasDenom) {
        errors.push({ code: 'E17_ERR_EXPLAIN_MISSING_DENOM', message: '请写明两种口径对应的统计分母与适用对象。', hint: '说明分母=2（已成交社）与分母=3（全部签约社）。' });
      }
      if (errors.length > 0) {
        return {
          ok: false,
          executionCategory: EXECUTION_CATEGORY,
          executionLabel: EXECUTION_LABEL,
          nextState: curState,
          outputs: {},
          errors,
          evidencePatch: {},
          businessMessage: errors[0].message,
          chatTriggerEvent: null,
        };
      }
      const nextState = { ...curState, businessExplanationSubmitted: true };
      return {
        ok: true,
        executionCategory: EXECUTION_CATEGORY,
        executionLabel: EXECUTION_LABEL,
        nextState,
        outputs: { accepted: true, summary: text },
        errors: [],
        evidencePatch: {
          e17_business_impact_done: { explanation: text, accepted: true },
        },
        businessMessage: '许岚已确认双口径月报业务说明：150 元与 100 元分母清晰，山南合作社已单列回访名单。',
        chatTriggerEvent: 'e17:xu-approved-explanation',
      };
    }

    if (action === 'submit_handoff') {
      const missing = [];
      if (!curState.predictionChoice) missing.push('预测记录');
      if (!(curState.verifiedDatasets || []).includes('standard')) missing.push('标准主集全量月报核验');
      if ((curState.observedErrorCodes || []).length === 0) missing.push('反例错误复现记录');
      if (!curState.businessExplanationSubmitted) missing.push('双口径业务影响说明');
      if (missing.length > 0 && !input.forceSimulatedCheck) {
        return {
          ok: false,
          executionCategory: EXECUTION_CATEGORY,
          executionLabel: EXECUTION_LABEL,
          nextState: curState,
          outputs: { missing },
          errors: [{ code: 'E17_ERR_HANDOFF_INCOMPLETE', message: `尚有前置核验未完成：${missing.join('、')}`, hint: '请补齐上述证据后再提交正式月报交接。' }],
          evidencePatch: {},
          businessMessage: `月报交接被拦回：缺少 ${missing.join('、')}。`,
          chatTriggerEvent: null,
        };
      }
      const nextState = { ...curState, handoffSubmitted: true };
      return {
        ok: true,
        executionCategory: EXECUTION_CATEGORY,
        executionLabel: EXECUTION_LABEL,
        nextState,
        outputs: {
          handoffId: 'HO-E17-202610',
          verificationLabel: EXECUTION_LABEL,
          realSqlStatus: '适用真实 SQL，隔离实库待验证',
        },
        errors: [],
        evidencePatch: {
          e17_handoff_done: {
            handoffId: 'HO-E17-202610',
            verifiedDatasets: curState.verifiedDatasets,
            verificationLabel: EXECUTION_LABEL,
          },
        },
        businessMessage: '更正后的 2026-10 双口径月报与山南合作社零成交回访名单已正式交接，老周已同步通知山南社准备助农直播！',
        chatTriggerEvent: 'e17:handoff-completed',
      };
    }

    return {
      ok: false,
      executionCategory: EXECUTION_CATEGORY,
      executionLabel: EXECUTION_LABEL,
      nextState: curState,
      outputs: {},
      errors: [{ code: 'E17_ERR_UNKNOWN_ACTION', message: `未知动作: ${action}`, hint: '支持 run_sql / switch_dataset / mutate_orders / submit_prediction / submit_business_explanation / submit_handoff' }],
      evidencePatch: {},
      businessMessage: `未知动作: ${action}`,
      chatTriggerEvent: null,
    };
  }

  function normalizeCoopId(raw) {
    if (raw === null || raw === undefined) return null;
    const s = String(raw).trim();
    if (!s) return null;
    const upper = s.toUpperCase();
    if (upper === 'COOP_A' || upper === 'A' || s.includes('桥头')) return 'COOP_A';
    if (upper === 'COOP_B' || upper === 'B' || s.includes('青溪')) return 'COOP_B';
    if (upper === 'COOP_C' || upper === 'C' || s.includes('山南')) return 'COOP_C';
    if (upper === 'COOP_D' || upper === 'D' || s.includes('沅水')) return 'COOP_D';
    return null;
  }

  function validateBusinessImpact(text) {
    const s = String(text || '').trim();
    const has150 = /150/.test(s);
    const has100 = /100/.test(s);
    const hasCoopC = /(COOP_C|山南|零成交)/i.test(s);
    const hasDenom = /(分母|两家|2家|2\s*社|三家|3家|3\s*社|全部签约|已成交)/.test(s);
    const errors = [];
    if (!has150 || !has100) {
      errors.push({
        code: 'E17_ERR_EXPLAIN_MISSING_METRICS',
        message: '业务说明需同时写清 150 元与 100 元两个口径数字。',
        hint: '请对照运营口径（150元）与县助农办口径（100元）说明差异。',
      });
    }
    if (!hasCoopC) {
      errors.push({
        code: 'E17_ERR_EXPLAIN_MISSING_COOPC',
        message: '业务说明未提及山南合作社（COOP_C）零成交回访对象。',
        hint: '光报平均数看不出有几家未成交，必须单列山南合作社回访名单。',
      });
    }
    if (!hasDenom) {
      errors.push({
        code: 'E17_ERR_EXPLAIN_MISSING_DENOM',
        message: '请写明两种口径对应的统计分母与适用对象。',
        hint: '说明分母=2（已成交社）与分母=3（全部签约社）。',
      });
    }
    return { ok: errors.length === 0, errors };
  }

  /**
   * 对接正式 db.ssms 插件回调的真实业务判定（AG14-R2 R2-02 核心闭环）
   * - 支持任意等价 SQL 写法（CTE / 派生表 / 标量子查询 / 条件聚合 / NOT EXISTS / HAVING 等），绝不只认一条字符串
   * - 严格拦截无关查询（如 SELECT 120+35）、错误 WHERE 退化、漏行、NULL 未补零、误计取消单、重复翻倍
   */
  function evaluatePluginResult(toolId, action, payload = {}, state = getInitialState()) {
    assertAlive();
    const curState = { ...getInitialState(), ...(state || {}) };
    const unwrapped = payload && payload.result && typeof payload.result === 'object' ? payload.result : payload;
    const rawSql = String(unwrapped?.sql || payload?.sql || curState.lastSql || '').trim();
    const executionCategory = unwrapped?.executionCategory || EXECUTION_CATEGORY;
    const executionLabel = unwrapped?.executionLabel || EXECUTION_LABEL;

    // SQL 执行本身报错（例如缺表 208、语法错误、被保护库拦截）
    if (unwrapped?.ok === false || (Array.isArray(unwrapped?.errors) && unwrapped.errors.length > 0)) {
      const errs = Array.isArray(unwrapped?.errors) && unwrapped.errors.length
        ? unwrapped.errors
        : [{ code: 'E17_ERR_PLUGIN_SQL_FAILED', message: unwrapped?.message || 'SQL 执行失败' }];
      return {
        ok: false,
        executionCategory,
        executionLabel,
        nextState: { ...curState, lastSql: rawSql },
        outputs: { sql: rawSql, results: unwrapped?.results || [] },
        errors: errs,
        evidencePatch: {},
        businessMessage: `[${executionLabel}] SQL 执行失败：${errs[0]?.message || '请检查语法与表结构'}`,
        chatTriggerEvent: null,
      };
    }

    const resultSets = Array.isArray(unwrapped?.results) ? unwrapped.results : [];
    const lastSet = resultSets.length > 0 ? resultSets[resultSets.length - 1] : null;
    const columns = Array.isArray(lastSet?.columns) ? lastSet.columns : [];
    const rows = Array.isArray(lastSet?.rows) ? lastSet.rows : [];

    // 无结果集（如建表/切换库/纯 DML），不判通过也不记错例
    if (!lastSet || columns.length === 0) {
      return {
        ok: true,
        executionCategory,
        executionLabel,
        nextState: { ...curState, lastSql: rawSql },
        outputs: { sql: rawSql, rowCount: 0, queryKind: 'non_select' },
        errors: [],
        evidencePatch: {},
        businessMessage: `[${executionLabel}] 命令已执行完成（未返回月报查询结果集）。`,
        chatTriggerEvent: null,
      };
    }

    // 定位合作社标识列（按列名或单元格值自动识别，支持任意等价列别名）
    let coopColIdx = columns.findIndex((c) => /^(coopid|coop_id|id|coopname|coop_name|合作社|社号)$/i.test(String(c).trim()));
    if (coopColIdx < 0 && rows.length > 0) {
      coopColIdx = columns.findIndex((_, ci) => rows.some((r) => normalizeCoopId(r[ci]) !== null));
    }

    // 定位金额列（优先按语义列名，其次找数值列且非合作社列）
    let amtColIdx = columns.findIndex((c, ci) => ci !== coopColIdx && /(amount|total|sales|paid|sum|金额|成交)/i.test(String(c).trim()));
    if (amtColIdx < 0 && rows.length > 0) {
      amtColIdx = columns.findIndex((_, ci) => {
        if (ci === coopColIdx) return false;
        const vals = rows.map((r) => r[ci]).filter((v) => v !== null && v !== undefined && v !== '');
        return vals.length > 0 && vals.every((v) => Number.isFinite(Number(v)));
      });
    }

    // 1. 严拦截无关查询（如 SELECT 120+35、SELECT 1、SELECT DB_NAME() 等）
    const normalizedCoops = coopColIdx >= 0 ? rows.map((r) => normalizeCoopId(r[coopColIdx])).filter(Boolean) : [];
    const looksLikeCoopQuery = coopColIdx >= 0 && (normalizedCoops.length > 0 || (rows.length === 0 && /cooperative|coop/i.test(rawSql)));
    if (!looksLikeCoopQuery) {
      return {
        ok: false,
        executionCategory,
        executionLabel,
        nextState: { ...curState, lastSql: rawSql },
        outputs: { sql: rawSql, columns, rows, rowCount: rows.length, queryKind: 'irrelevant' },
        errors: [{
          code: 'E17_ERR_IRRELEVANT_QUERY',
          message: '该查询结果不包含签约合作社月报字段，不能作为三社月报或零成交核验依据。',
          hint: '请针对 Cooperative / Product / Orders / OrderItem 编写三社月报统计或零成交回访名单查询。',
        }],
        evidencePatch: {},
        businessMessage: `[${executionLabel}] 已拦截无关查询：结果未包含签约合作社月报数据，不计入本课核验证据。`,
        chatTriggerEvent: null,
      };
    }

    // 确定当前基准数据集（优先使用指定/当前数据集，同时支持在 sql.js 沙盒内直接跑交叉集）
    const activeDsId = unwrapped?.datasetId || payload?.datasetId || curState.datasetId || 'standard';
    const activeDs = DATASETS[activeDsId] || DATASETS.standard;
    let groundTruth = computeGroundTruth(activeDs.tables);
    let matchedDsId = activeDsId;

    // 2. 无金额列：检查是否为零成交回访名单查询（支持 NOT EXISTS / LEFT JOIN HAVING / NOT IN 等任意等价写法）
    if (amtColIdx < 0) {
      const uniqueIds = [...new Set(normalizedCoops)];
      const isFullTableDump = uniqueIds.length === groundTruth.coopCount && groundTruth.zeroCoops.length < groundTruth.coopCount;
      const matchesZeroList =
        !isFullTableDump &&
        uniqueIds.length === groundTruth.zeroCoops.length &&
        groundTruth.zeroCoops.every((z) => uniqueIds.includes(z));

      if (matchesZeroList) {
        const nextState = {
          ...curState,
          lastSql: rawSql,
          zeroListVerified: true,
          lastResult: { columns, rows, zeroCoopsReturned: uniqueIds },
        };
        const evidencePatch = {};
        if ((curState.verifiedDatasets || []).length > 0) {
          evidencePatch.e17_core_sql_done = {
            ...(curState.lastCoreEvidence || {}),
            datasetId: matchedDsId,
            zeroSalesCoops: uniqueIds,
            zeroListVerified: true,
          };
        }
        return {
          ok: true,
          executionCategory,
          executionLabel,
          nextState,
          outputs: { sql: rawSql, columns, rows, rowCount: rows.length, queryKind: 'zero_sales_list', zeroCoopsReturned: uniqueIds },
          errors: [],
          evidencePatch,
          businessMessage: `[${executionLabel}] 零成交回访名单核对通过：唯一命中 ${uniqueIds.join('、') || '无'}。`,
          chatTriggerEvent: 'e17:sql-verified',
        };
      }

      return {
        ok: false,
        executionCategory,
        executionLabel,
        nextState: { ...curState, lastSql: rawSql },
        outputs: { sql: rawSql, columns, rows, rowCount: rows.length, queryKind: 'coop_list_incomplete' },
        errors: [{
          code: 'E17_ERR_ZERO_LIST_MISMATCH',
          message: isFullTableDump
            ? '当前查询仅列出了全部合作社名单，未筛选零成交社且未包含成交金额统计列。'
            : `零成交回访名单核对不符：返回 ${uniqueIds.join('、') || '(空)'}，预期 ${groundTruth.zeroCoops.join('、') || '(空)'}。`,
          hint: '若查月报请输出各社 PaidAmount；若查零成交回访名单请筛选本月无已支付订单的合作社（如 NOT EXISTS 已支付单）。',
        }],
        evidencePatch: {},
        businessMessage: `[${executionLabel}] 未通过：仅返回合作社名单，未满足全量月报统计或零成交回访名单要求。`,
        chatTriggerEvent: null,
      };
    }

    // 3. 含合作社列与金额列：构造逐社实算映射并检测是否命中其他预设交叉集（避免跨集误判）
    const byCoop = {};
    let nullCount = 0;
    let nonNullSum = 0;
    let nonNullCount = 0;
    for (const r of rows) {
      const cid = normalizeCoopId(r[coopColIdx]);
      if (!cid) continue;
      const rawVal = r[amtColIdx];
      if (rawVal === null || rawVal === undefined || rawVal === '') {
        byCoop[cid] = null;
        nullCount += 1;
      } else {
        const num = Number(Number(rawVal).toFixed(2));
        byCoop[cid] = num;
        nonNullSum += num;
        nonNullCount += 1;
      }
    }

    // 若用户已在沙盒里切了交叉集数据但未传 datasetId，检查是否精确闭合于某个已知测试集
    for (const [candidateId, candidateDs] of Object.entries(DATASETS)) {
      const gt = computeGroundTruth(candidateDs.tables);
      const gtKeys = Object.keys(gt.paidByCoop);
      if (
        Object.keys(byCoop).length === gtKeys.length &&
        gtKeys.every((k) => byCoop[k] !== null && byCoop[k] !== undefined && Number(byCoop[k]) === gt.paidByCoop[k])
      ) {
        groundTruth = gt;
        matchedDsId = candidateId;
        break;
      }
    }

    const returnedIds = Object.keys(byCoop);
    const missingCoops = Object.keys(groundTruth.paidByCoop).filter((id) => !(id in byCoop));
    const sqlAvg = nonNullCount > 0 ? Number((nonNullSum / nonNullCount).toFixed(2)) : null;
    const errors = [];

    // 3a. 重复关联金额翻倍检测
    const inflated = returnedIds.filter((cid) => {
      const exp = groundTruth.paidByCoop[cid];
      return exp !== undefined && exp > 0 && byCoop[cid] !== null && byCoop[cid] > exp;
    });
    if (inflated.length > 0) {
      errors.push({
        code: 'E17_ERR_DUPLICATE_FANOUT',
        message: `检测到多表重复关联导致金额虚高（${inflated[0]} 算得 ${byCoop[inflated[0]]} 元，实际应为 ${groundTruth.paidByCoop[inflated[0]]} 元）。`,
        hint: '请先按合作社聚合已支付订单明细（CTE/派生表），再与 Cooperative 做 LEFT JOIN。',
      });
    }

    // 3b. 取消单金额误计入有效成交
    const cancelledMistake = returnedIds.filter((cid) => {
      const exp = groundTruth.paidByCoop[cid];
      const cancelled = groundTruth.cancelledByCoop[cid] || 0;
      return exp === 0 && cancelled > 0 && byCoop[cid] !== null && byCoop[cid] === cancelled;
    });
    if (cancelledMistake.length > 0) {
      errors.push({
        code: 'E17_ERR_CANCELLED_INCLUDED',
        message: `检测到取消单金额被误计入有效成交（${cancelledMistake[0]} 算得 ${byCoop[cancelledMistake[0]]} 元，实为已取消单）。`,
        hint: '请先筛选 Status = N\'已支付\' 再聚合，或用 CASE WHEN 保护聚合。',
      });
    }

    // 3c. 漏行检测（区分 LEFT JOIN+WHERE 退化 vs INNER JOIN 漏行）
    if (missingCoops.length > 0) {
      const hasLeftJoin = /\bLEFT\s+(?:OUTER\s+)?JOIN\b/i.test(rawSql);
      const hasWhereStatus = /\bWHERE\b[\s\S]*status/i.test(rawSql);
      if (hasLeftJoin && hasWhereStatus && !/^WITH\b/i.test(stripSqlComments(rawSql))) {
        errors.push({
          code: 'E17_ERR_WHERE_TRAP',
          message: `LEFT JOIN + WHERE 过滤陷阱：返回 ${rows.length} 行（均值 ${sqlAvg ?? 'NULL'} 元），遗漏 ${missingCoops.join('、')}。`,
          hint: 'WHERE 在 LEFT JOIN 之后执行，会把右表取消单/NULL 行滤掉。请改用 CTE/派生表先筛已支付再 LEFT JOIN。',
        });
      } else {
        errors.push({
          code: 'E17_ERR_MISSING_ZERO_COOP',
          message: rows.length === 0
            ? '查询返回 0 行（分母=0，严禁替 1，均值无法计算）。'
            : `当前仅返回 ${rows.length} 行（分母=${rows.length}，均值=${sqlAvg} 元），遗漏零成交签约社：${missingCoops.join('、')}。`,
          hint: '县助农办全量月报需保留全部签约社并对零成交社补零。',
        });
      }
    }

    // 3d. NULL 未补零检测
    if (missingCoops.length === 0 && nullCount > 0) {
      errors.push({
        code: 'E17_ERR_NULL_NOT_COALESCED',
        message: `已找回全部 ${rows.length} 家合作社，但存在 ${nullCount} 个 NULL 值；AVG 会忽略 NULL 导致均值仍为 ${sqlAvg ?? 'NULL'} 元。`,
        hint: '请使用 COALESCE(..., 0) 或 ISNULL(..., 0) 补零。',
      });
    }

    // 3e. 逐社金额精确闭合校验
    const exactMatch =
      errors.length === 0 &&
      returnedIds.length === groundTruth.coopCount &&
      Object.keys(groundTruth.paidByCoop).every((cid) => byCoop[cid] === groundTruth.paidByCoop[cid]);
    if (errors.length === 0 && !exactMatch) {
      errors.push({
        code: 'E17_ERR_AMOUNT_MISMATCH',
        message: '返回行数齐全，但逐社有效成交金额与当月已支付明细核对不一致。',
        hint: '请核对 SUM(Quantity * UnitPrice)、Status = N\'已支付\' 及 2026-10 时间边界。',
      });
    }

    const observedErrorCodes = new Set(curState.observedErrorCodes || []);
    for (const e of errors) observedErrorCodes.add(e.code);

    const verifiedDatasets = new Set(curState.verifiedDatasets || []);
    if (exactMatch) verifiedDatasets.add(matchedDsId);

    const metrics = {
      returnedRowCount: rows.length,
      denominator: rows.length,
      nonNullDenominator: nonNullCount,
      average: sqlAvg,
      averageDisplay: rows.length === 0 ? '无符合条件记录（0/0，无法计算均值）' : `${sqlAvg === null ? 'NULL' : sqlAvg.toFixed(2)} 元（分母=${nonNullCount}）`,
      totalAmount: Number(nonNullSum.toFixed(2)),
      missingCoops,
      nullAmountCount: nullCount,
      byCoop,
      groundTruthSoldAvg: groundTruth.soldAvg,
      groundTruthAllAvg: groundTruth.allAvg,
      groundTruthZeroCoops: groundTruth.zeroCoops,
    };

    const evidencePatch = {};
    let lastCoreEvidence = curState.lastCoreEvidence || null;
    if (exactMatch) {
      lastCoreEvidence = {
        datasetId: matchedDsId,
        rowCount: rows.length,
        byCoop,
        allAvg: sqlAvg,
        soldAvg: groundTruth.soldAvg,
        zeroSalesCoops: groundTruth.zeroCoops,
        verifiedDatasets: [...verifiedDatasets],
        zeroListVerified: Boolean(curState.zeroListVerified),
        sqlPreview: rawSql.slice(0, 240),
      };
      evidencePatch.e17_core_sql_done = lastCoreEvidence;
      if (observedErrorCodes.size > 0) {
        evidencePatch.e17_error_and_fix_done = {
          reproducedCodes: [...observedErrorCodes],
          fixedDatasetId: matchedDsId,
          fixedByCoop: byCoop,
          fixedAllAvg: sqlAvg,
          verifiedDatasets: [...verifiedDatasets],
        };
      }
    } else if (errors.length > 0) {
      evidencePatch.e17_error_reproduced = {
        errorCodes: [...observedErrorCodes],
        datasetId: matchedDsId,
        returnedRowCount: rows.length,
        average: sqlAvg,
        missingCoops,
      };
    }

    const nextState = {
      ...curState,
      datasetId: matchedDsId,
      lastSql: rawSql,
      lastCoreEvidence,
      lastResult: { columns, rows, metrics },
      observedErrorCodes: [...observedErrorCodes],
      verifiedDatasets: [...verifiedDatasets],
    };

    return {
      ok: exactMatch,
      executionCategory,
      executionLabel,
      nextState,
      outputs: {
        datasetId: matchedDsId,
        columns,
        rows,
        rowCount: rows.length,
        byCoop,
        metrics,
        groundTruth,
        queryKind: 'coop_monthly_report',
      },
      errors,
      evidencePatch,
      businessMessage: exactMatch
        ? `[${executionLabel}] 全量月报核对通过（${matchedDsId}）：${Object.entries(byCoop).map(([k, v]) => `${k}=${v}`).join('，')}；全量社均 ${sqlAvg?.toFixed(2)} 元（分母=${rows.length}），零成交社：${groundTruth.zeroCoops.join('、') || '无'}。`
        : `[${executionLabel}] ${errors[0]?.message || '查询结果未通过全量月报校验。'}`,
      chatTriggerEvent: exactMatch ? 'e17:sql-verified' : (errors[0]?.code === 'E17_ERR_WHERE_TRAP' ? 'e17:where-trap-hit' : null),
    };
  }

  function getJumpInLabState(actId, currentState = {}) {
    assertAlive();
    const base = { ...getInitialState(), ...(currentState || {}) };
    if (actId === 'act-1') return base;
    if (actId === 'act-2') {
      return { ...base, lastSql: SQL_PRESETS.left_join_where_trap };
    }
    if (actId === 'act-3') {
      return { ...base, lastSql: SQL_PRESETS.left_join_where_trap };
    }
    if (actId === 'act-4') {
      return { ...base, lastSql: SQL_PRESETS.correct_cte_coalesce };
    }
    return base;
  }

  function validateEvidence(stepId, state = {}, evidence = {}) {
    assertAlive();
    if (stepId === 'prediction' || stepId === 'e17_prediction_done') {
      const ok = Boolean(evidence.e17_prediction_done || state.predictionChoice);
      return { passed: ok, reason: ok ? '已完成口径差异预测' : '尚未提交预测结论' };
    }
    if (stepId === 'coreAction' || stepId === 'e17_core_sql_done') {
      const ok = Boolean(evidence.e17_core_sql_done || (state.verifiedDatasets || []).includes('standard'));
      return { passed: ok, reason: ok ? '已通过多表外连接与补零实算核验' : '尚未通过全量月报 SQL 实算核验' };
    }
    if (stepId === 'reproducibleErrorAndFix' || stepId === 'e17_error_and_fix_done') {
      const ok = Boolean(
        evidence.e17_error_and_fix_done ||
        ((state.observedErrorCodes || []).length > 0 && (state.verifiedDatasets || []).length > 0)
      );
      return { passed: ok, reason: ok ? '已复现漏行/翻倍错误并在复核测试集修正通过' : '尚未完成反例复现与修正闭环' };
    }
    if (stepId === 'businessImpact' || stepId === 'e17_business_impact_done') {
      const ok = Boolean(evidence.e17_business_impact_done || state.businessExplanationSubmitted);
      return { passed: ok, reason: ok ? '已向许岚说明 150 元 vs 100 元双口径及零成交回访' : '尚未提交双口径业务影响说明' };
    }
    if (stepId === 'deliverable' || stepId === 'e17_handoff_done') {
      const ok = Boolean(evidence.e17_handoff_done || state.handoffSubmitted);
      return { passed: ok, reason: ok ? '已提交核验后的 2026-10 月报交接' : '尚未完成最终月报交接' };
    }
    return { passed: false, reason: `未知验收步骤: ${stepId}` };
  }

  function destroy() {
    destroyed = true;
  }

  return {
    getInitialState,
    compute,
    evaluatePluginResult,
    validateBusinessImpact,
    getJumpInLabState,
    validateEvidence,
    destroy,
  };
}

export default createLessonLabLogic;
