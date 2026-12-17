/**
 * E15《简单查询、连接、子查询与统计》动态 SQL 沙盒计算与排错引擎（纯 ESM，零 DOM 依赖，Node/浏览器双端兼容）
 * 口径：沙盒实算（sandbox-compute）——
 *   1) 优先适配平台注入的 context.sqlSandbox.execute(sql)（@db-sql-engine sql-sandbox.mjs，自动检测并初始化 seedSql，兼容 results / resultSets）；
 *   2) 兼容 context.sqlSandbox.query(sql)；
 *   3) 未注入时自动使用同仓库离线 sql.js WASM 引擎（浏览器与 Node 双端零网络运行，不依赖 node:sqlite）。
 * 安全声明：绝不连接真实 SQL Server 或受保护五库；SQL Server 专属 TOP / SELECT INTO 标注为“适用真实 SQL，隔离实库待验证”。
 */

import { loadSqlJs } from '../../plugins/database/sql-sandbox.mjs';

let SharedSqlJs = null;
try {
  SharedSqlJs = await loadSqlJs();
} catch {
  SharedSqlJs = null;
}

const DEFAULT_SEED_SQL = `
PRAGMA foreign_keys = ON;
CREATE TABLE Cooperative (
  CoopID TEXT PRIMARY KEY,
  CoopName TEXT NOT NULL,
  County TEXT NOT NULL,
  ContactPhone TEXT NOT NULL
);
CREATE TABLE Category (
  CategoryID TEXT PRIMARY KEY,
  CategoryName TEXT NOT NULL UNIQUE
);
CREATE TABLE Product (
  ProductID TEXT PRIMARY KEY,
  ProductName TEXT NOT NULL,
  CoopID TEXT NOT NULL REFERENCES Cooperative(CoopID),
  CategoryID TEXT NOT NULL REFERENCES Category(CategoryID),
  Price REAL NOT NULL CHECK (Price > 0),
  Stock INTEGER NOT NULL CHECK (Stock >= 0)
);
CREATE TABLE Customer (
  CustomerID TEXT PRIMARY KEY,
  Name TEXT NOT NULL,
  Phone TEXT NOT NULL,
  City TEXT NOT NULL
);
CREATE TABLE Orders (
  OrderID TEXT PRIMARY KEY,
  CustomerID TEXT NOT NULL REFERENCES Customer(CustomerID),
  OrderTime TEXT NOT NULL,
  Status TEXT NOT NULL CHECK (Status IN ('待支付','已支付','已发货','已完成','已取消','已退款')),
  Remark TEXT NULL
);
CREATE TABLE OrderItem (
  OrderID TEXT NOT NULL REFERENCES Orders(OrderID),
  ProductID TEXT NOT NULL REFERENCES Product(ProductID),
  Quantity INTEGER NOT NULL CHECK (Quantity > 0),
  UnitPrice REAL NOT NULL CHECK (UnitPrice > 0),
  PRIMARY KEY (OrderID, ProductID)
);
CREATE TABLE SettlementLog (
  LogID INTEGER PRIMARY KEY AUTOINCREMENT,
  OrderID TEXT NOT NULL REFERENCES Orders(OrderID),
  CoopID TEXT NOT NULL REFERENCES Cooperative(CoopID),
  LogType TEXT NOT NULL CHECK (LogType IN ('成交','退款冲回')),
  Amount REAL NOT NULL,
  LoggedAt TEXT NOT NULL
);

INSERT INTO Cooperative VALUES
  ('COOP_A','桥头合作社','黔阳县','0745-0000003'),
  ('COOP_B','青溪合作社','麻阳县','0745-0000011'),
  ('COOP_C','山南合作社','通道县','0745-0000021');
INSERT INTO Category VALUES ('FR','鲜果');
INSERT INTO Product VALUES
  ('P1','黔阳冰糖橙','COOP_A','FR',50.00,40),
  ('P2','麻阳冰糖橙礼盒','COOP_B','FR',100.00,30),
  ('P3','湘西高山猕猴桃','COOP_B','FR',40.00,50),
  ('P4','山南生态蜜柚','COOP_C','FR',60.00,20);
INSERT INTO Customer VALUES
  ('C1','陈明远','00000000001','长沙市'),
  ('C2','陈志强','00000000002','株洲市'),
  ('C3','李梅','00000000003','湘潭市');
INSERT INTO Orders VALUES
  ('O1501','C1','2026-10-05 10:00:00','已支付','正常发货'),
  ('O1502','C2','2026-10-12 14:30:00','已支付',NULL),
  ('O1503','C3','2026-10-19 16:00:00','已取消','客户改期取消');
INSERT INTO OrderItem VALUES
  ('O1501','P1',2,50.00),
  ('O1502','P2',1,120.00),
  ('O1502','P3',2,40.00),
  ('O1503','P4',1,60.00);
INSERT INTO SettlementLog (OrderID, CoopID, LogType, Amount, LoggedAt) VALUES
  ('O1501','COOP_A','成交',100.00,'2026-10-05 10:05:00'),
  ('O1502','COOP_B','成交',200.00,'2026-10-12 14:35:00');
`;

