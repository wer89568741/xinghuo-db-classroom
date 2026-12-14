<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  Clock3,
  FileText,
  IdCard,
  Pause,
  RotateCcw,
  SkipForward,
  Sparkles,
  VolumeX,
} from '@lucide/vue'
import encounterArt from '../../phase3/src/assets/encounter.jpg'
import glassDoorArt from '../../phase3/src/assets/glass-door.jpg'
import handoffArt from '../../phase3/src/assets/handoff.jpg'
import {
  PEOPLE,
  PROLOGUE_BEATS,
  getHeroPreviewMeta,
  relationLabel,
  type Actor,
  type Hero,
  type SceneArtId,
} from '../../phase3/src/data/e01'
import CharacterAvatar from './CharacterAvatar.vue'
import { ALL_CAST_PRELOAD_URLS, CAST_ASSETS } from './portraits'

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

interface StageActorSlot {
  who: Actor
  slot: 'left' | 'center' | 'right'
  desiredFacing: 'left' | 'right'
}

onMounted(() => {
  for (const src of [...Object.values(artMap), ...ALL_CAST_PRELOAD_URLS]) {
    const pre = new Image()
    pre.src = src
  }
})

const previewHero = ref<Hero | null>(props.hero)
const pendingSkipConfirm = ref(false)
const confirmingLock = ref(false)
const activeLineIndex = ref(0)

watch(
  () => [props.classId, props.hero] as const,
  ([, newHero]) => {
    previewHero.value = newHero
    pendingSkipConfirm.value = false
    confirmingLock.value = false
  },
)

const beat = computed(() => PROLOGUE_BEATS[Math.min(Math.max(props.beatIndex, 0), PROLOGUE_BEATS.length - 1)]!)
const lines = computed(() => beat.value.getLines(props.hero))

watch(
  () => [props.beatIndex, props.hero, props.classId] as const,
  () => {
    // 切换幕或主角时定位到本幕首句对白（若首条为旁白且后面有角色发言，可从第 0 条清晰起讲）
    activeLineIndex.value = 0
  },
)

const activeLine = computed(() => lines.value[Math.min(activeLineIndex.value, Math.max(0, lines.value.length - 1))]!)
const currentArt = computed(() => artMap[beat.value.sceneArt])
const previewInfo = computed(() => (previewHero.value ? getHeroPreviewMeta(previewHero.value) : null))
const isChangingExistingHero = computed(
  () => props.hero !== null && previewHero.value !== null && previewHero.value !== props.hero,
)

/**
 * 按幕次排布出场人物（每幕严格 2–3 人，绝不强行六人同场）。
 * 视线朝向遵循：左侧人物面向右，右侧人物面向左，形成真实对话视线。
 */
const stageCast = computed<StageActorSlot[]>(() => {
  switch (beat.value.id) {
    case 'commute':
    case 'select':
    case 'perspective':
    case 'glass-door':
      return [
        { who: 'chen', slot: 'left', desiredFacing: 'right' },
        { who: 'tang', slot: 'right', desiredFacing: 'left' },
      ]
    case 'reception':
      return [
        { who: 'chen', slot: 'left', desiredFacing: 'right' },
        { who: 'tang', slot: 'center', desiredFacing: 'right' },
        { who: 'xu', slot: 'right', desiredFacing: 'left' },
      ]
    case 'handoff':
      return [
        { who: 'lu', slot: 'left', desiredFacing: 'right' },
        { who: 'xu', slot: 'center', desiredFacing: 'left' },
        { who: 'su', slot: 'right', desiredFacing: 'left' },
      ]
    default:
      return []
  }
})

function shouldFlip(actor: StageActorSlot): boolean {
  return CAST_ASSETS[actor.who].naturalFacing !== actor.desiredFacing
}

function actorFocusState(who: Actor): 'speaking' | 'listening' | 'neutral' {
  if (beat.value.isSelection) {
    if (!previewHero.value) return 'neutral'
    return previewHero.value === who ? 'speaking' : 'listening'
  }
  const speaker = activeLine.value?.who
  if (!speaker || speaker === 'narrator') return 'neutral'
  return speaker === who ? 'speaking' : 'listening'
}

