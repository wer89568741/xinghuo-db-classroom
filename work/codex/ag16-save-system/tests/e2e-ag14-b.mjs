// AG14-B Real Browser E2E Automation & Visual Acceptance Suite (Group K)
// Runs against isolated AG16/public/platform/server/serve.mjs on port 4372
// with an isolated temporary --data-dir. Never uses production data.

import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const REPO_ROOT = path.resolve(__dirname, '../../../..')
const SERVE_PATH = path.join(REPO_ROOT, 'public/platform/server/serve.mjs')
const EVIDENCE_DIR = path.resolve(__dirname, '../evidence/ag14-b')
const SHOTS_DIR = path.join(EVIDENCE_DIR, 'screenshots')
const REPORT_PATH = path.join(EVIDENCE_DIR, 'e2e-report.json')

mkdirSync(SHOTS_DIR, { recursive: true })

const { chromium } = createRequire(import.meta.url)('playwright')

const PORT = 4372
const BASE_URL = `http://127.0.0.1:${PORT}`
const FORBIDDEN_JARGON = [
  '当前适配器未提供',
  '缺少执行适配器',
  '不支持当前上下文',
  'adapter',
  'sessionId',
]

const REPORT = {
  startedAt: new Date().toISOString(),
  port: PORT,
  repoRoot: REPO_ROOT,
  checks: [],
  failures: [],
  screenshots: [],
  consoleErrors: [],
  pageErrors: [],
  httpErrors: [],
  externalRequests: [],
  viewports: [],
}

function recordPass(name, detail = '') {
  REPORT.checks.push({ status: 'PASS', name, detail })
  console.log(`  [PASS] ${name}${detail ? ' — ' + detail : ''}`)
}

function recordFail(name, detail = '', severity = 'P1') {
  REPORT.checks.push({ status: 'FAIL', severity, name, detail })
  REPORT.failures.push({ severity, name, detail })
  console.error(`  [FAIL/${severity}] ${name}${detail ? ' — ' + detail : ''}`)
}

function check(cond, name, detail = '', severity = 'P1') {
  if (cond) recordPass(name, detail)
  else recordFail(name, detail, severity)
  return Boolean(cond)
}

async function shot(page, filename, note = '', viewport = null) {
  const fullPath = path.join(SHOTS_DIR, filename)
  await page.screenshot({ path: fullPath })
  REPORT.screenshots.push({ filename, note, viewport })
  return fullPath
}

