<script setup lang="ts">
import { computed, nextTick, ref, watch, type Component } from 'vue'
import {
  ChevronsRight,
  FileText,
  Monitor,
  Play,
  RotateCcw,
  UserRound,
} from '@lucide/vue'
import {
  HOST_LESSONS,
  PEOPLE,
  buildSceneKey,
  cloneE01State,
  createHandoffReceipt,
  evaluateE01Handoff,
  neighborOf,
  type E01ClassState,
  type E01HandoffReceipt,
  type Hero,
  type HostLessonTarget,
} from '../data/e01.ts'
import StaticOfficeStage from './StaticOfficeStage.vue'
import PrologueStage from './PrologueStage.vue'
import E01Desktop from './E01Desktop.vue'

export interface FirstLessonModuleProps {
  classId: string
  classLabel?: string
  hero: Hero | null
  paused: boolean
  muted: boolean
  reduced: boolean
  state: E01ClassState
  officeStage?: Component
  externalSceneVersion?: number
}

const props = withDefaults(defineProps<FirstLessonModuleProps>(), {
  classLabel: undefined,
  officeStage: undefined,
  externalSceneVersion: 0,
})

const emit = defineEmits<{
  (e: 'select-hero', payload: { hero: Hero; previousHero: Hero | null; jumpToPaper: boolean }): void
  (e: 'enter-computer', payload: { hero: Hero; sceneKey: string }): void
  (e: 'leave-computer', payload: { hero: Hero; sceneKey: string }): void
  (e: 'switch-lesson', payload: { lesson: HostLessonTarget }): void
  (e: 'teacher-confirm', payload: E01HandoffReceipt): void
  (e: 'update:state', payload: E01ClassState): void
  (e: 'notify', message: string): void
}>()

const officeStageRef = ref<{ focusHeroDesk?: () => void } | null>(null)
const desktopRef = ref<{ restoreFocus?: () => void } | null>(null)
const enteringGuard = ref(false)
let savedFocusBeforePause: HTMLElement | null = null

const effectiveStage = computed(() => {
  if (!props.hero) return 'prologue'
  return props.state.stage
})

const officeStageActive = computed(() => Boolean(props.hero) && effectiveStage.value === 'office')

const officeSceneKey = computed(() =>
  props.hero
    ? buildSceneKey(
        props.classId,
        props.hero,
        props.externalSceneVersion,
        props.state.sceneGeneration,
      )
    : '',
)

const heroMeta = computed(() => (props.hero ? PEOPLE[props.hero] : null))
const neighborMeta = computed(() => (props.hero ? PEOPLE[neighborOf(props.hero)] : null))
const hasProgress = computed(() => {
  if (!props.hero) return false
  const ev = evaluateE01Handoff(props.state, props.hero)
  return ev.hasAnyInput || props.state.attachmentOpened || props.state.receipts.length > 0
})

watch(
  () => props.paused,
  (isPaused) => {
    if (isPaused) {
      enteringGuard.value = false
      savedFocusBeforePause =
        document.activeElement instanceof HTMLElement ? document.activeElement : null
    } else {
      nextTick(() => {
        if (savedFocusBeforePause && document.contains(savedFocusBeforePause)) {
          savedFocusBeforePause.focus({ preventScroll: true })
        } else if (effectiveStage.value === 'desktop') {
          desktopRef.value?.restoreFocus?.()
        } else if (effectiveStage.value === 'office') {
          officeStageRef.value?.focusHeroDesk?.()
        }
        savedFocusBeforePause = null
      })
    }
  },
)

watch(
  () => [props.classId, props.hero, effectiveStage.value] as const,
  ([, , stage]) => {
    enteringGuard.value = false
    if (!props.paused) {
      nextTick(() => {
        if (stage === 'desktop') {
          desktopRef.value?.restoreFocus?.()
        } else if (stage === 'office') {
          officeStageRef.value?.focusHeroDesk?.()
        }
      })
    }
  },
)

function updateState(mutator: (draft: E01ClassState) => void) {
  const draft = cloneE01State(props.state)
  mutator(draft)
  emit('update:state', draft)
}

