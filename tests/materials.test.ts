import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  courseCode, findMaterials, lessonTopics, materialScope, materialVersion,
  practice, prerequisites, type Material,
} from '../src/lesson/materials.ts'
import { PACKAGE_VERSION } from '../src/lesson/workshop.ts'

test('试讲材料沿用课程映射中的节、工单与 K 号，实验五另行回顾第 15 次课', () => {
  const file = new URL('../docs/星火数科_启动评审/课程与工单映射.json', import.meta.url)
  const map: {
    courseCode: string
    modules: { sections: { section: string; ticket: string; points: { id: string; name: string }[] }[] }[]
    sessions: { session: number; sections: string[]; tickets: string[] }[]
  } = JSON.parse(readFileSync(file, 'utf8'))
  const sections = map.modules.flatMap(m => m.sections)
  assert.equal(courseCode, map.courseCode)
  assert.equal(materialVersion, 'class-' + PACKAGE_VERSION)
  for (const [lesson, ticket, sessions] of [
    ['assignment', '04', [10]],
    ['price', '05', [12, 12]],
    ['monthly', '06', [17, 15, 15]],
  ] as const) {
    const cards = findMaterials(lessonTopics[lesson])
    assert.deepEqual(cards.map(c => c.id), lessonTopics[lesson])
    assert.equal(cards.length, sessions.length)
    for (const [index, card] of cards.entries()) {
      const section = sections.find(s => s.points.some(p => p.id === card.id))
      const session = map.sessions.find(s => s.session === sessions[index])
      assert.ok(section && session)
      assert.ok(session.sections.includes(section.section))
      assert.ok(session.tickets.includes(ticket))
      assert.equal(section.ticket, ticket)
      assert.equal(card.title, section.points.find(p => p.id === card.id)?.name)
      assert.ok(card.source.startsWith(section.section + ' · '))
      assert.equal(card.course, courseCode)
      assert.equal(card.version, materialVersion)
      assert.equal(card.visibility, 'public')
      assert.equal(card.review, materialScope)
    }
  }
})

test('同一题只返回本版题面副本，草稿、教师项、改稿和附加字段均不可见', () => {
  const ids = lessonTopics.assignment
  const [card] = findMaterials(ids)
  const blocked: Material[] = [
    { ...card, visibility: 'draft' }, { ...card, visibility: 'teacher' },
    { ...card, course: 'other' }, { ...card, version: 'previous' },
    { ...card, source: '' }, { ...card, review: undefined },
    { ...card, title: '同号异题' }, { ...card, content: '未审变更' },
  ]
  assert.deepEqual(findMaterials(ids, []), [])
  assert.deepEqual(findMaterials(ids, blocked), [])
  const extra = { ...card, internal: '测试用隐藏字段' }
  const result = findMaterials(ids, [...blocked, extra, card, ...findMaterials(lessonTopics.monthly)])
  assert.deepEqual(result, [card])
  result[0].content = '本地临时修改'
  assert.deepEqual(findMaterials(ids), [card])
})

test('请求和候选同时改成另一课程或旧版本时，也不能扩大展示范围', () => {
  const ids = lessonTopics.monthly
  for (const [course, version] of [['other', materialVersion], [courseCode, 'previous']]) {
    const catalog = findMaterials(ids).map(c => ({ ...c, course, version }))
    assert.deepEqual(findMaterials(ids, catalog, course, version), [])
    assert.deepEqual(prerequisites('K090', true, catalog, course, version), [])
  }
})

test('教师确认后从 K090 回查 K089，不受排序影响。K175 的练习关联不产生先修关系', () => {
  const cards = findMaterials(lessonTopics.monthly).reverse()
  assert.deepEqual(prerequisites('K090', false, cards), [])
  const [prior] = prerequisites('K090', true, cards)
  assert.equal(prior.id, 'K089')
  assert.equal(prior.from, 'K089')
  assert.equal(prior.to, 'K090')
  assert.equal(prior.type, 'prerequisite')
  assert.equal(prior.confirmed, true)
  assert.ok(prior.reason && prior.source && prior.materialSource)
  assert.equal(prior.course, courseCode)
  assert.equal(prior.version, materialVersion)
  assert.deepEqual(prerequisites('K089', true, cards), [])
  assert.deepEqual(prerequisites('K175', true, cards), [])
  assert.deepEqual(prerequisites('K090', false, cards), [])
  assert.deepEqual(practice.map(r => [r.from, r.type, r.to]), [
    ['K089', 'practice', 'K175'], ['K090', 'practice', 'K175'],
  ])
})

test('先修关系的任一端缺失或仅供教师使用时，仍可单独查看综合任务', () => {
  const cards = findMaterials(lessonTopics.monthly)
  for (const hidden of ['K089', 'K090']) {
    const partial = cards.filter(c => c.id !== hidden)
    assert.deepEqual(prerequisites('K090', true, partial), [])
    const restricted = cards.map(c => c.id === hidden ? { ...c, visibility: 'teacher' as const } : c)
    assert.deepEqual(prerequisites('K090', true, restricted), [])
    assert.deepEqual(findMaterials(['K175'], restricted), findMaterials(['K175']))
  }
})
