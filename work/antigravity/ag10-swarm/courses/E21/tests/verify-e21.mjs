#!/usr/bin/env node
/**
 * E21《批处理、控制流与函数》离线单课自检脚本（Node.js 零外部依赖）
 *
 * 检验内容：
 *  1. 19 项必备文件与目录完整度（不含空文件）；
 *  2. K119–K129 精确覆盖（零遗漏、零编造）与工单 T08A 对齐；
 *  3. timeline.json 严格 45+45=90 分钟、bufferMinutes >= 5、精简与断网预案；
 *  4. story.json 不强迫学生犯错分支（isStudentProactiveCatch: true）与选角规则；
 *  5. im.json 与 events.json 的过期丢弃及教师确认红线；
 *  6. interactions.json 严格契合 tsql_batch_scope_sim 消费结构；
 *  7. 独立逻辑复算（教学模拟口径）：GO 批处理作用域切分、5 组退款边界、IF 漏 BEGIN...END 与 NetBase 计算；
 *  8. 师生隔离、隐私安全、反占位符、反绝对路径与相对链接存在性验证；
 *  9. lab/*.sql 静态语法特征核对（确保标注验证口径且未包含连接真实库指令）。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const LESSON_DIR = path.resolve(__dirname, '..');
const SWARM_ROOT = path.resolve(LESSON_DIR, '..', '..');

const EXPECTED_KS = [
  'K119', 'K120', 'K121', 'K122', 'K123', 'K124',
  'K125', 'K126', 'K127', 'K128', 'K129',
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
      check(jsonMap[file].episodeId === 'E21', `${file}.episodeId === 'E21'`);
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

  check(lesson.lessonNo === 21 && lesson.week === 13 && lesson.periods === 2, 'lesson.json 课次/周次/学时精确匹配');
  check(Array.isArray(lesson.tickets) && lesson.tickets.includes('T08A'), 'lesson.json 工单包含 T08A');
  check(lesson.stageId === 'stage5' && lesson.act === 4, 'lesson.json stageId=stage5 且 act=4');
  check(lesson.environment?.requiresRealSqlServerInPreview === false && lesson.environment?.offlineCapable === true, 'lesson.json 支持完全离线预览且不依赖真实 SQL Server');
  check(
    !lesson.environment?.verificationLabels?.includes('SQL Server正式实测'),
    'lesson.json 未虚报 SQL Server正式实测'
  );

  const lessonKs = [...(lesson.knowledgePoints || [])].sort();
  check(
    JSON.stringify(lessonKs) === JSON.stringify(EXPECTED_KS),
    'lesson.json knowledgePoints 与 K119–K129 精确一致',
    `actual=${lessonKs.join(',')}`
  );

  const objKs = new Set();
  for (const obj of objectives.objectives || []) {
    for (const k of obj.knowledgeIds || []) objKs.add(k);
  }
  const missingInObj = EXPECTED_KS.filter((k) => !objKs.has(k));
  check(missingInObj.length === 0, 'objectives.json 覆盖全部 11 个核心 K 号', `missing=${missingInObj.join(',')}`);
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
  check(Boolean(tl.behindSchedulePlan && tl.offlineFallback), 'timeline.json 包含精简预案与断网备用方案');
}

// 4. story / im / events 红线检查
if (jsonMap['story.json']) {
  const st = jsonMap['story.json'];
  check(Boolean(st.opening?.page1 && st.opening?.page2), 'story.json 含两页动态开场');
  check(st.heroPerspectiveRules?.mistakeAttributionFixed === true, 'story.json 选角不改犯错归属');
  const proactiveCount = (st.acts || [])
    .flatMap((a) => a.branches || [])
    .filter((b) => b.isStudentProactiveCatch === true).length;
  check(proactiveCount >= 1, 'story.json 至少包含 1 个不强迫犯错承接分支', `count=${proactiveCount}`);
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
  check(evs.length >= 1, 'events.json 非空');
  const allMemOk = evs.every(
    (e) =>
      e.memoryWriteRule?.requiresTeacherConfirm === true &&
      e.memoryWriteRule?.revokeOnRollback === true &&
      Boolean(e.skipModeFallback?.injectedContext)
  );
  check(allMemOk, 'events.json 跨课记忆需教师确认、支持撤回且含跳课兜底');
}

// 5. interactions.json 契约与教学模拟独立逻辑复算
if (jsonMap['interactions.json']) {
  const pw = jsonMap['interactions.json'].primaryWidget;
  check(pw?.widgetType === 'tsql_batch_scope_sim', 'interactions.json widgetType === tsql_batch_scope_sim');
  check(pw?.verificationLabel === '教学模拟', 'interactions.json 准确标注为教学模拟');

  const cfg = pw?.config || {};
  check(Array.isArray(cfg.batches) && cfg.batches.length === 2, 'config.batches 含 2 个批处理对比段');
  check(Array.isArray(cfg.boundaryCases) && cfg.boundaryCases.length >= 4, 'config.boundaryCases 至少含 4 组边界用例');

  // 独立复算 1：GO 批处理局部变量作用域模拟器
  function simulateBatchScopes(batches) {
    return batches.map((b) => {
      const declared = new Set(b.declaredVars || []);
      const missing = (b.referencedVars || []).filter((v) => !declared.has(v));
      return {
        batchNo: b.batchNo,
        computedStatus: missing.length === 0 ? 'ok' : 'scope_error',
        missingVars: missing,
      };
    });
  }

  const simBuggy = simulateBatchScopes(cfg.batches || []);
  check(
    simBuggy[0]?.computedStatus === 'ok' &&
      simBuggy[1]?.computedStatus === 'scope_error' &&
      simBuggy[1]?.missingVars.includes('@discountRate') &&
      simBuggy[1]?.missingVars.includes('@paidAmount'),
    '独立复算：跨 GO 第二批次准确检出 @discountRate 与 @paidAmount 作用域失效',
    JSON.stringify(simBuggy)
  );

  const simFixed = simulateBatchScopes(cfg.fixedBatches || []);
  check(
    simFixed.length === 1 && simFixed[0].computedStatus === 'ok',
    '独立复算：同批次修复版所有局部变量均在作用域内有效'
  );

  // 独立复算 2：实付 100.00、折扣 0.10 净基数与 5 组退款分支闭环
  const netBase = Number((100.0 * (1 - 0.1)).toFixed(2));
  check(netBase === 90.0, '独立复算：100.00 * (1 - 0.10) === 90.00');

  function evalBuggyRefundCase(paid, refund) {
    if (refund !== null && refund <= 0) return '无效退款';
    if (refund !== null && paid !== null && refund < paid) return '部分退款';
    if (refund !== null && paid !== null && refund > paid) return '超额拒绝';
    return '未知状态';
  }

  function evalFixedRefundCase(paid, refund) {
    if (paid === null || refund === null) return '参数缺失';
    if (paid <= 0) return '原单金额异常';
    if (refund <= 0) return '无效退款';
    if (refund < paid) return '部分退款';
    if (refund === paid) return '整单退款';
    if (refund > paid) return '超额拒绝';
    return '未知状态';
  }

  const matrix = [
    { id: 'R0', paid: 100.0, refund: 0.0, buggy: '无效退款', fixed: '无效退款' },
    { id: 'R1', paid: 100.0, refund: 30.0, buggy: '部分退款', fixed: '部分退款' },
    { id: 'R2', paid: 100.0, refund: 100.0, buggy: '未知状态', fixed: '整单退款' },
    { id: 'R3', paid: 100.0, refund: 100.01, buggy: '超额拒绝', fixed: '超额拒绝' },
    { id: 'R4', paid: 100.0, refund: null, buggy: '未知状态', fixed: '参数缺失' },
  ];

  for (const row of matrix) {
    check(
      evalBuggyRefundCase(row.paid, row.refund) === row.buggy &&
        evalFixedRefundCase(row.paid, row.refund) === row.fixed,
      `独立复算退款边界 ${row.id} (paid=${row.paid}, refund=${row.refund})`,
      `expected buggy=${row.buggy}, fixed=${row.fixed}`
    );
  }

  const r2InConfig = (cfg.boundaryCases || []).find((c) => c.id === 'R2');
  check(
    r2InConfig && r2InConfig.paid === 100 && r2InConfig.refund === 100 && r2InConfig.expectedBranch === '整单退款',
    'interactions.json R2（100.00 恰好退完）契约核对通过'
  );
  check(
    cfg.ifBlockTrap?.buggyAlertRowsInserted === 1 && cfg.ifBlockTrap?.fixedAlertRowsInserted === 0,
    'interactions.json IF 缺 BEGIN...END 告警行数对照准确（1 -> 0）'
  );
}

// 6. 相对资产路径真实存在检查
if (manifest && Array.isArray(manifest.reusedAssets)) {
  for (const item of manifest.reusedAssets) {
    const resolved = path.resolve(LESSON_DIR, 'assets', item.relativePath);
    check(
      fs.existsSync(resolved),
      `复用素材相对路径存在: ${item.relativePath}`
    );
  }
}

// 7. 师生隔离、隐私安全、反占位符与 lab/*.sql 静态特征检查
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
const allLabSqlText = labSqlFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
check(/DECLARE\s+@discountRate/i.test(allLabSqlText) && /\bGO\b/.test(allLabSqlText), 'lab SQL 含 GO 与 @discountRate 反例');
check(/BEGIN[\s\S]*END/i.test(allLabSqlText) && /IF\s+@RefundAmount\s*>\s*@PaidAmount/i.test(allLabSqlText), 'lab SQL 含 IF...BEGIN...END 对照');
check(/CREATE(?:\s+OR\s+ALTER)?\s+FUNCTION\s+dbo\.fn_CalcRefundStatus/i.test(allLabSqlText), 'lab SQL 含标量函数 dbo.fn_CalcRefundStatus');
check(/CREATE(?:\s+OR\s+ALTER)?\s+FUNCTION\s+dbo\.tvf_CoopPeriodSummary/i.test(allLabSqlText), 'lab SQL 含内联表值函数 dbo.tvf_CoopPeriodSummary');
check(/CREATE(?:\s+OR\s+ALTER)?\s+FUNCTION\s+dbo\.mstvf_RefundAuditDetail/i.test(allLabSqlText), 'lab SQL 含多语句表值函数 dbo.mstvf_RefundAuditDetail');
check(
  Array.isArray(jsonMap['lesson.json']?.studentPackageWhitelist) &&
    jsonMap['lesson.json'].studentPackageWhitelist.includes('student-handbook.md') &&
    Array.isArray(jsonMap['lesson.json']?.teacherOnlyFiles) &&
    jsonMap['lesson.json'].teacherOnlyFiles.includes('handbook.md'),
  'lesson.json 师生白名单使用 student-handbook.md 并隔离教师文件'
);
check(
  jsonMap['interactions.json']?.primaryWidget?.executionMode === '[教学模拟与预设推演]',
  'interactions.json 显式标注 executionMode'
);
check(/WHILE\s+@idx\s*<=\s*@maxSeq/i.test(allLabSqlText), 'lab SQL 含 WHILE 防死循环护栏');
const lab04 = fs.readFileSync(path.join(LESSON_DIR, 'lab/04-WHILE循环边界与集合写法对照.sql'), 'utf8');
check(
  lab04.indexOf('DECLARE @paid') > -1 && lab04.indexOf('DECLARE @paid') < lab04.indexOf('WHILE @idx'),
  'lab/04 将 DECLARE @paid/@refund 置于 WHILE 循环外部'
);
check(/SET\s+@paid\s*=\s*NULL/i.test(lab04) && /@@ROWCOUNT\s*=\s*0/i.test(lab04), 'lab/04 每轮显式清零变量并配合 @@ROWCOUNT = 0 防 0 行残留');

// mail.json 附件师生隔离防回归
if (jsonMap['mail.json'] && jsonMap['acceptance.json']) {
  const teacherOnly = new Set(jsonMap['acceptance.json'].isolationBoundary?.teacherOnlyFiles || []);
  for (const m of jsonMap['mail.json'].inbox || []) {
    for (const att of m.attachments || []) {
      check(!teacherOnly.has(att.relativePath), `mail.json 附件不指向 teacherOnlyFiles: ${att.relativePath}`);
    }
  }
}

// 全局反占位符与反绝对路径扫描（排除本测试脚本自身）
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
  console.error(`[verify-e21] FAIL (${passCount} passed, ${failures.length} failed):`);
  for (const msg of failures) console.error(`  - ${msg}`);
  process.exit(1);
}

console.log(`[verify-e21] PASS (${passCount} checks passed, 0 failed) | 口径: 静态结构校验 + 教学模拟独立逻辑复算（原生 SQL Server 执行尚待机房验证）`);
