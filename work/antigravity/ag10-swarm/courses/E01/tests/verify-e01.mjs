#!/usr/bin/env node
/**
 * E01《入职与工具准备 · 差一分钟》单课离线自检脚本（零外部依赖，Node.js >= 20）
 * 用法：node work/antigravity/ag10-swarm/courses/E01/tests/verify-e01.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const COURSE_DIR = path.resolve(__dirname, '..');
const SWARM_ROOT = path.resolve(COURSE_DIR, '..', '..');

const errors = [];
const checks = [];

function assert(cond, label, detail = '') {
  if (cond) {
    checks.push({ ok: true, label });
  } else {
    errors.push(`${label}${detail ? `: ${detail}` : ''}`);
    checks.push({ ok: false, label, detail });
  }
}

function readJson(relPath) {
  const full = path.join(COURSE_DIR, relPath);
  assert(fs.existsSync(full), `文件存在 ${relPath}`);
  if (!fs.existsSync(full)) return null;
  try {
    return JSON.parse(fs.readFileSync(full, 'utf8'));
  } catch (err) {
    assert(false, `JSON 语法合法 ${relPath}`, err.message);
    return null;
  }
}

// 1. 核对 19 项必备交付物齐全且非空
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
  'tests/verify-e01.mjs',
  'lab/01-paper-slips-sample.json',
  'lab/02-excel-overwrite-demo.json',
  'lab/03-ssms-first-connection-samples.json',
  'lab/04-first-connection-check.sql',
  'lab/README.md',
  'student/E01-独立任务单.md',
  'student/E01-三问回信模板.md',
];

for (const rf of requiredFiles) {
  const full = path.join(COURSE_DIR, rf);
  const exists = fs.existsSync(full);
  assert(exists, `必备交付物存在 ${rf}`);
  if (exists) {
    const size = fs.statSync(full).size;
    assert(size > 50, `文件非空 ${rf}`, `size=${size}`);
  }
}

// 2. 加载核心 JSON 并核对课程映射与 Schema 关键约束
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
const slips = readJson('lab/01-paper-slips-sample.json');
const excelDemo = readJson('lab/02-excel-overwrite-demo.json');
const ssmsSamples = readJson('lab/03-ssms-first-connection-samples.json');

if (lesson) {
  assert(lesson.episodeId === 'E01', 'lesson.episodeId === E01');
  assert(lesson.lessonNo === 1 && lesson.periods === 2 && lesson.durationMinutes === 90, 'lesson 学时与时长正确');
  assert(JSON.stringify(lesson.tickets) === JSON.stringify(['T01']), 'lesson.tickets 精确为 [T01]');
  assert(JSON.stringify(lesson.knowledgePoints) === JSON.stringify(['K001', 'K002']), 'lesson.knowledgePoints 精确为 [K001, K002]');
  assert(lesson.room === '教室' && lesson.stageId === 'stage1', 'lesson 场地与阶段正确');
  assert(lesson.environment?.requiresRealSqlServerInPreview === false, '预览不依赖真实 SQL Server');
  assert(!lesson.environment?.verificationLabels?.includes('SQL Server正式实测'), 'E01 教室课不得虚报 SQL Server正式实测');
}

if (objectives) {
  const covered = new Set();
  for (const obj of objectives.objectives || []) {
    for (const k of obj.knowledgeIds || []) covered.add(k);
  }
  assert(covered.has('K001') && covered.has('K002') && covered.size === 2, 'objectives 精确覆盖 K001–K002');
}

// 3. 核对 45 + 45 = 90 分钟硬约束与缓冲/精简/断网方案
if (timeline) {
  assert(timeline.totalMinutes === 90, 'timeline.totalMinutes === 90');
  assert(timeline.bufferMinutes >= 5, 'timeline.bufferMinutes >= 5', `actual=${timeline.bufferMinutes}`);
  assert(Array.isArray(timeline.sections) && timeline.sections.length === 2, 'timeline 包含严格两节');
  let grandTotal = 0;
  let prevEnd = 0;
  for (const sec of timeline.sections || []) {
    let secSum = 0;
    for (const seg of sec.segments || []) {
      assert(seg.startMin === prevEnd, `环节时间连续 ${seg.id}`, `expectedStart=${prevEnd}, actual=${seg.startMin}`);
      assert(seg.endMin - seg.startMin === seg.durationMinutes, `环节起止差等于 durationMinutes ${seg.id}`);
      secSum += seg.durationMinutes;
      prevEnd = seg.endMin;
    }
    assert(secSum === 45 && sec.durationMinutes === 45, `第 ${sec.sectionNo} 节时长严格等于 45 分钟`, `actual=${secSum}`);
    grandTotal += secSum;
  }
  assert(grandTotal === 90, '全课两节常规环节总时长严格等于 90 分钟', `actual=${grandTotal}`);
  assert(Boolean(timeline.behindSchedulePlan?.minimumCorePath), '包含进度落后精简方案');
  assert(Boolean(timeline.offlineFallback?.continuitySteps), '包含断网备用方案');
}

// 4. 核对剧情红线（两页开场、不强迫犯错、犯错归属固定）
if (story) {
  assert(Boolean(story.opening?.page1 && story.opening?.page2), 'story 具备两页动态开场');
  assert(story.heroPerspectiveRules?.mistakeAttributionFixed === true, 'mistakeAttributionFixed === true');
  const hasProactive = (story.acts || []).some((a) =>
    (a.branches || []).some((b) => b.isStudentProactiveCatch === true)
  );
  assert(hasProactive, 'story 至少包含 1 个 isStudentProactiveCatch: true 主动识破分支');
}

// 5. 核对 IM 与跨课事件安全控场边界
if (im) {
  const allInterruptible = (im.messages || []).every(
    (m) =>
      m.interruptible === true &&
      m.expirePolicy?.dropOnLessonSwitch === true &&
      m.expirePolicy?.dropOnRerun === true &&
      m.expirePolicy?.dropOnReset === true
  );
  assert(allInterruptible, 'im 所有消息均支持可打断且切课/重跑/重置立即丢弃');
}

if (events) {
  const allConfirmed = (events.events || []).every(
    (e) =>
      e.memoryWriteRule?.requiresTeacherConfirm === true &&
      e.memoryWriteRule?.revokeOnRollback === true &&
      Boolean(e.skipModeFallback?.injectedContext)
  );
  assert(allConfirmed, 'events 所有事件均需教师确认写入、支持回退撤回且具备跳课前情');
}

// 6. 业务数字与教学模拟独立复算闭合
if (slips) {
  const coopQty = slips.slips.find((s) => s.slipId === 'SLIP_COOP_01')?.recordedFields?.quantityBoxes;
  const whQty = slips.slips.find((s) => s.slipId === 'SLIP_WH_01')?.recordedFields?.quantityBoxes;
  assert(coopQty === 5 && whQty === 3, '纸单数量精确为合作社 5 箱、仓库 3 箱');
  assert(coopQty - whQty === slips.arithmeticAndDecisionCheck.apparentGapBoxes, '表观差额 5 - 3 = 2 闭合');
  assert(slips.arithmeticAndDecisionCheck.canReshipImmediately === false, '不可在无订单号前提下直接补发');
  assert((slips.referenceVerificationDimensions || []).length === 3, '三问核实维度齐全');
}

if (excelDemo) {
  const s0 = excelDemo.timelineStates[0];
  const s1 = excelDemo.timelineStates[1];
  const s2 = excelDemo.timelineStates[2];
  assert(s0.rows[0].productName === '冰糖橙' && s0.rows[1].orderedBoxes === 2, 'Excel 状态 0 初始值闭合');
  assert(s1.rows[0].productName === '黔阳冰糖橙' && s1.rows[1].productName === '冰糖橙', 'Excel 状态 1 同号两名闭合');
  assert(s2.rows[0].productName === '冰糖橙' && s2.rows[1].orderedBoxes === 4, 'Excel 状态 2 静默覆盖丢失“黔阳”闭合');
  assert((excelDemo.dbmsFourDutiesMapping || []).length === 4, 'DBMS 四大职责映射完整');
}

if (ssmsSamples) {
  const pos = (ssmsSamples.samples || []).filter((s) => s.kind === 'positive_example');
  const neg = (ssmsSamples.samples || []).filter((s) => s.kind === 'counterexample');
  assert(pos.length >= 1 && neg.length >= 4, 'SSMS 首次连接含 1 正例 + 4 反例');
  assert(pos[0]?.simulatedOutput?.CurrentDb !== 'master', '正例当前库不能是 master');
}

// 7. 核对资产清单中全部已复用资产真实存在于磁盘
if (manifest) {
  const manifestDir = path.join(COURSE_DIR, 'assets');
  for (const ast of manifest.assets || []) {
    const resolved = path.resolve(manifestDir, ast.relativePath);
    assert(fs.existsSync(resolved), `资产路径真实存在 ${ast.assetId} (${ast.relativePath})`);
  }
}

// 8. 师生隔离与反占位符/反绝对路径复核
const studentDir = path.join(COURSE_DIR, 'student');
const forbiddenInStudent = [/teacher-runbook/i, /教师走课单/, /完整教师参考解/, /教师专用参考答案/, /标准答案/];
for (const name of fs.readdirSync(studentDir)) {
  const full = path.join(studentDir, name);
  const text = fs.readFileSync(full, 'utf8');
  for (const re of forbiddenInStudent) {
    assert(!re.test(text) && !re.test(name), `student/${name} 未泄露教师禁用词 ${re}`);
  }
}

if (interactions && acceptance) {
  assert(interactions.primaryWidget?.widgetType === 'e01_onboarding_triage', 'interactions 主组件对齐 e01_onboarding_triage');
  assert((interactions.primaryWidget?.config?.cards || []).length === 7, 'interactions 覆盖完整七步卡片流');
  assert(interactions.primaryWidget?.executionMode === '[沙盒实时计算]', 'interactions 明确标注 executionMode');
  assert(acceptance.privacyAndSafetyChecks?.syntheticDataOnly === true, 'acceptance 隐私安全声明完整');
}

// 9. AG10 师生隔离白名单、三条目标与弹性节奏核验
if (lesson && objectives) {
  const wl = lesson.studentPackageWhitelist || [];
  const tf = lesson.teacherOnlyFiles || [];
  assert(wl.includes('student-handbook.md'), 'AG10 白名单引用独立安全版 student-handbook.md');
  assert(!wl.includes('handbook.md') && !wl.includes('teacher-guide.md') && !wl.includes('teaching-plan.md') && !wl.includes('acceptance.json'), 'AG10 白名单严禁含教师参考文件');
  assert(tf.includes('handbook.md') && tf.includes('teacher-guide.md'), 'AG10 teacherOnlyFiles 包含教师专属文档');
  assert(wl.every((f) => !tf.includes(f)), 'AG10 白名单与教师专属清单零重叠');
  assert((objectives.objectives || []).length === 3, 'AG10 学习目标精确为 3 条');
  assert(lesson.pacing90Min?.hardCountdownPerAct === false, 'AG10 90分钟弹性节奏无每幕硬性倒计时');
  assert(lesson.offlineFallback?.supported === true && Boolean(lesson.skipEntry?.quickRecap30s), 'AG10 离线降级与30秒跳课速览完备');
}

// 输出汇总
const passed = checks.filter((c) => c.ok).length;
console.log(`[verify-e01] 检查项总数=${checks.length} | 通过=${passed} | 失败=${errors.length}`);
if (errors.length > 0) {
  for (const e of errors) console.error(`  [FAIL] ${e}`);
  process.exit(1);
}
console.log(`[verify-e01] PASS - E01 全部 19 项交付物与业务数值/安全边界自检通过 (swarmRoot=${path.basename(SWARM_ROOT)})`);
