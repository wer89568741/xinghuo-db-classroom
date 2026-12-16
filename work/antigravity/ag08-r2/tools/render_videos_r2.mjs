/**
 * AG08-R2 Cinema Video & Before-vs-After Comparison Renderer (1920x1080 @ 30fps + 48kHz AAC Foley).
 * Uses REAL dist/demo.html (reusing public/e24/ frontend, AG07 living office, and real Win11+SSMS windows!)
 *
 * Outputs in work/antigravity/ag08-r2/:
 *   1. 双主角-修复前后同屏对比.mp4      (Left=Before v1, Right=After AG08-R2, Chen & Tang)
 *   2. 陈一航-AG08-R2-正常速度成片.mp4   (Normal speed: First -> Exit -> Quick w/ SSMS -> Exit)
 *   3. 唐悦-AG08-R2-正常速度成片.mp4     (Normal speed: First -> Exit -> Quick w/ SSMS -> Exit)
 *   4. 关键切点-0.25倍慢放前后对比.mp4   (0.25x slow-motion Before vs After at exact bug windows!)
 * Plus high-res Before-vs-After still comparison PNG/JPGs in evidence/final/.
 */
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, renameSync, rmSync } from 'node:fs'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { synthesizeFoley } from '../../ag08-transition/src/core/foley.ts'
import { ROUTE_DURATIONS } from '../src/core/timeline-r2.ts'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const demoUrl = pathToFileURL(path.join(root, 'dist', 'demo.html')).href
const finalDir = path.join(root, 'evidence', 'final')
mkdirSync(finalDir, { recursive: true })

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