function selectPreview(h: Hero) {
  if (props.paused) return
  previewHero.value = h
}

function goBeat(index: number) {
  if (props.paused) return
  if (index < 0 || index >= PROLOGUE_BEATS.length) return
  if (PROLOGUE_BEATS[index]!.requiresHero && !props.hero) return
  pendingSkipConfirm.value = false
  emit('update:beatIndex', index)
}

function stepLine(delta: number) {
  if (props.paused) return
  const next = activeLineIndex.value + delta
  if (next >= 0 && next < lines.value.length) {
    activeLineIndex.value = next
  }
}

function selectLine(index: number) {
  if (props.paused) return
  if (index >= 0 && index < lines.value.length) {
    activeLineIndex.value = index
  }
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
    class="ag04-prologue"
    :class="{ 'is-reduced': reduced, 'is-selecting': beat.isSelection, 'is-paused': paused }"
    data-testid="prologue-stage"
    :data-beat="beat.id"
    :data-speaker="activeLine?.who ?? 'narrator'"
    aria-label="第 01 次课 · 双主角序章"
  >
    <!-- 顶部正常比例剧情舞台 -->
    <div class="ag04-canvas">
      <img
        :key="beat.sceneArt"
        class="ag04-bg-art"
        :src="currentArt"
        :data-scene-art="beat.sceneArt"
        draggable="false"
        :alt="`现代都市国漫背景：${beat.heading}（${beat.location}）`"
      />
      <div class="ag04-bg-scrim" aria-hidden="true"></div>

      <!-- 顶部 HUD -->
      <div class="ag04-hud">
        <div class="ag04-hud-left">
          <span class="ag04-badge is-time"><Clock3 :size="14" />{{ beat.timeBadge }}</span>
          <span class="ag04-badge">{{ beat.location }}</span>
          <span v-if="paused" class="ag04-badge is-paused"><Pause :size="14" />已暂停</span>
          <span v-if="muted" class="ag04-badge is-muted"><VolumeX :size="14" />静音 · 字幕可读</span>
          <span v-if="prologueCompleted" class="ag04-badge is-rewatch">
            <RotateCcw :size="14" />重看模式 · 不重置工单进度
          </span>
        </div>
        <div class="ag04-hud-right">
          <span v-for="cue in beat.silentCues" :key="cue" class="ag04-cue-pill">{{ cue }}</span>
        </div>
      </div>

      <!-- 正常比例六人定妆立绘层（按幕出场 2-3 人，含视线翻转与明暗焦点） -->
      <div class="ag04-cast-layer" :class="'is-count-' + stageCast.length">
        <figure
          v-for="actor in stageCast"
          :key="beat.id + '-' + actor.who"
          class="ag04-actor"
          :class="[
            'slot-' + actor.slot,
            'state-' + actorFocusState(actor.who),
            { 'is-flipped': shouldFlip(actor), 'is-selectable': beat.isSelection },
          ]"
          :style="{ '--actor-accent': PEOPLE[actor.who].accent }"
          :data-testid="'stage-portrait-' + actor.who"
          :data-focus="actorFocusState(actor.who)"
          @click="beat.isSelection && (actor.who === 'chen' || actor.who === 'tang') ? selectPreview(actor.who) : undefined"
        >
          <div class="ag04-actor-frame">
            <img
              :src="CAST_ASSETS[actor.who].portrait"
              :style="{ objectPosition: '50% ' + CAST_ASSETS[actor.who].eyeFocusY }"
              :alt="`${PEOPLE[actor.who].name} 正常比例立绘`"
              draggable="false"
            />
          </div>
          <figcaption class="ag04-actor-tag">
            <strong>{{ PEOPLE[actor.who].name }}</strong>
            <span>{{ relationLabel(actor.who, beat.isSelection ? previewHero : hero) }}</span>
          </figcaption>
        </figure>
      </div>

      <!-- 关键视觉提示卡片（静音可读） -->
      <div v-if="beat.id === 'commute'" class="ag04-float-card is-phone" aria-label="报到通知屏幕">
        <div class="ag04-float-eyebrow">手机通知 · 08:56</div>
        <strong>星火数科 · 实习报到</strong>
        <p>请于 09:00 前到前台登记</p>
      </div>

      <div v-if="beat.id === 'glass-door'" class="ag04-float-card is-door" aria-label="玻璃门标识">
        <span class="ag04-door-char">推</span>
        <small>玻璃门正向贴纸</small>
      </div>

      <div v-if="beat.physicalSlipArrives" class="ag04-float-card is-slip" data-testid="physical-slip-badge">
        <FileText :size="18" />
        <div>
          <strong>已收到实体纸单（对折）</strong>
          <small>许岚交出工单 01 实物，坐回电脑后再展开同单附件</small>
        </div>
      </div>

      <!-- Beat 1 选角画面左右直选按钮（与 AG02 testid 兼容） -->
      <div v-if="beat.isSelection" class="ag04-select-overlay" data-testid="hero-select-overlay">
        <button
          type="button"
          class="ag04-street-pick is-left"
          :aria-pressed="previewHero === 'chen'"
          :disabled="paused"
          data-testid="preview-street-chen"
          @click="selectPreview('chen')"
        >
          <span class="ag04-pick-pill">
            <Check v-if="previewHero === 'chen'" :size="15" />
            陈一航 · A 桌（左）
          </span>
        </button>

        <button
          type="button"
          class="ag04-street-pick is-right"
          :aria-pressed="previewHero === 'tang'"
          :disabled="paused"
          data-testid="preview-street-tang"
          @click="selectPreview('tang')"
        >
          <span class="ag04-pick-pill">
            <Check v-if="previewHero === 'tang'" :size="15" />
            唐悦 · B 桌（右）
          </span>
        </button>
      </div>
    </div>

    <!-- 底部教师可控托盘：进度条 + 选角确认 / 高可读性字幕对白 -->
    <section class="ag04-tray" :class="{ 'is-selection': beat.isSelection }">
      <div class="ag04-step-bar">
        <div class="ag04-step-dots" role="tablist" aria-label="序章进度">
          <button
            v-for="(item, idx) in PROLOGUE_BEATS"
            :key="item.id"
            type="button"
            class="ag04-step-pill"
            :class="{ active: idx === beatIndex, done: idx < beatIndex }"
            :disabled="paused || (item.requiresHero && !hero)"
            :aria-current="idx === beatIndex ? 'step' : undefined"
            :data-testid="'beat-tab-' + item.id"
            @click="goBeat(idx)"
          >
            {{ item.stepNumber }}. {{ item.heading.split('·')[0]!.trim() }}
          </button>
        </div>

        <div class="ag04-step-shortcuts">
          <button
            v-if="prologueCompleted && hero"
            type="button"
            class="ag04-link-btn"
            :disabled="paused"
            data-testid="exit-rewatch"
            @click="emit('return-to-office')"
          >
            结束重看，回办公室
          </button>
          <button
            type="button"
            class="ag04-link-btn"
            :disabled="paused"
            data-testid="skip-to-paper"
            @click="handleSkipToPaper"
          >
            <ChevronsRight :size="15" />{{ hero ? '跳过序章直进纸单' : '选角后直进纸单' }}
          </button>
        </div>
      </div>

      <!-- 选角确认面板 -->
      <div v-if="beat.isSelection" class="ag04-select-panel" data-testid="hero-selection-panel">
        <div class="ag04-select-intro">
          <div class="ag04-caption"><IdCard :size="14" />{{ classId }} 班 · 正常比例国漫定格 · 无倒计时</div>
          <h1>今天，你是谁？</h1>
          <p v-if="pendingSkipConfirm && !previewHero" class="ag04-inline-callout">
            新班跳过序章仍须先选定主角：请先点击陈一航或唐悦预览，再由教师确认进入纸单。
          </p>
          <p v-else>
            先点击预览两位实习生，再由教师第二次确认选定。另一位会与你一起入职，坐在隔壁工位并给你发来首条私信。
          </p>
          <p v-if="hero && hasProgress" class="ag04-keep-progress-note">
            <Sparkles :size="14" />本班当前主角为 <strong>{{ PEOPLE[hero].name }}（{{ PEOPLE[hero].seat }} 桌）</strong>；重看或切换视角均不会清空已有工单进度。
          </p>
        </div>

        <div class="ag04-role-cards">
          <button
            v-for="h in (['chen', 'tang'] as const)"
            :key="h"
            type="button"
            class="ag04-role-card"
            :aria-pressed="previewHero === h"
            :disabled="paused"
            :data-testid="'preview-hero-' + h"
            @click="selectPreview(h)"
          >
            <CharacterAvatar :who="h" size="lg" />
            <div class="ag04-role-meta">
              <div class="ag04-role-title">
                <strong>{{ PEOPLE[h].name }}</strong>
                <span class="ag04-seat-chip">{{ PEOPLE[h].seat }} 桌</span>
                <span v-if="hero === h" class="ag04-current-chip">当前本班已选</span>
              </div>
              <small>{{ PEOPLE[h].trait }}</small>
              <span class="ag04-role-neighbor">
                邻座：{{ PEOPLE[h === 'chen' ? 'tang' : 'chen'].name }}（{{ h === 'chen' ? 'B' : 'A' }} 桌）
              </span>
            </div>
            <span class="ag04-check-dot"><Check v-if="previewHero === h" :size="14" /></span>
          </button>
        </div>

        <div class="ag04-preview-box" data-testid="hero-preview-summary">
          <template v-if="previewInfo">
            <div class="ag04-preview-facts">
              <span><strong>视角预览：</strong>{{ previewInfo.name }}（固定 {{ previewInfo.seat }} 桌）</span>
              <span><strong>首条私信发件人：</strong>{{ previewInfo.firstMessageFrom }}</span>
              <span><strong>选后接续：</strong>{{ previewInfo.handoffAction }}</span>
              <span><strong>第一人称内心字幕：</strong>{{ previewInfo.innerLine }}</span>
            </div>
            <p v-if="isChangingExistingHero" class="ag04-switch-warn">
              确认切换后，本班电脑署名将变为 {{ previewInfo.name }}（{{ previewInfo.seat }} 桌），邻座变为 {{ previewInfo.neighborName }}，既有纸单判断与交接记录保持原状。
            </p>
          </template>
          <p v-else class="ag04-preview-empty">
            请先点击陈一航或唐悦预览其座位、邻座与首条私信署名；确认按钮将在预览后解锁。
          </p>

          <div class="ag04-select-actions">
            <button type="button" class="ag04-btn secondary" :disabled="paused" @click="goBeat(0)">
              <ChevronLeft :size="16" />回看相遇
            </button>

            <template v-if="hero && previewHero === hero">
              <button
                type="button"
                class="ag04-btn primary large"
                :disabled="paused"
                data-testid="continue-current-hero"
                @click="continueWithCurrentHero"
              >
                沿用{{ PEOPLE[hero].name }}继续序章<ArrowRight :size="16" />
              </button>
            </template>
            <template v-else>
              <button
                type="button"
                class="ag04-btn primary large"
                :disabled="paused || !previewHero"
                data-testid="confirm-hero-btn"
                @click="confirmSelection(false)"
              >
                <Check :size="16" />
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
                class="ag04-btn secondary"
                :disabled="paused || !previewHero"
                data-testid="confirm-hero-jump-paper"
                @click="confirmSelection(true)"
              >
                <SkipForward :size="16" />确认并直进纸单
              </button>
            </template>
          </div>
        </div>
      </div>

      <!-- 高可读性剧情字幕与逐句焦点区 -->
      <div v-else class="ag04-dialogue-panel" data-testid="prologue-lines">
        <!-- 当前焦点台词主字幕框 -->
        <div
          class="ag04-subtitle-box"
          :class="[activeLine?.kind || 'speech', { 'is-narrator': activeLine?.who === 'narrator' }]"
          :style="activeLine && activeLine.who !== 'narrator' ? { '--speaker-accent': PEOPLE[activeLine.who].accent } : undefined"
          aria-live="polite"
          data-testid="active-subtitle"
        >
          <CharacterAvatar v-if="activeLine && activeLine.who !== 'narrator'" :who="activeLine.who" size="md" />
          <div class="ag04-subtitle-body">
            <div class="ag04-subtitle-meta">
              <template v-if="activeLine && activeLine.who !== 'narrator'">
                <strong>{{ PEOPLE[activeLine.who].name }}</strong>
                <span class="ag04-role-badge">{{ relationLabel(activeLine.who, hero) }}</span>
              </template>
              <template v-else>
                <strong class="is-narrator-label">旁白 · 场景字幕</strong>
              </template>
              <span class="ag04-line-counter">{{ activeLineIndex + 1 }} / {{ lines.length }}</span>
            </div>
            <p class="ag04-subtitle-text">{{ activeLine?.text }}</p>
          </div>
        </div>

        <!-- 本幕台词速览条（支持教师一键跳到任意一句切换立绘明暗焦点） -->
        <div class="ag04-line-strip" role="list" aria-label="本幕对白列表">
          <button
            v-for="(line, idx) in lines"
            :key="beat.id + '-line-' + idx"
            type="button"
            class="ag04-line-chip"
            :class="{ active: idx === activeLineIndex }"
            :disabled="paused"
            :data-testid="'line-chip-' + idx"
            @click="selectLine(idx)"
          >
            <span class="ag04-chip-who">{{ line.who === 'narrator' ? '旁白' : PEOPLE[line.who].name }}</span>
            <span class="ag04-chip-preview">{{ line.text }}</span>
          </button>
        </div>

        <div class="ag04-story-footer">
          <div class="ag04-line-nav">
            <button
              type="button"
              class="ag04-btn secondary"
              :disabled="paused || beatIndex === 0"
              data-testid="beat-prev"
              @click="goBeat(beatIndex - 1)"
            >
              <ChevronLeft :size="16" />上一幕
            </button>
            <button
              type="button"
              class="ag04-btn ghost"
              :disabled="paused || activeLineIndex === 0"
              data-testid="line-prev"
              @click="stepLine(-1)"
            >
              上一句
            </button>
            <button
              type="button"
              class="ag04-btn ghost"
              :disabled="paused || activeLineIndex >= lines.length - 1"
              data-testid="line-next"
              @click="stepLine(1)"
            >
              下一句<ChevronRight :size="15" />
            </button>
          </div>

          <button
            type="button"
            class="ag04-btn primary large"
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
            <ArrowRight :size="16" />
          </button>
        </div>
      </div>
    </section>
  </section>
