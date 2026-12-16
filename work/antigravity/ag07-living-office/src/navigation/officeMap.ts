// Office Spatial Map, Corridor Routing, Depth Scaling & Lane Avoidance
// All coordinates are in the canonical 1344 x 756 logical office coordinate space.

export const CANVAS = { w: 1344, h: 756 } as const

export type CharacterId = 'chen' | 'tang' | 'lu' | 'su' | 'xu'
export const CAST: CharacterId[] = ['chen', 'tang', 'lu', 'su', 'xu']

export type Facing = 'front' | 'back' | 'left' | 'right'

export interface Pt {
  x: number
  y: number
}

export interface CharacterMeta {
  id: CharacterId
  name: string
  shortName: string
  role: string
  deskLabel: string
  heightFactor: number
  seatRow: 'front' | 'back' | 'head'
  defaultFacing: Facing
  typingSpeed: number // keystrokes/sec rhythm multiplier
  accentColor: string
}

export const CHARACTER_META: Record<CharacterId, CharacterMeta> = {
  chen: {
    id: 'chen',
    name: '陈一航',
    shortName: '小陈',
    role: '实习生 · A 桌',
    deskLabel: 'A 桌',
    heightFactor: 1.0,
    seatRow: 'front',
    defaultFacing: 'back',
    typingSpeed: 1.18,
    accentColor: '#567ea2',
  },
  tang: {
    id: 'tang',
    name: '唐悦',
    shortName: '小唐',
    role: '实习生 · B 桌',
    deskLabel: 'B 桌',
    heightFactor: 0.97,
    seatRow: 'front',
    defaultFacing: 'back',
    typingSpeed: 1.04,
    accentColor: '#d96b64',
  },
  lu: {
    id: 'lu',
    name: '陆沉',
    shortName: '陆工',
    role: '技术导师',
    deskLabel: '导师工位',
    heightFactor: 1.05,
    seatRow: 'back',
    defaultFacing: 'front',
    typingSpeed: 0.92,
    accentColor: '#41658a',
  },
  su: {
    id: 'su',
    name: '苏瑾',
    shortName: '苏师姐',
    role: '测试工程师',
    deskLabel: '测试工位',
    heightFactor: 0.97,
    seatRow: 'back',
    defaultFacing: 'front',
    typingSpeed: 1.12,
    accentColor: '#3d7460',
  },
  xu: {
    id: 'xu',
    name: '许岚',
    shortName: '岚姐',
    role: '研发主管',
    deskLabel: '主管工位',
    heightFactor: 1.0,
    seatRow: 'head',
    defaultFacing: 'left',
    typingSpeed: 0.86,
    accentColor: '#3a6eb8',
  },
}

/** Front-row monitor rectangles in 1344x756 logical coordinates */
export const SCREENS: Record<'chen' | 'tang', { x: number; y: number; w: number; h: number }> = {
  chen: { x: 468, y: 399, w: 113, h: 73 },
  tang: { x: 738, y: 399, w: 115, h: 72 },
}

/** Restroom door geometry (closed door leaf on left wall) */
export const DOOR_RECT = { x: 223, y: 122, w: 76, h: 374 }

/** Coffee machine interactive spots */
export const COFFEE_BREW_PT: Pt = { x: 176, y: 558 }
export const COFFEE_SIP_PT: Pt = { x: 214, y: 586 }
export const RESTROOM_PT: Pt = { x: 262, y: 498 }

/**
 * Seat geometry for continuous sit-to-stand and stand-to-sit transitions:
 * - standFeet: exact floor foot point when standing directly beside/in front of chair
 * - aisleEntry: clear corridor join point after stepping past the chair
 * - chairSlide: how far the chair rolls back during stand-up/sit-down
 * - seatScale: perspective scale matching seated figure size
 */
export interface SeatGeometry {
  standFeet: Pt
  aisleEntry: Pt
  chairSlide: { dx: number; dy: number; rotDeg: number }
  headAnchor: Pt
  deskPropKey: 'chen_snacks' | 'tang_mug' | 'lu_thermos' | 'su_headphones' | 'xu_folder'
  deskPropAnchor: Pt
  exitFacing: Facing
}

export const SEAT_GEOMETRY: Record<CharacterId, SeatGeometry> = {
  chen: {
    standFeet: { x: 422, y: 706 },
    aisleEntry: { x: 326, y: 734 },
    chairSlide: { dx: 24, dy: 24, rotDeg: 6 },
    headAnchor: { x: 452, y: 362 },
    deskPropKey: 'chen_snacks',
    deskPropAnchor: { x: 632, y: 504 },
    exitFacing: 'left',
  },
  tang: {
    standFeet: { x: 892, y: 706 },
    aisleEntry: { x: 978, y: 734 },
    chairSlide: { dx: -26, dy: 24, rotDeg: -6 },
    headAnchor: { x: 858, y: 372 },
    deskPropKey: 'tang_mug',
    deskPropAnchor: { x: 932, y: 506 },
    exitFacing: 'right',
  },
  lu: {
    standFeet: { x: 584, y: 472 },
    aisleEntry: { x: 296, y: 496 },
    chairSlide: { dx: -12, dy: -12, rotDeg: -4 },
    headAnchor: { x: 584, y: 226 },
    deskPropKey: 'lu_thermos',
    deskPropAnchor: { x: 646, y: 422 },
    exitFacing: 'left',
  },
  su: {
    standFeet: { x: 752, y: 472 },
    aisleEntry: { x: 1246, y: 590 },
    chairSlide: { dx: 12, dy: -12, rotDeg: 4 },
    headAnchor: { x: 766, y: 230 },
    deskPropKey: 'su_headphones',
    deskPropAnchor: { x: 702, y: 434 },
    exitFacing: 'right',
  },
  xu: {
    standFeet: { x: 1184, y: 594 },
    aisleEntry: { x: 1252, y: 650 },
    chairSlide: { dx: 36, dy: -12, rotDeg: -7 },
    headAnchor: { x: 1138, y: 276 },
    deskPropKey: 'xu_folder',
    deskPropAnchor: { x: 1062, y: 512 },
    exitFacing: 'right',
  },
}

