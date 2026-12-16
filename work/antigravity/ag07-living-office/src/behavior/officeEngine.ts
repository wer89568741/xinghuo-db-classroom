// Autonomous Multi-Character Living Office Simulation Engine
// Manages per-character personality profiles, action queues, cooldowns, resource locks,
// natural colleague interactions, click-to-talk interruption/resume, and teacher/story controls.

import { reactive } from 'vue'
import {
  ACTION_CATALOG,
  evaluateActionPose,
  type ActionId,
  type EvaluatedPose,
} from '../animation/actionLibrary'
import {
  CAST,
  COFFEE_BREW_PT,
  COFFEE_SIP_PT,
  PATROL_POINTS,
  PEEK_CHEN_SPOT,
  RESTROOM_PT,
  SEAT_GEOMETRY,
  SU_BACK_EXIT_WAYPOINTS,
  VISIT_SPOTS,
  computeRoute,
  type CharacterId,
  type Facing,
  type Pt,
} from '../navigation/officeMap'
import {
  PRESET_NORMAL_OFFICE,
  type CourseOfficeConfig,
  type OfficeEventCallbacks,
  type StoryDirective,
  type TeacherControlState,
} from '../api/officeApi'
import {
  createEnvironmentState,
  tickEnvironment,
  type EnvironmentState,
} from '../environment/ambientSystem'

export type TripKind = 'none' | 'coffee' | 'restroom' | 'visit' | 'patrol' | 'peek_chen'

export interface CharacterRuntime {
  id: CharacterId
  present: boolean
  /** High-level macro state */
  macroState: 'seated' | 'standing_up' | 'walking' | 'at_goal' | 'sitting_down' | 'talking'
  /** Active animation clip */
  action: ActionId
  /** Elapsed time inside active action (seconds) */
  actionTime: number
  /** Duration for current non-looping action */
  actionDuration: number
  /** Current world foot position (1344x756) */
  pos: Pt
  facing: Facing
  /** Remaining corridor waypoints */
  path: Pt[]
  /** Cumulative distance walked (drives 8-frame gait without foot sliding!) */
  walkDistance: number
  /** Speed multiplier (1.0 normal, 1.8 brisk recall) */
  speedMul: number
  /** Horizontal/vertical lane bias to avoid overlapping other walkers */
  laneBias: number
  /** Current away trip intent */
  trip: TripKind
  tripStep: 'outbound' | 'goal' | 'peek_stop' | 'returning'
  visitTarget: CharacterId | null
  visitedBy: CharacterId | null
  patrolIndex: number
  /** Seconds until next autonomous seated decision */
  nextDecision: number
  /** Per-action cooldown timestamps (simClock seconds) */
  cooldowns: Partial<Record<ActionId | TripKind, number>>
  /** Saved state before click-to-talk so character naturally resumes after talking */
  savedBeforeTalk: {
    macroState: CharacterRuntime['macroState']
    action: ActionId
    actionTime: number
    actionDuration: number
    facing: Facing
    path: Pt[]
  } | null
  /** Last evaluated continuous pose for renderer & Director Mode */
  pose: EvaluatedPose
  /** Blink cycle phase */
  blinkTimer: number
  isBlinking: boolean
  /** Brief status label for Director Mode telemetry */
  statusText: string
}

export interface OfficeSimulation {
  clock: number
  speed: number // 0.25 | 0.5 | 1 | 2 | 4
  config: CourseOfficeConfig
  teacher: TeacherControlState
  env: EnvironmentState
  actors: Record<CharacterId, CharacterRuntime>
  coffeeUser: CharacterId | null
  doorUser: CharacterId | null
  activeTalker: CharacterId | null
  recentEvents: string[]
  /** Director Mode single-actor override (null in normal Experience Mode) */
  directorOverride: {
    enabled: boolean
    who: CharacterId
    action: ActionId
    loop: boolean
    facing: Facing
    isolated: boolean
  }
}

const WALK_SPEED_BASE = 96 // logical px/sec matching 112px stride cycle cleanly!
export const MAX_AWAY = 3

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min)
}

function makeActor(id: CharacterId, idx: number, availableSprites: Set<string>): CharacterRuntime {
  const geom = SEAT_GEOMETRY[id]
  const initialAction: ActionId = id === 'su' ? 'work_mouse' : 'work_typing'
  const actor: CharacterRuntime = {
    id,
    present: true,
    macroState: 'seated',
    action: initialAction,
    actionTime: idx * 0.9,
    actionDuration: 4.0,
    pos: { ...geom.standFeet },
    facing: 'front',
    path: [],
    walkDistance: 0,
    speedMul: 1,
    laneBias: 0,
    trip: 'none',
    tripStep: 'outbound',
    visitTarget: null,
    visitedBy: null,
    patrolIndex: 0,
    // Stagger initial decision timers so nobody acts in lockstep!
    nextDecision: rand(2.2 + idx * 1.4, 5.8 + idx * 1.9),
    cooldowns: {},
    savedBeforeTalk: null,
    pose: evaluateActionPose(id, initialAction, idx * 0.9, 'front', availableSprites, 0),
    blinkTimer: rand(1.2, 4.5),
    isBlinking: false,
    statusText: '专注办公中',
  }
  return actor
}

export class LivingOfficeEngine {
  public readonly state: OfficeSimulation
  private spriteSets: Record<CharacterId, Set<string>>
  private callbacks: OfficeEventCallbacks

  constructor(
    spriteSets: Record<CharacterId, Set<string>>,
    initialConfig: CourseOfficeConfig = PRESET_NORMAL_OFFICE,
    callbacks: OfficeEventCallbacks = {},
  ) {
    this.spriteSets = spriteSets
    this.callbacks = callbacks
    const actors = Object.fromEntries(
      CAST.map((id, i) => [id, makeActor(id, i, spriteSets[id] || new Set())]),
    ) as Record<CharacterId, CharacterRuntime>

    this.state = reactive({
      clock: 0,
      speed: 1,
      config: { ...initialConfig },
      teacher: {
        quietMode: false,
        fullPaused: false,
        reducedMotion: false,
        disableEnvironment: false,
        backgroundPaused: false,
        showNameTags: false,
      },
      env: createEnvironmentState(),
      actors,
      coffeeUser: null,
      doorUser: null,
      activeTalker: null,
      recentEvents: [],
      directorOverride: {
        enabled: false,
        who: 'tang',
        action: 'drink_coffee_desk',
        loop: true,
        facing: 'right',
        isolated: false,
      },
    })

    this.applyCourseConfig(initialConfig)
  }

