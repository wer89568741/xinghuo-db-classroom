<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, toRef, watch } from 'vue'
import { ChevronsRight, Clapperboard, FileText, Film, Monitor, RotateCcw } from '@lucide/vue'
import PrologueStage from '../../../work/antigravity/ag04/src/PrologueStage.vue'
import TangCut from '../../../work/antigravity/ag04/src/TangCut.vue'
import E01Desktop from '../../../work/antigravity/phase3/src/components/E01Desktop.vue'
import {
  PEOPLE,
  PROLOGUE_BEATS,
  evaluateE01Handoff,
  type E01ClassState,
  type Hero,
} from '../../../work/antigravity/phase3/src/data/e01'
import { acceptsE01Line, E01_MODULE_VERSION, type E01Workspace } from '../../lesson/e01.ts'
import { useClassroom } from '../../store/classroom.ts'
import DeskCut from './DeskCut.vue'
import PaperBoard from './PaperBoard.vue'
import LiveOffice from './LiveOffice.vue'
import E01ComicTheater from './E01ComicTheater.vue'
import { useDeskDialog } from './useDeskDialog.ts'
import { useCamera } from './useCamera.ts'

type ComicBeat = Exclude<(typeof PROLOGUE_BEATS)[number]['id'], 'select'>
export type E01ComicCue = {
  lesson: 'E01'
  beat: ComicBeat
  line: number
  hero: Hero | null
  paused: boolean
  muted: boolean
}
defineSlots<{
  comic?(props: E01ComicCue): unknown
}>()

const c = useClassroom()
const hero = computed(() => c.ws.hero)
const e01 = computed(() => c.ws.e01)
const stage = computed(() => e01.value.stage)
const desktopState = computed<E01ClassState>(() => ({
  ...e01.value,
  receipts: c.e01Receipts,
}))
const hasProgress = computed(() => Boolean(
  hero.value && (
    e01.value.attachmentOpened ||
    c.e01Receipts.length ||
    evaluateE01Handoff(desktopState.value, hero.value).hasAnyInput
  ),
))
const frozen = computed(() => c.paused || c.switching || c.loading || c.committing)
const reduced = toRef(c, 'reduced')
const muted = toRef(c, 'muted')
const comicBeat = computed<ComicBeat | undefined>(() => {
  if (stage.value !== 'prologue' || reduced.value) return undefined
  const beat = PROLOGUE_BEATS[e01.value.prologueBeatIndex]
  if (beat && !beat.isSelection && beat.id !== 'select') return beat.id
})

const view = ref<HTMLElement>()
const width = ref(innerWidth)
const height = ref(innerHeight)
const office = ref<InstanceType<typeof LiveOffice>>()
const desktop = ref<InstanceType<typeof E01Desktop>>()
const scrollPane = ref<HTMLElement>()
const board = ref<InstanceType<typeof PaperBoard>>()
const theaterOpen = ref(false)
const dialog = useDeskDialog(scrollPane)
const sceneKey = computed(() => [c.group, hero.value ?? 'none', e01.value.sceneGeneration].join('-'))

function openTheater() {
  if (frozen.value || moving.value || reduced.value) return
  theaterOpen.value = true
}

function closeTheater() {
  if (!theaterOpen.value) return
  theaterOpen.value = false
  void nextTick(restore)
}

watch(reduced, isReduced => {
  if (isReduced) theaterOpen.value = false
})

let resize: ResizeObserver | undefined
let previous: HTMLElement | null = null

const { phase, mode, elapsed, moving, align, start, finish } = useCamera(hero, frozen, reduced, muted, land)
align(stage.value)

const canProject = computed(() =>
  phase.value === 'desktop' &&
  stage.value === 'desktop' &&
  !dialog.value &&
  e01.value.attachmentOpened &&
  e01.value.desktopTab === 'ticket',
)

watch(canProject, ok => {
  c.e01CanProject = ok
  if (!ok) c.e01Projecting = false
}, { immediate: true })

watch(() => c.e01Projecting, () => {
  void nextTick(restore)
})

