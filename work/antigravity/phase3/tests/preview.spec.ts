import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'

const here = path.dirname(fileURLToPath(import.meta.url))
const screenshotDir = path.resolve(here, '../screenshots')

async function enforceOffline(page: Page) {
  const externalUrls: string[] = []
  await page.route('**/*', (route) => {
    const url = route.request().url()
    if (
      url.startsWith('http://127.0.0.1:') ||
      url.startsWith('http://localhost:') ||
      url.startsWith('data:') ||
      url.startsWith('blob:')
    ) {
      return route.continue()
    }
    externalUrls.push(url)
    return route.abort()
  })
  return externalUrls
}

async function switchClass(page: Page, cid: 'A' | 'B' | 'C' | 'D') {
  await page.getByTestId('classes-btn').click()
  await page.getByTestId(`switch-class-${cid}`).click()
}

test('双主角路线各进出十次，验证座位、署名、跳过、重看、焦点恢复、连点与不改变补发归属', async ({ page }) => {
  const external = await enforceOffline(page)
  await page.goto('/')

  // === 路线一：A 班选陈一航（A 桌）完整走通序章 ===
  await expect(page.getByTestId('prologue-stage')).toHaveAttribute('data-beat', 'commute')
  await page.getByTestId('beat-next').click()
  await expect(page.getByTestId('prologue-stage')).toHaveAttribute('data-beat', 'select')

  // 初次预览前确认按钮不可用
  await expect(page.getByTestId('confirm-hero-btn')).toBeDisabled()

  // 反复预览唐悦与陈一航，不会提前选定
  await page.getByTestId('preview-hero-tang').click()
  await expect(page.getByTestId('hero-preview-summary')).toContainText('唐悦（固定 B 桌）')
  await expect(page.getByTestId('hero-preview-summary')).toContainText('陈一航')
  await expect(page.getByTestId('first-lesson-module')).toHaveAttribute('data-hero', 'none')

  await page.getByTestId('preview-hero-chen').click()
  await expect(page.getByTestId('hero-preview-summary')).toContainText('陈一航（固定 A 桌）')
  await expect(page.getByTestId('hero-preview-summary')).toContainText('唐悦')

  // 教师第二次确认才选定陈一航
  await page.getByTestId('confirm-hero-btn').click()
  await expect(page.getByTestId('first-lesson-module')).toHaveAttribute('data-hero', 'chen')
  await expect(page.getByTestId('prologue-stage')).toHaveAttribute('data-beat', 'perspective')
  await expect(page.getByTestId('prologue-lines')).toContainText('给新同事指错路')

  // 玻璃门「推」：邻座唐悦说保密约定
  await page.getByTestId('beat-next').click()
  await expect(page.getByTestId('prologue-stage')).toHaveAttribute('data-beat', 'glass-door')
  await expect(page.getByTestId('prologue-lines')).toContainText('唐悦')
  await expect(page.getByTestId('prologue-lines')).toContainText('别写进周报')

  // 前台领工牌 -> 许岚派发实体纸单
  await page.getByTestId('beat-next').click()
  await expect(page.getByTestId('prologue-stage')).toHaveAttribute('data-beat', 'reception')
  await page.getByTestId('beat-next').click()
  await expect(page.getByTestId('prologue-stage')).toHaveAttribute('data-beat', 'handoff')
  await expect(page.getByTestId('physical-slip-badge')).toBeVisible()

  // 进入 Q 版常驻办公室（静态占位 OfficeStage）
  await page.getByTestId('beat-next').click()
  const officeStage = page.getByTestId('office-stage')
  await expect(officeStage).toBeVisible()
  await expect(officeStage).toHaveAttribute('data-hero', 'chen')
  await expect(officeStage).toHaveAttribute('data-active', 'true')
  const chenSceneKey = await officeStage.getAttribute('data-scene-key')
  expect(chenSceneKey).toBeTruthy()

  // 连点主角屏幕只进入一次，且不误触桌面上的展开附件按钮
  await page.getByTestId('hero-monitor').dblclick()
  await expect(page.getByTestId('e01-desktop')).toBeVisible()
  await expect(page.getByTestId('folded-attachment-gate')).toBeVisible()
  await expect(officeStage).toHaveAttribute('data-active', 'false')
  await expect(officeStage).toHaveAttribute('data-scene-key', chenSceneKey!)

  // 核对宿主事件日志中仅记录一次 enter-computer
  await page.getByTestId('history-btn').click()
  const enterEvents = page.getByTestId('host-event-log').locator('code', { hasText: 'enter-computer' })
  await expect(enterEvents).toHaveCount(1)
  await page.getByTestId('panel-history').getByRole('button', { name: '关闭面板' }).click()

  // 核对署名与首条私信
  await expect(page.getByTestId('desktop-owner')).toContainText('陈一航的电脑 · A 桌')
  await expect(page.getByTestId('desktop-neighbor')).toContainText('邻座：唐悦（B 桌）')
  await expect(page.getByTestId('dm-sender')).toHaveText('唐悦')
  await expect(page.getByTestId('neighbor-first-dm')).toContainText('门的事儿，说好了啊。')

  // 展开附件并输入一条草稿以便验证焦点与保留
  await page.getByTestId('open-attachment').click()
  await page.locator('#e01-q1').click()
  await page.locator('#e01-q1').fill('这两张单子是同一笔吗？')

  // 检查与陆工对话：陈一航提补发（我 · A 桌），唐悦反问（邻座 · B 桌）
  await page.getByTestId('open-lu-dialogue').click()
  await page.getByTestId('tutorial-next-btn').click()
  await expect(page.getByTestId('tutorial-speaker')).toHaveText('陈一航')
  await expect(page.getByTestId('tutorial-relation')).toContainText('我 · A 桌')
  await expect(page.getByTestId('tutorial-text')).toContainText('五减三，补两箱')
  await page.getByTestId('tutorial-next-btn').click()
  await expect(page.getByTestId('tutorial-speaker')).toHaveText('唐悦')
  await expect(page.getByTestId('tutorial-relation')).toContainText('邻座 · B 桌')
  await page.getByTestId('tutorial-next-btn').click()
  await page.getByTestId('tutorial-next-btn').click()
  await expect(page.locator('#e01-q1')).toBeFocused()

  // 连续进出陈一航电脑 10 次，验证 sceneKey 不变、active 切换、焦点与内容恢复
  for (let i = 0; i < 10; i++) {
    await page.getByTestId('leave-computer-btn').click()
    await expect(officeStage).toBeVisible()
    await expect(officeStage).toHaveAttribute('data-active', 'true')
    await expect(officeStage).toHaveAttribute('data-scene-key', chenSceneKey!)
    await expect(page.getByTestId('hero-monitor')).toBeFocused()

    await page.getByTestId('hero-monitor').click()
    await expect(page.getByTestId('e01-desktop')).toBeVisible()
    await expect(officeStage).toHaveAttribute('data-active', 'false')
    await expect(officeStage).toHaveAttribute('data-scene-key', chenSceneKey!)
    await expect(page.locator('#e01-q1')).toBeFocused()
    await expect(page.locator('#e01-q1')).toHaveValue('这两张单子是同一笔吗？')
  }

  // 重看序章不重置进度
  await page.getByTestId('rewatch-prologue-btn').click()
  await expect(page.getByTestId('prologue-stage')).toHaveAttribute('data-beat', 'commute')
  await page.getByTestId('exit-rewatch').click()
  await page.getByTestId('office-enter-btn').click()
  await expect(page.locator('#e01-q1')).toHaveValue('这两张单子是同一笔吗？')

  // === 路线二：切换到 B 班选唐悦（B 桌），验证跳过序章直进纸单与 10 次进出 ===
  await switchClass(page, 'B')
  await page.getByTestId('skip-to-paper').click()
  await expect(page.getByTestId('prologue-stage')).toHaveAttribute('data-beat', 'select')
  await page.getByTestId('preview-street-tang').click()
  await page.getByTestId('confirm-hero-jump-paper').click()

  await expect(page.getByTestId('e01-desktop')).toBeVisible()
  await expect(page.getByTestId('skip-handoff-summary')).toBeVisible()
  await expect(page.getByTestId('desktop-owner')).toContainText('唐悦的电脑 · B 桌')
  await expect(page.getByTestId('desktop-neighbor')).toContainText('邻座：陈一航（A 桌）')
  await expect(page.getByTestId('dm-sender')).toHaveText('陈一航')

  // 选角为唐悦时，提出补发的依然是陈一航（只是身份变为邻座 · A 桌）
  await page.getByTestId('open-lu-dialogue').click()
  await page.getByTestId('tutorial-next-btn').click()
  await expect(page.getByTestId('tutorial-speaker')).toHaveText('陈一航')
  await expect(page.getByTestId('tutorial-relation')).toContainText('邻座 · A 桌')
  await expect(page.getByTestId('tutorial-text')).toContainText('五减三，补两箱')
  await page.getByTestId('tutorial-next-btn').click()
  await expect(page.getByTestId('tutorial-speaker')).toHaveText('唐悦')
  await expect(page.getByTestId('tutorial-relation')).toContainText('我 · B 桌')
  await page.getByTestId('tutorial-next-btn').click()
  await page.getByTestId('tutorial-next-btn').click()

  await page.getByTestId('open-attachment').click()
  await page.locator('#e01-fact').click()
  await page.locator('#e01-fact').fill('合作社 5 箱，仓库 3 箱本车已发完')

  const tangSceneKey = await page.getByTestId('office-stage').getAttribute('data-scene-key')
  expect(tangSceneKey).toBeTruthy()
  expect(tangSceneKey).not.toBe(chenSceneKey)

  for (let i = 0; i < 10; i++) {
    await page.getByTestId('leave-computer-btn').click()
    await expect(page.getByTestId('office-stage')).toHaveAttribute('data-hero', 'tang')
    await expect(page.getByTestId('office-stage')).toHaveAttribute('data-active', 'true')
    await expect(page.getByTestId('office-stage')).toHaveAttribute('data-scene-key', tangSceneKey!)
    await expect(page.getByTestId('hero-monitor')).toBeFocused()

    await page.getByTestId('hero-monitor').click()
    await expect(page.getByTestId('e01-desktop')).toBeVisible()
    await expect(page.getByTestId('office-stage')).toHaveAttribute('data-active', 'false')
    await expect(page.getByTestId('office-stage')).toHaveAttribute('data-scene-key', tangSceneKey!)
    await expect(page.locator('#e01-fact')).toBeFocused()
    await expect(page.locator('#e01-fact')).toHaveValue('合作社 5 箱，仓库 3 箱本车已发完')
  }

  expect(external).toEqual([])
})

