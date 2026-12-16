<script setup lang="ts">
import { computed } from 'vue'
import type { HeroId } from '../core/types'
import chenDesk from '../assets/legacy/chen/desk.png'
import chenReach from '../assets/legacy/chen/reach.png'
import chenPress from '../assets/legacy/chen/press.png'
import chenEye from '../assets/legacy/chen/eye.png'
import tangDesk from '../assets/legacy/tang/desk.jpg'
import tangReach from '../assets/legacy/tang/reach.jpg'
import tangPress from '../assets/legacy/tang/press.jpg'
import tangEye from '../assets/legacy/tang/eye.jpg'
import bgOffice from '../assets/office/bg-empty.jpg'
import seatChen from '../assets/office/seat-chen-work.png'
import seatTang from '../assets/office/seat-tang-work.png'
import seatSu from '../assets/office/seat-su-work.png'
import seatXu from '../assets/office/seat-xu-work.png'
import xiangjiangWall from '../assets/office/xiangjiang.png'

/**
 * Legacy v1 Transition Replay Component (Read-only faithful recreation of AG03 chen-cut / AG04 TangCut)
 * Used inside Director Mode so the user can directly compare Old vs New AG08 transitions
 * side-by-side or via instant toggle, and for rendering the Old vs New comparison video.
 */
const props = defineProps<{
  hero: HeroId
  mode: 'first' | 'daily' | 'drama' | 'exit'
  elapsedMs: number
  width: number
  height: number
}>()

const LEGACY_LEN = { first: 1300, daily: 600, drama: 900, exit: 460 } as const
const LEGACY_POV = { first: 600, daily: 130, drama: 530, exit: 200 } as const
const LEGACY_CLICK = { first: 460, daily: 130, drama: 380, exit: 0 } as const

function ramp(x: number, a: number, b: number) {
  return Math.min(1, Math.max(0, (x - a) / Math.max(1e-6, b - a)))
}
function ease(x: number) {
  return x * x * (3 - 2 * x)
}
function glide(x: number) {
  return 1 - (1 - x) ** 3
}
function matrix(x: number, y: number, sx: number, sy = sx) {
  return `translate3d(${x}px,${y}px,0) scale(${sx},${sy})`
}

const isChen = computed(() => props.hero === 'chen')

const artSet = computed(() =>
  isChen.value
    ? { desk: chenDesk, reach: chenReach, press: chenPress, eye: chenEye, w: 1672, h: 941, sx0: 323, sy0: 93, sw: 1025, sh: 533 }
    : { desk: tangDesk, reach: tangReach, press: tangPress, eye: tangEye, w: 1344, h: 756, sx0: 269, sy0: 158, sw: 621, sh: 370 },
)

