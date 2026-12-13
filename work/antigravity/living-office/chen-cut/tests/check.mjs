// 从仓库根运行 node work/antigravity/living-office/chen-cut/tests/check.mjs
import { access } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium, expect } from '@playwright/test'

const entry = new URL('../dist/index.html', import.meta.url)
await access(fileURLToPath(entry))
const channel = process.env.CLASSROOM_BROWSER || 'chrome'
const browser = await chromium.launch({ channel })

async function check(width, height, reduced) {
  const label = `${channel} ${width}×${height} ${reduced ? '减少动态' : '正常'}`
  const page = await browser.newPage({
    viewport: { width, height },
    offline: true,
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  })
  const errors = []
  page.setDefaultTimeout(8000)
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
  page.on('request', req => {
    if (/^https?:/i.test(req.url())) errors.push('离线小样尝试访问 ' + req.url())
  })

  const stage = page.getByTestId('cut-stage')
  const button = name => page.getByTestId(name)
  const desk = page.locator('.live-desktop')
  const editor = desk.getByTestId('ssms-editor')
  const stock = desk.getByTestId('shop-P1').locator('.stock strong')
  const phase = name => expect(stage).toHaveAttribute('data-phase', name, { timeout: 8000 })
  const timings = []
  let draft
  try {
    await page.goto(entry.href)
    await expect(stage).toHaveAttribute('data-ready', 'true', { timeout: 15000 })
    await phase('office')

    // 记录状态转换，区分一次完整进入、重复进入和被跳过的镜头。
    await stage.evaluate(root => {
      const trace = []
      window.cutTrace = trace
      document.addEventListener('click', event => {
        if (event.target.closest('[data-testid="enter"]') && !trace.length) {
          trace.push({ phase: 'start', time: performance.now() })
        }
      }, true)
      new MutationObserver(() => {
        trace.push({ phase: root.dataset.phase, time: performance.now() })
      }).observe(root, { attributes: true, attributeFilter: ['data-phase'] })
    })

    async function round(mode, { double = false, skip = false, escape = false } = {}) {
      await button('mode-' + mode).click()
      await page.evaluate(() => { window.cutTrace.length = 0 })
      if (double) await button('enter').dblclick()
      else await button('enter').click()
      if (skip) {
        await phase('entering')
        await button('skip').click({ timeout: 1800 })
      }
      await phase('desktop')
      await expect(editor).toBeFocused()
      await expect(editor).toBeEditable()
      await expect(button('skip')).toBeHidden()
      await expect(stock).toHaveText('5')
      if (draft === undefined) {
        await expect(desk.getByTestId('ssms-run')).toBeEnabled()
        await page.keyboard.press('F5')
        // 完成批次后程序会自动切选项卡，需在此之后查看模拟 547。
        await page.waitForTimeout(600)
        await expect(desk.getByTestId('ssms-run')).toBeEnabled()
        await desk.getByTestId('ssms-messages-tab').click()
        await expect(desk.getByTestId('ssms-messages')).toContainText(/547[\s\S]*CHECK/)
        await expect(stock).toHaveText('5')
        draft = (await editor.inputValue()) + '\n-- 陈一航 · 保留草稿'
        await editor.fill(draft)
      } else {
        await expect(editor).toHaveValue(draft)
      }
      if (escape) await page.keyboard.press('Escape')
      else await button('back').click()
      await phase('office')
      // 立即跳过再返回时，原定入场结束回调也不能把人带回桌面。
      if (skip) await page.waitForTimeout(1550)
      await phase('office')
      await expect(button('enter')).toBeEnabled()
      const trace = await page.evaluate(() => window.cutTrace)
      const phases = trace.map(item => item.phase)
      expect(phases[0]).toBe('start')
      expect(phases.filter(p => p === 'desktop')).toHaveLength(1)
      expect(phases.filter(p => p === 'office')).toHaveLength(1)
      if (!reduced) expect(phases.filter(p => p === 'entering')).toHaveLength(1)
      const elapsed = Math.round(trace.find(item => item.phase === 'desktop').time - trace[0].time)
      if (reduced) expect(elapsed, '减少动态仍在播放完整转场').toBeLessThan(800)
      timings.push(`${mode}${skip ? ' 跳过' : ''} ${elapsed}ms`)
    }

    await round('first', { double: !reduced, escape: true })
    if (!reduced) {
      await round('daily')
      await round('comic', { escape: true })
      await round('first', { skip: true })
    }
    expect(errors).toEqual([])
    console.log(label, '通过', timings.join('，'))
  } catch (error) {
    console.error(label, '失败', timings, errors, await stage.getAttribute('data-phase', { timeout: 500 }).catch(() => '未加载'))
    throw error
  } finally {
    await page.close()
  }
}

try {
  for (const [w, h] of [[1366, 768], [1920, 1080]]) {
    await check(w, h, false)
    await check(w, h, true)
  }
} finally {
  await browser.close()
}
