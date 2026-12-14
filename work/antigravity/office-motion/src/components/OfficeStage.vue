<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { CSSProperties } from 'vue'
import type {
  ActorId,
  HeroId,
  LifeActionKind,
  OfficeRuntimeSnapshot,
  PersonId,
  PoseKind,
} from '../types/office.ts'
import { OfficeMotionEngine } from '../engine/motionEngine.ts'
import { MOTION_PACKS } from '../engine/motionManifest.ts'
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  COFFEE_BAR,
  HERO_SCREENS,
  PERSON_MAP,
  RESTROOM_DOOR,
  SEATED_LAYERS,
  VISITOR_SLOT,
  depthZIndex,
  getCoffeeRoute,
  getRestroomRoute,
  perspectiveScale,
} from '../engine/routes.ts'

import bgEmptyUrl from '../assets/layers/bg-empty.png'
import seatLuUrl from '../assets/layers/seat-lu.png'
import seatSuUrl from '../assets/layers/seat-su.png'
import seatXuUrl from '../assets/layers/seat-xu.png'
import seatChenUrl from '../assets/layers/seat-chen.png'
import seatTangUrl from '../assets/layers/seat-tang.png'
import shadowStandUrl from '../assets/layers/shadow-stand-chen.png'
import coffeeCupTakenUrl from '../assets/layers/coffee-cup-taken.png'
import restroomDoorLeafUrl from '../assets/layers/restroom-door-leaf.png'
import visitorUrl from '../assets/layers/visitor.png'
import officeRefUrl from '../assets/layers/office-ref.png'

const props = withDefaults(
  defineProps<{
    hero?: HeroId
    paused?: boolean
    reduced?: boolean
    active?: boolean
    sceneKey?: string
    taskTarget?: PersonId | null
    visitorVisible?: boolean
    quiet?: boolean
    showNames?: boolean
    autoLife?: boolean
    speedScale?: number
    debugOverlay?: boolean
    compareOriginal?: boolean
  }>(),
  {
    hero: 'chen',
    paused: false,
    reduced: false,
    active: true,
    sceneKey: 'default',
    taskTarget: null,
    visitorVisible: false,
    quiet: false,
    showNames: false,
    autoLife: true,
    speedScale: 1,
    debugOverlay: false,
    compareOriginal: false,
  },
)

const emit = defineEmits<{
  'enter-computer': [hero: HeroId]
  'select-person': [person: ActorId]
  'state-change': [snapshot: OfficeRuntimeSnapshot]
}>()

const SEAT_URLS: Record<PersonId, string> = {
  lu: seatLuUrl,
  su: seatSuUrl,
  xu: seatXuUrl,
  chen: seatChenUrl,
  tang: seatTangUrl,
}

const engine = new OfficeMotionEngine(
  {
    hero: props.hero,
    taskTarget: props.taskTarget,
    paused: props.paused,
    reduced: props.reduced,
    active: props.active,
    quiet: props.quiet,
    autoLife: props.autoLife,
    sceneKey: props.sceneKey,
  },
  {
    onEnterComputer(heroId) {
      emit('enter-computer', heroId)
    },
  },
)

const snapshot = ref<OfficeRuntimeSnapshot>(engine.getSnapshot())
let rafId: number | null = null
let lastFrameTs = 0

function syncSnapshot() {
  const next = engine.getSnapshot()
  snapshot.value = next
  emit('state-change', next)
}

function loop(ts: number) {
  if (lastFrameTs === 0) lastFrameTs = ts
  const rawDt = Math.min(80, Math.max(0, ts - lastFrameTs))
  lastFrameTs = ts

  if (!props.paused && props.active) {
    if (snapshot.value.transitioning) {
      // Keep ~1s camera zoom-in at true 1x wall-clock speed regardless of life-action speedScale
      engine.tick(rawDt)
    } else {
      const scale = Math.max(0.25, Math.min(8, props.speedScale))
      // Step in <= 33ms sub-steps when accelerated so phase transitions never skip waypoints
      let remaining = rawDt * scale
      while (remaining > 0.001) {
        const step = Math.min(33, remaining)
        engine.tick(step)
        remaining -= step
      }
    }
    syncSnapshot()
  }

  rafId = requestAnimationFrame(loop)
}

