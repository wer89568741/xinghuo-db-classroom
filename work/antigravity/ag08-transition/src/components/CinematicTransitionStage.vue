<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  evaluateTransition,
  OFFICE_CANVAS,
  OFFICE_SCREENS,
  PLATES,
} from '../core/timeline'
import type {
  DirectorTuning,
  HeroId,
  TransitionPhase,
  TransitionRoute,
} from '../core/types'
import { DEFAULT_TUNING } from '../core/types'

import bgOffice from '../assets/office/bg-empty.jpg'
import seatChenWork from '../assets/office/seat-chen-work.png'
import seatTangWork from '../assets/office/seat-tang-work.png'
import seatSuWork from '../assets/office/seat-su-work.png'
import seatSuSlack from '../assets/office/seat-su-slack.png'
import seatXuWork from '../assets/office/seat-xu-work.png'
import seatXuSlack from '../assets/office/seat-xu-slack.png'
import avatarChen from '../assets/office/avatar-chen.jpg'
import avatarTang from '../assets/office/avatar-tang.jpg'
import xiangjiangWall from '../assets/office/xiangjiang.png'

import chenOtsPlate from '../assets/processed/chen-ots-plate.png'
import tangOtsPlate from '../assets/processed/tang-ots-plate.png'
import chenPovPlate from '../assets/processed/chen-pov-plate.png'
import tangPovPlate from '../assets/processed/tang-pov-plate.png'
import chenShoulderFg from '../assets/processed/chen-shoulder-fg.png'
import tangShoulderFg from '../assets/processed/tang-shoulder-fg.png'
import chenPovHand from '../assets/processed/chen-pov-hand.png'
import tangPovHand from '../assets/processed/tang-pov-hand.png'

import chenReach from '../assets/legacy/chen/reach.png'
import chenPress from '../assets/legacy/chen/press.png'
import chenEye from '../assets/legacy/chen/eye.png'
import tangReach from '../assets/legacy/tang/reach.jpg'
import tangPress from '../assets/legacy/tang/press.jpg'
import tangEye from '../assets/legacy/tang/eye.jpg'

const props = withDefaults(
  defineProps<{
    hero: HeroId
    phase: TransitionPhase
    route: TransitionRoute
    elapsedMs: number
    width: number
    height: number
    tuning?: DirectorTuning
    paused?: boolean
    quietMode?: boolean
    lowPerfMode?: boolean
    showNameTag?: boolean
    freezeAmbient?: boolean
  }>(),
  {
    tuning: () => ({ ...DEFAULT_TUNING }),
    paused: false,
    quietMode: false,
    lowPerfMode: false,
    showNameTag: true,
    freezeAmbient: false,
  },
)

const emit = defineEmits<{
  monitorClick: []
}>()

const monitorHovered = ref(false)
const ambientTick = ref(0)
let ambientTimer = 0

onMounted(() => {
  ambientTimer = window.setInterval(() => {
    if (!props.paused && !props.quietMode && !props.freezeAmbient && props.phase === 'office') {
      ambientTick.value = (ambientTick.value + 1) % 24
    }
  }, 1800)
})

onBeforeUnmount(() => {
  clearInterval(ambientTimer)
})

const suPose = computed(() => (!props.quietMode && !props.freezeAmbient && ambientTick.value % 7 === 5 ? seatSuSlack : seatSuWork))
const xuPose = computed(() => (!props.quietMode && !props.freezeAmbient && ambientTick.value % 9 === 7 ? seatXuSlack : seatXuWork))

const isChen = computed(() => props.hero === 'chen')

