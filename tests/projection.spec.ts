import { expect, type Page } from '@playwright/test'
import { test, button, click, download } from './classroom-fixture.ts'

test.use({ screenshot: 'off' })
const askUrl = '**/api/demo/ask*'
test.beforeEach(async ({ page }) => {
  // 所有角色请求都止于浏览器。专项测试再用更具体的顺序响应覆盖此路由。
  await page.route(askUrl, route => route.fulfill({ json: { mode: 'offline', answer: '先看课堂提示。' } }))
})

async function step(page: Page, name: string) {
  await expect(page.locator('.deck')).toHaveAttribute('data-step', name)
}

async function open(page: Page, lesson: 1 | 10) {
  await page.goto(new URL('/?demo=' + lesson, page.url()).href)
  await step(page, 'cover')
  await expect(page.locator('.deck')).toHaveAttribute('data-lesson', String(lesson))
  await expect(page.locator('.cover h1:visible')).toContainText(lesson === 1 ? '课程导论' : '建库与建表')
}

type Edge = 'top' | 'bottom'

async function controls(page: Page, active?: Edge) {
  const top = page.locator('.deck-tools')
  const bottom = page.locator('.deck-controls')
  if (active === 'top') await expect(top).toBeInViewport({ ratio: 0.99 })
  else await expect(top).not.toBeInViewport()
  if (active === 'bottom') await expect(bottom).toBeInViewport({ ratio: 0.99 })
  else if (await bottom.count()) await expect(bottom).not.toBeInViewport()
  const { height } = page.viewportSize()!
  const stage = await page.locator('.deck-stage').boundingBox()
  expect(stage?.y).toBe(0)
  expect(stage?.height).toBe(height)
}

async function hoverEdge(page: Page, edge: Edge) {
  const { width, height } = page.viewportSize()!
  // 工作台顶边只留 4 像素给授课栏，避免在桌面切换窗口时误触。
  await page.mouse.move(width / 2, edge === 'top' ? 2 : height - 10)
  await controls(page, edge)
}

// 只有课题和学习目标使用投影翻页。进入情境后从电脑打开各份材料。
async function next(page: Page, name: 'goals' | 'encounter' | 'office') {
  await hoverEdge(page, 'bottom')
  await page.getByTestId('advance').click()
  await step(page, name)
  if (name !== 'goals') await expect(page.locator('.deck-controls:visible')).toHaveCount(0)
}

async function openFile(page: Page, name: string) {
  await page.locator(`[data-file="${name}"]:visible`).click()
  await step(page, name)
  await expect(page.locator('.deck-controls:visible')).toHaveCount(0)
}

async function jump(page: Page, title: string) {
  await hoverEdge(page, 'top')
  await page.getByTestId('demo-menu').click()
  await page.locator('.outline button').filter({ hasText: title }).click()
}

async function visitOffice(page: Page) {
  await click(page, '回办公室')
  await expect(page.getByTestId('computer')).toBeVisible()
}

async function mail(page: Page, lesson: 1 | 10) {
  await step(page, 'office')
  await expect(page.locator('.screen.mine .monitor-preview')).toBeVisible()
  await expect(page.locator('.screen:not(.mine) .monitor-preview')).toHaveCount(0)
  await expect(page.getByTestId('computer')).toHaveText('')
  await expect(page.locator('.mail-toast:visible, .mail-view:visible')).toHaveCount(0)
  await page.getByTestId('computer').click()
  await step(page, 'mail')
  await expect(page.locator('.sender:visible, .attachment:visible')).toHaveCount(0)
  await page.locator('.mail-toast:visible').click()
  await expect(page.locator('.sender:visible')).toContainText('研发主管 · 岚姐')
  const attachment = page.locator('.attachment:visible')
  await expect(attachment).toContainText(lesson === 1 ? '接单纸条与发货登记' : '三关任务书')
  await attachment.click()
  await step(page, lesson === 1 ? 'slips' : 'brief')
}

async function labTask(page: Page) {
  await open(page, 10)
  await jump(page, '研发一组')
  await mail(page, 10)
}

