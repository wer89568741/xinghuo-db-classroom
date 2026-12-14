import type {
  ActiveMotionState,
  HeroId,
  LifeActionKind,
  OfficeRuntimeSnapshot,
  PersonId,
  Point2D,
  PoseKind,
} from '../types/office.ts'
import {
  COFFEE_BAR,
  PERSON_MAP,
  RESTROOM_DOOR,
  WALK_SPEED_PX_PER_SEC,
  getCoffeeRoute,
  getRestroomRoute,
  polylineLength,
  samplePolyline,
} from './routes.ts'

export const ALL_PEOPLE: readonly PersonId[] = ['lu', 'su', 'xu', 'chen', 'tang']

/** Rectangular desk obstacles in 1860x845 canvas space (used by invariant verifier to prove zero desk clipping) */
export const DESK_OBSTACLES: ReadonlyArray<{ id: string; x0: number; y0: number; x1: number; y1: number }> = [
  { id: 'coffee-cabinet', x0: 55, y0: 190, x1: 410, y1: 374 },
  { id: 'restroom-box', x0: 76, y0: 416, x1: 365, y1: 774 },
  { id: 'desk-lu', x0: 498, y0: 175, x1: 892, y1: 392 },
  { id: 'desk-su', x0: 948, y0: 175, x1: 1342, y1: 392 },
  { id: 'desk-xu', x0: 1398, y0: 175, x1: 1792, y1: 392 },
  { id: 'desk-chen', x0: 498, y0: 582, x1: 894, y1: 806 },
  { id: 'desk-tang', x0: 978, y0: 582, x1: 1374, y1: 806 },
]

export interface EngineConfig {
  hero: HeroId
  taskTarget: PersonId | null
  paused: boolean
  reduced: boolean
  active: boolean
  quiet: boolean
  autoLife: boolean
  sceneKey: string
}

export interface TransitionCallbacks {
  onEnterComputer?: (hero: HeroId) => void
}

const SLACK_LEAN_MS = 650
const SLACK_REST_MS = 2800
const SLACK_RECOVER_MS = 600

const COFFEE_PICKUP_MS = 520
const COFFEE_SIP_MS = 2300
const COFFEE_PUTDOWN_MS = 520

const DOOR_SWING_MS = 480
const DOOR_STEP_MS = 460
const INSIDE_RESTROOM_MS = 2400

const AUTO_COOLDOWN_MS = 4200
const TRANSITION_DURATION_MS = 960
const WALK_CYCLE_PERIOD_MS = 560

export class OfficeMotionEngine {
  private cfg: EngineConfig
  private callbacks: TransitionCallbacks
  private activeMotion: ActiveMotionState | null = null
  private currentRoute: Point2D[] = []
  private coffeeOccupiedBy: PersonId | null = null
  private coffeeCupTaken = false
  private restroomOccupiedBy: PersonId | null = null
  private restroomDoorAngle = 0
  private autoCooldownMs = 2400
  private autoCursor = 0
  private uptimeMs = 0
  private completedActions = 0

  // Camera zoom-in transition state (strict single-emit guarantee)
  private transitioning = false
  private transitionElapsedMs = 0
  private transitionHero: HeroId = 'chen'
  private transitionEmittedForCurrent = false
  private transitionEmittedCount = 0

  constructor(initial: Partial<EngineConfig> = {}, callbacks: TransitionCallbacks = {}) {
    this.cfg = {
      hero: initial.hero ?? 'chen',
      taskTarget: initial.taskTarget ?? null,
      paused: initial.paused ?? false,
      reduced: initial.reduced ?? false,
      active: initial.active ?? true,
      quiet: initial.quiet ?? false,
      autoLife: initial.autoLife ?? true,
      sceneKey: initial.sceneKey ?? 'default',
    }
    this.callbacks = callbacks
  }

