import { execFileSync } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const distDirector = path.join(root, 'dist', 'director.html')
const evidenceDir = path.join(root, 'evidence')
const tmpDir = path.join(evidenceDir, '_frames')

await mkdir(tmpDir, { recursive: true })

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({
  viewport: { width: 1280, height: 720 },
  deviceScaleFactor: 1,
  offline: true,
})
page.on('pageerror', (err) => console.error('PAGEERROR:', err))

const url = `${pathToFileURL(distDirector).href}#capture`
await page.goto(url)
await page.waitForFunction(() => typeof window.__AG08_CAPTURE__?.setFrame === 'function')

async function snap(filename, opts) {
  await page.evaluate((o) => window.__AG08_CAPTURE__.setFrame(o), opts)
  const buf = await page.screenshot({ type: 'jpeg', quality: 90 })
  await writeFile(path.join(tmpDir, filename), buf)
}

// 1. Chen Yihang FIRST route: 12 continuous frames from 0ms to 3000ms
const chenFirstTimes = [0, 260, 520, 720, 960, 1220, 1460, 1680, 1800, 2180, 2620, 3000]
for (let i = 0; i < chenFirstTimes.length; i++) {
  const ms = chenFirstTimes[i]
  await snap(`chen_first_${String(i).padStart(2, '0')}.jpg`, {
    hero: 'chen',
    route: 'first',
    ms,
    phase: ms === 0 ? 'office' : ms === 3000 ? 'desktop' : 'entering',
    compare: 'new',
    banner: `陈一航 · 首次过肩推镜 · ${ms}ms`,
  })
}

// 2. Tang Yue FIRST route: 12 continuous frames from 0ms to 3150ms
const tangFirstTimes = [0, 280, 550, 760, 1020, 1280, 1520, 1760, 1900, 2280, 2740, 3150]
for (let i = 0; i < tangFirstTimes.length; i++) {
  const ms = tangFirstTimes[i]
  await snap(`tang_first_${String(i).padStart(2, '0')}.jpg`, {
    hero: 'tang',
    route: 'first',
    ms,
    phase: ms === 0 ? 'office' : ms === 3150 ? 'desktop' : 'entering',
    compare: 'new',
    banner: `唐悦 · 首次过肩推镜 · ${ms}ms`,
  })
}

// 3. Key frames for Daily, Drama, Exit for both heroes
const extraShots = [
  ['chen_daily_01.jpg', { hero: 'chen', route: 'daily', ms: 200, banner: '陈一航 · 日常快速 200ms' }],
  ['chen_daily_02.jpg', { hero: 'chen', route: 'daily', ms: 460, banner: '陈一航 · 日常快速 460ms' }],
  ['chen_drama_01.jpg', { hero: 'chen', route: 'drama', ms: 580, banner: '陈一航 · 剧情漫画 580ms' }],
  ['chen_drama_02.jpg', { hero: 'chen', route: 'drama', ms: 1080, banner: '陈一航 · 剧情过肩 1080ms' }],
  ['chen_exit_01.jpg', { hero: 'chen', route: 'exit', ms: 480, banner: '陈一航 · 退出掠肩 480ms' }],
  ['chen_exit_02.jpg', { hero: 'chen', route: 'exit', ms: 960, phase: 'office', banner: '陈一航 · 返回办公室 960ms' }],

  ['tang_daily_01.jpg', { hero: 'tang', route: 'daily', ms: 210, banner: '唐悦 · 日常快速 210ms' }],
  ['tang_daily_02.jpg', { hero: 'tang', route: 'daily', ms: 480, banner: '唐悦 · 日常快速 480ms' }],
  ['tang_drama_01.jpg', { hero: 'tang', route: 'drama', ms: 600, banner: '唐悦 · 剧情漫画 600ms' }],
  ['tang_drama_02.jpg', { hero: 'tang', route: 'drama', ms: 1120, banner: '唐悦 · 剧情过肩 1120ms' }],
  ['tang_exit_01.jpg', { hero: 'tang', route: 'exit', ms: 500, banner: '唐悦 · 退出掠肩 500ms' }],
  ['tang_exit_02.jpg', { hero: 'tang', route: 'exit', ms: 1000, phase: 'office', banner: '唐悦 · 返回办公室 1000ms' }],

  ['split_chen_ots.jpg', { hero: 'chen', route: 'first', ms: 960, compare: 'split', banner: '陈一航 · 旧版 vs 新版 AG08 过肩推镜' }],
  ['split_tang_ots.jpg', { hero: 'tang', route: 'first', ms: 1020, compare: 'split', banner: '唐悦 · 旧版 vs 新版 AG08 过肩推镜' }],
]

for (const [name, opts] of extraShots) {
  await snap(name, opts)
}

await browser.close()

// Stitch crisp 4x3 filmstrips using Python Pillow
const pyCode = `
from pathlib import Path
from PIL import Image

tmp = Path(r"${tmpDir}")
out = Path(r"${evidenceDir}")

def stitch(names, cols, rows, out_name, tw=480, th=270):
    sheet = Image.new("RGB", (cols * tw, rows * th), (12, 18, 30))
    for i, n in enumerate(names):
        im = Image.open(tmp / n).convert("RGB").resize((tw, th), Image.Resampling.LANCZOS)
        sheet.paste(im, ((i % cols) * tw, (i // cols) * th))
    sheet.save(out / out_name, quality=92)
    print("Saved", out / out_name)

stitch([f"chen_first_{i:02d}.jpg" for i in range(12)], 4, 3, "filmstrip-chen-first.jpg")
stitch([f"tang_first_{i:02d}.jpg" for i in range(12)], 4, 3, "filmstrip-tang-first.jpg")
stitch([
    "chen_daily_01.jpg", "chen_daily_02.jpg", "chen_drama_01.jpg", "chen_drama_02.jpg",
    "chen_exit_01.jpg", "chen_exit_02.jpg", "tang_daily_01.jpg", "tang_daily_02.jpg",
    "tang_drama_01.jpg", "tang_drama_02.jpg", "tang_exit_01.jpg", "tang_exit_02.jpg",
], 4, 3, "filmstrip-all-routes.jpg")
stitch(["split_chen_ots.jpg", "split_tang_ots.jpg"], 2, 1, "compare-old-vs-new.jpg", tw=800, th=450)
`
execFileSync('python', ['-X', 'utf8', '-c', pyCode], { stdio: 'inherit' })
