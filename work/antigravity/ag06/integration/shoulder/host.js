// 第 24 课的宿主掌管键盘、授课状态与真实桌面。此处只借用不接收操作的画面副本。
import {evaluateTransition, PLATES, ROUTE_DURATIONS, OFFICE_CANVAS, OFFICE_SCREENS} from '../../../ag08-transition/src/core/timeline.ts'
import {TransitionAudioPlayer} from '../../../ag08-transition/src/core/audioPlayer.ts'

const base = new URL('.', document.currentScript.src)
const audio = new TransitionAudioPlayer()
const seats = {
  su: [669.28,230.01,167.26,229.52], xu: [1028.01,273.49,169.73,274.48],
  chen: [377.01,355.52,187.02,332.29], tang: [766.62,365.89,171.21,321.92]
}
const plates = ['ots-plate', 'pov-plate', 'pov-hand', 'shoulder-fg']
const loaded = new Map()
let current = null

// Decode once. Keep the previous classroom visible until all required frames are ready.
function prepare(hero) {
  if (!loaded.has(hero)) {
    const names = [...plates.map(id => hero+'-'+id+'.png'),
      '../assets/office.jpg', '../assets/xiangjiang.png',
      ...Object.keys(seats).map(id => '../assets/seat-'+id+'.png')]
    const images = names.map(name => {
      const img = new Image()
      img.src = new URL(name,base).href
      return img
    })
    loaded.set(hero,Promise.all(images.map(i => i.decode())).then(() => images, () => null))
  }
  return loaded.get(hero)
}

function layer(parent, name, z, size, extra='') {
  const el = document.createElement('div')
  const dims = size ? 'width:'+size.w+'px;height:'+size.h+'px;' : 'width:100%;height:100%;'
  el.style.cssText = 'position:absolute;top:0;left:0;transform-origin:0 0;pointer-events:none;z-index:'+z+';'+dims+extra
  el.dataset.testid = name
  parent.append(el)
  return el
}
function image(parent, src, box) {
  const el = new Image()
  el.alt = ''
  el.draggable = false
  el.src = new URL(src,base).href
  const [x,y,w,h] = box || [0,0]
  const size = box ? 'width:'+w+'px;height:'+h+'px;' : 'width:100%;height:100%;object-fit:cover;'
  el.style.cssText = 'display:block;position:absolute;left:'+x+'px;top:'+y+'px;'+size
  parent.append(el)
  return el
}
function plane(el,visible,opacity,transform,blur=0) {
  const s = el.style
  s.display = visible ? 'block' : 'none'
  if (!visible) return
  s.opacity = opacity
  s.transform = transform
  s.filter = blur > .1 ? 'blur('+blur.toFixed(2)+'px)' : ''
}