  public setConfig(next: Partial<EngineConfig>): void {
    const prev = { ...this.cfg }
    this.cfg = { ...this.cfg, ...next }

    // Scene key change (switching class, lesson, viewpoint, or reset) cancels everything & releases all props
    if (next.sceneKey !== undefined && next.sceneKey !== prev.sceneKey) {
      this.resetScene()
      return
    }

    // Switching hero or taskTarget immediately recalls that person if they are currently away / slacking
    if (this.activeMotion) {
      if (this.activeMotion.person === this.cfg.hero || this.activeMotion.person === this.cfg.taskTarget) {
        this.cancelActiveMotion()
      }
    }

    // Quiet mode or reduced motion stops active background life actions and releases props
    if (this.cfg.quiet || this.cfg.reduced) {
      this.cancelActiveMotion()
    }

    // Pausing or leaving stage cancels an in-flight camera zoom without emitting stale enter-computer
    if ((this.cfg.paused || !this.cfg.active) && this.transitioning) {
      this.cancelTransition()
    }
  }

  public resetScene(): void {
    this.cancelActiveMotion()
    this.cancelTransition()
    this.autoCooldownMs = 2400
    this.autoCursor = 0
  }

  public quietAll(): void {
    this.cancelActiveMotion()
  }

  public cancelActiveMotion(): void {
    this.activeMotion = null
    this.currentRoute = []
    this.coffeeOccupiedBy = null
    this.coffeeCupTaken = false
    this.restroomOccupiedBy = null
    this.restroomDoorAngle = 0
    this.autoCooldownMs = AUTO_COOLDOWN_MS
  }

  public cancelTransition(): void {
    this.transitioning = false
    this.transitionElapsedMs = 0
    this.transitionEmittedForCurrent = false
  }

  /**
   * Enter the protagonist's computer (~1s zoom toward hero's orange-leaf screen).
   * Consecutive clicks while transitioning are ignored; skip=true or reduced=true finishes immediately and emits strictly once.
   */
  public enterComputer(skip = false): boolean {
    if (this.cfg.paused || !this.cfg.active) return false

    if (this.transitioning) {
      if (skip) {
        return this.finishTransitionOnce()
      }
      // Duplicate click while zooming -> strictly ignore so enter-computer fires only once
      return false
    }

    // Ensure hero is seated and background actions are cleanly suspended while approaching computer
    if (this.activeMotion && this.activeMotion.person === this.cfg.hero) {
      this.cancelActiveMotion()
    }

    this.transitionHero = this.cfg.hero
    this.transitionEmittedForCurrent = false

    if (skip || this.cfg.reduced) {
      this.transitioning = true
      this.transitionElapsedMs = TRANSITION_DURATION_MS
      return this.finishTransitionOnce()
    }

    this.transitioning = true
    this.transitionElapsedMs = 0
    return true
  }

  public skipTransition(): boolean {
    if (!this.transitioning) return false
    return this.finishTransitionOnce()
  }

  private finishTransitionOnce(): boolean {
    if (!this.transitioning || this.transitionEmittedForCurrent) return false
    this.transitionEmittedForCurrent = true
    this.transitioning = false
    this.transitionElapsedMs = 0
    this.transitionEmittedCount++
    this.callbacks.onEnterComputer?.(this.transitionHero)
    return true
  }

  public isProtected(person: PersonId): boolean {
    return person === this.cfg.hero || person === this.cfg.taskTarget
  }

  public canTrigger(person: PersonId, kind: LifeActionKind): { ok: boolean; reason?: string } {
    if (this.cfg.paused) return { ok: false, reason: '课堂已暂停，画面冻结中' }
    if (!this.cfg.active) return { ok: false, reason: '当前已切离办公室，后台动作挂起' }
    if (this.cfg.quiet) return { ok: false, reason: '已开启全员安静工作' }
    if (this.transitioning) return { ok: false, reason: '正在推镜进入电脑，暂停发起新动作' }

    if (kind !== 'slack' && this.isProtected(person)) {
      return { ok: false, reason: `${PERSON_MAP[person].label}是当前主角或任务对象，需留在工位` }
    }
    if (kind === 'slack' && person === this.cfg.hero) {
      return { ok: false, reason: `${PERSON_MAP[person].label}是当前主角，保持随时可操作状态` }
    }
    if (this.activeMotion) {
      return { ok: false, reason: `${PERSON_MAP[this.activeMotion.person].label}正在活动，同时至多一人动作` }
    }
    if (kind === 'coffee' && this.coffeeOccupiedBy) {
      return { ok: false, reason: '咖啡台已被占用' }
    }
    if (kind === 'restroom' && this.restroomOccupiedBy) {
      return { ok: false, reason: '洗手间已被占用' }
    }
    return { ok: true }
  }

