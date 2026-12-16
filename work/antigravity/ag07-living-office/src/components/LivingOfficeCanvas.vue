<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  CANVAS,
  CAST,
  CHARACTER_META,
  DOOR_RECT,
  SCREENS,
  SEAT_GEOMETRY,
  depthScale,
  isBehindDesk,
  type CharacterId,
} from '../navigation/officeMap'
import type { LoadedAssets } from '../assets/assetLoader'
import type { CharacterRuntime, LivingOfficeEngine } from '../behavior/officeEngine'
import {
  renderCoffeeMachineDetails,
  renderMonitorScreen,
  renderMorningSunlight,
  renderSteam,
  renderWindowClouds,
} from '../environment/ambientSystem'

const props = defineProps<{
  engine: LivingOfficeEngine
  assets: LoadedAssets
  /** Director Mode camera controls */
  cameraZoom?: number
  cameraFocus?: CharacterId | null
  isolatedActor?: CharacterId | null
  showAnchors?: boolean
}>()

const emit = defineEmits<{
  colleagueClick: [id: CharacterId]
  monitorClick: [hero: 'chen' | 'tang', rect: DOMRect | null]
  leaveNoteClick: [id: CharacterId]
}>()

const canvasRef = ref<HTMLCanvasElement | null>(null)
const hoveredTarget = ref<{ kind: 'actor' | 'monitor' | 'note'; id: string; label: string; x: number; y: number } | null>(null)

// Cached clickable hitboxes updated every render frame (in 1344x756 logical coordinates)
interface HitBox {
  kind: 'actor' | 'monitor' | 'note'
  id: string
  label: string
  x: number
  y: number
  w: number
  h: number
  z: number
}
let hitBoxes: HitBox[] = []
let rafId = 0
let lastTs = 0

/** Seated sprite center anchor on each desk so seated action sprites match seat-work.png head size & position pixel-accurately! */
const SEATED_SPRITE_ANCHOR: Record<CharacterId, { x: number; y: number; scale: number }> = {
  chen: { x: 454, y: 690, scale: 1.13 },
  tang: { x: 854, y: 688, scale: 1.13 },
  lu: { x: 584, y: 472, scale: 0.96 },
  su: { x: 752, y: 474, scale: 0.96 },
  xu: { x: 1126, y: 556, scale: 1.03 },
}

/** Eye blink coordinates in seat-work layer local ratio (for front-facing Lu, Su, Xu) */
const EYE_BLINK_GEO: Partial<Record<CharacterId, { rx1: number; ry1: number; rx2: number; ry2: number; rad: number }>> = {
  lu: { rx1: 0.21, ry1: 0.40, rx2: 0.54, ry2: 0.40, rad: 0.07 },
  su: { rx1: 0.51, ry1: 0.39, rx2: 0.77, ry2: 0.39, rad: 0.075 },
  xu: { rx1: 0.34, ry1: 0.34, rx2: 0.59, ry2: 0.35, rad: 0.065 },
}

/** Subtle typing hand/wrist region inside seat-work image (normalized 0..1) */
const TYPING_HAND_PATCH: Record<CharacterId, { cx: number; cy: number; rx: number; ry: number }> = {
  chen: { cx: 0.82, cy: 0.50, rx: 0.16, ry: 0.09 },
  tang: { cx: 0.14, cy: 0.49, rx: 0.16, ry: 0.09 },
  lu: { cx: 0.62, cy: 0.88, rx: 0.22, ry: 0.10 },
  su: { cx: 0.36, cy: 0.88, rx: 0.18, ry: 0.10 },
  xu: { cx: 0.14, cy: 0.67, rx: 0.22, ry: 0.09 },
}

function getCameraTransform(): { scale: number; tx: number; ty: number } {
  const zoom = props.cameraZoom ?? 1
  if (zoom <= 1.01 || !props.cameraFocus) {
    return { scale: 1, tx: 0, ty: 0 }
  }
  const actor = props.engine.state.actors[props.cameraFocus]
  let fx = CANVAS.w / 2
  let fy = CANVAS.h / 2
  if (actor) {
    if (actor.pose.coordMode === 'standing_sprite') {
      fx = actor.pos.x
      fy = actor.pos.y - 115 * depthScale(actor.pos.y)
    } else {
      const seat = props.assets.characters[actor.id].seated.work.rect
      fx = seat.x + seat.w * 0.5
      fy = seat.y + seat.h * 0.46
    }
  }
  const tx = CANVAS.w / 2 - fx * zoom
  const ty = CANVAS.h / 2 - fy * zoom
  // Clamp softly so camera stays mostly inside office bounds
  const minTx = CANVAS.w - CANVAS.w * zoom
  const minTy = CANVAS.h - CANVAS.h * zoom
  return {
    scale: zoom,
    tx: Math.max(minTx, Math.min(0, tx)),
    ty: Math.max(minTy, Math.min(0, ty)),
  }
}

