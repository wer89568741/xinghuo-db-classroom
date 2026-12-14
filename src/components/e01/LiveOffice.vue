<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, provide, ref, toRef, watch } from 'vue'
import OfficeWorld from '../../../work/antigravity/living-office/src/components/OfficeWorld.vue'
import { preloadAll } from '../../../work/antigravity/living-office/src/scene/assets'
import { seatAll, tick, world } from '../../../work/antigravity/living-office/src/scene/engine'
import { CANVAS, NAMES } from '../../../work/antigravity/living-office/src/scene/layout'
import chen from '../../../work/antigravity/living-office/src/assets/portraits/avatar-chen.jpg'
import tang from '../../../work/antigravity/living-office/src/assets/portraits/avatar-tang.jpg'

const props = defineProps<{
  hero: 'chen' | 'tang'
  paused: boolean
  active: boolean
  reduced: boolean
  showNames: boolean
  sceneKey: string
  attachmentOpened: boolean
}>()
const emit = defineEmits<{ enter: [] }>()
provide('e01-paper-open', toRef(props, 'attachmentOpened'))

const pin = ref<HTMLButtonElement>()
const ready = ref(false)
const running = computed(() => ready.value && props.active && !props.paused && !props.reduced)
let frame = 0
let last = 0

// 两位新人都在核对纸单。三位同事沿用原有生活动作，不重置普通进出电脑前的现场。
watch([() => props.sceneKey, () => props.hero], () => {
  world.hero = props.hero
  world.ticketOn = true
  world.ticketPeople = ['chen', 'tang']
  world.clock = 0
  world.log.length = 0
  seatAll()
}, { immediate: true })

function step(now: number) {
  tick(Math.min(0.05, (now - (last || now)) / 1000))
  last = now
  frame = requestAnimationFrame(step)
}

watch(running, enabled => {
  world.paused = !enabled
  cancelAnimationFrame(frame)
  if (enabled) {
    last = 0
    frame = requestAnimationFrame(step)
  }
}, { immediate: true })

onMounted(async () => {
  await preloadAll()
  ready.value = true
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  world.paused = true
})

function enter() {
  if (props.active && !props.paused) emit('enter')
}

function focusHeroDesk() {
  if (props.active && !props.paused) pin.value?.focus({ preventScroll: true })
}
defineExpose({ focusHeroDesk })
</script>

<template>
  <div
    class="live-office"
    data-testid="live-office"
    :data-hero="hero"
    :data-scene-key="sceneKey"
    :data-ready="ready"
    :style="{ width: CANVAS.w + 'px', height: CANVAS.h + 'px' }"
    :inert="!active || paused"
  >
    <OfficeWorld
      :key="sceneKey"
      :show-names="showNames"
      :zooming="false"
      :in-computer="false"
      transition-mode="pop"
      @enter="enter"
    />
    <button
      v-show="active"
      ref="pin"
      type="button"
      class="desk-pin"
      :class="hero"
      data-testid="desk-pin"
      :aria-label="'进入' + NAMES[hero] + '的电脑'"
      @click="enter"
    >
      <img :src="hero === 'chen' ? chen : tang" alt="" draggable="false">
      {{ NAMES[hero] }}
    </button>
  </div>
</template>

<style scoped>
.live-office {
  position: absolute;
  top: 0;
  left: 0;
  user-select: none;
}
.live-office :deep(.hit.hero .name) { display: none; }
.live-office :deep(.paused .seat), .live-office :deep(.paused .door-gap) { transition: none; }
.live-office :deep(.status svg) { width: 13px; height: 13px; }
.live-office .desk-pin {
  position: absolute;
  z-index: 301;
  left: 448px;
  top: 350px;
  transform: translate(-50%, -100%);
  display: inline-flex;
  align-items: center;
  gap: 8px;
  width: auto;
  height: auto;
  min-height: 0;
  padding: 3px 14px 3px 3px;
  border: 2px solid #fffcf4;
  border-radius: 26px;
  box-shadow: 0 3px 2px #3923142b, 0 9px 32px #15182938;
  background: #17344d;
  color: #fff;
  font: 700 14px/1.25 'Microsoft YaHei UI', 'Microsoft YaHei', sans-serif;
  white-space: nowrap;
  cursor: pointer;
}
.live-office .desk-pin.tang { left: 884px; top: 363px; }
.live-office .desk-pin:hover { background: #104774; }
.live-office .desk-pin:focus-visible { outline: 3px solid #ffaa23; outline-offset: 2px; }
.live-office .desk-pin img { width: 33px; height: 33px; border-radius: 50%; }
.live-office .desk-pin::after {
  content: '';
  position: absolute;
  left: calc(50% - 7px);
  top: 100%;
  border: 7px solid transparent;
  border-top-color: #fffcf4;
}
</style>
