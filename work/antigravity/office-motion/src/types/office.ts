export type HeroId = 'chen' | 'tang'
export type PersonId = 'lu' | 'su' | 'xu' | 'chen' | 'tang'
export type ActorId = PersonId | 'zhou'

export type LifeActionKind = 'slack' | 'coffee' | 'restroom'

export type ActionPhase =
  | 'seated'
  | 'slack_lean'
  | 'slack_rest'
  | 'slack_recover'
  | 'walk_to_target'
  | 'coffee_pickup'
  | 'coffee_sip'
  | 'coffee_putdown'
  | 'door_open_enter'
  | 'enter_restroom'
  | 'inside_restroom'
  | 'door_open_exit'
  | 'exit_restroom'
  | 'door_close_exit'
  | 'walk_back'

export type PoseKind = 'stand' | 'walk_a' | 'walk_b' | 'walk_back' | 'coffee'

export interface Point2D {
  x: number
  y: number
}

export interface SpriteMeta {
  file: string
  naturalWidth: number
  naturalHeight: number
  footAnchor: {
    x: number
    y: number
    xPct: number
    yPct: number
  }
  baseHeight: number
}

export interface PersonMotionPack {
  person: PersonId
  hasWalkFrames: boolean
  poses: Partial<Record<PoseKind, SpriteMeta>>
}

export interface SeatedLayerSpec {
  person: PersonId
  label: string
  roleTitle: string
  seat: string
  row: 'back' | 'front'
  x: number
  y: number
  width: number
  height: number
  zIndex: number
  hotspot: {
    leftPct: number
    topPct: number
    widthPct: number
    heightPct: number
  }
}

export interface ActiveMotionState {
  person: PersonId
  kind: LifeActionKind
  phase: ActionPhase
  /** Elapsed milliseconds in current phase (only advances when not paused & active) */
  phaseElapsedMs: number
  phaseDurationMs: number
  /** Current foot position in 1860x845 canvas space */
  foot: Point2D
  /** Current pose frame and horizontal flip */
  pose: PoseKind
  flipX: boolean
  /** Vertical bounce offset in px (negative = lift up) and subtle lean angle in deg */
  bobY: number
  tiltDeg: number
  /** Shadow scale factor (shrinks slightly at mid-stride apex) */
  shadowScale: number
  /** Visible opacity for character entering/exiting restroom */
  opacity: number
  /** True while standing/walking inside doorway clip box */
  clipToDoorway: boolean
  /** Waypoint progress for walking phases */
  segmentIndex: number
  segmentProgress: number
  walkCycleMs: number
}

export interface OfficeRuntimeSnapshot {
  sceneKey: string
  hero: HeroId
  taskTarget: PersonId | null
  paused: boolean
  reduced: boolean
  active: boolean
  quiet: boolean
  transitioning: boolean
  transitionProgress: number
  transitionEmittedCount: number
  coffeeOccupiedBy: PersonId | null
  coffeeCupTaken: boolean
  restroomOccupiedBy: PersonId | null
  restroomDoorAngle: number
  activeMotion: ActiveMotionState | null
  /** Count of rendered instances per person (must ALWAYS be 0 or 1; 0 only while inside restroom) */
  visibleCounts: Record<PersonId, number>
  /** True if any seated desk is currently showing empty chair */
  emptySeats: PersonId[]
  /** Continuous active runtime clock in ms (only counts unpaused active runtime) */
  uptimeMs: number
  /** Number of completed life actions in current session */
  completedActions: number
}
