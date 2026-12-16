// Subtle, Restrained Office Environment Animation System
// Handles drifting clouds, warm morning daylight shift, gentle plant sway,
// coffee machine LED & steam, monitor work screens, message notification micro-reactions.

export interface CloudPuff {
  x: number
  y: number
  scale: number
  speed: number
  alpha: number
  windowGroup: 'back' | 'right'
}

export interface SteamWisp {
  phase: number
  dx: number
  speed: number
  size: number
}

export interface EnvironmentState {
  time: number
  clouds: CloudPuff[]
  coffeeBrewing: boolean
  coffeeBrewProgress: number // 0..1
  doorOpen: number // 0..1
  sunPhase: number // 0..2pi very slow cycle
  /** Brief message indicator on front monitors (seconds remaining) */
  screenPing: { chen: number; tang: number }
}

/** Sky clip rects inside the windows in 1344x756 logical coordinates */
export const WINDOW_CLIPS = {
  backLeft: { x: 686, y: 95, w: 158, h: 98 },
  backRight: { x: 856, y: 95, w: 158, h: 98 },
  rightPane1: [
    { x: 1146, y: 74 },
    { x: 1244, y: 42 },
    { x: 1244, y: 178 },
    { x: 1146, y: 194 },
  ],
  rightPane2: [
    { x: 1258, y: 38 },
    { x: 1344, y: 14 },
    { x: 1344, y: 162 },
    { x: 1258, y: 175 },
  ],
}

export function createEnvironmentState(): EnvironmentState {
  return {
    time: 0,
    clouds: [
      { x: 710, y: 120, scale: 0.9, speed: 3.4, alpha: 0.42, windowGroup: 'back' },
      { x: 890, y: 112, scale: 1.15, speed: 2.6, alpha: 0.38, windowGroup: 'back' },
      { x: 980, y: 132, scale: 0.78, speed: 4.1, alpha: 0.34, windowGroup: 'back' },
      { x: 1170, y: 115, scale: 0.85, speed: 3.0, alpha: 0.36, windowGroup: 'right' },
      { x: 1290, y: 82, scale: 1.0, speed: 2.4, alpha: 0.32, windowGroup: 'right' },
    ],
    coffeeBrewing: false,
    coffeeBrewProgress: 0,
    doorOpen: 0,
    sunPhase: 0,
    screenPing: { chen: 0, tang: 0 },
  }
}

export function tickEnvironment(env: EnvironmentState, dt: number): void {
  env.time += dt
  env.sunPhase = (env.sunPhase + dt * 0.065) % (Math.PI * 2)

  for (const c of env.clouds) {
    c.x += c.speed * dt
    if (c.windowGroup === 'back' && c.x > 1055) c.x = 655
    if (c.windowGroup === 'right' && c.x > 1385) c.x = 1110
  }

  if (env.screenPing.chen > 0) env.screenPing.chen = Math.max(0, env.screenPing.chen - dt)
  if (env.screenPing.tang > 0) env.screenPing.tang = Math.max(0, env.screenPing.tang - dt)
}