const heroArt = computed(() =>
  isChen.value
    ? {
        name: '陈一航',
        seatLabel: 'A 工位',
        avatar: avatarChen,
        seatImg: seatChenWork,
        seatBox: { x: 377.01, y: 355.52, w: 187.02, h: 332.29 },
        otherSeatImg: seatTangWork,
        otherSeatBox: { x: 766.62, y: 365.89, w: 171.21, h: 321.92 },
        otherScreen: OFFICE_SCREENS.tang,
        otsPlate: chenOtsPlate,
        povPlate: chenPovPlate,
        shoulderFg: chenShoulderFg,
        povHand: chenPovHand,
        reach: chenReach,
        press: chenPress,
        eye: chenEye,
        otsW: PLATES.chen.ots.w,
        otsH: PLATES.chen.ots.h,
        povW: PLATES.chen.pov.w,
        povH: PLATES.chen.pov.h,
      }
    : {
        name: '唐悦',
        seatLabel: 'B 工位',
        avatar: avatarTang,
        seatImg: seatTangWork,
        seatBox: { x: 766.62, y: 365.89, w: 171.21, h: 321.92 },
        otherSeatImg: seatChenWork,
        otherSeatBox: { x: 377.01, y: 355.52, w: 187.02, h: 332.29 },
        otherScreen: OFFICE_SCREENS.chen,
        otsPlate: tangOtsPlate,
        povPlate: tangPovPlate,
        shoulderFg: tangShoulderFg,
        povHand: tangPovHand,
        reach: tangReach,
        press: tangPress,
        eye: tangEye,
        otsW: PLATES.tang.ots.w,
        otsH: PLATES.tang.ots.h,
        povW: PLATES.tang.pov.w,
        povH: PLATES.tang.pov.h,
      },
)

const frame = computed(() =>
  evaluateTransition(
    props.hero,
    props.phase,
    props.route,
    props.elapsedMs,
    props.width,
    props.height,
    props.tuning,
    props.lowPerfMode,
  ),
)

const desktopPortalRef = ref<HTMLElement | null>(null)

function onMonitorClick() {
  if (props.phase !== 'office' || props.paused) return
  monitorHovered.value = false
  emit('monitorClick')
}

defineExpose({
  getMonitorRect: () => frame.value.officeMonitorRect,
  getDesktopElement: () => desktopPortalRef.value,
  getEvaluatedFrame: () => frame.value,
})
</script>

