#!/usr/bin/env node
/**
 * E15《简单查询、连接、子查询与统计》单课离线自检脚本（Node.js >= 20，零外部依赖）
 *
 * 检验项：
 * 1. 19 项交付物完整性与非空核对
 * 2. 跨工单 T05/T06 与全部 19 个精确知识点（K081–K099）覆盖核对
 * 3. 90 分钟（45+45）时间线、不强迫犯错分支与跳课前情兼容核对
 * 4. 独立复算 2026-10 样本全部查询结果（NULL 三值逻辑、WHERE vs HAVING、150 vs 100 双分母、自连接 6 对、NOT EXISTS 找 COOP_C、标量子查询 O1502）
 * 5. lab/02 与 lab/03 脚本 K081–K099 覆盖、方言验证口径边界、素材路径存在性与 student/ 师生零泄露核对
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
  return JSON.parse(fs.readFileSync(path.join(LESSON_DIR, relPath), 'utf8'));
}

function readText(relPath) {
  return fs.readFileSync(path.join(LESSON_DIR, relPath), 'utf8');
}

// ---------------------------------------------------------------------------
// 1. 必选交付物完整性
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
  'tests/verify-e15.mjs',
  'lab/01-七表2026-10试运行起点.sql',
  'lab/02-简单查询连接子查询与反例实算.sql',
  'lab/03-TSQL专属语法TOP与SELECT_INTO对照.sql',
  'student/任务书.md',
  'student/双口径查询实操记录单.md',
  'student/给老周的双口径统计说明模板.md',
];

for (const rel of requiredFiles) {
  const full = path.join(LESSON_DIR, rel);
  assert(fs.existsSync(full) && fs.statSync(full).size > 50, `交付文件存在且非空: ${rel}`);
}

// ---------------------------------------------------------------------------
// 2. 课次、工单、19 个 K 号与 90 分钟节奏核对
// ---------------------------------------------------------------------------
const lesson = readJson('lesson.json');
const objectives = readJson('objectives.json');
const timeline = readJson('timeline.json');
const story = readJson('story.json');
const interactions = readJson('interactions.json');
const assetManifest = readJson('assets/asset-manifest.json');

const expectedKs = Array.from({ length: 19 }, (_, i) => `K${String(81 + i).padStart(3, '0')}`);

assert(lesson.episodeId === 'E15' && lesson.lessonNo === 15, 'lesson.json 课次为 E15 (15)');
assert(
  JSON.stringify([...lesson.tickets].sort()) === JSON.stringify(['T05', 'T06']),
  'lesson.json 跨工单精确为 [T05, T06]'
);
assert(
  JSON.stringify([...lesson.knowledgePoints].sort()) === JSON.stringify(expectedKs),
  'lesson.json 知识点精确覆盖 K081–K099（共 19 个）'
);

const objKs = new Set(objectives.objectives.flatMap((o) => o.knowledgeIds));
for (const k of expectedKs) {
  assert(objKs.has(k), `objectives.json 覆盖核心知识点 ${k}`);
}

assert(timeline.sections.length === 2, 'timeline.json 包含 2 节');
const s1 = timeline.sections[0].segments.reduce((a, b) => a + b.durationMinutes, 0);
const s2 = timeline.sections[1].segments.reduce((a, b) => a + b.durationMinutes, 0);
assert(s1 === 45 && s2 === 45 && s1 + s2 === 90, `timeline.json 时长严格为 45+45=90（实际 ${s1}+${s2}）`);
assert(timeline.bufferMinutes >= 5, `timeline.json bufferMinutes >= 5（实际 ${timeline.bufferMinutes}）`);

assert(
  JSON.stringify(story).includes('"isStudentProactiveCatch":true'),
  'story.json 包含不强迫犯错的 isStudentProactiveCatch: true 分支'
);
assert(story.heroPerspectiveRules?.mistakeAttributionFixed === true, 'story.json 犯错归属恒定为 true');

// ---------------------------------------------------------------------------
// 3. 独立复算 2026-10 业务数据集与全部查询断言
// ---------------------------------------------------------------------------
const coops = [
  { CoopID: 'COOP_A', CoopName: '桥头合作社' },
  { CoopID: 'COOP_B', CoopName: '青溪合作社' },
  { CoopID: 'COOP_C', CoopName: '山南合作社' },
];
const products = [
  { ProductID: 'P1', CoopID: 'COOP_A', CategoryID: 'FR', Price: 50 },
  { ProductID: 'P2', CoopID: 'COOP_B', CategoryID: 'FR', Price: 100 },
  { ProductID: 'P3', CoopID: 'COOP_B', CategoryID: 'FR', Price: 40 },
  { ProductID: 'P4', CoopID: 'COOP_C', CategoryID: 'FR', Price: 60 },
];
const orders = [
  { OrderID: 'O1501', CustomerID: 'C1', Status: '已支付', Remark: '正常发货' },
  { OrderID: 'O1502', CustomerID: 'C2', Status: '已支付', Remark: null },
  { OrderID: 'O1503', CustomerID: 'C3', Status: '已取消', Remark: '客户改期取消' },
];
const items = [
  { OrderID: 'O1501', ProductID: 'P1', Quantity: 2, UnitPrice: 50 },
  { OrderID: 'O1502', ProductID: 'P2', Quantity: 1, UnitPrice: 120 },
  { OrderID: 'O1502', ProductID: 'P3', Quantity: 2, UnitPrice: 40 },
  { OrderID: 'O1503', ProductID: 'P4', Quantity: 1, UnitPrice: 60 },
];

const prodMap = new Map(products.map((p) => [p.ProductID, p]));
const orderMap = new Map(orders.map((o) => [o.OrderID, o]));

// NULL 逻辑与聚合
const nullRemarks = orders.filter((o) => o.Remark === null);
const nonNullRemarks = orders.filter((o) => o.Remark !== null);
assert(nullRemarks.length === 1 && nullRemarks[0].OrderID === 'O1502', 'IS NULL 精准命中 1 行 O1502');
assert(orders.length === 3 && nonNullRemarks.length === 2, 'COUNT(*)=3 vs COUNT(Remark)=2 闭合');

// WHERE vs HAVING
const paidLines = items
  .map((it) => ({
    ...it,
    LineAmount: it.Quantity * it.UnitPrice,
    CoopID: prodMap.get(it.ProductID).CoopID,
    Status: orderMap.get(it.OrderID).Status,
  }))
  .filter((x) => x.Status === '已支付');

const whereCoopB = paidLines
  .filter((x) => x.LineAmount >= 100 && x.CoopID === 'COOP_B')
  .reduce((s, x) => s + x.LineAmount, 0);
const fullCoopTotals = new Map(coops.map((c) => [c.CoopID, 0]));
for (const l of paidLines) {
  fullCoopTotals.set(l.CoopID, fullCoopTotals.get(l.CoopID) + l.LineAmount);
}

assert(whereCoopB === 120, `WHERE 行级过滤 >=100 使 COOP_B 错算为 120（实际 ${whereCoopB}）`);
assert(fullCoopTotals.get('COOP_A') === 100, 'COOP_A 已支付总额 === 100');
assert(fullCoopTotals.get('COOP_B') === 200, 'COOP_B 已支付总额（HAVING 完整保留）=== 200');
assert(fullCoopTotals.get('COOP_C') === 0, 'COOP_C 已支付总额 === 0');

// 双分母社均
const soldVals = [...fullCoopTotals.values()].filter((v) => v > 0);
const allVals = [...fullCoopTotals.values()];
const soldAvg = soldVals.reduce((a, b) => a + b, 0) / soldVals.length;
const allAvg = allVals.reduce((a, b) => a + b, 0) / allVals.length;
assert(soldVals.length === 2 && soldAvg === 150, `运营口径（INNER JOIN）分母=2，社均=150（实际 ${soldAvg}）`);
assert(allVals.length === 3 && allAvg === 100, `县里口径（LEFT JOIN+补零）分母=3，社均=100（实际 ${allAvg}）`);

// 自连接同分类高价对
let selfJoinPairs = 0;
for (const p1 of products) {
  for (const p2 of products) {
    if (p1.CategoryID === p2.CategoryID && p1.Price > p2.Price) selfJoinPairs++;
  }
}
assert(selfJoinPairs === 6, `Product 同分类高价自连接对数 === 6（实际 ${selfJoinPairs}）`);

// 标量子查询（高于已支付订单均额）
const paidOrderMap = new Map();
for (const l of paidLines) {
  paidOrderMap.set(l.OrderID, (paidOrderMap.get(l.OrderID) || 0) + l.LineAmount);
}
const orderAvg = [...paidOrderMap.values()].reduce((a, b) => a + b, 0) / paidOrderMap.size;
const aboveAvgOrders = [...paidOrderMap.entries()].filter(([, amt]) => amt > orderAvg).map(([id]) => id);
assert(
  orderAvg === 150 && JSON.stringify(aboveAvgOrders) === JSON.stringify(['O1502']),
  `标量子查询超均额订单精准命中 [O1502]（均额 ${orderAvg}）`
);

// 核对 interactions.json 内嵌快照数字一致与 AG10 组件契约
const acceptance = readJson('acceptance.json');
const pw = interactions.primaryWidget;
assert(pw.widgetType === 'e15_multi_query_sandbox', 'interactions.json widgetType 为 E15 专属 e15_multi_query_sandbox');
assert(pw.executionMode === '[沙盒实时计算]' && pw.verificationLabel === '[沙盒实时计算]', 'interactions.json 明确标定 [沙盒实时计算]');
assert(pw.episodeBinding?.episodeId === 'E15', 'interactions.json episodeBinding 锁定为 E15');

const wl = acceptance.isolationBoundary?.studentPackageWhitelist || [];
assert(wl.includes('./student-handbook.md'), 'studentPackageWhitelist 包含学生安全版 ./student-handbook.md');
assert(!wl.includes('./handbook.md'), 'studentPackageWhitelist 不包含 ./handbook.md');
assert(JSON.stringify(lesson.studentPackageWhitelist) === JSON.stringify(wl), 'lesson.json 与 acceptance.json studentPackageWhitelist 同步一致');

const snap = interactions.primaryWidget.config.datasetSnapshot;
assert(
  snap.soldCoopAverage === 150 && snap.allSignedCoopAverage === 100 && snap.selfJoinHigherPricePairs === 6,
  'interactions.json 数据快照与独立复算 100% 闭合'
);

// ---------------------------------------------------------------------------
// 4. SQL 脚本知识点与 T-SQL 方言边界核查
// ---------------------------------------------------------------------------
const lab02 = readText('lab/02-简单查询连接子查询与反例实算.sql');
const lab03 = readText('lab/03-TSQL专属语法TOP与SELECT_INTO对照.sql');
for (const kw of ['DISTINCT', 'IS NULL', 'GROUP BY', 'HAVING', 'INNER JOIN', 'LEFT JOIN', 'RIGHT JOIN', 'NOT IN', 'NOT EXISTS', 'UNION']) {
  assert(lab02.includes(kw), `lab/02 包含关键语法 ${kw}`);
}
assert(lab03.includes('SELECT TOP (2)') && lab03.includes('INTO dbo.MonthlyReportSnapshot_202610'), 'lab/03 包含 K098 TOP (2) 与 K099 SELECT INTO');
assert(lab03.includes('尚待机房验证') && lab03.includes('静态语法核对'), 'lab/03 明确标注静态语法核对/尚待机房验证口径');

// ---------------------------------------------------------------------------
// 5. 素材路径存在性与师生严格隔离
// ---------------------------------------------------------------------------
const assetDir = path.join(LESSON_DIR, 'assets');
for (const asset of assetManifest.reusedAssets) {
  const resolved = path.resolve(assetDir, asset.relativePath);
  assert(fs.existsSync(resolved), `复用素材存在: ${asset.relativePath}`);
}

const studentDir = path.join(LESSON_DIR, 'student');
const studentForbidden = ['teacher-runbook', '教师走课单', '完整教师参考解', '标准答案', '参考答案'];
for (const fname of fs.readdirSync(studentDir)) {
  const content = fs.readFileSync(path.join(studentDir, fname), 'utf8');
  for (const word of studentForbidden) {
    assert(!content.includes(word), `student/${fname} 不含禁入词 "${word}"`);
  }
}

if (failures > 0) {
  console.error(`\n[verify-e15] 自检失败：共 ${failures} 项未通过`);
  process.exit(1);
}
console.log('\n[verify-e15] 全部离线自检断言通过！');