  public setCallbacks(cb: OfficeEventCallbacks): void {
    this.callbacks = cb
  }

  private logEvent(text: string): void {
    const mm = Math.floor(this.state.clock / 60)
    const ss = Math.floor(this.state.clock % 60)
    const stamp = `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`
    this.state.recentEvents.unshift(`[${stamp}] ${text}`)
    if (this.state.recentEvents.length > 16) this.state.recentEvents.pop()
  }

  public awayCount(): number {
    return CAST.filter((id) => {
      const a = this.state.actors[id]
      return a.present && a.macroState !== 'seated' && !(a.macroState === 'talking' && a.savedBeforeTalk?.macroState === 'seated')
    }).length
  }

  public canLeaveSeat(id: CharacterId): boolean {
    const { config, teacher } = this.state
    if (teacher.quietMode || teacher.reducedMotion || config.inStory) return false
    if (!this.state.actors[id].present) return false
    if (!config.canLeaveSeat.includes(id)) return false
    if (config.ticketPinned.includes(id)) return false
    return true
  }

  /** Apply a course preset (Normal Office, Lesson 24 Lu-on-Leave, All-Free Demo, etc.) */
  public applyCourseConfig(cfg: CourseOfficeConfig): void {
    this.state.config = {
      ...cfg,
      onDuty: [...cfg.onDuty],
      onLeave: [...cfg.onLeave],
      canLeaveSeat: [...cfg.canLeaveSeat],
      ticketPinned: [...cfg.ticketPinned],
      leaveNotes: cfg.leaveNotes ? { ...cfg.leaveNotes } : undefined,
    }
    this.seatAllImmediately()
    for (const id of CAST) {
      const a = this.state.actors[id]
      a.present = cfg.onDuty.includes(id) && !cfg.onLeave.includes(id)
      a.statusText = a.present ? '正常在岗办公' : '今日休假（空工位）'
    }
    this.logEvent(`切换场景配置：${cfg.lessonTitle}`)
  }

  /** Immediately settle everyone back into seated work posture (reset / course switch) */
  public seatAllImmediately(): void {
    this.state.coffeeUser = null
    this.state.doorUser = null
    this.state.activeTalker = null
    this.state.env.coffeeBrewing = false
    this.state.env.doorOpen = 0
    for (let i = 0; i < CAST.length; i++) {
      const id = CAST[i]
      const a = this.state.actors[id]
      a.macroState = 'seated'
      a.action = id === 'su' ? 'work_mouse' : 'work_typing'
      a.actionTime = i * 0.7
      a.actionDuration = 4.0
      a.pos = { ...SEAT_GEOMETRY[id].standFeet }
      a.path = []
      a.trip = 'none'
      a.visitTarget = null
      a.visitedBy = null
      a.savedBeforeTalk = null
      a.speedMul = 1
      a.nextDecision = rand(2.5 + i * 1.1, 6.0 + i * 1.6)
      a.pose = evaluateActionPose(id, a.action, a.actionTime, a.facing, this.spriteSets[id], 0)
      a.statusText = a.present ? '正常办公中' : '休假中'
    }
  }

  /** Teacher control: F7 Quiet Mode */
  public setQuietMode(on: boolean): void {
    this.state.teacher.quietMode = on
    if (on) {
      this.logEvent('教师开启安静模式（F7）：停止主动离座与闲置互动')
      for (const id of CAST) {
        const a = this.state.actors[id]
        if (!a.present || a.macroState === 'talking') continue
        if (a.macroState === 'seated') {
          this.setSeatedAction(a, 'work_typing', 4.0, '安静办公')
        } else if (a.macroState === 'walking' || a.macroState === 'at_goal' || a.macroState === 'standing_up') {
          this.recallToSeat(a, 1.8)
        }
      }
    } else {
      this.logEvent('教师关闭安静模式：恢复自然办公节奏')
    }
  }

  /** Teacher control: F8 Full Pause */
  public setFullPaused(paused: boolean): void {
    this.state.teacher.fullPaused = paused
    this.logEvent(paused ? '教师完全暂停（F8）：冻结动画与计时' : '恢复运行：从原状态无缝继续')
  }

  public setReducedMotion(on: boolean): void {
    this.state.teacher.reducedMotion = on
    if (on) {
      this.seatAllImmediately()
      this.logEvent('开启减少动态：全员保持静态工位可用')
    } else {
      this.logEvent('关闭减少动态：恢复办公室动画')
    }
  }

  public setBackgroundPaused(paused: boolean): void {
    this.state.teacher.backgroundPaused = paused
  }

  /** Story event interface: interrupt ambient behaviors and place characters cleanly */
  public beginStory(directives: StoryDirective[]): void {
    this.state.config.inStory = true
    this.callbacks.onStoryStateChange?.(true)
    this.seatAllImmediately()
    for (const d of directives) {
      const a = this.state.actors[d.id]
      if (!a || !a.present) continue
      if (d.action === 'seat_work') {
        this.setSeatedAction(a, 'work_typing', 4.0, '剧情就位')
      } else if (d.action === 'look_at_hero') {
        this.setSeatedAction(a, 'greet_seated', 999, '剧情关注主角')
      } else if (d.action === 'stand_at' && d.pos) {
        a.macroState = 'at_goal'
        a.pos = { ...d.pos }
        a.facing = d.facing || 'front'
        a.action = 'greet_standing'
        a.actionTime = 0
        a.actionDuration = 999
        a.pose = evaluateActionPose(a.id, a.action, 0, a.facing, this.spriteSets[a.id], 0)
      }
    }
    this.logEvent('正式剧情接管：相关角色进入剧情状态')
  }

  public endStory(): void {
    this.state.config.inStory = false
    this.callbacks.onStoryStateChange?.(false)
    this.seatAllImmediately()
    this.logEvent('正式剧情结束：恢复办公室自主运行')
  }

