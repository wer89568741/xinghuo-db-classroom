<script setup lang="ts">
import { computed } from 'vue'
import { Bug, CalendarRange, Code, Fish, Gamepad2, Music } from '@lucide/vue'
import { BG_URL, SEAT_LAYERS, SPRITES, type FrameName } from '../scene/assets'
import { CANVAS, CAST, DOOR_RECT, HEAD, NAMES, ROLES, SCREENS, depthScale, type Who } from '../scene/layout'
import { world, type Actor } from '../scene/engine'
import { DESK_W } from '../desktop/store'
import Desktop from '../desktop/Desktop.vue'
import ColleagueScreen from './ColleagueScreen.vue'

const props = defineProps<{
  showNames: boolean
  zooming: boolean
  inComputer: boolean
  transitionMode: 'pop' | 'shoulder'
}>()
const emit = defineEmits<{ enter: [] }>()

const SEAT_Z: Record<Who, number> = { lu: 10, su: 10, xu: 12, chen: 20, tang: 20 }

const heroScreen = computed(() => SCREENS[world.hero])
const otherFront = computed<'chen' | 'tang'>(() => (world.hero === 'chen' ? 'tang' : 'chen'))
const miniScale = computed(() => heroScreen.value.w / DESK_W)

function frameOf(a: Actor): { name: FrameName; flip: boolean } {
  if (a.frame === 'coffee') return { name: 'coffee', flip: false }
  if (a.activity === 'visit') return { name: 'side_b', flip: a.facing === 'left' }
  if (a.activity === 'leaving' || a.activity === 'arriving' || a.activity === 'restroom') {
    if (a.activity === 'restroom' && a.facing === 'back') return { name: 'back_a', flip: false }
    return { name: 'idle', flip: false }
  }
  const step = a.frame === 'b' ? 'b' : 'a'
  if (a.facing === 'left' || a.facing === 'right') return { name: `side_${step}` as FrameName, flip: a.facing === 'left' }
  if (a.facing === 'back') return { name: `back_${step}` as FrameName, flip: false }
  return { name: `front_${step}` as FrameName, flip: false }
}

const walkers = computed(() =>
  CAST.map((id) => world.actors[id])
    .filter((a) => a.walkAlpha > 0.001)
    .map((a) => {
      const f = frameOf(a)
      const sp = SPRITES[a.id][f.name]
      const s = depthScale(a.pos.y)
      const w = sp.w * s
      const h = sp.h * s
      const bob = a.frame === 'a' || a.frame === 'b' ? (a.frame === 'a' ? 0 : -2) : 0
      return {
        id: a.id,
        url: sp.url,
        style: {
          left: `${a.pos.x - w / 2}px`,
          top: `${a.pos.y - h + bob}px`,
          width: `${w}px`,
          height: `${h}px`,
          opacity: a.walkAlpha,
          zIndex: 30 + Math.round(a.pos.y / 4),
          transform: f.flip ? 'scaleX(-1)' : undefined,
        },
        head: { x: a.pos.x, y: a.pos.y - h - 6 },
        emote: a.emote,
      }
    }),
)

function frontState(id: 'chen' | 'tang'): 'work' | 'slack' | 'away' {
  const a = world.actors[id]
  if (a.activity !== 'seated' && a.activity !== 'arriving') return 'away'
  return a.pose
}

const STATUS_ICON = {
  lu: { work: Code, slack: Fish },
  su: { work: Bug, slack: Gamepad2 },
  xu: { work: CalendarRange, slack: Music },
} as const

const backStatus = computed(() =>
  (['lu', 'su', 'xu'] as const)
    .filter((id) => world.actors[id].activity === 'seated' && world.actors[id].seatAlpha > 0.5)
    .map((id) => {
      const a = world.actors[id]
      const pose = a.visitedBy ? 'slack' : a.pose
      return { id, icon: STATUS_ICON[id][pose], pose, at: HEAD[id] }
    }),
)

