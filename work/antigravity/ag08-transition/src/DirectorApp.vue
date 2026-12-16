<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import CinematicTransitionStage from './components/CinematicTransitionStage.vue'
import LegacyComparisonStage from './components/LegacyComparisonStage.vue'
import VirtualDesktop from './components/VirtualDesktop.vue'
import { TransitionAudioPlayer } from './core/audioPlayer'
import { getShotMarkers, ROUTE_DURATIONS, ROUTE_LABELS } from './core/timeline'
import type { DirectorTuning, HeroId, TransitionPhase, TransitionRoute } from './core/types'
import { DEFAULT_TUNING } from './core/types'

const isCaptureMode = typeof window !== 'undefined' && window.location.hash.includes('capture')

const viewportRef = ref<HTMLElement | null>(null)
const newStageRef = ref<InstanceType<typeof CinematicTransitionStage> | null>(null)
const stageW = ref(1280)
const stageH = ref(720)

const hero = ref<HeroId>('chen')
const route = ref<TransitionRoute>('first')
const elapsedMs = ref(0)
const playing = ref(false)
const looping = ref(false)
const muted = ref(false)
const compareMode = ref<'new' | 'split' | 'legacy'>('new')
const showTuning = ref(false)
const lowPerfMode = ref(false)
const quietMode = ref(false)
const fullPaused = ref(false)
const captureBanner = ref('')

const tuning = reactive<DirectorTuning>({ ...DEFAULT_TUNING })
const speeds = [0.25, 0.5, 1, 2] as const
const routes: TransitionRoute[] = ['first', 'daily', 'drama', 'exit']

const durationMs = computed(() => ROUTE_DURATIONS[hero.value][route.value])
const shotMarkers = computed(() => getShotMarkers(hero.value, route.value))

const currentPhase = computed<TransitionPhase>(() => {
  if (route.value === 'exit') {
    if (elapsedMs.value <= 0 && !playing.value) return 'desktop'
    if (elapsedMs.value >= durationMs.value && !playing.value) return 'office'
    return 'returning'
  }
  if (elapsedMs.value <= 0 && !playing.value) return 'office'
  if (elapsedMs.value >= durationMs.value && !playing.value) return 'desktop'
  return 'entering'
})

const activeShotLabel = computed(() => {
  const t = elapsedMs.value
  const hit = shotMarkers.value.find((m) => t >= m.startMs && t <= m.endMs)
  return hit ? hit.label : currentPhase.value === 'desktop' ? '全屏可操作桌面' : '办公室全景'
})

// Legacy comparison normalized timeline mapping (legacy durations differ from AG08, map proportionally in split mode!)
const LEGACY_LEN: Record<TransitionRoute, number> = { first: 1300, daily: 600, drama: 900, exit: 460 }
const legacyElapsedMs = computed(() => {
  const ratio = elapsedMs.value / Math.max(1, durationMs.value)
  return ratio * LEGACY_LEN[route.value]
})

const splitWidth = computed(() => (compareMode.value === 'split' ? Math.max(1, Math.floor(stageW.value / 2)) : stageW.value))

const audio = new TransitionAudioPlayer()
let rafId = 0
let lastNow = 0

function stopPlayback() {
  playing.value = false
  cancelAnimationFrame(rafId)
  rafId = 0
  audio.stop()
}

function tick(now: number) {
  if (!playing.value || fullPaused.value) return
  const dt = Math.min(64, Math.max(0, now - lastNow)) * tuning.speed
  lastNow = now
  const next = elapsedMs.value + dt
  if (next >= durationMs.value) {
    if (looping.value) {
      elapsedMs.value = 0
      audio.play(hero.value, route.value, 0, tuning.speed, muted.value)
      rafId = requestAnimationFrame(tick)
    } else {
      elapsedMs.value = durationMs.value
      stopPlayback()
    }
    return
  }
  elapsedMs.value = next
  rafId = requestAnimationFrame(tick)
}

function playFromStart() {
  if (fullPaused.value) return
  stopPlayback()
  elapsedMs.value = 0
  playing.value = true
  audio.play(hero.value, route.value, 0, tuning.speed, muted.value)
  lastNow = performance.now()
  rafId = requestAnimationFrame(tick)
}

function togglePlayPause() {
  if (fullPaused.value) return
  if (playing.value) {
    stopPlayback()
    return
  }
  if (elapsedMs.value >= durationMs.value - 2) {
    elapsedMs.value = 0
  }
  playing.value = true
  audio.play(hero.value, route.value, elapsedMs.value, tuning.speed, muted.value)
  lastNow = performance.now()
  rafId = requestAnimationFrame(tick)
}