test('纸单三种判断、无提前揭示、未完成收课、防重复提交与 K001–K002 环境核对栏', async ({ page }) => {
  const external = await enforceOffline(page)
  await page.goto('/')

  // 快速选陈一航并展开附件
  await page.getByTestId('skip-to-paper').click()
  await page.getByTestId('preview-hero-chen').click()
  await page.getByTestId('confirm-hero-jump-paper').click()
  await page.getByTestId('open-attachment').click()

  // 并排两单与零预填校验
  await expect(page.getByTestId('slip-coop')).toContainText('5 箱')
  await expect(page.getByTestId('slip-coop')).toContainText('缺失')
  await expect(page.getByTestId('slip-warehouse')).toContainText('3 箱')
  await expect(page.getByTestId('slip-warehouse')).toContainText('本车已发完')
  await expect(page.locator('#e01-fact')).toHaveValue('')
  await expect(page.locator('#e01-assumption')).toHaveValue('')
  await expect(page.locator('#e01-missing-field')).toHaveValue('')
  await expect(page.locator('#e01-q1')).toHaveValue('')
  await expect(page.locator('#e01-q2')).toHaveValue('')
  await expect(page.locator('#e01-q3')).toHaveValue('')

  // 1) 未完成收课可直接交接给许岚，并防重复提交
  await page.getByTestId('confirm-handoff-btn').click()
  await expect(page.getByTestId('latest-receipt-card')).toContainText('未完成项保留收课')
  await expect(page.getByTestId('confirm-handoff-btn')).toBeDisabled()

  // 2) 验证三种判断：补发 -> 已发完 -> 先核对，且不提前确认“两位陈老师”
  await page.getByTestId('judgment-reship').click()
  await expect(page.getByTestId('judgment-followup')).toContainText('老周')
  await expect(page.getByTestId('judgment-followup')).toContainText('下一车')

  await page.getByTestId('judgment-complete').click()
  await expect(page.getByTestId('judgment-followup')).toContainText('唐悦')
  await expect(page.getByTestId('judgment-followup')).toContainText('本车')
  await expect(page.getByTestId('judgment-followup')).toContainText('首次判断：先补发 2 箱')

  await page.getByTestId('judgment-verify').click()
  await expect(page.getByTestId('judgment-followup')).toContainText('陆工')
  await expect(page.locator('body')).not.toContainText('两位陈老师')

  // 3) 圈选证据、填事实/假设/待补字段与三个问题 -> 完成交接 #2
  await page.getByTestId('evidence-coop-qty').click()
  await page.getByTestId('evidence-wh-qty').click()
  await page.getByTestId('evidence-wh-remark').click()
  await page.getByTestId('evidence-coop-no-id').click()
  await expect(page.getByTestId('circled-count')).toContainText('4')

  await page.locator('#e01-fact').fill('合作社单记 5 箱，仓库记 3 箱本车已发完，均无共同单号')
  await page.locator('#e01-assumption').fill('默认两张纸属于同一笔订单且未分车发货')
  await page.locator('#e01-missing-field').fill('统一订单号、客户编号、发货批次号')
  await page.locator('#e01-q1').fill('5 箱与 3 箱是否对应同一笔订单？')
  await page.locator('#e01-q2').fill('“本车已发完”外是否还有下一车在途？')
  await page.locator('#e01-q3').fill('除姓名外还可用什么字段区分收货人？')

  await expect(page.getByTestId('confirm-handoff-btn')).toBeEnabled()
  await page.getByTestId('confirm-handoff-btn').click()
  await expect(page.getByTestId('latest-receipt-card')).toContainText('#2')
  await expect(page.getByTestId('latest-receipt-card')).toContainText('已完成三问交接')
  await expect(page.getByTestId('confirm-handoff-btn')).toBeDisabled()

  // 查看交接详情且无评分字样
  await page.getByTestId('view-receipt-detail').click()
  await expect(page.getByTestId('receipt-detail-modal')).toContainText('已完成三问交接')
  await expect(page.getByTestId('receipt-detail-modal')).not.toContainText('得分')
  await page.getByTestId('receipt-detail-modal').getByRole('button', { name: '返回电脑' }).click()

  // 4) K001-K002 课程交付目标与连接环境核对栏（初始全部待验 + 凭据提醒）
  await page.getByTestId('tab-env').click()
  await expect(page.getByTestId('env-summary-badge')).toContainText('4 / 4 项待验')
  await page.locator('#env-note-connection').fill('password=unsafe_demo')
  await expect(page.getByTestId('cred-warn-connection')).toBeVisible()
  await page.getByTestId('cred-warn-connection').getByRole('button', { name: '清空此项' }).click()
  await expect(page.locator('#env-note-connection')).toHaveValue('')
  await page.getByTestId('env-sqlServer-verified').click()
  await expect(page.getByTestId('env-summary-badge')).toContainText('3 / 4 项待验')

  expect(external).toEqual([])
})

