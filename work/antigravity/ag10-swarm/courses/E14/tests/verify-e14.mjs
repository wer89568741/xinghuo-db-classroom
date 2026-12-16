#!/usr/bin/env node
/**
 * E14《模式分解 · 拆散容易，拼回来呢》单课离线自检脚本（Node.js 零外部依赖）
 * 检查项：
 * 1. 19 项必选文件与目录完整且非空
 * 2. 10 份 JSON 结构与课程映射（T03 / K057-K059 / stage4 / 45+45=90分钟 / 不强迫犯错 / IM过期丢弃 / 跳课兼容）
 * 3. interactions.json 严格对接 normalization_workbench 契约与 149 vs 157 / 2→4 虚假元组闭环
 * 4. 实际执行 lab/lossless-join-verifier.mjs 验证 Chase 无损算法、6 组 FD 保持与七表回连
 * 5. 静态核对 lab/01-七表定稿与回连校验.sql 不含受保护五库名称且包含全部 7 张核心表
 * 6. assets/asset-manifest.json 复用与降级路径磁盘存在性
 * 7. 师生严格隔离、隐私安全、零占位符与零绝对路径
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
  if (cond) passed += 1;
  else failures.push(desc);
}

function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(COURSE_DIR, rel), 'utf8'));
}

function walkFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

// 1. 必选文件与子目录完整性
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
  'tests/verify-e14.mjs',
  'lab/seven-table-dataset.json',
  'lab/lossless-join-verifier.mjs',
  'lab/01-七表定稿与回连校验.sql',
  'student/E14-模式分解与七表回连实操单.md',
  'student/七表定稿新旧对照与联合署名回信模板.md',
];

for (const rel of requiredFiles) {
  const full = path.join(COURSE_DIR, rel);
  check(fs.existsSync(full) && fs.statSync(full).size > 40, `必选文件存在且非空: ${rel}`);
}

// 2. 10 份核心 JSON 契约校验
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

check(lesson.episodeId === 'E14' && lesson.lessonNo === 14 && lesson.week === 7, 'lesson.json 课次与周次正确');
check(JSON.stringify(lesson.tickets) === JSON.stringify(['T03']), 'lesson.json 工单精确匹配 T03');
check(JSON.stringify(lesson.knowledgePoints) === JSON.stringify(['K057', 'K058', 'K059']), 'lesson.json 知识点精确匹配 K057/K058/K059');
check(lesson.stageId === 'stage4' && lesson.room === '机房' && lesson.calendarFormat === '理论', 'lesson.json 阶段/场地/类别匹配');
check(lesson.environment.requiresRealSqlServerInPreview === false && lesson.environment.offlineCapable === true, 'lesson.json 离线无真实库依赖');
check(lesson.skipEntry?.supported === true, 'lesson.json 支持跳课进入');

const objKs = new Set(objectives.objectives.flatMap((o) => o.knowledgeIds));
check(objKs.has('K057') && objKs.has('K058') && objKs.has('K059'), 'objectives.json 完整覆盖 K057/K058/K059');

// 3. 45+45=90 分钟校验
const s1 = timeline.sections[0].segments.reduce((a, b) => a + b.durationMinutes, 0);
const s2 = timeline.sections[1].segments.reduce((a, b) => a + b.durationMinutes, 0);
check(s1 === 45 && s2 === 45 && s1 + s2 === 90, `timeline.json 时长严格为 45+45=90（实际 ${s1}+${s2}）`);
check(timeline.bufferMinutes >= 5 && Boolean(timeline.behindSchedulePlan) && Boolean(timeline.offlineFallback), 'timeline.json 含缓冲、精简与断网预案');

// 4. 剧情、IM、Events 红线校验
check(story.heroPerspectiveRules?.mistakeAttributionFixed === true, 'story.json mistakeAttributionFixed 为 true');
check(story.acts.some((a) => (a.branches || []).some((b) => b.isStudentProactiveCatch === true)), 'story.json 含不强迫犯错分支');
check(
  im.messages.every(
    (m) =>
      m.interruptible === true &&
      m.expirePolicy?.dropOnLessonSwitch === true &&
      m.expirePolicy?.dropOnRerun === true &&
      m.expirePolicy?.dropOnReset === true
  ),
  'im.json 全部消息可打断且三项过期丢弃全 true'
);
check(
  events.events.some((e) => e.eventId === 'EVT_E14_SEVEN_TABLES_SIGNED') &&
    events.events.every(
      (e) => e.memoryWriteRule?.requiresTeacherConfirm === true && e.memoryWriteRule?.revokeOnRollback === true && Boolean(e.skipModeFallback?.injectedContext)
    ),
  'events.json 对齐 EVT_E14_SEVEN_TABLES_SIGNED 且满足教师确认写记忆与跳课兼容'
);

// 5. interactions.json 契约与业务数字校验（AG10-P1-005 专属绑定防串台）
const pw = interactions.primaryWidget;
check(pw.widgetType === 'decomposition_lossless_lab', 'interactions.json widgetType 为 E14 专属 decomposition_lossless_lab');
check(pw.executionMode === '[沙盒实时计算]' && pw.verificationLabel === '[沙盒实时计算]', 'interactions.json 明确标定 [沙盒实时计算]');
check(pw.episodeBinding?.episodeId === 'E14', 'interactions.json episodeBinding 锁定为 E14');
check(Array.isArray(pw.config?.wideTableRows) && pw.config.wideTableRows.length === 3, 'interactions.json 含 3 行原始宽表样例');
check(Array.isArray(pw.config?.fds) && pw.config.fds.length === 6, 'interactions.json 含 6 组核心函数依赖');
check(Array.isArray(pw.config?.stages) && pw.config.stages.length === 3, 'interactions.json 含 1NF/2NF/3NF 三阶段');
check(pw.config?.rejoinProof?.expectedHistoricalTotal === 149 && pw.config?.rejoinProof?.wrongCurrentPriceTotal === 157, 'interactions.json 149 vs 157 闭环');
check(pw.config?.losslessCounterexample?.joinedRowCount === 4 && pw.config?.losslessCounterexample?.spuriousRows?.length === 2, 'interactions.json 2→4 行虚假元组反例闭环');

// AG10-P1-005 专项回归：检查 E14 核心文档与数据严禁残留 E13 错配提示
for (const relCheck of ['lesson.json', 'story.json', 'teaching-plan.md', 'handbook.md', 'interactions.json']) {
  const txtCheck = fs.readFileSync(path.join(COURSE_DIR, relCheck), 'utf8');
  const cleaned = relCheck === 'interactions.json'
    ? txtCheck.replace(/"forbidCrossEpisodeLabels"\s*:\s*\[[\s\S]*?\]/, '')
    : txtCheck;
  check(!/(已自动加载\s*E13|E13\s*实盘|E13\/interactions\.json)/i.test(cleaned), `AG10-P1-005 零 E13 错配来源提示: ${relCheck}`);
}

// 师生隔离白名单核验（使用 student-handbook.md 而非 handbook.md）
const wl = acceptance.isolationBoundary?.studentPackageWhitelist || [];
check(wl.includes('./student-handbook.md'), 'studentPackageWhitelist 包含学生安全版 ./student-handbook.md');
check(!wl.includes('./handbook.md'), 'studentPackageWhitelist 不包含 ./handbook.md');
check(JSON.stringify(lesson.studentPackageWhitelist) === JSON.stringify(wl), 'lesson.json 与 acceptance.json studentPackageWhitelist 同步一致');

// 6. 实跑 lab/lossless-join-verifier.mjs
const labProc = spawnSync(process.execPath, [path.join(COURSE_DIR, 'lab', 'lossless-join-verifier.mjs')], { encoding: 'utf8' });
check(labProc.status === 0, `lab/lossless-join-verifier.mjs 离线沙盒实算通过: ${(labProc.stdout || labProc.stderr || '').trim()}`);

// 7. 静态核对 SQL 脚本安全边界（保护五库 + 完整七表）
const sqlText = fs.readFileSync(path.join(COURSE_DIR, 'lab', '01-七表定稿与回连校验.sql'), 'utf8');
check(/USE\s+XiangNong_Stage4_E14Lab/i.test(sqlText), 'SQL 脚本限定独立练习库 XiangNong_Stage4_E14Lab');
check(!/\bUSE\s+(XiangNong_Lab|XiangNong_Lab_Full|XiangNong_Lab_Diff|XiangNong_Lab_Time|XN24_01)\b/i.test(sqlText), 'SQL 脚本严禁切换或修改受保护五库');
for (const tbl of ['Cooperative', 'Category', 'Product', 'Customer', 'Orders', 'OrderItem', 'SettlementLog']) {
  check(new RegExp(`CREATE\\s+TABLE\\s+dbo\\.${tbl}\\b`, 'i').test(sqlText), `SQL 脚本定义完整七表之 dbo.${tbl}`);
}

// 8. assets/asset-manifest.json 真实相对路径存在性检查
const amPath = path.join(COURSE_DIR, 'assets', 'asset-manifest.json');
const am = readJson('assets/asset-manifest.json');
const amDir = path.dirname(amPath);
check(fs.existsSync(path.resolve(amDir, am.styleSpecRef)), `asset-manifest styleSpecRef 存在: ${am.styleSpecRef}`);
for (const item of am.reusedAssets || []) {
  check(fs.existsSync(path.resolve(amDir, item.relativePath)), `复用素材存在: ${item.relativePath}`);
}
for (const p of am.plannedNewAssets || []) {
  if (p.fallbackRelativePath) {
    check(fs.existsSync(path.resolve(amDir, p.fallbackRelativePath)), `计划素材降级路径存在: ${p.fallbackRelativePath}`);
  }
}

// 9. 师生隔离、反占位符、反绝对路径、隐私安全检查
for (const sf of walkFiles(path.join(COURSE_DIR, 'student'))) {
  const txt = fs.readFileSync(sf, 'utf8');
  const bn = path.basename(sf);
  check(!/(teacher-runbook|教师走课单|完整教师参考解|标准答案|参考答案)/i.test(bn + '\n' + txt), `student/ 零教师答案泄露: ${bn}`);
}

for (const f of walkFiles(COURSE_DIR).filter((x) => !x.endsWith('verify-e14.mjs'))) {
  const ext = path.extname(f).toLowerCase();
  if (!['.json', '.md', '.mjs', '.js', '.sql', '.txt', '.csv'].includes(ext)) continue;
  const txt = fs.readFileSync(f, 'utf8');
  const rel = path.relative(COURSE_DIR, f).replace(/\\/g, '/');
  check(!/(后续补充|此处填写|待补充|占位内容|\bTODO\b|\bTBD\b)/.test(txt), `无占位符: ${rel}`);
  check(!/([A-Za-z]:\\|file:\/\/\/[A-Za-z]:)/.test(txt), `无绝对路径: ${rel}`);
  const phones = txt.match(/(?<!\d)1[3-9]\d{9}(?!\d)/g) || [];
  check(phones.length === 0, `无疑似真实手机号: ${rel}`);
}

check(dialogue.fixedDialogues.length >= 8 && dialogue.aiRoleBoundaries.length >= 3, 'dialogue.json 对白与 AI 角色边界充足');
check(mail.inbox.length >= 2 && mail.openItemsTracking.length >= 2, 'mail.json 收件箱与未完成事项完整');
check(acceptance.privacyAndSafetyChecks?.syntheticDataOnly === true, 'acceptance.json 合成数据声明为 true');

if (failures.length > 0) {
  console.error(`[verify-e14 FAIL] 通过 ${passed} 项，失败 ${failures.length} 项：`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}

console.log(`[verify-e14 PASS] 全部 ${passed} 项单课离线自检通过！`);
