/**
 * AG14 全平台统一过肩推镜（Over-the-Shoulder Camera Push）模块
 * 严格基于 calibration.json（数据驱动，零硬编码角色姓名/课号）：
 * - 完整保留 R2 8自由度平面单应性（Homography）精确四角对齐与三相机刚体编排（Office -> OTS -> POV）
 * - 支持左工位（A 桌）与右工位（B 桌）双主角精准过肩推镜与自然退出返回
 * - 无缝截取实时 Living Canvas 画面作为起始帧，保留全员在岗/休假/走动真实位置，零瞬移跳变
 * - 对于无 Q 版底片的扩展课程（如 dummy-ext-test）或 prefers-reduced-motion 自动优雅降级
 * - 暴露 seek(ms) / getTelemetry() 诊断钩子，支持 E2E 关键帧采集；destroy() 彻底清理全部动画帧与音频
 */

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const ramp = (t, a, b) => clamp01((t - a) / Math.max(1e-6, b - a));
const smoothstep = (x) => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};
const smootherstep = (x) => {
  const t = clamp01(x);
  return t * t * t * (t * (t * 6 - 15) + 10);
};
const easeInOutCubic = (x) => {
  const t = clamp01(x);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};
const easeOutCubic = (x) => 1 - Math.pow(1 - clamp01(x), 3);
const easeOutQuart = (x) => 1 - Math.pow(1 - clamp01(x), 4);
const easeInQuad = (x) => {
  const t = clamp01(x);
  return t * t;
};

function solve8(A, b) {
  const n = 8;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    let maxAbs = Math.abs(M[col][col]);
    for (let row = col + 1; row < n; row++) {
      const v = Math.abs(M[row][col]);
      if (v > maxAbs) {
        maxAbs = v;
        pivot = row;
      }
    }
    if (maxAbs < 1e-11) return null;
    if (pivot !== col) {
      const tmp = M[col];
      M[col] = M[pivot];
      M[pivot] = tmp;
    }
    const div = M[col][col];
    for (let j = col; j <= n; j++) M[col][j] /= div;
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = M[row][col];
      if (factor === 0) continue;
      for (let j = col; j <= n; j++) M[row][j] -= factor * M[col][j];
    }
  }
  return M.map((row) => row[n]);
}

function rectToQuad(r) {
  return [
    { x: r.x, y: r.y },
    { x: r.x + r.w, y: r.y },
    { x: r.x + r.w, y: r.y + r.h },
    { x: r.x, y: r.y + r.h },
  ];
}

function solveQuadHomography(src, dst) {
  const A = [];
  const b = [];
  for (let i = 0; i < 4; i++) {
    const sx = src[i].x;
    const sy = src[i].y;
    const dx = dst[i].x;
    const dy = dst[i].y;
    A.push([sx, sy, 1, 0, 0, 0, -dx * sx, -dx * sy]);
    b.push(dx);
    A.push([0, 0, 0, sx, sy, 1, -dy * sx, -dy * sy]);
    b.push(dy);
  }
  const h = solve8(A, b);
  if (!h) return null;
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
}

function applyHomography(H, p) {
  const w = H[6] * p.x + H[7] * p.y + H[8];
  if (Math.abs(w) < 1e-9) return { x: p.x, y: p.y };
  return {
    x: (H[0] * p.x + H[1] * p.y + H[2]) / w,
    y: (H[3] * p.x + H[4] * p.y + H[5]) / w,
  };
}

function applyHomographyQuad(H, q) {
  return [applyHomography(H, q[0]), applyHomography(H, q[1]), applyHomography(H, q[2]), applyHomography(H, q[3])];
}

function homographyToMatrix3d(H) {
  const [a, b, c, d, e, f, g, h] = H;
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
    return 'matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)';
  }
  return `matrix3d(${[a, d, 0, g, b, e, 0, h, 0, 0, 1, 0, c, f, 0, 1]
    .map((v) => (Math.abs(v) < 1e-11 ? '0' : v.toFixed(8)))
    .join(',')})`;
}

function rectToQuadMatrix3d(srcW, srcH, dst) {
  const w = Math.max(1, srcW);
  const h = Math.max(1, srcH);
  if (
    Math.abs(dst[0].y - dst[1].y) < 0.04 &&
    Math.abs(dst[2].y - dst[3].y) < 0.04 &&
    Math.abs(dst[0].x - dst[3].x) < 0.04 &&
    Math.abs(dst[1].x - dst[2].x) < 0.04
  ) {
    const rw = dst[1].x - dst[0].x;
    const rh = dst[3].y - dst[0].y;
    const sx = rw / w;
    const sy = rh / h;
    if (Math.abs(dst[0].x) < 0.04 && Math.abs(dst[0].y) < 0.04 && Math.abs(sx - 1) < 1e-4 && Math.abs(sy - 1) < 1e-4) {
      return 'matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)';
    }
    return `translate3d(${dst[0].x.toFixed(3)}px,${dst[0].y.toFixed(3)}px,0) scale(${sx.toFixed(6)},${sy.toFixed(6)})`;
  }
  const H = solveQuadHomography(rectToQuad({ x: 0, y: 0, w, h }), dst);
  if (!H) {
    const minX = Math.min(dst[0].x, dst[1].x, dst[2].x, dst[3].x);
    const maxX = Math.max(dst[0].x, dst[1].x, dst[2].x, dst[3].x);
    const minY = Math.min(dst[0].y, dst[1].y, dst[2].y, dst[3].y);
    const maxY = Math.max(dst[0].y, dst[1].y, dst[2].y, dst[3].y);
    return `translate3d(${minX.toFixed(2)}px,${minY.toFixed(2)}px,0) scale(${((maxX - minX) / w).toFixed(5)},${((maxY - minY) / h).toFixed(5)})`;
  }
  return homographyToMatrix3d(H);
}

