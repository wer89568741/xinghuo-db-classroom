/**
 * AG08-R2 Rigid Per-Camera Cinematic Choreography Engine.
 *
 * Eliminates all v1 defects by construction:
 *  1. Zero cross-bezel naked desktop flight (3 self-contained camera rigs: Office, OTS, POV).
 *  2. Zero rotate(bankDeg) drift (office screen lives inside rig-office's single rigid transform).
 *  3. Exact AG07 #living 16:9 contain handoff at t=0 (enter) and t=dur (exit) for any aspect ratio (including 2560x1300 & 1024x768).
 *  4. True 3D projective orbit on rig-ots (`quadToQuadMatrix3d`) that straightens the angled 3/4 monitor
 *     to match rig-pov's 4 inner screen corners to 0.00px before handoff!
 *  5. Unified per-rig depth-of-field blur, LCD glass sheen, and distance-matched sharpness.
 */
import calibration from '../assets/calibration-r2.json' with { type: 'json' }
import {
  applyHomographyQuad,
  lerpQuad,
  quadToClipPolygonPx,
  quadToQuadMatrix3d,
  rectToQuad,
  rectToQuadMatrix3d,
  transformQuadAffine,
  type HomographyMatrix,
  type Point2D,
  type Quad2D,
  type Rect2D,
} from './geometry.ts'

export type HeroId = 'chen' | 'tang'
export type TransitionRoute = 'first' | 'daily' | 'drama' | 'exit'
export type TransitionPhase = 'office' | 'entering' | 'desktop' | 'returning'

export const OFFICE_CANVAS = { w: calibration.officeCanvas.w, h: calibration.officeCanvas.h } as const

/** Independently measured true bright screen rects of public/e24/assets/office.jpg (1344x756 space) */
export const OFFICE_SCREENS: Record<HeroId, Rect2D> = {
  chen: calibration.officeScreens.chen,
  tang: calibration.officeScreens.tang,
}

export const ROUTE_DURATIONS: Record<HeroId, Record<TransitionRoute, number>> = {
  chen: { first: 3000, daily: 700, drama: 1650, exit: 980 },
  tang: { first: 3120, daily: 720, drama: 1700, exit: 1020 },
}

interface PlateMetaR2 {
  w: number
  h: number
  bezelInnerQuad: Quad2D
  desktopQuad: Quad2D
  screenRect: Rect2D
}

function toQuad(pts: number[][]): Quad2D {
  return [
    { x: pts[0][0], y: pts[0][1] },
    { x: pts[1][0], y: pts[1][1] },
    { x: pts[2][0], y: pts[2][1] },
    { x: pts[3][0], y: pts[3][1] },
  ]
}

function buildPlateMeta(raw: { w: number; h: number; bezelInnerQuad: number[][]; desktopQuad: number[][] }): PlateMetaR2 {
  const bq = toQuad(raw.bezelInnerQuad)
  const dq = toQuad(raw.desktopQuad)
  const minX = Math.min(bq[0].x, bq[3].x)
  const maxX = Math.max(bq[1].x, bq[2].x)
  const minY = Math.min(bq[0].y, bq[1].y)
  const maxY = Math.max(bq[2].y, bq[3].y)
  return {
    w: raw.w,
    h: raw.h,
    bezelInnerQuad: bq,
    desktopQuad: dq,
    screenRect: { x: minX, y: minY, w: maxX - minX, h: maxY - minY },
  }
}

export const PLATES_R2: Record<HeroId, { ots: PlateMetaR2; pov: PlateMetaR2 }> = {
  chen: {
    ots: buildPlateMeta(calibration.plates.chenOtsPlate),
    pov: buildPlateMeta(calibration.plates.chenPovPlate),
  },
  tang: {
    ots: buildPlateMeta(calibration.plates.tangOtsPlate),
    pov: buildPlateMeta(calibration.plates.tangPovPlate),
  },
}

// ---- Smooth Cinema Easing Curves ----
function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x
}
function ramp(t: number, a: number, b: number): number {
  return clamp01((t - a) / Math.max(1e-6, b - a))
}
function smoothstep(x: number): number {
  const t = clamp01(x)
  return t * t * (3 - 2 * t)
}
function smootherstep(x: number): number {
  const t = clamp01(x)
  return t * t * t * (t * (t * 6 - 15) + 10)
}
function easeInOutCubic(x: number): number {
  const t = clamp01(x)
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}
function easeOutCubic(x: number): number {
  return 1 - Math.pow(1 - clamp01(x), 3)
}
function easeOutQuart(x: number): number {
  return 1 - Math.pow(1 - clamp01(x), 4)
}
function easeInOutQuad(x: number): number {
  const t = clamp01(x)
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
}
function easeInQuad(x: number): number {
  const t = clamp01(x)
  return t * t
}