function mount(s) {
  const {hero,route,container,desktop} = s
  const peer = hero === 'chen' ? 'tang' : 'chen'
  const screen = OFFICE_SCREENS[peer]
  const shell = s.stage = layer(container,'ag08-stage',0,null,'overflow:hidden;isolation:isolate;background:#e4e8e3;')
  const stage = layer(shell,'camera',0,null,'background:#17273c;')
  stage.inert = true
  shell.dataset.hero = hero
  shell.dataset.route = route
  stage.setAttribute('aria-hidden','true')
  const back = layer(stage,'layer-office-back',10,OFFICE_CANVAS)
  image(back,'../assets/office.jpg')
  image(back,'../assets/xiangjiang.png',[screen.x,screen.y,screen.w,screen.h])
  for (const id of ['su','xu',peer]) image(back,'../assets/seat-'+id+'.png',seats[id])
  const portal = layer(stage,'layer-live-desktop',20,null,'overflow:hidden;backface-visibility:hidden;')
  portal.append(desktop)
  const front = layer(stage,'layer-office-hero',28,OFFICE_CANVAS)
  image(front,'../assets/seat-'+hero+'.png',seats[hero])
  const ots = layer(stage,'layer-ots-plate',30,PLATES[hero].ots)
  image(ots,hero+'-ots-plate.png')
  const pov = layer(stage,'layer-pov-plate',31,PLATES[hero].pov)
  image(pov,hero+'-pov-plate.png')
  const hand = layer(pov,'layer-pov-hand',1,null,'transform-origin:100% 100%;')
  image(hand,hero+'-pov-hand.png')
  const ring = layer(stage,'click-ring',34,{w:56,h:56},'border-radius:50%;border:2.5px solid #fff8d2ea;box-shadow:0 0 14px #fbbf248c;')
  const shoulder = layer(stage,'layer-shoulder-fg',40,null,'transform-origin:'+(hero==='chen'?'22%':'78%')+' 76%;')
  image(shoulder,hero+'-shoulder-fg.png')
  const edge = layer(stage,'vignette',60,null,'background:radial-gradient(ellipse at center,transparent 48%,rgba(8,17,32,.78) 100%);')
  // 保留出发时同事的实际站位，首尾接回 AG07 画布，避免走动中的同事瞬间归座。
  const office = document.querySelector('#living[data-living="ready"] canvas')
  let still
  if (office?.width && office.height) {
    const snapshot = document.createElement('canvas')
    snapshot.width = office.width
    snapshot.height = office.height
    const ctx = snapshot.getContext('2d')
    if (ctx) {
      ctx.drawImage(office,0,0)
      still = layer(stage,'office-handoff',61,OFFICE_CANVAS)
      snapshot.style.cssText = 'display:block;width:100%;height:100%'
      still.append(snapshot)
    }
  }
  const phase = route === 'exit' ? 'returning' : 'entering'
  return () => {
    const w = container.clientWidth, h = container.clientHeight
    const f = evaluateTransition(hero,phase,route,s.ms,w,h)
    shell.dataset.shot = f.activeShotId
    plane(back,f.officeVisible,f.officeOpacity,f.officeTransform,f.officeBlurPx)
    plane(portal,true,f.desktopOpacity,f.desktopTransform)
    plane(front,f.heroSeatVisible,f.heroSeatOpacity,f.heroSeatTransform,f.heroSeatBlurPx)
    plane(ots,f.otsVisible,f.otsOpacity,f.otsTransform,f.otsBlurPx)
    plane(pov,f.povVisible,f.povOpacity,f.povTransform)
    plane(hand,f.povHandVisible,f.povHandOpacity,f.povHandTransform)
    plane(shoulder,f.shoulderFgVisible,f.shoulderFgOpacity,f.shoulderFgTransform,f.shoulderFgBlurPx)
    const click = f.povClickRingOpacity
    plane(ring,click>.01,click,'translate(-50%,-50%) scale('+(.65+(1-click)*.75)+')')
    ring.style.left = f.povClickRingPos.x+'px'
    ring.style.top = f.povClickRingPos.y+'px'
    edge.style.opacity = f.vignetteOpacity
    const nearDesk = route==='exit' ? ROUTE_DURATIONS[hero].exit-s.ms : s.ms
    if (still) {
      const alpha = Math.max(0,1-nearDesk/(route==='daily'?65:135))
      plane(still,alpha>0,alpha,f.officeTransform)
    } else if (route !== 'exit') shell.style.opacity = Math.min(1,s.ms/(route==='first'?100:55))
    // AG07 将 16:9 画面完整放入投影幕，AG08 推镜按满屏裁切。
    // 同时缩放全部镜头层，在 4:3 投影上平滑切换，显示器与窗口保持同一透视。
    const blend = Math.max(0,1-nearDesk/(route==='first'?380:route==='daily'?145:255))
    if (blend>0 && w && h) {
      const {w:ow,h:oh} = OFFICE_CANVAS
      const cover = Math.max(w/ow,h/oh), fit = Math.min(w/ow,h/oh)
      const tx = Math.min(0,Math.max(w-ow*cover,w/2-(hero==='chen'?625:719)*cover))
      const ty = Math.min(0,Math.max(h-oh*cover,h/2-398*cover))
      const t = blend*blend*(3-2*blend)
      const ratio = fit/cover
      const x = ((w-ow*fit)/2-tx*ratio)*t
      const y = ((h-oh*fit)/2-ty*ratio)*t
      stage.style.transform = 'translate3d('+x+'px,'+y+'px,0) scale('+(1+(ratio-1)*t)+')'
    } else stage.style.transform = ''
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
  if (notify) s.onDone?.()
}
function sound(s) {
  if (s.paused || s.quiet || !s.stage) audio.stop()
  else audio.play(s.hero,s.route,s.ms)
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
    s.ms = Math.max(s.ms, time-origin)
    if (s.ms >= ROUTE_DURATIONS[s.hero][s.route]) return finish(true)
    s.draw()
    s.frame = requestAnimationFrame(animate)
  }
  s.frame = requestAnimationFrame(animate)
}
function play(container,{hero,route,desktop,quiet=false,paused=false,onDone}) {
  finish(false)
  const s = current = {hero,route:route==='quick'?'daily':route,container,desktop,quiet,paused,onDone,ms:0}
  function start(assets) {
    if (s !== current || s.ready) return
    s.ready = true
    s.assets = assets
    run(s)
  }
  // Failed media must never block access to the practical lesson.
  s.timer = setTimeout(() => start(null), 3000)
  prepare(hero).then(start)
}
function sync({quiet,paused}) {
  const s = current
  if (!s) return
  const wasPaused = s.paused, wasQuiet = s.quiet
  s.quiet = quiet ?? s.quiet
  s.paused = paused ?? s.paused
  if (s.paused) {
    cancelAnimationFrame(s.frame)
    audio.stop()
  } else if (wasPaused) run(s)
  else if (s.quiet !== wasQuiet) sound(s)
}

window.Shoulder24 = {play, sync, skip:() => finish(true), cancel:() => finish(false),
  preload:hero => prepare(hero).then(Boolean)}