const COMPARISON_QUERIES = {
  innerJoinOps: `
    SELECT c.CoopID, c.CoopName, SUM(oi.Quantity * oi.UnitPrice) AS PaidSales
    FROM Cooperative c
    INNER JOIN Product p ON c.CoopID = p.CoopID
    INNER JOIN OrderItem oi ON p.ProductID = oi.ProductID
    INNER JOIN Orders o ON oi.OrderID = o.OrderID
    WHERE o.Status = '已支付'
    GROUP BY c.CoopID, c.CoopName
    ORDER BY c.CoopID;
  `,
  degradedLeftJoin: `
    SELECT c.CoopID, c.CoopName, SUM(oi.Quantity * oi.UnitPrice) AS PaidSales
    FROM Cooperative c
    LEFT JOIN Product p ON c.CoopID = p.CoopID
    LEFT JOIN OrderItem oi ON p.ProductID = oi.ProductID
    LEFT JOIN Orders o ON oi.OrderID = o.OrderID
    WHERE o.Status = '已支付'
    GROUP BY c.CoopID, c.CoopName
    ORDER BY c.CoopID;
  `,
  fixedLeftJoinCounty: `
    WITH PaidAgg AS (
      SELECT p.CoopID, SUM(oi.Quantity * oi.UnitPrice) AS PaidSales
      FROM Orders o
      INNER JOIN OrderItem oi ON o.OrderID = oi.OrderID
      INNER JOIN Product p ON oi.ProductID = p.ProductID
      WHERE o.Status = '已支付'
      GROUP BY p.CoopID
    )
    SELECT c.CoopID, c.CoopName, COALESCE(pa.PaidSales, 0.0) AS PaidSales
    FROM Cooperative c
    LEFT JOIN PaidAgg pa ON c.CoopID = pa.CoopID
    ORDER BY c.CoopID;
  `,
  correlatedSubqueryCounty: `
    SELECT
      c.CoopID,
      c.CoopName,
      COALESCE((
        SELECT SUM(oi.Quantity * oi.UnitPrice)
        FROM Product p
        INNER JOIN OrderItem oi ON p.ProductID = oi.ProductID
        INNER JOIN Orders o ON oi.OrderID = o.OrderID
        WHERE p.CoopID = c.CoopID AND o.Status = '已支付'
      ), 0.0) AS PaidSales
    FROM Cooperative c
    ORDER BY c.CoopID;
  `,
  notExistsZeroCoop: `
    SELECT c.CoopID, c.CoopName
    FROM Cooperative c
    WHERE NOT EXISTS (
      SELECT 1
      FROM Product p
      INNER JOIN OrderItem oi ON p.ProductID = oi.ProductID
      INNER JOIN Orders o ON oi.OrderID = o.OrderID
      WHERE p.CoopID = c.CoopID AND o.Status = '已支付'
    )
    ORDER BY c.CoopID;
  `,
  inflatedOneToManySum: `
    SELECT sl.CoopID, SUM(sl.Amount) AS InflatedAmount
    FROM SettlementLog sl
    INNER JOIN OrderItem oi ON sl.OrderID = oi.OrderID
    GROUP BY sl.CoopID
    ORDER BY sl.CoopID;
  `,
  fixedSettlementAgg: `
    SELECT CoopID, SUM(Amount) AS AccurateAmount
    FROM SettlementLog
    WHERE LogType = '成交'
    GROUP BY CoopID
    ORDER BY CoopID;
  `,
};

/**
 * 将 sql.js / sql-sandbox 返回的 { columns, rows: [[...]] } 或对象行数组统一标准化为 { rows: [{}], columns, rowCount }
 */
function normalizeResultSet(rs) {
  if (!rs) return { rows: [], columns: [], rowCount: 0 };
  if (Array.isArray(rs)) {
    const columns = rs.length > 0 && typeof rs[0] === 'object' && !Array.isArray(rs[0]) ? Object.keys(rs[0]) : [];
    return { rows: rs, columns, rowCount: rs.length };
  }
  const columns = Array.isArray(rs.columns) ? [...rs.columns] : [];
  const rawRows = Array.isArray(rs.rows) ? rs.rows : Array.isArray(rs.values) ? rs.values : [];
  const rows = rawRows.map((row) => {
    if (Array.isArray(row)) {
      const obj = {};
      columns.forEach((col, idx) => {
        obj[col] = row[idx];
      });
      return obj;
    }
    return row;
  });
  const finalCols = columns.length > 0 ? columns : (rows.length > 0 ? Object.keys(rows[0]) : []);
  return { rows, columns: finalCols, rowCount: rows.length };
}