<template>
  <div
    class="ag08-stage"
    :class="{
      'is-chen': isChen,
      'is-tang': !isChen,
      'is-paused': paused,
      'is-quiet': quietMode || freezeAmbient,
    }"
    :data-hero="hero"
    :data-phase="phase"
    :data-route="route"
    :data-shot="frame.activeShotId"
    data-testid="ag08-stage"
  >
    <!-- LAYER 1 (z:10): Back Office Panorama (E24: Lu Gong is on leave — empty chair, NO Lu Gong!) -->
    <div
      v-show="frame.officeVisible"
      class="layer-office-back"
      :style="{
        width: `${OFFICE_CANVAS.w}px`,
        height: `${OFFICE_CANVAS.h}px`,
        transform: frame.officeTransform,
        opacity: frame.officeOpacity,
        filter: frame.officeBlurPx > 0.1 ? `blur(${frame.officeBlurPx.toFixed(2)}px)` : undefined,
      }"
      data-testid="layer-office-back"
    >
      <img class="office-bg" :src="bgOffice" alt="星火数科研发一组办公室" draggable="false" />

      <!-- E24 Lu Gong Leave Desk Note (subtle detail on rear-left empty chair desk) -->
      <div class="lu-leave-note" title="第24课：陆工今日休假">
        <span>陆工休假</span>
      </div>

      <!-- Colleagues working naturally (Su Jin, Xu Lan, and the other intern) -->
      <img
        class="office-colleague is-su"
        :src="suPose"
        style="left: 669.28px; top: 230.01px; width: 167.26px; height: 229.52px"
        alt=""
        draggable="false"
      />
      <img
        class="office-colleague is-xu"
        :src="xuPose"
        style="left: 1028.01px; top: 273.49px; width: 169.73px; height: 274.48px"
        alt=""
        draggable="false"
      />

      <!-- Non-active intern's monitor static soft preview & seated body -->
      <div
        class="other-monitor"
        :style="{
          left: `${heroArt.otherScreen.x}px`,
          top: `${heroArt.otherScreen.y}px`,
          width: `${heroArt.otherScreen.w}px`,
          height: `${heroArt.otherScreen.h}px`,
        }"
      >
        <img :src="xiangjiangWall" alt="" draggable="false" />
        <div class="other-win-chip" />
      </div>
      <img
        class="office-colleague is-peer"
        :src="heroArt.otherSeatImg"
        :style="{
          left: `${heroArt.otherSeatBox.x}px`,
          top: `${heroArt.otherSeatBox.y}px`,
          width: `${heroArt.otherSeatBox.w}px`,
          height: `${heroArt.otherSeatBox.h}px`,
        }"
        alt=""
        draggable="false"
      />
    </div>

    <!-- LAYER 2 (z:20): SINGLE UNIFIED LIVE DESKTOP INSTANCE (never unmounted, matrix3d homography locked!) -->
    <div
      ref="desktopPortalRef"
      class="layer-live-desktop"
      :class="{ 'is-interactive': frame.desktopInteractive }"
      :style="{
        width: `${width}px`,
        height: `${height}px`,
        transform: frame.desktopTransform,
        opacity: frame.desktopOpacity,
        zIndex: frame.desktopZIndex,
      }"
      :inert="!frame.desktopInteractive || undefined"
      data-testid="layer-live-desktop"
    >
      <slot name="desktop" />
    </div>

    <!-- LAYER 3 (z:28): Active Q-Version Protagonist Independent 2.5D Foreground Parallax Layer -->
    <!-- Positioned ABOVE the live desktop in office mode so hair naturally occludes the monitor corner! -->
    <div
      v-show="frame.heroSeatVisible"
      class="layer-office-hero"
      :style="{
        width: `${OFFICE_CANVAS.w}px`,
        height: `${OFFICE_CANVAS.h}px`,
        transform: frame.heroSeatTransform,
        opacity: frame.heroSeatOpacity,
        filter: frame.heroSeatBlurPx > 0.1 ? `blur(${frame.heroSeatBlurPx.toFixed(2)}px)` : undefined,
      }"
      data-testid="layer-office-hero"
    >
      <img
        class="hero-seat-img"
        :src="heroArt.seatImg"
        :style="{
          left: `${heroArt.seatBox.x}px`,
          top: `${heroArt.seatBox.y}px`,
          width: `${heroArt.seatBox.w}px`,
          height: `${heroArt.seatBox.h}px`,
        }"
        :alt="heroArt.name"
        draggable="false"
      />
      <!-- Protagonist Name Badge (visible only at rest in office) -->
      <div
        v-if="showNameTag && phase === 'office'"
        class="hero-tag"
        :class="{ 'is-right': !isChen }"
        :style="{
          left: isChen ? '366px' : '846px',
          top: '318px',
        }"
      >
        <img :src="heroArt.avatar" alt="" draggable="false" />
        <span>{{ heroArt.name }}</span>
      </div>
    </div>

    <!-- Interactive Monitor Hover Hitbox & Subtle Glow Rim (only active in office phase) -->
    <button
      v-if="phase === 'office'"
      type="button"
      class="monitor-hitbox"
      :class="{ 'is-hovered': monitorHovered }"
      :style="{
        left: `${frame.officeMonitorRect.x - 4}px`,
        top: `${frame.officeMonitorRect.y - 4}px`,
        width: `${frame.officeMonitorRect.w + 8}px`,
        height: `${frame.officeMonitorRect.h + 8}px`,
      }"
      :aria-label="`点击进入${heroArt.name}的虚拟电脑`"
      data-testid="hero-monitor-hitbox"
      @mouseenter="monitorHovered = true"
      @mouseleave="monitorHovered = false"
      @focus="monitorHovered = true"
      @blur="monitorHovered = false"
      @click="onMonitorClick"
    >
      <span class="monitor-glow-ring" />
      <span v-show="monitorHovered" class="monitor-tooltip">
        点击进入 {{ heroArt.name }} 的电脑
      </span>
    </button>

    <!-- LAYER 4 (z:30): Over-The-Shoulder 3/4 Formal Plate (alpha-punched screen opening!) -->
    <div
      v-show="frame.otsVisible"
      class="layer-plate layer-ots"
      :style="{
        width: `${heroArt.otsW}px`,
        height: `${heroArt.otsH}px`,
        transform: frame.otsTransform,
        opacity: frame.otsOpacity,
        filter: frame.otsBlurPx > 0.1 ? `blur(${frame.otsBlurPx.toFixed(2)}px)` : undefined,
      }"
      data-testid="layer-ots-plate"
    >
      <img :src="heroArt.otsPlate" alt="" draggable="false" />
    </div>

    <!-- LAYER 5 (z:31): First-Person Desk POV Plate (alpha-punched screen opening!) + Mouse-Locked Right Hand -->
    <div
      v-show="frame.povVisible"
      class="layer-plate layer-pov"
      :style="{
        width: `${heroArt.povW}px`,
        height: `${heroArt.povH}px`,
        transform: frame.povTransform,
        opacity: frame.povOpacity,
      }"
      data-testid="layer-pov-plate"
    >
      <img :src="heroArt.povPlate" alt="" draggable="false" />
      <div
        v-show="frame.povHandVisible"
        class="layer-pov-hand-pinned"
        :style="{
          opacity: frame.povHandOpacity,
          transform: frame.povHandTransform,
        }"
        data-testid="layer-pov-hand"
        aria-hidden="true"
      >
        <img :src="heroArt.povHand" alt="" draggable="false" />
      </div>
    </div>

    <div
      v-if="frame.povClickRingOpacity > 0.01"
      class="pov-click-ring"
      :style="{
        left: `${frame.povClickRingPos.x}px`,
        top: `${frame.povClickRingPos.y}px`,
        opacity: frame.povClickRingOpacity,
        transform: `translate(-50%,-50%) scale(${0.65 + (1 - frame.povClickRingOpacity) * 0.75})`,
      }"
      aria-hidden="true"
    />

    <!-- LAYER 7 (z:40): Formal-Proportion Foreground Shoulder & Hair Bokeh Pass Layer -->
    <div
      v-show="frame.shoulderFgVisible"
      class="layer-shoulder-fg"
      :style="{
        opacity: frame.shoulderFgOpacity,
        transform: frame.shoulderFgTransform,
        filter: frame.shoulderFgBlurPx > 0.1 ? `blur(${frame.shoulderFgBlurPx.toFixed(2)}px)` : undefined,
      }"
      data-testid="layer-shoulder-fg"
      aria-hidden="true"
    >
      <img :src="heroArt.shoulderFg" alt="" draggable="false" />
    </div>

    <!-- LAYER 8 (z:50): Dramatic Anime Manga Split-Panel (Route ③ Drama / Incident) -->
    <div
      v-show="frame.comicVisible"
      class="layer-comic"
      data-testid="layer-comic"
      aria-hidden="true"
    >
      <div class="comic-eye-strip" :style="{ transform: `translateX(${frame.comicEyeX}%)` }">
        <img
          :src="heroArt.eye"
          alt=""
          :style="{
            transform: `scale(${frame.comicEyeScale})`,
            top: `${frame.comicEyeTopPct}%`,
          }"
          draggable="false"
        />
        <b class="comic-glint" :style="{ opacity: frame.comicGlintOpacity }" />
      </div>

      <div class="comic-hand-panel" :style="{ transform: `translateX(${frame.comicHandX}%)` }">
        <div class="comic-hand-clip">
          <div class="comic-hand-cels" :style="{ transform: `scale(${frame.comicHandScale})` }">
            <img :src="heroArt.reach" alt="" draggable="false" />
            <img v-show="frame.comicPressed" :src="heroArt.press" alt="" draggable="false" />
            <svg
              v-if="frame.comicPressed"
              class="comic-burst"
              viewBox="0 0 100 100"
              fill="none"
              :style="{
                opacity: frame.comicBurstOpacity,
                transform: `scale(${frame.comicBurstScale})`,
              }"
            >
              <path
                d="M7 58L31 55 29 60Z M2 32L29 45 25 48Z M23 9L38 33 33 32Z M46 4L46 26 42 24Z"
                fill="#fffcde"
              />
            </svg>
          </div>
        </div>
        <span v-if="frame.comicPressed" class="comic-snap" :style="{ opacity: frame.comicSnapOpacity }">
          咔哒<span>!</span>
        </span>
      </div>
    </div>

    <!-- LAYER 9 (z:60): Subtle Cinematic Vignette -->
    <div
      v-if="frame.vignetteOpacity > 0.005"
      class="layer-vignette"
      :style="{ opacity: frame.vignetteOpacity }"
      aria-hidden="true"
    />
  </div>
