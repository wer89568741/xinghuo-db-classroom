import assert from 'node:assert/strict'
import test from 'node:test'
import { quadToMatrix3d, rectToQuad } from '../src/core/homography.ts'
import { evaluateTransition, getShotMarkers, ROUTE_DURATIONS } from '../src/core/timeline.ts'
import { synthesizeFoley } from '../src/core/foley.ts'
import type { HeroId, TransitionRoute } from '../src/core/types.ts'

const HEROES: HeroId[] = ['chen', 'tang']
const ROUTES: TransitionRoute[] = ['first', 'daily', 'drama', 'exit']
const VIEWPORTS = [
  [1920, 1080],
  [1366, 768],
  [1024, 768],
] as const

test('homography returns exact identity for full viewport rect and valid matrix3d for perspective quad', () => {
  const id = quadToMatrix3d(1920, 1080, rectToQuad({ x: 0, y: 0, w: 1920, h: 1080 }))
  assert.equal(id, 'matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)')

  const persp = quadToMatrix3d(1920, 1080, [
    { x: 597, y: 189 },
    { x: 1074, y: 204 },
    { x: 1059, y: 519 },
    { x: 580, y: 480 },
  ])
  assert.ok(persp.startsWith('matrix3d('))
  assert.ok(!persp.includes('NaN'))
  assert.ok(!persp.includes('Infinity'))
})

test('all 8 routes across 1920x1080, 1366x768, 1024x768 evaluate cleanly without NaN and land on exact boundaries', () => {
  for (const [w, h] of VIEWPORTS) {
    for (const hero of HEROES) {
      for (const route of ROUTES) {
        const dur = ROUTE_DURATIONS[hero][route]
        const phase = route === 'exit' ? 'returning' : 'entering'
        const markers = getShotMarkers(hero, route)
        assert.ok(markers.length >= 3, `${hero}/${route} should have >=3 shot markers`)

        for (let step = 0; step <= 20; step++) {
          const ms = (dur * step) / 20
          const f = evaluateTransition(hero, phase, route, ms, w, h)
          const strings = [
            f.officeTransform,
            f.heroSeatTransform,
            f.otsTransform,
            f.povTransform,
            f.povHandTransform,
            f.shoulderFgTransform,
            f.desktopTransform,
          ]
          for (const s of strings) {
            assert.ok(!s.includes('NaN'), `NaN transform at ${hero}/${route}/${w}x${h} @ ${ms}ms: ${s}`)
            assert.ok(!s.includes('Infinity'), `Infinity transform at ${hero}/${route}/${w}x${h} @ ${ms}ms: ${s}`)
          }
          assert.ok(f.officeMonitorRect.w > 20 && f.officeMonitorRect.h > 15)
        }

        // End of enter routes must land on exact identity fullscreen desktop transform!
        if (route !== 'exit') {
          const endFrame = evaluateTransition(hero, 'entering', route, dur, w, h)
          assert.equal(
            endFrame.desktopTransform,
            'matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)',
            `${hero}/${route} @ ${w}x${h} must end at exact fullscreen identity`,
          )
        }
      }
    }
  }
})

test('procedural foley synthesis is deterministic, non-silent, and clip-free for all 8 routes', () => {
  for (const hero of HEROES) {
    for (const route of ROUTES) {
      const a = synthesizeFoley(hero, route, 48000)
      const b = synthesizeFoley(hero, route, 48000)
      assert.equal(a.length, b.length)
      let peak = 0
      for (let i = 0; i < a.length; i++) {
        assert.equal(a[i], b[i], 'foley must be deterministic')
        const abs = Math.abs(a[i])
        if (abs > peak) peak = abs
      }
      assert.ok(peak > 0.04, `${hero}/${route} audio should be audible (peak=${peak})`)
      assert.ok(peak <= 1.0, `${hero}/${route} audio must not clip (peak=${peak})`)
    }
  }
})
