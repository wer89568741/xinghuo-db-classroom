<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, toRef, watch } from 'vue'
import { ChevronsRight } from '@lucide/vue'
import type { Hero } from '../lesson/course.ts'
import DeskCut from '../components/e01/DeskCut.vue'
import TangCut from '../../work/antigravity/ag04/src/TangCut.vue'
import { povAt as chenPov } from '../../work/antigravity/living-office/chen-cut/src/sequence'
import { povAt as tangPov } from '../../work/antigravity/ag04/src/tangSequence'
import { useCamera } from '../components/e01/useCamera.ts'

const props = defineProps<{
  hero: Hero
  returning: boolean
  paused: boolean
  muted: boolean
  reduced: boolean
  comic?: boolean
  origin?: HTMLElement
}>()
const emit = defineEmits<{ finish: []; screen: [target: HTMLElement] }>()
const stage = ref<HTMLElement>()
const screen = ref<HTMLElement>()
const width = ref(innerWidth)
const height = ref(innerHeight)
const shot = props.returning ? 'daily' : props.comic ? 'comic' : 'first'
const pov = (props.hero === 'chen' ? chenPov : tangPov)[shot]
const media = matchMedia('(prefers-reduced-motion: reduce)')
const prefersStill = ref(media.matches)
const reduced = computed(() => props.reduced || prefersStill.value)
const { elapsed, start, finish, moving } = useCamera(
  toRef(props, 'hero'), toRef(props, 'paused'), reduced, toRef(props, 'muted'), land,
)
const ready = ref(false)
let settled = false
let transferred = false
let deadline = 0
let observer: ResizeObserver | undefined
let push: Animation | undefined

function land() {
  if (settled) return
  settled = true
  clearTimeout(deadline)
  emit('finish')
}
function skip() {
  if (props.paused || settled) return
  if (moving.value) finish(true)
  else land()
}
defineExpose({ skip })

// 从实际小屏的位置推进，避免在不同窗口比例下切换成另一幅办公室。
// 推镜与两套原画共用同一时钟，暂停、跳过和尺寸变化时不会各自前进。
function fit() {
  if (!stage.value) return
  width.value = stage.value.clientWidth
  height.value = stage.value.clientHeight
  push?.cancel()
  const room = props.origin?.closest<HTMLElement>('.room')
  if (!room || !props.origin || transferred || reduced.value) return
  const from = props.origin.getBoundingClientRect()
  const frame = room.getBoundingClientRect()
  const zoom = shot === 'daily' ? 0.16 : 0.44
  const offset = (size: number, delta: number) =>
    Math.max(-size * zoom / 2, Math.min(size * zoom / 2, delta * (1 + zoom) * zoom * 2))
  const x = offset(frame.width, frame.left + frame.width / 2 - from.left - from.width / 2)
  const y = offset(frame.height, frame.top + frame.height / 2 - from.top - from.height / 2)
  push = room.animate([
    { transform: 'none' },
    { transform: 'translate(' + x + 'px,' + y + 'px) scale(' + (1 + zoom) + ')' },
  ], { duration: shot === 'first' ? 260 : 140, easing: 'cubic-bezier(.333,0,.667,.333)', fill: 'both' })
  push.pause()
  push.currentTime = elapsed.value
}
watch(elapsed, time => {
  if (transferred || settled) return
  if (push) push.currentTime = time
  if (time >= pov && screen.value) {
    // 原工位到这里才交出唯一的实时桌面。最后一帧尺寸与接管后的桌面一致。
    transferred = true
    emit('screen', screen.value)
  }
}, { flush: 'sync' })

function begin() {
  if (settled || props.paused || moving.value) return
  if (reduced.value) land()
  else if (ready.value) start(shot)
}
function preferenceChanged() { prefersStill.value = media.matches }
watch([ready, () => props.paused, reduced], begin)
onMounted(() => {
  media.addEventListener('change', preferenceChanged)
  if (reduced.value) return begin()
  const host = stage.value!
  fit()
  observer = new ResizeObserver(fit)
  observer.observe(host)
  // 冷启动时先等当前角色的原画可绘制。素材缺失或加载过慢仍能交接给桌面。
  const images = Array.from(host.querySelectorAll<HTMLImageElement>('img'))
  const fallback = () => { prefersStill.value = true }
  deadline = window.setTimeout(fallback, 900)
  void Promise.all(images.map(img => img.decode())).then(() => {
    if (settled) return
    clearTimeout(deadline)
    ready.value = true
  }, fallback)
})
onBeforeUnmount(() => {
  settled = true
  clearTimeout(deadline)
  media.removeEventListener('change', preferenceChanged)
  observer?.disconnect()
  push?.cancel()
})
</script>

<template>
  <div ref="stage" class="desk-transition" :data-hero="hero" :data-mode="shot">
    <component :is="hero === 'chen' ? DeskCut : TangCut"
      :width="width" :height="height" :mode="shot" phase="entering" :elapsed="elapsed"
      :style="{ visibility: ready ? 'visible' : 'hidden' }" aria-hidden="true">
      <template #desktop><div ref="screen" class="cut-screen" inert /></template>
    </component>
    <button class="skip-cut" :disabled="paused" aria-label="跳过转场" title="跳过转场 (Esc)" @click="skip">
      <ChevronsRight/>跳过
    </button>
  </div>
</template>

<style scoped>
.desk-transition { position:absolute; inset:0; z-index:10; overflow:hidden; isolation:isolate }
.desk-transition :deep(.ag04-tang-cut) { background:transparent }
.cut-screen { position:absolute; inset:0; container-type:size; overflow:hidden; background:#c5efce }
.desk-transition .skip-cut {
  position:absolute; z-index:1; right:1.5em; bottom:1.4em; gap:.25em; padding:.4em .78em;
  border:1px solid #ffffff70; border-radius:2em; background:#101f30ad; color:white;
  font-size:var(--bar); font-weight:500
}
</style>
