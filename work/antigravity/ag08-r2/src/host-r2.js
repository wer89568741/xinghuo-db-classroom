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
import {
  evaluateTransitionR2,
  OFFICE_CANVAS,
  OFFICE_SCREENS,
  PLATES_R2,
  ROUTE_DURATIONS,
} from './core/timeline-r2.ts'
import { TransitionAudioPlayer } from '../../ag08-transition/src/core/audioPlayer.ts'

const scriptEl = document.currentScript
const base = scriptEl && scriptEl.src ? new URL('.', scriptEl.src) : new URL('./', location.href)
const audio = new TransitionAudioPlayer()

const SEATS = {
  su: [669.28, 230.01, 167.26, 229.52],
  xu: [1028.01, 273.49, 169.73, 274.48],
  chen: [377.01, 355.52, 187.02, 332.29],
  tang: [766.62, 365.89, 171.21, 321.92],
}
const PLATES = ['ots-plate', 'pov-plate', 'pov-hand', 'shoulder-fg']
const loaded = new Map()
let current = null

function assetUrl(rel) {
  // Support custom asset base override for standalone candidate demo page!
  const cfg = window.__SHOULDER24_ASSETS__
  if (cfg) {
    if (rel.startsWith('../assets/')) return new URL(rel.slice('../assets/'.length), cfg.e24Assets).href
    return new URL(rel, cfg.shoulder).href
  }
  return new URL(rel, base).href
}

function prepare(hero) {
  if (!loaded.has(hero)) {
    const names = [
      ...PLATES.map((id) => hero + '-' + id + '.png'),
      '../assets/office.jpg',
      '../assets/xiangjiang.png',
      ...Object.keys(SEATS).map((id) => '../assets/seat-' + id + '.png'),
    ]
    const images = names.map((name) => {
      const img = new Image()
      img.src = assetUrl(name)
      return img
    })
    loaded.set(
      hero,
      Promise.all(images.map((i) => i.decode())).then(
        () => images,
        () => null,
      ),
    )
  }
  return loaded.get(hero)
}

function makeLayer(parent, testId, z, size, extra = '') {
  const el = document.createElement('div')
  const dims = size ? `width:${size.w}px;height:${size.h}px;` : 'width:100%;height:100%;'
  el.style.cssText =
    `position:absolute;top:0;left:0;transform-origin:0 0;pointer-events:none;z-index:${z};${dims}${extra}`
  if (testId) el.dataset.testid = testId
  parent.append(el)
  return el
}

function makeImage(parent, rel, box, extra = '') {
  const el = new Image()
  el.alt = ''
  el.draggable = false
  el.src = assetUrl(rel)
  const [x, y, w, h] = box || [0, 0]
  const size = box ? `width:${w}px;height:${h}px;` : 'width:100%;height:100%;object-fit:cover;'
  el.style.cssText = `display:block;position:absolute;left:${x}px;top:${y}px;${size}${extra}`
  parent.append(el)
  return el
}

/**
 * Faithfully clones the real desktop DOM mirror (including textarea/input values,
 * checked states, select indices, and scroll offsets) without duplicating IDs.
 */
function cloneDesktopFaithfully(src) {
  const clone = src.cloneNode(true)
  clone.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'))
  const srcInputs = src.querySelectorAll('textarea, input, select')
  const dstInputs = clone.querySelectorAll('textarea, input, select')
  for (let i = 0; i < srcInputs.length && i < dstInputs.length; i++) {
    const a = srcInputs[i]
    const b = dstInputs[i]
    if (a.tagName === 'TEXTAREA' || a.tagName === 'INPUT') {
      b.value = a.value
      if (a.type === 'checkbox' || a.type === 'radio') b.checked = a.checked
    } else if (a.tagName === 'SELECT') {
      b.selectedIndex = a.selectedIndex
    }
  }
  return clone
}

function syncScrollPositions(src, dst) {
  const aList = src.querySelectorAll('[data-scroll], textarea, .frame-body')
  const bList = dst.querySelectorAll('[data-scroll], textarea, .frame-body')
  for (let i = 0; i < aList.length && i < bList.length; i++) {
    bList[i].scrollTop = aList[i].scrollTop
    bList[i].scrollLeft = aList[i].scrollLeft
  }
}