onMounted(() => {
  lastFrameTs = 0
  rafId = requestAnimationFrame(loop)
})

onBeforeUnmount(() => {
  if (rafId !== null) cancelAnimationFrame(rafId)
  rafId = null
})

watch(
  () => [
    props.hero,
    props.taskTarget,
    props.paused,
    props.reduced,
    props.active,
    props.quiet,
    props.autoLife,
    props.sceneKey,
  ] as const,
  ([hero, taskTarget, paused, reduced, active, quiet, autoLife, sceneKey]) => {
    engine.setConfig({ hero, taskTarget, paused, reduced, active, quiet, autoLife, sceneKey })
    lastFrameTs = 0
    syncSnapshot()
  },
  { flush: 'sync' },
)

function enterComputer(skip = false): boolean {
  const started = engine.enterComputer(skip)
  syncSnapshot()
  return started
}

function skipTransition(): boolean {
  const skipped = engine.skipTransition()
  syncSnapshot()
  return skipped
}

function triggerAction(person: PersonId, kind: LifeActionKind): { ok: boolean; reason?: string } {
  const res = engine.triggerAction(person, kind)
  syncSnapshot()
  return res
}

function quietAll(): void {
  engine.quietAll()
  syncSnapshot()
}

function resetScene(): void {
  engine.resetScene()
  syncSnapshot()
}

function getSnapshot(): OfficeRuntimeSnapshot {
  return engine.getSnapshot()
}

defineExpose({
  enterComputer,
  skipTransition,
  triggerAction,
  quietAll,
  resetScene,
  getSnapshot,
})

function onHotspotClick(who: ActorId) {
  if (props.paused) return
  if (who === props.hero) {
    enterComputer(false)
    return
  }
  if (who !== 'zhou') {
    engine.onSeatClicked(who)
    syncSnapshot()
  }
  emit('select-person', who)
}

function isSeatVisible(person: PersonId): boolean {
  return !snapshot.value.emptySeats.includes(person)
}

function seatStyle(person: PersonId): CSSProperties {
  const s = PERSON_MAP[person]
  const m = snapshot.value.activeMotion
  const isSlacking = m && m.person === person && m.kind === 'slack'
  const style: CSSProperties = {
    left: `${(s.x / CANVAS_WIDTH) * 100}%`,
    top: `${(s.y / CANVAS_HEIGHT) * 100}%`,
    width: `${(s.width / CANVAS_WIDTH) * 100}%`,
    height: `${(s.height / CANVAS_HEIGHT) * 100}%`,
    zIndex: s.zIndex,
  }
  if (isSlacking) {
    style.transformOrigin = '50% 82%'
    style.transform = `translateY(${((m.bobY / s.height) * 100).toFixed(2)}%) rotate(${m.tiltDeg.toFixed(2)}deg)`
  }
  return style
}

