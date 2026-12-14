<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { ArrowLeft, ArrowRight, ChevronsRight, Play, Volume2, VolumeX } from '@lucide/vue'
import chen from '../../src/assets/portraits/avatar-chen.jpg'
import OfficeWorld from '../../src/components/OfficeWorld.vue'
import Desktop from '../../src/desktop/Desktop.vue'
import { DEFAULT_SQL, DESK_W, bootDesktop, desk, focusWin } from '../../src/desktop/store'
import { world, seatAll, tick } from '../../src/scene/engine'
import { preloadAll } from '../../src/scene/assets'
import { compose, backMs, lengthMs, type Mode, type Phase } from './sequence'
import { foley } from './foley'
import pov from './art/desk.png'
import reach from './art/reach.png'
import press from './art/press.png'
import eye from './art/eye.png'
import './stage.css'

const options = [
  { id: 'first', title: '首次进入', image: pov },
  { id: 'daily', title: '日常快切', image: reach },
  { id: 'comic', title: '剧情分镜', image: eye },
] as const
const film = location.hash === '#capture'
const media = matchMedia('(prefers-reduced-motion: reduce)')
const instant = ref(media.matches)
const mode = ref<Mode>('first')
const slow = ref(false)
const sound = ref(true)
const phase = ref<Phase>('office')
const ready = ref(false)
const error = ref('')
const w = ref(innerWidth)
const h = ref(innerHeight)
const elapsed = ref(0)
const live = ref<HTMLElement>()
const scene = computed(() => compose(mode.value, phase.value, elapsed.value, w.value, h.value))
const pending = computed(() => phase.value === 'entering' || phase.value === 'returning')
let raf = 0
let last = 0
let start = 0
let finishTimer = 0
let audio: AudioContext | undefined
let source: AudioBufferSourceNode | undefined
const buffers = new Map<string, AudioBuffer>()

function fit() {
  w.value = innerWidth
  h.value = innerHeight
  desk.height = Math.ceil(h.value * DESK_W / w.value)
  const room = desk.height - 76
  const [ssms, shop, chat] = desk.windows
  ssms.h = room
  shop.h = Math.round((room - 12) * 0.55)
  chat.y = 26 + shop.h
  chat.h = room - 12 - shop.h
}

function play(what: Mode | 'back') {
  source?.stop()
  if (!sound.value || instant.value || film || !window.AudioContext) return
  try {
    audio ??= new AudioContext()
    void audio.resume()
    let buffer = buffers.get(what)
    if (!buffer) {
      const data = foley(what, audio.sampleRate)
      buffer = audio.createBuffer(1, data.length, audio.sampleRate)
      buffer.getChannelData(0).set(data)
      buffers.set(what, buffer)
    }
    source = audio.createBufferSource()
    source.buffer = buffer
    source.playbackRate.value = slow.value ? 0.4 : 1
    source.connect(audio.destination)
    source.start()
  } catch { sound.value = false }
}

function finish() {
  clearTimeout(finishTimer)
  if (!pending.value) return
  const landing = phase.value === 'entering'
  phase.value = landing ? 'desktop' : 'office'
  elapsed.value = 0
  world.paused = landing || instant.value
  if (landing) {
    focusWin('ssms')
    void nextTick(() => live.value?.querySelector<HTMLTextAreaElement>('[data-testid="ssms-editor"]')?.focus({ preventScroll: true }))
  }
}

function go() {
  if (film || !ready.value || pending.value) return
  world.paused = true
  const entering = phase.value === 'office'
  play(entering ? mode.value : 'back')
  start = performance.now()
  elapsed.value = 0
  phase.value = entering ? 'entering' : 'returning'
  if (instant.value) finish()
  else {
    // 离开前台时浏览器可能暂停逐帧回调。完成或跳过后取消同一计时器。
    finishTimer = window.setTimeout(finish, (entering ? lengthMs[mode.value] : backMs) / (slow.value ? 0.4 : 1))
  }
}

function skip() {
  source?.stop()
  finish()
}

function loop(now: number) {
  if (pending.value) {
    elapsed.value = Math.max(0, now - start) * (slow.value ? 0.4 : 1)
    if (elapsed.value >= (phase.value === 'entering' ? lengthMs[mode.value] : backMs)) finish()
  } else if (phase.value === 'office') tick(Math.min(0.05, (now - last) / 1000))
  last = now
  raf = requestAnimationFrame(loop)
}

function onKey(e: KeyboardEvent) {
  if (film || e.repeat || e.isComposing) return
  if (e.key === 'Escape') {
    if (pending.value) skip()
    else if (phase.value === 'desktop') go()
  } else if (phase.value === 'office' && !e.ctrlKey && !e.altKey && !e.metaKey) {
    if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement && e.target.matches('.settings button'))) {
      e.preventDefault()
      go()
    } else if (['1', '2', '3'].includes(e.key)) mode.value = options[Number(e.key) - 1].id
  }
}

function reduce() {
  instant.value = media.matches
  if (media.matches && pending.value) skip()
  world.paused = media.matches || phase.value !== 'office'
}

async function frame(id: Mode, ms: number) {
  mode.value = id
  const end = lengthMs[id]
  const out = ms - end - 830
  phase.value = ms < 0 || out >= backMs ? 'office'
    : ms < end ? 'entering' : out < 0 ? 'desktop' : 'returning'
  elapsed.value = phase.value === 'entering' ? ms : phase.value === 'returning' ? out : 0
  await nextTick()
}

