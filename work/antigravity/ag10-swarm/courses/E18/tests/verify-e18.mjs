#!/usr/bin/env node
/**
 * 第 18 课（E18）独立离线自检脚本（零外部依赖，不连接真实 SQL Server）
 * 用法：node work/antigravity/ag10-swarm/courses/E18/tests/verify-e18.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const COURSE_DIR = path.resolve(__dirname, '..');

const failures = [];
function assert(cond, msg) {
  if (!cond) failures.push(msg);
}

function readJson(relPath) {
  const full = path.join(COURSE_DIR, relPath);
  assert(fs.existsSync(full), `缺少文件: ${relPath}`);
  if (!fs.existsSync(full)) return null;
  try {
    return JSON.parse(fs.readFileSync(full, 'utf8'));
  } catch (err) {
    failures.push(`JSON 解析失败 (${relPath}): ${err.message}`);
    return null;
  }
}

// 1. 19+ 项必备文件检查
const requiredFiles = [
  'lesson.json', 'objectives.json', 'timeline.json', 'story.json', 'dialogue.json',
  'mail.json', 'im.json', 'events.json', 'interactions.json', 'acceptance.json',
  'handbook.md', 'teaching-plan.md', 'teacher-runbook.md', 'animation-storyboard.md', 'HANDOFF.md',
  'assets/asset-manifest.json', 'tests/verify-e18.mjs',
  'lab/01-七表样本与运营视图.sql', 'lab/02-索引创建与失效改写.sql',
  'lab/counterexamples-and-recovery.md', 'lab/verify-e18-sandbox.py',
  'student/任务书.md', 'student/视图边界与索引计划对照记录单.md', 'student/运营优化回信模板.md',
  'student/E18-运营慢查询原脚本-待排查.sql'
];
for (const f of requiredFiles) {
  const full = path.join(COURSE_DIR, f);
  assert(fs.existsSync(full) && fs.statSync(full).size > 100, `文件缺失或内容过短: ${f}`);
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

// 2.1 互动运行模式与师生白名单校验
assert(interactions?.primaryWidget?.executionMode === 'teaching_simulation', 'E18 interactions.json 须明确标为 teaching_simulation');
assert(interactions?.primaryWidget?.executionModeLabel === '[教学模拟与预设推演]', 'E18 interactions.json executionModeLabel 须为 [教学模拟与预设推演]');
assert(interactions?.primaryWidget?.verificationLabel === '教学模拟', 'E18 interactions.json verificationLabel 须符合 schema 枚举 教学模拟');
const wl18 = acceptance?.isolationBoundary?.studentPackageWhitelist || [];
const to18 = acceptance?.isolationBoundary?.teacherOnlyFiles || [];
assert(wl18.includes('./student-handbook.md') && !wl18.includes('./handbook.md'), 'E18 studentPackageWhitelist 须使用 ./student-handbook.md');
assert(to18.includes('./teacher-guide.md'), 'E18 teacherOnlyFiles 须包含 ./teacher-guide.md');

// 2. K100–K106 与工单 T07 精确核对
const expectedK = ['K100', 'K101', 'K102', 'K103', 'K104', 'K105', 'K106'];
assert(lesson?.episodeId === 'E18' && lesson?.lessonNo === 18, 'lesson.json 课次应为 E18 / 18');
assert(JSON.stringify(lesson?.tickets) === JSON.stringify(['T07']), 'lesson.json 工单应为 ["T07"]');
assert(lesson?.stageId === 'stage5', 'lesson.json stageId 应为 stage5');
assert(lesson?.environment?.requiresRealSqlServerInPreview === false, '预览模式禁止要求连接真实 SQL Server');
const lessonKSet = new Set(lesson?.knowledgePoints || []);
assert(lessonKSet.size === 7 && expectedK.every((k) => lessonKSet.has(k)), 'lesson.json 须精确覆盖 K100–K106');
const objKSet = new Set((objectives?.objectives || []).flatMap((o) => o.knowledgeIds || []));
assert(expectedK.every((k) => objKSet.has(k)), 'objectives.json 未完整覆盖 K100–K106');

// 3. 90 分钟（45 + 45）节奏核对
assert(timeline?.totalMinutes === 90 && timeline?.bufferMinutes >= 5, 'timeline.json 总时长须为 90 且缓冲 >= 5');
assert(timeline?.sections?.length === 2, 'timeline.json 须含 2 节');
let grandSum = 0;
for (const sec of timeline?.sections || []) {
  const segSum = (sec.segments || []).reduce((acc, s) => acc + s.durationMinutes, 0);
  assert(sec.durationMinutes === 45 && segSum === 45, `第 ${sec.sectionNo} 节时长须为 45 分钟（当前 ${segSum}）`);
  grandSum += segSum;
}
assert(grandSum === 90, `总时长须等于 90（当前 ${grandSum}）`);

// 4. 剧情与 IM/事件红线
const proactive = (story?.acts || []).flatMap((a) => a.branches || []).filter((b) => b.isStudentProactiveCatch === true);
assert(proactive.length >= 2, 'story.json 须含提前识破不强迫失误分支');
assert(story?.heroPerspectiveRules?.mistakeAttributionFixed === true, '双视角不改写犯错归属');
assert((im?.messages || []).every((m) => m.interruptible && m.expirePolicy?.dropOnLessonSwitch && m.expirePolicy?.dropOnRerun && m.expirePolicy?.dropOnReset), 'im.json 须支持打断与三类过期丢弃');
assert((events?.events || []).every((e) => e.memoryWriteRule?.requiresTeacherConfirm && e.memoryWriteRule?.revokeOnRollback), 'events.json 记忆写入须教师确认并支持回退撤销');

// 5. 运行离线 Python SQLite 沙盒复算（结果集等价与脱敏验证）
const pyRun = spawnSync('python', ['-X', 'utf8', path.join(COURSE_DIR, 'lab', 'verify-e18-sandbox.py')], { encoding: 'utf8' });
assert(pyRun.status === 0, `离线沙盒复算失败: ${pyRun.stderr || pyRun.stdout}`);
if (pyRun.status === 0) {
  const rep = JSON.parse(pyRun.stdout);
  assert(rep.monthlyView?.COOP_A === 100 && rep.monthlyView?.COOP_B === 200 && rep.monthlyView?.COOP_C === 0, '月报视图 100/200/0 复算失败');
  assert(rep.octoberPaidTotal === 300 && rep.octoberPaidOrderIds?.length === 3, '2026-10 已支付 3 单合计 300 元复算失败');
  assert(rep.betweenTrapDroppedO1803 === true, 'BETWEEN 末日陷阱复算失败');
}

// 6. 相对路径核验
const checkRel = (rel, source, baseDir = COURSE_DIR) => {
  if (!rel) return;
  assert(!/^[A-Za-z]:\\|^file:\/\//i.test(rel), `禁止绝对路径 (${source}): ${rel}`);
  const target = path.resolve(baseDir, rel);
  assert(fs.existsSync(target), `引用文件不存在 (${source}): ${rel}`);
};
if (manifest) {
  const assetsDir = path.join(COURSE_DIR, 'assets');
  for (const a of [...(manifest.visualAssets || []), ...(manifest.audioAssets || [])]) {
    checkRel(a.relativePath, `asset-manifest.${a.id}`, assetsDir);
  }
}
for (const m of mail?.inbox || []) {
  for (const att of m.attachments || []) {
    if (att.relativePath) checkRel(att.relativePath, `mail.${m.mailId}.${att.id}`);
  }
}

// 7. 师生隔离与反占位符扫描
const studentDir = path.join(COURSE_DIR, 'student');
for (const entry of fs.readdirSync(studentDir)) {
  assert(!/teacher-runbook/i.test(entry), `student/ 违规文件: ${entry}`);
  const txt = fs.readFileSync(path.join(studentDir, entry), 'utf8');
  for (const w of ['teacher-runbook', '教师走课单', '完整教师参考解', '教师专用参考答案']) {
    assert(!txt.includes(w), `student/${entry} 泄露禁用词: ${w}`);
  }
}

const walk = (dir) => {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(full);
    else if (ent.isFile() && ent.name !== 'verify-e18.mjs') {
      const txt = fs.readFileSync(full, 'utf8');
      assert(!/[A-Za-z]:\\/.test(txt), `发现盘符绝对路径: ${path.relative(COURSE_DIR, full)}`);
      for (const bp of ['后续补充', '此处填写', '待补充', '占位内容']) {
        assert(!txt.includes(bp), `发现占位符 "${bp}": ${path.relative(COURSE_DIR, full)}`);
      }
    }
  }
};
walk(COURSE_DIR);

if (failures.length) {
  console.error('E18 自检失败：');
  for (const f of failures) console.error('  -', f);
  process.exit(1);
}
console.log('E18 独立离线自检全部通过：19+ 项齐备，K100–K106 闭合，45+45=90 分钟，SQLite 沙盒三社月报 100/200/0 与范围查询 3 单 300 元等价复算闭合，师生零泄露。');
