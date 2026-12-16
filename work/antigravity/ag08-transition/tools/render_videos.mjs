/**
 * AG08 1080p 30fps Cinema Video Renderer + Synchronized Foley Audio Muxer.
 * Generates all 3 deliverable videos in work/antigravity/ag08-transition/:
 *   1. 陈一航-完整转场演示.mp4 (1920x1080, 30fps, H.264 + 48kHz AAC)
 *   2. 唐悦-完整转场演示.mp4   (1920x1080, 30fps, H.264 + 48kHz AAC)
 *   3. 双主角-新旧转场对比.mp4 (1920x1080, 30fps, H.264 + 48kHz AAC, side-by-side)
 */
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { access, rename, rm } from 'node:fs/promises'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { synthesizeFoley } from '../src/core/foley.ts'
import { ROUTE_DURATIONS } from '../src/core/timeline.ts'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const distDirector = path.join(root, 'dist', 'director.html')
await access(distDirector)

const FPS = 30
const WIDTH = 1920
const HEIGHT = 1080
const SAMPLE_RATE = 48000
const SAMPLES_PER_FRAME = SAMPLE_RATE / FPS

const ffmpeg =
  process.env.FFMPEG_PATH ||
  execFileSync('python', ['-c', 'import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())'], {
    encoding: 'utf8',
    windowsHide: true,
  }).trim()

function buildHeroReel(hero) {
  const isChen = hero === 'chen'
  const name = isChen ? '陈一航' : '唐悦'
  const d = ROUTE_DURATIONS[hero]
  return [
    { kind: 'hold', hero, route: 'first', ms: 0, phase: 'office', frames: 24, banner: `${name} · 01 首次电影级过肩推镜（${(d.first / 1000).toFixed(2)}s）` },
    { kind: 'anim', hero, route: 'first', dur: d.first, banner: `${name} · 01 首次电影级过肩推镜` },
    { kind: 'hold', hero, route: 'first', ms: d.first, phase: 'desktop', frames: 26, banner: `${name} · 无缝进入实时虚拟电脑` },
    { kind: 'anim', hero, route: 'exit', dur: d.exit, banner: `${name} · 04 退出返回办公室（反向过肩）` },
    { kind: 'hold', hero, route: 'exit', ms: d.exit, phase: 'office', frames: 18, banner: `${name} · 返回办公室（小屏保留状态）` },

    { kind: 'anim', hero, route: 'daily', dur: d.daily, banner: `${name} · 02 日常快速过肩进入（${(d.daily / 1000).toFixed(2)}s）` },
    { kind: 'hold', hero, route: 'daily', ms: d.daily, phase: 'desktop', frames: 20, banner: `${name} · 日常快速进入完成` },
    { kind: 'anim', hero, route: 'exit', dur: d.exit, banner: `${name} · 返回办公室` },
    { kind: 'hold', hero, route: 'exit', ms: d.exit, phase: 'office', frames: 16, banner: `${name} · 03 重大剧情紧急切入` },

    { kind: 'anim', hero, route: 'drama', dur: d.drama, banner: `${name} · 03 重大剧情进入（漫画分格 + 疾速过肩）` },
    { kind: 'hold', hero, route: 'drama', ms: d.drama, phase: 'desktop', frames: 32, banner: `${name} · 紧急进入第24课事故处理桌面` },
  ]
}

function buildCompareReel() {
  const dc = ROUTE_DURATIONS.chen
  const dt = ROUTE_DURATIONS.tang
  return [
    { kind: 'hold', hero: 'chen', route: 'first', ms: 0, phase: 'office', compare: 'split', frames: 20, banner: '陈一航 · 旧版 vs 新版 AG08（首次进入）' },
    { kind: 'anim', hero: 'chen', route: 'first', dur: dc.first, compare: 'split', banner: '陈一航 · 旧版 vs 新版 AG08（首次电影过肩推镜）' },
    { kind: 'hold', hero: 'chen', route: 'first', ms: dc.first, phase: 'desktop', compare: 'split', frames: 18, banner: '陈一航 · 进入桌面对比' },
    { kind: 'anim', hero: 'chen', route: 'exit', dur: dc.exit, compare: 'split', banner: '陈一航 · 退出返回对比（反向过肩）' },
    { kind: 'hold', hero: 'tang', route: 'first', ms: 0, phase: 'office', compare: 'split', frames: 20, banner: '唐悦 · 旧版 vs 新版 AG08（首次进入）' },
    { kind: 'anim', hero: 'tang', route: 'first', dur: dt.first, compare: 'split', banner: '唐悦 · 旧版 vs 新版 AG08（首次电影过肩推镜）' },
    { kind: 'hold', hero: 'tang', route: 'first', ms: dt.first, phase: 'desktop', compare: 'split', frames: 18, banner: '唐悦 · 进入桌面对比' },
    { kind: 'anim', hero: 'tang', route: 'exit', dur: dt.exit, compare: 'split', banner: '唐悦 · 退出返回对比（反向过肩）' },
    { kind: 'hold', hero: 'tang', route: 'exit', ms: dt.exit, phase: 'office', compare: 'split', frames: 18, banner: '双主角 · 新旧转场对比完成' },
  ]
}