test('在选角、开附件、整理三个问题三处暂停、切班与返回，互不串稿且无重复提交', async ({ page }) => {
  const external = await enforceOffline(page)
  await page.goto('/')

  // === 检查点 1：选角阶段暂停并切班 ===
  await page.getByTestId('beat-next').click()
  await page.getByTestId('preview-hero-chen').click()
  await page.keyboard.press('F8')
  await expect(page.getByTestId('pause-overlay')).toBeVisible()
  await expect(page.locator('main')).toHaveAttribute('inert', '')

  await switchClass(page, 'B')
  await expect(page.getByTestId('pause-overlay')).toHaveCount(0)
  await expect(page.getByTestId('prologue-stage')).toHaveAttribute('data-beat', 'commute')

  await switchClass(page, 'A')
  await expect(page.getByTestId('prologue-stage')).toHaveAttribute('data-beat', 'select')
  await expect(page.getByTestId('first-lesson-module')).toHaveAttribute('data-hero', 'none')

  // === 检查点 2：开附件前暂停并切班 ===
  await page.getByTestId('preview-hero-chen').click()
  await page.getByTestId('confirm-hero-jump-paper').click()
  await expect(page.getByTestId('folded-attachment-gate')).toBeVisible()
  await page.keyboard.press('F8')
  await expect(page.getByTestId('pause-overlay')).toBeVisible()

  await switchClass(page, 'B')
  await page.getByTestId('skip-to-paper').click()
  await page.getByTestId('preview-hero-tang').click()
  await page.getByTestId('confirm-hero-jump-paper').click()
  await page.getByTestId('open-attachment').click()
  await page.getByTestId('evidence-wh-remark').click()
  await page.locator('#e01-q1').fill('B班专属问题一')

  await switchClass(page, 'A')
  // A 班仍停在未展开附件页，不串入 B 班的展开状态或文案
  await expect(page.getByTestId('folded-attachment-gate')).toBeVisible()
  await expect(page.getByTestId('desktop-owner')).toContainText('陈一航')

  // === 检查点 3：整理三个问题时暂停、切班与返回 ===
  await page.getByTestId('open-attachment').click()
  await expect(page.locator('#e01-q1')).toHaveValue('')
  await page.locator('#e01-q1').fill('A班专属问题一')
  await page.locator('#e01-q2').fill('A班专属问题二')
  await page.locator('#e01-q3').fill('A班专属问题三')
  await page.getByTestId('judgment-verify').click()
  await page.keyboard.press('F8')
  await expect(page.getByTestId('pause-overlay')).toBeVisible()

  await switchClass(page, 'B')
  await expect(page.getByTestId('desktop-owner')).toContainText('唐悦')
  await expect(page.locator('#e01-q1')).toHaveValue('B班专属问题一')
  await expect(page.locator('#e01-q2')).toHaveValue('')

  await switchClass(page, 'A')
  await expect(page.getByTestId('desktop-owner')).toContainText('陈一航')
  await expect(page.locator('#e01-q1')).toHaveValue('A班专属问题一')
  await expect(page.locator('#e01-q2')).toHaveValue('A班专属问题二')
  await expect(page.locator('#e01-q3')).toHaveValue('A班专属问题三')

  // A 班确认交接后，切到 B 班确认交接记录互不串稿
  await page.getByTestId('confirm-handoff-btn').click()
  await expect(page.getByTestId('latest-receipt-card')).toContainText('#1')
  await switchClass(page, 'B')
  await expect(page.getByTestId('latest-receipt-card')).toHaveCount(0)

  expect(external).toEqual([])
})

