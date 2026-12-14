import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Script } from 'node:vm'
import { labPlan } from '../src/lesson/course.ts'
import { materialVersion } from '../src/lesson/materials.ts'
import { evidenceText, personalPage, taskText } from '../src/lesson/personal.ts'

test('E10 的三份个人材料沿用六段时间、试讲版本和 K172，不夹带班级结果', () => {
  for (const content of [taskText(), evidenceText(), personalPage()]) {
    for (const [time, label] of labPlan) {
      assert.ok(content.includes(time))
      assert.ok(content.includes(label))
    }
    assert.ok(content.includes(materialVersion))
    assert.match(content, /K172.*8\.2/)
    assert.match(content, /SQL Server/)
    assert.match(content, /SSMS/)
    assert.doesNotMatch(content, /陈一航|唐悦|C999|教师确认|SQL Server 实测|UPDATE |INSERT |CREATE TABLE/i)
  }
})

test('异库移交、新版首次及同库再次分别留证，迁移的两个反例分开填写', () => {
  const html = personalPage()
  const ids = [...html.matchAll(/<(?:textarea|input) id="([^"]+)"/g)].map(m => m[1])
  assert.equal(ids.length, new Set(ids).size)
  for (const prefix of ['first','peer','new','again']) {
    for (const suffix of ['Version','Instance','Db','Evidence']) assert.ok(ids.includes(prefix + suffix))
  }
  for (const field of ['server','ssms','access','change','normal','zero','missing']) assert.ok(ids.includes(field))
  for (const content of [evidenceText(), html]) {
    assert.match(content, /同伴异库复跑/)
    assert.match(content, /首个失败点/)
    assert.match(content, /新版首次运行/)
    assert.match(content, /同版本同库再次运行/)
    assert.match(content, /购买量为零/)
    assert.match(content, /商品不存在/)
  }
})

test('离线记录页没有服务端或持久化依赖，脚本可直接解析', () => {
  const page = personalPage()
  assert.match(page, /default-src 'none'/)
  assert.doesNotMatch(page, /\/api\/|https?:|\bsrc=|localStorage|sessionStorage|indexedDB|fetch\(|XMLHttpRequest/)
  const js = page.match(/<script>([\s\S]*?)<\/script>/)?.[1]
  assert.ok(js)
  assert.doesNotThrow(() => new Script(js))
})
