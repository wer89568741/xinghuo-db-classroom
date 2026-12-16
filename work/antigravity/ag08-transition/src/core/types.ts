export type HeroId = 'chen' | 'tang'

export type TransitionRoute = 'first' | 'daily' | 'drama' | 'exit'

export type TransitionPhase = 'office' | 'entering' | 'desktop' | 'returning'

export interface Point2D {
  x: number
  y: number
}

/** Four corners of a quadrilateral in clockwise order: top-left, top-right, bottom-right, bottom-left. */
export type Quad2D = [Point2D, Point2D, Point2D, Point2D]

export interface Rect2D {
  x: number
  y: number
  w: number
  h: number
}

export interface DirectorTuning {
  /** Overall playback speed multiplier (0.25, 0.5, 1, 2) */
  speed: number
  /** Camera lateral arc intensity multiplier (0.5 .. 1.5, default 1.0) */
  arcIntensity: number
  /** Camera eye-height offset in normalized units (-0.5 .. 0.5, default 0) */
  cameraHeight: number
  /** Depth-of-field blur intensity multiplier (0 .. 1.6, default 1.0) */
  dofStrength: number
  /** Push-in acceleration/curve energy (0.6 .. 1.4, default 1.0) */
  pushEnergy: number
}

export const DEFAULT_TUNING: DirectorTuning = {
  speed: 1,
  arcIntensity: 1,
  cameraHeight: 0,
  dofStrength: 1,
  pushEnergy: 1,
}

export interface ShotMarker {
  id: string
  label: string
  startMs: number
  endMs: number
  color: string
}

export interface TeacherControlFlags {
  /** F7 Quiet Mode: mutes ambient/idle office distractions while keeping interactive control */
  quietMode: boolean
  /** F8 Full Pause: freezes all animation clocks and audio without jumping on resume */
  fullPaused: boolean
  /** Reduced motion: skips spatial push-in and performs instant accessible cut */
  reducedMotion: boolean
  /** Audio muted */
  muted: boolean
  /** Low-spec / weak-GPU fallback: disables CSS blur filters and heavy 3D shaders */
  lowPerfMode: boolean
}

/**
 * Integration contract for AG07 (Living Office), AG06 (Win11 Virtual PC),
 * Story System, and Teacher Control System.
 */
export interface TransitionBridgeAPI {
  getHero: () => HeroId
  setHero: (hero: HeroId) => void
  getPhase: () => TransitionPhase
  getMonitorRect: () => Rect2D | null
  getDesktopElement: () => HTMLElement | null
  playTransition: (route: TransitionRoute) => Promise<boolean>
  skipTransition: () => void
  pause: () => void
  resume: () => void
  setMuted: (muted: boolean) => void
  setReducedMotion: (reduced: boolean) => void
  setQuietMode: (quiet: boolean) => void
  onTransitionStart?: (info: { hero: HeroId; route: TransitionRoute }) => void
  onTransitionEnd?: (info: { hero: HeroId; route: TransitionRoute; phase: TransitionPhase; skipped: boolean }) => void
}
