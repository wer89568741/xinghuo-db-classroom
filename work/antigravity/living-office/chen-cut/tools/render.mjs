// From chen-cut, after building the offline preview: node tools/render.mjs
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { access, mkdir, rename, rm } from 'node:fs/promises'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const fps = 30
const width = Number(process.env.RENDER_WIDTH ?? 1920)
if (!Number.isSafeInteger(width) || width <= 0 || width % 32 !== 0) {
  throw new Error('RENDER_WIDTH must be a positive multiple of 32 for 16:9 yuv420p')
}
const height = width * 9 / 16
const preview = new URL('../dist/index.html', import.meta.url)
const evidence = new URL('../evidence/', import.meta.url)
const target = fileURLToPath(new URL('cuts-silent.mp4', evidence))
const temporary = fileURLToPath(new URL(`cuts-silent.${process.pid}.tmp.mp4`, evidence))
const shots = [
  { mode: 'first', duration: 1300 },
  { mode: 'daily', duration: 600 },
  { mode: 'comic', duration: 900 },
]

async function* frames(page) {
  const cdp = await page.context().newCDPSession(page)
  async function grab(mode, ms) {
    await page.evaluate(async ([mode, ms]) => {
      await window.cutFilm.frame(mode, ms)
    }, [mode, ms])
    const { data } = await cdp.send('Page.captureScreenshot', {
      format: 'png', fromSurface: true, optimizeForSpeed: true,
    })
    return Buffer.from(data, 'base64')
  }

  // Each moving interval is sampled at 30 fps. Only still frames are reused.
  async function* hold(mode, ms, count) {
    const still = await grab(mode, ms)
    for (let i = 0; i < count; i++) yield still
  }
  for (const { mode, duration } of shots) {
    console.log(`Rendering ${mode} (${width}×${height})`)
    yield* hold(mode, -1000, fps)
    for (let i = 0; i < Math.round(duration * fps / 1000); i++) {
      yield await grab(mode, i * 1000 / fps)
    }
    const last = mode === 'comic'
    yield* hold(mode, duration + 1, last ? 36 : 25)
    if (!last) {
      const back = duration + 830
      for (let i = 0; i < 14; i++) yield await grab(mode, back + i * 1000 / fps)
      yield* hold(mode, back + 461, 6)
    }
  }
}

await access(preview)
preview.hash = 'capture'
const ffmpeg = process.env.FFMPEG_PATH || execFileSync('python', [
  '-c', 'import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())',
], { encoding: 'utf8', windowsHide: true }).trim()
await mkdir(evidence, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({
    viewport: { width, height }, deviceScaleFactor: 1, offline: true, serviceWorkers: 'block',
  })
  page.on('pageerror', error => console.error(error))
  await page.goto(preview.href)
  await page.waitForFunction(() => typeof window.cutFilm?.frame === 'function')
  await page.evaluate(() => document.fonts.ready.then(() => true))

  const encoder = spawn(ffmpeg, [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', 'pipe:0',
    '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16',
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart', temporary,
  ], { windowsHide: true, stdio: ['pipe', 'ignore', 'inherit'] })
  const finished = once(encoder, 'close').then(([code, signal]) => {
    if (code !== 0) throw new Error(`ffmpeg exited with ${signal ?? code}`)
  })
  try {
    // pipeline handles backpressure and rejects if ffmpeg stops reading early.
    await Promise.all([pipeline(frames(page), encoder.stdin), finished])
    await rename(temporary, target)
    console.log(`Saved ${target} (300 frames, 10 s, silent)`)
  } catch (error) {
    encoder.kill()
    await finished.catch(() => {})
    await rm(temporary, { force: true })
    throw error
  }
} finally {
  await browser.close()
}
