// AG13 独立浏览器全链路走课与五档分辨率视觉验收脚本（S18 + S19）
// 只读运行于 public/e24/，绝不修改任何业务源码，绝不触碰真实 SQL Server。
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync,existsSync,readFileSync} from 'node:fs'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {createRequire} from 'node:module'

const require = createRequire(import.meta.url)
const {chromium} = require(path.resolve('node_modules/playwright'))

const ROOT = path.resolve('public/e24')
const EVIDENCE_DIR = path.resolve('work/antigravity/ag13-classroom-polish/evidence')
const SHOTS_DIR = path.join(EVIDENCE_DIR, 'screenshots')
mkdirSync(SHOTS_DIR, {recursive: true})

const RESULTS = {
  startedAt: new Date().toISOString(),
  checks: [],
  failures: [],
  screenshots: [],
  consoleErrors: [],
  pageErrors: [],
  brokenImages: [],
  externalRequests: [],
  viewports: []
}

function recordPass(name, detail = '') {
  RESULTS.checks.push({status: 'PASS', name, detail})
  console.log(`  [PASS] ${name}${detail ? ' — ' + detail : ''}`)
}

function recordFail(name, detail = '', severity = 'P1') {
  RESULTS.checks.push({status: 'FAIL', severity, name, detail})
  RESULTS.failures.push({severity, name, detail})
  console.error(`  [FAIL/${severity}] ${name}${detail ? ' — ' + detail : ''}`)
}

function check(cond, name, detail = '', severity = 'P1') {
  if (cond) recordPass(name, detail)
  else recordFail(name, detail, severity)
  return !!cond
}

async function shot(page, filename, note = '') {
  const full = path.join(SHOTS_DIR, filename)
  await page.screenshot({path: full})
  RESULTS.screenshots.push({filename, note})
  return full
}

async function checkBrokenImages(page, stageLabel) {
  const broken = await page.evaluate(() => {
    const imgs = [...document.querySelectorAll('img')]
    return imgs
      .filter(img => {
        const style = getComputedStyle(img)
        if (style.display === 'none' || style.visibility === 'hidden') return false
        return !img.complete || img.naturalWidth === 0
      })
      .map(img => img.getAttribute('src') || '(no-src)')
  })
  if (broken.length) {
    RESULTS.brokenImages.push({stage: stageLabel, broken})
    recordFail(`零破图检查 (${stageLabel})`, `发现破图: ${broken.join(', ')}`, 'P0')
  }
}

async function waitIdle(page, timeout = 15000) {
  await page.waitForFunction(() => !globalThis.Studio24?.busy?.(), null, {timeout})
}

async function waitFiles(page, timeout = 10000) {
  await page.waitForFunction(
    () => !UI24.R.fileState && !UI24.R.dialog?.loading && !UI24.R.dialog?.sub?.loading && !UI24.R.dialog?.sub?.child?.loading,
    null,
    {timeout}
  )
}

async function openScript(page, code) {
  await page.keyboard.press('Control+o')
  await page.waitForSelector('.win-load')
  await page.click(`.load-item[data-v="${code}"]`)
  await page.click('[data-act="dlg-ok"]')
  await page.waitForSelector('.win-load', {state: 'detached'})
}

async function runQuery(page, {expectError = false, confirmIncident = false} = {}) {
  await waitIdle(page)
  await page.keyboard.press('F5')
  if (confirmIncident) {
    await page.waitForSelector('.win-incident')
    await page.click('[data-act="dlg-ok"]')
    await page.waitForSelector('.win-incident', {state: 'detached'})
  }
  await waitIdle(page)
  const failed = await page.locator('.status-strip.failed').count()
  if (expectError) assert(failed > 0, '预期执行报错但未报错')
  else assert.equal(failed, 0, '预期执行成功却报错：' + (await page.locator('.res-body').innerText()))
}

async function guiCreateDb(page) {
  await page.locator('[data-node=databases] .node-title').click({button: 'right'})
  await page.click('.pop-menu [data-act="create"]')
  await page.waitForSelector('.win-create')
  await page.click('[data-act="dlg-ok"]')
  await waitIdle(page)
  await page.waitForSelector('.win-feedback')
  const body = await page.locator('.win-feedback .feedback').innerText()
  assert(body.includes('ONLINE'), '新建数据库应联机：' + body)
  await page.click('[data-act="dlg-ok"]')
  await page.waitForSelector('.win-feedback', {state: 'detached'})
}

async function mounted(page, mode) {
  const folder = await page.evaluate(() => UI24.S.meta.paths.backup[0])
  const folders = folder.split('\\').filter(Boolean)
  let part = ''
  for (const name of folders) {
    part += name + '\\'
    if (mode === 'picker') {
      const btn = page.locator('.loc-folders [data-act=loc-dir]').filter({hasText: name})
      await btn.last().click()
      await waitFiles(page)
    } else {
      await page.locator('.frame-pc .fs-items [data-entry]').filter({hasText: name}).first().dblclick()
      await waitFiles(page)
    }
  }
  return folder
}

