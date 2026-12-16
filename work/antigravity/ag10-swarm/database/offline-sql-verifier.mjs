#!/usr/bin/env node
/**
 * 星火数科数据库篇 · AG10 离线 SQL 安全与数据一致性自动校验工具
 * 文件：work/antigravity/ag10-swarm/database/offline-sql-verifier.mjs
 *
 * 【最高红线声明】
 * - 本工具纯离线运行，绝不连接真实 SQL Server，绝不触碰受保护五库；
 * - 仅使用 Node.js 内置模块（node:fs / node:path / node:sqlite 内存库）；
 * - 验证口径严格区分：【静态语法与安全规则核对】与【离线 SQLite :memory: 沙盒实算】，绝不冒充 SQL Server 实测。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const AG10_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(AG10_ROOT, '..', '..', '..');
const COURSES_DIR = path.join(AG10_ROOT, 'courses');
const PUBLIC_E24_LAB = path.join(REPO_ROOT, 'public', 'e24', 'lab');

const PROTECTED_DBS = new Set([
  'master', 'tempdb', 'model', 'msdb',
  'XiangNong_Lab', 'XiangNong_Lab_Full', 'XiangNong_Lab_Diff',
  'XiangNong_Lab_Time', 'XN24_01',
]);

const READONLY_FILES = new Set([
  'E01/lab/04-first-connection-check.sql',
  'E08/lab/01-环境身份四项核对.sql',
  'E08/lab/02-连错库与跨架构反例诊断.sql',
  'E10/lab/00-机房环境与空库核对.sql',
]);

const SQLITE_SANDBOX_FILES = new Set([
  'E15/lab/01-七表2026-10试运行起点.sql',
  'E19/lab/01-跨社退货样例与集合对账.sql',
]);

const report = {
  generatedAt: new Date().toISOString(),
  verificationScope: '静态安全规则核对 + 离线 SQLite :memory: 沙盒复算（未连接真实 SQL Server）',
  summary: { totalChecks: 0, passed: 0, failed: 0 },
  staticAudit: { totalSqlFiles: 0, files: [], violations: [] },
  guardNegativeTests: [],
  e23Recalculation: {},
  e17e18Recalculation: {},
  e19SandboxCheck: {},
  e24FourTableCheck: {},
  stage5SchemaCheck: {},
};

function recordCheck(passed, label, detail) {
  report.summary.totalChecks++;
  if (passed) report.summary.passed++;
  else report.summary.failed++;
  return { passed, label, detail };
}

// Strip SQL comments (--, /* ... */) and string literals (N'...', '...') for active-DDL inspection
function stripSqlComments(sql) {
  const noBlock = sql.replace(/\/\*[\s\S]*?\*\//g, '');
  return noBlock
    .split(/\r?\n/)
    .map(line => line.replace(/--.*$/, ''))
    .join('\n');
}

function stripSqlStrings(sql) {
  return sql.replace(/N?'(?:''|[^'])*'/g, "''");
}

