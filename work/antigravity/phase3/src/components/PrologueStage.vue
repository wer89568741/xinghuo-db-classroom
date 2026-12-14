<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronsRight,
  Clock3,
  FileText,
  IdCard,
  RotateCcw,
  SkipForward,
  Sparkles,
  VolumeX,
} from '@lucide/vue'
import encounterArt from '../assets/encounter.jpg'
import glassDoorArt from '../assets/glass-door.jpg'
import handoffArt from '../assets/handoff.jpg'
import {
  PEOPLE,
  PROLOGUE_BEATS,
  getHeroPreviewMeta,
  relationLabel,
  type Hero,
  type SceneArtId,
} from '../data/e01.ts'
import CharacterAvatar from './CharacterAvatar.vue'

const props = defineProps<{
  classId: string
  hero: Hero | null
  beatIndex: number
  prologueCompleted: boolean
  hasProgress: boolean
  paused: boolean
  muted: boolean
  reduced: boolean
}>()

const emit = defineEmits<{
  (e: 'update:beatIndex', idx: number): void
  (e: 'confirm-hero', payload: { hero: Hero; jumpToPaper: boolean }): void
  (e: 'complete-prologue'): void
  (e: 'skip-to-paper', hero: Hero): void
  (e: 'return-to-office'): void
}>()

const artMap: Record<SceneArtId, string> = {
  encounter: encounterArt,
  'glass-door': glassDoorArt,
  handoff: handoffArt,
}

onMounted(() => {
  for (const src of Object.values(artMap)) {
    const pre = new Image()
    pre.src = src
  }
})

const previewHero = ref<Hero | null>(props.hero)
const pendingSkipConfirm = ref(false)
const confirmingLock = ref(false)

watch(
  () => [props.classId, props.hero] as const,
  ([, newHero]) => {
    previewHero.value = newHero
    pendingSkipConfirm.value = false
    confirmingLock.value = false
  },
)

const beat = computed(() => PROLOGUE_BEATS[Math.min(Math.max(props.beatIndex, 0), PROLOGUE_BEATS.length - 1)])
const lines = computed(() => beat.value.getLines(props.hero))
const currentArt = computed(() => artMap[beat.value.sceneArt])
const previewInfo = computed(() => (previewHero.value ? getHeroPreviewMeta(previewHero.value) : null))
const isChangingExistingHero = computed(
  () => props.hero !== null && previewHero.value !== null && previewHero.value !== props.hero,
)

function selectPreview(h: Hero) {
  if (props.paused) return
  previewHero.value = h
}

function goBeat(index: number) {
  if (props.paused) return
  if (index < 0 || index >= PROLOGUE_BEATS.length) return
  if (PROLOGUE_BEATS[index].requiresHero && !props.hero) return
  pendingSkipConfirm.value = false
  emit('update:beatIndex', index)
}

function confirmSelection(jumpToPaper = false) {
  if (props.paused || !previewHero.value || confirmingLock.value) return
  confirmingLock.value = true
  emit('confirm-hero', { hero: previewHero.value, jumpToPaper })
  queueMicrotask(() => {
    confirmingLock.value = false
  })
}

function continueWithCurrentHero() {
  if (props.paused || !props.hero) return
  emit('update:beatIndex', 2)
}

function handleNext() {
  if (props.paused) return
  if (beat.value.isSelection) {
    if (props.hero && (!previewHero.value || previewHero.value === props.hero)) {
      continueWithCurrentHero()
    } else if (previewHero.value) {
      confirmSelection(false)
    }
    return
  }
  if (props.beatIndex < PROLOGUE_BEATS.length - 1) {
    emit('update:beatIndex', props.beatIndex + 1)
  } else {
    emit('complete-prologue')
  }
}

function handleSkipToPaper() {
  if (props.paused) return
  if (props.hero) {
    emit('skip-to-paper', props.hero)
    return
  }
  if (props.beatIndex !== 1) {
    pendingSkipConfirm.value = true
    emit('update:beatIndex', 1)
    return
  }
  if (previewHero.value) {
    confirmSelection(true)
  } else {
    pendingSkipConfirm.value = true
  }
}
</script>