function drawCloudShape(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, alpha: number): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`
  ctx.beginPath()
  ctx.arc(0, 0, 14, 0, Math.PI * 2)
  ctx.arc(14, -4, 17, 0, Math.PI * 2)
  ctx.arc(30, 0, 13, 0, Math.PI * 2)
  ctx.arc(16, 4, 15, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

export function renderWindowClouds(ctx: CanvasRenderingContext2D, env: EnvironmentState, enabled: boolean): void {
  if (!enabled) return
  // Back window panes
  ctx.save()
  ctx.beginPath()
  ctx.rect(WINDOW_CLIPS.backLeft.x, WINDOW_CLIPS.backLeft.y, WINDOW_CLIPS.backLeft.w, WINDOW_CLIPS.backLeft.h)
  ctx.rect(WINDOW_CLIPS.backRight.x, WINDOW_CLIPS.backRight.y, WINDOW_CLIPS.backRight.w, WINDOW_CLIPS.backRight.h)
  ctx.clip()
  for (const c of env.clouds) {
    if (c.windowGroup === 'back') drawCloudShape(ctx, c.x, c.y, c.scale, c.alpha)
  }
  ctx.restore()

  // Right window panes
  ctx.save()
  ctx.beginPath()
  for (const poly of [WINDOW_CLIPS.rightPane1, WINDOW_CLIPS.rightPane2]) {
    ctx.moveTo(poly[0].x, poly[0].y)
    for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i].x, poly[i].y)
    ctx.closePath()
  }
  ctx.clip()
  for (const c of env.clouds) {
    if (c.windowGroup === 'right') drawCloudShape(ctx, c.x, c.y, c.scale, c.alpha)
  }
  ctx.restore()
}

/** Subtle morning sunlight glow coming through the right windows */
export function renderMorningSunlight(ctx: CanvasRenderingContext2D, env: EnvironmentState, enabled: boolean): void {
  if (!enabled) return
  const warmth = 0.045 + 0.025 * Math.sin(env.sunPhase)
  ctx.save()
  const grad = ctx.createLinearGradient(1344, 60, 740, 560)
  grad.addColorStop(0, `rgba(255, 246, 214, ${warmth * 1.45})`)
  grad.addColorStop(0.45, `rgba(255, 242, 204, ${warmth * 0.75})`)
  grad.addColorStop(1, 'rgba(255, 242, 204, 0)')
  ctx.fillStyle = grad
  ctx.fillRect(620, 0, 724, 660)
  ctx.restore()
}

/** Gentle coffee steam wisps rising from a point (x, y) */
export function renderSteam(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
  intensity = 1.0,
): void {
  if (intensity <= 0.01) return
  ctx.save()
  ctx.lineCap = 'round'
  for (let i = 0; i < 3; i++) {
    const cycle = (time * 0.55 + i * 0.34) % 1
    const rise = cycle * 22
    const sway = Math.sin(cycle * Math.PI * 2 + i * 1.7) * 3.5
    const alpha = Math.sin(cycle * Math.PI) * 0.34 * intensity
    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`
    ctx.lineWidth = 2.0 - cycle * 0.7
    ctx.beginPath()
    ctx.moveTo(x + (i - 1) * 5 + sway * 0.4, y - rise * 0.4)
    ctx.quadraticCurveTo(
      x + (i - 1) * 5 + sway,
      y - rise * 0.75,
      x + (i - 1) * 5 - sway * 0.5,
      y - rise - 6,
    )
    ctx.stroke()
  }
  ctx.restore()
}

/** Espresso machine live status LED, brewing stream, and steam */
export function renderCoffeeMachineDetails(
  ctx: CanvasRenderingContext2D,
  env: EnvironmentState,
  enabled: boolean,
): void {
  if (!enabled) return
  ctx.save()
  // Power indicator LED on espresso machine face (~x=86, y=338)
  const pulse = 0.65 + 0.35 * Math.sin(env.time * (env.coffeeBrewing ? 7.0 : 1.8))
  ctx.fillStyle = env.coffeeBrewing
    ? `rgba(255, 168, 48, ${pulse})`
    : `rgba(82, 204, 134, ${pulse * 0.85})`
  ctx.beginPath()
  ctx.arc(85.5, 339.5, 2.3, 0, Math.PI * 2)
  ctx.fill()

  if (env.coffeeBrewing) {
    // Warm subtle coffee stream dripping from spout (~x=103, y=364..376)
    ctx.strokeStyle = 'rgba(104, 64, 38, 0.85)'
    ctx.lineWidth = 1.8
    ctx.beginPath()
    ctx.moveTo(103.5, 363)
    ctx.lineTo(103.5, 376)
    ctx.stroke()
    renderSteam(ctx, 104, 366, env.time * 1.4, 1.15)
  } else {
    // Very faint ambient warmth steam from ready cup
    renderSteam(ctx, 104, 368, env.time * 0.7, 0.38)
  }
  ctx.restore()
}