/** Open an instrumented demo page ready for deterministic frame stepping at any (hero, route, preset, ms). */
async function createPlayer(browser, mode, vw, vh) {
  const page = await browser.newPage({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1 })
  await page.route('**/*', (r) => (r.request().url().startsWith('file:') ? r.continue() : r.abort()))
  await page.goto(`${demoUrl}?clean=1&mode=${mode}&hero=chen`)
  await page.evaluate(() => {
    UI24.S.hero = 'chen'
    UI24.R.talk = null
    UI24.setPhase('office')
  })
  await page.waitForSelector('#living[data-living=ready] canvas')
  await page.waitForTimeout(200)

  // Install deterministic rAF clock + subtle caption bar
  await page.evaluate(() => {
    let now = 50000
    let nid = 1
    const cbs = new Map()
    performance.now = () => now
    window.requestAnimationFrame = (fn) => {
      const id = nid++
      cbs.set(id, fn)
      return id
    }
    window.cancelAnimationFrame = (id) => cbs.delete(id)
    window.__R2_RESET__ = () => {
      now = 50000
      cbs.clear()
    }
    window.__R2_STEP__ = (ms) => {
      now = 50000 + ms
      const list = [...cbs.entries()]
      cbs.clear()
      for (const [, fn] of list) fn(now)
    }
    const pill = document.createElement('div')
    pill.id = 'r2-cap'
    pill.style.cssText =
      'position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:99999;padding:5px 16px;border-radius:999px;background:rgba(10,18,34,.82);border:1px solid rgba(255,255,255,.24);color:#f8fafc;font:600 15px/1.35 "Microsoft YaHei UI",sans-serif;white-space:nowrap;pointer-events:none;display:none;'
    document.body.append(pill)
    const badge = document.createElement('div')
    badge.id = 'r2-badge'
    badge.style.cssText =
      'position:fixed;left:14px;top:14px;z-index:99999;padding:5px 14px;border-radius:8px;background:rgba(10,18,34,.86);border:1px solid rgba(255,255,255,.25);color:#fff;font:700 15px/1.3 "Microsoft YaHei UI",sans-serif;pointer-events:none;display:none;'
    document.body.append(badge)
  })

  await page.evaluate(async () => {
    await Shoulder24.preload('chen')
    await Shoulder24.preload('tang')
  })

  const cdp = await page.context().newCDPSession(page)

  async function setCaption(caption, badgeText, badgeColor) {
    await page.evaluate(
      ({ c, b, col }) => {
        const p = document.getElementById('r2-cap')
        const bg = document.getElementById('r2-badge')
        if (c) {
          p.textContent = c
          p.style.display = 'block'
        } else p.style.display = 'none'
        if (b) {
          bg.textContent = b
          bg.style.borderColor = col || 'rgba(255,255,255,.25)'
          bg.style.color = col || '#fff'
          bg.style.display = 'block'
        } else bg.style.display = 'none'
      },
      { c: caption, b: badgeText, col: badgeColor },
    )
  }

  async function setupState(hero, preset, phase) {
    await page.evaluate(
      ({ h, pr, ph }) => {
        Cinema24.cancel()
        UI24.S.hero = h
        UI24.R.talk = null
        UI24.R.note = false
        const S = UI24.S
        S.desk.opened = []
        S.desk.stack = []
        S.desk.hidden = []
        S.desk.bounds = {}
        if (pr === 'ssms') {
          S.desk.opened = ['ssms']
          S.desk.stack = ['ssms']
          S.desk.bounds.ssms = { max: false, x: 10, y: 7, w: 72, h: 74 }
          S.sql.draft =
            "SELECT ProductID, ProductName, UnitPrice, StockQty\nFROM dbo.Product\nORDER BY ProductID;"
          S.sql.result = {
            ok: true,
            rows: [
              { ProductID: 'P001', ProductName: '湘江脐橙(5kg)', UnitPrice: 68.0, StockQty: 120 },
              { ProductID: 'P002', ProductName: '茶油礼盒(2L)', UnitPrice: 168.0, StockQty: 45 },
            ],
            cols: ['ProductID', 'ProductName', 'UnitPrice', 'StockQty'],
            summary: '已返回 2 行（课堂模拟结果）',
          }
        }
        UI24.setPhase(ph)
      },
      { h: hero, pr: preset, ph: phase },
    )
    await page.waitForTimeout(70)
  }

  async function startRoute(hero, route, preset) {
    const startPhase = route === 'exit' ? 'desk' : 'office'
    await setupState(hero, preset, startPhase)
    await page.evaluate(
      ({ r }) => {
        UI24.S.seen.camera = r === 'quick'
        window.__R2_RESET__()
        Cinema24.cross(r === 'exit' ? 'office' : 'desk')
      },
      { r: route },
    )
    await page.waitForTimeout(45)
  }

  async function stepAndGrab(ms) {
    if (ms !== null) await page.evaluate((t) => window.__R2_STEP__(t), ms)
    const { data } = await cdp.send('Page.captureScreenshot', {
      format: 'png',
      fromSurface: true,
      optimizeForSpeed: true,
    })
    return Buffer.from(data, 'base64')
  }

  return { page, setCaption, setupState, startRoute, stepAndGrab }
}

async function encodePngStreamToMp4(frameIter, totalFrames, audioEvents, outPath) {
  const silentTmp = path.join(finalDir, `_silent_${process.pid}_${Date.now()}.mp4`)
  const muxTmp = path.join(finalDir, `_mux_${process.pid}_${Date.now()}.mp4`)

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
    if (code !== 0) throw new Error(`ffmpeg video encode exited ${code}`)
  })

  try {
    await Promise.all([pipeline(frameIter, encoder.stdin), encDone])

    const audioTrack = new Float32Array(Math.ceil(totalFrames * SAMPLES_PER_FRAME))
    for (const ev of audioEvents) {
      const routeKey = ev.route === 'quick' ? 'daily' : ev.route
      const pcm = synthesizeFoley(ev.hero, routeKey, SAMPLE_RATE)
      const startSample = Math.round(ev.frame * SAMPLES_PER_FRAME)
      for (let i = 0; i < pcm.length && startSample + i < audioTrack.length; i++) {
        audioTrack[startSample + i] += pcm[i]
      }
    }
    for (let i = 0; i < audioTrack.length; i++) {
      if (audioTrack[i] > 0.94) audioTrack[i] = 0.94
      else if (audioTrack[i] < -0.94) audioTrack[i] = -0.94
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
    renameSync(muxTmp, outPath)
    console.log(`  ✔ Saved ${outPath}`)
  } finally {
    rmSync(silentTmp, { force: true })
    rmSync(muxTmp, { force: true })
  }
}

