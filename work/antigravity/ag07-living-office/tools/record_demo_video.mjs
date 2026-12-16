// Records a crisp 65-second continuous 1280x720 25fps H.264 MP4 showcase video
// of the Formal Experience Mode (zero debug UI!) using Playwright + imageio_ffmpeg.

import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, rename, rm } from 'node:fs/promises'
import { pipeline } from 'node:stream/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..')
const DIST_INDEX = pathToFileURL(path.join(ROOT, 'dist', 'index.html')).href
const EVIDENCE = path.join(ROOT, 'evidence')
const TARGET = path.join(EVIDENCE, 'ag07-living-office-demo-65s.mp4')
const TMP = path.join(EVIDENCE, `ag07-demo.${process.pid}.tmp.mp4`)

const WIDTH = 1280
const HEIGHT = 720
const FPS = 25
const DURATION_SEC = 65
const TOTAL_FRAMES = FPS * DURATION_SEC // 1625 frames

const ffmpeg =
  process.env.FFMPEG_PATH ||
  execFileSync('python', ['-c', 'import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())'], {
    encoding: 'utf8',
    windowsHide: true,
  }).trim()

await mkdir(EVIDENCE, { recursive: true })

// Choreographed lifelike workday cues (while autonomous breathing/blinking/clouds/typing run continuously)
const CUES = new Map([
  [2.5, (eng) => eng.triggerBehavior('chen', 'think')],
  [6.0, (eng) => eng.triggerBehavior('lu', 'fix_hair_or_glasses')],
  [8.0, (eng) => eng.triggerBehavior('xu', 'work_read_doc')],
  [10.5, (eng) => eng.triggerBehavior('tang', 'drink_coffee_desk')],
  [16.0, (eng) => eng.triggerBehavior('lu', 'drink_coffee_desk')],
  [18.5, (eng) => eng.triggerBehavior('chen', 'slack_signature')],
  [23.0, (eng) => eng.triggerBehavior('tang', 'coffee_trip')],
  [26.5, (eng) => eng.triggerSuCaughtByXuScenario()],
  [36.0, (eng) => eng.triggerBehavior('chen', 'stretch')],
  [41.0, (eng) => eng.triggerBehavior('su', 'restroom_trip')],
  [44.5, (eng) => eng.triggerTangPeekChenScenario()],
  [53.0, (eng) => eng.triggerBehavior('lu', 'visit_trip')],
  [58.5, (eng) => eng.triggerBehavior('xu', 'stretch')],
])

async function* renderFrames(page) {
  const cdp = await page.context().newCDPSession(page)
  const triggered = new Set()

  // Pause internal RAF loop so we step deterministically at exact 1/25s per frame!
  await page.evaluate(() => {
    const eng = window.__AG07_ENGINE__
    eng.state.teacher.fullPaused = true
    eng.seatAllImmediately()
  })

  for (let i = 0; i < TOTAL_FRAMES; i++) {
    const t = i / FPS
    for (const [cueTime] of CUES) {
      if (!triggered.has(cueTime) && t >= cueTime) {
        triggered.add(cueTime)
        await page.evaluate((ct) => {
          const eng = window.__AG07_ENGINE__
          if (ct === 2.5) eng.triggerBehavior('chen', 'think')
          else if (ct === 6.0) eng.triggerBehavior('lu', 'fix_hair_or_glasses')
          else if (ct === 8.0) eng.triggerBehavior('xu', 'work_read_doc')
          else if (ct === 10.5) eng.triggerBehavior('tang', 'drink_coffee_desk')
          else if (ct === 16.0) eng.triggerBehavior('lu', 'drink_coffee_desk')
          else if (ct === 18.5) eng.triggerBehavior('chen', 'slack_signature')
          else if (ct === 23.0) eng.triggerBehavior('tang', 'coffee_trip')
          else if (ct === 26.5) eng.triggerSuCaughtByXuScenario()
          else if (ct === 36.0) eng.triggerBehavior('chen', 'stretch')
          else if (ct === 41.0) eng.triggerBehavior('su', 'restroom_trip')
          else if (ct === 44.5) eng.triggerTangPeekChenScenario()
          else if (ct === 53.0) eng.triggerBehavior('lu', 'visit_trip')
          else if (ct === 58.5) eng.triggerBehavior('xu', 'stretch')
        }, cueTime)
      }
    }

    // Advance simulation by exact 1/FPS seconds and let Canvas render one frame
    await page.evaluate((dt) => {
      const eng = window.__AG07_ENGINE__
      eng.state.teacher.fullPaused = false
      eng.step(dt)
      eng.state.teacher.fullPaused = true
    }, 1 / FPS)

    // Wait one rAF so canvas paints the updated state cleanly
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r(true))))

    // Capture 1280x720 JPEG frame directly via CDP (works over file:// without canvas tainting)
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 92 })
    yield Buffer.from(data, 'base64')

    if ((i + 1) % 250 === 0) {
      console.log(`  rendered ${i + 1}/${TOTAL_FRAMES} frames (${((i + 1) / FPS).toFixed(0)}s/${DURATION_SEC}s)`)
    }
  }
}

console.log(`Recording ${DURATION_SEC}s (${TOTAL_FRAMES} frames @ ${FPS}fps, ${WIDTH}x${HEIGHT}) -> ${TARGET}`)
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: 1,
    offline: true,
  })
  await page.goto(DIST_INDEX)
  await page.waitForSelector('canvas.office-canvas', { timeout: 15000 })
  await page.waitForTimeout(400)

  const encoder = spawn(
    ffmpeg,
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-f',
      'image2pipe',
      '-framerate',
      String(FPS),
      '-c:v',
      'mjpeg',
      '-i',
      'pipe:0',
      '-vf',
      `scale=${WIDTH}:${HEIGHT}:flags=lanczos`,
      '-an',
      '-c:v',
      'libx264',
      '-preset',
      'fast',
      '-crf',
      '18',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      TMP,
    ],
    { windowsHide: true, stdio: ['pipe', 'ignore', 'inherit'] },
  )

  const finished = once(encoder, 'close').then(([code, signal]) => {
    if (code !== 0) throw new Error(`ffmpeg exited with ${signal ?? code}`)
  })

  try {
    await Promise.all([pipeline(renderFrames(page), encoder.stdin), finished])
    await rename(TMP, TARGET)
    console.log(`SUCCESS! Saved ${TARGET} (${DURATION_SEC}s, ${TOTAL_FRAMES} frames)`)
  } catch (err) {
    encoder.kill()
    await finished.catch(() => {})
    await rm(TMP, { force: true })
    throw err
  }
} finally {
  await browser.close()
}