export interface EvaluatedFrameR2 {
  activeShotId: string
  progress: number
  /** Rig A: Office (rigid container — monitor screen & hair occlusion live inside it!) */
  officeVisible: boolean
  officeOpacity: number
  officeTransform: string
  officeBlurPx: number
  officeScreenBrightness: number
  officeScreenBlurPx: number
  officeHeroLeanTransform: string
  /** Exact viewport corners of the office monitor (for diagnostic overlay & unit verification) */
  officeScreenViewportQuad: Quad2D

  /** Rig B: Over-The-Shoulder 3/4 (isolated group — plate & screen share blur/opacity & 0.00px homography!) */
  otsVisible: boolean
  otsOpacity: number
  otsGroupBlurPx: number
  otsPlateTransform: string
  otsDesktopTransform: string
  otsDesktopClipPath: string
  otsScreenSheenOpacity: number
  otsScreenViewportQuad: Quad2D
  otsPlateH: HomographyMatrix | null

  /** Rig C: First-Person Desk POV (isolated group — plate & real desktop share exact viewport rect!) */
  povVisible: boolean
  povGroupOpacity: number
  povPlateOpacity: number
  povPlateTransform: string
  povDesktopTransform: string
  povDesktopOpacity: number
  povScreenViewportQuad: Quad2D
  povHandVisible: boolean
  povHandOpacity: number
  povHandTransform: string
  povClickRingOpacity: number
  povClickRingPos: Point2D

  /** Foreground Close-Lens Shoulder Pass-By Parallax Layer */
  shoulderFgVisible: boolean
  shoulderFgOpacity: number
  shoulderFgTransform: string
  shoulderFgBlurPx: number

