<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ArrowRight, ChevronDown, ChevronLeft, ClipboardCheck, Expand, List, Minimize, Pause, Play, X } from '@lucide/vue'
import { useClassroom } from '../store/classroom.ts'
import { GROUPS, type Group, type Hero } from '../lesson/course.ts'
import { preference } from '../store/preferences.ts'
import { CAST_ASSETS } from '../../work/antigravity/ag04/src/portraits.ts'
import outside from '../../work/antigravity/phase3/src/assets/encounter.jpg'
import team from '../../work/antigravity/phase3/src/assets/handoff.jpg'
import Arrival from './Arrival.vue'
import Workstation from './Workstation.vue'
import { cast, objectives, outline, type Lesson, type Step } from './outline.ts'
import './demo.css'

const props = defineProps<{ initial:Lesson }>()
const c = useClassroom()
const lesson = ref<Lesson>(props.initial)
const first = computed(()=>lesson.value===1)
const opening = computed(()=>outline[lesson.value].slice(0,first.value?4:3))
const phase = ref<Step>('cover')
const presenting = computed(()=>phase.value==='cover'||phase.value==='goals')
const station = ref<InstanceType<typeof Workstation>>()
const step = computed(()=>phase.value==='office' ? station.value?.page ?? 'office' : phase.value)
const menu = ref(false)
const full = ref(false)
const arrival = ref<InstanceType<typeof Arrival>>()
const muted = ref(preference('sound')==='off')
watch(muted, quiet=>preference('sound',quiet?'off':'on'))
const status = ref('')
const hero = computed(()=>c.ws.hero ?? 'chen')
const heroes:Hero[] = ['chen','tang']
const allLessons:Lesson[] = [1,10]
const frozen = computed(()=>c.paused || c.loading || c.switching || menu.value)
const dialog = ref<HTMLDialogElement>()
const pauseButton = ref<HTMLButtonElement>()
const pauseDialog = ref<HTMLDialogElement>()
type Bar = 'top' | 'bottom'
const bar = ref<Bar>()
let barHasKeyboardFocus=false
let hideTimer: number | undefined

