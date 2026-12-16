(function() {
	var calibration_default = {
		chenShoulderFg: {
			"w": 1344,
			"h": 756,
			"bbox": [
				50,
				40,
				660,
				755
			],
			"file": "chen-shoulder-fg.png"
		},
		tangShoulderFg: {
			"w": 1344,
			"h": 756,
			"bbox": [
				677,
				48,
				1320,
				755
			],
			"file": "tang-shoulder-fg.png"
		},
		chenPovHand: {
			"w": 1344,
			"h": 756,
			"bbox": [
				862,
				436,
				1343,
				755
			],
			"file": "chen-pov-hand.png"
		},
		tangPovHand: {
			"w": 1344,
			"h": 756,
			"bbox": [
				910,
				484,
				1343,
				755
			],
			"file": "tang-pov-hand.png"
		},
		chenOtsPlate: {
			"w": 1344,
			"h": 756,
			"screenQuad": [
				[599.32, 191.01],
				[1072.4, 206.14],
				[1057.82, 517.94],
				[582.74, 479.23]
			],
			"desktopQuad": [
				[597.26, 189.59],
				[1074.56, 204.88],
				[1059.83, 519.43],
				[580.54, 480.41]
			],
			"file": "chen-ots-plate.png"
		},
		tangOtsPlate: {
			"w": 1344,
			"h": 756,
			"screenQuad": [
				[209.13, 205.99],
				[634.47, 216.09],
				[649.03, 482.51],
				[225.05, 530.83]
			],
			"desktopQuad": [
				[207.07, 204.56],
				[636.52, 214.66],
				[651.21, 483.74],
				[223.14, 532.44]
			],
			"file": "tang-ots-plate.png"
		},
		chenPovPlate: {
			"w": 1672,
			"h": 941,
			"screenQuad": [
				[326, 94],
				[1345, 94],
				[1345, 623],
				[326, 623]
			],
			"desktopQuad": [
				[323.78, 92.85],
				[1347.22, 92.85],
				[1347.22, 624.15],
				[323.78, 624.15]
			],
			"file": "chen-pov-plate.png"
		},
		tangPovPlate: {
			"w": 1344,
			"h": 756,
			"screenQuad": [
				[270, 160],
				[887, 160],
				[887, 526],
				[270, 526]
			],
			"desktopQuad": [
				[267.85, 158.72],
				[889.15, 158.72],
				[889.15, 527.28],
				[267.85, 527.28]
			],
			"file": "tang-pov-plate.png"
		}
	};
	//#endregion
	//#region work/antigravity/ag08-transition/src/core/homography.ts
	/**
	* Solves an 8x8 linear system Ax = b via Gaussian elimination with partial pivoting.
	* Used to compute exact 2D planar homography mapping a source rectangle (0,0)-(w,h)
	* onto any target perspective quadrilateral (e.g., an angled 3D monitor screen).
	*/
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
			if (maxAbs < 1e-10) return null;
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
	* Computes a CSS `matrix3d(...)` string that maps the rectangle
	* (0,0), (srcW,0), (srcW,srcH), (0,srcH) exactly onto `dst` [tl, tr, br, bl].
	* Requires `transform-origin: 0 0` on the target element.
	*/
	function quadToMatrix3d(srcW, srcH, dst) {
		const w = Math.max(1, srcW);
		const h = Math.max(1, srcH);
		const src = [
			{
				x: 0,
				y: 0
			},
			{
				x: w,
				y: 0
			},
			{
				x: w,
				y: h
			},
			{
				x: 0,
				y: h
			}
		];
		if (Math.abs(dst[0].y - dst[1].y) < .05 && Math.abs(dst[2].y - dst[3].y) < .05 && Math.abs(dst[0].x - dst[3].x) < .05 && Math.abs(dst[1].x - dst[2].x) < .05) {
			const rw = dst[1].x - dst[0].x;
			const rh = dst[3].y - dst[0].y;
			const sx = rw / w;
			const sy = rh / h;
			if (Math.abs(dst[0].x) < .05 && Math.abs(dst[0].y) < .05 && Math.abs(sx - 1) < 1e-4 && Math.abs(sy - 1) < 1e-4) return "matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)";
			return `translate3d(${dst[0].x.toFixed(3)}px,${dst[0].y.toFixed(3)}px,0) scale(${sx.toFixed(6)},${sy.toFixed(6)})`;
		}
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
		const hVec = solve8(A, b);
		if (!hVec) {
			const minX = Math.min(...dst.map((p) => p.x));
			const maxX = Math.max(...dst.map((p) => p.x));
			const minY = Math.min(...dst.map((p) => p.y));
			const maxY = Math.max(...dst.map((p) => p.y));
			return `translate3d(${minX.toFixed(2)}px,${minY.toFixed(2)}px,0) scale(${((maxX - minX) / w).toFixed(5)},${((maxY - minY) / h).toFixed(5)})`;
		}
		const [a, b1, c, d, e, f, g, h1] = hVec;
		return `matrix3d(${[
			a,
			d,
			0,
			g,
			b1,
			e,
			0,
			h1,
			0,
			0,
			1,
			0,
			c,
			f,
			0,
			1
		].map((v) => Math.abs(v) < 1e-10 ? "0" : v.toFixed(8)).join(",")})`;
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
	/** Transforms a quad in image pixel coordinates through an affine (translate + scale) plate transform. */
	function transformQuad(imgQuad, tx, ty, sx, sy) {
		return [
			{
				x: tx + imgQuad[0].x * sx,
				y: ty + imgQuad[0].y * sy
			},
			{
				x: tx + imgQuad[1].x * sx,
				y: ty + imgQuad[1].y * sy
			},
			{
				x: tx + imgQuad[2].x * sx,
				y: ty + imgQuad[2].y * sy
			},
			{
				x: tx + imgQuad[3].x * sx,
				y: ty + imgQuad[3].y * sy
			}
		];
	}
	//#endregion
	//#region work/antigravity/ag08-transition/src/core/types.ts
	var DEFAULT_TUNING = {
		speed: 1,
		arcIntensity: 1,
		cameraHeight: 0,
		dofStrength: 1,
		pushEnergy: 1
	};
	//#endregion
	//#region work/antigravity/ag08-transition/src/core/timeline.ts
	var OFFICE_CANVAS = {
		w: 1344,
		h: 756
	};
	/** Exact monitor rectangles in the 1344x756 office canvas */
	var OFFICE_SCREENS = {
		chen: {
			x: 468,
			y: 399,
			w: 113,
			h: 73
		},
		tang: {
			x: 738,
			y: 399,
			w: 115,
			h: 72
		}
	};
	var ROUTE_DURATIONS = {
		chen: {
			first: 3e3,
			daily: 680,
			drama: 1650,
			exit: 960
		},
		tang: {
			first: 3150,
			daily: 720,
			drama: 1700,
			exit: 1e3
		}
	};
	function clamp01(x) {
		return x < 0 ? 0 : x > 1 ? 1 : x;
	}
	function ramp(t, a, b) {
		return clamp01((t - a) / Math.max(1e-6, b - a));
	}
	function easeInOutCubic(x) {
		const t = clamp01(x);
		return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
	}
	function easeOutCubic(x) {
		return 1 - Math.pow(1 - clamp01(x), 3);
	}
	function easeInOutQuint(x) {
		const t = clamp01(x);
		return t < .5 ? 16 * t * t * t * t * t : 1 - Math.pow(-2 * t + 2, 5) / 2;
	}
	function easeOutQuart(x) {
		return 1 - Math.pow(1 - clamp01(x), 4);
	}
	function easeInQuad(x) {
		const t = clamp01(x);
		return t * t;
	}
	function smoothstep(x) {
		const t = clamp01(x);
		return t * t * (3 - 2 * t);
	}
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
		const q = toQuad(raw.desktopQuad);
		const minX = Math.min(q[0].x, q[3].x);
		const maxX = Math.max(q[1].x, q[2].x);
		const minY = Math.min(q[0].y, q[1].y);
		const maxY = Math.max(q[2].y, q[3].y);
		return {
			w: raw.w,
			h: raw.h,
			desktopQuad: q,
			screenRect: {
				x: minX,
				y: minY,
				w: maxX - minX,
				h: maxY - minY
			}
		};
	}
	var PLATES = {
		chen: {
			ots: buildPlateMeta(calibration_default.chenOtsPlate),
			pov: buildPlateMeta(calibration_default.chenPovPlate)
		},
		tang: {
			ots: buildPlateMeta(calibration_default.tangOtsPlate),
			pov: buildPlateMeta(calibration_default.tangPovPlate)
		}
	};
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
	/**
	* Pure deterministic cinematic transition evaluator (v2 — zero double-head, zero double-bezel, mouse-locked POV hand).
	*/
	function evaluateTransition(hero, phase, route, elapsedMs, viewW, viewH, tuning = DEFAULT_TUNING, lowPerfMode = false) {
		const w = Math.max(1, viewW);
		const h = Math.max(1, viewH);
		const isChen = hero === "chen";
		const sideSign = isChen ? -1 : 1;
		const screenOffice = OFFICE_SCREENS[hero];
		const otsMeta = PLATES[hero].ots;
		const povMeta = PLATES[hero].pov;
		const dofMult = lowPerfMode ? 0 : tuning.dofStrength;
		const arcMult = tuning.arcIntensity;
		const heightOffsetPx = tuning.cameraHeight * h * .05;
		const restFocusX = isChen ? 625 : 719;
		const restFocusY = 398;
		const restOffice = computeClampedCover(OFFICE_CANVAS.w, OFFICE_CANVAS.h, w, h, restFocusX, restFocusY, 1);
		const restMonitorRect = {
			x: restOffice.tx + screenOffice.x * restOffice.scale,
			y: restOffice.ty + screenOffice.y * restOffice.scale,
			w: screenOffice.w * restOffice.scale,
			h: screenOffice.h * restOffice.scale
		};
		if (phase === "office") {
			const restQuad = rectToQuad(restMonitorRect);
			return {
				activeShotId: "idle-office",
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
				otsTransform: "none",
				otsBlurPx: 0,
				povVisible: false,
				povOpacity: 0,
				povTransform: "none",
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
				comicVisible: false,
				comicEyeX: 0,
				comicEyeScale: 1,
				comicEyeTopPct: -20,
				comicGlintOpacity: 0,
				comicHandX: 0,
				comicHandScale: 1,
				comicPressed: false,
				comicBurstOpacity: 0,
				comicBurstScale: .5,
				comicSnapOpacity: 0,
				desktopTransform: quadToMatrix3d(w, h, restQuad),
				desktopClipPath: "none",
				desktopZIndex: 20,
				desktopInteractive: false,
				desktopOpacity: 1,
				vignetteOpacity: 0,
				officeMonitorRect: restMonitorRect
			};
		}
		if (phase === "desktop") return {
			activeShotId: "idle-desktop",
			progress: 1,
			officeVisible: false,
			officeOpacity: 0,
			officeTransform: "none",
			officeBlurPx: 0,
			heroSeatVisible: false,
			heroSeatOpacity: 0,
			heroSeatTransform: "none",
			heroSeatBlurPx: 0,
			otsVisible: false,
			otsOpacity: 0,
			otsTransform: "none",
			otsBlurPx: 0,
			povVisible: false,
			povOpacity: 0,
			povTransform: "none",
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
			comicVisible: false,
			comicEyeX: 0,
			comicEyeScale: 1,
			comicEyeTopPct: -20,
			comicGlintOpacity: 0,
			comicHandX: 0,
			comicHandScale: 1,
			comicPressed: false,
			comicBurstOpacity: 0,
			comicBurstScale: .5,
			comicSnapOpacity: 0,
			desktopTransform: "matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)",
			desktopClipPath: "none",
			desktopZIndex: 20,
			desktopInteractive: true,
			desktopOpacity: 1,
			vignetteOpacity: 0,
			officeMonitorRect: restMonitorRect
		};
		const effectiveRoute = phase === "returning" ? "exit" : route;
		const dur = ROUTE_DURATIONS[hero][effectiveRoute];
		const t = Math.min(dur, Math.max(0, elapsedMs));
		const progress = clamp01(t / dur);
		const nt = t / (dur / ROUTE_DURATIONS.chen[effectiveRoute]);
		function computePov(dolly, extraY = 0) {
			const initFocusX = povMeta.screenRect.x + povMeta.screenRect.w * .5;
			const initFocusY = povMeta.screenRect.y + povMeta.screenRect.h * .62;
			const init = computeClampedCover(povMeta.w, povMeta.h, w, h, initFocusX, initFocusY, 1.02);
			const r0x = init.tx + povMeta.screenRect.x * init.scale;
			const r0y = init.ty + povMeta.screenRect.y * init.scale + extraY;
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
			const mouseImgX = isChen ? 1326 : 1018;
			const mouseImgY = isChen ? 856 : 716;
			return {
				transform: `translate3d(${tx.toFixed(2)}px,${ty.toFixed(2)}px,0) scale(${sx.toFixed(6)},${sy.toFixed(6)})`,
				quad: rectToQuad({
					x: rx,
					y: ry,
					w: rw,
					h: rh
				}),
				mouseViewportPos: {
					x: tx + mouseImgX * sx,
					y: ty + mouseImgY * sy
				}
			};
		}
		function computeOts(u) {
			const e = isChen ? easeInOutCubic(u) : easeInOutQuint(u);
			const zoom = 1.02 + .64 * tuning.pushEnergy * e;
			const monCx = (otsMeta.desktopQuad[0].x + otsMeta.desktopQuad[1].x + otsMeta.desktopQuad[2].x + otsMeta.desktopQuad[3].x) / 4;
			const monCy = (otsMeta.desktopQuad[0].y + otsMeta.desktopQuad[1].y + otsMeta.desktopQuad[2].y + otsMeta.desktopQuad[3].y) / 4;
			const startX = isChen ? 660 : 684;
			const startY = 390 + heightOffsetPx * .25;
			const endX = monCx + (isChen ? -6 : 6);
			const endY = monCy + 22 + heightOffsetPx * .12;
			const fx = startX + (endX - startX) * e;
			const fy = startY + (endY - startY) * e;
			const cov = computeClampedCover(otsMeta.w, otsMeta.h, w, h, fx, fy, zoom);
			const quad = transformQuad(otsMeta.desktopQuad, cov.tx, cov.ty, cov.scale, cov.scale);
			return {
				transform: `translate3d(${cov.tx.toFixed(2)}px,${cov.ty.toFixed(2)}px,0) scale(${cov.scale.toFixed(6)})`,
				quad
			};
		}
		function computeOfficeApproach(u, maxZoom = 2.15) {
			const e = isChen ? easeInQuad(u) * .45 + easeInOutCubic(u) * .55 : easeInOutCubic(u);
			const zoom = 1 + (maxZoom - 1) * e * tuning.pushEnergy;
			const targetX = isChen ? 516 + 18 * arcMult : 802 - 18 * arcMult;
			const targetY = 440 + heightOffsetPx * .22;
			const lateralArc = Math.sin(Math.PI * e) * (isChen ? 32 : -32) * arcMult;
			const fx = restFocusX + (targetX - restFocusX) * e + lateralArc;
			const fy = restFocusY + (targetY - restFocusY) * e;
			const cov = computeClampedCover(OFFICE_CANVAS.w, OFFICE_CANVAS.h, w, h, fx, fy, zoom);
			const bankDeg = Math.sin(Math.PI * e) * (isChen ? -1 : .95) * arcMult;
			const monQuad = rectToQuad({
				x: cov.tx + screenOffice.x * cov.scale,
				y: cov.ty + screenOffice.y * cov.scale,
				w: screenOffice.w * cov.scale,
				h: screenOffice.h * cov.scale
			});
			const lean = easeOutCubic(ramp(u, 0, .34));
			const pExtraScale = 1 + .28 * e * tuning.pushEnergy;
			const pShiftX = sideSign * (118 * e * arcMult) * cov.scale;
			const pShiftY = (6 * lean + 36 * e) * cov.scale;
			const seatCx = isChen ? 462 : 852;
			const seatCy = 520;
			const px = cov.tx + seatCx * cov.scale;
			const py = cov.ty + seatCy * cov.scale;
			const heroScale = cov.scale * pExtraScale;
			const heroTx = px + pShiftX - seatCx * heroScale;
			const heroTy = py + pShiftY - seatCy * heroScale;
			return {
				officeTransform: `translate3d(${cov.tx.toFixed(2)}px,${cov.ty.toFixed(2)}px,0) scale(${cov.scale.toFixed(6)}) rotate(${bankDeg.toFixed(3)}deg)`,
				heroTransform: `translate3d(${heroTx.toFixed(2)}px,${heroTy.toFixed(2)}px,0) scale(${heroScale.toFixed(6)}) rotate(${(bankDeg * 1.1 - sideSign * lean * 1.3).toFixed(3)}deg)`,
				officeBlurPx: Math.min(7, 3.6 * e * dofMult),
				heroBlurPx: Math.min(9, 4 * Math.max(0, e - .35) * dofMult),
				monQuad
			};
		}
		function computeLensWipe(p, reverse = false) {
			const u = reverse ? 1 - p : p;
			const e = easeInOutCubic(u);
			const startX = isChen ? 34 : -34;
			const xPct = startX + ((isChen ? -82 : 82) - startX) * e * (.88 + .12 * arcMult);
			const yPct = 10 + 14 * easeInQuad(e) + tuning.cameraHeight * 5;
			const scale = 1.65 + .55 * easeOutCubic(e);
			const swayDeg = isChen ? -2 * Math.sin(Math.PI * e) : 3.2 * Math.sin(Math.PI * e * 1.15);
			const alpha = Math.sin(Math.PI * clamp01(u)) ** .75 * .94;
			const blurPx = (5.5 + 6.5 * Math.sin(Math.PI * e)) * Math.max(.45, dofMult);
			return {
				visible: alpha > .015,
				opacity: alpha,
				transform: `translate3d(${xPct.toFixed(2)}%,${yPct.toFixed(2)}%,0) scale(${scale.toFixed(4)}) rotate(${swayDeg.toFixed(3)}deg)`,
				blurPx
			};
		}
		if (effectiveRoute === "first") {
			const officeApp = computeOfficeApproach(ramp(nt, 0, 640), 2.12);
			const officeOpacity = 1 - smoothstep(ramp(nt, 540, 640));
			const heroSeatOpacity = 1 - smoothstep(ramp(nt, 490, 590));
			const wipe = computeLensWipe(ramp(nt, 430, 730), false);
			const otsOpacity = smoothstep(ramp(nt, 540, 650)) * (1 - smoothstep(ramp(nt, 1430, 1465)));
			const ots = computeOts(ramp(nt, 560, 1455));
			const otsBlurPx = (1 - smoothstep(ramp(nt, 560, 740))) * 1.8 * dofMult;
			const povFadeIn = smoothstep(ramp(nt, 1430, 1465));
			const dollyRaw = ramp(nt, 2020, 3e3);
			const dolly = isChen ? easeInOutCubic(dollyRaw) : easeInOutQuint(dollyRaw);
			const pov = computePov(dolly, heightOffsetPx * (1 - dolly) * .35);
			const povOpacity = povFadeIn * (1 - ramp(nt, 2945, 3e3));
			const handIn = easeOutQuart(ramp(nt, 1480, 1690));
			const clickDip = Math.sin(Math.PI * ramp(nt, 1720, 1850));
			const handFadeOut = 1 - smoothstep(ramp(nt, 2120, 2380));
			const handOpacity = smoothstep(ramp(nt, 1460, 1580)) * handFadeOut;
			const baseTx = isChen ? 3.2 : -1.5;
			const baseTy = isChen ? 14.5 : 15.5;
			const handTxPct = baseTx + (1 - handIn) * 10;
			const handTyPct = baseTy + (1 - handIn) * 12 + clickDip * 1.5;
			const handScale = (isChen ? .72 : .74) + clickDip * .014;
			const handRot = (1 - handIn) * 4 - clickDip * 1.6;
			const clickRingOpacity = Math.sin(Math.PI * ramp(nt, 1720, 1980)) * .88;
			let desktopQuad;
			if (nt < 540) desktopQuad = officeApp.monQuad;
			else if (nt < 650) desktopQuad = lerpQuad(officeApp.monQuad, ots.quad, smoothstep(ramp(nt, 540, 650)));
			else if (nt < 1430) desktopQuad = ots.quad;
			else if (nt < 1465) desktopQuad = lerpQuad(ots.quad, pov.quad, smoothstep(ramp(nt, 1430, 1465)));
			else desktopQuad = pov.quad;
			const activeShotId = nt < 590 ? "approach" : nt < 1445 ? "ots" : nt < 2030 ? "pov" : "enter";
			const vignetteOpacity = .22 * Math.sin(Math.PI * clamp01(nt / 2850));
			return {
				activeShotId,
				progress,
				officeVisible: officeOpacity > .005,
				officeOpacity,
				officeTransform: officeApp.officeTransform,
				officeBlurPx: officeApp.officeBlurPx,
				heroSeatVisible: heroSeatOpacity > .005,
				heroSeatOpacity,
				heroSeatTransform: officeApp.heroTransform,
				heroSeatBlurPx: officeApp.heroBlurPx,
				otsVisible: otsOpacity > .005,
				otsOpacity,
				otsTransform: ots.transform,
				otsBlurPx,
				povVisible: povOpacity > .005,
				povOpacity,
				povTransform: pov.transform,
				povHandVisible: handOpacity > .005 && povOpacity > .005,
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
				comicBurstScale: .5,
				comicSnapOpacity: 0,
				desktopTransform: quadToMatrix3d(w, h, desktopQuad),
				desktopClipPath: "none",
				desktopZIndex: 20,
				desktopInteractive: false,
				desktopOpacity: 1,
				vignetteOpacity,
				officeMonitorRect: restMonitorRect
			};
		}
		if (effectiveRoute === "daily") {
			const officeApp = computeOfficeApproach(ramp(nt, 0, 200), 1.85);
			const officeOpacity = 1 - smoothstep(ramp(nt, 140, 200));
			const heroSeatOpacity = 1 - smoothstep(ramp(nt, 120, 180));
			const wipe = computeLensWipe(ramp(nt, 110, 235), false);
			const otsOpacity = smoothstep(ramp(nt, 145, 200)) * (1 - smoothstep(ramp(nt, 315, 365)));
			const ots = computeOts(.42 + .58 * ramp(nt, 145, 360));
			const povFadeIn = smoothstep(ramp(nt, 315, 365));
			const pov = computePov(.22 + .78 * easeOutCubic(ramp(nt, 325, 680)));
			const povOpacity = povFadeIn * (1 - ramp(nt, 650, 680));
			let desktopQuad;
			if (nt < 145) desktopQuad = officeApp.monQuad;
			else if (nt < 200) desktopQuad = lerpQuad(officeApp.monQuad, ots.quad, smoothstep(ramp(nt, 145, 200)));
			else if (nt < 315) desktopQuad = ots.quad;
			else if (nt < 365) desktopQuad = lerpQuad(ots.quad, pov.quad, smoothstep(ramp(nt, 315, 365)));
			else desktopQuad = pov.quad;
			return {
				activeShotId: nt < 180 ? "snap" : nt < 340 ? "brush" : "enter",
				progress,
				officeVisible: officeOpacity > .005,
				officeOpacity,
				officeTransform: officeApp.officeTransform,
				officeBlurPx: officeApp.officeBlurPx * .75,
				heroSeatVisible: heroSeatOpacity > .005,
				heroSeatOpacity,
				heroSeatTransform: officeApp.heroTransform,
				heroSeatBlurPx: officeApp.heroBlurPx,
				otsVisible: otsOpacity > .005,
				otsOpacity,
				otsTransform: ots.transform,
				otsBlurPx: 0,
				povVisible: povOpacity > .005,
				povOpacity,
				povTransform: pov.transform,
				povHandVisible: false,
				povHandOpacity: 0,
				povHandTransform: "none",
				povClickRingOpacity: 0,
				povClickRingPos: {
					x: 0,
					y: 0
				},
				shoulderFgVisible: wipe.visible,
				shoulderFgOpacity: wipe.opacity * .85,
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
				comicBurstScale: .5,
				comicSnapOpacity: 0,
				desktopTransform: quadToMatrix3d(w, h, desktopQuad),
				desktopClipPath: "none",
				desktopZIndex: 20,
				desktopInteractive: false,
				desktopOpacity: 1,
				vignetteOpacity: .14 * Math.sin(Math.PI * progress),
				officeMonitorRect: restMonitorRect
			};
		}
		if (effectiveRoute === "drama") {
			const officeApp = computeOfficeApproach(ramp(nt, 0, 210), 1.68);
			const officeOpacity = nt < 220 ? 1 : 0;
			const heroSeatOpacity = nt < 220 ? 1 : 0;
			const comicVisible = nt >= 140 && nt < 940;
			const pageIn = easeOutCubic(ramp(nt, 140, 265));
			const splitIn = easeOutCubic(ramp(nt, 295, 455));
			const pageOut = easeInOutCubic(ramp(nt, 820, 940));
			const pressMs = nt - 560;
			const shock = Math.sin(Math.PI * ramp(pressMs, 0, 95));
			const comicEyeX = isChen ? 100 * (pageIn - 1) - 108 * pageOut : 100 * (1 - pageIn) + 108 * pageOut;
			const comicHandX = isChen ? 100 * (1 - splitIn) + 108 * pageOut : -100 * (1 - splitIn) - 108 * pageOut;
			const comicEyeScale = 1.02 + .16 * ramp(nt, 140, 830) + .025 * shock;
			const comicHandScale = 1.05 + .06 * splitIn + .036 * shock;
			const comicGlintOpacity = Math.sin(Math.PI * ramp(nt, 200, 520));
			const otsOpacity = smoothstep(ramp(nt, 820, 890)) * (1 - smoothstep(ramp(nt, 1220, 1285)));
			const ots = computeOts(.24 + .76 * ramp(nt, 830, 1280));
			const povFadeIn = smoothstep(ramp(nt, 1220, 1285));
			const pov = computePov(.18 + .82 * easeOutQuart(ramp(nt, 1245, 1650)));
			const povOpacity = povFadeIn * (1 - ramp(nt, 1620, 1650));
			let desktopQuad;
			if (nt < 820) desktopQuad = officeApp.monQuad;
			else if (nt < 1220) desktopQuad = ots.quad;
			else if (nt < 1285) desktopQuad = lerpQuad(ots.quad, pov.quad, smoothstep(ramp(nt, 1220, 1285)));
			else desktopQuad = pov.quad;
			return {
				activeShotId: nt < 170 ? "alert" : nt < 895 ? "comic" : nt < 1255 ? "ots" : "enter",
				progress,
				officeVisible: officeOpacity > .005,
				officeOpacity,
				officeTransform: officeApp.officeTransform,
				officeBlurPx: officeApp.officeBlurPx,
				heroSeatVisible: heroSeatOpacity > .005,
				heroSeatOpacity,
				heroSeatTransform: officeApp.heroTransform,
				heroSeatBlurPx: officeApp.heroBlurPx,
				otsVisible: otsOpacity > .005,
				otsOpacity,
				otsTransform: ots.transform,
				otsBlurPx: 0,
				povVisible: povOpacity > .005,
				povOpacity,
				povTransform: pov.transform,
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
				comicVisible,
				comicEyeX,
				comicEyeScale,
				comicEyeTopPct: -19 - 10 * splitIn,
				comicGlintOpacity,
				comicHandX,
				comicHandScale,
				comicPressed: pressMs >= 0,
				comicBurstOpacity: 1 - ramp(pressMs, 20, 160),
				comicBurstScale: .45 + easeOutCubic(ramp(pressMs, 0, 150)) * .75,
				comicSnapOpacity: 1 - pageOut,
				desktopTransform: quadToMatrix3d(w, h, desktopQuad),
				desktopClipPath: "none",
				desktopZIndex: 20,
				desktopInteractive: false,
				desktopOpacity: 1,
				vignetteOpacity: .25 * Math.sin(Math.PI * progress),
				officeMonitorRect: restMonitorRect
			};
		}
		const pov = computePov(1 - easeInOutCubic(ramp(nt, 0, 355)));
		const povOpacity = (1 - smoothstep(ramp(nt, 320, 380))) * smoothstep(ramp(nt, 0, 30));
		const otsOpacity = smoothstep(ramp(nt, 320, 380)) * (1 - smoothstep(ramp(nt, 635, 705)));
		const ots = computeOts(1 - ramp(nt, 325, 695));
		const wipe = computeLensWipe(ramp(nt, 570, 760), true);
		const officeApp = computeOfficeApproach(1 - easeOutCubic(ramp(nt, 620, 960)), 2.02);
		const officeOpacity = smoothstep(ramp(nt, 635, 710));
		const heroSeatOpacity = smoothstep(ramp(nt, 665, 750));
		let desktopQuad;
		if (nt < 320) desktopQuad = pov.quad;
		else if (nt < 380) desktopQuad = lerpQuad(pov.quad, ots.quad, smoothstep(ramp(nt, 320, 380)));
		else if (nt < 635) desktopQuad = ots.quad;
		else if (nt < 710) desktopQuad = lerpQuad(ots.quad, officeApp.monQuad, smoothstep(ramp(nt, 635, 710)));
		else desktopQuad = officeApp.monQuad;
		return {
			activeShotId: nt < 350 ? "pull" : nt < 670 ? "otsBack" : "office",
			progress,
			officeVisible: officeOpacity > .005,
			officeOpacity,
			officeTransform: officeApp.officeTransform,
			officeBlurPx: officeApp.officeBlurPx,
			heroSeatVisible: heroSeatOpacity > .005,
			heroSeatOpacity,
			heroSeatTransform: officeApp.heroTransform,
			heroSeatBlurPx: officeApp.heroBlurPx,
			otsVisible: otsOpacity > .005,
			otsOpacity,
			otsTransform: ots.transform,
			otsBlurPx: 0,
			povVisible: povOpacity > .005,
			povOpacity,
			povTransform: pov.transform,
			povHandVisible: false,
			povHandOpacity: 0,
			povHandTransform: "none",
			povClickRingOpacity: 0,
			povClickRingPos: {
				x: 0,
				y: 0
			},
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
			comicBurstScale: .5,
			comicSnapOpacity: 0,
			desktopTransform: quadToMatrix3d(w, h, desktopQuad),
			desktopClipPath: "none",
			desktopZIndex: 20,
			desktopInteractive: false,
			desktopOpacity: 1,
			vignetteOpacity: .18 * Math.sin(Math.PI * progress),
			officeMonitorRect: restMonitorRect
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
	//#region work/antigravity/ag06/integration/shoulder/host.js
	var base = new URL(".", document.currentScript.src);
	var audio = new TransitionAudioPlayer();
	var seats = {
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
	var plates = [
		"ots-plate",
		"pov-plate",
		"pov-hand",
		"shoulder-fg"
	];
	var loaded = /* @__PURE__ */ new Map();
	var current = null;
	function prepare(hero) {
		if (!loaded.has(hero)) {
			const images = [
				...plates.map((id) => hero + "-" + id + ".png"),
				"../assets/office.jpg",
				"../assets/xiangjiang.png",
				...Object.keys(seats).map((id) => "../assets/seat-" + id + ".png")
			].map((name) => {
				const img = new Image();
				img.src = new URL(name, base).href;
				return img;
			});
			loaded.set(hero, Promise.all(images.map((i) => i.decode())).then(() => images, () => null));
		}
		return loaded.get(hero);
	}
	function layer(parent, name, z, size, extra = "") {
		const el = document.createElement("div");
		const dims = size ? "width:" + size.w + "px;height:" + size.h + "px;" : "width:100%;height:100%;";
		el.style.cssText = "position:absolute;top:0;left:0;transform-origin:0 0;pointer-events:none;z-index:" + z + ";" + dims + extra;
		el.dataset.testid = name;
		parent.append(el);
		return el;
	}
	function image(parent, src, box) {
		const el = new Image();
		el.alt = "";
		el.draggable = false;
		el.src = new URL(src, base).href;
		const [x, y, w, h] = box || [0, 0];
		const size = box ? "width:" + w + "px;height:" + h + "px;" : "width:100%;height:100%;object-fit:cover;";
		el.style.cssText = "display:block;position:absolute;left:" + x + "px;top:" + y + "px;" + size;
		parent.append(el);
		return el;
	}
	function plane(el, visible, opacity, transform, blur = 0) {
		const s = el.style;
		s.display = visible ? "block" : "none";
		if (!visible) return;
		s.opacity = opacity;
		s.transform = transform;
		s.filter = blur > .1 ? "blur(" + blur.toFixed(2) + "px)" : "";
	}
	function mount(s) {
		const { hero, route, container, desktop } = s;
		const peer = hero === "chen" ? "tang" : "chen";
		const screen = OFFICE_SCREENS[peer];
		const shell = s.stage = layer(container, "ag08-stage", 0, null, "overflow:hidden;isolation:isolate;background:#e4e8e3;");
		const stage = layer(shell, "camera", 0, null, "background:#17273c;");
		stage.inert = true;
		shell.dataset.hero = hero;
		shell.dataset.route = route;
		stage.setAttribute("aria-hidden", "true");
		const back = layer(stage, "layer-office-back", 10, OFFICE_CANVAS);
		image(back, "../assets/office.jpg");
		image(back, "../assets/xiangjiang.png", [
			screen.x,
			screen.y,
			screen.w,
			screen.h
		]);
		for (const id of [
			"su",
			"xu",
			peer
		]) image(back, "../assets/seat-" + id + ".png", seats[id]);
		const portal = layer(stage, "layer-live-desktop", 20, null, "overflow:hidden;backface-visibility:hidden;");
		portal.append(desktop);
		const front = layer(stage, "layer-office-hero", 28, OFFICE_CANVAS);
		image(front, "../assets/seat-" + hero + ".png", seats[hero]);
		const ots = layer(stage, "layer-ots-plate", 30, PLATES[hero].ots);
		image(ots, hero + "-ots-plate.png");
		const pov = layer(stage, "layer-pov-plate", 31, PLATES[hero].pov);
		image(pov, hero + "-pov-plate.png");
		const hand = layer(pov, "layer-pov-hand", 1, null, "transform-origin:100% 100%;");
		image(hand, hero + "-pov-hand.png");
		const ring = layer(stage, "click-ring", 34, {
			w: 56,
			h: 56
		}, "border-radius:50%;border:2.5px solid #fff8d2ea;box-shadow:0 0 14px #fbbf248c;");
		const shoulder = layer(stage, "layer-shoulder-fg", 40, null, "transform-origin:" + (hero === "chen" ? "22%" : "78%") + " 76%;");
		image(shoulder, hero + "-shoulder-fg.png");
		const edge = layer(stage, "vignette", 60, null, "background:radial-gradient(ellipse at center,transparent 48%,rgba(8,17,32,.78) 100%);");
		const office = document.querySelector("#living[data-living=\"ready\"] canvas");
		let still;
		if (office?.width && office.height) {
			const snapshot = document.createElement("canvas");
			snapshot.width = office.width;
			snapshot.height = office.height;
			const ctx = snapshot.getContext("2d");
			if (ctx) {
				ctx.drawImage(office, 0, 0);
				still = layer(stage, "office-handoff", 61, OFFICE_CANVAS);
				snapshot.style.cssText = "display:block;width:100%;height:100%";
				still.append(snapshot);
			}
		}
		const phase = route === "exit" ? "returning" : "entering";
		return () => {
			const w = container.clientWidth, h = container.clientHeight;
			const f = evaluateTransition(hero, phase, route, s.ms, w, h);
			shell.dataset.shot = f.activeShotId;
			plane(back, f.officeVisible, f.officeOpacity, f.officeTransform, f.officeBlurPx);
			plane(portal, true, f.desktopOpacity, f.desktopTransform);
			plane(front, f.heroSeatVisible, f.heroSeatOpacity, f.heroSeatTransform, f.heroSeatBlurPx);
			plane(ots, f.otsVisible, f.otsOpacity, f.otsTransform, f.otsBlurPx);
			plane(pov, f.povVisible, f.povOpacity, f.povTransform);
			plane(hand, f.povHandVisible, f.povHandOpacity, f.povHandTransform);
			plane(shoulder, f.shoulderFgVisible, f.shoulderFgOpacity, f.shoulderFgTransform, f.shoulderFgBlurPx);
			const click = f.povClickRingOpacity;
			plane(ring, click > .01, click, "translate(-50%,-50%) scale(" + (.65 + (1 - click) * .75) + ")");
			ring.style.left = f.povClickRingPos.x + "px";
			ring.style.top = f.povClickRingPos.y + "px";
			edge.style.opacity = f.vignetteOpacity;
			const nearDesk = route === "exit" ? ROUTE_DURATIONS[hero].exit - s.ms : s.ms;
			if (still) {
				const alpha = Math.max(0, 1 - nearDesk / (route === "daily" ? 65 : 135));
				plane(still, alpha > 0, alpha, f.officeTransform);
			} else if (route !== "exit") shell.style.opacity = Math.min(1, s.ms / (route === "first" ? 100 : 55));
			const blend = Math.max(0, 1 - nearDesk / (route === "first" ? 380 : route === "daily" ? 145 : 255));
			if (blend > 0 && w && h) {
				const { w: ow, h: oh } = OFFICE_CANVAS;
				const cover = Math.max(w / ow, h / oh), fit = Math.min(w / ow, h / oh);
				const tx = Math.min(0, Math.max(w - ow * cover, w / 2 - (hero === "chen" ? 625 : 719) * cover));
				const ty = Math.min(0, Math.max(h - oh * cover, h / 2 - 398 * cover));
				const t = blend * blend * (3 - 2 * blend);
				const ratio = fit / cover;
				const x = ((w - ow * fit) / 2 - tx * ratio) * t;
				const y = ((h - oh * fit) / 2 - ty * ratio) * t;
				stage.style.transform = "translate3d(" + x + "px," + y + "px,0) scale(" + (1 + (ratio - 1) * t) + ")";
			} else stage.style.transform = "";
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
		if (notify) s.onDone?.();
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
			ms: 0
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
		const wasPaused = s.paused, wasQuiet = s.quiet;
		s.quiet = quiet ?? s.quiet;
		s.paused = paused ?? s.paused;
		if (s.paused) {
			cancelAnimationFrame(s.frame);
			audio.stop();
		} else if (wasPaused) run(s);
		else if (s.quiet !== wasQuiet) sound(s);
	}
	window.Shoulder24 = {
		play,
		sync,
		skip: () => finish(true),
		cancel: () => finish(false),
		preload: (hero) => prepare(hero).then(Boolean)
	};
	//#endregion
})();