<template>
  <section
    class="p3-prologue"
    :class="{ 'is-reduced': reduced, 'is-selecting': beat.isSelection }"
    data-testid="prologue-stage"
    :data-beat="beat.id"
    aria-label="第 01 次课 · 双主角序章"
  >
    <div class="p3-story-canvas">
      <img
        :key="beat.sceneArt"
        class="p3-story-art"
        :src="currentArt"
        :data-scene-art="beat.sceneArt"
        draggable="false"
        :alt="`现代都市国漫画面：${beat.heading}（${beat.location}）`"
      />
      <div class="p3-story-scrim"></div>

      <div class="p3-story-hud">
        <div class="p3-hud-left">
          <span class="p3-hud-badge is-time"><Clock3 />{{ beat.timeBadge }}</span>
          <span class="p3-hud-badge">{{ beat.location }}</span>
          <span v-if="muted" class="p3-hud-badge is-muted"><VolumeX />静音 · 字幕可读</span>
          <span v-if="prologueCompleted" class="p3-hud-badge is-rewatch">
            <RotateCcw />重看模式 · 不重置工单进度
          </span>
        </div>

        <div class="p3-hud-right">
          <span v-for="cue in beat.silentCues" :key="cue" class="p3-cue-pill">{{ cue }}</span>
        </div>
      </div>

      <!-- Beat 0: Phone check-in visual card for silent readability -->
      <div v-if="beat.id === 'commute'" class="p3-float-card is-phone" aria-label="报到通知屏幕">
        <div class="p3-float-eyebrow">手机通知 · 08:56</div>
        <strong>星火数科 · 实习报到</strong>
        <p>请于 09:00 前到前台登记</p>
      </div>

      <!-- Beat 3: Bold door sign visual card -->
      <div v-if="beat.id === 'glass-door'" class="p3-float-card is-door" aria-label="玻璃门标识">
        <span class="p3-door-char">推</span>
        <small>玻璃门正向贴纸</small>
      </div>

      <!-- Beat 5: Physical folded paper slip handoff badge -->
      <div v-if="beat.physicalSlipArrives" class="p3-float-card is-slip" data-testid="physical-slip-badge">
        <FileText />
        <div>
          <strong>已收到实体纸单（对折）</strong>
          <small>许岚交出工单 01 实物，坐回电脑后再展开同单附件</small>
        </div>
      </div>

      <!-- Beat 1: Interactive left/right hotspots directly over the encounter freeze frame -->
      <div v-if="beat.isSelection" class="p3-select-overlay" data-testid="hero-select-overlay">
        <button
          type="button"
          class="p3-street-pick is-left"
          :aria-pressed="previewHero === 'chen'"
          :disabled="paused"
          data-testid="preview-street-chen"
          @click="selectPreview('chen')"
        >
          <span class="p3-pick-pill">
            <Check v-if="previewHero === 'chen'" />
            陈一航 · A 桌（左）
          </span>
        </button>

        <button
          type="button"
          class="p3-street-pick is-right"
          :aria-pressed="previewHero === 'tang'"
          :disabled="paused"
          data-testid="preview-street-tang"
          @click="selectPreview('tang')"
        >
          <span class="p3-pick-pill">
            <Check v-if="previewHero === 'tang'" />
            唐悦 · B 桌（右）
          </span>
        </button>
      </div>
    </div>

    <!-- Bottom teacher-controlled tray -->
    <section class="p3-story-tray" :class="{ 'is-selection': beat.isSelection }">
      <div class="p3-step-bar">
        <div class="p3-step-dots" role="tablist" aria-label="序章进度">
          <button
            v-for="(item, idx) in PROLOGUE_BEATS"
            :key="item.id"
            type="button"
            class="p3-step-pill"
            :class="{ active: idx === beatIndex, done: idx < beatIndex }"
            :disabled="paused || (item.requiresHero && !hero)"
            :aria-current="idx === beatIndex ? 'step' : undefined"
            :data-testid="'beat-tab-' + item.id"
            @click="goBeat(idx)"
          >
            {{ item.stepNumber }}. {{ item.heading.split('·')[0].trim() }}
          </button>
        </div>

        <div class="p3-step-shortcuts">
          <button
            v-if="prologueCompleted && hero"
            type="button"
            class="link-btn"
            :disabled="paused"
            data-testid="exit-rewatch"
            @click="emit('return-to-office')"
          >
            结束重看，回办公室
          </button>
          <button
            type="button"
            class="link-btn"
            :disabled="paused"
            data-testid="skip-to-paper"
            @click="handleSkipToPaper"
          >
            <ChevronsRight />{{ hero ? '跳过序章直进纸单' : '选角后直进纸单' }}
          </button>
        </div>
      </div>

      <!-- Selection tray content -->
      <div v-if="beat.isSelection" class="p3-select-panel" data-testid="hero-selection-panel">
        <div class="p3-select-intro">
          <div class="caption"><IdCard />{{ classId }} 班 · 正常比例国漫定格 · 无倒计时</div>
          <h1>今天，你是谁？</h1>
          <p v-if="pendingSkipConfirm && !previewHero" class="p3-inline-callout">
            新班跳过序章仍须先选定主角：请先点击下方陈一航或唐悦预览，再由教师确认进入纸单。
          </p>
          <p v-else>
            先点击预览两位实习生，再由教师第二次确认选定。另一位会和你一起入职，坐在隔壁工位并给你发来首条私信。
          </p>
          <p v-if="hero && hasProgress" class="p3-keep-progress-note">
            <Sparkles />本班当前主角为 <strong>{{ PEOPLE[hero].name }}（{{ PEOPLE[hero].seat }} 桌）</strong>；重看或切换视角均不会清空已有工单进度。
          </p>
        </div>

        <div class="p3-role-cards">
          <button
            v-for="h in (['chen', 'tang'] as const)"
            :key="h"
            type="button"
            class="p3-role-card"
            :aria-pressed="previewHero === h"
            :disabled="paused"
            :data-testid="'preview-hero-' + h"
            @click="selectPreview(h)"
          >
            <CharacterAvatar :who="h" size="lg" />
            <div class="p3-role-meta">
              <div class="p3-role-title">
                <strong>{{ PEOPLE[h].name }}</strong>
                <span class="p3-seat-chip">{{ PEOPLE[h].seat }} 桌</span>
                <span v-if="hero === h" class="p3-current-chip">当前本班已选</span>
              </div>
              <small>{{ PEOPLE[h].trait }}</small>
              <span class="p3-role-neighbor">邻座：{{ PEOPLE[h === 'chen' ? 'tang' : 'chen'].name }}（{{ h === 'chen' ? 'B' : 'A' }} 桌）</span>
            </div>
            <span class="p3-check-dot"><Check v-if="previewHero === h" /></span>
          </button>
        </div>

        <div class="p3-preview-box" data-testid="hero-preview-summary">
          <template v-if="previewInfo">
            <div class="p3-preview-facts">
              <span><strong>视角预览：</strong>{{ previewInfo.name }}（固定 {{ previewInfo.seat }} 桌）</span>
              <span><strong>首条私信发件人：</strong>{{ previewInfo.firstMessageFrom }}</span>
              <span><strong>选后接续：</strong>{{ previewInfo.handoffAction }}</span>
              <span><strong>第一人称内心字幕：</strong>{{ previewInfo.innerLine }}</span>
            </div>
            <p v-if="isChangingExistingHero" class="p3-switch-warn">
              确认切换后，本班电脑署名将变为 {{ previewInfo.name }}（{{ previewInfo.seat }} 桌），邻座变为 {{ previewInfo.neighborName }}，既有纸单判断与交接记录保持原状。
            </p>
          </template>
          <p v-else class="p3-preview-empty">
            请先点击陈一航或唐悦预览其座位、邻座与首条私信署名；确认按钮将在预览后解锁。
          </p>

          <div class="p3-select-actions">
            <button
              type="button"
              class="secondary"
              :disabled="paused"
              @click="goBeat(0)"
            >
              <ChevronLeft />回看相遇
            </button>

            <template v-if="hero && previewHero === hero">
              <button
                type="button"
                class="primary large"
                :disabled="paused"
                data-testid="continue-current-hero"
                @click="continueWithCurrentHero"
              >
                沿用{{ PEOPLE[hero].name }}继续序章<ArrowRight />
              </button>
            </template>
            <template v-else>
              <button
                type="button"
                class="primary large"
                :disabled="paused || !previewHero"
                data-testid="confirm-hero-btn"
                @click="confirmSelection(false)"
              >
                <Check />
                {{
                  previewHero
                    ? isChangingExistingHero
                      ? `教师确认切换为${PEOPLE[previewHero].name}（${PEOPLE[previewHero].seat} 桌）`
                      : `教师确认选定：${PEOPLE[previewHero].name}（${PEOPLE[previewHero].seat} 桌）`
                    : '请先预览再确认'
                }}
              </button>
              <button
                type="button"
                class="secondary"
                :disabled="paused || !previewHero"
                data-testid="confirm-hero-jump-paper"
                @click="confirmSelection(true)"
              >
                <SkipForward />确认并直进纸单
              </button>
            </template>
          </div>
        </div>
      </div>

      <!-- Standard narrative beat tray -->
      <div v-else class="p3-dialogue-panel" data-testid="prologue-lines">
        <div class="p3-lines-stack" aria-live="polite">
          <div
            v-for="(line, idx) in lines"
            :key="beat.id + '-' + idx"
            class="p3-line-row"
            :class="[line.kind || 'speech', { 'is-narrator': line.who === 'narrator' }]"
          >
            <CharacterAvatar v-if="line.who !== 'narrator'" :who="line.who" size="sm" />
            <div class="p3-line-body">
              <div v-if="line.who !== 'narrator'" class="p3-line-speaker">
                <strong>{{ PEOPLE[line.who].name }}</strong>
                <span>{{ relationLabel(line.who, hero) }}</span>
              </div>
              <p>{{ line.text }}</p>
            </div>
          </div>
        </div>

        <div class="p3-story-footer">
          <button
            type="button"
            class="secondary"
            :disabled="paused || beatIndex === 0"
            data-testid="beat-prev"
            @click="goBeat(beatIndex - 1)"
          >
            <ChevronLeft />上一幕
          </button>

          <button
            type="button"
            class="primary large"
            :disabled="paused"
            data-testid="beat-next"
            @click="handleNext"
          >
            {{
              beatIndex === PROLOGUE_BEATS.length - 1
                ? '进入研发一组办公室（Q 版）'
                : beatIndex === 0
                  ? '进入转角选角'
                  : '下一幕'
            }}
            <ArrowRight />
          </button>
        </div>
      </div>
    </section>
  </section>
</template>
