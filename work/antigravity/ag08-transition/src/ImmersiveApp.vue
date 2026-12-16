<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import CinematicTransitionStage from './components/CinematicTransitionStage.vue'
import VirtualDesktop from './components/VirtualDesktop.vue'
import { TransitionAudioPlayer } from './core/audioPlayer'
import { ROUTE_DURATIONS } from './core/timeline'
import type { HeroId, TransitionBridgeAPI, TransitionPhase, TransitionRoute } from './core/types'

import avatarChen from './assets/office/avatar-chen.jpg'
import avatarTang from './assets/office/avatar-tang.jpg'

const stageWrapRef = ref<HTMLElement | null>(null)
const stageRef = ref<InstanceType<typeof CinematicTransitionStage> | null>(null)
const desktopRef = ref<InstanceType<typeof VirtualDesktop> | null>(null)

const width = ref(typeof window !== 'undefined' ? window.innerWidth : 1366)
const height = ref(typeof window !== 'undefined' ? window.innerHeight : 768)

const hero = ref<HeroId>('chen')
const phase = ref<TransitionPhase>('office')
const route = ref<TransitionRoute>('first')
const elapsedMs = ref(0)

// Track whether each hero has completed their first cinematic entry in this session
const enteredOnce = reactive<Record<HeroId, boolean>>({ chen: false, tang: false })
const dramaArmed = ref(false)

// Teacher & accessibility controls (F7 quiet, F8 full pause, mute, reduced motion)
const quietMode = ref(false)
const fullPaused = ref(false)
const muted = ref(false)
const prefersReduced = ref(
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
)
const reducedMotion = ref(prefersReduced.value)
const lowPerfMode = ref(false)

// Toast for F7 / F8 feedback (auto-hides)
const teacherNotice = ref('')
let noticeTimer = 0
function showNotice(msg: string) {
  teacherNotice.value = msg
  clearTimeout(noticeTimer)
  noticeTimer = window.setTimeout(() => {
    teacherNotice.value = ''
  }, 2200)
}

const audio = new TransitionAudioPlayer()
let rafId = 0
let lastTick = 0
let resolvePending: ((completed: boolean) => void) | null = null
const isMoving = computed(() => phase.value === 'entering' || phase.value === 'returning')

function stopClock() {
  cancelAnimationFrame(rafId)
  rafId = 0
}

function finishTransition(skipped = false) {
  if (!isMoving.value) return
  stopClock()
  if (skipped) audio.stop()
  const wasEntering = phase.value === 'entering'
  const finishedRoute = route.value
  phase.value = wasEntering ? 'desktop' : 'office'
  elapsedMs.value = 0
  if (wasEntering) {
    enteredOnce[hero.value] = true
    dramaArmed.value = false
  }
  bridge.onTransitionEnd?.({
    hero: hero.value,
    route: finishedRoute,
    phase: phase.value,
    skipped,
  })
  const cb = resolvePending
  resolvePending = null
  cb?.(!skipped)
}

function tick(now: number) {
  if (!isMoving.value || fullPaused.value) return
  const dt = Math.min(64, Math.max(0, now - lastTick))
  lastTick = now
  const dur = ROUTE_DURATIONS[hero.value][route.value]
  elapsedMs.value = Math.min(dur, elapsedMs.value + dt)
  if (elapsedMs.value >= dur) {
    finishTransition(false)
    return
  }
  rafId = requestAnimationFrame(tick)
}

function startTransition(targetRoute: TransitionRoute): Promise<boolean> {
  // Prevent spam / double entry while already animating or paused
  if (fullPaused.value || isMoving.value) return Promise.resolve(false)
  if (targetRoute === 'exit' && phase.value !== 'desktop') return Promise.resolve(false)
  if (targetRoute !== 'exit' && phase.value !== 'office') return Promise.resolve(false)

  route.value = targetRoute
  phase.value = targetRoute === 'exit' ? 'returning' : 'entering'
  elapsedMs.value = 0

  bridge.onTransitionStart?.({ hero: hero.value, route: targetRoute })

  if (reducedMotion.value) {
    finishTransition(true)
    return Promise.resolve(true)
  }

  audio.play(hero.value, targetRoute, 0, 1, muted.value)
  lastTick = performance.now()
  rafId = requestAnimationFrame(tick)

  return new Promise((resolve) => {
    resolvePending = resolve
  })
}

function onMonitorClick() {
  if (phase.value !== 'office' || isMoving.value || fullPaused.value) return
  const nextRoute: TransitionRoute = dramaArmed.value
    ? 'drama'
    : enteredOnce[hero.value]
      ? 'daily'
      : 'first'
  void startTransition(nextRoute)
}