function patch(next: Partial<E01Workspace>) {
  const prev = c.ws.e01
  const nextStage = next.stage ?? prev.stage
  const nextBeat = next.prologueBeatIndex ?? prev.prologueBeatIndex
  const sameBeat = nextStage === 'prologue' && prev.stage === nextStage && prev.prologueBeatIndex === nextBeat
  c.ws.e01 = {
    ...prev,
    ...next,
    line: sameBeat ? (next.line ?? prev.line) : 0,
  }
}

function updateDesktop(next: E01ClassState) {
  const prev = c.ws.e01
  const sameBeat = next.stage === 'prologue' && prev.stage === next.stage && prev.prologueBeatIndex === next.prologueBeatIndex
  const { receipts: _ignored, ...rest } = next
  c.ws.e01 = {
    ...rest,
    version: E01_MODULE_VERSION,
    line: sameBeat ? prev.line : 0,
  }
}

function project(on: boolean) {
  if (!canProject.value || frozen.value) return
  c.e01Projecting = on
}

function markEvidence(id: string) {
  if (!c.e01Projecting || frozen.value) return
  const items = e01.value.circledEvidenceIds
  patch({
    circledEvidenceIds: items.includes(id) ? items.filter(item => item !== id) : [...items, id],
    lastFocusId: 'evidence-' + id,
  })
}

function restore() {
  if (frozen.value || moving.value || c.panel) return
  if (c.e01Projecting) return board.value?.focusPaper()
  if (stage.value === 'prologue') {
    if (view.value && !view.value.contains(document.activeElement)) {
      view.value.focus({ preventScroll: true })
    }
    return
  }
  if (stage.value === 'office') office.value?.focusHeroDesk()
  else if (stage.value === 'desktop') {
    desktop.value?.restoreFocus()
    const focused = document.activeElement
    if (focused instanceof HTMLElement && scrollPane.value?.contains(focused)) {
      focused.scrollIntoView({ block: 'nearest' })
    }
  }
}

function land(target: 'office' | 'desktop') {
  patch({ stage: target, desktopEntryCount: e01.value.desktopEntryCount + Number(target === 'desktop') })
  void nextTick(restore)
}

function enter(comic = false) {
  if (stage.value !== 'office' || moving.value || frozen.value) return
  start(comic ? 'comic' : e01.value.desktopEntryCount ? 'daily' : 'first')
}

function leave() {
  if (stage.value === 'desktop' && !moving.value && !frozen.value) start('back')
}

function pick({ hero: chosen, jumpToPaper }: { hero: Hero; jumpToPaper: boolean }) {
  if (frozen.value) return
  const prev = c.ws.hero
  const changed = prev !== null && chosen !== prev
  c.ws.hero = chosen
  const nextEntryCount = changed ? 0 : e01.value.desktopEntryCount
  if (jumpToPaper) {
    patch({ prologueBeatIndex: 2, desktopEntryCount: nextEntryCount, line: 0 })
    endStory(true)
  } else {
    patch({ prologueBeatIndex: 2, desktopEntryCount: nextEntryCount, line: 0 })
  }
  c.chime()
}

function endStory(direct = false) {
  if (!hero.value || frozen.value) return
  const target = direct ? 'desktop' : 'office'
  patch({
    prologueCompleted: true,
    skippedPrologue: direct,
    physicalSlipReceived: true,
    ...(direct ? { desktopTab: 'ticket' as const } : {}),
  })
  align(target)
  land(target)
}

function rewatch() {
  if (frozen.value || moving.value) return
  align('prologue')
  patch({ stage: 'prologue', prologueBeatIndex: 0, line: 0, sceneGeneration: e01.value.sceneGeneration + 1 })
}

function setLine(index: number) {
  if (index !== e01.value.line && acceptsE01Line(e01.value, hero.value, index)) {
    patch({ line: index })
  }
}

// AG04 只对外提供幕次。复用它自己的逐句按钮，不另起一套播放进度。
function storyClick(event: MouseEvent) {
  if (stage.value !== 'prologue' || !(event.target instanceof Element) ||
    !event.target.closest('[data-testid^="line-"]')) return
  void nextTick(() => {
    const active = view.value?.querySelector<HTMLElement>('.ag04-line-chip.active')
    if (active) setLine(Number(active.dataset.testid?.split('-').pop()))
  })
}

