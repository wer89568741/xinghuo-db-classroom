<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import {
  ArrowLeft,
  ChevronsRight,
  Film,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
} from '@lucide/vue'
import OfficeWorld from '../../living-office/src/components/OfficeWorld.vue'
import { seatAll, tick, world } from '../../living-office/src/scene/engine'
import { preloadAll } from '../../living-office/src/scene/assets'
import { PEOPLE, type Hero } from '../../phase3/src/data/e01'
import TangCut from './TangCut.vue'
import PrologueStage from './PrologueStage.vue'
import DialoguePreview from './DialoguePreview.vue'
import E01PreviewDesktop from './E01PreviewDesktop.vue'
import { CAST_ASSETS } from './portraits'
import { backMs, lengthMs, type TangCutMode, type TangCutPhase } from './tangSequence'
import { tangFoley } from './tangFoley'
import deskArt from './art/desk.jpg'
import reachArt from './art/reach.jpg'
import eyeArt from './art/eye.jpg'
import pressArt from './art/press.jpg'

type ViewTab = 'tang-cut' | 'prologue' | 'dialogue'
type ClassSlot = 'A' | 'B'

const options = [
  { id: 'first', title: '首次进入', image: deskArt },
  { id: 'daily', title: '日常快切', image: reachArt },
  { id: 'comic', title: '剧情分镜', image: eyeArt },
] as const

const media = matchMedia('(prefers-reduced-motion: reduce)')
const activeTab = ref<ViewTab>('tang-cut')
const muted = ref(false)
const manualReduced = ref(false)
const reduced = computed(() => media.matches || manualReduced.value)
const paused = ref(false)
const slow = ref(false)

// ---- 唐悦 B 桌转场宿主驱动状态 ----
const stageEl = ref<HTMLElement>()
const stageW = ref(window.innerWidth)
const stageH = ref(window.innerHeight - 48)
const cutMode = ref<TangCutMode>('first')
const cutPhase = ref<TangCutPhase>('office')
const cutElapsed = ref(0)
const desktopEntries = ref(0)
const officeReady = ref(false)
const loadError = ref('')

const cutPending = computed(() => cutPhase.value === 'entering' || cutPhase.value === 'returning')

let raf = 0
let last = 0
let cutStart = 0
let finishTimer = 0
let manualCapture = false
let audio: AudioContext | undefined
let audioSrc: AudioBufferSourceNode | undefined
const foleyCache = new Map<string, AudioBuffer>()

// ---- 序章与选角模拟宿主状态（多班隔离） ----
interface ClassStoryState {
  hero: Hero | null
  beatIndex: number
  prologueCompleted: boolean
  hasProgress: boolean
  skippedCount: number
}

const activeClass = ref<ClassSlot>('A')
const classStates = reactive<Record<ClassSlot, ClassStoryState>>({
  A: { hero: null, beatIndex: 0, prologueCompleted: false, hasProgress: false, skippedCount: 0 },
  B: { hero: null, beatIndex: 0, prologueCompleted: false, hasProgress: false, skippedCount: 0 },
})
const currentClass = computed(() => classStates[activeClass.value])
const statusToast = ref('')
let toastTimer = 0

function showToast(msg: string) {
  clearTimeout(toastTimer)
  statusToast.value = msg
  toastTimer = window.setTimeout(() => {
    statusToast.value = ''
  }, 3500)
}

function measureStage() {
  if (stageEl.value) {
    const rect = stageEl.value.getBoundingClientRect()
    if (rect.width > 0 && rect.height > 0) {
      stageW.value = rect.width
      stageH.value = rect.height
      return
    }
  }
  stageW.value = window.innerWidth
  stageH.value = Math.max(300, window.innerHeight - 48)
}

