import { expect, test, type Page } from '@playwright/test'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const distHtml = 'file:///' + path.resolve(here, '../dist/index.html').replace(/\\/g, '/')
const evidenceDir = path.resolve(here, '../evidence')
fs.mkdirSync(evidenceDir, { recursive: true })

async function blockExternalNetwork(page: Page) {
  await page.route('**/*', (route) => {
    const url = route.request().url()
    if (url.startsWith('file://') || url.startsWith('data:') || url.startsWith('blob:')) {
      return route.continue()
    }
    return route.abort('blockedbyclient')
  })
}

async function openOfflinePreview(page: Page, width: number, height: number) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push('console.error: ' + m.text())
  })
  await page.setViewportSize({ width, height })
  await blockExternalNetwork(page)
  await page.goto(distHtml, { waitUntil: 'load' })
  await page.waitForSelector('[data-testid="office-set"]')

  // Wait for all currently mounted images to finish decoding
  const imgStatus = await page.evaluate(async () => {
    const imgs = Array.from(document.querySelectorAll('img'))
    await Promise.all(
      imgs.map((im) =>
        im.complete ? Promise.resolve() : new Promise((res) => { im.onload = res; im.onerror = res }),
      ),
    )
    return imgs.map((im) => ({ alt: im.alt, ok: im.complete && im.naturalWidth > 0, w: im.naturalWidth }))
  })
  expect(imgStatus.every((i) => i.ok)).toBe(true)

  const overflow = await page.evaluate(() => ({
    ox: document.documentElement.scrollWidth > window.innerWidth,
    oy: document.documentElement.scrollHeight > window.innerHeight,
  }))
  expect(overflow).toEqual({ ox: false, oy: false })

  return errors
}

test('offline file:// preview works across 1920x1080 and 1366x768 with both heroes 10x enter/return', async ({ page }) => {
  const errors1920 = await openOfflinePreview(page, 1920, 1080)

  // Pause auto-life during deterministic entry/exit stress test
  await page.click('[data-testid="btn-autolife"]')
  await page.waitForTimeout(150)

  // Capture representative 1920x1080 default all-seated scene
  await page.screenshot({ path: path.join(evidenceDir, '01-office-seated-1920x1080.png') })

  // 10 rounds for Chen (A desk) + 10 rounds for Tang (B desk)
  let expectedCount = 0
  for (const hero of ['chen', 'tang'] as const) {
    await page.click(`[data-testid="btn-hero-${hero}"]`)
    await page.waitForTimeout(60)

    for (let round = 1; round <= 10; round++) {
      // Alternate between normal ~1s transition (with rapid duplicate click guard) and skip button
      if (round === 1) {
        // Full ~1s transition + rapid double-click guard
        await page.click('[data-testid="btn-enter-computer"]')
        if (hero === 'tang') {
          // Capture mid-zoom transition toward Tang's B-desk orange-leaf screen
          await page.waitForTimeout(360)
          await page.screenshot({ path: path.join(evidenceDir, '08-zoom-transition-tang-1920x1080.png') })
        } else {
          await page.waitForTimeout(80)
        }
        // Duplicate click while transitioning must NOT emit a second enter-computer
        await page.click('[data-testid="btn-enter-computer"]')
        await page.waitForSelector('[data-testid="computer-receiver"]', { timeout: 3000 })
      } else if (round % 2 === 0) {
        // Click hero desk hotspot then click skip button
        await page.click(`[data-testid="hotspot-${hero}"]`)
        await page.waitForSelector('[data-testid="skip-transition"]', { timeout: 1500 })
        await page.click('[data-testid="skip-transition"]')
        await page.waitForSelector('[data-testid="computer-receiver"]', { timeout: 2000 })
      } else {
        // Reduced motion instant entry
        await page.click('[data-testid="btn-reduced"]')
        await page.click('[data-testid="btn-enter-computer"]')
        await page.waitForSelector('[data-testid="computer-receiver"]', { timeout: 1500 })
        await page.click('[data-testid="btn-reduced"]')
      }

      expectedCount++
      const receiverHero = await page.getAttribute('[data-testid="computer-receiver"]', 'data-hero')
      expect(receiverHero).toBe(hero)

      const events = await page.evaluate(() => (window as any).__AG01B_HOST__.getEnterEvents())
      expect(events.length).toBe(expectedCount)
      expect(events.at(-1).hero).toBe(hero)

      // On first entry for each hero, verify draft preservation & focus readiness + screenshot
      if (round === 1) {
        await expect(page.locator('[data-testid="focus-ready"]')).toContainText('就绪')
        if (hero === 'chen') {
          await page.screenshot({ path: path.join(evidenceDir, '05-computer-receiver-chen-1920x1080.png') })
        }
      }

      // Return to office
      await page.click('[data-testid="btn-return-office"]')
      await page.waitForSelector('[data-testid="office-set"]')
      await expect(page.locator(`[data-testid="seat-${hero}"]`)).toBeVisible()
    }
  }

  expect(errors1920).toEqual([])

  // Re-verify 1366x768 layout with zero overflow + screen centers + Lao Zhou visitor
  const errors1366 = await openOfflinePreview(page, 1366, 768)
  await page.click('[data-testid="btn-autolife"]')
  await page.click('[data-testid="btn-debug"]')
  await page.click('[data-testid="btn-visitor"]')
  await page.waitForTimeout(160)
  await page.screenshot({ path: path.join(evidenceDir, '06-debug-visitor-1366x768.png') })
  expect(errors1366).toEqual([])
})