const scene = computed(() => {
  const mode = props.mode
  const len = LEGACY_LEN[mode]
  const t = Math.min(len, Math.max(0, props.elapsedMs))
  const w = Math.max(1, props.width)
  const h = Math.max(1, props.height)
  const back = mode === 'exit'
  const comic = mode === 'drama'
  const screen = (!back && t >= LEGACY_POV[mode]) || (back && t < 200)
  const hand = mode === 'first' && t >= 260 && !screen
  const panel = comic && t < 615
  const press = t - LEGACY_CLICK[mode]

  const push = !back ? ramp(t, 0, mode === 'first' ? 260 : 140) ** 2 : 0
  const zoom = back
    ? (1 - glide(ramp(t, 200, 460))) * 0.50
    : push * (mode === 'daily' ? 0.16 : 0.44)

  const base = Math.max(w / 1344, h / 756)
  const centerX = isChen.value
    ? Math.min(672, 486 + (w / base) * 0.139) + (492 - Math.min(672, 486 + (w / base) * 0.139)) * zoom * 2.14
    : Math.max(672, 858 - (w / base) * 0.139) + (816 - Math.max(672, 858 - (w / base) * 0.139)) * zoom * 1.92
  const originY = Math.min(478, Math.max(378, 460 - (h / base) * 0.11))
  const centerY = originY + (474 - originY) * zoom * 1.64
  const k = base * (1 + zoom)
  const worldCamera = matrix(w / 2 - centerX * k, h / 2 - centerY * k, k)

  const dolly = back
    ? 1 - 0.80 * ramp(t, 0, 200) ** 1.7
    : ease(ramp(t, LEGACY_POV[mode], len))

  const a = artSet.value
  let x = 0, y = 0, rw = w, rh = h
  if (isChen.value) {
    const fill = mode === 'daily' ? 0.756 : mode === 'drama' ? 0.705 : 0.688
    rw = w * (fill + (1 - fill) * dolly)
    rh = h * (fill - 0.035 + (1.035 - fill) * dolly)
    x = (w - rw) / 2
    y = h * 0.1 * (1 - dolly)
  } else {
    const startP = mode === 'daily' ? 0.22 : mode === 'drama' ? 0.10 : 0.0
    const p = startP + (1 - startP) * dolly
    const rx0 = a.sx0 / a.w
    const ry0 = a.sy0 / a.h
    const rw0 = a.sw / a.w
    const rh0 = a.sh / a.h
    x = w * rx0 * (1 - p)
    y = h * ry0 * (1 - p)
    rw = w * (rw0 + (1 - rw0) * p)
    rh = h * (rh0 + (1 - rh0) * p)
  }
  const sx = rw / a.sw
  const sy = rh / a.sh
  const art = matrix(x - a.sx0 * sx, y - a.sy0 * sy, sx, sy)
  const live = matrix(x, y, rw / w, rh / h)

  const shock = Math.sin(Math.PI * ramp(press, 0, 83))
  const handScale = 1.02 + 0.105 * ramp(t, 260, 600) + shock * 0.02
  const pageIn = glide(ramp(t, 0, 112))
  const splitIn = glide(ramp(t, 143, 280))
  const pageOut = ease(ramp(t, 530, 615))

  return {
    worldCamera,
    screen,
    hand,
    panel,
    art,
    live,
    press,
    shock,
    closeUp: `translateY(${shock * 0.55}%) scale(${handScale})`,
    eyeZoom: 1 + 0.18 * ramp(t, 0, 560) + 0.022 * shock,
    eyeX: isChen.value ? 100 * (pageIn - 1) - 105 * pageOut : 100 * (1 - pageIn) + 105 * pageOut,
    handX: isChen.value ? 100 * (1 - splitIn) + 106 * pageOut : -100 * (1 - splitIn) - 106 * pageOut,
    splitIn,
    pageOut,
  }
})
</script>

<template>
  <div class="legacy-stage" :class="{ 'is-tang': !isChen }">
    <div class="legacy-office" :style="{ transform: scene.worldCamera }">
      <img class="bg" :src="bgOffice" alt="" draggable="false" />
      <div class="mini-screen" :style="isChen ? { left: '468px', top: '399px', width: '113px', height: '73px' } : { left: '738px', top: '399px', width: '115px', height: '72px' }">
        <img :src="xiangjiangWall" alt="" />
      </div>
      <img class="seat" :src="seatSu" style="left:669.28px;top:230.01px;width:167.26px;height:229.52px" alt="" />
      <img class="seat" :src="seatXu" style="left:1028.01px;top:273.49px;width:169.73px;height:274.48px" alt="" />
      <img class="seat" :src="seatChen" style="left:377.01px;top:355.52px;width:187.02px;height:332.29px" alt="" />
      <img class="seat" :src="seatTang" style="left:766.62px;top:365.89px;width:171.21px;height:321.92px" alt="" />
    </div>

    <div v-show="scene.screen" class="legacy-pov">
      <img :src="artSet.desk" class="legacy-plate" :style="{ width: `${artSet.w}px`, height: `${artSet.h}px`, transform: scene.art }" alt="" />
      <div class="legacy-live" :style="{ transform: scene.live }">
        <div class="legacy-mock-desktop" :style="{ backgroundImage: `url(${xiangjiangWall})` }">
          <div class="mock-win">
            <div class="mock-bar">SSMS · XiangNong_Lab（旧版切镜对照）</div>
            <div class="mock-code">SELECT ProductID, Name, Price FROM dbo.Product;</div>
          </div>
          <div class="mock-tb" />
        </div>
      </div>
    </div>

    <div v-show="scene.hand || scene.panel" class="legacy-insert" :class="{ comic: scene.panel }">
      <div v-if="scene.panel" class="legacy-gaze" :style="{ transform: `translateX(${scene.eyeX}%)` }">
        <img :src="artSet.eye" alt="" :style="{ transform: `scale(${scene.eyeZoom})`, top: `${-19 - 11 * scene.splitIn}%` }" />
      </div>
      <div class="legacy-action" :style="{ transform: scene.panel ? `translateX(${scene.handX}%)` : '' }">
        <div class="legacy-mouse">
          <div
            class="legacy-hand"
            :style="{ transform: scene.panel ? `scale(${1.05 + 0.055 * scene.splitIn + scene.shock * 0.034})` : scene.closeUp }"
          >
            <img :src="artSet.reach" alt="" />
            <img v-show="scene.press >= 0" :src="artSet.press" alt="" />
          </div>
        </div>
        <span v-if="scene.panel && scene.press >= 0" class="legacy-snap" :style="{ opacity: 1 - scene.pageOut }">咔哒!</span>
      </div>
    </div>

    <div class="legacy-tag">旧版转场（无过肩推镜 · 硬切手部）</div>
  </div>