function quadToQuadMatrix3d(src, dst) {
  const H = solveQuadHomography(src, dst);
  if (!H) return { transform: 'none', H: null };
  return { transform: homographyToMatrix3d(H), H };
}

function lerpQuad(a, b, t) {
  return [0, 1, 2, 3].map((i) => ({
    x: a[i].x + (b[i].x - a[i].x) * t,
    y: a[i].y + (b[i].y - a[i].y) * t,
  }));
}

function transformQuadAffine(q, tx, ty, sx, sy, rotateDeg = 0) {
  const rad = (rotateDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return q.map((p) => {
    const rx = p.x * cos - p.y * sin;
    const ry = p.x * sin + p.y * cos;
    return { x: tx + rx * sx, y: ty + ry * sy };
  });
}

function quadToClipPolygonPx(q) {
  return `polygon(${q.map((p) => `${p.x.toFixed(2)}px ${p.y.toFixed(2)}px`).join(', ')})`;
}

function toQuad(pts) {
  return pts.map(([x, y]) => ({ x, y }));
}

function buildPlateMeta(raw) {
  const bq = toQuad(raw.bezelInnerQuad);
  const dq = toQuad(raw.desktopQuad);
  const minX = Math.min(bq[0].x, bq[3].x);
  const maxX = Math.max(bq[1].x, bq[2].x);
  const minY = Math.min(bq[0].y, bq[1].y);
  const maxY = Math.max(bq[2].y, bq[3].y);
  return {
    w: raw.w,
    h: raw.h,
    file: raw.file,
    bezelInnerQuad: bq,
    desktopQuad: dq,
    screenRect: { x: minX, y: minY, w: maxX - minX, h: maxY - minY },
  };
}

function computeClampedCover(imgW, imgH, viewW, viewH, focusX, focusY, zoom) {
  const scale = Math.max(viewW / imgW, viewH / imgH) * zoom;
  const rawTx = viewW / 2 - focusX * scale;
  const rawTy = viewH / 2 - focusY * scale;
  const minTx = viewW - imgW * scale;
  const minTy = viewH - imgH * scale;
  return {
    tx: Math.min(0, Math.max(minTx, rawTx)),
    ty: Math.min(0, Math.max(minTy, rawTy)),
    scale,
  };
}

function computeContain16x9(imgW, imgH, viewW, viewH) {
  const scale = Math.min(viewW / imgW, viewH / imgH);
  return {
    tx: (viewW - imgW * scale) / 2,
    ty: (viewH - imgH * scale) / 2,
    scale,
  };
}

function evaluateTransition(canvasSize, rigCfg, phase, route, elapsedMs, viewW, viewH, opts = {}) {
  const w = Math.max(1, viewW);
  const h = Math.max(1, viewH);
  const livingFit = opts.livingFit ?? true;
  const dofMult = opts.lowPerfMode ? 0 : 1;
  const isLeft = rigCfg.side === 'left';
  const screenOffice = rigCfg.officeScreen;
  const officeScreenLocalQuad = rectToQuad(screenOffice);
  const otsMeta = rigCfg._otsMeta;
  const povMeta = rigCfg._povMeta;
  const contain = computeContain16x9(canvasSize.w, canvasSize.h, w, h);
  const restCover = computeClampedCover(canvasSize.w, canvasSize.h, w, h, rigCfg.restFocusX, 398, 1);
  const officeStart = livingFit ? contain : restCover;

  function computePov(dolly) {
    const initFocusX = povMeta.screenRect.x + povMeta.screenRect.w * rigCfg.povFocusRatio.x;
    const initFocusY = povMeta.screenRect.y + povMeta.screenRect.h * rigCfg.povFocusRatio.y;
    const init = computeClampedCover(povMeta.w, povMeta.h, w, h, initFocusX, initFocusY, rigCfg.povFocusRatio.zoom);
    const r0x = init.tx + povMeta.screenRect.x * init.scale;
    const r0y = init.ty + povMeta.screenRect.y * init.scale;
    const r0w = povMeta.screenRect.w * init.scale;
    const r0h = povMeta.screenRect.h * init.scale;
    const rx = r0x * (1 - dolly);
    const ry = r0y * (1 - dolly);
    const rw = r0w + (w - r0w) * dolly;
    const rh = r0h + (h - r0h) * dolly;
    const sx = rw / povMeta.screenRect.w;
    const sy = rh / povMeta.screenRect.h;
    const tx = rx - povMeta.screenRect.x * sx;
    const ty = ry - povMeta.screenRect.y * sy;
    const bezelQuad = rectToQuad({ x: rx, y: ry, w: rw, h: rh });
    const padX = (1 - dolly) * 1.5 * sx;
    const padY = (1 - dolly) * 1.5 * sy;
    const desktopQuad = rectToQuad({ x: rx - padX, y: ry - padY, w: rw + padX * 2, h: rh + padY * 2 });
    return {
      plateTransform: `translate3d(${tx.toFixed(2)}px,${ty.toFixed(2)}px,0) scale(${sx.toFixed(6)},${sy.toFixed(6)})`,
      desktopTransform: rectToQuadMatrix3d(w, h, dolly >= 0.999 ? rectToQuad({ x: 0, y: 0, w, h }) : desktopQuad),
      bezelQuad,
      mouseViewportPos: { x: tx + rigCfg.mouseImg.x * sx, y: ty + rigCfg.mouseImg.y * sy },
    };
  }

  const povAtZero = computePov(0);
  const otsWideCov = computeClampedCover(otsMeta.w, otsMeta.h, w, h, rigCfg.otsFocusX, 392, 1.03);
  const otsWideBezelQuad = transformQuadAffine(
    otsMeta.bezelInnerQuad,
    otsWideCov.tx,
    otsWideCov.ty,
    otsWideCov.scale,
    otsWideCov.scale,
    0
  );
  const otsWideCenter = {
    x: (otsWideBezelQuad[0].x + otsWideBezelQuad[1].x + otsWideBezelQuad[2].x + otsWideBezelQuad[3].x) / 4,
    y: (otsWideBezelQuad[0].y + otsWideBezelQuad[1].y + otsWideBezelQuad[2].y + otsWideBezelQuad[3].y) / 4,
  };
  const otsWideW = Math.hypot(otsWideBezelQuad[1].x - otsWideBezelQuad[0].x, otsWideBezelQuad[1].y - otsWideBezelQuad[0].y);

  function computeOfficeRig(u, zoomBoost = 1) {
    const e = isLeft ? easeInOutCubic(u) * 0.65 + easeInQuad(u) * 0.35 : easeInOutCubic(u);
    const monCx = screenOffice.x + screenOffice.w / 2;
    const monCy = screenOffice.y + screenOffice.h / 2;
    const coverBase = Math.max(w / canvasSize.w, h / canvasSize.h);
    const targetScale = Math.min(coverBase * 4.15, Math.max(coverBase * 3.15, (otsWideW * 0.92) / screenOffice.w)) * zoomBoost;
    const scale = officeStart.scale + (targetScale - officeStart.scale) * e;
    const startMonVpX = officeStart.tx + monCx * officeStart.scale;
    const startMonVpY = officeStart.ty + monCy * officeStart.scale;
    const arcX = Math.sin(Math.PI * e) * (isLeft ? -22 : 22);
    const targetMonVpX = otsWideCenter.x + (isLeft ? -6 : 6);
    const targetMonVpY = otsWideCenter.y + 4;
    const curMonVpX = startMonVpX + (targetMonVpX - startMonVpX) * e + arcX;
    const curMonVpY = startMonVpY + (targetMonVpY - startMonVpY) * e;
    let tx = curMonVpX - monCx * scale;
    let ty = curMonVpY - monCy * scale;
    const blendClamp = smoothstep(ramp(u, 0.14, 0.42));
    const clampedTx = Math.min(0, Math.max(w - canvasSize.w * scale, tx));
    const clampedTy = Math.min(0, Math.max(h - canvasSize.h * scale, ty));
    tx = tx + (clampedTx - tx) * blendClamp;
    ty = ty + (clampedTy - ty) * blendClamp;
    const bankDeg = Math.sin(Math.PI * e) * (isLeft ? -0.55 : 0.55);
    const officeTransform = `translate3d(${tx.toFixed(2)}px,${ty.toFixed(2)}px,0) scale(${scale.toFixed(6)}) rotate(${bankDeg.toFixed(3)}deg)`;
    const officeScreenViewportQuad = transformQuadAffine(officeScreenLocalQuad, tx, ty, scale, scale, bankDeg);
    const lean = Math.sin(Math.PI * clamp01(u * 0.85));
    const leanScale = 1 + 0.025 * e;
    return {
      officeTransform,
      officeScreenViewportQuad,
      officeHeroLeanTransform: `translate3d(${((isLeft ? -3.5 : 3.5) * e).toFixed(2)}px,${(2.2 * lean).toFixed(2)}px,0) scale(${leanScale.toFixed(5)})`,
      officeBlurPx: Math.min(1.8, 1.6 * easeInQuad(ramp(u, 0.48, 1)) * dofMult),
      officeScreenBlurPx: 0.75 * (1 - 0.65 * e) * dofMult,
      officeScreenBrightness: 0.92 + 0.06 * e,
    };
  }

  function computeOtsRig(u, blurOverride) {
    const pushE = isLeft ? easeInOutCubic(u) : smootherstep(u);
    const orbitE = smootherstep(ramp(u, 0.12, 1));
    const midZoom = 1.03 + 0.38 * pushE;
    const monCx = (otsMeta.bezelInnerQuad[0].x + otsMeta.bezelInnerQuad[1].x + otsMeta.bezelInnerQuad[2].x + otsMeta.bezelInnerQuad[3].x) / 4;
    const monCy = (otsMeta.bezelInnerQuad[0].y + otsMeta.bezelInnerQuad[1].y + otsMeta.bezelInnerQuad[2].y + otsMeta.bezelInnerQuad[3].y) / 4;
    const fx = rigCfg.otsFocusX + (monCx - rigCfg.otsFocusX) * pushE;
    const fy = 392 + (monCy + 14 - 392) * pushE;
    const midCov = computeClampedCover(otsMeta.w, otsMeta.h, w, h, fx, fy, midZoom);
    const targetBezelQuad = lerpQuad(
      transformQuadAffine(otsMeta.bezelInnerQuad, midCov.tx, midCov.ty, midCov.scale, midCov.scale, 0),
      povAtZero.bezelQuad,
      orbitE
    );
    const { transform: otsPlateTransform, H } = quadToQuadMatrix3d(otsMeta.bezelInnerQuad, targetBezelQuad);
    const targetDesktopQuad = H ? applyHomographyQuad(H, otsMeta.desktopQuad) : targetBezelQuad;
    return {
      otsPlateTransform,
      otsDesktopTransform: rectToQuadMatrix3d(w, h, targetDesktopQuad),
      otsDesktopClipPath: quadToClipPolygonPx(targetDesktopQuad),
      otsScreenViewportQuad: targetBezelQuad,
      otsGroupBlurPx: blurOverride !== undefined ? blurOverride : (1 - smoothstep(ramp(u, 0, 0.24))) * 1.15 * dofMult,
      otsScreenSheenOpacity: 0.16 * (1 - 0.55 * orbitE),
    };
  }

  function computeShoulderPass(p, reverse = false) {
    const u = reverse ? 1 - p : p;
    const e = easeInOutCubic(u);
    const peak = Math.sin(Math.PI * clamp01(u));
    const xPct = isLeft
      ? -48 + 30 * Math.sin(Math.PI * Math.pow(clamp01(u), 0.7)) - 44 * easeInQuad(u)
      : 48 - 30 * Math.sin(Math.PI * Math.pow(clamp01(u), 0.7)) + 44 * easeInQuad(u);
    const yPct = 24 + 12 * easeInQuad(e);
    const scale = 2.05 + 0.5 * easeOutCubic(e);
    const rotDeg = (isLeft ? -3 : 3) * peak;
    const opacity = Math.pow(peak, 0.75) * 0.88;
    const blurPx = (5 + 4.5 * peak) * Math.max(0.35, dofMult);
    return {
      visible: opacity > 0.015,
      opacity,
      transform: `translate3d(${xPct.toFixed(2)}%,${yPct.toFixed(2)}%,0) scale(${scale.toFixed(4)}) rotate(${rotDeg.toFixed(2)}deg)`,
      blurPx,
    };
  }

  const effectiveRoute = phase === 'returning' ? 'exit' : route;
  const dur = rigCfg.durations[effectiveRoute] || 900;
  const baseDur = effectiveRoute === 'first' ? 3000 : effectiveRoute === 'exit' ? 980 : 700;
  const t = Math.min(dur, Math.max(0, elapsedMs));
  const progress = clamp01(t / dur);
  const nt = t / (dur / baseDur);

  if (effectiveRoute === 'first') {
    const offRig = computeOfficeRig(ramp(nt, 0, 554), 1);
    const officeOpacity = nt < 556 ? 1 : 0;
    const fg = computeShoulderPass(ramp(nt, 440, 600), false);
    const otsRig = computeOtsRig(ramp(nt, 520, 1455));
    const otsOpacity = nt < 1475 ? smoothstep(ramp(nt, 520, 554)) : 0;
    const povGroupOpacity = smoothstep(ramp(nt, 1455, 1473));
    const dollyRaw = ramp(nt, 1980, 3000);
    const povRig = computePov(isLeft ? smootherstep(dollyRaw) : easeInOutCubic(dollyRaw) * 0.3 + smootherstep(dollyRaw) * 0.7);
    const povPlateOpacity = povGroupOpacity * (1 - smoothstep(ramp(nt, 2910, 2985)));
    const handIn = easeOutQuart(ramp(nt, 1490, 1700));
    const clickDip = Math.sin(Math.PI * ramp(nt, 1730, 1860));
    const handFadeOut = 1 - smoothstep(ramp(nt, 2060, 2320));
    const handOpacity = smoothstep(ramp(nt, 1475, 1590)) * handFadeOut;
    const handTxPct = rigCfg.handBase.tx + (1 - handIn) * 10;
    const handTyPct = rigCfg.handBase.ty + (1 - handIn) * 12 + clickDip * 1.5;
    const handScale = rigCfg.handBase.scale + clickDip * 0.014;
    const handRot = (1 - handIn) * 4 - clickDip * 1.6;
    const clickRingOpacity = Math.sin(Math.PI * ramp(nt, 1730, 1980)) * 0.85;
    const primaryRig = nt < 555 ? 'office' : nt < 1470 ? 'ots' : 'pov';
    return {
      activeShotId: nt < 555 ? 'approach' : nt < 1470 ? 'ots' : nt < 1990 ? 'pov' : 'enter',
      progress,
      officeVisible: officeOpacity > 0.004,
      officeOpacity,
      officeTransform: offRig.officeTransform,
      officeBlurPx: offRig.officeBlurPx,
      officeScreenBrightness: offRig.officeScreenBrightness,
      officeScreenBlurPx: offRig.officeScreenBlurPx,
      officeHeroLeanTransform: offRig.officeHeroLeanTransform,
      otsVisible: otsOpacity > 0.004,
      otsOpacity,
      otsGroupBlurPx: otsRig.otsGroupBlurPx,
      otsPlateTransform: otsRig.otsPlateTransform,
      otsDesktopTransform: otsRig.otsDesktopTransform,
      otsDesktopClipPath: otsRig.otsDesktopClipPath,
      otsScreenSheenOpacity: otsRig.otsScreenSheenOpacity,
      povVisible: povGroupOpacity > 0.004,
      povGroupOpacity,
      povPlateOpacity,
      povPlateTransform: povRig.plateTransform,
      povDesktopTransform: povRig.desktopTransform,
      povDesktopOpacity: 1,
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
    };
  }

  if (effectiveRoute === 'daily' || effectiveRoute === 'drama') {
    const offRig = computeOfficeRig(ramp(nt, 0, 194), 0.98);
    const officeOpacity = nt < 196 ? 1 : 0;
    const fg = computeShoulderPass(ramp(nt, 128, 222), false);
    const otsRig = computeOtsRig(0.25 + 0.75 * ramp(nt, 162, 355), 0);
    const otsOpacity = nt < 375 ? smoothstep(ramp(nt, 162, 194)) : 0;
    const povGroupOpacity = smoothstep(ramp(nt, 355, 373));
    const povRig = computePov(easeOutCubic(ramp(nt, 358, 700)));
    const povPlateOpacity = povGroupOpacity * (1 - smoothstep(ramp(nt, 655, 695)));
    const primaryRig = nt < 175 ? 'office' : nt < 360 ? 'ots' : 'pov';
    return {
      activeShotId: nt < 175 ? 'snap' : nt < 360 ? 'brush' : 'enter',
      progress,
      officeVisible: officeOpacity > 0.004,
      officeOpacity,
      officeTransform: offRig.officeTransform,
      officeBlurPx: offRig.officeBlurPx * 0.7,
      officeScreenBrightness: offRig.officeScreenBrightness,
      officeScreenBlurPx: offRig.officeScreenBlurPx,
      officeHeroLeanTransform: offRig.officeHeroLeanTransform,
      otsVisible: otsOpacity > 0.004,
      otsOpacity,
      otsGroupBlurPx: 0,
      otsPlateTransform: otsRig.otsPlateTransform,
      otsDesktopTransform: otsRig.otsDesktopTransform,
      otsDesktopClipPath: otsRig.otsDesktopClipPath,
      otsScreenSheenOpacity: otsRig.otsScreenSheenOpacity,
      povVisible: povGroupOpacity > 0.004,
      povGroupOpacity,
      povPlateOpacity,
      povPlateTransform: povRig.plateTransform,
      povDesktopTransform: povRig.desktopTransform,
      povDesktopOpacity: 1,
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
    };
  }

  // exit
  const povRig = computePov(1 - easeInOutCubic(ramp(nt, 0, 350)));
  const povGroupOpacity = 1 - smoothstep(ramp(nt, 350, 368));
  const povPlateOpacity = povGroupOpacity * smoothstep(ramp(nt, 0, 28));
  const otsRig = computeOtsRig(1 - ramp(nt, 352, 676), 0);
  const otsOpacity = nt >= 348 ? 1 - smoothstep(ramp(nt, 642, 676)) : 0;
  const fg = computeShoulderPass(ramp(nt, 605, 735), true);
  const offRig = computeOfficeRig(1 - easeOutCubic(ramp(nt, 642, 980)), 1);
  const officeOpacity = nt >= 638 ? 1 : 0;
  const primaryRig = nt < 358 ? 'pov' : nt < 660 ? 'ots' : 'office';
  return {
    activeShotId: nt < 358 ? 'pull' : nt < 660 ? 'otsBack' : 'office',
    progress,
    officeVisible: officeOpacity > 0.004,
    officeOpacity,
    officeTransform: offRig.officeTransform,
    officeBlurPx: offRig.officeBlurPx,
    officeScreenBrightness: offRig.officeScreenBrightness,
    officeScreenBlurPx: offRig.officeScreenBlurPx,
    officeHeroLeanTransform: offRig.officeHeroLeanTransform,
    otsVisible: otsOpacity > 0.004,
    otsOpacity,
    otsGroupBlurPx: 0,
    otsPlateTransform: otsRig.otsPlateTransform,
    otsDesktopTransform: otsRig.otsDesktopTransform,
    otsDesktopClipPath: otsRig.otsDesktopClipPath,
    otsScreenSheenOpacity: otsRig.otsScreenSheenOpacity,
    povVisible: povGroupOpacity > 0.004,
    povGroupOpacity,
    povPlateOpacity,
    povPlateTransform: povRig.plateTransform,
    povDesktopTransform: povRig.desktopTransform,
    povDesktopOpacity: 1,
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
  };
}

function makeLayer(parent, testId, z, size, extra = '') {
  const el = document.createElement('div');
  const dims = size ? `width:${size.w}px;height:${size.h}px;` : 'width:100%;height:100%;';
  el.style.cssText = `position:absolute;top:0;left:0;transform-origin:0 0;pointer-events:none;z-index:${z};${dims}${extra}`;
  if (testId) el.dataset.testid = testId;
  parent.append(el);
  return el;
}

function makeImg(parent, url, box, extra = '') {
  const el = new Image();
  el.alt = '';
  el.draggable = false;
  el.src = url;
  const [x, y, w, h] = box || [0, 0];
  const size = box ? `width:${w}px;height:${h}px;` : 'width:100%;height:100%;object-fit:cover;';
  el.style.cssText = `display:block;position:absolute;left:${x}px;top:${y}px;${size}${extra}`;
  parent.append(el);
  return el;
}

function buildDesktopFallbackPreview(previewMeta = {}) {
  const brand = previewMeta.brandName || '星火数科';
  const sub = previewMeta.storyTitle || previewMeta.title || '';
  const icons = Array.isArray(previewMeta.icons) ? previewMeta.icons.slice(0, 7) : [];
  const wrap = document.createElement('div');
  wrap.style.cssText =
    'position:relative;width:100%;height:100%;overflow:hidden;background:radial-gradient(circle at 72% 28%,#23699b 0%,#144572 48%,#0b2847 100%);font-family:"Microsoft YaHei UI",system-ui,sans-serif;color:#fff;';

  // 右上角星火数科壁纸水印（与正式共享桌面完全一致）
  const wm = document.createElement('div');
  wm.style.cssText = 'position:absolute;top:11%;right:7%;text-align:right;opacity:0.92;';
  wm.innerHTML = `<div style="font-size:clamp(22px,2.4vw,38px);font-weight:800;letter-spacing:.06em;text-shadow:0 4px 18px rgba(0,0,0,.35)"><span style="color:#fbbf24">★</span> ${brand}</div>${
    sub ? `<div style="margin-top:4px;font-size:clamp(13px,1.1vw,18px);color:#dbeafe">${sub}</div>` : ''
  }`;
  wrap.appendChild(wm);

  // 左侧桌面快捷图标列
  const col = document.createElement('div');
  col.style.cssText = 'position:absolute;left:18px;top:16px;display:flex;flex-direction:column;gap:14px;';
  const items = icons.length
    ? icons
    : [{ label: '此电脑' }, { label: '星火邮箱' }, { label: '星火工作群' }, { label: '值班手册' }, { label: '实验台' }];
  for (const ic of items) {
    const tile = document.createElement('div');
    tile.style.cssText = 'width:68px;display:flex;flex-direction:column;align-items:center;gap:4px;text-align:center;';
    tile.innerHTML = `<div style="width:36px;height:36px;border-radius:9px;background:rgba(255,255,255,.22);border:1px solid rgba(255,255,255,.32);box-shadow:0 4px 10px rgba(0,0,0,.22)"></div><span style="font-size:11px;line-height:1.2;text-shadow:0 1px 4px rgba(0,0,0,.75);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:68px">${ic.label || ''}</span>`;
    col.appendChild(tile);
  }
  wrap.appendChild(col);

  // 底部 Win11 磨砂任务栏
  const bar = document.createElement('div');
  bar.style.cssText =
    'position:absolute;left:0;right:0;bottom:0;height:44px;background:rgba(243,248,255,.88);border-top:1px solid rgba(255,255,255,.7);display:flex;align-items:center;justify-content:center;gap:10px;';
  for (let i = 0; i < 6; i++) {
    const pin = document.createElement('div');
    pin.style.cssText = `width:24px;height:24px;border-radius:6px;background:${i === 0 ? '#0ea5e9' : i === 4 ? '#1e293b' : '#64748b'};opacity:.85;`;
    bar.appendChild(pin);
  }
  wrap.appendChild(bar);
  return wrap;
}

function cloneDesktopNode(src, previewMeta) {
  if (!src) {
    return buildDesktopFallbackPreview(previewMeta);
  }
  const clone = src.cloneNode(true);
  clone.querySelectorAll?.('[id]').forEach((el) => el.removeAttribute('id'));
  const srcInputs = src.querySelectorAll?.('textarea, input, select') || [];
  const dstInputs = clone.querySelectorAll?.('textarea, input, select') || [];
  for (let i = 0; i < srcInputs.length && i < dstInputs.length; i++) {
    const a = srcInputs[i];
    const b = dstInputs[i];
    if (a.tagName === 'TEXTAREA' || a.tagName === 'INPUT') {
      b.value = a.value;
      if (a.type === 'checkbox' || a.type === 'radio') b.checked = a.checked;
    } else if (a.tagName === 'SELECT') {
      b.selectedIndex = a.selectedIndex;
    }
  }
  return clone;
}

function setPlane(el, visible, opacity, transform, blur = 0) {
  const st = el.style;
  st.display = visible ? 'block' : 'none';
  if (!visible) return;
  st.opacity = String(opacity);
  if (transform !== undefined) st.transform = transform;
  st.filter = blur > 0.08 ? `blur(${blur.toFixed(2)}px)` : '';
}

/**
 * 创建统一过肩推镜控制器
 * @param {object} opts - { assetBase? }
 */
export function createShoulderCamera(opts = {}) {
  const assetBase = opts.assetBase || new URL('../../assets/', import.meta.url).href;
  const shoulderBase = new URL('shoulder/', assetBase).href;
  const officeSceneBase = new URL('office/scene/', assetBase).href;

  let calibrationPromise = null;
  let calibrationData = null;
  const preloadedRigs = new Map();
  let active = null;
  let destroyed = false;

  async function loadCalibration() {
    if (calibrationData) return calibrationData;
    if (!calibrationPromise) {
      calibrationPromise = fetch(new URL('calibration.json', shoulderBase).href)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!data || !data.rigs) return null;
          for (const rig of Object.values(data.rigs)) {
            rig._otsMeta = buildPlateMeta(rig.otsPlate);
            rig._povMeta = buildPlateMeta(rig.povPlate);
          }
          calibrationData = data;
          return data;
        })
        .catch(() => null);
    }
    return calibrationPromise;
  }

  function resolveRig(data, heroOrSeat) {
    if (!data?.rigs) return null;
    const key = String(heroOrSeat || '').trim();
    if (data.rigs[key]) return data.rigs[key];
    const low = key.toLowerCase();
    for (const rig of Object.values(data.rigs)) {
      if (rig.seat.toLowerCase() === low || rig.rigPrefix.toLowerCase() === low) return rig;
      if (Array.isArray(rig.aliases) && rig.aliases.some((a) => String(a).toLowerCase() === low)) return rig;
    }
    return null;
  }

  async function preload(heroOrSeat) {
    if (destroyed) return false;
    const data = await loadCalibration();
    const rig = resolveRig(data, heroOrSeat);
    if (!rig) return false;
    const cacheKey = rig.seat;
    if (!preloadedRigs.has(cacheKey)) {
      const urls = [
        new URL(rig.otsPlate.file, shoulderBase).href,
        new URL(rig.povPlate.file, shoulderBase).href,
        new URL(rig.povHandFile, shoulderBase).href,
        new URL(rig.shoulderFgFile, shoulderBase).href,
        new URL('office.jpg', officeSceneBase).href,
        new URL(rig.seatFallbackFile, shoulderBase).href,
      ];
      const p = Promise.all(
        urls.map(
          (u) =>
            new Promise((resolve, reject) => {
              const img = new Image();
              img.onload = () => resolve(img);
              img.onerror = () => reject(new Error('asset-fail:' + u));
              img.src = u;
            })
        )
      ).then(
        () => true,
        () => false
      );
      preloadedRigs.set(cacheKey, p);
    }
    return preloadedRigs.get(cacheKey);
  }

  function finish(notify) {
    const s = active;
    if (!s) return;
    active = null;
    if (s.rafId) cancelAnimationFrame(s.rafId);
    if (s.timer) clearTimeout(s.timer);
    s.stage?.remove();
    if (notify && !s.doneFired) {
      s.doneFired = true;
      s.onDone?.();
    }
  }

  function mountStage(s) {
    const { rig, canvasSize, route, container, desktop, livingCanvas, previewMeta } = s;
    const hasLiving = Boolean(livingCanvas && livingCanvas.width > 0 && livingCanvas.height > 0);
    const myScreen = rig.officeScreen;

    const shell = (s.stage = makeLayer(
      container,
      'ag14-shoulder-stage',
      0,
      null,
      'overflow:hidden;isolation:isolate;background:#e6eae7;'
    ));
    shell.dataset.seat = rig.seat;
    shell.dataset.route = route;

    const stage = makeLayer(shell, 'camera', 0, null, 'overflow:hidden;background:#e6eae7;');
    stage.setAttribute('aria-hidden', 'true');

    // 1. Office Rig
    const rigOffice = makeLayer(stage, 'rig-office', 10, canvasSize, 'will-change:transform,opacity;');
    makeImg(rigOffice, new URL('office.jpg', officeSceneBase).href);
    if (hasLiving) {
      const snap = document.createElement('canvas');
      snap.width = livingCanvas.width;
      snap.height = livingCanvas.height;
      const ctx = snap.getContext('2d');
      if (ctx) {
        ctx.drawImage(livingCanvas, 0, 0);
        snap.style.cssText = 'display:block;position:absolute;left:0;top:0;width:100%;height:100%;z-index:2;';
        snap.dataset.testid = 'office-handoff-canvas';
        rigOffice.append(snap);
      }
    }

    const padOff = 0.9;
    const officeFrameW = myScreen.w + padOff * 2;
    const officeFrameH = myScreen.h + padOff * 2;
    const officeScreenFrame = makeLayer(
      rigOffice,
      'office-screen-frame',
      3,
      { w: officeFrameW, h: officeFrameH },
      `left:${myScreen.x - padOff}px;top:${myScreen.y - padOff}px;overflow:hidden;background:#091426;border-radius:1.5px;`
    );
    const officeDesktopWrap = makeLayer(officeScreenFrame, 'office-desktop-mirror', 1, null, 'backface-visibility:hidden;');
    officeDesktopWrap.append(cloneDesktopNode(desktop, previewMeta));
    makeLayer(
      officeScreenFrame,
      'office-screen-sheen',
      2,
      null,
      'background:linear-gradient(128deg,rgba(255,255,255,0.14) 0%,rgba(255,255,255,0.02) 42%,rgba(8,18,36,0.14) 100%);box-shadow:inset 0 0 4px rgba(0,0,0,0.45);'
    );

    const [hx, hy, hw, hh] = rig.seatBox;
    const officeHeroWrap = makeLayer(
      rigOffice,
      'layer-office-hero',
      4,
      { w: hw, h: hh },
      `left:${hx}px;top:${hy}px;transform-origin:50% 65%;` + (hasLiving ? 'clip-path:inset(0 0 54% 0);' : '')
    );
    makeImg(officeHeroWrap, new URL(rig.seatFallbackFile, shoulderBase).href);

    // 2. OTS Rig
    const rigOtsGroup = makeLayer(stage, 'rig-ots-group', 20, null, 'isolation:isolate;overflow:hidden;will-change:opacity,filter;');
    const otsBackdrop = makeLayer(rigOtsGroup, 'ots-lcd-backing', 1, null, 'background:#0c1422;');
    const otsDesktopClip = makeLayer(rigOtsGroup, 'ots-desktop-clip', 2, null, 'overflow:hidden;');
    const otsDesktopPortal = makeLayer(
      otsDesktopClip,
      'ots-desktop-portal',
      1,
      null,
      'backface-visibility:hidden;filter:brightness(0.96) contrast(0.98);'
    );
    otsDesktopPortal.append(cloneDesktopNode(desktop, previewMeta));
    const otsSheen = makeLayer(
      otsDesktopClip,
      'ots-screen-sheen',
      2,
      null,
      'background:linear-gradient(124deg,rgba(255,255,255,0.16) 0%,rgba(255,255,255,0.01) 46%,rgba(10,20,40,0.14) 100%);'
    );
    const otsPlateEl = makeLayer(rigOtsGroup, 'layer-ots-plate', 3, rig._otsMeta, 'will-change:transform;');
    makeImg(otsPlateEl, new URL(rig.otsPlate.file, shoulderBase).href);

    // 3. POV Rig
    const rigPovGroup = makeLayer(stage, 'rig-pov-group', 30, null, 'isolation:isolate;overflow:hidden;will-change:opacity;');
    const povDesktopPortal = makeLayer(
      rigPovGroup,
      'layer-live-desktop',
      1,
      null,
      'overflow:hidden;backface-visibility:hidden;will-change:transform;'
    );
    povDesktopPortal.append(cloneDesktopNode(desktop, previewMeta));
    const povPlateEl = makeLayer(rigPovGroup, 'layer-pov-plate', 2, rig._povMeta, 'will-change:transform,opacity;');
    makeImg(povPlateEl, new URL(rig.povPlate.file, shoulderBase).href);
    const povHandEl = makeLayer(povPlateEl, 'layer-pov-hand', 1, null, 'transform-origin:100% 100%;');
    makeImg(povHandEl, new URL(rig.povHandFile, shoulderBase).href);
    const clickRing = makeLayer(
      rigPovGroup,
      'click-ring',
      3,
      { w: 56, h: 56 },
      'border-radius:50%;border:2.5px solid #fff8d2ea;box-shadow:0 0 14px #fbbf248c;'
    );

    // 4. Foreground Shoulder Pass + Vignette
    const shoulderFg = makeLayer(
      stage,
      'layer-shoulder-fg',
      40,
      null,
      `transform-origin:${rig.shoulderOrigin};will-change:transform,opacity;`
    );
    makeImg(shoulderFg, new URL(rig.shoulderFgFile, shoulderBase).href);
    const vignette = makeLayer(
      stage,
      'vignette',
      60,
      null,
      'background:radial-gradient(ellipse at center,transparent 52%,rgba(8,17,32,.68) 100%);'
    );

    const phase = route === 'exit' ? 'returning' : 'entering';
    let lastW = 0;
    let lastH = 0;

    return () => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      if (w !== lastW || h !== lastH) {
        lastW = w;
        lastH = h;
        officeDesktopWrap.style.width = `${w}px`;
        officeDesktopWrap.style.height = `${h}px`;
        officeDesktopWrap.style.transform = `scale(${(officeFrameW / w).toFixed(6)},${(officeFrameH / h).toFixed(6)})`;
        otsDesktopPortal.style.width = `${w}px`;
        otsDesktopPortal.style.height = `${h}px`;
        povDesktopPortal.style.width = `${w}px`;
        povDesktopPortal.style.height = `${h}px`;
      }
      const f = evaluateTransition(canvasSize, rig, phase, route, s.ms, w, h, { livingFit: hasLiving });
      s.lastFrame = f;
      shell.dataset.shot = f.activeShotId;
      shell.dataset.rig = f.primaryRig;

      setPlane(rigOffice, f.officeVisible, f.officeOpacity, f.officeTransform, f.officeBlurPx);
      if (f.officeVisible) {
        officeHeroWrap.style.transform = f.officeHeroLeanTransform;
        officeDesktopWrap.style.filter =
          f.officeScreenBlurPx > 0.08
            ? `blur(${f.officeScreenBlurPx.toFixed(2)}px) brightness(${f.officeScreenBrightness.toFixed(3)}) contrast(0.95)`
            : `brightness(${f.officeScreenBrightness.toFixed(3)}) contrast(0.96)`;
      }

      setPlane(rigOtsGroup, f.otsVisible, f.otsOpacity, undefined, f.otsGroupBlurPx);
      if (f.otsVisible) {
        otsBackdrop.style.clipPath = f.otsDesktopClipPath;
        otsDesktopClip.style.clipPath = f.otsDesktopClipPath;
        otsDesktopPortal.style.transform = f.otsDesktopTransform;
        otsSheen.style.opacity = String(f.otsScreenSheenOpacity);
        otsPlateEl.style.transform = f.otsPlateTransform;
      }

      setPlane(rigPovGroup, f.povVisible, f.povGroupOpacity);
      if (f.povVisible) {
        povDesktopPortal.style.opacity = String(f.povDesktopOpacity);
        povDesktopPortal.style.transform = f.povDesktopTransform;
        setPlane(povPlateEl, f.povPlateOpacity > 0.004, f.povPlateOpacity, f.povPlateTransform);
        setPlane(povHandEl, f.povHandVisible, f.povHandOpacity, f.povHandTransform);
        const click = f.povClickRingOpacity;
        setPlane(clickRing, click > 0.01, click, `translate(-50%,-50%) scale(${(0.65 + (1 - click) * 0.75).toFixed(4)})`);
        clickRing.style.left = `${f.povClickRingPos.x.toFixed(1)}px`;
        clickRing.style.top = `${f.povClickRingPos.y.toFixed(1)}px`;
      }
      if (!f.povVisible) {
        povDesktopPortal.style.transform = f.primaryRig === 'ots' ? f.otsDesktopTransform : f.officeTransform;
      }

      setPlane(shoulderFg, f.shoulderFgVisible, f.shoulderFgOpacity, f.shoulderFgTransform, f.shoulderFgBlurPx);
      vignette.style.opacity = String(f.vignetteOpacity);
    };
  }

  function runActive(s) {
    if (s !== active || s.paused || !s.ready || destroyed) return;
    if (s.timer) {
      clearTimeout(s.timer);
      s.timer = null;
    }
    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!s.ok || !s.rig || reduced) {
      finish(true);
      return;
    }
    if (!s.stage) {
      s.draw = mountStage(s);
      s.draw();
    }
    const dur = s.rig.durations[s.route] || 900;
    const origin = performance.now() - s.ms;
    const tick = (now) => {
      if (s !== active || s.paused || destroyed) return;
      s.ms = Math.max(s.ms, now - origin);
      if (s.ms >= dur) {
        finish(true);
        return;
      }
      s.draw();
      s.rafId = requestAnimationFrame(tick);
    };
    s.rafId = requestAnimationFrame(tick);
  }

  function play(container, { heroOrSeat, route = 'first', desktop = null, previewMeta = null, livingCanvas = null, paused = false, onDone }) {
    if (destroyed) {
      onDone?.();
      return;
    }
    finish(false);
    const normalizedRoute = route === 'quick' ? 'daily' : route;
    const s = (active = {
      heroOrSeat,
      route: normalizedRoute,
      container,
      desktop,
      previewMeta,
      livingCanvas,
      paused: Boolean(paused),
      onDone,
      ms: 0,
      ready: false,
      ok: false,
      rig: null,
      canvasSize: { w: 1344, h: 756 },
      doneFired: false,
      lastFrame: null,
      rafId: 0,
      timer: null,
      stage: null,
      draw: null,
    });

    const begin = (ok, data, rig) => {
      if (s !== active || s.ready || destroyed) return;
      s.ready = true;
      s.ok = Boolean(ok && rig);
      s.rig = rig;
      if (data?.officeCanvas) s.canvasSize = data.officeCanvas;
      runActive(s);
    };

    s.timer = setTimeout(() => begin(false, null, null), 2600);
    loadCalibration().then(async (data) => {
      const rig = resolveRig(data, heroOrSeat);
      if (!rig) {
        begin(false, data, null);
        return;
      }
      const ok = await preload(rig.seat);
      begin(ok, data, rig);
    });
  }

  function setPaused(flag) {
    const s = active;
    if (!s) return;
    const next = Boolean(flag);
    if (s.paused === next) return;
    s.paused = next;
    if (next) {
      if (s.rafId) {
        cancelAnimationFrame(s.rafId);
        s.rafId = 0;
      }
    } else {
      runActive(s);
    }
  }

  function seek(ms) {
    const s = active;
    if (!s || !s.draw || !s.rig) return null;
    if (s.rafId) {
      cancelAnimationFrame(s.rafId);
      s.rafId = 0;
    }
    s.paused = true;
    const dur = s.rig.durations[s.route] || 900;
    s.ms = Math.max(0, Math.min(dur, ms));
    s.draw();
    return s.lastFrame;
  }

  function getTelemetry() {
    const s = active;
    if (!s) return null;
    return {
      seat: s.rig?.seat || null,
      route: s.route,
      ms: s.ms,
      duration: s.rig?.durations?.[s.route] || 0,
      frame: s.lastFrame,
    };
  }

  function destroy() {
    destroyed = true;
    finish(false);
    preloadedRigs.clear();
  }

  return {
    preload,
    play,
    setPaused,
    skip: () => finish(true),
    cancel: () => finish(false),
    seek,
    getTelemetry,
    isActive: () => Boolean(active),
    destroy,
  };
}