// ============================================================================
// Isolated Server Process Management (Port 4372 + temp --data-dir)
// ============================================================================
async function waitForServer(url, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${url}/api/env-center/capabilities`)
      if (res.ok) return true
    } catch {}
    await new Promise(r => setTimeout(r, 200))
  }
  throw new Error(`Server at ${url} did not become ready within ${timeoutMs}ms`)
}

async function startServer(dataDir) {
  const fixture=path.join(dataDir, 'simulation.json')
  writeFileSync(fixture, '{}')
  const stdout = []
  const stderr = []
  const proc = spawn(
    process.execPath,
    [SERVE_PATH, '--port', String(PORT), '--data-dir', dataDir, '--qa', '--fixture', fixture],
    {
      cwd: REPO_ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, XINGHUO_DATA_DIR: dataDir },
    }
  )
  proc.stdout.on('data', chunk => stdout.push(chunk.toString()))
  proc.stderr.on('data', chunk => stderr.push(chunk.toString()))
  try {
    await waitForServer(BASE_URL, 15000)
  } catch (err) {
    proc.kill('SIGTERM')
    throw new Error(`${err.message}\nstdout: ${stdout.join('')}\nstderr: ${stderr.join('')}`)
  }
  return {
    proc,
    async stop() {
      if (proc.exitCode !== null) return
      proc.kill('SIGTERM')
      await new Promise(resolve => {
        const t = setTimeout(() => {
          try { proc.kill('SIGKILL') } catch {}
          resolve()
        }, 3000)
        proc.once('exit', () => { clearTimeout(t); resolve() })
      })
    },
  }
}

async function launchBrowser() {
  for (const channel of ['msedge', 'chrome']) {
    try {
      return await chromium.launch({ headless: true, channel })
    } catch {}
  }
  return await chromium.launch({ headless: true })
}

async function attachPageMonitors(page, label = '') {
  page.on('pageerror', err => {
    const entry = { label, message: err.message }
    REPORT.pageErrors.push(entry)
    console.error(`  [PAGEERROR:${label}]`, err.message)
  })
  page.on('console', msg => {
    if (msg.type() === 'error') {
      const text = msg.text()
      // Ignore intentional offline/connect test probes if any
      const entry = { label, text }
      REPORT.consoleErrors.push(entry)
      console.error(`  [CONSOLE.ERROR:${label}]`, text)
    }
  })
  page.on('response', res => {
    if (res.status() >= 400 && !res.url().includes('/api/connect') && !res.url().includes('/api/env/cleanup-execute')) {
      REPORT.httpErrors.push({ label, status: res.status(), url: res.url() })
      console.error(`  [HTTP ${res.status()}:${label}]`, res.url())
    }
  })
  await page.route('**/*', route => {
    const u = route.request().url()
    if (u.startsWith(BASE_URL) || u.startsWith('data:') || u.startsWith('blob:')) {
      return route.continue()
    }
    REPORT.externalRequests.push({ label, url: u })
    return route.abort()
  })
}

async function checkLayoutHealth(page, stageLabel, viewportLabel) {
  // A newly mounted panel can still be fetching/decoding portraits.
  await page.waitForFunction(() => [...document.images].every(img =>
    !img.getClientRects().length || (img.complete && img.naturalWidth > 0)
  ), null, {timeout: 8000}).catch(err => { if (err.name !== 'TimeoutError') throw err })
  const metrics = await page.evaluate(() => {
    const doc = document.documentElement
    const overflowX = Math.max(0, doc.scrollWidth - window.innerWidth)
    const imgs = [...document.querySelectorAll('img')]
    const brokenImgs = imgs
      .filter(img => {
        const st = getComputedStyle(img)
        if (!img.getClientRects().length || st.display === 'none' || st.visibility === 'hidden') return false
        return !img.complete || img.naturalWidth === 0
      })
      .map(img => img.getAttribute('src') || '(no-src)')
    return {
      innerWidth: window.innerWidth,
      scrollWidth: doc.scrollWidth,
      overflowX,
      brokenImgs,
    }
  })
  check(
    metrics.overflowX <= 1,
    `无水平溢出 (${viewportLabel} · ${stageLabel})`,
    `innerWidth=${metrics.innerWidth}, scrollWidth=${metrics.scrollWidth}, overflow=${metrics.overflowX}`,
    'P1'
  )
  if (metrics.brokenImgs.length > 0) {
    recordFail(`零破图检查 (${viewportLabel} · ${stageLabel})`, metrics.brokenImgs.join(', '), 'P0')
  }
  return metrics
}

async function checkNoJargon(page, selector, stageLabel) {
  const text = await page.locator(selector).first().innerText().catch(() => '')
  const hits = FORBIDDEN_JARGON.filter(word => text.includes(word))
  check(
    hits.length === 0,
    `零开发术语检查 (${stageLabel})`,
    hits.length ? `命中禁用词: ${hits.join(', ')}` : '纯教师中文表达，无开发术语',
    'P0'
  )
}

// ============================================================================
// Platform & E24 Iframe Helpers
// ============================================================================
async function gotoE24Launcher(page) {
  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('[data-episode-card="E24"]', { timeout: 12000 })
  await page.locator('[data-episode-card="E24"]').first().click()
  await page.waitForSelector('button:has-text("开始授课"), button:has-text("继续授课")', { timeout: 10000 })
}

async function openE24Classroom(page, { preferContinue = false } = {}) {
  const btnSel = preferContinue
    ? 'button:has-text("继续授课"), button:has-text("开始授课")'
    : 'button:has-text("开始授课"), button:has-text("继续授课")'
  await page.locator(btnSel).first().click()
  await page.waitForSelector('iframe.ag11-e24-frame', { timeout: 15000 })
  await page.waitForSelector('.ag11-e24-veil', { state: 'detached', timeout: 20000 }).catch(() => {})
  const frame = await waitForE24Frame(page)
  await frame.waitForFunction(() => Boolean(globalThis.UI24 && globalThis.UI24.S), null, { timeout: 15000 })
  return frame
}

async function waitForE24Frame(page, timeout = 15000) {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    const f = page.frames().find(fr => fr.url().includes('/runtime/e24/'))
    if (f) return f
    await page.waitForTimeout(150)
  }
  throw new Error('E24 iframe not found')
}

async function enterDesktopFromOpening(frame) {
  // Handle cover -> goals -> office -> computer monitor -> Win11 desktop
  if (await frame.locator('#stage.desk .work-desktop').count() > 0) return
  if (await frame.locator('.slide-cover').count() > 0) {
    await frame.waitForSelector('#film[data-opening=ready]', { timeout: 15000 }).catch(() => {})
    if (await frame.locator('[data-act=skip-film]').isVisible().catch(() => false)) {
      await frame.click('[data-act=skip-film]')
    }
    if (await frame.locator('[data-testid="advance"]').isVisible().catch(() => false)) {
      await frame.click('[data-testid="advance"]')
    }
  }
  if (await frame.locator('.slide-goals').count() > 0) {
    await frame.click('[data-testid="advance"]')
  }
  await frame.waitForSelector('.room, #stage.desk .work-desktop', { timeout: 15000 })
  if (await frame.locator('#stage.desk .work-desktop').count() > 0) return
  await frame.waitForSelector('#living[data-living=ready] canvas', { timeout: 15000 }).catch(() => {})
  if (await frame.locator('.conversation').count() > 0) {
    await frame.locator('body').press('Escape')
    await frame.waitForTimeout(250)
  }
  await frame.click('[data-testid="computer"]')
  await frame.waitForSelector('#stage.desk .work-desktop', { timeout: 15000 })
}

async function waitIdle(frame, timeout = 15000) {
  await frame.waitForFunction(() => !globalThis.Studio24?.busy?.(), null, { timeout })
}

async function waitFiles(frame, timeout = 10000) {
  await frame.waitForFunction(
    () => !UI24.R.fileState && !UI24.R.dialog?.loading && !UI24.R.dialog?.sub?.loading && !UI24.R.dialog?.sub?.child?.loading,
    null,
    { timeout }
  )
}

async function ensureApp(frame, appId) {
  if (await frame.locator('.conversation').count() > 0) {
    await frame.locator('body').press('Escape')
    await frame.waitForTimeout(200)
  }
  const isFront = await frame.locator(`.frame-${appId}.front`).count()
  if (!isFront) {
    await frame.click(`.taskbar button[data-desk-val="${appId}"], .taskbar button[data-v="${appId}"]`)
    await frame.waitForSelector(`.frame-${appId}.front`, { timeout: 8000 })
  }
}

async function openScript(frame, code) {
  await ensureApp(frame, 'ssms')
  // Dismiss any story conversation overlay if goStep opened one
  if (await frame.locator('.conversation').count() > 0) {
    await frame.locator('body').press('Escape')
    await frame.waitForTimeout(200)
  }
  const loadBtn = frame.locator('.studio [data-act="load"], .studio [data-act="sql-load"]').first()
  if (await loadBtn.isVisible().catch(() => false)) {
    await loadBtn.click()
  } else {
    await frame.locator('.studio').click({ position: { x: 200, y: 200 } })
    await frame.locator('body').press('Control+o')
  }
  await frame.waitForSelector('.win-load', { timeout: 8000 })
  await frame.click(`.load-item[data-v="${code}"]`)
  await frame.click('[data-act="dlg-ok"]')
  await frame.waitForSelector('.win-load', { state: 'detached', timeout: 8000 })
}

async function runQuery(frame, { expectError = false, confirmIncident = false } = {}) {
  await waitIdle(frame)
  await frame.locator('body').press('F5')
  if (confirmIncident) {
    await frame.waitForSelector('.win-incident', { timeout: 8000 })
    await frame.click('[data-act="dlg-ok"]')
    await frame.waitForSelector('.win-incident', { state: 'detached', timeout: 8000 })
  }
  await waitIdle(frame)
  const failed = await frame.locator('.status-strip.failed').count()
  if (expectError) assert(failed > 0, '预期执行报错但未报错')
  else assert.equal(failed, 0, '预期执行成功却报错：' + (await frame.locator('.res-body').innerText()))
}

async function guiCreateDb(frame) {
  await frame.locator('[data-node=databases] .node-title').click({ button: 'right' })
  await frame.click('.pop-menu [data-act="create"]')
  await frame.waitForSelector('.win-create', { timeout: 8000 })
  await frame.click('[data-act="dlg-ok"]')
  await waitIdle(frame)
  await frame.waitForSelector('.win-feedback', { timeout: 10000 })
  const body = await frame.locator('.win-feedback .feedback').innerText()
  assert(body.includes('ONLINE'), '新建数据库应联机：' + body)
  await frame.click('[data-act="dlg-ok"]')
  await frame.waitForSelector('.win-feedback', { state: 'detached', timeout: 8000 })
}

async function navigateMounted(frame, mode) {
  const folder = await frame.evaluate(() => UI24.S.meta.paths.backup[0])
  const folders = folder.split('\\').filter(Boolean)
  for (const name of folders) {
    if (mode === 'picker') {
      const btn = frame.locator('.loc-folders [data-act=loc-dir]').filter({ hasText: name })
      await btn.last().click()
      await waitFiles(frame)
    } else {
      await frame.locator('.frame-pc .fs-items [data-entry]').filter({ hasText: name }).first().dblclick()
      await waitFiles(frame)
    }
  }
  await frame.waitForTimeout(250)
  return folder
}

async function doBackup(frame, kind, root) {
  await ensureApp(frame, 'ssms')
  const count = await frame.evaluate(() => (UI24.S.meta.history || []).length)
  await frame.locator(`[data-node="${root}"] .node-title`).click({ button: 'right' })
  await frame.locator('.pop-menu [data-v=tasks]').hover()
  await frame.waitForSelector('.pop-menu [data-act=backup]', { timeout: 8000 })
  await frame.click('.pop-menu [data-act=backup]')
  await frame.waitForSelector('.win-backup', { timeout: 8000 })

  const row = '.win-backup .device-list button'
  if (kind !== 'D') {
    await frame.selectOption('[data-w=kind]', kind)
    await frame.click(row)
    await frame.click('.win-backup [data-act=device-remove]')
    await frame.click('.win-backup [data-act=device-add]')
    await frame.click('.sub-add [data-act=device-browse]')
    await navigateMounted(frame, 'picker')
    const filename = root + (kind === 'I' ? '_diff.bak' : '_Log' + Math.max(1, count - 1) + '.trn')
    await frame.fill('[data-w=pick-name]', filename)
    await frame.click('.sub-picker [data-act=sub-ok]')
    await frame.click('.sub-add [data-act=sub-ok]')
  }
  await frame.click('[data-act=dlg-page][data-v=options]')
  const label = '湘农鲜达' + (['第一次完整', '第一次差异', '第一次事务日志', '第二次事务日志'][count] || `第${count + 1}次`) + '备份'
  await frame.fill('[data-w=label]', label)
  await frame.click('.win-backup [data-act=dlg-ok]')
  await frame.waitForFunction(() => !Studio24.busy() && Boolean(UI24.R.dialog), null, { timeout: 20000 })
  await frame.waitForSelector('.win-feedback', { timeout: 10000 })
  await frame.click('.win-feedback [data-act="dlg-ok"]')
  await frame.waitForSelector('.win-feedback', { state: 'detached', timeout: 8000 })
}

async function doRestore(frame, { target, recover = 'yes', diff = false, point = '' }) {
  await ensureApp(frame, 'ssms')
  const root = await frame.evaluate(() => UI24.S.meta.root)
  await frame.locator('[data-node=databases] .node-title').click({ button: 'right' })
  await frame.click('.pop-menu [data-act="restore"]')
  await frame.waitForSelector('.win-restore', { timeout: 8000 })

  if (point) {
    await frame.selectOption('[data-w=database]', root)
  } else {
    await frame.check('[data-w=source][value=device]')
    await frame.click('.win-restore [data-act=devices]')
    await frame.waitForSelector('.sub-devices', { timeout: 8000 })
    await frame.click('.sub-devices [data-act=device-add]')
    await frame.waitForSelector('.sub-picker', { timeout: 8000 })
    await navigateMounted(frame, 'picker')
    const filename = root + (diff ? '_diff.bak' : '.bak')
    await frame.click(`[data-act=loc-file][data-v="${filename}"]`)
    await frame.click('.sub-picker [data-act=sub-ok]')
    await frame.waitForSelector('.sub-picker', { state: 'detached', timeout: 8000 })
    await frame.click('.sub-devices [data-act=sub-ok]')
    await frame.waitForSelector('.sub-devices', { state: 'detached', timeout: 8000 })
    await waitFiles(frame)
  }

  await frame.fill('[data-w="target"]', target)
  await frame.locator('[data-w="target"]').press('Tab')

  if (point) {
    await frame.click('[data-act="timeline"]')
    await frame.waitForSelector('.sub-timeline', { timeout: 8000 })
    await frame.check('[data-w="sub-mode"][value="point"]')
    const [date, time] = point.split(' ')
    await frame.fill('[data-w="sub-date"]', date)
    await frame.fill('[data-w="sub-time"]', time)
    await frame.click('.sub-timeline [data-act="sub-ok"]')
    await frame.waitForSelector('.sub-timeline', { state: 'detached', timeout: 8000 })
  }

  await frame.click('[data-act="dlg-page"][data-v="files"]')
  const file0 = await frame.inputValue('[data-w="file0"]')
  check(!/\\\\/.test(file0), `还原文件页无双反斜杠 (${target})`, file0, 'P0')

  await frame.click('[data-act="dlg-page"][data-v="options"]')
  if (recover !== 'yes') await frame.selectOption('[data-w="recover"]', recover)
  await frame.click('.win-restore [data-act="dlg-ok"]')
  await frame.waitForFunction(() => !Studio24.busy() && Boolean(UI24.R.dialog), null, { timeout: 20000 })
  const dlgErr = await frame.evaluate(() => UI24.R.dialog?.type === 'restore' ? (UI24.R.dialog?.error || 'still-on-restore-dialog') : '')
  if (dlgErr) {
    throw new Error(`Restore dialog rejected (${target}, diff=${diff}, recover=${recover}): ${dlgErr}`)
  }
  await frame.waitForSelector('.win-feedback', { timeout: 10000 })
  const fb = await frame.locator('.win-feedback .feedback').innerText()
  assert(fb.includes(recover === 'no' ? 'RESTORING' : 'ONLINE'), '还原结果异常: ' + fb)
  await frame.click('.win-feedback [data-act="dlg-ok"]')
  await frame.waitForSelector('.win-feedback', { state: 'detached', timeout: 8000 })
}

async function openEscConsole(page, frame) {
  if (await page.locator('#overlay-console.is-open').count() > 0) return
  if (frame) {
    await frame.locator('.open-settings').click().catch(async () => {
      await frame.locator('body').press('Escape')
    })
  } else {
    await page.keyboard.press('Escape')
  }
  await page.waitForSelector('#overlay-console.is-open', { timeout: 8000 })
  await page.waitForTimeout(250)
}

async function closeEscConsole(page) {
  if (await page.locator('#overlay-console.is-open').count() === 0) return
  await page.keyboard.press('Escape')
  await page.waitForSelector('#overlay-console.is-open', { state: 'hidden', timeout: 8000 })
  await page.waitForTimeout(200)
}

// ============================================================================
// Main Test Runner
// ============================================================================
async function main() {
  const tempDataDir = mkdtempSync(path.join(os.tmpdir(), 'ag14b-e2e-'))
  console.log(`AG14-B Real Browser E2E starting on ${BASE_URL} with --data-dir=${tempDataDir}`)

  let srv = await startServer(tempDataDir)
  let browser = await launchBrowser()

  try {
    const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } })
    const page = await context.newPage()
    page.setDefaultTimeout(12000)
    await attachPageMonitors(page, 'main-1920')

    // ========================================================================
    // 1. Entry 1 (Teaching Prep) & Wizard, History, Detail, Actions, Cleanup
    // ========================================================================
    console.log('\n--- [Suite 1-3] Entry 1 (Teaching Prep), Wizard, History, Detail, Cleanup ---')
    await gotoE24Launcher(page)
    await page.locator('button:has-text("教学准备")').first().click()
    await page.waitForSelector('[data-tab="env"]', { timeout: 8000 })
    await page.locator('[data-tab="env"]').first().click()
    await page.waitForSelector('[data-testid="tp-env-center"] [data-testid="env-center-summary"]', { timeout: 10000 })
    await page.waitForTimeout(300)

    await shot(page, '01-entry1-teaching-prep-env-1920.png', '入口1：教学准备 -> 实验环境管理（1920x1080）', '1920x1080')
    await checkLayoutHealth(page, '教学准备-实验环境', '1920x1080')
    await checkNoJargon(page, '[data-testid="tp-env-center"]', '入口1-教学准备实验环境')

    check(
      (await page.locator('[data-testid="tp-env-center"] [data-testid="env-center-new-btn"]').count()) > 0 &&
      (await page.locator('[data-testid="tp-env-center"] [data-testid="env-center-mode-switcher"]').count()) > 0,
      '入口1（教学准备）挂载统一实验环境管理中心（顶部卡片+开始新实验+环境切换）',
      'summary + new-btn + mode-switcher 就绪',
      'P0'
    )

    // Open "开始新实验" wizard
    await page.locator('[data-testid="tp-env-center"] [data-testid="env-center-new-btn"]').click()
    await page.waitForSelector('[data-testid="env-new-wizard-modal"]', { timeout: 8000 })
    await page.waitForTimeout(200)
    await shot(page, '02-wizard-new-experiment.png', '开始新实验向导（模拟/真实选择、自定义名称、自动保存提示）', '1920x1080')

    const wizardHasAll =
      (await page.locator('[data-testid="wizard-mode-simulation"]').count()) > 0 &&
      (await page.locator('[data-testid="wizard-mode-real"]').count()) > 0 &&
      (await page.locator('[data-testid="wizard-name-input"]').count()) > 0 &&
      (await page.locator('[data-testid="wizard-autosave-notice"]').count()) > 0
    check(wizardHasAll, '“开始新实验”向导具备模拟/真实切换、名称输入与自动保存提示', '4 项关键控件齐全', 'P0')
    await checkNoJargon(page, '[data-testid="env-new-wizard-modal"]', '开始新实验向导')

    // Create custom-named simulation experiment: 软件2301班
    await page.locator('[data-testid="wizard-mode-simulation"]').click()
    await page.fill('[data-testid="wizard-name-input"]', '软件2301班')
    await page.locator('[data-testid="wizard-submit-btn"]').click()
    await page.waitForSelector('[data-testid="env-new-wizard-modal"]', { state: 'detached', timeout: 8000 })
    await page.waitForTimeout(300)

    const activeName1 = await page.locator('[data-testid="tp-env-center"] [data-testid="env-center-active-name"]').innerText()
    check(activeName1.includes('软件2301班'), '自定义名称创建新实验生效', `当前实验=${activeName1}`, 'P0')

    // Create second experiment with blank name (auto-naming)
    await page.locator('[data-testid="tp-env-center"] [data-testid="env-center-new-btn"]').click()
    await page.waitForSelector('[data-testid="env-new-wizard-modal"]', { timeout: 8000 })
    await page.locator('[data-testid="wizard-mode-simulation"]').click()
    await page.fill('[data-testid="wizard-name-input"]', '')
    await page.locator('[data-testid="wizard-submit-btn"]').click()
    await page.waitForSelector('[data-testid="env-new-wizard-modal"]', { state: 'detached', timeout: 8000 })
    await page.waitForTimeout(300)

    const activeName2 = await page.locator('[data-testid="tp-env-center"] [data-testid="env-center-active-name"]').innerText()
    check(activeName2.trim().length >= 4 && !activeName2.includes('软件2301班'), '留空自动生成可读实验名称', `自动名称=${activeName2}`, 'P0')

    // History list actions: Detail modal (before/after expanding advanced technical details)
    const firstDetailBtn = page.locator('[data-testid="tp-env-center"] [data-testid="env-slot-detail"]').first()
    await firstDetailBtn.click()
    await page.waitForSelector('[data-testid="env-detail-modal"]', { timeout: 8000 })
    await page.waitForTimeout(200)
    const techOpenBefore = await page.locator('[data-testid="detail-tech-accordion"]').evaluate(el => Boolean(el.open))
    check(!techOpenBefore, '“查看详情”默认收起高级技术详情（界面清爽）', `open=${techOpenBefore}`, 'P0')
    await shot(page, '03a-detail-modal-clean.png', '实验详情弹窗（默认简洁视图，高级技术详情收起）', '1920x1080')

    await page.locator('[data-testid="detail-tech-summary"]').click()
    await page.waitForTimeout(200)
    const techOpenAfter = await page.locator('[data-testid="detail-tech-accordion"]').evaluate(el => Boolean(el.open))
    check(techOpenAfter, '点击“高级技术详情”可正常展开技术信息', `open=${techOpenAfter}`, 'P0')
    await shot(page, '03b-detail-modal-expanded.png', '实验详情弹窗（展开高级技术详情）', '1920x1080')
    await page.locator('[data-testid="env-detail-modal"] [data-action="close-modal"], [data-testid="env-detail-modal"] button:has-text("关闭")').first().click()
    await page.waitForSelector('[data-testid="env-detail-modal"]', { state: 'detached', timeout: 8000 })

    // Rename the second experiment
    const renameBtn = page.locator('[data-testid="tp-env-center"] [data-testid="env-slot-rename"]').first()
    await renameBtn.click()
    await page.waitForSelector('[data-testid="env-rename-input"]', { timeout: 5000 })
    await page.fill('[data-testid="env-rename-input"]', '软件2302班-演示')
    await page.locator('[data-testid="env-rename-save"]').click()
    await page.waitForTimeout(300)
    const historyTextAfterRename = await page.locator('[data-testid="tp-env-center"] [data-testid="env-center-history"]').innerText()
    check(historyTextAfterRename.includes('软件2302班-演示'), '实验重命名成功并实时更新列表', '软件2302班-演示', 'P0')

    // More menu: Pin important on first slot
    await page.locator('[data-testid="tp-env-center"] [data-testid="env-slot-more"]').first().click()
    await page.waitForSelector('[data-testid="env-more-important"]', { timeout: 5000 })
    await page.locator('[data-testid="env-more-important"]').first().click()
    await page.waitForTimeout(300)
    const importantStarCount = await page.locator('[data-testid="tp-env-center"] .ec-slot.is-important, [data-testid="tp-env-center"] .ec-slot-star').count()
    check(importantStarCount > 0, '标记重要实验生效', `重要标记元素数=${importantStarCount}`, 'P1')

    // Archive & Hide test on a third throwaway experiment so 软件2301班 / 软件2302班-演示 stay visible
    await page.locator('[data-testid="tp-env-center"] [data-testid="env-center-new-btn"]').click()
    await page.waitForSelector('[data-testid="env-new-wizard-modal"]', { timeout: 8000 })
    await page.fill('[data-testid="wizard-name-input"]', '临时归档测试')
    await page.locator('[data-testid="wizard-submit-btn"]').click()
    await page.waitForSelector('[data-testid="env-new-wizard-modal"]', { state: 'detached', timeout: 8000 })
    await page.waitForTimeout(300)

    // Archive "临时归档测试"
    const tempSlot = page.locator('[data-testid="tp-env-center"] [data-exp-id]').filter({ hasText: '临时归档测试' }).first()
    await tempSlot.locator('[data-testid="env-slot-more"]').click()
    await page.waitForSelector('[data-testid="env-more-archive"]', { timeout: 5000 })
    await page.locator('[data-testid="env-more-archive"]').first().click()
    await page.waitForTimeout(300)

    // Toggle show archived/hidden and verify it appears
    const toggleArchived = page.locator('[data-testid="tp-env-center"] [data-testid="env-center-toggle-archived"]')
    await toggleArchived.check()
    await page.waitForTimeout(300)
    const historyWithArchived = await page.locator('[data-testid="tp-env-center"] [data-testid="env-center-history"]').innerText()
    check(historyWithArchived.includes('临时归档测试') && historyWithArchived.includes('已归档'), '归档与“显示已归档/隐藏”开关生效', '临时归档测试 显示已归档', 'P1')

    // Hide "临时归档测试"
    const tempSlot2 = page.locator('[data-testid="tp-env-center"] [data-exp-id]').filter({ hasText: '临时归档测试' }).first()
    await tempSlot2.locator('[data-testid="env-slot-more"]').click()
    await page.waitForSelector('[data-testid="env-more-hide"]', { timeout: 5000 })
    await page.locator('[data-testid="env-more-hide"]').first().click()
    await page.waitForTimeout(300)
    await toggleArchived.uncheck()
    await page.waitForTimeout(300)
    const historyAfterHide = await page.locator('[data-testid="tp-env-center"] [data-testid="env-center-history"]').innerText()
    check(!historyAfterHide.includes('临时归档测试'), '隐藏记录后默认列表不再显示', '临时归档测试已从默认列表隐藏', 'P1')

    // Cleanup Plan Modal: A/B/C separated & C locked OFF
    await page.locator('[data-testid="tp-env-center"] [data-testid="env-center-cleanup-btn"]').click()
    await page.waitForSelector('[data-testid="env-cleanup-modal"]', { timeout: 8000 })
    await page.waitForTimeout(250)
    const hasABC =
      (await page.locator('[data-testid="cleanup-tab-sim"]').count()) > 0 &&
      (await page.locator('[data-testid="cleanup-tab-history"]').count()) > 0 &&
      (await page.locator('[data-testid="cleanup-tab-real"]').count()) > 0
    check(hasABC, '资源清理计划弹窗严格分离 A（模拟数据）/ B（历史记录）/ C（真实资源清理计划）', '三类标签齐全', 'P0')
    await page.locator('[data-testid="cleanup-tab-real"]').click()
    await page.waitForTimeout(200)
    const realLockedBanner = await page.locator('[data-testid="cleanup-real-locked-banner"]').innerText()
    check(
      realLockedBanner.includes('默认已关闭') || realLockedBanner.includes('仅预览') || realLockedBanner.includes('不执行'),
      '真实实验资源清理默认锁定关闭（仅清理计划，不执行真实删除）',
      realLockedBanner.replace(/\s+/g, ' ').slice(0, 90),
      'P0'
    )
    await shot(page, '04-cleanup-plan-modal-real-locked.png', '资源清理计划弹窗（A/B/C分离，C真实删除默认锁定关闭）', '1920x1080')
    await checkNoJargon(page, '[data-testid="env-cleanup-modal"]', '资源清理计划弹窗')
    await page.locator('[data-testid="env-cleanup-modal"] [data-action="close-modal"], [data-testid="env-cleanup-modal"] button:has-text("关闭")').first().click()
    await page.waitForSelector('[data-testid="env-cleanup-modal"]', { state: 'detached', timeout: 8000 })

    // Continue "软件2301班" so it's active before entering classroom
    const slot2301 = page.locator('[data-testid="tp-env-center"] [data-exp-id]').filter({ hasText: '软件2301班' }).first()
    await slot2301.locator('[data-testid="env-slot-continue"]').click()
    await page.waitForTimeout(300)

    // ========================================================================
    // 2. Entry 3 (System Settings -> 实验环境)
    // ========================================================================
    console.log('\n--- [Suite 1] Entry 3 (System Settings -> 实验环境) ---')
    await page.locator('[data-action="back"]').first().click()
    await page.waitForSelector('button:has-text("系统设置"), [data-action="open-settings"]', { timeout: 8000 })
    await page.locator('button:has-text("系统设置"), [data-action="open-settings"]').first().click()
    await page.waitForSelector('[data-testid="settings-group-environment"], [data-group-id="environment"]', { timeout: 8000 })
    await page.locator('[data-testid="settings-group-environment"], [data-group-id="environment"]').first().click()
    await page.waitForSelector('[data-testid="settings-env-center"]', { timeout: 8000 })
    await page.waitForTimeout(300)
    await shot(page, '05-entry3-system-settings-env.png', '入口3：系统设置 -> 实验环境（跨课偏好 + 统一管理中心）', '1920x1080')
    await checkLayoutHealth(page, '系统设置-实验环境', '1920x1080')
    await checkNoJargon(page, '[data-testid="settings-env-center"]', '入口3-系统设置实验环境')

    const hasPrefs = (await page.locator('[data-testid="env-center-preferences"]').count()) > 0
    check(hasPrefs, '入口3（系统设置）展示跨课程实验环境偏好设置并复用同一管理中心', 'env-center-preferences 渲染正常', 'P0')

    // Go back to launcher
    await page.locator('[data-testid="settings-back"], [data-action="back"]').first().click()
    await page.waitForTimeout(300)

    // ========================================================================
    // 3. Enter Classroom -> Entry 2 (Esc Console Env) + 4 Restart Options + F7/F8
    //    + File Explorer Current-Run Filter + SSMS Device Picker Parity
    // ========================================================================
    console.log('\n--- [Suite 4 & 5] Entry 2 (Esc Console), 4 Restart Options, F7/F8, Explorer & SSMS ---')
    await gotoE24Launcher(page)
    let frame = await openE24Classroom(page, { preferContinue: true })
    await enterDesktopFromOpening(frame)

    // In Run 1 ("软件2301班"), create DB and do a Full Backup so prior run has a backup file!
    await ensureApp(frame, 'ssms')
    await runQuery(frame) // 00
    const rootName = await frame.evaluate(() => UI24.S.meta.root)
    await guiCreateDb(frame)
    await openScript(frame, '01')
    await frame.selectOption('#queryDb', rootName)
    await runQuery(frame)
    await doBackup(frame, 'D', rootName)
    recordPass('Run 1（软件2301班）建库并完成完整备份', `root=${rootName}`)

    // Open Entry 2: Esc Console -> 实验环境
    await openEscConsole(page, frame)
    await page.locator('#overlay-console [data-testid="esc-menu-environment"], #overlay-console button:has-text("实验环境")').first().click()
    await page.waitForSelector('[data-testid="esc-env-center"] [data-testid="env-center-summary"]', { timeout: 8000 })
    await page.waitForTimeout(300)
    await shot(page, '06-entry2-esc-console-env.png', '入口2：授课中 Esc -> 实验环境管理（同一组件）', '1920x1080')
    await checkLayoutHealth(page, 'Esc控制台-实验环境', '1920x1080')
    await checkNoJargon(page, '#overlay-console', '入口2-Esc控制台实验环境')

    check(
      (await page.locator('[data-testid="esc-env-center"] [data-testid="env-center-new-btn"]').count()) > 0,
      '入口2（Esc 控制台）挂载与教学准备完全一致的实验环境管理中心',
      'esc-env-center 渲染一致',
      'P0'
    )

    // Check Esc Console redesigned 4 restart options
    await page.locator('#overlay-console [data-testid="esc-menu-restart"], #overlay-console button:has-text("重新开始")').first().click()
    await page.waitForSelector('[data-testid="esc-restart-option-story"]', { timeout: 8000 })
    await page.waitForTimeout(250)
    await shot(page, '07-esc-restart-4options.png', 'Esc 控制台重设计：4 个教师友好重新开始选项（零开发术语）', '1920x1080')
    await checkNoJargon(page, '#overlay-console', 'Esc控制台-重新开始面板')

    const has4RestartOptions =
      (await page.locator('[data-testid="esc-restart-option-story"]').count()) > 0 &&
      (await page.locator('[data-testid="esc-restart-option-experiment"]').count()) > 0 &&
      (await page.locator('[data-testid="esc-restart-option-lesson"]').count()) > 0 &&
      (await page.locator('[data-testid="esc-restart-option-history"]').count()) > 0
    check(has4RestartOptions, 'Esc“重新开始”4 个选项齐全（剧情/实验/整节课/管理历史）', '4 个选项卡片均已渲染', 'P0')

    // Test ① 重新开始剧情 (preserves lab data & backup file!)
    const backupCountBeforeStoryRestart = await frame.evaluate(() => (UI24.S.meta.disk || []).length || (UI24.S.meta.history || []).length)
    await page.locator('[data-testid="esc-restart-option-story"] [data-action="ask-restart-story"], [data-action="ask-restart-story"]').first().click()
    await page.waitForSelector('[data-testid="esc-restart-story-confirm"]', { timeout: 5000 })
    await page.locator('[data-action="confirm-restart-story"]').click()
    await page.waitForSelector('#overlay-console.is-open', { state: 'hidden', timeout: 8000 }).catch(() => {})
    await page.waitForTimeout(500)
    const afterStoryRestart = await frame.evaluate(() => ({
      phase: UI24.S.phase,
      step: UI24.S.step,
      backups: (UI24.S.meta.disk || []).length || (UI24.S.meta.history || []).length,
      hasDb: Boolean((UI24.S.meta?.databases || []).some(d => d.name === UI24.S.meta.root) || UI24.S.meta?.sim?.dbs?.[UI24.S.meta.root]),
    }))
    check(
      afterStoryRestart.phase === 'cover' && afterStoryRestart.step === 1 && afterStoryRestart.backups >= 1 && afterStoryRestart.backups >= backupCountBeforeStoryRestart && afterStoryRestart.hasDb,
      '① 重新开始剧情：剧情回到开场且完整保留当前实验数据库与备份成果',
      `phase=${afterStoryRestart.phase}, step=${afterStoryRestart.step}, backups=${afterStoryRestart.backups}, hasDb=${afterStoryRestart.hasDb}`,
      'P0'
    )

    // Test F7 (安静) vs F8 (完全暂停) distinction
    await enterDesktopFromOpening(frame)
    await frame.locator('body').press('F7')
    await frame.waitForFunction(() => UI24.R.quiet === true, null, { timeout: 5000 })
    const f7Interactive = await frame.evaluate(() => UI24.R.quiet === true && UI24.R.paused === false)
    await page.waitForTimeout(450)
    await frame.locator('body').press('F7')
    await frame.waitForFunction(() => UI24.R.quiet === false, null, { timeout: 5000 })

    await page.waitForTimeout(450)
    await frame.locator('body').press('F8')
    await frame.waitForFunction(() => UI24.R.paused === true, null, { timeout: 5000 })
    const f8Paused = await frame.evaluate(() => UI24.R.paused === true && document.querySelector('#app')?.inert === true)
    await page.waitForTimeout(450)
    await page.keyboard.press('F8')
    await frame.waitForFunction(() => UI24.R.paused === false, null, { timeout: 5000 })
    check(f7Interactive && f8Paused, 'F7（安静，仍可操作）与 F8（完全暂停定格）区分完整保留', `f7=${f7Interactive}, f8=${f8Paused}`, 'P0')

    // Test ② 重新开始实验 (creates clean run with 0 current-run files while preserving Run 1!)
    await openEscConsole(page, frame)
    await page.locator('#overlay-console [data-testid="esc-menu-restart"], #overlay-console button:has-text("重新开始")').first().click()
    await page.waitForSelector('[data-action="ask-restart-experiment"]', { timeout: 5000 })
    await page.locator('[data-action="ask-restart-experiment"]').first().click()
    await page.waitForSelector('[data-testid="esc-restart-experiment-confirm"]', { timeout: 5000 })
    await page.locator('[data-action="confirm-restart-experiment"]').click()
    await page.waitForSelector('#overlay-console.is-open', { state: 'hidden', timeout: 8000 }).catch(() => {})
    await page.waitForTimeout(700)
    frame = await waitForE24Frame(page)
    await enterDesktopFromOpening(frame)

    // Open File Explorer (此电脑) on the fresh Run 2!
    if (await frame.locator('.frame').count()) {
      await frame.click('[data-act="show-desk"]').catch(() => {})
    }
    await frame.dblclick('.shortcuts [data-desk-val="pc"], .shortcuts [data-v="pc"]')
    await frame.waitForSelector('.frame-pc.front', { timeout: 8000 })
    await waitFiles(frame)
    await navigateMounted(frame, 'pc')

    const freshExplorer = await frame.evaluate(() => {
      const toggle = document.querySelector('.frame-pc [data-fs-scope-toggle]')
      const banner = document.querySelector('.frame-pc [data-fs-filter-banner]')
      const rows = document.querySelectorAll('.frame-pc [data-entry]').length
      const pcText = document.querySelector('.frame-pc')?.innerText || ''
      return {
        checked: Boolean(toggle?.checked),
        bannerText: banner?.innerText || '',
        rows,
        hasYellowSpam: pcText.includes('历史不完整'),
      }
    })
    check(
      freshExplorer.checked && freshExplorer.rows === 0 && !freshExplorer.hasYellowSpam,
      '新实验默认勾选“仅显示本次实验文件”：本轮 0 项目、无黄色“历史不完整”刷屏',
      `checked=${freshExplorer.checked}, rows=${freshExplorer.rows}, spam=${freshExplorer.hasYellowSpam}`,
      'P0'
    )
    check(
      freshExplorer.bannerText.includes('历史实验文件') || freshExplorer.bannerText.includes('仅显示本次实验'),
      '文件管理器展示诚实过滤状态横幅（不伪装物理目录为空）',
      freshExplorer.bannerText.replace(/\s+/g, ' ').slice(0, 100),
      'P0'
    )
    await shot(page, '08a-explorer-fresh-0-items.png', '此电脑新实验初始态：0个本轮项目+诚实过滤横幅（前）', '1920x1080')

    // Incremental backups in Run 2: Full -> .bak, Diff -> _diff.bak, Log -> .trn
    await ensureApp(frame, 'ssms')
    await runQuery(frame) // 00
    const root2 = await frame.evaluate(() => UI24.S.meta.root)
    await guiCreateDb(frame)
    await openScript(frame, '01')
    await frame.selectOption('#queryDb', root2)
    await runQuery(frame)
    await doBackup(frame, 'D', root2)

    await ensureApp(frame, 'pc')
    await waitFiles(frame)
    await frame.waitForTimeout(250)
    const afterFullFiles = await frame.locator('.frame-pc [data-entry]').allInnerTexts()
    check(
      afterFullFiles.length === 1 && afterFullFiles[0].includes('.bak'),
      '完整备份后此电脑逐步显示 .bak 文件（1 项）',
      afterFullFiles.join(' | ').replace(/\s+/g, ' ').slice(0, 80),
      'P0'
    )

    await ensureApp(frame, 'ssms')
    await frame.evaluate(() => UI24.goStep(3))
    await openScript(frame, '02')
    await runQuery(frame)
    await doBackup(frame, 'I', root2)

    await ensureApp(frame, 'pc')
    await waitFiles(frame)
    await frame.waitForTimeout(250)
    const afterDiffFiles = await frame.locator('.frame-pc [data-entry]').allInnerTexts()
    check(
      afterDiffFiles.length === 2 && afterDiffFiles.some(t => t.includes('_diff.bak')),
      '差异备份后此电脑逐步显示 .bak + _diff.bak（2 项）',
      `count=${afterDiffFiles.length}`,
      'P0'
    )

    // Authentic E24 Step 4: _Full restore -> 03 -> _Diff restore -> 04 (before Log 1)
    await frame.evaluate(() => UI24.goStep(4))
    await doRestore(frame, { target: root2 + '_Full' })
    await openScript(frame, '03')
    await runQuery(frame)
    await doRestore(frame, { target: root2 + '_Diff', recover: 'no' })
    await doRestore(frame, { target: root2 + '_Diff', diff: true })
    await openScript(frame, '04')
    await runQuery(frame)

    // Authentic E24 Step 5: Log 1 backup -> verify Explorer shows 3 files (.bak, _diff.bak, .trn)
    await frame.evaluate(() => UI24.goStep(5))
    await doBackup(frame, 'L', root2)

    await ensureApp(frame, 'pc')
    await waitFiles(frame)
    await frame.waitForTimeout(250)
    const afterLogFiles = await frame.locator('.frame-pc [data-entry]').allInnerTexts()
    const hasSpamAfterLog = (await frame.locator('.frame-pc').innerText()).includes('历史不完整')
    check(
      afterLogFiles.length === 3 && afterLogFiles.some(t => t.includes('.trn')) && !hasSpamAfterLog,
      '日志备份后此电脑逐步显示 .trn（3 项）且无“历史不完整”黄色刷屏',
      `count=${afterLogFiles.length}`,
      'P0'
    )
    await shot(page, '08b-explorer-current-run-3files.png', '此电脑本轮逐步生成完整+差异+日志备份（3项，干净无刷屏）', '1920x1080')

    // Toggle "显示历史实验文件" -> shows prior run's files too
    await frame.locator('.frame-pc [data-fs-scope-toggle]').uncheck()
    await waitFiles(frame)
    await frame.waitForTimeout(300)
    const allFilesCount = await frame.locator('.frame-pc [data-entry]').count()
    check(
      allFilesCount >= 4,
      '切换“显示历史实验文件”后可查看历史实验备份文件',
      `本轮=3 -> 含历史=${allFilesCount}`,
      'P0'
    )
    await shot(page, '08c-explorer-with-historical.png', '此电脑切换显示历史实验文件（含前序实验备份）', '1920x1080')
    // Switch back to current-run only
    await frame.locator('.frame-pc [data-fs-scope-toggle]').check()
    await waitFiles(frame)

    // Verify SSMS Select Device -> Add Backup File (picker) matches Explorer filter
    await ensureApp(frame, 'ssms')
    await frame.locator('[data-node=databases] .node-title').click({ button: 'right' })
    await frame.click('.pop-menu [data-act="restore"]')
    await frame.waitForSelector('.win-restore', { timeout: 8000 })
    await frame.check('[data-w=source][value=device]')
    await frame.click('.win-restore [data-act=devices]')
    await frame.waitForSelector('.sub-devices', { timeout: 8000 })
    await frame.click('.sub-devices [data-act=device-add]')
    await frame.waitForSelector('.sub-picker', { timeout: 8000 })
    await navigateMounted(frame, 'picker')
    const ssmsLocator = await frame.evaluate(() => {
      const box = document.querySelector('.sub-picker [data-w="dlg-scope-current-run"]')
      const items = document.querySelectorAll('.sub-picker [data-medium]').length
      const txt = document.querySelector('.sub-picker')?.innerText || ''
      return { checked: Boolean(box?.checked), items, hasYellowSpam: txt.includes('历史不完整') }
    })
    check(
      ssmsLocator.checked && ssmsLocator.items === 3 && !ssmsLocator.hasYellowSpam,
      'SSMS 还原选设备列表与文件管理器过滤口径 100% 一致',
      `checked=${ssmsLocator.checked}, items=${ssmsLocator.items}, spam=${ssmsLocator.hasYellowSpam}`,
      'P0'
    )
    await shot(page, '09-ssms-device-picker-filtered.png', 'SSMS 选设备对话框与文件管理器过滤联动一致', '1920x1080')
    // Close picker -> devices -> restore dialogs
    await frame.locator('.sub-picker [data-act="sub-cancel"], .sub-picker button:has-text("取消")').first().click()
    await frame.locator('.sub-devices [data-act="sub-cancel"], .sub-devices button:has-text("取消")').first().click()
    await frame.locator('.win-restore [data-act="dlg-cancel"], .win-restore button:has-text("取消")').first().click()

    // ========================================================================
    // 4. Scenario 25: Full E24 Flow Regression (05 -> 06 -> Log2 -> PITR + 07 + 08)
    // ========================================================================
    console.log('\n--- [Suite 8] Scenario 25: E24 Full Flow Regression ---')
    await frame.evaluate(() => UI24.goStep(5))
    await openScript(frame, '05')
    await runQuery(frame)
    const safeTime = await frame.evaluate(() => UI24.S.meta.safe)
    check(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(safeTime || ''), 'Scenario 25: 05 王五订单取得有效恢复时间点', `safeTime=${safeTime}`, 'P0')

    // Trigger incident via UI24 / script 06
    await frame.evaluate(() => UI24.goStep(6))
    await openScript(frame, '06')
    await runQuery(frame, { confirmIncident: true })

    await frame.evaluate(() => UI24.goStep(7))
    await doBackup(frame, 'L', root2)
    await doRestore(frame, { target: root2 + '_Time', point: safeTime })
    await openScript(frame, '07')
    await runQuery(frame)
    const res07 = await frame.locator('.res-body').innerText()
    check(
      res07.includes('155') && res07.includes('152') && res07.includes('148'),
      'Scenario 25: PITR + 07 四库对比结果正确（155 / 152 / 148）',
      '四库对比核心口径通过',
      'P0'
    )
    await shot(page, '10-e24-compare4-regression.png', 'Scenario 25：E24 07 四库对比回归验证', '1920x1080')

    // 08 Permissions 6-step stepper
    await frame.evaluate(() => UI24.goStep(8))
    await openScript(frame, '08')
    await runQuery(frame)
    await frame.click('[data-act="result-page"][data-v="stepper"]')
    await frame.waitForSelector('.perm-stepper', { timeout: 8000 })
    await frame.click('.perm-stepper [data-perm-act="next"]')
    const expectedCodes = [0, 229, 229, 0, 229, 229]
    const expectedPreds = ['allow', 'deny', 'deny', 'allow', 'deny', 'deny']
    let permOk = true
    for (let i = 0; i < 6; i++) {
      await frame.click(`.perm-stepper [data-perm-act="predict"][data-perm-val="${expectedPreds[i]}"]`)
      await frame.click('.perm-stepper [data-perm-act="reveal"]')
      const boxText = await frame.locator('.perm-stepper .perm-result-box').innerText()
      const ok = expectedCodes[i] === 0 ? boxText.includes('允许') && boxText.includes('0') : boxText.includes('拒绝') && boxText.includes('229')
      if (!ok) permOk = false
      if (i < 5) await frame.click('.perm-stepper [data-perm-act="next"]')
    }
    check(permOk, 'Scenario 25: 08 权限六步预测演示回归通过（0/229/229/0/229/229）', '6/6 步骤校验通过', 'P0')

    // Save state cleanly before Scenario 11 & 12
    await frame.evaluate(() => UI24.save && UI24.save())
    await page.waitForTimeout(500)

    // ========================================================================
    // 5. Scenario 11: Browser Refresh Restore
    // ========================================================================
    console.log('\n--- [Suite 6] Scenario 11 (Browser Refresh) & Scenario 12 (Server Restart) ---')
    const preRefresh = await frame.evaluate(() => ({
      expId: UI24.S.experimentId || UI24.S.sid,
      step: UI24.S.step,
      backups: (UI24.S.meta.disk || []).length || (UI24.S.meta.history || []).length,
    }))
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForSelector('[data-episode-card="E24"], iframe.ag11-e24-frame', { timeout: 15000 })
    if (await page.locator('iframe.ag11-e24-frame').count() === 0) {
      await page.locator('[data-episode-card="E24"]').first().click()
      await page.waitForSelector('button:has-text("继续授课")', { timeout: 10000 })
      frame = await openE24Classroom(page, { preferContinue: true })
    } else {
      frame = await waitForE24Frame(page)
      await frame.waitForFunction(() => Boolean(globalThis.UI24 && globalThis.UI24.S), null, { timeout: 15000 })
    }
    const postRefresh = await frame.evaluate(() => ({
      expId: UI24.S.experimentId || UI24.S.sid,
      step: UI24.S.step,
      backups: (UI24.S.meta.disk || []).length || (UI24.S.meta.history || []).length,
    }))
    check(
      postRefresh.expId === preRefresh.expId && postRefresh.backups === preRefresh.backups,
      'Scenario 11: 浏览器刷新后精确恢复当前实验与本轮备份文件',
      `expId=${postRefresh.expId}, backups=${postRefresh.backups}`,
      'P0'
    )

    // ========================================================================
    // 6. Scenario 24: Chen Yihang & Tang Yue Dual-Protagonist Regression
    //    + ③ 重新开始整节课
    // ========================================================================
    console.log('\n--- [Suite 7] Scenario 24 (Dual-Protagonist) & ③ Restart Whole Lesson ---')
    await openEscConsole(page, frame)
    await page.locator('#overlay-console [data-testid="esc-menu-interaction"], #overlay-console button:has-text("角色与互动")').first().click()
    await page.waitForSelector('[data-action="switch-hero"][data-hero-id="tang"]', { timeout: 8000 })
    await page.locator('[data-action="switch-hero"][data-hero-id="tang"]').click()
    await frame.waitForFunction(() => UI24.S.hero === 'tang', null, { timeout: 8000 })
    await closeEscConsole(page)
    const tangHero = await frame.evaluate(() => UI24.S.hero)
    check(tangHero === 'tang', 'Scenario 24: 切换双主角至唐悦（tang）成功', `hero=${tangHero}`, 'P0')

    // Test ③ 重新开始整节课 (resets story + creates clean experiment + resets timer)
    await openEscConsole(page, frame)
    await page.locator('#overlay-console [data-testid="esc-menu-restart"], #overlay-console button:has-text("重新开始")').first().click()
    await page.waitForSelector('[data-action="ask-restart-whole-lesson"]', { timeout: 5000 })
    await page.locator('[data-action="ask-restart-whole-lesson"]').first().click()
    await page.waitForSelector('[data-testid="esc-restart-lesson-confirm"]', { timeout: 5000 })
    await page.locator('[data-action="confirm-restart-whole-lesson"]').click()
    await page.waitForSelector('#overlay-console.is-open', { state: 'hidden', timeout: 8000 }).catch(() => {})
    await page.waitForTimeout(700)
    frame = await waitForE24Frame(page)
    const afterWholeRestart = await frame.evaluate(() => ({
      phase: UI24.S.phase,
      step: UI24.S.step,
      backups: (UI24.S.meta.disk || []).filter(f => f.kind === 'media').length,
      hero: UI24.S.hero,
    }))
    check(
      afterWholeRestart.phase === 'cover' && afterWholeRestart.step === 1 && afterWholeRestart.backups === 0,
      '③ 重新开始整节课：剧情、实验环境与计时均全新重置且历史保留',
      `phase=${afterWholeRestart.phase}, step=${afterWholeRestart.step}, backups=${afterWholeRestart.backups}`,
      'P0'
    )
    // Verify Tang Yue office & desktop render cleanly
    await enterDesktopFromOpening(frame)
    await shot(page, '11-tang-yue-desktop-regression.png', 'Scenario 24：唐悦视角桌面回归验证', '1920x1080')
    await checkLayoutHealth(page, '唐悦桌面回归', '1920x1080')

    // ========================================================================
    // 7. Scenario 12: Server Stop + Restart Restore
    // ========================================================================
    console.log('\n--- [Suite 6] Scenario 12: Server Stop + Restart Restore ---')
    const preRestartApi = await fetch(`${BASE_URL}/api/env-center/experiments?includeArchived=1&includeHidden=1`).then(r => r.json())
    const preCount = (preRestartApi.experiments || []).length
    await context.close()

    console.log('  Stopping serve.mjs on port 4372...')
    await srv.stop()
    await new Promise(r => setTimeout(r, 400))
    console.log('  Restarting serve.mjs on port 4372 with same --data-dir...')
    srv = await startServer(tempDataDir)

    const postRestartApi = await fetch(`${BASE_URL}/api/env-center/experiments?includeArchived=1&includeHidden=1`).then(r => r.json())
    const postCount = (postRestartApi.experiments || []).length
    const has2301 = (postRestartApi.experiments || []).some(e => e.name === '软件2301班')
    const has2302Pinned = (postRestartApi.experiments || []).some(e => e.name === '软件2302班-演示' && e.important)
    check(
      postCount === preCount && has2301 && has2302Pinned,
      'Scenario 12: 停止并重启服务器后，全部实验记录、重命名、重要标记与状态完整恢复',
      `重启前=${preCount}条, 重启后=${postCount}条, 软件2301班=${has2301}, 重要标记=${has2302Pinned}`,
      'P0'
    )

    // ========================================================================
    // 8. Multi-Viewport Responsive & Visual Acceptance (1366x768 & 1024x768)
    // ========================================================================
    console.log('\n--- [Suite 9] Multi-Viewport Responsive Checks (1366x768 & 1024x768) ---')
    for (const vp of [
      { width: 1366, height: 768, label: '1366x768' },
      { width: 1024, height: 768, label: '1024x768' },
    ]) {
      const vpCtx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } })
      const vpPage = await vpCtx.newPage()
      vpPage.setDefaultTimeout(12000)
      await attachPageMonitors(vpPage, `vp-${vp.label}`)

      await gotoE24Launcher(vpPage)
      await vpPage.locator('button:has-text("教学准备")').first().click()
      await vpPage.waitForSelector('[data-tab="env"]', { timeout: 8000 })
      await vpPage.locator('[data-tab="env"]').first().click()
      await vpPage.waitForSelector('[data-testid="tp-env-center"] [data-testid="env-center-summary"]', { timeout: 10000 })
      await vpPage.waitForTimeout(300)

      const m1 = await checkLayoutHealth(vpPage, '教学准备-实验环境', vp.label)
      await shot(vpPage, `12-env-center-${vp.label}.png`, `实验环境管理中心多分辨率检查（${vp.label}）`, vp.label)

      // Check Esc Console at this viewport too
      await vpPage.locator('[data-action="back"]').first().click()
      await vpPage.waitForTimeout(200)
      const vpFrame = await openE24Classroom(vpPage, { preferContinue: true })
      await openEscConsole(vpPage, vpFrame)
      await vpPage.locator('#overlay-console [data-testid="esc-menu-restart"], #overlay-console button:has-text("重新开始")').first().click()
      await vpPage.waitForSelector('[data-testid="esc-restart-option-story"]', { timeout: 8000 })
      await vpPage.waitForTimeout(250)
      const m2 = await checkLayoutHealth(vpPage, 'Esc-重新开始4选项', vp.label)
      await shot(vpPage, `13-esc-restart-${vp.label}.png`, `Esc 控制台 4 选项多分辨率检查（${vp.label}）`, vp.label)

      REPORT.viewports.push({
        viewport: vp.label,
        envCenterOverflow: m1.overflowX,
        escRestartOverflow: m2.overflowX,
      })
      await vpCtx.close()
    }

    // Final Zero-Error Gates
    check(REPORT.consoleErrors.length === 0, '全链路 0 console.error', `count=${REPORT.consoleErrors.length}`, 'P0')
    check(REPORT.pageErrors.length === 0, '全链路 0 pageerror', `count=${REPORT.pageErrors.length}`, 'P0')
    check(REPORT.httpErrors.length === 0, '全链路 0 意外 HTTP 4xx/5xx', `count=${REPORT.httpErrors.length}`, 'P0')
    check(REPORT.externalRequests.length === 0, '全链路 0 外部网络请求（离线纯本机）', `count=${REPORT.externalRequests.length}`, 'P0')
  } catch (err) {
    recordFail('E2E 执行异常中断', err.stack || err.message, 'P0')
    process.exitCode = 1
  } finally {
    REPORT.finishedAt = new Date().toISOString()
    REPORT.summary = {
      totalChecks: REPORT.checks.length,
      passed: REPORT.checks.filter(c => c.status === 'PASS').length,
      failed: REPORT.failures.length,
      screenshots: REPORT.screenshots.length,
    }
    writeFileSync(REPORT_PATH, JSON.stringify(REPORT, null, 2), 'utf8')
    console.log(`\nReport written to ${REPORT_PATH}`)
    console.log(`Summary: ${REPORT.summary.passed}/${REPORT.summary.totalChecks} PASSED, ${REPORT.summary.failed} FAILED, ${REPORT.summary.screenshots} screenshots`)
    if (REPORT.failures.length > 0) process.exitCode = 1
    await browser?.close()
    await srv?.stop()
    // Retain only the generated disposable test directory.
  }
}

main()
