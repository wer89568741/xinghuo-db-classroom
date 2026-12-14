import test from 'node:test'
import assert from 'node:assert/strict'
import {
  ALL_PEOPLE,
  OfficeMotionEngine,
  isPointInsideDeskObstacle,
} from '../src/engine/motionEngine.ts'
import type { HeroId } from '../src/types/office.ts'

test('all 5 colleagues coffee & restroom routes stay strictly outside desk obstacles', () => {
  for (const person of ALL_PEOPLE) {
    const hero: HeroId = person === 'chen' ? 'tang' : 'chen'
    for (const kind of ['coffee', 'restroom'] as const) {
      const eng = new OfficeMotionEngine({ hero, autoLife: false })
      const start = eng.triggerAction(person, kind)
      assert.equal(start.ok, true, `expected ${person} ${kind} to start`)

      let sawAway = false
      let sawPropAction = false
      let steps = 0
      while (steps < 2500) {
        eng.tick(30)
        steps++
        const snap = eng.getSnapshot()
        // Invariant: at most one empty seat, every person visible count is 0 or 1
        assert.ok(snap.emptySeats.length <= 1, `more than one empty seat: ${snap.emptySeats.join(',')}`)
        for (const p of ALL_PEOPLE) {
          assert.ok(
            snap.visibleCounts[p] === 0 || snap.visibleCounts[p] === 1,
            `duplicate person ${p}: ${snap.visibleCounts[p]}`,
          )
        }

        if (snap.activeMotion) {
          sawAway = true
          // Only inside doorway entry/inside/exit may feet cross restroom threshold
          if (
            snap.activeMotion.phase === 'walk_to_target' ||
            snap.activeMotion.phase === 'walk_back'
          ) {
            const hit = isPointInsideDeskObstacle(snap.activeMotion.foot)
            assert.equal(
              hit,
              null,
              `${person} ${kind} clipped obstacle ${hit} at (${snap.activeMotion.foot.x}, ${snap.activeMotion.foot.y})`,
            )
          }
          if (kind === 'coffee' && snap.coffeeCupTaken) sawPropAction = true
          if (kind === 'restroom' && snap.activeMotion.phase === 'inside_restroom') {
            assert.equal(snap.restroomDoorAngle, 0, 'restroom door must shut while inside')
            assert.equal(snap.visibleCounts[person], 0, 'person must not be visible while inside restroom')
            sawPropAction = true
          }
        } else {
          break
        }
      }

      const end = eng.getSnapshot()
      assert.equal(sawAway, true, `${person} ${kind} never left seat`)
      assert.equal(sawPropAction, true, `${person} ${kind} never reached coffee cup / restroom interior`)
      assert.equal(end.activeMotion, null, `${person} ${kind} did not finish within step limit`)
      assert.equal(end.emptySeats.length, 0, 'all seats must be occupied after return')
      assert.equal(end.coffeeOccupiedBy, null, 'coffee occupancy leaked')
      assert.equal(end.coffeeCupTaken, false, 'coffee cup remained taken')
      assert.equal(end.restroomOccupiedBy, null, 'restroom occupancy leaked')
      assert.equal(end.restroomDoorAngle, 0, 'restroom door stayed open')
      assert.equal(end.completedActions, 1)
    }
  }
})

test('hero and taskTarget protection + max 1 person away at once', () => {
  const eng = new OfficeMotionEngine({ hero: 'chen', taskTarget: 'lu', autoLife: false })

  assert.equal(eng.triggerAction('chen', 'coffee').ok, false, 'hero cannot leave seat')
  assert.equal(eng.triggerAction('chen', 'slack').ok, false, 'hero cannot slack')
  assert.equal(eng.triggerAction('lu', 'restroom').ok, false, 'taskTarget cannot leave seat')

  // Idle colleague Su can leave
  assert.equal(eng.triggerAction('su', 'coffee').ok, true)
  // Second idle colleague Xu cannot leave simultaneously
  assert.equal(eng.triggerAction('xu', 'restroom').ok, false, 'second colleague blocked while one is away')

  // Switching taskTarget to Su immediately recalls Su to seat & clears coffee occupancy
  eng.setConfig({ taskTarget: 'su' })
  const snap = eng.getSnapshot()
  assert.equal(snap.activeMotion, null)
  assert.equal(snap.coffeeOccupiedBy, null)
  assert.equal(snap.emptySeats.length, 0)
})

test('slacking stays in seat and seat click interrupts immediately', () => {
  const eng = new OfficeMotionEngine({ hero: 'chen', autoLife: false })
  assert.equal(eng.triggerAction('tang', 'slack').ok, true)
  eng.tick(400)
  let snap = eng.getSnapshot()
  assert.equal(snap.activeMotion?.kind, 'slack')
  assert.equal(snap.emptySeats.length, 0, 'slacking must never vacate seat')
  assert.equal(snap.visibleCounts.tang, 1)

  eng.onSeatClicked('tang')
  snap = eng.getSnapshot()
  assert.equal(snap.activeMotion, null, 'clicking seat must immediately interrupt slacking')
})