function drawChair(ctx: CanvasRenderingContext2D, id: CharacterId, slideFactor: number): void {
  const ch = props.assets.chairs[id]
  const geom = SEAT_GEOMETRY[id]
  const dx = geom.chairSlide.dx * slideFactor
  const dy = geom.chairSlide.dy * slideFactor
  const rot = (geom.chairSlide.rotDeg * slideFactor * Math.PI) / 180

  ctx.save()
  const cx = ch.rect.x + ch.rect.w * 0.5 + dx
  const cy = ch.rect.y + ch.rect.h * 0.6 + dy
  ctx.translate(cx, cy)
  if (Math.abs(rot) > 0.001) ctx.rotate(rot)
  ctx.drawImage(ch.img, -ch.rect.w * 0.5, -ch.rect.h * 0.6, ch.rect.w, ch.rect.h)
  ctx.restore()
}

function drawSeatedActor(ctx: CanvasRenderingContext2D, a: CharacterRuntime, time: number): void {
  const assets = props.assets.characters[a.id]
  const pose = a.pose
  const isTalking = props.engine.state.activeTalker === a.id
  const isHovered = hoveredTarget.value?.kind === 'actor' && hoveredTarget.value.id === a.id

  ctx.save()
  if (isTalking) {
    ctx.shadowColor = 'rgba(255, 250, 210, 0.92)'
    ctx.shadowBlur = 14
  } else if (isHovered) {
    ctx.shadowColor = 'rgba(140, 215, 255, 0.7)'
    ctx.shadowBlur = 9
  }

  if (pose.coordMode === 'seat_layer') {
    const layerKey = pose.spriteKey === 'slack' ? 'slack' : 'work'
    const layer = assets.seated[layerKey]
    const { x, y, w, h } = layer.rect
    const px = x + w * 0.5 + pose.offsetX
    const py = y + h + pose.offsetY

    ctx.translate(px, py)
    if (pose.rotationDeg !== 0) ctx.rotate((pose.rotationDeg * Math.PI) / 180)
    ctx.scale(pose.scaleX, pose.scaleY)
    ctx.drawImage(layer.img, -w * 0.5, -h, w, h)

    // Subtle localized typing/mouse hand micro-motion on work layer
    if (layerKey === 'work' && pose.typingHands !== 'none' && !props.engine.state.teacher.reducedMotion) {
      const patch = TYPING_HAND_PATCH[a.id]
      const spd = CHARACTER_META[a.id].typingSpeed
      const beat = time * 11.5 * spd + (a.id === 'tang' ? 1.7 : a.id === 'lu' ? 3.1 : 0)
      const hdx = pose.typingHands === 'mouse' ? Math.sin(beat * 0.35) * 2.2 : Math.cos(beat) * 1.1
      const hdy = pose.typingHands === 'mouse' ? Math.cos(beat * 0.3) * 1.1 : Math.abs(Math.sin(beat)) * -1.4
      ctx.save()
      ctx.beginPath()
      ctx.ellipse(
        -w * 0.5 + patch.cx * w,
        -h + patch.cy * h,
        patch.rx * w,
        patch.ry * h,
        0,
        0,
        Math.PI * 2,
      )
      ctx.clip()
      ctx.drawImage(layer.img, -w * 0.5 + hdx, -h + hdy, w, h)
      ctx.restore()
    }

    // Authentic anime blink overlay for front-facing seated characters (Lu, Su, Xu)
    const eyeGeo = EYE_BLINK_GEO[a.id]
    if (layerKey === 'work' && pose.allowBlink && a.isBlinking && eyeGeo && !props.engine.state.teacher.reducedMotion) {
      const ex1 = -w * 0.5 + eyeGeo.rx1 * w
      const ey1 = -h + eyeGeo.ry1 * h
      const ex2 = -w * 0.5 + eyeGeo.rx2 * w
      const ey2 = -h + eyeGeo.ry2 * h
      const r = eyeGeo.rad * w
      ctx.fillStyle = '#ffdfc8'
      ctx.beginPath()
      ctx.ellipse(ex1, ey1, r * 1.1, r * 1.0, 0, 0, Math.PI * 2)
      ctx.ellipse(ex2, ey2, r * 1.1, r * 1.0, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#3f2a22'
      ctx.lineWidth = 2.0
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(ex1 - r * 0.8, ey1 + 1)
      ctx.quadraticCurveTo(ex1, ey1 + r * 0.55, ex1 + r * 0.8, ey1 + 1)
      ctx.moveTo(ex2 - r * 0.8, ey2 + 1)
      ctx.quadraticCurveTo(ex2, ey2 + r * 0.55, ex2 + r * 0.8, ey2 + 1)
      ctx.stroke()
    }

    // Register clickable hitbox (excluding front-row monitor screen so clicking monitor ALWAYS enters computer!)
    const head = SEAT_GEOMETRY[a.id].headAnchor
    const hbX = a.id === 'tang' ? SCREENS.tang.x + SCREENS.tang.w + 2 : head.x - 58
    const hbRight = a.id === 'chen' ? SCREENS.chen.x - 2 : head.x + 58
    hitBoxes.push({
      kind: 'actor',
      id: a.id,
      label: `${CHARACTER_META[a.id].name} · ${CHARACTER_META[a.id].role}`,
      x: hbX,
      y: head.y - 24,
      w: Math.max(54, hbRight - hbX),
      h: 145,
      z: a.id === 'chen' || a.id === 'tang' ? 22 : 12,
    })
  } else {
    // Seated high-expressive action sprite (`seat_stretch`, `seat_drink_coffee`, `seat_look_neighbor`, etc.)
    const sp = assets.sprites[pose.spriteKey] || assets.sprites.idle
    const anchor = SEATED_SPRITE_ANCHOR[a.id]
    const sw = sp.info.w * anchor.scale
    const sh = sp.info.h * anchor.scale
    const px = anchor.x + pose.offsetX
    const py = anchor.y + pose.offsetY

    ctx.translate(px, py)
    if (pose.rotationDeg !== 0) ctx.rotate((pose.rotationDeg * Math.PI) / 180)
    ctx.scale((pose.flipX ? -1 : 1) * pose.scaleX, pose.scaleY)
    ctx.drawImage(sp.img, -sw * 0.5, -sh, sw, sh)

    hitBoxes.push({
      kind: 'actor',
      id: a.id,
      label: `${CHARACTER_META[a.id].name} · ${CHARACTER_META[a.id].role}`,
      x: px - sw * 0.42,
      y: py - sh,
      w: sw * 0.84,
      h: sh * 0.85,
      z: a.id === 'chen' || a.id === 'tang' ? 22 : 12,
    })
  }
  ctx.restore()

  // Steam wisps if sipping coffee at desk
  if (pose.cupSteam > 0.05 && !props.engine.state.teacher.disableEnvironment) {
    const anchor = SEATED_SPRITE_ANCHOR[a.id]
    const sx = a.id === 'tang' ? anchor.x + 48 : a.id === 'lu' ? anchor.x - 10 : anchor.x - 36
    const sy = a.id === 'lu' ? anchor.y - 115 : anchor.y - 140
    renderSteam(ctx, sx, sy, time, pose.cupSteam)
  }

  // Restrained anime emote icon above seated actor
  if (pose.emote) {
    const head = SEAT_GEOMETRY[a.id].headAnchor
    drawEmote(ctx, pose.emote, head.x + 34, head.y - 12, time)
  }
}

function drawStandingActor(ctx: CanvasRenderingContext2D, a: CharacterRuntime, time: number): void {
  const pose = a.pose
  if (pose.alpha <= 0.01) return
  const assets = props.assets.characters[a.id]
  const sp = assets.sprites[pose.spriteKey] || assets.sprites.idle
  const s = depthScale(a.pos.y)
  const w = sp.info.w * s
  const h = sp.info.h * s
  const isTalking = props.engine.state.activeTalker === a.id
  const isHovered = hoveredTarget.value?.kind === 'actor' && hoveredTarget.value.id === a.id

  ctx.save()
  ctx.globalAlpha = pose.alpha

  // Clip behind restroom door frame while stepping inside/outside doorway
  if (a.macroState === 'at_goal' && a.trip === 'restroom') {
    ctx.beginPath()
    ctx.rect(DOOR_RECT.x - 30, 0, CANVAS.w - (DOOR_RECT.x - 30), CANVAS.h)
    ctx.clip()
  }

  // Grounded soft contact shadow directly under feet (zero floating!)
  ctx.save()
  const shadowRx = w * 0.34
  const shadowRy = Math.max(4, h * 0.036)
  const grad = ctx.createRadialGradient(a.pos.x, a.pos.y - 1, 1, a.pos.x, a.pos.y - 1, shadowRx)
  grad.addColorStop(0, 'rgba(72, 48, 28, 0.28)')
  grad.addColorStop(0.65, 'rgba(72, 48, 28, 0.12)')
  grad.addColorStop(1, 'rgba(72, 48, 28, 0)')
  ctx.fillStyle = grad
  ctx.beginPath()
  ctx.ellipse(a.pos.x, a.pos.y - 1, shadowRx, shadowRy, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  if (isTalking) {
    ctx.shadowColor = 'rgba(255, 250, 210, 0.95)'
    ctx.shadowBlur = 15
  } else if (isHovered) {
    ctx.shadowColor = 'rgba(130, 210, 255, 0.78)'
    ctx.shadowBlur = 10
  }

  const drawX = a.pos.x + pose.offsetX
  const drawY = a.pos.y + pose.offsetY

  ctx.translate(drawX, drawY)
  if (pose.rotationDeg !== 0) ctx.rotate((pose.rotationDeg * Math.PI) / 180)
  ctx.scale((pose.flipX ? -1 : 1) * pose.scaleX, pose.scaleY)
  ctx.drawImage(sp.img, -w * 0.5, -h, w, h)
  ctx.restore()

  // Foot anchor debug marker in Director Mode
  if (props.showAnchors) {
    ctx.save()
    ctx.strokeStyle = '#e53e3e'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(a.pos.x - 10, a.pos.y)
    ctx.lineTo(a.pos.x + 10, a.pos.y)
    ctx.moveTo(a.pos.x, a.pos.y - 10)
    ctx.lineTo(a.pos.x, a.pos.y + 10)
    ctx.stroke()
    ctx.restore()
  }

  // Hot coffee steam wisps near held cup
  if (pose.cupSteam > 0.05 && !props.engine.state.teacher.disableEnvironment) {
    renderSteam(ctx, drawX + (a.facing === 'left' ? -22 * s : 6 * s), drawY - h * 0.52, time, pose.cupSteam)
  }

  if (pose.emote) {
    drawEmote(ctx, pose.emote, drawX + w * 0.34, drawY - h + 6, time)
  }

  // Register walker hitbox (highest Z priority so clicking a walking colleague always works!)
  if (pose.alpha > 0.35) {
    hitBoxes.push({
      kind: 'actor',
      id: a.id,
      label: `${CHARACTER_META[a.id].name} · ${a.statusText}`,
      x: drawX - w * 0.45,
      y: drawY - h,
      w: w * 0.9,
      h: h,
      z: 50 + Math.round(a.pos.y / 4),
    })
  }
}

/** Tasteful, restrained anime emotion symbols (no noisy RPG particle bursts!) */
function drawEmote(
  ctx: CanvasRenderingContext2D,
  kind: CharacterRuntime['pose']['emote'],
  x: number,
  y: number,
  time: number,
): void {
  if (!kind || kind === 'steam') return
  const bob = Math.sin(time * 4.2) * 2.5
  ctx.save()
  ctx.translate(x, y + bob)

  // Clean soft pill bubble
  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)'
  ctx.shadowColor = 'rgba(24, 42, 64, 0.16)'
  ctx.shadowBlur = 6
  ctx.shadowOffsetY = 2
  ctx.beginPath()
  ctx.roundRect(-14, -14, 28, 22, 11)
  ctx.fill()
  ctx.shadowColor = 'transparent'

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '700 13px "Microsoft YaHei UI", sans-serif'
  if (kind === 'question') {
    ctx.fillStyle = '#3b73b8'
    ctx.fillText('?', 0, -2)
  } else if (kind === 'exclaim') {
    ctx.fillStyle = '#e0533c'
    ctx.fillText('!', 0, -2)
  } else if (kind === 'chat') {
    ctx.fillStyle = '#1f7a68'
    ctx.fillText('···', 0, -3)
  } else if (kind === 'music') {
    ctx.fillStyle = '#e07a32'
    ctx.fillText('♪', 0, -2)
  } else if (kind === 'sparkle') {
    ctx.fillStyle = '#e69b28'
    ctx.fillText('✦', 0, -2)
  } else if (kind === 'smile') {
    ctx.fillStyle = '#df6b64'
    ctx.fillText('◡', 0, -1)
  }
  ctx.restore()
}

function drawRestroomDoor(ctx: CanvasRenderingContext2D, openAmt: number): void {
  if (openAmt <= 0.005) return
  const { x, y, w, h } = DOOR_RECT
  ctx.save()
  // Dark shadowed doorway interior ONLY (never depicts bathroom interior!)
  const grad = ctx.createLinearGradient(x, y, x + w, y)
  grad.addColorStop(0, '#3a3c42')
  grad.addColorStop(1, '#555862')
  ctx.fillStyle = grad
  ctx.fillRect(x + 4, y + 4, w - 8, h - 8)

  // Swinging door leaf hinged on right edge, opening inward/outward with realistic foreshortening
  const cos = Math.max(0.16, Math.cos(openAmt * 1.24))
  const leafW = w * cos
  const sx = (x / CANVAS.w) * props.assets.bgClean.width
  const sy = (y / CANVAS.h) * props.assets.bgClean.height
  const sw = (w / CANVAS.w) * props.assets.bgClean.width
  const sh = (h / CANVAS.h) * props.assets.bgClean.height

  ctx.shadowColor = 'rgba(0,0,0,0.22)'
  ctx.shadowBlur = 8
  ctx.shadowOffsetX = -3
  ctx.drawImage(props.assets.bgClean, sx, sy, sw, sh, x + w - leafW, y, leafW, h)
  ctx.restore()
}

function drawLuLeaveStickyNote(ctx: CanvasRenderingContext2D): void {
  const note = props.engine.state.config.leaveNotes?.lu
  if (!note || props.engine.state.actors.lu.present) return

  const nx = 540
  const ny = 392
  const nw = 104
  const nh = 28
  const isHover = hoveredTarget.value?.kind === 'note'

  ctx.save()
  // Cute yellow sticky note pinned on Lu's monitor/desk edge
  ctx.shadowColor = 'rgba(36, 48, 60, 0.22)'
  ctx.shadowBlur = isHover ? 10 : 6
  ctx.shadowOffsetY = 2
  ctx.fillStyle = isHover ? '#fff08a' : '#fff7b0'
  ctx.strokeStyle = '#d9c24f'
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.roundRect(nx, ny, nw, nh, 6)
  ctx.fill()
  ctx.stroke()
  ctx.shadowColor = 'transparent'

  ctx.fillStyle = '#5a4604'
  ctx.font = '700 12px "Microsoft YaHei UI", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('陆工休假 · 看便签', nx + nw / 2, ny + nh / 2 + 0.5)
  ctx.restore()

  hitBoxes.push({
    kind: 'note',
    id: 'lu',
    label: '查看陆工休假便签',
    x: nx,
    y: ny,
    w: nw,
    h: nh,
    z: 45,
  })
}

function drawNameBadges(ctx: CanvasRenderingContext2D): void {
  const showAll = props.engine.state.teacher.showNameTags
  const talker = props.engine.state.activeTalker
  for (const id of CAST) {
    const a = props.engine.state.actors[id]
    if (!a.present) continue
    const isHover = hoveredTarget.value?.kind === 'actor' && hoveredTarget.value.id === id
    if (!showAll && !isHover && talker !== id) continue

    let bx = SEAT_GEOMETRY[id].headAnchor.x
    let by = SEAT_GEOMETRY[id].headAnchor.y - 24
    if (a.pose.coordMode === 'standing_sprite') {
      const s = depthScale(a.pos.y)
      bx = a.pos.x
      by = a.pos.y - 256 * s - 12
    }

    const meta = CHARACTER_META[id]
    const label = talker === id ? `${meta.name} · 对话中` : `${meta.name}  ${meta.role}`
    ctx.save()
    ctx.font = '600 12px "Microsoft YaHei UI", sans-serif'
    const tw = ctx.measureText(label).width
    const pw = tw + 18
    const ph = 24
    const rx = Math.max(8, Math.min(CANVAS.w - pw - 8, bx - pw / 2))
    const ry = Math.max(8, by - ph)

    ctx.shadowColor = 'rgba(20, 34, 48, 0.18)'
    ctx.shadowBlur = 7
    ctx.shadowOffsetY = 2
    ctx.fillStyle = talker === id ? '#0e6655' : 'rgba(255, 255, 255, 0.96)'
    ctx.beginPath()
    ctx.roundRect(rx, ry, pw, ph, 12)
    ctx.fill()
    ctx.shadowColor = 'transparent'

    ctx.fillStyle = talker === id ? '#ffffff' : '#1e3044'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, rx + pw / 2, ry + ph / 2 + 0.5)
    ctx.restore()
  }
}