const activeWalker = computed(() => {
  const m = snapshot.value.activeMotion
  if (!m || m.kind === 'slack') return null
  const pack = MOTION_PACKS[m.person]
  const poseOrder: PoseKind[] = [m.pose, 'stand', 'walk_a', 'coffee']
  let sprite = pack.poses[m.pose]
  for (const key of poseOrder) {
    if (pack.poses[key]) {
      sprite = pack.poses[key]
      break
    }
  }
  if (!sprite) return null

  const pScale = perspectiveScale(m.foot.y)
  const renderH = sprite.baseHeight * pScale
  const renderW = renderH * (sprite.naturalWidth / sprite.naturalHeight)
  const anchorXPct = m.flipX ? 1 - sprite.footAnchor.xPct : sprite.footAnchor.xPct
  const leftPx = m.foot.x - anchorXPct * renderW
  const topPx = m.foot.y - sprite.footAnchor.yPct * renderH + m.bobY

  const shadowW = 152 * pScale * m.shadowScale
  const shadowH = 52 * pScale * m.shadowScale
  const shadowLeft = m.foot.x - shadowW * 0.45
  const shadowTop = m.foot.y - shadowH * 0.5

  const z = m.clipToDoorway ? 44 : depthZIndex(m.foot.y)

  return {
    person: m.person,
    label: PERSON_MAP[m.person].label,
    phase: m.phase,
    kind: m.kind,
    file: sprite.file,
    flipX: m.flipX,
    tiltDeg: m.tiltDeg,
    opacity: m.opacity,
    clipToDoorway: m.clipToDoorway,
    foot: m.foot,
    zIndex: z,
    spriteStyle: {
      left: `${(leftPx / CANVAS_WIDTH) * 100}%`,
      top: `${(topPx / CANVAS_HEIGHT) * 100}%`,
      width: `${(renderW / CANVAS_WIDTH) * 100}%`,
      height: `${(renderH / CANVAS_HEIGHT) * 100}%`,
      zIndex: z,
      opacity: m.opacity,
      transformOrigin: `${(anchorXPct * 100).toFixed(2)}% ${(sprite.footAnchor.yPct * 100).toFixed(2)}%`,
      transform: `rotate(${m.tiltDeg.toFixed(2)}deg)`,
    } as CSSProperties,
    imgStyle: {
      transform: m.flipX ? 'scaleX(-1)' : 'none',
    } as CSSProperties,
    shadowStyle: {
      left: `${(shadowLeft / CANVAS_WIDTH) * 100}%`,
      top: `${(shadowTop / CANVAS_HEIGHT) * 100}%`,
      width: `${(shadowW / CANVAS_WIDTH) * 100}%`,
      height: `${(shadowH / CANVAS_HEIGHT) * 100}%`,
      zIndex: Math.max(10, z - 1),
      opacity: m.opacity * 0.92,
    } as CSSProperties,
  }
})

const officeSetStyle = computed<CSSProperties>(() => {
  const screen = HERO_SCREENS[props.hero]
  const style: CSSProperties = {
    transformOrigin: `${screen.centerPct.x}% ${screen.centerPct.y}%`,
  }
  if (snapshot.value.transitioning) {
    const t = snapshot.value.transitionProgress
    // Smooth ease-in-out cubic zoom straight into the hero's orange-leaf screen
    const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
    const scale = 1 + ease * 7.2
    const tx = screen.aimPct * ease
    const ty = -10.5 * ease
    const fade = t > 0.78 ? Math.max(0.14, 1 - ((t - 0.78) / 0.22) * 0.86) : 1
    style.transform = `translate(${tx.toFixed(2)}%, ${ty.toFixed(2)}%) scale(${scale.toFixed(3)})`
    style.opacity = fade
  }
  return style
})

const restroomDoorFrameStyle: CSSProperties = {
  left: `${(RESTROOM_DOOR.x / CANVAS_WIDTH) * 100}%`,
  top: `${(RESTROOM_DOOR.y / CANVAS_HEIGHT) * 100}%`,
  width: `${(RESTROOM_DOOR.width / CANVAS_WIDTH) * 100}%`,
  height: `${(RESTROOM_DOOR.height / CANVAS_HEIGHT) * 100}%`,
}

const restroomDoorLeafStyle = computed<CSSProperties>(() => {
  const angle = snapshot.value.restroomDoorAngle
  return {
    // Positive rotateY swings the right (handle) edge INWARD (-Z) into the shaded doorway, staying cleanly inside the doorframe
    transform: `perspective(620px) rotateY(${angle.toFixed(2)}deg)`,
    filter: angle > 1 ? `brightness(${(1 - (angle / 64) * 0.16).toFixed(3)})` : 'none',
  }
})

const coffeePatchStyle: CSSProperties = {
  left: `${(COFFEE_BAR.cupPatch.x / CANVAS_WIDTH) * 100}%`,
  top: `${(COFFEE_BAR.cupPatch.y / CANVAS_HEIGHT) * 100}%`,
  width: `${(COFFEE_BAR.cupPatch.width / CANVAS_WIDTH) * 100}%`,
  height: `${(COFFEE_BAR.cupPatch.height / CANVAS_HEIGHT) * 100}%`,
}

