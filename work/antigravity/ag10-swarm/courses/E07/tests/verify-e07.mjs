#!/usr/bin/env node
/**
 * E07《关系演算、安全性与等价性 · 你确定这两种写法一样吗》单课离线自检脚本（零外部依赖）
 * 用法：node work/antigravity/ag10-swarm/courses/E07/tests/verify-e07.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const COURSE_DIR = path.resolve(__dirname, '..');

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
    assert(false, `JSON 合法 ${relPath}`, err.message);
    return null;
  }
}

// 1. 核对 19 项必备交付物及所有子文件齐全非空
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
  'tests/verify-e07.mjs',
  'lab/01-samples-e07.json',
  'lab/02-eval-calculus-e07.mjs',
  'lab/03-equivalence-and-safety-counterexamples.md',
  'student/E07-独立任务单.md',
  'student/E07-反例归档与汇报模板.md',
];

for (const rf of requiredFiles) {
  const full = path.join(COURSE_DIR, rf);
  const exists = fs.existsSync(full);
  assert(exists, `必备文件存在 ${rf}`);
  if (exists) {
    const size = fs.statSync(full).size;
    assert(size > 50, `文件非空 ${rf}`, `size=${size}`);
  }
}

// 2. 加载并校验核心 JSON
const lesson = readJson('lesson.json');
const objectives = readJson('objectives.json');
const timeline = readJson('timeline.json');
const story = readJson('story.json');
const im = readJson('im.json');
const events = readJson('events.json');
const interactions = readJson('interactions.json');
const acceptance = readJson('acceptance.json');
const manifest = readJson('assets/asset-manifest.json');

if (lesson) {
  assert(lesson.episodeId === 'E07' && lesson.lessonNo === 7, 'lesson 基本编号正确');
  assert(lesson.periods === 2 && lesson.durationMinutes === 90 && lesson.room === '教室', 'lesson 学时/时长/场地正确');
  assert(JSON.stringify(lesson.tickets) === JSON.stringify(['T02']), 'lesson.tickets 精确为 [T02]');
  assert(
    JSON.stringify(lesson.knowledgePoints) === JSON.stringify(['K036', 'K037', 'K038', 'K039']),
    'lesson.knowledgePoints 精确为 [K036, K037, K038, K039]'
  );
  assert(lesson.stageId === 'stage2', 'lesson.stageId === stage2');
  assert(!lesson.environment?.verificationLabels?.includes('SQL Server正式实测'), 'E07 未虚报 SQL Server正式实测');
}

if (objectives) {
  const ks = new Set();
  for (const o of objectives.objectives || []) {
    for (const k of o.knowledgeIds || []) ks.add(k);
  }
  assert(
    ['K036', 'K037', 'K038', 'K039'].every((k) => ks.has(k)) && ks.size === 4,
    'objectives 精确覆盖 K036–K039 全部 4 点'
  );
}

// 3. 校验 45+45=90 分钟连续性与缓冲/精简/断网方案
if (timeline) {
  assert(timeline.totalMinutes === 90 && timeline.bufferMinutes >= 5, 'timeline 总时长 90 且缓冲 >= 5 分钟');
  assert(Array.isArray(timeline.sections) && timeline.sections.length === 2, 'timeline 包含严格两节');
  let grand = 0;
  let cursor = 0;
  for (const sec of timeline.sections || []) {
    let secSum = 0;
    for (const seg of sec.segments || []) {
      assert(seg.startMin === cursor, `环节连续 ${seg.id}`, `expect=${cursor}, actual=${seg.startMin}`);
      assert(seg.endMin - seg.startMin === seg.durationMinutes, `环节长度闭合 ${seg.id}`);
      secSum += seg.durationMinutes;
      cursor = seg.endMin;
    }
    assert(secSum === 45 && sec.durationMinutes === 45, `第 ${sec.sectionNo} 节严格 45 分钟`, `actual=${secSum}`);
    grand += secSum;
  }
  assert(grand === 90, '全课严格 90 分钟', `actual=${grand}`);
  assert(Boolean(timeline.behindSchedulePlan?.minimumCorePath), '具备进度落后精简方案');
  assert(Boolean(timeline.offlineFallback?.continuitySteps), '具备断网备用方案');
}

// 4. 校验剧情不强迫犯错、固定犯错归属与 IM/事件控场边界
if (story) {
  assert(Boolean(story.opening?.page1 && story.opening?.page2), 'story 具备两页动态开场');
  assert(story.heroPerspectiveRules?.mistakeAttributionFixed === true, 'mistakeAttributionFixed === true');
  const hasProactive = (story.acts || []).some((a) =>
    (a.branches || []).some((b) => b.isStudentProactiveCatch === true)
  );
  assert(hasProactive, 'story 含 isStudentProactiveCatch: true 主动识破分支');
}

if (im) {
  const okIm = (im.messages || []).every(
    (m) =>
      m.interruptible === true &&
      m.expirePolicy?.dropOnLessonSwitch === true &&
      m.expirePolicy?.dropOnRerun === true &&
      m.expirePolicy?.dropOnReset === true
  );
  assert(okIm, 'im 消息全部支持可打断且切课/重跑/重置即刻丢弃');
}

if (events) {
  const hasCanonicalEvent = (events.events || []).some((e) => e.eventId === 'EVT_E07_CANCELLED_COUNTEREXAMPLE');
  assert(hasCanonicalEvent, 'events 对齐全局时间轴 EVT_E07_CANCELLED_COUNTEREXAMPLE');
  const okEv = (events.events || []).every(
    (e) =>
      e.memoryWriteRule?.requiresTeacherConfirm === true &&
      e.memoryWriteRule?.revokeOnRollback === true &&
      Boolean(e.skipModeFallback?.injectedContext)
  );
  assert(okEv, 'events 全部满足教师确认写入、回退撤回与跳课兼容');
}

// 5. 实际运行离线关系演算沙盒脚本 lab/02-eval-calculus-e07.mjs 验证全部数学逻辑闭合
const evalScript = path.join(COURSE_DIR, 'lab', '02-eval-calculus-e07.mjs');
const proc = spawnSync(process.execPath, [evalScript], { encoding: 'utf8', timeout: 10000 });
assert(proc.status === 0, 'lab/02-eval-calculus-e07.mjs 沙盒实算脚本运行成功', proc.stderr || '');
if (proc.status === 0) {
  try {
    const out = JSON.parse(proc.stdout);
    assert(out.datasetA?.allThreeEnginesMatch === true && out.datasetA?.rulesCoincideOnDatasetA === true, 'Dataset A 三引擎一致且两规则巧合一致');
    assert(out.datasetB?.allThreeEnginesMatch === true && out.datasetB?.rulesDivergeOnDatasetB === true, 'Dataset B 三引擎一致且取消单触发分叉');
    assert(JSON.stringify(out.datasetB?.trc?.ruleA) === JSON.stringify(['COOP_TEST_ZERO']), 'Dataset B 规则甲精确返回 [COOP_TEST_ZERO]');
    assert(
      JSON.stringify(out.datasetB?.trc?.ruleB) === JSON.stringify(['COOP_TEST_CANCEL', 'COOP_TEST_ZERO']),
      'Dataset B 规则乙精确返回 [COOP_TEST_CANCEL, COOP_TEST_ZERO]'
    );
    assert(out.selectionPushdown?.identical === true && out.selectionPushdown?.intermediateRowsAfterPushdown === 2, '选择下推等价且中间行数 3→2');
    assert(out.safetyCheck?.leakedPhantoms?.length === 2, '安全性演示成功检出 2 条越界虚拟元组');
  } catch (err) {
    assert(false, '沙盒实算输出 JSON 解析失败', err.message);
  }
}

// 6. 校验资产清单中全部已复用资产真实存在于磁盘
if (manifest) {
  const manifestDir = path.join(COURSE_DIR, 'assets');
  for (const ast of manifest.assets || []) {
    const resolved = path.resolve(manifestDir, ast.relativePath);
    assert(fs.existsSync(resolved), `资产文件存在 ${ast.assetId}`);
  }
}

// 7. 校验防剧透红线（不得在 E07 把真实 COOP_C 写成已有取消单）与师生隔离
const samplesText = fs.readFileSync(path.join(COURSE_DIR, 'lab', '01-samples-e07.json'), 'utf8');
assert(!/"CoopID"\s*:\s*"COOP_C"/.test(samplesText), '反例样本使用合成测试社 COOP_TEST_CANCEL，未剧透真实 COOP_C');

const studentDir = path.join(COURSE_DIR, 'student');
const forbiddenInStudent = [/teacher-runbook/i, /教师走课单/, /完整教师参考解/, /教师专用参考答案/, /标准答案/];
for (const name of fs.readdirSync(studentDir)) {
  const content = fs.readFileSync(path.join(studentDir, name), 'utf8');
  for (const re of forbiddenInStudent) {
    assert(!re.test(content) && !re.test(name), `student/${name} 无教师禁用词 ${re}`);
  }
}

if (interactions && acceptance) {
  const validModes = new Set(['[沙盒实时计算]', '[教学模拟与预设推演]', '[SQL Server 真实执行(待实机接入)]']);
  const pw = interactions.primaryWidget;
  assert(pw?.widgetType === 'seven_step_card_flow', 'interactions 对齐 seven_step_card_flow');
  assert(validModes.has(pw?.executionMode), 'interactions.primaryWidget 明确标注合规 executionMode');
  assert(
    !(pw?.widgetType === 'seven_step_card_flow' && (pw?.executionMode === '[沙盒实时计算]' || pw?.verificationLabel === '沙盒实算')),
    'seven_step_card_flow 严禁冒充沙盒实算'
  );
  assert((pw?.config?.cards || []).length === 7, 'interactions 完整覆盖 7 步卡片流');
  assert(acceptance.privacyAndSafetyChecks?.syntheticDataOnly === true, 'acceptance 隐私安全声明闭合');
  const wl = acceptance.isolationBoundary?.studentPackageWhitelist || [];
  const lessonWl = lesson?.studentPackageWhitelist || [];
  assert(wl.includes('./student-handbook.md') && lessonWl.includes('./student-handbook.md'), 'studentPackageWhitelist 改用 ./student-handbook.md');
  assert(!wl.includes('./handbook.md') && !wl.includes('./teacher-runbook.md'), 'studentPackageWhitelist 零教师/原版 handbook 混入');
  const mail = readJson('mail.json');
  const mailPaths = (mail?.inbox || []).flatMap((m) => (m.attachments || []).map((a) => a.relativePath));
  assert(!mailPaths.includes('./handbook.md'), 'mail.json 附件不指向教师/原版 ./handbook.md');
  const dirtyRefs = requiredFiles
    .filter((f) => f !== 'HANDOFF.md' && f !== 'tests/verify-e07.mjs')
    .filter((f) => /ag09-swarm|\bTODO\b|\bTBD\b|后续补充|待补充/.test(fs.readFileSync(path.join(COURSE_DIR, f), 'utf8')));
  assert(dirtyRefs.length === 0, '非 HANDOFF 核心文件零 ag09-swarm 残留与零 TODO/占位符', dirtyRefs.join(', '));
}

const passed = checks.filter((c) => c.ok).length;
console.log(`[verify-e07] 检查项总数=${checks.length} | 通过=${passed} | 失败=${errors.length}`);
if (errors.length > 0) {
  for (const e of errors) console.error(`  [FAIL] ${e}`);
  process.exit(1);
}
console.log('[verify-e07] PASS - E07 全部 19 项交付物、关系演算沙盒实算与防剧透/师生隔离校验通过');