const seatedEmotes = computed(() =>
  CAST.map((id) => world.actors[id])
    .filter((a) => a.activity === 'seated' && a.emote && a.emote !== 'chat')
    .map((a) => ({ id: a.id, emote: a.emote, at: HEAD[a.id] })),
)

const chatPairs = computed(() =>
  CAST.map((id) => world.actors[id])
    .filter((a) => a.activity === 'seated' && a.visitedBy)
    .map((a) => ({ id: a.id, at: HEAD[a.id] })),
)

function seatStyle(id: Who, pose: 'work' | 'slack') {
  const L = SEAT_LAYERS[id][pose]
  const a = world.actors[id]
  const on = a.pose === pose ? 1 : 0
  // 屏幕展开模式：主角原地保持 100% 不透明，绝不鬼影；
  // 绕肩推镜模式：主角不透明地向侧下方视差滑出镜头并轻微虚化，模拟摄影机绕肩推进。
  const sidestep = props.zooming && props.transitionMode === 'shoulder' && id === world.hero
  const dx = id === 'chen' ? -135 : 135
  return {
    left: `${L.x}px`,
    top: `${L.y}px`,
    width: `${L.w}px`,
    height: `${L.h}px`,
    opacity: a.seatAlpha * on,
    zIndex: SEAT_Z[id],
    transform: sidestep ? `translate(${dx}px, 72px) scale(1.24)` : undefined,
    filter: sidestep ? 'blur(4px)' : undefined,
  }
}

function hitStyle(id: Who) {
  const L = SEAT_LAYERS[id].work
  return { left: `${L.x + 10}px`, top: `${L.y}px`, width: `${L.w - 20}px`, height: `${L.h * 0.8}px`, zIndex: 25 }
}

const doorLeafStyle = computed(() => ({
  left: `${DOOR_RECT.x}px`,
  top: `${DOOR_RECT.y}px`,
  width: `${DOOR_RECT.w}px`,
  height: `${DOOR_RECT.h}px`,
  backgroundImage: `url(${BG_URL})`,
  backgroundPosition: `-${DOOR_RECT.x}px -${DOOR_RECT.y}px`,
  backgroundSize: `${CANVAS.w}px ${CANVAS.h}px`,
  transform: `perspective(400px) rotateY(${world.doorOpen * 72}deg)`,
}))

function onSeatClick(id: Who): void {
  if (id === world.hero) emit('enter')
}
</script>

