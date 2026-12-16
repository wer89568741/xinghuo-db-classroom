/**
 * AG08-R2 Exact Planar Projective Geometry & Homography Toolkit.
 * Supports arbitrary quad-to-quad 3D projective transforms (CSS matrix3d),
 * CSS clip-path polygon generation, and independent corner-projection verification.
 */

export interface Point2D {
  x: number
  y: number
}

/** Four corners in clockwise order: [top-left, top-right, bottom-right, bottom-left] */
export type Quad2D = [Point2D, Point2D, Point2D, Point2D]

export interface Rect2D {
  x: number
  y: number
  w: number
  h: number
}

export type HomographyMatrix = [
  number, number, number,
  number, number, number,
  number, number, number,
]

function solve8(A: number[][], b: number[]): number[] | null {
  const n = 8
  const M = A.map((row, i) => [...row, b[i]])
  for (let col = 0; col < n; col++) {
    let pivot = col
    let maxAbs = Math.abs(M[col][col])
    for (let row = col + 1; row < n; row++) {
      const v = Math.abs(M[row][col])
      if (v > maxAbs) {
        maxAbs = v
        pivot = row
      }
    }
    if (maxAbs < 1e-11) return null
    if (pivot !== col) {
      const tmp = M[col]
      M[col] = M[pivot]
      M[pivot] = tmp
    }
    const div = M[col][col]
    for (let j = col; j <= n; j++) M[col][j] /= div
    for (let row = 0; row < n; row++) {
      if (row === col) continue
      const factor = M[row][col]
      if (factor === 0) continue
      for (let j = col; j <= n; j++) {
        M[row][j] -= factor * M[col][j]
      }
    }
  }
  return M.map((row) => row[n])
}

/**
 * Solves exact 3x3 planar homography H mapping `src` quad -> `dst` quad
 * such that [x', y', w']^T = H * [x, y, 1]^T and (x'/w', y'/w') = dst[i].
 */
export function solveQuadHomography(src: Quad2D, dst: Quad2D): HomographyMatrix | null {
  const A: number[][] = []
  const b: number[] = []
  for (let i = 0; i < 4; i++) {
    const sx = src[i].x
    const sy = src[i].y
    const dx = dst[i].x
    const dy = dst[i].y
    A.push([sx, sy, 1, 0, 0, 0, -dx * sx, -dx * sy])
    b.push(dx)
    A.push([0, 0, 0, sx, sy, 1, -dy * sx, -dy * sy])
    b.push(dy)
  }
  const h = solve8(A, b)
  if (!h) return null
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1]
}

/** Projects a 2D point through a 3x3 planar homography H. */
export function applyHomography(H: HomographyMatrix, p: Point2D): Point2D {
  const w = H[6] * p.x + H[7] * p.y + H[8]
  if (Math.abs(w) < 1e-9) return { x: p.x, y: p.y }
  return {
    x: (H[0] * p.x + H[1] * p.y + H[2]) / w,
    y: (H[3] * p.x + H[4] * p.y + H[5]) / w,
  }
}

export function applyHomographyQuad(H: HomographyMatrix, q: Quad2D): Quad2D {
  return [
    applyHomography(H, q[0]),
    applyHomography(H, q[1]),
    applyHomography(H, q[2]),
    applyHomography(H, q[3]),
  ]
}

/** Converts a 3x3 planar homography H to a CSS `matrix3d(...)` string (requires `transform-origin: 0 0`). */
export function homographyToMatrix3d(H: HomographyMatrix): string {
  const [a, b, c, d, e, f, g, h] = H
  // Check exact identity fast path
  if (
    Math.abs(a - 1) < 1e-5 &&
    Math.abs(e - 1) < 1e-5 &&
    Math.abs(b) < 1e-5 &&
    Math.abs(d) < 1e-5 &&
    Math.abs(c) < 0.05 &&
    Math.abs(f) < 0.05 &&
    Math.abs(g) < 1e-7 &&
    Math.abs(h) < 1e-7
  ) {
    return 'matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)'
  }
  // Column-major 4x4 CSS matrix3d:
  // [ a  b  0  c ]
  // [ d  e  0  f ]
  // [ 0  0  1  0 ]
  // [ g  h  0  1 ]
  const vals = [a, d, 0, g, b, e, 0, h, 0, 0, 1, 0, c, f, 0, 1]
  return `matrix3d(${vals.map((v) => (Math.abs(v) < 1e-11 ? '0' : v.toFixed(8))).join(',')})`
}

