#!/usr/bin/env node
/**
 * E09《建库、建表、完整性与数据操作》单课离线自检脚本（零外部依赖）
 *
 * 检查内容：
 * 1. 19 项交付物与目录完整性检查（含 10 个核心 JSON、4+1 个 MD、lab/、student/、assets/、tests/）
 * 2. 精确 K 号集合（19 项：K068–K077、K157–K162、K078–K080）与双工单（T04、T05）核对
 * 3. timeline.json 严格 45 + 45 = 90 分钟、bufferMinutes >= 5、精简与断网方案校验
 * 4. story.json 两页开场、至少 1 个 isStudentProactiveCatch: true 分支、heroPerspectiveRules 校验
 * 5. im.json 全部可打断与过期三项全 true、events.json 教师确认与回退撤销校验
 * 6. 师生隔离与安全红线（student/ 禁入词、零绝对路径、零占位符、相对路径物理存在）
 * 7. 真实离线 SQLite 内存沙盒实算（通过 Node 内置或本机 Python sqlite3）：
 *    实算五组边界对照（-5 / 0 / 8 / C999 / C1）+ 反例 A（Stock > 0 误杀 0）+ 反例 D（删 C1 被外键拦截），
 *    并与 interactions.json 预期数字 100% 闭合核对！（严禁连接真实 SQL Server）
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

const EXPECTED_K_POINTS = [
  'K068', 'K069', 'K070', 'K071', 'K072', 'K073', 'K074', 'K075', 'K076', 'K077',
  'K157', 'K158', 'K159', 'K160', 'K161', 'K162',
  'K078', 'K079', 'K080',
];

const errors = [];
const checks = [];

function pass(name, detail) {
  checks.push({ ok: true, name, detail });
}

function fail(name, detail) {
  checks.push({ ok: false, name, detail });
  errors.push(`[FAIL] ${name}: ${detail}`);
}

function readJson(relPath) {
  const abs = path.join(COURSE_DIR, relPath);
  const raw = fs.readFileSync(abs, 'utf8');
  return JSON.parse(raw);
}

// 1. 文件与目录完整性
const missing = [];
for (const f of [...REQUIRED_JSON, ...REQUIRED_MD, 'assets/asset-manifest.json']) {
  const p = path.join(COURSE_DIR, f);
  if (!fs.existsSync(p) || fs.statSync(p).size === 0) missing.push(f);
}
for (const d of ['lab', 'student', 'assets', 'tests']) {
  const p = path.join(COURSE_DIR, d);
  if (!fs.existsSync(p) || !fs.statSync(p).isDirectory()) missing.push(`${d}/`);
}
for (const sql of [
  'lab/01-无约束反例.sql',
  'lab/02-加约束建表.sql',
  'lab/03-五组边界验证.sql',
  'lab/04-错误反例与恢复.sql',
]) {
  const p = path.join(COURSE_DIR, sql);
  if (!fs.existsSync(p) || fs.statSync(p).size < 200) missing.push(sql);
}
if (missing.length === 0) {
  pass('文件与目录完整性', '10 JSON + 5 MD + 4 SQL + student/ + assets/asset-manifest.json 全部齐备非空');
} else {
  fail('文件与目录完整性', `缺失或为空: ${missing.join(', ')}`);
}

// 2. 课程元数据与 K 号精确一致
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
const assetManifest = readJson('assets/asset-manifest.json');

const kSetActual = new Set(lesson.knowledgePoints || []);
const kMissing = EXPECTED_K_POINTS.filter((k) => !kSetActual.has(k));
const kExtra = [...kSetActual].filter((k) => !EXPECTED_K_POINTS.includes(k));
if (
  lesson.episodeId === 'E09' &&
  JSON.stringify(lesson.tickets) === JSON.stringify(['T04', 'T05']) &&
  kMissing.length === 0 &&
  kExtra.length === 0
) {
  pass('课程映射与19项K号核对', 'E09 跨 T04/T05，19 个 K 号零遗漏零编造');
} else {
  fail('课程映射与19项K号核对', `tickets=${JSON.stringify(lesson.tickets)}, 缺失=${kMissing}, 多余=${kExtra}`);
}

const objCoveredK = new Set(objectives.objectives.flatMap((o) => o.knowledgeIds));
const objMissingK = EXPECTED_K_POINTS.filter((k) => !objCoveredK.has(k));
if (objMissingK.length === 0) {
  pass('教学目标K号全覆盖', `objectives.json 共 ${objectives.objectives.length} 条目标覆盖全部 19 个 K 号`);
} else {
  fail('教学目标K号全覆盖', `未覆盖 K 号: ${objMissingK.join(', ')}`);
}

// 3. 90 分钟节奏（45 + 45）
const secSums = timeline.sections.map((s) => s.segments.reduce((acc, seg) => acc + seg.durationMinutes, 0));
const totalSegMin = secSums.reduce((a, b) => a + b, 0);
if (
  timeline.totalMinutes === 90 &&
  timeline.sections.length === 2 &&
  secSums[0] === 45 &&
  secSums[1] === 45 &&
  totalSegMin === 90 &&
  timeline.bufferMinutes >= 5 &&
  timeline.behindSchedulePlan?.timeSavedMinutes >= 5 &&
  timeline.offlineFallback?.localSubstitutes?.length >= 1
) {
  pass('90分钟课堂节奏', `两节时长 ${secSums[0]}+${secSums[1]}=${totalSegMin} 分钟，缓冲 ${timeline.bufferMinutes} 分钟，含精简与断网方案`);
} else {
  fail('90分钟课堂节奏', `实际两节时长=${secSums.join('+')}, total=${totalSegMin}`);
}

// 4. 剧情不强迫犯错、IM 过期策略、事件记忆确认
const proactiveBranches = story.acts.flatMap((a) => a.branches || []).filter((b) => b.isStudentProactiveCatch === true);
if (story.opening?.page1 && story.opening?.page2 && proactiveBranches.length >= 1 && story.heroPerspectiveRules?.mistakeAttributionFixed === true) {
  pass('剧情与不强迫犯错分支', `含两页开场与 ${proactiveBranches.length} 个提前识破承接分支，犯错归属锁定`);
} else {
  fail('剧情与不强迫犯错分支', '缺少两页开场、提前识破分支或 mistakeAttributionFixed');
}

const badIm = im.messages.filter(
  (m) =>
    m.interruptible !== true ||
    m.expirePolicy?.dropOnLessonSwitch !== true ||
    m.expirePolicy?.dropOnRerun !== true ||
    m.expirePolicy?.dropOnReset !== true
);
if (badIm.length === 0) {
  pass('IM可打断与过期策略', `全部 ${im.messages.length} 条 IM 消息均支持打断与切课/重跑/重置丢弃`);
} else {
  fail('IM可打断与过期策略', `${badIm.length} 条消息未满足可打断/过期策略`);
}

const badEvt = events.events.filter(
  (e) =>
    e.memoryWriteRule?.requiresTeacherConfirm !== true ||
    e.memoryWriteRule?.revokeOnRollback !== true ||
    !e.skipModeFallback?.injectedContext
);
if (badEvt.length === 0) {
  pass('事件记忆确认与跳课兼容', `全部 ${events.events.length} 个事件均受教师确认保护并支持跳课前情`);
} else {
  fail('事件记忆确认与跳课兼容', `${badEvt.length} 个事件缺少记忆保护或跳课兜底`);
}

// 5. 师生隔离、零占位符、零绝对路径与相对路径存在性
const allFiles = [];
function walk(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p);
    else allFiles.push(p);
  }
}
walk(COURSE_DIR);

const placeholderRe = /(后续补充|此处填写|待补充|占位内容|\bTODO\b|\bTBD\b)/;
const absPathRe = /([A-Za-z]:\\|file:\/\/\/)/;
const studentForbiddenRe = /(教师走课单|教师专用|完整参考解|教师参考解|标准答案|参考答案|teacher-runbook)/;
const phoneRe = /(?<!\d)1[3-9]\d{9}(?!\d)/;

const hygieneIssues = [];
for (const abs of allFiles) {
  const rel = path.relative(COURSE_DIR, abs).replace(/\\/g, '/');
  if (rel === 'tests/verify-e09.mjs') continue;
  const text = fs.readFileSync(abs, 'utf8');
  if (placeholderRe.test(text)) hygieneIssues.push(`${rel}: 检测到占位词`);
  if (absPathRe.test(text)) hygieneIssues.push(`${rel}: 检测到绝对路径`);
  if (phoneRe.test(text)) hygieneIssues.push(`${rel}: 检测到类手机号数字串`);
  if (rel.startsWith('student/') && studentForbiddenRe.test(text)) {
    hygieneIssues.push(`${rel}: student/ 中出现禁入敏感词`);
  }
}
if (hygieneIssues.length === 0) {
  pass('师生隔离与内容纯净度', `已扫描 ${allFiles.length - 1} 个文件：零占位符、零绝对路径、零手机号、student/ 零教师答案泄露`);
} else {
  fail('师生隔离与内容纯净度', hygieneIssues.join('; '));
}

// 校验 asset-manifest.json、mail.json、acceptance.json、story.json 中的相对路径均物理存在
const pathChecks = [];
function collectPaths(obj, baseDir) {
  if (!obj || typeof obj !== 'object') return;
  if (Array.isArray(obj)) {
    for (const x of obj) collectPaths(x, baseDir);
    return;
  }
  for (const [k, v] of Object.entries(obj)) {
    if ((k === 'relativePath' || k === 'visualRef') && typeof v === 'string') {
      pathChecks.push({ ref: v, resolved: path.resolve(baseDir, v) });
    } else if ((k === 'files' || k === 'studentPackageWhitelist' || k === 'teacherOnlyFiles') && Array.isArray(v)) {
      for (const s of v) {
        if (typeof s === 'string') pathChecks.push({ ref: s, resolved: path.resolve(baseDir, s) });
      }
    } else {
      collectPaths(v, baseDir);
    }
  }
}
collectPaths(assetManifest, path.join(COURSE_DIR, 'assets'));
collectPaths(mail, COURSE_DIR);
collectPaths(acceptance, COURSE_DIR);
collectPaths(story, COURSE_DIR);

const EXTERNAL_OWNED = new Set(['./student-handbook.md', './teacher-guide.md']);
const brokenPaths = pathChecks.filter((p) => !EXTERNAL_OWNED.has(p.ref) && !fs.existsSync(p.resolved));
if (brokenPaths.length === 0) {
  pass('相对路径物理存在性', `共校验 ${pathChecks.length} 条相对路径引用，全部物理存在（外部组独占文件单列）`);
} else {
  fail('相对路径物理存在性', `断链: ${brokenPaths.map((b) => b.ref).join(', ')}`);
}

// 5B. AG10 互动运行方式标注与学生包白名单隔离
const pw = interactions.primaryWidget || {};
const wl = acceptance.isolationBoundary?.studentPackageWhitelist || [];
const tf = acceptance.isolationBoundary?.teacherOnlyFiles || [];
if (
  pw.widgetType === 'constraint_contrast_lab' &&
  pw.executionMode === '[沙盒实时计算]' &&
  wl.includes('./student-handbook.md') &&
  !wl.includes('./handbook.md') &&
  !wl.includes('./teacher-runbook.md') &&
  !wl.includes('./teacher-guide.md') &&
  tf.includes('./teacher-guide.md')
) {
  pass('AG10运行方式与学生包白名单', 'constraint_contrast_lab 标注 [沙盒实时计算]，studentPackageWhitelist 含 ./student-handbook.md 且零泄露');
} else {
  fail('AG10运行方式与学生包白名单', `widgetType=${pw.widgetType}, mode=${pw.executionMode}, wl=${JSON.stringify(wl)}`);
}

// 6. 真实离线 SQLite 内存沙盒实算（Python sqlite3，零外部依赖、绝不连 SQL Server）
const pyScript = `
import json, sqlite3

def run_case(kind, guarded, sql):
    conn = sqlite3.connect(":memory:")
    cur = conn.cursor()
    cur.execute("PRAGMA foreign_keys = ON;")
    has_check = (kind == "order") or guarded
    has_fk = (kind == "stock") or guarded
    check_sql = "CONSTRAINT CK_Product_Stock CHECK (Stock >= 0)" if has_check else ""
    fk_sql = "REFERENCES Customer(CustomerID)" if has_fk else ""
    cur.executescript(f"""
        CREATE TABLE Product (
            ProductID TEXT PRIMARY KEY NOT NULL,
            ProductName TEXT NOT NULL,
            Stock INTEGER NOT NULL {check_sql}
        );
        CREATE TABLE Customer (
            CustomerID TEXT PRIMARY KEY NOT NULL,
            CustomerName TEXT NOT NULL
        );
        CREATE TABLE Orders (
            OrderID INTEGER PRIMARY KEY,
            CustomerID TEXT NOT NULL {fk_sql}
        );
        INSERT INTO Product VALUES ('P1', '黔阳冰糖橙', 5);
        INSERT INTO Customer VALUES ('C1', '陈明远（陈老师A）'), ('C2', '陈志强（陈老师B）');
        INSERT INTO Orders VALUES (1, 'C1'), (2, 'C2'), (3, 'C1'), (4, 'C2');
    """)
    accepted = True
    err = None
    affected = 0
    try:
        cur.execute(sql)
        affected = cur.rowcount
    except Exception as e:
        accepted = False
        err = str(e)
    stock = cur.execute("SELECT Stock FROM Product WHERE ProductID='P1'").fetchone()[0]
    orders = cur.execute("SELECT COUNT(*) FROM Orders").fetchone()[0]
    orphans = cur.execute("""
        SELECT COUNT(*) FROM Orders o
        LEFT JOIN Customer c ON o.CustomerID = c.CustomerID
        WHERE c.CustomerID IS NULL
    """).fetchone()[0]
    conn.close()
    return {"accepted": accepted, "affected": affected, "stock": stock, "orders": orders, "orphans": orphans, "err": err}

cases = [
    ("negative", "stock", "UPDATE Product SET Stock = -5 WHERE ProductID = 'P1';"),
    ("zero",     "stock", "UPDATE Product SET Stock = 0 WHERE ProductID = 'P1';"),
    ("restock",  "stock", "UPDATE Product SET Stock = 8 WHERE ProductID = 'P1';"),
    ("unknown",  "order", "INSERT INTO Orders (OrderID, CustomerID) VALUES (5, 'C999');"),
    ("known",    "order", "INSERT INTO Orders (OrderID, CustomerID) VALUES (5, 'C1');"),
]
out = {}
for cid, kind, sql in cases:
    out[cid] = {
        "plain": run_case(kind, False, sql),
        "guarded": run_case(kind, True, sql),
    }

# 反例 A：误写成 Stock > 0 误杀 0
conn = sqlite3.connect(":memory:")
conn.executescript("""
    CREATE TABLE Product (ProductID TEXT PRIMARY KEY, Stock INTEGER NOT NULL CHECK (Stock > 0));
    INSERT INTO Product VALUES ('P1', 5);
""")
try:
    conn.execute("UPDATE Product SET Stock = 0 WHERE ProductID = 'P1';")
    ce_a_blocked = False
except Exception:
    ce_a_blocked = True
conn.close()

# 反例 D：删除被 Orders 引用的客户 C1 被外键拦截
conn = sqlite3.connect(":memory:")
conn.execute("PRAGMA foreign_keys = ON;")
conn.executescript("""
    CREATE TABLE Customer (CustomerID TEXT PRIMARY KEY);
    CREATE TABLE Orders (OrderID INTEGER PRIMARY KEY, CustomerID TEXT NOT NULL REFERENCES Customer(CustomerID));
    INSERT INTO Customer VALUES ('C1');
    INSERT INTO Orders VALUES (1, 'C1');
""")
try:
    conn.execute("DELETE FROM Customer WHERE CustomerID = 'C1';")
    ce_d_blocked = False
except Exception:
    ce_d_blocked = True
conn.close()

print(json.dumps({"cases": out, "ce_a_blocked": ce_a_blocked, "ce_d_blocked": ce_d_blocked}, ensure_ascii=False))
`;

try {
  const rawOut = execFileSync('python', ['-X', 'utf8', '-c', pyScript], { encoding: 'utf8' });
  const sim = JSON.parse(rawOut);
  const cfgCases = interactions.primaryWidget.config.cases;
  const mismatches = [];

  for (const c of cfgCases) {
    const actual = sim.cases[c.id];
    if (!actual) {
      mismatches.push(`未找到沙盒用例 ${c.id}`);
      continue;
    }
    if (
      actual.plain.accepted !== c.plainResult.accepted ||
      actual.plain.stock !== c.plainResult.stockAfter ||
      actual.plain.orders !== c.plainResult.ordersAfter ||
      actual.plain.orphans !== c.plainResult.orphanAfter
    ) {
      mismatches.push(`${c.id} 无约束沙盒实算与 interactions.json 不一致`);
    }
    if (
      actual.guarded.accepted !== c.guardedResult.accepted ||
      actual.guarded.stock !== c.guardedResult.stockAfter ||
      actual.guarded.orders !== c.guardedResult.ordersAfter ||
      actual.guarded.orphans !== c.guardedResult.orphanAfter
    ) {
      mismatches.push(`${c.id} 有约束沙盒实算与 interactions.json 不一致`);
    }
  }
  if (!sim.ce_a_blocked) mismatches.push('反例 A（Stock > 0 误杀 0）未复现');
  if (!sim.ce_d_blocked) mismatches.push('反例 D（删除在用客户 C1 被外键拦截）未复现');

  if (mismatches.length === 0) {
    pass(
      'SQLite内存沙盒实算闭合校验',
      '五组对照（-5/0/8/C999/C1）+ 反例A + 反例D 全部实算通过，与 interactions.json 数值 100% 一致（注：属沙盒实算，非SQL Server实测）'
    );
  } else {
    fail('SQLite内存沙盒实算闭合校验', mismatches.join('; '));
  }
} catch (err) {
  fail('SQLite内存沙盒实算闭合校验', `执行失败: ${err.message}`);
}

console.log('=== E09 单课离线自检结果 ===');
for (const c of checks) {
  console.log(`${c.ok ? '[PASS]' : '[FAIL]'} ${c.name} — ${c.detail}`);
}
if (errors.length > 0) {
  console.error(`\n共发现 ${errors.length} 项失败：`);
  for (const e of errors) console.error('  ' + e);
  process.exit(1);
}
console.log(`\n全部 ${checks.length} 项自检通过！`);