  /** Click a colleague (whether seated or walking!) to interrupt cleanly and turn toward hero */
  public clickColleague(id: CharacterId): void {
    const a = this.state.actors[id]
    if (!a || !a.present) return

    // Toggle off if clicking the same talking colleague
    if (this.state.activeTalker === id) {
      this.resumeColleague(id)
      return
    }
    // Resume any previously talking colleague first
    if (this.state.activeTalker && this.state.activeTalker !== id) {
      this.resumeColleague(this.state.activeTalker)
    }

    // Cannot click someone currently hidden behind closed restroom door
    if (a.macroState === 'at_goal' && a.trip === 'restroom' && a.pose.alpha < 0.25) return

    const wasWalking = a.macroState === 'walking' || a.macroState === 'at_goal' || a.macroState === 'standing_up'
    a.savedBeforeTalk = {
      macroState: a.macroState,
      action: a.action,
      actionTime: a.actionTime,
      actionDuration: a.actionDuration,
      facing: a.facing,
      path: a.path.map((p) => ({ ...p })),
    }
    a.macroState = 'talking'
    a.facing = 'front'
    a.action = wasWalking ? 'greet_standing' : 'greet_seated'
    a.actionTime = 0
    a.actionDuration = 999
    a.statusText = wasWalking ? '停步转向 · 准备交谈' : '转头看向主角 · 准备交谈'
    a.pose = evaluateActionPose(a.id, a.action, 0, a.facing, this.spriteSets[a.id], a.walkDistance)
    this.state.activeTalker = id
    this.logEvent(`点击 ${id}（${wasWalking ? '行走中停步转身' : '工位转头响应'}）`)
    this.callbacks.onColleagueClick?.(id, wasWalking)
  }

  /** End conversation and naturally restore colleague's previous activity */
  public resumeColleague(id?: CharacterId): void {
    const targetId = id ?? this.state.activeTalker
    if (!targetId) return
    const a = this.state.actors[targetId]
    if (!a || a.macroState !== 'talking') return

    const saved = a.savedBeforeTalk
    a.savedBeforeTalk = null
    if (this.state.activeTalker === targetId) this.state.activeTalker = null

    if (saved) {
      if (saved.macroState === 'seated') {
        a.macroState = 'seated'
        this.setSeatedAction(a, 'work_typing', rand(3.5, 6.0), '交谈结束恢复办公')
      } else {
        a.macroState = saved.macroState
        a.action = saved.action
        a.actionTime = saved.actionTime
        a.actionDuration = saved.actionDuration
        a.facing = saved.facing
        a.path = saved.path
        a.statusText = '交谈结束继续行程'
      }
    } else {
      a.macroState = 'seated'
      this.setSeatedAction(a, 'work_typing', 4.0, '恢复办公')
    }
    a.pose = evaluateActionPose(a.id, a.action, a.actionTime, a.facing, this.spriteSets[a.id], a.walkDistance)
    this.logEvent(`${targetId} 交谈结束，恢复原有行为`)
    this.callbacks.onColleagueResume?.(targetId)
  }

  /** Director Mode / Scenario Triggers */
  public triggerBehavior(
    id: CharacterId,
    behavior:
      | 'work_typing'
      | 'work_mouse'
      | 'think'
      | 'drink_coffee_desk'
      | 'stretch'
      | 'slack_signature'
      | 'fix_hair_or_glasses'
      | 'look_neighbor'
      | 'coffee_trip'
      | 'restroom_trip'
      | 'visit_trip'
      | 'patrol_trip'
      | 'tang_peek_chen'
      | 'su_caught_by_xu',
  ): void {
    const a = this.state.actors[id]
    if (!a || !a.present) return

    if (behavior === 'tang_peek_chen') {
      this.triggerTangPeekChenScenario()
      return
    }
    if (behavior === 'su_caught_by_xu') {
      this.triggerSuCaughtByXuScenario()
      return
    }

    if (a.macroState === 'talking') this.resumeColleague(id)

    if (behavior === 'coffee_trip') {
      this.startAwayTrip(a, 'coffee', true)
      return
    }
    if (behavior === 'restroom_trip') {
      this.startAwayTrip(a, 'restroom', true)
      return
    }
    if (behavior === 'visit_trip') {
      this.startAwayTrip(a, 'visit', true)
      return
    }
    if (behavior === 'patrol_trip') {
      this.startAwayTrip(a, 'patrol', true)
      return
    }

    // Seated action trigger
    if (a.macroState !== 'seated') {
      this.recallToSeat(a, 2.2)
      return
    }
    const def = ACTION_CATALOG[behavior]
    this.setSeatedAction(a, behavior, def.duration, def.label)
    this.logEvent(`触发 ${id}：${def.label}`)
  }

  /** Signature Interaction 1: Tang returns from coffee and peeks at Chen's screen */
  public triggerTangPeekChenScenario(): void {
    const tang = this.state.actors.tang
    const chen = this.state.actors.chen
    if (!tang.present || !chen.present) return
    if (chen.macroState !== 'seated') {
      chen.macroState = 'seated'
      chen.pos = { ...SEAT_GEOMETRY.chen.standFeet }
      this.setSeatedAction(chen, 'work_typing', 8.0, '专注敲代码')
    }
    this.releaseResources(tang)
    tang.macroState = 'standing_up'
    tang.action = 'stand_up'
    tang.actionTime = 0
    tang.actionDuration = ACTION_CATALOG.stand_up.duration
    tang.trip = 'peek_chen'
    tang.tripStep = 'outbound'
    tang.visitTarget = 'chen'
    tang.pos = { ...SEAT_GEOMETRY.tang.standFeet }
    tang.facing = 'right'
    tang.statusText = '起身去给陈一航看一眼屏幕'
    this.logEvent('互动演出：唐悦起身去看看陈一航的屏幕')
  }