function renderIsolatedStage(ctx: CanvasRenderingContext2D, who: CharacterId): void {
  const a = props.engine.state.actors[who]
  const time = props.engine.state.env.time

  // Clean animation studio backdrop with subtle baseline grid
  ctx.fillStyle = '#f4f6f9'
  ctx.fillRect(0, 0, CANVAS.w, CANVAS.h)
  ctx.strokeStyle = 'rgba(130, 152, 178, 0.16)'
  ctx.lineWidth = 1
  for (let x = 0; x <= CANVAS.w; x += 48) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, CANVAS.h)
    ctx.stroke()
  }
  for (let y = 0; y <= CANVAS.h; y += 48) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(CANVAS.w, y)
    ctx.stroke()
  }

  // Floor baseline
  const footX = CANVAS.w * 0.5
  const footY = CANVAS.h * 0.78
  ctx.strokeStyle = 'rgba(54, 96, 146, 0.35)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(footX - 240, footY)
  ctx.lineTo(footX + 240, footY)
  ctx.stroke()

  // Draw character centered at studio zoom
  const zoom = props.cameraZoom ?? 1.5
  const pose = a.pose
  const assets = props.assets.characters[who]

  ctx.save()
  ctx.translate(footX, footY)
  ctx.scale(zoom, zoom)

  // Contact shadow
  ctx.fillStyle = 'rgba(40, 50, 65, 0.15)'
  ctx.beginPath()
  ctx.ellipse(0, 0, 58, 10, 0, 0, Math.PI * 2)
  ctx.fill()

  if (pose.coordMode === 'seat_layer') {
    const layer = assets.seated[pose.spriteKey === 'slack' ? 'slack' : 'work']
    ctx.translate(pose.offsetX, pose.offsetY)
    if (pose.rotationDeg) ctx.rotate((pose.rotationDeg * Math.PI) / 180)
    ctx.scale(pose.scaleX, pose.scaleY)
    ctx.drawImage(layer.img, -layer.rect.w * 0.5, -layer.rect.h, layer.rect.w, layer.rect.h)
  } else {
    const sp = assets.sprites[pose.spriteKey] || assets.sprites.idle
    ctx.translate(pose.offsetX, pose.offsetY)
    if (pose.rotationDeg) ctx.rotate((pose.rotationDeg * Math.PI) / 180)
    ctx.scale((pose.flipX ? -1 : 1) * pose.scaleX, pose.scaleY)
    ctx.drawImage(sp.img, -sp.info.w * 0.5, -sp.info.h, sp.info.w, sp.info.h)
  }
  ctx.restore()

  // Anchor crosshair
  ctx.save()
  ctx.strokeStyle = '#e53e3e'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(footX - 14, footY)
  ctx.lineTo(footX + 14, footY)
  ctx.moveTo(footX, footY - 14)
  ctx.lineTo(footX, footY + 14)
  ctx.stroke()
  ctx.restore()

  // Phase caption
  ctx.fillStyle = '#203245'
  ctx.font = '600 18px "Microsoft YaHei UI", sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(
    `${CHARACTER_META[who].name} · ${pose.phaseLabel} · sprite=${pose.spriteKey}`,
    footX,
    footY + 46,
  )
  if (pose.cupSteam > 0.05) {
    renderSteam(ctx, footX + 16, footY - 140 * zoom, time, pose.cupSteam)
  }
}