function stepFrame(deltaFrames: number) {
  stopPlayback()
  const frameMs = 1000 / 30 // 30fps precision step (~33.33ms)
  elapsedMs.value = Math.max(0, Math.min(durationMs.value, Math.round(elapsedMs.value + deltaFrames * frameMs)))
}

function onScrub(e: Event) {
  stopPlayback()
  elapsedMs.value = Number((e.target as HTMLInputElement).value)
}

function jumpToMarker(ms: number) {
  stopPlayback()
  elapsedMs.value = Math.min(durationMs.value, Math.max(0, ms))
}

function selectHero(h: HeroId) {
  stopPlayback()
  hero.value = h
  elapsedMs.value = 0
}

function selectRoute(r: TransitionRoute) {
  stopPlayback()
  route.value = r
  elapsedMs.value = 0
}

function setSpeed(s: number) {
  tuning.speed = s
  if (playing.value) {
    audio.play(hero.value, route.value, elapsedMs.value, tuning.speed, muted.value)
  }
}

function resetTuning() {
  Object.assign(tuning, DEFAULT_TUNING)
}

async function toggleFullscreen() {
  if (!document.fullscreenElement) {
    await document.documentElement.requestFullscreen?.().catch(() => {})
  } else {
    await document.exitFullscreen?.().catch(() => {})
  }
}

function onKeyDown(e: KeyboardEvent) {
  if (isCaptureMode) return
  if ((e.target as HTMLElement)?.tagName === 'TEXTAREA' || (e.target as HTMLElement)?.tagName === 'INPUT') {
    if (e.key !== 'F7' && e.key !== 'F8' && e.key !== 'Escape') return
  }
  if (e.key === ' ') {
    e.preventDefault()
    togglePlayPause()
  } else if (e.key === 'ArrowRight') {
    e.preventDefault()
    stepFrame(1)
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault()
    stepFrame(-1)
  } else if (e.key === 'F7') {
    e.preventDefault()
    quietMode.value = !quietMode.value
  } else if (e.key === 'F8') {
    e.preventDefault()
    fullPaused.value = !fullPaused.value
    if (fullPaused.value) stopPlayback()
  }
}

watch(muted, (m) => {
  if (m) audio.stop()
})

let resizeObs: ResizeObserver | null = null
function syncViewport() {
  if (!viewportRef.value) return
  stageW.value = Math.max(1, viewportRef.value.clientWidth)
  stageH.value = Math.max(1, viewportRef.value.clientHeight)
}

// Deterministic headless capture API for 1080p MP4 video rendering & frame sheet generation
const captureApi = {
  async setFrame(opts: {
    hero: HeroId
    route: TransitionRoute
    ms: number
    phase?: TransitionPhase
    compare?: 'new' | 'split' | 'legacy'
    banner?: string
  }) {
    stopPlayback()
    hero.value = opts.hero
    route.value = opts.route
    compareMode.value = opts.compare ?? 'new'
    captureBanner.value = opts.banner ?? ''
    if (opts.phase === 'office') {
      elapsedMs.value = opts.route === 'exit' ? ROUTE_DURATIONS[opts.hero].exit : 0
    } else if (opts.phase === 'desktop') {
      elapsedMs.value = opts.route === 'exit' ? 0 : ROUTE_DURATIONS[opts.hero][opts.route]
    } else {
      // Force active moving phase even at boundaries when ms is inside (0, dur)
      playing.value = opts.ms > 0 && opts.ms < ROUTE_DURATIONS[opts.hero][opts.route]
      elapsedMs.value = Math.max(0, Math.min(ROUTE_DURATIONS[opts.hero][opts.route], opts.ms))
    }
    await nextTick()
    syncViewport()
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  },
}

onMounted(() => {
  syncViewport()
  if (viewportRef.value) {
    resizeObs = new ResizeObserver(syncViewport)
    resizeObs.observe(viewportRef.value)
  }
  window.addEventListener('keydown', onKeyDown)
  ;(window as unknown as Record<string, unknown>).__AG08_CAPTURE__ = captureApi
})

onBeforeUnmount(() => {
  stopPlayback()
  audio.dispose()
  resizeObs?.disconnect()
  window.removeEventListener('keydown', onKeyDown)
})
</script>