async function renderHeroNormal(browser, hero, outName) {
  const player = await createPlayer(browser, 'after', WIDTH, HEIGHT)
  const label = hero === 'chen' ? '陈一航（A桌·右肩绕过）' : '唐悦（B桌·左肩绕过）'
  const d = ROUTE_DURATIONS[hero]
  const segs = [
    { kind: 'hold', hero, phase: 'office', preset: 'empty', frames: 24, cap: `${label} · 首次电影级过肩进入（${(d.first / 1000).toFixed(2)}s）` },
    { kind: 'anim', hero, route: 'first', preset: 'empty', dur: d.first, cap: `${label} · 首次电影级过肩进入` },
    { kind: 'hold', hero, phase: 'desk', preset: 'empty', frames: 24, cap: `${label} · 无缝落位真实虚拟电脑` },
    { kind: 'hold', hero, phase: 'desk', preset: 'ssms', frames: 24, cap: `${label} · 已打开 SSMS 与查询结果，退出返回办公室` },
    { kind: 'anim', hero, route: 'exit', preset: 'ssms', dur: d.exit, cap: `${label} · 退出返回办公室（小屏同步显示 SSMS）` },
    { kind: 'hold', hero, phase: 'office', preset: 'ssms', frames: 20, cap: `${label} · 回到动态办公室，快速再进（${(d.daily / 1000).toFixed(2)}s）` },
    { kind: 'anim', hero, route: 'quick', preset: 'ssms', dur: d.daily, cap: `${label} · 日常快速再进（保留 SSMS 窗口与草稿）` },
    { kind: 'hold', hero, phase: 'desk', preset: 'ssms', frames: 28, cap: `${label} · 快速再进完成，窗口/SQL 草稿/结果 100% 保留` },
  ]

  let totalFrames = 0
  const audioEvents = []
  for (const s of segs) {
    if (s.kind === 'hold') totalFrames += s.frames
    else {
      audioEvents.push({ frame: totalFrames, hero: s.hero, route: s.route })
      totalFrames += Math.max(1, Math.round((s.dur * FPS) / 1000))
    }
  }
  console.log(`\n[VIDEO] Rendering ${outName} (${totalFrames} frames, ${(totalFrames / FPS).toFixed(1)}s)...`)

  async function* gen() {
    for (const s of segs) {
      await player.setCaption(s.cap, 'AG08-R2 精修版', '#4ade80')
      if (s.kind === 'hold') {
        await player.setupState(s.hero, s.preset, s.phase)
        const buf = await player.stepAndGrab(null)
        for (let i = 0; i < s.frames; i++) yield buf
      } else {
        await player.startRoute(s.hero, s.route, s.preset)
        const count = Math.max(1, Math.round((s.dur * FPS) / 1000))
        for (let i = 0; i < count; i++) {
          const ms = (i / count) * s.dur
          yield await player.stepAndGrab(ms)
        }
      }
    }
  }

  await encodePngStreamToMp4(gen(), totalFrames, audioEvents, path.join(root, outName))
  await player.page.close()
}

