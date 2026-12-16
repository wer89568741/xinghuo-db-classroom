#!/usr/bin/env node
/**
 * E10《实验二 · 创建和管理数据库与表》（从零开始的建库生活）单课离线自检脚本
 *
 * 安全声明：
 * - 零外部 Node.js 依赖；调用本机 Python sqlite3 仅使用 :memory: 内存库进行沙盒实算。
 * - 严禁连接任何真实 SQL Server 实例或触碰任何本地受保护数据库。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const COURSE_DIR = path.resolve(__dirname, '..');

const REQUIRED_JSON = [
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
];

const REQUIRED_MD = [
  'handbook.md',
  'teaching-plan.md',
  'teacher-runbook.md',
  'animation-storyboard.md',
  'HANDOFF.md',
];

const REQUIRED_SQL = [
  'lab/00-机房环境与空库核对.sql',
  'lab/01-从空库建三表与合法基线.sql',
  'lab/02-保留数据增产地列与边界验算.sql',
  'lab/03-交换脚本反例与同库幂等复跑.sql',
  'lab/04-订单明细个人迁移参考与反例.sql',
];

const REQUIRED_STUDENT = [
  'student/E10-学生实验任务书.md',
  'student/E10-异库首跑与同库复跑记录单.md',
  'student/E10-实验二交接与订单明细迁移模板.md',
];

const checks = [];
const errors = [];

function pass(name, detail) {
  checks.push({ ok: true, name, detail });
}

function fail(name, detail) {
  checks.push({ ok: false, name, detail });
  errors.push(`[FAIL] ${name}: ${detail}`);
}

function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(COURSE_DIR, rel), 'utf8'));
}

// 1. 19 项交付物与子文件完整性
const missing = [];
for (const f of [...REQUIRED_JSON, ...REQUIRED_MD, ...REQUIRED_SQL, ...REQUIRED_STUDENT, 'assets/asset-manifest.json']) {
  const abs = path.join(COURSE_DIR, f);
  if (!fs.existsSync(abs) || fs.statSync(abs).size < 100) missing.push(f);
}
if (missing.length === 0) {
  pass('交付物完整性', '10 JSON + 5 MD + 5 SQL + 3 学生材料 + asset-manifest.json 全齐非空');
} else {
  fail('交付物完整性', `缺失或过短: ${missing.join(', ')}`);
}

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

// 2. 元数据与 K172 精确核对
if (
  lesson.episodeId === 'E10' &&
  lesson.lessonNo === 10 &&
  lesson.stageId === 'stage3' &&
  JSON.stringify(lesson.tickets) === JSON.stringify(['T04']) &&
  JSON.stringify(lesson.knowledgePoints) === JSON.stringify(['K172']) &&
  lesson.room === '机房' &&
  lesson.calendarFormat === '实验'
) {
  pass('课程元数据与K172映射', 'E10 / T04 / stage3 / K172 / 机房实验 精确一致');
} else {
  fail('课程元数据与K172映射', `元数据不符: ${JSON.stringify({ id: lesson.episodeId, tickets: lesson.tickets, k: lesson.knowledgePoints })}`);
}

// 3. 90 分钟节奏（45 + 45）与缓冲
const s1 = timeline.sections?.[0];
const s2 = timeline.sections?.[1];
const sum1 = (s1?.segments || []).reduce((a, x) => a + x.durationMinutes, 0);
const sum2 = (s2?.segments || []).reduce((a, x) => a + x.durationMinutes, 0);
if (
  timeline.totalMinutes === 90 &&
  s1?.durationMinutes === 45 &&
  s2?.durationMinutes === 45 &&
  sum1 === 45 &&
  sum2 === 45 &&
  timeline.bufferMinutes >= 5 &&
  timeline.behindSchedulePlan &&
  timeline.offlineFallback
) {
  pass('90分钟课堂节奏', `两节 45+45=90 分钟，buffer=${timeline.bufferMinutes} 分钟，含精简与断网兜底`);
} else {
  fail('90分钟课堂节奏', `sum1=${sum1}, sum2=${sum2}, buffer=${timeline.bufferMinutes}`);
}

// 4. 剧情两页开场、提前发现承接分支、固定犯错归属
const hasProactive = (story.acts || []).some((act) =>
  (act.branches || []).some((b) => b.isStudentProactiveCatch === true)
);
if (
  story.opening?.page1 &&
  story.opening?.page2 &&
  hasProactive &&
  story.heroPerspectiveRules?.mistakeAttributionFixed === true
) {
  pass('剧情与选角规则', '两页开场齐备，含提前发现平滑承接分支，mistakeAttributionFixed=true');
} else {
  fail('剧情与选角规则', `opening/proactive=${hasProactive}/fixed=${story.heroPerspectiveRules?.mistakeAttributionFixed}`);
}

// 5. IM 可打断过期丢弃 & Events 教师确认与回退撤销
const imOk = (im.messages || []).every(
  (m) =>
    m.interruptible === true &&
    m.expirePolicy?.dropOnLessonSwitch === true &&
    m.expirePolicy?.dropOnRerun === true &&
    m.expirePolicy?.dropOnReset === true
);
const evtOk = (events.events || []).every(
  (e) =>
    e.memoryWriteRule?.requiresTeacherConfirm === true &&
    e.memoryWriteRule?.revokeOnRollback === true
);
if (imOk && evtOk) {
  pass('IM过期策略与班级记忆规则', `${im.messages.length} 条 IM 与 ${events.events.length} 条事件全部合规`);
} else {
  fail('IM过期策略与班级记忆规则', `imOk=${imOk}, evtOk=${evtOk}`);
}

// 6. 相对路径物理存在校验（asset-manifest + mail + acceptance）
const brokenPaths = [];
function checkRel(baseDir, rel) {
  if (!rel || typeof rel !== 'string') return;
  if (/^[A-Za-z]:[\\/]/.test(rel) || rel.startsWith('file://')) {
    brokenPaths.push(`绝对路径:${rel}`);
    return;
  }
  const abs = path.resolve(baseDir, rel);
  if (!fs.existsSync(abs)) brokenPaths.push(`${rel} (from ${path.relative(COURSE_DIR, baseDir) || '.'})`);
}
for (const v of manifest.visualAssets || []) {
  if (v.relativePath) checkRel(path.join(COURSE_DIR, 'assets'), v.relativePath);
  for (const f of v.files || []) checkRel(path.join(COURSE_DIR, 'assets'), f);
}
for (const s of [...(manifest.labScripts || []), ...(manifest.studentMaterials || [])]) {
  checkRel(path.join(COURSE_DIR, 'assets'), s.relativePath);
}
for (const m of mail.inbox || []) {
  for (const a of m.attachments || []) checkRel(COURSE_DIR, a.relativePath);
}
for (const d of acceptance.deliverables || []) checkRel(COURSE_DIR, d.relativePath);
const EXTERNAL_OWNED = new Set(['./student-handbook.md', './teacher-guide.md']);
for (const w of acceptance.isolationBoundary?.studentPackageWhitelist || []) {
  if (!EXTERNAL_OWNED.has(w)) checkRel(COURSE_DIR, w);
}
for (const t of acceptance.isolationBoundary?.teacherOnlyFiles || []) {
  if (!EXTERNAL_OWNED.has(t)) checkRel(COURSE_DIR, t);
}
if (brokenPaths.length === 0) {
  pass('相对路径与资产核验', '全部视觉资产、SQL 脚本与学生材料相对路径物理存在且无绝对路径');
} else {
  fail('相对路径与资产核验', brokenPaths.join('; '));
}

// 6B. AG10-P1-004 专项断言 & studentPackageWhitelist 隔离核验
const pw = interactions.primaryWidget || {};
const actions = pw.config?.actions || [];
const checkAct = actions.find((a) => a.actionId === 'check_tables');
const alterAct = actions.find((a) => a.actionId === 'alter_add_origin');
const backfillAct = actions.find((a) => a.actionId === 'backfill_origin');
const whitelist = acceptance.isolationBoundary?.studentPackageWhitelist || [];
const teacherFiles = acceptance.isolationBoundary?.teacherOnlyFiles || [];
const p1004Ok =
  pw.widgetType === 'ddl_schema_evolution_lab' &&
  pw.executionMode === '[沙盒实时计算]' &&
  checkAct &&
  checkAct.mutatesSchema === false &&
  checkAct.grantsStepCompletion === false &&
  checkAct.cannotClaimOriginAdded === true &&
  alterAct &&
  alterAct.mutatesSchema === true &&
  backfillAct &&
  backfillAct.mutatesData === true &&
  pw.config?.instructionalGuide?.executionMode === '[教学模拟与预设推演]';
if (p1004Ok) {
  pass('AG10-P1-004状态机分离校验', 'ddl_schema_evolution_lab 严格拆分 check_tables(只读不标完成) / alter_add_origin / backfill_origin，且明确区分沙盒实时计算与教学模拟');
} else {
  fail('AG10-P1-004状态机分离校验', `widgetType=${pw.widgetType}, executionMode=${pw.executionMode}, checkAct=${Boolean(checkAct)}, alterAct=${Boolean(alterAct)}`);
}
const wlOk =
  whitelist.includes('./student-handbook.md') &&
  !whitelist.includes('./handbook.md') &&
  !whitelist.includes('./teacher-runbook.md') &&
  !whitelist.includes('./teacher-guide.md') &&
  teacherFiles.includes('./teacher-guide.md');
if (wlOk) {
  pass('学生包白名单隔离校验', 'studentPackageWhitelist 含 ./student-handbook.md 且零教师文件泄露');
} else {
  fail('学生包白名单隔离校验', `whitelist=${JSON.stringify(whitelist)}`);
}

// 7. 师生隔离、零占位符、零隐私泄露扫描
const studentViolations = [];
const studentDir = path.join(COURSE_DIR, 'student');
for (const fname of fs.readdirSync(studentDir)) {
  const content = fs.readFileSync(path.join(studentDir, fname), 'utf8');
  for (const bad of ['teacher-runbook', '教师走课单', '完整教师参考解', '教师专用参考解', '04-订单明细个人迁移参考与反例']) {
    if (content.includes(bad)) studentViolations.push(`${fname} 含禁词 ${bad}`);
  }
}
const hygieneIssues = [];
const placeholders = ['TODO', 'TBD', '待补充', '后续补充', '此处填写', '占位内容'];
const absRe = /(?:^|[\s"'`(])[A-Za-z]:\\/;
const phoneRe = /(?<!\d)1[3-9]\d{9}(?!\d)/;
function walk(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(full);
    else if (ent.name !== 'verify-e10.mjs') {
      const txt = fs.readFileSync(full, 'utf8');
      for (const ph of placeholders) {
        if (txt.includes(ph)) hygieneIssues.push(`${ent.name} 含占位符 ${ph}`);
      }
      if (absRe.test(txt)) hygieneIssues.push(`${ent.name} 含盘符绝对路径`);
      if (phoneRe.test(txt)) hygieneIssues.push(`${ent.name} 含疑似真实手机号`);
    }
  }
}
walk(COURSE_DIR);
if (studentViolations.length === 0 && hygieneIssues.length === 0) {
  pass('师生隔离与安全清洁扫描', 'student/ 零教师答案泄露，全目录零占位符/零绝对路径/零真实隐私');
} else {
  fail('师生隔离与安全清洁扫描', [...studentViolations, ...hygieneIssues].join('; '));
}

// 8. 离线 Python SQLite 内存沙盒实算（对齐 src/demo/lab.ts 全部 6 组 + OrderItem 迁移）
const pyScript = `
import sqlite3, json

def seed(conn, customers_first=True):
    conn.execute("PRAGMA foreign_keys = ON;")
    assert conn.execute("PRAGMA foreign_keys;").fetchone()[0] == 1
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS Product (
            ProductID TEXT PRIMARY KEY,
            ProductName TEXT NOT NULL,
            Stock INTEGER NOT NULL CHECK (Stock >= 0)
        );
        CREATE TABLE IF NOT EXISTS Customer (CustomerID TEXT PRIMARY KEY);
        CREATE TABLE IF NOT EXISTS Orders (
            OrderID INTEGER PRIMARY KEY,
            CustomerID TEXT NOT NULL REFERENCES Customer(CustomerID)
        );
        INSERT INTO Product (ProductID, ProductName, Stock)
        VALUES ('P1', '黔阳冰糖橙', 5) ON CONFLICT(ProductID) DO NOTHING;
    """)
    if customers_first:
        conn.execute("INSERT INTO Customer VALUES ('C1'),('C2') ON CONFLICT(CustomerID) DO NOTHING;")
    try:
        conn.execute("INSERT INTO Orders VALUES (1,'C1'),(2,'C2'),(3,'C1'),(4,'C2') ON CONFLICT(OrderID) DO NOTHING;")
        return True
    except sqlite3.IntegrityError:
        return False

def counts(conn):
    return [
        conn.execute("SELECT COUNT(*) FROM Product").fetchone()[0],
        conn.execute("SELECT COUNT(*) FROM Customer").fetchone()[0],
        conn.execute("SELECT COUNT(*) FROM Orders").fetchone()[0],
    ]

# (a) build: wrong order rejected, right order succeeds -> 1/2/4
c_bad = sqlite3.connect(":memory:")
assert seed(c_bad, False) is False
assert counts(c_bad) == [1, 0, 0]
c_bad.close()

c_ok = sqlite3.connect(":memory:")
assert seed(c_ok, True) is True
assert counts(c_ok) == [1, 2, 4]

# (b) alter: add column without fill -> NULL; fill -> 黔阳; counts still 1/2/4 & stock=5
c_ok.execute("ALTER TABLE Product ADD Origin TEXT;")
assert c_ok.execute("SELECT Stock, Origin FROM Product WHERE ProductID='P1'").fetchone() == (5, None)
c_ok.execute("UPDATE Product SET Origin='黔阳' WHERE ProductID='P1' AND Origin IS NULL;")
assert c_ok.execute("SELECT Stock, Origin FROM Product WHERE ProductID='P1'").fetchone() == (5, '黔阳')
assert counts(c_ok) == [1, 2, 4]

# (c) peer: idempotent rerun on SAME DB stays 1/2/4, Stock=5, Origin='黔阳'
assert seed(c_ok, True) is True
cols = [r[1] for r in c_ok.execute("PRAGMA table_info('Product')").fetchall()]
if "Origin" not in cols:
    c_ok.execute("ALTER TABLE Product ADD Origin TEXT;")
c_ok.execute("UPDATE Product SET Origin='黔阳' WHERE ProductID='P1' AND Origin IS NULL;")
assert counts(c_ok) == [1, 2, 4]
assert c_ok.execute("SELECT Stock, Origin FROM Product WHERE ProductID='P1'").fetchone() == (5, '黔阳')

# (d) boundaries: -5 rejected, 0 & 8 ok, C999 rejected, C1 ok
for val, expect_ok in [(-5, False), (0, True), (8, True)]:
    c_t = sqlite3.connect(":memory:")
    seed(c_t, True)
    ok = True
    try:
        c_t.execute("UPDATE Product SET Stock=? WHERE ProductID='P1'", (val,))
    except sqlite3.IntegrityError:
        ok = False
    assert ok == expect_ok
    expected_stock = val if expect_ok else 5
    assert c_t.execute("SELECT Stock FROM Product WHERE ProductID='P1'").fetchone()[0] == expected_stock
    c_t.close()

for cid, expect_ok, exp_cnt in [('C999', False, 4), ('C1', True, 5)]:
    c_t = sqlite3.connect(":memory:")
    seed(c_t, True)
    ok = True
    try:
        c_t.execute("INSERT INTO Orders VALUES (5, ?)", (cid,))
    except sqlite3.IntegrityError:
        ok = False
    assert ok == expect_ok
    assert c_t.execute("SELECT COUNT(*) FROM Orders").fetchone()[0] == exp_cnt
    c_t.close()

# (e) OrderItem personal migration: valid ok, Qty=0 rejected, P999 rejected
c_ok.execute("""
    CREATE TABLE OrderItem (
        OrderID INTEGER NOT NULL REFERENCES Orders(OrderID),
        ProductID TEXT NOT NULL REFERENCES Product(ProductID),
        Quantity INTEGER NOT NULL CHECK (Quantity > 0),
        PRIMARY KEY (OrderID, ProductID)
    );
""")
c_ok.execute("INSERT INTO OrderItem VALUES (1, 'P1', 2);")
for oid, pid, qty in [(2, 'P1', 0), (2, 'P999', 1)]:
    failed = False
    try:
        c_ok.execute("INSERT INTO OrderItem VALUES (?, ?, ?)", (oid, pid, qty))
    except sqlite3.IntegrityError:
        failed = True
    assert failed is True
assert c_ok.execute("SELECT COUNT(*) FROM OrderItem").fetchone()[0] == 1
c_ok.close()
print(json.dumps({"sandbox": "PASS", "verified": ["build", "alter", "peer_idempotent", "boundaries_5", "orderitem_3"]}))
`;

try {
  const out = execFileSync('python', ['-X', 'utf8', '-c', pyScript], { encoding: 'utf8' }).trim();
  const parsed = JSON.parse(out);
  if (parsed.sandbox === 'PASS') {
    pass('离线SQLite沙盒实算闭环', `build/alter/peer同库幂等/5组边界/OrderItem 3组全部实算闭合（绝非SQL Server实测）`);
  } else {
    fail('离线SQLite沙盒实算闭环', out);
  }
} catch (err) {
  fail('离线SQLite沙盒实算闭环', String(err.message || err));
}

// 汇总输出
for (const c of checks) {
  console.log(`${c.ok ? '[PASS]' : '[FAIL]'} ${c.name} — ${c.detail}`);
}
if (errors.length > 0) {
  console.error(`\nE10 自检失败（${errors.length} 项）`);
  process.exit(1);
}
console.log(`\nE10 自检全部通过：${checks.length}/${checks.length} PASS`);