<template>
  <div class="director-shell" :class="{ 'is-capture': isCaptureMode }">
    <!-- Top Bar (hidden in headless video capture mode) -->
    <header v-if="!isCaptureMode" class="dir-header">
      <div class="dir-title">
        <span class="dir-badge">AG08</span>
        <strong>双主角电影级过肩推镜 · 转场导演模式</strong>
      </div>

      <div class="dir-hero-tabs">
        <button type="button" :class="{ active: hero === 'chen' }" data-testid="dir-hero-chen" @click="selectHero('chen')">
          陈一航 · 左侧 A 桌
        </button>
        <button type="button" :class="{ active: hero === 'tang' }" data-testid="dir-hero-tang" @click="selectHero('tang')">
          唐悦 · 右侧 B 桌
        </button>
      </div>

      <div class="dir-view-tabs">
        <button type="button" :class="{ active: compareMode === 'new' }" data-testid="view-new" @click="compareMode = 'new'">
          新版 AG08
        </button>
        <button type="button" :class="{ active: compareMode === 'split' }" data-testid="view-split" @click="compareMode = 'split'">
          旧版 vs 新版对比
        </button>
        <button type="button" :class="{ active: compareMode === 'legacy' }" data-testid="view-legacy" @click="compareMode = 'legacy'">
          仅看旧版
        </button>
      </div>

      <div class="dir-top-right">
        <button type="button" class="top-btn" :class="{ active: showTuning }" @click="showTuning = !showTuning">
          🎚 镜头参数
        </button>
        <button type="button" class="top-btn" :class="{ active: lowPerfMode }" @click="lowPerfMode = !lowPerfMode">
          {{ lowPerfMode ? '⚡ 弱机降级: 开' : '⚡ 弱机降级' }}
        </button>
        <button type="button" class="top-btn" @click="toggleFullscreen">⛶ 全屏</button>
      </div>
    </header>

    <!-- Main Preview Stage -->
    <div ref="viewportRef" class="dir-viewport" :class="{ 'is-split': compareMode === 'split' }">
      <!-- Legacy Side (in split or legacy mode) -->
      <div v-if="compareMode === 'split' || compareMode === 'legacy'" class="split-pane legacy-pane">
        <LegacyComparisonStage
          :hero="hero"
          :mode="route"
          :elapsed-ms="legacyElapsedMs"
          :width="splitWidth"
          :height="stageH"
        />
      </div>

      <!-- AG08 New Cinematic Stage -->
      <div v-if="compareMode === 'new' || compareMode === 'split'" class="split-pane new-pane">
        <CinematicTransitionStage
          ref="newStageRef"
          :hero="hero"
          :phase="currentPhase"
          :route="route"
          :elapsed-ms="elapsedMs"
          :width="splitWidth"
          :height="stageH"
          :tuning="tuning"
          :paused="fullPaused"
          :quiet-mode="quietMode"
          :low-perf-mode="lowPerfMode"
          :freeze-ambient="isCaptureMode"
          @monitor-click="playFromStart"
        >
          <template #desktop>
            <VirtualDesktop
              :hero="hero"
              :interactive="currentPhase === 'desktop' && !isCaptureMode"
              :quiet-mode="quietMode"
              :drama-mode="route === 'drama'"
              @exit-desktop="selectRoute('exit'); playFromStart()"
            />
          </template>
        </CinematicTransitionStage>
        <div v-if="compareMode === 'split'" class="new-badge">新版 AG08（电影级过肩推镜）</div>
      </div>

      <!-- Optional Video Capture Title Pill -->
      <div v-if="isCaptureMode && captureBanner" class="capture-banner">
        {{ captureBanner }}
      </div>

      <!-- Optional Floating Camera Tuning Drawer -->
      <aside v-if="!isCaptureMode && showTuning" class="tuning-drawer">
        <div class="tuning-head">
          <strong>电影摄影机参数微调</strong>
          <button type="button" @click="resetTuning">复位默认</button>
        </div>
        <label>
          <span>推进力度 ({{ tuning.pushEnergy.toFixed(2) }})</span>
          <input v-model.number="tuning.pushEnergy" type="range" min="0.6" max="1.4" step="0.05" />
        </label>
        <label>
          <span>过肩弧度 ({{ tuning.arcIntensity.toFixed(2) }})</span>
          <input v-model.number="tuning.arcIntensity" type="range" min="0.5" max="1.5" step="0.05" />
        </label>
        <label>
          <span>视角高度 ({{ tuning.cameraHeight.toFixed(2) }})</span>
          <input v-model.number="tuning.cameraHeight" type="range" min="-0.5" max="0.5" step="0.05" />
        </label>
        <label>
          <span>景深强度 ({{ tuning.dofStrength.toFixed(2) }})</span>
          <input v-model.number="tuning.dofStrength" type="range" min="0" max="1.6" step="0.05" />
        </label>
      </aside>
    </div>

    <!-- Bottom Director Timeline & Transport Console -->
    <footer v-if="!isCaptureMode" class="dir-console">
      <!-- Row 1: 4 Route Selectors -->
      <div class="route-row">
        <button
          v-for="r in routes"
          :key="r"
          type="button"
          class="route-btn"
          :class="{ active: route === r }"
          :data-testid="`route-${r}`"
          @click="selectRoute(r)"
        >
          <strong>{{ ROUTE_LABELS[r].name }}</strong>
          <span>{{ ROUTE_DURATIONS[hero][r] }}ms</span>
        </button>
        <div class="route-desc">{{ ROUTE_LABELS[route].desc }}</div>
      </div>

      <!-- Row 2: Shot Markers & Scrubber -->
      <div class="timeline-row">
        <div class="shot-track">
          <button
            v-for="m in shotMarkers"
            :key="m.id"
            type="button"
            class="shot-segment"
            :style="{
              left: `${(m.startMs / durationMs) * 100}%`,
              width: `${((m.endMs - m.startMs) / durationMs) * 100}%`,
              borderColor: m.color,
              background: `${m.color}28`,
            }"
            :title="`跳至 ${m.label} (${m.startMs}ms)`"
            @click="jumpToMarker(m.startMs)"
          >
            {{ m.label }}
          </button>
        </div>

        <div class="scrubber-wrap">
          <input
            type="range"
            class="scrubber"
            :min="0"
            :max="durationMs"
            :step="1"
            :value="Math.round(elapsedMs)"
            data-testid="timeline-scrubber"
            @input="onScrub"
          />
          <span class="time-readout" data-testid="time-readout">
            {{ Math.round(elapsedMs) }} / {{ durationMs }} ms · <b>{{ activeShotLabel }}</b>
          </span>
        </div>
      </div>

      <!-- Row 3: Transport, Speed, Audio -->
      <div class="transport-row">
        <div class="transport-left">
          <button type="button" class="ctl-btn primary" data-testid="btn-play-start" @click="playFromStart">
            ▶ 从头播放
          </button>
          <button type="button" class="ctl-btn" data-testid="btn-play-toggle" @click="togglePlayPause">
            {{ playing ? '⏸ 暂停' : '⏯ 继续' }}
          </button>
          <button type="button" class="ctl-btn" :class="{ active: looping }" data-testid="btn-loop" @click="looping = !looping">
            🔁 循环
          </button>
          <button type="button" class="ctl-btn" data-testid="btn-step-prev" @click="stepFrame(-1)">⏮ -1帧</button>
          <button type="button" class="ctl-btn" data-testid="btn-step-next" @click="stepFrame(1)">+1帧 ⏭</button>
        </div>

        <div class="transport-mid">
          <span class="spd-label">倍速:</span>
          <button
            v-for="sp in speeds"
            :key="sp"
            type="button"
            class="spd-btn"
            :class="{ active: tuning.speed === sp }"
            :data-testid="`speed-${sp}`"
            @click="setSpeed(sp)"
          >
            {{ sp }}×
          </button>
        </div>

        <div class="transport-right">
          <button type="button" class="ctl-btn" :class="{ active: !muted }" data-testid="dir-mute" @click="muted = !muted">
            {{ muted ? '🔇 已静音' : '🔊 音效开' }}
          </button>
          <button type="button" class="ctl-btn" :class="{ active: quietMode }" @click="quietMode = !quietMode">
            F7 安静
          </button>
          <button type="button" class="ctl-btn" :class="{ active: fullPaused }" @click="fullPaused = !fullPaused; if (fullPaused) stopPlayback()">
            F8 暂停
          </button>
        </div>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.director-shell {
  width: 100vw;
  height: 100vh;
  display: grid;
  grid-template-rows: 48px minmax(0, 1fr) 136px;
  background: #0b1220;
  color: #e2e8f0;
  font-family: "Microsoft YaHei UI", "Segoe UI", sans-serif;
  overflow: hidden;
}