  /** Signature Interaction 2: Su secretly playing handheld game gets startled as Xu patrols near */
  public triggerSuCaughtByXuScenario(): void {
    const su = this.state.actors.su
    const xu = this.state.actors.xu
    if (!su.present || !xu.present) return
    // Ensure Su is seated & gaming!
    this.releaseResources(su)
    su.macroState = 'seated'
    su.pos = { ...SEAT_GEOMETRY.su.standFeet }
    this.setSeatedAction(su, 'slack_signature', 14.0, '戴耳机偷偷玩掌机')

    // Start Xu patrolling right toward Su!
    this.releaseResources(xu)
    xu.macroState = 'standing_up'
    xu.action = 'stand_up'
    xu.actionTime = 0
    xu.actionDuration = ACTION_CATALOG.stand_up.duration
    xu.trip = 'patrol'
    xu.tripStep = 'outbound'
    xu.patrolIndex = 0
    xu.pos = { ...SEAT_GEOMETRY.xu.standFeet }
    xu.facing = 'right'
    xu.statusText = '主管许岚起身巡视办公室'
    this.logEvent('互动演出：苏瑾偷玩掌机，许岚起身巡视走近！')
  }

  /** Trigger 3 simultaneous away colleagues for testing & demo showcase */
  public triggerThreeAwayDemo(): void {
    const candidates: Array<{ id: CharacterId; trip: TripKind }> = [
      { id: 'tang', trip: 'coffee' },
      { id: 'xu', trip: 'patrol' },
      { id: 'su', trip: 'restroom' },
    ]
    for (const c of candidates) {
      const a = this.state.actors[c.id]
      if (a.present && a.macroState === 'seated') {
        this.startAwayTrip(a, c.trip, true)
      }
    }
    this.logEvent('演示三人同时离座：唐悦喝咖啡 + 许岚巡视 + 苏瑾去洗手间')
  }

  /** Main simulation tick — respects F8 full pause, reducedMotion, background pause, and Director Mode */
  public step(rawDt: number): void {
    const { teacher, directorOverride } = this.state
    if (teacher.fullPaused || teacher.backgroundPaused) return

    const dt = Math.min(0.05, Math.max(0, rawDt)) * this.state.speed
    if (dt <= 0) return

    this.state.clock += dt

    if (!teacher.reducedMotion && !teacher.disableEnvironment) {
      tickEnvironment(this.state.env, dt)
    }

    // Director Mode single-actor studio override
    if (directorOverride.enabled) {
      const a = this.state.actors[directorOverride.who]
      const def = ACTION_CATALOG[directorOverride.action]
      a.action = directorOverride.action
      a.facing = directorOverride.facing
      a.actionTime += dt
      if (a.actionTime > def.duration) {
        a.actionTime = directorOverride.loop ? a.actionTime % def.duration : def.duration
      }
      if (directorOverride.action === 'walk') {
        a.walkDistance += WALK_SPEED_BASE * dt
      }
      // Update coffee machine & door visuals when inspecting those actions!
      this.state.env.coffeeBrewing =
        directorOverride.action === 'coffee_machine' && a.actionTime < def.duration * 0.46
      if (directorOverride.action === 'restroom') {
        this.state.env.doorOpen = this.computeDoorOpenForTime(a.actionTime)
      } else {
        this.state.env.doorOpen = 0
      }
      a.pose = evaluateActionPose(
        a.id,
        a.action,
        a.actionTime,
        a.facing,
        this.spriteSets[a.id],
        a.walkDistance,
      )
      a.statusText = a.pose.phaseLabel
      return
    }

    if (teacher.reducedMotion) return

    // Update all 5 characters independently
    for (const id of CAST) {
      const a = this.state.actors[id]
      if (!a.present) continue
      this.tickActor(a, dt)
    }

    // Cross-character natural awareness checks!
    this.checkNaturalInteractions()
  }

  /** Step forward or backward by an exact frame delta in Director Mode (even while paused!) */
  public stepSingleFrame(deltaSec: number): void {
    const { directorOverride } = this.state
    if (directorOverride.enabled) {
      const a = this.state.actors[directorOverride.who]
      const def = ACTION_CATALOG[directorOverride.action]
      a.action = directorOverride.action
      a.facing = directorOverride.facing
      a.actionTime = Math.max(0, a.actionTime + deltaSec)
      if (a.actionTime > def.duration && directorOverride.loop) {
        a.actionTime = a.actionTime % def.duration
      }
      if (directorOverride.action === 'walk') {
        a.walkDistance = Math.max(0, a.walkDistance + WALK_SPEED_BASE * deltaSec)
      }
      a.pose = evaluateActionPose(
        a.id,
        a.action,
        a.actionTime,
        a.facing,
        this.spriteSets[a.id],
        a.walkDistance,
      )
      a.statusText = a.pose.phaseLabel
      return
    }
    // In whole-office paused mode, advance clock cleanly by deltaSec
    const prevPaused = this.state.teacher.fullPaused
    this.state.teacher.fullPaused = false
    this.step(Math.max(0.016, deltaSec))
    this.state.teacher.fullPaused = prevPaused
  }