async function renderJob(page, cdp, segments, outFilename) {
  const targetPath = path.join(root, outFilename)
  const silentTmp = path.join(root, 'evidence', `_silent_${process.pid}.mp4`)
  const muxTmp = path.join(root, 'evidence', `_mux_${process.pid}.mp4`)

  // Pre-calculate total frames & audio cue timeline
  let totalFrames = 0
  const audioEvents = []
  for (const seg of segments) {
    if (seg.kind === 'hold') {
      totalFrames += seg.frames
    } else {
      const fCount = Math.max(1, Math.round((seg.dur * FPS) / 1000))
      audioEvents.push({ frame: totalFrames, hero: seg.hero, route: seg.route })
      totalFrames += fCount
    }
  }
  console.log(`\n[VIDEO] Rendering ${outFilename} (${WIDTH}x${HEIGHT} @ ${FPS}fps, ${totalFrames} frames, ${(totalFrames / FPS).toFixed(1)}s)...`)

  async function grab(opts) {
    await page.evaluate((o) => window.__AG08_CAPTURE__.setFrame(o), opts)
    const { data } = await cdp.send('Page.captureScreenshot', {
      format: 'png',
      fromSurface: true,
      optimizeForSpeed: true,
    })
    return Buffer.from(data, 'base64')
  }

  async function* frameGenerator() {
    for (const seg of segments) {
      if (seg.kind === 'hold') {
        const buf = await grab({
          hero: seg.hero,
          route: seg.route,
          ms: seg.ms,
          phase: seg.phase,
          compare: seg.compare ?? 'new',
          banner: seg.banner,
        })
        for (let i = 0; i < seg.frames; i++) yield buf
      } else {
        const fCount = Math.max(1, Math.round((seg.dur * FPS) / 1000))
        for (let i = 0; i < fCount; i++) {
          const ms = (i / fCount) * seg.dur
          yield await grab({
            hero: seg.hero,
            route: seg.route,
            ms,
            compare: seg.compare ?? 'new',
            banner: seg.banner,
          })
        }
      }
    }
  }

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
      'png',
      '-i',
      'pipe:0',
      '-an',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '17',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      silentTmp,
    ],
    { windowsHide: true, stdio: ['pipe', 'ignore', 'inherit'] },
  )

  const encDone = once(encoder, 'close').then(([code]) => {
    if (code !== 0) throw new Error(`ffmpeg video encode exited with code ${code}`)
  })

  try {
    await Promise.all([pipeline(frameGenerator(), encoder.stdin), encDone])

    // Synthesize & mix synchronized mono 48kHz audio track
    const audioTrack = new Float32Array(Math.ceil(totalFrames * SAMPLES_PER_FRAME))
    for (const ev of audioEvents) {
      const pcm = synthesizeFoley(ev.hero, ev.route, SAMPLE_RATE)
      const startSample = Math.round(ev.frame * SAMPLES_PER_FRAME)
      for (let i = 0; i < pcm.length && startSample + i < audioTrack.length; i++) {
        audioTrack[startSample + i] += pcm[i]
      }
    }
    // Soft clip safety
    for (let i = 0; i < audioTrack.length; i++) {
      if (audioTrack[i] > 0.95) audioTrack[i] = 0.95
      else if (audioTrack[i] < -0.95) audioTrack[i] = -0.95
    }

    execFileSync(
      ffmpeg,
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-i',
        silentTmp,
        '-f',
        'f32le',
        '-ar',
        String(SAMPLE_RATE),
        '-ac',
        '1',
        '-i',
        'pipe:0',
        '-map',
        '0:v:0',
        '-map',
        '1:a:0',
        '-c:v',
        'copy',
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        '-shortest',
        '-movflags',
        '+faststart',
        muxTmp,
      ],
      {
        windowsHide: true,
        input: Buffer.from(audioTrack.buffer),
        stdio: ['pipe', 'ignore', 'inherit'],
      },
    )
    await rename(muxTmp, targetPath)
    console.log(`  ✔ Saved ${targetPath}`)
  } finally {
    await rm(silentTmp, { force: true }).catch(() => {})
    await rm(muxTmp, { force: true }).catch(() => {})
  }
}

const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: 1,
    offline: true,
    serviceWorkers: 'block',
  })
  page.on('pageerror', (e) => console.error('PAGEERROR:', e))
  await page.goto(`${pathToFileURL(distDirector).href}#capture`)
  await page.waitForFunction(() => typeof window.__AG08_CAPTURE__?.setFrame === 'function')
  await page.evaluate(() => document.fonts.ready.then(() => true))
  const cdp = await page.context().newCDPSession(page)

  await renderJob(page, cdp, buildHeroReel('chen'), '陈一航-完整转场演示.mp4')
  await renderJob(page, cdp, buildHeroReel('tang'), '唐悦-完整转场演示.mp4')
  await renderJob(page, cdp, buildCompareReel(), '双主角-新旧转场对比.mp4')
} finally {
  await browser.close()
}
console.log('\n[VIDEO] All 3 1080p 30fps videos rendered successfully!')