<template>
  <div class="world" :class="{ paused: world.paused }" :style="{ width: `${CANVAS.w}px`, height: `${CANVAS.h}px` }">
    <img class="bg" :src="BG_URL" alt="" draggable="false" />

    <!-- 洗手间门：室内只露出深色，不画洁具 -->
    <div class="door-gap" :style="{ left: `${DOOR_RECT.x}px`, top: `${DOOR_RECT.y}px`, width: `${DOOR_RECT.w}px`, height: `${DOOR_RECT.h}px`, opacity: world.doorOpen > 0 ? 1 : 0 }" />
    <div v-if="world.doorOpen > 0" class="door-leaf" :style="doorLeafStyle" />

    <!-- 前排屏幕：主角屏幕即真实桌面的缩略实例 -->
    <div
      class="screen hero-screen"
      data-testid="hero-screen"
      :style="{ left: `${heroScreen.x}px`, top: `${heroScreen.y}px`, width: `${heroScreen.w}px`, height: `${heroScreen.h}px` }"
      @click="emit('enter')"
    >
      <Desktop v-if="!inComputer" :mini="true" :scale="miniScale" :owner="NAMES[world.hero]" />
    </div>
    <div
      class="screen"
      :style="{ left: `${SCREENS[otherFront].x}px`, top: `${SCREENS[otherFront].y}px`, width: `${SCREENS[otherFront].w}px`, height: `${SCREENS[otherFront].h}px` }"
    >
      <ColleagueScreen :state="frontState(otherFront)" :who="NAMES[otherFront]" />
    </div>

    <!-- 主角屏幕点击层：画在人物之上但透明，保证点屏幕即可进入 -->
    <div class="screen-hit" data-testid="hero-screen-hit" :style="{ left: `${heroScreen.x}px`, top: `${heroScreen.y}px`, width: `${heroScreen.w}px`, height: `${heroScreen.h}px` }" @click="emit('enter')" />

    <!-- 坐姿图层：工作 / 摸鱼交叉淡化 -->
    <template v-for="id in CAST" :key="id">
      <img
        v-for="pose in (['work', 'slack'] as const)"
        :key="pose"
        class="seat"
        :class="[`seat-${id}`, pose, { busy: pose === 'work' }]"
        :src="SEAT_LAYERS[id][pose].url"
        :style="seatStyle(id, pose)"
        alt=""
        draggable="false"
      />
      <div
        v-if="world.actors[id].activity === 'seated'"
        class="hit"
        :class="{ hero: id === world.hero }"
        :style="hitStyle(id)"
        :data-testid="`seat-${id}`"
        @click="onSeatClick(id)"
      >
        <span class="name" :class="{ always: showNames }">{{ NAMES[id] }}<small>{{ id === world.hero ? '点我进入电脑' : ROLES[id] }}</small></span>
      </div>
    </template>

    <!-- 行走精灵 -->
    <img v-for="w in walkers" :key="`walk-${w.id}`" class="walker" :src="w.url" :style="w.style" :data-testid="`walker-${w.id}`" alt="" draggable="false" />

    <!-- 后排头顶状态图标（屏幕背对镜头） -->
    <div v-for="s in backStatus" :key="`st-${s.id}`" class="status" :class="s.pose" :style="{ left: `${s.at.x}px`, top: `${s.at.y - 20}px` }" :data-testid="`status-${s.id}`">
      <component :is="s.icon" :size="13" />
    </div>

    <!-- 漫符 -->
    <div v-for="e in seatedEmotes" :key="`em-${e.id}`" class="emote" :class="e.emote" :style="{ left: `${e.at.x + 34}px`, top: `${e.at.y + 6}px` }">
      <span v-if="e.emote === 'note'">♪</span><span v-else-if="e.emote === 'zzz'">z<small>z</small></span>
    </div>
    <div v-for="c in chatPairs" :key="`chat-${c.id}`" class="emote chat" :style="{ left: `${c.at.x + 30}px`, top: `${c.at.y}px` }"><span>…!</span></div>
    <template v-for="w in walkers" :key="`wem-${w.id}`">
      <div v-if="w.emote === 'chat'" class="emote chat" :style="{ left: `${w.head.x + 10}px`, top: `${w.head.y}px`, zIndex: 300 }"><span>♪</span></div>
      <div v-else-if="w.emote === 'steam'" class="emote steam" :style="{ left: `${w.head.x + 4}px`, top: `${w.head.y + 36}px`, zIndex: 300 }"><i /><i /><i /></div>
    </template>
  </div>
</template>