const visitorStyle: CSSProperties = {
  left: `${VISITOR_SLOT.leftPct}%`,
  top: `${VISITOR_SLOT.topPct}%`,
  width: `${VISITOR_SLOT.widthPct}%`,
  height: `${VISITOR_SLOT.heightPct}%`,
  zIndex: VISITOR_SLOT.zIndex,
}

const debugRoutes = computed(() => {
  const toPath = (pts: { x: number; y: number }[]) =>
    pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')
  return {
    coffeeBack: toPath(getCoffeeRoute('xu')),
    coffeeFront: toPath(getCoffeeRoute('tang')),
    restroomFront: toPath(getRestroomRoute('tang')),
  }
})
</script>

<template>
  <div
    class="office-motion-stage"
    :class="{
      'is-paused': paused,
      'is-transitioning': snapshot.transitioning,
      'is-reduced': reduced,
    }"
    :data-hero="hero"
    :data-scene-key="sceneKey"
  >
    <div class="office-set" :style="officeSetStyle" data-testid="office-set">
      <!-- 0. Empty office base layer (1860x845) -->
      <img
        class="layer-img bg-layer"
        :src="bgEmptyUrl"
        alt="星火数科白色微缩办公室底图"
        draggable="false"
      />

      <!-- 1. Coffee bar sage-green mug removed patch while a colleague holds the cup -->
      <img
        v-if="snapshot.coffeeCupTaken"
        class="layer-img coffee-cup-patch"
        :src="coffeeCupTakenUrl"
        :style="coffeePatchStyle"
        alt=""
        draggable="false"
        data-testid="coffee-cup-taken"
      />

      <!-- 2. Restroom doorway neutral interior recess (strictly no interior fixtures shown) -->
      <div
        v-if="snapshot.restroomDoorAngle > 0.5 || snapshot.restroomOccupiedBy"
        class="restroom-recess"
        :style="restroomDoorFrameStyle"
        aria-hidden="true"
      />

      <!-- 3. Five independent seated colleague layers (hidden whenever that colleague leaves desk) -->
      <template v-for="seat in SEATED_LAYERS" :key="seat.person">
        <div
          v-if="isSeatVisible(seat.person)"
          class="seat-layer-wrap"
          :class="{
            'is-slacking': snapshot.activeMotion?.kind === 'slack' && snapshot.activeMotion.person === seat.person,
          }"
          :style="seatStyle(seat.person)"
          :data-testid="`seat-${seat.person}`"
        >
          <img
            class="seat-layer-img"
            :src="SEAT_URLS[seat.person]"
            :alt="`${seat.label}在${seat.seat}工作`"
            draggable="false"
          />
          <span
            v-if="snapshot.activeMotion?.kind === 'slack' && snapshot.activeMotion.person === seat.person"
            class="slack-cue"
            aria-hidden="true"
            data-testid="slack-cue"
          >
            <i></i><i></i><i></i>
          </span>
        </div>
      </template>

      <!-- 4. Active walking / coffee / doorway colleague (strictly at most 1 away at a time) -->
      <template v-if="activeWalker">
        <img
          v-if="!activeWalker.clipToDoorway"
          class="layer-img walker-shadow"
          :src="shadowStandUrl"
          :style="activeWalker.shadowStyle"
          alt=""
          draggable="false"
        />
        <div
          class="walker-layer"
          :class="{ 'doorway-clipped': activeWalker.clipToDoorway }"
          :style="activeWalker.spriteStyle"
          :data-testid="`walker-${activeWalker.person}`"
          :data-phase="activeWalker.phase"
        >
          <img
            class="walker-img"
            :src="activeWalker.file"
            :style="activeWalker.imgStyle"
            :alt="`${activeWalker.label}活动状态`"
            draggable="false"
          />
          <span
            v-if="activeWalker.phase === 'coffee_sip'"
            class="coffee-steam"
            aria-hidden="true"
            data-testid="coffee-steam"
          >
            <i></i><i></i>
          </span>
        </div>
      </template>

      <!-- 5. Swinging restroom door leaf (aligned to exact 146,463 152x305 door seam; pivots around left hinge) -->
      <div
        v-if="snapshot.restroomDoorAngle > 0.2 || snapshot.restroomOccupiedBy"
        class="restroom-door-wrap"
        :style="restroomDoorFrameStyle"
        :data-door-angle="snapshot.restroomDoorAngle"
        data-testid="restroom-door"
      >
        <img
          class="restroom-door-leaf"
          :src="restroomDoorLeafUrl"
          :style="restroomDoorLeafStyle"
          alt=""
          draggable="false"
        />
      </div>

      <!-- 6. Lao Zhou independent visitor slot (matching src/office.css .seat-zhou) -->
      <button
        v-if="visitorVisible"
        type="button"
        class="visitor-slot"
        :style="visitorStyle"
        aria-label="老周来访"
        data-testid="visitor-zhou"
        @click="onHotspotClick('zhou')"
      >
        <img :src="visitorUrl" alt="老周" draggable="false" />
        <span class="seat-tag" :class="{ shown: showNames }">老周 · 来访</span>
      </button>

      <!-- 7. Optional original reference image overlay for pixel-drift comparison -->
      <img
        v-if="compareOriginal"
        class="layer-img ref-overlay"
        :src="officeRefUrl"
        alt="原图对照 office.png"
        draggable="false"
        data-testid="ref-overlay"
      />

      <!-- 8. Interactive workstation hotspots (always responsive; hero desk enters computer) -->
      <button
        v-for="seat in SEATED_LAYERS"
        :key="`hs-${seat.person}`"
        type="button"
        class="hotspot"
        :class="{
          'is-hero': seat.person === hero,
          'is-task': seat.person === taskTarget,
          'is-empty': !isSeatVisible(seat.person),
        }"
        :style="{
          left: `${seat.hotspot.leftPct}%`,
          top: `${seat.hotspot.topPct}%`,
          width: `${seat.hotspot.widthPct}%`,
          height: `${seat.hotspot.heightPct}%`,
        }"
        :aria-label="`${seat.label}${seat.person === hero ? '的电脑（点击进入）' : '的工位'}`"
        :data-testid="`hotspot-${seat.person}`"
        @click="onHotspotClick(seat.person)"
      >
        <span
          class="seat-tag"
          :class="{
            shown: showNames || seat.person === hero || seat.person === taskTarget,
            featured: seat.person === hero,
            tasked: seat.person === taskTarget && seat.person !== hero,
          }"
        >
          <template v-if="seat.person === hero">{{ seat.seat }} · {{ seat.label }}（进入电脑）</template>
          <template v-else-if="seat.person === taskTarget">{{ seat.label }} · 任务对象</template>
          <template v-else>{{ seat.label }}{{ !isSeatVisible(seat.person) ? '（离座）' : '' }}</template>
        </span>
      </button>

      <!-- 9. Optional debug overlay (screen centers, corridor paths, active foot anchor) -->
      <svg
        v-if="debugOverlay"
        class="debug-svg"
        :viewBox="`0 0 ${CANVAS_WIDTH} ${CANVAS_HEIGHT}`"
        aria-hidden="true"
        data-testid="debug-overlay"
      >
        <path :d="debugRoutes.coffeeBack" class="route-line coffee" />
        <path :d="debugRoutes.coffeeFront" class="route-line coffee" />
        <path :d="debugRoutes.restroomFront" class="route-line restroom" />

        <!-- A/B Screen Centers -->
        <g
          v-for="(scr, key) in HERO_SCREENS"
          :key="key"
          :transform="`translate(${scr.centerPx.x}, ${scr.centerPx.y})`"
        >
          <line x1="-18" y1="0" x2="18" y2="0" class="cross-line" />
          <line x1="0" y1="-18" x2="0" y2="18" class="cross-line" />
          <circle r="6" class="cross-dot" />
          <text x="12" y="-10" class="debug-text">
            {{ scr.seat }} ({{ scr.centerPct.x }}%, {{ scr.centerPct.y }}%)
          </text>
        </g>

        <!-- Active walker foot anchor -->
        <g v-if="activeWalker" :transform="`translate(${activeWalker.foot.x}, ${activeWalker.foot.y})`">
          <circle r="7" class="foot-dot" />
          <text x="12" y="4" class="debug-text foot-label">
            {{ activeWalker.label }} 脚底 ({{ Math.round(activeWalker.foot.x) }}, {{ Math.round(activeWalker.foot.y) }})
          </text>
        </g>
      </svg>
    </div>

    <!-- Skip transition button while zooming into computer -->
    <button
      v-if="snapshot.transitioning"
      type="button"
      class="skip-transition-btn"
      data-testid="skip-transition"
      @click="skipTransition"
    >
      跳过转场
    </button>

    <!-- Pause veil indicator (non-intrusive badge) -->
    <div v-if="paused" class="pause-badge" data-testid="pause-badge">
      课堂已暂停 · 人物动作已冻结
    </div>
  </div>