function hideBar() {
  window.clearTimeout(hideTimer)
  bar.value = undefined
}
function showBar(side:Bar, keyboard = false) {
  if (frozen.value) return
  window.clearTimeout(hideTimer)
  bar.value = side
  barHasKeyboardFocus=keyboard
  if (!keyboard) hideTimer = window.setTimeout(hideBar, 3500)
}
// 只在窗口边缘唤出。保留整张课件的点击区域，避免透明热区拦住字幕或输入框。
function trackEdge(event:PointerEvent) {
  if (frozen.value || (event.pointerType === 'touch' && event.type === 'pointermove')) return
  const target = event.target as Element
  if (target.closest('.deck-tools, .deck-controls')) {
    if (bar.value) showBar(bar.value)
    return
  }
  const edge = event.pointerType === 'mouse' ? 20 : 32
  const y = event.clientY
  if (!target.closest('button, input, select, textarea, a, .subtitle')) {
    if (y <= (station.value?.inside ? 4 : edge)) return showBar('top')
    if (presenting.value && window.innerHeight - y <= edge) return showBar('bottom')
  }
  if (bar.value) hideBar()
}
function onBarFocus(event:FocusEvent, side:Bar) {
  if ((event.target as Element).matches(':focus-visible')) showBar(side, true)
}
function leaveBar(event:FocusEvent, side:Bar) {
  const toolbar = event.currentTarget as HTMLElement
  // 关闭目录后焦点会回到原按钮，切到另一栏时不得误收起新栏。
  if (barHasKeyboardFocus && bar.value===side && !toolbar.contains(event.relatedTarget as Node | null)) hideBar()
}
function interrupt() {
  hideBar()
  station.value?.interrupt()
}
function go(target:Step, course:Lesson=lesson.value) {
  interrupt()
  menu.value=false
  status.value=''
  if (c.paused) c.pause()
  lesson.value=course
  phase.value=target
  if (target==='office') station.value?.resetView()
  history.replaceState(null,'','?demo='+course)
  document.title='第'+course+'课　'+outline[course][0][1]+' | 星火数科'
}
function advance() {
  if(phase.value==='cover') go('goals')
  else if(phase.value==='goals' && first.value) go('encounter')
  else if(phase.value==='encounter') arrival.value?.next()
  else if(phase.value!=='office') go('office')
}
async function group(code:Group) {
  if (code===c.group) return
  interrupt()
  await c.switchTo({group:code})
  if(c.group===code) go('cover')
}
function pause() {
  interrupt()
  menu.value=false
  c.pause()
}
function openMenu() {
  interrupt()
  menu.value=true
}
watch(menu, open=>open?dialog.value?.showModal():dialog.value?.close(),{flush:'post'})
watch(()=>c.paused, paused=>{
  if(paused) { pauseDialog.value?.showModal();pauseButton.value?.focus() }
  else pauseDialog.value?.close()
},{flush:'post'})
function syncFull(){full.value=!!document.fullscreenElement;hideBar()}
async function fullscreen(){
  try { if(full.value) await document.exitFullscreen(); else await document.documentElement.requestFullscreen() }
  catch { status.value='全屏不可用，请按 F11。' }
}
function keys(e:KeyboardEvent){
  if(e.repeat || e.isComposing || !c.ready || c.loading || c.switching || e.altKey || e.metaKey || e.ctrlKey) return
  if(e.key==='F8') { e.preventDefault();pause();return }
  if(e.key==='Escape') {
    if(menu.value || c.paused) return
    if(bar.value) hideBar()
    else if(arrival.value && !arrival.value.choosing) arrival.value.next()
    else if(station.value) station.value.leave()
    else return
    e.preventDefault()
    return
  }
  if(!frozen.value && station.value?.travelling && ['ArrowRight','PageDown',' '].includes(e.key)){e.preventDefault();station.value.leave();return}
  if (frozen.value || phase.value==='office' || (e.target instanceof HTMLElement && e.target.closest('input,textarea,select,[contenteditable]'))) return
  if(e.key===' ' && e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible')) return
  if(e.key===' ' && arrival.value && !arrival.value.choosing) arrival.value.toggle()
  else if(['ArrowRight','PageDown',' '].includes(e.key)) advance()
  else if(['ArrowLeft','PageUp'].includes(e.key)) go(phase.value==='encounter'?'goals':'cover')
  else if(e.key==='Home') go('cover')
  else return
  e.preventDefault()
}
onMounted(async()=>{
  document.addEventListener('keydown',keys)
  document.addEventListener('fullscreenchange',syncFull)
  await c.getGroup(c.group)
  go('cover')
})
onBeforeUnmount(()=>{
  interrupt()
  document.removeEventListener('keydown',keys)
  document.removeEventListener('fullscreenchange',syncFull)
})
</script>

<template>
  <div v-if="!c.ready" class="loading-view"><img src="/spark.svg" width="60" alt="" />
    <p>{{ c.fault || '正在打开课堂…' }}</p><button v-if="c.fault" class="primary" @click="c.reload">重试</button>
  </div>
  <div v-else class="deck" :data-lesson="lesson" :data-step="step" :data-bar="bar"
    @pointermove.passive="trackEdge" @pointerdown.capture="trackEdge" @pointerleave="$event.pointerType === 'mouse' && hideBar()">
    <header class="deck-tools" aria-label="授课控制" @focusin="onBarFocus($event,'top')" @focusout="leaveBar($event,'top')">
      <div class="wordmark"><img src="/spark.svg" alt="">星火数科</div>
      <span class="course-label">数据库原理与应用</span>
      <button class="lesson-picker" data-testid="demo-menu" @click="openMenu">第 {{first?'01':'10'}} 课<ChevronDown/></button>
      <button aria-label="暂停课堂" title="暂停课堂 (F8)" @click="pause"><Pause/></button>
      <button :aria-label="full?'退出全屏':'全屏授课'" :title="full?'退出全屏':'全屏授课'" @click="fullscreen"><Minimize v-if="full"/><Expand v-else/></button>
    </header>

    <main class="deck-stage" :class="{'room-open':phase==='office'}" :inert="frozen">
      <div v-if="phase!=='office'" :key="lesson+'-'+phase" class="deck-page">
        <section v-if="step==='cover'" class="cover">
          <img class="cover-art" :src="first?outside:team" alt="" fetchpriority="high" />
          <div class="cover-copy">
            <div class="edition">{{first?'第 01 课　教室':'第 10 课　机房实验二'}}</div>
            <h1 v-if="first">数据库<br>课程导论</h1>
            <h1 v-else>SQL Server<br>建库与建表</h1>
            <p>{{first?'从两张单据，认识数据库。':'把一份能复跑的脚本交给同桌。'}}</p>
          </div>
        </section>
        <section v-else-if="step==='goals'" class="objectives">
          <img :src="CAST_ASSETS[first?'xu':'lu'].portrait" alt="" />
          <div>
            <h1>本课学习目标</h1>
            <div v-for="([label,goal],i) in objectives[lesson]" :key="label" class="objective">
              <b>{{ i+1 }}</b><div><h2>{{ label }}</h2><p>{{goal}}</p></div>
            </div>
          </div>
        </section>
        <Arrival v-else-if="step==='encounter'" ref="arrival" v-model:muted="muted" :hero="hero" :paused="frozen" :reduced="c.reduced"
          @choose="c.choose($event)" @enter="go('office')"/>
      </div>
      <KeepAlive>
        <Workstation v-if="phase==='office'" :key="c.group+'-'+lesson" ref="station" :hero="hero" :lesson="lesson" :frozen="frozen" :muted="muted" :reduced="c.reduced"/>
      </KeepAlive>
    </main>

    <footer v-if="presenting" class="deck-controls" aria-label="翻页控制" @focusin="onBarFocus($event,'bottom')" @focusout="leaveBar($event,'bottom')">
      <span class="track" :style="{width:phase==='cover'?'50%':'100%'}"></span>
      <span class="project-name">湘农鲜达 <i></i> 助农平台</span>
      <div class="paging">
        <button v-if="phase==='goals'" aria-label="上一页" @click="go('cover')"><ChevronLeft/></button>
        <button class="jump" aria-label="课堂目录" @click="openMenu"><List/>{{phase==='cover'?1:2}} / 2</button>
        <button class="key-action" data-testid="advance" @click="advance">
          {{phase==='cover'?'下一页':first?'去报到':'去工位'}}<ArrowRight/></button>
      </div>
    </footer>
    <span v-if="status||c.fault" class="deck-alert" role="alert">{{status||c.fault}}</span>
    <dialog ref="dialog" class="deck-menu" aria-label="选择课次或页面" @cancel.prevent="menu=false" @click.self="menu=false">
      <div class="menu-inner">
        <div class="menu-head"><h2>课堂目录</h2><button aria-label="关闭目录" @click="menu=false"><X/></button></div>
        <div class="actions">
          <button v-for="n in allLessons" :key="n" class="pick" :aria-pressed="lesson===n" @click="go('cover',n)">第 {{n}} 课　{{n===1?'导论':'建库与建表'}}</button>
        </div>
        <div class="outline">
          <button v-for="([key,title],i) in opening" :key="key" :aria-current="phase===key?'page':undefined" @click="go(key)"><b>{{i<2?i+1:'·'}}</b>{{title}}</button>
        </div>
        <div class="preferences">
          <label>班级 <select :value="c.group" :disabled="c.switching" @change="group(($event.target as HTMLSelectElement).value as Group)">
            <option v-for="g in GROUPS" :key="g" :value="g">{{g}} 班</option>
          </select></label>
          <label>主角 <select :value="hero" :disabled="station?.travelling" @change="c.choose(($event.target as HTMLSelectElement).value as Hero)">
            <option v-for="h in heroes" :key="h" :value="h">{{cast[h][0]}}</option>
          </select></label>
          <a href="/">返回原课堂</a>
        </div>
        <div class="preferences">
          <label><input v-model="muted" type="checkbox"> 静音</label>
          <label><input v-model="c.reduced" type="checkbox"> 减少动态</label>
          <a href="/?semester=1" target="_blank" rel="noopener">全学期课程设计</a>
        </div>
        <p v-if="c.fault" role="alert">{{c.fault}}</p>
        <small>开场用方向键翻页。到工位后点亮着的屏幕，按 Esc 回办公室。<br>顶边唤出授课栏，F8 暂停。刷新网页会清空演示操作。</small>
      </div>
    </dialog>
    <dialog ref="pauseDialog" class="deck-pause" aria-label="课堂暂停" @cancel.prevent="pause">
      <h2><ClipboardCheck/>课堂已暂停</h2>
      <button ref="pauseButton" class="key-action" @click="pause"><Play/>继续课堂</button>
      <button class="pick" @click="pause();openMenu()">跳课</button>
    </dialog>
  </div>
</template>
