import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { cases, intro, VERSION, sides, type Group, type Hero, type Side, type Actor } from '../lesson/course.ts'
import { createE01HandoffReceipt, type E01HandoffReceipt } from '../lesson/e01.ts'
import { createE02HandoffReceipt, newE02Workspace, type E02HandoffReceipt } from '../lesson/e02.ts'
import { blankTrial, completedCases, currentRun, type Guess, type Run, type Scene } from '../lesson/state.ts'
import { startRun, startWorkshop } from '../lesson/runner.ts'
import {
  workshopInfo, blankSheet, activeRun, guidance, isMissingC, isPriceMistake, workPredictions, workFailure, prices,
  type WorkshopId, type WorkshopResult,
} from '../lesson/workshop.ts'
import { incomplete, type Reply } from '../lesson/engine.ts'
import { useArchive } from './archive.ts'
import { preference } from './preferences.ts'

type Panel = 'lessons' | 'classes' | 'settings' | 'viewpoint' | 'reset' | 'reference' | 'history' |
  'prediction' | 'hints' | 'detail' | 'change' | 'person' | 'ledger' | 'save' | 'checklist' | 'attempts' |
  'workReset' | 'workSource' | 'workHint' | 'workProof' | 'workPrediction' | 'workResult' | 'workRecord' | 'prerequisite' |
  'e01Record' | 'e02Record' | null
