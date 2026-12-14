<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Monitor, UserRound } from '@lucide/vue'
import officeArt from '@repo-assets/office.png'
import { PEOPLE, neighborOf, type Actor, type Hero } from '../data/e01.ts'

export interface OfficeStageProps {
  hero: Hero
  paused: boolean
  reduced: boolean
  active: boolean
  sceneKey: string
}

const props = defineProps<OfficeStageProps>()

const emit = defineEmits<{
  (e: 'enter-computer', hero: Hero): void
}>()

const heroDeskRef = ref<HTMLButtonElement | null>(null)
const inspected = ref<Actor | null>(null)
const enteringLock = ref(false)

const neighbor = computed<Hero>(() => neighborOf(props.hero))

const seats: readonly {
  who: Actor
  cls: string
  roleText: string
  note: string
}[] = [
  { who: 'lu', cls: 'seat-lu', roleText: '后排左 · 陆工（技术导师）', note: '带教导师，测试账号已开好，进电脑后可随时向他请教。' },
  { who: 'su', cls: 'seat-su', roleText: '后排中 · 苏瑾（测试工程师）', note: '负责边界测试与复测验证。' },
  { who: 'xu', cls: 'seat-xu', roleText: '后排右 · 许岚（研发主管）', note: '蓝文件夹在桌边，下班前带上三个待确认问题向她交接。' },
  { who: 'chen', cls: 'seat-chen', roleText: '前排左 · A 桌 · 陈一航', note: 'A 桌工位，显示器亮着橙叶壁纸。' },
  { who: 'tang', cls: 'seat-tang', roleText: '前排右 · B 桌 · 唐悦', note: 'B 桌工位，显示器亮着橙叶壁纸。' },
]

watch(
  () => [props.active, props.sceneKey, props.hero] as const,
  ([active]) => {
    if (active) {
      enteringLock.value = false
    }
    inspected.value = null
  },
)

function triggerEnter() {
  if (props.paused || !props.active || enteringLock.value) return
  enteringLock.value = true
  emit('enter-computer', props.hero)
}

function handleSeatClick(who: Actor) {
  if (props.paused || !props.active) return
  if (who === props.hero) {
    triggerEnter()
    return
  }
  inspected.value = inspected.value === who ? null : who
}

function seatBadge(who: Actor): string {
  if (who === props.hero) {
    return `${PEOPLE[who].seat} 桌 · 打开${PEOPLE[who].name}的电脑`
  }
  if (who === neighbor.value) {
    return `${PEOPLE[who].seat} 桌 · 邻座 ${PEOPLE[who].name}`
  }
  return PEOPLE[who].name
}

function focusHeroDesk() {
  heroDeskRef.value?.focus({ preventScroll: true })
}

defineExpose({ focusHeroDesk })
</script>

<template>
  <div
    class="p3-office-stage"
    :class="{ 'is-paused': paused, 'is-reduced': reduced, 'is-inactive': !active }"
    data-testid="office-stage"
    :data-hero="hero"
    :data-active="String(active)"
    :data-paused="String(paused)"
    :data-reduced="String(reduced)"
    :data-scene-key="sceneKey"
  >
    <div class="p3-office-set">
      <img
        class="p3-office-art"
        :src="officeArt"
        draggable="false"
        alt="白色微缩办公室（Q 版静态占位）：后排左至右为陆工、苏瑾、许岚，前排左为陈一航 A 桌、右为唐悦 B 桌"
      />

      <button
        v-for="seat in seats"
        :key="seat.who"
        :ref="
          (el) => {
            if (seat.who === hero) heroDeskRef = el as HTMLButtonElement | null
          }
        "
        type="button"
        class="p3-hotspot"
        :class="[
          seat.cls,
          {
            'is-hero': seat.who === hero,
            'is-neighbor': seat.who === neighbor,
            'is-inspected': inspected === seat.who,
          },
        ]"
        :disabled="paused || !active"
        :data-testid="seat.who === hero ? 'hero-monitor' : 'seat-' + seat.who"
        :aria-label="
          seat.who === hero
            ? `打开${PEOPLE[seat.who].name}的电脑（${PEOPLE[seat.who].seat} 桌）`
            : `${PEOPLE[seat.who].name}的工位`
        "
        @click="handleSeatClick(seat.who)"
      >
        <span class="p3-seat-tag" :class="{ shown: seat.who === hero || seat.who === neighbor || inspected === seat.who }">
          <Monitor v-if="seat.who === hero" />
          <UserRound v-else-if="seat.who === neighbor" />
          <span>{{ seatBadge(seat.who) }}</span>
        </span>
      </button>
    </div>

    <div v-if="inspected" class="p3-office-hint" role="status">
      <strong>{{ seats.find((s) => s.who === inspected)?.roleText }}</strong>
      <span>{{ seats.find((s) => s.who === inspected)?.note }}</span>
      <button type="button" class="link-btn" @click="inspected = null">收起</button>
    </div>
  </div>
</template>
