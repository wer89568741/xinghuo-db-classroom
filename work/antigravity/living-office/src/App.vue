<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { ArrowLeft, Coffee, DoorOpen, Eye, Monitor, Pause, Play, Sparkles, Users, Volume1, MessageSquare } from '@lucide/vue'
import OfficeWorld from './components/OfficeWorld.vue'
import Desktop from './desktop/Desktop.vue'
import { DESK_W, bootDesktop, desk } from './desktop/store'
import { CANVAS, CAST, NAMES, SCREENS, type Who } from './scene/layout'
import { MAX_AWAY, awayCount, force, seatAll, summon, tick, world } from './scene/engine'
import { preloadAll } from './scene/assets'

const vp = reactive({ w: window.innerWidth, h: window.innerHeight })
const phase = ref<'office' | 'zoom-in' | 'computer' | 'zoom-out'>('office')
const transitionMode = ref<'pop' | 'shoulder'>('pop')
const overlayVisible = ref(false)
const overlayExpanded = ref(false)
const showNames = ref(false)
const showControls = ref(true)
const reduced = ref(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)
const speed = ref(1)
const demoWho = ref<Who>('lu')
const ready = ref(false)
const enterCount = ref(0)

function onResize(): void {
  vp.w = window.innerWidth
  vp.h = window.innerHeight
}

const fit = computed(() => {
  const k = Math.min(vp.w / CANVAS.w, vp.h / CANVAS.h)
  return { k, x: (vp.w - CANVAS.w * k) / 2, y: (vp.h - CANVAS.h * k) / 2 }
})

const target = computed(() => {
  const s = SCREENS[world.hero]
  let th = vp.h * 0.95
  let tw = (th * s.w) / s.h
  if (tw > vp.w * 0.97) {
    tw = vp.w * 0.97
    th = (tw * s.h) / s.w
  }
  const tx = (vp.w - tw) / 2
  const ty = (vp.h - th) / 2
  const k = tw / s.w
  return { tw, th, tx, ty, k, x: tx - s.x * k, y: ty - s.y * k }
})

/** pop 模式：办公室背景只轻推到工位特写（1.42×）并柔和虚化，绝不穿过主角后脑勺。 */
const popCam = computed(() => {
  const s = SCREENS[world.hero]
  const k = fit.value.k * 1.42
  const cx = s.x + s.w / 2
  const cy = s.y + s.h / 2
  return { k, x: vp.w / 2 - cx * k, y: vp.h / 2 - cy * k }
})

const zoomed = computed(() => phase.value === 'zoom-in' || phase.value === 'computer')
const POP_MS = 560
const SHOULDER_MS = 780

const worldStyle = computed(() => {
  const isPop = transitionMode.value === 'pop'
  const dest = isPop ? popCam.value : { x: target.value.x, y: target.value.y, k: target.value.k }
  const t = zoomed.value ? dest : fit.value
  const animate = (phase.value === 'zoom-in' || phase.value === 'zoom-out') && !reduced.value
  const ms = isPop ? POP_MS : SHOULDER_MS
  const ease = isPop ? 'cubic-bezier(0.22, 1, 0.36, 1)' : 'cubic-bezier(0.42, 0, 0.18, 1)'
  const blurOn = isPop && zoomed.value
  return {
    transform: `translate(${t.x}px, ${t.y}px) scale(${t.k})`,
    filter: blurOn ? 'blur(5px) brightness(0.76)' : 'none',
    transition: animate ? `transform ${ms}ms ${ease}, filter ${ms}ms ease` : 'none',
  }
})