function renderFrame(): void {
  const canvas = canvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  hitBoxes = []
  const st = props.engine.state
  const envOn = !st.teacher.disableEnvironment && !st.teacher.reducedMotion
  const time = st.env.time

  ctx.save()
  // Map internal 2688x1512 buffer to logical 1344x756 space
  ctx.setTransform(canvas.width / CANVAS.w, 0, 0, canvas.height / CANVAS.h, 0, 0)

  if (props.isolatedActor) {
    renderIsolatedStage(ctx, props.isolatedActor)
    ctx.restore()
    return
  }

  // Apply Director Mode camera zoom/pan if enabled
  const cam = getCameraTransform()
  ctx.translate(cam.tx, cam.ty)
  ctx.scale(cam.scale, cam.scale)

  // 1. Base clean office room (zero chairs, zero pickable desktop props)
  ctx.drawImage(props.assets.bgClean, 0, 0, CANVAS.w, CANVAS.h)

  // 2. Drifting outside clouds behind window mullions
  renderWindowClouds(ctx, st.env, envOn)

  // 3. Restroom doorway & swinging door
  drawRestroomDoor(ctx, st.env.doorOpen)

  // 4. Coffee machine live LED, brewing drip & gentle steam
  renderCoffeeMachineDetails(ctx, st.env, envOn)

  // 5. Back-row chairs (Lu & Su) — always drawn even when Lu is on leave!
  drawChair(ctx, 'lu', st.actors.lu.pose.chairSlide)
  drawChair(ctx, 'su', st.actors.su.pose.chairSlide)

  // 6. Back-row actors (Lu & Su) when seated OR standing/walking behind the desk island!
  for (const backId of ['lu', 'su'] as CharacterId[]) {
    const a = st.actors[backId]
    if (!a.present) continue
    if (a.pose.coordMode !== 'standing_sprite') {
      drawSeatedActor(ctx, a, time)
    } else if (isBehindDesk(a.pos)) {
      drawStandingActor(ctx, a, time)
    }
  }

  // 7. Midground desk island occlusion layer (occludes back-row Lu & Su lower bodies!)
  ctx.drawImage(props.assets.deskMidground, 336, 360, 816, 326)

  // 8. Front-row monitors (live work screens + clickable hero monitor!)
  for (const deskId of ['chen', 'tang'] as const) {
    const a = st.actors[deskId]
    const isHero = st.config.hero === deskId
    const isAway = !a.present || a.macroState !== 'seated'
    const isWorking = !isAway && (a.action === 'work_typing' || a.action === 'work_mouse')
    renderMonitorScreen(
      ctx,
      SCREENS[deskId],
      deskId,
      isHero,
      isWorking,
      isAway,
      time,
      st.env.screenPing[deskId],
    )
    if (isHero) {
      const m = SCREENS[deskId]
      const isHover = hoveredTarget.value?.kind === 'monitor'
      if (isHover) {
        ctx.save()
        ctx.strokeStyle = '#0f9d7e'
        ctx.lineWidth = 2.5
        ctx.strokeRect(m.x - 1, m.y - 1, m.w + 2, m.h + 2)
        ctx.restore()
      }
      hitBoxes.push({
        kind: 'monitor',
        id: deskId,
        label: `进入${CHARACTER_META[deskId].name}的虚拟办公电脑`,
        x: m.x,
        y: m.y,
        w: m.w,
        h: m.h,
        z: 35,
      })
    }
  }

  // 9. Pickable desktop props — NEVER duplicated in hand AND on desk!
  const propOwners: Array<{ key: string; owner: CharacterId; hideWhenInHand: boolean }> = [
    { key: 'lu_thermos', owner: 'lu', hideWhenInHand: true },
    { key: 'su_headphones', owner: 'su', hideWhenInHand: true },
    { key: 'tang_mug', owner: 'tang', hideWhenInHand: true },
    { key: 'chen_snacks', owner: 'chen', hideWhenInHand: false },
    { key: 'xu_folder', owner: 'xu', hideWhenInHand: true },
  ]
  for (const item of propOwners) {
    const p = props.assets.props[item.key]
    if (!p) continue
    const owner = st.actors[item.owner]
    const hidden = item.hideWhenInHand && owner.present && owner.pose.propInHand
    if (!hidden) {
      ctx.drawImage(p.img, p.rect.x, p.rect.y, p.rect.w, p.rect.h)
      // Gentle ambient steam above Tang's desk mug while resting on coaster
      if (item.key === 'tang_mug' && envOn) {
        renderSteam(ctx, p.rect.x + p.rect.w * 0.45, p.rect.y + 4, time * 0.85, 0.55)
      }
    }
  }

  // Lesson 24: Lu's yellow sticky note on desk when Lu is on leave!
  drawLuLeaveStickyNote(ctx)

  // 10. Head desk chair (Xu Lan) + Xu Lan if seated
  drawChair(ctx, 'xu', st.actors.xu.pose.chairSlide)
  if (st.actors.xu.present && st.actors.xu.pose.coordMode !== 'standing_sprite') {
    drawSeatedActor(ctx, st.actors.xu, time)
  }

  // 11. Front-row chairs & seated actors (Chen, Tang)
  for (const frontId of ['chen', 'tang'] as const) {
    const a = st.actors[frontId]
    // Always draw sliding chair cleanly under front seat!
    drawChair(ctx, frontId, a.pose.chairSlide)
    if (a.present && a.pose.coordMode !== 'standing_sprite') {
      drawSeatedActor(ctx, a, time)
    }
  }

  // 12. All standing/walking characters in open aisles sorted strictly by foot Y (proper front/back occlusion!)
  const standers = CAST.map((id) => st.actors[id])
    .filter((a) => a.present && a.pose.coordMode === 'standing_sprite' && !isBehindDesk(a.pos))
    .sort((a, b) => a.pos.y - b.pos.y)

  for (const walker of standers) {
    drawStandingActor(ctx, walker, time)
  }

  // 13. Morning sunlight gentle wash
  renderMorningSunlight(ctx, st.env, envOn)

  // 14. Name tags (on hover, active talker, or teacher Show Names toggle)
  drawNameBadges(ctx)

  ctx.restore()
}

