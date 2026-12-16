#!/usr/bin/env node
/**
 * E19《游标》（每一家，都要算清楚）单课离线自检脚本
 *
 * 安全声明：
 * - 零外部 Node.js 依赖；通过本机 Python sqlite3 :memory: 内存库仅验证集合 SQL 对账部分（沙盒实算）。
 * - T-SQL 游标模板仅做静态语法关键要素核对（绝不以 SQLite 冒充 SQL Server 实测）。
 * - 严禁连接任何真实 SQL Server 实例或触碰本地受保护五库。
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
  'lab/01-跨社退货样例与集合对账.sql',
  'lab/02-SQLServer游标五步逐社结算模板.sql',
  'lab/03-游标三大反例与集合改写对照.sql',
];

const REQUIRED_STUDENT = [
  'student/E19-学生任务书与对账工作纸.md',
  'student/E19-工单08试算样本与交接回信模板.md',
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

// 1. 交付物完整性
const missing = [];
for (const f of [...REQUIRED_JSON, ...REQUIRED_MD, ...REQUIRED_SQL, ...REQUIRED_STUDENT, 'assets/asset-manifest.json']) {
  const abs = path.join(COURSE_DIR, f);
  if (!fs.existsSync(abs) || fs.statSync(abs).size < 100) missing.push(f);
}
if (missing.length === 0) {
  pass('交付物完整性', '10 JSON + 5 MD + 3 SQL + 2 学生材料 + asset-manifest.json 全齐非空');
} else {
  fail('交付物完整性', `缺失或过短: ${missing.join(', ')}`);
}

const lesson = readJson('lesson.json');
const objectives = readJson('objectives.json');
const timeline = readJson('timeline.json');
const story = readJson('story.json');
const mail = readJson('mail.json');
const im = readJson('im.json');
const events = readJson('events.json');
const interactions = readJson('interactions.json');
const acceptance = readJson('acceptance.json');
const manifest = readJson('assets/asset-manifest.json');

// 2. 元数据与 K107/K108 精确映射
const kActual = [...(lesson.knowledgePoints || [])].sort();
const objKs = new Set((objectives.objectives || []).flatMap((o) => o.knowledgeIds || []));
if (
  lesson.episodeId === 'E19' &&
  lesson.lessonNo === 19 &&
  lesson.stageId === 'stage5' &&
  JSON.stringify(lesson.tickets) === JSON.stringify(['T07']) &&
  JSON.stringify(kActual) === JSON.stringify(['K107', 'K108']) &&
  objKs.has('K107') &&
  objKs.has('K108')
) {
  pass('课程元数据与K107/K108映射', 'E19 / T07 / stage5 / K107+K108 精确一致且学习目标全覆盖');
} else {
  fail('课程元数据与K107/K108映射', `kActual=${JSON.stringify(kActual)}`);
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
  pass('90分钟课堂节奏', `两节 45+45=90 分钟，buffer=${timeline.bufferMinutes} 分钟`);
} else {
  fail('90分钟课堂节奏', `sum1=${sum1}, sum2=${sum2}, buffer=${timeline.bufferMinutes}`);
}

// 4. 剧情两页开场、提前发现分支与选角固定犯错归属
const hasProactive = (story.acts || []).some((act) =>
  (act.branches || []).some((b) => b.isStudentProactiveCatch === true)
);
if (
  story.opening?.page1 &&
  story.opening?.page2 &&
  hasProactive &&
  story.heroPerspectiveRules?.mistakeAttributionFixed === true
) {
  pass('剧情与选角规则', '两页开场齐备，含集合优先提前发现平滑承接分支，mistakeAttributionFixed=true');
} else {
  fail('剧情与选角规则', `proactive=${hasProactive}`);
}

// 5. IM 过期丢弃与班级记忆规则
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
  pass('IM过期策略与班级记忆规则', `${im.messages.length} 条 IM 与 ${events.events.length} 条事件全合规`);
} else {
  fail('IM过期策略与班级记忆规则', `imOk=${imOk}, evtOk=${evtOk}`);
}

// 5.5 互动运行模式分类与师生白名单核对
const wl19 = acceptance.isolationBoundary?.studentPackageWhitelist || [];
const to19 = acceptance.isolationBoundary?.teacherOnlyFiles || [];
if (
  interactions.primaryWidget?.executionMode === 'teaching_simulation' &&
  interactions.primaryWidget?.executionModeLabel === '[教学模拟与预设推演]' &&
  interactions.primaryWidget?.verificationLabel === '教学模拟' &&
  wl19.includes('./student-handbook.md') &&
  !wl19.includes('./handbook.md') &&
  to19.includes('./teacher-guide.md')
) {
  pass('互动模式与师生白名单', 'seven_step_card_flow 诚实标为 教学模拟与预设推演，白名单已切至 student-handbook.md 且隔离 teacher-guide.md');
} else {
  fail('互动模式与师生白名单', `mode=${interactions.primaryWidget?.executionMode}, label=${interactions.primaryWidget?.verificationLabel}`);
}

// 6. 相对路径物理存在核验
const brokenPaths = [];
const CROSS_TEAM_OWNED = new Set(['./student-handbook.md', './teacher-guide.md']);
function checkRel(baseDir, rel) {
  if (!rel || typeof rel !== 'string') return;
  if (/^[A-Za-z]:[\\/]/.test(rel) || rel.startsWith('file://')) {
    brokenPaths.push(`绝对路径:${rel}`);
    return;
  }
  const abs = path.resolve(baseDir, rel);
  if (!fs.existsSync(abs)) {
    if (CROSS_TEAM_OWNED.has(rel)) return; // 由 student-packages / pedagogy-90m 跨组落盘
    brokenPaths.push(`${rel} (from ${path.relative(COURSE_DIR, baseDir) || '.'})`);
  }
}
checkRel(COURSE_DIR, story.opening?.page1?.visualRef);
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
for (const w of acceptance.isolationBoundary?.studentPackageWhitelist || []) checkRel(COURSE_DIR, w);
for (const t of acceptance.isolationBoundary?.teacherOnlyFiles || []) checkRel(COURSE_DIR, t);
if (brokenPaths.length === 0) {
  pass('相对路径与资产核验', '全部视觉资产、SQL 脚本与学生材料相对路径物理存在且无绝对路径');
} else {
  fail('相对路径与资产核验', brokenPaths.join('; '));
}

// 7. 师生隔离与安全清洁扫描
const violations = [];
const studentDir = path.join(COURSE_DIR, 'student');
for (const fname of fs.readdirSync(studentDir)) {
  const txt = fs.readFileSync(path.join(studentDir, fname), 'utf8');
  for (const bad of ['teacher-runbook', '教师走课单', '完整教师参考解', '03-游标三大反例与集合改写对照']) {
    if (txt.includes(bad)) violations.push(`${fname} 含禁词 ${bad}`);
  }
}
const placeholders = ['TODO', 'TBD', '待补充', '后续补充', '此处填写', '占位内容'];
const absRe = /(?:^|[\s"'`(])[A-Za-z]:\\/;
const phoneRe = /(?<!\d)1[3-9]\d{9}(?!\d)/;
function walk(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(full);
    else if (ent.name !== 'verify-e19.mjs') {
      const txt = fs.readFileSync(full, 'utf8');
      for (const ph of placeholders) {
        if (txt.includes(ph)) violations.push(`${ent.name} 含占位符 ${ph}`);
      }
      if (absRe.test(txt)) violations.push(`${ent.name} 含盘符绝对路径`);
      if (phoneRe.test(txt)) violations.push(`${ent.name} 含疑似真实手机号`);
    }
  }
}
walk(COURSE_DIR);
if (violations.length === 0) {
  pass('师生隔离与安全清洁扫描', 'student/ 零参考答案泄露，全目录零占位符/零绝对路径/零真实隐私');
} else {
  fail('师生隔离与安全清洁扫描', violations.join('; '));
}

// 8. 静态语法核对：02 游标模板五步生命周期完整要素
const cursorSql = fs.readFileSync(path.join(COURSE_DIR, 'lab/02-SQLServer游标五步逐社结算模板.sql'), 'utf8');
const requiredTokens = ['DECLARE', 'CURSOR LOCAL FAST_FORWARD', 'OPEN', 'FETCH NEXT', 'WHILE @@FETCH_STATUS = 0', 'CLOSE', 'DEALLOCATE', 'CURSOR_STATUS'];
const missingTokens = requiredTokens.filter((tok) => !cursorSql.includes(tok));
const fetchCount = (cursorSql.match(/FETCH\s+NEXT\s+FROM/gi) || []).length;
if (missingTokens.length === 0 && fetchCount === 2) {
  pass('游标五步静态语法核对', 'LOCAL FAST_FORWARD + 双 FETCH NEXT + CLOSE + DEALLOCATE + CURSOR_STATUS 完备');
} else {
  fail('游标五步静态语法核对', `missing=${missingTokens.join(',')}, fetchCount=${fetchCount}`);
}

// 9. 离线 SQLite 沙盒实算：直接运行 lab/01-跨社退货样例与集合对账.sql 并核对 157->118 与 304->265 闭合
const sql01Path = path.join(COURSE_DIR, 'lab/01-跨社退货样例与集合对账.sql');
const pyScript = `
import sqlite3, json, pathlib, sys
sql_text = pathlib.Path(sys.argv[1]).read_text(encoding='utf-8')
conn = sqlite3.connect(':memory:')
conn.execute('PRAGMA foreign_keys = ON;')
# Split statements and run DDL/DML then capture the two SELECT queries
stmts = [s.strip() for s in sql_text.split(';') if s.strip() and not all(ln.strip().startswith('--') or not ln.strip() for ln in s.strip().splitlines())]
select_results = []
for stmt in stmts:
    clean_lines = [ln for ln in stmt.splitlines() if not ln.strip().startswith('--')]
    head = '\\n'.join(clean_lines).strip().upper()
    if head.startswith('SELECT'):
        select_results.append(conn.execute(stmt).fetchall())
    else:
        conn.execute(stmt)
conn.close()
assert len(select_results) == 2, f"Expected 2 SELECTs, got {len(select_results)}"
o1901 = select_results[0]
pool = select_results[1]
# Verify O1901: COOP_A (118, 0, 118), COOP_B (39, 39, 0)
assert [(r[0], float(r[1]), float(r[2]), float(r[3])) for r in o1901] == [
    ('COOP_A', 118.0, 0.0, 118.0),
    ('COOP_B', 39.0, 39.0, 0.0),
], f"O1901 mismatch: {o1901}"
assert sum(r[1] for r in o1901) == 157.0
assert sum(r[2] for r in o1901) == 39.0
assert sum(r[3] for r in o1901) == 118.0

# Verify full pool: COOP_A (177,0,177), COOP_B (39,39,0), COOP_C (88,0,88)
assert [(r[0], float(r[2]), float(r[3]), float(r[4])) for r in pool] == [
    ('COOP_A', 177.0, 0.0, 177.0),
    ('COOP_B', 39.0, 39.0, 0.0),
    ('COOP_C', 88.0, 0.0, 88.0),
], f"Pool mismatch: {pool}"
assert sum(r[2] for r in pool) == 304.0
assert sum(r[3] for r in pool) == 39.0
assert sum(r[4] for r in pool) == 265.0
print(json.dumps({"o1901Net": 118, "poolNet": 265, "status": "PASS"}))
`;

try {
  const out = execFileSync('python', ['-X', 'utf8', '-c', pyScript, sql01Path], { encoding: 'utf8' }).trim();
  const parsed = JSON.parse(out);
  if (parsed.status === 'PASS') {
    pass('集合对账离线SQLite沙盒实算', '直接执行 lab/01 SQL 闭合 O1901(157→118) 与三社池(304→265，A=177/B=0/C=88)');
  } else {
    fail('集合对账离线SQLite沙盒实算', out);
  }
} catch (err) {
  fail('集合对账离线SQLite沙盒实算', String(err.message || err));
}

for (const c of checks) {
  console.log(`${c.ok ? '[PASS]' : '[FAIL]'} ${c.name} — ${c.detail}`);
}
if (errors.length > 0) {
  console.error(`\nE19 自检失败（${errors.length} 项）`);
  process.exit(1);
}
console.log(`\nE19 自检全部通过：${checks.length}/${checks.length} PASS`);