</template>

<style scoped>
.ag04-prologue {
  --ink: #0f172a;
  --paper: #fffcf4;
  --surface: #0f1726;
  --accent: #1d4ed8;
  --coral: #c2543a;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  background: #0d1522;
  color: #f8fafc;
  font-family: "Microsoft YaHei UI", "Microsoft YaHei", system-ui, sans-serif;
  overflow: hidden;
  user-select: none;
}

.ag04-canvas {
  position: relative;
  flex: 1 1 56%;
  min-height: 280px;
  overflow: hidden;
  background: #131f33;
}

.ag04-bg-art {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  filter: brightness(0.46) saturate(0.88) blur(10px);
  transform: scale(1.06);
  pointer-events: none;
}

.ag04-bg-scrim {
  position: absolute;
  inset: 0;
  background:
    linear-gradient(180deg, rgba(9, 15, 28, 0.56) 0%, rgba(9, 15, 28, 0.14) 36%, rgba(9, 15, 28, 0.72) 100%);
  pointer-events: none;
}

.ag04-hud {
  position: absolute;
  top: 12px;
  left: 16px;
  right: 16px;
  z-index: 20;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  pointer-events: none;
}

.ag04-hud-left,
.ag04-hud-right {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.ag04-badge,
.ag04-cue-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 11px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  background: rgba(12, 20, 36, 0.78);
  color: #f8fafc;
  border: 1px solid rgba(255, 255, 255, 0.18);
  backdrop-filter: blur(6px);
}

