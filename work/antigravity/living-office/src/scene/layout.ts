// 场景坐标全部基于 1344×756 底图像素。
export const CANVAS = { w: 1344, h: 756 }

export type Who = 'chen' | 'tang' | 'lu' | 'su' | 'xu'
export const CAST: Who[] = ['chen', 'tang', 'lu', 'su', 'xu']

export const NAMES: Record<Who, string> = {
  chen: '陈一航',
  tang: '唐悦',
  lu: '陆工',
  su: '苏瑾',
  xu: '许岚',
}

export const ROLES: Record<Who, string> = {
  chen: '实习生 · A 桌',
  tang: '实习生 · B 桌',
  lu: '技术导师',
  su: '测试工程师',
  xu: '研发主管',
}

export interface Pt {
  x: number
  y: number
}

/** 前排两台显示器的屏幕区域（底图实测）。 */
export const SCREENS: Record<'chen' | 'tang', { x: number; y: number; w: number; h: number }> = {
  chen: { x: 468, y: 399, w: 113, h: 73 },
  tang: { x: 738, y: 399, w: 115, h: 72 },
}

/** 头顶状态图标位置（后排与岛头，屏幕背对镜头）。前排给出漫符位置。 */
export const HEAD: Record<Who, Pt> = {
  chen: { x: 452, y: 362 },
  tang: { x: 858, y: 372 },
  lu: { x: 584, y: 226 },
  su: { x: 766, y: 230 },
  xu: { x: 1138, y: 276 },
}

/** 离座交接点：坐姿在此淡出、行走精灵在此淡入（位于工位外的过道）。 */
export const EXIT: Record<Who, Pt> = {
  chen: { x: 330, y: 746 },
  tang: { x: 978, y: 746 },
  lu: { x: 300, y: 484 },
  su: { x: 1262, y: 738 },
  xu: { x: 1266, y: 652 },
}

/** 串门时访客站的位置与朝向（面向被访者）。后排两人背靠窗，只接受前排和岛头被串门。 */
export const VISITABLE: Who[] = ['chen', 'tang', 'xu']
export const VISIT: Record<Who, { p: Pt; face: 'left' | 'right' }> = {
  chen: { p: { x: 300, y: 744 }, face: 'right' },
  tang: { p: { x: 1010, y: 744 }, face: 'left' },
  lu: { p: { x: 330, y: 486 }, face: 'right' },
  su: { p: { x: 1230, y: 716 }, face: 'left' },
  xu: { p: { x: 1244, y: 706 }, face: 'left' },
}

export const COFFEE: Pt = { x: 218, y: 590 }
export const DOOR: Pt = { x: 262, y: 500 }
/** 洗手间门板区域（开门动画用）。 */
export const DOOR_RECT = { x: 224, y: 124, w: 74, h: 368 }

/** 走廊折线：洗手间门 → 左侧过道 → 底部过道 → 右侧入口。 */
export const CORRIDOR: Pt[] = [
  { x: 262, y: 500 },
  { x: 262, y: 746 },
  { x: 1262, y: 746 },
  { x: 1262, y: 636 },
]

/** 透视缩放：越靠后（y 越小）人越小。 */
export function depthScale(y: number): number {
  const t = Math.min(1, Math.max(0, (y - 480) / (746 - 480)))
  return 0.8 + 0.2 * t
}

// ---- 走廊寻路 ----

function project(p: Pt): { seg: number; t: number; q: Pt } {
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

/** 从 a 到 b 的折线路径（先接入走廊，沿走廊前进，再离开走廊）。 */
export function route(a: Pt, b: Pt): Pt[] {
  const pa = project(a)
  const pb = project(b)
  const pts: Pt[] = [a, pa.q]
  const ka = pa.seg + pa.t
  const kb = pb.seg + pb.t
  if (ka < kb) {
    for (let i = pa.seg + 1; i <= pb.seg; i++) pts.push(CORRIDOR[i])
  } else if (ka > kb) {
    for (let i = pa.seg; i > pb.seg; i--) pts.push(CORRIDOR[i])
  }
  pts.push(pb.q, b)
  // 去掉重复点
  return pts.filter((p, i) => i === 0 || Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) > 0.5)
}
