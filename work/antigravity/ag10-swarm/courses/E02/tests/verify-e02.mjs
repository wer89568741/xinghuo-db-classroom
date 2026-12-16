#!/usr/bin/env node
/**
 * E02《数据管理与数据库系统》单课离线自检脚本（Node.js 零外部依赖）
 * 验证范围：19项交付完整、JSON解析、K003-K009与T01精确对齐、45+45=90分钟时长、
 *           三份台账数据与算术闭环、不强迫犯错与跳课兼容、学生包零泄露、零占位符、零绝对路径。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { compareE02Versions } from '../lab/compare-versions.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const LESSON_DIR = path.resolve(__dirname, '..')

const errors = []
const checks = []

function assert(condition, message) {
  if (condition) {
    checks.push(`PASS: ${message}`)
  } else {
    errors.push(`FAIL: ${message}`)
  }
}

function readJson(relPath) {
  const full = path.join(LESSON_DIR, relPath)
  assert(fs.existsSync(full), `存在文件 ${relPath}`)
  if (!fs.existsSync(full)) return null
  try {
    return JSON.parse(fs.readFileSync(full, 'utf8'))
  } catch (err) {
    errors.push(`FAIL: JSON 解析失败 ${relPath}: ${err.message}`)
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

// 1. 必备文件与目录检查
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
  'lab/v1_原始台账.csv',
  'lab/v1_原始台账.json',
  'lab/v2_合作社改地址.csv',
  'lab/v2_合作社改地址.json',
  'lab/v3_仓库改数量_最终版.csv',
  'lab/v3_仓库改数量_最终版.json',
  'lab/compare-versions.mjs',
  'lab/counterexamples.md',
  'student/task-sheet.md',
  'student/practice-log.md',
  'student/submission-template.md',
]

for (const f of requiredFiles) {
  const full = path.join(LESSON_DIR, f)
  assert(fs.existsSync(full) && fs.statSync(full).size > 40, `非空必备文件 ${f}`)
}

// 2. JSON 语义与课程映射核对
const lesson = readJson('lesson.json')
const objectives = readJson('objectives.json')
const timeline = readJson('timeline.json')
const story = readJson('story.json')
const dialogue = readJson('dialogue.json')
const mail = readJson('mail.json')
const im = readJson('im.json')
const events = readJson('events.json')
const interactions = readJson('interactions.json')
const acceptance = readJson('acceptance.json')
const assetManifest = readJson('assets/asset-manifest.json')

const expectedKs = ['K003', 'K004', 'K005', 'K006', 'K007', 'K008', 'K009']
if (lesson) {
  assert(lesson.episodeId === 'E02' && lesson.lessonNo === 2, 'lesson.json 课次标识为 E02 / 2')
  assert(JSON.stringify(lesson.tickets) === JSON.stringify(['T01']), 'lesson.json 工单精确为 T01')
  assert(
    JSON.stringify([...lesson.knowledgePoints].sort()) === JSON.stringify(expectedKs),
    'lesson.json 知识点精确覆盖 K003-K009'
  )
  assert(lesson.durationMinutes === 90 && lesson.periods === 2, 'lesson.json 学时为 2 学时 / 90 分钟')
  assert(lesson.skipEntry?.supported === true, 'lesson.json 支持跳过 E01 直接进 E02')
  assert(lesson.environment?.requiresRealSqlServerInPreview === false, 'lesson.json 预览不依赖真实 SQL Server')
}

if (objectives) {
  const coveredKs = new Set(objectives.objectives.flatMap((o) => o.knowledgeIds))
  assert(expectedKs.every((k) => coveredKs.has(k)), 'objectives.json 完整覆盖 K003-K009')
}

// 3. 90 分钟（45+45）时间闭合校验
if (timeline) {
  assert(timeline.totalMinutes === 90, 'timeline.json 总时长为 90 分钟')
  assert(timeline.bufferMinutes >= 5, `timeline.json 缓冲时长 ${timeline.bufferMinutes} >= 5 分钟`)
  assert(timeline.sections.length === 2, 'timeline.json 包含上下两节')
  const s1Sum = timeline.sections[0].segments.reduce((s, x) => s + x.durationMinutes, 0)
  const s2Sum = timeline.sections[1].segments.reduce((s, x) => s + x.durationMinutes, 0)
  assert(s1Sum === 45 && s2Sum === 45, `timeline.json 分节分段精确闭合 (${s1Sum}+${s2Sum}=90)`)
  assert(Boolean(timeline.behindSchedulePlan?.cuttableSegments?.length), 'timeline.json 含进度落后精简方案')
  assert(Boolean(timeline.offlineFallback?.localSubstitutes?.length), 'timeline.json 含断网备用方案')
}

// 4. 剧情、IM、事件红线校验
if (story) {
  assert(Boolean(story.opening?.page1 && story.opening?.page2), 'story.json 包含两页动态开场')
  assert(story.heroPerspectiveRules?.mistakeAttributionFixed === true, 'story.json 选角不改犯错归属')
  const hasProactive = story.acts.some((a) => (a.branches || []).some((b) => b.isStudentProactiveCatch === true))
  assert(hasProactive, 'story.json 包含不强迫犯错提前识破分支')
}

if (im) {
  const allSafe = im.messages.every(
    (m) =>
      m.interruptible === true &&
      m.expirePolicy?.dropOnLessonSwitch === true &&
      m.expirePolicy?.dropOnRerun === true &&
      m.expirePolicy?.dropOnReset === true
  )
  assert(allSafe, 'im.json 全部消息可打断且切课/重跑/重置过期丢弃')
}

if (events) {
  const allMemSafe = events.events.every(
    (e) => e.memoryWriteRule?.requiresTeacherConfirm === true && e.memoryWriteRule?.revokeOnRollback === true
  )
  assert(allMemSafe, 'events.json 跨课记忆均须教师确认且回退撤销')
}

// 5. 三份台账离线算术与数据闭环核验
const diffReport = compareE02Versions()
const v1Sample = readJson('lab/v1_原始台账.json')
const expectedCsvHeader = v1Sample ? v1Sample.columns.map((c) => c.key).join(',') : ''
for (const csvRel of ['lab/v1_原始台账.csv', 'lab/v2_合作社改地址.csv', 'lab/v3_仓库改数量_最终版.csv']) {
  const firstLine = fs.readFileSync(path.join(LESSON_DIR, csvRel), 'utf8').trim().split(/\r?\n/)[0]
  assert(firstLine === expectedCsvHeader && firstLine.split(',').length === 9, `${csvRel} 严格为 9 列 (A-I) 且与 JSON columns 逐列一致`)
}
assert(diffReport.csvMismatches.length === 0, 'lab/ 中三份 CSV 与 JSON 样本完全一致')
assert(
  diffReport.timestamps.v1 === '09:10' && diffReport.timestamps.v2 === '09:15' && diffReport.timestamps.v3 === '09:18',
  '三份台账时间戳精确为 09:10 / 09:15 / 09:18'
)
assert(diffReport.findings.lostUpdates.length === 1 && diffReport.findings.lostUpdates[0].cell === 'G2', '检出 G2 丢失更新')
assert(diffReport.findings.redundancyConflicts.length === 1, '检出 v2 C2/C3 桥头合作社电话冗余冲突')
assert(diffReport.findings.permissionViolations.length === 1 && diffReport.findings.permissionViolations[0].cell === 'H2', '检出 H2 单价越权误改')
assert(diffReport.findings.deletedRows.length === 1 && diffReport.findings.deletedRows[0].range === 'A3:I3', '检出 A3:I3 整行误删')
assert(
  diffReport.arithmeticSummary.v1_total_yuan === 394 &&
    diffReport.arithmeticSummary.v2_total_yuan === 394 &&
    diffReport.arithmeticSummary.v3_total_yuan === 150,
  '账面金额离线复核闭合 (v1=394, v2=394, v3=150, 差额=244)'
)

if (interactions) {
  const cfg = interactions.primaryWidget?.config
  assert(interactions.primaryWidget?.widgetType === 'excel_version_diff', 'interactions.json 绑定 excel_version_diff 组件')
  assert(cfg?.versions?.length === 3 && cfg?.diffCells?.length === 5 && cfg?.permissionQuestions?.length === 4, 'interactions.json 含 3 版本/5 差异/4 权限题')
  assert(
    cfg?.arithmeticCheck?.v1TotalYuan === 394 && cfg?.arithmeticCheck?.v3TotalYuan === 150 && cfg?.arithmeticCheck?.dropTotalYuan === 244,
    'interactions.json 与 lab/ 算术复核数值一致'
  )
}

// 6. 素材清单相对路径核验
if (assetManifest) {
  const manifestDir = path.join(LESSON_DIR, 'assets')
  const missingAssets = assetManifest.reusedAssets.filter((a) => !fs.existsSync(path.resolve(manifestDir, a.relativePath)))
  assert(missingAssets.length === 0, `assets/asset-manifest.json 全部 ${assetManifest.reusedAssets.length} 项复用素材路径存在`)
}

// 7. 师生隔离、反占位符、反隐私、反绝对路径全目录扫描
const studentDir = path.join(LESSON_DIR, 'student')
const studentFiles = walkFiles(studentDir)
const forbiddenStudentWords = [/teacher-runbook/i, /教师走课单/, /完整教师参考解/, /教师专用(?:参考)?答案/, /参考答案/]
for (const sf of studentFiles) {
  const txt = fs.readFileSync(sf, 'utf8')
  const rel = path.relative(LESSON_DIR, sf).replace(/\\/g, '/')
  for (const re of forbiddenStudentWords) {
    assert(!re.test(txt) && !re.test(rel), `学生包隔离清洁 (${rel} 不含 ${re})`)
  }
}

const allFiles = walkFiles(LESSON_DIR)
const placeholderRes = [/后续补充/, /此处填写/, /待补充/, /占位内容/, /\bTODO\b/, /\bTBD\b/]
const privacyRes = [/(?<!\d)1[3-9]\d{9}(?!\d)/, /\bsk-[A-Za-z0-9_-]{16,}\b/]
const absPathRes = [/(?:^|[\s"'`(])[A-Za-z]:\\/, /file:\/\/\/[A-Za-z]:/i]

for (const file of allFiles) {
  const rel = path.relative(LESSON_DIR, file).replace(/\\/g, '/')
  if (rel === 'tests/verify-e02.mjs') continue
  const txt = fs.readFileSync(file, 'utf8')
  for (const re of placeholderRes) {
    assert(!re.test(txt), `零占位符检查 (${rel} 无 ${re})`)
  }
  for (const re of privacyRes) {
    assert(!re.test(txt), `隐私与密钥检查 (${rel} 无敏感匹配 ${re})`)
  }
  for (const re of absPathRes) {
    assert(!re.test(txt), `纯相对路径检查 (${rel} 无绝对路径 ${re})`)
  }
}

// 8. AG10 师生隔离白名单、三条目标、CSV绑定与弹性节奏核验
if (lesson && objectives && interactions) {
  const wl = lesson.studentPackageWhitelist || []
  const tf = lesson.teacherOnlyFiles || []
  assert(wl.includes('student-handbook.md'), 'AG10 白名单引用独立安全版 student-handbook.md')
  assert(wl.includes('lab/v1_原始台账.csv') && wl.includes('lab/v2_合作社改地址.csv') && wl.includes('lab/v3_仓库改数量_最终版.csv'), 'AG10 白名单包含三份台账 CSV')
  assert(!wl.includes('handbook.md') && !wl.includes('teacher-guide.md') && !wl.includes('teaching-plan.md') && !wl.includes('acceptance.json'), 'AG10 白名单严禁含教师文件')
  assert(tf.includes('handbook.md') && tf.includes('teacher-guide.md'), 'AG10 teacherOnlyFiles 完整隔离教师文档')
  assert(wl.every((f) => !tf.includes(f)), 'AG10 白名单与教师清单零重叠')
  assert((objectives.objectives || []).length === 3, 'AG10 学习目标精确为 3 条')
  assert(lesson.pacing90Min?.hardCountdownPerAct === false, 'AG10 90分钟弹性节奏无每幕硬性倒计时')
  assert(lesson.offlineFallback?.supported === true && Boolean(lesson.skipEntry?.quickRecap30s), 'AG10 离线降级与30秒跳课速览完备')
  assert(interactions.primaryWidget?.executionMode === '[教学模拟与预设推演]', 'AG10 interactions 明确标注 executionMode')
}

// 汇总输出
console.log(`=== E02 自检汇总：通过 ${checks.length} 项，失败 ${errors.length} 项 ===`)
if (errors.length > 0) {
  for (const e of errors) console.error(e)
  process.exit(1)
} else {
  console.log('ALL CHECKS PASSED: E02 交付包通过全部离线自检！')
}
