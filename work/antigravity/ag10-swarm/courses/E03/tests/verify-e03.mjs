#!/usr/bin/env node
/**
 * E03《数据模型、实体与联系》离线自检脚本（Node.js 零外部依赖）
 * 检查项：19 项文件齐备、K010–K024 精确覆盖、T01 对齐、45+45=90 分钟、
 *         历史成交价冻结（440 vs 472 差 32 元）算术闭合、主外码与完整性核验、
 *         不强迫犯错分支、学生包隔离、零占位符、零隐私、零绝对路径、资源路径全部存在。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { verifyE03Model } from '../lab/verify-entities-and-price.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const LESSON_DIR = path.resolve(__dirname, '..')

const errors = []
const checks = []

function assert(cond, msg) {
  if (cond) checks.push(`PASS: ${msg}`)
  else errors.push(`FAIL: ${msg}`)
}

function readJson(relPath) {
  const full = path.join(LESSON_DIR, relPath)
  assert(fs.existsSync(full), `存在 ${relPath}`)
  if (!fs.existsSync(full)) return null
  try {
    return JSON.parse(fs.readFileSync(full, 'utf8'))
  } catch (e) {
    errors.push(`FAIL: JSON 解析失败 ${relPath}: ${e.message}`)
    return null
  }
}

function walkFiles(dirPath, out = []) {
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name)
    if (entry.isDirectory()) walkFiles(full, out)
    else if (entry.isFile()) out.push(full)
  }
  return out
}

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
  'lab/paper-slips-raw.json',
  'lab/verify-entities-and-price.mjs',
  'lab/counterexamples.md',
  'student/task-sheet.md',
  'student/practice-log.md',
  'student/submission-template.md',
]

for (const f of requiredFiles) {
  const full = path.join(LESSON_DIR, f)
  assert(fs.existsSync(full) && fs.statSync(full).size > 40, `非空必备文件 ${f}`)
}

const lesson = readJson('lesson.json')
const objectives = readJson('objectives.json')
const timeline = readJson('timeline.json')
const story = readJson('story.json')
const im = readJson('im.json')
const events = readJson('events.json')
const interactions = readJson('interactions.json')
const assetManifest = readJson('assets/asset-manifest.json')

const expectedKs = [
  'K010', 'K011', 'K012', 'K013', 'K014', 'K015', 'K016',
  'K017', 'K018', 'K019', 'K020', 'K021', 'K022', 'K023', 'K024',
]

if (lesson) {
  assert(lesson.episodeId === 'E03' && lesson.lessonNo === 3, 'lesson.json 标识为 E03 / 3')
  assert(JSON.stringify(lesson.tickets) === JSON.stringify(['T01']), 'lesson.json 工单为 T01')
  assert(JSON.stringify([...lesson.knowledgePoints].sort()) === JSON.stringify(expectedKs), 'lesson.json 精确覆盖 K010-K024 (15项)')
  assert(lesson.durationMinutes === 90 && lesson.periods === 2, 'lesson.json 学时为 2 学时 / 90 分钟')
  assert(lesson.skipEntry?.supported === true, 'lesson.json 支持独立跳课')
  assert(lesson.environment?.requiresRealSqlServerInPreview === false, 'lesson.json 不依赖真实 SQL Server')
}

if (objectives) {
  const covered = new Set(objectives.objectives.flatMap((o) => o.knowledgeIds))
  assert(expectedKs.every((k) => covered.has(k)), 'objectives.json 完整覆盖 K010-K024 全部 15 个 K 号')
}

if (timeline) {
  assert(timeline.totalMinutes === 90 && timeline.bufferMinutes >= 5, 'timeline.json 总时长 90 且缓冲 >= 5 分钟')
  const s1 = timeline.sections[0].segments.reduce((a, b) => a + b.durationMinutes, 0)
  const s2 = timeline.sections[1].segments.reduce((a, b) => a + b.durationMinutes, 0)
  assert(s1 === 45 && s2 === 45, `timeline.json 上下半场精确闭合 (${s1}+${s2}=90)`)
  assert(Boolean(timeline.behindSchedulePlan?.cuttableSegments?.length), 'timeline.json 含精简方案')
  assert(Boolean(timeline.offlineFallback?.localSubstitutes?.length), 'timeline.json 含断网备用方案')
}

if (story) {
  assert(Boolean(story.opening?.page1 && story.opening?.page2), 'story.json 含两页动态开场')
  assert(story.heroPerspectiveRules?.mistakeAttributionFixed === true, 'story.json 犯错归属固定')
  assert(
    story.acts.some((a) => (a.branches || []).some((b) => b.isStudentProactiveCatch === true)),
    'story.json 含不强迫犯错提前识破分支'
  )
}

if (im) {
  assert(
    im.messages.every(
      (m) =>
        m.interruptible === true &&
        m.expirePolicy?.dropOnLessonSwitch === true &&
        m.expirePolicy?.dropOnRerun === true &&
        m.expirePolicy?.dropOnReset === true
    ),
    'im.json 消息均可打断且过期丢弃'
  )
}

if (events) {
  assert(
    events.events.every((e) => e.memoryWriteRule?.requiresTeacherConfirm === true && e.memoryWriteRule?.revokeOnRollback === true),
    'events.json 跨课记忆规则合规'
  )
}

// 离线实体与涨价算账闭环核验
const modelReport = verifyE03Model()
assert(Object.values(modelReport.pkChecks).every((p) => p.ok), '四表主码实体完整性校验全部通过')
assert(modelReport.fkViolations.length === 0, '外码参照完整性零违规')
assert(modelReport.domainViolations.length === 0, '用户定义完整性零违规')
assert(modelReport.homonymCollisionDemo.distinctCustomersWithSameShortName === 2, '证实两位同名陈老师碰撞')
assert(
  modelReport.priceFreezeCheck.sumHistoricalYuan === 440 &&
    modelReport.priceFreezeCheck.sumWrongCurrentYuan === 472 &&
    modelReport.priceFreezeCheck.totalOverchargeIfNotFrozen === 32,
  '历史成交价冻结算术闭合 (440 vs 472, 差 32 元)'
)

if (interactions) {
  const cfg = interactions.primaryWidget?.config
  assert(interactions.primaryWidget?.widgetType === 'entity_field_classifier', 'interactions.json 绑定 entity_field_classifier')
  assert(cfg?.entities?.length === 4 && cfg?.sourceSlip?.fields?.length === 12, 'interactions.json 含 4 实体与 12 个待归类字段')
  assert(cfg?.integrityGatekeeperCases?.length === 4, 'interactions.json 含 4 组三类完整性守门员样例')
  assert(
    cfg?.priceFreezeComparison?.sumHistoricalYuan === 440 &&
      cfg?.priceFreezeComparison?.sumWrongCurrentYuan === 472 &&
      cfg?.priceFreezeComparison?.totalOverchargeYuan === 32,
    'interactions.json 与 lab/ 涨价算账数值一致'
  )
}

if (assetManifest) {
  const manifestDir = path.join(LESSON_DIR, 'assets')
  const missing = assetManifest.reusedAssets.filter((a) => !fs.existsSync(path.resolve(manifestDir, a.relativePath)))
  assert(missing.length === 0, `asset-manifest.json 全部 ${assetManifest.reusedAssets.length} 项复用素材路径存在`)
}

// 学生包隔离、零占位符、零隐私、纯相对路径扫描
const studentFiles = walkFiles(path.join(LESSON_DIR, 'student'))
const studentBanRes = [/teacher-runbook/i, /教师走课单/, /完整教师参考解/, /教师专用(?:参考)?答案/, /参考答案/]
for (const sf of studentFiles) {
  const txt = fs.readFileSync(sf, 'utf8')
  const rel = path.relative(LESSON_DIR, sf).replace(/\\/g, '/')
  for (const re of studentBanRes) {
    assert(!re.test(txt) && !re.test(rel), `学生包隔离清洁 (${rel} 不含 ${re})`)
  }
}

const allFiles = walkFiles(LESSON_DIR)
const placeholderRes = [/后续补充/, /此处填写/, /待补充/, /占位内容/, /\bTODO\b/, /\bTBD\b/]
const privacyRes = [/(?<!\d)1[3-9]\d{9}(?!\d)/, /\bsk-[A-Za-z0-9_-]{16,}\b/]
const absPathRes = [/(?:^|[\s"'`(])[A-Za-z]:\\/, /file:\/\/\/[A-Za-z]:/i]

for (const f of allFiles) {
  const rel = path.relative(LESSON_DIR, f).replace(/\\/g, '/')
  if (rel === 'tests/verify-e03.mjs') continue
  const txt = fs.readFileSync(f, 'utf8')
  for (const re of placeholderRes) assert(!re.test(txt), `零占位符 (${rel})`)
  for (const re of privacyRes) assert(!re.test(txt), `零真实隐私/密钥 (${rel})`)
  for (const re of absPathRes) assert(!re.test(txt), `零绝对路径 (${rel})`)
}

// 8. AG10 师生隔离白名单、三条目标、paper-slips-raw.json 对齐与弹性节奏核验
if (lesson && objectives && interactions) {
  const wl = lesson.studentPackageWhitelist || []
  const tf = lesson.teacherOnlyFiles || []
  assert(wl.includes('student-handbook.md') && wl.includes('lab/paper-slips-raw.json'), 'AG10 白名单包含 student-handbook.md 与 paper-slips-raw.json')
  assert(!wl.includes('handbook.md') && !wl.includes('teacher-guide.md') && !wl.includes('teaching-plan.md') && !wl.includes('acceptance.json'), 'AG10 白名单严禁含教师文件')
  assert(tf.includes('handbook.md') && tf.includes('teacher-guide.md'), 'AG10 teacherOnlyFiles 完整隔离教师文档')
  assert(wl.every((f) => !tf.includes(f)), 'AG10 白名单与教师清单零重叠')
  assert((objectives.objectives || []).length === 3, 'AG10 学习目标精确为 3 条')
  assert(lesson.pacing90Min?.hardCountdownPerAct === false, 'AG10 90分钟弹性节奏无每幕硬性倒计时')
  assert(lesson.offlineFallback?.supported === true && Boolean(lesson.skipEntry?.quickRecap30s), 'AG10 离线降级与30秒跳课速览完备')
  assert(interactions.primaryWidget?.executionMode === '[沙盒实时计算]', 'AG10 interactions 明确标注 executionMode')
}

console.log(`=== E03 自检汇总：通过 ${checks.length} 项，失败 ${errors.length} 项 ===`)
if (errors.length > 0) {
  for (const e of errors) console.error(e)
  process.exit(1)
} else {
  console.log('ALL CHECKS PASSED: E03 交付包通过全部离线自检！')
}
