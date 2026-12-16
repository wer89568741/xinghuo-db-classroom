#!/usr/bin/env node
/**
 * E12《实验三 · 表的数据操作（全场一元，老板知道吗）》离线自检与 SQLite 沙盒实算脚本
 * 零外部依赖（Node.js >= 22 内置 node:sqlite），严禁连接真实 SQL Server。
 * 验证口径：沙盒实算（SQLite 内存引擎） + 静态结构与路径核对。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const COURSE_DIR = path.resolve(__dirname, '..');

let passed = 0;
let failed = 0;

function assert(cond, label) {
  if (cond) {
    passed += 1;
    console.log(`  [PASS] ${label}`);
  } else {
    failed += 1;
    console.error(`  [FAIL] ${label}`);
  }
}

function readJson(rel) {
  const full = path.join(COURSE_DIR, rel);
  return JSON.parse(fs.readFileSync(full, 'utf8').replace(/^\uFEFF/, ''));
}

console.log('=== E12 课程包结构、规范与资产路径自检 ===');

const requiredJson = [
  'lesson.json', 'objectives.json', 'timeline.json', 'story.json', 'dialogue.json',
  'mail.json', 'im.json', 'events.json', 'interactions.json', 'acceptance.json',
];
const jsonMap = {};
for (const f of requiredJson) {
  const full = path.join(COURSE_DIR, f);
  const exists = fs.existsSync(full);
  assert(exists, `存在必需 JSON: ${f}`);
  if (exists) {
    jsonMap[f] = readJson(f);
    assert(jsonMap[f].episodeId === 'E12', `${f}.episodeId === 'E12'`);
  }
}

// 1. K 号与工单精确匹配
const expectedK = ['K173', 'K078', 'K079', 'K080'];
assert(
  JSON.stringify(jsonMap['lesson.json'].knowledgePoints) === JSON.stringify(expectedK),
  `lesson.json 知识点精确匹配 ${expectedK.join(',')}`
);
assert(
  JSON.stringify(jsonMap['lesson.json'].tickets) === JSON.stringify(['T05']),
  'lesson.json 工单精确匹配 T05'
);

// 2. 90 分钟 = 45 + 45 硬约束
const tl = jsonMap['timeline.json'];
assert(tl.totalMinutes === 90 && tl.bufferMinutes >= 5, 'timeline.json totalMinutes=90 且 bufferMinutes>=5');
assert(Array.isArray(tl.sections) && tl.sections.length === 2, 'timeline.json 含 2 个 45 分钟节次');
for (const sec of tl.sections) {
  const sum = sec.segments.reduce((s, item) => s + item.durationMinutes, 0);
  assert(sec.durationMinutes === 45 && sum === 45, `第 ${sec.sectionNo} 节时长严格等于 45 分钟 (sum=${sum})`);
}

// 3. 不强迫犯错分支 & 犯错归属固定
const st = jsonMap['story.json'];
const hasProactive = st.acts.some((a) => (a.branches || []).some((b) => b.isStudentProactiveCatch === true));
assert(hasProactive, 'story.json 含至少 1 个 isStudentProactiveCatch=true 不强迫犯错分支');
assert(st.heroPerspectiveRules?.mistakeAttributionFixed === true, 'heroPerspectiveRules.mistakeAttributionFixed === true');

// 4. IM 过期丢弃策略
const im = jsonMap['im.json'];
const allImValid = im.messages.every(
  (m) => m.interruptible === true && m.expirePolicy?.dropOnLessonSwitch && m.expirePolicy?.dropOnRerun && m.expirePolicy?.dropOnReset
);
assert(allImValid, 'im.json 全部消息满足可打断与三项 expirePolicy 全 true');

// 5. 资产清单全部相对路径真实存在
const manifestPath = path.join(COURSE_DIR, 'assets', 'asset-manifest.json');
const manifestDir = path.dirname(manifestPath);
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const relPaths = [];
for (const v of manifest.visualAssets || []) {
  if (v.relativePath) relPaths.push(v.relativePath);
  if (Array.isArray(v.files)) relPaths.push(...v.files);
}
for (const s of manifest.labScripts || []) if (s.relativePath) relPaths.push(s.relativePath);
for (const s of manifest.studentMaterials || []) if (s.relativePath) relPaths.push(s.relativePath);
let missingAssets = 0;
for (const rp of relPaths) {
  if (!fs.existsSync(path.resolve(manifestDir, rp))) {
    missingAssets += 1;
    console.error(`    [MISSING ASSET] ${rp}`);
  }
}
assert(relPaths.length > 0 && missingAssets === 0, `asset-manifest.json 全部 ${relPaths.length} 条相对路径均存在于磁盘`);

// 6. student/ 目录严格隔离核查
const studentDir = path.join(COURSE_DIR, 'student');
const stuFiles = fs.readdirSync(studentDir);
const forbiddenTerms = ['teacher-runbook', '教师走课单', '完整参考解', '标准答案', '评分细则答案'];
let stuLeak = 0;
for (const sf of stuFiles) {
  const txt = fs.readFileSync(path.join(studentDir, sf), 'utf8');
  for (const term of forbiddenTerms) {
    if (txt.includes(term)) {
      stuLeak += 1;
      console.error(`    [LEAK] student/${sf} 含禁词: ${term}`);
    }
  }
}
assert(stuFiles.length >= 3 && stuLeak === 0, `student/ 共 ${stuFiles.length} 份文件，零教师解答/禁词泄露`);

// 6B. AG10 互动契约与学生包白名单核验
const pw = jsonMap['interactions.json'].primaryWidget || {};
const actIds = new Set((pw.config?.actions || []).map((a) => a.actionId));
assert(pw.widgetType === 'dml_price_guard_lab', 'interactions.json 使用专属 dml_price_guard_lab（非 seven_step_card_flow）');
assert(pw.executionMode === '[沙盒实时计算]', 'interactions.json 明确标注 [沙盒实时计算]');
assert(
  actIds.has('update_no_where') && actIds.has('rollback_tx') && actIds.has('select_p1') && actIds.has('update_p1_where') && actIds.has('insert_p4') && actIds.has('delete_p4_where'),
  'dml_price_guard_lab 包含完整 DML 状态机动作'
);
const wl = jsonMap['acceptance.json'].isolationBoundary?.studentPackageWhitelist || [];
const tf = jsonMap['acceptance.json'].isolationBoundary?.teacherOnlyFiles || [];
assert(
  wl.includes('./student-handbook.md') && !wl.includes('./handbook.md') && !wl.includes('./teacher-runbook.md') && !wl.includes('./teacher-guide.md') && tf.includes('./teacher-guide.md'),
  'acceptance.json studentPackageWhitelist 含 ./student-handbook.md 且零教师文件泄露'
);

// 7. SQLite 内存沙盒实算（db-e12.1 完整闭环复算）
console.log('=== E12 SQLite 内存沙盒实算（非 SQL Server 实测） ===');
const db = new DatabaseSync(':memory:');
try {
  db.exec(`
    CREATE TABLE Product (
      ProductID   TEXT PRIMARY KEY,
      ProductName TEXT NOT NULL,
      Price       INTEGER NOT NULL CHECK (Price >= 0)
    );
    INSERT INTO Product (ProductID, ProductName, Price) VALUES
      ('P1', '黔阳冰糖橙', 2),
      ('P2', '湘西猕猴桃', 3),
      ('P3', '炎陵黄桃',   4);
  `);

  const getPrices = () => db.prepare('SELECT Price FROM Product ORDER BY ProductID').all().map((r) => r.Price);
  const getCount = () => db.prepare('SELECT COUNT(*) AS cnt FROM Product').get().cnt;

  assert(JSON.stringify(getPrices()) === JSON.stringify([2, 3, 4]), '初始起点价格向量为 [2,3,4]');

  // 反例：无 WHERE 更新 + 事务回滚
  db.exec('BEGIN TRANSACTION;');
  const mistakeInfo = db.prepare('UPDATE Product SET Price = 1;').run();
  assert(mistakeInfo.changes === 3, '无 WHERE UPDATE 影响行数 === 3');
  assert(JSON.stringify(getPrices()) === JSON.stringify([1, 1, 1]), '误改后价格向量变为 [1,1,1]');
  db.exec('ROLLBACK;');
  assert(JSON.stringify(getPrices()) === JSON.stringify([2, 3, 4]), 'ROLLBACK 后精确恢复为 [2,3,4]');

  // 正解：先 SELECT 锁定 P1，再同条件 UPDATE
  const previewRows = db.prepare("SELECT ProductID, Price FROM Product WHERE ProductID = 'P1'").all();
  assert(previewRows.length === 1 && previewRows[0].ProductID === 'P1' && previewRows[0].Price === 2, '先查仅命中 1 行 (P1, 2)');
  const fixInfo = db.prepare("UPDATE Product SET Price = 1 WHERE ProductID = 'P1'").run();
  assert(fixInfo.changes === 1, '定向 UPDATE 影响行数 === 1');
  assert(JSON.stringify(getPrices()) === JSON.stringify([1, 3, 4]), '定向改价后全表回查为 [1,3,4]');

  // K078 显式列名 INSERT 新品 P4 + 异常边界反例
  const insInfo = db.prepare("INSERT INTO Product (ProductID, ProductName, Price) VALUES ('P4', '山南生态蜜柚', 5)").run();
  assert(insInfo.changes === 1 && getCount() === 4, '显式列名 INSERT P4 影响 1 行，总行数 3 → 4');

  let dupBlocked = false;
  try {
    db.prepare("INSERT INTO Product (ProductID, ProductName, Price) VALUES ('P1', '重复橙子', 6)").run();
  } catch {
    dupBlocked = true;
  }
  assert(dupBlocked && getCount() === 4, '反例：重复主键 P1 被 PRIMARY KEY 约束拦截');

  let negBlocked = false;
  try {
    db.prepare("INSERT INTO Product (ProductID, ProductName, Price) VALUES ('P5', '非法负价', -2)").run();
  } catch {
    negBlocked = true;
  }
  assert(negBlocked && getCount() === 4, '反例：负价格 -2 被 CHECK (Price >= 0) 约束拦截');

  // K080 先查后删清理 P4
  const preDel = db.prepare("SELECT ProductID FROM Product WHERE ProductID = 'P4'").all();
  assert(preDel.length === 1, '先查待删 P4 仅命中 1 行');
  const delInfo = db.prepare("DELETE FROM Product WHERE ProductID = 'P4'").run();
  assert(delInfo.changes === 1 && getCount() === 3, '定向 DELETE P4 影响 1 行，总行数 4 → 3');
  assert(JSON.stringify(getPrices()) === JSON.stringify([1, 3, 4]), '清理后表状态洁净回到 [1,3,4]');

  // 反例：无 WHERE DELETE 事务内救回
  db.exec('BEGIN TRANSACTION;');
  const unsafeDel = db.prepare('DELETE FROM Product').run();
  assert(unsafeDel.changes === 3 && getCount() === 0, '反例：无 WHERE DELETE 瞬间清空 3 行');
  db.exec('ROLLBACK;');
  assert(getCount() === 3 && JSON.stringify(getPrices()) === JSON.stringify([1, 3, 4]), 'ROLLBACK 完整救回全表 [1,3,4]');

  // 迁移挑战：仅对 Price >= 3 加价 1 元
  const migPreview = db.prepare('SELECT ProductID FROM Product WHERE Price >= 3 ORDER BY ProductID').all();
  assert(migPreview.length === 2, '迁移题先查 Price >= 3 命中 2 行 (P2, P3)');
  const migRun = db.prepare('UPDATE Product SET Price = Price + 1 WHERE Price >= 3').run();
  assert(migRun.changes === 2 && JSON.stringify(getPrices()) === JSON.stringify([1, 4, 5]), '迁移题更新影响 2 行，回查为 [1,4,5]');
} finally {
  db.close();
}

console.log(`\n[verify-e12] 完成：passed=${passed}, failed=${failed}`);
process.exit(failed === 0 ? 0 : 1);