function playFoley(kind: TangCutMode | 'back') {
  try {
    audioSrc?.stop()
  } catch {
    // ignore
  }
  if (muted.value || reduced.value || !window.AudioContext) return
  try {
    audio ??= new AudioContext()
    void audio.resume()
    let buf = foleyCache.get(kind)
    if (!buf) {
      const pcm = tangFoley(kind, audio.sampleRate)
      buf = audio.createBuffer(1, pcm.length, audio.sampleRate)
      buf.getChannelData(0).set(pcm)
      foleyCache.set(kind, buf)
    }
    audioSrc = audio.createBufferSource()
    audioSrc.buffer = buf
    audioSrc.playbackRate.value = slow.value ? 0.4 : 1
    audioSrc.connect(audio.destination)
    audioSrc.start()
  } catch {
    // 浏览器未解锁音频时不报错
  }
}

function finishCut() {
  clearTimeout(finishTimer)
  if (!cutPending.value) return
  const landing = cutPhase.value === 'entering'
  cutPhase.value = landing ? 'desktop' : 'office'
  cutElapsed.value = 0
  world.paused = landing || reduced.value || paused.value
  if (landing) {
    desktopEntries.value += 1
  }
}

function triggerCut() {
  if (!officeReady.value || cutPending.value || paused.value) return
  manualCapture = false
  world.paused = true
  const entering = cutPhase.value === 'office'
  playFoley(entering ? cutMode.value : 'back')
  cutStart = performance.now()
  cutElapsed.value = 0
  cutPhase.value = entering ? 'entering' : 'returning'
  if (reduced.value) {
    finishCut()
  } else {
    const dur = (entering ? lengthMs[cutMode.value] : backMs) / (slow.value ? 0.4 : 1)
    finishTimer = window.setTimeout(finishCut, dur + 30)
  }
}

function skipCut() {
  try {
    audioSrc?.stop()
  } catch {
    // ignore
  }
  finishCut()
}

function loop(now: number) {
  if (!manualCapture) {
    if (cutPending.value) {
      const speed = slow.value ? 0.4 : 1
      cutElapsed.value = Math.max(0, now - cutStart) * speed
      const target = cutPhase.value === 'entering' ? lengthMs[cutMode.value] : backMs
      if (cutElapsed.value >= target) {
        finishCut()
      }
    } else if (activeTab.value === 'tang-cut' && cutPhase.value === 'office' && !paused.value && !reduced.value) {
      tick(Math.min(0.05, (now - last) / 1000))
    }
  }
  last = now
  raf = requestAnimationFrame(loop)
}

function onKey(e: KeyboardEvent) {
  if (activeTab.value !== 'tang-cut' || e.repeat || e.isComposing) return
  if (e.key === 'Escape') {
    if (cutPending.value) skipCut()
    else if (cutPhase.value === 'desktop') triggerCut()
  } else if (cutPhase.value === 'office' && !e.ctrlKey && !e.altKey && !e.metaKey) {
    if (e.code === 'Space' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
      e.preventDefault()
      triggerCut()
    } else if (e.key === '1' || e.key === '2' || e.key === '3') {
      cutMode.value = options[Number(e.key) - 1]!.id
    }
  }
}

// ---- 序章事件处理 ----
function handleConfirmHero(payload: { hero: Hero; jumpToPaper: boolean }) {
  const st = currentClass.value
  st.hero = payload.hero
  st.hasProgress = true
  if (payload.jumpToPaper) {
    st.prologueCompleted = true
    st.skippedCount += 1
    showToast(`${activeClass.value} 班已选定 ${PEOPLE[payload.hero].name}（${PEOPLE[payload.hero].seat} 桌）并直进纸单`)
    activeTab.value = 'tang-cut'
    void nextTick(() => {
      measureStage()
      cutPhase.value = 'desktop'
      cutElapsed.value = 0
      desktopEntries.value += 1
    })
  } else {
    st.beatIndex = 2
    showToast(`${activeClass.value} 班已选定 ${PEOPLE[payload.hero].name}（${PEOPLE[payload.hero].seat} 桌）`)
  }
}

function handleCompletePrologue() {
  const st = currentClass.value
  st.prologueCompleted = true
  st.hasProgress = true
  showToast(`${activeClass.value} 班序章完成，已进入陆工带教对话`)
  activeTab.value = 'dialogue'
}

