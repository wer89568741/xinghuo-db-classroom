#!/usr/bin/env node
/**
 * E06《关系代数基本与组合运算》单课离线自检与关系代数沙盒验算脚本
 * 零外部依赖，仅使用 Node.js 内置模块，不连接任何真实 SQL Server。
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  loadE06Dataset,
  runE06Derivation,
  difference,
} from '../lab/relational-algebra-engine.mjs';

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
  const full = path.join(COURSE_DIR, relPath);
  return JSON.parse(fs.readFileSync(full, 'utf8'));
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

// 1. 文件完整性检查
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
    'tests/verify-e06.mjs',
    'lab/relations-e06.json',
    'lab/relational-algebra-engine.mjs',
    'lab/counterexamples.md',
    'lab/cooperative.csv',
    'lab/product.csv',
    'lab/order_paid.csv',
    'lab/req_category.csv',
    'student/任务书与关系集合卡片.md',
    'student/关系代数分步推演记录单.md',
    'student/两份名单汇报模板.md',
  ];
  for (const f of requiredFiles) {
    const abs = path.join(COURSE_DIR, f);
    assert.ok(fs.existsSync(abs), `缺少文件: ${f}`);
    assert.ok(fs.statSync(abs).size > 20, `文件过短或为空: ${f}`);
  }
});

// 2. K 号与工单精准核对
check('2. lesson.json 与 objectives.json 精确覆盖 T02 与 K026–K035', () => {
  const lesson = readJson('lesson.json');
  const objectives = readJson('objectives.json');
  const expectedK = ['K026', 'K027', 'K028', 'K029', 'K030', 'K031', 'K032', 'K033', 'K034', 'K035'];
  assert.equal(lesson.episodeId, 'E06');
  assert.deepEqual(lesson.tickets, ['T02']);
  assert.equal(lesson.stageId, 'stage2');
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
  let grandTotal = 0;
  for (const sec of tl.sections) {
    assert.equal(sec.durationMinutes, 45);
    const sum = sec.segments.reduce((acc, s) => acc + s.durationMinutes, 0);
    assert.equal(sum, 45, `第 ${sec.sectionNo} 节环节总时长应为 45，实际 ${sum}`);
    grandTotal += sum;
  }
  assert.equal(grandTotal, 90);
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
  for (const ev of events.events) {
    assert.equal(ev.memoryWriteRule.requiresTeacherConfirm, true);
    assert.equal(ev.memoryWriteRule.revokeOnRollback, true);
    assert.ok(ev.skipModeFallback?.injectedContext?.length >= 6);
  }
});

// 5. 关系代数沙盒实算完整数学闭环验证（K026–K035 + 四大反例）
check('5. 关系代数引擎离线沙盒实算：任务一/二/三与四大反例 100% 闭合', () => {
  const ds = loadE06Dataset();
  const res = runE06Derivation();

  // 任务一
  assert.deepEqual(
    res.task1.r1QianyangCoop.rows.map((r) => r.CoopID),
    ['COOP_A']
  );
  assert.equal(res.task1.r2OnSaleProduct.rows.length, 5);
  assert.ok(!res.task1.r2OnSaleProduct.rows.some((r) => r.ProductID === 'P5'));
  assert.equal(res.task1.r3EquiJoin.columns.length, 11);
  assert.equal(res.task1.r3NatJoin.columns.length, 10);
  assert.deepEqual(
    res.task1.r4Task1Final.rows.map((r) => r.ProductID),
    ['P1', 'P6']
  );

  // 反例 1：笛卡尔积 3×5 = 15 行
  assert.equal(res.counterexamples.badCartesian.rows.length, 15);

  // 任务二：找回 COOP_C
  assert.deepEqual(
    res.task2.allCoops.rows.map((r) => r.CoopID),
    ['COOP_A', 'COOP_B', 'COOP_C']
  );
  assert.equal(res.task2.soldProducts.rows.length, 4);
  assert.ok(
    res.task2.soldProducts.danglingLeft.some((r) => r.ProductID === 'P4' && r.CoopID === 'COOP_C'),
    'P4(COOP_C) 必须在 Product ⋈ OrderPaid 中作为左悬浮元组被丢弃'
  );
  assert.deepEqual(
    res.task2.dealCoops.rows.map((r) => r.CoopID),
    ['COOP_A', 'COOP_B']
  );
  assert.deepEqual(
    res.task2.zeroDealCoops.rows.map((r) => r.CoopID),
    ['COOP_C']
  );
  assert.equal(res.task2.zeroDealDetail.rows[0].CoopName, '山南合作社');
  assert.equal(res.task2.zeroDealDetail.rows[0].County, '通道县');
  assert.equal(res.task2.zeroDealDetail.rows[0].Leader, '赵明辉');

  // 反例 2：差运算反写为空集
  assert.equal(res.counterexamples.badReverseDiff.rows.length, 0);

  // 反例 4：不同列数直接做差必须抛出并相容性错误
  assert.throws(
    () => difference(ds.relations.Cooperative, ds.relations.OrderPaid),
    /并相容性/
  );

  // 任务三：并、交、除、外连接
  assert.deepEqual(
    res.task3.restoredByUnion.rows.map((r) => r.CoopID),
    ['COOP_A', 'COOP_B', 'COOP_C']
  );
  assert.deepEqual(
    res.task3.matchedByIntersect.rows.map((r) => r.CoopID),
    ['COOP_A', 'COOP_B']
  );
  assert.deepEqual(res.task3.matchedByIntersect.rows, res.task3.intersectViaDiff.rows);

  assert.equal(res.task3.supplyCategory.rows.length, 5);
  assert.deepEqual(
    res.task3.allCategoryCoops.rows.map((r) => r.CoopID),
    ['COOP_A', 'COOP_B']
  );
  assert.deepEqual(res.task3.allCategoryCoops.rows, res.task3.divideViaBasic.rows);

  assert.equal(res.task3.natCoopSales.rows.length, 2);
  assert.equal(res.task3.leftOuterCoopSales.rows.length, 3);
  const leftC = res.task3.leftOuterCoopSales.rows.find((r) => r.CoopID === 'COOP_C');
  assert.equal(leftC.OrderCount, null);
  assert.equal(leftC.TotalAmount, null);
  assert.equal(res.task3.rightOuterCoopSales.rows.length, 2);
  assert.equal(res.task3.fullOuterCoopSales.rows.length, 3);
});

// 6. interactions.json 载荷与引擎结果 100% 一致且兼容 preview/widgets.js
check('6. interactions.json 推演步骤与沙盒实算一致且兼容 preview/widgets.js', () => {
  const inter = readJson('interactions.json');
  const res = runE06Derivation();
  assert.equal(inter.primaryWidget.widgetType, 'relational_algebra_stepper');
  const cfg = inter.primaryWidget.config;
  assert.equal(cfg.baseRelations.Cooperative.length, 3);
  assert.equal(cfg.baseRelations.Product.length, 6);
  assert.equal(cfg.baseRelations.OrderPaid.length, 4);
  assert.ok(
    cfg.baseRelations.OrderPaid.every((o) => o.Status === 'Paid'),
    'OrderPaid 须带 Status:"Paid" 以兼容 preview/widgets.js 内置筛选'
  );
  const stepMap = new Map(cfg.steps.map((s) => [s.id, s]));
  assert.deepEqual(
    stepMap.get('STEP_04_PROJECT_TASK1').outputRows.map((r) => r.ProductID),
    res.task1.r4Task1Final.rows.map((r) => r.ProductID)
  );
  assert.deepEqual(
    stepMap.get('STEP_08_DIFF_FIND_MISSING').outputRows.map((r) => r.CoopID),
    res.task2.zeroDealCoops.rows.map((r) => r.CoopID)
  );
  assert.deepEqual(
    stepMap.get('STEP_10_DIVISION').outputRows.map((r) => r.CoopID),
    res.task3.allCategoryCoops.rows.map((r) => r.CoopID)
  );
  assert.equal(stepMap.get('STEP_11_LEFT_OUTER_JOIN').outputRows.length, 3);
});

// 7. CSV 与 JSON 数据表头及行数逐列一致性核验
check('7. lab/*.csv 表头列序与行数均与 relations-e06.json 完全一致', () => {
  const ds = loadE06Dataset();
  const csvChecks = [
    ['lab/cooperative.csv', ds.relations.Cooperative],
    ['lab/product.csv', ds.relations.Product],
    ['lab/order_paid.csv', ds.relations.OrderPaid],
    ['lab/req_category.csv', ds.relations.ReqCategory],
  ];
  for (const [rel, relObj] of csvChecks) {
    const lines = fs
      .readFileSync(path.join(COURSE_DIR, rel), 'utf8')
      .trim()
      .split(/\r?\n/);
    const header = lines[0].split(',');
    assert.deepEqual(header, relObj.columns, `${rel} 表头列序与 JSON columns 不一致`);
    assert.equal(lines.length - 1, relObj.rows.length, `${rel} 数据行数不匹配`);
  }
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

// 9. 师生隔离、反占位符与绝对路径安全红线
check('9. 师生严格隔离、零占位符、零绝对路径与零真实手机号', () => {
  const studentDir = path.join(COURSE_DIR, 'student');
  const forbiddenInStudent = [/teacher-runbook/i, /教师走课单/, /完整教师参考解/, /标准答案/, /参考答案/];
  const placeholderRe = /(后续补充|此处填写|待补充|\bTODO\b|\bTBD\b|占位内容)/;
  const absPathRe = /([A-Za-z]:\\|file:\/\/\/)/;
  const phoneRe = /(?<!\d)1[3-9]\d{9}(?!\d)/;

  for (const abs of walkFiles(COURSE_DIR)) {
    const rel = path.relative(COURSE_DIR, abs).replace(/\\/g, '/');
    if (rel === 'tests/verify-e06.mjs') continue;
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

// 10. AG10 专项校验：运行方式标注、学生包白名单指向 student-handbook.md 且零断链、零 ag09-swarm 残留
check('10. AG10 专项校验：运行方式标注、student-handbook.md 白名单闭合与零 ag09-swarm 残留', () => {
  const lesson = readJson('lesson.json');
  const acceptance = readJson('acceptance.json');
  const interactions = readJson('interactions.json');
  const validModes = new Set(['[沙盒实时计算]', '[教学模拟与预设推演]', '[SQL Server 真实执行(待实机接入)]']);
  assert.ok(validModes.has(interactions.primaryWidget.executionMode), `primaryWidget 缺少合规 executionMode`);
  const wl = acceptance.isolationBoundary.studentPackageWhitelist || [];
  const lessonWl = lesson.studentPackageWhitelist || [];
  assert.ok(wl.includes('./student-handbook.md') && lessonWl.includes('./student-handbook.md'), 'studentPackageWhitelist 必须包含 ./student-handbook.md');
  assert.ok(!wl.includes('./handbook.md') && !wl.includes('./teacher-runbook.md'), 'studentPackageWhitelist 严禁包含教师/原版 handbook.md');
  const taskCard = fs.readFileSync(path.join(COURSE_DIR, 'student/任务书与关系集合卡片.md'), 'utf8');
  assert.ok(taskCard.includes('../student-handbook.md') && !taskCard.includes('../handbook.md'), '学生任务书必须链接 ../student-handbook.md 而非 ../handbook.md');
  for (const abs of walkFiles(COURSE_DIR)) {
    const rel = path.relative(COURSE_DIR, abs).replace(/\\/g, '/');
    if (rel === 'HANDOFF.md' || rel === 'tests/verify-e06.mjs') continue;
    const content = fs.readFileSync(abs, 'utf8');
    assert.ok(!/ag09-swarm/.test(content), `非 HANDOFF 文件残留 ag09-swarm 引用: ${rel}`);
  }
});

console.log(`\nE06 自检汇总：${passed} 项通过，${failed} 项失败。`);
if (failed > 0) process.exit(1);