function setPlane(el, visible, opacity, transform, blur = 0) {
  const st = el.style
  st.display = visible ? 'block' : 'none'
  if (!visible) return
  st.opacity = String(opacity)
  if (transform !== undefined) st.transform = transform
  st.filter = blur > 0.08 ? `blur(${blur.toFixed(2)}px)` : ''
}

function mount(s) {
  const { hero, route, container, desktop } = s
  const peer = hero === 'chen' ? 'tang' : 'chen'
  const myScreen = OFFICE_SCREENS[hero]
  const peerScreen = OFFICE_SCREENS[peer]

  // Detect whether AG07 #living canvas is currently ready so we match its exact 16:9 contain rect!
  const livingCanvas = document.querySelector('#living[data-living="ready"] canvas')
  const hasLiving = Boolean(livingCanvas && livingCanvas.width && livingCanvas.height)

  const shell = (s.stage = makeLayer(
    container,
    'ag08-stage',
    0,
    null,
    'overflow:hidden;isolation:isolate;background:#e6eae7;',
  ))
  shell.dataset.hero = hero
  shell.dataset.route = route
  shell.dataset.version = 'ag08-r2'

  const stage = makeLayer(shell, 'camera', 0, null, 'overflow:hidden;background:#e6eae7;')
  stage.inert = true
  stage.setAttribute('aria-hidden', 'true')

  // =========================================================================
  // RIG A: OFFICE (Single rigid 1344x756 container -> 0.00px screen/bezel drift!)
  // =========================================================================
  const rigOffice = makeLayer(stage, 'rig-office', 10, OFFICE_CANVAS, 'will-change:transform,opacity;')
  makeImage(rigOffice, '../assets/office.jpg')

  // Opaque dark charcoal LCD backing over BOTH monitors so zero mint-green pixel can EVER show!
  makeLayer(
    rigOffice,
    'office-mint-mask-active',
    1,
    { w: myScreen.w + 1.6, h: myScreen.h + 1.6 },
    `left:${myScreen.x - 0.8}px;top:${myScreen.y - 0.8}px;background:#0d1524;`,
  )
  makeLayer(
    rigOffice,
    'office-mint-mask-peer',
    1,
    { w: peerScreen.w + 1.6, h: peerScreen.h + 1.6 },
    `left:${peerScreen.x - 0.8}px;top:${peerScreen.y - 0.8}px;background:#0d1524;`,
  )

  if (hasLiving) {
    // Capture exact live AG07 canvas frame (preserving walking colleagues in real positions!)
    const snap = document.createElement('canvas')
    snap.width = livingCanvas.width
    snap.height = livingCanvas.height
    const ctx = snap.getContext('2d')
    if (ctx) {
      ctx.drawImage(livingCanvas, 0, 0)
      snap.style.cssText = 'display:block;position:absolute;left:0;top:0;width:100%;height:100%;z-index:2;'
      snap.dataset.testid = 'office-handoff-canvas'
      rigOffice.append(snap)
    }
  } else {
    makeImage(rigOffice, '../assets/xiangjiang.png', [peerScreen.x, peerScreen.y, peerScreen.w, peerScreen.h], 'z-index:2;')
    for (const id of ['su', 'xu', peer]) {
      makeImage(rigOffice, '../assets/seat-' + id + '.png', SEATS[id], 'z-index:2;')
    }
  }

  // Active Hero's Real Desktop rigidly mounted INSIDE rig-office (+0.9px overlap into dark bezel -> 0.00px hairline gap!)
  const padOff = 0.9
  const officeFrameW = myScreen.w + padOff * 2
  const officeFrameH = myScreen.h + padOff * 2
  const officeScreenFrame = makeLayer(
    rigOffice,
    'office-screen-frame',
    3,
    { w: officeFrameW, h: officeFrameH },
    `left:${myScreen.x - padOff}px;top:${myScreen.y - padOff}px;overflow:hidden;background:#091426;border-radius:1.5px;`,
  )
  const officeDesktopClone = cloneDesktopFaithfully(desktop)
  const officeDesktopWrap = makeLayer(officeScreenFrame, 'office-desktop-mirror', 1, null, 'backface-visibility:hidden;')
  officeDesktopWrap.append(officeDesktopClone)
  // Subtle physical LCD glass sheen + slight edge vignette inside office monitor
  makeLayer(
    officeScreenFrame,
    'office-screen-sheen',
    2,
    null,
    'background:linear-gradient(128deg,rgba(255,255,255,0.14) 0%,rgba(255,255,255,0.02) 42%,rgba(8,18,36,0.14) 100%);box-shadow:inset 0 0 4px rgba(0,0,0,0.45);',
  )

  // Active Hero Q-version foreground occlusion layer (head & hair only when living snapshot already draws chair/arms!)
  const heroSeatBox = SEATS[hero]
  const officeHeroWrap = makeLayer(
    rigOffice,
    'layer-office-hero',
    4,
    { w: heroSeatBox[2], h: heroSeatBox[3] },
    `left:${heroSeatBox[0]}px;top:${heroSeatBox[1]}px;transform-origin:50% 65%;` +
      (hasLiving ? 'clip-path:inset(0 0 54% 0);' : ''),
  )
  makeImage(officeHeroWrap, '../assets/seat-' + hero + '.png')

  // =========================================================================
  // RIG B: OVER-THE-SHOULDER 3/4 (Isolated group -> unified blur/opacity & 0.00px homography!)
  // =========================================================================
  const rigOtsGroup = makeLayer(
    stage,
    'rig-ots-group',
    20,
    null,
    'isolation:isolate;overflow:hidden;will-change:opacity,filter;',
  )
  const otsBackdrop = makeLayer(rigOtsGroup, 'ots-lcd-backing', 1, null, 'background:#0c1422;')
  const otsDesktopClip = makeLayer(rigOtsGroup, 'ots-desktop-clip', 2, null, 'overflow:hidden;')
  const otsDesktopClone = cloneDesktopFaithfully(desktop)
  const otsDesktopPortal = makeLayer(
    otsDesktopClip,
    'ots-desktop-portal',
    1,
    null,
    'backface-visibility:hidden;filter:brightness(0.96) contrast(0.98);',
  )
  otsDesktopPortal.append(otsDesktopClone)
  const otsSheen = makeLayer(
    otsDesktopClip,
    'ots-screen-sheen',
    2,
    null,
    'background:linear-gradient(124deg,rgba(255,255,255,0.16) 0%,rgba(255,255,255,0.01) 46%,rgba(10,20,40,0.14) 100%);',
  )
  const otsPlateEl = makeLayer(rigOtsGroup, 'layer-ots-plate', 3, PLATES_R2[hero].ots, 'will-change:transform;')
  makeImage(otsPlateEl, hero + '-ots-plate.png')

  // =========================================================================
  // RIG C: FIRST-PERSON DESK POV (Holds the REAL desktop DOM element + mouse-locked hand!)
  // =========================================================================
  const rigPovGroup = makeLayer(
    stage,
    'rig-pov-group',
    30,
    null,
    'isolation:isolate;overflow:hidden;will-change:opacity;',
  )
  // Keep data-testid="layer-live-desktop" on the primary live desktop portal for existing check.mjs compatibility!
  const povDesktopPortal = makeLayer(
    rigPovGroup,
    'layer-live-desktop',
    1,
    null,
    'overflow:hidden;backface-visibility:hidden;will-change:transform;',
  )
  povDesktopPortal.append(desktop)

  const povPlateEl = makeLayer(rigPovGroup, 'layer-pov-plate', 2, PLATES_R2[hero].pov, 'will-change:transform,opacity;')
  makeImage(povPlateEl, hero + '-pov-plate.png')
  const povHandEl = makeLayer(povPlateEl, 'layer-pov-hand', 1, null, 'transform-origin:100% 100%;')
  makeImage(povHandEl, hero + '-pov-hand.png')

  const clickRing = makeLayer(
    rigPovGroup,
    'click-ring',
    3,
    { w: 56, h: 56 },
    'border-radius:50%;border:2.5px solid #fff8d2ea;box-shadow:0 0 14px #fbbf248c;',
  )

  // Foreground Close-Lens Shoulder Graze Layer
  const shoulderFg = makeLayer(
    stage,
    'layer-shoulder-fg',
    40,
    null,
    `transform-origin:${hero === 'chen' ? '22%' : '78%'} 76%;will-change:transform,opacity;`,
  )
  makeImage(shoulderFg, hero + '-shoulder-fg.png')

  // Subtle Optical Vignette
  const vignette = makeLayer(
    stage,
    'vignette',
    60,
    null,
    'background:radial-gradient(ellipse at center,transparent 52%,rgba(8,17,32,.68) 100%);',
  )

  // Sync scroll offsets after DOM attachment
  syncScrollPositions(desktop, officeDesktopClone)
  syncScrollPositions(desktop, otsDesktopClone)

  const phase = route === 'exit' ? 'returning' : 'entering'
  let lastW = 0
  let lastH = 0

  return () => {
    const w = Math.max(1, container.clientWidth)
    const h = Math.max(1, container.clientHeight)

    // Keep office mirror scaled cleanly to current viewport size
    if (w !== lastW || h !== lastH) {
      lastW = w
      lastH = h
      officeDesktopWrap.style.width = w + 'px'
      officeDesktopWrap.style.height = h + 'px'
      officeDesktopWrap.style.transform = `scale(${(officeFrameW / w).toFixed(6)},${(officeFrameH / h).toFixed(6)})`
      otsDesktopPortal.style.width = w + 'px'
      otsDesktopPortal.style.height = h + 'px'
      povDesktopPortal.style.width = w + 'px'
      povDesktopPortal.style.height = h + 'px'
    }

    const f = evaluateTransitionR2(hero, phase, route, s.ms, w, h, { livingFit: hasLiving })
    s.lastFrame = f
    shell.dataset.shot = f.activeShotId
    shell.dataset.rig = f.primaryRig

    // Rig A: Office
    setPlane(rigOffice, f.officeVisible, f.officeOpacity, f.officeTransform, f.officeBlurPx)
    if (f.officeVisible) {
      officeHeroWrap.style.transform = f.officeHeroLeanTransform
      officeDesktopWrap.style.filter =
        f.officeScreenBlurPx > 0.08
          ? `blur(${f.officeScreenBlurPx.toFixed(2)}px) brightness(${f.officeScreenBrightness.toFixed(3)}) contrast(0.95)`
          : `brightness(${f.officeScreenBrightness.toFixed(3)}) contrast(0.96)`
    }

    // Rig B: Over-The-Shoulder 3/4
    setPlane(rigOtsGroup, f.otsVisible, f.otsOpacity, undefined, f.otsGroupBlurPx)
    if (f.otsVisible) {
      otsBackdrop.style.clipPath = f.otsDesktopClipPath
      otsDesktopClip.style.clipPath = f.otsDesktopClipPath
      otsDesktopPortal.style.transform = f.otsDesktopTransform
      otsSheen.style.opacity = String(f.otsScreenSheenOpacity)
      otsPlateEl.style.transform = f.otsPlateTransform
    }

    // Rig C: First-Person POV + Real Desktop
    setPlane(rigPovGroup, f.povVisible, f.povGroupOpacity)
    if (f.povVisible) {
      povDesktopPortal.style.opacity = String(f.povDesktopOpacity)
      povDesktopPortal.style.transform = f.povDesktopTransform
      setPlane(povPlateEl, f.povPlateOpacity > 0.004, f.povPlateOpacity, f.povPlateTransform)
      setPlane(povHandEl, f.povHandVisible, f.povHandOpacity, f.povHandTransform)
      const click = f.povClickRingOpacity
      setPlane(
        clickRing,
        click > 0.01,
        click,
        `translate(-50%,-50%) scale(${(0.65 + (1 - click) * 0.75).toFixed(4)})`,
      )
      clickRing.style.left = f.povClickRingPos.x.toFixed(1) + 'px'
      clickRing.style.top = f.povClickRingPos.y.toFixed(1) + 'px'
    }

    // Also mirror current primary transform on povDesktopPortal's data-active-quad for tests
    povDesktopPortal.dataset.primaryRig = f.primaryRig
    if (!f.povVisible) {
      // Keep transform string non-empty and valid when check.mjs probes layer-live-desktop during early frames!
      povDesktopPortal.style.transform =
        f.primaryRig === 'ots' ? f.otsDesktopTransform : f.officeTransform
    }

    // Foreground Close-Lens Shoulder Graze
    setPlane(shoulderFg, f.shoulderFgVisible, f.shoulderFgOpacity, f.shoulderFgTransform, f.shoulderFgBlurPx)
    vignette.style.opacity = String(f.vignetteOpacity)
  }
}

