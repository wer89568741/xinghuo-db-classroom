// 走查与留证：node work/antigravity/living-office/tests/shots.mjs
// 以 file:// 打开离线构建，拦截全部外网请求，按场景截图到 evidence/。
import { chromium } from 'playwright'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '..')
const url = pathToFileURL(path.join(root, 'dist', 'index.html')).href
const out = (n) => path.join(root, 'evidence', n)

const browser = await chromium.launch({ channel: 'chrome' })
const errors = []
async function run(vw, vh, tag) {
  const page = await browser.newPage({ viewport: { width: vw, height: vh } })
  page.on('console', (m) => m.type() === 'error' && errors.push(`${tag} console: ${m.text()}`))
  page.on('pageerror', (e) => errors.push(`${tag} pageerror: ${e.message}`))
  await page.route(/^https?:/, (r) => r.abort())
  await page.goto(url)
  await page.waitForFunction(() => window.__office && window.__office.desk.engineReady, null, { timeout: 15000 })
  const S = (n) => page.screenshot({ path: out(`${tag}-${n}.jpg`), quality: 82 })
  const ev = (fn, arg) => page.evaluate(fn, arg)

  await page.waitForTimeout(600)
  await S('01-office')

  // 空闲态：让三个人同时动起来
  await ev(() => {
    const o = window.__office
    o.world.ticketOn = false
    o.force('lu', 'coffee')
    o.force('tang', 'visit')
    o.force('xu', 'restroom')
    o.force('su', 'slack')
    o.force('chen', 'slack')
  })
  await page.waitForTimeout(2600)
  await S('02-three-moving')
  const away = await page.textContent('[data-testid="away"]')
  await page.waitForTimeout(2600)
  await S('03-coffee-visit-door')

  // 暂停
  await page.click('[data-testid="pause"]')
  const p1 = await ev(() => JSON.stringify(Object.values(window.__office.world.actors).map((a) => [a.pos.x, a.pos.y])))
  await page.waitForTimeout(800)
  const p2 = await ev(() => JSON.stringify(Object.values(window.__office.world.actors).map((a) => [a.pos.x, a.pos.y])))
  await page.click('[data-testid="pause"]')

  // 一键安静：全员回座
  await page.click('[data-testid="quiet"]')
  await page.waitForTimeout(400)
  const awayQuiet = await page.textContent('[data-testid="away"]')
  await S('04-quiet')
  await page.click('[data-testid="quiet"]')
  await ev(() => (window.__office.world.ticketOn = true))

  // 推镜进入电脑：连点三次只进入一次
  // 连点：按钮一次 + 屏幕两次（后两次应被忽略）
  await page.click('[data-testid="enter-computer"]')
  await ev(() => { window.__office.enterComputer(); window.__office.enterComputer() })
  await page.waitForTimeout(330)
  await S('05-zoom-30pct')
  await page.waitForTimeout(330)
  await S('06-zoom-65pct')
  await page.waitForSelector('[data-testid="computer"]', { timeout: 5000 })
  await page.waitForTimeout(400)
  await S('07-computer')
  const enterCount = await ev(() => window.__office.enterCount.value)
  const focused = await ev(() => document.activeElement?.getAttribute('data-testid'))

  // 执行 SQL：F5
  await page.keyboard.press('F5')
  await page.waitForTimeout(700)
  await S('08-ssms-results')
  await page.click('.overlay [data-testid="ssms-messages-tab"]')
  await page.waitForTimeout(200)
  await S('09-ssms-messages')
  const msgs = await page.textContent('.overlay [data-testid="ssms-messages"]')
  const p1Stock = await page.textContent('.overlay [data-testid="shop-P1"] .stock strong')

  // 返回办公室
  await page.keyboard.press('Escape')
  await page.waitForTimeout(500)
  await S('10-zoom-out-mid')
  await page.waitForTimeout(900)
  await S('11-back-office')

  // 切换主角唐悦并进入
  await page.click('[data-testid="hero-tang"]')
  await page.click('[data-testid="hero-screen-hit"]')
  await page.waitForSelector('[data-testid="computer"]', { timeout: 5000 })
  await page.waitForTimeout(300)
  await S('12-tang-computer')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(1300)

  // 长跑：4× 速度运行 40 秒（约 160 秒模拟），统计离座峰值
  await ev(() => {
    const o = window.__office
    o.world.ticketOn = false
    window.__peak = 0
    setInterval(() => {
      const n = Object.values(o.world.actors).filter((a) => a.activity !== 'seated').length
      window.__peak = Math.max(window.__peak, n)
    }, 50)
  })
  await page.selectOption('select[title="演示倍速"]', '4')
  await page.waitForTimeout(20000)
  await S('13-long-run')
  await page.waitForTimeout(20000)
  const peak = await ev(() => window.__peak)
  await page.close()
  return { tag, away, paused: p1 === p2, awayQuiet, enterCount, focused, msgs, p1Stock, peak }
}

const results = []
results.push(await run(1920, 1080, '1920'))
results.push(await run(1366, 768, '1366'))
await browser.close()
console.log(JSON.stringify({ results, errors }, null, 2))