.director-shell.is-capture {
  grid-template-rows: 1fr;
}

.dir-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 14px;
  background: #111c2f;
  border-bottom: 1px solid #1e293b;
}

.dir-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13.5px;
  white-space: nowrap;
}

.dir-badge {
  padding: 2px 7px;
  border-radius: 5px;
  background: #2563eb;
  color: #fff;
  font-weight: 700;
  font-size: 11px;
}

.dir-hero-tabs,
.dir-view-tabs,
.dir-top-right {
  display: flex;
  align-items: center;
  gap: 5px;
}

.dir-hero-tabs button,
.dir-view-tabs button,
.top-btn {
  padding: 5px 11px;
  border: 1px solid #334155;
  border-radius: 6px;
  background: #1e293b;
  color: #cbd5e1;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.dir-hero-tabs button.active,
.dir-view-tabs button.active,
.top-btn.active {
  background: #2563eb;
  border-color: #60a5fa;
  color: #fff;
}

.dir-viewport {
  position: relative;
  min-height: 0;
  display: flex;
  background: #060b14;
  overflow: hidden;
}

.split-pane {
  position: relative;
  flex: 1;
  min-width: 0;
  height: 100%;
  overflow: hidden;
}

.dir-viewport.is-split .legacy-pane {
  border-right: 2px solid #38bdf8;
}

.new-badge {
  position: absolute;
  top: 10px;
  left: 10px;
  z-index: 75;
  padding: 4px 10px;
  border-radius: 6px;
  background: rgba(37, 99, 235, 0.88);
  color: #fff;
  font-size: 12px;
  font-weight: 700;
}

.capture-banner {
  position: absolute;
  left: 50%;
  bottom: 24px;
  transform: translateX(-50%);
  z-index: 95;
  padding: 9px 22px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.84);
  border: 1px solid rgba(255, 255, 255, 0.28);
  color: #f8fafc;
  font-size: 18px;
  font-weight: 700;
  letter-spacing: 0.04em;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.42);
}

