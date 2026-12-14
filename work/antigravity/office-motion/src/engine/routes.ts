import type { PersonId, Point2D, SeatedLayerSpec } from '../types/office.ts'

export const CANVAS_WIDTH = 1860
export const CANVAS_HEIGHT = 845

export const HERO_SCREENS = {
  chen: {
    seat: 'A',
    label: 'A 桌 · 陈一航电脑',
    centerPct: { x: 41.5, y: 61.8 },
    centerPx: { x: 771.9, y: 522.2 },
    aimPct: 8.5,
  },
  tang: {
    seat: 'B',
    label: 'B 桌 · 唐悦电脑',
    centerPct: { x: 67.2, y: 61.8 },
    centerPx: { x: 1249.9, y: 522.2 },
    aimPct: -17.2,
  },
} as const

export const VISITOR_SLOT = {
  id: 'zhou' as const,
  label: '老周',
  roleTitle: '产品经理（按需来访）',
  leftPct: 79.5,
  topPct: 52.0,
  widthPct: 13.8,
  heightPct: 47.0,
  zIndex: 66,
} as const

/** Exact restroom doorway geometry measured from src/assets/office.png (1860x845) */
export const RESTROOM_DOOR = {
  x: 146,
  y: 463,
  width: 152,
  height: 305,
  thresholdFoot: { x: 222, y: 766 } as Point2D,
  outsideFoot: { x: 234, y: 808 } as Point2D,
} as const

/** Exact coffee cup removal patch geometry measured from src/assets/office.png */
export const COFFEE_BAR = {
  cupPatch: { x: 210, y: 150, width: 77, height: 84 },
  standFoot: { x: 304, y: 406 } as Point2D,
} as const

/** Exact seated layers matching AG01 work/antigravity/office-layers/layers.json */
export const SEATED_LAYERS: readonly SeatedLayerSpec[] = [
  {
    person: 'lu',
    label: '陆工',
    roleTitle: '后端导师',
    seat: '后排左',
    row: 'back',
    x: 533,
    y: 46,
    width: 237,
    height: 361,
    zIndex: 21,
    hotspot: { leftPct: 25.8, topPct: 5.0, widthPct: 22.5, heightPct: 45.0 },
  },
  {
    person: 'su',
    label: '苏瑾',
    roleTitle: '测试工程师',
    seat: '后排中',
    row: 'back',
    x: 990,
    y: 63,
    width: 224,
    height: 335,
    zIndex: 22,
    hotspot: { leftPct: 50.1, topPct: 5.0, widthPct: 22.5, heightPct: 45.0 },
  },
  {
    person: 'xu',
    label: '许岚',
    roleTitle: '研发主管',
    seat: '后排右',
    row: 'back',
    x: 1435,
    y: 59,
    width: 205,
    height: 326,
    zIndex: 23,
    hotspot: { leftPct: 74.3, topPct: 5.0, widthPct: 22.5, heightPct: 45.0 },
  },
  {
    person: 'chen',
    label: '陈一航',
    roleTitle: '实习生',
    seat: 'A 桌',
    row: 'front',
    x: 540,
    y: 440,
    width: 241,
    height: 380,
    zIndex: 54,
    hotspot: { leftPct: 26.3, topPct: 52.5, widthPct: 22.5, heightPct: 46.0 },
  },
  {
    person: 'tang',
    label: '唐悦',
    roleTitle: '实习生',
    seat: 'B 桌',
    row: 'front',
    x: 1015,
    y: 466,
    width: 234,
    height: 338,
    zIndex: 55,
    hotspot: { leftPct: 52.1, topPct: 52.5, widthPct: 22.5, heightPct: 46.0 },
  },
] as const

export const PERSON_MAP: Record<PersonId, SeatedLayerSpec> = {
  lu: SEATED_LAYERS[0],
  su: SEATED_LAYERS[1],
  xu: SEATED_LAYERS[2],
  chen: SEATED_LAYERS[3],
  tang: SEATED_LAYERS[4],
}