/** FLIP：桌面层从主角显示器在视口中的精确矩形展开到全屏目标框。 */
const overlayStyle = computed(() => {
  const t = target.value
  const base: Record<string, string | number> = {
    left: `${t.tx}px`,
    top: `${t.ty}px`,
    width: `${t.tw}px`,
    height: `${t.th}px`,
    transformOrigin: '0 0',
  }
  if (transitionMode.value === 'pop') {
    const s = SCREENS[world.hero]
    const sx = fit.value.x + s.x * fit.value.k
    const sy = fit.value.y + s.y * fit.value.k
    const sw = s.w * fit.value.k
    const sh = s.h * fit.value.k
    const dx = sx - t.tx
    const dy = sy - t.ty
    const rx = sw / t.tw
    const ry = sh / t.th
    const animate = !reduced.value
    base.transform = overlayExpanded.value ? 'translate(0px, 0px) scale(1, 1)' : `translate(${dx}px, ${dy}px) scale(${rx}, ${ry})`
    base.borderRadius = overlayExpanded.value ? '6px' : '16px'
    base.boxShadow = overlayExpanded.value
      ? '0 24px 64px rgba(10, 18, 28, 0.55), 0 0 0 1px rgba(255, 255, 255, 0.12)'
      : '0 6px 20px rgba(10, 18, 28, 0.28)'
    base.transition = animate
      ? `transform ${POP_MS}ms cubic-bezier(0.22, 1, 0.36, 1), border-radius ${POP_MS}ms ease, box-shadow ${POP_MS}ms ease`
      : 'none'
  }
  return base
})
const deskScale = computed(() => target.value.tw / DESK_W)

function syncDeskHeight(): void {
  const s = SCREENS[world.hero]
  desk.height = Math.round((DESK_W * s.h) / s.w)
}

function wait(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}

function nextFrame(): Promise<void> {
  return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
}

async function enterComputer(): Promise<void> {
  if (phase.value !== 'office') return
  phase.value = 'zoom-in' // 先占位，连点只进入一次
  enterCount.value++
  if (!summon(world.hero)) {
    phase.value = 'office'
    const t0 = performance.now()
    while (world.actors[world.hero].activity !== 'seated' && performance.now() - t0 < 4000) await wait(50)
    if (world.actors[world.hero].activity !== 'seated') seatAll()
    phase.value = 'zoom-in'
  }
  world.actors[world.hero].pose = 'work'
  if (transitionMode.value === 'pop') {
    overlayExpanded.value = false
    overlayVisible.value = true
    await nextTick()
    if (!reduced.value) await nextFrame()
    overlayExpanded.value = true
    await wait(reduced.value ? 0 : POP_MS + 20)
  } else {
    await nextTick()
    await wait(reduced.value ? 0 : SHOULDER_MS + 20)
    overlayVisible.value = true
    overlayExpanded.value = true
  }
  world.paused = true // 进入电脑后停止后台走动
  phase.value = 'computer'
  await nextTick()
  ;(document.querySelector('.overlay [data-testid="ssms-editor"]') as HTMLTextAreaElement | null)?.focus()
}

async function leaveComputer(): Promise<void> {
  if (phase.value !== 'computer') return
  phase.value = 'zoom-out'
  if (transitionMode.value === 'pop') {
    overlayExpanded.value = false
    await wait(reduced.value ? 0 : POP_MS + 20)
    overlayVisible.value = false
  } else {
    overlayVisible.value = false
    overlayExpanded.value = false
    await wait(reduced.value ? 0 : SHOULDER_MS + 20)
  }
  phase.value = 'office'
  world.paused = pausedByTeacher.value
}

const pausedByTeacher = ref(false)
function togglePause(): void {
  pausedByTeacher.value = !pausedByTeacher.value
  world.paused = pausedByTeacher.value
}

function setHero(h: 'chen' | 'tang'): void {
  if (world.hero === h || phase.value !== 'office') return
  world.hero = h
  seatAll()
  syncDeskHeight()
}

function toggleQuiet(): void {
  world.quiet = !world.quiet
  if (world.quiet) seatAll()
}

const away = computed(() => awayCount())

let raf = 0
let last = 0
function loop(t: number): void {
  const dt = Math.min(0.05, (t - (last || t)) / 1000)
  last = t
  tick(dt * speed.value)
  raf = requestAnimationFrame(loop)
}

