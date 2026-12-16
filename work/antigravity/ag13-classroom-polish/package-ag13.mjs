// AG13 独立安全打包与双解压验证脚本（零覆盖历史 20261214/20261215 课包与 Codex 20261216 讲稿/图册）
import assert from 'node:assert/strict'
import {
  copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync,
  readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync
} from 'node:fs'
import { execFileSync, spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { inventory, sha, unpacked, command } from '../ag06/tests/package-check.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const repo = path.resolve(here, '../../..')
const pub = path.join(repo, 'public', 'e24')
const dist = path.join(repo, '交付')
const ag06Dir = path.join(repo, 'work', 'antigravity', 'ag06')
const docsDir = path.join(here, 'docs')
const runtimeSrc = path.join(dist, '01-本机试讲', 'runtime')

const args = process.argv.slice(2)
assert(args.length === 0 || (args.length === 1 && args[0] === '--verify-only'), '仅支持无参数或 --verify-only')
const verifyOnly = args[0] === '--verify-only'

// AG13 独立命名交付目标（绝不触碰历史 20261214/20261215 与 Codex 20261216 原稿）
const teacherZip = path.join(dist, '第24课-陆工休假的一天-AG13沉浸升级版-教师离线课包-20261216.zip')
const studentZip = path.join(dist, '第24课-备份恢复与安全管理-AG13版-学生SQL实验包-20261216.zip')
const teacherDocsDist = path.join(dist, 'AG13-第24课-教师资料-20261216')

// 历史受保护交付文件（严禁覆盖，前后核对 SHA256 不变）
const protectedDistFiles = [
  '第24课-备份恢复与安全管理-离线课包-20261214.zip',
  '第24课-陆工休假的一天-教师离线课包-20261215.zip',
  '第24课-备份恢复与安全管理-学生SQL实验包-20261215.zip',
  '第24课-教师讲稿-20261216.pdf',
  '第24课-分步投影图册-20261216.pdf',
  '第24课-逐步截图讲稿-20261216.html'
]

function snapshotProtected() {
  const snap = {}
  for (const name of protectedDistFiles) {
    const p = path.join(dist, name)
    if (existsSync(p)) {
      snap[name] = { size: statSync(p).size, mtimeMs: statSync(p).mtimeMs, sha256: sha(p) }
    }
  }
  return snap
}

// 断言输出目标绝不与历史受保护文件重名
for (const out of [teacherZip, studentZip]) {
  assert(!protectedDistFiles.includes(path.basename(out)), '严禁覆盖历史交付文件：' + path.basename(out))
}

const protectedBefore = snapshotProtected()
command(path.join(pub, '启动第24课.cmd'))

const stageParent = path.join(here, 'tmp')
mkdirSync(stageParent, { recursive: true })
assert.equal(realpathSync(stageParent), path.join(realpathSync(here), 'tmp'))
const stage = mkdtempSync(path.join(stageParent, 'pack-ag13-'))
const teacher = path.join(stage, 'teacher')
const student = path.join(stage, 'student')
const manual = '第24课_SQLServer备份与还原_学生操作手册.pdf'

const AG13_NEW_FILES = [
  'events.js',
  'story-ag13.js',
  'ssms-layout.js',
  'ssms-polish.css',
  'perm-stepper.js',
  'sfx-ag13.js',
  'office-mood.js'
]

const copy = (src, dest) => {
  const stat = lstatSync(src)
  assert(stat.isFile() && !stat.isSymbolicLink() && stat.nlink === 1, '仅接收普通源文件：' + src)
  mkdirSync(path.dirname(dest), { recursive: true })
  copyFileSync(src, dest)
  assert.equal(sha(src), sha(dest), '复制校验失败：' + dest)
}

function checkPdfPages(file) {
  try {
    const result = execFileSync('pdfinfo', [file], { encoding: 'utf8', windowsHide: true })
    assert.equal(Number(/Pages:\s*(\d+)/.exec(result)?.[1]), 14, '学生 PDF 页数异常')
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
    assert(statSync(file).size > 100000, '学生 PDF 体积异常')
  }
}

function scanSensitive(dir, label) {
  const secretPatterns = [
    /\bsk-[A-Za-z0-9_-]{20,}/,
    /\bsk-ws-[A-Za-z0-9_-]{16,}/,
    /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
    /[A-Za-z]:\\Users\\[^\\\r\n"']+\\AppData/i
  ]
  const textExts = new Set(['.js', '.mjs', '.css', '.html', '.txt', '.sql', '.md', '.json', '.cmd', '.ps1'])
  const walk = cur => {
    for (const ent of readdirSync(cur, { withFileTypes: true })) {
      const full = path.join(cur, ent.name)
      if (ent.isDirectory()) { walk(full); continue }
      if (!textExts.has(path.extname(ent.name).toLowerCase())) continue
      const content = readFileSync(full, 'utf8')
      for (const rx of secretPatterns) {
        assert(!rx.test(content), `${label} 疑似敏感信息泄露 (${rx})：${path.relative(dir, full)}`)
      }
    }
  }
  walk(dir)
}

function assemble() {
  const lab = path.join(pub, 'lab')
  for (let i = 0; i <= 8; i++) {
    const names = readdirSync(lab).filter(name => name.startsWith('0' + i + '-') && name.endsWith('.sql'))
    assert.equal(names.length, 1, '请检查 SQL 序号 0' + i)
    const [file] = names
    if (i !== 8) copy(path.join(lab, file), path.join(student, 'SQL', file))
    copy(path.join(lab, file), path.join(teacher, 'lab', file))
  }
  copy(path.join(ag06Dir, '学生操作手册', manual), path.join(student, manual))
  copy(path.join(pub, '实验记录.html'), path.join(student, '学生实验记录.html'))

  const baseRoots = `机房检查与应急方案.html 课前试音.html 启动第24课.cmd 实验记录.html 先读我.txt 走课单.html
    agents.mjs app.js applications.js apps.css art.js audition.js bridge.mjs cinema.css cinema.js core.js course.js desktop-icons.js
    desktop.css desktop.js dialogs.js engine.mjs evidence.js explorer.css explorer.js file-service.mjs handbook.js
    index.html lab-bundle.js office.css office.js platform.js server.mjs simulation.js sql-exec.ps1 sql-lab.js
    ssms.css story.js studio.css studio.js style.css ui.js voice-index.js voices.js`.split(/\s+/).filter(Boolean)
  const roots = [...baseRoots, ...AG13_NEW_FILES]
  for (const name of roots) copy(path.join(pub, name), path.join(teacher, name))

  const patterns = {
    assets: /^(?:(?:avatar|portrait)-(?:chen|lu|su|tang|xu|zhou)\.jpg|seat-(?:chen|su|tang|xu)(?:-slack)?\.png|glass-door\.jpg|handoff\.jpg|office\.jpg|spark\.svg|xiangjiang\.png)$/,
    voice: /^(?:chen|kefu|lu|su|tang|xu|zhou)(?:Start|Proof|Incident|Diff|Access|End|Pass|Pending|Cup|Call)\.wav$/
  }
  for (const [sub, allowed] of Object.entries(patterns)) {
    const files = readdirSync(path.join(pub, sub)).filter(n => allowed.test(n))
    assert.equal(files.length, sub === 'voice' ? 23 : 25, sub + ' 数量异常')
    for (const file of files) copy(path.join(pub, sub, file), path.join(teacher, sub, file))
  }

  const scenes = ['assets/epilogue.png']
  for (const [folder, pattern, count] of [
    ['opening', /^(?:host\.js|assets\/(?:(?:run|meet)\/)?[\w-]+\.(?:png|jpg|svg))$/, 135],
    ['living', /^(?:host\.js|assets\/[\w-]+\.(?:jpg|png))$/, 109],
    ['shoulder', /^(?:host\.js|(?:chen|tang)-(?:ots-plate|pov-plate|pov-hand|shoulder-fg)\.png)$/, 9]
  ]) {
    const files = Object.keys(inventory(path.join(pub, folder)))
    assert(files.length === count && files.every(f => pattern.test(f)), folder + ' 资源清单变化，请核对')
    scenes.push(...files.map(f => folder + '/' + f))
  }
  for (const name of scenes) copy(path.join(pub, name), path.join(teacher, name))
  for (const name of ['node.exe', 'LICENSE']) copy(path.join(runtimeSrc, name), path.join(teacher, 'runtime', name))

  const files = [inventory(student), inventory(teacher)]
  // 学生包物理红线断言：严格 10 项，零 08/99，零教师端脚本
  assert.equal(Object.keys(files[0]).length, 10, '学生包文件数必须严格为 10')
  assert(Object.keys(files[0]).every(n => n === manual || n === '学生实验记录.html' || /^SQL\/0[0-7]-.+\.sql$/.test(n)), '学生包发现未授权文件')
  assert(!Object.keys(files[0]).some(n => /(?:08-|99-|教师|答案|story-ag13|perm-stepper)/i.test(n)), '学生包严禁包含 08/99 或教师内容')

  // 教师包完整性断言：含全部 7 个 AG13 新增文件且无 99
  assert.equal(Object.keys(files[1]).length, roots.length + 9 + 25 + 23 + 2 + scenes.length)
  for (const f of AG13_NEW_FILES) assert(Object.hasOwn(files[1], f), '教师包缺少 AG13 文件：' + f)
  assert(!Object.keys(files[1]).some(n => n.startsWith('lab/99')), '教师课包严禁包含 99 清理脚本')
  return files
}

const powershell = (cmd, src, dest) => execFileSync(
  'powershell.exe',
  ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', "$ErrorActionPreference='Stop'; " + cmd],
  { env: { ...process.env, XH_SOURCE: src, XH_OUTPUT: dest }, stdio: 'inherit', windowsHide: true }
)
const archive = (src, z) => powershell('Compress-Archive -Path (Join-Path $env:XH_SOURCE "*") -DestinationPath $env:XH_OUTPUT -CompressionLevel Optimal', src, z)
const expand = (z, dst) => powershell('Add-Type -AssemblyName System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::ExtractToDirectory($env:XH_SOURCE,$env:XH_OUTPUT)', z, dst)

async function smoke(tDir, sDir) {
  const node = path.join(tDir, 'runtime', 'node.exe')
  const runtime = execFileSync(node, ['-v'], { encoding: 'utf8', windowsHide: true }).trim()
  const server = spawn(node, [path.join(tDir, 'server.mjs'), '0', '--qa'], { cwd: tDir, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true })
  const stopped = new Promise(resolve => server.once('exit', resolve))
  try {
    const url = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('AG13 解压包服务启动超时')), 18000)
      let text = ''
      server.stdout.on('data', chunk => {
        text += chunk.toString('utf8')
        const address = text.match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0]
        if (address) { clearTimeout(timer); resolve(address) }
      })
      server.once('error', e => { clearTimeout(timer); reject(e) })
      server.once('exit', () => { clearTimeout(timer); reject(Error('AG13 解压包服务已退出')) })
    })
    const version = await fetch(url + 'api/version').then(r => r.json())
    assert.match(version.edition, /^e24-4-[\da-f]+QA$/)
    for (const resource of ['', ...AG13_NEW_FILES, '走课单.html', '机房检查与应急方案.html', '实验记录.html', '课前试音.html', 'voice/luCall.wav', 'assets/xiangjiang.png']) {
      const resp = await fetch(url + encodeURI(resource))
      assert.equal(resp.status, 200, 'HTTP 资源缺失：' + resource)
      assert((await resp.arrayBuffer()).byteLength > 0, 'HTTP 资源为空：' + resource)
    }
    const data = await fetch(url + 'api/connect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-E24': '3', Origin: url.slice(0, -1) },
      body: JSON.stringify({ sid: crypto.randomUUID() })
    }).then(r => r.json())
    assert(data.meta?.version && data.meta.root.startsWith('XH24_T') && data.meta.context.mode === 'local', '解压包实连只读探测失败')
    await unpacked(tDir, sDir, url)
    return { runtime, sql: data.meta.version, edition: version.edition }
  } finally {
    server.kill()
    await stopped
  }
}

