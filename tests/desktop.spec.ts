import { expect, type Page } from '@playwright/test'
import { button, click, test } from './classroom-fixture.ts'

const askUrl = '**/api/demo/ask*'
const desk = (page: Page) => page.locator('.work-desktop:not(.mini)')
const studio = (page: Page) => desk(page).locator('[data-window="ssms"].focused .studio')
const rows = (page: Page) => studio(page).locator('.query-results tbody td')

test.beforeEach(async ({ page }) => {
  // 即使打开了非预期联系人，也不能把测试内容发送给在线模型。
  await page.route(askUrl, route => route.fulfill({ json: { mode: 'offline', answer: '请先核对课堂材料。' } }))
})

async function menu(page: Page) {
  await page.mouse.move(page.viewportSize()!.width / 2, 2)
  await expect(page.getByTestId('demo-menu')).toBeInViewport({ ratio: 0.99 })
  await page.getByTestId('demo-menu').click()
  await expect(page.locator('.deck-menu')).toBeVisible()
}

async function enter(page: Page) {
  await expect(page.locator('.screen.mine .work-desktop.mini')).toBeVisible()
  await expect(page.locator('.screen:not(.mine) .work-desktop')).toHaveCount(0)
  await page.getByTestId('computer').click()
  await expect(desk(page)).toBeVisible()
}

async function start(page: Page) {
  await page.goto(new URL('/?demo=10', page.url()).href)
  const deck = page.locator('.deck')
  await expect(deck).toHaveAttribute('data-step', 'cover')
  await expect(page.locator('.work-desktop')).toHaveCount(0)
  await page.keyboard.press('ArrowRight')
  await expect(deck).toHaveAttribute('data-step', 'goals')
  await expect(page.locator('.work-desktop')).toHaveCount(0)
  await page.keyboard.press('ArrowRight')
  await expect(deck).toHaveAttribute('data-step', 'office')
  await enter(page)
}

async function edit(page: Page, sql: string) {
  await expect(desk(page)).toHaveAttribute('data-active', 'ssms')
  await studio(page).locator('.sql-host .view-lines').click()
  await page.keyboard.press('Control+a')
  await page.keyboard.insertText(sql)
}

async function run(page: Page, sql: string) {
  await edit(page, sql)
  await page.keyboard.press('F5')
}

// 通过真实编辑器向课堂 Worker 发送合成的单表脚本，结果来自 SQLite 内存库。
async function product(page: Page) {
  await start(page)
  await desk(page).locator('[data-app="ssms"]').click()
  await expect(studio(page).locator('footer')).toContainText('SQLite 沙盒实算')
  await expect(studio(page).locator('footer')).toContainText('未连接 SQL Server')
  await expect(studio(page).getByLabel('当前数据库')).toHaveValue('master')
  await run(page, `CREATE DATABASE XN_Pilot;
GO
USE XN_Pilot;
GO
CREATE TABLE dbo.Product (
  ProductID VARCHAR(10) PRIMARY KEY,
  ProductName NVARCHAR(40) NOT NULL,
  Stock INT NOT NULL CHECK (Stock >= 0)
);
INSERT INTO dbo.Product VALUES ('P1', N'黔阳冰糖橙', 5);
SELECT ProductID, ProductName, Stock FROM dbo.Product;`)
  await expect(rows(page)).toHaveText(['P1', '黔阳冰糖橙', '5'], { timeout: 12000 })
  await expect(studio(page).getByLabel('当前数据库')).toHaveValue('XN_Pilot')
  await expect(studio(page).locator('.db-list summary')).toHaveText('dbo.Product')
}

const stock = "SELECT Stock FROM dbo.Product WHERE ProductID = 'P1';"
const sellOut = "UPDATE dbo.Product SET Stock = 0 WHERE ProductID = 'P1';"

test('SSMS 教学窗口建库建表，拒绝负库存后原库回查仍为 5，允许售罄', async ({ page }) => {
  await product(page)
  await run(page, "UPDATE dbo.Product SET Stock = -5 WHERE ProductID = 'P1';")
  await expect(studio(page).locator('.query-results .failure')).toContainText('CHECK')
  await run(page, stock)
  await expect(rows(page)).toHaveText(['5'])
  await run(page, sellOut + '\n' + stock)
  await expect(rows(page)).toHaveText(['0'])
})

test('切换到 IM 后，F5 不会执行后台查询，回到 SSMS 再核实原始库存', async ({ page }) => {
  await product(page)
  await edit(page, sellOut)
  await desk(page).locator('[data-pin="im"]').click()
  await expect(desk(page)).toHaveAttribute('data-active', 'im')
  const field = desk(page).getByRole('textbox', { name: '向同事提问' })
  await field.focus()
  // 仅向应用分发测试按键，不让浏览器对未消费的 F5 执行默认整页刷新。
  await field.dispatchEvent('keydown', { key: 'F5', code: 'F5', bubbles: true, cancelable: true })
  await desk(page).locator('[data-pin="ssms"]').click()
  await expect(studio(page).locator('.toolbar .run')).toBeEnabled()
  await run(page, stock)
  await expect(rows(page)).toHaveText(['5'])
})

