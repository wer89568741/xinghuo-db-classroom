// 从 e01-preview 目录执行 node tests/journey.mjs。每个视口使用新的临时浏览器上下文。
import { access } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'

const entry = new URL('../dist/index.html', import.meta.url)
await access(entry)
const channel = process.env.CLASSROOM_BROWSER || 'chrome'
const browser = await chromium.launch({ channel })
const names = { chen: '陈一航', tang: '唐悦' }

async function run(width, height) {
  const label = `${channel} ${width}×${height}`
  const page = await browser.newPage({
    viewport: { width, height }, offline: true, reducedMotion: 'no-preference',
  })
  page.setDefaultTimeout(9000)
  const problems = []
  page.on('pageerror', err => problems.push(err.message))
  page.on('console', msg => { if (msg.type() === 'error') problems.push(msg.text()) })
  page.on('request', req => { if (/^https?:/i.test(req.url())) problems.push(req.url()) })
  page.on('websocket', sock => problems.push(sock.url()))

  const id = name => page.getByTestId(name)
  const field = name => page.locator('#e01-' + name)
  const lesson = id('lesson')
  const stage = value => expect(lesson).toHaveAttribute('data-stage', value)
  const phase = value => expect(lesson).toHaveAttribute('data-phase', value)
  const hero = value => expect(lesson).toHaveAttribute('data-hero', value)
  const beat = value => expect(id('prologue-stage')).toHaveAttribute('data-beat', value)
  const click = name => id(name).click()
  const choose = cid => id('class-select').selectOption(cid)
  const desktop = async () => {
    await stage('desktop')
    await phase('desktop')
    await expect(id('e01-desktop')).toBeVisible()
    await expect(id('skip-cut')).toBeHidden()
  }
  const office = async () => {
    await stage('office')
    await phase('office')
    await expect(id('desk-pin')).toBeVisible()
  }
  async function fit(scene) {
    const size = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(size, label + ' ' + scene + ' 横向溢出').toBeLessThanOrEqual(width)
  }
  async function select(who) {
    await stage('prologue')
    await beat('commute')
    await click('beat-next')
    await beat('select')
    await expect(id('confirm-hero-btn')).toBeDisabled()
    await click('preview-hero-' + (who === 'chen' ? 'tang' : 'chen'))
    await click('preview-hero-' + who)
    await hero('none')
    await fit('预览选角')
    await click('confirm-hero-btn')
    await hero(who)
    for (const scene of ['perspective', 'glass-door', 'reception', 'handoff']) {
      await beat(scene)
      if (scene === 'handoff') await expect(id('physical-slip-badge')).toBeVisible()
      await click('beat-next')
    }
    await office()
    await fit('办公室')
  }
  async function verifyDesk(who) {
    await desktop()
    const other = who === 'chen' ? 'tang' : 'chen'
    await expect(id('desktop-owner')).toContainText(names[who])
    await expect(id('e01-desktop')).toHaveAttribute('data-seat', who === 'chen' ? 'A' : 'B')
    await expect(id('dm-sender')).toHaveText(names[other])
    await expect(id('neighbor-first-dm')).toContainText('门的事儿')
    await expect(id('open-attachment')).toBeFocused()
    await fit('折叠附件')
    await click('open-attachment')
    await expect(id('slip-coop')).toContainText('5 箱')
    await expect(id('slip-warehouse')).toContainText('3 箱')
    await expect(id('slip-warehouse')).toContainText('本车已发完')
    await expect(field('q1')).toHaveValue('')
    await expect(id('latest-receipt-card')).toHaveCount(0)
    await fit('展开纸单')
    await click('open-lu-dialogue')
    await click('tutorial-next-btn')
    await expect(id('tutorial-speaker')).toHaveText('陈一航')
    await expect(id('tutorial-text')).toContainText('补两箱')
    await expect(id('tutorial-relation')).toContainText(who === 'chen' ? '我' : '邻座')
    await click('tutorial-next-btn')
    await expect(id('tutorial-speaker')).toHaveText('唐悦')
    await click('tutorial-next-btn')
    await click('tutorial-next-btn')
    await expect(id('lu-tutorial-dialog')).toBeHidden()
  }
  async function startCut(trigger, mode) {
    await click(trigger)
    await phase('entering')
    await expect(lesson).toHaveAttribute('data-mode', mode)
  }
  async function enterAgain(draft, checkMode) {
    await page.keyboard.press('Escape')
    await office()
    if (checkMode) await startCut('office-enter-btn', 'daily')
    else await click('office-enter-btn')
    await desktop()
    await expect(field('q1')).toBeFocused()
    await expect(field('q1')).toHaveValue(draft)
  }

  const a = '演示 A 班的第一问'
  const b = '演示 B 班的第一问'
  let step = '打开离线预览'
  try {
    await page.goto(entry.href)
    await expect(id('class-select')).toHaveValue('A')
    await click('mute')
    await select('chen')
    step = '首次推镜暂停和恢复'
    await startCut('desk-pin', 'first')
    await click('pause')
    await expect(id('resume')).toBeVisible()
    // 特意越过完整首镜时长，验证暂停时没有旧回调将课堂带向下一阶段。
    await page.waitForTimeout(1450)
    await phase('entering')
    await click('resume')
    await verifyDesk('chen')
    step = '圈选与未完成交接'
    await click('evidence-coop-qty')
    await click('evidence-wh-remark')
    await expect(id('circled-count')).toContainText('2')
    await click('confirm-handoff-btn')
    await expect(id('latest-receipt-card')).toContainText('未完成项保留收课')
    await expect(id('confirm-handoff-btn')).toBeDisabled()
    await field('q1').click()
    await field('q1').fill(a)
    step = '日常切入和焦点恢复'
    await enterAgain(a, true)
    await click('leave-computer-btn')
    await office()
    step = '剧情切入中暂停并换班'
    await startCut('comic-mode', 'comic')
    await click('pause')
    await expect(id('resume')).toBeVisible()
    await choose('B')
    await beat('commute')
    await page.waitForTimeout(1050)
    await hero('none')
    await stage('prologue')
    step = '唐悦初次进入和返回'
    await select('tang')
    await click('desk-pin')
    await verifyDesk('tang')
    await expect(id('circled-count')).toContainText('0')
    await field('q1').click()
    await field('q1').fill(b)
    await enterAgain(b, false)
    step = '刷新并恢复非默认班级'
    await page.reload()
    await expect(id('class-select')).toHaveValue('B')
    await desktop()
    await hero('tang')
    await expect(field('q1')).toHaveValue(b)
    await choose('A')
    await office()
    await hero('chen')
    step = '重看和剧情切入'
    await click('office-rewatch-btn')
    await beat('commute')
    await click('exit-rewatch')
    await office()
    await startCut('comic-mode', 'comic')
    await desktop()
    await expect(field('q1')).toHaveValue(a)
    await expect(id('circled-count')).toContainText('2')
    await expect(id('latest-receipt-card')).toContainText('#1')
    step = '补齐三问和确认去重'
    for (const choice of ['reship', 'complete', 'verify']) {
      await click('judgment-' + choice)
      await expect(id('judgment-' + choice)).toHaveAttribute('aria-pressed', 'true')
    }
    await expect(id('e01-desktop')).not.toContainText('两位陈老师')
    for (const key of ['fact', 'assumption', 'missing-field', 'q2', 'q3']) {
      await field(key).fill('A 班演示输入 ' + key)
    }
    await click('confirm-handoff-btn')
    await expect(id('latest-receipt-card')).toContainText('#2')
    await expect(id('latest-receipt-card')).toContainText('已完成三问交接')
    await expect(id('confirm-handoff-btn')).toBeDisabled()
    await choose('B')
    await expect(field('q1')).toHaveValue(b)
    await expect(field('q2')).toHaveValue('')
    await expect(id('latest-receipt-card')).toHaveCount(0)
    await choose('A')
    await expect(id('latest-receipt-card')).toContainText('#2')
    step = '跳过、减少动态、序章直达'
    await click('leave-computer-btn')
    await office()
    await startCut('office-enter-btn', 'daily')
    await click('skip-cut')
    await desktop()
    await click('reduce')
    await expect(id('reduce')).toHaveAttribute('aria-pressed', 'true')
    await click('leave-computer-btn')
    await office()
    await click('desk-pin')
    await desktop()
    await choose('C')
    await click('skip-to-paper')
    await click('preview-hero-tang')
    await click('confirm-hero-jump-paper')
    await desktop()
    await expect(id('skip-handoff-summary')).toBeVisible()
    await expect(id('folded-attachment-gate')).toBeVisible()
    expect(problems).toEqual([])
    console.log(label, '通过 · 双主角、分镜、暂停换班、刷新、重看、圈选、交接、直达与离线')
  } catch (err) {
    console.error(label, step, problems, await lesson.evaluate(el => ({ ...el.dataset })).catch(() => null))
    throw err
  } finally {
    await page.close()
  }
}

try {
  await run(1366, 768)
  await run(1920, 1080)
} finally {
  await browser.close()
}