  public triggerAction(person: PersonId, kind: LifeActionKind): { ok: boolean; reason?: string } {
    const check = this.canTrigger(person, kind)
    if (!check.ok) return check

    if (kind === 'slack') {
      const seat = PERSON_MAP[person]
      this.activeMotion = {
        person,
        kind: 'slack',
        phase: 'slack_lean',
        phaseElapsedMs: 0,
        phaseDurationMs: SLACK_LEAN_MS,
        foot: { x: seat.x + seat.width / 2, y: seat.y + seat.height },
        pose: 'stand',
        flipX: false,
        bobY: 0,
        tiltDeg: 0,
        shadowScale: 1,
        opacity: 1,
        clipToDoorway: false,
        segmentIndex: 0,
        segmentProgress: 0,
        walkCycleMs: 0,
      }
      this.currentRoute = []
      return { ok: true }
    }

    const route = kind === 'coffee' ? getCoffeeRoute(person) : getRestroomRoute(person)
    const dist = polylineLength(route)
    const duration = Math.max(700, Math.round((dist / WALK_SPEED_PX_PER_SEC) * 1000))
    this.currentRoute = route

    if (kind === 'coffee') {
      this.coffeeOccupiedBy = person
      this.coffeeCupTaken = false
    } else {
      this.restroomOccupiedBy = person
      this.restroomDoorAngle = 0
    }

    const firstSample = samplePolyline(route, 0)
    const initialDir = this.computeWalkPose(firstSample.dx, firstSample.dy, 0)

    this.activeMotion = {
      person,
      kind,
      phase: 'walk_to_target',
      phaseElapsedMs: 0,
      phaseDurationMs: duration,
      foot: { ...firstSample.foot },
      pose: initialDir.pose,
      flipX: initialDir.flipX,
      bobY: initialDir.bobY,
      tiltDeg: initialDir.tiltDeg,
      shadowScale: initialDir.shadowScale,
      opacity: 1,
      clipToDoorway: false,
      segmentIndex: 0,
      segmentProgress: 0,
      walkCycleMs: 0,
    }
    return { ok: true }
  }

  /** Clicking a colleague's seat interrupts slacking immediately so teacher/student never waits */
  public onSeatClicked(person: PersonId): void {
    if (this.activeMotion && this.activeMotion.person === person && this.activeMotion.kind === 'slack') {
      this.cancelActiveMotion()
    }
  }

  public tick(rawDtMs: number): void {
    const dtMs = Math.max(0, Math.min(rawDtMs, 120))
    if (dtMs === 0) return

    // Frozen when paused or suspended while away from office
    if (this.cfg.paused || !this.cfg.active) {
      return
    }

    this.uptimeMs += dtMs

    // Advance camera transition if active (freezes life motions during approach)
    if (this.transitioning) {
      this.transitionElapsedMs += dtMs
      if (this.transitionElapsedMs >= TRANSITION_DURATION_MS) {
        this.finishTransitionOnce()
      }
      return
    }

    // Advance active life motion
    if (this.activeMotion) {
      this.advanceMotion(dtMs)
      return
    }

    // Auto scheduler when idle, not quiet, not reduced
    if (this.cfg.autoLife && !this.cfg.quiet && !this.cfg.reduced) {
      this.autoCooldownMs -= dtMs
      if (this.autoCooldownMs <= 0) {
        this.scheduleNextAutoAction()
        this.autoCooldownMs = AUTO_COOLDOWN_MS
      }
    }
  }

  private scheduleNextAutoAction(): void {
    const candidates = ALL_PEOPLE.filter((p) => !this.isProtected(p))
    if (candidates.length === 0) return
    const person = candidates[this.autoCursor % candidates.length]
    const kinds: LifeActionKind[] = ['coffee', 'slack', 'restroom']
    const kind = kinds[Math.floor(this.autoCursor / candidates.length) % kinds.length]
    this.autoCursor++
    this.triggerAction(person, kind)
  }