function prepareStory() {
  const el = view.value
  if (!el || stage.value !== 'prologue') return
  PROLOGUE_BEATS.forEach(beat => {
    el.querySelector('[data-testid="beat-tab-' + beat.id + '"]')?.setAttribute('aria-label', beat.heading)
  })
  const chip = el.querySelector<HTMLButtonElement>('[data-testid="line-chip-' + e01.value.line + '"]')
  if (chip && !chip.classList.contains('active') && !chip.disabled) chip.click()
}

watch(
  [stage, () => e01.value.sceneGeneration, () => e01.value.prologueBeatIndex, () => c.loading] as const,
  ([nextStage, , , isLoading]) => {
  if (isLoading) return
  if (!moving.value && phase.value !== (nextStage === 'desktop' ? 'desktop' : 'office')) {
    align(nextStage)
  } else if (nextStage === 'prologue' && phase.value !== 'office') {
    align('prologue')
  }
  void nextTick(() => {
    prepareStory()
    if (nextStage !== 'desktop' || phase.value === 'desktop') restore()
  })
})

watch(() => c.panel, (next, prev) => {
  if (prev && !next) {
    void nextTick(() => {
      prepareStory()
      restore()
    })
  }
})

watch(() => c.paused, (isPaused, wasPaused) => {
  if (!isPaused && wasPaused) {
    const target = previous
    previous = null
    void nextTick(() => {
      if (target?.isConnected && !target.closest('[inert]')) target.focus({ preventScroll: true })
      else restore()
    })
  }
})

function noteFocus(e: FocusEvent) {
  if (!frozen.value && !c.panel && e.target instanceof HTMLElement) previous = e.target
}

function onKey(e: KeyboardEvent) {
  if (e.repeat || e.isComposing || e.defaultPrevented) return
  if (c.panel || frozen.value) return
  if (e.key === 'Escape') {
    if (theaterOpen.value) { closeTheater(); e.preventDefault(); return }
    if (c.e01Projecting) { project(false); e.preventDefault(); return }
    if (moving.value) { finish(true); e.preventDefault(); return }
    const close = view.value?.querySelector<HTMLButtonElement>('.p3-modal-head button')
    if (close) { close.click(); e.preventDefault(); return }
    if (stage.value === 'desktop') { leave(); e.preventDefault() }
    return
  }
  if (theaterOpen.value) return
  if (e.ctrlKey || e.altKey || e.metaKey) return
  if (stage.value === 'prologue' && e.code === 'Space') {
    if (e.target instanceof Element && e.target.closest('header.topbar, dialog, input, textarea, select, [contenteditable]')) return
    if (e.target instanceof HTMLButtonElement && !e.target.disabled &&
      !e.target.matches('[data-testid="line-next"], [data-testid="beat-next"]')) return
    const nextLine = view.value?.querySelector<HTMLButtonElement>('[data-testid="line-next"]:enabled')
    const advance = nextLine ?? view.value?.querySelector<HTMLButtonElement>('[data-testid="beat-next"]')
    if (advance) { e.preventDefault(); advance.click() }
    return
  }
  if (e.target instanceof Element && e.target.closest('input,textarea,select,button,[contenteditable]')) return
  if (e.code === 'Space' && stage.value === 'office' && !moving.value) {
    e.preventDefault()
    enter()
  }
}

onMounted(() => {
  resize = new ResizeObserver(([entry]) => {
    width.value = entry.contentRect.width
    height.value = entry.contentRect.height
  })
  if (view.value) resize.observe(view.value)
  window.addEventListener('keydown', onKey)
  void nextTick(() => {
    prepareStory()
    restore()
  })
})

onBeforeUnmount(() => {
  resize?.disconnect()
  window.removeEventListener('keydown', onKey)
  c.e01CanProject = false
  c.e01Projecting = false
})
</script>

