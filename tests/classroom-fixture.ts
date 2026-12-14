import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { test as base, expect, type Page } from '@playwright/test'
import { makeApp } from '../server/app.ts'
import type { ClassData } from '../src/lesson/state.ts'

// Each browser context has a new teacher service. Keep loopback, deny the public network.
export const test = base.extend({
  page: async ({ page, context }, use) => {
    const app = await makeApp(':memory:', resolve('dist'))
    const origin = await app.listen({ port: 0, host: '127.0.0.1' })
    const unexpected: string[] = []
    await context.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin === origin || ['data:', 'blob:'].includes(url.protocol)) return route.continue()
      unexpected.push(url.href)
      return route.abort()
    })
    page.on('pageerror', e => unexpected.push(e.message))
    try {
      await page.goto(origin)
      await expect(page.locator('main')).toBeVisible()
      await use(page)
      expect(unexpected).toEqual([])
    } finally {
      // The network fixture owns this temporary server. Edge may otherwise keep
      // speculative connections open until after Playwright tears down the context.
      app.server.closeAllConnections()
      await app.close()
    }
  },
})

export function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true })
}
export function click(page: Page, name: string) { return button(page, name).click() }
export function entry(page: Page, text: string) { return page.locator('dialog .entry').filter({ hasText: text }).click() }
// 空班从 E01 开始。依赖 E09 办公室或快捷切课栏的旧用例显式选择课次。
export async function openOffice(page: Page) {
  await page.getByTestId('lessons').click()
  await entry(page, '第 09 次课')
  await expect(page.locator('.view-office')).toBeVisible()
  await saved(page)
}
export function editBox(page: Page) { return page.getByRole('textbox', { name: '课堂 SQL 编辑器' }) }
export async function enter(page: Page) {
  await click(page, '直达 SQL 工位')
  await expect(editBox(page)).toBeFocused()
}
export async function setSQL(page: Page, sql: string) {
  await editBox(page).focus()
  await page.keyboard.press('Control+a')
  await page.keyboard.insertText(sql)
}
export async function runPair(page: Page) {
  await click(page, '两组一起运行')
  await click(page, '已口头预测，运行')
  await expect(page.locator('.matched')).toBeVisible()
}
export async function saved(page: Page) {
  await expect(page.locator('.history-btn')).toHaveAttribute('title', /已保存/)
}
export async function persisted(page: Page, id = 'A'): Promise<ClassData> {
  await saved(page)
  return (await page.request.get(new URL('/api/classes/' + id, page.url()).href)).json()
}
export async function download(page: Page, name: string) {
  const [file] = await Promise.all([page.waitForEvent('download'), click(page, name)])
  return readFile(await file.path(), 'utf8')
}