test('slack, coffee, and restroom full motion + pause, suspend, class switch & reset at corridor/coffee/door', async ({ page }) => {
  const errors = await openOfflinePreview(page, 1920, 1080)
  await page.click('[data-testid="btn-autolife"]')
  await page.selectOption('[data-testid="select-speed"]', '4')

  // 1) Slacking in seat (Xu) — stays in seat, clicking seat immediately interrupts
  await page.selectOption('[data-testid="select-actor"]', 'xu')
  await page.click('[data-testid="btn-act-slack"]')
  await page.waitForSelector('[data-testid="slack-cue"]')
  await page.waitForTimeout(180)
  await page.screenshot({ path: path.join(evidenceDir, '02-slack-in-seat-1920x1080.png') })
  const slackSnap = await page.evaluate(() => (window as any).__AG01B_HOST__.getSnapshot())
  expect(slackSnap.emptySeats).toEqual([])
  await page.click('[data-testid="hotspot-xu"]')
  await expect(page.locator('[data-testid="slack-cue"]')).toHaveCount(0)

  // 2) Coffee full flow (Tang walking with Chen as hero) — test pause in corridor + coffee sipping + class switch at coffee bar
  await page.selectOption('[data-testid="select-actor"]', 'tang')
  await page.click('[data-testid="btn-act-coffee"]')
  await page.waitForSelector('[data-testid="walker-tang"]')
  // Capture mid-corridor walk screenshot + test pause freeze right in corridor
  await page.waitForTimeout(320)
  await page.click('[data-testid="btn-pause"]')
  const pausedCorridor1 = await page.evaluate(() => (window as any).__AG01B_HOST__.getSnapshot())
  expect(pausedCorridor1.emptySeats).toEqual(['tang'])
  expect(pausedCorridor1.visibleCounts.tang).toBe(1)
  await page.screenshot({ path: path.join(evidenceDir, '03-corridor-walk-coffee-1920x1080.png') })
  await page.waitForTimeout(300)
  const pausedCorridor2 = await page.evaluate(() => (window as any).__AG01B_HOST__.getSnapshot())
  expect(pausedCorridor2.activeMotion.foot).toEqual(pausedCorridor1.activeMotion.foot)

  // Resume in corridor -> enter computer (skip zoom -> active=false) -> verify motion suspends -> return -> resumes!
  await page.click('[data-testid="btn-pause"]')
  await page.click('[data-testid="btn-enter-computer"]')
  await page.waitForSelector('[data-testid="skip-transition"]', { timeout: 1500 })
  await page.click('[data-testid="skip-transition"]')
  await page.waitForSelector('[data-testid="computer-receiver"]', { timeout: 2000 })
  const suspendedCorridor1 = await page.evaluate(() => (window as any).__AG01B_HOST__.getSnapshot())
  expect(suspendedCorridor1.activeMotion).not.toBeNull()
  await page.waitForTimeout(260)
  const suspendedCorridor2 = await page.evaluate(() => (window as any).__AG01B_HOST__.getSnapshot())
  expect(suspendedCorridor2.activeMotion.foot).toEqual(suspendedCorridor1.activeMotion.foot)
  await page.click('[data-testid="btn-return-office"]')
  await page.waitForSelector('[data-testid="office-set"]')

  // Let Tang reach coffee_sip (cup taken off counter!)
  await page.waitForFunction(() => {
    const s = (window as any).__AG01B_HOST__.getSnapshot()
    return s?.activeMotion?.phase === 'coffee_sip' && s?.coffeeCupTaken === true
  }, { timeout: 10000 })
  await expect(page.locator('[data-testid="coffee-cup-taken"]')).toBeVisible()
  await page.screenshot({ path: path.join(evidenceDir, '04-coffee-sip-1920x1080.png') })

  // Test pause & dialogue suspend (active=false) at coffee bar, then resume, then class switch (sceneKey change)
  await page.click('[data-testid="btn-dialogue"]')
  await expect(page.locator('[data-testid="dialogue-veil"]')).toBeVisible()
  const susp1 = await page.evaluate(() => (window as any).__AG01B_HOST__.getSnapshot())
  await page.waitForTimeout(260)
  const susp2 = await page.evaluate(() => (window as any).__AG01B_HOST__.getSnapshot())
  expect(susp2.activeMotion.phaseElapsedMs).toBe(susp1.activeMotion.phaseElapsedMs)
  await page.click('[data-testid="btn-resume-dialogue"]')

  // Switch class/lesson right while holding coffee cup -> cup MUST return to counter & Tang MUST sit back down!
  await page.click('[data-testid="btn-switch-scene"]')
  await expect(page.locator('[data-testid="coffee-cup-taken"]')).toHaveCount(0)
  await expect(page.locator('[data-testid="seat-tang"]')).toBeVisible()
  const afterCoffeeSwitch = await page.evaluate(() => (window as any).__AG01B_HOST__.getSnapshot())
  expect(afterCoffeeSwitch.activeMotion).toBeNull()
  expect(afterCoffeeSwitch.coffeeOccupiedBy).toBeNull()
  expect(afterCoffeeSwitch.emptySeats).toEqual([])

  // 2b) Run ONE complete uninterrupted coffee round-trip (Lu) back to seat
  await page.selectOption('[data-testid="select-task-target"]', '')
  await page.selectOption('[data-testid="select-actor"]', 'lu')
  await page.click('[data-testid="btn-act-coffee"]')
  await page.waitForFunction(() => {
    const s = (window as any).__AG01B_HOST__.getSnapshot()
    return s?.activeMotion?.phase === 'coffee_sip' && s?.coffeeCupTaken === true
  }, { timeout: 10000 })
  await page.waitForFunction(() => {
    const s = (window as any).__AG01B_HOST__.getSnapshot()
    return s?.activeMotion === null && s?.coffeeCupTaken === false && s?.emptySeats?.length === 0
  }, { timeout: 15000 })
  await expect(page.locator('[data-testid="seat-lu"]')).toBeVisible()

  // 3) Restroom flow (Lu) — verify door opens, enters inside (door shuts, invisible), pause + class-switch & reset behind door
  await page.selectOption('[data-testid="select-actor"]', 'lu')
  await page.click('[data-testid="btn-act-restroom"]')
  await page.waitForFunction(() => {
    const s = (window as any).__AG01B_HOST__.getSnapshot()
    return s?.restroomDoorAngle > 20
  }, { timeout: 10000 })
  await page.screenshot({ path: path.join(evidenceDir, '07-restroom-door-open-1920x1080.png') })

  // Wait until Lu is completely inside with door shut
  await page.waitForFunction(() => {
    const s = (window as any).__AG01B_HOST__.getSnapshot()
    return s?.activeMotion?.phase === 'inside_restroom' && s?.restroomDoorAngle === 0
  }, { timeout: 8000 })
  const insideSnap = await page.evaluate(() => (window as any).__AG01B_HOST__.getSnapshot())
  expect(insideSnap.visibleCounts.lu).toBe(0)
  expect(insideSnap.emptySeats).toEqual(['lu'])

  // Pause while behind closed restroom door, then click Reset -> door releases & Lu returns cleanly to seat
  await page.click('[data-testid="btn-pause"]')
  await page.waitForTimeout(200)
  await page.click('[data-testid="btn-reset"]')
  await expect(page.locator('[data-testid="seat-lu"]')).toBeVisible()
  const afterReset = await page.evaluate(() => (window as any).__AG01B_HOST__.getSnapshot())
  expect(afterReset.activeMotion).toBeNull()
  expect(afterReset.restroomOccupiedBy).toBeNull()
  expect(afterReset.restroomDoorAngle).toBe(0)
  expect(afterReset.visibleCounts.lu).toBe(1)

  // 3b) Run ONE complete uninterrupted restroom round-trip (Xu) back to seat + verify quiet cancels corridor walk
  await page.selectOption('[data-testid="select-actor"]', 'xu')
  await page.click('[data-testid="btn-act-restroom"]')
  await page.waitForFunction(() => {
    const s = (window as any).__AG01B_HOST__.getSnapshot()
    return s?.activeMotion?.phase === 'inside_restroom' && s?.restroomDoorAngle === 0
  }, { timeout: 12000 })
  await page.waitForFunction(() => {
    const s = (window as any).__AG01B_HOST__.getSnapshot()
    return s?.activeMotion === null && s?.restroomOccupiedBy === null && s?.restroomDoorAngle === 0 && s?.emptySeats?.length === 0
  }, { timeout: 15000 })
  await expect(page.locator('[data-testid="seat-xu"]')).toBeVisible()

  // Verify class-switch mid-zoom cancels transition without firing enter-computer
  const eventsBeforeCancel = await page.evaluate(() => (window as any).__AG01B_HOST__.getEnterEvents().length)
  await page.click('[data-testid="btn-enter-computer"]')
  await page.waitForTimeout(220)
  await page.click('[data-testid="btn-switch-scene"]')
  await page.waitForTimeout(1200)
  const eventsAfterCancel = await page.evaluate(() => (window as any).__AG01B_HOST__.getEnterEvents().length)
  expect(eventsAfterCancel).toBe(eventsBeforeCancel)

  // Verify one-click quiet cancels active walk immediately
  await page.selectOption('[data-testid="select-actor"]', 'xu')
  await page.click('[data-testid="btn-act-restroom"]')
  await page.waitForSelector('[data-testid="walker-xu"]')
  await page.click('[data-testid="btn-quiet"]')
  await expect(page.locator('[data-testid="seat-xu"]')).toBeVisible()

  expect(errors).toEqual([])
})

