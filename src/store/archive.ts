import { computed, ref, watch } from 'vue'
import { GROUPS, type Group } from '../lesson/course.ts'
import { isE01Blocked, normalizeE01Workspace, type E01HandoffReceipt } from '../lesson/e01.ts'
import { isE02Blocked, normalizeE02Workspace, type E02HandoffReceipt } from '../lesson/e02.ts'
import { emptyProposal, newWorkspace, type ClassData, type Decision, type Receipt, type Run } from '../lesson/state.ts'
import { preference } from './preferences.ts'
import type { WorkDecision, WorkReceipt, WorkRun, WorkshopId } from '../lesson/workshop.ts'

const CREDENTIAL_FAULT = '当前内容包含疑似账号、密码、口令或密钥，已拦截保存。请清除后再存档。'
const last = preference('group') as Group
export function useArchive() {
  const group = ref<Group>(GROUPS.includes(last) ? last : 'A')
  const ws = ref(newWorkspace())
  const receipts = ref<Receipt[]>([])
  const records = ref<WorkReceipt[]>([])
  const e01Receipts = ref<E01HandoffReceipt[]>([])
  const e02Receipts = ref<E02HandoffReceipt[]>([])
  const lastRecord = ref<number>()
  const attempts: (Run | WorkRun)[] = []
  const ready = ref(false)
  const loading = ref(false)
  const committing = ref(false)
  const conflict = ref(false)
  const fault = ref('')
  const dirty = ref(false)
  const saving = ref(false)
  let revision = 0
  let changed = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let queue = Promise.resolve(true)
  const url = computed(() => '/api/classes/' + group.value)
  const e01Blocked = computed(() => isE01Blocked(ws.value.e01))
  const e02Blocked = computed(() => isE02Blocked(ws.value.e02))
  const credBlocked = computed(() => e01Blocked.value || e02Blocked.value)
  const saveLabel = computed(() =>
    credBlocked.value ? '未保存（疑似凭据）' : fault.value ? '保存异常' : saving.value || dirty.value ? '正在保存' : '已保存',
  )

  async function getGroup(code: Group) {
    if (loading.value) return false
    loading.value = true
    try {
      const res = await fetch('/api/classes/' + code, { cache: 'no-store', signal: AbortSignal.timeout(5000) })
      if (!res.ok) throw new Error()
      const data: ClassData = await res.json()
      data.workspace.e01 = normalizeE01Workspace(data.workspace.e01, data.workspace.hero)
      data.workspace.e02 = normalizeE02Workspace(data.workspace.e02)
      group.value = code
      preference('group', code)
      revision = data.revision
      ws.value = data.workspace
      receipts.value = data.receipts
      records.value = data.records ?? []
      e01Receipts.value = data.e01Receipts ?? []
      e02Receipts.value = data.e02Receipts ?? []
      lastRecord.value = data.confirmed
      attempts.length = 0
      changed = 0
      dirty.value = false
      fault.value = ''
      conflict.value = false
      ready.value = true
      return true
    } catch {
      fault.value = '无法读取班级记录。请确认教师机服务正在运行，再重试。'
      return false
    } finally {
      loading.value = false
    }
  }

  async function save(decision?: Decision, workshop?: WorkDecision, e01Handoff?: boolean, e02Handoff?: boolean) {
    if (conflict.value || !ready.value || loading.value) return false
    if (credBlocked.value) {
      fault.value = CREDENTIAL_FAULT
      return false
    }
    if (!dirty.value && !decision && !workshop && !e01Handoff && !e02Handoff && !attempts.length) return true
    const snap = changed
    const endpoint = url.value
    const batch = attempts.slice(0, 8)
    const body = JSON.stringify({ revision, workspace: ws.value, decision, workshop, e01Handoff, e02Handoff, attempts: batch })
    saving.value = true
    try {
      const res = await fetch(endpoint, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body,
        keepalive: new Blob([body]).size < 60000, signal: AbortSignal.timeout(5000),
      })
      const data = await res.json()
      if (!res.ok) {
        conflict.value = res.status === 409
        fault.value = data.error ?? '保存失败。请保留本页再试。'
        return false
      }
      if (url.value !== endpoint) return false
      revision = data.revision
      attempts.splice(0, batch.length)
      if (data.workReceipt) records.value = [data.workReceipt, ...records.value].slice(0, 20)
      if (data.e01Receipt) e01Receipts.value = [data.e01Receipt, ...e01Receipts.value].slice(0, 20)
      if (data.e02Receipt) {
        e02Receipts.value = [data.e02Receipt, ...e02Receipts.value].slice(0, 20)
        loading.value = true
        ws.value.e02.epilogueUnlocked = true
        loading.value = false
      }
      if (data.receipt) {
        receipts.value = [data.receipt, ...receipts.value].slice(0, 20)
        lastRecord.value = data.receipt.id
        // The server consumed this proposal, so it cannot silently become a later decision.
        loading.value = true
        ws.value.proposal = emptyProposal()
        loading.value = false
      }
      if (changed === snap && !attempts.length) dirty.value = false
      fault.value = ''
      return true
    } catch {
      fault.value = '暂时无法存档。现场还在本页，请保留窗口并重试。'
      return false
    } finally {
      saving.value = false
    }
  }
  function flush(decision?: Decision, workshop?: WorkDecision, e01Handoff?: boolean, e02Handoff?: boolean) {
    clearTimeout(timer)
    queue = queue.then(async () => {
      while (attempts.length > 8) {
        if (!await save()) return false
      }
      return save(decision, workshop, e01Handoff, e02Handoff)
    })
    return queue
  }
  function recordAttempt(entry: Run | WorkRun) {
    attempts.push(entry)
    dirty.value = true
  }
  async function readAttempts(lesson?: WorkshopId, before?: number): Promise<{ runs: (Run | WorkRun)[]; more: boolean }> {
    const endpoint = url.value
    if (!await flush()) throw new Error('请先恢复本机存档。')
    const params = new URLSearchParams()
    if (lesson) params.set('lesson', lesson)
    if (before) params.set('before', String(before))
    const res = await fetch(endpoint + '/attempts?' + params, {
      cache: 'no-store', signal: AbortSignal.timeout(5000),
    })
    if (!res.ok || endpoint !== url.value) throw new Error('读取实验记录失败。')
    return res.json()
  }
  async function confirm(decision?: Decision, workshop?: WorkDecision, e01Handoff?: boolean, e02Handoff?: boolean) {
    if (committing.value) return false
    committing.value = true
    try { return await flush(decision, workshop, e01Handoff, e02Handoff) } finally { committing.value = false }
  }
  watch(credBlocked, blocked => {
    if (blocked) {
      fault.value = CREDENTIAL_FAULT
    } else if (fault.value === CREDENTIAL_FAULT) {
      fault.value = ''
      if (ready.value && !loading.value) {
        dirty.value = true
        clearTimeout(timer)
        timer = setTimeout(() => void flush(), 180)
      }
    }
  }, { flush: 'sync' })
  watch(ws, () => {
    if (!ready.value || loading.value) return
    changed++
    dirty.value = true
    clearTimeout(timer)
    timer = setTimeout(() => void flush(), 180)
  }, { deep: true, flush: 'sync' })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && dirty.value) void flush()
  })
  window.addEventListener('beforeunload', e => {
    if (dirty.value || committing.value) {
      void flush()
      e.preventDefault()
      e.returnValue = true
    }
  })
  return {
    ws, group, receipts, records, e01Receipts, e02Receipts, e01Blocked, e02Blocked, credBlocked,
    ready, loading, committing, fault, conflict, saveLabel, dirty,
    flush, getGroup, confirm, recordAttempt, readAttempts, lastRecord,
  }
}
