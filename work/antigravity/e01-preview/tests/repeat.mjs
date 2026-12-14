// 两位主角各自从入职开始，逐次完整播放入场和返回。无需课堂服务。
import { access } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'

const entry = new URL('../dist/index.html', import.meta.url)
await access(entry)
const channel = process.env.CLASSROOM_BROWSER || 'chrome'
const browser = await chromium.launch({ channel })

async function repeat(hero, seat, neighbor) {
  const page = await browser.newPage({
    offline: true, viewport: { width: 1366, height: 768 }, reducedMotion: 'no-preference',
  })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('request', r => { if (/^https?:/i.test(r.url())) errors.push(r.url()) })
  page.on('requestfailed', r => errors.push(r.url()))
  page.on('websocket', s => errors.push(s.url()))
  page.setDefaultTimeout(12000)
  const id = name => page.getByTestId(name)
  const lesson = id('lesson')
  const mini = id('e01-mini')
  const pin = id('desk-pin')
  const draft = page.locator('#e01-q1')
  const phase = name => expect(lesson).toHaveAttribute('data-phase', name, { timeout: 12000 })
  let n = 0
  try {
    await page.goto(entry.href)
    await id('beat-next').click()
    await id('preview-hero-' + hero).click()
    await id('confirm-hero-btn').click()
    await id('beat-tab-handoff').click()
    await id('beat-next').click()
    await expect(lesson).toHaveAttribute('data-stage', 'office')
    await expect(id('live-office')).toHaveAttribute('data-ready', 'true')
    const scene = await id('live-office').getAttribute('data-scene-key')
    expect(scene).toBeTruthy()
    await expect(mini).toHaveAttribute('data-open', 'false')
    await expect(mini.locator('circle')).toHaveCount(1)
    await expect(id('reduce')).toHaveAttribute('aria-pressed', 'false')

    // 不依赖固定延时。记录所有阶段变化，双击也只能出现一组完整的进入和返回。
    await lesson.evaluate(el => {
      window.repeatTrace = []
      const observer = new MutationObserver(records => {
        for (const record of records) window.repeatTrace.push(record.oldValue)
      })
      observer.observe(el, { attributes: true, attributeOldValue: true, attributeFilter: ['data-phase'] })
    })
    const text = i => '演示班 ' + hero + ' · 第 ' + i + ' 次核对'
    for (n = 1; n <= 10; n++) {
      const mode = n === 1 ? 'first' : n % 4 === 0 ? 'comic' : 'daily'
      if (mode === 'comic') await id('comic-mode').click()
      else if (n % 2 === 1) await id('hero-screen-hit').dblclick()
      else await pin.click()
      await phase('desktop')
      await expect(lesson).toHaveAttribute('data-mode', mode)
      await expect(id('e01-desktop')).toHaveAttribute('data-seat', seat)
      await expect(id('dm-sender')).toHaveText(neighbor)
      if (n === 1) {
        await expect(id('open-attachment')).toBeFocused()
        await id('open-attachment').click()
        await expect(draft).toHaveValue('')
        await id('evidence-coop-qty').click()
        await id('evidence-wh-remark').click()
      } else {
        await expect(draft).toBeFocused()
        await expect(draft).toHaveValue(text(n - 1))
      }
      await expect(id('folded-attachment-gate')).toBeHidden()
      await expect(id('slip-coop')).toContainText('5 箱')
      await expect(id('slip-warehouse')).toContainText('本车已发完')
      await expect(id('circled-count')).toContainText('2')
      for (const token of ['coop-qty', 'wh-remark']) {
        await expect(id('evidence-' + token)).toHaveAttribute('aria-pressed', 'true')
      }
      await draft.fill(text(n))
      if (n % 2 === 1) await page.keyboard.press('Escape')
      else await id('leave-computer-btn').click()
      await phase('office')
      await expect(pin).toBeFocused()
      await expect(id('live-office')).toHaveAttribute('data-scene-key', scene)
      await expect(mini).toBeVisible()
      await expect(mini).toHaveAttribute('data-open', 'true')
      await expect(mini.locator('circle')).toHaveCount(0)
      await expect(mini.locator('rect[height="28"]')).toHaveCount(2)
      const trace = await page.evaluate(() => window.repeatTrace.splice(0))
      expect(trace).toEqual(['office', 'entering', 'desktop', 'returning'])
    }
    expect(errors).toEqual([])
    console.log(channel, hero, seat + ' 桌离线通过 10 次，含 5 次双击、2 次剧情分镜、焦点、草稿、圈选与缩略屏')
  } catch (error) {
    console.error(channel, hero, '第', n, '轮异常', errors, await lesson.evaluate(el => ({
      ...el.dataset, trace: window.repeatTrace, focus: document.activeElement?.id,
    })).catch(() => null))
    throw error
  } finally {
    await page.close()
  }
}

try {
  await repeat('chen', 'A', '唐悦')
  await repeat('tang', 'B', '陈一航')
} finally {
  await browser.close()
}