  private advanceMotion(dtMs: number): void {
    const m = this.activeMotion
    if (!m) return

    m.phaseElapsedMs += dtMs
    const t = m.phaseDurationMs > 0 ? Math.min(1, m.phaseElapsedMs / m.phaseDurationMs) : 1

    switch (m.phase) {
      case 'slack_lean': {
        m.tiltDeg = -4.5 * easeInOut(t)
        m.bobY = 3.5 * easeInOut(t)
        if (t >= 1) this.enterPhase('slack_rest', SLACK_REST_MS)
        break
      }
      case 'slack_rest': {
        // Gentle breathing sway while daydreaming in seat
        const sway = Math.sin((m.phaseElapsedMs / 1000) * Math.PI * 1.1)
        m.tiltDeg = -4.5 + sway * 1.4
        m.bobY = 3.5 + sway * 1.0
        if (t >= 1) this.enterPhase('slack_recover', SLACK_RECOVER_MS)
        break
      }
      case 'slack_recover': {
        const inv = 1 - easeInOut(t)
        m.tiltDeg = -4.5 * inv
        m.bobY = 3.5 * inv
        if (t >= 1) this.completeMotion()
        break
      }

      case 'walk_to_target': {
        m.walkCycleMs += dtMs
        const sample = samplePolyline(this.currentRoute, t)
        m.foot = sample.foot
        m.segmentIndex = sample.segIndex
        m.segmentProgress = sample.segProgress
        const wp = this.computeWalkPose(sample.dx, sample.dy, m.walkCycleMs)
        m.pose = wp.pose
        m.flipX = wp.flipX
        m.bobY = wp.bobY
        m.tiltDeg = wp.tiltDeg
        m.shadowScale = wp.shadowScale

        if (t >= 1) {
          if (m.kind === 'coffee') {
            m.foot = { ...COFFEE_BAR.standFoot }
            m.pose = 'stand'
            m.flipX = false
            m.bobY = 0
            m.tiltDeg = 0
            m.shadowScale = 1
            this.enterPhase('coffee_pickup', COFFEE_PICKUP_MS)
          } else {
            m.foot = { ...RESTROOM_DOOR.outsideFoot }
            m.pose = 'walk_back'
            m.flipX = false
            m.bobY = 0
            m.tiltDeg = 0
            m.shadowScale = 1
            this.enterPhase('door_open_enter', DOOR_SWING_MS)
          }
        }
        break
      }

      case 'coffee_pickup': {
        m.pose = 'stand'
        m.bobY = -2 * Math.sin(t * Math.PI)
        if (t >= 0.55) {
          this.coffeeCupTaken = true
          m.pose = 'coffee'
        }
        if (t >= 1) this.enterPhase('coffee_sip', COFFEE_SIP_MS)
        break
      }

      case 'coffee_sip': {
        this.coffeeCupTaken = true
        m.pose = 'coffee'
        m.flipX = false
        // Gentle sipping nod & slight head tilt
        const sipWave = Math.sin(t * Math.PI * 2)
        m.tiltDeg = -2.2 * Math.max(0, sipWave)
        m.bobY = -1.5 * Math.max(0, sipWave)
        if (t >= 1) this.enterPhase('coffee_putdown', COFFEE_PUTDOWN_MS)
        break
      }

      case 'coffee_putdown': {
        m.bobY = -1.5 * Math.sin(t * Math.PI)
        m.tiltDeg = 0
        if (t >= 0.45) {
          this.coffeeCupTaken = false
          m.pose = 'stand'
        }
        if (t >= 1) {
          this.startWalkBack()
        }
        break
      }

      case 'door_open_enter': {
        m.pose = 'walk_back'
        m.flipX = false
        m.foot = { ...RESTROOM_DOOR.outsideFoot }
        this.restroomDoorAngle = 64 * easeInOut(t)
        if (t >= 1) {
          m.clipToDoorway = true
          this.enterPhase('enter_restroom', DOOR_STEP_MS)
        }
        break
      }

      case 'enter_restroom': {
        m.walkCycleMs += dtMs
        m.clipToDoorway = true
        const e = easeInOut(t)
        m.foot = {
          x: RESTROOM_DOOR.outsideFoot.x + (RESTROOM_DOOR.thresholdFoot.x - RESTROOM_DOOR.outsideFoot.x) * e,
          y: RESTROOM_DOOR.outsideFoot.y + (RESTROOM_DOOR.thresholdFoot.y - RESTROOM_DOOR.outsideFoot.y) * e,
        }
        const wp = this.computeWalkPose(0, -1, m.walkCycleMs)
        m.pose = wp.pose
        m.flipX = wp.flipX
        m.bobY = wp.bobY
        m.opacity = Math.max(0, 1 - Math.max(0, (t - 0.45) / 0.55))
        this.restroomDoorAngle = 64 * (1 - Math.max(0, (t - 0.65) / 0.35))
        if (t >= 1) {
          m.opacity = 0
          this.restroomDoorAngle = 0
          this.enterPhase('inside_restroom', INSIDE_RESTROOM_MS)
        }
        break
      }

      case 'inside_restroom': {
        // Completely inside; zero interior visible; door shut
        m.opacity = 0
        m.clipToDoorway = true
        this.restroomDoorAngle = 0
        if (t >= 1) {
          this.enterPhase('door_open_exit', DOOR_SWING_MS)
        }
        break
      }

      case 'door_open_exit': {
        m.opacity = 0
        m.clipToDoorway = true
        this.restroomDoorAngle = 64 * easeInOut(t)
        if (t >= 1) {
          this.enterPhase('exit_restroom', DOOR_STEP_MS)
        }
        break
      }

      case 'exit_restroom': {
        m.walkCycleMs += dtMs
        m.clipToDoorway = t < 0.72
        const e = easeInOut(t)
        m.foot = {
          x: RESTROOM_DOOR.thresholdFoot.x + (RESTROOM_DOOR.outsideFoot.x - RESTROOM_DOOR.thresholdFoot.x) * e,
          y: RESTROOM_DOOR.thresholdFoot.y + (RESTROOM_DOOR.outsideFoot.y - RESTROOM_DOOR.thresholdFoot.y) * e,
        }
        const wp = this.computeWalkPose(1, 0.2, m.walkCycleMs)
        m.pose = wp.pose
        m.flipX = wp.flipX
        m.bobY = wp.bobY
        m.opacity = Math.min(1, t / 0.45)
        this.restroomDoorAngle = 64
        if (t >= 1) {
          m.opacity = 1
          m.clipToDoorway = false
          this.enterPhase('door_close_exit', Math.round(DOOR_SWING_MS * 0.75))
        }
        break
      }

      case 'door_close_exit': {
        m.opacity = 1
        m.clipToDoorway = false
        m.pose = 'stand'
        m.flipX = true
        m.bobY = 0
        this.restroomDoorAngle = 64 * (1 - easeInOut(t))
        if (t >= 1) {
          this.restroomDoorAngle = 0
          this.startWalkBack()
        }
        break
      }

      case 'walk_back': {
        m.walkCycleMs += dtMs
        const rev = [...this.currentRoute].reverse()
        const sample = samplePolyline(rev, t)
        m.foot = sample.foot
        m.segmentIndex = sample.segIndex
        m.segmentProgress = sample.segProgress
        const wp = this.computeWalkPose(sample.dx, sample.dy, m.walkCycleMs)
        m.pose = wp.pose
        m.flipX = wp.flipX
        m.bobY = wp.bobY
        m.tiltDeg = wp.tiltDeg
        m.shadowScale = wp.shadowScale
        if (t >= 1) {
          this.completeMotion()
        }
        break
      }

      default:
        this.completeMotion()
    }
  }