/** Maps rectangle (0,0)-(srcW,srcH) onto arbitrary target quad `dst`. */
export function rectToQuadMatrix3d(srcW: number, srcH: number, dst: Quad2D): string {
  const w = Math.max(1, srcW)
  const h = Math.max(1, srcH)
  const isRect =
    Math.abs(dst[0].y - dst[1].y) < 0.04 &&
    Math.abs(dst[2].y - dst[3].y) < 0.04 &&
    Math.abs(dst[0].x - dst[3].x) < 0.04 &&
    Math.abs(dst[1].x - dst[2].x) < 0.04

  if (isRect) {
    const rw = dst[1].x - dst[0].x
    const rh = dst[3].y - dst[0].y
    const sx = rw / w
    const sy = rh / h
    if (
      Math.abs(dst[0].x) < 0.04 &&
      Math.abs(dst[0].y) < 0.04 &&
      Math.abs(sx - 1) < 1e-4 &&
      Math.abs(sy - 1) < 1e-4
    ) {
      return 'matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)'
    }
    return `translate3d(${dst[0].x.toFixed(3)}px,${dst[0].y.toFixed(3)}px,0) scale(${sx.toFixed(6)},${sy.toFixed(6)})`
  }

  const H = solveQuadHomography(rectToQuad({ x: 0, y: 0, w, h }), dst)
  if (!H) {
    const minX = Math.min(dst[0].x, dst[1].x, dst[2].x, dst[3].x)
    const maxX = Math.max(dst[0].x, dst[1].x, dst[2].x, dst[3].x)
    const minY = Math.min(dst[0].y, dst[1].y, dst[2].y, dst[3].y)
    const maxY = Math.max(dst[0].y, dst[1].y, dst[2].y, dst[3].y)
    return `translate3d(${minX.toFixed(2)}px,${minY.toFixed(2)}px,0) scale(${((maxX - minX) / w).toFixed(5)},${((maxY - minY) / h).toFixed(5)})`
  }
  return homographyToMatrix3d(H)
}

/** Maps arbitrary 4 source points `src` (in an element's local pixel space) onto arbitrary 4 viewport points `dst`. */
export function quadToQuadMatrix3d(src: Quad2D, dst: Quad2D): { transform: string; H: HomographyMatrix | null } {
  const H = solveQuadHomography(src, dst)
  if (!H) return { transform: 'none', H: null }
  return { transform: homographyToMatrix3d(H), H }
}

export function rectToQuad(r: Rect2D): Quad2D {
  return [
    { x: r.x, y: r.y },
    { x: r.x + r.w, y: r.y },
    { x: r.x + r.w, y: r.y + r.h },
    { x: r.x, y: r.y + r.h },
  ]
}

export function lerpPoint(a: Point2D, b: Point2D, t: number): Point2D {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
  }
}

export function lerpQuad(a: Quad2D, b: Quad2D, t: number): Quad2D {
  return [
    lerpPoint(a[0], b[0], t),
    lerpPoint(a[1], b[1], t),
    lerpPoint(a[2], b[2], t),
    lerpPoint(a[3], b[3], t),
  ]
}

export function transformQuadAffine(
  q: Quad2D,
  tx: number,
  ty: number,
  sx: number,
  sy: number,
  rotateDeg = 0,
): Quad2D {
  const rad = (rotateDeg * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  // Matches CSS `translate3d(tx,ty,0) scale(sx,sy) rotate(deg)` with `transform-origin: 0 0`:
  // First rotate (x,y), then scale (sx,sy), then translate (tx,ty).
  return q.map((p) => {
    const rx = p.x * cos - p.y * sin
    const ry = p.x * sin + p.y * cos
    return { x: tx + rx * sx, y: ty + ry * sy }
  }) as Quad2D
}

/** Builds a CSS `polygon(...)` string in px for exact inner-bezel clipping. */
export function quadToClipPolygonPx(q: Quad2D): string {
  return `polygon(${q.map((p) => `${p.x.toFixed(2)}px ${p.y.toFixed(2)}px`).join(', ')})`
}

/** Computes max Euclidean corner distance in px between two quads. */
export function maxQuadCornerError(a: Quad2D, b: Quad2D): number {
  let m = 0
  for (let i = 0; i < 4; i++) {
    const d = Math.hypot(a[i].x - b[i].x, a[i].y - b[i].y)
    if (d > m) m = d
  }
  return m
}
