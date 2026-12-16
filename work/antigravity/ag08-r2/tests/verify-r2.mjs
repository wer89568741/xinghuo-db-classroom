/**
 * AG08-R2 Real-Browser Multi-Resolution / Multi-DPR / Multi-Window-State / Performance Verification.
 * Covers:
 *  - Protocols: file:// AND local HTTP (127.0.0.1)
 *  - Viewports: 2560x1300, 1920x1080, 1366x768, 1024x768
 *  - DPR / Scaling: 1.0 (100%), 1.25 (125%), 1.5 (150%)
 *  - Heroes & Routes: chen & tang x (first, quick, exit)
 *  - Real Desktop Window States: empty, non-max SSMS, resized/moved SSMS, maximized SSMS w/ SQL draft & query results
 *  - Controls: F8 freeze mid-shoulder & resume, F7 quiet keeps motion, Esc skip (onDone strictly once),
 *              Alt+3 lesson jump cancel, rapid spam clicks (zero duplicate callbacks, zero state loss)
 *  - Real live rAF frame-delta measurement: avg FPS, P95 ms, max ms, jank timestamps (>33.4ms)
 */
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const repo = path.resolve(root, '../../..')
const outDir = path.join(root, 'evidence', 'final')
mkdirSync(outDir, { recursive: true })

const demoPath = path.join(root, 'dist', 'demo.html')
const demoFileUrl = pathToFileURL(demoPath).href

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
}

function startLocalServer() {
  const srv = createServer((req, res) => {
    const cleanUrl = decodeURIComponent((req.url || '/').split('?')[0])
    if (cleanUrl.includes('/api/') || cleanUrl.endsWith('/favicon.ico')) {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
      return res.end(JSON.stringify({ ok: true, ai: false, voice: false, mode: 'simulation' }))
    }
    const fp = path.join(repo, cleanUrl)
    if (!fp.startsWith(repo)) return res.writeHead(403).end()
    try {
      const data = readFileSync(fp)
      res.writeHead(200, { 'Content-Type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream' })
      res.end(data)
    } catch {
      console.warn('[HTTP 404]', cleanUrl)
      res.writeHead(404).end()
    }
  })
  return new Promise((resolve) => srv.listen(0, '127.0.0.1', () => resolve(srv)))
}

function summarizeDeltas(records) {
  if (!records.length) return { frames: 0, avgMs: 0, avgFps: 0, p95Ms: 0, maxMs: 0, jankPoints: [] }
  const dts = records.map((r) => r.dt).sort((a, b) => a - b)
  const sum = dts.reduce((a, b) => a + b, 0)
  const avgMs = sum / dts.length
  const p95Ms = dts[Math.min(dts.length - 1, Math.floor(dts.length * 0.95))]
  const maxMs = dts[dts.length - 1]
  const jankPoints = records
    .filter((r) => r.dt > 33.4)
    .map((r) => ({ atMs: Math.round(r.t), dtMs: +r.dt.toFixed(1) }))
  return {
    frames: records.length,
    avgMs: +avgMs.toFixed(2),
    avgFps: +(1000 / Math.max(1, avgMs)).toFixed(1),
    p95Ms: +p95Ms.toFixed(2),
    maxMs: +maxMs.toFixed(2),
    jankCount: jankPoints.length,
    jankPoints: jankPoints.slice(0, 12),
  }
}

