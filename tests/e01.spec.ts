import { mkdtempSync, rmSync } from 'node:fs'
import { mkdir, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { expect, type Page } from '@playwright/test'
import { makeApp } from '../server/app.ts'
import { blankTrial, newWorkspace } from '../src/lesson/state.ts'
import { cases } from '../src/lesson/course.ts'
import { test, click, entry, persisted, saved, openOffice } from './classroom-fixture.ts'

async function openLesson(page: Page, label: string) {
  await page.getByTestId('lessons').click()
  await entry(page, label)
}

async function switchClass(page: Page, group: string) {
  await page.getByTestId('classes').click()
  await click(page, group + ' 班')
}

async function finishPrologueWithHero(page: Page, hero: 'chen' | 'tang') {
  const id = (name: string) => page.getByTestId(name)
  await expect(id('prologue-stage')).toHaveAttribute('data-beat', 'commute')
  await id('beat-next').click()
  await expect(id('prologue-stage')).toHaveAttribute('data-beat', 'select')
  await id('preview-hero-' + hero).click()
  await id('confirm-hero-btn').click()
  await expect(id('lesson')).toHaveAttribute('data-hero', hero)
  for (const beat of ['perspective', 'glass-door', 'reception', 'handoff']) {
    await expect(id('prologue-stage')).toHaveAttribute('data-beat', beat)
    if (beat === 'handoff') await expect(id('physical-slip-badge')).toBeVisible()
    await id('beat-next').click()
  }
  await expect(id('lesson')).toHaveAttribute('data-stage', 'office')
  await expect(id('desk-pin')).toBeVisible()
}

test('A 班选陈一航圈选写草稿切 E09 刷新回 E01，H 班选唐悦无串档，复位 E09 不清 E01，重看序章不重复交接', async ({ page }) => {
  const id = (name: string) => page.getByTestId(name)
  const field = (name: string) => page.locator('#e01-' + name)

  // 默认未传入 #comic 插槽时，沿用字幕与原图，不挂载额外漫画节点
  await openLesson(page, '第 01 次课')
  await expect(page.locator('.e01-comic')).toHaveCount(0)
  await expect(page.locator('.topbar')).toContainText('第 01 次课')
  await expect(page.locator('.topbar')).toContainText('入职第一天')
  if (process.env.AG05_EVIDENCE === '1') {
    const out = resolve('work/antigravity/ag05/evidence')
    await mkdir(out, { recursive: true })
    await page.screenshot({ path: join(out, '00-e01-prologue.jpg'), quality: 92 })
  }

  // 逐句推进并验证刷新后保留当前台词序号
  await page.keyboard.press('Space')
  await expect(id('line-chip-1')).toHaveClass(/active/)
  await saved(page)
  await page.reload()
  await expect(id('line-chip-1')).toHaveClass(/active/)

  // A 班选陈一航并进入电脑
  await finishPrologueWithHero(page, 'chen')
  await expect(id('e01-mini')).toHaveAttribute('data-open', 'false')
  await id('desk-pin').click()
  await expect(id('lesson')).toHaveAttribute('data-phase', 'desktop')
  await expect(id('desktop-owner')).toContainText('陈一航')
  await expect(id('dm-sender')).toHaveText('唐悦')
  await expect(id('open-attachment')).toBeFocused()

  await id('open-attachment').click()
  await id('open-lu-dialogue').click()
  await id('tutorial-next-btn').click()
  await expect(id('tutorial-speaker')).toHaveText('陈一航')
  await expect(id('tutorial-relation')).toContainText('我')
  await page.keyboard.press('Escape')
  await expect(id('lu-tutorial-dialog')).toBeHidden()

  // 投影对照圈选一处证据并写草稿
  await id('project').click()
  await expect(id('paper-board')).toBeVisible()
  await id('board-coop-qty').click()
  await page.keyboard.press('Escape')
  await expect(id('evidence-coop-qty')).toBeFocused()
  await expect(id('circled-count')).toContainText('1')

  await field('fact').fill('合作社 5 箱，仓库 3 箱')
  await field('assumption').fill('假设两张纸是同一笔单')
  await field('missing-field').fill('共同订单号')
  await field('q1').fill('A 班第一问')
  await field('q2').fill('A 班第二问')
  await field('q3').fill('A 班第三问')
  await id('judgment-verify').click()
  await id('tab-env').click()
  await page.locator('#env-note-sqlServer').fill('待机房核对版本')
  await id('tab-ticket').click()
  await id('confirm-handoff-btn').click()
  await expect(id('latest-receipt-card')).toContainText('#1')
  await expect(id('latest-receipt-card')).toContainText('已完成三问交接')
  await expect(id('confirm-handoff-btn')).toBeDisabled()
  await saved(page)

  // 切到 E09，刷新后回到 E01，确认选角、圈选、草稿与交接都在
  await openLesson(page, '直达 SQL 工位')
  await expect(page.locator('.editor-pane h2')).toContainText('陈一航')
  await click(page, '两组一起运行')
  await click(page, '已口头预测，运行')
  await expect(page.locator('.matched')).toBeVisible()
  await saved(page)
  await page.reload()
  await expect(page.locator('.editor-pane h2')).toContainText('陈一航')
  await expect(page.locator('.matched')).toBeVisible()

  await openLesson(page, '第 01 次课')
  await click(page, '保留草稿并切换')
  await expect(id('lesson')).toHaveAttribute('data-hero', 'chen')
  await expect(id('circled-count')).toContainText('1')
  await expect(field('fact')).toHaveValue('合作社 5 箱，仓库 3 箱')
  await expect(field('q1')).toHaveValue('A 班第一问')
  await expect(id('latest-receipt-card')).toContainText('#1')
  await id('tab-env').click()
  await expect(page.locator('#env-note-sqlServer')).toHaveValue('待机房核对版本')
  await id('tab-ticket').click()

  // H 班选唐悦，独立记录与交接，切回 A 班无串档
  await switchClass(page, 'H')
  await openOffice(page)
  await expect(page.locator('.choose-tray')).toBeVisible()
  await openLesson(page, '第 01 次课')
  await finishPrologueWithHero(page, 'tang')
  await id('desk-pin').click()
  await expect(id('lesson')).toHaveAttribute('data-phase', 'desktop')
  await expect(id('desktop-owner')).toContainText('唐悦')
  await expect(id('dm-sender')).toHaveText('陈一航')
  await id('open-attachment').click()
  await expect(id('circled-count')).toContainText('0')
  await expect(field('q1')).toHaveValue('')
  await expect(id('latest-receipt-card')).toHaveCount(0)
  await field('q1').fill('H 班单独问题')
  await id('confirm-handoff-btn').click()
  await expect(id('latest-receipt-card')).toContainText('#1')
  await expect(id('latest-receipt-card')).toContainText('未完成项保留收课')
  await saved(page)

  await switchClass(page, 'A')
  await expect(id('lesson')).toHaveAttribute('data-hero', 'chen')
  await expect(id('desktop-owner')).toContainText('陈一航')
  await expect(id('circled-count')).toContainText('1')
  await expect(field('q1')).toHaveValue('A 班第一问')
  await expect(id('latest-receipt-card')).toContainText('已完成三问交接')

  // 复位 E09 不清 E01，重看序章不重复交接
  await openLesson(page, '直达 SQL 工位')
  await click(page, '重做本实验')
  await click(page, '确认重做')
  await expect(page.locator('.read-row.blank')).toHaveCount(2)
  await openLesson(page, '第 01 次课')
  await expect(id('lesson')).toHaveAttribute('data-hero', 'chen')
  await expect(id('circled-count')).toContainText('1')
  await expect(field('q1')).toHaveValue('A 班第一问')
  await expect(id('latest-receipt-card')).toContainText('#1')

  await id('rewatch-prologue-btn').click()
  await expect(id('prologue-stage')).toHaveAttribute('data-beat', 'commute')
  await expect(id('prologue-stage')).toContainText('重看模式')
  await id('skip-to-paper').click()
  await expect(id('latest-receipt-card')).toContainText('#1')
  await expect(id('confirm-handoff-btn')).toBeDisabled()
  const aData = await persisted(page, 'A')
  expect(aData.e01Receipts).toHaveLength(1)

  // 主程序本班记录可查看并导出 E01 交接
  await page.locator('.topbar .history-btn').click()
  await entry(page, '工单 01 交接 #1')
  await expect(page.locator('.e01-receipt-pre')).toContainText('A 班')
  const [downloaded] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('dialog').getByRole('button', { name: '导出文本摘要', exact: true }).click(),
  ])
  const exported = await readFile(await downloaded.path(), 'utf8')
  expect(exported).toContain('A 班第一问')
  expect(exported).toContain('[合作社] 数量：5 箱')
  await click(page, '关闭')

  if (process.env.AG05_EVIDENCE === '1') {
    const out = resolve('work/antigravity/ag05/evidence')
    await mkdir(out, { recursive: true })
    await page.screenshot({ path: join(out, '02-e01-desktop.jpg'), quality: 92 })
    await id('project').click()
    await page.screenshot({ path: join(out, '03-e01-board.jpg'), quality: 92 })
    await page.keyboard.press('Escape')
    await id('leave-computer-btn').click()
    await expect(id('lesson')).toHaveAttribute('data-phase', 'office')
    await page.screenshot({ path: join(out, '01-e01-office.jpg'), quality: 92 })
  }
})

