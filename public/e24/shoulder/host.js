(function() {
	var calibration_r2_default = {
		officeCanvas: {
			"w": 1344,
			"h": 756
		},
		officeScreens: {
			"chen": {
				"x": 468.65,
				"y": 399.7,
				"w": 112,
				"h": 71.4
			},
			"tang": {
				"x": 738.5,
				"y": 400.05,
				"w": 113.4,
				"h": 70.7
			}
		},
		plates: {
			"chenOtsPlate": {
				"w": 1344,
				"h": 756,
				"bezelInnerQuad": [
					[598.03, 189.66],
					[1073.81, 204.83],
					[1058.94, 519.33],
					[581.48, 480.41]
				],
				"desktopQuad": [
					[596.33, 187.8],
					[1075.69, 203.09],
					[1060.65, 521.27],
					[579.58, 482.06]
				],
				"mintResiduePixels": 0,
				"file": "chen-ots-plate.png"
			},
			"tangOtsPlate": {
				"w": 1344,
				"h": 756,
				"bezelInnerQuad": [
					[207.78, 204.7],
					[635.93, 214.78],
					[650.02, 483.73],
					[223.81, 532.22]
				],
				"desktopQuad": [
					[205.89, 202.85],
					[637.64, 213.02],
					[651.91, 485.33],
					[222.11, 534.23]
				],
				"mintResiduePixels": 0,
				"file": "tang-ots-plate.png"
			},
			"chenPovPlate": {
				"w": 1672,
				"h": 941,
				"bezelInnerQuad": [
					[324.2, 92.2],
					[1345.8, 92.2],
					[1345.8, 623.8],
					[324.2, 623.8]
				],
				"desktopQuad": [
					[322.4, 90.4],
					[1347.6, 90.4],
					[1347.6, 625.6],
					[322.4, 625.6]
				],
				"mintResiduePixels": 0,
				"file": "chen-pov-plate.png"
			},
			"tangPovPlate": {
				"w": 1344,
				"h": 756,
				"bezelInnerQuad": [
					[268.2, 158.2],
					[887.8, 158.2],
					[887.8, 526.8],
					[268.2, 526.8]
				],
				"desktopQuad": [
					[266.4, 156.4],
					[889.6, 156.4],
					[889.6, 528.6],
					[266.4, 528.6]
				],
				"mintResiduePixels": 0,
				"file": "tang-pov-plate.png"
			}
		}
	};
	//#endregion
	//#region work/antigravity/ag08-r2/src/core/geometry.ts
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
	/**
	* Solves exact 3x3 planar homography H mapping `src` quad -> `dst` quad
	* such that [x', y', w']^T = H * [x, y, 1]^T and (x'/w', y'/w') = dst[i].
	*/
	function solveQuadHomography(src, dst) {
		const A = [];
		const b = [];
		for (let i = 0; i < 4; i++) {
			const sx = src[i].x;
			const sy = src[i].y;
			const dx = dst[i].x;
			const dy = dst[i].y;
			A.push([
				sx,
				sy,
				1,
				0,
				0,
				0,
				-dx * sx,
				-dx * sy
			]);
			b.push(dx);
			A.push([
				0,
				0,
				0,
				sx,
				sy,
				1,
				-dy * sx,
				-dy * sy
			]);
			b.push(dy);
		}
		const h = solve8(A, b);
		if (!h) return null;
		return [
			h[0],
			h[1],
			h[2],
			h[3],
			h[4],
			h[5],
			h[6],
			h[7],
			1
		];
	}
	/** Projects a 2D point through a 3x3 planar homography H. */
	function applyHomography(H, p) {
		const w = H[6] * p.x + H[7] * p.y + H[8];
		if (Math.abs(w) < 1e-9) return {
			x: p.x,
			y: p.y
		};
		return {
			x: (H[0] * p.x + H[1] * p.y + H[2]) / w,
			y: (H[3] * p.x + H[4] * p.y + H[5]) / w
		};
	}
	function applyHomographyQuad(H, q) {
		return [
			applyHomography(H, q[0]),
			applyHomography(H, q[1]),
			applyHomography(H, q[2]),
			applyHomography(H, q[3])
		];
	}
	/** Converts a 3x3 planar homography H to a CSS `matrix3d(...)` string (requires `transform-origin: 0 0`). */
	function homographyToMatrix3d(H) {
		const [a, b, c, d, e, f, g, h] = H;
		if (Math.abs(a - 1) < 1e-5 && Math.abs(e - 1) < 1e-5 && Math.abs(b) < 1e-5 && Math.abs(d) < 1e-5 && Math.abs(c) < .05 && Math.abs(f) < .05 && Math.abs(g) < 1e-7 && Math.abs(h) < 1e-7) return "matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)";
		return `matrix3d(${[
			a,
			d,
			0,
			g,
			b,
			e,
			0,
			h,
			0,
			0,
			1,
			0,
			c,
			f,
			0,
			1
		].map((v) => Math.abs(v) < 1e-11 ? "0" : v.toFixed(8)).join(",")})`;
	}
	/** Maps rectangle (0,0)-(srcW,srcH) onto arbitrary target quad `dst`. */
	function rectToQuadMatrix3d(srcW, srcH, dst) {
		const w = Math.max(1, srcW);
		const h = Math.max(1, srcH);
		if (Math.abs(dst[0].y - dst[1].y) < .04 && Math.abs(dst[2].y - dst[3].y) < .04 && Math.abs(dst[0].x - dst[3].x) < .04 && Math.abs(dst[1].x - dst[2].x) < .04) {
			const rw = dst[1].x - dst[0].x;
			const rh = dst[3].y - dst[0].y;
			const sx = rw / w;
			const sy = rh / h;
			if (Math.abs(dst[0].x) < .04 && Math.abs(dst[0].y) < .04 && Math.abs(sx - 1) < 1e-4 && Math.abs(sy - 1) < 1e-4) return "matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)";
			return `translate3d(${dst[0].x.toFixed(3)}px,${dst[0].y.toFixed(3)}px,0) scale(${sx.toFixed(6)},${sy.toFixed(6)})`;
		}
		const H = solveQuadHomography(rectToQuad({
			x: 0,
			y: 0,
			w,
			h
		}), dst);
		if (!H) {
			const minX = Math.min(dst[0].x, dst[1].x, dst[2].x, dst[3].x);
			const maxX = Math.max(dst[0].x, dst[1].x, dst[2].x, dst[3].x);
			const minY = Math.min(dst[0].y, dst[1].y, dst[2].y, dst[3].y);
			const maxY = Math.max(dst[0].y, dst[1].y, dst[2].y, dst[3].y);
			return `translate3d(${minX.toFixed(2)}px,${minY.toFixed(2)}px,0) scale(${((maxX - minX) / w).toFixed(5)},${((maxY - minY) / h).toFixed(5)})`;
		}
		return homographyToMatrix3d(H);
	}
	/** Maps arbitrary 4 source points `src` (in an element's local pixel space) onto arbitrary 4 viewport points `dst`. */
	function quadToQuadMatrix3d(src, dst) {
		const H = solveQuadHomography(src, dst);
		if (!H) return {
			transform: "none",
			H: null
		};
		return {
			transform: homographyToMatrix3d(H),
			H
		};
	}
	function rectToQuad(r) {
		return [
			{
				x: r.x,
				y: r.y
			},
			{
				x: r.x + r.w,
				y: r.y
			},
			{
				x: r.x + r.w,
				y: r.y + r.h
			},
			{
				x: r.x,
				y: r.y + r.h
			}
		];
	}
	function lerpPoint(a, b, t) {
		return {
			x: a.x + (b.x - a.x) * t,
			y: a.y + (b.y - a.y) * t
		};
	}
	function lerpQuad(a, b, t) {
		return [
			lerpPoint(a[0], b[0], t),
			lerpPoint(a[1], b[1], t),
			lerpPoint(a[2], b[2], t),
			lerpPoint(a[3], b[3], t)
		];
	}
	function transformQuadAffine(q, tx, ty, sx, sy, rotateDeg = 0) {
		const rad = rotateDeg * Math.PI / 180;
		const cos = Math.cos(rad);
		const sin = Math.sin(rad);
		return q.map((p) => {
			const rx = p.x * cos - p.y * sin;
			const ry = p.x * sin + p.y * cos;
			return {
				x: tx + rx * sx,
				y: ty + ry * sy
			};
		});
	}
	/** Builds a CSS `polygon(...)` string in px for exact inner-bezel clipping. */
	function quadToClipPolygonPx(q) {
		return `polygon(${q.map((p) => `${p.x.toFixed(2)}px ${p.y.toFixed(2)}px`).join(", ")})`;
	}
	//#endregion
	//#region work/antigravity/ag08-r2/src/core/timeline-r2.ts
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
	var OFFICE_CANVAS = {
		w: calibration_r2_default.officeCanvas.w,
		h: calibration_r2_default.officeCanvas.h
	};
	/** Independently measured true bright screen rects of public/e24/assets/office.jpg (1344x756 space) */
	var OFFICE_SCREENS = {
		chen: calibration_r2_default.officeScreens.chen,
		tang: calibration_r2_default.officeScreens.tang
	};
	var ROUTE_DURATIONS = {
		chen: {
			first: 3e3,
			daily: 700,
			drama: 1650,
			exit: 980
		},
		tang: {
			first: 3120,
			daily: 720,
			drama: 1700,
			exit: 1020
		}
	};
	function toQuad(pts) {
		return [
			{
				x: pts[0][0],
				y: pts[0][1]
			},
			{
				x: pts[1][0],
				y: pts[1][1]
			},
			{
				x: pts[2][0],
				y: pts[2][1]
			},
			{
				x: pts[3][0],
				y: pts[3][1]
			}
		];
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
			bezelInnerQuad: bq,
			desktopQuad: dq,
			screenRect: {
				x: minX,
				y: minY,
				w: maxX - minX,
				h: maxY - minY
			}
		};
	}
	var PLATES_R2 = {
		chen: {
			ots: buildPlateMeta(calibration_r2_default.plates.chenOtsPlate),
			pov: buildPlateMeta(calibration_r2_default.plates.chenPovPlate)
		},
		tang: {
			ots: buildPlateMeta(calibration_r2_default.plates.tangOtsPlate),
			pov: buildPlateMeta(calibration_r2_default.plates.tangPovPlate)
		}
	};
	function clamp01(x) {
		return x < 0 ? 0 : x > 1 ? 1 : x;
	}
	function ramp(t, a, b) {
		return clamp01((t - a) / Math.max(1e-6, b - a));
	}
	function smoothstep(x) {
		const t = clamp01(x);
		return t * t * (3 - 2 * t);
	}
	function smootherstep(x) {
		const t = clamp01(x);
		return t * t * t * (t * (t * 6 - 15) + 10);
	}
	function easeInOutCubic(x) {
		const t = clamp01(x);
		return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
	}
	function easeOutCubic(x) {
		return 1 - Math.pow(1 - clamp01(x), 3);
	}
	function easeOutQuart(x) {
		return 1 - Math.pow(1 - clamp01(x), 4);
	}
	function easeInQuad(x) {
		const t = clamp01(x);
		return t * t;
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
			scale
		};
	}
	function computeContain16x9(imgW, imgH, viewW, viewH) {
		const scale = Math.min(viewW / imgW, viewH / imgH);
		return {
			tx: (viewW - imgW * scale) / 2,
			ty: (viewH - imgH * scale) / 2,
			scale
		};
	}
	/**
	* Pure deterministic AG08-R2 frame evaluator.
	* @param livingFit true when starting/ending on AG07's centered 16:9 contain `#living` canvas.
	*/
	function evaluateTransitionR2(hero, phase, route, elapsedMs, viewW, viewH, opts = {}) {
		const w = Math.max(1, viewW);
		const h = Math.max(1, viewH);
		const livingFit = opts.livingFit ?? true;
		const dofMult = opts.lowPerfMode ? 0 : 1;
		const isChen = hero === "chen";
		const screenOffice = OFFICE_SCREENS[hero];
		const officeScreenLocalQuad = rectToQuad(screenOffice);
		const otsMeta = PLATES_R2[hero].ots;
		const povMeta = PLATES_R2[hero].pov;
		const contain = computeContain16x9(OFFICE_CANVAS.w, OFFICE_CANVAS.h, w, h);
		const restCover = computeClampedCover(OFFICE_CANVAS.w, OFFICE_CANVAS.h, w, h, isChen ? 625 : 719, 398, 1);
		const officeStart = livingFit ? contain : restCover;
		function computePov(dolly) {
			const initFocusX = povMeta.screenRect.x + povMeta.screenRect.w * (isChen ? .5 : .66);
			const initFocusY = povMeta.screenRect.y + povMeta.screenRect.h * (isChen ? .58 : .66);
			const init = computeClampedCover(povMeta.w, povMeta.h, w, h, initFocusX, initFocusY, isChen ? 1.04 : 1.22);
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
			const bezelQuad = rectToQuad({
				x: rx,
				y: ry,
				w: rw,
				h: rh
			});
			const padX = (1 - dolly) * 1.5 * sx;
			const padY = (1 - dolly) * 1.5 * sy;
			const desktopQuad = rectToQuad({
				x: rx - padX,
				y: ry - padY,
				w: rw + padX * 2,
				h: rh + padY * 2
			});
			const mouseImgX = isChen ? 1326 : 1018;
			const mouseImgY = isChen ? 856 : 716;
			return {
				plateTransform: `translate3d(${tx.toFixed(2)}px,${ty.toFixed(2)}px,0) scale(${sx.toFixed(6)},${sy.toFixed(6)})`,
				desktopTransform: rectToQuadMatrix3d(w, h, dolly >= .999 ? rectToQuad({
					x: 0,
					y: 0,
					w,
					h
				}) : desktopQuad),
				bezelQuad,
				mouseViewportPos: {
					x: tx + mouseImgX * sx,
					y: ty + mouseImgY * sy
				}
			};
		}
		const povAtZero = computePov(0);
		const otsWideCov = computeClampedCover(otsMeta.w, otsMeta.h, w, h, isChen ? 662 : 682, 392, 1.03);
		const otsWideBezelQuad = transformQuadAffine(otsMeta.bezelInnerQuad, otsWideCov.tx, otsWideCov.ty, otsWideCov.scale, otsWideCov.scale, 0);
		const otsWideCenter = {
			x: (otsWideBezelQuad[0].x + otsWideBezelQuad[1].x + otsWideBezelQuad[2].x + otsWideBezelQuad[3].x) / 4,
			y: (otsWideBezelQuad[0].y + otsWideBezelQuad[1].y + otsWideBezelQuad[2].y + otsWideBezelQuad[3].y) / 4
		};
		const otsWideW = Math.hypot(otsWideBezelQuad[1].x - otsWideBezelQuad[0].x, otsWideBezelQuad[1].y - otsWideBezelQuad[0].y);
		function computeOfficeRig(u, zoomBoost = 1) {
			const e = isChen ? easeInOutCubic(u) * .65 + easeInQuad(u) * .35 : easeInOutCubic(u);
			const monCx = screenOffice.x + screenOffice.w / 2;
			const monCy = screenOffice.y + screenOffice.h / 2;
			const coverBase = Math.max(w / OFFICE_CANVAS.w, h / OFFICE_CANVAS.h);
			const targetScale = Math.min(coverBase * 4.15, Math.max(coverBase * 3.15, otsWideW * .92 / screenOffice.w)) * zoomBoost;
			const scale = officeStart.scale + (targetScale - officeStart.scale) * e;
			const startMonVpX = officeStart.tx + monCx * officeStart.scale;
			const startMonVpY = officeStart.ty + monCy * officeStart.scale;
			const arcX = Math.sin(Math.PI * e) * (isChen ? -22 : 22);
			const targetMonVpX = otsWideCenter.x + (isChen ? -6 : 6);
			const targetMonVpY = otsWideCenter.y + 4;
			const curMonVpX = startMonVpX + (targetMonVpX - startMonVpX) * e + arcX;
			const curMonVpY = startMonVpY + (targetMonVpY - startMonVpY) * e;
			let tx = curMonVpX - monCx * scale;
			let ty = curMonVpY - monCy * scale;
			const blendClamp = smoothstep(ramp(u, .14, .42));
			const clampedTx = Math.min(0, Math.max(w - OFFICE_CANVAS.w * scale, tx));
			const clampedTy = Math.min(0, Math.max(h - OFFICE_CANVAS.h * scale, ty));
			tx = tx + (clampedTx - tx) * blendClamp;
			ty = ty + (clampedTy - ty) * blendClamp;
			const bankDeg = Math.sin(Math.PI * e) * (isChen ? -.55 : .55);
			const officeTransform = `translate3d(${tx.toFixed(2)}px,${ty.toFixed(2)}px,0) scale(${scale.toFixed(6)}) rotate(${bankDeg.toFixed(3)}deg)`;
			const officeScreenViewportQuad = transformQuadAffine(officeScreenLocalQuad, tx, ty, scale, scale, bankDeg);
			const lean = Math.sin(Math.PI * clamp01(u * .85));
			const leanScale = 1 + .025 * e;
			return {
				officeTransform,
				officeScreenViewportQuad,
				officeHeroLeanTransform: `translate3d(${((isChen ? -3.5 : 3.5) * e).toFixed(2)}px,${(2.2 * lean).toFixed(2)}px,0) scale(${leanScale.toFixed(5)})`,
				officeBlurPx: Math.min(1.8, 1.6 * easeInQuad(ramp(u, .48, 1)) * dofMult),
				officeScreenBlurPx: .75 * (1 - .65 * e) * dofMult,
				officeScreenBrightness: .92 + .06 * e
			};
		}
		function computeOtsRig(u, blurOverride) {
			const pushE = isChen ? easeInOutCubic(u) : smootherstep(u);
			const orbitE = smootherstep(ramp(u, .12, 1));
			const midZoom = 1.03 + .38 * pushE;
			const monCx = (otsMeta.bezelInnerQuad[0].x + otsMeta.bezelInnerQuad[1].x + otsMeta.bezelInnerQuad[2].x + otsMeta.bezelInnerQuad[3].x) / 4;
			const monCy = (otsMeta.bezelInnerQuad[0].y + otsMeta.bezelInnerQuad[1].y + otsMeta.bezelInnerQuad[2].y + otsMeta.bezelInnerQuad[3].y) / 4;
			const fx = (isChen ? 662 : 682) + (monCx - (isChen ? 662 : 682)) * pushE;
			const fy = 392 + (monCy + 14 - 392) * pushE;
			const midCov = computeClampedCover(otsMeta.w, otsMeta.h, w, h, fx, fy, midZoom);
			const targetBezelQuad = lerpQuad(transformQuadAffine(otsMeta.bezelInnerQuad, midCov.tx, midCov.ty, midCov.scale, midCov.scale, 0), povAtZero.bezelQuad, orbitE);
			const { transform: otsPlateTransform, H } = quadToQuadMatrix3d(otsMeta.bezelInnerQuad, targetBezelQuad);
			const targetDesktopQuad = H ? applyHomographyQuad(H, otsMeta.desktopQuad) : targetBezelQuad;
			return {
				otsPlateTransform,
				otsDesktopTransform: rectToQuadMatrix3d(w, h, targetDesktopQuad),
				otsDesktopClipPath: quadToClipPolygonPx(targetDesktopQuad),
				otsScreenViewportQuad: targetBezelQuad,
				otsPlateH: H,
				otsGroupBlurPx: blurOverride !== void 0 ? blurOverride : (1 - smoothstep(ramp(u, 0, .24))) * 1.15 * dofMult,
				otsScreenSheenOpacity: .16 * (1 - .55 * orbitE)
			};
		}
		function computeShoulderPass(p, reverse = false) {
			const u = reverse ? 1 - p : p;
			const e = easeInOutCubic(u);
			const peak = Math.sin(Math.PI * clamp01(u));
			const xPct = isChen ? -48 + 30 * Math.sin(Math.PI * Math.pow(clamp01(u), .7)) - 44 * easeInQuad(u) : 48 - 30 * Math.sin(Math.PI * Math.pow(clamp01(u), .7)) + 44 * easeInQuad(u);
			const yPct = 24 + 12 * easeInQuad(e);
			const scale = 2.05 + .5 * easeOutCubic(e);
			const rotDeg = (isChen ? -3 : 3) * peak;
			const opacity = Math.pow(peak, .75) * .88;
			const blurPx = (5 + 4.5 * peak) * Math.max(.35, dofMult);
			return {
				visible: opacity > .015,
				opacity,
				transform: `translate3d(${xPct.toFixed(2)}%,${yPct.toFixed(2)}%,0) scale(${scale.toFixed(4)}) rotate(${rotDeg.toFixed(2)}deg)`,
				blurPx
			};
		}
		if (phase === "office") {
			const r = computeOfficeRig(0);
			return {
				activeShotId: "idle-office",
				progress: 0,
				officeVisible: true,
				officeOpacity: 1,
				officeTransform: r.officeTransform,
				officeBlurPx: 0,
				officeScreenBrightness: .95,
				officeScreenBlurPx: .5 * dofMult,
				officeHeroLeanTransform: "none",
				officeScreenViewportQuad: r.officeScreenViewportQuad,
				otsVisible: false,
				otsOpacity: 0,
				otsGroupBlurPx: 0,
				otsPlateTransform: "none",
				otsDesktopTransform: "none",
				otsDesktopClipPath: "none",
				otsScreenSheenOpacity: 0,
				otsScreenViewportQuad: otsWideBezelQuad,
				otsPlateH: null,
				povVisible: false,
				povGroupOpacity: 0,
				povPlateOpacity: 0,
				povPlateTransform: "none",
				povDesktopTransform: "none",
				povDesktopOpacity: 0,
				povScreenViewportQuad: povAtZero.bezelQuad,
				povHandVisible: false,
				povHandOpacity: 0,
				povHandTransform: "none",
				povClickRingOpacity: 0,
				povClickRingPos: {
					x: 0,
					y: 0
				},
				shoulderFgVisible: false,
				shoulderFgOpacity: 0,
				shoulderFgTransform: "none",
				shoulderFgBlurPx: 0,
				vignetteOpacity: 0,
				primaryRig: "office",
				primaryScreenQuad: r.officeScreenViewportQuad
			};
		}
		if (phase === "desktop") {
			const fullQ = rectToQuad({
				x: 0,
				y: 0,
				w,
				h
			});
			return {
				activeShotId: "idle-desktop",
				progress: 1,
				officeVisible: false,
				officeOpacity: 0,
				officeTransform: "none",
				officeBlurPx: 0,
				officeScreenBrightness: 1,
				officeScreenBlurPx: 0,
				officeHeroLeanTransform: "none",
				officeScreenViewportQuad: fullQ,
				otsVisible: false,
				otsOpacity: 0,
				otsGroupBlurPx: 0,
				otsPlateTransform: "none",
				otsDesktopTransform: "none",
				otsDesktopClipPath: "none",
				otsScreenSheenOpacity: 0,
				otsScreenViewportQuad: fullQ,
				otsPlateH: null,
				povVisible: true,
				povGroupOpacity: 1,
				povPlateOpacity: 0,
				povPlateTransform: "none",
				povDesktopTransform: "matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)",
				povDesktopOpacity: 1,
				povScreenViewportQuad: fullQ,
				povHandVisible: false,
				povHandOpacity: 0,
				povHandTransform: "none",
				povClickRingOpacity: 0,
				povClickRingPos: {
					x: 0,
					y: 0
				},
				shoulderFgVisible: false,
				shoulderFgOpacity: 0,
				shoulderFgTransform: "none",
				shoulderFgBlurPx: 0,
				vignetteOpacity: 0,
				primaryRig: "pov",
				primaryScreenQuad: fullQ
			};
		}
		const effectiveRoute = phase === "returning" ? "exit" : route;
		const dur = ROUTE_DURATIONS[hero][effectiveRoute];
		const t = Math.min(dur, Math.max(0, elapsedMs));
		const progress = clamp01(t / dur);
		const nt = t / (dur / ROUTE_DURATIONS.chen[effectiveRoute]);
		if (effectiveRoute === "first") {
			const offRig = computeOfficeRig(ramp(nt, 0, 554), 1);
			const officeOpacity = nt < 556 ? 1 : 0;
			const fg = computeShoulderPass(ramp(nt, 440, 600), false);
			const otsRig = computeOtsRig(ramp(nt, 520, 1455));
			const otsOpacity = nt < 1475 ? smoothstep(ramp(nt, 520, 554)) : 0;
			const povGroupOpacity = smoothstep(ramp(nt, 1455, 1473));
			const dollyRaw = ramp(nt, 1980, 3e3);
			const povRig = computePov(isChen ? smootherstep(dollyRaw) : easeInOutCubic(dollyRaw) * .3 + smootherstep(dollyRaw) * .7);
			const povPlateOpacity = povGroupOpacity * (1 - smoothstep(ramp(nt, 2910, 2985)));
			const handIn = easeOutQuart(ramp(nt, 1490, 1700));
			const clickDip = Math.sin(Math.PI * ramp(nt, 1730, 1860));
			const handFadeOut = 1 - smoothstep(ramp(nt, 2060, 2320));
			const handOpacity = smoothstep(ramp(nt, 1475, 1590)) * handFadeOut;
			const baseTx = isChen ? 3.2 : -1.5;
			const baseTy = isChen ? 14.5 : 15.5;
			const handTxPct = baseTx + (1 - handIn) * 10;
			const handTyPct = baseTy + (1 - handIn) * 12 + clickDip * 1.5;
			const handScale = (isChen ? .72 : .74) + clickDip * .014;
			const handRot = (1 - handIn) * 4 - clickDip * 1.6;
			const clickRingOpacity = Math.sin(Math.PI * ramp(nt, 1730, 1980)) * .85;
			const primaryRig = nt < 555 ? "office" : nt < 1470 ? "ots" : "pov";
			const primaryScreenQuad = primaryRig === "office" ? offRig.officeScreenViewportQuad : primaryRig === "ots" ? otsRig.otsScreenViewportQuad : povRig.bezelQuad;
			return {
				activeShotId: nt < 555 ? "approach" : nt < 1470 ? "ots" : nt < 1990 ? "pov" : "enter",
				progress,
				officeVisible: officeOpacity > .004,
				officeOpacity,
				officeTransform: offRig.officeTransform,
				officeBlurPx: offRig.officeBlurPx,
				officeScreenBrightness: offRig.officeScreenBrightness,
				officeScreenBlurPx: offRig.officeScreenBlurPx,
				officeHeroLeanTransform: offRig.officeHeroLeanTransform,
				officeScreenViewportQuad: offRig.officeScreenViewportQuad,
				otsVisible: otsOpacity > .004,
				otsOpacity,
				otsGroupBlurPx: otsRig.otsGroupBlurPx,
				otsPlateTransform: otsRig.otsPlateTransform,
				otsDesktopTransform: otsRig.otsDesktopTransform,
				otsDesktopClipPath: otsRig.otsDesktopClipPath,
				otsScreenSheenOpacity: otsRig.otsScreenSheenOpacity,
				otsScreenViewportQuad: otsRig.otsScreenViewportQuad,
				otsPlateH: otsRig.otsPlateH,
				povVisible: povGroupOpacity > .004,
				povGroupOpacity,
				povPlateOpacity,
				povPlateTransform: povRig.plateTransform,
				povDesktopTransform: povRig.desktopTransform,
				povDesktopOpacity: 1,
				povScreenViewportQuad: povRig.bezelQuad,
				povHandVisible: handOpacity > .004 && povPlateOpacity > .004,
				povHandOpacity: handOpacity,
				povHandTransform: `translate3d(${handTxPct.toFixed(2)}%,${handTyPct.toFixed(2)}%,0) scale(${handScale.toFixed(4)}) rotate(${handRot.toFixed(2)}deg)`,
				povClickRingOpacity: clickRingOpacity,
				povClickRingPos: povRig.mouseViewportPos,
				shoulderFgVisible: fg.visible,
				shoulderFgOpacity: fg.opacity,
				shoulderFgTransform: fg.transform,
				shoulderFgBlurPx: fg.blurPx,
				vignetteOpacity: .18 * Math.sin(Math.PI * clamp01(nt / 2850)),
				primaryRig,
				primaryScreenQuad
			};
		}
		if (effectiveRoute === "daily" || effectiveRoute === "drama") {
			const offRig = computeOfficeRig(ramp(nt, 0, 194), .98);
			const officeOpacity = nt < 196 ? 1 : 0;
			const fg = computeShoulderPass(ramp(nt, 128, 222), false);
			const otsRig = computeOtsRig(.25 + .75 * ramp(nt, 162, 355), 0);
			const otsOpacity = nt < 375 ? smoothstep(ramp(nt, 162, 194)) : 0;
			const povGroupOpacity = smoothstep(ramp(nt, 355, 373));
			const povRig = computePov(easeOutCubic(ramp(nt, 358, 700)));
			const povPlateOpacity = povGroupOpacity * (1 - smoothstep(ramp(nt, 655, 695)));
			const primaryRig = nt < 175 ? "office" : nt < 360 ? "ots" : "pov";
			const primaryScreenQuad = primaryRig === "office" ? offRig.officeScreenViewportQuad : primaryRig === "ots" ? otsRig.otsScreenViewportQuad : povRig.bezelQuad;
			return {
				activeShotId: nt < 175 ? "snap" : nt < 360 ? "brush" : "enter",
				progress,
				officeVisible: officeOpacity > .004,
				officeOpacity,
				officeTransform: offRig.officeTransform,
				officeBlurPx: offRig.officeBlurPx * .7,
				officeScreenBrightness: offRig.officeScreenBrightness,
				officeScreenBlurPx: offRig.officeScreenBlurPx,
				officeHeroLeanTransform: offRig.officeHeroLeanTransform,
				officeScreenViewportQuad: offRig.officeScreenViewportQuad,
				otsVisible: otsOpacity > .004,
				otsOpacity,
				otsGroupBlurPx: 0,
				otsPlateTransform: otsRig.otsPlateTransform,
				otsDesktopTransform: otsRig.otsDesktopTransform,
				otsDesktopClipPath: otsRig.otsDesktopClipPath,
				otsScreenSheenOpacity: otsRig.otsScreenSheenOpacity,
				otsScreenViewportQuad: otsRig.otsScreenViewportQuad,
				otsPlateH: otsRig.otsPlateH,
				povVisible: povGroupOpacity > .004,
				povGroupOpacity,
				povPlateOpacity,
				povPlateTransform: povRig.plateTransform,
				povDesktopTransform: povRig.desktopTransform,
				povDesktopOpacity: 1,
				povScreenViewportQuad: povRig.bezelQuad,
				povHandVisible: false,
				povHandOpacity: 0,
				povHandTransform: "none",
				povClickRingOpacity: 0,
				povClickRingPos: {
					x: 0,
					y: 0
				},
				shoulderFgVisible: fg.visible,
				shoulderFgOpacity: fg.opacity * .85,
				shoulderFgTransform: fg.transform,
				shoulderFgBlurPx: fg.blurPx,
				vignetteOpacity: .12 * Math.sin(Math.PI * progress),
				primaryRig,
				primaryScreenQuad
			};
		}
		const povRig = computePov(1 - easeInOutCubic(ramp(nt, 0, 350)));
		const povGroupOpacity = 1 - smoothstep(ramp(nt, 350, 368));
		const povPlateOpacity = povGroupOpacity * smoothstep(ramp(nt, 0, 28));
		const otsRig = computeOtsRig(1 - ramp(nt, 352, 676), 0);
		const otsOpacity = nt >= 348 ? 1 - smoothstep(ramp(nt, 642, 676)) : 0;
		const fg = computeShoulderPass(ramp(nt, 605, 735), true);
		const offRig = computeOfficeRig(1 - easeOutCubic(ramp(nt, 642, 980)), 1);
		const officeOpacity = nt >= 638 ? 1 : 0;
		const primaryRig = nt < 358 ? "pov" : nt < 660 ? "ots" : "office";
		const primaryScreenQuad = primaryRig === "pov" ? povRig.bezelQuad : primaryRig === "ots" ? otsRig.otsScreenViewportQuad : offRig.officeScreenViewportQuad;
		return {
			activeShotId: nt < 358 ? "pull" : nt < 660 ? "otsBack" : "office",
			progress,
			officeVisible: officeOpacity > .004,
			officeOpacity,
			officeTransform: offRig.officeTransform,
			officeBlurPx: offRig.officeBlurPx,
			officeScreenBrightness: offRig.officeScreenBrightness,
			officeScreenBlurPx: offRig.officeScreenBlurPx,
			officeHeroLeanTransform: offRig.officeHeroLeanTransform,
			officeScreenViewportQuad: offRig.officeScreenViewportQuad,
			otsVisible: otsOpacity > .004,
			otsOpacity,
			otsGroupBlurPx: 0,
			otsPlateTransform: otsRig.otsPlateTransform,
			otsDesktopTransform: otsRig.otsDesktopTransform,
			otsDesktopClipPath: otsRig.otsDesktopClipPath,
			otsScreenSheenOpacity: otsRig.otsScreenSheenOpacity,
			otsScreenViewportQuad: otsRig.otsScreenViewportQuad,
			otsPlateH: otsRig.otsPlateH,
			povVisible: povGroupOpacity > .004,
			povGroupOpacity,
			povPlateOpacity,
			povPlateTransform: povRig.plateTransform,
			povDesktopTransform: povRig.desktopTransform,
			povDesktopOpacity: 1,
			povScreenViewportQuad: povRig.bezelQuad,
			povHandVisible: false,
			povHandOpacity: 0,
			povHandTransform: "none",
			povClickRingOpacity: 0,
			povClickRingPos: {
				x: 0,
				y: 0
			},
			shoulderFgVisible: fg.visible,
			shoulderFgOpacity: fg.opacity * .88,
			shoulderFgTransform: fg.transform,
			shoulderFgBlurPx: fg.blurPx,
			vignetteOpacity: .14 * Math.sin(Math.PI * progress),
			primaryRig,
			primaryScreenQuad
		};
	}
	//#endregion
	//#region work/antigravity/ag08-transition/src/core/foley.ts
	var AUDIO_CUES = {
		chen: {
			first: {
				durationSec: 3,
				chairShiftAt: .16,
				clothPassAt: .62,
				airSweepAt: .56,
				airSweepDur: .78,
				mousePressAt: 1.72,
				mouseReleaseAt: 1.81,
				landAt: 2.95
			},
			daily: {
				durationSec: .68,
				clothPassAt: .1,
				airSweepAt: .06,
				airSweepDur: .56,
				mousePressAt: .24,
				mouseReleaseAt: .3,
				landAt: .66
			},
			drama: {
				durationSec: 1.65,
				comicSnapAt: .14,
				mousePressAt: .56,
				mouseReleaseAt: .65,
				clothPassAt: .88,
				airSweepAt: .84,
				airSweepDur: .75,
				landAt: 1.62
			},
			exit: {
				durationSec: .96,
				airSweepAt: .04,
				airSweepDur: .86,
				clothPassAt: .36,
				chairShiftAt: .68,
				landAt: .94
			}
		},
		tang: {
			first: {
				durationSec: 3.15,
				chairShiftAt: .18,
				clothPassAt: .66,
				airSweepAt: .6,
				airSweepDur: .84,
				mousePressAt: 1.82,
				mouseReleaseAt: 1.9,
				landAt: 3.1
			},
			daily: {
				durationSec: .72,
				clothPassAt: .11,
				airSweepAt: .07,
				airSweepDur: .58,
				mousePressAt: .26,
				mouseReleaseAt: .32,
				landAt: .7
			},
			drama: {
				durationSec: 1.7,
				comicSnapAt: .15,
				mousePressAt: .58,
				mouseReleaseAt: .67,
				clothPassAt: .92,
				airSweepAt: .88,
				airSweepDur: .76,
				landAt: 1.67
			},
			exit: {
				durationSec: 1,
				airSweepAt: .04,
				airSweepDur: .9,
				clothPassAt: .38,
				chairShiftAt: .72,
				landAt: .98
			}
		}
	};
	function synthesizeFoley(hero, route, sampleRate) {
		const cue = AUDIO_CUES[hero][route];
		const totalSec = cue.durationSec + .28;
		const out = new Float32Array(Math.round(totalSec * sampleRate));
		const tau = Math.PI * 2;
		const isTang = hero === "tang";
		let seed = (isTang ? 8012211 : 5838343) + Math.round(cue.durationSec * 1e3);
		function noise() {
			seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
			return seed / 2147483648 - 1;
		}
		function layer(startSec, durSec, fn) {
			const offset = Math.round(startSec * sampleRate);
			const length = Math.round(durSec * sampleRate);
			for (let i = 0; i < length; i++) {
				const idx = offset + i;
				if (idx >= 0 && idx < out.length) {
					const t = i / sampleRate;
					out[idx] += fn(t, i / Math.max(1, length));
				}
			}
		}
		{
			let lp1 = 0;
			let lp2 = 0;
			const isExit = route === "exit";
			layer(0, cue.durationSec, (_t, p) => {
				const n = noise();
				lp1 += .018 * (n - lp1);
				lp2 += .006 * (lp1 - lp2);
				const env = isExit ? Math.pow(p, 1.3) : Math.pow(1 - p, 1.5);
				const edgeFade = Math.min(1, p * 12) * Math.min(1, (1 - p) * 12);
				return lp2 * .14 * env * edgeFade;
			});
		}
		function airBrush(start, dur, fFrom, fTo, gain) {
			let hi = 0;
			let lo = 0;
			let smooth = 0;
			layer(start, dur, (_t, p) => {
				const freq = fFrom + (fTo - fFrom) * p;
				const a = 1 - Math.exp(-tau * freq / sampleRate);
				const n = noise();
				hi += a * (n - hi);
				lo += a * .24 * (n - lo);
				smooth += a * (hi - lo - smooth);
				return gain * smooth * Math.sin(Math.PI * p) ** 1.8;
			});
		}
		function clothRustle(start, dur, gain) {
			let bp = 0;
			let lp = 0;
			const centerHz = isTang ? 1480 : 1120;
			layer(start, dur, (_t, p) => {
				const n = noise();
				const a = 1 - Math.exp(-tau * (centerHz * (.85 + .3 * Math.sin(Math.PI * p))) / sampleRate);
				bp += a * (n - bp);
				lp += a * .45 * (bp - lp);
				const flutter = .72 + .28 * Math.sin(p * Math.PI * 5.2);
				const env = Math.sin(Math.PI * p) ** 2;
				return (bp - lp) * gain * env * flutter;
			});
		}
		function chairShift(start, gain) {
			let lp = 0;
			layer(start, .24, (t, p) => {
				const n = noise();
				lp += .04 * (n - lp);
				const lowThump = Math.sin(tau * (92 - 22 * p) * t) * Math.exp(-t * 18) * .55;
				const creak = Math.sin(tau * (210 + 35 * p) * t) * Math.exp(-t * 24) * .18;
				return gain * (lp * .45 + lowThump + creak) * Math.sin(Math.PI * p);
			});
		}
		function mouseClick(start, pitchScale, gain) {
			const basePitch = (isTang ? 1.09 : .96) * pitchScale;
			layer(start, .048, (t) => {
				const ph = tau * t * basePitch;
				const snap = (noise() * .18 + .15 * Math.sin(ph * 3520)) * Math.exp(-t * 980);
				const shell = (.16 * Math.sin(ph * 1740) + .11 * Math.sin(ph * 890)) * Math.exp(-t * 350);
				const body = .095 * Math.sin(ph * 360) * Math.exp(-t * 150);
				return gain * Math.min(1, t * 13e3) * (snap + shell + body);
			});
		}
		if (cue.chairShiftAt !== void 0) chairShift(cue.chairShiftAt, .14);
		if (cue.clothPassAt !== void 0) clothRustle(cue.clothPassAt, route === "daily" ? .2 : .44, route === "daily" ? .16 : .22);
		if (cue.airSweepAt !== void 0 && cue.airSweepDur !== void 0) if (route === "exit") airBrush(cue.airSweepAt, cue.airSweepDur, 1280, 290, .24);
		else {
			airBrush(cue.airSweepAt, cue.airSweepDur * .55, 360, 1320, .17);
			airBrush(cue.airSweepAt + cue.airSweepDur * .45, cue.airSweepDur * .7, 1100, 260, .25);
		}
		if (cue.comicSnapAt !== void 0) airBrush(cue.comicSnapAt, .18, 900, 3200, .18);
		if (cue.mousePressAt !== void 0) mouseClick(cue.mousePressAt, route === "drama" ? .88 : 1, route === "drama" ? 1 : .88);
		if (cue.mouseReleaseAt !== void 0) mouseClick(cue.mouseReleaseAt, route === "drama" ? 1.15 : 1.32, .5);
		if (route === "first") airBrush(cue.durationSec - .95, .92, 960, 240, .26);
		const settleHz = isTang ? route === "exit" ? 392 : 783.99 : route === "exit" ? 329.63 : 659.26;
		layer(cue.landAt, .22, (t) => {
			const ph = tau * t * settleHz;
			return Math.min(1, t / .008) * Math.exp(-t * 24) * Math.min(1, (.22 - t) * 55) * (.068 * Math.sin(ph) + .028 * Math.sin(ph * 1.498) * Math.exp(-t * 16));
		});
		for (let i = 0; i < out.length; i++) {
			const v = out[i];
			if (v > .92) out[i] = .92 + .08 * Math.tanh((v - .92) * 4);
			else if (v < -.92) out[i] = -.92 + .08 * Math.tanh((v + .92) * 4);
		}
		return out;
	}
	//#endregion
	//#region work/antigravity/ag08-transition/src/core/audioPlayer.ts
	/**
	* Web Audio playback engine for AG08 transitions.
	* - Caches synthesized AudioBuffers per (hero, route)
	* - Supports playbackRate (0.25x / 0.5x / 1x / 2x), pause/resume at exact offset, and instant mute.
	*/
	var TransitionAudioPlayer = class {
		ctx = null;
		source = null;
		cache = /* @__PURE__ */ new Map();
		ensureContext() {
			if (typeof window === "undefined" || !window.AudioContext) return null;
			if (!this.ctx) try {
				this.ctx = new AudioContext();
			} catch {
				return null;
			}
			return this.ctx;
		}
		getBuffer(hero, route) {
			const ctx = this.ensureContext();
			if (!ctx) return null;
			const key = `${hero}:${route}`;
			const hit = this.cache.get(key);
			if (hit) return hit;
			try {
				const pcm = synthesizeFoley(hero, route, ctx.sampleRate);
				const buf = ctx.createBuffer(1, pcm.length, ctx.sampleRate);
				buf.getChannelData(0).set(pcm);
				this.cache.set(key, buf);
				return buf;
			} catch {
				return null;
			}
		}
		stop() {
			if (!this.source) return;
			try {
				this.source.stop();
			} catch {}
			try {
				this.source.disconnect();
			} catch {}
			this.source = null;
		}
		play(hero, route, offsetMs = 0, rate = 1, muted = false) {
			this.stop();
			if (muted) return;
			const ctx = this.ensureContext();
			const buf = this.getBuffer(hero, route);
			if (!ctx || !buf) return;
			const offsetSec = Math.max(0, offsetMs / 1e3);
			if (offsetSec >= buf.duration) return;
			try {
				const src = ctx.createBufferSource();
				src.buffer = buf;
				src.playbackRate.value = Math.max(.25, Math.min(2, rate));
				src.connect(ctx.destination);
				ctx.resume().catch(() => this.stop());
				src.start(0, offsetSec);
				this.source = src;
			} catch {
				this.stop();
			}
		}
		dispose() {
			this.stop();
			if (this.ctx) {
				this.ctx.close().catch(() => {});
				this.ctx = null;
			}
			this.cache.clear();
		}
	};
	//#endregion
	//#region work/antigravity/ag08-r2/src/host-r2.js
	/**
	* AG08-R2 Drop-In Shoulder24 Host Adapter (100% compatible with public/e24/cinema.js!).
	*
	* Preserves exact Shoulder24 contract:
	*   window.Shoulder24 = { play, sync, preload, skip, cancel, _debug? }
	*   - onDone fires strictly once (never on cancel, never twice on skip+finish)
	*   - F7 quiet mutes foley without stopping motion
	*   - F8 pause freezes rAF clock & foley without jump on resume
	*   - prefers-reduced-motion completes immediately
	*   - Never resets classroom state, never triggers business actions, never drops SQL drafts/windows
	*
	* Key AG08-R2 Graphics Upgrades:
	*   1. Three rigid isolated camera rigs (rig-office, rig-ots, rig-pov) — desktop NEVER drifts off bezel!
	*   2. Real current desktop faithful mirroring (preserves <textarea>/<input> values & scrollTop across all 3 rigs!)
	*   3. Zero mint-green placeholder exposure (opaque dark LCD backing behind active monitor + despilled R2 plates)
	*   4. AG07 #living 16:9 contain handoff preserving real colleague walking positions with ZERO snap-to-seat!
	*/
	var scriptEl = document.currentScript;
	var base = scriptEl && scriptEl.src ? new URL(".", scriptEl.src) : new URL("./", location.href);
	var audio = new TransitionAudioPlayer();
	var SEATS = {
		su: [
			669.28,
			230.01,
			167.26,
			229.52
		],
		xu: [
			1028.01,
			273.49,
			169.73,
			274.48
		],
		chen: [
			377.01,
			355.52,
			187.02,
			332.29
		],
		tang: [
			766.62,
			365.89,
			171.21,
			321.92
		]
	};
	var PLATES = [
		"ots-plate",
		"pov-plate",
		"pov-hand",
		"shoulder-fg"
	];
	var loaded = /* @__PURE__ */ new Map();
	var current = null;
	function assetUrl(rel) {
		const cfg = window.__SHOULDER24_ASSETS__;
		if (cfg) {
			if (rel.startsWith("../assets/")) return new URL(rel.slice(10), cfg.e24Assets).href;
			return new URL(rel, cfg.shoulder).href;
		}
		return new URL(rel, base).href;
	}
	function prepare(hero) {
		if (!loaded.has(hero)) {
			const images = [
				...PLATES.map((id) => hero + "-" + id + ".png"),
				"../assets/office.jpg",
				"../assets/xiangjiang.png",
				...Object.keys(SEATS).map((id) => "../assets/seat-" + id + ".png")
			].map((name) => {
				const img = new Image();
				img.src = assetUrl(name);
				return img;
			});
			loaded.set(hero, Promise.all(images.map((i) => i.decode())).then(() => images, () => null));
		}
		return loaded.get(hero);
	}
	function makeLayer(parent, testId, z, size, extra = "") {
		const el = document.createElement("div");
		const dims = size ? `width:${size.w}px;height:${size.h}px;` : "width:100%;height:100%;";
		el.style.cssText = `position:absolute;top:0;left:0;transform-origin:0 0;pointer-events:none;z-index:${z};${dims}${extra}`;
		if (testId) el.dataset.testid = testId;
		parent.append(el);
		return el;
	}
	function makeImage(parent, rel, box, extra = "") {
		const el = new Image();
		el.alt = "";
		el.draggable = false;
		el.src = assetUrl(rel);
		const [x, y, w, h] = box || [0, 0];
		const size = box ? `width:${w}px;height:${h}px;` : "width:100%;height:100%;object-fit:cover;";
		el.style.cssText = `display:block;position:absolute;left:${x}px;top:${y}px;${size}${extra}`;
		parent.append(el);
		return el;
	}
	/**
	* Faithfully clones the real desktop DOM mirror (including textarea/input values,
	* checked states, select indices, and scroll offsets) without duplicating IDs.
	*/
	function cloneDesktopFaithfully(src) {
		const clone = src.cloneNode(true);
		clone.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
		const srcInputs = src.querySelectorAll("textarea, input, select");
		const dstInputs = clone.querySelectorAll("textarea, input, select");
		for (let i = 0; i < srcInputs.length && i < dstInputs.length; i++) {
			const a = srcInputs[i];
			const b = dstInputs[i];
			if (a.tagName === "TEXTAREA" || a.tagName === "INPUT") {
				b.value = a.value;
				if (a.type === "checkbox" || a.type === "radio") b.checked = a.checked;
			} else if (a.tagName === "SELECT") b.selectedIndex = a.selectedIndex;
		}
		return clone;
	}
	function syncScrollPositions(src, dst) {
		const aList = src.querySelectorAll("[data-scroll], textarea, .frame-body");
		const bList = dst.querySelectorAll("[data-scroll], textarea, .frame-body");
		for (let i = 0; i < aList.length && i < bList.length; i++) {
			bList[i].scrollTop = aList[i].scrollTop;
			bList[i].scrollLeft = aList[i].scrollLeft;
		}
	}
	function setPlane(el, visible, opacity, transform, blur = 0) {
		const st = el.style;
		st.display = visible ? "block" : "none";
		if (!visible) return;
		st.opacity = String(opacity);
		if (transform !== void 0) st.transform = transform;
		st.filter = blur > .08 ? `blur(${blur.toFixed(2)}px)` : "";
	}
	function mount(s) {
		const { hero, route, container, desktop } = s;
		const peer = hero === "chen" ? "tang" : "chen";
		const myScreen = OFFICE_SCREENS[hero];
		const peerScreen = OFFICE_SCREENS[peer];
		const livingCanvas = document.querySelector("#living[data-living=\"ready\"] canvas");
		const hasLiving = Boolean(livingCanvas && livingCanvas.width && livingCanvas.height);
		const shell = s.stage = makeLayer(container, "ag08-stage", 0, null, "overflow:hidden;isolation:isolate;background:#e6eae7;");
		shell.dataset.hero = hero;
		shell.dataset.route = route;
		shell.dataset.version = "ag08-r2";
		const stage = makeLayer(shell, "camera", 0, null, "overflow:hidden;background:#e6eae7;");
		stage.inert = true;
		stage.setAttribute("aria-hidden", "true");
		const rigOffice = makeLayer(stage, "rig-office", 10, OFFICE_CANVAS, "will-change:transform,opacity;");
		makeImage(rigOffice, "../assets/office.jpg");
		makeLayer(rigOffice, "office-mint-mask-active", 1, {
			w: myScreen.w + 1.6,
			h: myScreen.h + 1.6
		}, `left:${myScreen.x - .8}px;top:${myScreen.y - .8}px;background:#0d1524;`);
		makeLayer(rigOffice, "office-mint-mask-peer", 1, {
			w: peerScreen.w + 1.6,
			h: peerScreen.h + 1.6
		}, `left:${peerScreen.x - .8}px;top:${peerScreen.y - .8}px;background:#0d1524;`);
		if (hasLiving) {
			const snap = document.createElement("canvas");
			snap.width = livingCanvas.width;
			snap.height = livingCanvas.height;
			const ctx = snap.getContext("2d");
			if (ctx) {
				ctx.drawImage(livingCanvas, 0, 0);
				snap.style.cssText = "display:block;position:absolute;left:0;top:0;width:100%;height:100%;z-index:2;";
				snap.dataset.testid = "office-handoff-canvas";
				rigOffice.append(snap);
			}
		} else {
			makeImage(rigOffice, "../assets/xiangjiang.png", [
				peerScreen.x,
				peerScreen.y,
				peerScreen.w,
				peerScreen.h
			], "z-index:2;");
			for (const id of [
				"su",
				"xu",
				peer
			]) makeImage(rigOffice, "../assets/seat-" + id + ".png", SEATS[id], "z-index:2;");
		}
		const padOff = .9;
		const officeFrameW = myScreen.w + padOff * 2;
		const officeFrameH = myScreen.h + padOff * 2;
		const officeScreenFrame = makeLayer(rigOffice, "office-screen-frame", 3, {
			w: officeFrameW,
			h: officeFrameH
		}, `left:${myScreen.x - padOff}px;top:${myScreen.y - padOff}px;overflow:hidden;background:#091426;border-radius:1.5px;`);
		const officeDesktopClone = cloneDesktopFaithfully(desktop);
		const officeDesktopWrap = makeLayer(officeScreenFrame, "office-desktop-mirror", 1, null, "backface-visibility:hidden;");
		officeDesktopWrap.append(officeDesktopClone);
		makeLayer(officeScreenFrame, "office-screen-sheen", 2, null, "background:linear-gradient(128deg,rgba(255,255,255,0.14) 0%,rgba(255,255,255,0.02) 42%,rgba(8,18,36,0.14) 100%);box-shadow:inset 0 0 4px rgba(0,0,0,0.45);");
		const heroSeatBox = SEATS[hero];
		const officeHeroWrap = makeLayer(rigOffice, "layer-office-hero", 4, {
			w: heroSeatBox[2],
			h: heroSeatBox[3]
		}, `left:${heroSeatBox[0]}px;top:${heroSeatBox[1]}px;transform-origin:50% 65%;` + (hasLiving ? "clip-path:inset(0 0 54% 0);" : ""));
		makeImage(officeHeroWrap, "../assets/seat-" + hero + ".png");
		const rigOtsGroup = makeLayer(stage, "rig-ots-group", 20, null, "isolation:isolate;overflow:hidden;will-change:opacity,filter;");
		const otsBackdrop = makeLayer(rigOtsGroup, "ots-lcd-backing", 1, null, "background:#0c1422;");
		const otsDesktopClip = makeLayer(rigOtsGroup, "ots-desktop-clip", 2, null, "overflow:hidden;");
		const otsDesktopClone = cloneDesktopFaithfully(desktop);
		const otsDesktopPortal = makeLayer(otsDesktopClip, "ots-desktop-portal", 1, null, "backface-visibility:hidden;filter:brightness(0.96) contrast(0.98);");
		otsDesktopPortal.append(otsDesktopClone);
		const otsSheen = makeLayer(otsDesktopClip, "ots-screen-sheen", 2, null, "background:linear-gradient(124deg,rgba(255,255,255,0.16) 0%,rgba(255,255,255,0.01) 46%,rgba(10,20,40,0.14) 100%);");
		const otsPlateEl = makeLayer(rigOtsGroup, "layer-ots-plate", 3, PLATES_R2[hero].ots, "will-change:transform;");
		makeImage(otsPlateEl, hero + "-ots-plate.png");
		const rigPovGroup = makeLayer(stage, "rig-pov-group", 30, null, "isolation:isolate;overflow:hidden;will-change:opacity;");
		const povDesktopPortal = makeLayer(rigPovGroup, "layer-live-desktop", 1, null, "overflow:hidden;backface-visibility:hidden;will-change:transform;");
		povDesktopPortal.append(desktop);
		const povPlateEl = makeLayer(rigPovGroup, "layer-pov-plate", 2, PLATES_R2[hero].pov, "will-change:transform,opacity;");
		makeImage(povPlateEl, hero + "-pov-plate.png");
		const povHandEl = makeLayer(povPlateEl, "layer-pov-hand", 1, null, "transform-origin:100% 100%;");
		makeImage(povHandEl, hero + "-pov-hand.png");
		const clickRing = makeLayer(rigPovGroup, "click-ring", 3, {
			w: 56,
			h: 56
		}, "border-radius:50%;border:2.5px solid #fff8d2ea;box-shadow:0 0 14px #fbbf248c;");
		const shoulderFg = makeLayer(stage, "layer-shoulder-fg", 40, null, `transform-origin:${hero === "chen" ? "22%" : "78%"} 76%;will-change:transform,opacity;`);
		makeImage(shoulderFg, hero + "-shoulder-fg.png");
		const vignette = makeLayer(stage, "vignette", 60, null, "background:radial-gradient(ellipse at center,transparent 52%,rgba(8,17,32,.68) 100%);");
		syncScrollPositions(desktop, officeDesktopClone);
		syncScrollPositions(desktop, otsDesktopClone);
		const phase = route === "exit" ? "returning" : "entering";
		let lastW = 0;
		let lastH = 0;
		return () => {
			const w = Math.max(1, container.clientWidth);
			const h = Math.max(1, container.clientHeight);
			if (w !== lastW || h !== lastH) {
				lastW = w;
				lastH = h;
				officeDesktopWrap.style.width = w + "px";
				officeDesktopWrap.style.height = h + "px";
				officeDesktopWrap.style.transform = `scale(${(officeFrameW / w).toFixed(6)},${(officeFrameH / h).toFixed(6)})`;
				otsDesktopPortal.style.width = w + "px";
				otsDesktopPortal.style.height = h + "px";
				povDesktopPortal.style.width = w + "px";
				povDesktopPortal.style.height = h + "px";
			}
			const f = evaluateTransitionR2(hero, phase, route, s.ms, w, h, { livingFit: hasLiving });
			s.lastFrame = f;
			shell.dataset.shot = f.activeShotId;
			shell.dataset.rig = f.primaryRig;
			setPlane(rigOffice, f.officeVisible, f.officeOpacity, f.officeTransform, f.officeBlurPx);
			if (f.officeVisible) {
				officeHeroWrap.style.transform = f.officeHeroLeanTransform;
				officeDesktopWrap.style.filter = f.officeScreenBlurPx > .08 ? `blur(${f.officeScreenBlurPx.toFixed(2)}px) brightness(${f.officeScreenBrightness.toFixed(3)}) contrast(0.95)` : `brightness(${f.officeScreenBrightness.toFixed(3)}) contrast(0.96)`;
			}
			setPlane(rigOtsGroup, f.otsVisible, f.otsOpacity, void 0, f.otsGroupBlurPx);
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
				setPlane(povPlateEl, f.povPlateOpacity > .004, f.povPlateOpacity, f.povPlateTransform);
				setPlane(povHandEl, f.povHandVisible, f.povHandOpacity, f.povHandTransform);
				const click = f.povClickRingOpacity;
				setPlane(clickRing, click > .01, click, `translate(-50%,-50%) scale(${(.65 + (1 - click) * .75).toFixed(4)})`);
				clickRing.style.left = f.povClickRingPos.x.toFixed(1) + "px";
				clickRing.style.top = f.povClickRingPos.y.toFixed(1) + "px";
			}
			povDesktopPortal.dataset.primaryRig = f.primaryRig;
			if (!f.povVisible) povDesktopPortal.style.transform = f.primaryRig === "ots" ? f.otsDesktopTransform : f.officeTransform;
			setPlane(shoulderFg, f.shoulderFgVisible, f.shoulderFgOpacity, f.shoulderFgTransform, f.shoulderFgBlurPx);
			vignette.style.opacity = String(f.vignetteOpacity);
		};
	}
	function finish(notify) {
		const s = current;
		if (!s) return;
		current = null;
		cancelAnimationFrame(s.frame);
		clearTimeout(s.timer);
		audio.stop();
		s.stage?.remove();
		if (notify && !s.doneFired) {
			s.doneFired = true;
			s.onDone?.();
		}
	}
	function sound(s) {
		if (s.paused || s.quiet || !s.stage) audio.stop();
		else audio.play(s.hero, s.route, s.ms);
	}
	function run(s) {
		if (s !== current || s.paused || !s.ready) return;
		clearTimeout(s.timer);
		if (!s.assets || matchMedia("(prefers-reduced-motion: reduce)").matches) return finish(true);
		if (!s.stage) {
			s.draw = mount(s);
			s.draw();
		}
		sound(s);
		const origin = performance.now() - s.ms;
		function animate(time) {
			if (s !== current || s.paused) return;
			s.ms = Math.max(s.ms, time - origin);
			if (s.ms >= ROUTE_DURATIONS[s.hero][s.route]) return finish(true);
			s.draw();
			s.frame = requestAnimationFrame(animate);
		}
		s.frame = requestAnimationFrame(animate);
	}
	function play(container, { hero, route, desktop, quiet = false, paused = false, onDone }) {
		finish(false);
		const s = current = {
			hero,
			route: route === "quick" ? "daily" : route,
			container,
			desktop,
			quiet,
			paused,
			onDone,
			ms: 0,
			doneFired: false,
			lastFrame: null
		};
		function start(assets) {
			if (s !== current || s.ready) return;
			s.ready = true;
			s.assets = assets;
			run(s);
		}
		s.timer = setTimeout(() => start(null), 3e3);
		prepare(hero).then(start);
	}
	function sync({ quiet, paused }) {
		const s = current;
		if (!s) return;
		const wasPaused = s.paused;
		const wasQuiet = s.quiet;
		s.quiet = quiet ?? s.quiet;
		s.paused = paused ?? s.paused;
		if (s.paused) {
			cancelAnimationFrame(s.frame);
			audio.stop();
		} else if (wasPaused) run(s);
		else if (s.quiet !== wasQuiet) sound(s);
	}
	/** Diagnostic hook for deterministic frame inspection, slow-mo capture, & quad overlay audits */
	function seek(ms) {
		const s = current;
		if (!s || !s.draw) return null;
		cancelAnimationFrame(s.frame);
		s.paused = true;
		audio.stop();
		s.ms = Math.max(0, Math.min(ROUTE_DURATIONS[s.hero][s.route], ms));
		s.draw();
		return s.lastFrame;
	}
	function getTelemetry() {
		const s = current;
		if (!s) return null;
		return {
			hero: s.hero,
			route: s.route,
			ms: s.ms,
			duration: ROUTE_DURATIONS[s.hero][s.route],
			frame: s.lastFrame
		};
	}
	window.Shoulder24 = {
		play,
		sync,
		skip: () => finish(true),
		cancel: () => finish(false),
		preload: (hero) => prepare(hero).then(Boolean),
		_r2: {
			seek,
			getTelemetry,
			ROUTE_DURATIONS,
			OFFICE_SCREENS,
			PLATES_R2
		}
	};
	//#endregion
})();
