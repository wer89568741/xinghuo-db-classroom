<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import {
  BookOpen, CheckCheck, ChevronDown, CircleAlert, CloudOff, Expand, History, LoaderCircle, Minimize,
  Pause, Play, Projector, RefreshCw, Settings2, UsersRound, Volume2, VolumeX,
} from '@lucide/vue'
import { useClassroom } from './store/classroom.ts'
import Office from './components/Office.vue'
import Lab from './components/Lab.vue'
import Report from './components/Report.vue'
import Assignment from './components/Assignment.vue'
import Workshop from './components/Workshop.vue'
import Panels from './components/Panels.vue'
import E01Lesson, { type E01ComicCue } from './components/e01/E01Lesson.vue'
import E02Lesson from './components/e02/E02Lesson.vue'

defineSlots<{ 'e01-comic'?(props: E01ComicCue): unknown }>()

const c = useClassroom()
const isFull = ref(false)
const resumeBtn = ref<HTMLButtonElement>()
const assignment = computed(() => c.ws.scene === 'assignment')
const number = computed(() =>
  c.ws.scene === 'e01' ? '01' : c.ws.scene === 'e02' ? '02' : assignment.value ? '10' : c.workActive ? c.workInfo.number : '09',
)
const heading = computed(() =>
  c.ws.scene === 'e01' ? '入职第一天' : c.ws.scene === 'e02' ? '到底听谁的 Excel' : assignment.value ? '创建和管理数据库与表' : c.workActive ? c.workInfo.heading : '数据库的完整性',
)
watch(() => c.paused, paused => {
  if (paused) void nextTick(() => resumeBtn.value?.focus({ preventScroll: true }))
})
function fullChanged() { isFull.value = !!document.fullscreenElement }
async function fullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch { c.notify('浏览器未允许全屏，请使用系统全屏键。') }
}
function keydown(e: KeyboardEvent) {
  if (e.isComposing || e.repeat || !c.ready || c.committing || c.switching || c.loading) return
  if (e.key === 'F8') {
    e.preventDefault()
    e.stopPropagation()
    c.pause()
    return
  }
  if (c.panel) return
  if (e.key === 'Escape') {
    if (c.moving) c.cancel()
    else if (c.paused) c.pause()
    else if (c.pending.length || c.workBusy) c.cancel()
    else if (c.zoom) c.zoom = null
    else return
    e.preventDefault()
    e.stopPropagation()
    return
  }
  if (c.blocked || (e.target instanceof HTMLElement && e.target.closest('input,textarea,button,select,[contenteditable]'))) return
  if (c.ws.scene === 'office' && c.ws.hero && [' ', 'ArrowRight', 'Enter'].includes(e.key)) {
    e.preventDefault()
    c.advanceIntro()
  }
  if (e.key === 'ArrowLeft' && c.ws.scene === 'office' && c.ws.line > 0) c.previous()
}
onMounted(() => {
  void c.getGroup(c.group)
  document.addEventListener('fullscreenchange', fullChanged)
  document.addEventListener('keydown', keydown, true)
})
onUnmounted(() => {
  c.cancel()
  document.removeEventListener('fullscreenchange', fullChanged)
  document.removeEventListener('keydown', keydown, true)
})
</script>