</template>

<style scoped>
.ag08-stage {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #17273c;
  isolation: isolate;
}

.layer-office-back,
.layer-office-hero,
.layer-live-desktop,
.layer-plate {
  position: absolute;
  left: 0;
  top: 0;
  transform-origin: 0 0;
  will-change: transform, opacity;
}

.layer-office-back {
  z-index: 10;
  pointer-events: none;
}

.office-bg {
  width: 100%;
  height: 100%;
  display: block;
  user-select: none;
}

.lu-leave-note {
  position: absolute;
  left: 556px;
  top: 372px;
  padding: 2px 6px;
  border-radius: 3px;
  background: #fef08a;
  border: 1px solid #d97706;
  color: #78350f;
  font-size: 9px;
  font-weight: 700;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.14);
  transform: rotate(-4deg);
}

.office-colleague {
  position: absolute;
  user-select: none;
  pointer-events: none;
  animation: ag08-breathe 4.4s ease-in-out infinite;
}
.office-colleague.is-xu {
  animation-delay: -1.4s;
}
.office-colleague.is-peer {
  animation-delay: -2.7s;
}

.ag08-stage.is-paused .office-colleague,
.ag08-stage.is-quiet .office-colleague,
.ag08-stage.is-paused .hero-seat-img,
.ag08-stage.is-quiet .hero-seat-img {
  animation: none;
}

