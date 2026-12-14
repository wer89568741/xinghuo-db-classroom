import { mkdir, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { expect, type Page } from '@playwright/test'
import { test, click, entry, persisted, saved, openOffice } from './classroom-fixture.ts'

async function openLesson(page: Page, label: string) {
  await page.getByTestId('lessons').click()
  await entry(page, label)
}

async function switchClass(page: Page, group: string) {
  await page.getByTestId('classes').click()
  await click(page, group + ' 班')
}

test('E02 时间线重放、投影对照、三类问题与 DBMS 归档、彩蛋解锁、跨课恢复与 H 班隔离', async ({ page }) => {
  const id = (name: string) => page.getByTestId(name)

  // 从 E09 办公室的快速切课按钮进入第 02 次课
  await openOffice(page)
  await click(page, '02 Excel')
  await expect(page.locator('.topbar')).toContainText('第 02 次课')
  await expect(page.locator('.topbar')).toContainText('到底听谁的 Excel')
  await expect(id('e02-lesson')).toHaveAttribute('data-step', '0')

  // 重放 09:00 → 09:30 四步时间线
  await id('e02-step-next').click()
  await expect(id('e02-step-summary')).toContainText('09:18')
  await id('e02-step-3').click()
  await expect(id('e02-step-summary')).toContainText('各对一半')

  // 顶栏投影对照圈选证据并按 Esc 返回，同步状态
  await id('e02-project').click()
  await expect(id('e02-excel-board')).toBeVisible()
  await id('e02-board-conflict-addr-vs-qty').click()
  await id('e02-board-conflict-perm-delete').click()
  await expect(id('e02-board-count')).toContainText('2 / 4')
  if (process.env.E02_EVIDENCE === '1') {
    const out = resolve('work/antigravity/e02/evidence')
    await mkdir(out, { recursive: true })
    await page.screenshot({ path: join(out, '02-e02-board.jpg'), quality: 92 })
  }
  await page.keyboard.press('Escape')
  await expect(id('e02-excel-board')).toHaveCount(0)
  await expect(id('e02-marked-count')).toContainText('2 / 4')
  if (process.env.E02_EVIDENCE === '1') {
    const out = resolve('work/antigravity/e02/evidence')
    await page.screenshot({ path: join(out, '01-e02-conflict.jpg'), quality: 92 })
  }

  // 选择全班判断并记录覆盖、重复、权限三类问题
  await id('e02-judgment-use-dbms').click()
  await expect(id('e02-judgment-feedback')).toContainText('DBMS')
  await page.locator('#e02-note-overwrite').fill('老周改地址与仓库改数量互相覆盖')
  await page.locator('#e02-note-duplicate').fill('三份副本与多行合作社电话重复不一致')
  await page.locator('#e02-note-permission').fill('全员都能改单价并误删草稿无留痕')
  await expect(id('e02-problem-count')).toContainText('3 / 3')

  // 切到 DBMS 标签页勾选能力并写课堂结论
  await id('e02-tab-dbms').click()
  await id('e02-cap-concurrency').click()
  await id('e02-cap-security').click()
  await page.locator('#e02-dbms-summary').fill('需要用 DBMS 做集中存储、并发控制与角色权限管理。')

  // 确认归档，解锁留给 E03 的“两位陈老师”尾声，并防重复提交
  await id('e02-confirm-btn').click()
  await expect(id('e02-latest-receipt')).toContainText('#1')
  await expect(id('e02-latest-receipt')).toContainText('已完成三类问题与 DBMS 说明')
  await expect(id('e02-confirm-btn')).toBeDisabled()
  await expect(id('e02-epilogue')).toContainText('两位“陈老师”')
  if (process.env.E02_EVIDENCE === '1') {
    const out = resolve('work/antigravity/e02/evidence')
    await page.locator('[data-testid="e02-epilogue"]').scrollIntoViewIfNeeded()
    await page.screenshot({ path: join(out, '03-e02-dbms-epilogue.jpg'), quality: 92 })
  }
  await saved(page)

  // 通过本班记录查看并导出 E02 文本摘要
  await page.locator('.topbar .history-btn').click()
  await entry(page, '到底听谁的 Excel #1')
  await expect(page.locator('.e01-receipt-pre')).toContainText('A 班')
  const [downloaded] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('dialog').getByRole('button', { name: '导出文本摘要', exact: true }).click(),
  ])
  const exported = await readFile(await downloaded.path(), 'utf8')
  expect(exported).toContain('老周改地址与仓库改数量互相覆盖')
  expect(exported).toContain('需要用 DBMS 做集中存储')
  await click(page, '关闭')

  // 切到 E01 再切回 E02 并刷新，保留完整现场；切到 H 班无串档
  await openLesson(page, '第 01 次课')
  await expect(id('lesson')).toBeVisible()
  await openLesson(page, '第 02 次课')
  await page.reload()
  await expect(id('e02-latest-receipt')).toContainText('#1')
  await expect(page.locator('#e02-dbms-summary')).toHaveValue('需要用 DBMS 做集中存储、并发控制与角色权限管理。')

  await switchClass(page, 'H')
  await openLesson(page, '第 02 次课')
  await expect(id('e02-marked-count')).toContainText('0 / 4')
  await expect(id('e02-latest-receipt')).toHaveCount(0)
  await expect(id('e02-epilogue')).toHaveCount(0)

  // 切回 A 班复位 E02 草稿：清空当前草稿但保留已确认记录 #1
  await switchClass(page, 'A')
  await id('e02-reset-btn').click()
  await expect(id('e02-marked-count')).toContainText('0 / 4')
  await expect(id('e02-latest-receipt')).toContainText('#1')
  const aData = await persisted(page, 'A')
  expect(aData.e02Receipts).toHaveLength(1)
})

test('E02 疑似凭据拦截、暂停切班与多分辨率无横向溢出', async ({ page }) => {
  const id = (name: string) => page.getByTestId(name)

  await openLesson(page, '第 02 次课')
  await page.locator('#e02-note-permission').fill('PWD=secret123')
  await expect(id('e02-cred-permission')).toBeVisible()
  await expect(page.locator('.save-warning')).toBeVisible()
  await id('e02-confirm-btn').click()
  await expect(page.locator('.toast')).toContainText('请清除疑似凭据')

  // 清空后自动恢复保存
  await page.locator('#e02-note-permission').fill('')
  await saved(page)

  // 暂停中可切班且恢复正常
  await page.keyboard.press('F8')
  await expect(page.locator('.pause-overlay')).toBeVisible()
  await switchClass(page, 'C')
  await expect(page.locator('.pause-overlay')).toHaveCount(0)
  await openLesson(page, '第 02 次课')

  // 投影与多分辨率无横向溢出
  for (const [width, height] of [[1280, 720], [1366, 768], [1920, 1080], [960, 540], [390, 844]] as const) {
    await page.setViewportSize({ width, height })
    const scrollW = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(scrollW, `E02 横向溢出 ${width}×${height}`).toBeLessThanOrEqual(width)
  }
  await page.setViewportSize({ width: 1280, height: 720 })
  await id('e02-project').click()
  for (const [width, height] of [[1024, 768], [1280, 720], [1366, 768], [1920, 1080]] as const) {
    await page.setViewportSize({ width, height })
    const scrollW = await id('e02-excel-board').evaluate(el => el.scrollWidth)
    expect(scrollW, `E02 投影横向溢出 ${width}×${height}`).toBeLessThanOrEqual(width)
  }
})