.ag04-badge.is-time {
  background: #17344d;
  color: #ffe29a;
  border-color: rgba(255, 226, 154, 0.4);
}

.ag04-badge.is-muted {
  background: rgba(91, 33, 182, 0.85);
}

.ag04-badge.is-paused {
  background: rgba(180, 83, 9, 0.92);
}

.ag04-badge.is-rewatch {
  background: rgba(15, 118, 110, 0.86);
}

.ag04-cue-pill {
  background: rgba(255, 252, 244, 0.92);
  color: #16253a;
  border-color: rgba(22, 37, 58, 0.14);
}

/* 六人定妆立绘舞台层 */
.ag04-cast-layer {
  position: absolute;
  inset: 46px 24px 0;
  z-index: 8;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  gap: clamp(16px, 3vw, 56px);
  pointer-events: none;
}

.ag04-actor {
  --actor-accent: #2c5a8f;
  position: relative;
  margin: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  height: min(94%, 440px);
  aspect-ratio: 3 / 4;
  transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1), filter 240ms ease, opacity 240ms ease;
}

.ag04-cast-layer.is-count-3 .ag04-actor {
  height: min(90%, 400px);
}

.ag04-actor.is-selectable {
  pointer-events: auto;
  cursor: pointer;
}

.ag04-actor-frame {
  position: relative;
  width: 100%;
  height: 100%;
  border-radius: 16px 16px 0 0;
  overflow: hidden;
  background: rgba(15, 23, 42, 0.35);
  border: 2px solid rgba(255, 255, 255, 0.22);
  border-bottom: 0;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.42);
}

