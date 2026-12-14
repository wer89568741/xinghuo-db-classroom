// Stage from an allowlist. No checkout history, classroom saves or build tools are shipped.
import {
  copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync,
  renameSync, rmSync, statSync, writeFileSync,
} from 'node:fs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { basename, dirname, join, resolve } from 'node:path'
import { taskText, evidenceText, personalPage } from '../src/lesson/personal.ts'
import { PACKAGE_VERSION } from '../src/lesson/workshop.ts'

if (process.platform !== 'win32' || process.arch !== 'x64') throw new Error('请在 Windows x64 教师机上生成本课包。')
const root = resolve(import.meta.dirname, '..')
const local = join(root, '.local')
const output = process.argv.includes('--test') ? local : join(root, '交付')
mkdirSync(local, { recursive: true })
mkdirSync(output, { recursive: true })
const { name, version, packages } = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8'))
if (version !== PACKAGE_VERSION || version !== JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version)
  throw new Error('应用版本、锁文件和课堂版本不一致。')
const folder = '星火数科-课堂试讲'
const title = `${folder}-${version}-Windows-x64`
const dest = join(output, title + '.zip')
const licensePath = join(local, 'node-' + process.version + '-LICENSE')

async function runtimeLicense() {
  const sibling = join(dirname(process.execPath), 'LICENSE')
  if (existsSync(licensePath)) return readFileSync(licensePath, 'utf8')
  if (existsSync(sibling)) return readFileSync(sibling, 'utf8')
  // Only the copyright notice matching the locally installed executable is fetched.
  const url = `https://raw.githubusercontent.com/nodejs/node/${process.version}/LICENSE`
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) })
  if (!res.ok) throw new Error('需要本机 Node 版本附带的许可证。请放入 ' + licensePath)
  const text = await res.text()
  if (!text.startsWith('Node.js is licensed') || text.length < 1000) throw new Error('Node.js 许可证不完整。')
  writeFileSync(licensePath, text, 'utf8')
  return text
}

function dependencyPath(owner, dep) {
  let prefix = owner
  while (prefix) {
    const key = prefix + '/node_modules/' + dep
    if (packages[key]) return key
    const i = prefix.lastIndexOf('/node_modules/')
    prefix = i === -1 ? '' : prefix.slice(0, i)
  }
  return 'node_modules/' + dep
}
const needed = new Set()
function collect(key) {
  if (needed.has(key)) return
  const pkg = packages[key]
  if (!pkg || !existsSync(join(root, key, 'package.json'))) throw new Error('缺少本地运行依赖 ' + key)
  needed.add(key)
  for (const dep of Object.keys(pkg.dependencies ?? {})) collect(dependencyPath(key, dep))
  for (const dep of Object.keys(pkg.optionalDependencies ?? {})) {
    const target = dependencyPath(key, dep)
    if (existsSync(join(root, target, 'package.json'))) collect(target)
  }
}
for (const dep of ['fastify', '@fastify/static', 'zod']) collect('node_modules/' + dep)