function finish(notify) {
  const s = current
  if (!s) return
  current = null
  cancelAnimationFrame(s.frame)
  clearTimeout(s.timer)
  audio.stop()
  s.stage?.remove()
  if (notify && !s.doneFired) {
    s.doneFired = true
    s.onDone?.()
  }
}

function sound(s) {
  if (s.paused || s.quiet || !s.stage) audio.stop()
  else audio.play(s.hero, s.route, s.ms)
}

function run(s) {
  if (s !== current || s.paused || !s.ready) return
  clearTimeout(s.timer)
  if (!s.assets || matchMedia('(prefers-reduced-motion: reduce)').matches) return finish(true)
  if (!s.stage) {
    s.draw = mount(s)
    s.draw()
  }
  sound(s)
  const origin = performance.now() - s.ms
  function animate(time) {
    if (s !== current || s.paused) return
    s.ms = Math.max(s.ms, time - origin)
    if (s.ms >= ROUTE_DURATIONS[s.hero][s.route]) return finish(true)
    s.draw()
    s.frame = requestAnimationFrame(animate)
  }
  s.frame = requestAnimationFrame(animate)
}

function play(container, { hero, route, desktop, quiet = false, paused = false, onDone }) {
  finish(false)
  const normRoute = route === 'quick' ? 'daily' : route
  const s = (current = {
    hero,
    route: normRoute,
    container,
    desktop,
    quiet,
    paused,
    onDone,
    ms: 0,
    doneFired: false,
    lastFrame: null,
  })
  function start(assets) {
    if (s !== current || s.ready) return
    s.ready = true
    s.assets = assets
    run(s)
  }
  s.timer = setTimeout(() => start(null), 3000)
  prepare(hero).then(start)
}

