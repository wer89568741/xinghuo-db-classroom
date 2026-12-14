<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { CheckCheck, ChevronDown, ChevronsRight, Clapperboard, FileText, Monitor, Pause, Play, Projector, RotateCcw, Settings2, Users, Volume2, VolumeX } from '@lucide/vue'
import PrologueStage from '../../ag04/src/PrologueStage.vue'
import TangCut from '../../ag04/src/TangCut.vue'
import E01Desktop from '../../phase3/src/components/E01Desktop.vue'
import { FICTIONAL_CLASSES, PEOPLE, PROLOGUE_BEATS, evaluateE01Handoff, type Hero, type E01ClassState, type ClassId } from '../../phase3/src/data/e01'
import DeskCut from './DeskCut.vue'
import PaperBoard from './PaperBoard.vue'
import { useDeskDialog } from './useDeskDialog'
import LiveOffice from './office/LiveOffice.vue'
import { useSession } from './session/useSession'
import { useCamera } from './useCamera'

type ComicBeat = Exclude<(typeof PROLOGUE_BEATS)[number]['id'], 'select'>
defineSlots<{
  comic?(props: {
    lesson: 'E01'; beat: ComicBeat; line: number; hero: Hero | null; paused: boolean; muted: boolean
  }): unknown
}>()

const { classId, current, saved, blocked, choose, selectHero, setLine, update, reset, confirm } = useSession()
const hero = computed(() => current.value.hero)
const state = computed(() => current.value.state)
const stage = computed(() => state.value.stage)
const hasProgress = computed(() => Boolean(hero.value && (state.value.attachmentOpened ||
  state.value.receipts.length || evaluateE01Handoff(state.value, hero.value).hasAnyInput)))
const paused = ref(false)
const resetting = ref(false)
const frozen = computed(() => paused.value || resetting.value)
const media = matchMedia('(prefers-reduced-motion: reduce)')
const reduced = ref(media.matches)
const comicBeat = computed(() => {
  if (stage.value !== 'prologue' || reduced.value) return
  const beat = PROLOGUE_BEATS[state.value.prologueBeatIndex]
  if (beat && !beat.isSelection && beat.id !== 'select') return beat.id
})
const muted = ref(false)
const view = ref<HTMLElement>()
const width = ref(innerWidth)
const height = ref(innerHeight)
const toast = ref('')
const resumeBtn = ref<HTMLButtonElement>()
const cancelBtn = ref<HTMLButtonElement>()
const office = ref<InstanceType<typeof LiveOffice>>()
const desktop = ref<InstanceType<typeof E01Desktop>>()
const scrollPane = ref<HTMLElement>()
const generation = ref(0)
const projecting = ref(false)
const board = ref<InstanceType<typeof PaperBoard>>()
const dialog = useDeskDialog(scrollPane)
const sceneKey = computed(() => [classId.value, hero.value, generation.value].join('-'))
let toastTimeout = 0
let resize: ResizeObserver | undefined
let previous: HTMLElement | null = null
const { phase, mode, elapsed, moving, align, start, finish } = useCamera(hero, frozen, reduced, muted, land)
align(stage.value)
const canProject = computed(() => phase.value === 'desktop' && stage.value === 'desktop' &&
  !dialog.value && state.value.attachmentOpened && state.value.desktopTab === 'ticket')
watch([classId, canProject], () => { projecting.value = false })

