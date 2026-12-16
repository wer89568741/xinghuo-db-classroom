#!/usr/bin/env node
/**
 * E13《范式与候选码》单课离线自检脚本（Node.js >= 20，零外部依赖）
 *
 * 检验项：
 * 1. 19 项交付物完整性与非空校验
 * 2. JSON 语法与核心映射对齐（E13 / T03 / K052–K056 / 45+45=90分钟）
 * 3. 独立运行属性闭包算法验证 RawOrderSheet 候选码与 BCNF 冷链专仓反例
 * 4. 独立复算 10 行宽表全部业务数字（COOP_A 8行3号、C1 6行→4行→1行、COOP_C 1行、O1301 149 vs 157）
 * 5. 师生隔离与相对路径核查
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const LESSON_DIR = path.resolve(__dirname, '..');

let failures = 0;

function assert(cond, msg) {
  if (!cond) {
    console.error(`[FAIL] ${msg}`);
    failures++;
  } else {
    console.log(`[PASS] ${msg}`);
  }
}

function readJson(relPath) {
  const full = path.join(LESSON_DIR, relPath);
  const raw = fs.readFileSync(full, 'utf8');
  return JSON.parse(raw);
}

// ---------------------------------------------------------------------------
// 1. 19 项交付物存在性核对
// ---------------------------------------------------------------------------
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
  'tests/verify-e13.mjs',
  'lab/01-宽表合成样例与1NF反例.json',
  'lab/02-函数依赖集与候选码推导.md',
  'lab/03-1NF-2NF-3NF逐步分解与反例对照.sql',
  'lab/04-BCNF冷链专仓反例辨析.md',
  'student/任务书.md',
  'student/候选码与范式诊断工作纸.md',
  'student/许岚重构评审回信模板.md',
];

for (const rel of requiredFiles) {
  const full = path.join(LESSON_DIR, rel);
  const exists = fs.existsSync(full) && fs.statSync(full).size > 50;
  assert(exists, `交付文件存在且非空: ${rel}`);
}

// ---------------------------------------------------------------------------
// 2. 核心配置与 90 分钟时间线核对
// ---------------------------------------------------------------------------
const lesson = readJson('lesson.json');
const objectives = readJson('objectives.json');
const timeline = readJson('timeline.json');
const story = readJson('story.json');
const interactions = readJson('interactions.json');
const labDataset = readJson('lab/01-宽表合成样例与1NF反例.json');
const assetManifest = readJson('assets/asset-manifest.json');

assert(lesson.episodeId === 'E13' && lesson.lessonNo === 13, 'lesson.json 课次为 E13 (13)');
assert(JSON.stringify(lesson.tickets) === JSON.stringify(['T03']), 'lesson.json 工单严格为 [T03]');
assert(
  JSON.stringify([...lesson.knowledgePoints].sort()) === JSON.stringify(['K052', 'K053', 'K054', 'K055', 'K056']),
  'lesson.json 主讲知识点严格为 K052–K056'
);

const objKs = new Set(objectives.objectives.flatMap((o) => o.knowledgeIds));
for (const k of ['K052', 'K053', 'K054', 'K055', 'K056']) {
  assert(objKs.has(k), `objectives.json 覆盖核心知识点 ${k}`);
}

assert(timeline.sections.length === 2, 'timeline.json 包含 2 节');
const sec1Sum = timeline.sections[0].segments.reduce((s, x) => s + x.durationMinutes, 0);
const sec2Sum = timeline.sections[1].segments.reduce((s, x) => s + x.durationMinutes, 0);
assert(sec1Sum === 45 && sec2Sum === 45 && sec1Sum + sec2Sum === 90, `timeline.json 时长严格为 45+45=90（实际 ${sec1Sum}+${sec2Sum}）`);
assert(timeline.bufferMinutes >= 5, `timeline.json bufferMinutes >= 5（实际 ${timeline.bufferMinutes}）`);

assert(
  JSON.stringify(story).includes('"isStudentProactiveCatch":true'),
  'story.json 包含不强迫犯错的 isStudentProactiveCatch: true 分支'
);
assert(story.heroPerspectiveRules?.mistakeAttributionFixed === true, 'story.json 犯错归属恒定为 true');

// ---------------------------------------------------------------------------
// 3. 独立属性闭包算法：核验 RawOrderSheet 候选码与冷链专仓 BCNF 反例
// ---------------------------------------------------------------------------
function computeClosure(seedAttrs, fds) {
  const closure = new Set(seedAttrs);
  let changed = true;
  while (changed) {
    changed = false;
    for (const fd of fds) {
      if (fd.lhs.every((a) => closure.has(a))) {
        for (const r of fd.rhs) {
          if (!closure.has(r)) {
            closure.add(r);
            changed = true;
          }
        }
      }
    }
  }
  return closure;
}

const wideAttrs = [
  'OrderID', 'ProductID', 'OrderTime', 'CustomerID', 'CustomerName', 'CustomerPhone',
  'ProductName', 'CategoryID', 'CategoryName', 'CoopID', 'CoopName', 'CoopPhone',
  'Quantity', 'UnitPrice',
];
const wideFds = interactions.primaryWidget.config.fds;

const orderIdClosure = computeClosure(['OrderID'], wideFds);
const productIdClosure = computeClosure(['ProductID'], wideFds);
const keyClosure = computeClosure(['OrderID', 'ProductID'], wideFds);

assert(orderIdClosure.size === 5, `属性闭包验证：OrderID+ 仅覆盖 5 列（实际 ${orderIdClosure.size}）`);
assert(productIdClosure.size === 7, `属性闭包验证：ProductID+ 仅覆盖 7 列（实际 ${productIdClosure.size}）`);
assert(
  keyClosure.size === wideAttrs.length && wideAttrs.every((a) => keyClosure.has(a)),
  `属性闭包验证：(OrderID, ProductID)+ 完整覆盖全部 14 列，确认为唯一极小候选码`
);

// BCNF 冷链专仓表独立闭包验证
const bcnfFds = [
  { lhs: ['County', 'CategoryID'], rhs: ['WarehouseID'] },
  { lhs: ['WarehouseID'], rhs: ['CategoryID'] },
];
const ck1 = computeClosure(['County', 'CategoryID'], bcnfFds);
const ck2 = computeClosure(['County', 'WarehouseID'], bcnfFds);
const whOnly = computeClosure(['WarehouseID'], bcnfFds);
assert(ck1.size === 3 && ck2.size === 3, 'BCNF 案例验证：(County, CategoryID) 与 (County, WarehouseID) 均为候选码');
assert(whOnly.size === 2 && !whOnly.has('County'), 'BCNF 案例验证：WarehouseID 不是超码但决定 CategoryID，故满足 3NF 且违反 BCNF');

// ---------------------------------------------------------------------------
// 4. 10 行宽表业务数字独立复算闭合（交叉核对 interactions.json 与 lab/01 JSON）
// ---------------------------------------------------------------------------
const widgetRows = interactions.primaryWidget.config.wideTableRows;
const labRows = labDataset.rawOrderSheet1NF;

assert(JSON.stringify(widgetRows) === JSON.stringify(labRows), 'interactions.json 与 lab/01 宽表 10 行数据逐字节一致');
assert(widgetRows.length === 10, `宽表总行数 === 10（实际 ${widgetRows.length}）`);

const coopARows = widgetRows.filter((r) => r.CoopID === 'COOP_A');
const coopAPhones = new Set(coopARows.map((r) => r.CoopPhone));
assert(coopARows.length === 8, `COOP_A 宽表重复行数 === 8（实际 ${coopARows.length}）`);
assert(coopAPhones.size === 3, `COOP_A 宽表冲突电话数 === 3（实际 ${coopAPhones.size}）`);

const c1WideRows = widgetRows.filter((r) => r.CustomerID === 'C1');
const c1Orders2NF = new Set(c1WideRows.map((r) => r.OrderID));
assert(c1WideRows.length === 6, `顾客 C1 在 1NF 宽表行数 === 6（实际 ${c1WideRows.length}）`);
assert(c1Orders2NF.size === 4, `顾客 C1 在 2NF OrderWithCustomer 订单行数 === 4（实际 ${c1Orders2NF.size}）`);

const coopCRows = widgetRows.filter((r) => r.CoopID === 'COOP_C');
assert(coopCRows.length === 1, `山南合作社 COOP_C 在宽表仅占 1 行（实际 ${coopCRows.length}）`);

const o1301Rows = widgetRows.filter((r) => r.OrderID === 'O1301');
const o1301HistTotal = o1301Rows.reduce((s, r) => s + r.Quantity * r.UnitPrice, 0);
const o1301WrongTotal = o1301Rows.reduce(
  (s, r) => s + r.Quantity * labDataset.currentCatalogPrices[r.ProductID],
  0
);
assert(o1301HistTotal === 149, `混合订单 O1301 历史成交总额 === 149 元（实际 ${o1301HistTotal}）`);
assert(o1301WrongTotal === 157, `混合订单 O1301 误用商品现价总额 === 157 元（实际 ${o1301WrongTotal}）`);
assert(o1301WrongTotal - o1301HistTotal === 8, 'O1301 历史价与现价差额 === 8 元');

// ---------------------------------------------------------------------------
// 5. 资源路径与师生隔离复核
// ---------------------------------------------------------------------------
const assetDir = path.join(LESSON_DIR, 'assets');
for (const asset of assetManifest.reusedAssets) {
  const resolved = path.resolve(assetDir, asset.relativePath);
  assert(fs.existsSync(resolved), `复用素材存在: ${asset.relativePath}`);
}

const acceptance = readJson('acceptance.json');
const pw = interactions.primaryWidget;
assert(pw.widgetType === 'normalization_workbench', 'interactions.json widgetType 为 normalization_workbench');
assert(pw.executionMode === '[沙盒实时计算]' && pw.verificationLabel === '[沙盒实时计算]', 'interactions.json 明确标定 [沙盒实时计算]');
assert(pw.episodeBinding?.episodeId === 'E13', 'interactions.json episodeBinding 锁定为 E13');

const wl = acceptance.isolationBoundary?.studentPackageWhitelist || [];
assert(wl.includes('./student-handbook.md'), 'studentPackageWhitelist 包含学生安全版 ./student-handbook.md');
assert(wl.includes('./lab/01-宽表合成样例与1NF反例.json'), 'studentPackageWhitelist 包含 ./lab/01-宽表合成样例与1NF反例.json');
assert(!wl.includes('./handbook.md'), 'studentPackageWhitelist 不包含 ./handbook.md');
assert(JSON.stringify(lesson.studentPackageWhitelist) === JSON.stringify(wl), 'lesson.json 与 acceptance.json studentPackageWhitelist 同步一致');

const studentDir = path.join(LESSON_DIR, 'student');
const studentForbidden = ['teacher-runbook', '教师走课单', '完整教师参考解', '标准答案', '参考答案'];
for (const fname of fs.readdirSync(studentDir)) {
  const content = fs.readFileSync(path.join(studentDir, fname), 'utf8');
  for (const word of studentForbidden) {
    assert(!content.includes(word), `student/${fname} 不含禁入词 "${word}"`);
  }
}

if (failures > 0) {
  console.error(`\n[verify-e13] 自检失败：共 ${failures} 项未通过`);
  process.exit(1);
}
console.log('\n[verify-e13] 全部离线自检断言通过！');