  private tickActor(a: CharacterRuntime, dt: number): void {
    // Natural individualized blink clock
    a.blinkTimer -= dt
    if (a.blinkTimer <= 0) {
      if (a.isBlinking) {
        a.isBlinking = false
        a.blinkTimer = rand(2.6, 5.8)
      } else {
        a.isBlinking = true
        a.blinkTimer = rand(0.11, 0.16)
      }
    }

    a.actionTime += dt

    switch (a.macroState) {
      case 'seated': {
        // When a timed seated action completes, smoothly return to work_typing/mouse
        if (a.action !== 'work_typing' && a.action !== 'work_mouse' && a.actionTime >= a.actionDuration) {
          this.setSeatedAction(a, a.id === 'su' ? 'work_mouse' : 'work_typing', 4.0, '恢复正常办公')
        }
        a.nextDecision -= dt
        if (a.nextDecision <= 0) {
          this.makeSeatedDecision(a)
        }
        break
      }

      case 'standing_up': {
        if (a.actionTime >= a.actionDuration) {
          // Seamless handoff at EXACT standFeet -> step into corridor path!
          a.macroState = 'walking'
          a.action = 'walk'
          a.actionTime = 0
          a.walkDistance = 0
          a.laneBias = this.pickLaneBias(a.id)
          a.path = this.buildOutboundPath(a)
          a.statusText = this.tripStatusLabel(a.trip)
        }
        break
      }

      case 'walking': {
        const arrived = this.advanceWalk(a, dt)
        if (arrived) {
          this.onWalkArrived(a)
        }
        break
      }

      case 'at_goal': {
        if (a.trip === 'restroom') {
          this.state.env.doorOpen = this.computeDoorOpenForTime(a.actionTime)
        } else if (a.trip === 'coffee') {
          this.state.env.coffeeBrewing = a.actionTime < a.actionDuration * 0.46
        }
        if (a.actionTime >= a.actionDuration) {
          this.onGoalFinished(a)
        }
        break
      }

      case 'sitting_down': {
        if (a.actionTime >= a.actionDuration) {
          a.macroState = 'seated'
          a.trip = 'none'
          a.speedMul = 1
          a.pos = { ...SEAT_GEOMETRY[a.id].standFeet }
          this.setSeatedAction(a, a.id === 'su' ? 'work_mouse' : 'work_typing', 4.0, '回到工位继续工作')
          a.nextDecision = rand(5.5, 11.5)
        }
        break
      }

      case 'talking': {
        // Stays politely turned toward user until resumed
        break
      }
    }

    a.pose = evaluateActionPose(
      a.id,
      a.action,
      a.actionTime,
      a.facing,
      this.spriteSets[a.id],
      a.walkDistance,
    )
  }

  private setSeatedAction(a: CharacterRuntime, action: ActionId, duration: number, status: string): void {
    a.action = action
    a.actionTime = 0
    a.actionDuration = duration
    a.statusText = status
    a.cooldowns[action] = this.state.clock + rand(12, 24)
  }

  private isOnCooldown(a: CharacterRuntime, key: ActionId | TripKind): boolean {
    return (a.cooldowns[key] ?? 0) > this.state.clock
  }

  private makeSeatedDecision(a: CharacterRuntime): void {
    const levelMul =
      this.state.config.activityLevel === 'lively'
        ? 0.65
        : this.state.config.activityLevel === 'calm'
          ? 1.5
          : 1.0
    a.nextDecision = rand(4.2, 9.5) * levelMul

    if (this.state.teacher.quietMode || this.state.config.inStory) {
      if (a.action !== 'work_typing' && a.action !== 'work_mouse') {
        this.setSeatedAction(a, 'work_typing', 4.0, '安静办公')
      }
      return
    }
    if (a.visitedBy) return

    // Occasionally trigger a subtle monitor message notification ping for front-row interns
    if ((a.id === 'chen' || a.id === 'tang') && Math.random() < 0.14) {
      this.state.env.screenPing[a.id] = 3.2
    }

    // Decide between an away trip (if allowed & below MAX_AWAY) vs. an individualized seated habit
    const canGoAway = this.canLeaveSeat(a.id) && this.awayCount() < MAX_AWAY
    const awayChance = this.state.config.activityLevel === 'lively' ? 0.42 : 0.28

    if (canGoAway && Math.random() < awayChance) {
      const trip = this.pickPersonalityTrip(a)
      if (trip) {
        this.startAwayTrip(a, trip, false)
        return
      }
    }

    // Seated personality habits (unique per character!)
    const r = Math.random()
    switch (a.id) {
      case 'chen': {
        if (r < 0.28) this.setSeatedAction(a, 'work_typing', 5.0, '认真敲代码')
        else if (r < 0.44) this.setSeatedAction(a, 'work_mouse', 3.5, '切窗口看调试结果')
        else if (r < 0.60 && !this.isOnCooldown(a, 'think'))
          this.setSeatedAction(a, 'think', ACTION_CATALOG.think.duration, '遇到难题挠头思考')
        else if (r < 0.74 && !this.isOnCooldown(a, 'stretch'))
          this.setSeatedAction(a, 'stretch', ACTION_CATALOG.stretch.duration, '伸个大懒腰')
        else if (r < 0.88 && !this.isOnCooldown(a, 'slack_signature'))
          this.setSeatedAction(a, 'slack_signature', ACTION_CATALOG.slack_signature.duration, '偷偷吃桌面小零食')
        else if (!this.isOnCooldown(a, 'look_neighbor') && this.state.actors.tang.macroState === 'seated')
          this.setSeatedAction(a, 'look_neighbor', ACTION_CATALOG.look_neighbor.duration, '转头看看唐悦')
        else this.setSeatedAction(a, 'work_typing', 4.5, '继续敲代码')
        break
      }
      case 'tang': {
        if (r < 0.26) this.setSeatedAction(a, 'work_typing', 4.8, '整理资料与笔记')
        else if (r < 0.40) this.setSeatedAction(a, 'work_mouse', 3.4, '核对表格数据')
        else if (r < 0.60 && !this.isOnCooldown(a, 'drink_coffee_desk'))
          this.setSeatedAction(a, 'drink_coffee_desk', ACTION_CATALOG.drink_coffee_desk.duration, '端起桌面咖啡喝一口')
        else if (r < 0.75 && !this.isOnCooldown(a, 'fix_hair_or_glasses'))
          this.setSeatedAction(a, 'fix_hair_or_glasses', ACTION_CATALOG.fix_hair_or_glasses.duration, '轻轻整理马尾发圈')
        else if (r < 0.88 && !this.isOnCooldown(a, 'stretch'))
          this.setSeatedAction(a, 'stretch', ACTION_CATALOG.stretch.duration, '伸懒腰放松肩膀')
        else if (!this.isOnCooldown(a, 'look_neighbor') && this.state.actors.chen.macroState === 'seated')
          this.setSeatedAction(a, 'look_neighbor', ACTION_CATALOG.look_neighbor.duration, '转头看看陈一航')
        else this.setSeatedAction(a, 'work_typing', 4.5, '继续记录笔记')
        break
      }
      case 'su': {
        if (r < 0.30) this.setSeatedAction(a, 'work_mouse', 4.2, '专注点测界面边界')
        else if (r < 0.48) this.setSeatedAction(a, 'work_typing', 4.0, '编写测试用例')
        else if (r < 0.64 && !this.isOnCooldown(a, 'think'))
          this.setSeatedAction(a, 'think', ACTION_CATALOG.think.duration, '发现异常露出疑惑表情')
        else if (r < 0.78 && !this.isOnCooldown(a, 'fix_hair_or_glasses'))
          this.setSeatedAction(a, 'fix_hair_or_glasses', ACTION_CATALOG.fix_hair_or_glasses.duration, '戴上/调整头戴耳机')
        else if (r < 0.91 && !this.isOnCooldown(a, 'slack_signature'))
          this.setSeatedAction(a, 'slack_signature', 6.5, '戴着耳机偷偷玩掌机')
        else this.setSeatedAction(a, 'stretch', ACTION_CATALOG.stretch.duration, '伸懒腰放松手腕')
        break
      }
      case 'xu': {
        if (r < 0.28) this.setSeatedAction(a, 'work_typing', 4.5, '回复工作邮件')
        else if (r < 0.52 && !this.isOnCooldown(a, 'work_read_doc'))
          this.setSeatedAction(a, 'work_read_doc', ACTION_CATALOG.work_read_doc.duration, '翻阅蓝色项目文件夹')
        else if (r < 0.70 && !this.isOnCooldown(a, 'drink_coffee_desk'))
          this.setSeatedAction(a, 'drink_coffee_desk', ACTION_CATALOG.drink_coffee_desk.duration, '从容品尝咖啡')
        else if (r < 0.85 && !this.isOnCooldown(a, 'think'))
          this.setSeatedAction(a, 'think', ACTION_CATALOG.think.duration, '单手托腮思考排期')
        else this.setSeatedAction(a, 'stretch', ACTION_CATALOG.stretch.duration, '舒展肩背伸懒腰')
        break
      }
      case 'lu': {
        if (r < 0.30) this.setSeatedAction(a, 'work_typing', 4.8, '敲键盘审阅代码')
        else if (r < 0.55 && !this.isOnCooldown(a, 'drink_coffee_desk'))
          this.setSeatedAction(a, 'drink_coffee_desk', ACTION_CATALOG.drink_coffee_desk.duration, '拿起保温杯喝咖啡')
        else if (r < 0.74 && !this.isOnCooldown(a, 'fix_hair_or_glasses'))
          this.setSeatedAction(a, 'fix_hair_or_glasses', ACTION_CATALOG.fix_hair_or_glasses.duration, '推了推方框眼镜')
        else if (r < 0.88 && !this.isOnCooldown(a, 'think'))
          this.setSeatedAction(a, 'think', ACTION_CATALOG.think.duration, '思考架构方案')
        else this.setSeatedAction(a, 'stretch', ACTION_CATALOG.stretch.duration, '伸懒腰活动筋骨')
        break
      }
    }
  }