<template>
  <section
    class="e01-stage"
    :class="{ still: reduced, frozen }"
    data-testid="lesson"
    :data-stage="stage"
    :data-phase="phase"
    :data-mode="mode"
    :data-hero="hero ?? 'none'"
    aria-label="第 01 次课 · 入职第一天"
  >
    <div ref="view" class="e01-view view" tabindex="-1" @focusin="noteFocus">
      <PrologueStage
        v-if="stage === 'prologue'"
        :key="sceneKey"
        :class-id="c.group"
        :hero="hero"
        :beat-index="e01.prologueBeatIndex"
        :prologue-completed="e01.prologueCompleted"
        :has-progress="hasProgress"
        :paused="frozen"
        :muted="muted"
        :reduced="reduced"
        @click="storyClick"
        @update:beat-index="idx => patch({ prologueBeatIndex: idx, physicalSlipReceived: e01.physicalSlipReceived || idx === 5 })"
        @confirm-hero="pick"
        @complete-prologue="endStory()"
        @skip-to-paper="endStory(true)"
        @return-to-office="endStory()"
      />
      <template v-else-if="hero">
        <component
          :is="hero === 'chen' ? DeskCut : TangCut"
          :key="sceneKey"
          :width="width"
          :height="height"
          :phase="phase"
          :mode="mode"
          :elapsed="elapsed"
        >
          <template #office>
            <LiveOffice
              ref="office"
              :hero="hero"
              :scene-key="sceneKey"
              :active="phase === 'office'"
              :paused="frozen"
              :reduced="reduced"
              :show-names="c.showNames"
              :attachment-opened="e01.attachmentOpened"
              @enter="enter()"
            />
          </template>
          <template #desktop>
            <div class="desk-scroll" ref="scrollPane" :inert="c.e01Projecting" :aria-hidden="c.e01Projecting || undefined">
              <!-- 外部 inert 冻结输入，避免暂停导致桌面组件主动关闭当前对话。 -->
              <E01Desktop
                ref="desktop"
                :class-id="c.group"
                :hero="hero"
                :state="desktopState"
                :paused="false"
                :muted="muted"
                :reduced="reduced"
                @update:state="updateDesktop"
                @leave-computer="leave"
                @rewatch-prologue="rewatch"
                @confirm-handoff="c.confirmE01"
                @notify="c.notify"
              />
            </div>
          </template>
        </component>
        <PaperBoard
          v-if="c.e01Projecting"
          ref="board"
          :marked="e01.circledEvidenceIds"
          :last-focus-id="e01.lastFocusId"
          @mark="markEvidence"
          @close="project(false)"
        />
        <div v-if="phase === 'office'" class="work-call">
          <span class="paper-icon"><FileText /></span>
          <div class="task-copy">
            <strong>工单 01　纸单核对</strong>
            <small>{{
              e01.attachmentOpened
                ? '已圈选 ' + e01.circledEvidenceIds.length + ' 处证据 · 已交接 ' + c.e01Receipts.length + ' 次'
                : '许岚的纸单已收到，去电脑上看附件。'
            }}</small>
          </div>
          <button data-testid="office-rewatch-btn" @click="rewatch"><RotateCcw />重看序章</button>
          <button v-if="!reduced" data-testid="office-watch-comic" title="播放第一幕漫剧短片" @click="openTheater"><Film />漫剧短片</button>
          <button v-if="!reduced" data-testid="comic-mode" title="用剧情分镜进入电脑" @click="enter(true)"><Clapperboard />剧情分镜</button>
          <button class="primary" data-testid="office-enter-btn" @click="enter()">
            <Monitor />{{ e01.attachmentOpened ? '继续核对' : '打开' + PEOPLE[hero].name + '的电脑' }}
          </button>
        </div>
        <button v-if="moving" class="skip" data-testid="skip-cut" @click="finish(true)"><ChevronsRight />跳过 <kbd>Esc</kbd></button>
      </template>
      <button
        v-if="stage === 'prologue' && !reduced && !theaterOpen"
        type="button"
        class="e01-watch-btn"
        data-testid="e01-watch-comic"
        @click="openTheater"
      >
        <Film />播放第一幕漫剧
      </button>
      <E01ComicTheater
        v-if="theaterOpen"
        :paused="frozen"
        :muted="muted"
        @close="closeTheater"
        @toggle-mute="c.muted = !c.muted"
      />
      <!-- 可选画面随班级和幕次卸载。字幕、选角与推进始终归课堂控制。 -->
      <div v-if="$slots.comic && comicBeat" :key="sceneKey + ':' + comicBeat" class="e01-comic" aria-hidden="true" inert>
        <slot name="comic" lesson="E01" :beat="comicBeat" :line="e01.line" :hero="hero" :paused="frozen" :muted="muted" />
      </div>
    </div>
  </section>
</template>