/**
 * Obstacle-free corridor waypoints (foot coordinates in 1860x845 canvas space).
 * - Back-row colleagues exit behind their chairs along y=426 (strictly clear of back chairs y<=416 and front monitors y>=466).
 * - Front-row colleagues exit along front foreground walkway y=836 (strictly in front of front chairs y<=825).
 * - Left vertical corridor centerline is x=436 (strictly clear of restroom/cabinet x<=410 and desks x>=498).
 */
const HUB_TOP: Point2D = { x: 436, y: 426 }
const HUB_COFFEE_TURN: Point2D = { x: 436, y: 406 }
const HUB_BOT: Point2D = { x: 436, y: 816 }

const SEAT_EXIT_FOOT: Record<PersonId, Point2D> = {
  lu: { x: 646, y: 426 },
  su: { x: 1098, y: 426 },
  xu: { x: 1548, y: 426 },
  chen: { x: 642, y: 836 },
  tang: { x: 1126, y: 836 },
}

export function getCoffeeRoute(person: PersonId): Point2D[] {
  const start = SEAT_EXIT_FOOT[person]
  if (PERSON_MAP[person].row === 'back') {
    return [start, HUB_TOP, HUB_COFFEE_TURN, COFFEE_BAR.standFoot]
  }
  return [start, { x: 436, y: 836 }, HUB_BOT, HUB_COFFEE_TURN, COFFEE_BAR.standFoot]
}

export function getRestroomRoute(person: PersonId): Point2D[] {
  const start = SEAT_EXIT_FOOT[person]
  if (PERSON_MAP[person].row === 'back') {
    return [start, HUB_TOP, HUB_BOT, RESTROOM_DOOR.outsideFoot]
  }
  return [start, { x: 436, y: 836 }, HUB_BOT, RESTROOM_DOOR.outsideFoot]
}

/** Perspective scale factor based on foot Y so back-row walkers match back-row figurine scale seamlessly */
export function perspectiveScale(footY: number): number {
  const t = Math.max(0, Math.min(1, (footY - 400) / (836 - 400)))
  return 0.905 + 0.095 * t
}

/** Depth z-index sorted smoothly by foot Y: back-row seated (21-23), middle corridor (~42), front-row seated (54-55), front walkway (~72+) */
export function depthZIndex(footY: number): number {
  if (footY < 450) return 38 + Math.round((footY - 380) / 10)
  if (footY < 780) return 58 + Math.round((footY - 450) / 40)
  return 68 + Math.round((footY - 780) / 6)
}

export function polylineLength(pts: readonly Point2D[]): number {
  let total = 0
  for (let i = 1; i < pts.length; i++) {
    total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
  }
  return total
}

export function samplePolyline(
  pts: readonly Point2D[],
  tNorm: number,
): { foot: Point2D; dx: number; dy: number; segIndex: number; segProgress: number } {
  const t = Math.max(0, Math.min(1, tNorm))
  const lens: number[] = []
  let total = 0
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
    lens.push(l)
    total += l
  }
  if (total <= 0.0001 || pts.length < 2) {
    return { foot: { ...pts[0] }, dx: 0, dy: 0, segIndex: 0, segProgress: 0 }
  }
  const targetDist = t * total
  let acc = 0
  for (let i = 0; i < lens.length; i++) {
    const segLen = lens[i]
    if (acc + segLen >= targetDist || i === lens.length - 1) {
      const local = segLen > 0 ? Math.max(0, Math.min(1, (targetDist - acc) / segLen)) : 0
      const a = pts[i]
      const b = pts[i + 1]
      return {
        foot: {
          x: a.x + (b.x - a.x) * local,
          y: a.y + (b.y - a.y) * local,
        },
        dx: b.x - a.x,
        dy: b.y - a.y,
        segIndex: i,
        segProgress: local,
      }
    }
    acc += segLen
  }
  const last = pts[pts.length - 1]
  return { foot: { ...last }, dx: 0, dy: 0, segIndex: lens.length - 1, segProgress: 1 }
}

/** Walking speed in canvas px/sec (~210 px/s feels calm, unhurried, classroom-friendly) */
export const WALK_SPEED_PX_PER_SEC = 215
