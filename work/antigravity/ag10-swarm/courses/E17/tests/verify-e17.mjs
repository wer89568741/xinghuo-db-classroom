#!/usr/bin/env node
/**
 * E17《实验五 · 高级查询》（消失的第三家合作社）离线自检与沙盒复算脚本
 * 零外部依赖（Node.js >= 20，可选调用本机 python3 内置 sqlite3 进行真 SQL 内存沙盒复算，绝不连接真实 SQL Server）
 *
 * 运行方式：
 *   node work/antigravity/ag10-swarm/courses/E17/tests/verify-e17.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const COURSE_DIR = path.resolve(__dirname, '..');

const results = [];
function check(name, passed, detail) {
  results.push({ name, passed: Boolean(passed), detail });
  const icon = passed ? 'PASS' : 'FAIL';
  console.log(`[${icon}] ${name}: ${detail}`);
}

function readJson(relPath) {
  const full = path.join(COURSE_DIR, relPath);
  const raw = fs.readFileSync(full, 'utf8');
  return JSON.parse(raw);
}

// 1. 检查 19 项必选结构齐备且非空
const requiredFiles = [
  'lesson.json',
  'objectives.json',
  'timeline.json',
  'story.json',
  'dialogue.json',
  'mail.json',
  'im.json',
  'events.json',
  'interactions.json',
  'acceptance.json',
  'handbook.md',
  'teaching-plan.md',
  'teacher-runbook.md',
  'animation-storyboard.md',
  'HANDOFF.md',
  'assets/asset-manifest.json',
  'tests/verify-e17.mjs',
  'lab/synthetic-dataset.json',
  'lab/01-初始化数据.sql',
  'lab/02-内连接150元对比.sql',
  'lab/03-外连接WHERE过滤陷阱反例.sql',
  'lab/04-正确外连接与子查询100元口径.sql',
  'lab/05-核对脚本.sql',
  'student/实验五-学生独立实验指导书.md',
  'student/口径对比记录表.md',
  'student/县里月报说明模板.md',
  'student/2026-10-签约名单与合成订单快照.json',
];
const missingFiles = requiredFiles.filter((f) => {
  const p = path.join(COURSE_DIR, f);
  return !fs.existsSync(p) || fs.statSync(p).size === 0;
});
check(
  '01-交付物完整性',
  missingFiles.length === 0,
  missingFiles.length === 0 ? `全部 ${requiredFiles.length} 项文件存在且非空` : `缺失或空文件: ${missingFiles.join(', ')}`
);

// 2. 校验 lesson.json 映射与 K 号边界（K175 核心，K089/K090 仅回顾非自动先修）
const lesson = readJson('lesson.json');
const kCoreOk =
  lesson.episodeId === 'E17' &&
  lesson.lessonNo === 17 &&
  Array.isArray(lesson.tickets) &&
  lesson.tickets.length === 1 &&
  lesson.tickets[0] === 'T06' &&
  Array.isArray(lesson.knowledgePoints) &&
  lesson.knowledgePoints.length === 1 &&
  lesson.knowledgePoints[0] === 'K175' &&
  Array.isArray(lesson.reviewKnowledgePoints) &&
  lesson.reviewKnowledgePoints.includes('K089') &&
  lesson.reviewKnowledgePoints.includes('K090') &&
  !(lesson.prerequisites?.knowledge || []).includes('K089') &&
  !(lesson.prerequisites?.knowledge || []).includes('K090');
check(
  '02-课次工单与K号边界',
  kCoreOk,
  `tickets=${JSON.stringify(lesson.tickets)}, core=${JSON.stringify(lesson.knowledgePoints)}, review=${JSON.stringify(lesson.reviewKnowledgePoints)}, prereqK=${JSON.stringify(lesson.prerequisites?.knowledge)}`
);

// 3. 校验 timeline.json 严格 45+45=90 分钟 + 缓冲 + 精简 + 断网
const timeline = readJson('timeline.json');
const s1Sum = (timeline.sections?.[0]?.segments || []).reduce((a, b) => a + Number(b.durationMinutes || 0), 0);
const s2Sum = (timeline.sections?.[1]?.segments || []).reduce((a, b) => a + Number(b.durationMinutes || 0), 0);
const tlOk =
  timeline.totalMinutes === 90 &&
  s1Sum === 45 &&
  s2Sum === 45 &&
  timeline.bufferMinutes >= 5 &&
  Boolean(timeline.behindSchedulePlan?.minimumCorePath) &&
  Boolean(timeline.offlineFallback?.continuitySteps);
check('03-90分钟节奏闭合', tlOk, `s1=${s1Sum}, s2=${s2Sum}, total=${s1Sum + s2Sum}, buffer=${timeline.bufferMinutes}`);

// 4. 校验 story.json 两页开场、主动识破支线与固定犯错归属
const story = readJson('story.json');
const hasProactiveBranch = (story.acts || []).some((act) =>
  (act.branches || []).some((b) => b.isStudentProactiveCatch === true)
);
const storyOk =
  Boolean(story.opening?.page1?.hookQuestion) &&
  Boolean(story.opening?.page2?.coreBusinessProblem) &&
  hasProactiveBranch &&
  story.heroPerspectiveRules?.mistakeAttributionFixed === true;
check('04-剧情开场与主动识破分支', storyOk, `proactiveBranch=${hasProactiveBranch}, mistakeFixed=${story.heroPerspectiveRules?.mistakeAttributionFixed}`);

// 5. 校验 im.json 可打断与三项过期丢弃全为 true
const im = readJson('im.json');
const imOk =
  Array.isArray(im.messages) &&
  im.messages.length >= 2 &&
  im.messages.every(
    (m) =>
      m.interruptible === true &&
      m.expirePolicy?.dropOnLessonSwitch === true &&
      m.expirePolicy?.dropOnRerun === true &&
      m.expirePolicy?.dropOnReset === true
  );
check('05-IM可打断与过期丢弃', imOk, `messages=${im.messages?.length}, allStrictExpire=${imOk}`);

// 6. 校验 student/ 严格隔离（不含教师解答、违禁词与 expected* 答案键）+ mail 附件白名单对齐 + 01 守卫 + 前置事件ID
const studentDir = path.join(COURSE_DIR, 'student');
const studentFiles = fs.readdirSync(studentDir).filter((f) => f.endsWith('.md') || f.endsWith('.json'));
const forbiddenRe = /(teacher-runbook|教师走课单|完整教师参考解|教师专用参考答案|WITH\s+MonthlyPaid\s+AS|SELECT\s+c\.CoopID[\s\S]*COALESCE|"expectedMetrics"|"expectedZeroCoops"|"expectedSoldAvg"|"expectedAllSignedAvg"|"alternateCrossCheckDataset")/i;
const leaked = [];
for (const f of studentFiles) {
  const txt = fs.readFileSync(path.join(studentDir, f), 'utf8');
  if (forbiddenRe.test(txt)) leaked.push(f);
}
const mail = readJson('mail.json');
const acceptance = readJson('acceptance.json');
const whitelist = new Set(acceptance.isolationBoundary?.studentPackageWhitelist || []);
const teacherOnly = new Set(acceptance.isolationBoundary?.teacherOnlyFiles || []);
const overlap = [...whitelist].filter((p) => teacherOnly.has(p));
const mailAttPaths = (mail.inbox || []).flatMap((m) => (m.attachments || []).map((a) => a.relativePath)).filter(Boolean);
const mailNotWhitelisted = mailAttPaths.filter((p) => !whitelist.has(p));
const mailHitsTeacher = mailAttPaths.filter((p) => teacherOnly.has(p));
const initSql = fs.readFileSync(path.join(COURSE_DIR, 'lab', '01-初始化数据.sql'), 'utf8');
const hasDbGuard =
  /DB_ID\(\)\s*<=\s*4/.test(initSql) &&
  /XiangNong_Lab/.test(initSql) &&
  /XN24_01/.test(initSql) &&
  /SET\s+NOEXEC\s+ON/i.test(initSql) &&
  /SET\s+NOEXEC\s+OFF/i.test(initSql);
const events = readJson('events.json');
const diagEvt = (events.events || []).find((e) => e.eventId === 'EVT_E17_WHERE_TRAP_DIAGNOSED');
const prereqOk =
  Array.isArray(diagEvt?.prerequisiteEvents) &&
  diagEvt.prerequisiteEvents.includes('EVT_E06_MISSING_COOP_DIFF') &&
  diagEvt.prerequisiteEvents.includes('EVT_E07_CANCELLED_COUNTEREXAMPLE') &&
  (events.events || []).some((e) => e.eventId === 'EVT_E17_REPORT_DENOMINATOR_FIX');
const isolationAndSafetyOk =
  leaked.length === 0 &&
  overlap.length === 0 &&
  whitelist.has('./student-handbook.md') &&
  !whitelist.has('./handbook.md') &&
  teacherOnly.has('./teacher-guide.md') &&
  mailNotWhitelisted.length === 0 &&
  mailHitsTeacher.length === 0 &&
  hasDbGuard &&
  prereqOk;
check(
  '06-师生隔离+邮件白名单+防误删守卫+跨课事件ID',
  isolationAndSafetyOk,
  `student扫描=${studentFiles.length}份(泄露=${leaked.length}), 白名单交集=${overlap.length}, studentHandbookInWhitelist=${whitelist.has('./student-handbook.md')}, teacherGuideIsolated=${teacherOnly.has('./teacher-guide.md')}, 邮件未入白名单=${mailNotWhitelisted.length}, 邮件命中教师区=${mailHitsTeacher.length}, dbGuard=${hasDbGuard}, prereqOk=${prereqOk}`
);

// 7. JS 纯算法复算主数据集（7表明细 -> 100/200/0 -> 150 vs 100）与交叉迁移数据集（122/0/207）
const ds = readJson('lab/synthetic-dataset.json');
const prodToCoop = new Map(ds.tables.Product.map((p) => [p.ProductID, p.CoopID]));
const orderMap = new Map(ds.tables.Orders.map((o) => [o.OrderID, o]));

const paidByCoop = new Map();
const cancelledByCoop = new Map();
for (const item of ds.tables.OrderItem) {
  const ord = orderMap.get(item.OrderID);
  const coopId = prodToCoop.get(item.ProductID);
  const line = item.Quantity * item.UnitPrice;
  if (ord.OrderTime.startsWith('2026-10')) {
    if (ord.Status === '已支付') {
      paidByCoop.set(coopId, (paidByCoop.get(coopId) || 0) + line);
    } else if (ord.Status === '已取消') {
      cancelledByCoop.set(coopId, (cancelledByCoop.get(coopId) || 0) + line);
    }
  }
}

const innerRows = ds.tables.Cooperative.filter((c) => paidByCoop.has(c.CoopID)).map((c) => ({
  id: c.CoopID,
  amount: paidByCoop.get(c.CoopID),
}));
const innerAvg = innerRows.reduce((s, r) => s + r.amount, 0) / innerRows.length;

const leftAllRows = ds.tables.Cooperative.map((c) => ({
  id: c.CoopID,
  amount: paidByCoop.get(c.CoopID) ?? 0,
}));
const leftAllAvg = leftAllRows.reduce((s, r) => s + r.amount, 0) / leftAllRows.length;
const zeroCoops = leftAllRows.filter((r) => r.amount === 0).map((r) => r.id);

const jsMathOk =
  innerRows.length === 2 &&
  innerAvg === 150 &&
  leftAllRows.length === 3 &&
  leftAllRows.find((r) => r.id === 'COOP_A')?.amount === 100 &&
  leftAllRows.find((r) => r.id === 'COOP_B')?.amount === 200 &&
  leftAllRows.find((r) => r.id === 'COOP_C')?.amount === 0 &&
  cancelledByCoop.get('COOP_C') === 60 &&
  leftAllAvg === 100 &&
  zeroCoops.join(',') === 'COOP_C';
check(
  '07-JS业务算术闭合复算（沙盒实算）',
  jsMathOk,
  `A=${paidByCoop.get('COOP_A')}, B=${paidByCoop.get('COOP_B')}, C=${paidByCoop.get('COOP_C') ?? 0}(取消=${cancelledByCoop.get('COOP_C')}), innerAvg=${innerAvg}, allAvg=${leftAllAvg}`
);

// 交叉集复算
const altMap = new Map(ds.tables.Cooperative.map((c) => [c.CoopID, 0]));
for (const o of ds.alternateCrossCheckDataset.MonthOrders) {
  if (o.OrderDate.startsWith('2026-10') && o.Status === '已支付') {
    altMap.set(o.CoopID, altMap.get(o.CoopID) + o.Amount);
  }
}
const altSold = [...altMap.values()].filter((v) => v > 0);
const altSoldAvg = altSold.reduce((a, b) => a + b, 0) / altSold.length;
const altAllAvg = Number(([...altMap.values()].reduce((a, b) => a + b, 0) / altMap.size).toFixed(2));
const altZero = [...altMap.entries()].filter(([, v]) => v === 0).map(([k]) => k);
const altOk =
  altMap.get('COOP_A') === 122 &&
  altMap.get('COOP_B') === 0 &&
  altMap.get('COOP_C') === 207 &&
  altSoldAvg === 164.5 &&
  altAllAvg === 109.67 &&
  altZero.join(',') === 'COOP_B';
check(
  '08-交叉迁移集复算（沙盒实算）',
  altOk,
  `A=${altMap.get('COOP_A')}, B=${altMap.get('COOP_B')}, C=${altMap.get('COOP_C')}, soldAvg=${altSoldAvg}, allAvg=${altAllAvg}, zero=${altZero.join(',')}`
);

// 9. 核对 interactions.json 配置、运行方式分类与 AG10-P1-003 零行分母=0 边界
const interactions = readJson('interactions.json');
const modes = interactions.primaryWidget?.config?.modes || [];
const mInner = modes.find((m) => m.id === 'inner_join');
const mTrap = modes.find((m) => m.id === 'left_join_where_trap');
const mCorrect = modes.find((m) => m.id === 'left_join_on_coalesce');
const zb = interactions.primaryWidget?.config?.zeroRowBoundary;
const fourStates = interactions.primaryWidget?.config?.fourStateDefinitions || [];
const intOk =
  interactions.primaryWidget?.widgetType === 'report_metric_comparator' &&
  interactions.primaryWidget?.executionMode === 'sandbox_realtime_compute' &&
  interactions.primaryWidget?.executionModeLabel === '[沙盒实时计算]' &&
  interactions.primaryWidget?.verificationLabel === '沙盒实算' &&
  mInner?.denominator === 2 &&
  mInner?.average === 150 &&
  mTrap?.denominator === 2 &&
  mTrap?.average === 150 &&
  mCorrect?.denominator === 3 &&
  mCorrect?.average === 100 &&
  mCorrect?.missingCoops?.length === 0 &&
  zb?.innerJoinExpected?.denominator === 0 &&
  zb?.innerJoinExpected?.average === null &&
  zb?.leftJoinWhereTrapExpected?.denominator === 0 &&
  zb?.leftJoinWhereTrapExpected?.average === null &&
  zb?.leftJoinOnCoalesceExpected?.denominator === 3 &&
  zb?.leftJoinOnCoalesceExpected?.average === 0 &&
  fourStates.length === 4;
check(
  '09-互动组件配置+实算分类+零行分母0边界',
  intOk,
  `widgetType=${interactions.primaryWidget?.widgetType}, mode=${interactions.primaryWidget?.executionMode}, zeroRowInnerDenom=${zb?.innerJoinExpected?.denominator}, zeroRowInnerAvg=${zb?.innerJoinExpected?.average}, fourStates=${fourStates.length}`
);

// 10. 离线 Python 内置 sqlite3 真实 SQL 内存沙盒复算（严禁连接 SQL Server，仅验证 SQL 关系语义）
const pyScript = `
import sqlite3, json, sys

conn = sqlite3.connect(':memory:')
cur = conn.cursor()
cur.executescript('''
PRAGMA foreign_keys = ON;
CREATE TABLE Cooperative (CoopID TEXT PRIMARY KEY, CoopName TEXT NOT NULL, County TEXT NOT NULL, ContactPhone TEXT NOT NULL);
CREATE TABLE Category (CategoryID TEXT PRIMARY KEY, CategoryName TEXT NOT NULL UNIQUE);
CREATE TABLE Product (ProductID TEXT PRIMARY KEY, ProductName TEXT NOT NULL, CoopID TEXT NOT NULL REFERENCES Cooperative(CoopID), CategoryID TEXT NOT NULL REFERENCES Category(CategoryID), Origin TEXT, Price REAL NOT NULL, Stock INTEGER NOT NULL);
CREATE TABLE Customer (CustomerID TEXT PRIMARY KEY, Name TEXT NOT NULL, Phone TEXT NOT NULL, Address TEXT NOT NULL, City TEXT NOT NULL);
CREATE TABLE Orders (OrderID TEXT PRIMARY KEY, CustomerID TEXT NOT NULL REFERENCES Customer(CustomerID), OrderTime TEXT NOT NULL, Status TEXT NOT NULL);
CREATE TABLE OrderItem (OrderID TEXT NOT NULL REFERENCES Orders(OrderID), ProductID TEXT NOT NULL REFERENCES Product(ProductID), Quantity INTEGER NOT NULL, UnitPrice REAL NOT NULL, PRIMARY KEY (OrderID, ProductID));

INSERT INTO Cooperative VALUES ('COOP_A','桥头合作社','黔阳县','0745-5550101'),('COOP_B','青溪合作社','麻阳县','0745-5550102'),('COOP_C','山南合作社','通道县','0745-5550103');
INSERT INTO Category VALUES ('CAT_01','柑橘与柚类'),('CAT_02','高山鲜果类');
INSERT INTO Product VALUES ('P1','黔阳冰糖橙','COOP_A','CAT_01','黔阳',50,20),('P2','麻阳冰糖橙礼盒','COOP_B','CAT_01','麻阳',80,15),('P3','湘西高山猕猴桃','COOP_B','CAT_02','湘西',40,30),('P4','山南生态蜜柚','COOP_C','CAT_01','通道',30,25);
INSERT INTO Customer VALUES ('C1','陈明远','0731-85550001','长沙','长沙市'),('C2','陈志强','0731-85550002','长沙','长沙市'),('C3','李梅','0731-85550003','株洲','株洲市');
INSERT INTO Orders VALUES ('O1701','C1','2026-10-05 09:30:00','已支付'),('O1702','C2','2026-10-12 14:15:00','已支付'),('O1703','C3','2026-10-19 16:40:00','已取消');
INSERT INTO OrderItem VALUES ('O1701','P1',2,50),('O1702','P2',1,80),('O1702','P3',3,40),('O1703','P4',2,30);
''')

# 1. INNER JOIN -> 2 rows, avg 150
inner = cur.execute('''
  SELECT c.CoopID, SUM(oi.Quantity * oi.UnitPrice)
  FROM Cooperative c
  INNER JOIN Product p ON c.CoopID = p.CoopID
  INNER JOIN OrderItem oi ON p.ProductID = oi.ProductID
  INNER JOIN Orders o ON oi.OrderID = o.OrderID
  WHERE o.Status = '已支付' AND o.OrderTime >= '2026-10-01' AND o.OrderTime < '2026-11-01'
  GROUP BY c.CoopID ORDER BY c.CoopID
''').fetchall()

# 2. LEFT JOIN + WHERE trap -> still 2 rows, avg 150
where_trap = cur.execute('''
  SELECT c.CoopID, SUM(oi.Quantity * oi.UnitPrice)
  FROM Cooperative c
  LEFT JOIN Product p ON c.CoopID = p.CoopID
  LEFT JOIN OrderItem oi ON p.ProductID = oi.ProductID
  LEFT JOIN Orders o ON oi.OrderID = o.OrderID
  WHERE o.Status = '已支付' AND o.OrderTime >= '2026-10-01' AND o.OrderTime < '2026-11-01'
  GROUP BY c.CoopID ORDER BY c.CoopID
''').fetchall()

# 3. 4-table chain naive ON + SUM(oi.*) bug -> COOP_C wrongly 60
chain_bug = cur.execute('''
  SELECT c.CoopID, COALESCE(SUM(oi.Quantity * oi.UnitPrice), 0)
  FROM Cooperative c
  LEFT JOIN Product p ON c.CoopID = p.CoopID
  LEFT JOIN OrderItem oi ON p.ProductID = oi.ProductID
  LEFT JOIN Orders o ON oi.OrderID = o.OrderID AND o.Status = '已支付'
  GROUP BY c.CoopID ORDER BY c.CoopID
''').fetchall()

# 4. Correct CTE + LEFT JOIN + COALESCE -> 3 rows (100, 200, 0), avg 100
correct_cte = cur.execute('''
  WITH MonthlyPaid AS (
    SELECT p.CoopID, SUM(oi.Quantity * oi.UnitPrice) AS PaidAmount
    FROM Orders o
    INNER JOIN OrderItem oi ON o.OrderID = oi.OrderID
    INNER JOIN Product p ON oi.ProductID = p.ProductID
    WHERE o.Status = '已支付' AND o.OrderTime >= '2026-10-01' AND o.OrderTime < '2026-11-01'
    GROUP BY p.CoopID
  )
  SELECT c.CoopID, COALESCE(m.PaidAmount, 0.0) AS PaidAmount
  FROM Cooperative c
  LEFT JOIN MonthlyPaid m ON c.CoopID = m.CoopID
  ORDER BY c.CoopID
''').fetchall()

# 5. NULL AVG trap (without COALESCE) -> AVG ignores NULL = 150
null_avg = cur.execute('''
  WITH MonthlyPaid AS (
    SELECT p.CoopID, SUM(oi.Quantity * oi.UnitPrice) AS PaidAmount
    FROM Orders o
    INNER JOIN OrderItem oi ON o.OrderID = oi.OrderID
    INNER JOIN Product p ON oi.ProductID = p.ProductID
    WHERE o.Status = '已支付' AND o.OrderTime >= '2026-10-01' AND o.OrderTime < '2026-11-01'
    GROUP BY p.CoopID
  )
  SELECT COUNT(*), COUNT(m.PaidAmount), AVG(m.PaidAmount), AVG(COALESCE(m.PaidAmount, 0.0))
  FROM Cooperative c
  LEFT JOIN MonthlyPaid m ON c.CoopID = m.CoopID
''').fetchone()

# 6. NOT EXISTS zero-sales vs never-ordered
zero_paid = [r[0] for r in cur.execute('''
  SELECT c.CoopID FROM Cooperative c
  WHERE NOT EXISTS (
    SELECT 1 FROM Product p
    INNER JOIN OrderItem oi ON p.ProductID = oi.ProductID
    INNER JOIN Orders o ON oi.OrderID = o.OrderID
    WHERE p.CoopID = c.CoopID AND o.Status = '已支付'
      AND o.OrderTime >= '2026-10-01' AND o.OrderTime < '2026-11-01'
  ) ORDER BY c.CoopID
''').fetchall()]

never_ordered = [r[0] for r in cur.execute('''
  SELECT c.CoopID FROM Cooperative c
  WHERE NOT EXISTS (
    SELECT 1 FROM Product p
    INNER JOIN OrderItem oi ON p.ProductID = oi.ProductID
    INNER JOIN Orders o ON oi.OrderID = o.OrderID
    WHERE p.CoopID = c.CoopID
      AND o.OrderTime >= '2026-10-01' AND o.OrderTime < '2026-11-01'
  ) ORDER BY c.CoopID
''').fetchall()]

# 7. AG10-P1-003 zero-row boundary in SQLite: when all orders are cancelled, INNER JOIN returns 0 rows (COUNT=0, AVG=NULL), while LEFT JOIN + COALESCE returns 3 rows (AVG=0.0)
cur.execute("UPDATE Orders SET Status = '已取消' WHERE Status = '已支付'")
zero_inner = cur.execute('''
  WITH Paid AS (
    SELECT c.CoopID, SUM(oi.Quantity * oi.UnitPrice) AS PaidAmount
    FROM Cooperative c
    INNER JOIN Product p ON c.CoopID = p.CoopID
    INNER JOIN OrderItem oi ON p.ProductID = oi.ProductID
    INNER JOIN Orders o ON oi.OrderID = o.OrderID
    WHERE o.Status = '已支付' AND o.OrderTime >= '2026-10-01' AND o.OrderTime < '2026-11-01'
    GROUP BY c.CoopID
  )
  SELECT COUNT(*), AVG(PaidAmount) FROM Paid
''').fetchone()

zero_left = cur.execute('''
  WITH MonthlyPaid AS (
    SELECT p.CoopID, SUM(oi.Quantity * oi.UnitPrice) AS PaidAmount
    FROM Orders o
    INNER JOIN OrderItem oi ON o.OrderID = oi.OrderID
    INNER JOIN Product p ON oi.ProductID = p.ProductID
    WHERE o.Status = '已支付' AND o.OrderTime >= '2026-10-01' AND o.OrderTime < '2026-11-01'
    GROUP BY p.CoopID
  )
  SELECT COUNT(*), AVG(COALESCE(m.PaidAmount, 0.0))
  FROM Cooperative c
  LEFT JOIN MonthlyPaid m ON c.CoopID = m.CoopID
''').fetchone()

print(json.dumps({
  "inner": inner,
  "where_trap": where_trap,
  "chain_bug": chain_bug,
  "correct_cte": correct_cte,
  "null_avg": list(null_avg),
  "zero_paid": zero_paid,
  "never_ordered": never_ordered,
  "zero_inner": list(zero_inner),
  "zero_left": list(zero_left)
}, ensure_ascii=False))
`;

const pyRun = spawnSync('python', ['-X', 'utf8', '-c', pyScript], { encoding: 'utf8' });
if (pyRun.status === 0 && pyRun.stdout.trim()) {
  const sqlRes = JSON.parse(pyRun.stdout.trim());
  const sqliteOk =
    sqlRes.inner.length === 2 &&
    sqlRes.where_trap.length === 2 &&
    sqlRes.chain_bug.find((r) => r[0] === 'COOP_C')?.[1] === 60 &&
    sqlRes.correct_cte.length === 3 &&
    sqlRes.correct_cte[0][1] === 100 &&
    sqlRes.correct_cte[1][1] === 200 &&
    sqlRes.correct_cte[2][1] === 0 &&
    sqlRes.null_avg[0] === 3 &&
    sqlRes.null_avg[1] === 2 &&
    sqlRes.null_avg[2] === 150 &&
    sqlRes.null_avg[3] === 100 &&
    sqlRes.zero_paid.join(',') === 'COOP_C' &&
    sqlRes.never_ordered.length === 0 &&
    sqlRes.zero_inner[0] === 0 &&
    sqlRes.zero_inner[1] === null &&
    sqlRes.zero_left[0] === 3 &&
    sqlRes.zero_left[1] === 0;
  check(
    '10-离线SQLite内存真SQL沙盒复算（含零行分母0边界，绝非SQL Server实测）',
    sqliteOk,
    `inner=${sqlRes.inner.length}行, whereTrap=${sqlRes.where_trap.length}行, chainBugC=${sqlRes.chain_bug[2][1]}, cte=${JSON.stringify(sqlRes.correct_cte)}, nullAvg=${sqlRes.null_avg[2]} vs coalesceAvg=${sqlRes.null_avg[3]}, zeroPaid=${sqlRes.zero_paid.join(',')}, zeroInner=${JSON.stringify(sqlRes.zero_inner)}, zeroLeft=${JSON.stringify(sqlRes.zero_left)}`
  );
} else {
  check('10-离线SQLite内存真SQL沙盒复算', false, `Python sqlite3 执行失败: ${pyRun.stderr || pyRun.error?.message}`);
}

const failedCount = results.filter((r) => !r.passed).length;
console.log(`\nSummary: ${results.length - failedCount}/${results.length} PASS`);
process.exit(failedCount === 0 ? 0 : 1);