  private pickPersonalityTrip(a: CharacterRuntime): TripKind | null {
    const canCoffee = !this.state.coffeeUser && !this.isOnCooldown(a, 'coffee')
    const canDoor = !this.state.doorUser && !this.isOnCooldown(a, 'restroom')
    const canVisit = !this.isOnCooldown(a, 'visit') && this.findVisitTarget(a.id) !== null

    const r = Math.random()
    if (a.id === 'xu') {
      if (r < 0.52 && !this.isOnCooldown(a, 'patrol')) return 'patrol'
      if (r < 0.78 && canCoffee) return 'coffee'
      if (canDoor) return 'restroom'
      return null
    }
    if (a.id === 'tang') {
      if (r < 0.52 && canCoffee) return 'coffee'
      if (r < 0.76 && canVisit) return 'visit'
      if (canDoor) return 'restroom'
      return null
    }
    if (a.id === 'lu') {
      if (r < 0.45 && canVisit) return 'visit'
      if (r < 0.78 && canCoffee) return 'coffee'
      if (canDoor) return 'restroom'
      return null
    }
    if (r < 0.42 && canCoffee) return 'coffee'
    if (r < 0.72 && canDoor) return 'restroom'
    if (canVisit) return 'visit'
    return null
  }

  private findVisitTarget(visitor: CharacterId): CharacterId | null {
    const order: CharacterId[] =
      visitor === 'lu'
        ? ['chen', 'tang', 'xu']
        : visitor === 'tang'
          ? ['chen', 'xu']
          : visitor === 'chen'
            ? ['tang', 'xu']
            : ['chen', 'tang', 'xu']
    const valid = order.filter(
      (w) =>
        w !== visitor &&
        this.state.actors[w].present &&
        this.state.actors[w].macroState === 'seated' &&
        !this.state.actors[w].visitedBy,
    )
    if (!valid.length) return null
    return valid[Math.floor(Math.random() * valid.length)]
  }

  private startAwayTrip(a: CharacterRuntime, trip: TripKind, force = false): void {
    if (!force && this.awayCount() >= MAX_AWAY) return

    if (trip === 'coffee') {
      if (this.state.coffeeUser && this.state.coffeeUser !== a.id) return
      this.state.coffeeUser = a.id
    } else if (trip === 'restroom') {
      if (this.state.doorUser && this.state.doorUser !== a.id) return
      this.state.doorUser = a.id
    } else if (trip === 'visit') {
      const target = this.findVisitTarget(a.id)
      if (!target) return
      a.visitTarget = target
      this.state.actors[target].visitedBy = a.id
    } else if (trip === 'patrol') {
      a.patrolIndex = 0
    }

    a.trip = trip
    a.tripStep = 'outbound'
    a.macroState = 'standing_up'
    a.action = 'stand_up'
    a.actionTime = 0
    a.actionDuration = ACTION_CATALOG.stand_up.duration
    a.pos = { ...SEAT_GEOMETRY[a.id].standFeet }
    a.facing = SEAT_GEOMETRY[a.id].exitFacing
    a.cooldowns[trip] = this.state.clock + rand(22, 38)
    a.statusText = `起身离座 · ${this.tripStatusLabel(trip)}`
    this.logEvent(`${a.id} 推开椅子起身：${this.tripStatusLabel(trip)}`)
  }

