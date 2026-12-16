import type { Point2D, Quad2D, Rect2D } from './types.ts'

/**
 * Solves an 8x8 linear system Ax = b via Gaussian elimination with partial pivoting.
 * Used to compute exact 2D planar homography mapping a source rectangle (0,0)-(w,h)
 * onto any target perspective quadrilateral (e.g., an angled 3D monitor screen).
 */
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
    if (maxAbs < 1e-10) return null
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
 * Computes a CSS `matrix3d(...)` string that maps the rectangle
 * (0,0), (srcW,0), (srcW,srcH), (0,srcH) exactly onto `dst` [tl, tr, br, bl].
 * Requires `transform-origin: 0 0` on the target element.
 */
export function quadToMatrix3d(srcW: number, srcH: number, dst: Quad2D): string {
  const w = Math.max(1, srcW)
  const h = Math.max(1, srcH)
  const src: Quad2D = [
    { x: 0, y: 0 },
    { x: w, y: 0 },
    { x: w, y: h },
    { x: 0, y: h },
  ]

  // Fast path: axis-aligned rectangle (avoids any floating point jitter on identity/POV)
  const isRect =
    Math.abs(dst[0].y - dst[1].y) < 0.05 &&
    Math.abs(dst[2].y - dst[3].y) < 0.05 &&
    Math.abs(dst[0].x - dst[3].x) < 0.05 &&
    Math.abs(dst[1].x - dst[2].x) < 0.05

  if (isRect) {
    const rw = dst[1].x - dst[0].x
    const rh = dst[3].y - dst[0].y
    const sx = rw / w
    const sy = rh / h
    if (
      Math.abs(dst[0].x) < 0.05 &&
      Math.abs(dst[0].y) < 0.05 &&
      Math.abs(sx - 1) < 1e-4 &&
      Math.abs(sy - 1) < 1e-4
    ) {
      return 'matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)'
    }
    return `translate3d(${dst[0].x.toFixed(3)}px,${dst[0].y.toFixed(3)}px,0) scale(${sx.toFixed(6)},${sy.toFixed(6)})`
  }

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

  const hVec = solve8(A, b)
  if (!hVec) {
    // Fallback to bounding box
    const minX = Math.min(...dst.map((p) => p.x))
    const maxX = Math.max(...dst.map((p) => p.x))
    const minY = Math.min(...dst.map((p) => p.y))
    const maxY = Math.max(...dst.map((p) => p.y))
    return `translate3d(${minX.toFixed(2)}px,${minY.toFixed(2)}px,0) scale(${((maxX - minX) / w).toFixed(5)},${((maxY - minY) / h).toFixed(5)})`
  }

  const [a, b1, c, d, e, f, g, h1] = hVec
  // Column-major 4x4 CSS matrix3d:
  // [ a  b1 0 c ]
  // [ d  e  0 f ]
  // [ 0  0  1 0 ]
  // [ g  h1 0 1 ]
  const vals = [a, d, 0, g, b1, e, 0, h1, 0, 0, 1, 0, c, f, 0, 1]
  return `matrix3d(${vals.map((v) => (Math.abs(v) < 1e-10 ? '0' : v.toFixed(8))).join(',')})`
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

/** Transforms a quad in image pixel coordinates through an affine (translate + scale) plate transform. */
export function transformQuad(
  imgQuad: Quad2D,
  tx: number,
  ty: number,
  sx: number,
  sy: number,
): Quad2D {
  return [
    { x: tx + imgQuad[0].x * sx, y: ty + imgQuad[0].y * sy },
    { x: tx + imgQuad[1].x * sx, y: ty + imgQuad[1].y * sy },
    { x: tx + imgQuad[2].x * sx, y: ty + imgQuad[2].y * sy },
    { x: tx + imgQuad[3].x * sx, y: ty + imgQuad[3].y * sy },
  ]
}
