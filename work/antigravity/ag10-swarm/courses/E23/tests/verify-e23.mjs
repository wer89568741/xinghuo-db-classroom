#!/usr/bin/env node
/**
 * E23《事务与并发控制（最后一箱冰糖橙）》课程包独立自检脚本（Node.js 零外部依赖）
 * 校验内容：
 *  1. 19 项必选文件与子目录存在且非空
 *  2. 10 份核心 JSON 合法解析且 episodeId/ticket/K139..K143 精确匹配
 *  3. timeline.json 严格 45+45 = 90 分钟、bufferMinutes >= 5、含精简与断网预案
 *  4. R22 剧情红线：存在 isStudentProactiveCatch: true 彩排分支，mistakeAttributionFixed === true，陆工在岗协助
 *  5. interactions.json 双会话并发、四档隔离级别与死锁 1205 数据算术闭合（并运行 lab/verify-e23-math.mjs）
 *  6. 师生严格隔离：student/ 严禁泄露教师走课单或参考解答，全目录零占位符、零绝对路径、零真实隐私
 *  7. 所有 JSON/MD 相对路径引用存在性核验
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const COURSE_DIR = path.resolve(__dirname, '..');
const SWARM_ROOT = path.resolve(COURSE_DIR, '..', '..');
const REPO_ROOT = path.resolve(SWARM_ROOT, '..', '..', '..');

const failures = [];
let checksPassed = 0;

function check(name, cond, detail = '') {
  if (cond) {
    checksPassed += 1;
    console.log(`[PASS] ${name}`);
  } else {
    failures.push(`${name}${detail ? `: ${detail}` : ''}`);
    console.error(`[FAIL] ${name}${detail ? ` -> ${detail}` : ''}`);
  }
}

function readJson(relPath) {
  const full = path.join(COURSE_DIR, relPath);
  const raw = fs.readFileSync(full, 'utf8');
  return JSON.parse(raw);
}

function walkFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

// 1. 必选文件与目录存在性
const requiredFiles = [
  'lesson.json', 'objectives.json', 'timeline.json', 'story.json', 'dialogue.json',
  'mail.json', 'im.json', 'events.json', 'interactions.json', 'acceptance.json',
  'handbook.md', 'teaching-plan.md', 'teacher-runbook.md', 'animation-storyboard.md', 'HANDOFF.md',
  'assets/asset-manifest.json', 'tests/verify-e23.mjs',
  'lab/01-初始化七表并发起点.sql', 'lab/02-双会话丢失修改复现.sql',
  'lab/03-条件扣减与事务修复.sql', 'lab/04-隔离级别对照演练.sql',
  'lab/05-死锁双会话复现与修复.sql', 'lab/verify-e23-math.mjs',
  'student/E23-学生任务书.md', 'student/E23-双会话并发实验记录单.md', 'student/E23-恢复建议与复盘汇报模板.md',
];
const missing = requiredFiles.filter((f) => {
  const full = path.join(COURSE_DIR, f);
  return !fs.existsSync(full) || fs.statSync(full).size < 20;
});
check('1. 全部 26 个交付文件存在且非空', missing.length === 0, missing.join(', '));

// 2. 核心 JSON 与 K 号精确核对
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

const expectedK = ['K139', 'K140', 'K141', 'K142', 'K143'];
const objK = [...new Set(objectives.objectives.flatMap((o) => o.knowledgeIds))].sort();
check(
  '2. 课次/工单/K139-K143 精确映射一致',
  lesson.episodeId === 'E23' &&
    lesson.lessonNo === 23 &&
    JSON.stringify(lesson.tickets) === JSON.stringify(['T09']) &&
    JSON.stringify([...lesson.knowledgePoints].sort()) === JSON.stringify(expectedK) &&
    JSON.stringify(objK) === JSON.stringify(expectedK),
  `lessonK=${lesson.knowledgePoints}, objK=${objK}`
);

// 3. 90 分钟节奏校验（45+45）
const secSums = timeline.sections.map((s) => s.segments.reduce((acc, seg) => acc + seg.durationMinutes, 0));
check(
  '3. 90 分钟课堂节奏严格 45+45 且含缓冲/精简/断网方案',
  timeline.totalMinutes === 90 &&
    secSums.length === 2 &&
    secSums[0] === 45 &&
    secSums[1] === 45 &&
    timeline.bufferMinutes >= 5 &&
    Boolean(timeline.behindSchedulePlan?.minimumCorePath) &&
    Boolean(timeline.offlineFallback?.continuitySteps),
  `secSums=${secSums.join('+')}, buffer=${timeline.bufferMinutes}`
);

// 4. R22 双分支、四线汇合与陆工在岗红线
const hasProactiveBranch = story.acts.some((a) =>
  (a.branches || []).some((b) => b.isStudentProactiveCatch === true)
);
const allStorylines = ['career', 'growth', 'bond', 'value'].every((s) => story.storylines.includes(s));
const luOnDuty =
  lesson.luStatusInEpisode === 'on_duty_assisting' &&
  dialogue.fixedDialogues.some((d) => d.speaker === 'lu' && d.text.includes('这集我值过夜班')) &&
  dialogue.fixedDialogues.some((d) => d.speaker === 'lu' && d.text.includes('明天我真休假了'));
const imPoliciesOk = im.messages.every(
  (m) =>
    m.interruptible === true &&
    m.expirePolicy?.dropOnLessonSwitch === true &&
    m.expirePolicy?.dropOnRerun === true &&
    m.expirePolicy?.dropOnReset === true
);
const eventPoliciesOk = events.events.every(
  (e) =>
    e.memoryWriteRule?.requiresTeacherConfirm === true &&
    e.memoryWriteRule?.revokeOnRollback === true &&
    Boolean(e.skipModeFallback?.injectedContext)
);
check(
  '4. R22 双分支、四线汇合、陆工在岗与 IM/事件策略合规',
  hasProactiveBranch &&
    story.heroPerspectiveRules?.mistakeAttributionFixed === true &&
    allStorylines &&
    luOnDuty &&
    imPoliciesOk &&
    eventPoliciesOk,
  `proactive=${hasProactiveBranch}, luOnDuty=${luOnDuty}, im=${imPoliciesOk}, events=${eventPoliciesOk}`
);

// 5. 交互模型与离线算术复核闭环
const modes = interactions.primaryWidget.config.modes;
const unsafeMode = modes.find((m) => m.id === 'unsafe_read_then_update');
const guardedMode = modes.find((m) => m.id === 'guarded_conditional_update');
const updlockMode = modes.find((m) => m.id === 'lock_before_read_updlock');
const mathRun = spawnSync(process.execPath, [path.join(COURSE_DIR, 'lab', 'verify-e23-math.mjs')], {
  encoding: 'utf8',
});
check(
  '5. 双会话并发模型、AG10-P1-007 统一 5 箱/4 单起点与 lab/verify-e23-math.mjs 算术完全闭合',
  interactions.primaryWidget.widgetType === 'concurrency_dual_session' &&
    interactions.primaryWidget.executionMode === '[教学模拟与预设推演]' &&
    unsafeMode?.finalStock === 0 &&
    unsafeMode?.successOrders === 2 &&
    guardedMode?.finalStock === 0 &&
    guardedMode?.successOrders === 1 &&
    updlockMode?.finalStock === 0 &&
    updlockMode?.successOrders === 1 &&
    interactions.primaryWidget.config.isolationLevels?.initialSnapshot?.stock === 5 &&
    interactions.primaryWidget.config.isolationLevels?.initialSnapshot?.ordersCount === 4 &&
    interactions.primaryWidget.config.isolationLevels?.unifiedLabBaseline?.ordersCount === 4 &&
    interactions.primaryWidget.config.isolationLevels?.unifiedLabBaseline?.p1Stock === 5 &&
    lesson.skipEntry?.defaultPriorState?.initialOrdersCount === 4 &&
    lesson.skipEntry?.defaultPriorState?.p1UnifiedInitialStock === 5 &&
    Array.isArray(lesson.studentPackageWhitelist) &&
    lesson.studentPackageWhitelist.includes('student-handbook.md') &&
    Array.isArray(lesson.teacherOnlyFiles) &&
    lesson.teacherOnlyFiles.includes('handbook.md') &&
    interactions.primaryWidget.config.isolationLevels?.levels?.length === 4 &&
    interactions.primaryWidget.config.deadlockExperiment?.errorCode === 1205 &&
    mathRun.status === 0,
  mathRun.stderr || ''
);

// 6. 学生包隔离、反占位符、反绝对路径、零隐私扫描
const allFiles = walkFiles(COURSE_DIR);
const scanErrors = [];
const placeholderRe = /(后续补充|此处填写|待补充|占位内容|\bTODO\b|\bTBD\b)/g;
const forceMistakeRe = /(强迫学生犯错|强制(?:学生)?犯错|必须先犯错|必须(?:写错|出错|犯错)才能|只有(?:犯错|出错)才能推进)/g;
const absPathRe = /(?:^|[\s"'`(])([A-Za-z]:\\[^\s"'`)]+)|file:\/\/\/[A-Za-z]:/gi;
const piiRe = /(?<!\d)1[3-9]\d{9}(?!\d)|\bsk-[A-Za-z0-9_-]{16,}\b/g;
const studentForbiddenRe = /(teacher-runbook|教师走课单|完整教师参考解|教师专用(?:参考)?答案)/gi;

for (const file of allFiles) {
  if (file === __filename) continue;
  const rel = path.relative(COURSE_DIR, file).replace(/\\/g, '/');
  const text = fs.readFileSync(file, 'utf8');
  if (placeholderRe.test(text)) scanErrors.push(`${rel} 含占位词`);
  placeholderRe.lastIndex = 0;
  if (forceMistakeRe.test(text)) scanErrors.push(`${rel} 含禁用的强迫犯错表述`);
  forceMistakeRe.lastIndex = 0;
  if (absPathRe.test(text)) scanErrors.push(`${rel} 含绝对路径`);
  absPathRe.lastIndex = 0;
  if (piiRe.test(text)) scanErrors.push(`${rel} 含疑似真实手机号或密钥`);
  piiRe.lastIndex = 0;
  if (rel.startsWith('student/')) {
    if (studentForbiddenRe.test(text)) scanErrors.push(`${rel} 含学生包禁入词`);
    studentForbiddenRe.lastIndex = 0;
  }
}
check('6. 师生隔离、零占位符、零绝对路径与隐私安全全扫通过', scanErrors.length === 0, scanErrors.join('; '));

// 7. 相对路径引用存在性校验
const brokenPaths = [];
function verifyRelPath(refPath, baseFile) {
  if (!refPath || /^(https?:|mailto:|#)/i.test(refPath)) return;
  const clean = refPath.split('#')[0].trim();
  const resolved = path.resolve(path.dirname(baseFile), clean);
  if (!fs.existsSync(resolved)) {
    brokenPaths.push(`${path.relative(COURSE_DIR, baseFile)} -> ${clean}`);
  }
}

verifyRelPath(story.opening.page1.visualRef, path.join(COURSE_DIR, 'story.json'));
for (const m of mail.inbox) {
  for (const att of m.attachments || []) {
    if (att.relativePath) verifyRelPath(att.relativePath, path.join(COURSE_DIR, 'mail.json'));
  }
}
for (const d of acceptance.deliverables) {
  if (d.relativePath) verifyRelPath(d.relativePath, path.join(COURSE_DIR, 'acceptance.json'));
}
for (const p of acceptance.isolationBoundary.studentPackageWhitelist) {
  verifyRelPath(p, path.join(COURSE_DIR, 'acceptance.json'));
}
for (const p of acceptance.isolationBoundary.teacherOnlyFiles) {
  if (p === './teacher-guide.md') continue; // 由 pedagogy-90m 独占生成
  verifyRelPath(p, path.join(COURSE_DIR, 'acceptance.json'));
}
const manifestFile = path.join(COURSE_DIR, 'assets/asset-manifest.json');
for (const item of [...manifest.reusedAssets, ...manifest.localCourseFiles]) {
  if (item.relativePath) verifyRelPath(item.relativePath, manifestFile);
  for (const p of item.relativePaths || []) verifyRelPath(p, manifestFile);
}
for (const item of manifest.plannedArtEnhancements || []) {
  if (item.registrationDoc) verifyRelPath(item.registrationDoc, manifestFile);
}

check('7. JSON 与资产清单中全部相对路径均指向真实存在文件', brokenPaths.length === 0, brokenPaths.join('; '));

console.log(`\nE23 自检汇总：${checksPassed} 项通过，${failures.length} 项失败。`);
if (failures.length > 0) {
  process.exit(1);
}
