import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Script } from 'node:vm'
import { handout } from '../src/demo/handout.ts'

const html = handout()
const js = new Script(html.match(/<script>([\s\S]+?)<\/script>/)![1])

test('个人跟做单按技术校订版的五段时间安排，三关围绕湘农鲜达的合成数据', () => {
  const minutes = [...html.matchAll(/<small>(\d+) 分钟<\/small>/g)].map(m => Number(m[1]))
  assert.deepEqual(minutes, [8, 30, 25, 20, 7])
  for (const phrase of [
    'SCT', '湘农鲜达', '合成数据', 'SQL Server 2019', 'SSMS', '获准',
    'USE', 'GO', 'DB_NAME()', 'ProductID, ProductName, Stock', 'CustomerID', 'OrderID',
    '1 / 2 / 4', 'Origin', '黔阳', '库存 0', '库存 -5', 'C999', '回写', '异库交叉跑',
    '原库不清空', '修订版首次运行', '同版本同库再次运行', '三次改动记录', '预习 6.9', '订单明细',
  ]) assert.ok(html.includes(phrase), phrase)
  assert.doesNotMatch(html, /\bDROP\s+(TABLE|DATABASE)|CREATE TABLE\s+\w+|INSERT INTO\b/i)
})

test('独立 HTML 无网络、持久化或教师机依赖，每个记录框均有标签', () => {
  assert.match(html, /default-src 'none'/)
  assert.doesNotMatch(html, /\/api\/|https?:|\bsrc=|localStorage|sessionStorage|indexedDB|fetch\(|XMLHttpRequest|document\.cookie/)
  const ids = [...html.matchAll(/<textarea id="([^"]+)"/g)].map(m => m[1])
  assert.equal(new Set(ids).size, ids.length)
  for (const id of ids) assert.ok(html.includes('<label for="' + id + '">'))
})

// 在 Node 中执行随单导出的脚本，保留真实 Blob 编码，替代浏览器的文件下载。
function notebook() {
  const downloads: Blob[] = []
  let save = () => {}
  const notice = { textContent: '' }
  const field = {
    value: '', labels: [{ textContent: '记录' }],
    closest: () => panel, focus() {}, setAttribute() {},
  }
  const panel = {
    hidden: true, querySelector: () => ({ textContent: '第一关' }),
    querySelectorAll: () => [field],
  }
  const button = { addEventListener() {}, setAttribute() {}, removeAttribute() {} }
  const document = {
    title: '跟做单',
    querySelectorAll: (selector: string) => selector === 'section' ? [panel] : selector === 'textarea' ? [field] : [button],
    querySelector: () => notice,
    getElementById: (id: string) => id === 'export'
      ? { addEventListener: (_name: string, handler: () => void) => { save = handler } } : button,
    createElement: () => ({ click() {} }),
    addEventListener() {},
  }
  js.runInNewContext({
    document, Blob, setTimeout() {},
    window: { addEventListener() {}, scrollTo() {} },
    URL: { createObjectURL: (blob: Blob) => downloads.push(blob) },
  })
  return { downloads, field, notice, save }
}

test('疑似凭据和联系方式中止导出，不在提示中回显', () => {
  const { downloads, field, notice, save } = notebook()
  for (const input of ['PWD=example', '口令：样例', 'User ID=test', 'ＡＰＩ＿ＫＥＹ＝demo', 'test@example.org', '学号是样例']) {
    field.value = input
    save()
    assert.equal(downloads.length, 0)
    assert.match(notice.textContent, /未导出/)
    assert.ok(!notice.textContent.includes(input))
  }
})

test('导出只在主动点击后发生，TXT 保留待验项、中文与换行', async () => {
  const { downloads, field, save } = notebook()
  assert.equal(downloads.length, 0)
  save()
  assert.match(await downloads[0].text(), /记录　待验/)
  field.value = '库存 5\n产地 黔阳'
  save()
  assert.equal(downloads.length, 2)
  assert.match(downloads[1].type, /^text\/plain/)
  assert.match(await downloads[1].text(), /库存 5\r\n产地 黔阳/)
  assert.deepEqual([...new Uint8Array(await downloads[1].arrayBuffer()).slice(0, 3)], [239, 187, 191])
})
