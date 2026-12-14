import assert from 'node:assert/strict'
import test from 'node:test'
import { cloneE01State, createInitialE01State } from '../../../phase3/src/data/e01.ts'
import { useSession } from './useSession.ts'

function memoryStore() {
  const data = new Map<string, string>()
  return {
    data,
    writes: 0,
    unavailable: false,
    getItem(key: string) {
      return data.get(key) ?? null
    },
    setItem(key: string, value: string) {
      if (this.unavailable) throw Error('模拟存储不可用')
      this.writes++
      data.set(key, value)
    },
  }
}

test('分班、选角、刷新后保留首课进度，复位只影响当前演示班', () => {
  const store = memoryStore()
  const session = useSession(store)
  assert.equal(session.classId.value, 'A')
  const a = createInitialE01State()
  a.prologueBeatIndex = 1
  session.update(a)
  session.selectHero('chen')
  assert.deepEqual(session.current.value.state, a)
  a.stage = 'desktop'
  a.prologueCompleted = a.attachmentOpened = a.physicalSlipReceived = true
  a.desktopEntryCount = 1
  a.circledEvidenceIds.push('coop-qty')
  a.questions[1] = '合成问题'
  a.envChecks.ssms.status = 'unavailable'
  session.update(a)
  session.choose('B')
  session.selectHero('tang')
  session.update({ ...createInitialE01State(), stage: 'office' })
  const next = useSession(store)
  assert.equal(next.classId.value, 'B')
  assert.equal(next.current.value.hero, 'tang')
  assert.equal(next.current.value.state.stage, 'office')
  next.reset()
  assert.deepEqual(useSession(store).current.value, { hero: null, state: createInitialE01State(), line: 0 })
  for (const id of ['C', 'D'] as const) {
    next.choose(id)
    assert.equal(next.current.value.hero, null)
  }
  next.choose('A')
  assert.deepEqual(next.current.value, { hero: 'chen', state: a, line: 0 })
  assert.ok([...store.data.keys()].every(key => key.startsWith('xinghuo:standalone:e01:v1:')))
})

test('刷新和切班保留序章具体台词，换幕、换角、换阶段、复位后回首句', () => {
  const store = memoryStore()
  const session = useSession(store)
  session.setLine(2)
  session.choose('B')
  session.selectHero('tang')
  session.update({ ...createInitialE01State(), prologueBeatIndex: 2 })
  session.setLine(3)
  session.update({ ...session.current.value.state, sceneGeneration: 1 })
  const restored = useSession(store)
  assert.equal(restored.classId.value, 'B')
  assert.equal(restored.current.value.line, 3)
  restored.choose('A')
  assert.equal(restored.current.value.line, 2)
  restored.choose('B')
  assert.equal(restored.current.value.line, 3)
  restored.selectHero('chen')
  assert.equal(restored.current.value.line, 0)
  restored.setLine(2)
  restored.selectHero('chen')
  assert.equal(restored.current.value.line, 2)
  restored.update({ ...restored.current.value.state, prologueBeatIndex: 4 })
  assert.equal(restored.current.value.line, 0)
  restored.setLine(4)
  assert.equal(restored.current.value.line, 4)
  restored.update({ ...restored.current.value.state, stage: 'office' })
  assert.equal(restored.current.value.line, 0)
  restored.update({ ...restored.current.value.state, stage: 'prologue' })
  restored.setLine(2)
  restored.reset()
  assert.equal(useSession(store).current.value.line, 0)
})

test('按主角、幕次校验台词索引，重复、越界、选角和非序章不写存储', () => {
  const store = memoryStore()
  const session = useSession(store)
  session.selectHero('chen')
  session.update({ ...createInitialE01State(), prologueBeatIndex: 2 })
  session.setLine(1)
  const writes = store.writes
  for (const invalid of [1, -1, 1.5, 3, NaN, Infinity]) session.setLine(invalid)
  assert.equal(session.current.value.line, 1)
  assert.equal(store.writes, writes)
  session.setLine(0)
  assert.equal(store.writes, writes + 1)
  assert.equal(useSession(store).current.value.line, 0)
  assert.equal(store.writes, writes + 1)
  for (const stage of ['prologue', 'office', 'desktop'] as const) {
    session.update({ ...session.current.value.state, stage, prologueBeatIndex: stage === 'prologue' ? 1 : 4 })
    const before = store.writes
    session.setLine(1)
    assert.equal(session.current.value.line, 0)
    assert.equal(store.writes, before)
  }
})