  private tripStatusLabel(trip: TripKind): string {
    switch (trip) {
      case 'coffee':
        return '前往咖啡机接咖啡'
      case 'restroom':
        return '前往洗手间'
      case 'visit':
        return '去同事工位串门交流'
      case 'patrol':
        return '巡视研发一组工位'
      case 'peek_chen':
        return '经过陈一航工位探头看看'
      default:
        return '返回工位'
    }
  }

  private pickLaneBias(id: CharacterId): number {
    // Assign non-overlapping vertical lane offset on bottom corridor
    const activeLanes = CAST.filter((w) => w !== id && this.state.actors[w].macroState === 'walking').map(
      (w) => this.state.actors[w].laneBias,
    )
    for (const candidate of [0, -13, 13, -7, 7]) {
      if (!activeLanes.some((l) => Math.abs(l - candidate) < 6)) return candidate
    }
    return 0
  }

  private buildOutboundPath(a: CharacterRuntime): Pt[] {
    const geom = SEAT_GEOMETRY[a.id]
    const entry = a.id === 'su' ? [...SU_BACK_EXIT_WAYPOINTS.slice(1)] : [geom.aisleEntry]
    const startCorridor = entry[entry.length - 1]
    let dest: Pt = COFFEE_BREW_PT
    if (a.trip === 'coffee') dest = COFFEE_BREW_PT
    else if (a.trip === 'restroom') dest = RESTROOM_PT
    else if (a.trip === 'visit' && a.visitTarget) dest = VISIT_SPOTS[a.visitTarget].p
    else if (a.trip === 'peek_chen') dest = PEEK_CHEN_SPOT.p
    else if (a.trip === 'patrol') dest = PATROL_POINTS[a.patrolIndex % PATROL_POINTS.length].p

    const corridorPath = computeRoute(startCorridor, dest, a.laneBias).slice(1)
    return [...entry, ...corridorPath]
  }

  private buildReturnPath(a: CharacterRuntime): Pt[] {
    const geom = SEAT_GEOMETRY[a.id]
    if (a.id === 'su') {
      const toRightAisle = computeRoute(a.pos, SU_BACK_EXIT_WAYPOINTS[2], a.laneBias).slice(1)
      return [...toRightAisle, SU_BACK_EXIT_WAYPOINTS[1], geom.standFeet]
    }
    const toAisle = computeRoute(a.pos, geom.aisleEntry, a.laneBias).slice(1)
    return [...toAisle, geom.standFeet]
  }

  private advanceWalk(a: CharacterRuntime, dt: number): boolean {
    let stepRemain = WALK_SPEED_BASE * a.speedMul * dt
    while (stepRemain > 0 && a.path.length > 0) {
      const tgt = a.path[0]
      const dx = tgt.x - a.pos.x
      const dy = tgt.y - a.pos.y
      const dist = Math.hypot(dx, dy)
      if (dist < 0.8) {
        a.pos.x = tgt.x
        a.pos.y = tgt.y
        a.path.shift()
        continue
      }
      // Smooth direction selection
      if (Math.abs(dx) >= Math.abs(dy) * 0.92) {
        a.facing = dx > 0 ? 'right' : 'left'
      } else {
        a.facing = dy > 0 ? 'front' : 'back'
      }
      const move = Math.min(dist, stepRemain)
      a.pos.x += (dx / dist) * move
      a.pos.y += (dy / dist) * move
      a.walkDistance += move
      stepRemain -= move
      if (move >= dist - 0.01) a.path.shift()
    }
    return a.path.length === 0
  }

  private onWalkArrived(a: CharacterRuntime): void {
    if (a.tripStep === 'returning') {
      // Arrived right beside own chair -> begin continuous sit-down!
      a.macroState = 'sitting_down'
      a.action = 'sit_down'
      a.actionTime = 0
      a.actionDuration = ACTION_CATALOG.sit_down.duration
      a.facing = 'front'
      a.statusText = '回到椅旁 · 拉椅坐下'
      return
    }

    if (a.tripStep === 'peek_stop') {
      // Tang paused behind Chen's desk on her way back from coffee!
      a.macroState = 'at_goal'
      a.action = 'visit_peek'
      a.actionTime = 0
      a.actionDuration = ACTION_CATALOG.visit_peek.duration
      a.facing = PEEK_CHEN_SPOT.face
      a.statusText = '经过陈一航工位 · 探头看看他的屏幕'
      const chen = this.state.actors.chen
      if (chen.present && chen.macroState === 'seated') {
        this.setSeatedAction(chen, 'look_neighbor', 3.2, '发现唐悦在看 · 转头对视微笑')
      }
      this.logEvent('自然互动：唐悦端咖啡路过陈一航工位探头看屏幕，两人对视微笑')
      return
    }

    // Reached outbound destination!
    a.macroState = 'at_goal'
    a.tripStep = 'goal'
    a.actionTime = 0

    if (a.trip === 'coffee') {
      a.action = 'coffee_machine'
      a.actionDuration = ACTION_CATALOG.coffee_machine.duration
      a.facing = 'left'
      a.pos = { ...COFFEE_BREW_PT }
      a.statusText = '操作咖啡机接一杯热咖啡'
    } else if (a.trip === 'restroom') {
      a.action = 'restroom'
      a.actionDuration = ACTION_CATALOG.restroom.duration
      a.facing = 'back'
      a.pos = { ...RESTROOM_PT }
      a.statusText = '推门进入洗手间'
    } else if (a.trip === 'peek_chen') {
      a.action = 'visit_peek'
      a.actionDuration = ACTION_CATALOG.visit_peek.duration
      a.facing = PEEK_CHEN_SPOT.face
      a.statusText = '探头看看陈一航的屏幕'
      const chen = this.state.actors.chen
      if (chen.present && chen.macroState === 'seated') {
        this.setSeatedAction(chen, 'look_neighbor', 3.4, '转头与唐悦对视微笑')
      }
    } else if (a.trip === 'visit') {
      a.action = 'visit_chat'
      a.actionDuration = ACTION_CATALOG.visit_chat.duration
      a.facing = a.visitTarget ? VISIT_SPOTS[a.visitTarget].face : 'front'
      a.statusText = a.id === 'lu' ? '指导实习生代码细节' : '与同事简短交流'
      if (a.visitTarget) {
        const tgt = this.state.actors[a.visitTarget]
        if (tgt.present && tgt.macroState === 'seated') {
          this.setSeatedAction(tgt, 'look_neighbor', a.actionDuration, '转头听同事交流')
        }
      }
    } else if (a.trip === 'patrol') {
      const cp = PATROL_POINTS[a.patrolIndex % PATROL_POINTS.length]
      a.action = 'patrol_observe'
      a.actionDuration = ACTION_CATALOG.patrol_observe.duration
      a.facing = cp.face
      a.statusText = '主管巡视 · 观察工位并点头认可'
    }
  }