  private startWalkBack(): void {
    const dist = polylineLength(this.currentRoute)
    const duration = Math.max(700, Math.round((dist / WALK_SPEED_PX_PER_SEC) * 1000))
    this.enterPhase('walk_back', duration)
  }

  private enterPhase(phase: ActiveMotionState['phase'], durationMs: number): void {
    if (!this.activeMotion) return
    this.activeMotion.phase = phase
    this.activeMotion.phaseElapsedMs = 0
    this.activeMotion.phaseDurationMs = durationMs
  }

  private completeMotion(): void {
    this.completedActions++
    this.cancelActiveMotion()
  }

  /**
   * 4-phase genuine walk cycle with stride alternation, vertical center-of-mass bounce,
   * subtle stride lean, and dynamic foot-contact shadow scaling (never single-sprite sliding).
   */
  private computeWalkPose(
    dx: number,
    dy: number,
    cycleMs: number,
  ): { pose: PoseKind; flipX: boolean; bobY: number; tiltDeg: number; shadowScale: number } {
    const phase = (cycleMs % WALK_CYCLE_PERIOD_MS) / WALK_CYCLE_PERIOD_MS
    // Going upward along corridor -> genuine back-view walking stride
    const walkingUp = dy < -12 && Math.abs(dy) >= Math.abs(dx) * 0.75

    // 4-step cycle: 0..0.25 stride A (contact), 0.25..0.50 passing (apex lift), 0.50..0.75 stride B (contact), 0.75..1.00 passing (apex lift)
    const bounceWave = Math.abs(Math.sin(phase * Math.PI * 2))
    const bobY = -6.5 * bounceWave
    const shadowScale = 1.0 - 0.11 * bounceWave

    if (walkingUp) {
      const rightStep = phase >= 0.5
      return {
        pose: 'walk_back',
        flipX: rightStep,
        bobY,
        tiltDeg: (rightStep ? 1.8 : -1.8) * Math.sin((phase % 0.5) * 2 * Math.PI),
        shadowScale,
      }
    }

    // Walking horizontally / slightly downward: source walk_a & walk_b face left -> flipX=true when moving right
    // Clean 50/50 alternating stride across all 5 colleagues with 2-peak vertical bounce & foot-shadow pulse
    const movingRight = dx > 8
    const pose: PoseKind = phase < 0.5 ? 'walk_a' : 'walk_b'
    const strideTilt = (phase < 0.5 ? -1 : 1) * 1.8 * Math.sin((phase % 0.5) * 2 * Math.PI)
    return {
      pose,
      flipX: movingRight,
      bobY,
      tiltDeg: movingRight ? -strideTilt : strideTilt,
      shadowScale,
    }
  }

