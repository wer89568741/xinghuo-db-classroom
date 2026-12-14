<script setup lang="ts">
// 陈一航镜头沿用已确认的分格、手部两帧与时间轴。桌面作为持久插槽随显示器一起推进。
import { computed } from 'vue'
import { compose, type Mode, type Phase } from '../../../work/antigravity/living-office/chen-cut/src/sequence'
import eye from '../../../work/antigravity/living-office/chen-cut/src/art/eye.png'
import pov from '../../../work/antigravity/living-office/chen-cut/src/art/desk.png'
import reach from '../../../work/antigravity/living-office/chen-cut/src/art/reach.png'
import press from '../../../work/antigravity/living-office/chen-cut/src/art/press.png'

const props = defineProps<{
  mode: Mode
  phase: Phase
  elapsed: number
  width: number
  height: number
}>()
const scene = computed(() => compose(props.mode, props.phase, props.elapsed, props.width, props.height))
</script>

<template>
  <div class="projection">
    <div v-show="phase !== 'desktop'" class="office-shot" :style="{ transform: scene.worldCamera }">
      <slot name="office" />
    </div>
    <div v-show="scene.screen" class="pov-shot">
      <img v-show="phase !== 'desktop'" :src="pov" class="monitor" :style="{ transform: scene.art }" alt="">
      <div class="live-desktop" :style="{ transform: phase === 'desktop' ? 'none' : scene.live }" :inert="phase !== 'desktop'">
        <slot name="desktop" />
      </div>
    </div>
    <div v-show="scene.hand || scene.panel" class="insert" :class="{ comic: scene.panel }">
      <div v-if="scene.panel" class="gaze" :style="{ transform: 'translateX(' + scene.eyeX + '%)' }">
        <img :src="eye" alt="" :style="{ transform: 'scale(' + scene.eyeZoom + ')', top: (-21 - 13 * scene.splitIn) + '%' }">
        <b class="glint" :style="{ opacity: Math.sin(Math.PI * Math.min(1, elapsed / 300)) }"></b>
      </div>
      <div class="action" :style="{ transform: scene.panel ? 'translateX(' + scene.handX + '%)' : '' }">
        <div class="mouse-view">
          <div class="hand-cels" :style="{ transform: scene.panel ? 'scale(' + (1.06 + 0.055 * scene.splitIn + scene.shock * 0.036) + ')' : scene.closeUp }">
            <img :src="reach" alt="">
            <img v-show="scene.press >= 0" :src="press" alt="">
            <svg v-if="scene.press >= 0" class="click-lines" viewBox="0 0 100 100" fill="none"
              :style="{ opacity: scene.flash, transform: 'scale(' + scene.burst + ')' }">
              <path d="M7 58L31 55 29 60Z M2 32L29 45 25 48Z M23 9L38 33 33 32Z M46 4L46 26 42 24Z" fill="#fffcde"/>
            </svg>
          </div>
        </div>
        <span v-if="scene.panel && scene.press >= 0" class="snap" :style="{ opacity: 1 - scene.pageOut }">咔哒<span>!</span></span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.projection { position: absolute; inset: 0; overflow: hidden; }
.office-shot, .live-desktop, .monitor { position: absolute; left: 0; top: 0; transform-origin: 0 0; }
.office-shot { width: 1344px; height: 756px; }
.pov-shot, .insert, .action, .gaze, .live-desktop, .mouse-view, .hand-cels {
  position: absolute;
  inset: 0;
  overflow: hidden;
}
.monitor { width: 1672px; height: 941px; }
.insert, .monitor { user-select: none; pointer-events: none; }
.insert img { position: absolute; width: 100%; height: 100%; object-fit: cover; }
.hand-cels { transform-origin: 27% 40%; }
.click-lines {
  position: absolute;
  top: 36%;
  left: 20%;
  width: 19%;
  translate: -50% -50%;
  filter: drop-shadow(0 2px 1px #cd7424);
}
.gaze { background: #321c23; }
.gaze img { transform-origin: 55% 54%; height: 134%; }
.glint {
  position: absolute;
  width: 7vw;
  aspect-ratio: 1;
  left: 63%;
  top: 39.5%;
  translate: -50% -50%;
  background: radial-gradient(closest-side, #fffde4 2%, #fffabf7d 25%, transparent 100%);
  mix-blend-mode: screen;
}
.glint::before {
  content: "";
  position: absolute;
  inset: 48% -120%;
  background: linear-gradient(90deg, transparent, #fffde6 50%, transparent);
  rotate: -14deg;
}
.comic .action {
  background: #222337;
  clip-path: polygon(0 62%, 100% 43%, 100% 100%, 0 100%);
}
.comic .action::before {
  content: "";
  position: absolute;
  inset: 0;
  background: #fff8df;
  clip-path: polygon(0 62.6%, 100% 43.6%, 100% 100%, 0 100%);
}
.comic .mouse-view { clip-path: polygon(0 63.7%, 100% 44.7%, 100% 100%, 0 100%); }
.comic .hand-cels { top: 42%; bottom: -42%; }
.snap {
  position: absolute;
  top: 64%;
  left: 53%;
  font: 1000 7.6vw/1 "Microsoft YaHei", sans-serif;
  -webkit-text-stroke: 0.76vw #1e2433;
  paint-order: stroke fill;
  color: #fffcde;
  transform: rotate(-11deg) skew(-18deg);
  filter: drop-shadow(0.25vw 0.3vw 0 #e28d3e);
  letter-spacing: -0.06em;
}
.snap span { color: #ffca51; font-size: 1.35em; margin-left: 0.08em; }
</style>
