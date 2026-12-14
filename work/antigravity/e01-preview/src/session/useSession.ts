import { computed, ref, shallowReactive } from 'vue'
import { z } from 'zod'
import {
  ENV_CHECK_ITEMS,
  FICTIONAL_CLASSES,
  MODULE_VERSION,
  PROLOGUE_BEATS,
  cloneE01State,
  containsSensitiveCredential,
  createHandoffReceipt,
  createInitialE01State,
  type ClassId,
  type E01ClassState,
  type Hero,
} from '../../../phase3/src/data/e01.ts'

type Group = { hero: Hero | null; state: E01ClassState; line: number }
type Store = Pick<Storage, 'getItem' | 'setItem'>

const namespace = 'xinghuo:standalone:e01:v1:'
const activeKey = namespace + 'active'
const isSensitive = (text: string) =>
  containsSensitiveCredential(text) || /(?:密码|口令|密钥|令牌)\s*[:：=]/u.test(text)

// 将持久化边界限制为 E01 已知的演示字段。版本不符或缺少嵌套字段时，只回退该班。
const text = z.string().refine(value => !isSensitive(value))
const hero = z.enum(['chen', 'tang'])
const judgment = z.enum(['reship', 'complete', 'verify']).nullable()
const env = z.object({ status: z.enum(['pending', 'verified', 'unavailable']), note: text })
const answers = {
  initialJudgment: judgment, currentJudgment: judgment,
  fact: text, assumption: text, missingField: text, recheckNote: text,
  questions: z.tuple([text, text, text]),
  circledEvidenceIds: z.array(text),
  envChecks: z.object({ sqlServer: env, ssms: env, instance: env, connection: env }),
}
const receipt = z.object({
  ...answers,
  id: z.int().positive(), classId: z.enum(FICTIONAL_CLASSES), hero,
  submittedAt: text, seat: z.enum(['A', 'B']), status: z.enum(['complete', 'incomplete']),
  completedItems: z.array(text), pendingItems: z.array(text), fingerprint: text,
})
const snapshot = z.object({
  hero: hero.nullable(),
  line: z.int().nonnegative().catch(0),
  state: z.object({
    ...answers,
    version: z.literal(MODULE_VERSION), stage: z.enum(['prologue', 'office', 'desktop']),
    prologueBeatIndex: z.int().min(0).max(PROLOGUE_BEATS.length - 1),
    prologueCompleted: z.boolean(), skippedPrologue: z.boolean(), physicalSlipReceived: z.boolean(),
    attachmentOpened: z.boolean(), tutorialSeen: z.boolean(), desktopTab: z.enum(['ticket', 'env']),
    desktopEntryCount: z.int().nonnegative(), sceneGeneration: z.int().nonnegative(),
    lastFocusId: text.nullable(), receipts: z.array(receipt),
  }),
})

function fresh(): Group {
  return { hero: null, state: createInitialE01State(), line: 0 }
}

// 台词索引仅属于独立版序章，校验时按当前主角取本幕实际句数。
function acceptsLine({ state, hero }: Group, index: number) {
  if (state.stage !== 'prologue' || !Number.isInteger(index) || index < 0) return false
  const beat = PROLOGUE_BEATS[state.prologueBeatIndex]
  if (!beat || beat.isSelection || (beat.requiresHero && !hero)) return false
  return index < beat.getLines(hero).length
}

function browserStore() {
  try {
    return window.localStorage
  } catch {
    // file:// 及部分隐私模式下，连读取 localStorage 属性也会抛出异常。
    return null
  }
}

export function useSession(store: Store | null = browserStore()) {
  const classId = ref<ClassId>('A')
  const saved = ref(false)
  const groups = shallowReactive<Record<ClassId, Group>>({
    A: fresh(), B: fresh(), C: fresh(), D: fresh(),
  })
  const current = computed(() => groups[classId.value])
  const blocked = computed(() => {
    const s = current.value.state
    return [s.fact, s.assumption, s.missingField, s.recheckNote, ...s.questions,
      ...ENV_CHECK_ITEMS.map(item => s.envChecks[item.id].note)].some(isSensitive)
  })
  const unsaved = new Set<ClassId>()

  function choose(id: ClassId) {
    if (!FICTIONAL_CLASSES.includes(id)) return
    classId.value = id
    try {
      if (store && store.getItem(activeKey) !== id) store.setItem(activeKey, id)
      saved.value = Boolean(store) && !unsaved.has(id)
    } catch {
      saved.value = false
    }
  }

  if (store) {
    for (const id of FICTIONAL_CLASSES) {
      try {
        const raw = store.getItem(namespace + id)
        if (raw === null) continue
        const result = snapshot.safeParse(JSON.parse(raw))
        if (result.success && result.data.state.receipts.every(r => r.classId === id) &&
            (result.data.hero || (result.data.state.stage === 'prologue' && result.data.state.prologueBeatIndex < 2))) {
          const restored = result.data
          groups[id] = { ...restored, line: acceptsLine(restored, restored.line) ? restored.line : 0 }
        } else unsaved.add(id)
      } catch {
        unsaved.add(id)
      }
    }
    try {
      const active = store.getItem(activeKey)
      choose(FICTIONAL_CLASSES.find(id => active === id) ?? 'A')
    } catch {
      saved.value = false
    }
  }

  // 业务先在内存生效。拒写、超额或疑似凭据都保留上次安全快照。
  function commit(next: Group) {
    const id = classId.value
    groups[id] = next
    unsaved.add(id)
    saved.value = false
    if (blocked.value || !store) return
    try {
      const checked = snapshot.safeParse(next)
      if (!checked.success || !checked.data.state.receipts.every(r => r.classId === id)) return
      store.setItem(namespace + id, JSON.stringify(checked.data))
      unsaved.delete(id)
      choose(id)
    } catch {
      saved.value = false
    }
  }

  function selectHero(id: Hero) {
    if (id !== current.value.hero) commit({ ...current.value, hero: id, line: 0 })
  }

  function setLine(index: number) {
    const group = current.value
    if (index !== group.line && acceptsLine(group, index)) commit({ ...group, line: index })
  }

  function update(state: E01ClassState) {
    const group = current.value
    const sameBeat = state.stage === 'prologue' && group.state.stage === state.stage &&
      group.state.prologueBeatIndex === state.prologueBeatIndex
    commit({ hero: group.hero, state: cloneE01State(state), line: sameBeat ? group.line : 0 })
  }

  function reset() {
    commit(fresh())
  }

  function confirm(): 'duplicate' | 'complete' | 'partial' {
    const { hero: selected, state } = current.value
    if (!selected || blocked.value) return 'duplicate'
    const { duplicate, receipt } = createHandoffReceipt(classId.value, selected, state)
    if (duplicate) return 'duplicate'
    update({ ...state, receipts: [receipt, ...state.receipts] })
    return receipt.status === 'complete' ? 'complete' : 'partial'
  }

  return { classId, current, saved, blocked, choose, selectHero, setLine, update, reset, confirm }
}