function handleBeatChange(idx: number) {
  if (props.paused) return
  updateState((d) => {
    d.prologueBeatIndex = idx
    if (idx === 5) d.physicalSlipReceived = true
  })
}

function handleConfirmHero(payload: { hero: Hero; jumpToPaper: boolean }) {
  if (props.paused) return
  const previousHero = props.hero
  emit('select-hero', { hero: payload.hero, previousHero, jumpToPaper: payload.jumpToPaper })
  updateState((d) => {
    if (payload.jumpToPaper) {
      d.prologueCompleted = true
      d.skippedPrologue = true
      d.physicalSlipReceived = true
      d.stage = 'desktop'
      d.desktopEntryCount++
    } else {
      d.prologueBeatIndex = 2
    }
  })
  if (payload.jumpToPaper) {
    const nextKey = buildSceneKey(
      props.classId,
      payload.hero,
      props.externalSceneVersion,
      props.state.sceneGeneration,
    )
    emit('enter-computer', { hero: payload.hero, sceneKey: nextKey })
  }
}

function handleCompletePrologue() {
  if (props.paused || !props.hero) return
  updateState((d) => {
    d.prologueCompleted = true
    d.physicalSlipReceived = true
    d.stage = 'office'
  })
}

function handleSkipToPaper(hero: Hero) {
  if (props.paused) return
  updateState((d) => {
    d.prologueCompleted = true
    d.skippedPrologue = true
    d.physicalSlipReceived = true
    d.stage = 'desktop'
    d.desktopEntryCount++
  })
  emit('enter-computer', { hero, sceneKey: officeSceneKey.value })
}

function handleReturnToOfficeFromPrologue() {
  if (props.paused || !props.hero) return
  updateState((d) => {
    d.stage = 'office'
  })
}

function handleOfficeEnter(targetHero: Hero) {
  if (props.paused || !props.hero || effectiveStage.value !== 'office' || enteringGuard.value) return
  enteringGuard.value = true
  const chosenHero = targetHero || props.hero
  const key = officeSceneKey.value
  updateState((d) => {
    d.stage = 'desktop'
    d.desktopEntryCount++
  })
  emit('enter-computer', { hero: chosenHero, sceneKey: key })
  queueMicrotask(() => {
    enteringGuard.value = false
  })
}

function handleLeaveComputer() {
  if (props.paused || !props.hero) return
  const key = officeSceneKey.value
  updateState((d) => {
    d.stage = 'office'
  })
  emit('leave-computer', { hero: props.hero, sceneKey: key })
}

function handleRewatchPrologue() {
  if (props.paused) return
  updateState((d) => {
    d.stage = 'prologue'
    d.prologueBeatIndex = 0
  })
  emit('notify', '正在重看序章，本班工单进度与交接记录保持不变')
}

function handleConfirmHandoff() {
  if (props.paused || !props.hero) return
  const { receipt, duplicate } = createHandoffReceipt(props.classId, props.hero, props.state)
  if (duplicate) {
    emit('notify', '当前内容已交接给许岚，修改后可补充新交接。')
    return
  }
  updateState((d) => {
    d.receipts.unshift(receipt)
  })
  emit('teacher-confirm', receipt)
  emit(
    'notify',
    receipt.status === 'complete'
      ? `已将 ${props.classId} 班三个问题交接给许岚`
      : `已按“未完成项保留收课”登记交接记录 #${receipt.id}`,
  )
}
</script>