<template>
  <div v-if="!c.ready" class="loading-view">
    <img src="/spark.svg" alt="" width="56" />
    <h1>星火数科</h1>
    <p>{{ c.fault || '正在打开研发一组的办公室…' }}</p>
    <button v-if="c.fault" class="primary" @click="c.reload"><RefreshCw />重新连接</button>
  </div>
  <div v-else class="classroom" :class="['view-' + c.ws.scene, { 'reduce-motion': c.reduced }]" :aria-busy="c.loading">
    <header class="topbar" aria-label="教师控制台" :inert="c.loading || c.switching || c.committing">
      <div class="brand"><img src="/spark.svg" alt="" />星火数科</div>
      <div class="divider"></div>
      <button class="nav-btn lesson-trigger" data-testid="lessons" @click="c.panel = 'lessons'">
        <BookOpen />第 {{ number }} 次课<ChevronDown class="down" />
      </button>
      <span class="lesson-name">{{ heading }}</span>
      <nav v-if="c.ws.scene === 'office'" class="quick-lessons" aria-label="快速切课">
        <button @click="c.requestSwitch({scene:'e01'})">01 入职</button>
        <button @click="c.requestSwitch({scene:'e02'})">02 Excel</button>
        <button @click="c.requestSwitch({scene:'assignment'})">10 个人实验</button>
        <button @click="c.requestSwitch({scene:'price'})">12 改价</button>
        <button @click="c.requestSwitch({scene:'monthly'})">17 三社月报</button>
      </nav>
      <button v-else-if="c.ws.scene === 'e01' && c.e01CanProject" class="project-btn" data-testid="project"
        :disabled="c.paused || c.switching || c.loading || c.committing" :aria-pressed="c.e01Projecting"
        @click="c.e01Projecting = !c.e01Projecting">
        <Projector />{{ c.e01Projecting ? '返回工单' : '投影对照' }}
      </button>
      <button v-else-if="c.ws.scene === 'e02' && c.e02CanProject" class="project-btn" data-testid="e02-project"
        :disabled="c.paused || c.switching || c.loading || c.committing" :aria-pressed="c.e02Projecting"
        @click="c.e02Projecting = !c.e02Projecting">
        <Projector />{{ c.e02Projecting ? '返回工作区' : '投影对照' }}
      </button>
      <div class="top-actions">
        <button class="nav-btn group-trigger" data-testid="classes" @click="c.panel = 'classes'">
          <UsersRound />{{ c.activeGroup }}<ChevronDown class="down" />
        </button>
        <div class="divider"></div>
        <button v-if="c.fault || c.credBlocked" class="icon-btn warn" title="处理存档异常" aria-label="处理存档异常" @click="c.panel = 'save'"><CircleAlert /></button>
        <button v-else class="icon-btn history-btn" :title="'本班记录 · ' + c.saveLabel" aria-label="本班记录" @click="c.panel = 'history'">
          <History /><span v-if="c.receipts.length || c.records.length || c.e01Receipts.length || c.e02Receipts.length" class="has-record"></span>
        </button>
        <button class="icon-btn sound-btn" :title="c.muted ? '开启操作提示音' : '静音'" :aria-label="c.muted ? '开启操作提示音' : '静音'" @click="c.muted = !c.muted">
          <VolumeX v-if="c.muted" /><Volume2 v-else />
        </button>
        <button class="icon-btn pause-btn" :class="{ selected: c.paused }" :title="c.paused ? '继续课堂 (F8)' : '暂停课堂 (F8)'"
          :aria-label="c.paused ? '继续课堂' : '暂停课堂'" @click="c.pause">
          <Play v-if="c.paused" /><Pause v-else />
        </button>
        <button class="icon-btn full-btn" :title="isFull ? '退出全屏' : '全屏授课'" :aria-label="isFull ? '退出全屏' : '全屏授课'" @click="fullscreen">
          <Minimize v-if="isFull" /><Expand v-else />
        </button>
        <button class="icon-btn" title="课堂设置" aria-label="课堂设置" @click="c.panel = 'settings'"><Settings2 /></button>
      </div>
    </header>
    <div v-if="c.fault && !c.panel" class="save-warning" role="alert">
      <CloudOff />{{ c.fault }}<button @click="c.panel = 'save'">处理</button>
    </div>
    <main :inert="c.paused || !!c.panel || c.loading || c.switching || c.committing">
      <E01Lesson v-if="c.ws.scene === 'e01'" :key="c.group">
        <template v-if="$slots['e01-comic']" #comic="cue">
          <slot name="e01-comic" v-bind="cue" />
        </template>
      </E01Lesson>
      <E02Lesson v-else-if="c.ws.scene === 'e02'" :key="c.group" />
      <Office v-else-if="c.ws.scene === 'office'" :key="c.group" />
      <Lab v-else-if="c.labActive" :key="c.group" />
      <Report v-else-if="c.ws.scene === 'report'" :key="c.group" />
      <Workshop v-else-if="c.workActive" :key="c.group + c.workId" />
      <Assignment v-else :key="c.group" />
    </main>
    <div v-if="c.paused" class="pause-overlay">
      <div class="pause-control">
        <Pause /> 课堂暂停
        <button v-if="c.labActive" class="secondary" @click="c.explain">一级提示</button>
        <button v-if="c.workActive" class="secondary" @click="c.askAboutWork('lu')">一级提示</button>
        <button ref="resumeBtn" class="primary" data-testid="resume" @click="c.pause"><Play />继续</button>
      </div>
    </div>
    <div v-if="c.loading || c.switching || c.committing" class="busy-layer"><LoaderCircle class="spin" />{{ c.committing ? '正在保存决定' : '切换班级中' }}</div>
    <div v-if="c.note" role="status" class="toast"><CheckCheck />{{ c.note }}</div>
    <Panels v-if="c.panel" />
  </div>
</template>