  private onGoalFinished(a: CharacterRuntime): void {
    // Release coffee machine or restroom door cleanly
    if (a.trip === 'coffee') {
      this.state.env.coffeeBrewing = false
      if (this.state.coffeeUser === a.id) this.state.coffeeUser = null
      a.pos = { ...COFFEE_SIP_PT }

      // Natural Interaction: Tang returning from coffee pauses behind Chen's desk to peek!
      if (
        a.id === 'tang' &&
        !this.state.teacher.quietMode &&
        this.state.actors.chen.present &&
        this.state.actors.chen.macroState === 'seated' &&
        Math.random() < 0.6
      ) {
        a.macroState = 'walking'
        a.action = 'walk'
        a.actionTime = 0
        a.tripStep = 'peek_stop'
        a.path = computeRoute(a.pos, PEEK_CHEN_SPOT.p, a.laneBias).slice(1)
        a.statusText = '喝完咖啡路过陈一航工位'
        return
      }
    } else if (a.trip === 'restroom') {
      this.state.env.doorOpen = 0
      if (this.state.doorUser === a.id) this.state.doorUser = null
    } else if (a.trip === 'visit') {
      this.releaseVisit(a)
    } else if (a.trip === 'patrol') {
      // Optionally visit 2nd patrol checkpoint before heading back to head desk!
      if (a.patrolIndex < 1 && !this.state.teacher.quietMode) {
        a.patrolIndex += 1
        const nextCp = PATROL_POINTS[a.patrolIndex]
        a.macroState = 'walking'
        a.action = 'walk'
        a.actionTime = 0
        a.tripStep = 'outbound'
        a.path = computeRoute(a.pos, nextCp.p, a.laneBias).slice(1)
        a.statusText = '继续巡视下一处工位'
        return
      }
    }

    // Walk back to own desk chair
    a.macroState = 'walking'
    a.action = 'walk'
    a.actionTime = 0
    a.tripStep = 'returning'
    a.path = this.buildReturnPath(a)
    a.statusText = '走回自己的工位'
  }

  private recallToSeat(a: CharacterRuntime, speedMul = 1.6): void {
    this.releaseResources(a)
    if (a.macroState === 'seated') return
    if (a.macroState === 'standing_up') {
      a.macroState = 'sitting_down'
      a.action = 'sit_down'
      a.actionTime = ACTION_CATALOG.sit_down.duration * 0.45
      a.actionDuration = ACTION_CATALOG.sit_down.duration
      return
    }
    a.macroState = 'walking'
    a.action = 'walk'
    a.actionTime = 0
    a.tripStep = 'returning'
    a.speedMul = speedMul
    a.path = this.buildReturnPath(a)
    a.statusText = '迅速返回工位'
  }

  private releaseVisit(a: CharacterRuntime): void {
    if (a.visitTarget) {
      const tgt = this.state.actors[a.visitTarget]
      if (tgt.visitedBy === a.id) tgt.visitedBy = null
      a.visitTarget = null
    }
  }

  private releaseResources(a: CharacterRuntime): void {
    if (this.state.coffeeUser === a.id) {
      this.state.coffeeUser = null
      this.state.env.coffeeBrewing = false
    }
    if (this.state.doorUser === a.id) {
      this.state.doorUser = null
      this.state.env.doorOpen = 0
    }
    this.releaseVisit(a)
  }

  /** Cross-character natural environmental interactions */
  private checkNaturalInteractions(): void {
    if (this.state.teacher.quietMode || this.state.config.inStory) return

    // 1. Su Jin secretly gaming spots Supervisor Xu walking near -> startled & snaps back to work!
    const su = this.state.actors.su
    const xu = this.state.actors.xu
    if (
      su.present &&
      xu.present &&
      su.macroState === 'seated' &&
      su.action === 'slack_signature' &&
      (xu.macroState === 'walking' || xu.macroState === 'at_goal')
    ) {
      const dist = Math.hypot(xu.pos.x - SEAT_GEOMETRY.su.standFeet.x, xu.pos.y - 680)
      if (dist < 320 && xu.pos.x < 1140) {
        this.setSeatedAction(su, 'startled_resume', ACTION_CATALOG.startled_resume.duration, '发现岚姐走近 · 迅速收起掌机恢复工作！')
        this.logEvent('自然互动：苏瑾发现主管许岚靠近，迅速放下掌机恢复工作')
      }
    }

    // 2. Chen scratching head puzzled -> seated Tang notices and glances over warmly!
    const chen = this.state.actors.chen
    const tang = this.state.actors.tang
    if (
      chen.present &&
      tang.present &&
      chen.macroState === 'seated' &&
      chen.action === 'think' &&
      chen.actionTime > 1.1 &&
      chen.actionTime < 1.6 &&
      tang.macroState === 'seated' &&
      (tang.action === 'work_typing' || tang.action === 'work_mouse') &&
      !this.isOnCooldown(tang, 'look_neighbor')
    ) {
      this.setSeatedAction(tang, 'look_neighbor', ACTION_CATALOG.look_neighbor.duration, '注意到陈一航挠头 · 转头关心看看')
      this.logEvent('自然互动：陈一航挠头思考，邻座唐悦注意到后转头看他')
    }
  }

  private computeDoorOpenForTime(t: number): number {
    if (t < 0.5) return t / 0.5
    if (t < 0.95) return 1
    if (t < 1.35) return 1 - (t - 0.95) / 0.4
    if (t < 5.6) return 0
    if (t < 6.0) return (t - 5.6) / 0.4
    if (t < 6.5) return 1
    if (t < 7.0) return 1 - (t - 6.5) / 0.5
    return 0
  }
}