for (const lesson of [1, 10] as const) {
  test(`第 ${lesson} 课默认占满窗口，上下栏独立唤出，移开或翻页即收起`, async ({ page }) => {
    await open(page, lesson)
    await controls(page)
    const { width, height } = page.viewportSize()!
    for (const edge of ['top', 'bottom'] as const) {
      await hoverEdge(page, edge)
      await page.mouse.move(width / 2, height / 2)
      await controls(page)
    }
    await hoverEdge(page, 'top')
    await page.getByTestId('demo-menu').click()
    await expect(page.getByRole('dialog', { name: '选择课次或页面' })).toBeVisible()
    await expect(page.locator('.outline button')).toHaveCount(lesson === 1 ? 4 : 3)
    await expect(page.locator('.outline')).not.toContainText(/主管来信|核对两张单据|三关任务书|交付与复盘/)
    await click(page, '关闭目录')
    await next(page, 'goals')
    await controls(page)
    await hoverEdge(page, 'bottom')
    await click(page, '上一页')
    await step(page, 'cover')
    await controls(page)
  })
}

test('键盘 Tab 聚焦时对应工具栏在窗口内，Enter 可以翻页', async ({ page }) => {
  await open(page, 1)
  await controls(page)
  await page.keyboard.press('Tab')
  await expect(page.getByTestId('demo-menu')).toBeFocused()
  await controls(page, 'top')
  await page.keyboard.press('Tab')
  await expect(button(page, '暂停课堂')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(button(page, '全屏授课')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(button(page, '课堂目录')).toBeFocused()
  await controls(page, 'bottom')
  await page.keyboard.press('Tab')
  await expect(page.getByTestId('advance')).toBeFocused()
  await page.keyboard.press('Enter')
  await step(page, 'goals')
})

test.describe('触摸屏投影', () => {
  test.use({ hasTouch: true })
  test('点上下边缘展开控制栏，目标页后直接触摸主角屏幕', async ({ page }) => {
    await open(page, 10)
    await controls(page)
    const { width, height } = page.viewportSize()!
    await page.touchscreen.tap(width / 2, 10)
    await controls(page, 'top')
    await page.touchscreen.tap(width / 2, height - 10)
    await controls(page, 'bottom')
    await page.getByTestId('advance').tap()
    await step(page, 'goals')
    await controls(page)
    await page.touchscreen.tap(width / 2, height - 10)
    await controls(page, 'bottom')
    await page.getByTestId('advance').tap()
    await step(page, 'office')
    await expect(page.locator('.deck-controls')).toHaveCount(0)
    await page.getByTestId('computer').tap()
    await step(page, 'mail')
    await expect(page.locator('.mail-toast:visible')).toBeVisible()
  })
})

test('同事的屏幕不响应，只有主角屏幕可用键盘进入，底边不再唤起翻页栏', async ({ page }) => {
  await open(page, 1)
  await jump(page, '研发一组')
  await step(page, 'office')
  const neighbor = await page.locator('.screen:not(.mine)').boundingBox()
  expect(neighbor).not.toBeNull()
  await page.mouse.click(neighbor!.x + neighbor!.width / 2, neighbor!.y + neighbor!.height / 2)
  await step(page, 'office')
  await expect(page.locator('.subtitle:visible, .mail-toast:visible')).toHaveCount(0)
  const { width, height } = page.viewportSize()!
  await page.mouse.move(width / 2, height - 5)
  await expect(page.locator('.deck-controls')).toHaveCount(0)
  await page.keyboard.press('ArrowRight')
  await step(page, 'office')
  const screen = page.getByTestId('computer')
  await expect(screen).toHaveAccessibleName('进入我的电脑')
  await screen.focus()
  await expect(screen).toBeFocused()
  await screen.press('Enter')
  await step(page, 'mail')
  await expect(page.locator('.mail-toast:visible')).toBeVisible()
})

test('第 1 课从报到进入电脑，核对两张单据、求助、模拟回信并回看目标', async ({ page }) => {
  await open(page, 1)
  await page.keyboard.press('ArrowRight')
  await step(page, 'goals')
  await expect(page.locator('.objective h2:visible')).toHaveText(['辨别事实', '解释用途', '说明交付'])
  await page.keyboard.press('PageUp')
  await step(page, 'cover')
  await next(page, 'goals')
  await next(page, 'encounter')
  await click(page,'跳过漫剧')
  await expect(page.locator('.story-caption')).toContainText('门口撞了个满怀')
  await page.locator('.new-hires').getByRole('button', { name: /小唐/ }).click()
  await click(page, '去工位')
  await step(page, 'office')
  await expect(page.getByTestId('computer')).toHaveClass(/tang/)
  await mail(page, 1)

  const marks = page.locator('.receipt-pair button:visible').filter({ hasText: '共同订单号' })
  await expect(marks).toHaveCount(2)
  for (const mark of await marks.all()) await mark.click()
  await click(page, '立即补发两箱')
  await expect(button(page, '教师小结')).toHaveCount(0)
  await visitOffice(page)
  await click(page, '和技术导师陆工交谈')
  await expect(page.locator('.subtitle')).toContainText('同一个订单号')
  await page.keyboard.press('Escape')
  await page.getByTestId('computer').click()
  await step(page, 'slips')
  for (const mark of await marks.all()) await expect(mark).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, '立即补发两箱')).toHaveAttribute('aria-pressed', 'true')
  await click(page, '核对证据')
  const proof = page.locator('.slips .feedback:visible')
  await expect(proof).toContainText('两张单据都缺订单号')
  await click(page, '教师小结')
  await expect(proof).toContainText('发重')
  await click(page, '暂缓处理，先核对')
  await click(page, '核对证据')
  await click(page, '教师小结')
  await expect(proof).toContainText('不能认定少发')
  await openFile(page, 'questions')
  const send = page.getByRole('button', { name: /模拟回信/ })
  await expect(send).toBeDisabled()
  await click(page, '两张纸对应同一个订单号吗？')
  await click(page, '这笔订单分了几车发货？')
  await click(page, '直接按差额补发，行吗？')
  await send.click()
  const answer = page.locator('.mailbox [role="status"]')
  await expect(answer).toContainText('先问清')
  await click(page, '直接按差额补发，行吗？')
  await expect(send).toBeDisabled()
  await click(page, '各批次实际签收了多少箱？')
  await send.click()
  await expect(answer).toContainText('按批次对签收')
  await page.locator('[data-pin="files"]').click()
  await openFile(page, 'excel')
  await click(page, '小陈改名并保存')
  await expect(page.locator('.sheet table:visible')).toContainText('黔阳冰糖橙')
  await click(page, '小唐覆盖旧副本')
  await expect(page.locator('.sheet table:visible')).not.toContainText('黔阳冰糖橙')
  await expect(page.locator('.sheet table:visible')).toContainText('4 箱')
  await openFile(page, 'dbms')
  await expect(page.locator('.lesson-list dt:visible')).toHaveText(['统一存储', '并发控制', '完整性约束', '故障恢复'])
  await openFile(page, 'map')
  await expect(page.locator('.file-content:visible .lead')).toContainText('教室 8 次，机房 16 次')
  await expect(page.locator('.syllabus b:visible')).toHaveCount(6)
  await openFile(page, 'criteria')
  await openFile(page, 'connect')
  await expect(page.locator('pre.code:visible')).toContainText('@@VERSION')
  await openFile(page, 'homework')
  await openFile(page, 'review')
  await expect(page.locator('.objective h2:visible')).toHaveText(['辨别事实', '解释用途', '说明交付'])
  await expect(page.locator('.objective p:visible').first()).toContainText('为什么还不能补发')
  await page.locator('[data-pin="mail"]').click()
  await click(page,'下班')
  await expect(page.locator('.wrap-up')).toContainText('回到课堂')
  await click(page,'下课')
  await expect(page.locator('.wrap-up')).toContainText('课堂已结束')
  await jump(page, '数据库课程导论')
  await step(page, 'cover')
})