  /** Subtle optical vignette */
  vignetteOpacity: number
  /** Active screen inner quad currently visible to viewer (for forensic error checks) */
  primaryRig: 'office' | 'ots' | 'pov'
  primaryScreenQuad: Quad2D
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

function computeContain16x9(imgW: number, imgH: number, viewW: number, viewH: number) {
  const scale = Math.min(viewW / imgW, viewH / imgH)
  const tx = (viewW - imgW * scale) / 2
  const ty = (viewH - imgH * scale) / 2
  return { tx, ty, scale }
}

/**
 * Pure deterministic AG08-R2 frame evaluator.
 * @param livingFit true when starting/ending on AG07's centered 16:9 contain `#living` canvas.
 */
export function evaluateTransitionR2(
  hero: HeroId,
  phase: TransitionPhase,
  route: TransitionRoute,
  elapsedMs: number,
  viewW: number,
  viewH: number,
  opts: { livingFit?: boolean; lowPerfMode?: boolean } = {},
): EvaluatedFrameR2 {
  const w = Math.max(1, viewW)
  const h = Math.max(1, viewH)
  const livingFit = opts.livingFit ?? true
  const dofMult = opts.lowPerfMode ? 0 : 1
  const isChen = hero === 'chen'
  const screenOffice = OFFICE_SCREENS[hero]
  const officeScreenLocalQuad = rectToQuad(screenOffice)
  const otsMeta = PLATES_R2[hero].ots
  const povMeta = PLATES_R2[hero].pov

  // ---- Start/End Office Camera Geometry (matches AG07 #living 16:9 contain 0.00px!) ----
  const contain = computeContain16x9(OFFICE_CANVAS.w, OFFICE_CANVAS.h, w, h)
  const restCover = computeClampedCover(OFFICE_CANVAS.w, OFFICE_CANVAS.h, w, h, isChen ? 625 : 719, 398, 1)
  const officeStart = livingFit ? contain : restCover

  // ---- Static POV start geometry (dolly = 0) ----
  function computePov(dolly: number) {
    const initFocusX = povMeta.screenRect.x + povMeta.screenRect.w * (isChen ? 0.5 : 0.66)
    const initFocusY = povMeta.screenRect.y + povMeta.screenRect.h * (isChen ? 0.58 : 0.66)
    const init = computeClampedCover(povMeta.w, povMeta.h, w, h, initFocusX, initFocusY, isChen ? 1.04 : 1.22)
    const r0x = init.tx + povMeta.screenRect.x * init.scale
    const r0y = init.ty + povMeta.screenRect.y * init.scale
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

    const bezelQuad = rectToQuad({ x: rx, y: ry, w: rw, h: rh })
    // Expand desktop quad slightly (1.5px in plate space) behind opaque bezel while bezel is visible,
    // tapering cleanly to exact (0,0,w,h) at dolly=1!
    const padX = (1 - dolly) * 1.5 * sx
    const padY = (1 - dolly) * 1.5 * sy
    const desktopQuad = rectToQuad({
      x: rx - padX,
      y: ry - padY,
      w: rw + padX * 2,
      h: rh + padY * 2,
    })

    const mouseImgX = isChen ? 1326 : 1018
    const mouseImgY = isChen ? 856 : 716
    return {
      plateTransform: `translate3d(${tx.toFixed(2)}px,${ty.toFixed(2)}px,0) scale(${sx.toFixed(6)},${sy.toFixed(6)})`,
      desktopTransform: rectToQuadMatrix3d(w, h, dolly >= 0.999 ? rectToQuad({ x: 0, y: 0, w, h }) : desktopQuad),
      bezelQuad,
      mouseViewportPos: { x: tx + mouseImgX * sx, y: ty + mouseImgY * sy },
    }
  }

  const povAtZero = computePov(0)

  // ---- OTS Wide Start Quad (natural 3/4 OTS framing over protagonist's shoulder) ----
  const otsWideCov = computeClampedCover(
    otsMeta.w,
    otsMeta.h,
    w,
    h,
    isChen ? 662 : 682,
    392,
    1.03,
  )
  const otsWideBezelQuad = transformQuadAffine(
    otsMeta.bezelInnerQuad,
    otsWideCov.tx,
    otsWideCov.ty,
    otsWideCov.scale,
    otsWideCov.scale,
    0,
  )
  const otsWideCenter: Point2D = {
    x: (otsWideBezelQuad[0].x + otsWideBezelQuad[1].x + otsWideBezelQuad[2].x + otsWideBezelQuad[3].x) / 4,
    y: (otsWideBezelQuad[0].y + otsWideBezelQuad[1].y + otsWideBezelQuad[2].y + otsWideBezelQuad[3].y) / 4,
  }
  const otsWideW = Math.hypot(
    otsWideBezelQuad[1].x - otsWideBezelQuad[0].x,
    otsWideBezelQuad[1].y - otsWideBezelQuad[0].y,
  )

  // ---- Compute Rig A: Office Approach aimed directly at OTS monitor line of sight! ----
  function computeOfficeRig(u: number, zoomBoost = 1.0) {
    // Smooth acceleration out of resting office toward the protagonist's desk
    const e = isChen ? easeInOutCubic(u) * 0.65 + easeInQuad(u) * 0.35 : easeInOutCubic(u)
    const monCx = screenOffice.x + screenOffice.w / 2
    const monCy = screenOffice.y + screenOffice.h / 2

    // Target scale at u=1 so the office monitor approaches ~92% of OTS monitor width (near-seamless spatial match!)
    const coverBase = Math.max(w / OFFICE_CANVAS.w, h / OFFICE_CANVAS.h)
    const targetScale = Math.min(coverBase * 4.15, Math.max(coverBase * 3.15, (otsWideW * 0.92) / screenOffice.w)) * zoomBoost
    const scale = officeStart.scale + (targetScale - officeStart.scale) * e

    // Target viewport position of office monitor center matches OTS monitor center smoothly!
    const startMonVpX = officeStart.tx + monCx * officeStart.scale
    const startMonVpY = officeStart.ty + monCy * officeStart.scale
    const arcX = Math.sin(Math.PI * e) * (isChen ? -22 : 22)
    const targetMonVpX = otsWideCenter.x + (isChen ? -6 : 6)
    const targetMonVpY = otsWideCenter.y + 4
    const curMonVpX = startMonVpX + (targetMonVpX - startMonVpX) * e + arcX
    const curMonVpY = startMonVpY + (targetMonVpY - startMonVpY) * e

    let tx = curMonVpX - monCx * scale
    let ty = curMonVpY - monCy * scale

    // Once zoomed past coverBase, clamp strictly inside office.jpg bounds (no edge leaks!)
    const blendClamp = smoothstep(ramp(u, 0.14, 0.42))
    const clampedTx = Math.min(0, Math.max(w - OFFICE_CANVAS.w * scale, tx))
    const clampedTy = Math.min(0, Math.max(h - OFFICE_CANVAS.h * scale, ty))
    tx = tx + (clampedTx - tx) * blendClamp
    ty = ty + (clampedTy - ty) * blendClamp

    // Very gentle natural shoulder-turn camera roll (0.55deg max) — applied to RIG-OFFICE as a whole,
    // so the nested desktop rotates in 100.000% lockstep!
    const bankDeg = Math.sin(Math.PI * e) * (isChen ? -0.55 : 0.55)
    const officeTransform = `translate3d(${tx.toFixed(2)}px,${ty.toFixed(2)}px,0) scale(${scale.toFixed(6)}) rotate(${bankDeg.toFixed(3)}deg)`
    const officeScreenViewportQuad = transformQuadAffine(officeScreenLocalQuad, tx, ty, scale, scale, bankDeg)

    // Subtle upper-body lean only (no detached sliding chair!)
    const lean = Math.sin(Math.PI * clamp01(u * 0.85))
    const leanScale = 1 + 0.025 * e
    const leanShiftX = (isChen ? -3.5 : 3.5) * e
    const officeHeroLeanTransform = `translate3d(${leanShiftX.toFixed(2)}px,${(2.2 * lean).toFixed(2)}px,0) scale(${leanScale.toFixed(5)})`

    // Gentle optical focus curve: office stays crisp early, softly eases as we brush the shoulder (<= 1.6px!)
    const officeBlurPx = Math.min(1.8, 1.6 * easeInQuad(ramp(u, 0.48, 1.0)) * dofMult)
    // Distance-matched softness on the small office screen (gradually sharpens as camera approaches!)
    const officeScreenBlurPx = (0.75 * (1 - 0.65 * e)) * dofMult
    const officeScreenBrightness = 0.92 + 0.06 * e

    return {
      officeTransform,
      officeScreenViewportQuad,
      officeHeroLeanTransform,
      officeBlurPx,
      officeScreenBlurPx,
      officeScreenBrightness,
    }
  }

  // ---- Compute Rig B: Projective 3D OTS Push-In -> Exact POV Inner-Frame Orbit! ----
  function computeOtsRig(u: number, blurOverride?: number) {
    // Two smoothly blended kinetic stages (continuous C1 velocity & acceleration!):
    //  - First 68% of OTS: glide past protagonist's shoulder (angled 3/4 view growing larger)
    //  - Final 32% of OTS: smooth 3D projective orbit aligning all 4 corners to povAtZero.bezelQuad!
    const pushE = isChen ? easeInOutCubic(u) : smootherstep(u)
    const orbitE = smootherstep(ramp(u, 0.12, 1.0))

    // Mid-OTS zoomed angled quad (keeps natural 3/4 tilt while pushing past shoulder)
    const midZoom = 1.03 + 0.38 * pushE
    const monCx =
      (otsMeta.bezelInnerQuad[0].x + otsMeta.bezelInnerQuad[1].x + otsMeta.bezelInnerQuad[2].x + otsMeta.bezelInnerQuad[3].x) / 4
    const monCy =
      (otsMeta.bezelInnerQuad[0].y + otsMeta.bezelInnerQuad[1].y + otsMeta.bezelInnerQuad[2].y + otsMeta.bezelInnerQuad[3].y) / 4
    const fx = (isChen ? 662 : 682) + (monCx - (isChen ? 662 : 682)) * pushE
    const fy = 392 + (monCy + 14 - 392) * pushE
    const midCov = computeClampedCover(otsMeta.w, otsMeta.h, w, h, fx, fy, midZoom)
    const midQuad = transformQuadAffine(otsMeta.bezelInnerQuad, midCov.tx, midCov.ty, midCov.scale, midCov.scale, 0)

    // Smoothly orbit from tilted midQuad -> exact straight-on povAtZero.bezelQuad!
    // At u=1.0, orbitE === 1.0 => targetBezelQuad === povAtZero.bezelQuad (0.00px error!)
    const targetBezelQuad = lerpQuad(midQuad, povAtZero.bezelQuad, orbitE)
    const { transform: otsPlateTransform, H } = quadToQuadMatrix3d(otsMeta.bezelInnerQuad, targetBezelQuad)
    const targetDesktopQuad = H ? applyHomographyQuad(H, otsMeta.desktopQuad) : targetBezelQuad
    const otsDesktopTransform = rectToQuadMatrix3d(w, h, targetDesktopQuad)
    const otsDesktopClipPath = quadToClipPolygonPx(targetDesktopQuad)

    const otsGroupBlurPx =
      blurOverride !== undefined
        ? blurOverride
        : (1 - smoothstep(ramp(u, 0.0, 0.24))) * 1.15 * dofMult

    return {
      otsPlateTransform,
      otsDesktopTransform,
      otsDesktopClipPath,
      otsScreenViewportQuad: targetBezelQuad,
      otsPlateH: H,
      otsGroupBlurPx,
      otsScreenSheenOpacity: 0.16 * (1 - 0.55 * orbitE),
    }
  }

  // ---- Foreground Close-Lens Shoulder Graze (Lower-side shoulder/hoodie parallax ONLY — ZERO double head!) ----
  function computeShoulderPass(p: number, reverse = false) {
    const u = reverse ? 1 - p : p
    const e = easeInOutCubic(u)
    const peak = Math.sin(Math.PI * clamp01(u))
    // Keep the head cropped above the lens frame (yPct +24..+36%, scale 2.1..2.55) so ONLY the close shoulder/collar
    // sweeps naturally past the bottom-left (Chen) or bottom-right (Tang) edge — NEVER showing a duplicate head!
    const xPct = isChen
      ? -48 + 30 * Math.sin(Math.PI * Math.pow(clamp01(u), 0.7)) - 44 * easeInQuad(u)
      : 48 - 30 * Math.sin(Math.PI * Math.pow(clamp01(u), 0.7)) + 44 * easeInQuad(u)
    const yPct = 24 + 12 * easeInQuad(e)
    const scale = 2.05 + 0.5 * easeOutCubic(e)
    const rotDeg = (isChen ? -3.0 : 3.0) * peak
    const opacity = Math.pow(peak, 0.75) * 0.88
    const blurPx = (5.0 + 4.5 * peak) * Math.max(0.35, dofMult)
    return {
      visible: opacity > 0.015,
      opacity,
      transform: `translate3d(${xPct.toFixed(2)}%,${yPct.toFixed(2)}%,0) scale(${scale.toFixed(4)}) rotate(${rotDeg.toFixed(2)}deg)`,
      blurPx,
    }
  }

  // ---- Idle static states ----
  if (phase === 'office') {
    const r = computeOfficeRig(0)
    return {
      activeShotId: 'idle-office',
      progress: 0,
      officeVisible: true,
      officeOpacity: 1,
      officeTransform: r.officeTransform,
      officeBlurPx: 0,
      officeScreenBrightness: 0.95,
      officeScreenBlurPx: 0.5 * dofMult,
      officeHeroLeanTransform: 'none',
      officeScreenViewportQuad: r.officeScreenViewportQuad,
      otsVisible: false,
      otsOpacity: 0,
      otsGroupBlurPx: 0,
      otsPlateTransform: 'none',
      otsDesktopTransform: 'none',
      otsDesktopClipPath: 'none',
      otsScreenSheenOpacity: 0,
      otsScreenViewportQuad: otsWideBezelQuad,
      otsPlateH: null,
      povVisible: false,
      povGroupOpacity: 0,
      povPlateOpacity: 0,
      povPlateTransform: 'none',
      povDesktopTransform: 'none',
      povDesktopOpacity: 0,
      povScreenViewportQuad: povAtZero.bezelQuad,
      povHandVisible: false,
      povHandOpacity: 0,
      povHandTransform: 'none',
      povClickRingOpacity: 0,
      povClickRingPos: { x: 0, y: 0 },
      shoulderFgVisible: false,
      shoulderFgOpacity: 0,
      shoulderFgTransform: 'none',
      shoulderFgBlurPx: 0,
      vignetteOpacity: 0,
      primaryRig: 'office',
      primaryScreenQuad: r.officeScreenViewportQuad,
    }
  }

  if (phase === 'desktop') {
    const fullQ = rectToQuad({ x: 0, y: 0, w, h })
    return {
      activeShotId: 'idle-desktop',
      progress: 1,
      officeVisible: false,
      officeOpacity: 0,
      officeTransform: 'none',
      officeBlurPx: 0,
      officeScreenBrightness: 1,
      officeScreenBlurPx: 0,
      officeHeroLeanTransform: 'none',
      officeScreenViewportQuad: fullQ,
      otsVisible: false,
      otsOpacity: 0,
      otsGroupBlurPx: 0,
      otsPlateTransform: 'none',
      otsDesktopTransform: 'none',
      otsDesktopClipPath: 'none',
      otsScreenSheenOpacity: 0,
      otsScreenViewportQuad: fullQ,
      otsPlateH: null,
      povVisible: true,
      povGroupOpacity: 1,
      povPlateOpacity: 0,
      povPlateTransform: 'none',
      povDesktopTransform: 'matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)',
      povDesktopOpacity: 1,
      povScreenViewportQuad: fullQ,
      povHandVisible: false,
      povHandOpacity: 0,
      povHandTransform: 'none',
      povClickRingOpacity: 0,
      povClickRingPos: { x: 0, y: 0 },
      shoulderFgVisible: false,
      shoulderFgOpacity: 0,
      shoulderFgTransform: 'none',
      shoulderFgBlurPx: 0,
      vignetteOpacity: 0,
      primaryRig: 'pov',
      primaryScreenQuad: fullQ,
    }
  }

  const effectiveRoute: TransitionRoute = phase === 'returning' ? 'exit' : route
  const dur = ROUTE_DURATIONS[hero][effectiveRoute]
  const t = Math.min(dur, Math.max(0, elapsedMs))
  const progress = clamp01(t / dur)
  const s = dur / ROUTE_DURATIONS.chen[effectiveRoute]
  const nt = t / s

  // =========================================================================
  // ROUTE 1: FIRST (~3.0s flagship cinema over-the-shoulder push-in)
  // =========================================================================
  if (effectiveRoute === 'first') {
    // Shot 1 (0 .. 554ms): Rigid Office Approach into protagonist's desk
    // Porter-Duff Over law: keep office at opacity=1.0 underneath until OTS reaches opacity=1.0 (ZERO gray bleed!)
    const offU = ramp(nt, 0, 554)
    const offRig = computeOfficeRig(offU, 1.0)
    const officeOpacity = nt < 556 ? 1 : 0

    // Foreground near-lens shoulder graze (440 .. 600ms): shoulder/collar parallax only, cleared before OTS hold!
    const fg = computeShoulderPass(ramp(nt, 440, 600), false)

    // Shot 2 (520 .. 1473ms): Crisp 34ms Porter-Duff reveal of 3/4 OTS -> Projective Orbit matching POV 0.00px!
    const otsU = ramp(nt, 520, 1455)
    const otsRig = computeOtsRig(otsU)
    const otsOpacity = nt < 1475 ? smoothstep(ramp(nt, 520, 554)) : 0

    // Shot 3 & 4 (1455 .. 3000ms): First-Person Desk POV + Mouse-Locked Click -> Smooth Fullscreen Dolly!
    // Crisp 18ms Porter-Duff resolve over opaque OTS while all 4 monitor corners are 0.00px identical!
    const povGroupOpacity = smoothstep(ramp(nt, 1455, 1473))
    // Smooth gentle landing in the final 150ms (2850..3000ms): smootherstep has zero velocity & zero accel at u=1!
    const dollyRaw = ramp(nt, 1980, 3000)
    const dolly = isChen ? smootherstep(dollyRaw) : easeInOutCubic(dollyRaw) * 0.3 + smootherstep(dollyRaw) * 0.7
    const povRig = computePov(dolly)
    const povPlateOpacity = povGroupOpacity * (1 - smoothstep(ramp(nt, 2910, 2985)))

    // Calibrated Mouse-Locked First-Person Hand (inside pov-plate space!)
    const handIn = easeOutQuart(ramp(nt, 1490, 1700))
    const clickDip = Math.sin(Math.PI * ramp(nt, 1730, 1860))
    const handFadeOut = 1 - smoothstep(ramp(nt, 2060, 2320))
    const handOpacity = smoothstep(ramp(nt, 1475, 1590)) * handFadeOut
    const baseTx = isChen ? 3.2 : -1.5
    const baseTy = isChen ? 14.5 : 15.5
    const handTxPct = baseTx + (1 - handIn) * 10
    const handTyPct = baseTy + (1 - handIn) * 12 + clickDip * 1.5
    const handScale = (isChen ? 0.72 : 0.74) + clickDip * 0.014
    const handRot = (1 - handIn) * 4 - clickDip * 1.6
    const clickRingOpacity = Math.sin(Math.PI * ramp(nt, 1730, 1980)) * 0.85

    const primaryRig: 'office' | 'ots' | 'pov' = nt < 555 ? 'office' : nt < 1470 ? 'ots' : 'pov'
    const primaryScreenQuad =
      primaryRig === 'office'
        ? offRig.officeScreenViewportQuad
        : primaryRig === 'ots'
          ? otsRig.otsScreenViewportQuad
          : povRig.bezelQuad
    const activeShotId = nt < 555 ? 'approach' : nt < 1470 ? 'ots' : nt < 1990 ? 'pov' : 'enter'

    return {
      activeShotId,
      progress,
      officeVisible: officeOpacity > 0.004,
      officeOpacity,
      officeTransform: offRig.officeTransform,
      officeBlurPx: offRig.officeBlurPx,
      officeScreenBrightness: offRig.officeScreenBrightness,
      officeScreenBlurPx: offRig.officeScreenBlurPx,
      officeHeroLeanTransform: offRig.officeHeroLeanTransform,
      officeScreenViewportQuad: offRig.officeScreenViewportQuad,
      otsVisible: otsOpacity > 0.004,
      otsOpacity,
      otsGroupBlurPx: otsRig.otsGroupBlurPx,
      otsPlateTransform: otsRig.otsPlateTransform,
      otsDesktopTransform: otsRig.otsDesktopTransform,
      otsDesktopClipPath: otsRig.otsDesktopClipPath,
      otsScreenSheenOpacity: otsRig.otsScreenSheenOpacity,
      otsScreenViewportQuad: otsRig.otsScreenViewportQuad,
      otsPlateH: otsRig.otsPlateH,
      povVisible: povGroupOpacity > 0.004,
      povGroupOpacity,
      povPlateOpacity,
      povPlateTransform: povRig.plateTransform,
      povDesktopTransform: povRig.desktopTransform,
      povDesktopOpacity: 1,
      povScreenViewportQuad: povRig.bezelQuad,
      povHandVisible: handOpacity > 0.004 && povPlateOpacity > 0.004,
      povHandOpacity: handOpacity,
      povHandTransform: `translate3d(${handTxPct.toFixed(2)}%,${handTyPct.toFixed(2)}%,0) scale(${handScale.toFixed(4)}) rotate(${handRot.toFixed(2)}deg)`,
      povClickRingOpacity: clickRingOpacity,
      povClickRingPos: povRig.mouseViewportPos,
      shoulderFgVisible: fg.visible,
      shoulderFgOpacity: fg.opacity,
      shoulderFgTransform: fg.transform,
      shoulderFgBlurPx: fg.blurPx,
      vignetteOpacity: 0.18 * Math.sin(Math.PI * clamp01(nt / 2850)),
      primaryRig,
      primaryScreenQuad,
    }
  }

  // =========================================================================
  // ROUTE 2: DAILY / QUICK (~0.70s crisp classroom re-entry!)
  // =========================================================================
  if (effectiveRoute === 'daily' || effectiveRoute === 'drama') {
    // Porter-Duff Over law throughout: lower layer stays 1.0 until upper layer reaches 1.0 (ZERO gray bleed!)
    const offU = ramp(nt, 0, 194)
    const offRig = computeOfficeRig(offU, 0.98)
    const officeOpacity = nt < 196 ? 1 : 0

    const fg = computeShoulderPass(ramp(nt, 128, 222), false)

    // Brief crisp OTS glide already orbiting cleanly into exact POV alignment!
    const otsU = 0.25 + 0.75 * ramp(nt, 162, 355)
    const otsRig = computeOtsRig(otsU, 0)
    const otsOpacity = nt < 375 ? smoothstep(ramp(nt, 162, 194)) : 0

    const povGroupOpacity = smoothstep(ramp(nt, 355, 373))
    const dolly = easeOutCubic(ramp(nt, 358, 700))
    const povRig = computePov(dolly)
    const povPlateOpacity = povGroupOpacity * (1 - smoothstep(ramp(nt, 655, 695)))

    const primaryRig: 'office' | 'ots' | 'pov' = nt < 175 ? 'office' : nt < 360 ? 'ots' : 'pov'
    const primaryScreenQuad =
      primaryRig === 'office'
        ? offRig.officeScreenViewportQuad
        : primaryRig === 'ots'
          ? otsRig.otsScreenViewportQuad
          : povRig.bezelQuad
    const activeShotId = nt < 175 ? 'snap' : nt < 360 ? 'brush' : 'enter'

    return {
      activeShotId,
      progress,
      officeVisible: officeOpacity > 0.004,
      officeOpacity,
      officeTransform: offRig.officeTransform,
      officeBlurPx: offRig.officeBlurPx * 0.7,
      officeScreenBrightness: offRig.officeScreenBrightness,
      officeScreenBlurPx: offRig.officeScreenBlurPx,
      officeHeroLeanTransform: offRig.officeHeroLeanTransform,
      officeScreenViewportQuad: offRig.officeScreenViewportQuad,
      otsVisible: otsOpacity > 0.004,
      otsOpacity,
      otsGroupBlurPx: 0,
      otsPlateTransform: otsRig.otsPlateTransform,
      otsDesktopTransform: otsRig.otsDesktopTransform,
      otsDesktopClipPath: otsRig.otsDesktopClipPath,
      otsScreenSheenOpacity: otsRig.otsScreenSheenOpacity,
      otsScreenViewportQuad: otsRig.otsScreenViewportQuad,
      otsPlateH: otsRig.otsPlateH,
      povVisible: povGroupOpacity > 0.004,
      povGroupOpacity,
      povPlateOpacity,
      povPlateTransform: povRig.plateTransform,
      povDesktopTransform: povRig.desktopTransform,
      povDesktopOpacity: 1,
      povScreenViewportQuad: povRig.bezelQuad,
      povHandVisible: false,
      povHandOpacity: 0,
      povHandTransform: 'none',
      povClickRingOpacity: 0,
      povClickRingPos: { x: 0, y: 0 },
      shoulderFgVisible: fg.visible,
      shoulderFgOpacity: fg.opacity * 0.85,
      shoulderFgTransform: fg.transform,
      shoulderFgBlurPx: fg.blurPx,
      vignetteOpacity: 0.12 * Math.sin(Math.PI * progress),
      primaryRig,
      primaryScreenQuad,
    }
  }

  // =========================================================================
  // ROUTE 3: EXIT (~0.98s reverse spatial pull-back to AG07 office!)
  // =========================================================================
  // Porter-Duff Over law in reverse: lower rig is ALREADY opacity=1.0 underneath as upper rig fades 1->0!
  const exitDolly = 1 - easeInOutCubic(ramp(nt, 0, 350))
  const povRig = computePov(exitDolly)
  const povGroupOpacity = 1 - smoothstep(ramp(nt, 350, 368))
  const povPlateOpacity = povGroupOpacity * smoothstep(ramp(nt, 0, 28))

  // Reverse OTS: starts at u=1.0 (0.00px matched to POV!), stays opaque underneath POV fade-out, then fades over opaque Office!
  const otsU = 1 - ramp(nt, 352, 676)
  const otsRig = computeOtsRig(otsU, 0)
  const otsOpacity = nt >= 348 ? 1 - smoothstep(ramp(nt, 642, 676)) : 0

  // Reverse near-lens shoulder pass across 605..735ms
  const fg = computeShoulderPass(ramp(nt, 605, 735), true)

  // Reverse Office Rig: opaque underneath OTS fade-out, pulling cleanly back to EXACT AG07 #living contain rect!
  const offBackU = 1 - easeOutCubic(ramp(nt, 642, 980))
  const offRig = computeOfficeRig(offBackU, 1.0)
  const officeOpacity = nt >= 638 ? 1 : 0

  const primaryRig: 'office' | 'ots' | 'pov' = nt < 358 ? 'pov' : nt < 660 ? 'ots' : 'office'
  const primaryScreenQuad =
    primaryRig === 'pov'
      ? povRig.bezelQuad
      : primaryRig === 'ots'
        ? otsRig.otsScreenViewportQuad
        : offRig.officeScreenViewportQuad
  const activeShotId = nt < 358 ? 'pull' : nt < 660 ? 'otsBack' : 'office'

  return {
    activeShotId,
    progress,
    officeVisible: officeOpacity > 0.004,
    officeOpacity,
    officeTransform: offRig.officeTransform,
    officeBlurPx: offRig.officeBlurPx,
    officeScreenBrightness: offRig.officeScreenBrightness,
    officeScreenBlurPx: offRig.officeScreenBlurPx,
    officeHeroLeanTransform: offRig.officeHeroLeanTransform,
    officeScreenViewportQuad: offRig.officeScreenViewportQuad,
    otsVisible: otsOpacity > 0.004,
    otsOpacity,
    otsGroupBlurPx: 0,
    otsPlateTransform: otsRig.otsPlateTransform,
    otsDesktopTransform: otsRig.otsDesktopTransform,
    otsDesktopClipPath: otsRig.otsDesktopClipPath,
    otsScreenSheenOpacity: otsRig.otsScreenSheenOpacity,
    otsScreenViewportQuad: otsRig.otsScreenViewportQuad,
    otsPlateH: otsRig.otsPlateH,
    povVisible: povGroupOpacity > 0.004,
    povGroupOpacity,
    povPlateOpacity,
    povPlateTransform: povRig.plateTransform,
    povDesktopTransform: povRig.desktopTransform,
    povDesktopOpacity: 1,
    povScreenViewportQuad: povRig.bezelQuad,
    povHandVisible: false,
    povHandOpacity: 0,
    povHandTransform: 'none',
    povClickRingOpacity: 0,
    povClickRingPos: { x: 0, y: 0 },
    shoulderFgVisible: fg.visible,
    shoulderFgOpacity: fg.opacity * 0.88,
    shoulderFgTransform: fg.transform,
    shoulderFgBlurPx: fg.blurPx,
    vignetteOpacity: 0.14 * Math.sin(Math.PI * progress),
    primaryRig,
    primaryScreenQuad,
  }
}