test('已有主角可直接接单、无主角跳过剧情选角、疑似凭据拦截、暂停切班与多分辨率显示', async ({ page }) => {
  const id = (name: string) => page.getByTestId(name)
  const field = (name: string) => page.locator('#e01-' + name)

  // C 班先在 E09 选好主角，再进 E01 可直接接单
  await switchClass(page, 'C')
  await openOffice(page)
  await page.locator('.role-choice').filter({ hasText: '唐悦' }).click()
  await click(page, '开始上课')
  await openLesson(page, '第 01 次课')
  await expect(id('skip-to-paper')).toContainText('跳过序章直进纸单')
  await id('skip-to-paper').click()
  await expect(id('lesson')).toHaveAttribute('data-stage', 'desktop')
  await expect(id('desktop-owner')).toContainText('唐悦')
  await expect(id('skip-handoff-summary')).toBeVisible()

  // G 班无主角可跳过剧情完成选角并进纸单，切回 E09 直接沿用主角
  await switchClass(page, 'G')
  await openLesson(page, '第 01 次课')
  await expect(id('skip-to-paper')).toContainText('选角后直进纸单')
  await id('skip-to-paper').click()
  await expect(id('prologue-stage')).toHaveAttribute('data-beat', 'select')
  await id('preview-hero-chen').click()
  await id('confirm-hero-jump-paper').click()
  await expect(id('desktop-owner')).toContainText('陈一航')
  await openLesson(page, '直达 SQL 工位')
  await expect(page.locator('.editor-pane h2')).toContainText('陈一航')
  await openLesson(page, '第 01 次课')

  // 疑似凭据拦截：不写入服务端，清空后自动保存
  await id('tab-env').click()
  await page.locator('#env-note-sqlServer').fill('PWD=secret')
  await expect(id('cred-warn-sqlServer')).toBeVisible()
  await expect(page.locator('.save-warning')).toBeVisible()
  await page.waitForTimeout(300)
  const gBefore = await (await page.request.get(new URL('/api/classes/G', page.url()).href)).json()
  expect(gBefore.workspace.e01.envChecks.sqlServer.note).toBe('')
  await id('tab-ticket').click()
  await id('open-attachment').click()
  await id('confirm-handoff-btn').click()
  await expect(page.locator('.toast')).toContainText('请清除疑似凭据')
  await id('tab-env').click()
  await page.locator('#env-note-sqlServer').fill('')
  await saved(page)

  await id('tab-ticket').click()
  await field('q1').fill('口令：abc')
  await expect(page.locator('.save-warning')).toBeVisible()
  await switchClass(page, 'B')
  await expect(page.locator('dialog')).toContainText('疑似')
  await click(page, '留在本页')
  await field('q1').fill('正常的核对问题')
  await saved(page)

  // 暂停中冻结镜头并允许切班，无泄漏回调
  await id('leave-computer-btn').click()
  await expect(id('lesson')).toHaveAttribute('data-phase', 'office')
  await id('comic-mode').click()
  await expect(id('lesson')).toHaveAttribute('data-phase', 'entering')
  await page.keyboard.press('F8')
  await expect(page.locator('.pause-overlay')).toBeVisible()
  await page.waitForTimeout(1100)
  await expect(id('lesson')).toHaveAttribute('data-phase', 'entering')
  await switchClass(page, 'D')
  await expect(page.locator('.pause-overlay')).toHaveCount(0)
  await openOffice(page)
  await expect(page.locator('.choose-tray')).toBeVisible()

  // 减少动态、静音与双击防重入，并检查常用投影与窄屏无横向溢出
  await switchClass(page, 'G')
  await page.getByLabel('开启操作提示音').click()
  await page.getByLabel('静音').click()
  await click(page, '课堂设置')
  await page.getByRole('switch', { name: '减少动态效果' }).click()
  await click(page, '关闭')
  await id('hero-screen-hit').dblclick()
  await expect(id('lesson')).toHaveAttribute('data-phase', 'desktop')
  await expect(id('e01-desktop')).toBeVisible()

  for (const [width, height] of [[1280, 720], [1366, 768], [1920, 1080], [960, 540], [390, 844]] as const) {
    await page.setViewportSize({ width, height })
    const scrollW = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(scrollW, `E01 桌面横向溢出 ${width}×${height}`).toBeLessThanOrEqual(width)
  }
  await page.setViewportSize({ width: 1280, height: 720 })
  await id('project').click()
  for (const [width, height] of [[1024, 768], [1280, 720], [1366, 768], [1920, 1080]] as const) {
    await page.setViewportSize({ width, height })
    const ok = await id('paper-board').evaluate(el =>
      el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1,
    )
    expect(ok, `投影对照溢出 ${width}×${height}`).toBe(true)
  }
})

