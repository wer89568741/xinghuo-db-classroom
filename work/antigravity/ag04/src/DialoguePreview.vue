<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowRight, ChevronLeft, MessageSquare, RotateCcw } from '@lucide/vue'
import handoffArt from '../../phase3/src/assets/handoff.jpg'
import {
  JUDGMENT_OPTIONS,
  LU_TUTORIAL_LINES,
  PEOPLE,
  relationLabel,
  type Actor,
  type Hero,
  type JudgmentId,
} from '../../phase3/src/data/e01'
import CharacterAvatar from './CharacterAvatar.vue'
import { CAST_ASSETS } from './portraits'

const props = defineProps<{
  hero: Hero
  paused: boolean
  muted: boolean
  reduced: boolean
}>()

const emit = defineEmits<{
  (e: 'back-to-prologue'): void
  (e: 'go-tang-cut'): void
}>()

const tutorialIdx = ref(0)
const selectedJudgment = ref<JudgmentId>('verify')

const activeTutorialLine = computed(() => LU_TUTORIAL_LINES[tutorialIdx.value]!)
const judgmentMeta = computed(
  () => JUDGMENT_OPTIONS.find((item) => item.id === selectedJudgment.value) ?? JUDGMENT_OPTIONS[2]!,
)
const followup = computed(() => judgmentMeta.value.getFollowup(props.hero))

// 陆工带教对话严格只出场 3 人：陆工（左）、陈一航（中）、唐悦（右）
const tutorialCast: { who: Actor; slot: 'left' | 'center' | 'right'; desiredFacing: 'left' | 'right' }[] = [
  { who: 'lu', slot: 'left', desiredFacing: 'right' },
  { who: 'chen', slot: 'center', desiredFacing: 'right' },
  { who: 'tang', slot: 'right', desiredFacing: 'left' },
]

function shouldFlip(who: Actor, desired: 'left' | 'right') {
  return CAST_ASSETS[who].naturalFacing !== desired
}
</script>