.tuning-drawer {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 80;
  width: 240px;
  padding: 12px 14px;
  border-radius: 10px;
  background: rgba(15, 23, 42, 0.92);
  backdrop-filter: blur(12px);
  border: 1px solid #334155;
  display: flex;
  flex-direction: column;
  gap: 10px;
  font-size: 12px;
}

.tuning-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.tuning-head button {
  padding: 3px 8px;
  border: 1px solid #475569;
  border-radius: 5px;
  background: #1e293b;
  color: #e2e8f0;
  font-size: 11px;
  cursor: pointer;
}

.tuning-drawer label {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.dir-console {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 8px 14px 10px;
  background: #0f172a;
  border-top: 1px solid #1e293b;
  gap: 7px;
}

.route-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.route-btn {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  padding: 5px 11px;
  border: 1px solid #334155;
  border-radius: 7px;
  background: #1e293b;
  color: #cbd5e1;
  font-size: 12px;
  cursor: pointer;
}

.route-btn span {
  font-size: 10.5px;
  opacity: 0.75;
}

.route-btn.active {
  background: #0ea5e9;
  border-color: #7dd3fc;
  color: #082f49;
}

.route-desc {
  margin-left: auto;
  font-size: 12px;
  color: #94a3b8;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.timeline-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.shot-track {
  position: relative;
  height: 20px;
  background: #1e293b;
  border-radius: 5px;
  overflow: hidden;
}

.shot-segment {
  position: absolute;
  top: 0;
  bottom: 0;
  border: 0;
  border-left: 2px solid;
  color: #f8fafc;
  font-size: 10.5px;
  font-weight: 600;
  text-align: left;
  padding: 0 5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
}

.scrubber-wrap {
  display: flex;
  align-items: center;
  gap: 12px;
}

.scrubber {
  flex: 1;
  accent-color: #38bdf8;
  cursor: pointer;
}

.time-readout {
  min-width: 220px;
  text-align: right;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: #94a3b8;
}

.time-readout b {
  color: #38bdf8;
}

.transport-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.transport-left,
.transport-mid,
.transport-right {
  display: flex;
  align-items: center;
  gap: 6px;
}

.ctl-btn,
.spd-btn {
  padding: 5px 10px;
  border: 1px solid #334155;
  border-radius: 6px;
  background: #1e293b;
  color: #e2e8f0;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.ctl-btn.primary {
  background: #16a34a;
  border-color: #4ade80;
  color: #fff;
}

.ctl-btn.active,
.spd-btn.active {
  background: #2563eb;
  border-color: #60a5fa;
  color: #fff;
}

.spd-label {
  font-size: 11.5px;
  color: #94a3b8;
}
</style>