test('IM 只列同事，预设接话不发请求，点名后只转交上一句回复', async ({ page }) => {
  const requests: { role: string; question: string; history: unknown[] }[] = []
  await page.route(askUrl, route => {
    requests.push(route.request().postDataJSON())
    const answer = requests.length === 1 ? '先回查原库存。' : '另试库存为零。'
    return route.fulfill({ json: { mode: 'live', answer } })
  })
  await start(page)
  await desk(page).locator('[data-pin="im"]').click()
  const im = desk(page).locator('[data-window="im"].focused .messenger')
  const log = im.getByRole('log', { name: '对话记录' })
  await expect(im.locator('[data-contact]')).toHaveCount(5)
  await expect(im.locator('[data-contact="chen"]')).toHaveCount(0)
  await im.locator('[data-contact="tang"]').click()
  await im.locator('[data-peer="progress"]').click()
  await expect(im).toHaveAttribute('data-mode', 'preset')
  await expect(log).toContainText('预设接话')
  await im.locator('[data-contact="lu"]').click()
  await expect(log).not.toContainText('预设接话')
  expect(requests).toHaveLength(0)
  const field = im.getByRole('textbox', { name: '向同事提问' })
  const question = '我应该如何验证库存？'
  await field.fill(question)
  await field.press('Enter')
  await expect(log).toContainText('先回查原库存。')
  expect(requests[0]).toMatchObject({ role: 'lu', question, history: [], lesson: 10 })
  await im.getByRole('button', { name: '请同事接话' }).click()
  expect(requests).toHaveLength(1)
  await im.getByRole('button', { name: '请苏师姐接话' }).click()
  await expect(im).toHaveAttribute('data-speaker', 'su')
  await expect(log).toContainText('另试库存为零。')
  expect(requests).toHaveLength(2)
  expect(requests[1]).toMatchObject({ role: 'su', history: [] })
  expect(requests[1].question).toContain('先回查原库存。')
  expect(requests[1].question).not.toContain(question)
  await im.locator('[data-contact="lu"]').click()
  await expect(log).toContainText(question)
  await expect(log).not.toContainText('另试库存为零。')
  await field.fill('这一句先不发')
  await desk(page).locator('[data-pin="ssms"]').click()
  await desk(page).locator('[data-pin="im"]').click()
  await expect(field).toHaveValue('这一句先不发')
  await expect(log).toContainText(question)
  expect(requests).toHaveLength(2)
})

test('学生查资料、执行示例、看后台，缺少客户和订单时不能交付下班', async ({page}) => {
  await start(page)
  await desk(page).locator('.mail-toast').click()
  await desk(page).locator('.attachment').click()
  await click(page,'查资料')
  const search = page.getByLabel('查找项目资料')
  await search.fill('外键')
  await page.locator('.lookup summary').first().click()
  await expect(page.locator('.lookup pre:visible').first()).toContainText('REFERENCES')
  await click(page,'打开 SSMS')
  await click(page,'执行')
  await expect(rows(page)).toHaveText(['XN_Lab_A'])
  await click(page,'打开商品表示例')
  await click(page,'执行')
  await expect(rows(page)).toHaveText(['P1','黔阳冰糖橙','5'])
  await click(page,'后台')
  await expect(desk(page).locator('.merchant article')).toContainText('黔阳冰糖橙')
  await desk(page).locator('[data-pin=ssms]').click()
  await click(page,'复跑')
  await expect(studio(page).locator('.query-results')).toContainText('同库再跑')
  await click(page,'回信')
  await page.getByLabel('回信补充说明').fill('还缺客户编号')
  await click(page,'发送模拟回信')
  await expect(page.locator('.compose')).toContainText('商品、客户和订单的样例')
  await expect(page.locator('.compose [role=status]')).toContainText('请先完成核对')
  await expect(page.getByRole('button',{name:'下班'})).toHaveCount(0)
  await click(page,'回办公室')
  await expect(page.locator('.screen.mine .work-desktop')).toHaveAttribute('data-active','mail')
  await enter(page)
  await expect(page.getByLabel('回信补充说明')).toHaveValue('还缺客户编号')
})

test('回办公室再进入、F8 暂停跳课并返回，保留练习库、结果和未执行的编辑内容', async ({ page }) => {
  await product(page)
  const draft = "SELECT Stock AS PendingStock FROM dbo.Product WHERE ProductID = 'P1';"
  await edit(page, draft)
  await click(page, '回办公室')
  await expect(page.locator('.work-desktop.mini')).toHaveAttribute('data-active', 'ssms')
  await enter(page)
  await expect(studio(page).locator('.sql-host .view-lines')).toContainText('PendingStock')
  await expect(rows(page)).toHaveText(['P1', '黔阳冰糖橙', '5'])
  await page.keyboard.press('F8')
  await expect(button(page, '继续课堂')).toBeFocused()
  await expect(page.locator('.deck-stage')).toHaveJSProperty('inert', true)
  await click(page, '跳课')
  await page.getByRole('button', { name: /第 1 课.*导论/ }).click()
  await expect(page.locator('.deck')).toHaveAttribute('data-lesson', '1')
  await expect(page.locator('.cover')).toBeVisible()
  await expect(page.locator('.work-desktop')).toHaveCount(0)
  await menu(page)
  await page.getByRole('button', { name: /第 10 课.*建库与建表/ }).click()
  await expect(page.locator('.deck')).toHaveAttribute('data-lesson', '10')
  await expect(page.locator('.cover')).toBeVisible()
  await menu(page)
  await page.locator('.outline button').filter({ hasText: '研发一组' }).click()
  await enter(page)
  await expect(studio(page).getByLabel('当前数据库')).toHaveValue('XN_Pilot')
  await expect(rows(page)).toHaveText(['P1', '黔阳冰糖橙', '5'])
  await expect(studio(page).locator('.sql-host .view-lines')).toContainText('PendingStock')
  await page.keyboard.press('F5')
  await expect(rows(page)).toHaveText(['5'])
  await expect(studio(page).locator('.query-results thead')).toContainText('PendingStock')
})
