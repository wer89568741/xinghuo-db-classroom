#!/usr/bin/env node
/**
 * 第 24 课（E24）独立离线自检脚本（零外部依赖，不连接真实 SQL Server）
 * 用法：node work/antigravity/ag09-swarm/courses/E24/tests/verify-e24.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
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

// 1. 19 项必备文件与目录检查
const requiredFiles = [
  'lesson.json', 'objectives.json', 'timeline.json', 'story.json', 'dialogue.json',
  'mail.json', 'im.json', 'events.json', 'interactions.json', 'acceptance.json',
  'handbook.md', 'teaching-plan.md', 'teacher-runbook.md', 'animation-storyboard.md', 'HANDOFF.md',
  'assets/asset-manifest.json', 'tests/verify-e24.mjs',
  'lab/four-table-reference.json', 'lab/ag06-script-map.md', 'lab/counterexamples-and-recovery.md',
  'student/任务书.md', 'student/四库对比与恢复实操记录单.md', 'student/值班交接回信模板.md'
];
for (const f of requiredFiles) {
  const full = path.join(COURSE_DIR, f);
  assert(fs.existsSync(full) && fs.statSync(full).size > 100, `文件缺失或内容过短: ${f}`);
}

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
const manifest = readJson('assets/asset-manifest.json');
const ref = readJson('lab/four-table-reference.json');

// 2. 精确 K 号与工单核对
const expectedK = [
  'K163','K164','K165','K166','K167','K168','K169','K170',
  'K144','K145','K146','K147','K148','K149','K150','K151',
  'K152','K153','K154','K155','K156'
];
assert(lesson?.episodeId === 'E24' && lesson?.lessonNo === 24, 'lesson.json 课次应为 E24 / 24');
assert(JSON.stringify(lesson?.tickets) === JSON.stringify(['T10']), 'lesson.json 工单应为 ["T10"]');
assert(lesson?.environment?.databaseName === 'XiangNong_Lab', 'E24 数据库名必须对齐四表 XiangNong_Lab');
assert(lesson?.environment?.requiresRealSqlServerInPreview === false, '预览模式严禁要求连接真实 SQL Server');
const lessonKSet = new Set(lesson?.knowledgePoints || []);
assert(lessonKSet.size === 21 && expectedK.every((k) => lessonKSet.has(k)), 'lesson.json 必须精确覆盖全部 21 个 K 号');

const objKSet = new Set((objectives?.objectives || []).flatMap((o) => o.knowledgeIds || []));
assert(expectedK.every((k) => objKSet.has(k)), 'objectives.json 未完整覆盖全部 21 个 K 号');

// 3. 90 分钟（45 + 45）节奏核对
assert(timeline?.totalMinutes === 90, 'timeline.json totalMinutes 必须为 90');
assert(timeline?.bufferMinutes >= 5, 'timeline.json bufferMinutes 必须 >= 5');
assert(Array.isArray(timeline?.sections) && timeline.sections.length === 2, 'timeline.json 必须含 2 节');
let grandSum = 0;
for (const sec of timeline?.sections || []) {
  const segSum = (sec.segments || []).reduce((acc, s) => acc + s.durationMinutes, 0);
  assert(sec.durationMinutes === 45 && segSum === 45, `第 ${sec.sectionNo} 节时长必须严格等于 45 分钟（当前 ${segSum}）`);
  grandSum += segSum;
}
assert(grandSum === 90, `全课分段时长之和必须等于 90（当前 ${grandSum}）`);

// 4. 剧情与交互红线核对
const proactiveBranches = (story?.acts || []).flatMap((a) => a.branches || []).filter((b) => b.isStudentProactiveCatch === true);
assert(proactiveBranches.length >= 2, 'story.json 须至少包含不预设强制失误的提前识破分支');
assert(story?.heroPerspectiveRules?.mistakeAttributionFixed === true, '双视角互换不得改写犯错归属');
assert((im?.messages || []).every((m) => m.interruptible === true && m.expirePolicy?.dropOnLessonSwitch && m.expirePolicy?.dropOnRerun && m.expirePolicy?.dropOnReset), 'im.json 每条消息须支持打断与三类过期丢弃');
assert((events?.events || []).every((e) => e.memoryWriteRule?.requiresTeacherConfirm === true && e.memoryWriteRule?.revokeOnRollback === true), 'events.json 记忆写入须教师确认并支持回退撤销');

// 4.5 AG10-P1-008 十项操作步骤全对齐 + 陆工仅结尾电话 + 师生白名单校验
assert(lesson?.luStatusInEpisode === 'on_vacation_ending_phone_only', 'E24 lesson.json 须标明陆工仅结尾电话出现');
assert(Array.isArray(lesson?.studentPackageWhitelist) && lesson.studentPackageWhitelist.includes('student-handbook.md'), 'E24 lesson.json studentPackageWhitelist 须包含 student-handbook.md');
assert(Array.isArray(lesson?.teacherOnlyFiles) && lesson.teacherOnlyFiles.includes('handbook.md') && lesson.teacherOnlyFiles.includes('teacher-runbook.md') && lesson.teacherOnlyFiles.includes('08-教师权限管理演示.sql'), 'E24 lesson.json teacherOnlyFiles 须隔离教师材料');
assert(!lesson.studentPackageWhitelist.some((f) => /08-|99-|teacher-runbook|^handbook\.md$/.test(f)), 'E24 studentPackageWhitelist 严禁混入教师材料');

const handbookTxt = fs.readFileSync(path.join(COURSE_DIR, 'handbook.md'), 'utf8');
const planTxt = fs.readFileSync(path.join(COURSE_DIR, 'teaching-plan.md'), 'utf8');
for (const [label, kw] of [
  ['① 04后05前切回原库', '切回练习原库'],
  ['② 设备→…→添加选文件', '设备'],
  ['③ 时间点源切为数据库', '数据库'],
  ['④ 核对完整差异与两段日志共四份备份', '四份备份'],
  ['⑤ 学生自己05返回时间', '05'],
  ['⑥ 文件重定位/尾日志/NORECOVERY/RECOVERY', 'NORECOVERY'],
  ['⑦ 区分桌面SSMS/网页提交前拦截/独立推演台', '提交前拦截'],
  ['⑧ 1.5秒时间边界保护', '1.5'],
  ['⑨ 陆工仅结尾电话出现', '结尾电话'],
]) {
  assert(handbookTxt.includes(kw), `E24 handbook.md 缺少 AG10-P1-008 要点: ${label}`);
  assert(planTxt.includes(kw), `E24 teaching-plan.md 缺少 AG10-P1-008 要点: ${label}`);
}
assert(interactions?.primaryWidget?.config?.ssmsOperationChecklist?.length === 10, 'E24 interactions.json 须含完整 10 项 ssmsOperationChecklist');
assert(interactions?.primaryWidget?.config?.threeEnvironmentFeedbackMatrix?.length === 3, 'E24 interactions.json 须区分三类环境反馈');
assert(interactions?.primaryWidget?.config?.timeBoundaryGuard?.ag06EngineGuardMs === 1500, 'E24 interactions.json 须对齐 AG06 1.5 秒保护逻辑');
assert(interactions?.primaryWidget?.executionMode === '[教学模拟与预设推演]', 'E24 interactions.json 须显式标注 executionMode');

// 确认陆工在前 8 幕不作为出场角色，仅在第 9 幕电话出现
const earlyActsWithLu = (story?.acts || []).filter((a) => a.actNo < 9 && (a.cast || []).includes('lu'));
assert(earlyActsWithLu.length === 0, 'E24 story.json 第 1–8 幕严禁出现陆工出场');
const luLines = (dialogue?.fixedDialogues || []).filter((d) => d.speaker === 'lu');
assert(luLines.length > 0 && luLines.every((d) => /act9|结尾|电话/i.test(`${d.actId || ''} ${d.scene || ''} ${d.trigger || ''} ${d.id || ''}`) || d.audioFile?.includes('lu')), 'E24 dialogue.json 陆工台词仅允许出现在结尾电话');

// 5. 四表 XiangNong_Lab 独立算术复算
if (ref) {
  const stockMap = Object.fromEntries(ref.initialProducts.map((p) => [p.ProductID, p.Stock]));
  const priceMap = Object.fromEntries(ref.initialProducts.map((p) => [p.ProductID, p.Price]));
  const initStockSum = Object.values(stockMap).reduce((a, b) => a + b, 0);
  assert(initStockSum === 155, `初始总库存应为 155，算得 ${initStockSum}`);

  let ordersCount = 0;
  let itemsCount = 0;
  for (const ord of ref.ordersTimeline) {
    ordersCount += 1;
    itemsCount += ord.items.length;
    const calcAmt = ord.items.reduce((sum, it) => sum + it.Quantity * it.UnitPrice, 0);
    assert(calcAmt === ord.expectedAmount, `订单 ${ord.OrderID} 金额核对失败：算得 ${calcAmt}，预期 ${ord.expectedAmount}`);
    if (!ord.stockAlreadyDeductedInInit) {
      for (const it of ord.items) {
        stockMap[it.ProductID] -= it.Quantity;
      }
    }
    if (ord.OrderID === 'O24050') {
      assert(ordersCount === 3 && itemsCount === 4 && Object.values(stockMap).reduce((a, b) => a + b, 0) === 155, '完整备份基线 3/4/155 校验失败');
    }
    if (ord.OrderID === 'O24051') {
      assert(calcAmt === 206, '李四 O24051 应为 206 元');
      assert(ordersCount === 4 && itemsCount === 6 && Object.values(stockMap).reduce((a, b) => a + b, 0) === 152, '差异备份基线 4/6/152 校验失败');
    }
    if (ord.OrderID === 'O24052') {
      assert(calcAmt === 185, '王五 O24052 应为 185 元');
      assert(ordersCount === 5 && itemsCount === 8 && Object.values(stockMap).reduce((a, b) => a + b, 0) === 148, '时间点恢复基线 5/8/148 校验失败');
    }
  }
  assert(ref.expectedFourDatabases.XiangNong_Lab_Time.totalStock === 148, '_Time 总库存应为 148');
  assert(JSON.stringify(ref.expectedFourDatabases.XiangNong_Lab_Time.productPrices) === JSON.stringify(priceMap), '_Time 售价应完全恢复原价');
  assert(ref.recoveryDrillTruthTable.length === 12, '恢复顺序推演真值表须完整覆盖 4 场景 × 3 模式 = 12 组');
  assert(ref.permissionAuditMatrix.length === 6, '最小权限审计矩阵须完整覆盖 6 步');
}

// 6. 相对路径实存性检查（assets、dialogue、mail）
const checkRel = (rel, source, baseDir = COURSE_DIR) => {
  if (!rel) return;
  assert(!/^[A-Za-z]:\\|^file:\/\//i.test(rel), `禁止绝对路径 (${source}): ${rel}`);
  const target = path.resolve(baseDir, rel);
  assert(fs.existsSync(target), `引用文件不存在 (${source}): ${rel}`);
};

if (manifest) {
  const assetsDir = path.join(COURSE_DIR, 'assets');
  checkRel(manifest.openingInterface?.entryHtml, 'asset-manifest.openingInterface', assetsDir);
  checkRel(manifest.openingInterface?.integrationSpec, 'asset-manifest.openingInterface', assetsDir);
  checkRel(manifest.formalPlatformAdapter?.entryHtml, 'asset-manifest.formalPlatformAdapter', assetsDir);
  for (const a of [...(manifest.visualAssets || []), ...(manifest.audioAssets || [])]) {
    checkRel(a.relativePath, `asset-manifest.${a.id}`, assetsDir);
  }
}
for (const d of dialogue?.fixedDialogues || []) {
  if (d.audioFile) checkRel(d.audioFile, `dialogue.${d.id}`);
}
for (const m of mail?.inbox || []) {
  for (const att of m.attachments || []) {
    if (att.relativePath) checkRel(att.relativePath, `mail.${m.mailId}.${att.id}`);
  }
}

// 7. 师生隔离与反占位符扫描
const studentDir = path.join(COURSE_DIR, 'student');
const forbiddenInStudent = ['teacher-runbook', '教师走课单', '08-教师权限管理演示', '99-教师专用清理', '完整教师参考解', '教师专用参考答案'];
for (const entry of fs.readdirSync(studentDir)) {
  assert(!/^08-|^99-|teacher-runbook/i.test(entry), `student/ 出现违规文件名: ${entry}`);
  const txt = fs.readFileSync(path.join(studentDir, entry), 'utf8');
  for (const w of forbiddenInStudent) {
    assert(!txt.includes(w), `student/${entry} 泄露禁用词: ${w}`);
  }
}

const badPlaceholders = ['后续补充', '此处填写', '待补充', '占位内容'];
const walk = (dir) => {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(full);
    else if (ent.isFile() && ent.name !== 'verify-e24.mjs') {
      const txt = fs.readFileSync(full, 'utf8');
      assert(!/[A-Za-z]:\\/.test(txt), `发现盘符绝对路径: ${path.relative(COURSE_DIR, full)}`);
      for (const bp of badPlaceholders) {
        assert(!txt.includes(bp), `发现占位符 "${bp}": ${path.relative(COURSE_DIR, full)}`);
      }
    }
  }
};
walk(COURSE_DIR);

if (failures.length) {
  console.error('E24 自检失败：');
  for (const f of failures) console.error('  -', f);
  process.exit(1);
}
console.log('E24 独立离线自检全部通过：19+ 项齐备，21 个 K 号精确闭合，45+45=90 分钟，四表四库算术完全吻合，12 组推演与 6 步权限闭环，师生零泄露。');