@keyframes ag08-breathe {
  0%, 100% { transform: translateY(0px); }
  50% { transform: translateY(-1.8px); }
}

.other-monitor {
  position: absolute;
  overflow: hidden;
  border-radius: 2px;
  background: #0c3b6e;
}
.other-monitor img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: 0.92;
}
.other-win-chip {
  position: absolute;
  left: 12%;
  top: 14%;
  width: 64%;
  height: 58%;
  border-radius: 2px;
  background: rgba(255, 255, 255, 0.88);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
}

/* Unified Single Live Desktop Portal */
.layer-live-desktop {
  z-index: 20;
  overflow: hidden;
  pointer-events: none;
  backface-visibility: hidden;
}

.layer-live-desktop.is-interactive {
  pointer-events: auto;
}

/* Active Q-Version Protagonist Layer (sits above small monitor so hair naturally overlaps screen corner) */
.layer-office-hero {
  z-index: 28;
  pointer-events: none;
}

.hero-seat-img {
  position: absolute;
  user-select: none;
  animation: ag08-breathe 3.8s ease-in-out infinite;
}

.hero-tag {
  position: absolute;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px 4px 4px;
  border-radius: 999px;
  background: rgba(15, 28, 46, 0.84);
  border: 1.5px solid rgba(255, 255, 255, 0.65);
  color: #fff;
  font: 600 13px/1 "Microsoft YaHei UI", sans-serif;
  box-shadow: 0 6px 16px rgba(10, 22, 42, 0.34);
  white-space: nowrap;
}

.hero-tag img {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  object-fit: cover;
}

/* Interactive Monitor Hover Hitbox */
.monitor-hitbox {
  position: absolute;
  z-index: 35;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
  outline: none;
}

.monitor-glow-ring {
  position: absolute;
  inset: 0;
  border-radius: 5px;
  border: 2px solid rgba(125, 211, 252, 0.35);
  box-shadow: 0 0 0 0 rgba(56, 189, 248, 0);
  transition: border-color 0.22s ease, box-shadow 0.22s ease, background 0.22s ease;
}

.monitor-hitbox.is-hovered .monitor-glow-ring {
  border-color: rgba(186, 230, 253, 0.96);
  background: rgba(125, 211, 252, 0.08);
  box-shadow: 0 0 18px rgba(56, 189, 248, 0.65), inset 0 0 10px rgba(255, 255, 255, 0.35);
}

.monitor-tooltip {
  position: absolute;
  left: 50%;
  bottom: calc(100% + 10px);
  transform: translateX(-50%);
  padding: 5px 11px;
  border-radius: 7px;
  background: rgba(15, 23, 42, 0.9);
  border: 1px solid rgba(148, 163, 184, 0.4);
  color: #f8fafc;
  font: 600 12.5px/1.2 "Microsoft YaHei UI", sans-serif;
  white-space: nowrap;
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.36);
  pointer-events: none;
}

/* OTS & POV Alpha-Punched Plates */
.layer-plate {
  pointer-events: none;
  user-select: none;
}
.layer-plate img {
  width: 100%;
  height: 100%;
  display: block;
}
.layer-ots {
  z-index: 30;
}
.layer-pov {
  z-index: 31;
}

/* First-Person Right Hand Overlay pinned inside POV desk coordinate space */
.layer-pov-hand-pinned {
  position: absolute;
  inset: 0;
  pointer-events: none;
  user-select: none;
  transform-origin: 100% 100%;
  will-change: transform, opacity;
}
.layer-pov-hand-pinned img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.pov-click-ring {
  position: absolute;
  z-index: 34;
  width: 56px;
  height: 56px;
  border-radius: 50%;
  border: 2.5px solid rgba(255, 248, 210, 0.92);
  box-shadow: 0 0 14px rgba(251, 191, 36, 0.55);
  pointer-events: none;
}