function handleSkipToPaper(hero: Hero) {
  const st = currentClass.value
  st.hero = hero
  st.prologueCompleted = true
  st.hasProgress = true
  st.skippedCount += 1
  showToast(`${activeClass.value} 班跳过序章，直进 ${PEOPLE[hero].name}（${PEOPLE[hero].seat} 桌）纸单`)
  activeTab.value = 'tang-cut'
  void nextTick(() => {
    measureStage()
    cutPhase.value = 'desktop'
    cutElapsed.value = 0
    desktopEntries.value += 1
  })
}

function handleReturnToOffice() {
  showToast(`${activeClass.value} 班结束重看，回到办公室（工单进度原样保留）`)
  activeTab.value = 'tang-cut'
  void nextTick(() => {
    measureStage()
    cutPhase.value = 'office'
    cutElapsed.value = 0
  })
}

function startRewatch() {
  if (paused.value) return
  currentClass.value.beatIndex = 0
  activeTab.value = 'prologue'
  showToast(`${activeClass.value} 班进入重看模式，既有进度不清空`)
}

watch(reduced, (val) => {
  if (val && cutPending.value) skipCut()
  world.paused = val || paused.value || cutPhase.value !== 'office'
})

watch(paused, (val) => {
  world.paused = val || reduced.value || cutPhase.value !== 'office'
})

watch(activeTab, () => {
  void nextTick(measureStage)
})

// 供自动化走查与逐帧截图使用的确定性控制句柄
async function setCutFrame(mode: TangCutMode, phase: TangCutPhase, ms: number) {
  clearTimeout(finishTimer)
  manualCapture = phase === 'entering' || phase === 'returning'
  activeTab.value = 'tang-cut'
  cutMode.value = mode
  cutPhase.value = phase
  cutElapsed.value = ms
  world.paused = true
  await nextTick()
  measureStage()
  await nextTick()
}

onMounted(async () => {
  measureStage()
  world.hero = 'tang'
  seatAll()
  world.paused = reduced.value || paused.value
  try {
    await Promise.all([
      preloadAll(),
      ...[deskArt, reachArt, pressArt, eyeArt, CAST_ASSETS.tang.avatar].map((url) => {
        const img = new Image()
        img.src = url
        return img.decode()
      }),
    ])
    officeReady.value = true
    window.addEventListener('resize', measureStage)
    window.addEventListener('keydown', onKey)
    Object.assign(window, { ag04Preview: { setCutFrame } })
    last = performance.now()
    raf = requestAnimationFrame(loop)
  } catch (err) {
    loadError.value = `素材加载失败：${String(err)}`
  }
})

onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  clearTimeout(finishTimer)
  clearTimeout(toastTimer)
  window.removeEventListener('resize', measureStage)
  window.removeEventListener('keydown', onKey)
  void audio?.close()
})
</script>