test('real-time 1x continuous offline run (15s wall-clock observation with auto-life)', async ({ page }) => {
  const errors = await openOfflinePreview(page, 1920, 1080)
  const t0 = Date.now()
  let maxObservedDup = 1
  const observedPhases = new Set<string>()

  // Observe 15 seconds of real 1x wall-clock execution
  for (let i = 0; i < 15; i++) {
    await page.waitForTimeout(1000)
    const snap = await page.evaluate(() => (window as any).__AG01B_HOST__.getSnapshot())
    const dup = Math.max(...Object.values(snap.visibleCounts as Record<string, number>))
    if (dup > maxObservedDup) maxObservedDup = dup
    observedPhases.add(snap.activeMotion?.phase ?? 'all_seated')
  }

  const wallMs = Date.now() - t0
  const finalSnap = await page.evaluate(() => (window as any).__AG01B_HOST__.getSnapshot())
  console.log(`[AG01B real-time 1x observation] wallMs=${wallMs}, uptimeMs=${finalSnap.uptimeMs}, phases=${Array.from(observedPhases).join(',')}`)
  expect(maxObservedDup).toBeLessThanOrEqual(1)
  expect(finalSnap.uptimeMs).toBeGreaterThanOrEqual(14000)
  expect(errors).toEqual([])
})