<template>
  <div
    class="p3-module"
    :class="{ 'is-reduced': reduced }"
    data-testid="first-lesson-module"
    :data-stage="effectiveStage"
    :data-class-id="classId"
    :data-hero="hero ?? 'none'"
  >
    <!-- Stage 1: Normal-proportion Prologue & Hero Selection -->
    <PrologueStage
      v-if="effectiveStage === 'prologue'"
      :class-id="classId"
      :hero="hero"
      :beat-index="state.prologueBeatIndex"
      :prologue-completed="state.prologueCompleted"
      :has-progress="hasProgress"
      :paused="paused"
      :muted="muted"
      :reduced="reduced"
      @update:beat-index="handleBeatChange"
      @confirm-hero="handleConfirmHero"
      @complete-prologue="handleCompletePrologue"
      @skip-to-paper="handleSkipToPaper"
      @return-to-office="handleReturnToOfficeFromPrologue"
    />

    <!-- Stage 2: Persistent OfficeStage slot (keeps mounted across office <-> desktop so ordinary leave ONLY toggles active while preserving sceneKey!) -->
    <section
      v-if="hero"
      v-show="effectiveStage === 'office'"
      class="p3-office-shell"
      :inert="!officeStageActive || paused"
      data-testid="office-shell"
      aria-label="常驻办公室（Q 版）"
    >
      <div class="p3-office-canvas-wrap">
        <slot
          name="office-stage"
          :hero="hero"
          :paused="paused"
          :reduced="reduced"
          :active="officeStageActive"
          :scene-key="officeSceneKey"
          :on-enter-computer="handleOfficeEnter"
        >
          <component
            :is="officeStage || StaticOfficeStage"
            ref="officeStageRef"
            :hero="hero"
            :paused="paused"
            :reduced="reduced"
            :active="officeStageActive"
            :scene-key="officeSceneKey"
            @enter-computer="handleOfficeEnter"
          />
        </slot>
      </div>

      <section class="p3-office-tray" aria-label="工单 01 办公室操作台">
        <div class="p3-office-tray-left">
          <div class="p3-station-icon"><Monitor /></div>
          <div>
            <div class="caption">
              <UserRound />{{ classLabel || classId + ' 班' }} · {{ heroMeta?.name }}（{{ heroMeta?.seat }} 桌）· 邻座 {{ neighborMeta?.name }}（{{ neighborMeta?.seat }} 桌）
            </div>
            <h1>工单 01 · 纸单核对与首课准备</h1>
            <p class="p3-muted">
              <FileText class="p3-inline-icon" />
              {{
                state.attachmentOpened
                  ? `工作现场已保留（已进入电脑 ${state.desktopEntryCount} 次，交接记录 ${state.receipts.length} 条）。点击${heroMeta?.name}的屏幕继续。`
                  : `已收到许岚递交的实体纸单。点击前排 ${heroMeta?.seat} 桌屏幕进入${heroMeta?.name}的电脑查看同单附件。`
              }}
            </p>
          </div>
        </div>

        <div class="p3-office-tray-right">
          <div class="p3-office-primary-actions">
            <button
              type="button"
              class="secondary"
              :disabled="paused"
              data-testid="office-rewatch-btn"
              @click="handleRewatchPrologue"
            >
              <RotateCcw />重看序章
            </button>
            <button
              type="button"
              class="primary large"
              :disabled="paused"
              data-testid="office-enter-btn"
              @click="handleOfficeEnter(hero)"
            >
              <Play />{{ state.attachmentOpened ? `继续工单 01（${heroMeta?.seat} 桌）` : `打开${heroMeta?.name}的电脑` }}
            </button>
          </div>

          <nav class="p3-host-jump" aria-label="切到宿主已有课次">
            <span>切到已有课次：</span>
            <button
              v-for="item in HOST_LESSONS"
              :key="item.id"
              type="button"
              class="p3-jump-chip"
              :disabled="paused"
              :data-testid="'jump-' + item.id"
              @click="emit('switch-lesson', { lesson: item.id })"
            >
              <ChevronsRight />{{ item.number }} {{ item.title }}
            </button>
          </nav>
        </div>
      </section>
    </section>

    <!-- Stage 3: Protagonist Computer & E01 Paper Ticket Workspace -->
    <E01Desktop
      v-if="hero && effectiveStage === 'desktop'"
      ref="desktopRef"
      :class-id="classId"
      :hero="hero"
      :state="state"
      :paused="paused"
      :muted="muted"
      :reduced="reduced"
      @update:state="(next) => emit('update:state', next)"
      @leave-computer="handleLeaveComputer"
      @rewatch-prologue="handleRewatchPrologue"
      @confirm-handoff="handleConfirmHandoff"
      @notify="(msg) => emit('notify', msg)"
    />
  </div>
</template>