</template>

<style scoped>
.office-motion-stage {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 0;
  display: grid;
  place-items: center;
  background: var(--floor, #f8f1ef);
  overflow: hidden;
  container-type: size;
}

.office-set {
  position: relative;
  width: min(98cqw, calc(99cqh * 1860 / 845));
  aspect-ratio: 1860 / 845;
  background: var(--floor, #f8f1ef);
  border-radius: 12px;
  overflow: hidden;
  user-select: none;
  will-change: transform, opacity;
}

.layer-img {
  position: absolute;
  display: block;
  pointer-events: none;
}

.bg-layer {
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 0;
}

.coffee-cup-patch {
  z-index: 6;
}

.restroom-recess {
  position: absolute;
  z-index: 8;
  background: linear-gradient(135deg, #bfb4af 0%, #d4cbc7 58%, #e2dad6 100%);
  box-shadow: inset 6px 6px 16px rgba(68, 52, 46, 0.24);
  pointer-events: none;
}

.restroom-door-wrap {
  position: absolute;
  z-index: 48;
  pointer-events: none;
  overflow: hidden;
}

.restroom-door-leaf {
  width: 100%;
  height: 100%;
  display: block;
  transform-origin: left center;
  backface-visibility: hidden;
  box-shadow: 2px 0 8px rgba(62, 44, 38, 0.14);
}

.seat-layer-wrap {
  position: absolute;
  pointer-events: none;
  will-change: transform;
}

.seat-layer-img {
  width: 100%;
  height: 100%;
  display: block;
}

.slack-cue {
  position: absolute;
  left: 52%;
  top: -8px;
  transform: translate(-50%, -100%);
  display: inline-flex;
  gap: 3px;
  padding: 4px 7px;
  border-radius: 999px;
  background: rgba(255, 254, 253, 0.94);
  border: 1px solid rgba(90, 74, 66, 0.14);
  box-shadow: 0 3px 10px rgba(55, 36, 26, 0.10);
}

.slack-cue i {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: #6c8089;
  animation: slack-dot 1.4s infinite ease-in-out;
}
.slack-cue i:nth-child(2) { animation-delay: 0.22s; }
.slack-cue i:nth-child(3) { animation-delay: 0.44s; }

.is-paused .slack-cue i,
.is-paused .coffee-steam i {
  animation-play-state: paused;
}

@keyframes slack-dot {
  0%, 80%, 100% { opacity: 0.35; transform: translateY(0); }
  40% { opacity: 1; transform: translateY(-2px); }
}

.walker-shadow {
  pointer-events: none;
}

.walker-layer {
  position: absolute;
  pointer-events: none;
  will-change: left, top, transform, opacity;
}

.walker-layer.doorway-clipped {
  clip-path: inset(0 0 0 0);
}

.walker-img {
  width: 100%;
  height: 100%;
  display: block;
}

.coffee-steam {
  position: absolute;
  left: 38%;
  top: 44%;
  display: inline-flex;
  gap: 4px;
  pointer-events: none;
}

.coffee-steam i {
  width: 4px;
  height: 12px;
  border-radius: 99px;
  background: rgba(255, 255, 255, 0.78);
  filter: blur(1.2px);
  animation: steam-rise 1.2s infinite ease-out;
}
.coffee-steam i:nth-child(2) { animation-delay: 0.55s; }

@keyframes steam-rise {
  0% { opacity: 0; transform: translateY(4px) scale(0.8); }
  35% { opacity: 0.85; }
  100% { opacity: 0; transform: translateY(-14px) scale(1.25); }
}

.visitor-slot {
  position: absolute;
  border: 0;
  padding: 0;
  background: transparent;
  cursor: pointer;
  isolation: isolate;
}

.visitor-slot img {
  height: 100%;
  width: auto;
  display: block;
  margin: 0 auto;
  pointer-events: none;
}

.visitor-slot::after {
  content: '';
  position: absolute;
  background: #6b453e46;
  z-index: -1;
  left: 24%;
  width: 78%;
  height: 10%;
  bottom: 2%;
  transform: rotate(7deg);
  filter: blur(7px);
  border-radius: 100%;
}

.ref-overlay {
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 82;
}

.hotspot {
  position: absolute;
  z-index: 75;
  border: 1.5px solid transparent;
  border-radius: 12px;
  background: transparent;
  cursor: pointer;
  padding: 0;
  transition: border-color 0.14s, background-color 0.14s;
}

.hotspot:hover,
.hotspot:focus-visible {
  outline: none;
  border-color: rgba(11, 107, 86, 0.42);
  background: rgba(11, 107, 86, 0.04);
  z-index: 78;
}

.is-transitioning .hotspot,
.is-paused .hotspot {
  pointer-events: none;
}

.seat-tag {
  position: absolute;
  left: 65%;
  top: 0;
  transform: translate(-50%, -25%);
  padding: 3px 9px;
  border-radius: 999px;
  font-size: clamp(10.5px, 1.02cqw, 13px);
  font-weight: 700;
  background: rgba(255, 254, 253, 0.94);
  color: #263742;
  border: 1px solid rgba(68, 51, 34, 0.12);
  box-shadow: 0 4px 12px rgba(55, 36, 26, 0.11);
  white-space: nowrap;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.14s, transform 0.14s;
}

.visitor-slot .seat-tag {
  left: 50%;
  top: 4%;
}

.hotspot:hover .seat-tag,
.hotspot:focus-visible .seat-tag,
.visitor-slot:hover .seat-tag,
.seat-tag.shown {
  opacity: 1;
}

.seat-tag.featured {
  background: #0b6b56;
  color: #fff;
  border-color: #0b6b56;
}

.seat-tag.tasked {
  background: #c76b18;
  color: #fff;
  border-color: #c76b18;
}

.is-transitioning .seat-tag {
  visibility: hidden;
}

.debug-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 88;
  pointer-events: none;
}

.route-line {
  fill: none;
  stroke-width: 3;
  stroke-dasharray: 8 6;
  opacity: 0.72;
}
.route-line.coffee { stroke: #0b6b56; }
.route-line.restroom { stroke: #c76b18; }

.cross-line {
  stroke: #0b6b56;
  stroke-width: 2.5;
}
.cross-dot {
  fill: #e23d28;
  stroke: #fff;
  stroke-width: 2;
}
.foot-dot {
  fill: #c76b18;
  stroke: #fff;
  stroke-width: 2;
}
.debug-text {
  font-size: 16px;
  font-weight: 700;
  fill: #1b2a34;
  paint-order: stroke;
  stroke: rgba(255, 255, 255, 0.92);
  stroke-width: 4px;
}
.foot-label {
  fill: #a34d09;
}

.skip-transition-btn {
  position: absolute;
  right: 20px;
  top: 16px;
  z-index: 95;
  padding: 7px 14px;
  border-radius: 999px;
  border: 1px solid #8bc2b5;
  background: rgba(255, 254, 253, 0.95);
  color: #0b6b56;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 6px 18px rgba(36, 50, 60, 0.14);
}
.skip-transition-btn:hover {
  background: #0b6b56;
  color: #fff;
}

.pause-badge {
  position: absolute;
  top: 14px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 92;
  padding: 5px 14px;
  border-radius: 999px;
  background: rgba(36, 50, 60, 0.86);
  color: #fff;
  font-size: 12.5px;
  font-weight: 700;
  pointer-events: none;
}
</style>