test('旧版 0.2.0 合成存档升级与服务重启后首课和原课均保持一致', async ({ browser }) => {
  const dir = mkdtempSync(join(tmpdir(), 'xinghuo-ui-upgrade-'))
  const file = join(dir, 'legacy-ui.sqlite')
  let app = await makeApp(file, resolve('dist'))
  try {
    // 写入 E 班 0.2.0 合成数据，再删掉 e01 字段和 e01_receipts 表模拟旧版库
    const eWs = newWorkspace()
    eWs.hero = 'tang'
    eWs.scene = 'lab'
    eWs.step = 1
    eWs.trials[1] = { ...blankTrial(cases[1]), sql: 'SELECT 99', revision: 1 }
    await app.inject({ method: 'PUT', url: '/api/classes/E', payload: { revision: 0, workspace: eWs } })
    await app.close()

    const db = new DatabaseSync(file)
    try {
      db.exec('DROP TABLE e01_receipts;')
      db.prepare('UPDATE workspaces SET payload=? WHERE group_id=?').run(
        JSON.stringify({ ...eWs, e01: undefined }), 'E',
      )
    } finally {
      db.close()
    }

    app = await makeApp(file, resolve('dist'))
    let origin = await app.listen({ port: 0, host: '127.0.0.1' })
    const context = await browser.newContext({ locale: 'zh-CN', viewport: { width: 1280, height: 720 } })
    const page = await context.newPage()
    try {
      await page.goto(origin)
      await switchClass(page, 'E')
      // 保留旧班当前课次（E09 工位）和原主角、SQL，不强制跳到 E01
      await expect(page.locator('.editor-pane h2')).toContainText('唐悦')
      await expect(page.locator('.editor-area')).toContainText('SELECT 99')

      // 进入 E01 可直接接单，选角仍为唐悦（因 E09 有未提交 SQL 草稿，先确认切课）
      await openLesson(page, '第 01 次课')
      await click(page, '保留草稿并切换')
      await expect(page.getByTestId('skip-to-paper')).toContainText('跳过序章直进纸单')
      await page.getByTestId('skip-to-paper').click()
      await expect(page.getByTestId('desktop-owner')).toContainText('唐悦')
      await page.getByTestId('open-attachment').click()
      await page.getByTestId('evidence-wh-remark').click()
      await page.locator('#e01-q1').fill('重启前草稿')
      await saved(page)

      // 关闭服务并重启，验证刷新后数据完整
      app.server.closeAllConnections()
      await app.close()
      app = await makeApp(file, resolve('dist'))
      origin = await app.listen({ port: new URL(origin).port ? Number(new URL(origin).port) : 0, host: '127.0.0.1' })
      await page.goto(origin)
      await expect(page.getByTestId('classes')).toContainText('E 班')
      await expect(page.getByTestId('circled-count')).toContainText('1')
      await expect(page.locator('#e01-q1')).toHaveValue('重启前草稿')
      await openLesson(page, '直达 SQL 工位')
      await expect(page.locator('.editor-area')).toContainText('SELECT 99')
    } finally {
      await context.close()
    }
  } finally {
    app.server.closeAllConnections()
    await app.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('可选 #comic 插槽传参、选角/减少动态卸载与素材失败不阻断教学', async ({ browser }) => {
  const { createServer } = await import('vite')
  const app = await makeApp(':memory:')
  const apiOrigin = await app.listen({ port: 0, host: '127.0.0.1' })
  const harnessEntry = '/__comic_harness_entry__.ts'
  const harnessCode = `
    import { createApp, h } from 'vue'
    import { createPinia } from 'pinia'
    import App from '/src/App.vue'
    import '/src/base.css'
    import '/src/office.css'
    import '/src/lab.css'
    import '/src/papers.css'
    import '/src/panels.css'
    import '/src/workshop.css'
    import '/src/e01.css'

    const Harness = {
      render() {
        return h(App, null, {
          'e01-comic': (cue: Record<string, unknown>) => h('div', {
            'data-testid': 'comic-probe',
            'data-lesson': String(cue.lesson),
            'data-beat': String(cue.beat),
            'data-line': String(cue.line),
            'data-hero': String(cue.hero),
            'data-paused': String(cue.paused),
            'data-muted': String(cue.muted),
            style: 'width:100%;height:100%;background:rgba(12,34,56,0.35)',
          }, [
            h('img', { src: '/nonexistent-comic-asset.png', alt: '' }),
          ]),
        })
      },
    }
    createApp(Harness).use(createPinia()).mount('#app')
  `
  const vite = await createServer({
    plugins: [
      {
        name: 'test-comic-harness',
        resolveId(id) {
          if (id === harnessEntry) return harnessEntry
          return undefined
        },
        load(id) {
          if (id === harnessEntry) return harnessCode
          return undefined
        },
        configureServer(server) {
          server.middlewares.use(async (req, res, next) => {
            if (req.url !== '/__comic_harness__.html') return next()
            const rawHtml = `<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8" /></head>
              <body><div id="app"></div><script type="module" src="${harnessEntry}"></script></body></html>`
            const html = await server.transformIndexHtml(req.url, rawHtml)
            res.statusCode = 200
            res.setHeader('Content-Type', 'text/html; charset=utf-8')
            res.end(html)
          })
        },
      },
    ],
    server: {
      host: '127.0.0.1',
      port: 0,
      proxy: { '/api': apiOrigin },
      fs: { deny: ['**/.local/**', '**/archive/**', '**/.git/**', '**/.env*'] },
    },
  })
  await vite.listen()
  const addr = vite.httpServer?.address()
  const port = typeof addr === 'object' && addr ? addr.port : 5173
  const devOrigin = `http://127.0.0.1:${port}`
  const context = await browser.newContext({ locale: 'zh-CN', viewport: { width: 1366, height: 768 } })
  const page = await context.newPage()
  const pageErrors: string[] = []
  page.on('pageerror', e => pageErrors.push(e.message))

  try {
    await page.goto(devOrigin + '/__comic_harness__.html')
    await page.getByTestId('lessons').click()
    await page.locator('dialog .entry').filter({ hasText: '第 01 次课' }).click()

    const probe = page.getByTestId('comic-probe')
    await expect(probe).toBeVisible()
    await expect(probe).toHaveAttribute('data-lesson', 'E01')
    await expect(probe).toHaveAttribute('data-beat', 'commute')
    await expect(probe).toHaveAttribute('data-line', '0')
    await expect(probe).toHaveAttribute('data-hero', 'null')
    await expect(probe).toHaveAttribute('data-paused', 'false')
    await expect(probe).toHaveAttribute('data-muted', 'true')

    // 即使素材 404 失败，也不阻断字幕推进、静音与暂停
    await page.keyboard.press('Space')
    await expect(probe).toHaveAttribute('data-line', '1')
    await page.getByLabel('开启操作提示音').click()
    await expect(probe).toHaveAttribute('data-muted', 'false')
    await page.getByLabel('静音').click()
    await expect(probe).toHaveAttribute('data-muted', 'true')
    await page.keyboard.press('F8')
    await expect(probe).toHaveAttribute('data-paused', 'true')
    await page.keyboard.press('F8')
    await expect(probe).toHaveAttribute('data-paused', 'false')

    // 选角幕不挂载 #comic
    await page.getByTestId('beat-next').click()
    await expect(page.getByTestId('prologue-stage')).toHaveAttribute('data-beat', 'select')
    await expect(probe).toHaveCount(0)

    // 选角确认后进入下一幕重新挂载，带 hero='tang'
    await page.getByTestId('preview-hero-tang').click()
    await page.getByTestId('confirm-hero-btn').click()
    await expect(probe).toHaveAttribute('data-beat', 'perspective')
    await expect(probe).toHaveAttribute('data-hero', 'tang')

    // 减少动态时不挂载 #comic
    await page.getByLabel('课堂设置').click()
    await page.getByRole('switch', { name: '减少动态效果' }).click()
    await click(page, '关闭')
    await expect(probe).toHaveCount(0)

    // 恢复动态后重现，离开序章后卸载
    await page.getByLabel('课堂设置').click()
    await page.getByRole('switch', { name: '减少动态效果' }).click()
    await click(page, '关闭')
    await expect(probe).toHaveAttribute('data-beat', 'perspective')
    await page.getByTestId('skip-to-paper').click()
    await expect(probe).toHaveCount(0)
    expect(pageErrors).toEqual([])
  } finally {
    await context.close()
    await vite.close()
    app.server.closeAllConnections()
    await app.close()
  }
})

test('E01 序章接入第一幕漫剧短片：加载播放、章节跳转、静音暂停协同、Esc 退出与减少动态隐藏', async ({ page }) => {
  await openLesson(page, '第 01 次课')
  const watchBtn = page.getByTestId('e01-watch-comic')
  await expect(watchBtn).toBeVisible()
  await watchBtn.click()

  const theater = page.getByTestId('e01-comic-theater')
  await expect(theater).toBeVisible()
  await expect(theater).toHaveAttribute('data-failed', 'false')

  const video = page.getByTestId('e01-theater-video')
  await expect(video).toBeVisible()
  await expect.poll(async () => video.evaluate((el: HTMLVideoElement) => el.readyState)).toBeGreaterThanOrEqual(1)
  const dur = await video.evaluate((el: HTMLVideoElement) => el.duration)
  expect(dur).toBeGreaterThan(35)

  // 静音按钮与顶栏同步
  await expect(page.getByTestId('e01-theater-mute')).toContainText('静音')
  await page.getByTestId('e01-theater-mute').click()
  await expect(page.getByTestId('e01-theater-mute')).toContainText('已开声')
  expect(await video.evaluate((el: HTMLVideoElement) => el.muted)).toBe(false)

  // 章节跳转：拉「推」字门
  await page.getByTestId('e01-chapter-door').click()
  await expect(page.getByTestId('e01-chapter-door')).toHaveClass(/active/)
  const jumped = await video.evaluate((el: HTMLVideoElement) => el.currentTime)
  expect(jumped).toBeGreaterThanOrEqual(19)

  // F8 全局暂停会同步暂停视频，不影响底层序章台词进度
  await page.keyboard.press('F8')
  await expect(page.getByTestId('resume')).toBeVisible()
  expect(await video.evaluate((el: HTMLVideoElement) => el.paused)).toBe(true)
  await page.keyboard.press('F8')
  await expect(page.getByTestId('resume')).toHaveCount(0)

  if (process.env.E01_THEATER_EVIDENCE === '1') {
    const out = resolve('work/antigravity/ag05/evidence')
    await mkdir(out, { recursive: true })
    await page.screenshot({ path: join(out, '04-e01-comic-theater.jpg'), quality: 92 })
  }

  // Esc 退出影院，底层序章仍在第一幕第一句
  await page.keyboard.press('Escape')
  await expect(theater).toHaveCount(0)
  await expect(page.getByTestId('prologue-stage')).toHaveAttribute('data-beat', 'commute')
  await expect(page.getByTestId('line-chip-0')).toHaveClass(/active/)

  // 开启减少动态效果后隐藏漫剧入口按钮
  await page.getByLabel('课堂设置').click()
  await page.getByRole('switch', { name: '减少动态效果' }).click()
  await click(page, '关闭')
  await expect(watchBtn).toHaveCount(0)
})
