#!/usr/bin/env node
/**
 * E11《设计异常与函数依赖》单课离线自检与函数依赖算法沙盒验算脚本
 * 零外部依赖，仅使用 Node.js 内置模块，不连接任何真实 SQL Server。
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadE11Dataset, runE11Diagnostics } from '../lab/fd-analyzer.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const COURSE_DIR = path.resolve(__dirname, '..');

let passed = 0;
let failed = 0;

function check(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`[PASS] ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`[FAIL] ${name}: ${err.message}`);
  }
}

function readJson(relPath) {
  return JSON.parse(fs.readFileSync(path.join(COURSE_DIR, relPath), 'utf8'));
}

function walkFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

// 1. 19 项必备文件与目录完整性
check('1. 19 项必备文件与目录全部存在且非空', () => {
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
    'tests/verify-e11.mjs',
    'lab/raw-wide-table-e11.json',
    'lab/raw_order_sheet.csv',
    'lab/fd-analyzer.mjs',
    'lab/counterexamples.md',
    'student/任务书与原始宽表样本.md',
    'student/异常诊断与函数依赖记录单.md',
    'student/宽表诊断汇报模板.md',
  ];
  for (const f of requiredFiles) {
    const abs = path.join(COURSE_DIR, f);
    assert.ok(fs.existsSync(abs), `缺少文件: ${f}`);
    assert.ok(fs.statSync(abs).size > 20, `文件过短或为空: ${f}`);
  }
});

// 2. K 号、工单与阶段精确对齐
check('2. lesson.json 与 objectives.json 精确覆盖 T03 与 K040–K051', () => {
  const lesson = readJson('lesson.json');
  const objectives = readJson('objectives.json');
  const expectedK = [
    'K040', 'K041', 'K042', 'K043', 'K044', 'K045',
    'K046', 'K047', 'K048', 'K049', 'K050', 'K051',
  ];
  assert.equal(lesson.episodeId, 'E11');
  assert.deepEqual(lesson.tickets, ['T03']);
  assert.equal(lesson.stageId, 'stage4');
  assert.deepEqual(lesson.knowledgePoints, expectedK);
  const coveredK = new Set(objectives.objectives.flatMap((o) => o.knowledgeIds));
  for (const k of expectedK) {
    assert.ok(coveredK.has(k), `objectives.json 未覆盖知识点 ${k}`);
  }
});

// 3. 90 分钟节奏硬约束
check('3. timeline.json 严格满足 45+45=90 分钟、缓冲>=5 及精简/断网预案', () => {
  const tl = readJson('timeline.json');
  assert.equal(tl.totalMinutes, 90);
  assert.ok(tl.bufferMinutes >= 5 && tl.bufferMinutes <= 20);
  assert.equal(tl.sections.length, 2);
  let total = 0;
  for (const sec of tl.sections) {
    assert.equal(sec.durationMinutes, 45);
    const sum = sec.segments.reduce((acc, s) => acc + s.durationMinutes, 0);
    assert.equal(sum, 45, `第 ${sec.sectionNo} 节时长应为 45，实际 ${sum}`);
    total += sum;
  }
  assert.equal(total, 90);
  assert.ok(tl.behindSchedulePlan.timeSavedMinutes >= 5);
  assert.ok(tl.offlineFallback.localSubstitutes.length >= 2);
});

// 4. 不强迫犯错、IM 过期丢弃与跨课记忆门禁
check('4. story/im/events 严格遵守不强迫犯错、过期丢弃与教师确认门禁', () => {
  const story = readJson('story.json');
  assert.ok(story.opening?.page1 && story.opening?.page2);
  assert.equal(story.heroPerspectiveRules.mistakeAttributionFixed, true);
  const proactive = story.acts
    .flatMap((a) => a.branches || [])
    .filter((b) => b.isStudentProactiveCatch === true);
  assert.ok(proactive.length >= 1, '缺少 isStudentProactiveCatch: true 分支');

  const im = readJson('im.json');
  for (const m of im.messages) {
    assert.equal(m.interruptible, true);
    assert.equal(m.expirePolicy.dropOnLessonSwitch, true);
    assert.equal(m.expirePolicy.dropOnRerun, true);
    assert.equal(m.expirePolicy.dropOnReset, true);
  }

  const events = readJson('events.json');
  assert.equal(events.events[0].eventId, 'EVT_E11_PHONE_EIGHT_TIMES');
  assert.deepEqual(events.events[0].prerequisiteEvents, ['EVT_E10_SCRIPT_SWAP']);
  for (const ev of events.events) {
    assert.equal(ev.memoryWriteRule.requiresTeacherConfirm, true);
    assert.equal(ev.memoryWriteRule.revokeOnRollback, true);
    assert.ok(ev.skipModeFallback?.injectedContext?.length >= 6);
  }
});

// 5. 函数依赖与三类异常引擎离线沙盒实算全闭环
check('5. fd-analyzer.mjs 离线沙盒实算：异常指标、闭包、最小覆盖与候选码 100% 闭合', () => {
  const res = runE11Diagnostics();
  assert.equal(res.anomalies.totalRows, 10);
  assert.equal(res.anomalies.coopARowCount, 8);
  assert.deepEqual(res.anomalies.coopADistinctPhones, [
    '0745-0000001',
    '0745-0000002',
    '0745-0000003',
  ]);
  assert.equal(res.anomalies.phoneViolations.length, 1);
  assert.equal(res.anomalies.unitPriceByProductViolations.length, 1);
  assert.equal(res.anomalies.insertRejected, true);
  assert.equal(res.anomalies.afterDeleteRowCount, 9);
  assert.equal(res.anomalies.coopCLostAfterDelete, true);

  assert.equal(res.closures.ProductID.length, 7);
  assert.equal(res.closures.OrderID.length, 4);
  assert.equal(res.closures.OrderID_ProductID.length, 13);

  assert.equal(res.minimalCover.minimal.length, 11);
  assert.equal(res.minimalCover.step2Removed.length, 1);
  assert.equal(res.minimalCover.step3Removed.length, 3);

  assert.deepEqual(res.candidateKeyAnalysis.classification.L, ['OrderID', 'ProductID']);
  assert.deepEqual(res.candidateKeyAnalysis.classification.LR, ['CustomerID', 'CategoryID', 'CoopID']);
  assert.deepEqual(res.candidateKeyAnalysis.classification.N, []);
  assert.deepEqual(res.candidateKeyAnalysis.candidateKeys, [['OrderID', 'ProductID']]);

  assert.equal(res.dependencyClassification.fullDepCheck.Quantity, true);
  assert.equal(res.dependencyClassification.fullDepCheck.UnitPrice, true);
  assert.ok(res.dependencyClassification.transitiveDeps.every((t) => t.verified === true));

  assert.deepEqual(res.multiKeyExample.candidateKeys, [['ProductID'], ['Barcode']]);
});

// 6. interactions.json 载荷与引擎结果 100% 一致
check('6. interactions.json 载荷与沙盒实算一致并符合 e11_anomaly_fd_lab 契约', () => {
  const inter = readJson('interactions.json');
  const res = runE11Diagnostics();
  assert.equal(inter.primaryWidget.widgetType, 'e11_anomaly_fd_lab');
  assert.equal(inter.primaryWidget.executionMode, '[沙盒实时计算]');
  const cfg = inter.primaryWidget.config;
  assert.equal(cfg.wideTableRows.length, res.anomalies.totalRows);
  assert.equal(cfg.anomalies.length, 3);
  assert.equal(cfg.fds.length, res.minimalCover.minimal.length);
  assert.deepEqual(cfg.closuresAndKeys.candidateKeys, res.candidateKeyAnalysis.candidateKeys);
  assert.equal(cfg.stages.length, 3);
});

// 6B. acceptance.json 学生包白名单核验（改用 student-handbook.md 且零泄露）
check('6B. acceptance.json studentPackageWhitelist 含 ./student-handbook.md 且零教师文件泄露', () => {
  const acc = readJson('acceptance.json');
  const wl = acc.isolationBoundary?.studentPackageWhitelist || [];
  const tf = acc.isolationBoundary?.teacherOnlyFiles || [];
  assert.ok(wl.includes('./student-handbook.md'), 'studentPackageWhitelist 缺少 ./student-handbook.md');
  assert.ok(!wl.includes('./handbook.md'), 'studentPackageWhitelist 严禁包含 ./handbook.md');
  assert.ok(!wl.includes('./teacher-runbook.md'), 'studentPackageWhitelist 严禁包含 ./teacher-runbook.md');
  assert.ok(!wl.includes('./teacher-guide.md'), 'studentPackageWhitelist 严禁包含 ./teacher-guide.md');
  assert.ok(tf.includes('./teacher-guide.md'), 'teacherOnlyFiles 缺少 ./teacher-guide.md');
});

// 7. CSV 与 JSON 表头列序与行数 1:1 校验
check('7. lab/raw_order_sheet.csv 表头列序与行数均与 JSON 完全一致', () => {
  const ds = loadE11Dataset();
  const lines = fs
    .readFileSync(path.join(COURSE_DIR, 'lab/raw_order_sheet.csv'), 'utf8')
    .trim()
    .split(/\r?\n/);
  const header = lines[0].split(',');
  assert.deepEqual(header, ds.wideTable.columns, 'CSV 表头列序与 JSON columns 不一致');
  assert.equal(lines.length - 1, ds.wideTable.rows.length, 'CSV 行数与 JSON rows 不一致');
});

// 8. 相对路径真实存在性核验
check('8. assets/asset-manifest.json、mail.json、story.json 相对路径全部真实存在', () => {
  const manifest = readJson('assets/asset-manifest.json');
  const manifestDir = path.join(COURSE_DIR, 'assets');
  for (const a of manifest.reusedAssets) {
    assert.ok(fs.existsSync(path.resolve(manifestDir, a.relativePath)), `复用资产不存在: ${a.relativePath}`);
  }
  for (const p of manifest.plannedOriginals) {
    assert.ok(fs.existsSync(path.resolve(manifestDir, p.fallbackRelativePath)), `降级资产不存在: ${p.fallbackRelativePath}`);
    assert.ok(fs.existsSync(path.resolve(manifestDir, p.artPipelineRef)), `美术说明不存在: ${p.artPipelineRef}`);
  }
  const mail = readJson('mail.json');
  for (const m of mail.inbox) {
    for (const att of m.attachments || []) {
      assert.ok(fs.existsSync(path.resolve(COURSE_DIR, att.relativePath)), `邮件附件不存在: ${att.relativePath}`);
    }
  }
  const story = readJson('story.json');
  assert.ok(fs.existsSync(path.resolve(COURSE_DIR, story.opening.page1.visualRef)), '开场视觉参考路径不存在');
});

// 9. 师生隔离、零占位符、零绝对路径与零真实手机号
check('9. 师生严格隔离、零占位符、零绝对路径与零真实手机号', () => {
  const studentDir = path.join(COURSE_DIR, 'student');
  const forbiddenInStudent = [/teacher-runbook/i, /教师走课单/, /完整教师参考解/, /标准答案/, /参考答案/];
  const placeholderRe = /(后续补充|此处填写|待补充|\bTODO\b|\bTBD\b|占位内容)/;
  const absPathRe = /([A-Za-z]:\\|file:\/\/\/)/;
  const phoneRe = /(?<!\d)1[3-9]\d{9}(?!\d)/;

  for (const abs of walkFiles(COURSE_DIR)) {
    const rel = path.relative(COURSE_DIR, abs).replace(/\\/g, '/');
    if (rel === 'tests/verify-e11.mjs') continue;
    const content = fs.readFileSync(abs, 'utf8');
    assert.ok(!placeholderRe.test(content), `命中占位符词: ${rel}`);
    assert.ok(!absPathRe.test(content), `命中绝对路径: ${rel}`);
    assert.ok(!phoneRe.test(content), `命中疑似真实手机号: ${rel}`);
    if (abs.startsWith(studentDir + path.sep)) {
      for (const re of forbiddenInStudent) {
        assert.ok(!re.test(content), `student/ 目录命中禁止内容 ${re}: ${rel}`);
      }
    }
  }
});

console.log(`\nE11 自检汇总：${passed} 项通过，${failed} 项失败。`);
if (failed > 0) process.exit(1);
