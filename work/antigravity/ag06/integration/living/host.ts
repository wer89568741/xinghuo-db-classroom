import { getAvailableSpriteSets, loadAllAssets } from '../../../ag07-living-office/src/assets/assetLoader'
import { PRESET_LESSON_24_LU_LEAVE as e24 } from '../../../ag07-living-office/src/api/officeApi'
import { LivingOfficeEngine } from '../../../ag07-living-office/src/behavior/officeEngine'
import { officePainter } from 'office-painter'

type State = {
  phase: string
  hero: 'chen' | 'tang'
  quiet: boolean
  paused: boolean
  phone: boolean
  talk: 'chen' | 'tang' | 'su' | 'xu' | 'zhou' | null
}

const engine = new LivingOfficeEngine(getAvailableSpriteSets(), e24)
const world = engine.state
const teacher = world.teacher
const canvas = document.createElement('canvas')
canvas.width = 2688
canvas.height = 1512
canvas.style.cssText = 'display:block;width:100%;height:100%;pointer-events:none'
canvas.setAttribute('aria-hidden','true')
const motion = matchMedia('(prefers-reduced-motion: reduce)')
let target: HTMLElement, state: State, paint: ReturnType<typeof officePainter>
let frame = 0, last = 0, started = false, failed = false
let controls: HTMLElement[] = []

function draw() {
  const hits = paint()
  if (!hits || world.actors.lu.present) throw new Error('E24 画面未就绪')
  for (const button of controls) {
    const hit = hits.find(h => h.kind === 'actor' && h.id === button.dataset.v)
    button.hidden = !hit
    if (!hit) continue
    // 保持 z-index 低于按钮层中的主角显示器、便签。按 1344×756 空间定位。
    const left = Math.max(0, hit.x)
    const top = Math.max(0, hit.y)
    const css = [left/13.44, top/7.56, Math.min(hit.w,1344-left)/13.44, Math.min(hit.h,756-top)/7.56]
      .map(x => x.toFixed(3) + '%')
    const key = css.join(',')
    if (button.dataset.bounds === key) continue
    button.dataset.bounds = key
    Object.assign(button.style, {left:css[0], top:css[1], width:css[2], height:css[3]})
  }
}

function fail() {
  failed = true
  cancelAnimationFrame(frame)
  target.dataset.living = 'error'
  for (const button of controls) {
    button.hidden = false
    const saved = initialBounds.get(button)
    if (saved) button.setAttribute('style', saved)
    delete button.dataset.bounds
  }
}

function animate(time: number) {
  try {
    // 保留 AG07 的舞台分辨率，限制循环频率，避免拖累教师机上的其他窗口。
    if (time - last >= 1000 / 30 - 1) {
      engine.step((time - last) / 1000)
      last = time
      draw()
    }
    frame = requestAnimationFrame(animate)
  } catch { fail() }
}

function refresh() {
  if (!paint || failed) return
  const { phase, hero, quiet, paused, talk, phone } = state
  const offstage = phase !== 'office' || document.hidden
  if (world.config.hero !== hero) {
    engine.applyCourseConfig({...e24, hero, ticketPinned:[hero], canLeaveSeat:e24.onDuty.filter(id => id !== hero)})
  }
  if (teacher.reducedMotion !== motion.matches) engine.setReducedMotion(motion.matches)
  if (teacher.backgroundPaused !== offstage) engine.setBackgroundPaused(offstage)
  if (teacher.fullPaused !== !!paused) engine.setFullPaused(!!paused)
  const still = offstage || !!paused || !!phone || motion.matches
  if (still && frame) {
    cancelAnimationFrame(frame)
    frame = 0
  }
  if (!paused) {
    const speaker = !offstage && !phone && talk !== 'zhou' ? talk : null
    const changed = world.activeTalker !== speaker
    const wasWalking = world.activeTalker && world.actors[world.activeTalker].savedBeforeTalk?.macroState !== 'seated'
    if (changed) {
      if (speaker) engine.clickColleague(speaker)
      else engine.resumeColleague()
    }
    // 在走动中被叫住的同事，若交谈期间按下 F7，交谈后也应直接回到座位。
    if (teacher.quietMode !== !!quiet || (changed && wasWalking && quiet)) engine.setQuietMode(!!quiet)
  }
  if (target.dataset.living !== 'ready' || (!offstage && !paused)) {
    draw()
    target.dataset.living = 'ready'
  }
  if (!frame && !still) {
    last = performance.now()
    frame = requestAnimationFrame(animate)
  }
}

function safelyRefresh() {
  try { refresh() } catch { fail() }
}

const initialBounds = new WeakMap<HTMLElement, string>()
function sync(element: HTMLElement, next: State) {
  if (!element) return
  state = {...next}
  target = element
  controls = next.phase === 'office'
    ? Array.from(document.querySelectorAll<HTMLElement>('.room .chat-target[data-act="talk"][data-v]'))
    : []
  for (const button of controls) {
    if (!initialBounds.has(button)) initialBounds.set(button, button.style.cssText)
  }
  if (failed) { target.dataset.living = 'error'; return }
  if (canvas.parentElement !== target) target.appendChild(canvas)
  if (!started) {
    started = true
    target.dataset.living = 'loading'
    document.addEventListener('visibilitychange', safelyRefresh)
    motion.addEventListener('change', safelyRefresh)
    loadAllAssets().then(assets => {
      paint = officePainter(canvas, engine, assets)
      safelyRefresh()
    }).catch(fail)
  } else safelyRefresh()
}

Object.assign(window, { Living24: Object.freeze({sync}) })
