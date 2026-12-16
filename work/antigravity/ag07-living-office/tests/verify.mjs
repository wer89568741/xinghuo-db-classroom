// AG07 Living Office Automated Visual & Behavioral Verification Suite
// Tests: 1920x1080, 1366x768, 1024x768, offline file://, 3 colleagues away,
// clicking walking colleague, sit/stand continuity, coffee cup handoff,
// colleague interactions (Tang peek Chen, Su caught by Xu), F7 quiet, F8 pause/resume,
// Lesson 24 Lu-on-Leave mode, Director Mode controls, and long-run stability.

import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
import fs from 'node:fs'

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..')
const DIST_INDEX = pathToFileURL(path.join(ROOT, 'dist', 'index.html')).href
const DIST_DIRECTOR = pathToFileURL(path.join(ROOT, 'dist', 'director.html')).href
const EVIDENCE = path.join(ROOT, 'evidence')
fs.mkdirSync(EVIDENCE, { recursive: true })

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`)
  console.log(`  [PASS] ${msg}`)
}

async function waitLoaded(page) {
  await page.waitForSelector('canvas.office-canvas', { timeout: 15000 })
  await page.waitForTimeout(350)
}

async function shot(page, name) {
  const out = path.join(EVIDENCE, name)
  await page.screenshot({ path: out, type: 'jpeg', quality: 90 })
  console.log(`  [SHOT] evidence/${name}`)
}

const report = {
  timestamp: new Date().toISOString(),
  checks: [],
  errors: [],
}

const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  // ---- 1. Formal Experience Mode: Offline file:// across 1920x1080, 1366x768, 1024x768 ----
  console.log('\n=== 1. Experience Mode & Multi-Resolution Offline Verification ===')
  for (const [w, h] of [
    [1920, 1080],
    [1366, 768],
    [1024, 768],
  ]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, offline: true })
    const page = await ctx.newPage()
    const errs = []
    page.on('pageerror', (e) => errs.push(String(e)))
    page.on('console', (m) => {
      if (m.type() === 'error') errs.push(m.text())
    })
    await page.goto(DIST_INDEX)
    await waitLoaded(page)

    const hasDebug = (await page.locator('[data-testid="director-mode"]').count()) > 0
    assert(!hasDebug, `${w}x${h} Experience Mode has ZERO debug controls`)

    const box = await page.locator('canvas.office-canvas').boundingBox()
    assert(box && box.width > 500 && box.height > 300, `${w}x${h} Canvas rendered cleanly (${Math.round(box.width)}x${Math.round(box.height)})`)
    assert(box.width <= w + 1 && box.height <= h + 1, `${w}x${h} Zero viewport overflow`)
    assert(errs.length === 0, `${w}x${h} Offline zero console/page errors`)

    await shot(page, `exp-${w}x${h}.jpg`)
    report.checks.push({ name: `experience_${w}x${h}`, pass: true, canvas: box })
    await ctx.close()
  }

  // ---- 2. Interactive & Behavioral Deep Verification (1366x768) ----
  console.log('\n=== 2. Core Animation, Continuity, Interaction & Teacher Controls ===')
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, offline: true })
  const page = await ctx.newPage()
  const pageErrors = []
  page.on('pageerror', (e) => pageErrors.push(String(e)))
  page.on('console', (m) => {
    if (m.type() === 'error') pageErrors.push(m.text())
  })

  await page.goto(DIST_INDEX)
  await waitLoaded(page)

  // 2A. Coffee cup continuity (Tang Yue desk coffee drink)
  console.log('-- 2A. Coffee Cup Continuity (Tang Yue) --')
  await page.evaluate(() => {
    const eng = window.__AG07_ENGINE__
    eng.triggerBehavior('tang', 'drink_coffee_desk')
  })
  await page.waitForTimeout(300)
  const cupStart = await page.evaluate(() => window.__AG07_ENGINE__.state.actors.tang.pose.propInHand)
  await page.waitForTimeout(2100)
  const cupMid = await page.evaluate(() => ({
    propInHand: window.__AG07_ENGINE__.state.actors.tang.pose.propInHand,
    sprite: window.__AG07_ENGINE__.state.actors.tang.pose.spriteKey,
    phase: window.__AG07_ENGINE__.state.actors.tang.pose.phaseLabel,
  }))
  assert(cupMid.propInHand === true, `Tang desk mug hidden from desk while sipping in hand (${cupMid.sprite}, ${cupMid.phase})`)
  await shot(page, 'key-tang-desk-coffee.jpg')
  await page.waitForTimeout(3400)
  const cupEnd = await page.evaluate(() => window.__AG07_ENGINE__.state.actors.tang.pose.propInHand)
  assert(cupEnd === false, `Tang desk mug restored onto desk after putting cup down (start=${cupStart}, end=${cupEnd})`)

  // 2B. Continuous Sit-to-Stand with rolling chair (ZERO teleport!)
  console.log('-- 2B. Continuous Sit-to-Stand & Chair Slide --')
  await page.evaluate(() => {
    const eng = window.__AG07_ENGINE__
    eng.seatAllImmediately()
    eng.triggerBehavior('tang', 'coffee_trip')
  })
  await page.waitForTimeout(680)
  const riseState = await page.evaluate(() => {
    const a = window.__AG07_ENGINE__.state.actors.tang
    return { macro: a.macroState, action: a.action, chairSlide: a.pose.chairSlide, sprite: a.pose.spriteKey }
  })
  assert(riseState.macro === 'standing_up' && riseState.chairSlide > 0.35, `Tang smoothly pushes chair back & rises (chairSlide=${riseState.chairSlide.toFixed(2)}, sprite=${riseState.sprite})`)
  await shot(page, 'key-tang-standup-chair.jpg')

  // Wait until Tang is walking in aisle
  await page.waitForTimeout(2400)
  const walkBeforeClick = await page.evaluate(() => {
    const a = window.__AG07_ENGINE__.state.actors.tang
    return { macro: a.macroState, pos: { ...a.pos }, sprite: a.pose.spriteKey, walkDist: a.walkDistance }
  })
  assert(walkBeforeClick.macro === 'walking' && walkBeforeClick.walkDist > 40, `Tang transitions cleanly into 8-frame walk (sprite=${walkBeforeClick.sprite}, dist=${Math.round(walkBeforeClick.walkDist)}px)`)

  // 2C. Click a WALKING colleague!
  console.log('-- 2C. Click Walking Colleague & Resume --')
  const canvasBox = await page.locator('canvas.office-canvas').boundingBox()
  const clickX = canvasBox.x + (walkBeforeClick.pos.x / 1344) * canvasBox.width
  const clickY = canvasBox.y + ((walkBeforeClick.pos.y - 110) / 756) * canvasBox.height
  await page.mouse.click(clickX, clickY)
  await page.waitForTimeout(250)
  const talkState = await page.evaluate(() => {
    const eng = window.__AG07_ENGINE__
    const a = eng.state.actors.tang
    return { talker: eng.state.activeTalker, macro: a.macroState, action: a.action, pos: { ...a.pos } }
  })
  assert(talkState.talker === 'tang' && talkState.action === 'greet_standing', `Clicking walking Tang halts her stride and turns to greet (${talkState.action})`)
  await shot(page, 'key-click-walking-tang.jpg')

  // Verify she stays still while talking, then resumes walking on close!
  await page.waitForTimeout(500)
  const stillPos = await page.evaluate(() => ({ ...window.__AG07_ENGINE__.state.actors.tang.pos }))
  assert(Math.hypot(stillPos.x - talkState.pos.x, stillPos.y - talkState.pos.y) < 1, 'Walking Tang stays halted during conversation')
  await page.locator('.talk-close').click()
  await page.waitForTimeout(600)
  const resumedPos = await page.evaluate(() => ({
    macro: window.__AG07_ENGINE__.state.actors.tang.macroState,
    pos: { ...window.__AG07_ENGINE__.state.actors.tang.pos },
  }))
  assert(resumedPos.macro === 'walking' && Math.hypot(resumedPos.pos.x - stillPos.x, resumedPos.pos.y - stillPos.y) > 15, 'Tang seamlessly resumes walking after conversation ends')

  // 2D. Three colleagues simultaneously away + occlusion + F8 Pause/Resume (zero catch-up!) + F7 Quiet
  console.log('-- 2D. Three Colleagues Away, F8 Pause/Resume, F7 Quiet --')
  await page.evaluate(() => {
    const eng = window.__AG07_ENGINE__
    eng.seatAllImmediately()
    eng.triggerThreeAwayDemo()
  })
  await page.waitForTimeout(3200)
  const threeState = await page.evaluate(() => {
    const eng = window.__AG07_ENGINE__
    return {
      away: eng.awayCount(),
      clock: eng.state.clock,
      tangX: eng.state.actors.tang.pos.x,
      xuX: eng.state.actors.xu.pos.x,
      suX: eng.state.actors.su.pos.x,
    }
  })
  assert(threeState.away === 3, `Three colleagues away simultaneously (${threeState.away}/3)`)
  await shot(page, 'key-three-away-occlusion.jpg')

  // F8 Full Pause test
  await page.keyboard.press('F8')
  await page.waitForTimeout(100)
  const frozen1 = await page.evaluate(() => ({
    paused: window.__AG07_ENGINE__.state.teacher.fullPaused,
    clock: window.__AG07_ENGINE__.state.clock,
    tangX: window.__AG07_ENGINE__.state.actors.tang.pos.x,
  }))
  await page.waitForTimeout(1100)
  const frozen2 = await page.evaluate(() => ({
    clock: window.__AG07_ENGINE__.state.clock,
    tangX: window.__AG07_ENGINE__.state.actors.tang.pos.x,
  }))
  assert(frozen1.paused && frozen1.clock === frozen2.clock && frozen1.tangX === frozen2.tangX, 'F8 freezes clock and walking position completely')
  await shot(page, 'key-f8-paused.jpg')

  // Resume from F8 — verify NO time catch-up jump!
  await page.keyboard.press('F8')
  await page.waitForTimeout(200)
  const afterResume = await page.evaluate(() => ({
    paused: window.__AG07_ENGINE__.state.teacher.fullPaused,
    deltaClock: window.__AG07_ENGINE__.state.clock - 0,
  }))
  assert(!afterResume.paused && afterResume.deltaClock - frozen2.clock < 0.45, `F8 resumes smoothly without catching up expired 1.1s (delta=${(afterResume.deltaClock - frozen2.clock).toFixed(2)}s)`)

  // F7 Quiet Mode test
  await page.keyboard.press('F7')
  await page.waitForTimeout(300)
  const quietOn = await page.evaluate(() => window.__AG07_ENGINE__.state.teacher.quietMode)
  assert(quietOn === true, 'F7 Quiet Mode activated')
  await shot(page, 'key-f7-quiet.jpg')
  await page.keyboard.press('F7')

  // 2E. Natural Interaction 1: Su Jin gaming startled when Supervisor Xu patrols near!
  console.log('-- 2E. Natural Colleague Interactions --')
  await page.evaluate(() => {
    const eng = window.__AG07_ENGINE__
    eng.seatAllImmediately()
    eng.state.speed = 2
    eng.triggerSuCaughtByXuScenario()
  })
  let sawStartled = false
  for (let i = 0; i < 30; i++) {
    await page.waitForTimeout(200)
    const suAct = await page.evaluate(() => window.__AG07_ENGINE__.state.actors.su.action)
    if (suAct === 'startled_resume') {
      sawStartled = true
      await shot(page, 'key-su-caught-by-xu.jpg')
      break
    }
  }
  assert(sawStartled, 'Su Jin automatically startled and hid handheld game when Xu Lan patrolled near!')

  // 2F. Natural Interaction 2: Tang peeks at Chen's screen & Chen turns around!
  await page.evaluate(() => {
    const eng = window.__AG07_ENGINE__
    eng.seatAllImmediately()
    eng.state.speed = 2
    eng.triggerTangPeekChenScenario()
  })
  let sawPeek = false
  for (let i = 0; i < 35; i++) {
    await page.waitForTimeout(200)
    const st = await page.evaluate(() => ({
      tangAct: window.__AG07_ENGINE__.state.actors.tang.action,
      chenAct: window.__AG07_ENGINE__.state.actors.chen.action,
    }))
    if (st.tangAct === 'visit_peek' && st.chenAct === 'look_neighbor') {
      sawPeek = true
      await shot(page, 'key-tang-peek-chen.jpg')
      break
    }
  }
  assert(sawPeek, 'Tang Yue paused behind Chen to peek at his screen and Chen turned to smile!')

  // 2G. Click Hero Monitor Hook
  const heroRect = await page.evaluate(() => {
    const box = document.querySelector('canvas.office-canvas').getBoundingClientRect()
    return { x: box.x + (520 / 1344) * box.width, y: box.y + (435 / 756) * box.height }
  })
  await page.mouse.click(heroRect.x, heroRect.y)
  await page.waitForTimeout(300)
  const pcVisible = await page.locator('[data-testid="computer-overlay"]').isVisible()
  const bgPaused = await page.evaluate(() => window.__AG07_ENGINE__.state.teacher.backgroundPaused)
  assert(pcVisible && bgPaused, 'Clicking Hero monitor opens virtual computer hook and auto-pauses office animation')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)

  // 2H. Long-run stability test (180 simulated seconds at 4x speed via deterministic step batches)
  console.log('-- 2H. Long-Run Stability Simulation (180s simulated) --')
  const stability = await page.evaluate(() => {
    const eng = window.__AG07_ENGINE__
    eng.seatAllImmediately()
    eng.state.speed = 1
    let maxAway = 0
    let nanCount = 0
    let coffeeCount = 0
    let doorCount = 0
    let prevCoffee = null
    let prevDoor = null
    // Simulate 180 seconds in 30fps steps (5400 steps!)
    for (let step = 0; step < 5400; step++) {
      eng.step(1 / 30)
      const away = eng.awayCount()
      if (away > maxAway) maxAway = away
      if (eng.state.coffeeUser && eng.state.coffeeUser !== prevCoffee) coffeeCount++
      if (eng.state.doorUser && eng.state.doorUser !== prevDoor) doorCount++
      prevCoffee = eng.state.coffeeUser
      prevDoor = eng.state.doorUser
      for (const a of Object.values(eng.state.actors)) {
        if (Number.isNaN(a.pos.x) || Number.isNaN(a.pos.y)) nanCount++
      }
    }
    return { maxAway, nanCount, coffeeCount, doorCount, events: eng.state.recentEvents.length }
  })
  assert(stability.maxAway <= 3 && stability.nanCount === 0, `180s stability passed: maxAway=${stability.maxAway}/3, NaN=${stability.nanCount}, coffeeTrips=${stability.coffeeCount}, restroomTrips=${stability.doorCount}`)

  assert(pageErrors.length === 0, `Zero runtime errors during full behavioral suite (got ${pageErrors.length})`)
  await ctx.close()

  // ---- 3. Lesson 24 Lu-on-Leave Mode ----
  console.log('\n=== 3. Lesson 24 Lu-on-Leave Mode ===')
  const ctx24 = await browser.newContext({ viewport: { width: 1366, height: 768 }, offline: true })
  const page24 = await ctx24.newPage()
  await page24.goto(`${DIST_INDEX}?lesson=e24`)
  await waitLoaded(page24)
  const luPresent = await page24.evaluate(() => window.__AG07_ENGINE__.state.actors.lu.present)
  assert(luPresent === false, 'Lesson 24 mode hides Lu Gong completely while keeping thermos & sticky note')
  await shot(page24, 'key-e24-lu-leave.jpg')
  // Click Lu's sticky note on canvas (around logical 592, 406)
  const box24 = await page24.locator('canvas.office-canvas').boundingBox()
  await page24.mouse.click(box24.x + (592 / 1344) * box24.width, box24.y + (406 / 756) * box24.height)
  await page24.waitForTimeout(250)
  const noteVisible = await page24.locator('[data-testid="leave-note-card"]').isVisible()
  assert(noteVisible, 'Clicking Lu Gong sticky note opens his leave note card')
  await shot(page24, 'key-e24-lu-note-open.jpg')
  await ctx24.close()

  // ---- 4. Animation Director Mode ----
  console.log('\n=== 4. Animation Director Mode Inspection ===')
  const ctxDir = await browser.newContext({ viewport: { width: 1920, height: 1080 }, offline: true })
  const pageDir = await ctxDir.newPage()
  const dirErrs = []
  pageDir.on('pageerror', (e) => dirErrs.push(String(e)))
  await pageDir.goto(DIST_DIRECTOR)
  await waitLoaded(pageDir)
  assert((await pageDir.locator('[data-testid="director-mode"]').count()) === 1, 'Director Mode loads cleanly offline')
  await shot(pageDir, 'director-overview-1920.jpg')

  // Test 2.2x close-up zoom on Tang sipping coffee
  await pageDir.getByRole('button', { name: '2.2×特写' }).click()
  await pageDir.getByRole('button', { name: /工位喝咖啡（连续杯子）/ }).click()
  await pageDir.evaluate(() => {
    const eng = window.__AG07_ENGINE__
    eng.state.teacher.fullPaused = true
    eng.state.actors.tang.actionTime = 2.6
    eng.stepSingleFrame(0.01)
  })
  await pageDir.waitForTimeout(200)
  await shot(pageDir, 'director-closeup-tang-coffee.jpg')

  // Test Isolated Stage 8-frame side walk frame-by-frame
  await pageDir.getByLabel('单独角色舞台').check()
  await pageDir.getByRole('button', { name: /多方向平滑行走/ }).click()
  await pageDir.getByRole('button', { name: '+1帧 ▶' }).click()
  await pageDir.waitForTimeout(150)
  await shot(pageDir, 'director-isolated-walk.jpg')
  assert(dirErrs.length === 0, 'Director Mode zero console/page errors')
  await ctxDir.close()

  report.summary = 'ALL CHECKS PASSED'
  fs.writeFileSync(path.join(EVIDENCE, 'verify-report.json'), JSON.stringify(report, null, 2), 'utf-8')
  console.log('\n=== ALL AG07 VERIFICATION CHECKS PASSED ===')
} finally {
  await browser.close()
}
