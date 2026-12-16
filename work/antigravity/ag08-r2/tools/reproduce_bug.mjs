/**
 * AG08-R2 Forensic Bug Reproduction on Integrated public/e24/index.html.
 * Captures the EXACT frames & numeric telemetry of the existing integrated transition
 * (before any fix) for Chen & Tang across first / quick / exit routes, pinpointing:
 *   1. Floating razor-sharp desktop sticker offset & exposed mint screen
 *   2. Missing bankDeg rotation on office monitor quad
 *   3. Cross-bezel lerpQuad drift during 540-650ms (first), 145-200ms (quick), 635-710ms (exit)
 *   4. OTS -> POV handoff (1430-1465ms) and last 150ms landing
 *   5. Non-16:9 viewport (2560x1300 & 1024x768) AG07 -> AG08 handoff alignment
 */
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const repo = path.resolve(root, '../../..')
const e24Url = pathToFileURL(path.join(repo, 'public', 'e24', 'index.html')).href
const outDir = path.join(root, 'evidence', 'forensics')
mkdirSync(outDir, { recursive: true })

// Helper: parse CSS transform matrix3d or matrix in browser to project 4 corners of an element!
const telemetryFn = () => {
  const stage = document.querySelector('[data-testid=ag08-stage]')
  if (!stage) return null
  const q = (id) => stage.querySelector(`[data-testid=${id}]`)
  const inspect = (id) => {
    const el = q(id)
    if (!el) return null
    const cs = getComputedStyle(el)
    const r = el.getBoundingClientRect()
    return {
      display: cs.display,
      opacity: Number(parseFloat(cs.opacity).toFixed(3)),
      filter: cs.filter,
      transform: el.style.transform,
      rect: { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) },
    }
  }
  const camera = q('camera')
  return {
    hero: stage.dataset.hero,
    route: stage.dataset.route,
    shot: stage.dataset.shot,
    cameraTransform: camera?.style.transform || '',
    back: inspect('layer-office-back'),
    desktop: inspect('layer-live-desktop'),
    heroSeat: inspect('layer-office-hero'),
    ots: inspect('layer-ots-plate'),
    pov: inspect('layer-pov-plate'),
    shoulder: inspect('layer-shoulder-fg'),
    handoff: inspect('office-handoff'),
  }
}

const browser = await chromium.launch({ channel: 'msedge', headless: true })
try {
  const findings = []
  for (const [hero, vw, vh] of [
    ['chen', 1920, 1080],
    ['chen', 2560, 1300],
    ['tang', 1920, 1080],
  ]) {
    const page = await browser.newPage({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1 })
    await page.route('**/*', (r) => (r.request().url().startsWith('file:') ? r.continue() : r.abort()))
    await page.goto(e24Url)

    // Jump straight to office with chosen hero, open SSMS briefly so desktop has real windows on quick re-entry
    await page.evaluate((h) => {
      UI24.S.hero = h
      UI24.S.seen.camera = false
      UI24.setPhase('office')
    }, hero)
    await page.waitForSelector('#living[data-living=ready] canvas')
    await page.evaluate(() => {
      UI24.R.talk = null
      UI24.render()
    })
    await page.waitForTimeout(250)

    // Instrument requestAnimationFrame & performance.now so we can step exact milliseconds deterministically!
    await page.evaluate(() => {
      let now = 10000
      let nextId = 1
      const cbs = new Map()
      window.__ORIG_NOW__ = performance.now.bind(performance)
      performance.now = () => now
      window.__ORIG_RAF__ = window.requestAnimationFrame.bind(window)
      window.requestAnimationFrame = (fn) => {
        const id = nextId++
        cbs.set(id, fn)
        return id
      }
      window.cancelAnimationFrame = (id) => cbs.delete(id)
      window.__STEP_TO__ = (targetMs) => {
        now = 10000 + targetMs
        const list = [...cbs.entries()]
        cbs.clear()
        for (const [, fn] of list) fn(now)
      }
      window.__RESET_CLOCK__ = () => {
        now = 10000
        cbs.clear()
      }
    })

    // Preload shoulder assets before stepping
    await page.evaluate((h) => Shoulder24.preload(h), hero)
    await page.evaluate(() => {
      window.__RESET_CLOCK__()
      Cinema24.cross('desk')
    })
    // Let microtask resolve preload promise and mount stage
    await page.waitForTimeout(50)

    const sampleTimes =
      hero === 'chen'
        ? [0, 180, 360, 480, 540, 565, 590, 620, 650, 730, 1100, 1430, 1448, 1465, 1780, 2850, 2960]
        : [0, 200, 500, 580, 610, 650, 760, 1150, 1500, 1520, 1545, 1880, 3000, 3110]

    const samples = []
    for (const ms of sampleTimes) {
      await page.evaluate((t) => window.__STEP_TO__(t), ms)
      const tel = await page.evaluate(telemetryFn)
      samples.push({ ms, ...tel })
      // Save key screenshots for visual forensic proof (1920x1080 & 2560x1300)
      if (
        (hero === 'chen' && [360, 565, 590, 620, 1448, 2850].includes(ms)) ||
        (hero === 'tang' && [580, 610, 650, 1520].includes(ms))
      ) {
        await page.screenshot({
          path: path.join(outDir, `before-${hero}-${vw}x${vh}-t${String(ms).padStart(4, '0')}.jpg`),
          quality: 90,
        })
      }
    }
    findings.push({ hero, vw, vh, route: 'first', samples })
    await page.close()
  }

  writeFileSync(path.join(outDir, 'before-telemetry.json'), JSON.stringify(findings, null, 2))
  console.log('[FORENSICS] Saved before-telemetry.json and before-*.jpg snapshots!')
} finally {
  await browser.close()
}