<template>
  <section
    class="ag04-dlg-stage"
    :class="{ 'is-reduced': reduced }"
    data-testid="dialogue-preview"
    aria-label="E01 陆工带教与判断追问人物对话"
  >
    <div class="ag04-dlg-canvas">
      <img :src="handoffArt" alt="" class="ag04-dlg-bg" draggable="false" />
      <div class="ag04-dlg-scrim"></div>

      <div class="ag04-dlg-hud">
        <span class="ag04-pill">当前视角：{{ PEOPLE[hero].name }}（{{ PEOPLE[hero].seat }} 桌）</span>
        <span class="ag04-pill is-fact">选角不改变补发归属：提出「五减三，补两箱」的始终是陈一航</span>
        <span v-if="muted" class="ag04-pill is-muted">静音 · 字幕可读</span>
      </div>

      <div class="ag04-dlg-cast">
        <figure
          v-for="actor in tutorialCast"
          :key="actor.who"
          class="ag04-dlg-actor"
          :class="[
            activeTutorialLine.who === actor.who ? 'is-speaking' : 'is-listening',
            { 'is-flipped': shouldFlip(actor.who, actor.desiredFacing) },
          ]"
          :style="{ '--actor-accent': PEOPLE[actor.who].accent }"
        >
          <div class="ag04-dlg-frame">
            <img
              :src="CAST_ASSETS[actor.who].portrait"
              :style="{ objectPosition: '50% ' + CAST_ASSETS[actor.who].eyeFocusY }"
              :alt="PEOPLE[actor.who].name"
              draggable="false"
            />
          </div>
          <figcaption>
            <strong>{{ PEOPLE[actor.who].name }}</strong>
            <span>{{ relationLabel(actor.who, hero) }}</span>
          </figcaption>
        </figure>
      </div>
    </div>

    <div class="ag04-dlg-panel">
      <!-- 陆工带教 4 句对白 -->
      <div class="ag04-sub-card" data-testid="tutorial-active-line">
        <CharacterAvatar :who="activeTutorialLine.who" size="md" />
        <div class="ag04-sub-body">
          <div class="ag04-sub-meta">
            <strong>{{ PEOPLE[activeTutorialLine.who].name }}</strong>
            <span>{{ relationLabel(activeTutorialLine.who, hero) }}</span>
            <small>{{ tutorialIdx + 1 }} / {{ LU_TUTORIAL_LINES.length }}</small>
          </div>
          <p>{{ activeTutorialLine.text }}</p>
        </div>
        <div class="ag04-sub-btns">
          <button
            type="button"
            class="ag04-mini-btn"
            :disabled="paused || tutorialIdx === 0"
            @click="tutorialIdx--"
          >
            上一句
          </button>
          <button
            type="button"
            class="ag04-mini-btn is-primary"
            :disabled="paused || tutorialIdx >= LU_TUTORIAL_LINES.length - 1"
            @click="tutorialIdx++"
          >
            下一句
          </button>
        </div>
      </div>

      <!-- 三种判断追问（含老周单独出镜，不强行六人同场，不提前揭开 E02） -->
      <div class="ag04-followup-bar" data-testid="judgment-followup">
        <div class="ag04-followup-tabs">
          <span class="ag04-followup-label"><MessageSquare :size="14" />三种判断追问（含老周到访）：</span>
          <button
            v-for="opt in JUDGMENT_OPTIONS"
            :key="opt.id"
            type="button"
            class="ag04-tab-btn"
            :aria-pressed="selectedJudgment === opt.id"
            :disabled="paused"
            :data-testid="'followup-' + opt.id"
            @click="selectedJudgment = opt.id"
          >
            {{ opt.shortLabel }}
          </button>
        </div>

        <div class="ag04-followup-card">
          <img
            :src="CAST_ASSETS[followup.who].portrait"
            :alt="PEOPLE[followup.who].name"
            class="ag04-followup-portrait"
            draggable="false"
          />
          <div class="ag04-followup-body">
            <div class="ag04-sub-meta">
              <strong>{{ PEOPLE[followup.who].name }}</strong>
              <span>{{ relationLabel(followup.who, hero) }}</span>
            </div>
            <p class="ag04-followup-text">{{ followup.text }}</p>
            <small>{{ followup.tip }}</small>
          </div>
        </div>
      </div>

      <div class="ag04-dlg-footer">
        <button type="button" class="ag04-mini-btn" :disabled="paused" @click="emit('back-to-prologue')">
          <ChevronLeft :size="15" />返回重看序章（不重置进度）
        </button>
        <button type="button" class="ag04-mini-btn is-primary" :disabled="paused" @click="emit('go-tang-cut')">
          前往唐悦 B 桌转场<ArrowRight :size="15" />
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.ag04-dlg-stage {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  background: #0d1522;
  color: #f8fafc;
  font-family: "Microsoft YaHei UI", "Microsoft YaHei", system-ui, sans-serif;
  overflow: hidden;
}

.ag04-dlg-canvas {
  position: relative;
  flex: 1 1 52%;
  min-height: 240px;
  overflow: hidden;
}

.ag04-dlg-bg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  filter: brightness(0.44) saturate(0.86) blur(10px);
  transform: scale(1.06);
}

.ag04-dlg-scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(10, 16, 28, 0.55) 0%, rgba(10, 16, 28, 0.16) 40%, rgba(10, 16, 28, 0.78) 100%);
}