type Route = { scene: Scene; step: number; line: number }
type Destination = { scene: Scene } | { group: Group }
export const useClassroom = defineStore('classroom', () => {
  const archive = useArchive()
  const { ws, group, receipts, lastRecord } = archive
  const item = computed(() => cases[ws.value.step])
  const trial = computed(() => ws.value.trials[ws.value.step])
  const completed = computed(() => completedCases(ws.value))
  const panel = ref<Panel>(null)
  const actor = ref<Actor>('su')
  const zoom = ref<'editor' | 'results' | null>(null)
  const paused = ref(false)
  const quiet = ref(false)
  const showNames = ref(false)
  const muted = ref(preference('sound') !== 'on')
  const reduced = ref(matchMedia('(prefers-reduced-motion: reduce)').matches ||
    preference('motion') === 'off')
  const note = ref('')
  const hint = ref(0)
  const reaction = ref<number>()
  const editing = ref(false)
  const target = ref<Destination>()
  const returning = ref<'ledger' | 'attempts' | null>(null)
  const pending = ref<Side[]>([])
  const predicting = ref<Side[]>([])
  const detail = ref<Run>()
  const moving = ref(false)
  const switching = ref(false)
  const blocked = computed(() => paused.value || archive.loading.value || switching.value || moving.value || archive.committing.value)
  const talking = computed(() => ws.value.hero !== null && ws.value.line < intro.length)
  const labActive = computed(() => ws.value.scene === 'lab')
  const workActive = computed(() => ws.value.scene === 'price' || ws.value.scene === 'monthly')
  const workId = computed<WorkshopId>(() => ws.value.scene === 'price' ? 'price' : 'monthly')
  const sheet = computed(() => ws.value.workshop[workId.value])
  const editorDoc = computed(() => workActive.value ? sheet.value : trial.value)
  const workRun = computed(() => activeRun(sheet.value, workId.value))
  const workInfo = computed(() => workshopInfo[workId.value])
  const workOptions = computed(() => workPredictions(workId.value, sheet.value.sql))
  const workBusy = ref(false)
  const workHint = ref('')
  const workVoice = ref<'lu' | 'xu'>('lu')
  const workReceiptId = ref(0)
  const e01CanProject = ref(false)
  const e01Projecting = ref(false)
  const e01Detail = ref<E01HandoffReceipt>()
  const e02CanProject = ref(false)
  const e02Projecting = ref(false)
  const e02Detail = ref<E02HandoffReceipt>()
  const activeGroup = computed(() => group.value + ' 班')
  let trail: Route[] = []
  let cancelWorker: (() => void) | undefined
  let bell: AudioContext | undefined
  let camera: ReturnType<typeof setTimeout> | undefined
  let toast: ReturnType<typeof setTimeout> | undefined
  let response: ReturnType<typeof setTimeout> | undefined

  function notify(text: string) {
    note.value = text
    clearTimeout(toast)
    toast = setTimeout(() => { note.value = '' }, 3200)
  }

  // A local, non-verbal confirmation tone. No speech synthesis or network audio.
  function chime() {
    if (muted.value || quiet.value || paused.value || !window.AudioContext) return
    try {
      const ctx = bell ??= new AudioContext()
      const wave = ctx.createOscillator()
      const gain = ctx.createGain()
      wave.frequency.value = 620
      gain.gain.setValueAtTime(0.04, ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.13)
      wave.connect(gain).connect(ctx.destination)
      wave.start()
      wave.stop(ctx.currentTime + 0.13)
    } catch { /* Captions work without an audio device. */ }
  }
  function stopSound() {
    if (bell) void bell.close().catch(() => {})
    bell = undefined
  }
  watch(muted, v => {
    preference('sound', v ? 'off' : 'on')
    if (v) stopSound()
    else chime()
    notify(v ? '已静音，字幕保留' : '已开启操作提示音，角色使用字幕')
  })
  watch(reduced, v => preference('motion', v ? 'off' : 'on'))
  watch(quiet, v => {
    dismissResponse()
    hint.value = 0
    if (v) stopSound()
    notify(v ? '独立作答中，仅教师可给一级提示' : '已返回课堂讨论')
  })
  function dismissResponse() {
    clearTimeout(response)
    reaction.value = undefined
    workHint.value = ''
  }
  watch(panel, p => { if (p) dismissResponse() }, { flush: 'sync' })
  function cancel() {
    cancelWorker?.()
    dismissResponse()
    clearTimeout(camera)
    moving.value = false
  }
  function interrupt() {
    cancel()
    stopSound()
    hint.value = 0
    note.value = ''
    panel.value = null
    predicting.value = []
    detail.value = undefined
    e01Projecting.value = false
    e01Detail.value = undefined
    zoom.value = null
    lastRecord.value = undefined
  }
  function pause() {
    cancel()
    stopSound()
    panel.value = null
    hint.value = 0
    note.value = ''
    paused.value = !paused.value
  }
  function recordNode() {
    const { scene, line, step } = ws.value
    trail.push({ scene, line, step })
    if (trail.length > 50) trail.shift()
  }
  function go(scene: Scene, step = ws.value.step, remember = true) {
    if (scene === 'lab' && !ws.value.hero) {
      target.value = { scene }
      panel.value = 'viewpoint'
      return
    }
    if (remember && (ws.value.scene !== scene || ws.value.step !== step)) recordNode()
    interrupt()
    e01CanProject.value = false
    e02CanProject.value = false
    e02Projecting.value = false
    paused.value = false
    ws.value.scene = scene
    ws.value.step = step
    if (scene === 'lab' || scene === 'report') {
      ws.value.line = intro.length
      ws.value.briefDone = true
    }
    if (scene === 'assignment') quiet.value = false
  }
  function previous() {
    if (trail.length) {
      const prior = trail.pop()!
      go(prior.scene, prior.step, false)
      ws.value.line = prior.line
    } else if (labActive.value && ws.value.step > 0) go('lab', ws.value.step - 1, false)
    else if (ws.value.scene !== 'office') go('office', ws.value.step, false)
    else if (ws.value.line > 0) ws.value.line--
  }
  function choose(hero: Hero, jump = false) {
    const prev = ws.value.hero
    const wasSet = !!prev
    ws.value.hero = hero
    panel.value = null
    if (!wasSet) ws.value.line = 0
    if (prev !== hero) {
      ws.value.e01.line = 0
      if (wasSet) ws.value.e01.desktopEntryCount = 0
    }
    if (jump) go('lab')
    target.value = undefined
    chime()
  }
  async function confirmE01() {
    if (archive.committing.value || blocked.value) return
    if (archive.e01Blocked.value) {
      notify('请清除疑似凭据后再交接')
      return
    }
    if (!ws.value.hero) {
      notify('请先确认本班主角。')
      return
    }
    const { duplicate, receipt } = createE01HandoffReceipt(
      group.value, ws.value.hero, ws.value.e01, archive.e01Receipts.value,
    )
    if (duplicate) {
      notify('这份记录已交接')
      return
    }
    if (await archive.confirm(undefined, undefined, true)) {
      chime()
      notify(receipt.status === 'complete' ? '许岚已收到本班的三个问题' : '已记下本班进度，下次可继续补充')
    } else panel.value = 'save'
  }
  function rewatchE01() {
    interrupt()
    paused.value = false
    ws.value.scene = 'e01'
    ws.value.e01.stage = 'prologue'
    ws.value.e01.prologueBeatIndex = 0
    ws.value.e01.line = 0
    ws.value.e01.sceneGeneration++
  }
  async function confirmE02() {
    if (archive.committing.value || blocked.value) return
    if (archive.e02Blocked.value) {
      notify('请清除疑似凭据后再记录')
      return
    }
    const { duplicate, receipt } = createE02HandoffReceipt(
      group.value, ws.value.hero, ws.value.e02, archive.e02Receipts.value,
    )
    if (duplicate) {
      notify('这份记录已保存')
      return
    }
    if (await archive.confirm(undefined, undefined, undefined, true)) {
      chime()
      notify(receipt.status === 'complete' ? '已记录本班三类问题与 DBMS 说明' : '已记下当前进度，可继续补充')
    } else panel.value = 'save'
  }
  function resetE02() {
    interrupt()
    e02Projecting.value = false
    ws.value.e02 = newE02Workspace()
    notify('已复位第 02 次课草稿，历史确认记录保留')
  }
  function advanceIntro() {
    if (blocked.value) return
    if (!talking.value) return enter()
    if (ws.value.line === intro.length - 1) return enter()
    recordNode()
    ws.value.line++
  }
  function enter(skip = false) {
    if (paused.value || (moving.value && !skip)) return
    if (!ws.value.hero) return go('lab')
    if (skip || reduced.value) return go('lab')
    moving.value = true
    camera = setTimeout(() => go('lab'), 810)
  }
  function showPerson(id: Actor) {
    if (blocked.value) return
    actor.value = id
    panel.value = 'person'
  }
  function resetTrial() {
    interrupt()
    ws.value.trials[ws.value.step] = blankTrial(item.value)
    notify('已恢复本题起点，其他题和已确认记录不变')
  }
  function edit(sql: string) {
    const t = editorDoc.value
    if (t.sql === sql) return true
    if (pending.value.length || workBusy.value || blocked.value) return false
    if (sql.length > 4096 || sql.includes('\0')) {
      notify('请使用 4096 字以内的 SQL。本次粘贴已撤销。')
      return false
    }
    dismissResponse()
    t.sql = sql
    t.revision++
    if ('predictions' in t) t.predictions = { plain: null, guarded: null }
    else {
      t.prediction = ''
      t.zero = []
      t.soldDenominator = ''
      t.allDenominator = ''
      t.explanation = ''
    }
    hint.value = 0
    return true
  }
  function restoreSQL() {
    if (workActive.value) {
      if (edit(workInfo.value.initial)) sheet.value.start = sheet.value.end = 0
      return
    }
    edit(item.value.sql)
    const { start, end } = blankTrial(item.value)
    Object.assign(trial.value, { start, end })
  }
  function focusedRun() {
    if (panel.value) return
    if (workActive.value) runWork()
    else run([trial.value.focusSide])
  }
  function runWork() {
    if (blocked.value || workBusy.value || !workActive.value) return
    const s = sheet.value
    if (!s.sql.trim()) return notify('请先输入 SQL。')
    if (!workOptions.value.includes(s.prediction)) { panel.value = 'workPrediction'; return }
    const lesson = workId.value
    const input = { lesson, sql: s.sql, prices: [...s.currentPrices] }
    const id = ++s.serial
    const revision = s.revision
    const prediction = s.prediction
    dismissResponse()
    panel.value = null
    hint.value = 0
    workBusy.value = true
    function receive(result: WorkshopResult) {
      workBusy.value = false
      cancelWorker = undefined
      if (sheet.value !== s || revision !== s.revision || s.serial !== id || !workActive.value) return
      s.run = { id, lesson, sql: input.sql, revision, prediction, result, version: workshopInfo[lesson].version }
      if (lesson === 'price' && result.status === 'ok' && result.after) {
        s.currentPrices = result.after
        if (result.affected === null) s.preview = s.run
      }
      if (lesson === 'monthly' && isMissingC(s.run)) s.preserved = s.run
      if (lesson === 'price' && isPriceMistake(s.run)) s.preserved = s.run
      archive.recordAttempt(s.run)
      if (result.status === 'ok' && !quiet.value && !panel.value && !paused.value) {
        response = setTimeout(() => {
          if (sheet.value === s && workActive.value && workRun.value?.id === id && !panel.value && !blocked.value && !quiet.value)
            reaction.value = id
        }, 400)
      }
      void archive.flush()
    }
    try { cancelWorker = startWorkshop(input, receive) }
    catch { receive(workFailure('failed', '无法启动课包里的 SQL 引擎。')) }
  }
  function resetWork() {
    const lesson = workId.value
    interrupt()
    const old = sheet.value
    const next = blankSheet(lesson)
    next.serial = old.serial
    next.revision = old.revision + 1
    if (lesson === 'price') {
      next.preserved = old.preserved
      if (old.preserved) next.sql = 'SELECT ProductID, Price\nFROM Product;'
    }
    ws.value.workshop[lesson] = next
    notify(lesson === 'price' ? '已恢复三款原价 ' + prices.join('、') + ' 元，已确认记录保留' : '已恢复原始月报，已确认记录保留')
  }
  function askAboutWork(who: 'lu' | 'xu') {
    dismissResponse()
    workVoice.value = who
    const r = workRun.value
    const message = who === 'lu'
      ? guidance(workId.value, r)[0]
      : !r || r.result.status !== 'ok' ? '本轮还没有可核对的结果。你们准备拿什么作证？'
        : workId.value === 'price' ? '你能证明另外两款的价格没动吗？'
        : '县里要联系还没卖出货的合作社。只给平均数，能知道该联系谁吗？'
    const source = sheet.value
    const revision = source.revision
    panel.value = 'workHint'
    hint.value = 1
    if (quiet.value || paused.value) { workHint.value = message; return }
    response = setTimeout(() => {
      if (panel.value === 'workHint' && source === sheet.value && source.revision === revision &&
          r?.id === workRun.value?.id && !workBusy.value && !paused.value) workHint.value = message
    }, 300)
  }
  async function signWork() {
    if (workBusy.value || blocked.value || !workActive.value) return
    if (await archive.confirm(undefined, { lesson: workId.value })) {
      workReceiptId.value = archive.records.value[0].id
      panel.value = 'workRecord'
      chime()
    } else panel.value = 'save'
  }
  function guess(side: Side, value: Guess) {
    const t = trial.value
    t.predictions[side] = value
    t.focusSide = side
  }
  function run(requested: Side[] = [...sides]) {
    if (pending.value.length || blocked.value) return
    const t = trial.value
    const sample = item.value
    if (!t.sql.trim() || t.sql.length > 4096) return notify('请输入一条不超过 4096 字的 SQL。')
    if (requested.some(s => !t.predictions[s])) {
      predicting.value = requested
      panel.value = 'prediction'
      return
    }
    panel.value = null
    hint.value = 0
    detail.value = undefined
    dismissResponse()
    const ids = { plain: 0, guarded: 0 }
    const inputSql = t.sql
    const revision = t.revision
    const predictions = { ...t.predictions }
    pending.value = [...requested]
    for (const s of requested) {
      ids[s] = ++ws.value.serial
      t.runs[s] = null
    }
    function receive({ side, result }: Reply) {
      if (trial.value !== t || t.revision !== revision || !pending.value.includes(side)) return
      pending.value = pending.value.filter(s => s !== side)
      const attempt: Run = { id: ids[side], inputSql, sample: sample.id, result,
        guess: predictions[side]!, revision, side, version: VERSION }
      t.runs[side] = attempt
      archive.recordAttempt(attempt)
      t.focusSide = side
    }
    function finish() {
      pending.value = []
      cancelWorker = undefined
      void archive.flush()
      // A reaction belongs only to the live run. Reopening a case restores facts, never queued speech.
      const last = requested.at(-1)
      if (!last || !currentRun(t, last)?.result.actual || quiet.value || panel.value) return
      response = setTimeout(() => {
        if (trial.value === t && t.revision === revision && labActive.value &&
            !blocked.value && !pending.value.length && !panel.value && !quiet.value) reaction.value = ids[last]
      }, 360)
    }
    try { cancelWorker = startRun({ sql: inputSql, kind: sample.kind, sides: [...requested] }, receive, finish) }
    catch {
      for (const side of requested) receive({ side, result: incomplete('failed', '无法启动沙盒，请检查教师机浏览器。') })
      finish()
    }
  }
  function inspectRun(row: Run) {
    detail.value = row
    returning.value = panel.value === 'ledger' || panel.value === 'attempts' ? panel.value : null
    panel.value = 'detail'
  }
  function explain() {
    const t = trial.value
    const hasRead = sides.some(s => currentRun(t, s)?.result.actual)
    const ceiling = quiet.value || paused.value || !hasRead ? 1 : 3
    hint.value = Math.max(1, Math.min(ceiling, hint.value))
    panel.value = 'hints'
  }
  async function switchTo(dest: Destination) {
    if (switching.value || archive.committing.value) return
    interrupt()
    target.value = undefined
    if ('group' in dest) {
      if (dest.group === group.value) return
      switching.value = true
      try {
        if (!await archive.flush()) { panel.value = 'save'; return }
        if (await archive.getGroup(dest.group)) {
          trail = []
          quiet.value = false
          paused.value = false
          notify('已切换至 ' + activeGroup.value)
        } else panel.value = 'save'
      } finally { switching.value = false }
    } else go(dest.scene)
  }
  function requestSwitch(dest: Destination) {
    if ((workActive.value && (workBusy.value || sheet.value.run || sheet.value.revision || sheet.value.prediction || sheet.value.explanation)) ||
        (labActive.value || ws.value.scene === 'report') &&
        (pending.value.length || ws.value.notes || ws.value.proposal.attachment || ws.value.proposal.scope ||
          ws.value.trials.some(t => t.revision || sides.some(s => t.runs[s] || t.predictions[s])))) {
      target.value = dest
      panel.value = 'change'
    } else void switchTo(dest)
  }
  async function reload() {
    interrupt()
    if (await archive.getGroup(group.value)) {
      trail = []
      paused.value = false
    }
  }
  const lastReceipt = computed(() => receipts.value.find(r => r.id === lastRecord.value))
  return {
    ...archive, item, trial, panel, actor, zoom, paused, quiet, showNames, muted, reduced, note, hint, target, reaction,
    editorDoc, focusedRun, workActive, workId, workInfo, workBusy, workRun, workHint, workVoice, sheet,
    runWork, resetWork, askAboutWork, signWork, workReceiptId, workOptions,
    e01CanProject, e01Projecting, e01Detail, confirmE01, rewatchE01,
    e02CanProject, e02Projecting, e02Detail, confirmE02, resetE02,
    activeGroup, pending, moving, predicting, detail, editing, blocked, switching, talking, labActive, completed, returning,
    lastReceipt, notify, chime, pause, previous, go, choose, advanceIntro, enter, showPerson, resetTrial,
    edit, restoreSQL, guess, run, cancel, inspectRun, explain, requestSwitch, switchTo, reload,
  }
})