.ag04-actor-frame img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 240ms ease;
}

.ag04-actor.is-flipped .ag04-actor-frame img {
  transform: scaleX(-1);
}

.ag04-actor.state-speaking {
  z-index: 6;
  opacity: 1;
  transform: translateY(-6px) scale(1.03);
  filter: brightness(1.04) contrast(1.03);
}

.ag04-actor.state-speaking .ag04-actor-frame {
  border-color: color-mix(in srgb, var(--actor-accent) 70%, #fff6d6);
  box-shadow:
    0 0 0 3px color-mix(in srgb, var(--actor-accent) 45%, transparent),
    0 18px 40px rgba(0, 0, 0, 0.55);
}

.ag04-actor.state-listening {
  z-index: 3;
  opacity: 0.88;
  transform: translateY(8px) scale(0.95);
  filter: brightness(0.56) saturate(0.72);
}

.ag04-actor.state-neutral {
  z-index: 4;
  opacity: 0.98;
  transform: translateY(0) scale(1);
  filter: brightness(0.92);
}

.ag04-actor-tag {
  position: absolute;
  bottom: 10px;
  left: 50%;
  transform: translateX(-50%);
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 12px;
  border-radius: 999px;
  white-space: nowrap;
  background: rgba(12, 20, 34, 0.86);
  border: 1px solid rgba(255, 255, 255, 0.24);
  font-size: 12px;
  color: #fff;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35);
}

.ag04-actor.state-speaking .ag04-actor-tag {
  background: var(--actor-accent);
  border-color: #fff8de;
}

.ag04-actor-tag span {
  opacity: 0.86;
  font-size: 11px;
}

/* 浮动视觉提示卡 */
.ag04-float-card {
  position: absolute;
  z-index: 16;
  border-radius: 12px;
  background: rgba(255, 252, 244, 0.95);
  color: #16253a;
  border: 1px solid rgba(22, 37, 58, 0.16);
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.32);
  pointer-events: none;
}