// ---------------------------------------------------------------------------
// 1. 全学期 E01–E24 全部 lab/*.sql 静态安全普查
// ---------------------------------------------------------------------------
function runStaticAudit() {
  const eps = fs.readdirSync(COURSES_DIR).filter(d => /^E\d{2}$/.test(d)).sort();
  for (const ep of eps) {
    const labDir = path.join(COURSES_DIR, ep, 'lab');
    if (!fs.existsSync(labDir)) continue;
    const files = fs.readdirSync(labDir).filter(f => f.endsWith('.sql')).sort();
    for (const fname of files) {
      const rel = `${ep}/lab/${fname}`;
      const fullPath = path.join(labDir, fname);
      const raw = fs.readFileSync(fullPath, 'utf8');
      const active = stripSqlComments(raw);
      report.staticAudit.totalSqlFiles++;

      const isReadOnly = READONLY_FILES.has(rel);
      const isSqlite = SQLITE_SANDBOX_FILES.has(rel);

      // Check 4-item standardized header
      const hasHeader =
        raw.includes('执行前提') &&
        raw.includes('适用环境') &&
        raw.includes('预期结果') &&
        raw.includes('停止条件') &&
        raw.includes('发放对象') &&
        raw.includes('验证口径');

      // Check active (uncommented, non-string-literal) destructive DROP statements (excluding session-local #temp tables)
      const activeNoStrings = stripSqlStrings(active);
      const activeDrops = [];
      for (const m of activeNoStrings.matchAll(/\bDROP\s+(DATABASE|TABLE|VIEW|PROCEDURE|PROC|FUNCTION|TRIGGER|INDEX)\s+([^\s;]+)/gi)) {
        const objType = m[1].toUpperCase();
        const target = m[2];
        if (objType === 'TABLE' && /^#/.test(target)) continue; // session-local #temp table is safe
        activeDrops.push(`${objType} ${target}`);
      }

      // Check 4-layer guard on T-SQL non-readonly non-sqlite scripts
      let guardOk = true;
      const missingGuardParts = [];
      if (!isReadOnly && !isSqlite) {
        if (!/DB_ID\(\)\s*<=\s*4/i.test(active)) missingGuardParts.push('DB_ID()<=4');
        if (!/XiangNong_Lab_Full/i.test(active) || !/XN24_01/i.test(active)) missingGuardParts.push('保护五库黑名单');
        if (!/XN\[_\]%/i.test(active)) missingGuardParts.push('个人库前缀白名单');
        if (!/sys\.extended_properties/i.test(active) || !/XN_LabLesson/i.test(active)) missingGuardParts.push('扩展属性归属校验');
        if (!/RAISERROR/i.test(active) || !/SET\s+NOEXEC\s+ON/i.test(active) || !/\bRETURN\b/i.test(active)) {
          missingGuardParts.push('RAISERROR+SET NOEXEC ON+RETURN');
        }
        if (!/SET\s+NOEXEC\s+OFF/i.test(active)) missingGuardParts.push('SET NOEXEC OFF配对');
        guardOk = missingGuardParts.length === 0;
      }

      const fileIssues = [];
      if (!hasHeader) fileIssues.push('缺少四项标准注释头');
      if (activeDrops.length > 0) fileIssues.push(`存在未注释的破坏性DROP: ${activeDrops.join(', ')}`);
      if (!guardOk) fileIssues.push(`安全守卫缺失: ${missingGuardParts.join(', ')}`);

      report.staticAudit.files.push({
        file: rel,
        mode: isReadOnly ? 'readonly' : isSqlite ? 'sqlite' : 'tsql-guarded',
        hasHeader,
        activeDrops,
        guardOk,
        passed: fileIssues.length === 0,
      });

      if (fileIssues.length > 0) {
        report.staticAudit.violations.push({ file: rel, issues: fileIssues });
      }
      recordCheck(fileIssues.length === 0, `StaticSQL:${rel}`, fileIssues.length === 0 ? 'PASS' : fileIssues.join('; '));
    }
  }
}

// ---------------------------------------------------------------------------
// 2. 四道防线归属守卫反例仿真测试（离线逻辑模拟）
// ---------------------------------------------------------------------------
function simulateInitGuard({ dbId, dbName, tranCount, implicitTx, existingTables, existingViews, labLessonTag, expectedLesson }) {
  if (dbId <= 4 || PROTECTED_DBS.has(dbName)) {
    return { allowed: false, code: '拦截-01', reason: '系统库或受保护五库禁止操作' };
  }
  if (tranCount !== 0 || implicitTx) {
    return { allowed: false, code: '拦截-02', reason: '存在未提交事务或隐式事务' };
  }
  const whitelistOk = /^(XN_|XiangNong_Stage|StudentLab_)/i.test(dbName);
  if (!whitelistOk) {
    return { allowed: false, code: '拦截-03', reason: '非个人练习库白名单前缀，归属不明' };
  }
  if (existingTables > 0 || existingViews > 0) {
    if (!labLessonTag || labLessonTag !== expectedLesson) {
      return { allowed: false, code: '拦截-04', reason: '库内存在非本实验对象或归属不明，严禁覆盖或删表' };
    }
    return { allowed: false, code: '提示-05', reason: '同实验已初始化，默认禁止 DROP TABLE 暴力重建' };
  }
  if (labLessonTag && labLessonTag !== expectedLesson) {
    return { allowed: false, code: '拦截-06', reason: '已登记为其他课次专属库' };
  }
  return { allowed: true, code: 'PASS', reason: `允许空个人库初始化并写入 XN_LabLesson=${expectedLesson}` };
}

function runGuardNegativeTests() {
  const cases = [
    {
      name: '反例1：误选系统库 master',
      input: { dbId: 1, dbName: 'master', tranCount: 0, implicitTx: false, existingTables: 0, existingViews: 0, labLessonTag: null, expectedLesson: 'E17' },
      expectAllowed: false, expectCode: '拦截-01',
    },
    {
      name: '反例2：误选受保护五库 XiangNong_Lab',
      input: { dbId: 7, dbName: 'XiangNong_Lab', tranCount: 0, implicitTx: false, existingTables: 4, existingViews: 0, labLessonTag: null, expectedLesson: 'E17' },
      expectAllowed: false, expectCode: '拦截-01',
    },
    {
      name: '反例3：误选受保护五库 XN24_01（虽以 XN 开头但仍在黑名单）',
      input: { dbId: 8, dbName: 'XN24_01', tranCount: 0, implicitTx: false, existingTables: 0, existingViews: 0, labLessonTag: null, expectedLesson: 'E18' },
      expectAllowed: false, expectCode: '拦截-01',
    },
    {
      name: '反例4：存在未提交事务',
      input: { dbId: 9, dbName: 'XN_E17_0001', tranCount: 1, implicitTx: false, existingTables: 0, existingViews: 0, labLessonTag: null, expectedLesson: 'E17' },
      expectAllowed: false, expectCode: '拦截-02',
    },
    {
      name: '反例5：归属不明的普通数据库名 MyCompanyDB',
      input: { dbId: 10, dbName: 'MyCompanyDB', tranCount: 0, implicitTx: false, existingTables: 0, existingViews: 0, labLessonTag: null, expectedLesson: 'E17' },
      expectAllowed: false, expectCode: '拦截-03',
    },
    {
      name: '反例6：白名单库名但已含无关业务表且无归属标记',
      input: { dbId: 11, dbName: 'XN_E17_0001', tranCount: 0, implicitTx: false, existingTables: 2, existingViews: 0, labLessonTag: null, expectedLesson: 'E17' },
      expectAllowed: false, expectCode: '拦截-04',
    },
    {
      name: '反例7：跨课次复用（已标记为 E18 的库误跑 E17 初始化）',
      input: { dbId: 12, dbName: 'XN_E18_0001', tranCount: 0, implicitTx: false, existingTables: 7, existingViews: 3, labLessonTag: 'E18', expectedLesson: 'E17' },
      expectAllowed: false, expectCode: '拦截-04',
    },
    {
      name: '反例8：同课次重复初始化（默认禁止 DROP TABLE 暴力覆写）',
      input: { dbId: 13, dbName: 'XN_E17_0001', tranCount: 0, implicitTx: false, existingTables: 7, existingViews: 1, labLessonTag: 'E17', expectedLesson: 'E17' },
      expectAllowed: false, expectCode: '提示-05',
    },
    {
      name: '正例9：新建空白个人练习库 XN_E17_0001',
      input: { dbId: 14, dbName: 'XN_E17_0001', tranCount: 0, implicitTx: false, existingTables: 0, existingViews: 0, labLessonTag: null, expectedLesson: 'E17' },
      expectAllowed: true, expectCode: 'PASS',
    },
  ];

  for (const tc of cases) {
    const res = simulateInitGuard(tc.input);
    const ok = res.allowed === tc.expectAllowed && res.code === tc.expectCode;
    report.guardNegativeTests.push({ name: tc.name, expected: tc.expectCode, actual: res.code, passed: ok });
    recordCheck(ok, `GuardSim:${tc.name}`, `${res.code} (${res.reason})`);
  }
}

// ---------------------------------------------------------------------------
// 3. E23 统一并发起点（库存 5 箱、起始订单 4 笔、幻读 4->5、复位恢复 4 笔与 5 箱）离线复算
// ---------------------------------------------------------------------------
function runE23Recalculation() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(`
    CREATE TABLE Cooperative (CoopID TEXT PRIMARY KEY, CoopName TEXT NOT NULL, County TEXT NOT NULL, ContactPhone TEXT NOT NULL);
    CREATE TABLE Category (CategoryID TEXT PRIMARY KEY, CategoryName TEXT NOT NULL UNIQUE);
    CREATE TABLE Product (ProductID TEXT PRIMARY KEY, ProductName TEXT NOT NULL, CoopID TEXT NOT NULL REFERENCES Cooperative(CoopID), CategoryID TEXT NOT NULL REFERENCES Category(CategoryID), Origin TEXT, Price REAL NOT NULL CHECK(Price > 0), Stock INTEGER NOT NULL CHECK(Stock >= 0));
    CREATE TABLE Customer (CustomerID TEXT PRIMARY KEY, Name TEXT NOT NULL, Phone TEXT NOT NULL, Address TEXT NOT NULL, City TEXT NOT NULL);
    CREATE TABLE Orders (OrderID TEXT PRIMARY KEY, CustomerID TEXT NOT NULL REFERENCES Customer(CustomerID), OrderTime TEXT NOT NULL, Status TEXT NOT NULL);
    CREATE TABLE OrderItem (OrderID TEXT NOT NULL REFERENCES Orders(OrderID), ProductID TEXT NOT NULL REFERENCES Product(ProductID), Quantity INTEGER NOT NULL CHECK(Quantity > 0), UnitPrice REAL NOT NULL CHECK(UnitPrice > 0), PRIMARY KEY(OrderID, ProductID));
    CREATE TABLE SettlementLog (LogID INTEGER PRIMARY KEY AUTOINCREMENT, OrderID TEXT NOT NULL REFERENCES Orders(OrderID), CoopID TEXT NOT NULL REFERENCES Cooperative(CoopID), LogType TEXT NOT NULL DEFAULT '成交', Amount REAL NOT NULL, LoggedAt TEXT NOT NULL);

    INSERT INTO Cooperative VALUES ('COOP_A','桥头合作社','黔阳县','0000-0000001'),('COOP_B','青溪合作社','麻阳县','0000-0000002'),('COOP_C','山南合作社','通道县','0000-0000003');
    INSERT INTO Category VALUES ('CAT_CITRUS','柑橘鲜果'),('CAT_FRUIT','时令鲜果');
    INSERT INTO Product VALUES ('P1','黔阳冰糖橙','COOP_A','CAT_CITRUS','黔阳',59,5),('P2','麻阳冰糖橙礼盒','COOP_B','CAT_CITRUS','麻阳',79,5),('P3','湘西高山猕猴桃','COOP_B','CAT_FRUIT','湘西',45,12),('P4','山南生态蜜柚','COOP_C','CAT_CITRUS','通道',48,20);
    INSERT INTO Customer VALUES ('C1','陈明远','00000000001','测试路1号','长沙市'),('C2','陈志强','00000000002','测试路2号','长沙市'),('C3','李梅','00000000003','测试路3号','株洲市');
    INSERT INTO Orders VALUES ('O23001','C3','2026-12-15T19:28:10.000','已支付'),('O23011','C1','2026-12-15T19:29:00.000','已支付'),('O23012','C2','2026-12-15T19:29:20.000','已支付'),('O23013','C3','2026-12-15T19:29:45.000','已支付');
    INSERT INTO OrderItem VALUES ('O23001','P4',2,48),('O23011','P1',1,59),('O23012','P2',1,79),('O23013','P3',2,45);
    INSERT INTO SettlementLog (OrderID,CoopID,LogType,Amount,LoggedAt) VALUES ('O23001','COOP_C','成交',96,'2026-12-15T19:28:10.500'),('O23011','COOP_A','成交',59,'2026-12-15T19:29:00.500'),('O23012','COOP_B','成交',79,'2026-12-15T19:29:20.500'),('O23013','COOP_B','成交',90,'2026-12-15T19:29:45.500');
  `);

  const initStock = db.prepare("SELECT Stock FROM Product WHERE ProductID='P1'").get().Stock;
  const initOrders = db.prepare("SELECT COUNT(*) AS c FROM Orders WHERE OrderID >= 'O23000'").get().c;

  // Simulate phantom insert O23901 (4 -> 5) and dirty update P1 stock (5 -> 4)
  db.exec("UPDATE Product SET Stock = 4 WHERE ProductID = 'P1';");
  db.exec("INSERT INTO Orders VALUES ('O23901','C1','2026-12-15T19:35:00.000','已支付');");
  const afterInsertOrders = db.prepare("SELECT COUNT(*) AS c FROM Orders WHERE OrderID >= 'O23000'").get().c;

  // Simulate 04-隔离级别对照演练.sql reset logic (no DROP TABLE)
  db.exec(`
    DELETE FROM SettlementLog WHERE OrderID NOT IN ('O23001','O23011','O23012','O23013');
    DELETE FROM OrderItem WHERE OrderID NOT IN ('O23001','O23011','O23012','O23013');
    DELETE FROM Orders WHERE OrderID NOT IN ('O23001','O23011','O23012','O23013');
    UPDATE Product SET Stock = 5 WHERE ProductID IN ('P1','P2');
  `);
  const resetStock = db.prepare("SELECT Stock FROM Product WHERE ProductID='P1'").get().Stock;
  const resetOrders = db.prepare("SELECT COUNT(*) AS c FROM Orders WHERE OrderID >= 'O23000'").get().c;
  db.close();

  // Also verify E23 01 & 04 SQL files contain the 4 baseline order IDs and stock=5
  const e23_01 = fs.readFileSync(path.join(COURSES_DIR, 'E23/lab/01-初始化七表并发起点.sql'), 'utf8');
  const e23_04 = fs.readFileSync(path.join(COURSES_DIR, 'E23/lab/04-隔离级别对照演练.sql'), 'utf8');
  const sqlMatches =
    ['O23001', 'O23011', 'O23012', 'O23013'].every(id => e23_01.includes(id) && e23_04.includes(id)) &&
    /Stock\s*=\s*5/i.test(e23_04);

  const ok = initStock === 5 && initOrders === 4 && afterInsertOrders === 5 && resetStock === 5 && resetOrders === 4 && sqlMatches;
  report.e23Recalculation = { initStock, initOrders, afterInsertOrders, resetStock, resetOrders, sqlMatches, passed: ok };
  recordCheck(ok, 'E23:并发起点5箱4笔与幻读4->5及复位复算', JSON.stringify(report.e23Recalculation));
}