test('办公室原地切换六位同事，连续追问只带本人的对话，离线时可继续授课', async ({ page }) => {
  const requests: unknown[] = []
  const answers = ['先核对实例。', '再看当前库。']
  await page.route(askUrl, route => {
    requests.push(route.request().postDataJSON())
    const answer = answers[requests.length - 1]
    return answer ? route.fulfill({ json: { mode: 'live', answer } }) : route.fallback()
  })
  await open(page, 1)
  await jump(page, '研发一组')
  const conversation = page.locator('.subtitle')
  for (const name of ['小陈', '小唐', '苏师姐', '老周', '岚姐', '陆工']) {
    await page.getByRole('button', { name: new RegExp(name + '交谈') }).click()
    await expect(conversation).toHaveAccessibleName(name + '的对话')
    await expect(conversation).toHaveAttribute('data-mode', 'hint')
    await step(page, 'office')
  }
  expect(requests).toHaveLength(0)
  const field = page.getByRole('textbox', { name: '向角色提问' })
  await field.fill('怎么确认位置？')
  await field.press('ArrowRight')
  await step(page, 'office')
  await click(page, '提问')
  await expect(conversation).toHaveAttribute('data-mode', 'live')
  await expect(conversation).toContainText(answers[0])
  await field.fill('然后呢？')
  await click(page, '追问')
  await expect(conversation).toContainText(answers[1])
  expect(requests[0]).toMatchObject({ role: 'lu', history: [], page: 'office', lesson: 1 })
  expect(requests[1]).toMatchObject({ role: 'lu', history: [{ question: '怎么确认位置？', answer: answers[0] }] })
  await click(page, '和研发主管岚姐交谈')
  await field.fill('先交什么？')
  await click(page, '提问')
  await expect(conversation).toHaveAttribute('data-mode', 'offline')
  await expect(conversation).toContainText('先看课堂提示')
  expect(requests[2]).toMatchObject({ role: 'xu', history: [] })
  await click(page, '结束对话')
  await mail(page, 1)
})