/** Natural spots where a visiting colleague can stop to chat or peek */
export const VISIT_SPOTS: Record<CharacterId, { p: Pt; face: Facing }> = {
  chen: { p: { x: 312, y: 726 }, face: 'right' },
  tang: { p: { x: 1004, y: 726 }, face: 'left' },
  lu: { p: { x: 316, y: 494 }, face: 'right' },
  su: { p: { x: 1218, y: 682 }, face: 'left' },
  xu: { p: { x: 1236, y: 668 }, face: 'left' },
}

/** Spot right behind Chen where Tang pauses to peek at his screen on her way back from coffee */
export const PEEK_CHEN_SPOT: { p: Pt; face: Facing } = { p: { x: 546, y: 738 }, face: 'left' }

/** Supervisor patrol checkpoints around the island */
export const PATROL_POINTS: Array<{ p: Pt; face: Facing; near: CharacterId }> = [
  { p: { x: 1018, y: 726 }, face: 'left', near: 'tang' },
  { p: { x: 740, y: 738 }, face: 'back', near: 'su' },
  { p: { x: 320, y: 726 }, face: 'right', near: 'chen' },
]

/** Main walkable corridor polyline: restroom -> left aisle -> bottom aisle -> right aisle */
export const CORRIDOR: Pt[] = [
  { x: 262, y: 498 },
  { x: 262, y: 734 },
  { x: 1252, y: 734 },
  { x: 1252, y: 582 },
]

/** Back-row exit path for Su (walks cleanly behind right corner of desk island to right aisle) */
export const SU_BACK_EXIT_WAYPOINTS: Pt[] = [
  { x: 752, y: 472 },
  { x: 1052, y: 472 },
  { x: 1252, y: 582 },
]

/** Perspective scale based on foot Y coordinate in 1344x756 space */
export function depthScale(y: number): number {
  const t = Math.min(1, Math.max(0, (y - 472) / (744 - 472)))
  return 0.78 + 0.22 * t
}

/** Project point onto corridor polyline */
function projectOnCorridor(p: Pt): { seg: number; t: number; q: Pt } {
  let best = { seg: 0, t: 0, q: CORRIDOR[0], d: Infinity }
  for (let i = 0; i < CORRIDOR.length - 1; i++) {
    const a = CORRIDOR[i]
    const b = CORRIDOR[i + 1]
    const vx = b.x - a.x
    const vy = b.y - a.y
    const len2 = vx * vx + vy * vy
    let t = ((p.x - a.x) * vx + (p.y - a.y) * vy) / len2
    t = Math.max(0, Math.min(1, t))
    const q = { x: a.x + vx * t, y: a.y + vy * t }
    const d = Math.hypot(p.x - q.x, p.y - q.y)
    if (d < best.d) best = { seg: i, t, q, d }
  }
  return best
}

/** Compute clean obstacle-free polyline route from a to b along office corridors */
export function computeRoute(a: Pt, b: Pt, laneBias = 0): Pt[] {
  const pa = projectOnCorridor(a)
  const pb = projectOnCorridor(b)
  const pts: Pt[] = [a]

  const applyLane = (pt: Pt, seg: number): Pt => {
    if (laneBias === 0) return { ...pt }
    if (seg === 1) return { x: pt.x, y: Math.min(748, Math.max(714, pt.y + laneBias)) }
    if (seg === 0) return { x: Math.min(286, Math.max(236, pt.x + laneBias * 0.7)), y: pt.y }
    return { x: Math.min(1272, Math.max(1228, pt.x + laneBias * 0.6)), y: pt.y }
  }

  pts.push(applyLane(pa.q, pa.seg))
  const ka = pa.seg + pa.t
  const kb = pb.seg + pb.t
  if (ka < kb) {
    for (let i = pa.seg + 1; i <= pb.seg; i++) {
      pts.push(applyLane(CORRIDOR[i], i === 1 ? 1 : i === 2 ? 1 : 0))
    }
  } else if (ka > kb) {
    for (let i = pa.seg; i > pb.seg; i--) {
      pts.push(applyLane(CORRIDOR[i], i === 1 ? 1 : i === 2 ? 1 : 0))
    }
  }
  pts.push(applyLane(pb.q, pb.seg))
  pts.push(b)

  return pts.filter((p, i) => i === 0 || Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) > 1.5)
}

/** Check if an actor at position p is behind the desk island (for midground occlusion) */
export function isBehindDesk(p: Pt): boolean {
  return p.y < 492 && p.x > 340 && p.x < 1110
}
