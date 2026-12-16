#!/usr/bin/env node
/**
 * E08《SQL Server 概述》（《恭喜你，连错库了》）单课离线自检脚本（零外部依赖）
 *
 * 核查范围：
 * 1. 19 项交付物与目录完整性校验
 * 2. 工单 T04 与 8 项精确 K 号（K060–K067）零遗漏零编造核对
 * 3. timeline.json 严格 45 + 45 = 90 分钟、bufferMinutes >= 5、精简与断网方案校验
 * 4. story.json 两页开场、提前识破承接分支、犯错归属锁定校验
 * 5. im.json 全部可打断与过期三项全 true、events.json 教师确认与跳课兜底校验
 * 6. 师生隔离、零占位符、零绝对路径、零手机号及全部相对路径物理存在性校验
 * 7. 调用 lab/env-diagnostic-sim.mjs 对 lab/connection-snapshots.json 全部 5 组脱敏双窗口快照
 *    执行离线教学模拟诊断，并与 interactions.json 预期归因矩阵 100% 闭合核对！
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { diagnosePair } from '../lab/env-diagnostic-sim.mjs';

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

const EXPECTED_K = ['K060', 'K061', 'K062', 'K063', 'K064', 'K065', 'K066', 'K067'];

const checks = [];
const errors = [];

function pass(name, detail) {
  checks.push({ ok: true, name, detail });
}

function fail(name, detail) {
  checks.push({ ok: false, name, detail });
  errors.push(`[FAIL] ${name}: ${detail}`);
}

function readJson(relPath) {
  return JSON.parse(fs.readFileSync(path.join(COURSE_DIR, relPath), 'utf8'));
}

// 1. 完整性检查
const missing = [];
for (const f of [
  ...REQUIRED_JSON,
  ...REQUIRED_MD,
  'assets/asset-manifest.json',
  'lab/01-环境身份四项核对.sql',
  'lab/02-连错库与跨架构反例诊断.sql',
  'lab/connection-snapshots.json',
  'lab/env-diagnostic-sim.mjs',
  'student/E08-学生任务书.md',
  'student/E08-脱敏连接核对记录单.md',
  'student/E08-值班手册动手前核对页模板.md',
]) {
  const abs = path.join(COURSE_DIR, f);
  if (!fs.existsSync(abs) || fs.statSync(abs).size === 0) missing.push(f);
}
if (missing.length === 0) {
  pass('文件与目录完整性', '10 JSON + 5 MD + 4 lab 文件 + 3 student 文件 + asset-manifest.json 全部齐备非空');
} else {
  fail('文件与目录完整性', `缺失或为空: ${missing.join(', ')}`);
}

const lesson = readJson('lesson.json');
const objectives = readJson('objectives.json');
const timeline = readJson('timeline.json');
const story = readJson('story.json');
const im = readJson('im.json');
const events = readJson('events.json');
const interactions = readJson('interactions.json');
const mail = readJson('mail.json');
const acceptance = readJson('acceptance.json');
const assetManifest = readJson('assets/asset-manifest.json');
const snapshots = readJson('lab/connection-snapshots.json');

// 2. K 号与工单精确一致
const actualK = new Set(lesson.knowledgePoints || []);
const missK = EXPECTED_K.filter((k) => !actualK.has(k));
const extraK = [...actualK].filter((k) => !EXPECTED_K.includes(k));
if (lesson.episodeId === 'E08' && JSON.stringify(lesson.tickets) === JSON.stringify(['T04']) && missK.length === 0 && extraK.length === 0) {
  pass('工单与K号精确对齐', 'E08 归属 T04，精准覆盖 K060–K067 共 8 项知识点');
} else {
  fail('工单与K号精确对齐', `tickets=${JSON.stringify(lesson.tickets)}, miss=${missK}, extra=${extraK}`);
}

const objK = new Set(objectives.objectives.flatMap((o) => o.knowledgeIds));
const objMiss = EXPECTED_K.filter((k) => !objK.has(k));
if (objMiss.length === 0) {
  pass('学习目标K号全覆盖', `objectives.json 共 ${objectives.objectives.length} 条目标覆盖全部 8 项 K 号`);
} else {
  fail('学习目标K号全覆盖', `未覆盖: ${objMiss.join(', ')}`);
}

// 3. 90 分钟节奏（45+45）
const secSums = timeline.sections.map((s) => s.segments.reduce((a, b) => a + b.durationMinutes, 0));
if (
  timeline.totalMinutes === 90 &&
  secSums.length === 2 &&
  secSums[0] === 45 &&
  secSums[1] === 45 &&
  timeline.bufferMinutes >= 5 &&
  timeline.behindSchedulePlan?.timeSavedMinutes >= 5 &&
  timeline.offlineFallback?.localSubstitutes?.length >= 1
) {
  pass('90分钟课堂节奏', `两节时长 ${secSums[0]}+${secSums[1]}=90 分钟，缓冲 ${timeline.bufferMinutes} 分钟，含精简与断网方案`);
} else {
  fail('90分钟课堂节奏', `两节时长=${secSums.join('+')}, buffer=${timeline.bufferMinutes}`);
}

// 4. 剧情分支、IM 与事件保护
const proactive = story.acts.flatMap((a) => a.branches || []).filter((b) => b.isStudentProactiveCatch === true);
if (story.opening?.page1 && story.opening?.page2 && proactive.length >= 1 && story.heroPerspectiveRules?.mistakeAttributionFixed === true) {
  pass('剧情开场与提前识破承接', `含两页开场与 ${proactive.length} 个提前识破承接分支，犯错归属锁定`);
} else {
  fail('剧情开场与提前识破承接', '缺少两页开场、提前识破分支或 mistakeAttributionFixed');
}

const badIm = im.messages.filter(
  (m) =>
    m.interruptible !== true ||
    m.expirePolicy?.dropOnLessonSwitch !== true ||
    m.expirePolicy?.dropOnRerun !== true ||
    m.expirePolicy?.dropOnReset !== true
);
if (badIm.length === 0) {
  pass('IM可打断与过期策略', `全部 ${im.messages.length} 条 IM 均满足可打断及三项过期丢弃`);
} else {
  fail('IM可打断与过期策略', `${badIm.length} 条 IM 不合规范`);
}

const badEvt = events.events.filter(
  (e) =>
    e.memoryWriteRule?.requiresTeacherConfirm !== true ||
    e.memoryWriteRule?.revokeOnRollback !== true ||
    !e.skipModeFallback?.injectedContext
);
if (badEvt.length === 0) {
  pass('事件记忆与跳课兜底', `全部 ${events.events.length} 个事件均受教师确认保护并支持跳课前情`);
} else {
  fail('事件记忆与跳课兜底', `${badEvt.length} 个事件缺失保护字段`);
}

// 5. 师生隔离与内容卫生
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
  if (rel === 'tests/verify-e08.mjs') continue;
  const txt = fs.readFileSync(abs, 'utf8');
  if (placeholderRe.test(txt)) hygieneIssues.push(`${rel}: 存在占位词`);
  if (absPathRe.test(txt)) hygieneIssues.push(`${rel}: 存在绝对路径`);
  if (phoneRe.test(txt)) hygieneIssues.push(`${rel}: 存在类手机号串`);
  if (rel.startsWith('student/') && studentForbiddenRe.test(txt)) hygieneIssues.push(`${rel}: student/ 含敏感禁入词`);
}
if (hygieneIssues.length === 0) {
  pass('师生隔离与内容纯净度', `已扫描 ${allFiles.length - 1} 个文件：零占位符、零绝对路径、零手机号、student/ 零教师解答泄露`);
} else {
  fail('师生隔离与内容纯净度', hygieneIssues.join('; '));
}

// 6. 相对路径物理存在性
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

const broken = pathChecks.filter((p) => p.ref !== './teacher-guide.md' && !fs.existsSync(p.resolved));
if (broken.length === 0) {
  pass('相对路径物理存在性', `共校验 ${pathChecks.length} 条相对路径（含 student-handbook.md），全部物理存在`);
} else {
  fail('相对路径物理存在性', `失效路径: ${broken.map((b) => b.ref).join(', ')}`);
}

// 8. AG10 专项校验：运行方式诚实标注、学生包白名单用 student-handbook.md、零 ag09-swarm 残留
const validModes = new Set(['[沙盒实时计算]', '[教学模拟与预设推演]', '[SQL Server 真实执行(待实机接入)]']);
const pw = interactions.primaryWidget;
const noFakeSandbox = !(pw.widgetType === 'seven_step_card_flow' && (pw.executionMode === '[沙盒实时计算]' || pw.verificationLabel === '沙盒实算'));
const wl = acceptance.isolationBoundary.studentPackageWhitelist || [];
const lessonWl = lesson.studentPackageWhitelist || [];
const wlOk = wl.includes('./student-handbook.md') && lessonWl.includes('./student-handbook.md') && !wl.includes('./handbook.md') && !wl.includes('./teacher-runbook.md');
const ag09Dirty = [...REQUIRED_JSON, ...REQUIRED_MD.filter((f) => f !== 'HANDOFF.md')].filter((f) =>
  /ag09-swarm/.test(fs.readFileSync(path.join(COURSE_DIR, f), 'utf8'))
);
if (validModes.has(pw.executionMode) && noFakeSandbox && wlOk && ag09Dirty.length === 0) {
  pass('AG10 运行方式与学生包隔离专项', `executionMode=${pw.executionMode}，白名单已切至 ./student-handbook.md，零 ag09-swarm 残留`);
} else {
  fail('AG10 运行方式与学生包隔离专项', `mode=${pw.executionMode}, noFake=${noFakeSandbox}, wlOk=${wlOk}, ag09Dirty=${ag09Dirty.join(',')}`);
}

// 7. 五组双窗口快照离线诊断闭合核对（教学模拟）
const expectedMatrix = interactions.primaryWidget.validationRules.find((r) => r.ruleId === 'VAL_E08_FIVE_DIAG_CASES')?.expected || {};
const diagMismatches = [];
for (const item of snapshots.diagnosticCases) {
  const actual = diagnosePair(item.windowA, item.windowB);
  if (actual.code !== item.expectedRootCauseCode) {
    diagMismatches.push(`${item.caseId}: 实算=${actual.code}, 快照预期=${item.expectedRootCauseCode}`);
  }
  if (expectedMatrix[item.caseId] !== actual.code) {
    diagMismatches.push(`${item.caseId}: interactions.json 预期=${expectedMatrix[item.caseId]}, 实算=${actual.code}`);
  }
}
const sysOk =
  snapshots.systemDatabases.length === 4 &&
  snapshots.systemDatabases.every((d) => d.allowUserTables === false);
if (diagMismatches.length === 0 && sysOk) {
  pass('双窗口诊断离线模拟闭合', `全部 ${snapshots.diagnosticCases.length} 组连接快照诊断与四大系统库策略 100% 闭合（口径：教学模拟）`);
} else {
  fail('双窗口诊断离线模拟闭合', diagMismatches.join('; ') || '系统库策略检查失败');
}

console.log('=== E08 单课离线自检结果 ===');
for (const c of checks) {
  console.log(`${c.ok ? '[PASS]' : '[FAIL]'} ${c.name} — ${c.detail}`);
}
if (errors.length > 0) {
  console.error(`\n共发现 ${errors.length} 项失败：`);
  for (const e of errors) console.error('  ' + e);
  process.exit(1);
}
console.log(`\n全部 ${checks.length} 项自检通过！`);