function onExitDesktop() {
  if (phase.value !== 'desktop' || isMoving.value || fullPaused.value) return
  void startTransition('exit')
}

function switchHero(next: HeroId) {
  if (phase.value !== 'office' || isMoving.value || fullPaused.value) return
  hero.value = next
}

function skipTransition() {
  if (fullPaused.value || !isMoving.value) return
  finishTransition(true)
}

function togglePause() {
  fullPaused.value = !fullPaused.value
  if (fullPaused.value) {
    stopClock()
    audio.stop()
    showNotice('F8 已完全暂停（再次按 F8 恢复）')
  } else {
    showNotice('已恢复播放')
    if (isMoving.value) {
      audio.play(hero.value, route.value, elapsedMs.value, 1, muted.value)
      lastTick = performance.now()
      rafId = requestAnimationFrame(tick)
    }
  }
}

function toggleQuiet() {
  quietMode.value = !quietMode.value
  showNotice(quietMode.value ? 'F7 安静模式：已暂停同事环境动作' : '已退出安静模式')
}

function onKeyDown(e: KeyboardEvent) {
  if (e.key === 'F7') {
    e.preventDefault()
    toggleQuiet()
    return
  }
  if (e.key === 'F8') {
    e.preventDefault()
    togglePause()
    return
  }
  if (e.key === 'Escape') {
    if (isMoving.value) {
      e.preventDefault()
      skipTransition()
    } else if (phase.value === 'desktop') {
      e.preventDefault()
      onExitDesktop()
    }
  }
}

watch(muted, (m) => {
  if (m) audio.stop()
})

let resizeObs: ResizeObserver | null = null
function syncSize() {
  if (!stageWrapRef.value) return
  width.value = Math.max(1, stageWrapRef.value.clientWidth)
  height.value = Math.max(1, stageWrapRef.value.clientHeight)
}

const bridge: TransitionBridgeAPI = {
  getHero: () => hero.value,
  setHero: (h) => switchHero(h),
  getPhase: () => phase.value,
  getMonitorRect: () => stageRef.value?.getMonitorRect() ?? null,
  getDesktopElement: () => stageRef.value?.getDesktopElement() ?? null,
  playTransition: (r) => startTransition(r),
  skipTransition: () => skipTransition(),
  pause: () => {
    if (!fullPaused.value) togglePause()
  },
  resume: () => {
    if (fullPaused.value) togglePause()
  },
  setMuted: (m) => {
    muted.value = m
  },
  setReducedMotion: (r) => {
    reducedMotion.value = r
  },
  setQuietMode: (q) => {
    quietMode.value = q
  },
}

onMounted(() => {
  syncSize()
  if (stageWrapRef.value) {
    resizeObs = new ResizeObserver(syncSize)
    resizeObs.observe(stageWrapRef.value)
  }
  window.addEventListener('keydown', onKeyDown)
  ;(window as unknown as Record<string, unknown>).__AG08_BRIDGE__ = bridge
})

onBeforeUnmount(() => {
  stopClock()
  audio.dispose()
  clearTimeout(noticeTimer)
  resizeObs?.disconnect()
  window.removeEventListener('keydown', onKeyDown)
})
</script>