.ag04-dlg-hud {
  position: absolute;
  top: 12px;
  left: 16px;
  right: 16px;
  z-index: 10;
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.ag04-pill {
  padding: 5px 11px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  background: rgba(15, 23, 42, 0.82);
  border: 1px solid rgba(255, 255, 255, 0.2);
}

.ag04-pill.is-fact {
  background: rgba(194, 84, 58, 0.85);
}

.ag04-pill.is-muted {
  background: rgba(91, 33, 182, 0.85);
}

.ag04-dlg-cast {
  position: absolute;
  inset: 46px 24px 0;
  z-index: 6;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  gap: clamp(14px, 3vw, 48px);
}

.ag04-dlg-actor {
  margin: 0;
  position: relative;
  height: min(92%, 380px);
  aspect-ratio: 3 / 4;
  transition: transform 220ms ease, filter 220ms ease;
}

.ag04-dlg-frame {
  width: 100%;
  height: 100%;
  border-radius: 14px 14px 0 0;
  overflow: hidden;
  border: 2px solid rgba(255, 255, 255, 0.2);
  border-bottom: 0;
}

.ag04-dlg-frame img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.ag04-dlg-actor.is-flipped .ag04-dlg-frame img {
  transform: scaleX(-1);
}

.ag04-dlg-actor.is-speaking {
  transform: translateY(-6px) scale(1.04);
  filter: brightness(1.05);
  z-index: 4;
}

.ag04-dlg-actor.is-speaking .ag04-dlg-frame {
  border-color: #fde68a;
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--actor-accent) 45%, transparent);
}

.ag04-dlg-actor.is-listening {
  transform: translateY(8px) scale(0.95);
  filter: brightness(0.55) saturate(0.7);
}

.ag04-dlg-actor figcaption {
  position: absolute;
  bottom: 10px;
  left: 50%;
  transform: translateX(-50%);
  white-space: nowrap;
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 12px;
  background: rgba(12, 20, 34, 0.88);
  display: inline-flex;
  gap: 6px;
}

.ag04-dlg-actor.is-speaking figcaption {
  background: var(--actor-accent);
}

.ag04-dlg-panel {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 20px 14px;
  background: #101929;
  border-top: 1px solid rgba(255, 255, 255, 0.12);
}

.ag04-sub-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  border-radius: 12px;
  background: #172338;
  border: 1px solid rgba(255, 255, 255, 0.14);
}

.ag04-sub-body {
  flex: 1;
  min-width: 0;
}

.ag04-sub-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
  font-size: 13px;
}

.ag04-sub-meta span {
  font-size: 12px;
  color: #fde68a;
}

.ag04-sub-meta small {
  margin-left: auto;
  color: #94a3b8;
}

.ag04-sub-body p {
  margin: 0;
  font-size: clamp(15px, 1.25vw, 19px);
  color: #fffcf4;
}

.ag04-sub-btns {
  display: flex;
  gap: 6px;
  flex-shrink: 0;
}

.ag04-followup-bar {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 14px;
  border-radius: 12px;
  background: #141f31;
  border: 1px solid rgba(255, 255, 255, 0.1);
}

.ag04-followup-tabs {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.ag04-followup-label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: #93c5fd;
  font-weight: 700;
}

.ag04-tab-btn {
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(255, 255, 255, 0.06);
  color: #e2e8f0;
  border-radius: 999px;
  padding: 4px 11px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.ag04-tab-btn[aria-pressed='true'] {
  background: #fde68a;
  color: #0f172a;
  border-color: #fde68a;
}

.ag04-followup-card {
  display: flex;
  align-items: center;
  gap: 12px;
}

.ag04-followup-portrait {
  width: 68px;
  height: 90px;
  object-fit: cover;
  object-position: 50% 18%;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  flex-shrink: 0;
}

.ag04-followup-body {
  flex: 1;
  min-width: 0;
}

.ag04-followup-text {
  margin: 0 0 4px;
  font-size: 14px;
  line-height: 1.5;
  color: #fffcf4;
}

.ag04-followup-body small {
  font-size: 12px;
  color: #94a3b8;
}

.ag04-dlg-footer {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.ag04-mini-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 7px 12px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  background: rgba(255, 255, 255, 0.08);
  color: #f8fafc;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.ag04-mini-btn.is-primary {
  background: #2563eb;
  border-color: #2563eb;
}

.ag04-mini-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.ag04-dlg-stage.is-reduced * {
  transition: none !important;
  animation: none !important;
}
</style>
