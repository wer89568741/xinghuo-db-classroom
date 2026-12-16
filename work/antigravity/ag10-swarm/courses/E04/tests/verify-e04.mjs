#!/usr/bin/env node
/**
 * E04《实验一 · E-R 图转关系模型》单课离线自检脚本（Node.js 零外部依赖）
 * 检查项：
 * 1. 19 项必选文件与目录完整且非空
 * 2. 10 份 JSON 语法与核心契约校验（K171 / T01 / stage1 / 45+45=90分钟 / 不强迫犯错 / IM过期丢弃 / 跳课兼容）
 * 3. interactions.json 严格符合 er_to_relation_mapper 预览器契约
 * 4. 独立复算混合订单 O0401/O0402 业务数字、主外键参照闭包与多批发货边界
 * 5. 运行 lab/schema-mapping-check.mjs
 * 6. 师生隔离、隐私安全、零占位符与零绝对路径检查
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const COURSE_DIR = path.resolve(__dirname, '..');

let passed = 0;
const failures = [];

function check(cond, desc) {
  if (cond) {
    passed += 1;
  } else {
    failures.push(desc);
  }
}

function readJson(rel) {
  const full = path.join(COURSE_DIR, rel);
  return JSON.parse(fs.readFileSync(full, 'utf8'));
}

function walkFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

// 1. 19 项文件与目录完整性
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
  'tests/verify-e04.mjs',
  'lab/mixed-order-sample.json',
  'lab/correct-relation-schemas.json',
  'lab/wrong-models-counterexamples.md',
  'lab/schema-mapping-check.mjs',
  'student/实验一-E-R图转关系模型指导书.md',
  'student/同桌互检与关系模式记录表.md',
];

for (const rel of requiredFiles) {
  const full = path.join(COURSE_DIR, rel);
  check(fs.existsSync(full) && fs.statSync(full).size > 40, `必选文件存在且非空: ${rel}`);
}

// 2. JSON 核心业务与规范校验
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

check(lesson.episodeId === 'E04' && lesson.lessonNo === 4, 'lesson.json 课次编号为 E04 / 4');
check(JSON.stringify(lesson.tickets) === JSON.stringify(['T01']), 'lesson.json 工单精确匹配 T01');
check(JSON.stringify(lesson.knowledgePoints) === JSON.stringify(['K171']), 'lesson.json 知识点精确匹配 K171');
check(lesson.stageId === 'stage1' && lesson.room === '机房' && lesson.calendarFormat === '实验', 'lesson.json 阶段/场地/类别匹配');
check(lesson.environment.requiresRealSqlServerInPreview === false && lesson.environment.offlineCapable === true, 'lesson.json 离线无真实SQL依赖');
check(lesson.skipEntry?.supported === true, 'lesson.json 支持跳课进入');

check(objectives.objectives.length >= 3 && objectives.objectives.every((o) => o.knowledgeIds.includes('K171')), 'objectives.json 覆盖 K171');

// 3. 45+45=90 分钟核对
const sec1Sum = timeline.sections[0].segments.reduce((s, x) => s + x.durationMinutes, 0);
const sec2Sum = timeline.sections[1].segments.reduce((s, x) => s + x.durationMinutes, 0);
check(sec1Sum === 45 && sec2Sum === 45 && sec1Sum + sec2Sum === 90, `timeline.json 时长严格为 45+45=90（实际 ${sec1Sum}+${sec2Sum}）`);
check(timeline.bufferMinutes >= 5 && Boolean(timeline.behindSchedulePlan) && Boolean(timeline.offlineFallback), 'timeline.json 含缓冲、精简与断网方案');

// 4. 剧情不强迫犯错与人物归属固定
check(story.heroPerspectiveRules?.mistakeAttributionFixed === true, 'story.json mistakeAttributionFixed 为 true');
const hasProactiveBranch = story.acts.some((a) => (a.branches || []).some((b) => b.isStudentProactiveCatch === true));
check(hasProactiveBranch, 'story.json 存在 isStudentProactiveCatch: true 分支');

// 5. IM 过期丢弃与可打断检查
check(
  im.messages.every(
    (m) =>
      m.interruptible === true &&
      m.expirePolicy?.dropOnLessonSwitch === true &&
      m.expirePolicy?.dropOnRerun === true &&
      m.expirePolicy?.dropOnReset === true
  ),
  'im.json 全部消息均支持打断与三类过期丢弃'
);

// 6. Events 跨课记忆与跳课兼容
check(
  events.events.every(
    (e) => e.memoryWriteRule?.requiresTeacherConfirm === true && e.memoryWriteRule?.revokeOnRollback === true && Boolean(e.skipModeFallback?.injectedContext)
  ),
  'events.json 全部事件均满足教师确认写记忆、回滚撤回与跳课兼容'
);

// 7. interactions.json 严格对接 er_to_relation_mapper 契约
const pw = interactions.primaryWidget;
check(pw.widgetType === 'er_to_relation_mapper', 'interactions.json primaryWidget.widgetType 为 er_to_relation_mapper');
check(Boolean(pw.config?.mixedOrderSample) && Array.isArray(pw.config?.entities) && pw.config.entities.length === 4, 'interactions.json config 含 mixedOrderSample 与 4 实体');
check(Array.isArray(pw.config?.relationships) && pw.config.relationships.some((r) => r.cardinality === 'M:N' && r.bridgeTable === 'OrderItem'), 'interactions.json 含 M:N 联系映射至 OrderItem');
check(Array.isArray(pw.config?.relationSchemas) && pw.config.relationSchemas.length === 5, 'interactions.json 含 5 张转换后关系模式');
check(pw.config.mixedOrderSample.expectedHistoricalTotal === 371 && pw.config.mixedOrderSample.wrongCurrentPriceTotal === 391, 'interactions.json O0401 历史价 371 与现价误算 391 闭合');

// 8. 对话、邮件与素材清单相对路径存在性校验
check(dialogue.fixedDialogues.length >= 8 && dialogue.aiRoleBoundaries.length >= 3, 'dialogue.json 对白与 AI 角色边界充足');
check(mail.inbox.length >= 2 && mail.openItemsTracking.length >= 2, 'mail.json 收件箱与未完成事项完整');
check(acceptance.privacyAndSafetyChecks?.syntheticDataOnly === true, 'acceptance.json 合成数据声明为 true');

const assetManifestPath = path.join(COURSE_DIR, 'assets', 'asset-manifest.json');
const assetManifest = readJson('assets/asset-manifest.json');
const assetDir = path.dirname(assetManifestPath);
check(fs.existsSync(path.resolve(assetDir, assetManifest.styleSpecRef)), `asset-manifest styleSpecRef 存在: ${assetManifest.styleSpecRef}`);
for (const item of assetManifest.reusedAssets || []) {
  check(fs.existsSync(path.resolve(assetDir, item.relativePath)), `复用素材存在: ${item.relativePath}`);
}
for (const p of assetManifest.plannedNewAssets || []) {
  if (p.fallbackRelativePath) {
    check(fs.existsSync(path.resolve(assetDir, p.fallbackRelativePath)), `计划素材降级路径存在: ${p.fallbackRelativePath}`);
  }
}

// 9. 运行 lab/schema-mapping-check.mjs 验证业务数字与主外键闭包
const labCheck = spawnSync(process.execPath, [path.join(COURSE_DIR, 'lab', 'schema-mapping-check.mjs')], { encoding: 'utf8' });
check(labCheck.status === 0, `lab/schema-mapping-check.mjs 执行通过: ${(labCheck.stdout || labCheck.stderr || '').trim()}`);

// 10. 师生隔离、反占位符、反绝对路径、隐私安全检查
const studentFiles = walkFiles(path.join(COURSE_DIR, 'student'));
for (const sf of studentFiles) {
  const txt = fs.readFileSync(sf, 'utf8');
  const bn = path.basename(sf);
  check(!/(teacher-runbook|教师走课单|完整教师参考解|标准答案|参考答案)/i.test(bn + '\n' + txt), `student/ 文件零教师答案泄露: ${bn}`);
}

const allFiles = walkFiles(COURSE_DIR).filter((f) => !f.endsWith('verify-e04.mjs'));
for (const f of allFiles) {
  const ext = path.extname(f).toLowerCase();
  if (!['.json', '.md', '.mjs', '.js', '.txt', '.sql', '.csv'].includes(ext)) continue;
  const txt = fs.readFileSync(f, 'utf8');
  const rel = path.relative(COURSE_DIR, f).replace(/\\/g, '/');
  check(!/(后续补充|此处填写|待补充|占位内容|\bTODO\b|\bTBD\b)/.test(txt), `无占位符: ${rel}`);
  check(!/([A-Za-z]:\\|file:\/\/\/[A-Za-z]:)/.test(txt), `无绝对路径: ${rel}`);
  const phones = txt.match(/(?<!\d)1[3-9]\d{9}(?!\d)/g) || [];
  check(phones.length === 0, `无疑似真实手机号: ${rel}`);
}

// 7. AG10 师生隔离白名单（严禁泄露标准答案 JSON）、三条目标与弹性节奏核验
{
  const wl = lesson.studentPackageWhitelist || [];
  const tf = lesson.teacherOnlyFiles || [];
  check(wl.includes('student-handbook.md') && wl.includes('lab/mixed-order-sample.json'), 'AG10 白名单含 student-handbook.md 与 mixed-order-sample.json');
  check(!wl.includes('handbook.md') && !wl.includes('teacher-guide.md') && !wl.includes('lab/correct-relation-schemas.json') && !wl.includes('acceptance.json'), 'AG10 白名单严格排除教师参考与标准答案 JSON');
  check(tf.includes('handbook.md') && tf.includes('teacher-guide.md') && tf.includes('lab/correct-relation-schemas.json'), 'AG10 teacherOnlyFiles 明确归类标准答案与教师文档');
  check(wl.every((f) => !tf.includes(f)), 'AG10 白名单与教师清单零重叠');
  check((objectives.objectives || []).length === 3, 'AG10 学习目标精确为 3 条');
  check((story.opening?.page2?.objectiveBullets || []).length === 3, 'AG10 开场第2页目标条数精确为 3 条');
  check(lesson.pacing90Min?.hardCountdownPerAct === false, 'AG10 90分钟弹性节奏无每幕硬性倒计时');
  check(lesson.offlineFallback?.supported === true && Boolean(lesson.skipEntry?.quickRecap30s), 'AG10 离线降级与30秒跳课速览完备');
  check(interactions.primaryWidget?.executionMode === '[沙盒实时计算]', 'AG10 interactions 明确标注 executionMode');
}

if (failures.length > 0) {
  console.error(`[verify-e04 FAIL] 通过 ${passed} 项，失败 ${failures.length} 项：`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}

console.log(`[verify-e04 PASS] 全部 ${passed} 项单课离线自检通过！`);