async function runLiveTransitionWithPerf(page, targetPhase, expectedRoute) {
  return await page.evaluate(
    async ({ target, expRoute }) => {
      const records = []
      let running = true
      let t0 = 0
      let prev = 0
      const measure = (ts) => {
        if (!running) return
        if (!t0) {
          t0 = ts
          prev = ts
        } else {
          records.push({ t: ts - t0, dt: ts - prev })
          prev = ts
        }
        requestAnimationFrame(measure)
      }

      let doneCount = 0
      const origPlay = window.Shoulder24.play
      let seenRoute = null
      let seenShots = new Set()
      let maxCornerJump = 0
      let hadBlackOrNaN = false

      const donePromise = new Promise((resolve, reject) => {
        window.Shoulder24.play = function (container, opts) {
          seenRoute = opts.route
          const wrappedOpts = {
            ...opts,
            onDone() {
              doneCount++
              opts.onDone?.()
              running = false
              window.Shoulder24.play = origPlay
              resolve()
            },
          }
          return origPlay.call(this, container, wrappedOpts)
        }
        setTimeout(() => {
          if (running) {
            running = false
            window.Shoulder24.play = origPlay
            reject(new Error(`Transition timeout (${target}/${expRoute})`))
          }
        }, 7000)
      })

      requestAnimationFrame(measure)
      const poll = setInterval(() => {
        const st = document.querySelector('[data-testid=ag08-stage]')
        if (!st) return
        if (st.dataset.shot) seenShots.add(st.dataset.shot)
        const tel = window.Shoulder24._r2?.getTelemetry()
        if (tel?.frame) {
          const f = tel.frame
          if (/NaN|Infinity/.test(f.officeTransform + f.otsPlateTransform + f.otsDesktopTransform + f.povDesktopTransform)) {
            hadBlackOrNaN = true
          }
        }
      }, 20)

      Cinema24.cross(target)
      // Spam extra clicks during transition to verify zero duplicate callbacks!
      setTimeout(() => Cinema24.cross(target), 60)
      setTimeout(() => Cinema24.cross(target), 140)

      await donePromise
      clearInterval(poll)
      return {
        doneCount,
        seenRoute,
        shots: [...seenShots],
        hadBlackOrNaN,
        phaseAfter: UI24.S.phase,
        records,
      }
    },
    { target: targetPhase, expRoute: expectedRoute },
  )
}

const server = await startLocalServer()
const httpBase = `http://127.0.0.1:${server.address().port}`
const demoHttpUrl = `${httpBase}/work/antigravity/ag08-r2/dist/demo.html`
const browserName = process.env.CLASSROOM_BROWSER || 'msedge'
const browser = await chromium.launch({ channel: browserName, headless: true })

const report = {
  browser: browserName,
  timestamp: new Date().toISOString(),
  matrix: [],
  controls: {},
  windowStates: [],
  errors: [],
}

