// 复核镜头与交互层，避免聊天内容溢出、显示器边框漏底或慢放键无效。
import { chromium, expect } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const url = new URL('../dist/index.html', import.meta.url)
const out = new URL('../evidence/', import.meta.url)
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({
    offline: true, viewport: { width: 1366, height: 768 }, reducedMotion: 'no-preference',
  })
  const shot = name => page.screenshot({ path: fileURLToPath(new URL(name + '.jpg', out)), quality: 94 })
  const stage = page.getByTestId('cut-stage')
  await page.goto(url.href)
  await expect(stage).toHaveAttribute('data-ready', 'true')
  await shot('office')
  await page.getByTitle('慢放镜头').click()
  await page.getByRole('button', { name: '转场音效' }).click()
  await page.getByTestId('seat-chen').click()
  await page.waitForTimeout(1650)
  await expect(stage).toHaveAttribute('data-phase', 'entering')
  await page.keyboard.press('Escape')
  await expect(stage).toHaveAttribute('data-phase', 'desktop')
  await shot('desktop')
  await page.keyboard.press('Escape')
  await expect(stage).toHaveAttribute('data-phase', 'office')
  await page.keyboard.press('2')
  await page.keyboard.press('Space')
  await expect(stage).toHaveAttribute('data-phase', 'desktop')

  url.hash = 'capture'
  await page.goto('about:blank')
  await page.goto(url.href)
  await page.waitForFunction(() => Boolean(window.cutFilm))
  for (const [mode, ms, name] of [['first', 501, 'click'], ['first', 615, 'pov'], ['comic', 417, 'comic']]) {
    await page.evaluate(args => window.cutFilm.frame(...args), [mode, ms])
    await shot(name)
  }
  for (const [width, height] of [[1366, 768], [1920, 1080]]) {
    await page.setViewportSize({ width, height })
    await page.reload()
    await page.waitForFunction(() => Boolean(window.cutFilm))
    await page.evaluate(async () => {
      const box = selector => document.querySelector(selector).getBoundingClientRect()
      for (const [name, start, end] of [['first', 600, 1300], ['daily', 130, 600], ['comic', 530, 900]]) {
        for (let i = 0; i <= 10; i++) {
          await window.cutFilm.frame(name, start + i * (end - start) / 10)
          const desktop = box('.live-desktop')
          const chat = box('.live-desktop .chat')
          const msg = box('.live-desktop .msg')
          if (msg.x < chat.x || msg.y < chat.y || msg.right > chat.right) throw Error('聊天内容越界')
          if (i === 10) {
            if (Math.abs(desktop.width - innerWidth) > 0.5 || Math.abs(desktop.height - innerHeight) > 0.5) {
              throw Error('未铺满桌面')
            }
          } else {
            const plate = box('.monitor')
            const dx = plate.x + plate.width * 323 / 1672 - desktop.x
            const dy = plate.y + plate.height * 93 / 941 - desktop.y
            if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5 || plate.left > 0 || plate.top > 0 ||
              plate.bottom < innerHeight || plate.right < innerWidth) throw Error('工位画面未对齐')
          }
        }
      }
    })
    console.log(width + '×' + height + ' 工位边界、聊天位置、满屏检查通过')
  }
} finally {
  await browser.close()
}