.ag04-float-card.is-phone {
  top: 58px;
  left: 20px;
  padding: 10px 14px;
  max-width: 240px;
}

.ag04-float-eyebrow {
  font-size: 11px;
  font-weight: 700;
  color: #1d4ed8;
  margin-bottom: 2px;
}

.ag04-float-card.is-phone strong {
  display: block;
  font-size: 14px;
}

.ag04-float-card.is-phone p {
  margin: 2px 0 0;
  font-size: 12px;
  color: #475569;
}

.ag04-float-card.is-door {
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  padding: 12px 18px;
  text-align: center;
  border: 2px solid #1e3a5f;
}

.ag04-door-char {
  display: block;
  font-size: 36px;
  font-weight: 900;
  line-height: 1;
  color: #1e3a5f;
}

.ag04-float-card.is-door small {
  display: block;
  margin-top: 4px;
  font-size: 11px;
  color: #475569;
}

.ag04-float-card.is-slip {
  top: 58px;
  right: 20px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  max-width: 310px;
  background: #fffbeb;
  border-color: #d97706;
  color: #78350f;
}

.ag04-float-card.is-slip strong {
  display: block;
  font-size: 13px;
}

.ag04-float-card.is-slip small {
  display: block;
  font-size: 11px;
  color: #92400e;
}