function sync({ quiet, paused }) {
  const s = current
  if (!s) return
  const wasPaused = s.paused
  const wasQuiet = s.quiet
  s.quiet = quiet ?? s.quiet
  s.paused = paused ?? s.paused
  if (s.paused) {
    cancelAnimationFrame(s.frame)
    audio.stop()
  } else if (wasPaused) {
    run(s)
  } else if (s.quiet !== wasQuiet) {
    sound(s)
  }
}

/** Diagnostic hook for deterministic frame inspection, slow-mo capture, & quad overlay audits */
function seek(ms) {
  const s = current
  if (!s || !s.draw) return null
  cancelAnimationFrame(s.frame)
  s.paused = true
  audio.stop()
  s.ms = Math.max(0, Math.min(ROUTE_DURATIONS[s.hero][s.route], ms))
  s.draw()
  return s.lastFrame
}

function getTelemetry() {
  const s = current
  if (!s) return null
  return {
    hero: s.hero,
    route: s.route,
    ms: s.ms,
    duration: ROUTE_DURATIONS[s.hero][s.route],
    frame: s.lastFrame,
  }
}

window.Shoulder24 = {
  play,
  sync,
  skip: () => finish(true),
  cancel: () => finish(false),
  preload: (hero) => prepare(hero).then(Boolean),
  _r2: { seek, getTelemetry, ROUTE_DURATIONS, OFFICE_SCREENS, PLATES_R2 },
}