function onKey(e: KeyboardEvent): void {
  if (e.key === 'Escape' && phase.value === 'computer') leaveComputer()
  if ((e.key === 'h' || e.key === 'H') && phase.value === 'office' && !(e.target instanceof HTMLTextAreaElement)) showControls.value = !showControls.value
}

onMounted(async () => {
  window.addEventListener('resize', onResize)
  window.addEventListener('keydown', onKey)
  syncDeskHeight()
  await Promise.all([preloadAll(), bootDesktop()])
  ready.value = true
  raf = requestAnimationFrame(loop)
  ;(window as unknown as Record<string, unknown>).__office = { world, desk, force, seatAll, enterComputer, leaveComputer, phase, enterCount }
})
onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  window.removeEventListener('resize', onResize)
  window.removeEventListener('keydown', onKey)
})
</script>

<template>
  <div class="app" :class="phase">
    <div class="stage">
      <OfficeWorld
        :style="worldStyle"
        :show-names="showNames"
        :zooming="zoomed"
        :in-computer="overlayVisible"
        :transition-mode="transitionMode"
        @enter="enterComputer"
      />
    </div>

    <transition name="bezel">
      <div v-if="overlayVisible && (transitionMode === 'shoulder' || overlayExpanded)" class="bezel" :class="transitionMode" />
    </transition>
    <div
      v-if="overlayVisible"
      class="overlay"
      :class="{ interactive: phase === 'computer' }"
      :style="overlayStyle"
      :data-testid="phase === 'computer' ? 'computer' : 'computer-anim'"
    >
      <Desktop :mini="phase !== 'computer'" :scale="deskScale" :owner="NAMES[world.hero]" />
    </div>
    <button v-if="phase === 'computer'" class="back" data-testid="back-office" @click="leaveComputer"><ArrowLeft :size="16" /> 返回 <kbd>Esc</kbd></button>

    <header v-if="phase === 'office'" class="chip">
      <span class="dot" />AG03 · 活办公室小样
      <small>素材为 AI 生成待评审 · 电脑内为教学模拟 · H 键显隐控制栏</small>
    </header>

    <footer v-if="phase === 'office' && showControls" class="controls">
      <div class="grp">
        <span class="lbl">主角</span>
        <button :class="{ on: world.hero === 'chen' }" data-testid="hero-chen" @click="setHero('chen')">陈一航 A 桌</button>
        <button :class="{ on: world.hero === 'tang' }" data-testid="hero-tang" @click="setHero('tang')">唐悦 B 桌</button>
        <button class="primary" data-testid="enter-computer" :disabled="!ready" @click="enterComputer"><Monitor :size="16" /> 进入电脑</button>
      </div>
      <div class="grp">
        <span class="lbl">课堂</span>
        <button :class="{ on: world.ticketOn }" data-testid="ticket" @click="world.ticketOn = !world.ticketOn">
          <Sparkles :size="15" /> {{ world.ticketOn ? '工单中：主角与苏瑾在忙' : '空闲：大家可以摸鱼' }}
        </button>
        <button :class="{ on: pausedByTeacher }" data-testid="pause" @click="togglePause"><component :is="pausedByTeacher ? Play : Pause" :size="15" /> {{ pausedByTeacher ? '继续' : '暂停' }}</button>
        <button :class="{ on: world.quiet }" data-testid="quiet" @click="toggleQuiet"><Volume1 :size="15" /> 一键安静</button>
        <button :class="{ on: showNames }" @click="showNames = !showNames"><Eye :size="15" /> 姓名</button>
        <span class="meter" data-testid="away">离座 {{ away }}/{{ MAX_AWAY }}</span>
      </div>
      <div class="grp">
        <span class="lbl">演示</span>
        <select v-model="demoWho" data-testid="demo-who">
          <option v-for="w in CAST" :key="w" :value="w">{{ NAMES[w] }}</option>
        </select>
        <button data-testid="demo-coffee" @click="force(demoWho, 'coffee')"><Coffee :size="15" /> 喝咖啡</button>
        <button data-testid="demo-restroom" @click="force(demoWho, 'restroom')"><DoorOpen :size="15" /> 洗手间</button>
        <button data-testid="demo-visit" @click="force(demoWho, 'visit')"><MessageSquare :size="15" /> 串门</button>
        <button data-testid="demo-slack" @click="force(demoWho, world.actors[demoWho].pose === 'work' ? 'slack' : 'work')"><Users :size="15" /> 摸鱼/干活</button>
        <select v-model="transitionMode" title="进入电脑转场方式" data-testid="transition-mode">
          <option value="pop">转场：屏幕展开</option>
          <option value="shoulder">转场：绕肩推镜</option>
        </select>
        <select v-model.number="speed" title="演示倍速">
          <option :value="1">1×</option>
          <option :value="2">2×</option>
          <option :value="4">4×</option>
        </select>
        <label class="rm"><input v-model="reduced" type="checkbox" /> 减少动态</label>
      </div>
    </footer>
  </div>