const license = await runtimeLicense()
if (!license.startsWith('Node.js is licensed')) throw new Error('请提供与本机 Node.js 对应的许可证。')
const tmp = mkdtempSync(join(local, 'classroom-pack-'))
const dir = join(tmp, folder)
function copy(source, target = source) {
  const to = join(dir, target)
  mkdirSync(dirname(to), { recursive: true })
  copyFileSync(resolve(root, source), to)
}
const skip = new Set(['node_modules', 'test', 'tests', '__tests__', '.github', 'docs', 'benchmarks', 'examples', 'coverage'])
function copyTree(key) {
  for (const entry of readdirSync(join(root, key), { withFileTypes: true })) {
    const item = join(key, entry.name)
    if (entry.isFile() && !/\.(?:map|d\.[cm]?ts)$/.test(entry.name)) copy(item)
    if (entry.isDirectory() && !skip.has(entry.name)) copyTree(item)
  }
}
function textFile(to, body) {
  const file = join(dir, to)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, '\ufeff' + body.replace(/\r?\n/g, '\r\n'))
}
try {
  for (const file of ['server/app.ts', 'server/index.ts', 'server/storage.ts', 'server/demo-ai.ts',
    'src/lesson/state.ts', 'src/lesson/course.ts', 'src/lesson/e01.ts', 'src/lesson/e02.ts', 'src/lesson/workshop.ts']) copy(file)
  copy(process.execPath, 'runtime/node.exe')
  writeFileSync(join(dir, 'runtime/LICENSE'), license)
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name, version, type: 'module', private: true }, null, 2))
  const batch = readFileSync(join(root, '启动课堂.cmd'), 'utf8').replace(/\r?\n/g, '\r\n')
  writeFileSync(join(dir, '启动课堂.cmd'), batch)
  copyTree('dist')
  for (const key of needed) copyTree(key)
  const frontend = ['vue', '@vue/runtime-dom', '@vue/runtime-core', '@vue/shared', '@vue/reactivity',
    'pinia', '@vue/devtools-api', '@lucide/vue', 'monaco-editor', 'sql.js', 'zod']
  for (const dep of frontend) {
    const base = 'node_modules/' + dep
    const notices = readdirSync(join(root, base)).filter(x => /^(licen[cs]e|thirdpartynotices|notice)\b/i.test(x))
    for (const file of notices) copy(join(base, file), join('notices', dep, file))
  }
  const versions = [...new Set([...needed, ...frontend.map(n => 'node_modules/' + n)])].sort()
    .map(k => k.replace(/^node_modules\//, '') + ' ' + packages[k].version)
  textFile('notices/versions.txt', ['Node.js ' + process.version, ...versions].join('\n'))
  for (const doc of ['先读我', '第01次课-投屏题面', '第01次课-教师走查', '第09次课-投屏题面', '第09次课-教师走查', '第二阶段-教师走查', '第12次课-投屏题面', '第17次课-投屏题面']) {
    textFile(doc + '.txt', readFileSync(join(root, 'docs', '课堂样板', doc + '.txt'), 'utf8'))
  }
  textFile('个人实验/第10次课-个人任务单.txt', taskText())
  textFile('个人实验/第10次课-空白记录表.txt', evidenceText())
  textFile('个人实验/第10次课-个人记录.html', personalPage())
  const check = '第10次课-练习库核对.sql'
  textFile('个人实验/' + check, readFileSync(join(root, 'docs', '课堂样板', check), 'utf8'))
  const zip = join(tmp, title + '.zip')
  const handout = join(tmp, `星火数科-E10-个人实验-${version}.zip`)
  // Keep UTF-8 flags on the Chinese paths, including on Windows systems set to another code page.
  execFileSync('python', ['-X', 'utf8', '-m', 'zipfile', '-c', zip, dir], { windowsHide: true })
  execFileSync('python', ['-X', 'utf8', '-c', `
import sys, zipfile
with zipfile.ZipFile(sys.argv[1]) as archive:
    names = set(archive.namelist())
    prefix = sys.argv[2] + '/'
    for file in ('启动课堂.cmd', '先读我.txt', 'dist/index.html', 'server/index.ts', 'server/demo-ai.ts', 'runtime/node.exe',
                 'runtime/LICENSE', 'node_modules/fastify/package.json', 'src/lesson/e01.ts', 'src/lesson/e02.ts', 'src/lesson/workshop.ts',
                 '第01次课-投屏题面.txt', '第01次课-教师走查.txt',
                 '个人实验/第10次课-个人任务单.txt', '个人实验/第10次课-空白记录表.txt',
                 '个人实验/第10次课-个人记录.html', '个人实验/第10次课-练习库核对.sql',
                 '第12次课-投屏题面.txt', '第17次课-投屏题面.txt', '第二阶段-教师走查.txt'):
        if prefix + file not in names:
            raise ValueError('缺少课包文件 ' + file)
    if any('/.local/' in n or n.endswith(('.sqlite','.db','.log','.env')) or not n.startswith(prefix) for n in names):
        raise ValueError('课包内容超出预期')
    if not any(n.endswith('.wasm') and '/dist/assets/' in n for n in names) or archive.testzip():
        raise ValueError('课包损坏或缺少数据库引擎')
    with zipfile.ZipFile(sys.argv[3], 'w', zipfile.ZIP_DEFLATED) as student:
        for name in ('个人任务单.txt','空白记录表.txt','个人记录.html','练习库核对.sql'):
            path = '个人实验/第10次课-' + name
            student.writestr(path, archive.read(prefix + path))
`, zip, folder, handout], { windowsHide: true })
  renameSync(zip, dest)
  const handoutDest = join(output, basename(handout))
  renameSync(handout, handoutDest)
  const digest = createHash('sha256').update(readFileSync(dest)).digest('hex')
  console.log(`${dest}\n${(statSync(dest).size / 1024 / 1024).toFixed(1)} MiB · ${needed.size} 个服务端依赖\nSHA-256 ${digest}`)
  console.log(handoutDest + '\nSHA-256 ' + createHash('sha256').update(readFileSync(handoutDest)).digest('hex'))
} finally {
  if (dirname(tmp) === local && basename(tmp).startsWith('classroom-pack-')) {
    rmSync(tmp, { recursive: true, force: true })
  }
}