/* 选角舞台热区 */
.ag04-select-overlay {
  position: absolute;
  inset: 52px 16px 12px;
  z-index: 15;
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  pointer-events: none;
}

.ag04-street-pick {
  pointer-events: auto;
  border: 0;
  background: transparent;
  padding: 6px;
  cursor: pointer;
}

.ag04-street-pick:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

.ag04-pick-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 14px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 700;
  background: rgba(15, 23, 42, 0.86);
  color: #fff;
  border: 2px solid rgba(255, 255, 255, 0.35);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.35);
}

.ag04-street-pick[aria-pressed='true'] .ag04-pick-pill {
  background: #1d4ed8;
  border-color: #fde68a;
}

.ag04-street-pick.is-right[aria-pressed='true'] .ag04-pick-pill {
  background: #c2543a;
}

/* 底部控制与字幕托盘 */
.ag04-tray {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 20px 14px;
  background: #101929;
  border-top: 1px solid rgba(255, 255, 255, 0.12);
}

.ag04-step-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.ag04-step-dots {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.ag04-step-pill {
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(255, 255, 255, 0.06);
  color: #cbd5e1;
  border-radius: 999px;
  padding: 4px 11px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.ag04-step-pill.active {
  background: #f8fafc;
  color: #0f172a;
  border-color: #f8fafc;
}

.ag04-step-pill.done {
  border-color: rgba(125, 211, 252, 0.45);
  color: #bae6fd;
}

.ag04-step-pill:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}

.ag04-step-shortcuts {
  display: flex;
  align-items: center;
  gap: 8px;
}

.ag04-link-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: 1px solid rgba(255, 255, 255, 0.22);
  background: rgba(255, 255, 255, 0.08);
  color: #e2e8f0;
  border-radius: 8px;
  padding: 5px 10px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.ag04-link-btn:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.16);
}

.ag04-link-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

/* 主字幕框（面向后排高对比可读性） */
.ag04-dialogue-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.ag04-subtitle-box {
  --speaker-accent: #38bdf8;
  display: flex;
  align-items: flex-start;
  gap: 14px;
  padding: 14px 18px;
  border-radius: 14px;
  background: #172338;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-left: 5px solid var(--speaker-accent);
  min-height: 92px;
}

.ag04-subtitle-box.is-narrator {
  --speaker-accent: #94a3b8;
  background: #141f31;
}

.ag04-subtitle-box.thought {
  background: #1a243b;
  border-style: dashed;
  border-left-style: solid;
}

.ag04-subtitle-body {
  flex: 1 1 auto;
  min-width: 0;
}

.ag04-subtitle-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.ag04-subtitle-meta strong {
  font-size: 15px;
  color: #ffffff;
}

.ag04-subtitle-meta strong.is-narrator-label {
  color: #cbd5e1;
  font-size: 13px;
}

.ag04-role-badge {
  font-size: 12px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.12);
  color: #fde68a;
}

.ag04-line-counter {
  margin-left: auto;
  font-size: 12px;
  color: #94a3b8;
  font-variant-numeric: tabular-nums;
}

.ag04-subtitle-text {
  margin: 0;
  font-size: clamp(16px, 1.32vw, 21px);
  line-height: 1.55;
  color: #fffcf4;
  font-weight: 500;
}

.ag04-line-strip {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: 6px;
}

.ag04-line-chip {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(255, 255, 255, 0.04);
  color: #cbd5e1;
  font-size: 12px;
  text-align: left;
  cursor: pointer;
  min-width: 0;
}

.ag04-line-chip.active {
  background: rgba(56, 189, 248, 0.18);
  border-color: #7dd3fc;
  color: #ffffff;
}

.ag04-chip-who {
  flex-shrink: 0;
  font-weight: 700;
  color: #fde68a;
}