function clientToLogical(clientX: number, clientY: number): { x: number; y: number } | null {
  const canvas = canvasRef.value
  if (!canvas) return null
  const rect = canvas.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return null
  const sx = ((clientX - rect.left) / rect.width) * CANVAS.w
  const sy = ((clientY - rect.top) / rect.height) * CANVAS.h
  const cam = getCameraTransform()
  return {
    x: (sx - cam.tx) / cam.scale,
    y: (sy - cam.ty) / cam.scale,
  }
}

function pickHitBox(lx: number, ly: number): HitBox | null {
  let best: HitBox | null = null
  for (const b of hitBoxes) {
    if (lx >= b.x && lx <= b.x + b.w && ly >= b.y && ly <= b.y + b.h) {
      if (!best || b.z > best.z) best = b
    }
  }
  return best
}

function onPointerMove(e: PointerEvent): void {
  if (props.isolatedActor) {
    hoveredTarget.value = null
    return
  }
  const pt = clientToLogical(e.clientX, e.clientY)
  if (!pt) return
  const hit = pickHitBox(pt.x, pt.y)
  hoveredTarget.value = hit
    ? { kind: hit.kind, id: hit.id, label: hit.label, x: hit.x + hit.w / 2, y: hit.y }
    : null
}

function onPointerLeave(): void {
  hoveredTarget.value = null
}