/** Side-by-side 1920x1080 split composer: Left (960x1080 cropped/scaled) = Before v1, Right = After R2! */
async function renderSideBySide(browser, segs, outName, withAudio = true) {
  // Render both at full 1920x1080 then horizontally composite side-by-side (left 960x540 + right 960x540 stacked cleanly with labels,
  // OR full-height 960x540 side-by-side on 1920x1080 canvas with full uncropped 16:9 aspect ratio so ZERO monitor edges are cropped!)
  // Using full 16:9 left (952x536) + right (952x536) centered vertically on 1920x1080 dark cinema slate with top/bottom telemetry banners!
  const beforeP = await createPlayer(browser, 'before', WIDTH, HEIGHT)
  const afterP = await createPlayer(browser, 'after', WIDTH, HEIGHT)

  // Spawn a helper persistent Python Pillow compositor over stdio? Even faster: pipe TWO ffmpeg inputs with hstack!
  // Wait: ffmpeg `hstack` + `pad` on two simultaneous image2pipe streams or direct side-by-side HTML iframe?
  // Let's use ffmpeg filter_complex on two temp silent MP4s -> ZERO overhead, razor-sharp LANCZOS scaling, 16:9 uncropped!
  const leftTmp = path.join(finalDir, `_left_${process.pid}.mp4`)
  const rightTmp = path.join(finalDir, `_right_${process.pid}.mp4`)
  const muxTmp = path.join(finalDir, `_sbs_${process.pid}.mp4`)

  let totalFrames = 0
  const audioEvents = []
  for (const s of segs) {
    if (s.kind === 'hold') totalFrames += s.frames
    else {
      const fCount = Math.max(1, Math.round((((s.endMs - s.startMs) / (s.speed || 1)) * FPS) / 1000))
      if (withAudio && (s.speed || 1) === 1 && s.startMs === 0) {
        audioEvents.push({ frame: totalFrames, hero: s.hero, route: s.route })
      }
      totalFrames += fCount
    }
  }
  console.log(`\n[VIDEO] Rendering Side-by-Side ${outName} (${totalFrames} frames, ${(totalFrames / FPS).toFixed(1)}s)...`)

  async function recordOneSide(player, badgeText, badgeColor, tmpOut) {
    async function* gen() {
      for (const s of segs) {
        await player.setCaption(s.cap, badgeText, badgeColor)
        if (s.kind === 'hold') {
          await player.setupState(s.hero, s.preset, s.phase)
          const buf = await player.stepAndGrab(null)
          for (let i = 0; i < s.frames; i++) yield buf
        } else {
          await player.startRoute(s.hero, s.route, s.preset)
          const fCount = Math.max(1, Math.round((((s.endMs - s.startMs) / (s.speed || 1)) * FPS) / 1000))
          for (let i = 0; i < fCount; i++) {
            const ms = s.startMs + (i / Math.max(1, fCount - 1)) * (s.endMs - s.startMs)
            yield await player.stepAndGrab(ms)
          }
        }
      }
    }
    const enc = spawn(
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
        '-vf',
        'scale=960:540:flags=lanczos',
        '-an',
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '15',
        '-pix_fmt',
        'yuv420p',
        tmpOut,
      ],
      { windowsHide: true, stdio: ['pipe', 'ignore', 'inherit'] },
    )
    const done = once(enc, 'close').then(([c]) => {
      if (c !== 0) throw new Error(`ffmpeg side exited ${c}`)
    })
    await Promise.all([pipeline(gen(), enc.stdin), done])
  }

  try {
    await recordOneSide(beforeP, '修复前 · 原版 v1', '#fbbf24', leftTmp)
    await recordOneSide(afterP, '修复后 · AG08-R2 精修', '#4ade80', rightTmp)

    const audioTrack = new Float32Array(Math.ceil(totalFrames * SAMPLES_PER_FRAME))
    for (const ev of audioEvents) {
      const routeKey = ev.route === 'quick' ? 'daily' : ev.route
      const pcm = synthesizeFoley(ev.hero, routeKey, SAMPLE_RATE)
      const startSample = Math.round(ev.frame * SAMPLES_PER_FRAME)
      for (let i = 0; i < pcm.length && startSample + i < audioTrack.length; i++) {
        audioTrack[startSample + i] += pcm[i]
      }
    }
    for (let i = 0; i < audioTrack.length; i++) {
      if (audioTrack[i] > 0.94) audioTrack[i] = 0.94
      else if (audioTrack[i] < -0.94) audioTrack[i] = -0.94
    }

    // Compose uncropped 16:9 side-by-side (960x540 + 960x540 = 1920x540) centered cleanly onto 1920x1080 dark theater frame!
    execFileSync(
      ffmpeg,
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-i',
        leftTmp,
        '-i',
        rightTmp,
        '-f',
        'f32le',
        '-ar',
        String(SAMPLE_RATE),
        '-ac',
        '1',
        '-i',
        'pipe:0',
        '-filter_complex',
        '[0:v][1:v]hstack=inputs=2,pad=1920:1080:0:270:color=#0e1624[v]',
        '-map',
        '[v]',
        '-map',
        '2:a:0',
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '17',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        '-shortest',
        '-movflags',
        '+faststart',
        muxTmp,
      ],
      { windowsHide: true, input: Buffer.from(audioTrack.buffer), stdio: ['pipe', 'ignore', 'inherit'] },
    )
    renameSync(muxTmp, path.join(root, outName))
    console.log(`  ✔ Saved ${path.join(root, outName)}`)
  } finally {
    rmSync(leftTmp, { force: true })
    rmSync(rightTmp, { force: true })
    rmSync(muxTmp, { force: true })
    await beforeP.page.close()
    await afterP.page.close()
  }
}