test('教师点名后才让同事接话，只转交上一句公开回复', async ({page}) => {
  const turns: {role:string;question:string;history:unknown[]}[]=[]
  await page.route(askUrl, route => {
    turns.push(route.request().postDataJSON())
    return route.fulfill({json:{mode:'live',answer:turns.length===1?'看看客户表。':'还要数订单。'}})
  })
  await labTask(page)
  await openFile(page, 'build')
  await click(page,'能写入')
  await visitOffice(page)
  await click(page,'和实习生小陈交谈')
  await page.getByRole('textbox', { name: '向角色提问' }).fill('先检查哪里？')
  await click(page,'提问')
  await click(page,'请苏师姐接话')
  await expect(page.locator('.subtitle')).toContainText('还要数订单')
  expect(turns).toHaveLength(2)
  expect(turns[1]).toMatchObject({role:'su',history:[],context:'predict-pass'})
  expect(turns[1].question).toContain('看看客户表')
  expect(turns[1].question).not.toContain('先检查哪里')
  await click(page,'结束对话')
  await page.getByTestId('computer').click()
  await expect(button(page,'能写入')).toHaveAttribute('aria-pressed','true')
})

test('中断与暂停丢弃在途回答，F8 后能直接跳课，断网仍可求助', async ({ page }) => {
  const pending: (() => void)[] = []
  await page.route(askUrl, async route => {
    if (pending.length >= 2) return route.abort('internetdisconnected')
    await new Promise<void>(release => pending.push(release))
    await route.fulfill({ json: { mode: 'live', answer: '过期回复' } })
  })
  await labTask(page)
  await openFile(page, 'build')
  await click(page, '能写入')
  await visitOffice(page)
  await click(page, '和技术导师陆工交谈')
  const field = page.getByRole('textbox', { name: '向角色提问' })
  for (const i of [0, 1]) {
    await field.fill('客户在哪里？')
    await click(page, '提问')
    await expect.poll(() => pending.length).toBe(i + 1)
    await expect(page.locator('.subtitle')).toHaveAttribute('data-mode', 'waiting')
    const canceled = page.waitForEvent('requestfailed', req => req.url().endsWith('/api/demo/ask'))
    if (i === 0) {
      await click(page, '中断')
      await expect(page.locator('.subtitle')).toHaveAttribute('data-mode', 'stopped')
    } else {
      await page.keyboard.press('F8')
      await expect(button(page, '继续课堂')).toBeFocused()
      await page.keyboard.press('ArrowRight')
      await step(page, 'build')
      await click(page, '跳课')
      await page.getByRole('button', { name: /第 1 课.*导论/ }).click()
      await step(page, 'cover')
      await expect(page).toHaveURL(/demo=1$/)
    }
    await canceled
    pending[i]()
  }
  await jump(page, '研发一组')
  await click(page, '和技术导师陆工交谈')
  await field.fill('今天先做什么？')
  await click(page, '提问')
  await expect(page.locator('.subtitle')).toHaveAttribute('data-mode', 'offline')
  await expect(page.locator('.subtitle')).toContainText('暂时连不上')
  await expect(page.locator('.subtitle')).not.toContainText('过期回复')
  await hoverEdge(page, 'top')
  await click(page, '暂停课堂')
  await click(page, '继续课堂')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByTestId('computer')).toBeVisible()
})

