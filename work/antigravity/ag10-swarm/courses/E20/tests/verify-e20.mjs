#!/usr/bin/env node
/**
 * E20《T-SQL 基础、数据类型与表达式》离线单课自检脚本（Node.js 零外部依赖）
 *
 * 检验内容：
 *  1. 19 项必备文件与目录完整度；
 *  2. K109–K118 精确覆盖（零遗漏、零编造）与工单 T08A 对齐；
 *  3. timeline.json 严格 45+45=90 分钟、bufferMinutes >= 5、精简与断网预案；
 *  4. story.json 不强迫犯错承接分支与选角规则；
 *  5. im.json 过期丢弃与 events.json 教师确认/跳课兼容红线；
 *  6. interactions.json 严格契合 seven_step_card_flow 消费结构；
 *  7. 独立逻辑与算术复算（教学模拟口径）：60/100 整数截断 vs 0.6000、FLOAT 0.1+0.2 误差、
 *     10.00/3→3.33×3=9.99 差 0.01 与三种闭合方案、NULL 传染、AND/OR 优先级筛选行数对照；
 *  8. 复用素材相对路径真实存在、师生隔离、隐私安全、反占位符、反绝对路径与 lab/*.sql 静态特征核对。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const LESSON_DIR = path.resolve(__dirname, '..');
const SWARM_ROOT = path.resolve(LESSON_DIR, '..', '..');

const EXPECTED_KS = [
  'K109', 'K110', 'K111', 'K112', 'K113',
  'K114', 'K115', 'K116', 'K117', 'K118',
];

const REQUIRED_JSONS = [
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

const REQUIRED_MDS = [
  'handbook.md',
  'teaching-plan.md',
  'teacher-runbook.md',
  'animation-storyboard.md',
  'HANDOFF.md',
];

const failures = [];
let passCount = 0;

function check(condition, label, detail = '') {
  if (condition) {
    passCount += 1;
  } else {
    failures.push(`${label}${detail ? ` — ${detail}` : ''}`);
  }
}

function readJson(relPath) {
  const full = path.join(LESSON_DIR, relPath);
  if (!fs.existsSync(full)) return null;
  return JSON.parse(fs.readFileSync(full, 'utf8'));
}

function walkFiles(dirPath, out = []) {
  if (!fs.existsSync(dirPath)) return out;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

// 1. 必选文件与目录检查
const jsonMap = {};
for (const file of REQUIRED_JSONS) {
  const full = path.join(LESSON_DIR, file);
  const ok = fs.existsSync(full) && fs.statSync(full).size > 50;
  check(ok, `必选 JSON 存在且非空: ${file}`);
  if (ok) {
    try {
      jsonMap[file] = JSON.parse(fs.readFileSync(full, 'utf8'));
      check(jsonMap[file].episodeId === 'E20', `${file}.episodeId === 'E20'`);
    } catch (err) {
      check(false, `${file} JSON 解析合法`, err.message);
    }
  }
}

for (const file of REQUIRED_MDS) {
  const full = path.join(LESSON_DIR, file);
  check(fs.existsSync(full) && fs.statSync(full).size > 80, `必选 Markdown 存在且非空: ${file}`);
}

for (const dir of ['lab', 'student', 'assets', 'tests']) {
  const full = path.join(LESSON_DIR, dir);
  const exists = fs.existsSync(full) && fs.statSync(full).isDirectory();
  const files = exists ? walkFiles(full) : [];
  check(exists && files.length > 0, `必选目录 ${dir}/ 存在且非空`, `count=${files.length}`);
}

const manifest = readJson('assets/asset-manifest.json');
check(Boolean(manifest && Array.isArray(manifest.reusedAssets) && manifest.reusedAssets.length > 0), 'assets/asset-manifest.json 结构完整');

// 2. lesson.json 与 objectives.json 的 K 号精确覆盖
if (jsonMap['lesson.json'] && jsonMap['objectives.json']) {
  const lesson = jsonMap['lesson.json'];
  const objectives = jsonMap['objectives.json'];

  check(lesson.lessonNo === 20 && lesson.week === 12 && lesson.periods === 2, 'lesson.json 课次/周次/学时精确匹配');
  check(Array.isArray(lesson.tickets) && lesson.tickets.includes('T08A'), 'lesson.json 工单包含 T08A');
  check(lesson.stageId === 'stage5' && lesson.act === 4, 'lesson.json stageId=stage5 且 act=4');
  check(lesson.environment?.requiresRealSqlServerInPreview === false && lesson.environment?.offlineCapable === true, 'lesson.json 支持离线预览且不依赖真实 SQL Server');
  check(!lesson.environment?.verificationLabels?.includes('SQL Server正式实测'), 'lesson.json 未虚报 SQL Server正式实测');

  const lessonKs = [...(lesson.knowledgePoints || [])].sort();
  check(
    JSON.stringify(lessonKs) === JSON.stringify(EXPECTED_KS),
    'lesson.json knowledgePoints 与 K109–K118 精确一致',
    `actual=${lessonKs.join(',')}`
  );

  const objKs = new Set();
  for (const obj of objectives.objectives || []) {
    for (const k of obj.knowledgeIds || []) objKs.add(k);
  }
  const missingInObj = EXPECTED_KS.filter((k) => !objKs.has(k));
  check(missingInObj.length === 0, 'objectives.json 覆盖全部 10 个核心 K 号', `missing=${missingInObj.join(',')}`);
}

// 3. timeline.json 90 分钟硬约束
if (jsonMap['timeline.json']) {
  const tl = jsonMap['timeline.json'];
  check(tl.totalMinutes === 90, 'timeline.json totalMinutes === 90');
  check(tl.bufferMinutes >= 5 && tl.bufferMinutes <= 20, 'timeline.json bufferMinutes 在 5..20 分钟内');
  check(Array.isArray(tl.sections) && tl.sections.length === 2, 'timeline.json 为 2 节结构');
  if (Array.isArray(tl.sections) && tl.sections.length === 2) {
    const s1 = (tl.sections[0].segments || []).reduce((acc, s) => acc + Number(s.durationMinutes || 0), 0);
    const s2 = (tl.sections[1].segments || []).reduce((acc, s) => acc + Number(s.durationMinutes || 0), 0);
    check(s1 === 45 && s2 === 45 && s1 + s2 === 90, 'timeline.json 两节各 45 分钟、总计 90 分钟', `s1=${s1}, s2=${s2}`);
  }
  check(Boolean(tl.behindSchedulePlan && tl.offlineFallback), 'timeline.json 含精简与断网方案');
}

// 4. story / im / events 红线检查
if (jsonMap['story.json']) {
  const st = jsonMap['story.json'];
  check(Boolean(st.opening?.page1 && st.opening?.page2), 'story.json 含两页开场');
  check(st.heroPerspectiveRules?.mistakeAttributionFixed === true, 'story.json 选角不改犯错归属');
  const proactiveCount = (st.acts || [])
    .flatMap((a) => a.branches || [])
    .filter((b) => b.isStudentProactiveCatch === true).length;
  check(proactiveCount >= 1, 'story.json 至少含 1 个不强迫犯错承接分支', `count=${proactiveCount}`);
}

if (jsonMap['im.json']) {
  const msgs = jsonMap['im.json'].messages || [];
  check(msgs.length >= 2, 'im.json 至少含 2 条消息');
  const allExpireOk = msgs.every(
    (m) =>
      m.interruptible === true &&
      m.expirePolicy?.dropOnLessonSwitch === true &&
      m.expirePolicy?.dropOnRerun === true &&
      m.expirePolicy?.dropOnReset === true
  );
  check(allExpireOk, 'im.json 全部消息可打断且切课/重跑/重置立即丢弃');
}

if (jsonMap['events.json']) {
  const evs = jsonMap['events.json'].events || [];
  check(evs.some((e) => e.eventId === 'EVT_E20_MISSING_ONE_CENT'), 'events.json 主事件与 timeline-master 对齐 (EVT_E20_MISSING_ONE_CENT)');
  const allMemOk = evs.every(
    (e) =>
      e.memoryWriteRule?.requiresTeacherConfirm === true &&
      e.memoryWriteRule?.revokeOnRollback === true &&
      Boolean(e.skipModeFallback?.injectedContext)
  );
  check(allMemOk, 'events.json 跨课记忆需教师确认、支持撤回且含跳课兜底');
}

// 5. interactions.json 契约与独立算术/逻辑复算（教学模拟口径）
if (jsonMap['interactions.json']) {
  const pw = jsonMap['interactions.json'].primaryWidget;
  check(pw?.widgetType === 'seven_step_card_flow', 'interactions.json widgetType === seven_step_card_flow');
  check(pw?.executionMode === 'teaching_simulation', 'interactions.json executionMode === teaching_simulation');
  check(pw?.executionModeLabel === '[教学模拟与预设推演]', 'interactions.json executionModeLabel === [教学模拟与预设推演]');
  check(pw?.verificationLabel === '教学模拟', 'interactions.json 标注为教学模拟（符合 schema 枚举）');
  const wl20 = jsonMap['acceptance.json']?.isolationBoundary?.studentPackageWhitelist || [];
  const to20 = jsonMap['acceptance.json']?.isolationBoundary?.teacherOnlyFiles || [];
  check(wl20.includes('./student-handbook.md') && !wl20.includes('./handbook.md'), 'acceptance.json studentPackageWhitelist 使用 ./student-handbook.md');
  check(to20.includes('./teacher-guide.md'), 'acceptance.json teacherOnlyFiles 包含 ./teacher-guide.md');
  const cards = pw?.config?.cards || [];
  check(cards.length === 7, 'config.cards 完整包含 7 张七步闭环卡片', `len=${cards.length}`);

  // 独立复算 1：整数除法截断 vs 精确小数
  const intDiv60 = Math.trunc(60 / 100);
  const intDiv1of3 = Math.trunc(1 / 3);
  const decDiv60 = Number((60 / 100).toFixed(4));
  check(intDiv60 === 0 && intDiv1of3 === 0 && decDiv60 === 0.6, '独立复算：60/100 截断=0，1/3 截断=0，定点小数=0.6000');

  // 独立复算 2：IEEE-754 FLOAT 误差演示
  check(0.1 + 0.2 !== 0.3, '独立复算：二进制浮点 0.1 + 0.2 !== 0.3');

  // 独立复算 3：10.00 平分 3 份（分精度整数化避免浮点干扰）
  const couponCents = 1000;
  const shares = 3;
  const eachCents = Math.round(couponCents / shares); // 333 分 = 3.33 元
  const sumCents = eachCents * shares;                // 999 分 = 9.99 元
  const diffCents = couponCents - sumCents;           // 1 分 = 0.01 元
  check(eachCents === 333 && sumCents === 999 && diffCents === 1, '独立复算：10.00/3→3.33×3=9.99，差 0.01 元');
  const planASum = (eachCents + diffCents) + eachCents + eachCents;
  const planBSum = eachCents + eachCents + (eachCents + diffCents);
  const planCSum = sumCents + diffCents;
  check(planASum === 1000 && planBSum === 1000 && planCSum === 1000, '独立复算：三种尾差方案均精准闭合至 10.00 元');

  // 独立复算 4：AND/OR 优先级筛选行数对照
  const orders = [
    { id: 'O201', status: '已支付', amount: 20 },
    { id: 'O202', status: '已完成', amount: 150 },
    { id: 'O203', status: '已完成', amount: 40 },
    { id: 'O204', status: '已取消', amount: 300 },
  ];
  const buggyHits = orders.filter((o) => o.status === '已支付' || (o.status === '已完成' && o.amount >= 100));
  const fixedHits = orders.filter((o) => (o.status === '已支付' || o.status === '已完成') && o.amount >= 100);
  check(
    buggyHits.length === 2 && buggyHits.some((o) => o.id === 'O201') && fixedHits.length === 1 && fixedHits[0].id === 'O202',
    '独立复算：无括号 AND/OR 误筛 20 元 O201（2 行），加括号精准命中 O202（1 行）'
  );
}

// 6. 复用素材相对路径存在性检查
if (manifest && Array.isArray(manifest.reusedAssets)) {
  for (const item of manifest.reusedAssets) {
    const resolved = path.resolve(LESSON_DIR, 'assets', item.relativePath);
    check(fs.existsSync(resolved), `复用素材相对路径存在: ${item.relativePath}`);
  }
}

// 7. 师生隔离、反占位符、反绝对路径与 lab/*.sql 静态特征核对
const studentFiles = walkFiles(path.join(LESSON_DIR, 'student'));
const forbiddenInStudent = [/teacher-runbook/i, /教师走课单/, /完整教师参考解/, /教师专用参考答案/, /标准答案/];
for (const sf of studentFiles) {
  const txt = fs.readFileSync(sf, 'utf8');
  const rel = path.relative(LESSON_DIR, sf).replace(/\\/g, '/');
  for (const re of forbiddenInStudent) {
    check(!re.test(txt), `student 隔离检查无泄露 (${rel})`, re.toString());
  }
}

const labSqlFiles = walkFiles(path.join(LESSON_DIR, 'lab')).filter((f) => f.endsWith('.sql'));
check(labSqlFiles.length === 4, 'lab/ 包含 4 份 T-SQL 核对脚本', `count=${labSqlFiles.length}`);
const allLabSql = labSqlFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
check(/60\.0\s*\/\s*100/i.test(allLabSql) && /CAST\s*\(\s*0\.1\s+AS\s+FLOAT\s*\)/i.test(allLabSql), 'lab SQL 含整数除法与 FLOAT 浮点误差对照');
check(/VARCHAR\s*\(\s*4\s*\)/i.test(allLabSql) && /NVARCHAR\s*\(\s*10\s*\)/i.test(allLabSql) && /DATETIME2\s*\(\s*3\s*\)/i.test(allLabSql), 'lab SQL 含 VARCHAR/NVARCHAR 与 DATETIME2 对照');
check(/@@ROWCOUNT/i.test(allLabSql) && /@AmtBySelect/i.test(allLabSql) && /@AmtBySet/i.test(allLabSql), 'lab SQL 含 SET/SELECT 0 行差异与 @@ROWCOUNT 核对');
check(/COALESCE\s*\(/i.test(allLabSql) && /\(\s*Status\s*=\s*N'已支付'\s+OR\s+Status\s*=\s*N'已完成'\s*\)/i.test(allLabSql), 'lab SQL 含 COALESCE 与显式括号优先级修复');

// mail.json 附件师生隔离防回归
if (jsonMap['mail.json'] && jsonMap['acceptance.json']) {
  const teacherOnly = new Set(jsonMap['acceptance.json'].isolationBoundary?.teacherOnlyFiles || []);
  for (const m of jsonMap['mail.json'].inbox || []) {
    for (const att of m.attachments || []) {
      check(!teacherOnly.has(att.relativePath), `mail.json 附件不指向 teacherOnlyFiles: ${att.relativePath}`);
    }
  }
}

const allFiles = walkFiles(LESSON_DIR).filter((f) => f !== __filename);
const placeholderRe = /(后续补充|此处填写|待补充|占位内容|\bTODO\b|\bTBD\b)/;
const absPathRe = /([A-Za-z]:\\|file:\/\/\/[A-Za-z]:)/;
for (const f of allFiles) {
  const txt = fs.readFileSync(f, 'utf8');
  const rel = path.relative(SWARM_ROOT, f).replace(/\\/g, '/');
  check(!placeholderRe.test(txt), `反占位符扫描: ${rel}`);
  check(!absPathRe.test(txt), `反绝对路径扫描: ${rel}`);
}

if (failures.length > 0) {
  console.error(`[verify-e20] FAIL (${passCount} passed, ${failures.length} failed):`);
  for (const msg of failures) console.error(`  - ${msg}`);
  process.exit(1);
}

console.log(`[verify-e20] PASS (${passCount} checks passed, 0 failed) | 口径: 静态结构校验 + 教学模拟独立算术与逻辑复算（原生 SQL Server 执行尚待机房验证）`);