<template>
  <div class="ag04-shell" data-testid="ag04-app" :data-ready="officeReady">
    <!-- 顶部预览壳控制栏 -->
    <header class="ag04-nav">
      <div class="ag04-brand">
        <strong>AG04 独立预览</strong>
        <span v-if="!statusToast">唐悦 B 桌转场 · 六人定妆序章与对话</span>
        <span v-else class="ag04-inline-toast" role="status" data-testid="host-toast">{{ statusToast }}</span>
      </div>

      <nav class="ag04-tabs" aria-label="预览模块切换">
        <button
          type="button"
          class="ag04-tab"
          :aria-pressed="activeTab === 'tang-cut'"
          data-testid="tab-tang-cut"
          @click="activeTab = 'tang-cut'"
        >
          <Film :size="15" />唐悦 B 桌转场
        </button>
        <button
          type="button"
          class="ag04-tab"
          :aria-pressed="activeTab === 'prologue'"
          data-testid="tab-prologue"
          @click="activeTab = 'prologue'"
        >
          <Users :size="15" />序章与选角
        </button>
        <button
          type="button"
          class="ag04-tab"
          :aria-pressed="activeTab === 'dialogue'"
          data-testid="tab-dialogue"
          @click="activeTab = 'dialogue'"
        >
          <Sparkles :size="15" />E01 人物对话
        </button>
      </nav>

      <div class="ag04-host-controls">
        <div v-if="activeTab !== 'tang-cut'" class="ag04-class-switch" aria-label="虚构班级切换">
          <button
            v-for="cid in (['A', 'B'] as const)"
            :key="cid"
            type="button"
            class="ag04-ctrl-btn"
            :aria-pressed="activeClass === cid"
            :data-testid="'class-' + cid"
            @click="activeClass = cid"
          >
            {{ cid }} 班
          </button>
          <button
            v-if="currentClass.prologueCompleted"
            type="button"
            class="ag04-ctrl-btn"
            :disabled="paused"
            data-testid="host-rewatch"
            @click="startRewatch"
          >
            <RotateCcw :size="14" />重看序章
          </button>
        </div>

        <button
          type="button"
          class="ag04-ctrl-btn"
          :aria-pressed="paused"
          data-testid="toggle-pause"
          @click="paused = !paused"
        >
          <Pause :size="14" />{{ paused ? '已暂停' : '暂停' }}
        </button>
        <button
          type="button"
          class="ag04-ctrl-btn"
          :aria-pressed="muted"
          data-testid="toggle-mute"
          @click="muted = !muted"
        >
          <component :is="muted ? VolumeX : Volume2" :size="14" />{{ muted ? '静音' : '有声' }}
        </button>
        <button
          type="button"
          class="ag04-ctrl-btn"
          :aria-pressed="reduced"
          data-testid="toggle-reduced"
          @click="manualReduced = !manualReduced"
        >
          {{ reduced ? '减少动态：开' : '减少动态' }}
        </button>
      </div>
    </header>

    <!-- 主舞台区域 -->
    <main ref="stageEl" class="ag04-stage-body">
      <!-- 视图一：唐悦 B 桌三种转场 -->
      <section v-show="activeTab === 'tang-cut'" class="ag04-cut-wrap">
        <TangCut
          :mode="cutMode"
          :phase="cutPhase"
          :elapsed="cutElapsed"
          :width="stageW"
          :height="stageH"
        >
          <template #office>
            <OfficeWorld
              :show-names="false"
              :zooming="false"
              :in-computer="false"
              transition-mode="pop"
              @enter="triggerCut"
            />
            <button
              v-if="cutPhase === 'office'"
              type="button"
              class="ag04-tang-pin"
              data-testid="tang-office-pin"
              title="进入唐悦的电脑（B 桌）"
              :disabled="paused"
              @click="triggerCut"
            >
              <img :src="CAST_ASSETS.tang.avatar" alt="" />唐悦 · B 桌
            </button>
          </template>

          <template #desktop>
            <E01PreviewDesktop hero="tang" :entry-count="desktopEntries" />
          </template>
        </TangCut>

        <!-- 预览壳自带的档位切换、慢放、跳过、返回浮条（不在 TangCut 组件内） -->
        <template v-if="officeReady && cutPhase === 'office'">
          <div class="ag04-float-settings">
            <button
              type="button"
              :disabled="reduced"
              :aria-pressed="slow"
              data-testid="toggle-slow"
              @click="slow = !slow"
            >
              {{ reduced ? '减少动态' : slow ? '0.4× 慢放' : '1× 原速' }}
            </button>
          </div>

          <div class="ag04-mode-strip" aria-label="唐悦 B 桌转场档位">
            <button
              v-for="(opt, idx) in options"
              :key="opt.id"
              type="button"
              class="ag04-mode-choice"
              :data-testid="'mode-' + opt.id"
              :aria-pressed="cutMode === opt.id"
              :title="'数字键 ' + (idx + 1)"
              @click="cutMode = opt.id"
            >
              <img :src="opt.image" alt="" />
              <span>
                {{ opt.title }}
                <small>{{ (lengthMs[opt.id] / 1000).toFixed(1) }} 秒</small>
              </span>
            </button>

            <button
              type="button"
              class="ag04-enter-btn"
              data-testid="enter-tang-pc"
              :disabled="paused"
              title="空格键进入"
              @click="triggerCut"
            >
              <Play fill="currentColor" :size="15" />进入 B 桌电脑
            </button>
          </div>
        </template>

        <button
          v-if="cutPending"
          type="button"
          class="ag04-skip-btn"
          data-testid="skip-cut"
          @click="skipCut"
        >
          <ChevronsRight :size="16" />跳过 <kbd>Esc</kbd>
        </button>

        <button
          v-if="cutPhase === 'desktop'"
          type="button"
          class="ag04-back-btn"
          data-testid="back-to-office"
          :disabled="paused"
          @click="triggerCut"
        >
          <ArrowLeft :size="15" />返回办公室 <kbd>Esc</kbd>
        </button>

        <div v-if="!officeReady" class="ag04-loading">
          {{ loadError || '正在准备唐悦的 B 桌工位…' }}
        </div>
      </section>

      <!-- 视图二：序章与双主角选角 -->
      <section v-if="activeTab === 'prologue'" class="ag04-full-pane">
        <PrologueStage
          :class-id="activeClass"
          :hero="currentClass.hero"
          :beat-index="currentClass.beatIndex"
          :prologue-completed="currentClass.prologueCompleted"
          :has-progress="currentClass.hasProgress"
          :paused="paused"
          :muted="muted"
          :reduced="reduced"
          @update:beat-index="(idx) => (currentClass.beatIndex = idx)"
          @confirm-hero="handleConfirmHero"
          @complete-prologue="handleCompletePrologue"
          @skip-to-paper="handleSkipToPaper"
          @return-to-office="handleReturnToOffice"
        />
      </section>

      <!-- 视图三：E01 陆工带教与判断追问人物对话 -->
      <section v-if="activeTab === 'dialogue'" class="ag04-full-pane">
        <DialoguePreview
          :hero="currentClass.hero ?? 'tang'"
          :paused="paused"
          :muted="muted"
          :reduced="reduced"
          @back-to-prologue="startRewatch"
          @go-tang-cut="activeTab = 'tang-cut'"
        />
      </section>

    </main>
  </div>