try {
  const published = [studentZip, teacherZip]
  const inventories = assemble()
  const staged = published.map(z => path.join(stage, path.basename(z)))
  const extracted = ['student', 'teacher'].map(d => path.join(stage, 'verify-' + d))

  for (const [i, z] of staged.entries()) {
    archive([student, teacher][i], z)
    expand(z, extracted[i])
    assert.deepEqual(inventory(extracted[i]), inventories[i], '解压清单与装包清单不一致')
    writeFileSync(z + '.sha256.txt', sha(z) + '  ' + path.basename(z) + '\r\n', 'utf8')
  }

  scanSensitive(extracted[0], 'AG13学生包')
  scanSensitive(extracted[1], 'AG13教师包')
  checkPdfPages(path.join(extracted[0], manual))
  command(path.join(extracted[1], '启动第24课.cmd'))
  const verified = await smoke(extracted[1], extracted[0])

  const ag13Docs = existsSync(docsDir)
    ? readdirSync(docsDir).filter(f => /^AG13-.+\.md$/.test(f)).sort()
    : []
  assert(ag13Docs.length >= 3, '缺少 AG13 修订版教师资料（预期至少 3 份 AG13-*.md）')

  if (!verifyOnly) {
    for (const [i, z] of published.entries()) {
      copy(staged[i], z)
      copy(staged[i] + '.sha256.txt', z + '.sha256.txt')
      assert.equal(readFileSync(z + '.sha256.txt', 'utf8'), sha(z) + '  ' + path.basename(z) + '\r\n')
    }
    mkdirSync(teacherDocsDist, { recursive: true })
    for (const doc of ag13Docs) {
      copy(path.join(docsDir, doc), path.join(teacherDocsDist, doc))
    }
  }

  // 复核所有历史交付件 100% 未被改动
  const protectedAfter = snapshotProtected()
  assert.deepEqual(protectedAfter, protectedBefore, '历史交付件摘要发生变化！')

  const report = {
    at: new Date().toISOString(),
    verifyOnly,
    ...verified,
    ag13NewFiles: AG13_NEW_FILES,
    ag13Docs,
    protectedDistVerified: Object.keys(protectedBefore),
    packages: (verifyOnly ? staged : published).map((z, i) => ({
      name: path.basename(z),
      size: statSync(z).size,
      sha256: sha(z),
      fileCount: Object.keys(inventories[i]).length
    }))
  }
  const reportPath = path.join(here, 'qa', 'package-report.json')
  mkdirSync(path.dirname(reportPath), { recursive: true })
  if (!verifyOnly) writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n', 'utf8')

  console.log(verifyOnly ? 'AG13 双包预检通过（未写入交付目录）' : 'AG13 双包正式打包与解压启动验证通过', verified)
  for (const pkg of report.packages) console.log(pkg.name, pkg.fileCount, '项', pkg.size, '字节', pkg.sha256)
  console.log('AG13 教师资料：', ag13Docs.join(', '))
  console.log('历史交付件零改动核验通过：', Object.keys(protectedBefore).length, '项')
} finally {
  const target = realpathSync(stage)
  assert(path.dirname(target) === realpathSync(stageParent) && /^pack-ag13-[a-zA-Z0-9]{6}$/.test(path.basename(target)))
  rmSync(target, { recursive: true, force: true, maxRetries: 3 })
}