/** Render realistic miniature working monitor content on front-row monitors */
export function renderMonitorScreen(
  ctx: CanvasRenderingContext2D,
  rect: { x: number; y: number; w: number; h: number },
  who: 'chen' | 'tang',
  isHero: boolean,
  isWorking: boolean,
  isAway: boolean,
  time: number,
  pingRemaining: number,
): void {
  const { x, y, w, h } = rect
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()

  if (isAway) {
    // Clean lock/standby screen with warm Spark orange wallpaper
    const g = ctx.createLinearGradient(x, y, x + w, y + h)
    g.addColorStop(0, '#dff5e7')
    g.addColorStop(1, '#bce4cb')
    ctx.fillStyle = g
    ctx.fillRect(x, y, w, h)
    // Subtle orange circle logo
    ctx.fillStyle = '#f28b30'
    ctx.beginPath()
    ctx.arc(x + w * 0.5, y + h * 0.44, 11, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#48a868'
    ctx.beginPath()
    ctx.ellipse(x + w * 0.5 + 5, y + h * 0.44 - 11, 5, 2.5, -0.5, 0, Math.PI * 2)
    ctx.fill()
    // Lock bar
    ctx.fillStyle = 'rgba(255,255,255,0.75)'
    ctx.fillRect(x + w * 0.3, y + h * 0.74, w * 0.4, 5)
  } else if (isHero) {
    // Hero's virtual office desktop preview (Win11 style taskbar + SQL / Mail window)
    const g = ctx.createLinearGradient(x, y, x + w, y + h)
    g.addColorStop(0, '#e3f4ec')
    g.addColorStop(1, '#c8e9da')
    ctx.fillStyle = g
    ctx.fillRect(x, y, w, h)

    // Mini IDE / SSMS window
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(x + 12, y + 6, w - 20, h - 18)
    ctx.fillStyle = '#255e8a'
    ctx.fillRect(x + 12, y + 6, w - 20, 7)
    // Sidebar
    ctx.fillStyle = '#edf2f7'
    ctx.fillRect(x + 12, y + 13, 20, h - 25)
    // Animated typing code lines
    const scroll = isWorking ? Math.floor(time * 2.2) % 6 : 0
    for (let i = 0; i < 6; i++) {
      const ly = y + 17 + i * 5.2
      const lw = 18 + (((i + scroll) * 19) % 44)
      ctx.fillStyle = i === 0 ? '#2b7de9' : i % 3 === 0 ? '#2a9d6e' : '#718096'
      ctx.fillRect(x + 36, ly, lw, 2.2)
    }
    // Blinking cursor
    if (isWorking && Math.floor(time * 2.6) % 2 === 0) {
      ctx.fillStyle = '#1a202c'
      ctx.fillRect(x + 36 + 28, y + 17 + 4 * 5.2, 1.5, 3.5)
    }
    // Taskbar
    ctx.fillStyle = 'rgba(246, 250, 255, 0.92)'
    ctx.fillRect(x, y + h - 8, w, 8)
    ctx.fillStyle = '#2b7de9'
    ctx.fillRect(x + w * 0.42, y + h - 6, 4, 4)
    ctx.fillStyle = '#f28b30'
    ctx.fillRect(x + w * 0.49, y + h - 6, 4, 4)
    ctx.fillStyle = '#2a9d6e'
    ctx.fillRect(x + w * 0.56, y + h - 6, 4, 4)
  } else {
    // Colleague's live work screen (code/doc/spreadsheet look)
    ctx.fillStyle = '#1f2d3d'
    ctx.fillRect(x, y, w, h)
    ctx.fillStyle = '#2b3c4f'
    ctx.fillRect(x, y, w, 8)
    const scroll = isWorking ? Math.floor(time * (who === 'chen' ? 3.1 : 2.3)) % 7 : 0
    for (let i = 0; i < 7; i++) {
      const ly = y + 13 + i * 6.5
      const lw = 14 + (((i + scroll) * 23 + (who === 'chen' ? 7 : 13)) % (w - 30))
      ctx.fillStyle = i % 3 === 0 ? '#79c0ff' : i % 2 === 0 ? '#a5d6ff' : '#7ee787'
      ctx.fillRect(x + 8, ly, lw, 2.4)
    }
    ctx.fillStyle = '#15202b'
    ctx.fillRect(x, y + h - 7, w, 7)
  }

  // Subtle incoming IM toast notification on bottom-right of monitor
  if (pingRemaining > 0 && !isAway) {
    const a = Math.min(1, pingRemaining * 2)
    ctx.fillStyle = `rgba(255, 255, 255, ${0.95 * a})`
    ctx.fillRect(x + w - 34, y + h - 22, 30, 11)
    ctx.fillStyle = `rgba(242, 139, 48, ${a})`
    ctx.fillRect(x + w - 34, y + h - 22, 3, 11)
    ctx.fillStyle = `rgba(60, 75, 95, ${0.7 * a})`
    ctx.fillRect(x + w - 28, y + h - 19, 18, 2)
    ctx.fillRect(x + w - 28, y + h - 15, 13, 2)
  }

  ctx.restore()
}