<template>
  <main ref="stageWrapRef" class="immersive-root">
    <CinematicTransitionStage
      ref="stageRef"
      :hero="hero"
      :phase="phase"
      :route="route"
      :elapsed-ms="elapsedMs"
      :width="width"
      :height="height"
      :paused="fullPaused"
      :quiet-mode="quietMode"
      :low-perf-mode="lowPerfMode"
      @monitor-click="onMonitorClick"
    >
      <template #desktop>
        <VirtualDesktop
          ref="desktopRef"
          :hero="hero"
          :interactive="phase === 'desktop' && !fullPaused"
          :quiet-mode="quietMode"
          :drama-mode="route === 'drama'"
          @exit-desktop="onExitDesktop"
        />
      </template>
    </CinematicTransitionStage>

    <!-- Minimal Clean Floating Bar (Office Only — zero debug parameters!) -->
    <nav v-if="phase === 'office'" class="office-hud" aria-label="工位体验切换">
      <div class="hero-switcher" role="group" aria-label="选择主角">
        <button
          type="button"
          :class="{ active: hero === 'chen' }"
          data-testid="pick-chen"
          @click="switchHero('chen')"
        >
          <img :src="avatarChen" alt="" />
          <span>陈一航 · A桌</span>
        </button>
        <button
          type="button"
          :class="{ active: hero === 'tang' }"
          data-testid="pick-tang"
          @click="switchHero('tang')"
        >
          <img :src="avatarTang" alt="" />
          <span>唐悦 · B桌</span>
        </button>
      </div>

      <div class="hud-actions">
        <button
          type="button"
          class="hud-pill"
          :class="{ 'is-alert': dramaArmed }"
          title="下次点击显示器将以“第24课1元改价事故”剧情分镜切入"
          data-testid="arm-drama"
          @click="dramaArmed = !dramaArmed"
        >
          {{ dramaArmed ? '⚡ 剧情紧急切入：已就绪' : '⚡ 体验剧情切入' }}
        </button>
        <button
          type="button"
          class="hud-pill"
          title="重置为首次电影化过肩推镜"
          data-testid="replay-first"
          @click="enteredOnce[hero] = false; dramaArmed = false; showNotice('下次点击显示器将播放完整首次过肩推镜')"
        >
          ↻ 首次完整镜头
        </button>
        <button
          type="button"
          class="hud-pill"
          :aria-pressed="muted"
          title="开关音效"
          data-testid="toggle-mute"
          @click="muted = !muted"
        >
          {{ muted ? '🔇 静音' : '🔊 音效' }}
        </button>
      </div>
    </nav>

    <!-- Subtle Hint on Office Bottom -->
    <div v-if="phase === 'office'" class="office-hint">
      点击 {{ hero === 'chen' ? '陈一航（左侧 A 桌）' : '唐悦（右侧 B 桌）' }} 的显示器进入虚拟电脑 ·
      {{ dramaArmed ? '将播放重大剧情切入' : enteredOnce[hero] ? '日常快速过肩切入' : '首次电影级过肩推镜' }}
    </div>

    <!-- Skip Button During Transition -->
    <button
      v-if="isMoving"
      type="button"
      class="skip-pill"
      :disabled="fullPaused"
      data-testid="btn-skip"
      @click="skipTransition"
    >
      跳过转场 (Esc) ⏭
    </button>

    <!-- Teacher Pause / Quiet Feedback -->
    <div v-if="fullPaused" class="pause-ribbon" data-testid="pause-ribbon">
      <span>⏸ 已暂停 (F8 继续)</span>
    </div>
    <div v-else-if="teacherNotice" class="notice-toast">
      {{ teacherNotice }}
    </div>
  </main>
</template>

<style scoped>
.immersive-root {
  position: relative;
  width: 100vw;
  height: 100vh;
  overflow: hidden;
  background: #132134;
  font-family: "Microsoft YaHei UI", "Segoe UI", sans-serif;
}

.office-hud {
  position: absolute;
  top: 16px;
  left: 16px;
  right: 16px;
  z-index: 70;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  pointer-events: none;
}

.hero-switcher,
.hud-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  pointer-events: auto;
}

.hero-switcher {
  padding: 4px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.72);
  backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.2);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25);
}

.hero-switcher button {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 5px 13px 5px 5px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: #cbd5e1;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.18s ease, color 0.18s ease;
}

.hero-switcher button img {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  object-fit: cover;
}

.hero-switcher button.active {
  background: #ffffff;
  color: #0f172a;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.18);
}

.hud-pill {
  padding: 7px 13px;
  border: 1px solid rgba(255, 255, 255, 0.22);
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.72);
  backdrop-filter: blur(12px);
  color: #f1f5f9;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  transition: background 0.18s ease, border-color 0.18s ease;
}

.hud-pill:hover {
  background: rgba(30, 41, 59, 0.9);
  border-color: rgba(255, 255, 255, 0.45);
}

.hud-pill.is-alert {
  background: rgba(185, 28, 28, 0.88);
  border-color: #fca5a5;
  color: #fff;
}

.office-hint {
  position: absolute;
  left: 50%;
  bottom: 18px;
  transform: translateX(-50%);
  z-index: 70;
  padding: 7px 18px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.76);
  backdrop-filter: blur(10px);
  border: 1px solid rgba(255, 255, 255, 0.18);
  color: #f8fafc;
  font-size: 13px;
  white-space: nowrap;
  pointer-events: none;
}

.skip-pill {
  position: absolute;
  right: 22px;
  bottom: 22px;
  z-index: 80;
  padding: 8px 16px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.35);
  background: rgba(15, 23, 42, 0.72);
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.skip-pill:hover {
  background: rgba(30, 41, 59, 0.92);
}

.pause-ribbon,
.notice-toast {
  position: absolute;
  top: 68px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 90;
  padding: 7px 16px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.88);
  border: 1px solid rgba(251, 191, 36, 0.65);
  color: #fef3c7;
  font-size: 13px;
  font-weight: 600;
  pointer-events: none;
}
</style>