.ag04-chip-preview {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ag04-story-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.ag04-line-nav {
  display: flex;
  align-items: center;
  gap: 8px;
}

/* 选角确认区 */
.ag04-select-panel {
  display: grid;
  grid-template-columns: minmax(220px, 0.9fr) minmax(300px, 1.15fr) minmax(320px, 1.2fr);
  gap: 12px;
  align-items: stretch;
}

.ag04-select-intro {
  background: #162235;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 12px;
  padding: 12px 14px;
}

.ag04-caption {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 700;
  color: #93c5fd;
}

.ag04-select-intro h1 {
  margin: 4px 0 6px;
  font-size: 20px;
  color: #fffcf4;
}

.ag04-select-intro p {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: #cbd5e1;
}

.ag04-inline-callout {
  padding: 8px 10px;
  border-radius: 8px;
  background: rgba(217, 119, 6, 0.24);
  border: 1px solid rgba(251, 191, 36, 0.55);
  color: #fef3c7 !important;
}

.ag04-keep-progress-note {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 8px !important;
  color: #a7f3d0 !important;
  font-size: 12px !important;
}

.ag04-role-cards {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ag04-role-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border-radius: 12px;
  border: 2px solid rgba(255, 255, 255, 0.14);
  background: #162235;
  color: #f8fafc;
  text-align: left;
  cursor: pointer;
}

.ag04-role-card[aria-pressed='true'] {
  background: #1c3150;
  border-color: #fde68a;
}

.ag04-role-card:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.ag04-role-meta {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.ag04-role-title {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.ag04-seat-chip,
.ag04-current-chip {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.14);
  color: #e2e8f0;
}

.ag04-current-chip {
  background: rgba(16, 185, 129, 0.28);
  color: #a7f3d0;
}

.ag04-role-meta small {
  font-size: 12px;
  color: #cbd5e1;
}

.ag04-role-neighbor {
  font-size: 12px;
  color: #93c5fd;
}

.ag04-check-dot {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: 2px solid rgba(255, 255, 255, 0.35);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.ag04-role-card[aria-pressed='true'] .ag04-check-dot {
  background: #fde68a;
  border-color: #fde68a;
  color: #0f172a;
}

.ag04-preview-box {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 12px;
  background: #162235;
  border: 1px solid rgba(255, 255, 255, 0.12);
}

.ag04-preview-facts {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 13px;
  line-height: 1.45;
  color: #e2e8f0;
}

.ag04-preview-facts strong {
  color: #fde68a;
}

.ag04-preview-empty {
  margin: 0;
  font-size: 13px;
  color: #94a3b8;
  line-height: 1.5;
}

.ag04-switch-warn {
  margin: 0;
  font-size: 12px;
  color: #fed7aa;
  background: rgba(194, 84, 58, 0.22);
  padding: 6px 8px;
  border-radius: 8px;
}

.ag04-select-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  flex-wrap: wrap;
}

/* 按钮体系 */
.ag04-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px 14px;
  border-radius: 10px;
  border: 1px solid transparent;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  font-family: inherit;
}

.ag04-btn.primary {
  background: #2563eb;
  color: #fff;
}

.ag04-btn.primary:hover:not(:disabled) {
  background: #1d4ed8;
}

.ag04-btn.secondary {
  background: rgba(255, 255, 255, 0.1);
  color: #f8fafc;
  border-color: rgba(255, 255, 255, 0.2);
}

.ag04-btn.secondary:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.18);
}

.ag04-btn.ghost {
  background: transparent;
  color: #cbd5e1;
  border-color: rgba(255, 255, 255, 0.14);
}

.ag04-btn.ghost:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.08);
  color: #fff;
}

.ag04-btn.large {
  padding: 9px 18px;
  font-size: 14px;
}

.ag04-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.ag04-btn:focus-visible,
.ag04-step-pill:focus-visible,
.ag04-link-btn:focus-visible,
.ag04-role-card:focus-visible,
.ag04-street-pick:focus-visible,
.ag04-line-chip:focus-visible {
  outline: 3px solid #fbbf24;
  outline-offset: 2px;
}

.ag04-prologue.is-reduced *,
.ag04-prologue.is-reduced *::before,
.ag04-prologue.is-reduced *::after {
  transition: none !important;
  animation: none !important;
}

@media (max-width: 1180px) {
  .ag04-select-panel {
    grid-template-columns: 1fr 1fr;
  }
  .ag04-preview-box {
    grid-column: 1 / -1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .ag04-prologue *,
  .ag04-prologue *::before,
  .ag04-prologue *::after {
    transition: none !important;
    animation: none !important;
  }
}
</style>
