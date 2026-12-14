import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, expect } from '@playwright/test'
import { cases } from '../src/lesson/course.ts'
import { taskText, evidenceText, personalPage } from '../src/lesson/personal.ts'

const root = resolve(import.meta.dirname, '..')
const local = join(root, '.local')
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const folder = '星火数科-课堂试讲'
const zip = join(process.argv.includes('--test') ? local : join(root, '交付'), `${folder}-${version}-Windows-x64.zip`)
mkdirSync(local, { recursive: true })
const temp = mkdtempSync(join(local, '离线 试讲-'))
const cwd = join(temp, folder)
const runtime = join(cwd, 'runtime', 'node.exe')
const env = { ...process.env, CLASSROOM_NO_OPEN: '1', CLASSROOM_PORT: '0', NODE_OPTIONS: '' }
delete env.CLASSROOM_DB
delete env.NODE_PATH
delete env.DEEPSEEK_API_KEY
// Do not let the package fall back to the workstation's Node install.
for (const key of Object.keys(env)) if (key.toLowerCase() === 'path') env[key] = join(process.env.SystemRoot, 'System32')
let child
let browser
async function start() {
  child = spawn(runtime, ['--disable-warning=ExperimentalWarning', '--permission',
    '--allow-fs-read=' + cwd, '--allow-fs-write=' + cwd, 'server/index.ts'], {
    cwd, env, windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'],
  })
  return new Promise((ok, fail) => {
    const timer = setTimeout(() => fail(new Error('解压后的服务未启动')), 15_000)
    child.stdout.on('data', chunk => {
      const url = /http:\/\/127\.0\.0\.1:\d+/.exec(String(chunk))?.[0]
      if (url) { clearTimeout(timer); ok(url) }
    })
    child.once('error', e => { clearTimeout(timer); fail(e) })
    child.once('exit', code => { clearTimeout(timer); fail(new Error('课包退出 ' + code)) })
  })
}
async function stop() {
  if (!child || child.exitCode !== null || child.signalCode !== null) return
  const exit = once(child, 'exit')
  child.kill()
  await exit
}
try {
  execFileSync('python', ['-X', 'utf8', '-m', 'zipfile', '-e', zip, temp], { windowsHide: true })
  const handout = join(dirname(zip), `星火数科-E10-个人实验-${version}.zip`)
  execFileSync('python', ['-X', 'utf8', '-m', 'zipfile', '-e', handout, temp], { windowsHide: true })
  const personal = join(temp, '个人实验')
  const offline = '第10次课-个人记录.html'
  const check = '第10次课-练习库核对.sql'
  const files = [['第10次课-个人任务单.txt', taskText()], ['第10次课-空白记录表.txt', evidenceText()],
    [offline, personalPage()], [check, readFileSync(join(root, 'docs', '课堂样板', check), 'utf8')]]
  assert.deepEqual(readdirSync(personal).sort(), files.map(([name]) => name).sort())
  for (const [name, text] of files) {
    assert.deepEqual(readFileSync(join(personal,name)), readFileSync(join(cwd,'个人实验',name)))
    assert.equal(readFileSync(join(personal, name), 'utf8').replace(/^\ufeff/, '').replace(/\r\n/g, '\n'), text.replace(/\r\n/g, '\n'))
  }
  const url = await start()
  assert.equal((await (await fetch(url + '/api/ready')).json()).application, version)
  const launcher = spawn(process.env.ComSpec, ['/d', '/c', '启动课堂.cmd'], {
    cwd, env: { ...env, CLASSROOM_PORT: new URL(url).port }, windowsHide: true,
    timeout: 15_000, stdio: ['ignore', 'pipe', 'inherit'],
  })
  let message = ''
  launcher.stdout.on('data', chunk => { message += String(chunk) })
  const [code] = await once(launcher, 'exit')
  assert.equal(code, 0, message)
  assert.ok(message.includes('本目录的课堂已经启动'), message)
  browser = await chromium.launch({ channel: process.env.CLASSROOM_BROWSER ?? 'msedge', headless: true,
    args: ['--disable-background-networking'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'zh-CN' })
  page.setDefaultTimeout(8_000)
  const bad = []
  page.on('pageerror', e => bad.push(e.message))
  await page.route('**/*', route => {
    const target = new URL(route.request().url())
    if (target.origin === url || ['file:', 'blob:', 'data:'].includes(target.protocol)) return route.continue()
    bad.push(target.origin)
    return route.abort()
  })
  const click = name => page.getByRole('button', { name, exact: true }).click()
  const openLesson = async label => {
    await page.getByTestId('lessons').click()
    await page.locator('dialog .entry').filter({ hasText: label }).click()
  }
  const saved = () => expect(page.locator('.history-btn')).toHaveAttribute('title', /已保存/)
  await page.goto(url)
  // 新班先报到，再通过课次菜单到 E09。办公室现在用分层底图。
  await expect(page.locator('.topbar')).toContainText('第 01 次课')
  await openLesson('第 02 次课')
  await expect(page.getByTestId('e02-lesson')).toHaveAttribute('data-step', '0')
  await page.getByTestId('e02-step-next').click()
  await expect(page.getByTestId('e02-step-summary')).toContainText('09:18')
  await saved()
  await openLesson('第 09 次课')
  const room = page.getByTestId('live-office')
  await expect(room).toHaveAttribute('data-ready', 'true')
  await expect.poll(() => room.locator('img.bg').evaluate(img => img.naturalWidth)).toBeGreaterThan(0)
  await saved()
  await page.getByText('直达 SQL 工位').click()
  await expect(page.getByRole('textbox', { name: '课堂 SQL 编辑器' })).toBeFocused()
  for (const item of cases) {
    await page.getByTestId(item.id).click()
    await page.getByText('两组一起运行').click()
    await page.getByText('已口头预测，运行').click()
    await expect(page.locator('.matched')).toBeVisible()
  }
  await page.getByText('向许岚汇报').click()
  await page.getByText('教师确认并存档').click()
  await expect(page.locator('.receipt h2')).toHaveText('仅限演示')
  await click('第 10 次课 · 个人任务')
  await click('机房材料')
  await expect(page.getByText('下载环境核对脚本')).toBeVisible()
  await click('第 9 次课 · 办公室')
  await click('01 入职')
  await page.getByTestId('skip-to-paper').click()
  await page.getByTestId('open-attachment').click()
  await page.getByTestId('evidence-coop-qty').click()
  await page.locator('#e01-q1').fill('离线课包核对问题')
  await page.getByTestId('confirm-handoff-btn').click()
  await expect(page.getByTestId('latest-receipt-card')).toContainText('#1')
  await openLesson('第 09 次课 · 研发一组')
  await click('12 改价')
  await click('三款都改')
  await click('运行并回查')
  await expect(page.locator('.price-read b')).toHaveText(['3', '1、1、1'])
  await click('复位实验')
  await click('确认复位')
  await expect(page.locator('.prices-list b')).toHaveText(['¥ 2', '¥ 3', '¥ 4'])
  await click('第 9 次课 · 办公室')
  await click('17 三社月报')
  await click('会出现 C 社')
  await click('运行月报')
  await expect(page.locator('.report-math b')).toHaveText(['300', '150'])
  await saved()

  // 从同一份解压后的服务打开学期设计与两课，验证异步分块、漫剧、转场及邮件素材。
  await page.goto(url + '/?semester=1')
  await expect(page.getByRole('navigation', { name: '学期课次' }).getByRole('button')).toHaveCount(24)
  await expect(page.locator('.cast-row a')).toHaveAttribute('href', '/?demo=1')
  await expect(page.locator('.term-paper article')).toHaveCount(24)
  for (const lesson of [1, 10]) {
    await page.goto(url + '/?demo=' + lesson)
    await expect(page.locator('.cover')).toBeVisible()
    await page.keyboard.press('ArrowRight')
    await expect(page.locator('.objectives')).toContainText('本课学习目标')
    await page.keyboard.press('ArrowRight')
    if (lesson === 1) {
      const film = page.getByTestId('arrival-film')
      await expect(film).toHaveAttribute('src', '/media/e01-act1.mp4')
      await expect.poll(() => film.evaluate(v => v.currentTime)).toBeGreaterThan(.08)
      await page.keyboard.press('Escape')
      await click('去工位')
    }
    await page.getByTestId('computer').click()
    await page.locator('.mail-toast').click()
    await expect(page.locator('.attachment')).toBeVisible()
  }
  await page.goto(pathToFileURL(join(personal, offline)).href)
  await page.locator('#firstVersion').fill('合成试验版')
  const [file] = await Promise.all([page.waitForEvent('download'), click('导出记录')])
  assert.match(readFileSync(await file.path(), 'utf8'), /合成试验版/)
  assert.deepEqual(bad, [])
  await browser.close()
  await stop()
  const restored = await start()
  const data = await (await fetch(restored + '/api/classes/A')).json()
  assert.equal(data.receipts.length, 1)
  assert.equal(data.receipts[0].runs.length, 10)
  assert.equal(data.e01Receipts.length, 1)
  assert.deepEqual(data.workspace.e01.circledEvidenceIds, ['coop-qty'])
  assert.equal(data.workspace.e01.questions[0], '离线课包核对问题')
  assert.equal(data.workspace.scene, 'monthly')
  assert.deepEqual(data.workspace.workshop.price.currentPrices, [2, 3, 4])
  assert.deepEqual(data.workspace.workshop.price.preserved.result.after, [1, 1, 1])
  assert.deepEqual(data.workspace.workshop.monthly.run.result.rows, [['A','100'],['B','200']])
  assert.equal(data.records.length, 0)
  const other = await (await fetch(restored + '/api/classes/B')).json()
  assert.equal(other.receipts.length, 0)
  assert.equal(other.e01Receipts.length, 0)
  assert.deepEqual(other.workspace.e01.circledEvidenceIds, [])
  assert.equal(other.workspace.workshop.price.preserved, null)
  assert.equal(other.workspace.workshop.monthly.run, null)
  console.log('课包中文路径、随包 Node、重复启动、E01 首课、E02 时间线、E09 归档、E10 离线导出、E12 复位、E17 实算、24 次课设计、两课实习入口、重启及班级隔离均通过。')
} finally {
  await browser?.close()
  await stop()
  if (dirname(temp) === local && basename(temp).startsWith('离线 试讲-')) {
    rmSync(temp, { recursive: true, force: true, maxRetries: 4, retryDelay: 200 })
  }
}