async function doBackup(page, kind, root, {captureReceipt = false} = {}) {
  const count = await page.evaluate(() => UI24.S.meta.history.length)
  await page.locator(`[data-node="${root}"] .node-title`).click({button: 'right'})
  await page.locator('.pop-menu [data-v=tasks]').hover()
  await page.waitForSelector('.pop-menu [data-act=backup]')
  await page.click('.pop-menu [data-act=backup]')
  await page.waitForSelector('.win-backup')

  const row = '.win-backup .device-list button'
  if (kind !== 'D') {
    await page.selectOption('[data-w=kind]', kind)
    await page.click(row)
    await page.click('.win-backup [data-act=device-remove]')
    await page.click('.win-backup [data-act=device-add]')
    await page.click('.sub-add [data-act=device-browse]')
    await mounted(page, 'picker')
    const filename = root + (kind === 'I' ? '_diff.bak' : '_Log' + (count - 1) + '.trn')
    await page.fill('[data-w=pick-name]', filename)
    await page.click('.sub-picker [data-act=sub-ok]')
    await page.click('.sub-add [data-act=sub-ok]')
  }
  await page.click('[data-act=dlg-page][data-v=options]')
  const label = '湘农鲜达' + ['第一次完整', '第一次差异', '第一次事务日志', '第二次事务日志'][count] + '备份'
  await page.fill('[data-w=label]', label)
  await page.click('.win-backup [data-act=dlg-ok]')
  await page.waitForFunction(() => !Studio24.busy() && !!UI24.R.dialog, null, {timeout: 20000})
  await page.waitForSelector('.win-feedback')
  const receiptText = await page.locator('.win-feedback .feedback').innerText()
  if (captureReceipt) {
    await shot(page, '06-backup-receipt.png', '完整备份简洁回执')
    check(
      receiptText.includes('已完成') && !receiptText.includes('模拟校\n验') && !receiptText.includes('\\\\'),
      '完整备份回执简洁、无“模拟校/验”断行且 DOM 无双反斜杠',
      receiptText.replace(/\s+/g, ' ').slice(0, 120)
    )
    const noSpoiler = !receiptText.includes('只有 3 单') && !receiptText.includes('缺了李四')
    check(noSpoiler, '备份回执不剧透课堂答案', '未含剧透文案')
  }
  await page.click('.win-feedback [data-act=dlg-ok]')
  await page.waitForSelector('.win-feedback', {state: 'detached'})
}

async function doRestore(page, {target, recover = 'yes', point = '', diff = false, captureTimeline = false} = {}) {
  const root = await page.evaluate(() => UI24.S.meta.root)
  await page.locator('[data-node=databases] .node-title').click({button: 'right'})
  await page.click('.pop-menu [data-act=restore]')
  await page.waitForSelector('.win-restore')

  if (point) {
    await page.selectOption('[data-w=database]', root)
  } else {
    await page.check('[data-w=source][value=device]')
    await page.click('.win-restore [data-act=devices]')
    await page.click('.sub-devices [data-act=device-add]')
    await mounted(page, 'picker')
    const filename = root + (diff ? '_diff.bak' : '.bak')
    await page.click(`[data-act=loc-file][data-v="${filename}"]`)
    await page.click('.sub-picker [data-act=sub-ok]')
    await page.click('.sub-devices [data-act=sub-ok]')
    await waitFiles(page)
  }

  await page.fill('[data-w=target]', target)
  await page.keyboard.press('Tab')

  if (point) {
    await page.click('[data-act=timeline]')
    await page.waitForSelector('.sub-timeline')
    await page.check('[data-w=sub-mode][value=point]')
    const [date, time] = point.split(' ')
    await page.fill('[data-w=sub-date]', date)
    await page.fill('[data-w=sub-time]', time)
    if (captureTimeline) {
      await page.waitForTimeout(200)
      await shot(page, '10-timeline.png', '时间线还原对话框（验证刻度不重叠）')
      // 检查时间线刻度标签是否水平重叠
      const overlap = await page.evaluate(() => {
        const ticks = [...document.querySelectorAll('.sub-timeline .tl-tick, .sub-timeline .timeline-tick, .sub-timeline .tick-label, .sub-timeline .tl-axis span')]
          .map(el => el.getBoundingClientRect())
          .filter(r => r.width > 0 && r.height > 0)
          .sort((a, b) => a.left - b.left)
        let overlaps = 0
        for (let i = 1; i < ticks.length; i++) {
          if (ticks[i].left < ticks[i - 1].right - 2) overlaps++
        }
        return {count: ticks.length, overlaps}
      })
      check(overlap.overlaps === 0, '时间线刻度无重叠', `刻度数=${overlap.count}, 重叠=${overlap.overlaps}`)
    }
    await page.click('.sub-timeline [data-act=sub-ok]')
  }

  await page.click('[data-act=dlg-page][data-v=files]')
  // 检查无 V 盘双反斜杠
  const file0 = await page.inputValue('[data-w=file0]')
  check(!/\\\\/.test(file0), `还原文件页无双反斜杠 (${target})`, file0, 'P0')

  await page.click('[data-act=dlg-page][data-v=options]')
  if (recover !== 'yes') await page.selectOption('[data-w=recover]', recover)
  await page.click('.win-restore [data-act=dlg-ok]')
  await page.waitForFunction(() => !Studio24.busy() && !!UI24.R.dialog, null, {timeout: 20000})
  await page.waitForSelector('.win-feedback')
  const fb = await page.locator('.win-feedback .feedback').innerText()
  assert(fb.includes(recover === 'no' ? 'RESTORING' : 'ONLINE'), '还原结果异常: ' + fb)
  await page.click('.win-feedback [data-act=dlg-ok]')
  await page.waitForSelector('.win-feedback', {state: 'detached'})
}

async function ensureApp(page, appId) {
  const isFront = await page.locator(`.frame-${appId}.front`).count()
  if (!isFront) {
    await page.click(`.taskbar button[data-v="${appId}"]`)
    await page.waitForSelector(`.frame-${appId}.front`, {timeout: 8000})
  }
}

async function waitForMessageContaining(page, channel, substring, timeout = 8000) {
  try {
    await page.waitForFunction(
      ({ch, sub}) => {
        const list = globalThis.UI24?.S?.messages?.[ch] || []
        return list.some(m => String(m.body || '').includes(sub))
      },
      {ch: channel, sub: substring},
      {timeout}
    )
    return true
  } catch {
    return false
  }
}

async function launchBrowser() {
  for (const channel of ['msedge', 'chrome']) {
    try {
      return await chromium.launch({headless: true, channel})
    } catch {}
  }
  return await chromium.launch({headless: true})
}