function onClick(e: MouseEvent): void {
  if (props.isolatedActor) return
  const pt = clientToLogical(e.clientX, e.clientY)
  if (!pt) return
  const hit = pickHitBox(pt.x, pt.y)
  if (!hit) {
    // Clicking empty office floor gently ends active conversation if any
    if (props.engine.state.activeTalker) {
      props.engine.resumeColleague()
    }
    return
  }
  if (hit.kind === 'actor') {
    emit('colleagueClick', hit.id as CharacterId)
  } else if (hit.kind === 'monitor') {
    const canvas = canvasRef.value
    let screenDomRect: DOMRect | null = null
    if (canvas) {
      const cr = canvas.getBoundingClientRect()
      const m = SCREENS[hit.id as 'chen' | 'tang']
      screenDomRect = new DOMRect(
        cr.left + (m.x / CANVAS.w) * cr.width,
        cr.top + (m.y / CANVAS.h) * cr.height,
        (m.w / CANVAS.w) * cr.width,
        (m.h / CANVAS.h) * cr.height,
      )
    }
    emit('monitorClick', hit.id as 'chen' | 'tang', screenDomRect)
  } else if (hit.kind === 'note') {
    emit('leaveNoteClick', hit.id as CharacterId)
  }
}

function loop(ts: number): void {
  if (!lastTs) lastTs = ts
  const rawDt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000))
  lastTs = ts

  props.engine.step(rawDt)
  renderFrame()
  rafId = requestAnimationFrame(loop)
}

