import test from 'node:test'
import assert from 'node:assert/strict'
import {
  COOP_EVIDENCE,
  ENV_CHECK_ITEMS,
  JUDGMENT_OPTIONS,
  LU_TUTORIAL_LINES,
  PEOPLE,
  PROLOGUE_BEATS,
  WAREHOUSE_EVIDENCE,
  buildSceneKey,
  containsSensitiveCredential,
  createHandoffReceipt,
  createInitialE01State,
  evaluateE01Handoff,
  formatReceiptText,
  getFirstNeighborMessage,
  neighborOf,
  relationLabel,
} from '../src/data/e01.ts'

test('双主角座位固定、邻座互换、首条私信署名准确，且不改变谁提出补发', () => {
  assert.equal(PEOPLE.chen.seat, 'A')
  assert.equal(PEOPLE.tang.seat, 'B')
  assert.equal(neighborOf('chen'), 'tang')
  assert.equal(neighborOf('tang'), 'chen')

  const dmChen = getFirstNeighborMessage('chen')
  assert.equal(dmChen.from, 'tang')
  assert.equal(dmChen.fromSeat, 'B')
  assert.equal(dmChen.text, '门的事儿，说好了啊。')

  const dmTang = getFirstNeighborMessage('tang')
  assert.equal(dmTang.from, 'chen')
  assert.equal(dmTang.fromSeat, 'A')
  assert.equal(dmTang.text, '门的事儿，说好了啊。')

  // 选角不改变谁提出补发：始终是陈一航说“五减三，补两箱”，唐悦反问“是同一单吗”
  const reshipLine = LU_TUTORIAL_LINES.find((l) => l.text.includes('五减三'))
  const questionLine = LU_TUTORIAL_LINES.find((l) => l.text.includes('同一单'))
  assert.equal(reshipLine?.who, 'chen')
  assert.equal(questionLine?.who, 'tang')

  // 关系标签随选角切换
  assert.equal(relationLabel('chen', 'chen'), '我 · A 桌')
  assert.equal(relationLabel('tang', 'chen'), '邻座 · B 桌')
  assert.equal(relationLabel('chen', 'tang'), '邻座 · A 桌')
  assert.equal(relationLabel('tang', 'tang'), '我 · B 桌')

  // 玻璃门保密约定由邻座说出
  const doorBeat = PROLOGUE_BEATS.find((b) => b.id === 'glass-door')!
  assert.equal(doorBeat.getLines('chen').at(-1)?.who, 'tang')
  assert.equal(doorBeat.getLines('tang').at(-1)?.who, 'chen')
})

test('两张纸单保留 5 箱 / 3 箱“本车已发完”和共同订单号缺失，且不提前揭示 E02 两位陈老师', () => {
  assert.ok(COOP_EVIDENCE.some((e) => e.value === '5 箱'))
  assert.ok(COOP_EVIDENCE.some((e) => e.label === '共同订单号' && e.value.includes('缺失')))
  assert.ok(WAREHOUSE_EVIDENCE.some((e) => e.value === '3 箱'))
  assert.ok(WAREHOUSE_EVIDENCE.some((e) => e.value === '本车已发完'))
  assert.ok(WAREHOUSE_EVIDENCE.some((e) => e.label === '共同订单号' && e.value.includes('缺失')))

  for (const hero of ['chen', 'tang'] as const) {
    for (const option of JUDGMENT_OPTIONS) {
      const followup = option.getFollowup(hero)
      assert.doesNotMatch(followup.text, /两位陈老师|确认有两位|同一天有两位/)
      assert.doesNotMatch(followup.tip, /两位陈老师|确认有两位|同一天有两位/)
    }
  }

  const completeOpt = JUDGMENT_OPTIONS.find((j) => j.id === 'complete')!
  assert.equal(completeOpt.getFollowup('chen').who, 'tang')
  assert.equal(completeOpt.getFollowup('tang').who, 'chen')
})

test('初始状态无预填答案，K002 环境核对栏全部默认待验，并识别敏感凭据提醒', () => {
  const state = createInitialE01State()
  assert.equal(state.fact, '')
  assert.equal(state.assumption, '')
  assert.equal(state.missingField, '')
  assert.deepEqual(state.questions, ['', '', ''])
  assert.equal(state.currentJudgment, null)
  assert.equal(state.circledEvidenceIds.length, 0)

  for (const item of ENV_CHECK_ITEMS) {
    assert.equal(state.envChecks[item.id].status, 'pending')
    assert.equal(state.envChecks[item.id].note, '')
  }

  assert.equal(containsSensitiveCredential('password=123456'), true)
  assert.equal(containsSensitiveCredential('PWD: secret'), true)
  assert.equal(containsSensitiveCredential('User Id=sa'), true)
  assert.equal(containsSensitiveCredential('SQL Server 2022 开发者版，机房人工确认'), false)
})

test('支持未完成收课、完整交接及防重复提交，且文本摘要不含评分', () => {
  const state = createInitialE01State()
  const first = createHandoffReceipt('A', 'chen', state)
  assert.equal(first.duplicate, false)
  assert.equal(first.receipt.status, 'incomplete')
  assert.ok(first.receipt.pendingItems.length > 0)
  state.receipts.unshift(first.receipt)

  // 相同内容重复提交被拦截
  const dup = createHandoffReceipt('A', 'chen', state)
  assert.equal(dup.duplicate, true)
  assert.equal(dup.receipt.id, first.receipt.id)

  // 填完核心内容后生成完整交接
  state.circledEvidenceIds = ['coop-qty', 'wh-remark', 'coop-no-id']
  state.initialJudgment = 'reship'
  state.currentJudgment = 'verify'
  state.fact = '合作社纸条记 5 箱，仓库登记记 3 箱且写本车已发完'
  state.assumption = '尚未证实两张纸条对应同一笔订单'
  state.missingField = '统一订单编号与分批发货批次号'
  state.questions = ['这两张纸是否属于同一笔单？', '还有无下一车待发？', '如何区分同名收货人？']

  const evalComplete = evaluateE01Handoff(state, 'chen')
  assert.equal(evalComplete.status, 'complete')
  assert.equal(evalComplete.pendingEnvCount, 4)

  const second = createHandoffReceipt('A', 'chen', state)
  assert.equal(second.duplicate, false)
  assert.equal(second.receipt.id, 2)
  assert.equal(second.receipt.status, 'complete')

  const exported = formatReceiptText(second.receipt)
  assert.match(exported, /已完成三问交接/)
  assert.match(exported, /待验/)
  assert.doesNotMatch(exported, /得分|分数|成绩/)
})

test('OfficeStage sceneKey 仅在切班、换视角或宿主切课版本变化时变更', () => {
  const base = buildSceneKey('A', 'chen', 0, 0)
  assert.equal(buildSceneKey('A', 'chen', 0, 0), base)
  assert.notEqual(buildSceneKey('B', 'chen', 0, 0), base)
  assert.notEqual(buildSceneKey('A', 'tang', 0, 0), base)
  assert.notEqual(buildSceneKey('A', 'chen', 1, 0), base)
  assert.notEqual(buildSceneKey('A', 'chen', 0, 1), base)
})