</template>

<style>
* {
  box-sizing: border-box;
}
html,
body,
#app {
  margin: 0;
  padding: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #0d1522;
}
button {
  font: inherit;
}
</style>

<style scoped>
.ag04-shell {
  display: flex;
  flex-direction: column;
  width: 100vw;
  height: 100vh;
  overflow: hidden;
  font-family: "Microsoft YaHei UI", "Microsoft YaHei", system-ui, sans-serif;
}

.ag04-nav {
  flex: 0 0 48px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 0 14px;
  background: #0b1320;
  color: #f8fafc;
  border-bottom: 1px solid rgba(255, 255, 255, 0.12);
  z-index: 40;
}

.ag04-brand {
  display: flex;
  align-items: baseline;
  gap: 8px;
  white-space: nowrap;
}

.ag04-brand strong {
  font-size: 14px;
  color: #fde68a;
}

.ag04-brand span {
  font-size: 12px;
  color: #94a3b8;
}

.ag04-tabs,
.ag04-host-controls,
.ag04-class-switch {
  display: flex;
  align-items: center;
  gap: 6px;
}

.ag04-tab,
.ag04-ctrl-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 10px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(255, 255, 255, 0.06);
  color: #e2e8f0;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
}

.ag04-tab[aria-pressed='true'] {
  background: #c2543a;
  border-color: #fda4af;
  color: #fff;
}

.ag04-ctrl-btn[aria-pressed='true'] {
  background: #1d4ed8;
  border-color: #93c5fd;
  color: #fff;
}

.ag04-ctrl-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.ag04-stage-body {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  width: 100%;
  overflow: hidden;
}

.ag04-cut-wrap,
.ag04-full-pane {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
}

