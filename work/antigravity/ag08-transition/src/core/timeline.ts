import calibration from '../assets/processed/calibration.json' with { type: 'json' }
import { lerpQuad, quadToMatrix3d, rectToQuad, transformQuad } from './homography.ts'
import type { DirectorTuning, HeroId, Quad2D, Rect2D, ShotMarker, TransitionPhase, TransitionRoute } from './types.ts'
import { DEFAULT_TUNING } from './types.ts'

export const OFFICE_CANVAS = { w: 1344, h: 756 } as const

/** Exact monitor rectangles in the 1344x756 office canvas */
export const OFFICE_SCREENS: Record<HeroId, Rect2D> = {
  chen: { x: 468, y: 399, w: 113, h: 73 },
  tang: { x: 738, y: 399, w: 115, h: 72 },
}

export const ROUTE_DURATIONS: Record<HeroId, Record<TransitionRoute, number>> = {
  chen: { first: 3000, daily: 680, drama: 1650, exit: 960 },
  tang: { first: 3150, daily: 720, drama: 1700, exit: 1000 },
}

export const ROUTE_LABELS: Record<TransitionRoute, { name: string; badge: string; desc: string }> = {
  first: { name: '首次电影进入', badge: '约 3.0 秒', desc: '办公室全景 → 靠近主角 → 过肩推镜 → 第一人称工位点击 → 进屏' },
  daily: { name: '日常快速进入', badge: '约 0.7 秒', desc: '高效课堂切换：快速掠肩推镜直入全屏桌面，无多余停顿' },
  drama: { name: '重大剧情进入', badge: '约 1.7 秒', desc: '事故紧急响应：眼神反光特写 + 漫画斜分格点击 + 疾速过肩入屏' },
  exit: { name: '退出返回办公室', badge: '约 1.0 秒', desc: '反向空间拉镜：全屏桌面缩回显示器 → 掠肩退回 Q 版办公室全景' },
}

export function getShotMarkers(hero: HeroId, route: TransitionRoute): ShotMarker[] {
  const d = ROUTE_DURATIONS[hero][route]
  const s = hero === 'tang' ? d / ROUTE_DURATIONS.chen[route] : 1
  if (route === 'first') {
    return [
      { id: 'approach', label: '① 靠近工位', startMs: 0, endMs: Math.round(620 * s), color: '#38bdf8' },
      { id: 'ots', label: '② 过肩推镜', startMs: Math.round(580 * s), endMs: Math.round(1450 * s), color: '#f59e0b' },
      { id: 'pov', label: '③ 第一人称点击', startMs: Math.round(1450 * s), endMs: Math.round(2060 * s), color: '#10b981' },
      { id: 'enter', label: '④ 推进全屏', startMs: Math.round(2020 * s), endMs: d, color: '#6366f1' },
    ]
  }
  if (route === 'daily') {
    return [
      { id: 'snap', label: '① 快速近身', startMs: 0, endMs: Math.round(190 * s), color: '#38bdf8' },
      { id: 'brush', label: '② 掠肩对齐', startMs: Math.round(180 * s), endMs: Math.round(350 * s), color: '#f59e0b' },
      { id: 'enter', label: '③ 直入全屏', startMs: Math.round(340 * s), endMs: d, color: '#6366f1' },
    ]
  }
  if (route === 'drama') {
    return [
      { id: 'alert', label: '① 警觉推进', startMs: 0, endMs: Math.round(180 * s), color: '#ef4444' },
      { id: 'comic', label: '② 眼神+手部漫画格', startMs: Math.round(140 * s), endMs: Math.round(920 * s), color: '#f97316' },
      { id: 'ots', label: '③ 疾速过肩', startMs: Math.round(880 * s), endMs: Math.round(1260 * s), color: '#f59e0b' },
      { id: 'enter', label: '④ 锁定事故屏', startMs: Math.round(1250 * s), endMs: d, color: '#6366f1' },
    ]
  }
  return [
    { id: 'pull', label: '① 退出屏幕边框', startMs: 0, endMs: Math.round(350 * s), color: '#6366f1' },
    { id: 'otsBack', label: '② 侧后方掠肩拉远', startMs: Math.round(340 * s), endMs: Math.round(680 * s), color: '#f59e0b' },
    { id: 'office', label: '③ 回到办公室全景', startMs: Math.round(660 * s), endMs: d, color: '#38bdf8' },
  ]
}

// ---- Easing toolkit ----

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x
}

function ramp(t: number, a: number, b: number): number {
  return clamp01((t - a) / Math.max(1e-6, b - a))
}