</template>

<style>
html,
body,
#app {
  margin: 0;
  height: 100%;
  overflow: hidden;
  background: #f4f1ec;
}
* {
  box-sizing: border-box;
}
button,
select {
  font: inherit;
}
</style>

<style scoped>
.app {
  position: fixed;
  inset: 0;
  font-family: 'Microsoft YaHei UI', 'Microsoft YaHei', 'PingFang SC', sans-serif;
  color: #203043;
}
.stage {
  position: absolute;
  inset: 0;
  overflow: hidden;
}
.bezel {
  position: absolute;
  inset: 0;
  background: #16191e;
  z-index: 50;
}
.bezel.pop {
  background: rgba(16, 22, 30, 0.42);
}
.bezel-enter-active,
.bezel-leave-active {
  transition: opacity 0.42s ease;
}
.bezel-enter-from,
.bezel-leave-to {
  opacity: 0;
}
.overlay {
  position: absolute;
  z-index: 60;
  overflow: hidden;
  border-radius: 3px;
  box-shadow: 0 0 0 1px #000;
  pointer-events: none;
  will-change: transform;
}
.overlay.interactive {
  pointer-events: auto;
}
.back {
  position: absolute;
  z-index: 70;
  left: 8px;
  top: 8px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 8px;
  border: 1px solid #3a414c;
  border-radius: 8px;
  background: #22272f;
  color: #e6edf5;
  font-size: 14px;
  cursor: pointer;
  opacity: 0.85;
}
.back:hover {
  opacity: 1;
}
.back kbd {
  padding: 0 5px;
  border-radius: 4px;
  background: #3a414c;
  font-size: 11px;
}
.chip {
  position: absolute;
  left: 16px;
  top: 14px;
  z-index: 40;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 14px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.92);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.1);
  font-weight: 700;
  font-size: 14px;
}
.chip small {
  font-weight: 400;
  color: #6a7889;
}
.dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: #ff8534;
  box-shadow: 0 0 0 3px #ffe3cf;
}
.controls {
  position: absolute;
  left: 50%;
  bottom: 12px;
  transform: translateX(-50%);
  z-index: 40;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px 14px;
  max-width: calc(100vw - 24px);
  padding: 9px 14px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.94);
  box-shadow: 0 8px 26px rgba(0, 0, 0, 0.14);
  font-size: 13px;
}
.grp {
  display: flex;
  align-items: center;
  gap: 6px;
}
.lbl {
  color: #7a8796;
  font-size: 12px;
}
.controls button,
.controls select {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 10px;
  border: 1px solid #d6dde5;
  border-radius: 8px;
  background: #fff;
  color: #203043;
  cursor: pointer;
}
.controls button.on {
  background: #e0f4e9;
  border-color: #86c7a6;
  color: #075b48;
}
.controls button.primary {
  background: #086450;
  border-color: #086450;
  color: #fff;
  font-weight: 700;
}
.meter {
  padding: 4px 9px;
  border-radius: 8px;
  background: #fff4e8;
  color: #9a4d10;
  font-variant-numeric: tabular-nums;
}
.rm {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: #5b6b7d;
}
</style>