async function main() {
  const indexUrl = pathToFileURL(path.join(ROOT, 'index.html')).href
  console.log('AG13 独立浏览器 E2E 验收启动:', indexUrl)

  const browser = await launchBrowser()
  try {
  const context = await browser.newContext({viewport: {width: 1920, height: 1080}})
  const page = await context.newPage()
  page.setDefaultTimeout(12000)

  page.on('pageerror', err => {
    RESULTS.pageErrors.push(err.message)
    console.error('  [PAGEERROR]', err.message)
  })
  page.on('console', msg => {
    if (msg.type() === 'error') {
      RESULTS.consoleErrors.push(msg.text())
      console.error('  [CONSOLE.ERROR]', msg.text())
    }
  })
  page.on('request', req => {
    const u = req.url()
    if (!u.startsWith('file:') && !u.startsWith('data:') && !u.startsWith('blob:')) {
      RESULTS.externalRequests.push(u)
    }
  })

  await page.goto(indexUrl, {waitUntil: 'domcontentloaded'})

  // =========================================================================
  // 1. 开场无黑块 → 办公室（无冗余药丸）→ 过肩推镜（陈一航）
  // =========================================================================
  await page.waitForSelector('.slide-cover')
  await page.waitForSelector('#film[data-opening=ready]', {timeout: 15000})
  await page.waitForTimeout(300)
  await shot(page, '01-opening.png', '开场封面（验证无黑块）')
  await checkBrokenImages(page, '开场封面')

  const openingCanvasOk = await page.evaluate(() => {
    const c = document.querySelector('#film canvas')
    if (!c) return false
    const r = c.getBoundingClientRect()
    return r.width > 400 && r.height > 200
  })
  check(openingCanvasOk, '开场动画画布正常渲染无黑块', 'canvas 尺寸正常', 'P0')

  await page.click('[data-act=skip-film]')
  await page.click('[data-testid="advance"]')
  await page.waitForSelector('.slide-goals')
  await page.click('[data-testid="advance"]')
  await page.waitForSelector('.room')
  await page.waitForSelector('#living[data-living=ready] canvas', {timeout: 15000})
  await page.waitForTimeout(300)
  await shot(page, '02-office-chen.png', '办公室首屏（验证无冗余药丸）')
  await checkBrokenImages(page, '办公室')

  const officePillCount = await page.locator('.office-hud .source, .room .office-hud .pill, .office-hud [data-mode]').count()
  check(officePillCount === 0, '办公室无冗余模式药丸', `冗余元素数=${officePillCount}`)

  // 关闭初始办公室对话框，点击显示器触发陈一航过肩推镜
  if (await page.locator('.conversation').count()) {
    await page.keyboard.press('Escape')
  }
  await page.click('[data-testid="computer"]')
  // 等待过肩层出现并截取中段画面
  try {
    await page.waitForSelector('#crossing:not([hidden])', {timeout: 3000})
    await page.waitForTimeout(650)
    await shot(page, '03-shoulder-chen.png', '陈一航过肩推镜中段')
  } catch {
    recordFail('陈一航过肩推镜触发', '未检测到 #crossing 过肩层显示', 'P1')
  }
  await page.waitForSelector('#stage.desk .work-desktop', {timeout: 12000})
  const cameraSeen = await page.evaluate(() => !!UI24.S.seen.camera)
  check(cameraSeen, '陈一航过肩推镜平滑进入 Win11 桌面', 'S.seen.camera=true', 'P0')

  // =========================================================================
  // 2. Win11 桌面 → 星火邮箱开场预测（选中态、唐悦分支回应、不剧透、收件箱计数）
  // =========================================================================
  await page.dblclick('.shortcuts button[data-v="mail"]')
  await page.waitForSelector('.mail-app')

  const inboxTextBefore = await page.locator('.mail-app aside .mail-btn').first().innerText()
  const mailCount = await page.locator('.mail-app nav .envelope').count()
  check(
    mailCount >= 1 && !/收件箱\s*0\b/.test(inboxTextBefore),
    '星火邮箱收件箱计数正确（无 2 封信却显示 0）',
    `列表=${mailCount}, 侧栏="${inboxTextBefore.replace(/\s+/g, ' ')}"`
  )

  await page.click('.predict button[data-v="只能回到昨晚"]')
  await page.waitForTimeout(300)
  await shot(page, '04-desktop-mail.png', '星火邮箱开场预测选中态与唐悦分支回应')

  const predState = await page.evaluate(() => {
    const btn = document.querySelector('.predict button[data-v="只能回到昨晚"]')
    const confirmEl = document.querySelector('.predict-confirm')
    const peerEl = document.querySelector('.predict-peer')
    return {
      selected: btn?.classList.contains('selected') || btn?.getAttribute('aria-pressed') === 'true',
      confirmText: confirmEl?.innerText || '',
      peerText: peerEl?.innerText || '',
      saved: UI24.S.prediction
    }
  })
  check(predState.selected && predState.saved === '只能回到昨晚', '邮箱开场预测明确选中态并持久化', `S.prediction=${predState.saved}`)
  check(
    predState.peerText.includes('唐悦') && predState.peerText.includes('照片') && !predState.peerText.includes('差异备份'),
    '开场预测唐悦分支回应自然且不提前剧透答案',
    predState.peerText.slice(0, 80)
  )

  // =========================================================================
  // 3. SSMS 主界面（无重复标识、无 master 离线、无 V盘双反斜杠）→ 00 → 建库 → 01 → 完整备份
  // =========================================================================
  await page.click('.taskbar button[data-v="ssms"]')
  await page.waitForSelector('.studio')
  await page.waitForTimeout(300)
  await shot(page, '05-ssms-main.png', 'SSMS 主界面（验证净化标识与布局）')
  await checkBrokenImages(page, 'SSMS 主界面')

  const ssmsChrome = await page.evaluate(() => {
    const studio = document.querySelector('.studio')
    const txt = studio?.innerText || ''
    const statusStrip = document.querySelector('.status-strip')?.innerText || ''
    const foot = document.querySelector('.ss-foot')?.innerText || ''
    const simMatches = txt.match(/教学模拟/g) || []
    const offlineClassMatches = txt.match(/离线课堂/g) || []
    return {
      hasMasterOffline: /master\s*离线/.test(statusStrip) || /master\s*离线/.test(txt),
      offlineClassCount: offlineClassMatches.length,
      simCount: simMatches.length,
      statusStrip,
      foot,
      backupPath: UI24.S.meta?.paths?.backup?.[0] || ''
    }
  })
  check(!ssmsChrome.hasMasterOffline, 'SSMS 状态栏无 “master 离线” 误导', ssmsChrome.statusStrip, 'P0')
  check(ssmsChrome.offlineClassCount === 0, 'SSMS 无冗余“离线课堂”字样', `出现次数=${ssmsChrome.offlineClassCount}`, 'P0')
  check(ssmsChrome.simCount <= 3, 'SSMS 标识精简无 9 处重复“教学模拟”', `当前界面出现次数=${ssmsChrome.simCount}`)
  check(!/\\\\/.test(ssmsChrome.backupPath), '模拟备份路径无 V 盘双反斜杠', ssmsChrome.backupPath, 'P0')

  await runQuery(page) // 00 环境检测
  const rootName = await page.evaluate(() => UI24.S.meta.root)
  await guiCreateDb(page)
  await openScript(page, '01')
  await page.selectOption('#queryDb', rootName)
  await runQuery(page)
  await doBackup(page, 'D', rootName, {captureReceipt: true})
  recordPass('第 2 幕：00 → 建库 → 01 建四表 → 完整备份完成', `root=${rootName}`)

  // 验证完整备份事件触发小林发来李四订单 O24051
  const gotLiOrder = await waitForMessageContaining(page, 'kefu', 'O24051', 6000)
  check(gotLiOrder, '事件驱动：完整备份完成后小林自动发来李四订单 O24051', 'kefu 频道收到 O24051')

  // =========================================================================
  // 4. 第 3 幕：02 李四订单 → 差异备份 → 此电脑查看文件
  // =========================================================================
  await page.evaluate(() => UI24.goStep(3))
  await page.click('.taskbar button[data-v="ssms"]')
  await openScript(page, '02')
  await runQuery(page)
  await doBackup(page, 'I', rootName)

  // 此电脑查看文件
  await page.click('.frame-ssms [data-act=minimize]')
  if (await page.locator('.frame').count()) await page.click('[data-act=show-desk]')
  await page.dblclick('.shortcuts [data-v="pc"]')
  await page.waitForSelector('.frame-pc.front')
  await waitFiles(page)
  await mounted(page, 'pc')
  await page.waitForTimeout(250)
  await shot(page, '07-this-pc.png', '此电脑查看完整+差异备份文件')
  const pcAddress = await page.locator('.frame-pc .fs-address').getAttribute('title')
  const pcRows = await page.locator('.frame-pc [data-entry]').count()
  check(pcRows >= 2 && !/\\\\/.test(pcAddress || ''), '此电脑正常展示 2 份备份文件且地址栏无双反斜杠', `地址=${pcAddress}, 文件数=${pcRows}`)

  // =========================================================================
  // 5. 第 4 幕：_Full 还原（小林质疑缺李四）→ 03 → _Diff 还原（小林确认 206 元）→ 04
  // =========================================================================
  await page.evaluate(() => UI24.goStep(4))
  await ensureApp(page, 'ssms')
  await doRestore(page, {target: rootName + '_Full'})
  await openScript(page, '03')
  await runQuery(page)
  const kefuDoubt = await waitForMessageContaining(page, 'kefu', '缺了李四', 6000) || await waitForMessageContaining(page, 'kefu', '只有 3 单', 2000)
  const kefuMsgs = await page.evaluate(() => (UI24.S.messages.kefu || []).map(m => m.body))
  const suMsgs = await page.evaluate(() => (UI24.S.messages.su || []).map(m => m.body))
  check(kefuDoubt, '事件驱动：_Full 还原/03 对比后小林质疑缺李四订单', kefuDoubt ? 'kefu 质疑 3 单/缺李四' : `kefu=${JSON.stringify(kefuMsgs.slice(-2))}, su=${JSON.stringify(suMsgs.slice(-2))}`)

  await doRestore(page, {target: rootName + '_Diff', recover: 'no'})
  await doRestore(page, {target: rootName + '_Diff', diff: true})
  await openScript(page, '04')
  await runQuery(page)
  const kefuConfirm = await waitForMessageContaining(page, 'kefu', '206', 6000)
  check(kefuConfirm, '事件驱动：_Diff 还原/04 对比后小林确认 206 元', 'kefu 确认 206 元')

  // =========================================================================
  // 6. 第 5 幕：日志备份 1 → 05 王五订单（保留结果窗口）
  // =========================================================================
  await page.evaluate(() => UI24.goStep(5))
  await ensureApp(page, 'ssms')
  await doBackup(page, 'L', rootName)
  await openScript(page, '05')
  await runQuery(page)
  const safeTime = await page.evaluate(() => UI24.S.meta.safe)
  check(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(safeTime || ''), '第 5 幕：日志1 + 05 王五订单取得正常恢复时间', `safeTime=${safeTime}`)

  // =========================================================================
  // 7. 第 6 幕：Esc 游戏式控场菜单触发一元误改价演练
  //    验证：无 A/B/C 裸字母、自动剧情开关、未满足条件列表、短促提示、工作群自然反馈、无大红框、06 Price=1 高亮
  // =========================================================================
  await page.keyboard.press('Escape')
  await page.waitForSelector('.control-menu')
  await page.waitForTimeout(250)
  await shot(page, '18-esc-menu.png', 'Esc 游戏式控场菜单')

  const escCheck = await page.evaluate(() => {
    const el = document.querySelector('.control-menu')
    const txt = el?.innerText || ''
    const pathOptions = [...document.querySelectorAll('#path option')].map(o => o.textContent.trim())
    const hasBareABC = pathOptions.some(t => /^[ABC]\s*[·.:\-\s]/.test(t) || /\b路径\s*[ABC]\b/.test(t))
    return {
      hasAutoStory: txt.includes('自动剧情'),
      hasProgress: !!document.querySelector('[data-testid="esc-progress"]'),
      hasMissing: txt.includes('待完成条件') || txt.includes('核心业务校验已全部通过'),
      hasIncidentBtn: !!document.querySelector('[data-act="trigger-incident"]'),
      hasBareABC,
      pathOptions
    }
  })
  check(!escCheck.hasBareABC, 'Esc 控场菜单无 A/B/C 裸字母标签', JSON.stringify(escCheck.pathOptions))
  check(escCheck.hasAutoStory && escCheck.hasProgress && escCheck.hasMissing, 'Esc 控场菜单含自动剧情开关与未满足条件列表', '三项齐备')

  // 测试切换自动剧情开关再切回
  await page.click('[data-act="toggle-auto-story"]')
  const autoOff = await page.evaluate(() => UI24.S.autoStory === false)
  await page.click('[data-act="toggle-auto-story"]')
  const autoOn = await page.evaluate(() => UI24.S.autoStory === true)
  check(autoOff && autoOn, 'Esc 自动剧情开关可正常切换', 'false → true')

  // 点击“触发一元误改价演练”
  await page.click('[data-act="trigger-incident"]')
  await waitIdle(page)
  await page.waitForTimeout(500)

  // 验证无大红框警报，05 结果窗口仍保留，且查询商品表可见 Price=1 高亮 (.ssms-price-alert)
  await ensureApp(page, 'ssms')
  await page.waitForSelector('.studio')
  const kept05Tab = await page.evaluate(() => UI24.S.sql.tabs.some(t => t.script === '05' && !!t.result))
  check(kept05Tab, '触发一元误改价演练后保留 05 王五订单结果窗口', `kept05=${kept05Tab}`)

  // 在新查询页查商品表（不覆盖 05）验证 06 Price=1 高亮
  await page.click('[data-act="sql-new"]')
  await page.selectOption('#queryDb', rootName)
  await page.fill('#sqlEditor', 'SELECT TOP (1000) * FROM dbo.Product;')
  await runQuery(page)
  await page.waitForTimeout(300)
  await shot(page, '09-incident-06-price1.png', '06 一元误改价结果（验证 Price=1 高亮且无大红框）')

  const incidentCheck = await page.evaluate(() => {
    const hasBigRedOverlay = !!document.querySelector('.red-alert-overlay, .alarm-fullscreen, .incident-banner-red')
    const priceCells = [...document.querySelectorAll('.res-body td.ssms-price-alert, .res-body td.price-alert, .res-body tr.price-alert')]
    const resText = document.querySelector('.res-body')?.innerText || ''
    const hasPrice1 = resText.includes('1.00') || /\b1\b/.test(resText)
    return {hasBigRedOverlay, priceHighlightCount: priceCells.length, hasPrice1, incidentFlag: !!UI24.S.incident}
  })
  check(!incidentCheck.hasBigRedOverlay && incidentCheck.incidentFlag, '一元误改价演练触发成功且无大红框压迫感', `incident=${incidentCheck.incidentFlag}`)
  check(incidentCheck.priceHighlightCount > 0, '06 结果区 Price=1 异常单价醒目高亮', `高亮元素数=${incidentCheck.priceHighlightCount}`, 'P1')

  // 打开星火 IM 工作群，验证群聊自然反馈（不剧透“时间点恢复”）
  await ensureApp(page, 'im')
  await page.waitForSelector('.im')
  await page.click('.contact[data-v="group"]')
  const gotGroupMsg = await waitForMessageContaining(page, 'group', '一块钱', 8000) || await waitForMessageContaining(page, 'group', '1 元', 2000) || await waitForMessageContaining(page, 'group', '一元', 2000)
  // 若还在逐句推送，等待几秒或点一次手动推进以截全貌
  await page.waitForTimeout(2500)
  await shot(page, '08-incident-group.png', '一元误改价工作群自然反馈')
  const groupText = await page.locator('.chat-log').innerText()
  check(gotGroupMsg, '一元误改价工作群收到同事自然反馈', groupText.replace(/\s+/g, ' ').slice(0, 100))
  check(!groupText.includes('时间点恢复') && !groupText.includes('STOPAT'), '一元事故群聊不提前剧透“时间点恢复/STOPAT”', '无剧透词')

  // 检查无“本地对白”或深夜系统时钟暴露
  const noDevLeak = !groupText.includes('本地对白') && !groupText.includes('离线打开')
  check(noDevLeak, '群聊无“本地对白/离线打开”开发调试字样', '界面干净')

  // =========================================================================
  // 8. F7 安静模式与恢复 + F8 完全暂停与恢复
  // =========================================================================
  await page.keyboard.press('F7')
  await page.waitForSelector('.mode-hint.quiet-on')
  const f7On = await page.evaluate(() => UI24.R.quiet === true)
  await page.keyboard.press('F7')
  const f7Off = await page.evaluate(() => UI24.R.quiet === false)
  check(f7On && f7Off, 'F7 安静模式开启与恢复正常', 'quiet true → false')

  await page.keyboard.press('F8')
  await page.waitForSelector('#freeze:not([hidden])')
  const f8Inert = await page.evaluate(() => document.querySelector('#app').inert === true && UI24.R.paused === true)
  await page.keyboard.press('F8')
  await page.waitForSelector('#freeze', {state: 'hidden'})
  const f8Resumed = await page.evaluate(() => document.querySelector('#app').inert === false && UI24.R.paused === false)
  check(f8Inert && f8Resumed, 'F8 完全暂停定格与恢复正常', 'inert/paused true → false')

  // =========================================================================
  // 9. 第 7 幕：日志2 → 时间线还原 _Time → 07 四库对比（可拖分隔线+列宽+结果区放大查看）
  // =========================================================================
  await page.evaluate(() => UI24.goStep(7))
  await ensureApp(page, 'ssms')
  await doBackup(page, 'L', rootName)
  await doRestore(page, {target: rootName + '_Time', point: safeTime, captureTimeline: true})
  await openScript(page, '07')
  await runQuery(page)

  // 验证可拖分隔线（水平结果区高度 sash）
  const sash = page.locator('.sash.rows')
  const sashBox = await sash.boundingBox()
  const resBefore = await page.locator('.results').boundingBox()
  if (sashBox && resBefore) {
    await page.mouse.move(sashBox.x + sashBox.width / 2, sashBox.y + sashBox.height / 2)
    await page.mouse.down()
    await page.mouse.move(sashBox.x + sashBox.width / 2, sashBox.y - 80, {steps: 5})
    await page.mouse.up()
    await page.waitForTimeout(150)
    const resAfter = await page.locator('.results').boundingBox()
    check(resAfter.height > resBefore.height + 20, '07 四库对比：SSMS 水平分隔线可拖动扩大结果区', `高度 ${Math.round(resBefore.height)}px → ${Math.round(resAfter.height)}px`)
  } else {
    recordFail('07 四库对比：SSMS 水平分隔线可拖动', '未找到 .sash.rows', 'P0')
  }

  // 验证结果区“放大查看”
  const expandBtn = page.locator('[data-ssms-act="toggle-results"], [data-act="panel"][data-v="results"]').first()
  await expandBtn.click()
  await page.waitForTimeout(250)
  await shot(page, '11-compare4-expanded.png', '07 四库对比结果区放大查看')
  const res07Text = await page.locator('.res-body').innerText()
  const resTabText = await page.locator('.res-tabs').innerText()
  check(!resTabText.includes('目标库：目标库'), '结果栏无重复前缀“目标库：目标库”', resTabText.replace(/\s+/g, ' ').slice(0, 80))
  const stuckTooltip = await page.evaluate(() => {
    const t = document.querySelector('.ssms-cell-tooltip')
    return !!t && !t.hidden && getComputedStyle(t).display !== 'none' && getComputedStyle(t).opacity !== '0'
  })
  check(!stuckTooltip, '长路径浮层 .ssms-cell-tooltip 无粘滞残留', `stuck=${stuckTooltip}`)
  check(
    res07Text.includes('155') && res07Text.includes('152') && res07Text.includes('148') && res07Text.includes('185'),
    '07 四库对比展示核心基准数据（155/152/148/185）',
    '四库核心口径齐全'
  )
  // 还原结果区
  await expandBtn.click()
  await page.waitForTimeout(150)

  // =========================================================================
  // 10. 第 8 幕：08 权限六步预测演示（逐一走完 6 步预测与揭晓）
  // =========================================================================
  await page.evaluate(() => UI24.goStep(8))
  await ensureApp(page, 'ssms')
  await openScript(page, '08')
  await runQuery(page)

  // 点击“六步预测演示”标签页
  await page.click('[data-act="result-page"][data-v="stepper"]')
  await page.waitForSelector('.perm-stepper')
  // 起头 → 进入步骤 1
  await page.click('.perm-stepper [data-perm-act="next"]')

  const expectedCodes = [0, 229, 229, 0, 229, 229]
  const expectedPreds = ['allow', 'deny', 'deny', 'allow', 'deny', 'deny']
  let permAllOk = true
  for (let i = 0; i < 6; i++) {
    await page.click(`.perm-stepper [data-perm-act="predict"][data-perm-val="${expectedPreds[i]}"]`)
    await page.click('.perm-stepper [data-perm-act="reveal"]')
    const boxText = await page.locator('.perm-stepper .perm-result-box').innerText()
    const codeOk = expectedCodes[i] === 0 ? boxText.includes('允许') && boxText.includes('0') : boxText.includes('拒绝') && boxText.includes('229')
    if (!codeOk) permAllOk = false
    if (i === 5) {
      await shot(page, '12-perm-stepper-6steps.png', '08 权限六步预测演示（第6步+REVERT核验）')
      const hasRevert = await page.locator('.perm-stepper .perm-revert-box').count() > 0
      check(hasRevert, '08 权限第 6 步展示同连接 REVERT 与回收核验表', 'perm-revert-box 已渲染')
    } else {
      await page.click('.perm-stepper [data-perm-act="next"]')
    }
  }
  const progressText = await page.locator('.perm-stepper .perm-progress-text').innerText()
  check(permAllOk && progressText.includes('6 / 6'), '08 权限六步预测演示完整走完（0/229/229/0/229/229）', progressText, 'P0')

  // =========================================================================
  // 11. 刷新续课校验（不重复触发已完成事件）
  // =========================================================================
  const beforeReload = await page.evaluate(() => ({
    step: UI24.S.step,
    groupLen: (UI24.S.messages.group || []).length,
    kefuLen: (UI24.S.messages.kefu || []).length,
    eventLogLen: Object.keys(UI24.S.eventLog?.fired || UI24.S.eventLog || {}).length
  }))
  await page.reload({waitUntil: 'domcontentloaded'})
  await page.waitForFunction(() => UI24.R.sqlReady && !Studio24.busy() && UI24.S.step === 8, null, {timeout: 15000})
  await page.waitForTimeout(1500)
  const afterReload = await page.evaluate(() => ({
    step: UI24.S.step,
    groupLen: (UI24.S.messages.group || []).length,
    kefuLen: (UI24.S.messages.kefu || []).length,
    eventLogLen: Object.keys(UI24.S.eventLog?.fired || UI24.S.eventLog || {}).length
  }))
  check(
    afterReload.step === beforeReload.step && afterReload.groupLen === beforeReload.groupLen && afterReload.kefuLen === beforeReload.kefuLen,
    '整页刷新续课不重复触发已完成事件或重复发消息',
    `before=${JSON.stringify(beforeReload)}, after=${JSON.stringify(afterReload)}`
  )

  // =========================================================================
  // 12. 第 9 幕：交接表单（textarea + 预测回顾对比卡）→ 陆工电话（dusk + 诚实模拟）→ 交付文档 → 玻璃门
  // =========================================================================
  await page.evaluate(() => UI24.goStep(9))
  await page.click('.im [data-act="compose"]')
  await page.waitForSelector('.handoff-letter')
  await page.waitForTimeout(250)

  const handoffCheck = await page.evaluate(() => {
    const fields = [...document.querySelectorAll('.handoff-letter [data-hand]')]
    const textareas = fields.filter(el => el.tagName === 'TEXTAREA').length
    const minWidth = fields.length ? Math.min(...fields.map(el => el.getBoundingClientRect().width)) : 0
    const reviewCard = document.querySelector('.handoff-letter .ag13-review-card')
    return {
      fieldCount: fields.length,
      textareas,
      minWidth: Math.round(minWidth),
      hasReviewCard: !!reviewCard,
      reviewText: reviewCard?.innerText || ''
    }
  })
  check(
    handoffCheck.fieldCount >= 5 && (handoffCheck.textareas >= 5 || handoffCheck.minWidth >= 420),
    '交接表单采用多行 textarea 或满宽单列输入，避免大屏截断',
    `字段数=${handoffCheck.fieldCount}, textarea=${handoffCheck.textareas}, 最小宽=${handoffCheck.minWidth}px`
  )
  check(
    handoffCheck.hasReviewCard && handoffCheck.reviewText.includes('只能回到昨晚'),
    '交接表单展示“预测回顾与实证对比卡”',
    handoffCheck.reviewText.replace(/\s+/g, ' ').slice(0, 90)
  )

  await page.fill('[data-hand="paper"]', '首日纸单无订单号，今日用 O24051 与 O24052 均可追到明细，分社结算另核')
  await page.fill('[data-hand="peer"]', '苏师姐按手册接手，已补写文件重定位提示')
  await page.fill('[data-hand="warehouse"]', '老周联系仓库核实')
  await page.fill('[data-hand="dispatch"]', '调取第二车出库单与签收单')
  await page.fill('[data-hand="limit"]', '本轮仅证实教学模拟库恢复与权限边界，实机与分车发货另核')
  await shot(page, '13-handoff-form.png', '交接表单（textarea + 预测回顾对比卡）')

  await page.click('#sendHand')
  await page.waitForSelector('.ack')

  // 拨给陆工
  await page.click('.ack [data-act="finish"]')
  await page.waitForSelector('.phone-bar', {timeout: 12000})
  await page.waitForTimeout(400)
  await shot(page, '14-phone-lu-dusk.png', '陆工傍晚电话（dusk 光线与诚实模拟对白）')
  await checkBrokenImages(page, '陆工傍晚电话')

  const phoneCheck = await page.evaluate(() => {
    const mood = document.querySelector('.room')?.getAttribute('data-office-mood') || ''
    const barText = document.querySelector('.phone-bar')?.innerText || ''
    return {mood, barText}
  })
  check(phoneCheck.mood === 'dusk', '陆工电话自动切换办公室傍晚 dusk 光线', `data-office-mood="${phoneCheck.mood}"`)
  check(phoneCheck.barText.includes('模拟') || phoneCheck.barText.includes('演练'), '陆工电话诚实标注模拟/演练环境', phoneCheck.barText.replace(/\s+/g, ' ').slice(0, 100))

  // 推进电话到结束进入交付文档终幕
  for (let i = 0; i < 6; i++) {
    if (await page.locator('.last-desk').count()) break
    if (await page.locator('[data-act="phone-next"]').count()) {
      await page.click('[data-act="phone-next"]')
      await page.waitForTimeout(200)
    }
  }
  await page.waitForSelector('.last-desk', {timeout: 10000})
  await page.waitForTimeout(250)
  await shot(page, '15-end-delivery.png', '终幕交付文档（默认选中无大留白）')

  const endCheck = await page.evaluate(() => {
    const selectedBtn = document.querySelector('.last-files button.selected')
    const articleText = document.querySelector('.last-desk article')?.innerText || ''
    const hasRedundantPill = !!document.querySelector('.last-desk header .source')
    return {
      selectedTitle: selectedBtn?.innerText?.trim() || '',
      articleLen: articleText.length,
      hasRedundantPill
    }
  })
  check(
    endCheck.selectedTitle.includes('交付文档') && endCheck.articleLen > 40,
    '终幕默认选中《湘农鲜达项目交付文档》且无大留白',
    `选中="${endCheck.selectedTitle}", 正文长度=${endCheck.articleLen}`
  )
  check(!endCheck.hasRedundantPill, '终幕头部无冗余模式药丸', '干净')

  // 玻璃门离场
  await page.click('.last-desk [data-v="door"]')
  await page.waitForSelector('.door')
  await page.waitForTimeout(250)
  await shot(page, '16-end-door.png', '终幕玻璃门离场')
  const doorNoPill = (await page.locator('.door .source').count()) === 0
  check(doorNoPill, '玻璃门离场卡片无冗余模式药丸', '干净')

  // =========================================================================
  // 13. 双主角实测：切换唐悦开新一轮 + 唐悦过肩推镜
  // =========================================================================
  await page.keyboard.press('Escape')
  await page.waitForSelector('.control-menu')
  await page.selectOption('#hero', 'tang')
  await page.click('[data-act="new-run"]')
  await page.waitForSelector('.slide-cover')
  const tangIso = await page.evaluate(() => ({
    hero: UI24.S.hero,
    bookCount: Object.keys(UI24.S.book || {}).length,
    signed: UI24.S.signed
  }))
  check(tangIso.hero === 'tang' && tangIso.bookCount === 0 && tangIso.signed === null, '切换主角唐悦开新一轮完全隔离旧证据', JSON.stringify(tangIso))

  await page.click('[data-act=skip-film]')
  await page.click('[data-testid="advance"]')
  await page.waitForSelector('.slide-goals')
  await page.click('[data-testid="advance"]')
  await page.waitForSelector('.room')
  await page.waitForSelector('#living[data-living=ready] canvas', {timeout: 15000})
  if (await page.locator('.conversation').count()) {
    await page.keyboard.press('Escape')
  }
  await page.click('[data-testid="computer"]')
  try {
    await page.waitForSelector('#crossing:not([hidden])', {timeout: 3000})
    await page.waitForTimeout(650)
    await shot(page, '17-shoulder-tang.png', '唐悦过肩推镜中段')
  } catch {
    recordFail('唐悦过肩推镜触发', '未检测到 #crossing 过肩层显示', 'P1')
  }
  await page.waitForSelector('#stage.desk .work-desktop', {timeout: 12000})
  recordPass('唐悦过肩推镜平滑进入 Win11 桌面', '双主角过肩实测通过')

  // =========================================================================
  // 14. 五档分辨率视觉检查：2560x1440, 1920x1080, 1366x768, 1280x720, 1024x768
  // =========================================================================
  const viewports = [
    [2560, 1440],
    [1920, 1080],
    [1366, 768],
    [1280, 720],
    [1024, 768]
  ]
  // 先打开 SSMS 和 IM 便于检查布局与按钮
  await ensureApp(page, 'ssms')
  await page.waitForSelector('.studio')

  for (const [w, h] of viewports) {
    await page.setViewportSize({width: w, height: h})
    await page.waitForTimeout(250)

    // 1) 检查 SSMS 无横向溢出、按钮未裁切
    await ensureApp(page, 'ssms')
    await page.waitForTimeout(150)
    const ssmsMetrics = await page.evaluate(() => {
      const docOverflow = document.documentElement.scrollWidth - window.innerWidth
      const runBtn = document.querySelector('[data-act="sql-run"]')
      const runRect = runBtn?.getBoundingClientRect()
      const runVisible = !!runRect && runRect.right <= window.innerWidth + 1 && runRect.bottom <= window.innerHeight + 1 && runRect.width > 10
      const studioRect = document.querySelector('.studio')?.getBoundingClientRect()
      return {
        docOverflow,
        runVisible,
        studioW: Math.round(studioRect?.width || 0),
        studioH: Math.round(studioRect?.height || 0)
      }
    })
    await shot(page, `vp-${w}x${h}-ssms.png`, `${w}×${h} SSMS 布局`)

    // 2) 检查 IM 发送按钮不被 Toast 遮挡、无裁切
    await ensureApp(page, 'im')
    await page.waitForSelector('.im')
    await page.waitForTimeout(150)
    const imMetrics = await page.evaluate(() => {
      const sendBtn = document.querySelector('.im [data-act="send"]')
      const sendRect = sendBtn?.getBoundingClientRect()
      const sendInBounds = !!sendRect && sendRect.right <= window.innerWidth + 1 && sendRect.bottom <= window.innerHeight + 1 && sendRect.width > 10
      let coveredByToast = false
      if (sendRect) {
        const cx = sendRect.left + sendRect.width / 2
        const cy = sendRect.top + sendRect.height / 2
        const topEl = document.elementFromPoint(cx, cy)
        if (topEl && topEl.closest('.mail-toast, #notice')) coveredByToast = true
      }
      return {sendInBounds, coveredByToast}
    })

    const vpOk = ssmsMetrics.docOverflow <= 2 && ssmsMetrics.runVisible && imMetrics.sendInBounds && !imMetrics.coveredByToast
    RESULTS.viewports.push({viewport: `${w}x${h}`, ok: vpOk, ssmsMetrics, imMetrics})
    check(
      vpOk,
      `分辨率 ${w}×${h} 视觉检查（无横向溢出/按钮无裁切/发送按钮无遮挡）`,
      `overflow=${ssmsMetrics.docOverflow}px, runBtn=${ssmsMetrics.runVisible}, imSend=${imMetrics.sendInBounds}, toastCover=${imMetrics.coveredByToast}`,
      'P1'
    )
  }

  // =========================================================================
  // 15. 汇总离线零报错检查
  // =========================================================================
  check(RESULTS.consoleErrors.length === 0, '断网/离线运行零 console.error', `errors=${RESULTS.consoleErrors.length}`, 'P0')
  check(RESULTS.pageErrors.length === 0, '断网/离线运行零 pageerror', `errors=${RESULTS.pageErrors.length}`, 'P0')
  check(RESULTS.externalRequests.length === 0, '断网/离线运行零外部网络请求', `ext=${RESULTS.externalRequests.length}`, 'P0')
  check(RESULTS.brokenImages.length === 0, '全流程零破图', `broken=${RESULTS.brokenImages.length}`, 'P0')

  } finally {
    await browser.close()
  }

  RESULTS.finishedAt = new Date().toISOString()
  RESULTS.summary = {
    total: RESULTS.checks.length,
    passed: RESULTS.checks.filter(c => c.status === 'PASS').length,
    failed: RESULTS.failures.length
  }
  writeFileSync(path.join(EVIDENCE_DIR, 'e2e-results.json'), JSON.stringify(RESULTS, null, 2), 'utf8')
  console.log(`\nAG13 E2E 验收结束：${RESULTS.summary.passed}/${RESULTS.summary.total} 通过，失败 ${RESULTS.summary.failed} 项。`)
  if (RESULTS.failures.length > 0) {
    process.exitCode = 1
  }
}

main().catch(err => {
  console.error('AG13 E2E 发生未捕获异常:', err)
  RESULTS.failures.push({severity: 'P0', name: '未捕获运行异常', detail: err.stack || err.message})
  writeFileSync(path.join(EVIDENCE_DIR, 'e2e-results.json'), JSON.stringify(RESULTS, null, 2), 'utf8')
  process.exitCode = 1
})