function patch(next: Partial<E01ClassState>) { update({ ...state.value, ...next }) }
function project(on: boolean) {
  if (!canProject.value || frozen.value) return
  projecting.value = on
  void nextTick(restore)
}
function markEvidence(id: string) {
  if (!projecting.value || frozen.value) return
  const items = state.value.circledEvidenceIds
  patch({
    circledEvidenceIds: items.includes(id) ? items.filter(item => item !== id) : [...items, id],
    lastFocusId: 'evidence-' + id,
  })
}
function tell(message: string) {
  clearTimeout(toastTimeout)
  toast.value = message
  toastTimeout = window.setTimeout(() => { toast.value = '' }, 2550)
}
function restore() {
  if (frozen.value || moving.value) return
  if (projecting.value) return board.value?.focusPaper()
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
  patch({ stage: target, desktopEntryCount: state.value.desktopEntryCount + Number(target === 'desktop') })
  void nextTick(restore)
}
function enter(comic = false) {
  if (stage.value !== 'office' || moving.value || frozen.value) return
  start(comic ? 'comic' : state.value.desktopEntryCount ? 'daily' : 'first')
}
function leave() {
  if (stage.value === 'desktop' && !moving.value) start('back')
}
function pick({hero: chosen, jumpToPaper}: {hero: Hero; jumpToPaper: boolean}) {
  if (frozen.value) return
  const changed = chosen !== hero.value
  selectHero(chosen)
  patch({ prologueBeatIndex: 2, desktopEntryCount: changed ? 0 : state.value.desktopEntryCount })
  if (jumpToPaper) endStory(true)
}
function endStory(direct = false) {
  if (!hero.value || frozen.value) return
  const target = direct ? 'desktop' : 'office'
  patch({
    prologueCompleted: true, skippedPrologue: direct, physicalSlipReceived: true,
    ...(direct ? { desktopTab: 'ticket' } : {}),
  })
  align(target)
  land(target)
}
function rewatch() {
  if (frozen.value || moving.value) return
  align('prologue')
  patch({ stage: 'prologue', prologueBeatIndex: 0 })
}
function changeClass(e: Event) {
  const selected = (e.target as HTMLSelectElement).value as ClassId
  if (selected === classId.value) return
  align('office')
  choose(selected)
  generation.value++
  paused.value = false
  resetting.value = false
  previous = null
  toast.value = ''
  align(stage.value)
  void nextTick(restore)
}
function startOver() {
  align('prologue')
  reset()
  generation.value++
  resetting.value = false
  previous = null
  toast.value = ''
}
function archiveWork() {
  if (blocked.value) return tell('请清除疑似凭据后再交接')
  const outcome = confirm()
  tell({ duplicate: '这份记录已交接', complete: '许岚已收到本班的三个问题', partial: '已记下本班进度，下次可继续补充' }[outcome])
}
function togglePause() {
  if (resetting.value) return
  paused.value = !paused.value
}
watch(frozen, value => {
  if (value) {
    void nextTick(() => (resetting.value ? cancelBtn : resumeBtn).value?.focus())
  } else {
    const target = previous
    previous = null
    void nextTick(() => {
      if (target?.isConnected && !target.closest('[inert]')) target.focus({ preventScroll: true })
      else restore()
    })
  }
})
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
  const line = current.value.line
  if (line) el.querySelector<HTMLButtonElement>('[data-testid="line-chip-' + line + '"]')?.click()
}
watch([classId, stage, generation], () => void nextTick(prepareStory))
function noteFocus(e: FocusEvent) {
  if (!frozen.value && e.target instanceof HTMLElement) previous = e.target
}
function onKey(e: KeyboardEvent) {
  if (e.repeat || e.isComposing || e.defaultPrevented) return
  if (e.key === 'Escape') {
    if (resetting.value) { resetting.value = false; return }
    if (paused.value) return togglePause()
    if (projecting.value) return project(false)
    if (moving.value) return finish(true)
    const close = view.value?.querySelector<HTMLButtonElement>('.p3-modal-head button')
    if (close) close.click()
    else if (stage.value === 'desktop') leave()
    return
  }
  if (frozen.value || e.ctrlKey || e.altKey || e.metaKey) return
  if (stage.value === 'prologue' && e.code === 'Space' && !(e.target instanceof Element && e.target.closest('header.teacher'))) {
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
function onMotion() { reduced.value = media.matches }
onMounted(() => {
  resize = new ResizeObserver(([entry]) => {
    width.value = entry.contentRect.width
    height.value = entry.contentRect.height
  })
  if (view.value) resize.observe(view.value)
  window.addEventListener('keydown', onKey)
  media.addEventListener('change', onMotion)
  prepareStory()
  restore()
})
onBeforeUnmount(() => {
  resize?.disconnect()
  clearTimeout(toastTimeout)
  window.removeEventListener('keydown', onKey)
  media.removeEventListener('change', onMotion)
})
</script>

<template>
  <main class="lesson" :class="{ still: reduced, frozen }" data-testid="lesson"
    :data-stage="stage" :data-phase="phase" :data-mode="mode" :data-hero="hero ?? 'none'">
    <header class="teacher">
      <div class="studio">
        <svg viewBox="0 0 36 36" aria-hidden="true" fill="currentColor">
          <path d="M18 0c2 12 6 16 18 18-12 2-16 6-18 18C16 24 12 20 0 18 12 16 16 12 18 0Z"/>
          <path d="M30 0q.6 5.4 6 6-5.4.6-6 6-.6-5.4-6-6 5.4-.6 6-6Z" fill="#ed9c30"/>
        </svg>
        星火数科
      </div>
      <div class="chapter"><span>第 01 课</span>入职第一天</div>
      <button v-if="canProject" class="project" data-testid="project" :disabled="frozen"
        :aria-pressed="projecting" @click="project(!projecting)">
        <Projector/>{{ projecting ? '返回工单' : '投影对照' }}
      </button>
      <span class="save-state" :class="{ warning: !saved }" aria-live="polite">
        <CheckCheck v-if="saved"/>{{ blocked ? '请清除疑似凭据，尚未保存' : saved ? '本机已保存' : '仅本次有效' }}
      </span>
      <label class="class-control" title="切换虚构演示班，进度分别保留">
        <Users/>
        <select data-testid="class-select" :value="classId" aria-label="选择演示班" @change="changeClass" :disabled="resetting">
          <option v-for="id in FICTIONAL_CLASSES" :value="id" :key="id">{{ id }} 班</option>
        </select>
        <ChevronDown/>
      </label>
      <button class="tool" data-testid="mute" :aria-pressed="muted" :title="muted ? '开启提示音' : '静音'" @click="muted = !muted">
        <component :is="muted ? VolumeX : Volume2"/>
      </button>
      <button class="tool reduce" data-testid="reduce" title="减少动态并跳过镜头" :aria-pressed="reduced" @click="reduced = !reduced">
        <Settings2/><span>减少动态</span>
      </button>
      <button class="tool reset" data-testid="reset" :disabled="frozen || moving" title="重新开始本班演示" @click="resetting = true"><RotateCcw/></button>
      <button class="pause" data-testid="pause" :disabled="resetting" @click="togglePause">
        <component :is="paused ? Play : Pause" fill="currentColor"/><span>{{ paused ? '继续' : '暂停' }}</span>
      </button>
    </header>
    <section ref="view" class="view" :inert="frozen" @focusin="noteFocus">
      <PrologueStage v-if="stage === 'prologue'" :key="classId + generation" :class-id="classId" :hero="hero" @click="storyClick"
        :beat-index="state.prologueBeatIndex" :prologue-completed="state.prologueCompleted"
        :has-progress="hasProgress" :paused="frozen" :muted="muted" :reduced="reduced"
        @update:beat-index="idx => patch({ prologueBeatIndex: idx, physicalSlipReceived: state.physicalSlipReceived || idx === 5 })"
        @confirm-hero="pick" @complete-prologue="endStory()" @skip-to-paper="endStory(true)"
        @return-to-office="endStory()" />
      <template v-else-if="hero">
        <component :is="hero === 'chen' ? DeskCut : TangCut" :key="sceneKey" :width="width" :height="height" :phase="phase" :mode="mode" :elapsed="elapsed">
          <template #office>
            <LiveOffice ref="office" :hero="hero" :scene-key="sceneKey" :active="phase === 'office'"
              :paused="frozen" :reduced="reduced" :attachment-opened="state.attachmentOpened" @enter="enter()" />
          </template>
          <template #desktop>
            <div class="desk-scroll" ref="scrollPane" :inert="projecting" :aria-hidden="projecting || undefined">
              <!-- 外部 inert 冻结输入，避免暂停导致桌面组件主动关闭当前对话。 -->
              <E01Desktop ref="desktop" :class-id="classId" :hero="hero" :state="state" :paused="false" :muted="muted"
                :reduced="reduced" @update:state="update" @leave-computer="leave" @rewatch-prologue="rewatch"
                @confirm-handoff="archiveWork" @notify="tell"/>
            </div>
          </template>
        </component>
        <PaperBoard v-if="projecting" ref="board" :marked="state.circledEvidenceIds" :last-focus-id="state.lastFocusId"
          @mark="markEvidence" @close="project(false)" />
        <div v-if="phase === 'office'" class="work-call">
          <span class="paper-icon"><FileText/></span>
          <div class="task-copy">
            <strong>工单 01　纸单核对</strong>
            <small>{{ state.attachmentOpened ? '已圈选 ' + state.circledEvidenceIds.length + ' 处证据 · 已交接 ' + state.receipts.length + ' 次' : '许岚的纸单已收到，去电脑上看附件。' }}</small>
          </div>
          <button data-testid="office-rewatch-btn" @click="rewatch"><RotateCcw/>重看序章</button>
          <button v-if="!reduced" data-testid="comic-mode" title="用剧情分镜进入电脑" @click="enter(true)"><Clapperboard/>剧情分镜</button>
          <button class="primary" data-testid="office-enter-btn" @click="enter()">
            <Monitor/>{{ state.attachmentOpened ? '继续核对' : '打开' + PEOPLE[hero].name + '的电脑' }}
          </button>
        </div>
        <button v-if="moving" class="skip" data-testid="skip-cut" @click="finish(true)"><ChevronsRight/>跳过 <kbd>Esc</kbd></button>
      </template>
      <!-- 可选画面随班级和幕次卸载。字幕、选角与推进始终归课堂控制。 -->
      <div v-if="$slots.comic && comicBeat" :key="sceneKey + ':' + comicBeat" class="e01-comic" aria-hidden="true" inert>
        <slot name="comic" lesson="E01" :beat="comicBeat" :line="current.line" :hero="hero" :paused="frozen" :muted="muted" />
      </div>
    </section>
    <div v-if="frozen" class="hold">
      <div v-if="resetting" role="alertdialog" aria-labelledby="reset-question" class="reset-confirm">
        <h2 id="reset-question">重新开始 {{ classId }} 班的首课？</h2>
        <p>将清空本班的选角、纸单草稿和交接记录。其他演示班的进度保留。</p>
        <div><button class="secondary" ref="cancelBtn" @click="resetting = false">取消</button>
          <button data-testid="confirm-reset" class="primary" @click="startOver">确认重新开始</button></div>
      </div>
      <div v-else class="break-card">
        <h2>{{ classId }} 班已暂停</h2>
        <button data-testid="resume" ref="resumeBtn" @click="togglePause"><Play fill="currentColor"/>继续课堂</button>
      </div>
    </div>
    <div class="notice" v-if="toast && !frozen" role="status">{{ toast }}</div>
  </main>
</template>