</template>

<style scoped>
.legacy-stage {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #1d2d44;
}
.legacy-office, .legacy-plate, .legacy-live {
  position: absolute;
  left: 0;
  top: 0;
  transform-origin: 0 0;
}
.legacy-office {
  width: 1344px;
  height: 756px;
}
.legacy-office .bg { width: 100%; height: 100%; display: block; }
.legacy-office .seat { position: absolute; pointer-events: none; }
.mini-screen { position: absolute; overflow: hidden; border-radius: 2px; }
.mini-screen img { width: 100%; height: 100%; object-fit: cover; }

.legacy-pov, .legacy-insert, .legacy-gaze, .legacy-action, .legacy-mouse, .legacy-hand, .legacy-live {
  position: absolute;
  inset: 0;
  overflow: hidden;
}
.legacy-mock-desktop {
  width: 100%;
  height: 100%;
  background-size: cover;
  background-position: center;
  position: relative;
}
.mock-win {
  position: absolute;
  left: 9%;
  top: 6%;
  width: 56%;
  height: 72%;
  background: #fff;
  border-radius: 8px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
  overflow: hidden;
}
.mock-bar {
  padding: 8px 12px;
  background: #dceafe;
  font-size: 13px;
  font-weight: 600;
  color: #162e49;
}
.mock-code {
  padding: 14px;
  font: 14px Consolas, monospace;
  color: #1e293b;
}
.mock-tb {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 44px;
  background: rgba(235, 244, 255, 0.94);
}
.legacy-insert img {
  position: absolute;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.legacy-gaze img { height: 132%; }
.legacy-insert.comic .legacy-action {
  background: #222337;
  clip-path: polygon(0 62%, 100% 43%, 100% 100%, 0 100%);
}
.legacy-stage.is-tang .legacy-insert.comic .legacy-action {
  clip-path: polygon(0 45%, 100% 62%, 100% 100%, 0 100%);
}
.legacy-insert.comic .legacy-hand { top: 40%; bottom: -40%; }
.legacy-snap {
  position: absolute;
  top: 62%;
  left: 52%;
  font: 900 44px/1 "Microsoft YaHei", sans-serif;
  color: #fffcde;
  -webkit-text-stroke: 4px #1e2433;
  paint-order: stroke fill;
  transform: rotate(-10deg) skew(-14deg);
}
.legacy-stage.is-tang .legacy-snap { left: 16%; transform: rotate(9deg) skew(14deg); }
.legacy-tag {
  position: absolute;
  top: 10px;
  left: 10px;
  padding: 4px 10px;
  border-radius: 6px;
  background: rgba(15, 23, 42, 0.78);
  color: #e2e8f0;
  font-size: 12px;
  font-weight: 600;
  z-index: 20;
}
</style>
