import assert from 'node:assert/strict'
import test from 'node:test'
import {
  applyHomographyQuad,
  maxQuadCornerError,
  quadToQuadMatrix3d,
  rectToQuad,
} from '../src/core/geometry.ts'
import {
  evaluateTransitionR2,
  PLATES_R2,
  ROUTE_DURATIONS,
  type HeroId,
  type TransitionRoute,
} from '../src/core/timeline-r2.ts'

const HEROES: HeroId[] = ['chen', 'tang']
const ROUTES: TransitionRoute[] = ['first', 'daily', 'exit']
const VIEWPORTS: [number, number][] = [
  [2560, 1300],
  [1920, 1080],
  [1366, 768],
  [1024, 768],
]

test('quadToQuadMatrix3d maps arbitrary 4 corners to target quad within < 0.001px', () => {
  const src = PLATES_R2.chen.ots.bezelInnerQuad
  const dst = rectToQuad({ x: 350, y: 120, w: 1200, h: 660 })
  const { H, transform } = quadToQuadMatrix3d(src, dst)
  assert.ok(H, 'Homography must solve cleanly')
  assert.ok(transform.startsWith('matrix3d('))
  const mapped = applyHomographyQuad(H, src)
  const err = maxQuadCornerError(mapped, dst)
  assert.ok(err < 0.001, `Expected <0.001px error, got ${err}px`)
})

test('OTS->POV handoff achieves < 0.01px screen quad alignment AND full-bleed plate coverage across all 4 viewports', () => {
  for (const [w, h] of VIEWPORTS) {
    for (const hero of HEROES) {
      // Check exact handoff moment in FIRST route (nt = 1455ms)
      const dur = ROUTE_DURATIONS[hero].first
      const s = dur / ROUTE_DURATIONS.chen.first
      const handoffMs = 1455 * s
      const f = evaluateTransitionR2(hero, 'entering', 'first', handoffMs, w, h, { livingFit: true })

      // 1. OTS inner bezel quad at handoff MUST match POV inner bezel quad to < 0.01px!
      const err = maxQuadCornerError(f.otsScreenViewportQuad, f.povScreenViewportQuad)
      assert.ok(err < 0.01, `${hero} @ ${w}x${h}: OTS->POV quad mismatch ${err.toFixed(4)}px`)

      // 2. All 4 outer corners of OTS plate (1344x756) must cover the full viewport (zero dark edge leak)!
      assert.ok(f.otsPlateH, 'otsPlateH must exist')
      const plateBounds = rectToQuad({ x: 0, y: 0, w: PLATES_R2[hero].ots.w, h: PLATES_R2[hero].ots.h })
      const vpBounds = applyHomographyQuad(f.otsPlateH, plateBounds)
      // TL <= (0,0), TR >= (w,0), BR >= (w,h), BL <= (0,h)
      assert.ok(vpBounds[0].x <= 2 && vpBounds[0].y <= 2, `${hero} @ ${w}x${h} TL leak: ${JSON.stringify(vpBounds[0])}`)
      assert.ok(vpBounds[1].x >= w - 2 && vpBounds[1].y <= 2, `${hero} @ ${w}x${h} TR leak: ${JSON.stringify(vpBounds[1])}`)
      assert.ok(vpBounds[2].x >= w - 2 && vpBounds[2].y >= h - 2, `${hero} @ ${w}x${h} BR leak: ${JSON.stringify(vpBounds[2])}`)
      assert.ok(vpBounds[3].x <= 2 && vpBounds[3].y >= h - 2, `${hero} @ ${w}x${h} BL leak: ${JSON.stringify(vpBounds[3])}`)
    }
  }
})

test('all 6 core routes across 4 viewports have zero NaN/Infinity and land on exact identity fullscreen', () => {
  for (const [w, h] of VIEWPORTS) {
    for (const hero of HEROES) {
      for (const route of ROUTES) {
        const dur = ROUTE_DURATIONS[hero][route]
        const phase = route === 'exit' ? 'returning' : 'entering'
        for (let i = 0; i <= 40; i++) {
          const ms = (dur * i) / 40
          const f = evaluateTransitionR2(hero, phase, route, ms, w, h, { livingFit: true })
          for (const str of [
            f.officeTransform,
            f.otsPlateTransform,
            f.otsDesktopTransform,
            f.povPlateTransform,
            f.povDesktopTransform,
            f.shoulderFgTransform,
          ]) {
            assert.ok(!/NaN|Infinity/.test(str), `Invalid transform at ${hero}/${route}/${w}x${h}@${ms}ms: ${str}`)
          }
        }
        if (route !== 'exit') {
          const end = evaluateTransitionR2(hero, 'entering', route, dur, w, h, { livingFit: true })
          assert.equal(
            end.povDesktopTransform,
            'matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)',
            `${hero}/${route}@${w}x${h} must land on exact identity`,
          )
        }
      }
    }
  }
})
