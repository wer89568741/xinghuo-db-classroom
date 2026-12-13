export const lengthMs = { first: 1300, daily: 600, comic: 900 }
export type Mode = keyof typeof lengthMs
export type Phase = 'office' | 'entering' | 'desktop' | 'returning'
export const backMs = 460
export const povAt = { first: 600, daily: 130, comic: 530 }
export const clickAt = { first: 460, daily: 130, comic: 380 }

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
  return 'translate3d(' + x + 'px,' + y + 'px,0) scale(' + sx + ',' + sy + ')'
}

// 所有镜头共用播放时间。跳过、慢放和离线逐帧取样都不用等动画事件。
export function compose(mode: Mode, phase: Phase, t: number, w: number, h: number) {
  const entering = phase === 'entering'
  const back = phase === 'returning'
  const comic = entering && mode === 'comic'
  const screen = phase === 'desktop' || (entering && t >= povAt[mode]) || (back && t < 200)
  const hand = entering && mode === 'first' && t >= 260 && !screen
  const panel = comic && t < 615
  const press = t - clickAt[mode]
  const push = entering ? ramp(t, 0, mode === 'first' ? 260 : 140) ** 2 : 0
  const zoom = back ? (1 - glide(ramp(t, 200, backMs))) * 0.53 : push * (mode === 'daily' ? 0.16 : 0.44)
  const base = Math.max(w / 1344, h / 756)
  const originX = Math.min(672, 486 + w / base * 0.139)
  const originY = Math.min(478, Math.max(378, 460 - h / base * 0.11))
  const centerX = originX + (492 - originX) * zoom * 1.38
  const centerY = originY + (476 - originY) * zoom * 1.3
  const k = base * (1 + zoom)
  const worldCamera = matrix(w / 2 - centerX * k, h / 2 - centerY * k, k)

  // 显示器内沿在 1672×941 原画上的坐标。保留 1px 压边，避免缩放留缝。
  // 机位沿视线推进，桌面与显示器使用同一组角点，最后一帧正好覆盖视口。
  const dolly = back ? 1 - 0.76 * ramp(t, 0, 200) ** 1.7
    : phase === 'desktop' ? 1 : ease(ramp(t, povAt[mode], lengthMs[mode]))
  const fill = mode === 'daily' ? 0.747 : mode === 'comic' ? 0.69 : 0.649
  const rw = w * (fill + (1 - fill) * dolly)
  const rh = h * ((fill - 0.035) + (1.035 - fill) * dolly)
  const x = (w - rw) / 2
  const y = h * 0.081 * (1 - dolly)
  const sx = rw / 1025
  const sy = rh / 533
  const art = matrix(x - 323 * sx, y - 93 * sy, sx, sy)
  const live = matrix(x, y, rw / w, rh / h)
  const shock = Math.sin(Math.PI * ramp(press, 0, 83))
  const pushHand = ramp(t, 260, 600)
  const handScale = 1.02 + 0.108 * pushHand + shock * 0.021
  const pageIn = glide(ramp(t, 0, 112))
  const splitIn = glide(ramp(t, 143, 280))
  const pageOut = ease(ramp(t, 530, 615))
  return {
    worldCamera, hand, panel, screen, art, live, press, shock,
    closeUp: 'translateY(' + shock * 0.55 + '%) scale(' + handScale + ')',
    flash: 1 - ramp(press, 20, 149),
    burst: 0.45 + glide(ramp(press, 0, 146)) * 0.72,
    eyeZoom: 1 + 0.19 * ramp(t, 0, 560) + 0.022 * shock,
    eyeX: 100 * (pageIn - 1) - 105 * pageOut,
    handX: 100 * (1 - splitIn) + 106 * pageOut,
    splitIn, pageOut,
  }
}