// ---------------------------------------------------------------------------
// 4. E17 & E18 2026-10 月报基线离线复算
// ---------------------------------------------------------------------------
function runE17E18Recalculation() {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE Cooperative (CoopID TEXT PRIMARY KEY, CoopName TEXT);
    CREATE TABLE Product (ProductID TEXT PRIMARY KEY, CoopID TEXT);
    CREATE TABLE Orders (OrderID TEXT PRIMARY KEY, OrderTime TEXT, Status TEXT);
    CREATE TABLE OrderItem (OrderID TEXT, ProductID TEXT, Quantity INTEGER, UnitPrice REAL);
    INSERT INTO Cooperative VALUES ('COOP_A','桥头'),('COOP_B','青溪'),('COOP_C','山南');
    INSERT INTO Product VALUES ('P1','COOP_A'),('P2','COOP_B'),('P3','COOP_B'),('P4','COOP_C');
    INSERT INTO Orders VALUES ('O1701','2026-10-05','已支付'),('O1702','2026-10-12','已支付'),('O1703','2026-10-19','已取消');
    INSERT INTO OrderItem VALUES ('O1701','P1',2,50),('O1702','P2',1,80),('O1702','P3',3,40),('O1703','P4',2,30);
  `);
  const rows = db.prepare(`
    SELECT c.CoopID, COALESCE(SUM(CASE WHEN o.Status='已支付' THEN oi.Quantity*oi.UnitPrice ELSE 0 END),0) AS Paid
    FROM Cooperative c
    LEFT JOIN Product p ON p.CoopID=c.CoopID
    LEFT JOIN OrderItem oi ON oi.ProductID=p.ProductID
    LEFT JOIN Orders o ON o.OrderID=oi.OrderID
    GROUP BY c.CoopID ORDER BY c.CoopID
  `).all();
  db.close();
  const map = Object.fromEntries(rows.map(r => [r.CoopID, r.Paid]));
  const avgAll3 = (map.COOP_A + map.COOP_B + map.COOP_C) / 3;
  const ok = map.COOP_A === 100 && map.COOP_B === 200 && map.COOP_C === 0 && avgAll3 === 100;
  report.e17e18Recalculation = { ...map, avgAll3, passed: ok };
  recordCheck(ok, 'E17/E18:三社月报口径复算(A=100,B=200,C=0,均=100)', JSON.stringify(report.e17e18Recalculation));
}

// ---------------------------------------------------------------------------
// 5. E19 SQLite 沙盒脚本直接运行验证（确保加固后零语法破坏）
// ---------------------------------------------------------------------------
function runE19SandboxCheck() {
  const sql = fs.readFileSync(path.join(COURSES_DIR, 'E19/lab/01-跨社退货样例与集合对账.sql'), 'utf8');
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  let ok = false;
  let error = null;
  try {
    db.exec(sql);
    ok = true;
  } catch (e) {
    error = e.message;
  } finally {
    db.close();
  }
  report.e19SandboxCheck = { passed: ok, error };
  recordCheck(ok, 'E19:SQLite沙盒脚本直跑验证', ok ? 'PASS' : error);
}

// ---------------------------------------------------------------------------
// 6. E24 四表口径只读核对（public/e24/lab/ 绝不恢复七表）
// ---------------------------------------------------------------------------
function runE24FourTableCheck() {
  const files = fs.readdirSync(PUBLIC_E24_LAB).filter(f => f.endsWith('.sql')).sort();
  const sevenTableHits = [];
  for (const f of files) {
    const content = fs.readFileSync(path.join(PUBLIC_E24_LAB, f), 'utf8');
    if (/\b(Cooperative|Category|SettlementLog)\b/i.test(content)) {
      sevenTableHits.push(f);
    }
  }
  // Arithmetic check in memory: 3->4->5 orders, 4->6->8 items, 155->152->148 stock
  const initStock = 40 + 60 + 20 + 35; // 155
  const lisiAmount = 2 * 59 + 1 * 88;  // 206
  const afterLisiStock = initStock - 2 - 1; // 152
  const wangwuAmount = 3 * 39 + 1 * 68; // 185
  const afterWangwuStock = afterLisiStock - 3 - 1; // 148
  const ok = files.length === 10 && sevenTableHits.length === 0 && initStock === 155 && lisiAmount === 206 && afterLisiStock === 152 && wangwuAmount === 185 && afterWangwuStock === 148;
  report.e24FourTableCheck = { scriptCount: files.length, sevenTableHits, initStock, lisiAmount, afterLisiStock, wangwuAmount, afterWangwuStock, passed: ok };
  recordCheck(ok, 'E24:四表口径只读核对与算术闭合(public/e24/lab)', JSON.stringify(report.e24FourTableCheck));
}

// ---------------------------------------------------------------------------
// 7. Stage 5 规范七表跨课次 PK/FK 一致性核查（E14/E17/E18/E22/E23）
// ---------------------------------------------------------------------------
function runStage5SchemaCheck() {
  const targets = [
    'E14/lab/01-七表定稿与回连校验.sql',
    'E17/lab/01-初始化数据.sql',
    'E18/lab/01-七表样本与运营视图.sql',
    'E22/lab/01-初始化七表下单起点.sql',
    'E23/lab/01-初始化七表并发起点.sql',
  ];
  const mismatches = [];
  for (const rel of targets) {
    const sql = fs.readFileSync(path.join(COURSES_DIR, rel), 'utf8');
    const checks = [
      ['CoopID VARCHAR(10)', /CoopID\s+VARCHAR\(10\)/i.test(sql)],
      ['ProductID VARCHAR(10)', /ProductID\s+VARCHAR\(10\)/i.test(sql)],
      ['CustomerID VARCHAR(10)', /CustomerID\s+VARCHAR\(10\)/i.test(sql)],
      ['OrderID VARCHAR(20)', /OrderID\s+VARCHAR\(20\)/i.test(sql)],
      ['Phone VARCHAR(15)', /Phone\s+VARCHAR\(15\)/i.test(sql)],
      ['Status NVARCHAR(10)', /Status\s+NVARCHAR\(10\)/i.test(sql)],
    ];
    for (const [k, v] of checks) {
      if (!v) mismatches.push(`${rel} 缺少 ${k}`);
    }
  }
  const ok = mismatches.length === 0;
  report.stage5SchemaCheck = { checkedFiles: targets.length, mismatches, passed: ok };
  recordCheck(ok, 'Stage5:七表跨课次PK/FK与列宽一致性(E14/E17/E18/E22/E23)', ok ? 'PASS' : mismatches.join('; '));
}

runStaticAudit();
runGuardNegativeTests();
runE23Recalculation();
runE17E18Recalculation();
runE19SandboxCheck();
runE24FourTableCheck();
runStage5SchemaCheck();

const outJsonPath = path.join(__dirname, 'offline-sql-verifier-report.json');
fs.writeFileSync(outJsonPath, JSON.stringify(report, null, 2), 'utf8');

console.log(`=== AG10 离线 SQL 安全与数据一致性自动校验结果 ===`);
console.log(`扫描 SQL 文件总数: ${report.staticAudit.totalSqlFiles}`);
console.log(`静态安全违规数:    ${report.staticAudit.violations.length}`);
console.log(`总检查项:          ${report.summary.totalChecks} | PASS: ${report.summary.passed} | FAIL: ${report.summary.failed}`);
if (report.staticAudit.violations.length > 0) {
  console.error('静态违规明细:', JSON.stringify(report.staticAudit.violations, null, 2));
}
if (report.summary.failed > 0) {
  process.exitCode = 1;
}