function createWasmSqlRunner(seedSql) {
  if (!SharedSqlJs) return null;
  const db = new SharedSqlJs.Database();
  db.run(seedSql);
  return {
    query(sql) {
      const resList = db.exec(sql);
      if (!resList || resList.length === 0) {
        return { rows: [], columns: [], rowCount: 0 };
      }
      return normalizeResultSet(resList[resList.length - 1]);
    },
    close() {
      try {
        db.close();
      } catch {
        // ignore
      }
    },
  };
}

function getNumericField(row, candidates) {
  for (const key of candidates) {
    const found = Object.keys(row).find((k) => k.toLowerCase() === key.toLowerCase());
    if (found !== undefined && row[found] !== null && row[found] !== undefined) {
      return Number(row[found]);
    }
  }
  const numKey = Object.keys(row).find((k) => typeof row[k] === 'number');
  return numKey !== undefined ? Number(row[numKey]) : null;
}

function getCoopId(row) {
  const key = Object.keys(row).find((k) => k.toLowerCase() === 'coopid');
  return key ? String(row[key]) : null;
}

/**
 * 统一工厂导出（符合 LESSON_CONTRACT_V1 §3）
 */
export function createLessonLabLogic(context = {}) {
  const cfg = context.manifest?.lab?.config || {};
  const seedSql = cfg.seedSql || DEFAULT_SEED_SQL;
  let localRunner = null;
  let externalSandboxSeeded = false;

  function ensureExternalSandboxSeeded(sandbox) {
    if (externalSandboxSeeded) return;
    // 检查 Cooperative 表是否已存在，不存在则自动初始化七表 2026-10 试运行样本
    const probe = sandbox.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='Cooperative';");
    const sets = probe?.results || probe?.resultSets || [];
    const normalized = normalizeResultSet(sets[sets.length - 1]);
    if (!probe?.ok || normalized.rowCount === 0) {
      const seedRes = sandbox.execute(seedSql);
      if (seedRes && seedRes.ok === false) {
        throw new Error(seedRes.errors?.[0]?.message || '初始化 E15 七表样本失败');
      }
    }
    externalSandboxSeeded = true;
  }

  function runRealSql(sql) {
    // 1) 优先对接 @db-sql-engine 的 sql-sandbox.mjs（execute(sql) -> { ok, results / resultSets, errors }）
    if (context.sqlSandbox && typeof context.sqlSandbox.execute === 'function') {
      ensureExternalSandboxSeeded(context.sqlSandbox);
      const res = context.sqlSandbox.execute(sql);
      if (!res || res.ok === false) {
        const errMsg = res?.errors?.[0]?.message || res?.messages?.find((m) => m.kind === 'error')?.text || 'SQL 执行失败';
        throw new Error(errMsg);
      }
      const sets = res.results || res.resultSets || [];
      return normalizeResultSet(sets[sets.length - 1]);
    }

    // 2) 兼容自定义 query(sql) 沙盒替身
    if (context.sqlSandbox && typeof context.sqlSandbox.query === 'function') {
      return normalizeResultSet(context.sqlSandbox.query(sql));
    }

    // 3) 未注入外部沙盒时，启用离线 sql.js WASM 真实 SQLite 引擎（浏览器与 Node 双端兼容）
    if (!localRunner) {
      localRunner = createWasmSqlRunner(seedSql);
    }
    if (!localRunner) {
      throw new Error('未能初始化离线 SQL 沙盒引擎（sql.js WASM 加载失败且未注入 context.sqlSandbox）');
    }
    return localRunner.query(sql);
  }

  return {
    getInitialState() {
      return {
        predictionChoice: null,
        missingRowReproduced: false,
        sumInflationReproduced: false,
        errorFixed: false,
        compareDone: false,
        dualMetricExplained: false,
        deliverableSubmitted: false,
        lastQueryResult: null,
      };
    },

    compute(action, input = {}, state = {}) {
      if (action === 'plugin_compute') {
        return this.evaluatePluginResult(input, state);
      }
      const nextState = { ...state };

      // 1) 记录课前预测
      if (action === 'record_prediction') {
        const choiceId = String(input.choiceId || '');
        if (!choiceId) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {},
            errors: [{ code: 'E15_EMPTY_PREDICTION', message: '请先选择预测结论', hint: '预测零成交合作社 COOP_C 是否会从结果中消失' }],
            evidencePatch: {},
            businessMessage: '',
            chatTriggerEvent: null,
          };
        }
        nextState.predictionChoice = choiceId;
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: { choiceId },
          errors: [],
          evidencePatch: {
            e15_prediction_recorded: { choiceId, recordedAt: new Date().toISOString() },
          },
          businessMessage: `已记录预测（${choiceId}），进入真实 SQL 沙盒验证漏行与重复统计翻倍。`,
          chatTriggerEvent: null,
        };
      }

      // 2) 执行任意真实 SQL 或评估 SSMS 插件返回的真实结果集（run_sql / execute）
      if (action === 'run_sql' || action === 'execute') {
        const sql = String(input.sql || '').trim();
        const checkMode = input.checkMode || (action === 'execute' ? 'auto_business' : 'free');
        const preExecutedResult = input.result || null;

        if (!sql && !preExecutedResult) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {},
            errors: [{ code: 'E15_EMPTY_SQL', message: 'SQL 语句不能为空', hint: '请输入 SELECT 查询语句并在沙盒中运行' }],
            evidencePatch: {},
            businessMessage: '',
            chatTriggerEvent: null,
          };
        }

        // 安全只读防护：拦截 DROP/DELETE/UPDATE/ALTER 及受保护五库名
        if (sql && (/\b(drop|delete|truncate|alter)\b/i.test(sql) || /xiangnong_lab|xn24_01/i.test(sql))) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: { sql },
            errors: [{
              code: 'E15_READONLY_GUARD',
              message: 'E15 查询实验室仅允许执行只读 SELECT/WITH 查询，严禁破坏表结构或引用受保护库名。',
              hint: '请编写 SELECT / WITH 查询语句。',
            }],
            evidencePatch: {},
            businessMessage: '安全守卫已拦截非只读语句。',
            chatTriggerEvent: null,
          };
        }

        let execRes;
        try {
          if (preExecutedResult) {
            if (preExecutedResult.ok === false) {
              throw new Error(preExecutedResult.errors?.[0]?.message || 'SQL 执行失败');
            }
            const sets = preExecutedResult.results || preExecutedResult.resultSets || [];
            execRes = normalizeResultSet(sets[sets.length - 1]);
          } else {
            execRes = runRealSql(sql);
          }
        } catch (err) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: { sql },
            errors: [{
              code: 'E15_SQL_SYNTAX_ERROR',
              message: `SQL 执行失败：${err.message}`,
              hint: '请检查表名、列名或 SQL 语法后重新运行。',
            }],
            evidencePatch: {},
            businessMessage: `SQL 语法或对象错误：${err.message}`,
            chatTriggerEvent: null,
          };
        }

        const { rows, columns, rowCount } = execRes;
        nextState.lastQueryResult = { sql, rows, columns, rowCount };

        // 模式 AUTO（来自 SSMS 插件 execute 回调）：严格按真实业务结果集判定，绝不放行 SELECT 120+35 等无关查询！
        if (checkMode === 'auto_business') {
          const coopIds = rows.map(getCoopId).filter(Boolean);
          const byCoop = Object.fromEntries(
            rows
              .filter((r) => getCoopId(r))
              .map((r) => [getCoopId(r), getNumericField(r, ['PaidSales', 'InflatedAmount', 'AccurateAmount', 'Sales', 'Amount', 'Total'])])
          );

          // 1) 一对多直接 JOIN 翻倍（COOP_B > 200，如 400）
          if ((byCoop.COOP_B ?? 0) > 200) {
            nextState.sumInflationReproduced = true;
            return {
              ok: false,
              executionCategory: 'sandbox-compute',
              executionLabel: '沙盒实算',
              nextState,
              outputs: { sql, rows, columns, rowCount, byCoop, expectedCoopB: 200, actualCoopB: byCoop.COOP_B },
              errors: [{
                code: 'E15_ONE_TO_MANY_SUM_INFLATED',
                message: `重复统计翻倍！COOP_B 实际结算额为 200 元，当前查询算出 ${byCoop.COOP_B} 元（翻倍虚增 +${byCoop.COOP_B - 200} 元）。`,
                hint: '请先按唯一粒度聚合派生表再连接，避免一对多直接 SUM 翻倍。',
              }],
              evidencePatch: {},
              businessMessage: `复现重复统计翻倍：COOP_B 从 200 元被虚增成 ${byCoop.COOP_B} 元！`,
              chatTriggerEvent: 'e15:sql_trap_reproduced',
            };
          }

          // 2) 漏行（仅 2 行 COOP_A/COOP_B 且缺少零成交社 COOP_C：INNER JOIN 或 LEFT JOIN + WHERE 退化）
          if (coopIds.length === 2 && coopIds.includes('COOP_A') && coopIds.includes('COOP_B') && !coopIds.includes('COOP_C')) {
            nextState.missingRowReproduced = true;
            return {
              ok: false,
              executionCategory: 'sandbox-compute',
              executionLabel: '沙盒实算',
              nextState,
              outputs: { sql, rows, columns, rowCount, byCoop, missingCoops: ['COOP_C'] },
              errors: [{
                code: 'E15_MISSING_ROW_ZERO_COOP',
                message: '漏行故障！当前查询仅返回 2 行（缺少零成交社 COOP_C 山南合作社）。若在 LEFT JOIN 后用 WHERE 过滤右表会导致退化吞掉 COOP_C！',
                hint: '请先在子查询/CTE 中聚合已支付订单，再与 Cooperative 做 LEFT JOIN + COALESCE(..., 0)。',
              }],
              evidencePatch: {},
              businessMessage: '复现漏行事故：返回 2 行，COOP_C（山南合作社）从县里月报中消失！',
              chatTriggerEvent: 'e15:sql_trap_reproduced',
            };
          }

          // 3) 准确三社全量结果（COOP_A=100, COOP_B=200, COOP_C=0，任意等价 SQL 均可）
          if (rowCount === 3 && byCoop.COOP_A === 100 && byCoop.COOP_B === 200 && byCoop.COOP_C === 0) {
            const countyAvg = (100 + 200 + 0) / 3;
            nextState.compareDone = true;
            const evidencePatch = {
              e15_core_compare_queries: {
                opsAvg: 150,
                countyAvg,
                byCoop,
                zeroCoops: ['COOP_C'],
                verifiedViaRealSql: true,
              },
            };
            if (nextState.missingRowReproduced || nextState.sumInflationReproduced) {
              nextState.errorFixed = true;
              evidencePatch.e15_error_and_fix = {
                missingRowReproduced: nextState.missingRowReproduced,
                sumInflationReproduced: nextState.sumInflationReproduced,
                fixedRows: 3,
                countyAvg,
              };
            }
            return {
              ok: true,
              executionCategory: 'sandbox-compute',
              executionLabel: '沙盒实算',
              nextState,
              outputs: { sql, rows, columns, rowCount, byCoop, countyAvg },
              errors: [],
              evidencePatch,
              businessMessage: `业务口径核验通过！完整返回全部 3 家签约社（COOP_A=100、COOP_B=200、COOP_C=0），全社均值 = ${countyAvg.toFixed(2)} 元。`,
              chatTriggerEvent: null,
            };
          }

          // 4) 其它普通查询（如 SELECT 120+35）：如实返回结果但不写入任何业务过关证据！
          return {
            ok: true,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: { sql, rows, columns, rowCount },
            errors: [],
            evidencePatch: {},
            businessMessage: `查询已执行（返回 ${rowCount} 行），尚未满足全部签约社三行对账（COOP_A=100/COOP_B=200/COOP_C=0）。`,
            chatTriggerEvent: null,
          };
        }

        // 模式 A：县助农办全社口径检核（检测 INNER JOIN 或 LEFT JOIN + WHERE 退化漏行）
        if (checkMode === 'county_all_coops') {
          const coopIds = rows.map(getCoopId).filter(Boolean);
          const hasCoopC = coopIds.includes('COOP_C');
          if (rowCount < 3 || !hasCoopC) {
            nextState.missingRowReproduced = true;
            return {
              ok: false,
              executionCategory: 'sandbox-compute',
              executionLabel: '沙盒实算',
              nextState,
              outputs: { sql, rows, columns, rowCount, missingCoops: ['COOP_C'] },
              errors: [{
                code: 'E15_MISSING_ROW_ZERO_COOP',
                message: `漏行故障！当前查询仅返回 ${rowCount} 行（缺少零成交社 COOP_C 山南合作社）。若使用了 INNER JOIN 或在 LEFT JOIN 后的 WHERE 中直接过滤右表 o.Status='已支付'，会导致左连接退化并吞掉 COOP_C！`,
                hint: '请先在子查询/CTE 中按 CoopID 聚合已支付订单，再与 Cooperative 做 LEFT JOIN 并用 COALESCE(..., 0) 补零。',
              }],
              evidencePatch: {},
              businessMessage: `复现漏行事故：返回 ${rowCount} 行，COOP_C（山南合作社）从县里月报中消失！`,
              chatTriggerEvent: 'e15:sql_trap_reproduced',
            };
          }

          const byCoop = Object.fromEntries(
            rows.map((r) => [getCoopId(r), getNumericField(r, ['PaidSales', 'Sales', 'Amount', 'Total'])])
          );
          if (byCoop.COOP_A === 100 && byCoop.COOP_B === 200 && byCoop.COOP_C === 0) {
            const avg = (100 + 200 + 0) / 3;
            if (nextState.missingRowReproduced || nextState.sumInflationReproduced) {
              nextState.errorFixed = true;
            }
            return {
              ok: true,
              executionCategory: 'sandbox-compute',
              executionLabel: '沙盒实算',
              nextState,
              outputs: { sql, rows, columns, rowCount, byCoop, countyAvg: avg },
              errors: [],
              evidencePatch: nextState.errorFixed
                ? {
                    e15_error_and_fix: {
                      missingRowReproduced: nextState.missingRowReproduced,
                      sumInflationReproduced: nextState.sumInflationReproduced,
                      fixedRows: 3,
                      countyAvg: avg,
                    },
                  }
                : {},
              businessMessage: `修正成功！完整保留全部 3 家签约社（COOP_A=100、COOP_B=200、COOP_C=0），县助农办全社均值 = ${avg.toFixed(2)} 元。`,
              chatTriggerEvent: null,
            };
          }
        }

        // 模式 B：一对多防重复统计翻倍检核（SettlementLog JOIN OrderItem 导致 COOP_B=400）
        if (checkMode === 'avoid_sum_inflation') {
          const byCoop = Object.fromEntries(
            rows.map((r) => [getCoopId(r), getNumericField(r, ['InflatedAmount', 'AccurateAmount', 'PaidSales', 'Amount', 'Total'])])
          );
          if ((byCoop.COOP_B ?? 0) > 200) {
            nextState.sumInflationReproduced = true;
            return {
              ok: false,
              executionCategory: 'sandbox-compute',
              executionLabel: '沙盒实算',
              nextState,
              outputs: { sql, rows, columns, rowCount, byCoop, expectedCoopB: 200, actualCoopB: byCoop.COOP_B },
              errors: [{
                code: 'E15_ONE_TO_MANY_SUM_INFLATED',
                message: `重复统计翻倍！COOP_B 实际结算额为 200 元，但当前查询算出 ${byCoop.COOP_B} 元（翻倍虚增 +${byCoop.COOP_B - 200} 元）。原因：O1502 在 OrderItem 中有 2 条明细，直接与 1 条 SettlementLog 连接会把 200 元复制两次再求和！`,
                hint: '请不要将一对多主表金额直接与子表明细表连接后 SUM，改按唯一粒度单独聚合或先聚合派生表再连接。',
              }],
              evidencePatch: {},
              businessMessage: `复现重复统计翻倍：COOP_B 从 200 元被虚增成 ${byCoop.COOP_B} 元！`,
              chatTriggerEvent: 'e15:sql_trap_reproduced',
            };
          }
          if (byCoop.COOP_A === 100 && byCoop.COOP_B === 200) {
            if (nextState.sumInflationReproduced || nextState.missingRowReproduced) {
              nextState.errorFixed = true;
            }
            return {
              ok: true,
              executionCategory: 'sandbox-compute',
              executionLabel: '沙盒实算',
              nextState,
              outputs: { sql, rows, columns, rowCount, byCoop },
              errors: [],
              evidencePatch: nextState.errorFixed
                ? {
                    e15_error_and_fix: {
                      missingRowReproduced: nextState.missingRowReproduced,
                      sumInflationReproduced: nextState.sumInflationReproduced,
                      accurateCoopB: 200,
                    },
                  }
                : {},
              businessMessage: '一对多重复统计已消除：COOP_A=100 元、COOP_B=200 元，与真实账目完全一致。',
              chatTriggerEvent: null,
            };
          }
        }

        // 模式 C：WHERE vs HAVING 误砍明细检核
        if (checkMode === 'having_group_filter') {
          const byCoop = Object.fromEntries(
            rows.map((r) => [getCoopId(r), getNumericField(r, ['WrongCoopTotal', 'PaidCoopTotal', 'PaidSales', 'Total'])])
          );
          if (byCoop.COOP_B === 120) {
            return {
              ok: false,
              executionCategory: 'sandbox-compute',
              executionLabel: '沙盒实算',
              nextState,
              outputs: { sql, rows, columns, rowCount, byCoop },
              errors: [{
                code: 'E15_WHERE_DROPPED_LINE',
                message: 'WHERE 行级过滤在 GROUP BY 之前砍掉了 O1502 中 80 元的猕猴桃明细，导致 COOP_B 从 200 元少算为 120 元！',
                hint: '对分组后的汇总金额筛选请改用 HAVING SUM(oi.Quantity * oi.UnitPrice) >= 150。',
              }],
              evidencePatch: {},
              businessMessage: '复现 WHERE 放错层级：COOP_B 少算 80 元（200→120）。',
              chatTriggerEvent: null,
            };
          }
        }

        // 模式 D：NULL 三值逻辑检核
        if (checkMode === 'null_check') {
          if (rowCount === 0 && /=\s*null/i.test(sql)) {
            return {
              ok: false,
              executionCategory: 'sandbox-compute',
              executionLabel: '沙盒实算',
              nextState,
              outputs: { sql, rows, columns, rowCount },
              errors: [{
                code: 'E15_NULL_EQUALITY_TRAP',
                message: 'WHERE Remark = NULL 触发 SQL 三值逻辑（UNKNOWN），返回 0 行！',
                hint: '判空请使用 WHERE Remark IS NULL（应返回 O1502）。',
              }],
              evidencePatch: {},
              businessMessage: '复现 NULL 陷阱：= NULL 返回 0 行，请改用 IS NULL。',
              chatTriggerEvent: null,
            };
          }
        }

        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: { sql, rows, columns, rowCount },
          errors: [],
          evidencePatch: {},
          businessMessage: `沙盒 SQL 执行成功，返回 ${rowCount} 行结果。`,
          chatTriggerEvent: null,
        };
      }

      // 3) 同题对比 JOIN、子查询、聚合及漏行/翻倍反例（全部在真实 SQL 沙盒实时执行）
      if (action === 'compare_query_methods') {
        const innerRes = runRealSql(COMPARISON_QUERIES.innerJoinOps);
        const degradedRes = runRealSql(COMPARISON_QUERIES.degradedLeftJoin);
        const leftJoinRes = runRealSql(COMPARISON_QUERIES.fixedLeftJoinCounty);
        const corrSubRes = runRealSql(COMPARISON_QUERIES.correlatedSubqueryCounty);
        const notExistsRes = runRealSql(COMPARISON_QUERIES.notExistsZeroCoop);
        const inflatedRes = runRealSql(COMPARISON_QUERIES.inflatedOneToManySum);
        const accurateSettleRes = runRealSql(COMPARISON_QUERIES.fixedSettlementAgg);

        const opsTotal = innerRes.rows.reduce((s, r) => s + Number(r.PaidSales), 0);
        const opsAvg = opsTotal / innerRes.rows.length;
        const countyTotal = leftJoinRes.rows.reduce((s, r) => s + Number(r.PaidSales), 0);
        const countyAvg = countyTotal / leftJoinRes.rows.length;
        const joinMatchesSubquery = JSON.stringify(leftJoinRes.rows) === JSON.stringify(corrSubRes.rows);
        const inflatedCoopB = inflatedRes.rows.find((r) => r.CoopID === 'COOP_B')?.InflatedAmount;

        nextState.compareDone = true;
        return {
          ok: joinMatchesSubquery && innerRes.rowCount === 2 && leftJoinRes.rowCount === 3,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: {
            innerJoin: { rows: innerRes.rows, rowCount: innerRes.rowCount, opsAvg },
            degradedLeftJoin: { rows: degradedRes.rows, rowCount: degradedRes.rowCount },
            fixedLeftJoin: { rows: leftJoinRes.rows, rowCount: leftJoinRes.rowCount, countyAvg },
            correlatedSubquery: { rows: corrSubRes.rows, rowCount: corrSubRes.rowCount },
            notExistsZeroCoop: { rows: notExistsRes.rows, rowCount: notExistsRes.rowCount },
            inflatedOneToManySum: { rows: inflatedRes.rows, inflatedCoopB },
            accurateSettlementAgg: { rows: accurateSettleRes.rows },
            joinMatchesSubquery,
            realSqlStatus: '适用真实 SQL，隔离实库待验证（当前结果来自离线 SQL 沙盒实算）',
          },
          errors: [],
          evidencePatch: {
            e15_core_compare_queries: {
              opsAvg,
              countyAvg,
              joinMatchesSubquery,
              zeroCoops: notExistsRes.rows.map((r) => r.CoopID),
              inflatedCoopB,
            },
          },
          businessMessage: `同题实算对比完成：预聚合 LEFT JOIN 与相关子查询完全一致（100/200/0，县里口径均额 ${countyAvg} 元），运营 INNER JOIN 口径均额 ${opsAvg} 元；一对多直接 SUM 将 COOP_B 翻倍至 ${inflatedCoopB} 元。`,
          chatTriggerEvent: null,
        };
      }

      // 4) 记录双口径业务影响解释（同时兼容结构化字段与 runtime.recordBusinessImpact 传入的自然语言 explanation/text/impact）
      if (action === 'record_business_impact') {
        const rawText = String(input.explanation || input.text || input.impact || input.summary || '').trim();
        let opsAvg = Number(input.opsAvg);
        let countyAvg = Number(input.countyAvg);
        let missingCoop = String(input.missingCoop || '');

        if (rawText && (Number.isNaN(opsAvg) || Number.isNaN(countyAvg) || !missingCoop)) {
          const has150 = /\b150(?:\.0+)?\b|150\s*元/.test(rawText);
          const has100 = /\b100(?:\.0+)?\b|100\s*元/.test(rawText);
          const hasCoopC = /COOP_C|山南/i.test(rawText);
          if (has150) opsAvg = 150;
          if (has100) countyAvg = 100;
          if (hasCoopC) missingCoop = 'COOP_C';
        }

        if (opsAvg !== 150 || countyAvg !== 100 || !missingCoop.includes('COOP_C')) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: { opsAvg, countyAvg, missingCoop, explanation: rawText },
            errors: [{
              code: 'E15_BUSINESS_IMPACT_MISMATCH',
              message: '双口径核对数字或零成交社名单不准确。',
              hint: '请核对：运营口径=150（分母=2），县里口径=100（分母=3），零成交待回访社为 COOP_C（山南合作社）。',
            }],
            evidencePatch: {},
            businessMessage: '双口径数字核对未通过，请对照沙盒查询结果重填。',
            chatTriggerEvent: null,
          };
        }
        nextState.dualMetricExplained = true;
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: { opsAvg, countyAvg, missingCoop, explanation: rawText },
          errors: [],
          evidencePatch: {
            e15_business_impact_dual_avg: {
              opsAvg,
              countyAvg,
              missingCoop,
              explanation: rawText || undefined,
              recordedAt: new Date().toISOString(),
            },
          },
          businessMessage: '双口径业务影响核对通过：运营 150 元（分母=2）、县里 100 元（分母=3）、单列 COOP_C。',
          chatTriggerEvent: null,
        };
      }

      // 5) 提交双口径统计说明回信（严格白名单校验；同时支持 runtime.submitDeliverable({ summary })）
      if (action === 'submit_deliverable') {
        const hasOptionId = input.optionId !== undefined;
        const optionId = hasOptionId ? String(input.optionId || '').trim() : 'reply-e15-dual';
        const summaryNote = String(input.summary || input.summaryNote || '').trim();
        if (hasOptionId ? optionId !== 'reply-e15-dual' : summaryNote.length < 4) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: { optionId },
            errors: [{
              code: 'E15_SINGLE_METRIC_REJECTED',
              message: optionId === 'reply-e15-single'
                ? '许岚退回回信：禁止用 150 元单一口径同时回复运营与县助农办，会遗漏零成交社 COOP_C！'
                : `非法或未通过审核的回信选项：${optionId || '(空)'}`,
              hint: '请选择双口径统计说明并单列 COOP_C（山南合作社）及实库待验证声明（reply-e15-dual）。',
            }],
            evidencePatch: {},
            businessMessage: '回信被退回，请改为双口径说明后重交。',
            chatTriggerEvent: null,
          };
        }
        nextState.deliverableSubmitted = true;
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: { optionId, realSqlNotice: '适用真实 SQL，隔离实库待验证' },
          errors: [],
          evidencePatch: {
            e15_deliverable_handover: {
              optionId,
              targetRoleId: 'zhou',
              realSqlNotice: 'SQL Server TOP / SELECT INTO 尚待机房验证',
              submittedAt: new Date().toISOString(),
            },
          },
          businessMessage: '已向老周提交 2026-10 双口径统计说明与 COOP_C 待回访名单，并交接 E16/E17。',
          chatTriggerEvent: 'e15:deliverable_submitted',
        };
      }

      return {
        ok: false,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState,
        outputs: {},
        errors: [{ code: 'E15_UNKNOWN_ACTION', message: `未知动作: ${action}`, hint: '支持 run_sql / compare_query_methods / record_business_impact / submit_deliverable' }],
        evidencePatch: {},
        businessMessage: '',
        chatTriggerEvent: null,
      };
    },

    evaluatePluginResult(payload = {}, state = {}) {
      const act = payload.pluginAction || payload.action || '';
      const rawInput = payload.input ? { ...payload, ...payload.input } : payload;
      const pluginRes = payload.pluginResult || payload.result || {};
      if (act === 'execute' || act === 'run_sql') {
        return this.compute('execute', {
          sql: rawInput.sql || pluginRes.sql || '',
          checkMode: rawInput.checkMode || 'auto_business',
          result: pluginRes,
        }, state);
      }
      if (act === 'compare_query_methods') {
        return this.compute('compare_query_methods', rawInput, state);
      }
      return {
        ok: pluginRes.ok !== false,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState: { ...state },
        outputs: pluginRes,
        errors: Array.isArray(pluginRes.errors) ? pluginRes.errors : [],
        evidencePatch: {},
        businessMessage: pluginRes.summary || '',
        chatTriggerEvent: null,
      };
    },

    getJumpInLabState(actId, currentState = {}) {
      const base = { ...this.getInitialState(), ...currentState };
      if (actId === 'act-2') return { ...base, predictionChoice: base.predictionChoice || 'pred-vanish' };
      if (actId === 'act-3') return { ...base, predictionChoice: base.predictionChoice || 'pred-vanish', missingRowReproduced: true, sumInflationReproduced: true };
      if (actId === 'act-4') return { ...base, predictionChoice: base.predictionChoice || 'pred-vanish', missingRowReproduced: true, sumInflationReproduced: true, errorFixed: true, compareDone: true, dualMetricExplained: true };
      return base;
    },

    validateEvidence(stepId, _state, evidence = {}) {
      const map = {
        prediction: 'e15_prediction_recorded',
        coreAction: 'e15_core_compare_queries',
        reproducibleErrorAndFix: 'e15_error_and_fix',
        businessImpact: 'e15_business_impact_dual_avg',
        deliverable: 'e15_deliverable_handover',
      };
      const key = map[stepId] || stepId;
      const passed = Boolean(evidence && evidence[key]);
      return { passed, reason: passed ? '已具备有效证据' : `缺少步骤证据 ${key}` };
    },

    destroy() {
      if (localRunner) {
        localRunner.close();
        localRunner = null;
      }
      externalSandboxSeeded = false;
    },
  };
}

export default createLessonLabLogic;