test('断外网验证 1280×720 与 1920×1080 两种视口、静音、减少动态及宿主切课返回刷新 sceneKey', async ({ page }) => {
  const external = await enforceOffline(page)
  await page.goto('/')

  async function checkNoHorizontalOverflow(label: string) {
    for (const [width, height] of [
      [1280, 720],
      [1920, 1080],
    ] as const) {
      await page.setViewportSize({ width, height })
      const scrollWidth = await page.evaluate(async () => {
        await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
        return document.documentElement.scrollWidth
      })
      expect(scrollWidth, `${label} @ ${width}×${height}`).toBeLessThanOrEqual(width)
    }
    await page.setViewportSize({ width: 1280, height: 720 })
  }

  // 默认静音可读 + 开启减少动态效果
  await expect(page.getByTestId('mute-btn')).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('settings-btn').click()
  await page.getByTestId('setting-reduced-switch').click()
  await page.getByTestId('panel-settings').getByRole('button', { name: '关闭面板' }).click()
  await expect(page.locator('.p3-shell')).toHaveClass(/reduce-motion/)

  await checkNoHorizontalOverflow('序章相遇')
  await page.getByTestId('beat-next').click()
  await page.getByTestId('preview-hero-chen').click()
  await checkNoHorizontalOverflow('转角选角')
  await page.getByTestId('confirm-hero-btn').click()
  await page.getByTestId('beat-next').click()
  await page.getByTestId('beat-next').click()
  await page.getByTestId('beat-next').click()
  await page.getByTestId('beat-next').click()

  // 办公室（reduced 已透传至 OfficeStage）
  const stage = page.getByTestId('office-stage')
  await expect(stage).toHaveAttribute('data-reduced', 'true')
  const keyBeforeJump = await stage.getAttribute('data-scene-key')
  await checkNoHorizontalOverflow('Q版静态办公室')

  // 切到宿主已有课次 E09 再返回 E01，sceneKey 必须更新
  await page.getByTestId('jump-e09').click()
  await expect(page.getByTestId('host-lesson-handoff')).toContainText('第 09 次课')
  await page.getByTestId('return-e01-btn').click()
  const keyAfterJump = await stage.getAttribute('data-scene-key')
  expect(keyAfterJump).not.toBe(keyBeforeJump)

  // 进入电脑并检查纸单与 K001-K002 视口
  await page.getByTestId('hero-monitor').click()
  await checkNoHorizontalOverflow('对折附件桌面')
  await page.getByTestId('open-attachment').click()
  await checkNoHorizontalOverflow('工单01纸单工作区')
  await page.getByTestId('tab-env').click()
  await checkNoHorizontalOverflow('K001-K002环境核对栏')

  expect(external).toEqual([])
})