test('pause freezes exact motion state and active=false suspends until restored; sceneKey cancels cleanly', () => {
  const eng = new OfficeMotionEngine({ hero: 'chen', autoLife: false })
  assert.equal(eng.triggerAction('xu', 'coffee').ok, true)

  // Advance into coffee_sip so cup is taken
  let reachedSip = false
  for (let i = 0; i < 600; i++) {
    eng.tick(30)
    if (eng.getSnapshot().activeMotion?.phase === 'coffee_sip') {
      reachedSip = true
      break
    }
  }
  assert.equal(reachedSip, true)

  // Pause freezes exact elapsed time & cup state
  eng.setConfig({ paused: true })
  const frozen = eng.getSnapshot()
  for (let i = 0; i < 50; i++) eng.tick(30)
  const stillFrozen = eng.getSnapshot()
  assert.deepEqual(stillFrozen.activeMotion, frozen.activeMotion)
  assert.equal(stillFrozen.uptimeMs, frozen.uptimeMs)
  assert.equal(stillFrozen.coffeeCupTaken, true)

  // Resume then suspend via active=false (normal leave to computer/dialogue)
  eng.setConfig({ paused: false, active: false })
  const suspended = eng.getSnapshot()
  for (let i = 0; i < 50; i++) eng.tick(30)
  assert.deepEqual(eng.getSnapshot().activeMotion, suspended.activeMotion)

  // Normal return resumes from coffee_sip
  eng.setConfig({ active: true })
  eng.tick(120)
  assert.ok(eng.getSnapshot().activeMotion!.phaseElapsedMs > suspended.activeMotion!.phaseElapsedMs)

  // Switching sceneKey (class/lesson switch) cancels motion & releases cup immediately
  eng.setConfig({ sceneKey: 'class-B/E17' })
  const afterSwitch = eng.getSnapshot()
  assert.equal(afterSwitch.activeMotion, null)
  assert.equal(afterSwitch.coffeeOccupiedBy, null)
  assert.equal(afterSwitch.coffeeCupTaken, false)
  assert.equal(afterSwitch.emptySeats.length, 0)
})

test('enter-computer transition emits strictly once on completion, skip, reduced, or rapid duplicate clicks', () => {
  const emitted: HeroId[] = []
  const eng = new OfficeMotionEngine(
    { hero: 'chen', autoLife: false },
    { onEnterComputer: (h) => emitted.push(h) },
  )

  // 1) Normal ~1s zoom with rapid duplicate clicks (stepped in realistic 60ms frame increments)
  assert.equal(eng.enterComputer(false), true)
  assert.equal(eng.enterComputer(false), false, 'duplicate click ignored')
  assert.equal(eng.enterComputer(false), false, 'duplicate click ignored')
  for (let i = 0; i < 8; i++) eng.tick(60) // 480ms
  assert.equal(emitted.length, 0)
  for (let i = 0; i < 10; i++) eng.tick(60) // +600ms => 1080ms > 960ms
  assert.deepEqual(emitted, ['chen'])

  // 2) Skip mid-transition fires strictly once
  eng.setConfig({ hero: 'tang' })
  assert.equal(eng.enterComputer(false), true)
  for (let i = 0; i < 4; i++) eng.tick(50)
  assert.equal(eng.skipTransition(), true)
  assert.equal(eng.skipTransition(), false, 'second skip does not re-emit')
  for (let i = 0; i < 20; i++) eng.tick(60)
  assert.deepEqual(emitted, ['chen', 'tang'])

  // 3) Reduced motion finishes immediately and fires once
  eng.setConfig({ hero: 'chen', reduced: true })
  assert.equal(eng.enterComputer(false), true)
  assert.deepEqual(emitted, ['chen', 'tang', 'chen'])

  // 4) Switching sceneKey mid-transition discards stale zoom without emitting
  eng.setConfig({ reduced: false })
  assert.equal(eng.enterComputer(false), true)
  for (let i = 0; i < 5; i++) eng.tick(60)
  eng.setConfig({ sceneKey: 'new-lesson' })
  for (let i = 0; i < 20; i++) eng.tick(60)
  assert.equal(emitted.length, 3, 'stale transition must never emit after sceneKey change')
})

test('deterministic 45-minute simulated state-machine endurance (non-realtime simulation)', () => {
  const eng = new OfficeMotionEngine({ hero: 'chen', taskTarget: 'su', autoLife: true })
  const totalMs = 45 * 60 * 1000
  const stepMs = 100
  for (let elapsed = 0; elapsed < totalMs; elapsed += stepMs) {
    eng.tick(stepMs)
    const snap = eng.getSnapshot()
    assert.ok(snap.emptySeats.length <= 1)
    assert.equal(snap.emptySeats.includes('chen'), false, 'hero never auto-leaves')
    assert.equal(snap.emptySeats.includes('su'), false, 'taskTarget never auto-leaves')
    for (const p of ALL_PEOPLE) {
      assert.ok(snap.visibleCounts[p] === 0 || snap.visibleCounts[p] === 1)
    }
  }
  const finalSnap = eng.getSnapshot()
  assert.equal(finalSnap.uptimeMs, totalMs)
  assert.ok(finalSnap.completedActions > 50, `expected >50 completed life actions in 45m sim, got ${finalSnap.completedActions}`)
})