test('第 10 课先预测再求助，展示三关的沙盒回查及同库再跑', async ({ page }) => {
  await open(page, 10)
  await next(page, 'goals')
  await expect(page.locator('.objective h2:visible')).toHaveText(['从零建库', '保留数据', '交叉复跑'])
  await next(page, 'office')
  await mail(page, 10)
  await openFile(page, 'connect')
  await expect(page.locator('pre.code:visible')).toContainText('CREATE DATABASE')
  await openFile(page, 'schema')
  await expect(page.locator('.fields tbody tr:visible')).toHaveCount(3)
  await openFile(page, 'build')
  await expect(page.locator('.lab-label:visible')).toContainText('SQLite 沙盒实算')
  await expect(page.locator('.lab-slide:visible .small-note')).toContainText('机房另验')
  await expect(button(page, '先写订单验证')).toHaveCount(0)
  await click(page, '能写入')
  await visitOffice(page)
  await click(page, '和技术导师陆工交谈')
  await expect(page.locator('.subtitle')).toContainText('你们猜能写入')
  await click(page, '结束对话')
  await page.getByTestId('computer').click()
  await expect(button(page, '能写入')).toHaveAttribute('aria-pressed', 'true')
  const result = page.locator('.lab-output tbody td:visible')
  const check = async (action: string, values: string[]) => {
    await click(page, action)
    await expect(result).toHaveText(values)
  }
  await check('先写订单验证', ['1', '0', '0'])
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('computer')).toBeVisible()
  await click(page, '和技术导师陆工交谈')
  await expect(page.locator('.subtitle')).toContainText('找得到 C1 吗')
  await page.keyboard.press('Escape')
  await page.getByTestId('computer').click()
  await check('先写客户', ['1', '2', '4'])
  await click(page, '教师小结')
  await expect(page.locator('.lab-slide:visible .note-line')).toContainText('商品表可以独立创建')
  await click(page, '重新预测')
  await expect(result).toHaveCount(0)
  await click(page, '外键会拦下')
  await check('先写订单验证', ['1', '0', '0'])
  await openFile(page, 'alter')
  const original = ['改前', '1 / 2 / 4', '5', '缺列', '改后', '1 / 2 / 4', '5']
  await check('只加列', [...original, 'NULL'])
  await check('加列并填值', [...original, '黔阳'])
  await openFile(page, 'negative')
  await check('无库存检查', ['P1', '5', '-5', '-5'])
  await check('有库存检查', ['P1', '5', '-5', '5'])
  await click(page, '改试 0')
  await expect(result).toHaveCount(0)
  await check('无库存检查', ['P1', '5', '0', '0'])
  await check('有库存检查', ['P1', '5', '0', '0'])
  await click(page, '再试 −5')
  await expect(result).toHaveText(['P1', '5', '-5', '5'])
  await openFile(page, 'owner')
  await check('无客户外键', ['5', 'C999', '1'])
  await check('有客户外键', ['4', '未写入', '0'])
  await openFile(page, 'peer')
  for (const [label, origin] of [['漏掉改表步骤', '缺列'], ['同步改表步骤', '黔阳']]) {
    await check(label, ['异库首跑', '1 / 2 / 4', '5', origin, '同库再跑', '1 / 2 / 4', '5', origin])
  }
  await openFile(page, 'delivery')
  await expect(page.locator('.lesson-list:visible')).toContainText('订单明细')
  await openFile(page, 'review')
  await expect(page.locator('.objective h2:visible')).toHaveText(['从零建库', '保留数据', '交叉复跑'])
  await expect(page.locator('.objective p:visible').last()).toContainText('异库首跑和同库再跑')
})

test('第 10 课机房材料能下载，跟做单独立翻页、填答和导出待验项', async ({ page, context }) => {
  await labTask(page)
  const check = await download(page, '只读核对脚本')
  expect(check).toContain('DB_NAME()')
  expect(check).not.toMatch(/^\s*(?:DROP|UPDATE|INSERT|DELETE|CREATE)\b/im)
  const html = await download(page, '学生跟做单')
  const notebook = await context.newPage()
  await notebook.setContent(html)
  await expect(notebook.locator('nav button')).toHaveCount(5)
  await click(notebook, '下一步')
  await expect(notebook.getByRole('heading', { name: '从空库建三张表' })).toBeVisible()
  await notebook.getByLabel('本人首次运行').fill('合成练习库 A，待运行')
  await click(notebook, '下一步')
  await expect(notebook.locator('section:visible')).toContainText('Origin')
  const record = await download(notebook, '导出记录 TXT')
  expect(record).toContain('合成练习库 A，待运行')
  expect(record).toContain('库存 -5　待验')
  await notebook.close()
  await step(page, 'brief')
  await expect(page.locator('body')).not.toContainText('合成练习库 A')
})