test('导出代表性验收截图至 phase3/screenshots/', async ({ page }) => {
  fs.mkdirSync(screenshotDir, { recursive: true })
  await enforceOffline(page)
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/')

  async function waitArtReady() {
    await page.evaluate(async () => {
      const imgs = Array.from(document.querySelectorAll<HTMLImageElement>('img'))
      await Promise.all(
        imgs.map((img) =>
          img.complete && img.naturalWidth > 0
            ? img.decode().catch(() => {})
            : new Promise<void>((resolve) => {
                img.addEventListener('load', () => resolve(), { once: true })
                img.addEventListener('error', () => resolve(), { once: true })
              }),
        ),
      )
      await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
    })
  }

  // 开启减少动态，保证截图画面处于最终稳态
  await page.getByTestId('settings-btn').click()
  await page.getByTestId('setting-reduced-switch').click()
  await page.getByTestId('panel-settings').getByRole('button', { name: '关闭面板' }).click()

  // 1. 转角定格选角
  await page.getByTestId('beat-next').click()
  await page.getByTestId('preview-hero-chen').click()
  await waitArtReady()
  await page.screenshot({ path: path.join(screenshotDir, '01-prologue-select.png'), animations: 'disabled' })

  // 2. 玻璃门「推」
  await page.getByTestId('confirm-hero-btn').click()
  await page.getByTestId('beat-next').click()
  await expect(page.locator('.p3-story-art')).toHaveAttribute('data-scene-art', 'glass-door')
  await waitArtReady()
  await page.screenshot({ path: path.join(screenshotDir, '02-prologue-glass-door.png'), animations: 'disabled' })

  // 3. 许岚派发实体纸单与研发一组交接
  await page.getByTestId('beat-next').click()
  await page.getByTestId('beat-next').click()
  await expect(page.locator('.p3-story-art')).toHaveAttribute('data-scene-art', 'handoff')
  await waitArtReady()
  await page.screenshot({ path: path.join(screenshotDir, '03-prologue-handoff.png'), animations: 'disabled' })

  // 4. Q 版静态办公室（OfficeStage 占位）
  await page.getByTestId('beat-next').click()
  await expect(page.getByTestId('office-stage')).toBeVisible()
  await waitArtReady()
  await page.screenshot({ path: path.join(screenshotDir, '04-office-static-stage.png'), animations: 'disabled' })

  // 5. 主角电脑桌面 + 邻座首条私信 + 对折附件
  await page.getByTestId('hero-monitor').click()
  await expect(page.getByTestId('folded-attachment-gate')).toBeVisible()
  await waitArtReady()
  await page.screenshot({ path: path.join(screenshotDir, '05-desktop-folded-dm.png'), animations: 'disabled' })

  // 6. 并排纸单、圈选证据、判断追问与许岚交接
  await page.getByTestId('open-attachment').click()
  await page.getByTestId('evidence-coop-qty').click()
  await page.getByTestId('evidence-wh-qty').click()
  await page.getByTestId('evidence-wh-remark').click()
  await page.getByTestId('evidence-coop-no-id').click()
  await page.getByTestId('judgment-verify').click()
  await page.screenshot({
    path: path.join(screenshotDir, '06-ticket01-slips-handoff.png'),
    fullPage: true,
    animations: 'disabled',
  })

  // 7. K001 课程交付目标与 K002 连接环境核对栏
  await page.getByTestId('tab-env').click()
  await page.screenshot({
    path: path.join(screenshotDir, '07-course-env-k001-k002.png'),
    fullPage: true,
    animations: 'disabled',
  })
})
