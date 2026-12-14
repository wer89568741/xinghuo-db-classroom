<script setup lang="ts">
import { computed } from 'vue'
import { composeTang, type TangCutMode, type TangCutPhase } from './tangSequence'
import deskArt from './art/desk.jpg'
import reachArt from './art/reach.jpg'
import pressArt from './art/press.jpg'
import eyeArt from './art/eye.jpg'

const props = defineProps<{
  mode: TangCutMode
  phase: TangCutPhase
  elapsed: number
  width: number
  height: number
}>()

const scene = computed(() =>
  composeTang(props.mode, props.phase, props.elapsed, Math.max(1, props.width), Math.max(1, props.height)),
)

const glintOpacity = computed(() => Math.sin(Math.PI * Math.min(1, Math.max(0, props.elapsed) / 300)))
</script>

<template>
  <div
    class="ag04-tang-cut"
    :data-mode="mode"
    :data-phase="phase"
    data-testid="tang-cut-stage"
  >
    <!-- 宿主办公室插槽：始终保留同一组件实例，角色与椅子留在原位 -->
    <div
      class="ag04-office-shot"
      :inert="phase !== 'office' || undefined"
      :style="{ transform: scene.worldCamera }"
      data-testid="tang-office-layer"
    >
      <slot name="office" />
    </div>

    <!-- B 桌近景显示器与宿主实时桌面插槽：保留同一组件实例 -->
    <div v-show="scene.screen" class="ag04-pov-shot" data-testid="tang-pov-layer">
      <img
        v-show="phase !== 'desktop'"
        :src="deskArt"
        alt=""
        class="ag04-monitor-plate"
        :style="{ transform: scene.art }"
        draggable="false"
      />
      <div
        class="ag04-live-desktop"
        :inert="phase !== 'desktop' || undefined"
        :style="{ transform: scene.live }"
        data-testid="tang-desktop-layer"
      >
        <slot name="desktop" />
      </div>
    </div>

    <!-- 手部点击近景（首次进入）与眼神/手部斜分格（剧情分镜） -->
    <div
      v-show="scene.hand || scene.panel"
      class="ag04-insert"
      :class="{ 'is-comic': scene.panel }"
      data-testid="tang-insert-layer"
      aria-hidden="true"
    >
      <div
        v-if="scene.panel"
        class="ag04-gaze"
        :style="{ transform: `translateX(${scene.eyeX}%)` }"
      >
        <img
          :src="eyeArt"
          alt=""
          :style="{ transform: `scale(${scene.eyeZoom})`, top: `${-18 - 11 * scene.splitIn}%` }"
          draggable="false"
        />
        <b class="ag04-glint" :style="{ opacity: glintOpacity }"></b>
      </div>

      <div
        class="ag04-action"
        :style="{ transform: scene.panel ? `translateX(${scene.handX}%)` : '' }"
      >
        <div class="ag04-mouse-view">
          <div
            class="ag04-hand-cels"
            :style="{
              transform: scene.panel
                ? `scale(${1.05 + 0.055 * scene.splitIn + scene.shock * 0.034})`
                : scene.closeUp,
            }"
          >
            <img :src="reachArt" alt="" draggable="false" />
            <img v-show="scene.press >= 0" :src="pressArt" alt="" draggable="false" />
            <svg
              v-if="scene.press >= 0"
              class="ag04-click-lines"
              viewBox="0 0 100 100"
              fill="none"
              :style="{ opacity: scene.flash, transform: `scale(${scene.burst})` }"
            >
              <path
                d="M7 58L31 55 29 60Z M2 32L29 45 25 48Z M23 9L38 33 33 32Z M46 4L46 26 42 24Z"
                fill="#fffcde"
              />
            </svg>
          </div>
        </div>
        <span
          v-if="scene.panel && scene.press >= 0"
          class="ag04-snap"
          :style="{ opacity: 1 - scene.pageOut }"
        >
          咔哒<span>!</span>
        </span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ag04-tang-cut {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #21334c;
  isolation: isolate;
}

.ag04-office-shot,
.ag04-live-desktop,
.ag04-monitor-plate {
  position: absolute;
  left: 0;
  top: 0;
  transform-origin: 0 0;
}

.ag04-office-shot {
  width: 1344px;
  height: 756px;
}

.ag04-pov-shot,
.ag04-insert,
.ag04-action,
.ag04-gaze,
.ag04-live-desktop,
.ag04-mouse-view,
.ag04-hand-cels {
  position: absolute;
  inset: 0;
  overflow: hidden;
}

.ag04-monitor-plate {
  width: 1344px;
  height: 756px;
  user-select: none;
  pointer-events: none;
}

.ag04-insert {
  user-select: none;
  pointer-events: none;
}

.ag04-insert img {
  position: absolute;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.ag04-hand-cels {
  transform-origin: 34% 46%;
}

.ag04-click-lines {
  position: absolute;
  top: 39%;
  left: 31%;
  width: 17%;
  translate: -50% -50%;
  filter: drop-shadow(0 2px 1px #c2543a);
}

.ag04-gaze {
  background: #2e1d26;
}

.ag04-gaze img {
  transform-origin: 54% 52%;
  height: 130%;
}

.ag04-glint {
  position: absolute;
  width: 6.5vw;
  aspect-ratio: 1;
  left: 55%;
  top: 44%;
  translate: -50% -50%;
  background: radial-gradient(closest-side, #fffde4 2%, #ffd7b380 28%, transparent 100%);
  mix-blend-mode: screen;
}

.ag04-glint::before {
  content: "";
  position: absolute;
  inset: 48% -120%;
  background: linear-gradient(90deg, transparent, #fffde6 50%, transparent);
  rotate: 14deg;
}

/* 唐悦斜分格方向与陈一航区分：左下向右上斜切，贴合 B 桌右侧视角与向右延伸的笔触 */
.ag04-insert.is-comic .ag04-action {
  background: #222337;
  clip-path: polygon(0 45%, 100% 62%, 100% 100%, 0 100%);
}

.ag04-insert.is-comic .ag04-action::before {
  content: "";
  position: absolute;
  inset: 0;
  background: #fff5e1;
  clip-path: polygon(0 45.7%, 100% 62.7%, 100% 100%, 0 100%);
}

.ag04-insert.is-comic .ag04-mouse-view {
  clip-path: polygon(0 46.8%, 100% 63.8%, 100% 100%, 0 100%);
}

.ag04-insert.is-comic .ag04-hand-cels {
  top: 38%;
  bottom: -38%;
}

.ag04-snap {
  position: absolute;
  top: 63%;
  left: 16%;
  font: 900 7vw/1 "Microsoft YaHei", sans-serif;
  -webkit-text-stroke: 0.68vw #1e2433;
  paint-order: stroke fill;
  color: #fffcde;
  transform: rotate(9deg) skew(14deg);
  filter: drop-shadow(0.24vw 0.28vw 0 #c2543a);
  letter-spacing: -0.05em;
}

.ag04-snap span {
  color: #ffb85c;
  font-size: 1.32em;
  margin-left: 0.08em;
}
</style>