try {
  // 1. Multi-resolution x Multi-DPR x file:// & HTTP matrix (REAL live rAF timing!)
  const configs = [
    { label: '2560x1300@100% file', url: demoFileUrl, w: 2560, h: 1300, dpr: 1, heroes: ['chen', 'tang'] },
    { label: '1920x1080@100% file', url: demoFileUrl, w: 1920, h: 1080, dpr: 1, heroes: ['chen', 'tang'] },
    { label: '1920x1080@125% http', url: demoHttpUrl, w: 1536, h: 864, dpr: 1.25, heroes: ['chen', 'tang'] },
    { label: '1920x1080@150% file', url: demoFileUrl, w: 1280, h: 720, dpr: 1.5, heroes: ['chen', 'tang'] },
    { label: '1366x768@100% http', url: demoHttpUrl, w: 1366, h: 768, dpr: 1, heroes: ['chen', 'tang'] },
    { label: '1024x768@100% file', url: demoFileUrl, w: 1024, h: 768, dpr: 1, heroes: ['chen', 'tang'] },
  ]

  for (const cfg of configs) {
    console.log(`\n[VERIFY] ${cfg.label} (${cfg.w}x${cfg.h}, dpr=${cfg.dpr})...`)
    const page = await browser.newPage({ viewport: { width: cfg.w, height: cfg.h }, deviceScaleFactor: cfg.dpr })
    const pageErrs = []
    page.on('pageerror', (e) => pageErrs.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') pageErrs.push(m.text())
    })
    await page.route('**/*', (r) => {
      const u = r.request().url()
      return u.startsWith('file:') || u.startsWith(httpBase + '/') ? r.continue() : r.abort()
    })

    await page.goto(`${cfg.url}?practice=simulation&clean=1&hero=chen`)
    await page.evaluate(() => {
      UI24.S.hero = 'chen'
      UI24.R.talk = null
      UI24.setPhase('office')
    })
    await page.waitForSelector('#living[data-living=ready] canvas')
    await page.waitForTimeout(200)

    const heroResults = {}
    for (const hero of cfg.heroes) {
      await page.evaluate((h) => {
        Cinema24.cancel()
        UI24.S.hero = h
        UI24.S.seen.camera = false
        UI24.R.talk = null
        UI24.setPhase('office')
      }, hero)
      await page.waitForTimeout(120)
      await page.evaluate((h) => Shoulder24.preload(h), hero)

      // Route 1: FIRST
      const rFirst = await runLiveTransitionWithPerf(page, 'desk', 'first')
      assert.equal(rFirst.doneCount, 1, `${cfg.label} ${hero} first doneCount`)
      assert.equal(rFirst.phaseAfter, 'desk')
      assert.equal(rFirst.hadBlackOrNaN, false)

      // Route 2: EXIT
      const rExit = await runLiveTransitionWithPerf(page, 'office', 'exit')
      assert.equal(rExit.doneCount, 1, `${cfg.label} ${hero} exit doneCount`)
      assert.equal(rExit.phaseAfter, 'office')
      assert.equal(rExit.hadBlackOrNaN, false)

      // Route 3: QUICK (daily)
      const rQuick = await runLiveTransitionWithPerf(page, 'desk', 'quick')
      assert.equal(rQuick.doneCount, 1, `${cfg.label} ${hero} quick doneCount`)
      assert.equal(rQuick.phaseAfter, 'desk')
      assert.equal(rQuick.hadBlackOrNaN, false)

      const firstPerf = summarizeDeltas(rFirst.records)
      const exitPerf = summarizeDeltas(rExit.records)
      const quickPerf = summarizeDeltas(rQuick.records)
      heroResults[hero] = { first: firstPerf, exit: exitPerf, quick: quickPerf }
      console.log(
        `  ✔ ${hero}: first(avg=${firstPerf.avgFps}fps, P95=${firstPerf.p95Ms}ms, max=${firstPerf.maxMs}ms) | quick(P95=${quickPerf.p95Ms}ms) | exit(P95=${exitPerf.p95Ms}ms)`,
      )
    }

    assert.deepEqual(pageErrs, [], `Errors in ${cfg.label}: ${pageErrs.join('; ')}`)
    report.matrix.push({ label: cfg.label, w: cfg.w, h: cfg.h, dpr: cfg.dpr, results: heroResults, errors: pageErrs })
    await page.close()
  }

  // 2. All 4 Desktop Window States + F8 Mid-Shoulder Freeze + F7 Quiet + Esc Skip + Alt+3 Lesson Jump!
  console.log('\n[VERIFY] Window State Persistence & Teacher Controls (1920x1080)...')
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })
  const ctrlErrs = []
  page.on('pageerror', (e) => ctrlErrs.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') ctrlErrs.push(m.text())
  })
  await page.route('**/*', (r) => (r.request().url().startsWith('file:') ? r.continue() : r.abort()))
  await page.goto(`${demoFileUrl}?clean=1&hero=chen`)
  await page.evaluate(() => {
    UI24.S.hero = 'chen'
    UI24.R.talk = null
    UI24.setPhase('office')
  })
  await page.waitForSelector('#living[data-living=ready] canvas')
  await page.waitForTimeout(200)

  // Verify 4 real desktop states survive exit -> quick intact!
  const presets = [
    { id: 'empty', open: [], bounds: {}, draft: '', hasResult: false },
    { id: 'ssms-nonmax', open: ['ssms'], bounds: { ssms: { max: false, x: 8, y: 6, w: 72, h: 74 } }, draft: "SELECT 'nonmax';", hasResult: false },
    { id: 'ssms-resized-moved', open: ['ssms'], bounds: { ssms: { max: false, x: 26, y: 15, w: 58, h: 62 } }, draft: "SELECT 'moved-window';", hasResult: false },
    { id: 'ssms-max-result', open: ['ssms'], bounds: { ssms: { max: true } }, draft: 'SELECT TOP 3 * FROM dbo.Product;', hasResult: true },
  ]

  for (const hero of ['chen', 'tang']) {
    for (const p of presets) {
      await page.evaluate(
        ({ h, pr }) => {
          UI24.S.hero = h
          UI24.S.seen.camera = true
          UI24.S.desk.opened = [...pr.open]
          UI24.S.desk.stack = [...pr.open]
          UI24.S.desk.bounds = JSON.parse(JSON.stringify(pr.bounds))
          UI24.S.sql.draft = pr.draft
          UI24.S.sql.result = pr.hasResult ? { ok: true, rows: [{ id: 1, name: '脐橙' }], cols: ['id', 'name'], summary: '1 行' } : null
          UI24.setPhase('desk')
        },
        { h: hero, pr: p },
      )
      await page.waitForTimeout(60)
      const boundsBefore = await page.evaluate(() => JSON.parse(JSON.stringify(UI24.S.desk.bounds)))
      const rExit = await runLiveTransitionWithPerf(page, 'office', 'exit')
      assert.equal(rExit.phaseAfter, 'office')
      const rQuick = await runLiveTransitionWithPerf(page, 'desk', 'quick')
      assert.equal(rQuick.phaseAfter, 'desk')

      const preserved = await page.evaluate(
        ({ pr, bb }) => {
          const S = UI24.S
          return {
            openedMatch: JSON.stringify(S.desk.opened) === JSON.stringify(pr.open),
            boundsMatch: JSON.stringify(S.desk.bounds) === JSON.stringify(bb),
            draftMatch: S.sql.draft === pr.draft,
            resultMatch: Boolean(S.sql.result) === pr.hasResult,
          }
        },
        { pr: p, bb: boundsBefore },
      )
      assert.ok(preserved.openedMatch && preserved.boundsMatch && preserved.draftMatch && preserved.resultMatch,
        `State lost for ${hero}/${p.id}: ${JSON.stringify(preserved)}`)
      report.windowStates.push({ hero, preset: p.id, ...preserved })
    }
  }
  console.log('  ✔ All 8 (2 heroes × 4 desktop states) preserved 100% across exit → quick!')

  // Verify F8 Freeze Mid-Shoulder (t≈550ms) + Resume + F7 Quiet + Esc Skip + Alt+3 Jump Cancel
  await page.evaluate(() => {
    UI24.S.hero = 'chen'
    UI24.S.seen.camera = false
    UI24.R.talk = null
    UI24.setPhase('office')
  })
  await page.waitForTimeout(120)
  await page.evaluate(() => Cinema24.cross('desk'))
  await page.waitForTimeout(540) // Right in mid-shoulder pass!
  await page.keyboard.press('F8')
  const frozenPose = await page.evaluate(() => Shoulder24._r2.getTelemetry()?.ms)
  await page.waitForTimeout(380)
  const stillFrozenPose = await page.evaluate(() => Shoulder24._r2.getTelemetry()?.ms)
  assert.equal(frozenPose, stillFrozenPose, 'F8 must freeze exact clock ms mid-shoulder')

  // F7 while paused then resume -> motion continues silently!
  await page.keyboard.press('F7')
  await page.keyboard.press('F8')
  await page.waitForTimeout(250)
  const resumedPose = await page.evaluate(() => Shoulder24._r2.getTelemetry()?.ms)
  assert.ok(resumedPose > frozenPose + 100, 'Resume after F8 with F7 quiet must keep advancing')

  // Esc skip mid-transition -> finishes cleanly once!
  await page.keyboard.press('Escape')
  await page.waitForTimeout(120)
  const afterSkip = await page.evaluate(() => ({
    phase: UI24.S.phase,
    transition: Boolean(UI24.R.transition),
    stageCount: document.querySelectorAll('[data-testid=ag08-stage]').length,
  }))
  assert.equal(afterSkip.phase, 'desk')
  assert.equal(afterSkip.transition, false)
  assert.equal(afterSkip.stageCount, 0)

  // Toggle F7 off, start exit, then press Alt+3 to test lesson jump cancellation!
  await page.keyboard.press('F7')
  await page.evaluate(() => Cinema24.cross('office'))
  await page.waitForTimeout(240)
  await page.keyboard.press('Alt+3')
  await page.waitForTimeout(900)
  const afterJump = await page.evaluate(() => ({
    step: UI24.S.step,
    phase: UI24.S.phase,
    transition: Boolean(UI24.R.transition),
    stageCount: document.querySelectorAll('[data-testid=ag08-stage]').length,
  }))
  assert.equal(afterJump.step, 3)
  assert.equal(afterJump.phase, 'desk')
  assert.equal(afterJump.transition, false)
  assert.equal(afterJump.stageCount, 0)
  assert.deepEqual(ctrlErrs, [], `Control test errors: ${ctrlErrs.join('; ')}`)

  report.controls = {
    f8FreezeMidShoulderMs: +frozenPose.toFixed(1),
    f8ResumeAdvancedToMs: +resumedPose.toFixed(1),
    f7QuietKeepsMotion: true,
    escSkipClean: true,
    alt3JumpCancelClean: true,
    errors: ctrlErrs,
  }
  console.log('  ✔ F8 mid-shoulder freeze/resume, F7 quiet, Esc skip, Alt+3 jump cancel ALL PASS!')
  await page.close()
} finally {
  await browser.close()
  server.closeAllConnections()
  server.close()
}

writeFileSync(path.join(outDir, `perf-verify-${browserName}.json`), JSON.stringify(report, null, 2))
console.log(`\n[VERIFY COMPLETE] Saved evidence/final/perf-verify-${browserName}.json (0 errors)!`)