<style scoped>
.world {
  position: absolute;
  left: 0;
  top: 0;
  transform-origin: 0 0;
  overflow: hidden;
  user-select: none;
}
.bg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.door-gap {
  position: absolute;
  background: linear-gradient(90deg, #39404a, #4b535e);
  transition: opacity 0.15s;
}
.door-leaf {
  position: absolute;
  transform-origin: 100% 50%;
  box-shadow: -4px 0 10px rgba(0, 0, 0, 0.25);
}
.screen {
  position: absolute;
  overflow: hidden;
  z-index: 5;
}
.hero-screen {
  cursor: pointer;
}
.screen-hit {
  position: absolute;
  z-index: 26;
  cursor: pointer;
}
.hero-screen::after {
  content: '';
  position: absolute;
  inset: 0;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.15);
  pointer-events: none;
}
.seat {
  position: absolute;
  pointer-events: none;
  transition: opacity 0.35s ease, transform 0.72s cubic-bezier(0.32, 0.08, 0.24, 1), filter 0.55s ease;
  transform-origin: 50% 100%;
}
.seat.busy {
  animation: typing 0.9s ease-in-out infinite;
}
.seat.slack {
  animation: breathe 3.2s ease-in-out infinite;
}
@keyframes typing {
  0%, 100% { translate: 0 0; }
  50% { translate: 0 -0.8px; }
}
@keyframes breathe {
  0%, 100% { scale: 1 1; }
  50% { scale: 1.004 1.012; }
}
.hit {
  position: absolute;
  cursor: default;
}
.hit.hero {
  cursor: pointer;
}
.name {
  position: absolute;
  left: 50%;
  top: -10px;
  transform: translate(-50%, -100%);
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.95);
  color: #203043;
  font: 600 12px/1.3 'Microsoft YaHei UI', sans-serif;
  white-space: nowrap;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.15);
  opacity: 0;
  transition: opacity 0.15s;
  pointer-events: none;
}
.name small {
  margin-left: 6px;
  font-weight: 400;
  color: #5b6b7d;
}
.hit:hover .name,
.name.always {
  opacity: 1;
}
.hit.hero .name {
  background: #086450;
  color: #fff;
}
.hit.hero .name small {
  color: #cfeee2;
}
.walker {
  position: absolute;
  pointer-events: none;
  filter: drop-shadow(0 3px 2px rgba(60, 40, 20, 0.18));
}
.status {
  position: absolute;
  z-index: 200;
  width: 24px;
  height: 22px;
  margin-left: -12px;
  display: grid;
  place-items: center;
  border-radius: 7px;
  background: #fff;
  color: #2a6db0;
  box-shadow: 0 2px 5px rgba(0, 0, 0, 0.18);
  animation: float 2.4s ease-in-out infinite;
}
.status::after {
  content: '';
  position: absolute;
  bottom: -4px;
  left: 50%;
  margin-left: -4px;
  border: 4px solid transparent;
  border-top-color: #fff;
  border-bottom: 0;
}
.status.slack {
  color: #e0782c;
}
@keyframes float {
  0%, 100% { translate: 0 0; }
  50% { translate: 0 -3px; }
}
.emote {
  position: absolute;
  z-index: 210;
  pointer-events: none;
  font: 700 18px/1 'Segoe UI Symbol', 'Microsoft YaHei UI', sans-serif;
}
.emote.note {
  color: #e0782c;
  animation: note 2s ease-in-out infinite;
}
@keyframes note {
  0% { translate: 0 4px; opacity: 0; rotate: -10deg; }
  30% { opacity: 1; }
  100% { translate: 8px -16px; opacity: 0; rotate: 12deg; }
}
.emote.zzz {
  color: #5a7bb5;
  font-size: 15px;
  animation: note 2.6s ease-in-out infinite;
}
.emote.zzz small {
  font-size: 11px;
}
.emote.chat span {
  display: inline-block;
  padding: 3px 7px;
  border-radius: 10px;
  background: #fff;
  color: #e0782c;
  font-size: 13px;
  box-shadow: 0 2px 5px rgba(0, 0, 0, 0.18);
  animation: float 1.2s ease-in-out infinite;
}
.emote.steam {
  display: flex;
  gap: 3px;
}
.emote.steam i {
  display: block;
  width: 3px;
  height: 12px;
  border-radius: 3px;
  background: rgba(150, 150, 150, 0.55);
  animation: steam 1.6s ease-in-out infinite;
}
.emote.steam i:nth-child(2) {
  animation-delay: 0.4s;
}
.emote.steam i:nth-child(3) {
  animation-delay: 0.8s;
}
@keyframes steam {
  0% { translate: 0 6px; opacity: 0; }
  40% { opacity: 1; }
  100% { translate: 2px -10px; opacity: 0; }
}
.world.paused *,
.world.paused *::before,
.world.paused *::after {
  animation-play-state: paused !important;
}
</style>