// Re-render immediately when paused & stepped in Director Mode
watch(
  () => [props.cameraZoom, props.cameraFocus, props.isolatedActor, props.showAnchors],
  () => renderFrame(),
)

onMounted(() => {
  lastTs = performance.now()
  renderFrame()
  rafId = requestAnimationFrame(loop)
})

onBeforeUnmount(() => {
  cancelAnimationFrame(rafId)
})

defineExpose({
  renderFrame,
  getCanvas: () => canvasRef.value,
})
</script>

<template>
  <div class="canvas-stage">
    <canvas
      ref="canvasRef"
      class="office-canvas"
      :class="{ pointer: !!hoveredTarget }"
      width="2688"
      height="1512"
      @pointermove="onPointerMove"
      @pointerleave="onPointerLeave"
      @click="onClick"
    />
  </div>
</template>

<style scoped>
.canvas-stage {
  position: relative;
  width: 100%;
  height: 100%;
  display: grid;
  place-items: center;
  background: #e4e8e3;
  overflow: hidden;
  user-select: none;
}

.office-canvas {
  width: min(100%, calc(100vh * 16 / 9));
  height: auto;
  max-height: 100%;
  aspect-ratio: 16 / 9;
  display: block;
  box-shadow: 0 8px 32px rgba(24, 38, 52, 0.14);
}

.office-canvas.pointer {
  cursor: pointer;
}
</style>
