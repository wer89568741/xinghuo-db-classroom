import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import {
  FICTIONAL_CLASSES,
  PEOPLE,
  createInitialE01State,
  type ClassId,
  type E01ClassState,
  type E01HandoffReceipt,
  type Hero,
  type HostLessonTarget,
} from '../data/e01.ts'

export interface HostEventRecord {
  id: number
  at: string
  classId: ClassId
  type: 'select-hero' | 'enter-computer' | 'leave-computer' | 'switch-lesson' | 'teacher-confirm'
  summary: string
}

export interface ClassBucket {
  hero: Hero | null
  e01: E01ClassState
  activeLesson: 'e01' | HostLessonTarget
  sceneVersion: number
}

function createBuckets(): Record<ClassId, ClassBucket> {
  return {
    A: { hero: null, e01: createInitialE01State(), activeLesson: 'e01', sceneVersion: 0 },
    B: { hero: null, e01: createInitialE01State(), activeLesson: 'e01', sceneVersion: 0 },
    C: { hero: null, e01: createInitialE01State(), activeLesson: 'e01', sceneVersion: 0 },
    D: { hero: null, e01: createInitialE01State(), activeLesson: 'e01', sceneVersion: 0 },
  }
}

export const usePreviewHost = defineStore('phase3-preview-host', () => {
  const buckets = ref<Record<ClassId, ClassBucket>>(createBuckets())
  const classId = ref<ClassId>('A')
  const paused = ref(false)
  const muted = ref(true)
  const reduced = ref(false)
  const panel = ref<'lessons' | 'classes' | 'history' | 'settings' | null>(null)
  const toast = ref('')
  const events = ref<HostEventRecord[]>([])

  let toastTimer: ReturnType<typeof setTimeout> | undefined
  let bell: AudioContext | undefined
  let eventSeq = 0

  const currentBucket = computed(() => buckets.value[classId.value])
  const hero = computed(() => currentBucket.value.hero)
  const e01State = computed(() => currentBucket.value.e01)
  const activeLesson = computed(() => currentBucket.value.activeLesson)
  const sceneVersion = computed(() => currentBucket.value.sceneVersion)
  const activeClassLabel = computed(() => `${classId.value} 班（虚构预览班）`)

  function notify(message: string) {
    toast.value = message
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => {
      toast.value = ''
    }, 3000)
  }

  // Non-verbal confirmation tone; strictly offline, zero speech synthesis.
  function chime() {
    if (muted.value || paused.value || typeof window === 'undefined' || !window.AudioContext) return
    try {
      const ctx = (bell ??= new AudioContext())
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.frequency.value = 620
      gain.gain.setValueAtTime(0.035, ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.12)
      osc.connect(gain).connect(ctx.destination)
      osc.start()
      osc.stop(ctx.currentTime + 0.12)
    } catch {
      /* Captions remain readable without audio hardware. */
    }
  }

  function stopSound() {
    if (bell) {
      void bell.close().catch(() => {})
      bell = undefined
    }
  }

  function logEvent(type: HostEventRecord['type'], summary: string) {
    events.value.unshift({
      id: ++eventSeq,
      at: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
      classId: classId.value,
      type,
      summary,
    })
    if (events.value.length > 60) events.value.pop()
  }

  function togglePause() {
    stopSound()
    panel.value = null
    paused.value = !paused.value
  }

  function toggleMute() {
    muted.value = !muted.value
    if (muted.value) {
      stopSound()
      notify('已静音，所有画面与字幕均可离线独立读懂')
    } else {
      chime()
      notify('已开启本机操作提示音（无联网配音）')
    }
  }

  function toggleReduced() {
    reduced.value = !reduced.value
    notify(reduced.value ? '已开启减少动态效果' : '已恢复常规过渡')
  }

  function switchClass(target: ClassId) {
    if (!FICTIONAL_CLASSES.includes(target)) return
    panel.value = null
    if (target === classId.value) return
    stopSound()
    paused.value = false
    classId.value = target
    notify(`已切换至 ${target} 班，原班现场已独立保留`)
  }

  function updateE01State(next: E01ClassState) {
    buckets.value[classId.value].e01 = next
  }

  function onSelectHero(payload: { hero: Hero; previousHero: Hero | null; jumpToPaper: boolean }) {
    const bucket = buckets.value[classId.value]
    bucket.hero = payload.hero
    chime()
    const label = `${PEOPLE[payload.hero].name}（${PEOPLE[payload.hero].seat} 桌）`
    logEvent(
      'select-hero',
      payload.previousHero
        ? `切换视角 ${PEOPLE[payload.previousHero].name} → ${label}`
        : `确认主角 ${label}${payload.jumpToPaper ? '（直进纸单）' : ''}`,
    )
    notify(`本班已确认主角：${label}`)
  }

  function onEnterComputer(payload: { hero: Hero; sceneKey: string }) {
    logEvent('enter-computer', `进入 ${PEOPLE[payload.hero].name}的电脑（sceneKey=${payload.sceneKey}）`)
  }

  function onLeaveComputer(payload: { hero: Hero; sceneKey: string }) {
    logEvent('leave-computer', `离开 ${PEOPLE[payload.hero].name}的电脑回办公室（sceneKey=${payload.sceneKey}）`)
  }

  function onSwitchLesson(payload: { lesson: HostLessonTarget }) {
    panel.value = null
    paused.value = false
    buckets.value[classId.value].activeLesson = payload.lesson
    logEvent('switch-lesson', `请求交还宿主处理课次：${payload.lesson.toUpperCase()}`)
  }

  function returnToE01() {
    panel.value = null
    paused.value = false
    const bucket = buckets.value[classId.value]
    if (bucket.activeLesson !== 'e01') {
      bucket.activeLesson = 'e01'
      bucket.sceneVersion++
      notify('已返回第 01 次课，OfficeStage 场景键已刷新')
    }
  }

  function onTeacherConfirm(receipt: E01HandoffReceipt) {
    chime()
    logEvent(
      'teacher-confirm',
      `许岚登记 #${receipt.id}（${receipt.status === 'complete' ? '已完成三问' : '未完成保留收课'} · ${PEOPLE[receipt.hero].name}）`,
    )
  }

  function switchHeroFromSettings(newHero: Hero) {
    const bucket = buckets.value[classId.value]
    const prev = bucket.hero
    if (prev === newHero) {
      panel.value = null
      return
    }
    bucket.hero = newHero
    panel.value = null
    chime()
    logEvent('select-hero', `教师设置切换视角 → ${PEOPLE[newHero].name}（${PEOPLE[newHero].seat} 桌）`)
    notify(`已切换视角为 ${PEOPLE[newHero].name}（${PEOPLE[newHero].seat} 桌），工单内容保留`)
  }

  function rewatchFromSettings() {
    const bucket = buckets.value[classId.value]
    bucket.activeLesson = 'e01'
    bucket.e01 = { ...bucket.e01, stage: 'prologue', prologueBeatIndex: 0 }
    panel.value = null
    notify('已从头重看序章，既有工单与交接记录不变')
  }

  function jumpDirectToPaper() {
    const bucket = buckets.value[classId.value]
    bucket.activeLesson = 'e01'
    panel.value = null
    if (!bucket.hero) {
      bucket.e01 = { ...bucket.e01, stage: 'prologue', prologueBeatIndex: 1 }
      notify('新班直进纸单前请先预览并确认本班主角')
      return
    }
    bucket.e01 = {
      ...bucket.e01,
      prologueCompleted: true,
      skippedPrologue: true,
      physicalSlipReceived: true,
      stage: 'desktop',
      desktopEntryCount: bucket.e01.desktopEntryCount + 1,
    }
  }

  return {
    buckets,
    classId,
    paused,
    muted,
    reduced,
    panel,
    toast,
    events,
    currentBucket,
    hero,
    e01State,
    activeLesson,
    sceneVersion,
    activeClassLabel,
    notify,
    togglePause,
    toggleMute,
    toggleReduced,
    switchClass,
    updateE01State,
    onSelectHero,
    onEnterComputer,
    onLeaveComputer,
    onSwitchLesson,
    returnToE01,
    onTeacherConfirm,
    switchHeroFromSettings,
    rewatchFromSettings,
    jumpDirectToPaper,
  }
})