test('旧快照、损坏的台词索引及非序章残留的行号回到首句，保留其他进度', () => {
  const store = memoryStore()
  const session = useSession(store)
  session.selectHero('chen')
  const key = [...store.data.keys()].find(key => key.endsWith(':A'))!
  const state = { ...createInitialE01State(), prologueBeatIndex: 2, fact: '演示记录' }
  for (const line of [undefined, '错', -1, 3, 1.5]) {
    store.data.set(key, JSON.stringify({ hero: 'chen', state, line }))
    assert.deepEqual(useSession(store).current.value, { hero: 'chen', state, line: 0 })
  }
  const office = { ...state, stage: 'office' }
  store.data.set(key, JSON.stringify({ hero: 'chen', state: office, line: 1 }))
  assert.deepEqual(useSession(store).current.value, { hero: 'chen', state: office, line: 0 })
})

test('按公用指纹去重，保留未完成交接与后续三问，刷新后仍可识别重复提交', () => {
  const store = memoryStore()
  const session = useSession(store)
  session.selectHero('chen')
  assert.equal(session.confirm(), 'partial')
  assert.equal(session.confirm(), 'duplicate')
  const draft = cloneE01State(session.current.value.state)
  draft.currentJudgment = 'verify'
  draft.fact = '事实演示'
  draft.assumption = '假设演示'
  draft.missingField = '字段演示'
  draft.questions = ['问题一', '问题二', '问题三']
  session.update(draft)
  assert.equal(session.confirm(), 'complete')
  const restored = useSession(store)
  assert.equal(restored.confirm(), 'duplicate')
  const history = restored.current.value.state.receipts
  assert.deepEqual(history.map(item => item.status), ['complete', 'incomplete'])
  assert.equal(history[1].questions[1], '')
  restored.choose('D')
  assert.equal(restored.current.value.state.receipts.length, 0)
})

test('损坏 JSON 和缺少嵌套属性的班级独立回退，不清空其他班', () => {
  const store = memoryStore()
  const original = useSession(store)
  original.selectHero('chen')
  original.choose('D')
  original.selectHero('tang')
  const a = [...store.data.keys()].find(key => key.endsWith(':A'))!
  const valid = JSON.parse(store.data.get(a)!)
  for (const broken of ['{', JSON.stringify({ ...valid, state: { ...valid.state, envChecks: {} } })]) {
    original.choose('D')
    store.data.set(a, broken)
    const session = useSession(store)
    assert.equal(session.current.value.hero, 'tang')
    session.choose('A')
    assert.equal(session.saved.value, false)
    assert.equal(session.current.value.hero, null)
    assert.equal(store.data.get(a), broken)
    session.reset()
    assert.equal(session.saved.value, true)
  }
})

test('禁用存储或写入超额不打断交互，恢复后可落盘', () => {
  const store = memoryStore()
  store.unavailable = true
  for (const backend of [null, store, { ...store, getItem: () => { throw Error('禁读') } }]) {
    const session = useSession(backend)
    session.selectHero('tang')
    session.update({ ...createInitialE01State(), fact: '演示' })
    session.choose('C')
    session.choose('A')
    assert.equal(session.current.value.state.fact, '演示')
    assert.equal(session.saved.value, false)
  }
  const session = useSession(store)
  store.unavailable = false
  session.selectHero('chen')
  assert.equal(session.saved.value, true)
  assert.equal(useSession(store).current.value.hero, 'chen')
})

test('疑似凭据不进入存档或交接，清除后可保存', () => {
  const store = memoryStore()
  const session = useSession(store)
  session.selectHero('tang')
  const initial = [...store.data.entries()]
  const state = createInitialE01State()
  state.envChecks.connection.note = 'PWD='
  session.update(state)
  assert.equal(session.blocked.value, true)
  assert.equal(session.saved.value, false)
  session.confirm()
  assert.equal(session.current.value.state.receipts.length, 0)
  assert.deepEqual([...store.data.entries()], initial)
  state.envChecks.connection.note = ''
  state.questions[0] = '口令：'
  session.update(state)
  assert.equal(session.blocked.value, true)
  state.questions[0] = ''
  session.update(state)
  assert.equal(session.blocked.value, false)
  assert.equal(session.saved.value, true)
})

