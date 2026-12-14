import assert from 'node:assert/strict'
import test from 'node:test'
import { composeTang, lengthMs, backMs, povAt, clickAt } from '../src/tangSequence.ts'
import { tangFoley } from '../src/tangFoley.ts'

test('composeTang maintains valid timing, zero NaN, and exact full-viewport landing', () => {
  assert.equal(lengthMs.first, 1300)
  assert.equal(lengthMs.daily, 600)
  assert.equal(lengthMs.comic, 900)
  assert.equal(backMs, 460)

  for (const [w, h] of [
    [1366, 768],
    [1920, 1080],
  ] as const) {
    for (const mode of ['first', 'daily', 'comic'] as const) {
      // Office resting frame
      const office = composeTang(mode, 'office', 0, w, h)
      assert.equal(office.screen, false)
      assert.equal(office.hand, false)
      assert.equal(office.panel, false)
      assert.ok(!office.worldCamera.includes('NaN'))

      // Mid entering frame
      const mid = composeTang(mode, 'entering', povAt[mode] + 100, w, h)
      assert.equal(mid.screen, true)
      assert.ok(!mid.art.includes('NaN'))
      assert.ok(!mid.live.includes('NaN'))

      // Final desktop frame must be exact identity scale(1,1) at (0,0)
      const desk = composeTang(mode, 'desktop', 0, w, h)
      assert.equal(desk.screen, true)
      assert.equal(desk.live, 'translate3d(0px,0px,0) scale(1,1)')

      // Returning frame
      const retEarly = composeTang(mode, 'returning', 80, w, h)
      assert.equal(retEarly.screen, true)
      const retLate = composeTang(mode, 'returning', 320, w, h)
      assert.equal(retLate.screen, false)
    }

    // Comic panel active before 615ms, hand active in first mode between 260ms and 600ms
    const firstHand = composeTang('first', 'entering', clickAt.first + 20, w, h)
    assert.equal(firstHand.hand, true)
    assert.equal(firstHand.panel, false)
    assert.ok(firstHand.press >= 0)

    const comicSplit = composeTang('comic', 'entering', clickAt.comic + 30, w, h)
    assert.equal(comicSplit.panel, true)
    assert.ok(comicSplit.press >= 0)
  }
})

test('tangFoley generates deterministic finite mono PCM within safe headroom', () => {
  for (const mode of ['first', 'daily', 'comic', 'back'] as const) {
    const a = tangFoley(mode, 48000)
    const b = tangFoley(mode, 48000)
    assert.equal(a.length, b.length)
    assert.ok(a.length > 20000)
    let peak = 0
    for (let i = 0; i < a.length; i++) {
      assert.equal(a[i], b[i])
      assert.ok(Number.isFinite(a[i]))
      const abs = Math.abs(a[i]!)
      if (abs > peak) peak = abs
    }
    assert.ok(peak > 0.05 && peak < 0.95, `unexpected peak ${peak} for ${mode}`)
  }
})
