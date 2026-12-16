#!/usr/bin/env node
/**
 * 第 16 课（E16）《实验四 · 简单查询》单课离线自检与 SQLite 沙盒实算脚本
 * 零外部 npm 依赖；绝不连接真实 SQL Server，绝不触碰受保护五库。
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const COURSE_DIR = path.resolve(__dirname, '..');
const SWARM_ROOT = path.resolve(COURSE_DIR, '..', '..');

let passed = 0;
const failures = [];

function assert(cond, msg) {
  if (cond) {
    passed += 1;
  } else {
    failures.push(msg);
  }
}

function readJson(relPath) {
  const full = path.join(COURSE_DIR, relPath);
  const raw = fs.readFileSync(full, 'utf8').replace(/^\uFEFF/, '');
  return JSON.parse(raw);
}

// 1. 19 项必备文件与目录检查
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
  'tests/verify-e16.mjs',
  'lab/01-初始化七表与E16单表样本.sql',
  'lab/02-单表查询标准参考与反例对照.sql',
  'lab/signed-coops-readonly.json',
  'student/任务书.md',
  'student/单表查询实操记录单.md',
  'student/月报核对回信模板.md',
];

for (const f of requiredFiles) {
  const full = path.join(COURSE_DIR, f);
  assert(fs.existsSync(full), `缺失文件: ${f}`);
  if (fs.existsSync(full)) {
    const stat = fs.statSync(full);
    assert(stat.size > 120, `文件过短(${stat.size}B): ${f}`);
  }
}

// 2. 元数据与 COMMON_IDS.json 精确对齐
const commonIds = JSON.parse(
  fs.readFileSync(path.join(SWARM_ROOT, 'standards', 'COMMON_IDS.json'), 'utf8'),
);
const e16Ref = commonIds.episodes.find((e) => e.id === 'E16');
const lesson = readJson('lesson.json');
const objectives = readJson('objectives.json');
const timeline = readJson('timeline.json');
const story = readJson('story.json');
const dialogue = readJson('dialogue.json');
const mail = readJson('mail.json');
const im = readJson('im.json');
const events = readJson('events.json');
const interactions = readJson('interactions.json');
const acceptance = readJson('acceptance.json');
const manifest = readJson('assets/asset-manifest.json');

assert(lesson.episodeId === 'E16' && lesson.lessonNo === 16, 'lesson.json 课次编号错误');
assert(JSON.stringify(lesson.tickets) === JSON.stringify(e16Ref.tickets), 'lesson.json 工单不匹配 COMMON_IDS');
assert(
  JSON.stringify(lesson.knowledgePoints) === JSON.stringify(e16Ref.knowledgeIds),
  'lesson.json K 号集合不匹配 COMMON_IDS',
);
assert(lesson.stageId === e16Ref.stageId && lesson.act === e16Ref.act, 'lesson.json 阶段/幕次不匹配');
assert(lesson.room === '机房' && lesson.calendarFormat === '实验', 'lesson.json 场地或类型不匹配');
assert(lesson.durationMinutes === 90 && lesson.periods === 2, 'lesson.json 学时/时长错误');
assert(lesson.environment.requiresRealSqlServerInPreview === false, '预览不可要求真实 SQL Server');

// 2.5 AG10 互动组件契约与师生隔离白名单核验
const pw = interactions.primaryWidget;
assert(pw.widgetType === 'e16_single_table_null_lab', 'interactions.json widgetType 必须为 E16 专属 e16_single_table_null_lab');
assert(pw.executionMode === '[沙盒实时计算]' && pw.verificationLabel === '[沙盒实时计算]', 'interactions.json 必须明确标定 [沙盒实时计算]');
assert(pw.episodeBinding?.episodeId === 'E16', 'interactions.json episodeBinding 必须锁定为 E16');
const wl = acceptance.isolationBoundary?.studentPackageWhitelist || [];
assert(wl.includes('./student-handbook.md'), 'studentPackageWhitelist 必须包含 ./student-handbook.md');
assert(!wl.includes('./handbook.md'), 'studentPackageWhitelist 不可包含 ./handbook.md');
assert(JSON.stringify(lesson.studentPackageWhitelist) === JSON.stringify(wl), 'lesson.json 与 acceptance.json studentPackageWhitelist 必须一致');

// 3. 90 分钟 = 45 + 45 硬核验
assert(timeline.totalMinutes === 90 && timeline.bufferMinutes >= 5, 'timeline 总时长或缓冲不达标');
assert(Array.isArray(timeline.sections) && timeline.sections.length === 2, 'timeline 必须为 2 节');
let grandSum = 0;
for (const sec of timeline.sections) {
  const sum = sec.segments.reduce((a, s) => a + s.durationMinutes, 0);
  assert(sec.durationMinutes === 45 && sum === 45, `第 ${sec.sectionNo} 节时长合计(${sum})不等于 45`);
  grandSum += sum;
}
assert(grandSum === 90, `全课分段时长合计(${grandSum})不等于 90`);

// 4. 不强迫犯错、固定犯错归属、IM 过期丢弃、跨课记忆审核
const proactiveCount = story.acts
  .flatMap((a) => a.branches || [])
  .filter((b) => b.isStudentProactiveCatch === true).length;
assert(proactiveCount >= 1, 'story.json 至少包含 1 个 isStudentProactiveCatch: true 分支');
assert(story.heroPerspectiveRules.mistakeAttributionFixed === true, '犯错归属必须固定');
for (const m of im.messages) {
  assert(
    m.interruptible === true &&
      m.expirePolicy?.dropOnLessonSwitch === true &&
      m.expirePolicy?.dropOnRerun === true &&
      m.expirePolicy?.dropOnReset === true,
    `IM ${m.msgId} 过期丢弃策略不完整`,
  );
}
for (const ev of events.events) {
  assert(
    ev.memoryWriteRule.requiresTeacherConfirm === true &&
      ev.memoryWriteRule.revokeOnRollback === true,
    `事件 ${ev.eventId} 班级记忆规则不合规范`,
  );
}

// 5. 相对路径与资产存在性核验
for (const att of mail.inbox.flatMap((m) => m.attachments || [])) {
  if (att.relativePath) {
    assert(fs.existsSync(path.resolve(COURSE_DIR, att.relativePath)), `邮件附件路径缺失: ${att.relativePath}`);
  }
}
for (const a of manifest.assets) {
  assert(
    fs.existsSync(path.resolve(COURSE_DIR, 'assets', a.relativePath)),
    `asset-manifest 路径缺失: ${a.relativePath}`,
  );
  assert(
    fs.existsSync(path.resolve(COURSE_DIR, a.courseRelativePath)),
    `asset-manifest courseRelativePath 缺失: ${a.courseRelativePath}`,
  );
}
assert(
  fs.existsSync(path.resolve(COURSE_DIR, story.opening.page1.visualRef)),
  `story opening visualRef 缺失: ${story.opening.page1.visualRef}`,
);

// 6. 师生隔离、反占位符、反绝对路径与保护库红线扫描
const forbiddenPlaceholders = /后续补充|此处填写|待补充|\bTODO\b|\bTBD\b|占位内容/;
const absPathRegex = /[A-Za-z]:\\|file:\/\//;
const protectedDbWriteRegex = /\b(USE|DROP\s+DATABASE|ALTER\s+DATABASE)\s+\[?(XiangNong_Lab|XiangNong_Lab_Full|XiangNong_Lab_Diff|XiangNong_Lab_Time|XN24_01)\]?\b/i;

function walk(dir) {
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

for (const full of walk(COURSE_DIR)) {
  const rel = path.relative(COURSE_DIR, full).replace(/\\/g, '/');
  const text = fs.readFileSync(full, 'utf8');
  if (rel !== 'tests/verify-e16.mjs') {
    assert(!forbiddenPlaceholders.test(text), `检测到占位词: ${rel}`);
    assert(!absPathRegex.test(text), `检测到绝对路径: ${rel}`);
    assert(!protectedDbWriteRegex.test(text), `检测到触碰受保护五库指令: ${rel}`);
  }
  if (rel.startsWith('student/')) {
    for (const kw of acceptance.isolationBoundary.forbiddenInStudent) {
      assert(!text.includes(kw), `student/ 目录泄露禁用词(${kw}): ${rel}`);
    }
  }
}

// 7. 离线内存 SQLite 沙盒实算全部 11 组查询与反例（标注【沙盒实算】，严禁冒充 SQL Server 实测）
const pyScript = `
import sqlite3, json

conn = sqlite3.connect(":memory:")
cur = conn.cursor()
cur.execute("PRAGMA foreign_keys = ON;")

cur.executescript("""
CREATE TABLE Cooperative (CoopID TEXT PRIMARY KEY, CoopName TEXT NOT NULL, County TEXT NOT NULL, ContactPhone TEXT NOT NULL);
CREATE TABLE Category (CategoryID TEXT PRIMARY KEY, CategoryName TEXT NOT NULL UNIQUE);
CREATE TABLE Product (ProductID TEXT PRIMARY KEY, ProductName TEXT NOT NULL, CoopID TEXT NOT NULL REFERENCES Cooperative(CoopID), CategoryID TEXT NOT NULL REFERENCES Category(CategoryID), Origin TEXT NULL, Price REAL NOT NULL CHECK (Price > 0), Stock INTEGER NOT NULL CHECK (Stock >= 0));
CREATE TABLE Customer (CustomerID TEXT PRIMARY KEY, CustomerName TEXT NOT NULL, Phone TEXT NOT NULL, City TEXT NOT NULL);
CREATE TABLE Orders (OrderID TEXT PRIMARY KEY, CustomerID TEXT NOT NULL REFERENCES Customer(CustomerID), CoopID TEXT NOT NULL REFERENCES Cooperative(CoopID), OrderDate TEXT NOT NULL, OrderAmount REAL NOT NULL CHECK (OrderAmount > 0), Status TEXT NOT NULL, DispatchNote TEXT NULL);

INSERT INTO Cooperative VALUES
('COOP_A','桥头合作社','黔阳县','0745-0000001'),
('COOP_B','青溪合作社','麻阳县','0745-0000002'),
('COOP_C','山南合作社','通道县','0745-0000003');

INSERT INTO Category VALUES ('FR','鲜果'),('DR','果干');

INSERT INTO Product VALUES
('P1','黔阳冰糖橙','COOP_A','FR','黔阳',50.00,40),
('P2','麻阳冰糖橙礼盒','COOP_B','FR','麻阳',80.00,25),
('P3','湘西高山猕猴桃','COOP_B','FR','永顺',40.00,60),
('P4','山南生态蜜柚','COOP_C','FR','通道',60.00,30),
('P5','黔阳脐橙尝鲜装','COOP_A','FR',NULL,50.00,15),
('P6','湘南红心橙干','COOP_A','DR',NULL,35.00,0);

INSERT INTO Customer VALUES
('C1','陈明远','00000000001','长沙市'),
('C2','陈志强','00000000002','株洲市'),
('C3','李梅','00000000003','湘潭市');

INSERT INTO Orders VALUES
('O1601','C1','COOP_A','2026-10-03',60.00,'已支付','已出库'),
('O1602','C2','COOP_A','2026-10-08',40.00,'已支付','已出库'),
('O1603','C1','COOP_B','2026-10-10',120.00,'已支付','已出库'),
('O1604','C3','COOP_B','2026-10-14',80.00,'已支付',NULL),
('O1605','C2','COOP_C','2026-10-19',60.00,'已取消','客户取消'),
('O1606','C3','COOP_A','2026-10-21',150.00,'待支付',NULL),
('O1607','C1','COOP_B','2026-10-25',50.00,'已退款','售后退回'),
('O1608','C2','COOP_A','2026-09-28',90.00,'已支付','上月已结');
""")

res = {}
res["q1_oct_paid"] = cur.execute("SELECT OrderID, CoopID, OrderAmount FROM Orders WHERE Status='已支付' AND OrderDate >= '2026-10-01' AND OrderDate < '2026-11-01' ORDER BY OrderDate ASC, OrderID ASC").fetchall()
res["q1_no_date_bug"] = cur.execute("SELECT OrderID, OrderAmount FROM Orders WHERE Status='已支付' ORDER BY OrderDate ASC").fetchall()
res["q2_oct_abnormal"] = cur.execute("SELECT OrderID, Status, OrderAmount FROM Orders WHERE OrderDate >= '2026-10-01' AND OrderDate < '2026-11-01' AND Status IN ('待支付','已取消','已退款') ORDER BY OrderAmount DESC, OrderID ASC").fetchall()
res["q3_between_40_60"] = cur.execute("SELECT ProductID, Price FROM Product WHERE Price BETWEEN 40 AND 60 ORDER BY Price ASC, ProductID ASC").fetchall()
res["q3_open_40_60"] = cur.execute("SELECT ProductID, Price FROM Product WHERE Price > 40 AND Price < 60 ORDER BY ProductID ASC").fetchall()
res["q4_distinct_coops"] = [r[0] for r in cur.execute("SELECT DISTINCT CoopID FROM Product ORDER BY CoopID ASC").fetchall()]
res["q5_top3_equiv"] = cur.execute("SELECT ProductID, Price FROM Product ORDER BY Price DESC, ProductID ASC LIMIT 3").fetchall()
res["q6_eq_null"] = cur.execute("SELECT ProductID FROM Product WHERE Origin = NULL").fetchall()
res["q6_is_null"] = [r[0] for r in cur.execute("SELECT ProductID FROM Product WHERE Origin IS NULL ORDER BY ProductID ASC").fetchall()]
res["q7_like_cheng"] = [r[0] for r in cur.execute("SELECT ProductID FROM Product WHERE ProductName LIKE '%橙%' ORDER BY ProductID ASC").fetchall()]
res["q7_like_bingtang"] = [r[0] for r in cur.execute("SELECT ProductID FROM Product WHERE ProductName LIKE '%冰糖橙%' ORDER BY ProductID ASC").fetchall()]
res["q8_prod_counts"] = list(cur.execute("SELECT COUNT(*), COUNT(Origin) FROM Product").fetchone())
res["q8_order_counts"] = list(cur.execute("SELECT COUNT(*), COUNT(DispatchNote) FROM Orders").fetchone())
res["q9_group_basic"] = cur.execute("SELECT CoopID, COUNT(*), SUM(OrderAmount) FROM Orders WHERE Status='已支付' AND OrderDate >= '2026-10-01' AND OrderDate < '2026-11-01' GROUP BY CoopID ORDER BY CoopID ASC").fetchall()
res["q10_where_ge_100"] = cur.execute("SELECT CoopID, COUNT(*), SUM(OrderAmount) FROM Orders WHERE Status='已支付' AND OrderDate >= '2026-10-01' AND OrderDate < '2026-11-01' AND OrderAmount >= 100 GROUP BY CoopID ORDER BY CoopID ASC").fetchall()
res["q10_having_ge_100"] = cur.execute("SELECT CoopID, COUNT(*), SUM(OrderAmount) FROM Orders WHERE Status='已支付' AND OrderDate >= '2026-10-01' AND OrderDate < '2026-11-01' GROUP BY CoopID HAVING SUM(OrderAmount) >= 100 ORDER BY CoopID ASC").fetchall()
res["q10_having_gt_100"] = cur.execute("SELECT CoopID, COUNT(*), SUM(OrderAmount) FROM Orders WHERE Status='已支付' AND OrderDate >= '2026-10-01' AND OrderDate < '2026-11-01' GROUP BY CoopID HAVING SUM(OrderAmount) > 100 ORDER BY CoopID ASC").fetchall()
res["q11_prod_migration"] = cur.execute("SELECT CoopID, COUNT(*), ROUND(AVG(Price), 2), SUM(CASE WHEN Stock = 0 THEN 1 ELSE 0 END) FROM Product GROUP BY CoopID HAVING COUNT(*) >= 2 AND AVG(Price) <= 65 ORDER BY CoopID ASC").fetchall()
print(json.dumps(res, ensure_ascii=False))
`;

const rawSandbox = execFileSync('python', ['-X', 'utf8', '-c', pyScript], { encoding: 'utf8' });
const sb = JSON.parse(rawSandbox);

assert(sb.q1_oct_paid.length === 4, `Q1 10月已支付行数应为4，实际${sb.q1_oct_paid.length}`);
assert(sb.q1_oct_paid.reduce((s, r) => s + r[2], 0) === 300, 'Q1 10月已支付总额应为300');
assert(sb.q1_no_date_bug.length === 5 && sb.q1_no_date_bug.reduce((s, r) => s + r[1], 0) === 390, 'Q1反例无日期应为5行390元');
assert(sb.q2_oct_abnormal.length === 3 && sb.q2_oct_abnormal[0][0] === 'O1606', 'Q2 10月异常单应为3笔且首行为O1606(150)');
assert(sb.q3_between_40_60.length === 4 && sb.q3_open_40_60.length === 2, 'Q3 BETWEEN(4行) vs 开区间(2行)不符');
assert(JSON.stringify(sb.q4_distinct_coops) === JSON.stringify(['COOP_A', 'COOP_B', 'COOP_C']), 'Q4 DISTINCT 应返回3社');
assert(JSON.stringify(sb.q5_top3_equiv) === JSON.stringify([['P2', 80], ['P4', 60], ['P1', 50]]), 'Q5 TOP 3 排序结果不符');
assert(sb.q6_eq_null.length === 0, 'Q6反例 Origin=NULL 必须为 0 行');
assert(JSON.stringify(sb.q6_is_null) === JSON.stringify(['P5', 'P6']), 'Q6修正 Origin IS NULL 必须为 P5/P6');
assert(JSON.stringify(sb.q7_like_cheng) === JSON.stringify(['P1', 'P2', 'P5', 'P6']), 'Q7 LIKE %橙% 应为4款');
assert(JSON.stringify(sb.q7_like_bingtang) === JSON.stringify(['P1', 'P2']), 'Q7 LIKE %冰糖橙% 应为2款');
assert(JSON.stringify(sb.q8_prod_counts) === JSON.stringify([6, 4]), 'Q8 Product COUNT(*)=6 vs COUNT(Origin)=4 不符');
assert(JSON.stringify(sb.q8_order_counts) === JSON.stringify([8, 6]), 'Q8 Orders COUNT(*)=8 vs COUNT(DispatchNote)=6 不符');
assert(JSON.stringify(sb.q9_group_basic) === JSON.stringify([['COOP_A', 2, 100], ['COOP_B', 2, 200]]), 'Q9 基础分组应仅返回A=100、B=200两社');
assert(JSON.stringify(sb.q10_where_ge_100) === JSON.stringify([['COOP_B', 1, 120]]), 'Q10 WHERE>=100 应仅返回COOP_B=120');
assert(JSON.stringify(sb.q10_having_ge_100) === JSON.stringify([['COOP_A', 2, 100], ['COOP_B', 2, 200]]), 'Q10 HAVING>=100 应返回A=100、B=200');
assert(JSON.stringify(sb.q10_having_gt_100) === JSON.stringify([['COOP_B', 2, 200]]), 'Q10 HAVING>100 应仅返回B=200');
assert(
  JSON.stringify(sb.q11_prod_migration) === JSON.stringify([['COOP_A', 3, 45, 1], ['COOP_B', 2, 60, 0]]),
  'Q11 Product 分组迁移结果不符',
);

if (failures.length > 0) {
  console.error(`E16 VERIFY FAILED (${failures.length} errors, ${passed} passed):`);
  for (const f of failures) console.error('  - ' + f);
  process.exit(1);
}

console.log(`E16 VERIFY PASS: ${passed}/${passed} checks passed (包含内存 SQLite 沙盒 18 项查询与反例实算全闭合；T-SQL TOP 与 SSMS 实机运行标注【尚待机房验证】).`);
