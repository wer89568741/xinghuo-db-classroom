/**
 * AG08-R2 Round 1 Visual Audit & Before-vs-After Frame Capture on Real Integrated E24 Frontend.
 * Captures key frames for Chen & Tang across first / quick / exit and generates contact sheets
 * so the director & independent reviewer can inspect every single cut point visually!
 */
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { execFileSync } from 'node:child_process'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const demoUrl = pathToFileURL(path.join(root, 'dist', 'demo.html')).href
const outDir = path.join(root, 'evidence', 'review-r1')
mkdirSync(outDir, { recursive: true })

async function captureSequence(browser, { mode, hero, route, vw, vh, preset, times, tag }) {
  const page = await browser.newPage({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1 })
  const errs = []
  page.on('pageerror', (e) => errs.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errs.push(m.text())
  })
  await page.route('**/*', (r) => (r.request().url().startsWith('file:') ? r.continue() : r.abort()))
  await page.goto(`${demoUrl}?clean=1&mode=${mode}&hero=${hero}`)
  await page.evaluate((h) => {
    UI24.S.hero = h
    UI24.R.talk = null
    UI24.setPhase('office')
  }, hero)
  await page.waitForSelector('#living[data-living=ready] canvas')
  await page.waitForTimeout(220)

  // Setup desktop preset (real E24 desktop windows!)
  await page.evaluate(
    ({ h, p, r }) => {
      UI24.S.hero = h
      UI24.S.seen.camera = r === 'quick'
      UI24.R.talk = null
      UI24.R.note = false
      const S = UI24.S
      S.desk.opened = []
      S.desk.stack = []
      S.desk.hidden = []
      S.desk.bounds = {}
      if (p === 'ssms') {
        S.desk.opened = ['ssms']
        S.desk.stack = ['ssms']
        S.desk.bounds.ssms = { max: false, x: 10, y: 7, w: 70, h: 74 }
        S.sql.draft = "SELECT ProductID, ProductName, UnitPrice\nFROM dbo.Product\nWHERE ProductID = 'P001';"
      }
      UI24.setPhase(r === 'exit' ? 'desk' : 'office')
    },
    { h: hero, p: preset, r: route },
  )
  await page.waitForTimeout(160)

  // Deterministic clock instrumentation for exact timestamp capture
  await page.evaluate(() => {
    let now = 20000
    let nid = 1
    const cbs = new Map()
    performance.now = () => now
    window.requestAnimationFrame = (fn) => {
      const id = nid++
      cbs.set(id, fn)
      return id
    }
    window.cancelAnimationFrame = (id) => cbs.delete(id)
    window.__STEP_TO__ = (ms) => {
      now = 20000 + ms
      const list = [...cbs.entries()]
      cbs.clear()
      for (const [, fn] of list) fn(now)
    }
  })

  await page.evaluate((h) => Shoulder24.preload(h), hero)
  await page.evaluate((r) => {
    Cinema24.cross(r === 'exit' ? 'office' : 'desk')
  }, route)
  await page.waitForTimeout(60)

  const paths = []
  for (const ms of times) {
    await page.evaluate((t) => window.__STEP_TO__(t), ms)
    const fp = path.join(outDir, `${tag}-t${String(ms).padStart(4, '0')}.jpg`)
    await page.screenshot({ path: fp, quality: 92 })
    paths.push({ ms, path: fp })
  }
  await page.close()
  if (errs.length) console.error(`[REVIEW ERRORS] ${tag}:`, errs)
  return paths
}

const browser = await chromium.launch({ channel: 'msedge', headless: true })
try {
  // 1. Chen FIRST (1920x1080) - Empty desktop (matches user's exact screenshot!)
  await captureSequence(browser, {
    mode: 'after',
    hero: 'chen',
    route: 'first',
    vw: 1920,
    vh: 1080,
    preset: 'empty',
    times: [0, 360, 525, 555, 590, 950, 1455, 1470, 1780, 2850],
    tag: 'after-chen-first',
  })

  // 2. Tang FIRST (1920x1080) - Real non-max SSMS open!
  await captureSequence(browser, {
    mode: 'after',
    hero: 'tang',
    route: 'first',
    vw: 1920,
    vh: 1080,
    preset: 'ssms',
    times: [0, 380, 550, 580, 620, 1000, 1515, 1530, 1850, 2960],
    tag: 'after-tang-first-ssms',
  })

  // 3. Chen QUICK & EXIT (1920x1080) with SSMS open
  await captureSequence(browser, {
    mode: 'after',
    hero: 'chen',
    route: 'quick',
    vw: 1920,
    vh: 1080,
    preset: 'ssms',
    times: [120, 175, 280, 360, 560],
    tag: 'after-chen-quick',
  })
  await captureSequence(browser, {
    mode: 'after',
    hero: 'chen',
    route: 'exit',
    vw: 1920,
    vh: 1080,
    preset: 'ssms',
    times: [180, 358, 520, 660, 860],
    tag: 'after-chen-exit',
  })

  // 4. Chen 2560x1300 ultrawide check (exact critical timestamps)
  await captureSequence(browser, {
    mode: 'after',
    hero: 'chen',
    route: 'first',
    vw: 2560,
    vh: 1300,
    preset: 'empty',
    times: [0, 360, 555, 1455],
    tag: 'after-chen-2560',
  })
} finally {
  await browser.close()
}

// Stitch contact sheets via Python Pillow for fast visual review!
execFileSync(
  'python',
  [
    '-X',
    'utf8',
    '-c',
    `
import os, glob
from PIL import Image, ImageDraw
out = r"${outDir}"
def make_sheet(prefix, cols, name):
    files = sorted(glob.glob(os.path.join(out, prefix + "-t*.jpg")))
    if not files: return
    tw, th = 600, 338
    rows = (len(files) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * (tw + 12) + 12, rows * (th + 30) + 12), (16, 20, 30))
    d = ImageDraw.Draw(sheet)
    for i, fp in enumerate(files):
        im = Image.open(fp).resize((tw, th), Image.Resampling.LANCZOS)
        r, c = divmod(i, cols)
        x, y = 12 + c * (tw + 12), 12 + r * (th + 30)
        sheet.paste(im, (x, y + 20))
        d.text((x + 4, y + 2), os.path.basename(fp), fill=(235, 245, 255))
    sheet.save(os.path.join(out, name), quality=92)
make_sheet("after-chen-first", 5, "sheet-after-chen-first.jpg")
make_sheet("after-tang-first-ssms", 5, "sheet-after-tang-first-ssms.jpg")
make_sheet("after-chen-quick", 5, "sheet-after-chen-quick.jpg")
make_sheet("after-chen-exit", 5, "sheet-after-chen-exit.jpg")
make_sheet("after-chen-2560", 4, "sheet-after-chen-2560.jpg")
print("Contact sheets created!")
`,
  ],
  { stdio: 'inherit' },
)