  public getSnapshot(): OfficeRuntimeSnapshot {
    const m = this.activeMotion
    const emptySeats: PersonId[] = []
    const visibleCounts: Record<PersonId, number> = { lu: 1, su: 1, xu: 1, chen: 1, tang: 1 }

    if (m && m.kind !== 'slack') {
      emptySeats.push(m.person)
      // When away from seat: seated sprite is HIDDEN; walker is visible ONLY if opacity > 0
      visibleCounts[m.person] = m.opacity > 0.01 ? 1 : 0
    }

    return {
      sceneKey: this.cfg.sceneKey,
      hero: this.cfg.hero,
      taskTarget: this.cfg.taskTarget,
      paused: this.cfg.paused,
      reduced: this.cfg.reduced,
      active: this.cfg.active,
      quiet: this.cfg.quiet,
      transitioning: this.transitioning,
      transitionProgress: this.transitioning ? Math.min(1, this.transitionElapsedMs / TRANSITION_DURATION_MS) : 0,
      transitionEmittedCount: this.transitionEmittedCount,
      coffeeOccupiedBy: this.coffeeOccupiedBy,
      coffeeCupTaken: this.coffeeCupTaken,
      restroomOccupiedBy: this.restroomOccupiedBy,
      restroomDoorAngle: Math.round(this.restroomDoorAngle * 10) / 10,
      activeMotion: m ? { ...m, foot: { ...m.foot } } : null,
      visibleCounts,
      emptySeats,
      uptimeMs: Math.round(this.uptimeMs),
      completedActions: this.completedActions,
    }
  }
}

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
}

export function isPointInsideDeskObstacle(pt: Point2D): string | null {
  for (const ob of DESK_OBSTACLES) {
    if (pt.x > ob.x0 && pt.x < ob.x1 && pt.y > ob.y0 && pt.y < ob.y1) {
      return ob.id
    }
  }
  return null
}
