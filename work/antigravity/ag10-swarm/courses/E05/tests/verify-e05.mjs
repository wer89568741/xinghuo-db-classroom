#!/usr/bin/env node
/**
 * E05《逻辑设计与物理设计》单课离线自检脚本（Node.js 零外部依赖）
 * 检查范围：19 项完备性、90 分钟 45+45、K025 精确一致、业务数字复算（240 vs 275 / 3 vs 2）、
 *          不强迫犯错分支、防剧透守卫、师生隔离与全部相对路径存在性。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const E05_DIR = path.resolve(__dirname, '..');

function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(E05_DIR, rel), 'utf8'));
}

const results = [];
function check(name, cond, detail = '') {
  results.push({ name, pass: Boolean(cond), detail });
}

// 1. 19 项结构完备检查
const requiredFiles = [
  'lesson.json', 'objectives.json', 'timeline.json', 'story.json', 'dialogue.json',
  'mail.json', 'im.json', 'events.json', 'interactions.json', 'acceptance.json',
  'handbook.md', 'teaching-plan.md', 'teacher-runbook.md', 'animation-storyboard.md', 'HANDOFF.md',
  'assets/asset-manifest.json', 'tests/verify-e05.mjs',
  'lab/change-requests-brief-e05.json', 'lab/change-requests-e05.json', 'lab/coop-signing-vs-report-e05.json', 'lab/evaluate-changes.mjs',
  'student/E05-学生任务书.md', 'student/E05-逻辑与物理变更分类记录单.md', 'student/E05-值班手册变更说明页模板.md',
];
const missing = requiredFiles.filter((f) => !fs.existsSync(path.join(E05_DIR, f)));
check('19项核心结构与交付文件完备', missing.length === 0, missing.join(', '));

// 2. lesson & K025 核验
const lesson = readJson('lesson.json');
const objectives = readJson('objectives.json');
check('课次与工单/阶段/场地准确 (E05/T01/stage1/教室)', lesson.episodeId === 'E05' && lesson.lessonNo === 5 && lesson.tickets.join(',') === 'T01' && lesson.stageId === 'stage1' && lesson.room === '教室');
check('K 号精确覆盖 K025 且所有目标关联 K025', lesson.knowledgePoints.length === 1 && lesson.knowledgePoints[0] === 'K025' && objectives.objectives.every((o) => o.knowledgeIds.includes('K025')));

// 3. 90 分钟 45+45 时长与缓冲校验
const timeline = readJson('timeline.json');
const s1 = timeline.sections[0].segments.reduce((a, b) => a + b.durationMinutes, 0);
const s2 = timeline.sections[1].segments.reduce((a, b) => a + b.durationMinutes, 0);
check('90分钟严格等于 45+45 且 buffer >= 5', timeline.totalMinutes === 90 && s1 === 45 && s2 === 45 && timeline.bufferMinutes >= 5, `s1=${s1}, s2=${s2}, buf=${timeline.bufferMinutes}`);

// 4. 不强迫犯错与双视角规则
const story = readJson('story.json');
const proactiveBranches = story.acts.flatMap((a) => a.branches || []).filter((b) => b.isStudentProactiveCatch === true);
check('至少含 1 个不强迫犯错主动识破分支且犯错归属固定', proactiveBranches.length >= 2 && story.heroPerspectiveRules.mistakeAttributionFixed === true, `proactive=${proactiveBranches.length}`);

// 5. IM 可打断与三项过期丢弃
const im = readJson('im.json');
check('全部 IM 消息可打断且三项 expirePolicy 全为 true', im.messages.every((m) => m.interruptible === true && m.expirePolicy.dropOnLessonSwitch && m.expirePolicy.dropOnRerun && m.expirePolicy.dropOnReset));

// 6. 业务数据独立验算（运行 evaluate-changes.mjs）
const evalRun = spawnSync(process.execPath, [path.join(E05_DIR, 'lab', 'evaluate-changes.mjs')], { encoding: 'utf8' });
check('lab/evaluate-changes.mjs 离线教学模拟验算 6/6 通过', evalRun.status === 0, evalRun.stderr || evalRun.stdout.trim().split('\n').pop());

// 7. 防剧透与跨文件师生隔离检查（学生包与邮件附件严禁泄露参考答案或命中 teacherOnlyFiles）
const dialogueRaw = fs.readFileSync(path.join(E05_DIR, 'dialogue.json'), 'utf8');
const studentFiles = fs.readdirSync(path.join(E05_DIR, 'student')).map((f) => fs.readFileSync(path.join(E05_DIR, 'student', f), 'utf8')).join('\n');
check('学生包隔离检查（零教师走课单/参考答案/敏感隐私）', !/teacher-runbook|教师走课单|完整教师参考解|1[3-9]\d{9}/.test(studentFiles));
check('防剧透守卫：固定对白与学生包未提前泄露“山南社只有取消单”', !/山南.*只有取消单|COOP_C.*只有取消单/.test(studentFiles + '\n' + JSON.stringify(JSON.parse(dialogueRaw).fixedDialogues)));

const mail = readJson('mail.json');
const acceptance = readJson('acceptance.json');
const briefRaw = fs.readFileSync(path.join(E05_DIR, 'lab', 'change-requests-brief-e05.json'), 'utf8');
const teacherOnlySet = new Set(acceptance.isolationBoundary.teacherOnlyFiles.map((p) => path.resolve(E05_DIR, p)));
const mailAttPaths = mail.inbox.flatMap((m) => (m.attachments || []).map((a) => a.relativePath)).filter(Boolean);
const leakedMailAtt = mailAttPaths.filter((p) => teacherOnlySet.has(path.resolve(E05_DIR, p)));
check('邮件附件跨文件隔离检查（零命中 teacherOnlyFiles）', leakedMailAtt.length === 0, leakedMailAtt.join(', '));
check('纯净题面附件 change-requests-brief-e05.json 零分类答案字段', !/"layer"|"requiresBusinessConfirm"|"altersOrderSemantics"|"distortedTotalIfUnitPriceDeleted"|"distortionDelta"/.test(briefRaw));

// 8. asset-manifest.json 相对路径全部真实存在
const manifest = readJson('assets/asset-manifest.json');
const manifestDir = path.join(E05_DIR, 'assets');
const relPaths = [];
for (const a of manifest.visualAssets) {
  if (a.relativePath) relPaths.push(a.relativePath);
  if (Array.isArray(a.files)) relPaths.push(...a.files);
}
for (const x of [...manifest.labArtifacts, ...manifest.studentMaterials]) {
  if (x.relativePath) relPaths.push(x.relativePath);
}
const broken = relPaths.filter((p) => !fs.existsSync(path.resolve(manifestDir, p)));
check('asset-manifest.json 全部相对路径真实存在', broken.length === 0, broken.join(', '));

// 9. AG10 专项校验：运行方式诚实标注、学生包白名单用 student-handbook.md、零 ag09-swarm 残留与占位符
const interactions = readJson('interactions.json');
const validModes = new Set(['[沙盒实时计算]', '[教学模拟与预设推演]', '[SQL Server 真实执行(待实机接入)]']);
const pw = interactions.primaryWidget;
const noFakeSandbox = !(pw.widgetType === 'seven_step_card_flow' && (pw.executionMode === '[沙盒实时计算]' || pw.verificationLabel === '沙盒实算'));
check('interactions.json 明确标注运行方式且不以预设卡片冒充沙盒实算', validModes.has(pw.executionMode) && noFakeSandbox, `type=${pw.widgetType}, mode=${pw.executionMode}`);

const wl = acceptance.isolationBoundary.studentPackageWhitelist || [];
const lessonWl = lesson.studentPackageWhitelist || [];
check('studentPackageWhitelist 改用 student-handbook.md 且零教师文件混入', wl.includes('./student-handbook.md') && lessonWl.includes('./student-handbook.md') && !wl.includes('./handbook.md') && !wl.includes('./teacher-runbook.md'));

const scanFiles = requiredFiles.filter((f) => f !== 'HANDOFF.md' && f !== 'tests/verify-e05.mjs');
const dirtyRefs = scanFiles.filter((f) => /ag09-swarm|\bTODO\b|\bTBD\b|后续补充|待补充/.test(fs.readFileSync(path.join(E05_DIR, f), 'utf8')));
check('非 HANDOFF 核心文件零 ag09-swarm 残留与零 TODO/占位符', dirtyRefs.length === 0, dirtyRefs.join(', '));

console.log('=== verify-e05.mjs 离线自检报告 ===');
for (const r of results) {
  console.log(`${r.pass ? '[PASS]' : '[FAIL]'} ${r.name}${r.detail ? ` (${r.detail})` : ''}`);
}
const failed = results.filter((r) => !r.pass);
if (failed.length > 0) {
  process.exit(1);
}
console.log(`E05 VERIFY PASSED: ${results.length}/${results.length}`);
