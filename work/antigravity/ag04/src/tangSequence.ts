export const lengthMs = { first: 1300, daily: 600, comic: 900 } as const
export type TangCutMode = keyof typeof lengthMs
export type TangCutPhase = 'office' | 'entering' | 'desktop' | 'returning'
export const backMs = 460
export const povAt = { first: 600, daily: 130, comic: 530 } as const
export const clickAt = { first: 460, daily: 130, comic: 380 } as const

/**
 * 唐悦 B 桌近景原画 desk.jpg (1344×756) 的显示器内沿实测坐标（保留 1px 压边避免缩放留缝）。
 */
export const DESK_ART = {
  w: 1344,
  h: 756,
  screenX: 269,
  screenY: 158,
  screenW: 621,
  screenH: 370,
} as const

function ramp(x: number, start: number, end: number) {
  return Math.min(1, Math.max(0, (x - start) / (end - start)))
}

function ease(x: number) {
  return x * x * (3 - 2 * x)
}

function glide(x: number) {
  return 1 - (1 - x) ** 3
}

function matrix(x: number, y: number, sx: number, sy = sx) {
  return `translate3d(${x}px,${y}px,0) scale(${sx},${sy})`
}

/**
 * 唐悦 B 桌（前排右侧）三档转场纯函数。
 * 角色与椅子保持在原位，不穿头、不弹窗、不横移人物。
 * 所有镜头由宿主传入的本阶段耗时 t（毫秒）决定，支持慢放、跳过、减少动态与逐帧采样。
 */
export function composeTang(
  mode: TangCutMode,
  phase: TangCutPhase,
  t: number,
  w: number,
  h: number,
) {
  const entering = phase === 'entering'
  const back = phase === 'returning'
  const comic = entering && mode === 'comic'
  const screen = phase === 'desktop' || (entering && t >= povAt[mode]) || (back && t < 200)
  const hand = entering && mode === 'first' && t >= 260 && !screen
  const panel = comic && t < 615
  const press = t - clickAt[mode]

  // 办公室镜头向 B 桌（前排右，显示器中心 795.5, 435）推进，同时保持底图四周不露边
  const push = entering ? ramp(t, 0, mode === 'first' ? 260 : 140) ** 2 : 0
  const zoom = back
    ? (1 - glide(ramp(t, 200, backMs))) * 0.50
    : push * (mode === 'daily' ? 0.16 : 0.44)

  const base = Math.max(w / 1344, h / 756)
  const originX = Math.max(672, 858 - (w / base) * 0.139)
  const originY = Math.min(478, Math.max(378, 460 - (h / base) * 0.11))
  const centerX = originX + (816 - originX) * zoom * 1.92
  const centerY = originY + (472 - originY) * zoom * 1.62
  const k = base * (1 + zoom)
  const worldCamera = matrix(w / 2 - centerX * k, h / 2 - centerY * k, k)

  // B 桌近景显示器与实时桌面共用同一组角点，p=0 完整呈现橙色笔筒、三层小抽屉、摆件与咖啡杯，p=1 铺满视口
  const dolly = back
    ? 1 - 0.84 * ramp(t, 0, 200) ** 1.7
    : phase === 'desktop'
      ? 1
      : ease(ramp(t, povAt[mode], lengthMs[mode]))

  const startP = mode === 'daily' ? 0.22 : mode === 'comic' ? 0.10 : 0.0
  const p = phase === 'desktop' ? 1 : startP + (1 - startP) * dolly

  const rx0 = DESK_ART.screenX / DESK_ART.w
  const ry0 = DESK_ART.screenY / DESK_ART.h
  const rw0 = DESK_ART.screenW / DESK_ART.w
  const rh0 = DESK_ART.screenH / DESK_ART.h

  const x = w * rx0 * (1 - p)
  const y = h * ry0 * (1 - p)
  const rw = w * (rw0 + (1 - rw0) * p)
  const rh = h * (rh0 + (1 - rh0) * p)
  const sx = rw / DESK_ART.screenW
  const sy = rh / DESK_ART.screenH

  const art = matrix(x - DESK_ART.screenX * sx, y - DESK_ART.screenY * sy, sx, sy)
  const live = matrix(x, y, rw / w, rh / h)

  const shock = Math.sin(Math.PI * ramp(press, 0, 83))
  const pushHand = ramp(t, 260, 600)
  const handScale = 1.02 + 0.105 * pushHand + shock * 0.02
  const pageIn = glide(ramp(t, 0, 112))
  const splitIn = glide(ramp(t, 143, 280))
  const pageOut = ease(ramp(t, 530, 615))

  return {
    worldCamera,
    hand,
    panel,
    screen,
    art,
    live,
    press,
    shock,
    closeUp: `translateY(${shock * 0.55}%) scale(${handScale})`,
    flash: 1 - ramp(press, 20, 149),
    burst: 0.45 + glide(ramp(press, 0, 146)) * 0.72,
    eyeZoom: 1 + 0.18 * ramp(t, 0, 560) + 0.022 * shock,
    // 唐悦的剧情分镜：眼神条从右向左滑入（与陈一航的从左向右形成对称呼应而非简单镜像）
    eyeX: 100 * (1 - pageIn) + 105 * pageOut,
    handX: -100 * (1 - splitIn) - 106 * pageOut,
    splitIn,
    pageOut,
  }
}
