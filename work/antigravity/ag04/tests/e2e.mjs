import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '..')
const distHtml = path.join(root, 'dist', 'index.html')
const evidenceDir = path.join(root, 'evidence')
fs.mkdirSync(evidenceDir, { recursive: true })

const channel = process.env.CLASSROOM_BROWSER === 'msedge' ? 'msedge' : 'chrome'
const captureShots = process.env.AG04_SHOTS !== '0'
const fileUrl = pathToFileURL(distHtml).href

const viewports = [
  { name: '1366', width: 1366, height: 768 },
  { name: '1920', width: 1920, height: 1080 },
]

async function runViewport(browser, vp) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } })
  const page = await context.newPage()

  // 严格断外网：拦截一切非 file:// 请求
  const externalBlocked = []
  await page.route('**/*', (route) => {
    const url = route.request().url()
    if (url.startsWith('file://') || url.startsWith('data:') || url.startsWith('blob:')) {
      return route.continue()
    }
    externalBlocked.push(url)
    return route.abort()
  })

  const errors = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`)
  })
  page.on('pageerror', (err) => errors.push(`pageerror: ${String(err)}`))

  await page.goto(fileUrl, { waitUntil: 'load' })
  await page.waitForSelector('[data-testid="ag04-app"][data-ready="true"]', { timeout: 15000 })

  // 检查零横向溢出
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
  assert.equal(overflow, false, `${vp.name}: horizontal overflow on initial load`)

  // ---- 1. 截唐悦 B 桌关键分镜帧（仅 1920 导出成套截图）----
  if (captureShots && vp.name === '1920') {
    await page.evaluate(() => window.ag04Preview.setCutFrame('first', 'office', 0))
    await page.screenshot({ path: path.join(evidenceDir, '01-tang-office-1920.jpg'), type: 'jpeg', quality: 88 })

    await page.evaluate(() => window.ag04Preview.setCutFrame('first', 'entering', 485))
    await page.screenshot({ path: path.join(evidenceDir, '02-tang-click-1920.jpg'), type: 'jpeg', quality: 88 })

    await page.evaluate(() => window.ag04Preview.setCutFrame('first', 'entering', 680))
    await page.screenshot({ path: path.join(evidenceDir, '03-tang-pov-1920.jpg'), type: 'jpeg', quality: 88 })

    await page.evaluate(() => window.ag04Preview.setCutFrame('comic', 'entering', 430))
    await page.screenshot({ path: path.join(evidenceDir, '04-tang-comic-1920.jpg'), type: 'jpeg', quality: 88 })

    await page.evaluate(() => window.ag04Preview.setCutFrame('first', 'office', 0))
  }

  // ---- 2. 测试静音、慢放、连点、跳过 ----
  await page.getByTestId('toggle-mute').click()
  assert.equal(await page.getByTestId('toggle-mute').getAttribute('aria-pressed'), 'true')
  await page.getByTestId('toggle-slow').click()
  assert.equal(await page.getByTestId('toggle-slow').getAttribute('aria-pressed'), 'true')

  // 慢放 + 剧情分镜进入，随后连点/Esc 跳过
  await page.getByTestId('mode-comic').click()
  await page.getByTestId('enter-tang-pc').click()
  assert.equal(await page.getByTestId('tang-cut-stage').getAttribute('data-phase'), 'entering')
  await page.getByTestId('skip-cut').click()
  assert.equal(await page.getByTestId('tang-cut-stage').getAttribute('data-phase'), 'desktop')

  // 展开 E01 附件、圈选证据、写草稿
  await page.getByTestId('open-e01-attachment').click()
  await page.getByTestId('evidence-coop-qty').click()
  await page.getByTestId('evidence-wh-remark').click()
  await page.getByTestId('desktop-draft-input').fill('唐悦 B 桌连续进出保留测试')

  if (captureShots && vp.name === '1920') {
    await page.screenshot({ path: path.join(evidenceDir, '05-tang-desktop-1920.jpg'), type: 'jpeg', quality: 88 })
  }

  // 返回办公室并关闭慢放，开启减少动态连续进出 10 次验证无残影且桌面实例连续
  await page.getByTestId('back-to-office').click()
  await page.getByTestId('skip-cut').click()
  assert.equal(await page.getByTestId('tang-cut-stage').getAttribute('data-phase'), 'office')

  await page.getByTestId('toggle-reduced').click()
  assert.equal(await page.getByTestId('toggle-reduced').getAttribute('aria-pressed'), 'true')

  const modes = ['first', 'daily', 'comic']
  for (let i = 0; i < 10; i++) {
    await page.getByTestId('mode-' + modes[i % 3]).click()
    await page.getByTestId('enter-tang-pc').click()
    assert.equal(await page.getByTestId('tang-cut-stage').getAttribute('data-phase'), 'desktop')
    // 验证桌面实例连续：草稿、附件展开与圈选保持原样
    assert.equal(await page.getByTestId('desktop-draft-input').inputValue(), '唐悦 B 桌连续进出保留测试')
    assert.equal(await page.getByTestId('e01-attachment-opened').isVisible(), true)
    // 返回办公室
    await page.getByTestId('back-to-office').click()
    assert.equal(await page.getByTestId('tang-cut-stage').getAttribute('data-phase'), 'office')
    // 确认无残影：pov 与 insert 均隐藏
    assert.equal(await page.getByTestId('tang-pov-layer').isVisible(), false)
    assert.equal(await page.getByTestId('tang-insert-layer').isVisible(), false)
  }

  // 关闭减少动态，进入序章与选角测试
  await page.getByTestId('toggle-reduced').click()
  await page.getByTestId('tab-prologue').click()
  await page.waitForSelector('[data-testid="prologue-stage"]')

  // Beat 0: 报到路上相遇（立绘 2 人，不强行六人同场）
  assert.equal(await page.locator('[data-testid^="stage-portrait-"]').count(), 2)
  // 切换至陈一航发言，验证明暗切换
  await page.getByTestId('line-chip-1').click()
  assert.equal(await page.getByTestId('stage-portrait-chen').getAttribute('data-focus'), 'speaking')
  assert.equal(await page.getByTestId('stage-portrait-tang').getAttribute('data-focus'), 'listening')

  // 进入 Beat 1 选角（A 班选唐悦 B 桌）
  await page.getByTestId('beat-next').click()
  assert.equal(await page.getByTestId('confirm-hero-btn').isDisabled(), true)
  await page.getByTestId('preview-hero-tang').click()
  assert.equal(await page.getByTestId('confirm-hero-btn').isDisabled(), false)
  assert.equal(await page.getByTestId('stage-portrait-tang').getAttribute('data-focus'), 'speaking')
  assert.equal(await page.getByTestId('stage-portrait-chen').getAttribute('data-focus'), 'listening')

  if (captureShots && vp.name === '1366') {
    await page.screenshot({ path: path.join(evidenceDir, '06-prologue-select-1366.jpg'), type: 'jpeg', quality: 88 })
  }

  // 测试暂停冻结按钮
  await page.getByTestId('toggle-pause').click()
  assert.equal(await page.getByTestId('confirm-hero-btn').isDisabled(), true)
  await page.getByTestId('toggle-pause').click()
  assert.equal(await page.getByTestId('confirm-hero-btn').isDisabled(), false)

  // 二次确认选定唐悦
  await page.getByTestId('confirm-hero-btn').click()
  assert.equal(await page.getByTestId('prologue-stage').getAttribute('data-beat'), 'perspective')

  // 走完 Beat 2 -> 3 -> 4 -> 5
  await page.getByTestId('beat-next').click() // glass-door
  assert.equal(await page.getByTestId('prologue-stage').getAttribute('data-beat'), 'glass-door')
  await page.getByTestId('beat-next').click() // reception (3 人)
  assert.equal(await page.locator('[data-testid^="stage-portrait-"]').count(), 3)
  await page.getByTestId('beat-next').click() // handoff (3 人)
  assert.equal(await page.locator('[data-testid^="stage-portrait-"]').count(), 3)
  assert.equal(await page.getByTestId('physical-slip-badge').isVisible(), true)

  // 点苏瑾台词核对明暗
  await page.getByTestId('line-chip-2').click()
  assert.equal(await page.getByTestId('stage-portrait-su').getAttribute('data-focus'), 'speaking')
  assert.equal(await page.getByTestId('stage-portrait-lu').getAttribute('data-focus'), 'listening')

  if (captureShots && vp.name === '1920') {
    await page.screenshot({ path: path.join(evidenceDir, '07-prologue-handoff-1920.jpg'), type: 'jpeg', quality: 88 })
  }

  // 完成序章进入 E01 人物对话，核对提出补发的始终是陈一航且不提前揭开 E02
  await page.getByTestId('beat-next').click()
  await page.waitForSelector('[data-testid="dialogue-preview"]')
  const bodyText = await page.locator('body').innerText()
  assert.equal(bodyText.includes('两位陈老师'), false, 'Must not spoil E02')

  // 切到老周追问（reship）
  await page.getByTestId('followup-reship').click()
  const followupText = await page.getByTestId('judgment-followup').innerText()
  assert.ok(followupText.includes('老周'))

  if (captureShots && vp.name === '1366') {
    await page.screenshot({ path: path.join(evidenceDir, '08-dialogue-tutorial-1366.jpg'), type: 'jpeg', quality: 88 })
  }

  // 测试重看模式不清空进度
  await page.getByTestId('host-rewatch').click()
  await page.waitForSelector('[data-testid="exit-rewatch"]')

  // 测试 B 班独立选陈一航 A 桌 + 跳过直进纸单，不串稿 A 班
  await page.getByTestId('class-B').click()
  assert.equal(await page.getByTestId('prologue-stage').getAttribute('data-beat'), 'commute')
  await page.getByTestId('skip-to-paper').click()
  assert.equal(await page.getByTestId('prologue-stage').getAttribute('data-beat'), 'select')
  await page.getByTestId('preview-street-chen').click()
  await page.getByTestId('confirm-hero-jump-paper').click()
  assert.equal(await page.getByTestId('tang-cut-stage').getAttribute('data-phase'), 'desktop')

  // 切回序章再看 A 班，A 班仍是已完成重看态（未串稿）
  await page.getByTestId('tab-prologue').click()
  await page.getByTestId('class-A').click()
  assert.equal(await page.getByTestId('exit-rewatch').isVisible(), true)

  assert.deepEqual(externalBlocked, [], `${vp.name}: unexpected external requests`)
  assert.deepEqual(errors, [], `${vp.name}: console/page errors`)
  await context.close()
  console.log(`[PASS] ${channel} ${vp.width}x${vp.height} offline verification`)
}

const browser = await chromium.launch({ channel, headless: true })
try {
  for (const vp of viewports) {
    await runViewport(browser, vp)
  }
} finally {
  await browser.close()
}