function easeInOutCubic(x: number): number {
  const t = clamp01(x)
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

function easeOutCubic(x: number): number {
  return 1 - Math.pow(1 - clamp01(x), 3)
}

function easeInOutQuint(x: number): number {
  const t = clamp01(x)
  return t < 0.5 ? 16 * t * t * t * t * t : 1 - Math.pow(-2 * t + 2, 5) / 2
}

function easeOutQuart(x: number): number {
  return 1 - Math.pow(1 - clamp01(x), 4)
}

function easeInQuad(x: number): number {
  const t = clamp01(x)
  return t * t
}

function smoothstep(x: number): number {
  const t = clamp01(x)
  return t * t * (3 - 2 * t)
}

function toQuad(pts: number[][]): Quad2D {
  return [
    { x: pts[0][0], y: pts[0][1] },
    { x: pts[1][0], y: pts[1][1] },
    { x: pts[2][0], y: pts[2][1] },
    { x: pts[3][0], y: pts[3][1] },
  ]
}

interface PlateMeta {
  w: number
  h: number
  desktopQuad: Quad2D
  screenRect: Rect2D
}

function buildPlateMeta(raw: { w: number; h: number; desktopQuad: number[][] }): PlateMeta {
  const q = toQuad(raw.desktopQuad)
  const minX = Math.min(q[0].x, q[3].x)
  const maxX = Math.max(q[1].x, q[2].x)
  const minY = Math.min(q[0].y, q[1].y)
  const maxY = Math.max(q[2].y, q[3].y)
  return {
    w: raw.w,
    h: raw.h,
    desktopQuad: q,
    screenRect: { x: minX, y: minY, w: maxX - minX, h: maxY - minY },
  }
}

export const PLATES: Record<HeroId, { ots: PlateMeta; pov: PlateMeta }> = {
  chen: {
    ots: buildPlateMeta(calibration.chenOtsPlate),
    pov: buildPlateMeta(calibration.chenPovPlate),
  },
  tang: {
    ots: buildPlateMeta(calibration.tangOtsPlate),
    pov: buildPlateMeta(calibration.tangPovPlate),
  },
}

export interface EvaluatedFrame {
  activeShotId: string
  progress: number
  officeVisible: boolean
  officeOpacity: number
  officeTransform: string
  officeBlurPx: number
  heroSeatVisible: boolean
  heroSeatOpacity: number
  heroSeatTransform: string
  heroSeatBlurPx: number
  otsVisible: boolean
  otsOpacity: number
  otsTransform: string
  otsBlurPx: number
  povVisible: boolean
  povOpacity: number
  povTransform: string
  /** Hand is rendered INSIDE pov-plate coordinate space so it stays 100% pinned to the mouse at all resolutions! */
  povHandVisible: boolean
  povHandOpacity: number
  povHandTransform: string
  povClickRingOpacity: number
  povClickRingPos: { x: number; y: number }
  shoulderFgVisible: boolean
  shoulderFgOpacity: number
  shoulderFgTransform: string
  shoulderFgBlurPx: number
  comicVisible: boolean
  comicEyeX: number
  comicEyeScale: number
  comicEyeTopPct: number
  comicGlintOpacity: number
  comicHandX: number
  comicHandScale: number
  comicPressed: boolean
  comicBurstOpacity: number
  comicBurstScale: number
  comicSnapOpacity: number
  desktopTransform: string
  desktopClipPath: string
  desktopZIndex: number
  desktopInteractive: boolean
  desktopOpacity: number
  vignetteOpacity: number
  officeMonitorRect: Rect2D
}

function computeClampedCover(
  imgW: number,
  imgH: number,
  viewW: number,
  viewH: number,
  focusX: number,
  focusY: number,
  zoom: number,
) {
  const base = Math.max(viewW / imgW, viewH / imgH)
  const scale = base * zoom
  const rawTx = viewW / 2 - focusX * scale
  const rawTy = viewH / 2 - focusY * scale
  const minTx = viewW - imgW * scale
  const minTy = viewH - imgH * scale
  const tx = Math.min(0, Math.max(minTx, rawTx))
  const ty = Math.min(0, Math.max(minTy, rawTy))
  return { tx, ty, scale }
}

/**
 * Pure deterministic cinematic transition evaluator (v2 — zero double-head, zero double-bezel, mouse-locked POV hand).
 */
export function evaluateTransition(
  hero: HeroId,
  phase: TransitionPhase,
  route: TransitionRoute,
  elapsedMs: number,
  viewW: number,
  viewH: number,
  tuning: DirectorTuning = DEFAULT_TUNING,
  lowPerfMode = false,
): EvaluatedFrame {
  const w = Math.max(1, viewW)
  const h = Math.max(1, viewH)
  const isChen = hero === 'chen'
  const sideSign = isChen ? -1 : 1
  const screenOffice = OFFICE_SCREENS[hero]
  const otsMeta = PLATES[hero].ots
  const povMeta = PLATES[hero].pov
  const dofMult = lowPerfMode ? 0 : tuning.dofStrength
  const arcMult = tuning.arcIntensity
  const heightOffsetPx = tuning.cameraHeight * h * 0.05

  const restFocusX = isChen ? 625 : 719
  const restFocusY = 398
  const restOffice = computeClampedCover(OFFICE_CANVAS.w, OFFICE_CANVAS.h, w, h, restFocusX, restFocusY, 1)
  const restMonitorRect: Rect2D = {
    x: restOffice.tx + screenOffice.x * restOffice.scale,
    y: restOffice.ty + screenOffice.y * restOffice.scale,
    w: screenOffice.w * restOffice.scale,
    h: screenOffice.h * restOffice.scale,
  }

  // ---- STATIC PHASE: OFFICE ----
  if (phase === 'office') {
    const restQuad = rectToQuad(restMonitorRect)
    return {
      activeShotId: 'idle-office',
      progress: 0,
      officeVisible: true,
      officeOpacity: 1,
      officeTransform: `translate3d(${restOffice.tx.toFixed(2)}px,${restOffice.ty.toFixed(2)}px,0) scale(${restOffice.scale.toFixed(6)})`,
      officeBlurPx: 0,
      heroSeatVisible: true,
      heroSeatOpacity: 1,
      heroSeatTransform: `translate3d(${restOffice.tx.toFixed(2)}px,${restOffice.ty.toFixed(2)}px,0) scale(${restOffice.scale.toFixed(6)})`,
      heroSeatBlurPx: 0,
      otsVisible: false,
      otsOpacity: 0,
      otsTransform: 'none',
      otsBlurPx: 0,
      povVisible: false,
      povOpacity: 0,
      povTransform: 'none',
      povHandVisible: false,
      povHandOpacity: 0,
      povHandTransform: 'none',
      povClickRingOpacity: 0,
      povClickRingPos: { x: 0, y: 0 },
      shoulderFgVisible: false,
      shoulderFgOpacity: 0,
      shoulderFgTransform: 'none',
      shoulderFgBlurPx: 0,
      comicVisible: false,
      comicEyeX: 0,
      comicEyeScale: 1,
      comicEyeTopPct: -20,
      comicGlintOpacity: 0,
      comicHandX: 0,
      comicHandScale: 1,
      comicPressed: false,
      comicBurstOpacity: 0,
      comicBurstScale: 0.5,
      comicSnapOpacity: 0,
      desktopTransform: quadToMatrix3d(w, h, restQuad),
      desktopClipPath: 'none',
      desktopZIndex: 20,
      desktopInteractive: false,
      desktopOpacity: 1,
      vignetteOpacity: 0,
      officeMonitorRect: restMonitorRect,
    }
  }

  // ---- STATIC PHASE: FULLSCREEN DESKTOP ----
  if (phase === 'desktop') {
    return {
      activeShotId: 'idle-desktop',
      progress: 1,
      officeVisible: false,
      officeOpacity: 0,
      officeTransform: 'none',
      officeBlurPx: 0,
      heroSeatVisible: false,
      heroSeatOpacity: 0,
      heroSeatTransform: 'none',
      heroSeatBlurPx: 0,
      otsVisible: false,
      otsOpacity: 0,
      otsTransform: 'none',
      otsBlurPx: 0,
      povVisible: false,
      povOpacity: 0,
      povTransform: 'none',
      povHandVisible: false,
      povHandOpacity: 0,
      povHandTransform: 'none',
      povClickRingOpacity: 0,
      povClickRingPos: { x: 0, y: 0 },
      shoulderFgVisible: false,
      shoulderFgOpacity: 0,
      shoulderFgTransform: 'none',
      shoulderFgBlurPx: 0,
      comicVisible: false,
      comicEyeX: 0,
      comicEyeScale: 1,
      comicEyeTopPct: -20,
      comicGlintOpacity: 0,
      comicHandX: 0,
      comicHandScale: 1,
      comicPressed: false,
      comicBurstOpacity: 0,
      comicBurstScale: 0.5,
      comicSnapOpacity: 0,
      desktopTransform: 'matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)',
      desktopClipPath: 'none',
      desktopZIndex: 20,
      desktopInteractive: true,
      desktopOpacity: 1,
      vignetteOpacity: 0,
      officeMonitorRect: restMonitorRect,
    }
  }

  const effectiveRoute: TransitionRoute = phase === 'returning' ? 'exit' : route
  const dur = ROUTE_DURATIONS[hero][effectiveRoute]
  const t = Math.min(dur, Math.max(0, elapsedMs))
  const progress = clamp01(t / dur)
  const s = dur / ROUTE_DURATIONS.chen[effectiveRoute]
  const nt = t / s

  // ---- POV Plate & Mouse-Locked Hand Coordinates ----
  function computePov(dolly: number, extraY = 0) {
    const initFocusX = povMeta.screenRect.x + povMeta.screenRect.w * 0.5
    const initFocusY = povMeta.screenRect.y + povMeta.screenRect.h * 0.62
    const init = computeClampedCover(povMeta.w, povMeta.h, w, h, initFocusX, initFocusY, 1.02)
    const r0x = init.tx + povMeta.screenRect.x * init.scale
    const r0y = init.ty + povMeta.screenRect.y * init.scale + extraY
    const r0w = povMeta.screenRect.w * init.scale
    const r0h = povMeta.screenRect.h * init.scale

    const rx = r0x * (1 - dolly)
    const ry = r0y * (1 - dolly)
    const rw = r0w + (w - r0w) * dolly
    const rh = r0h + (h - r0h) * dolly
    const sx = rw / povMeta.screenRect.w
    const sy = rh / povMeta.screenRect.h
    const tx = rx - povMeta.screenRect.x * sx
    const ty = ry - povMeta.screenRect.y * sy

    // Exact mouse button coordinates in POV plate space -> mapped to viewport for click ripple!
    const mouseImgX = isChen ? 1326 : 1018
    const mouseImgY = isChen ? 856 : 716
    return {
      transform: `translate3d(${tx.toFixed(2)}px,${ty.toFixed(2)}px,0) scale(${sx.toFixed(6)},${sy.toFixed(6)})`,
      quad: rectToQuad({ x: rx, y: ry, w: rw, h: rh }),
      mouseViewportPos: { x: tx + mouseImgX * sx, y: ty + mouseImgY * sy },
    }
  }

  // ---- OTS 3/4 Plate (starts wide over protagonist's shoulder, glides past shoulder right up to monitor!) ----
  function computeOts(u: number) {
    const e = isChen ? easeInOutCubic(u) : easeInOutQuint(u)
    // Zoom pushes smoothly forward so by u=1.0 the angled monitor fills ~60% width & protagonist clears edge cleanly
    const zoom = 1.02 + (0.64 * tuning.pushEnergy) * e
    const monCx =
      (otsMeta.desktopQuad[0].x + otsMeta.desktopQuad[1].x + otsMeta.desktopQuad[2].x + otsMeta.desktopQuad[3].x) / 4
    const monCy =
      (otsMeta.desktopQuad[0].y + otsMeta.desktopQuad[1].y + otsMeta.desktopQuad[2].y + otsMeta.desktopQuad[3].y) / 4
    const startX = isChen ? 660 : 684
    const startY = 390 + heightOffsetPx * 0.25
    const endX = monCx + (isChen ? -6 : 6)
    const endY = monCy + 22 + heightOffsetPx * 0.12
    const fx = startX + (endX - startX) * e
    const fy = startY + (endY - startY) * e
    const cov = computeClampedCover(otsMeta.w, otsMeta.h, w, h, fx, fy, zoom)
    const quad = transformQuad(otsMeta.desktopQuad, cov.tx, cov.ty, cov.scale, cov.scale)
    return {
      transform: `translate3d(${cov.tx.toFixed(2)}px,${cov.ty.toFixed(2)}px,0) scale(${cov.scale.toFixed(6)})`,
      quad,
    }
  }

  // ---- Office 2.5D Approach + Protagonist Independent Foreground Parallax ----
  function computeOfficeApproach(u: number, maxZoom = 2.15) {
    const e = isChen ? easeInQuad(u) * 0.45 + easeInOutCubic(u) * 0.55 : easeInOutCubic(u)
    const zoom = 1 + (maxZoom - 1) * e * tuning.pushEnergy
    const targetX = isChen ? 516 + 18 * arcMult : 802 - 18 * arcMult
    const targetY = 440 + heightOffsetPx * 0.22
    const lateralArc = Math.sin(Math.PI * e) * (isChen ? 32 : -32) * arcMult
    const fx = restFocusX + (targetX - restFocusX) * e + lateralArc
    const fy = restFocusY + (targetY - restFocusY) * e
    const cov = computeClampedCover(OFFICE_CANVAS.w, OFFICE_CANVAS.h, w, h, fx, fy, zoom)
    const bankDeg = Math.sin(Math.PI * e) * (isChen ? -1.0 : 0.95) * arcMult

    const monQuad = rectToQuad({
      x: cov.tx + screenOffice.x * cov.scale,
      y: cov.ty + screenOffice.y * cov.scale,
      w: screenOffice.w * cov.scale,
      h: screenOffice.h * cov.scale,
    })

    const lean = easeOutCubic(ramp(u, 0, 0.34))
    const pExtraScale = 1 + 0.28 * e * tuning.pushEnergy
    const pShiftX = sideSign * (118 * e * arcMult) * cov.scale
    const pShiftY = (6 * lean + 36 * e) * cov.scale
    const seatCx = isChen ? 462 : 852
    const seatCy = 520
    const px = cov.tx + seatCx * cov.scale
    const py = cov.ty + seatCy * cov.scale
    const heroScale = cov.scale * pExtraScale
    const heroTx = px + pShiftX - seatCx * heroScale
    const heroTy = py + pShiftY - seatCy * heroScale

    return {
      officeTransform: `translate3d(${cov.tx.toFixed(2)}px,${cov.ty.toFixed(2)}px,0) scale(${cov.scale.toFixed(6)}) rotate(${bankDeg.toFixed(3)}deg)`,
      heroTransform: `translate3d(${heroTx.toFixed(2)}px,${heroTy.toFixed(2)}px,0) scale(${heroScale.toFixed(6)}) rotate(${(bankDeg * 1.1 - sideSign * lean * 1.3).toFixed(3)}deg)`,
      officeBlurPx: Math.min(7, 3.6 * e * dofMult),
      heroBlurPx: Math.min(9, 4.0 * Math.max(0, e - 0.35) * dofMult),
      monQuad,
    }
  }

  // ---- Close-Lens Foreground Shoulder Bokeh Wipe (ONLY masks Q-version <-> OTS swap! Zero double-head!) ----
  // Sweeps rapidly inches from the lens across the cut point, exiting cleanly BEFORE OTS protagonist is revealed.
  function computeLensWipe(p: number, reverse = false) {
    const u = reverse ? 1 - p : p
    const e = easeInOutCubic(u)
    // Zoomed tight on the shoulder/hair edge so it acts as a genuine close-proximity lens wipe!
    const startX = isChen ? 34 : -34
    const endX = isChen ? -82 : 82
    const xPct = startX + (endX - startX) * e * (0.88 + 0.12 * arcMult)
    const yPct = 10 + 14 * easeInQuad(e) + tuning.cameraHeight * 5
    const scale = 1.65 + 0.55 * easeOutCubic(e)
    const swayDeg = isChen ? -2.0 * Math.sin(Math.PI * e) : 3.2 * Math.sin(Math.PI * e * 1.15)
    const alpha = Math.sin(Math.PI * clamp01(u)) ** 0.75 * 0.94
    const blurPx = (5.5 + 6.5 * Math.sin(Math.PI * e)) * Math.max(0.45, dofMult)
    return {
      visible: alpha > 0.015,
      opacity: alpha,
      transform: `translate3d(${xPct.toFixed(2)}%,${yPct.toFixed(2)}%,0) scale(${scale.toFixed(4)}) rotate(${swayDeg.toFixed(3)}deg)`,
      blurPx,
    }
  }

  // =========================================================================
  // ROUTE 1: 首次电影进入 (FIRST — ~3.0s flagship over-the-shoulder cinema cut)
  // =========================================================================
  if (effectiveRoute === 'first') {
    // 0 .. 620ms: Office Approach (Q-version leans forward & foreground-parallaxes smoothly)
    const officeApp = computeOfficeApproach(ramp(nt, 0, 640), 2.12)
    // Crisp swap behind peak close-lens bokeh wipe at nt = 540..640ms (ZERO double-head!)
    const officeOpacity = 1 - smoothstep(ramp(nt, 540, 640))
    const heroSeatOpacity = 1 - smoothstep(ramp(nt, 490, 590))

    // Close-lens shoulder bokeh wipe (430 .. 730ms): peaks right at 580ms to hide Q -> Formal cut, GONE by 730ms!
    const wipe = computeLensWipe(ramp(nt, 430, 730), false)

    // 540 .. 1465ms: Shot 3 — Crystal-clear Formal-Proportion OTS 3/4 Push-In!
    // Crisp 35ms optical match-cut into Shot 4 at 1430..1465ms (zero double-bezel ghosting!)
    const otsFadeIn = smoothstep(ramp(nt, 540, 650))
    const otsFadeOut = 1 - smoothstep(ramp(nt, 1430, 1465))
    const otsOpacity = otsFadeIn * otsFadeOut
    const ots = computeOts(ramp(nt, 560, 1455))
    const otsBlurPx = (1 - smoothstep(ramp(nt, 560, 740))) * 1.8 * dofMult

    // 1430 .. 3000ms: Shot 4 (First-Person POV + Mouse-Locked Click) -> Shot 5 (Push into Fullscreen!)
    const povFadeIn = smoothstep(ramp(nt, 1430, 1465))
    const dollyRaw = ramp(nt, 2020, 3000)
    const dolly = isChen ? easeInOutCubic(dollyRaw) : easeInOutQuint(dollyRaw)
    const pov = computePov(dolly, heightOffsetPx * (1 - dolly) * 0.35)
    const povOpacity = povFadeIn * (1 - ramp(nt, 2945, 3000))

    // Mouse-Locked First-Person Hand (transform-origin: 100% 100%, anchored to bottom-right sleeve!)
    const handIn = easeOutQuart(ramp(nt, 1480, 1690))
    const clickDip = Math.sin(Math.PI * ramp(nt, 1720, 1850))
    const handFadeOut = 1 - smoothstep(ramp(nt, 2120, 2380))
    const handOpacity = smoothstep(ramp(nt, 1460, 1580)) * handFadeOut
    const baseTx = isChen ? 3.2 : -1.5
    const baseTy = isChen ? 14.5 : 15.5
    const handTxPct = baseTx + (1 - handIn) * 10
    const handTyPct = baseTy + (1 - handIn) * 12 + clickDip * 1.5
    const handScale = (isChen ? 0.72 : 0.74) + clickDip * 0.014
    const handRot = (1 - handIn) * 4 - clickDip * 1.6
    const clickRingOpacity = Math.sin(Math.PI * ramp(nt, 1720, 1980)) * 0.88

    // UNIFIED LIVE DESKTOP QUAD (seamless 1:1 tracking through every shot!)
    let desktopQuad: Quad2D
    if (nt < 540) {
      desktopQuad = officeApp.monQuad
    } else if (nt < 650) {
      desktopQuad = lerpQuad(officeApp.monQuad, ots.quad, smoothstep(ramp(nt, 540, 650)))
    } else if (nt < 1430) {
      desktopQuad = ots.quad
    } else if (nt < 1465) {
      desktopQuad = lerpQuad(ots.quad, pov.quad, smoothstep(ramp(nt, 1430, 1465)))
    } else {
      desktopQuad = pov.quad
    }

    const activeShotId = nt < 590 ? 'approach' : nt < 1445 ? 'ots' : nt < 2030 ? 'pov' : 'enter'
    const vignetteOpacity = 0.22 * Math.sin(Math.PI * clamp01(nt / 2850))

    return {
      activeShotId,
      progress,
      officeVisible: officeOpacity > 0.005,
      officeOpacity,
      officeTransform: officeApp.officeTransform,
      officeBlurPx: officeApp.officeBlurPx,
      heroSeatVisible: heroSeatOpacity > 0.005,
      heroSeatOpacity,
      heroSeatTransform: officeApp.heroTransform,
      heroSeatBlurPx: officeApp.heroBlurPx,
      otsVisible: otsOpacity > 0.005,
      otsOpacity,
      otsTransform: ots.transform,
      otsBlurPx,
      povVisible: povOpacity > 0.005,
      povOpacity,
      povTransform: pov.transform,
      povHandVisible: handOpacity > 0.005 && povOpacity > 0.005,
      povHandOpacity: handOpacity,
      povHandTransform: `translate3d(${handTxPct.toFixed(2)}%,${handTyPct.toFixed(2)}%,0) scale(${handScale.toFixed(4)}) rotate(${handRot.toFixed(2)}deg)`,
      povClickRingOpacity: clickRingOpacity,
      povClickRingPos: pov.mouseViewportPos,
      shoulderFgVisible: wipe.visible,
      shoulderFgOpacity: wipe.opacity,
      shoulderFgTransform: wipe.transform,
      shoulderFgBlurPx: wipe.blurPx,
      comicVisible: false,
      comicEyeX: 0,
      comicEyeScale: 1,
      comicEyeTopPct: -20,
      comicGlintOpacity: 0,
      comicHandX: 0,
      comicHandScale: 1,
      comicPressed: false,
      comicBurstOpacity: 0,
      comicBurstScale: 0.5,
      comicSnapOpacity: 0,
      desktopTransform: quadToMatrix3d(w, h, desktopQuad),
      desktopClipPath: 'none',
      desktopZIndex: 20,
      desktopInteractive: false,
      desktopOpacity: 1,
      vignetteOpacity,
      officeMonitorRect: restMonitorRect,
    }
  }

  // =========================================================================
  // ROUTE 2: 日常快速进入 (DAILY — ~0.68s crisp classroom switching)
  // =========================================================================
  if (effectiveRoute === 'daily') {
    const officeApp = computeOfficeApproach(ramp(nt, 0, 200), 1.85)
    const officeOpacity = 1 - smoothstep(ramp(nt, 140, 200))
    const heroSeatOpacity = 1 - smoothstep(ramp(nt, 120, 180))

    // Swift close-lens wipe ONLY across the 110..235ms Q -> OTS cut (zero double-head!)
    const wipe = computeLensWipe(ramp(nt, 110, 235), false)

    // Brief crisp OTS glimpse (145..355ms) -> snappy 50ms settle into POV
    const otsOpacity = smoothstep(ramp(nt, 145, 200)) * (1 - smoothstep(ramp(nt, 315, 365)))
    const ots = computeOts(0.42 + 0.58 * ramp(nt, 145, 360))

    const povFadeIn = smoothstep(ramp(nt, 315, 365))
    const dolly = easeOutCubic(ramp(nt, 325, 680))
    const pov = computePov(0.22 + 0.78 * dolly)
    const povOpacity = povFadeIn * (1 - ramp(nt, 650, 680))

    let desktopQuad: Quad2D
    if (nt < 145) {
      desktopQuad = officeApp.monQuad
    } else if (nt < 200) {
      desktopQuad = lerpQuad(officeApp.monQuad, ots.quad, smoothstep(ramp(nt, 145, 200)))
    } else if (nt < 315) {
      desktopQuad = ots.quad
    } else if (nt < 365) {
      desktopQuad = lerpQuad(ots.quad, pov.quad, smoothstep(ramp(nt, 315, 365)))
    } else {
      desktopQuad = pov.quad
    }

    const activeShotId = nt < 180 ? 'snap' : nt < 340 ? 'brush' : 'enter'

    return {
      activeShotId,
      progress,
      officeVisible: officeOpacity > 0.005,
      officeOpacity,
      officeTransform: officeApp.officeTransform,
      officeBlurPx: officeApp.officeBlurPx * 0.75,
      heroSeatVisible: heroSeatOpacity > 0.005,
      heroSeatOpacity,
      heroSeatTransform: officeApp.heroTransform,
      heroSeatBlurPx: officeApp.heroBlurPx,
      otsVisible: otsOpacity > 0.005,
      otsOpacity,
      otsTransform: ots.transform,
      otsBlurPx: 0,
      povVisible: povOpacity > 0.005,
      povOpacity,
      povTransform: pov.transform,
      povHandVisible: false,
      povHandOpacity: 0,
      povHandTransform: 'none',
      povClickRingOpacity: 0,
      povClickRingPos: { x: 0, y: 0 },
      shoulderFgVisible: wipe.visible,
      shoulderFgOpacity: wipe.opacity * 0.85,
      shoulderFgTransform: wipe.transform,
      shoulderFgBlurPx: wipe.blurPx,
      comicVisible: false,
      comicEyeX: 0,
      comicEyeScale: 1,
      comicEyeTopPct: -20,
      comicGlintOpacity: 0,
      comicHandX: 0,
      comicHandScale: 1,
      comicPressed: false,
      comicBurstOpacity: 0,
      comicBurstScale: 0.5,
      comicSnapOpacity: 0,
      desktopTransform: quadToMatrix3d(w, h, desktopQuad),
      desktopClipPath: 'none',
      desktopZIndex: 20,
      desktopInteractive: false,
      desktopOpacity: 1,
      vignetteOpacity: 0.14 * Math.sin(Math.PI * progress),
      officeMonitorRect: restMonitorRect,
    }
  }

  // =========================================================================
  // ROUTE 3: 重大剧情进入 (DRAMA — ~1.65s anime comic split + urgent OTS rush)
  // =========================================================================
  if (effectiveRoute === 'drama') {
    const officeApp = computeOfficeApproach(ramp(nt, 0, 210), 1.68)
    const officeOpacity = nt < 220 ? 1 : 0
    const heroSeatOpacity = nt < 220 ? 1 : 0

    // 140..940ms: Formal-proportion Eye + Rapid Mouse Slam Manga Split-Panel
    const comicVisible = nt >= 140 && nt < 940
    const pageIn = easeOutCubic(ramp(nt, 140, 265))
    const splitIn = easeOutCubic(ramp(nt, 295, 455))
    const pageOut = easeInOutCubic(ramp(nt, 820, 940))
    const pressMs = nt - 560
    const shock = Math.sin(Math.PI * ramp(pressMs, 0, 95))
    const comicEyeX = isChen
      ? 100 * (pageIn - 1) - 108 * pageOut
      : 100 * (1 - pageIn) + 108 * pageOut
    const comicHandX = isChen
      ? 100 * (1 - splitIn) + 108 * pageOut
      : -100 * (1 - splitIn) - 108 * pageOut
    const comicEyeScale = 1.02 + 0.16 * ramp(nt, 140, 830) + 0.025 * shock
    const comicHandScale = 1.05 + 0.06 * splitIn + 0.036 * shock
    const comicGlintOpacity = Math.sin(Math.PI * ramp(nt, 200, 520))

    // 830..1280ms: Crystal-clear urgent OTS rush (comic panels open directly onto clean OTS!)
    const otsOpacity = smoothstep(ramp(nt, 820, 890)) * (1 - smoothstep(ramp(nt, 1220, 1285)))
    const ots = computeOts(0.24 + 0.76 * ramp(nt, 830, 1280))

    // 1220..1650ms: Precision rapid zoom straight into fullscreen incident desktop
    const povFadeIn = smoothstep(ramp(nt, 1220, 1285))
    const dolly = easeOutQuart(ramp(nt, 1245, 1650))
    const pov = computePov(0.18 + 0.82 * dolly)
    const povOpacity = povFadeIn * (1 - ramp(nt, 1620, 1650))

    let desktopQuad: Quad2D
    if (nt < 820) {
      desktopQuad = officeApp.monQuad
    } else if (nt < 1220) {
      desktopQuad = ots.quad
    } else if (nt < 1285) {
      desktopQuad = lerpQuad(ots.quad, pov.quad, smoothstep(ramp(nt, 1220, 1285)))
    } else {
      desktopQuad = pov.quad
    }

    const activeShotId = nt < 170 ? 'alert' : nt < 895 ? 'comic' : nt < 1255 ? 'ots' : 'enter'

    return {
      activeShotId,
      progress,
      officeVisible: officeOpacity > 0.005,
      officeOpacity,
      officeTransform: officeApp.officeTransform,
      officeBlurPx: officeApp.officeBlurPx,
      heroSeatVisible: heroSeatOpacity > 0.005,
      heroSeatOpacity,
      heroSeatTransform: officeApp.heroTransform,
      heroSeatBlurPx: officeApp.heroBlurPx,
      otsVisible: otsOpacity > 0.005,
      otsOpacity,
      otsTransform: ots.transform,
      otsBlurPx: 0,
      povVisible: povOpacity > 0.005,
      povOpacity,
      povTransform: pov.transform,
      povHandVisible: false,
      povHandOpacity: 0,
      povHandTransform: 'none',
      povClickRingOpacity: 0,
      povClickRingPos: { x: 0, y: 0 },
      shoulderFgVisible: false,
      shoulderFgOpacity: 0,
      shoulderFgTransform: 'none',
      shoulderFgBlurPx: 0,
      comicVisible,
      comicEyeX,
      comicEyeScale,
      comicEyeTopPct: -19 - 10 * splitIn,
      comicGlintOpacity,
      comicHandX,
      comicHandScale,
      comicPressed: pressMs >= 0,
      comicBurstOpacity: 1 - ramp(pressMs, 20, 160),
      comicBurstScale: 0.45 + easeOutCubic(ramp(pressMs, 0, 150)) * 0.75,
      comicSnapOpacity: 1 - pageOut,
      desktopTransform: quadToMatrix3d(w, h, desktopQuad),
      desktopClipPath: 'none',
      desktopZIndex: 20,
      desktopInteractive: false,
      desktopOpacity: 1,
      vignetteOpacity: 0.25 * Math.sin(Math.PI * progress),
      officeMonitorRect: restMonitorRect,
    }
  }

  // =========================================================================
  // ROUTE 4: 退出返回办公室 (EXIT — ~0.96s clean reverse spatial OTS pull-back!)
  // =========================================================================
  const exitDolly = 1 - easeInOutCubic(ramp(nt, 0, 355))
  const pov = computePov(exitDolly)
  // Snappy 60ms POV -> OTS optical handoff (zero double-bezel!)
  const povOpacity = (1 - smoothstep(ramp(nt, 320, 380))) * smoothstep(ramp(nt, 0, 30))

  // Clean OTS pull-back (320..695ms)
  const otsOpacity = smoothstep(ramp(nt, 320, 380)) * (1 - smoothstep(ramp(nt, 635, 705)))
  const ots = computeOts(1 - ramp(nt, 325, 695))

  // Reverse close-lens shoulder bokeh wipe ONLY across the 570..760ms OTS -> Q-Office cut!
  const wipe = computeLensWipe(ramp(nt, 570, 760), true)

  // Q-version office settles smoothly back to full panorama (635..960ms)
  const officeBackU = 1 - easeOutCubic(ramp(nt, 620, 960))
  const officeApp = computeOfficeApproach(officeBackU, 2.02)
  const officeOpacity = smoothstep(ramp(nt, 635, 710))
  const heroSeatOpacity = smoothstep(ramp(nt, 665, 750))

  let desktopQuad: Quad2D
  if (nt < 320) {
    desktopQuad = pov.quad
  } else if (nt < 380) {
    desktopQuad = lerpQuad(pov.quad, ots.quad, smoothstep(ramp(nt, 320, 380)))
  } else if (nt < 635) {
    desktopQuad = ots.quad
  } else if (nt < 710) {
    desktopQuad = lerpQuad(ots.quad, officeApp.monQuad, smoothstep(ramp(nt, 635, 710)))
  } else {
    desktopQuad = officeApp.monQuad
  }

  const activeShotId = nt < 350 ? 'pull' : nt < 670 ? 'otsBack' : 'office'

  return {
    activeShotId,
    progress,
    officeVisible: officeOpacity > 0.005,
    officeOpacity,
    officeTransform: officeApp.officeTransform,
    officeBlurPx: officeApp.officeBlurPx,
    heroSeatVisible: heroSeatOpacity > 0.005,
    heroSeatOpacity,
    heroSeatTransform: officeApp.heroTransform,
    heroSeatBlurPx: officeApp.heroBlurPx,
    otsVisible: otsOpacity > 0.005,
    otsOpacity,
    otsTransform: ots.transform,
    otsBlurPx: 0,
    povVisible: povOpacity > 0.005,
    povOpacity,
    povTransform: pov.transform,
    povHandVisible: false,
    povHandOpacity: 0,
    povHandTransform: 'none',
    povClickRingOpacity: 0,
    povClickRingPos: { x: 0, y: 0 },
    shoulderFgVisible: wipe.visible,
    shoulderFgOpacity: wipe.opacity,
    shoulderFgTransform: wipe.transform,
    shoulderFgBlurPx: wipe.blurPx,
    comicVisible: false,
    comicEyeX: 0,
    comicEyeScale: 1,
    comicEyeTopPct: -20,
    comicGlintOpacity: 0,
    comicHandX: 0,
    comicHandScale: 1,
    comicPressed: false,
    comicBurstOpacity: 0,
    comicBurstScale: 0.5,
    comicSnapOpacity: 0,
    desktopTransform: quadToMatrix3d(w, h, desktopQuad),
    desktopClipPath: 'none',
    desktopZIndex: 20,
    desktopInteractive: false,
    desktopOpacity: 1,
    vignetteOpacity: 0.18 * Math.sin(Math.PI * progress),
    officeMonitorRect: restMonitorRect,
  }
}