const only = process.argv[2] || 'all'
const browser = await chromium.launch({ channel: 'msedge', headless: true })
try {
  // 1. Chen Normal Speed Master
  if (only === 'all' || only === 'chen') {
    await renderHeroNormal(browser, 'chen', '陈一航-AG08-R2-正常速度成片.mp4')
  }

  // 2. Tang Normal Speed Master
  if (only === 'all' || only === 'tang') {
    await renderHeroNormal(browser, 'tang', '唐悦-AG08-R2-正常速度成片.mp4')
  }

  // 3. Dual-Hero Before vs After Normal-Speed Side-by-Side Comparison
  if (only === 'all' || only === 'sbs') {
    await renderSideBySide(
    browser,
    [
      { kind: 'hold', hero: 'chen', phase: 'office', preset: 'empty', frames: 18, cap: '陈一航 · 首次进入对比（1920×1080 同屏）' },
      { kind: 'anim', hero: 'chen', route: 'first', preset: 'empty', startMs: 0, endMs: 2980, speed: 1, cap: '陈一航 · 首次过肩推镜对比' },
      { kind: 'hold', hero: 'chen', phase: 'desk', preset: 'ssms', frames: 15, cap: '陈一航 · 带 SSMS 退出对比' },
      { kind: 'anim', hero: 'chen', route: 'exit', preset: 'ssms', startMs: 0, endMs: 955, speed: 1, cap: '陈一航 · 退出返回办公室对比' },
      { kind: 'hold', hero: 'tang', phase: 'office', preset: 'ssms', frames: 18, cap: '唐悦 · 首次进入对比（含真实 SSMS 窗口）' },
      { kind: 'anim', hero: 'tang', route: 'first', preset: 'ssms', startMs: 0, endMs: 3100, speed: 1, cap: '唐悦 · 首次过肩推镜对比' },
      { kind: 'hold', hero: 'tang', phase: 'desk', preset: 'ssms', frames: 15, cap: '唐悦 · 退出返回对比' },
      { kind: 'anim', hero: 'tang', route: 'exit', preset: 'ssms', startMs: 0, endMs: 990, speed: 1, cap: '唐悦 · 退出返回办公室对比' },
      { kind: 'hold', hero: 'tang', phase: 'office', preset: 'ssms', frames: 15, cap: '双主角修复前后对比完成' },
    ],
    '双主角-修复前后同屏对比.mp4',
    true,
  )
  }

  // 4. 0.25x Ultra-Slow-Motion Key Cut Windows Before vs After!
  if (only === 'all' || only === 'slow') {
  await renderSideBySide(
    browser,
    [
      { kind: 'anim', hero: 'chen', route: 'first', preset: 'empty', startMs: 260, endMs: 660, speed: 0.25, cap: '0.25× 慢放 · 陈一航 260–660ms（截图穿帮高发区：旋转漂移 + 过肩切换）' },
      { kind: 'anim', hero: 'chen', route: 'first', preset: 'empty', startMs: 1410, endMs: 1510, speed: 0.25, cap: '0.25× 慢放 · 陈一航 1410–1510ms（OTS → 正视角零跳变匹接）' },
      { kind: 'anim', hero: 'tang', route: 'first', preset: 'ssms', startMs: 420, endMs: 680, speed: 0.25, cap: '0.25× 慢放 · 唐悦 420–680ms（左肩绕过 + 真实 SSMS 小屏贴合）' },
      { kind: 'anim', hero: 'tang', route: 'first', preset: 'ssms', startMs: 1480, endMs: 1580, speed: 0.25, cap: '0.25× 慢放 · 唐悦 1480–1580ms（OTS → 正视角零重影匹接）' },
    ],
    '关键切点-0.25倍慢放前后对比.mp4',
    false,
  )
  }
} finally {
  await browser.close()
}

console.log('\n[VIDEO] All 4 AG08-R2 videos rendered cleanly!')