/* Foreground Formal-Proportion Shoulder & Hair Bokeh Pass */
.layer-shoulder-fg {
  position: absolute;
  inset: 0;
  z-index: 40;
  pointer-events: none;
  user-select: none;
  will-change: transform, opacity, filter;
}
.ag08-stage.is-chen .layer-shoulder-fg {
  transform-origin: 22% 76%;
}
.ag08-stage.is-tang .layer-shoulder-fg {
  transform-origin: 78% 76%;
}
.layer-shoulder-fg img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

/* Dramatic Manga Split-Panel (Route ③) */
.layer-comic,
.comic-eye-strip,
.comic-hand-panel,
.comic-hand-clip,
.comic-hand-cels {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  user-select: none;
}

.layer-comic {
  z-index: 50;
}

.layer-comic img {
  position: absolute;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.comic-eye-strip {
  background: #241923;
}
.comic-eye-strip img {
  height: 132%;
  transform-origin: 55% 53%;
}

.comic-glint {
  position: absolute;
  width: 7vw;
  aspect-ratio: 1;
  left: 62%;
  top: 40%;
  translate: -50% -50%;
  background: radial-gradient(closest-side, #fffde4 2%, #fffabf7d 28%, transparent 100%);
  mix-blend-mode: screen;
}
.ag08-stage.is-tang .comic-glint {
  left: 55%;
  top: 44%;
}
.comic-glint::before {
  content: "";
  position: absolute;
  inset: 48% -120%;
  background: linear-gradient(90deg, transparent, #fffde6 50%, transparent);
  rotate: -14deg;
}
.ag08-stage.is-tang .comic-glint::before {
  rotate: 14deg;
}

/* Chen diagonal split (bottom-left to mid-right) */
.ag08-stage.is-chen .comic-hand-panel {
  background: #1f2235;
  clip-path: polygon(0 61%, 100% 42%, 100% 100%, 0 100%);
}
.ag08-stage.is-chen .comic-hand-panel::before {
  content: "";
  position: absolute;
  inset: 0;
  background: #fff7dc;
  clip-path: polygon(0 61.7%, 100% 42.7%, 100% 100%, 0 100%);
}
.ag08-stage.is-chen .comic-hand-clip {
  clip-path: polygon(0 62.9%, 100% 43.9%, 100% 100%, 0 100%);
}
.ag08-stage.is-chen .comic-hand-cels {
  top: 41%;
  bottom: -41%;
  transform-origin: 28% 42%;
}

/* Tang independent opposite diagonal split (mid-left to bottom-right) */
.ag08-stage.is-tang .comic-hand-panel {
  background: #222337;
  clip-path: polygon(0 44%, 100% 62%, 100% 100%, 0 100%);
}
.ag08-stage.is-tang .comic-hand-panel::before {
  content: "";
  position: absolute;
  inset: 0;
  background: #fff4df;
  clip-path: polygon(0 44.7%, 100% 62.7%, 100% 100%, 0 100%);
}
.ag08-stage.is-tang .comic-hand-clip {
  clip-path: polygon(0 45.9%, 100% 63.9%, 100% 100%, 0 100%);
}
.ag08-stage.is-tang .comic-hand-cels {
  top: 38%;
  bottom: -38%;
  transform-origin: 34% 46%;
}

.comic-burst {
  position: absolute;
  top: 36%;
  left: 21%;
  width: 18%;
  translate: -50% -50%;
  filter: drop-shadow(0 2px 2px #cd7424);
}
.ag08-stage.is-tang .comic-burst {
  top: 39%;
  left: 31%;
  filter: drop-shadow(0 2px 2px #c2543a);
}

.comic-snap {
  position: absolute;
  top: 63%;
  left: 53%;
  font: 900 7.2vw/1 "Microsoft YaHei", sans-serif;
  -webkit-text-stroke: 0.68vw #1e2433;
  paint-order: stroke fill;
  color: #fffcde;
  transform: rotate(-10deg) skew(-15deg);
  filter: drop-shadow(0.24vw 0.28vw 0 #e28d3e);
  letter-spacing: -0.05em;
}
.ag08-stage.is-tang .comic-snap {
  left: 16%;
  transform: rotate(9deg) skew(14deg);
  filter: drop-shadow(0.24vw 0.28vw 0 #c2543a);
}
.comic-snap span {
  color: #ffca51;
  font-size: 1.32em;
  margin-left: 0.08em;
}

.layer-vignette {
  position: absolute;
  inset: 0;
  z-index: 60;
  pointer-events: none;
  background: radial-gradient(ellipse at center, transparent 48%, rgba(8, 17, 32, 0.78) 100%);
}
</style>
