#!/usr/bin/env node
/**
 * E22《存储过程与触发器（苏瑾的最终测试）》课程包独立自检脚本（Node.js 零外部依赖）
 * 校验内容：
 *  1. 26 个必选文件与子目录存在且非空
 *  2. 10 份核心 JSON 合法解析，工单 T08B 与 K130–K138 精确全覆盖
 *  3. timeline.json 严格 45+45 = 90 分钟、bufferMinutes >= 5、含精简与断网预案
 *  4. 剧情红线：含两个 isStudentProactiveCatch: true 分支（含 R22 1 箱彩排前瞻钩子），mistakeAttributionFixed === true，IM/事件策略合规
 *  5. 算术闭环：验证 40/60 → 38/57、双扣 36/54、标量漏扣 38/60 & 40/57、结算 118+117=235 元及 lab/verify-e22-math.mjs
 *  6. 师生严格隔离、零占位符、零绝对路径、零真实隐私与禁用强迫犯错表述
 *  7. 所有相对路径引用均指向真实存在文件
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const COURSE_DIR = path.resolve(__dirname, '..');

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
  return JSON.parse(fs.readFileSync(path.join(COURSE_DIR, relPath), 'utf8'));
}

function walkFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

// 1. 文件完整性
const requiredFiles = [
  'lesson.json', 'objectives.json', 'timeline.json', 'story.json', 'dialogue.json',
  'mail.json', 'im.json', 'events.json', 'interactions.json', 'acceptance.json',
  'handbook.md', 'teaching-plan.md', 'teacher-runbook.md', 'animation-storyboard.md', 'HANDOFF.md',
  'assets/asset-manifest.json', 'tests/verify-e22.mjs',
  'lab/01-初始化七表下单起点.sql', 'lab/02-反例-双扣库存与单行触发器.sql',
  'lab/03-修复-下单存储过程与集合触发器.sql', 'lab/04-DDL触发器防直播前误删表.sql',
  'lab/05-百箱双窗测试与边界记录.sql', 'lab/verify-e22-math.mjs',
  'student/E22-学生任务书.md', 'student/E22-存储过程与触发器实验记录单.md', 'student/E22-测试覆盖边界与交接声明模板.md',
];
const missing = requiredFiles.filter((f) => {
  const full = path.join(COURSE_DIR, f);
  return !fs.existsSync(full) || fs.statSync(full).size < 20;
});
check('1. 全部 26 个交付文件存在且非空', missing.length === 0, missing.join(', '));

// 2. 核心 JSON 与 K130–K138 精确核对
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

const expectedK = ['K130', 'K131', 'K132', 'K133', 'K134', 'K135', 'K136', 'K137', 'K138'];
const objK = [...new Set(objectives.objectives.flatMap((o) => o.knowledgeIds))].sort();
check(
  '2. 课次/工单 T08B/K130-K138 精确全覆盖',
  lesson.episodeId === 'E22' &&
    lesson.lessonNo === 22 &&
    JSON.stringify(lesson.tickets) === JSON.stringify(['T08B']) &&
    JSON.stringify([...lesson.knowledgePoints].sort()) === JSON.stringify(expectedK) &&
    JSON.stringify(objK) === JSON.stringify(expectedK),
  `lessonK=${lesson.knowledgePoints}, objK=${objK}`
);

// 3. 90 分钟节奏校验
const secSums = timeline.sections.map((s) => s.segments.reduce((acc, seg) => acc + seg.durationMinutes, 0));
check(
  '3. 90 分钟课堂节奏严格 45+45 且含缓冲/精简/断网预案',
  timeline.totalMinutes === 90 &&
    secSums.length === 2 &&
    secSums[0] === 45 &&
    secSums[1] === 45 &&
    timeline.bufferMinutes >= 5 &&
    Boolean(timeline.behindSchedulePlan?.minimumCorePath) &&
    Boolean(timeline.offlineFallback?.continuitySteps),
  `secSums=${secSums.join('+')}`
);

// 4. R22 彩排前瞻钩子、视角规则与 IM/事件策略
const proactiveBranches = story.acts.flatMap((a) => (a.branches || []).filter((b) => b.isStudentProactiveCatch === true));
const hasE23Hook = events.events.some((e) => e.eventId === 'EVT_E22_EARLY_CONCURRENCY_FOUND');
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
  '4. R22 前瞻彩排分支、视角规则与 IM/事件策略合规',
  proactiveBranches.length >= 2 &&
    hasE23Hook &&
    story.heroPerspectiveRules?.mistakeAttributionFixed === true &&
    imPoliciesOk &&
    eventPoliciesOk,
  `proactiveCount=${proactiveBranches.length}, hasE23Hook=${hasE23Hook}`
);

// 5. 多行订单 O2201 算术闭合与 lab/verify-e22-math.mjs 运行
const snap = interactions.primaryWidget.config.datasetSnapshot;
const mathRun = spawnSync(process.execPath, [path.join(COURSE_DIR, 'lab', 'verify-e22-math.mjs')], {
  encoding: 'utf8',
});
check(
  '5. O2201 算术模型（40/60→38/57 & 36/54 & 235 元）、师生白名单与 verify-e22-math.mjs 闭合',
  interactions.primaryWidget.widgetType === 'seven_step_card_flow' &&
    interactions.primaryWidget.executionMode === '[教学模拟与预设推演]' &&
    interactions.primaryWidget.config.cards?.length === 7 &&
    Array.isArray(lesson.studentPackageWhitelist) &&
    lesson.studentPackageWhitelist.includes('student-handbook.md') &&
    Array.isArray(lesson.teacherOnlyFiles) &&
    lesson.teacherOnlyFiles.includes('handbook.md') &&
    snap?.initialStock?.P1 === 40 &&
    snap?.initialStock?.P2 === 60 &&
    snap?.expectedAfterStock?.P1 === 38 &&
    snap?.expectedAfterStock?.P2 === 57 &&
    snap?.doubleDeductionStock?.P1 === 36 &&
    snap?.doubleDeductionStock?.P2 === 54 &&
    snap?.expectedOrderTotal === 235 &&
    mathRun.status === 0,
  mathRun.stderr || ''
);

// 6. 师生隔离、零占位符、零绝对路径、零隐私扫描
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

// 7. 相对路径引用存在性核验
const brokenPaths = [];
function verifyRelPath(refPath, baseFile) {
  if (!refPath || /^(https?:|mailto:|#)/i.test(refPath)) return;
  const clean = refPath.split('#')[0].trim();
  const resolved = path.resolve(path.dirname(baseFile), clean);
  if (!fs.existsSync(resolved)) brokenPaths.push(`${path.relative(COURSE_DIR, baseFile)} -> ${clean}`);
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
check('7. JSON 与资产清单中全部相对路径均指向真实存在文件', brokenPaths.length === 0, brokenPaths.join('; '));

console.log(`\nE22 自检汇总：${checksPassed} 项通过，${failures.length} 项失败。`);
if (failures.length > 0) process.exit(1);