/* 唐悦 B 桌办公室名牌（位于 B 桌坐姿上方，不遮挡显示器） */
.ag04-tang-pin {
  position: absolute;
  z-index: 301;
  left: 858px;
  top: 356px;
  translate: -50% -100%;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 3px 14px 3px 3px;
  border-radius: 26px;
  border: 2px solid #fffcf4;
  background: #9f3e29;
  color: #fff;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 4px 16px rgba(15, 23, 42, 0.32);
}

.ag04-tang-pin img {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  object-fit: cover;
}

.ag04-tang-pin::after {
  content: "";
  position: absolute;
  left: calc(50% - 7px);
  top: 100%;
  border: 7px solid transparent;
  border-top-color: #fffcf4;
}

.ag04-tang-pin:hover:not(:disabled) {
  background: #b84830;
}

.ag04-float-settings {
  position: absolute;
  right: 18px;
  top: 16px;
  z-index: 25;
  background: #fffcf4;
  padding: 4px;
  border-radius: 12px;
  box-shadow: 0 6px 22px rgba(15, 23, 42, 0.25);
}

.ag04-float-settings button {
  border: 0;
  background: transparent;
  color: #192f48;
  font-size: 13px;
  font-weight: 700;
  padding: 6px 12px;
  border-radius: 8px;
  cursor: pointer;
}

.ag04-float-settings button[aria-pressed='true'] {
  background: #e2ecf7;
  color: #1d4ed8;
}

.ag04-mode-strip {
  position: absolute;
  left: 50%;
  bottom: 20px;
  translate: -50% 0;
  z-index: 25;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px;
  border-radius: 16px;
  background: #fffcf4;
  box-shadow: 0 8px 30px rgba(15, 23, 42, 0.28);
  white-space: nowrap;
}

.ag04-mode-choice {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 54px;
  padding: 5px 12px 5px 6px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: #192f48;
  text-align: left;
  cursor: pointer;
  font-weight: 700;
  font-size: 14px;
}

.ag04-mode-choice img {
  width: 60px;
  height: 42px;
  border-radius: 6px;
  object-fit: cover;
}

.ag04-mode-choice small {
  display: block;
  font-size: 11px;
  font-weight: 500;
  color: #596679;
}

.ag04-mode-choice[aria-pressed='true'] {
  background: #1b3650;
  color: #fff;
}

.ag04-mode-choice[aria-pressed='true'] small {
  color: #ffd782;
}

.ag04-enter-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 54px;
  padding: 0 18px;
  border: 0;
  border-radius: 10px;
  background: #c2543a;
  color: #fff;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}

.ag04-enter-btn:hover:not(:disabled) {
  background: #a5432c;
}

.ag04-skip-btn,
.ag04-back-btn {
  position: absolute;
  z-index: 30;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 0;
  border-radius: 10px;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 4px 16px rgba(15, 23, 42, 0.25);
}

.ag04-skip-btn {
  right: 18px;
  top: 16px;
  padding: 9px 14px;
  background: #fffcf4;
  color: #192f48;
  font-size: 14px;
}

.ag04-back-btn {
  left: 14px;
  bottom: 10px;
  padding: 7px 14px;
  background: rgba(255, 255, 255, 0.92);
  color: #1e293b;
  font-size: 13px;
}

.ag04-skip-btn kbd,
.ag04-back-btn kbd {
  font: 600 11px/1.2 "Segoe UI", sans-serif;
  border: 1px solid #94a3b8;
  border-radius: 4px;
  padding: 2px 5px;
}

.ag04-loading {
  position: absolute;
  inset: 0;
  z-index: 35;
  display: grid;
  place-items: center;
  background: #fffcf4;
  color: #192f48;
  font-weight: 700;
}

.ag04-inline-toast {
  display: inline-flex;
  align-items: center;
  padding: 3px 10px;
  border-radius: 999px;
  background: rgba(253, 230, 138, 0.14);
  color: #fde68a !important;
  border: 1px solid rgba(253, 230, 138, 0.36);
  font-size: 12px;
  font-weight: 700;
  max-width: 340px;
  overflow: hidden;
  text-overflow: ellipsis;
}

@media (max-width: 1120px) {
  .ag04-brand span {
    display: none;
  }
}
</style>
