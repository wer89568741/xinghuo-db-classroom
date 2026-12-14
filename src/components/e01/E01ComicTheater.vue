<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Film, Pause, Play, RotateCcw, Volume2, VolumeX, X } from '@lucide/vue'

const props = defineProps<{
  paused: boolean
  muted: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'toggle-mute'): void
}>()

const CHAPTERS = [
  { id: 'run', label: '狂奔赶路', time: 1.85 },
  { id: 'bump', label: '转角撞肩', time: 5.25 },
  { id: 'freeze', label: '今天，你是谁？', time: 10.85 },
  { id: 'guide', label: '礼貌指路', time: 15.05 },
  { id: 'door', label: '拉「推」字门', time: 19.55 },
  { id: 'xulan', label: '许岚迎新', time: 25.55 },
  { id: 'coffee', label: '咖啡机走廊', time: 30.05 },
] as const

const videoEl = ref<HTMLVideoElement>()
const closeBtn = ref<HTMLButtonElement>()
const playing = ref(false)
const ended = ref(false)
const failed = ref(false)
const currentTime = ref(0)
const duration = ref(37.85)
const activeChapter = ref<string>('run')

function syncChapter(t: number) {
  let matched: string = CHAPTERS[0].id
  for (const ch of CHAPTERS) {
    if (t >= ch.time - 0.15) matched = ch.id
  }
  activeChapter.value = matched
}

function tryPlay() {
  const v = videoEl.value
  if (!v || props.paused || failed.value) return
  v.muted = props.muted
  void v.play().catch(() => {
    playing.value = false
  })
}

function togglePlay() {
  const v = videoEl.value
  if (!v || props.paused || failed.value) return
  if (v.ended) {
    v.currentTime = 0
    ended.value = false
  }
  if (v.paused) tryPlay()
  else v.pause()
}

function seekTo(sec: number) {
  const v = videoEl.value
  if (!v || props.paused || failed.value) return
  v.currentTime = sec
  currentTime.value = sec
  ended.value = false
  syncChapter(sec)
  tryPlay()
}

function replay() {
  seekTo(0)
}

function onTimeUpdate() {
  const v = videoEl.value
  if (!v) return
  currentTime.value = v.currentTime
  if (Number.isFinite(v.duration) && v.duration > 0) duration.value = v.duration
  syncChapter(v.currentTime)
}

function onError() {
  failed.value = true
  playing.value = false
}

watch(() => props.paused, isPaused => {
  const v = videoEl.value
  if (!v) return
  if (isPaused) v.pause()
})

watch(() => props.muted, isMuted => {
  const v = videoEl.value
  if (v) v.muted = isMuted
})

onMounted(() => {
  closeBtn.value?.focus({ preventScroll: true })
  tryPlay()
})

onBeforeUnmount(() => {
  const v = videoEl.value
  if (v) {
    v.pause()
    v.removeAttribute('src')
    v.load()
  }
})
</script>

<template>
  <div
    class="e01-theater"
    role="dialog"
    aria-modal="true"
    aria-label="E01 第一幕漫剧短片"
    data-testid="e01-comic-theater"
    :data-failed="failed ? 'true' : 'false'"
  >
    <header class="e01-theater-head">
      <div class="e01-theater-title">
        <Film />
        <strong>E01 《差一分钟》· 第一幕漫剧短片</strong>
        <span>预览配音版 · 38 秒</span>
      </div>
      <div class="e01-theater-actions">
        <button
          v-if="!failed"
          type="button"
          class="e01-theater-btn"
          data-testid="e01-theater-mute"
          @click="emit('toggle-mute')"
        >
          <VolumeX v-if="muted" /><Volume2 v-else />
          {{ muted ? '当前静音 · 点此开声' : '已开声' }}
        </button>
        <button
          ref="closeBtn"
          type="button"
          class="e01-theater-btn primary"
          data-testid="e01-theater-close"
          @click="emit('close')"
        >
          <X />返回课堂 <kbd>Esc</kbd>
        </button>
      </div>
    </header>

    <div class="e01-theater-stage">
      <div v-if="failed" class="e01-theater-fallback" data-testid="e01-theater-fallback">
        <p>当前环境未加载到漫剧短片文件（/media/e01-act1.mp4），不影响课堂进度。</p>
        <button type="button" class="primary" @click="emit('close')">返回原字幕序章继续上课</button>
      </div>
      <video
        v-else
        ref="videoEl"
        class="e01-theater-video"
        src="/media/e01-act1.mp4"
        playsinline
        preload="metadata"
        controls
        :muted="muted"
        data-testid="e01-theater-video"
        @play="playing = true; ended = false"
        @pause="playing = false"
        @ended="playing = false; ended = true"
        @timeupdate="onTimeUpdate"
        @error="onError"
      />
    </div>

    <footer v-if="!failed" class="e01-theater-foot">
      <div class="e01-theater-controls">
        <button type="button" class="e01-theater-btn" data-testid="e01-theater-play" @click="togglePlay">
          <Pause v-if="playing" /><Play v-else />
          {{ playing ? '暂停' : ended ? '重播' : '播放' }}
        </button>
        <button type="button" class="e01-theater-btn" @click="replay">
          <RotateCcw />从头看
        </button>
      </div>
      <nav class="e01-theater-chapters" aria-label="分镜章节跳转">
        <button
          v-for="ch in CHAPTERS"
          :key="ch.id"
          type="button"
          class="e01-chapter-chip"
          :class="{ active: activeChapter === ch.id }"
          :data-testid="'e01-chapter-' + ch.id"
          @click="seekTo(ch.time)"
        >
          {{ ch.label }}
        </button>
      </nav>
    </footer>
  </div>
</template>