onMounted(async () => {
  fit()
  world.hero = 'chen'
  // 只给本预览的初始练习断行，保持 SQL 原义，完整显示筛选条件。
  desk.sql = DEFAULT_SQL.replaceAll(' FROM dbo.Product', '\nFROM dbo.Product')
    .replace('网页拦住了负数。绕过网页直接写入，数据库会接受吗？', '网页拦住了负数，数据库也会拦住吗？')
    .replace('。教学模拟：T-SQL 子集，底层为 SQLite。', '。教学模拟，底层为 SQLite。')
  seatAll()
  world.paused = film || instant.value
  try {
    await Promise.all([bootDesktop(), preloadAll(), ...[chen, pov, reach, press, eye].map(url => {
      const img = new Image()
      img.src = url
      return img.decode()
    })])
    if (!desk.engineReady) throw Error(desk.engineError)
    ready.value = true
    if (film) {
      Object.assign(window, { cutFilm: { frame } })
      return
    }
    window.addEventListener('resize', fit)
    window.addEventListener('keydown', onKey)
    media.addEventListener('change', reduce)
    raf = requestAnimationFrame(loop)
  } catch (e) { error.value = '加载失败，请保留完整的 assets 文件夹。' + String(e) }
})
onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  clearTimeout(finishTimer)
  window.removeEventListener('resize', fit)
  window.removeEventListener('keydown', onKey)
  media.removeEventListener('change', reduce)
  void audio?.close()
})
</script>

<template>
  <main data-testid="cut-stage" :data-ready="ready" :data-phase="phase" :class="{ film }">
    <div class="office-shot" :inert="phase !== 'office' || undefined" :style="{ transform: scene.worldCamera }">
      <OfficeWorld :show-names="false" :zooming="false" :in-computer="false" transition-mode="pop" @enter="go" />
      <button v-if="phase === 'office'" class="pin" title="进入陈一航的电脑" @click="go">
        <img :src="chen" alt="">陈一航
      </button>
    </div>

    <div v-show="scene.screen" class="pov-shot">
      <img v-show="phase !== 'desktop'" :src="pov" alt="" class="monitor" :style="{ transform: scene.art }">
      <div ref="live" class="live-desktop" :style="{ transform: scene.live }">
        <Desktop :mini="phase !== 'desktop'" :scale="w / DESK_W" owner="陈一航" />
      </div>
    </div>

    <div v-show="scene.hand || scene.panel" class="insert" :class="{ comic: scene.panel }">
      <div v-if="scene.panel" class="gaze" :style="{ transform: 'translateX(' + scene.eyeX + '%)' }">
        <img :src="eye" alt="" :style="{ transform: 'scale(' + scene.eyeZoom + ')', top: (-21 - 13 * scene.splitIn) + '%' }">
        <b class="glint" :style="{ opacity: Math.sin(Math.PI * Math.min(1, elapsed / 300)) }"></b>
      </div>
      <div class="action" :style="{ transform: scene.panel ? 'translateX(' + scene.handX + '%)' : '' }">
        <div class="mouse-view">
          <div class="hand-cels" :style="{ transform: scene.panel ? 'scale(' + (1.06 + 0.055 * scene.splitIn + scene.shock * 0.036) + ')' : scene.closeUp }">
            <img :src="reach" alt="">
            <img v-show="scene.press >= 0" :src="press" alt="">
            <svg v-if="scene.press >= 0" class="click-lines" viewBox="0 0 100 100" fill="none"
              :style="{ opacity: scene.flash, transform: 'scale(' + scene.burst + ')' }">
              <path d="M7 58L31 55 29 60Z M2 32L29 45 25 48Z M23 9L38 33 33 32Z M46 4L46 26 42 24Z" fill="#fffcde"/>
            </svg>
          </div>
        </div>
        <span v-if="scene.panel && scene.press >= 0" class="snap" :style="{ opacity: 1 - scene.pageOut }">咔哒<span>!</span></span>
      </div>
    </div>

    <template v-if="ready && phase === 'office'">
      <div class="settings bar" v-if="!film">
        <button :disabled="instant" :aria-pressed="slow" @click="slow = !slow" title="慢放镜头">{{ instant ? '减少动态' : slow ? '0.4× 慢放' : '1× 原速' }}</button>
        <button @click="sound = !sound" :aria-pressed="sound" aria-label="转场音效" :title="sound ? '关闭音效' : '开启音效'">
          <component :is="sound ? Volume2 : VolumeX" :size="19"/>
        </button>
      </div>
      <div v-if="film" class="slate">
        <strong>0{{ options.findIndex(o => o.id === mode) + 1 }}</strong>
        {{ options.find(o => o.id === mode)?.title }} <small>{{ lengthMs[mode] / 1000 }} 秒</small>
      </div>
      <div v-else class="strip bar" aria-label="陈一航的转场试映">
        <button v-for="(opt, i) in options" :key="opt.id" class="choice"
          :data-testid="'mode-' + opt.id" :aria-pressed="mode === opt.id" @click="mode = opt.id"
          :title="'数字键 ' + (i + 1)">
          <img :src="opt.image" alt="">
          <span>{{ opt.title }}<small>{{ (lengthMs[opt.id] / 1000).toFixed(1) }} 秒</small></span>
        </button>
        <button v-if="!film" class="enter" data-testid="enter" @click="go" title="空格键进入">
          <Play fill="currentColor" :size="16"/>进入电脑
        </button>
      </div>
    </template>
    <button v-if="pending && !film" class="bar skip" data-testid="skip" @click="skip"><ChevronsRight :size="18"/>跳过 <kbd>Esc</kbd></button>
    <button v-if="phase === 'desktop' && !film" class="back" data-testid="back" @click="go">
      <ArrowLeft :size="16"/>办公室 <kbd>Esc</kbd>
    </button>
    <div v-if="!ready" class="load"><ArrowRight :size="20"/>{{ error || '正在准备陈一航的工位…' }}</div>
  </main>
</template>

