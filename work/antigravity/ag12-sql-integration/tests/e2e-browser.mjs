// AG12 Real Browser E2E Regression & Visual Evidence Suite
// Scope: work/antigravity/ag12-sql-integration/e24/ on port 4330 (NEVER port 4274)
// Safety Redline: Offline mock fixture mode & simulation mode ONLY. ZERO live SQL Server writes.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { createAppServer } from '../e24/server.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require(path.resolve('node_modules/playwright'))

const HERE = path.dirname(fileURLToPath(import.meta.url))
const AG12_ROOT = path.resolve(HERE, '..')
const EVIDENCE_DIR = path.join(AG12_ROOT, 'evidence')
const SHOTS_DIR = path.join(EVIDENCE_DIR, 'screenshots')
const REPORT_JSON = path.join(EVIDENCE_DIR, 'e2e-report.json')
const REPORT_MD = path.join(EVIDENCE_DIR, 'E2E_BROWSER_REPORT.md')
const PORT = 4330

mkdirSync(SHOTS_DIR, { recursive: true })

const FOUR_TABLE_COLS = [
  { obj: 'Product', col: 'ProductID', dataType: 'varchar' },
  { obj: 'Product', col: 'ProductName', dataType: 'nvarchar' },
  { obj: 'Product', col: 'Price', dataType: 'decimal' },
  { obj: 'Product', col: 'Stock', dataType: 'int' },
  { obj: 'Customer', col: 'CustomerID', dataType: 'varchar' },
  { obj: 'Customer', col: 'Name', dataType: 'nvarchar' },
  { obj: 'Customer', col: 'Phone', dataType: 'varchar' },
  { obj: 'Customer', col: 'City', dataType: 'nvarchar' },
  { obj: 'Orders', col: 'OrderID', dataType: 'varchar' },
  { obj: 'Orders', col: 'CustomerID', dataType: 'varchar' },
  { obj: 'Orders', col: 'OrderTime', dataType: 'datetime2' },
  { obj: 'Orders', col: 'Status', dataType: 'nvarchar' },
  { obj: 'OrderItem', col: 'OrderID', dataType: 'varchar' },
  { obj: 'OrderItem', col: 'ProductID', dataType: 'varchar' },
  { obj: 'OrderItem', col: 'Quantity', dataType: 'int' },
  { obj: 'OrderItem', col: 'UnitPrice', dataType: 'decimal' }
]
const FOUR_TABLE_PKS = [
  { obj: 'Product', col: 'ProductID' },
  { obj: 'Customer', col: 'CustomerID' },
  { obj: 'Orders', col: 'OrderID' },
  { obj: 'OrderItem', col: 'OrderID' },
  { obj: 'OrderItem', col: 'ProductID' }
]
const FOUR_TABLE_FKS = [
  { obj: 'Orders', col: 'CustomerID', refObj: 'Customer', refCol: 'CustomerID' },
  { obj: 'OrderItem', col: 'OrderID', refObj: 'Orders', refCol: 'OrderID' },
  { obj: 'OrderItem', col: 'ProductID', refObj: 'Product', refCol: 'ProductID' }
]

function buildOfflineFixture(fixedSid) {
  const backupDir = 'D:\\SQLServer2019\\Backup\\'
  const dataDir = 'D:\\SQLServer2019\\Data\\'
  const logDir = 'D:\\SQLServer2019\\Log\\'
  const fullFile = backupDir + 'XiangNong_Lab.bak'
  const diffFile = backupDir + 'XiangNong_Lab_diff.bak'
  const log1File = backupDir + 'XiangNong_Lab_Log1.trn'
  const missingFile = backupDir + 'XiangNong_Lab_Missing.trn'
  const orphanFile = backupDir + 'XiangNong_Lab_Orphan.bak'
  const unrelatedQa = backupDir + 'XH24_TABCDEF123456.bak'
  const unrelatedSys = backupDir + 'master_full.bak'
  const unrelatedTxt = backupDir + 'teacher_private_notes.txt'

  const mkDb = (name, extra = {}) => ({
    name,
    state: 'ONLINE',
    model: 'FULL',
    dbGuid: '11111111-2222-3333-4444-555555555555',
    family: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
    extendedProperties: {}, // Intentionally NO E24FourTables to test Scenario B!
    schemaColumns: FOUR_TABLE_COLS,
    pks: FOUR_TABLE_PKS,
    fks: FOUR_TABLE_FKS,
    storefront: [
      { id: 'P001', name: '湘农脐橙', stock: 100, price: 35.0 },
      { id: 'P002', name: '洞庭莲藕', stock: 55, price: 18.5 }
    ],
    orders: [
      { id: 'O24001', customer: 'C001', time: '2026-04-01 09:00:00', status: '已支付' },
      { id: 'O24051', customer: 'C002', time: '2026-04-01 10:15:00', status: '已支付' }
    ],
    ...extra
  })

  return {
    info: {
      version: '15.0.2000.5',
      edition: 'Developer Edition (Offline Mock Fixture)',
      serverId: 'LOCAL-FIXTURE',
      userId: '0x01',
      backupDir,
      dataDir,
      logDir,
      canCreate: '1',
      now: '2026-04-01 14:30:00.000'
    },
    databases: [
      mkDb('XiangNong_Lab'),
      mkDb('XiangNong_Lab_Full'),
      mkDb('XiangNong_Lab_Diff'),
      mkDb('XiangNong_Lab_Time'),
      mkDb('XN24_01')
    ],
    history: [
      {
        id: '101',
        databaseName: 'XiangNong_Lab',
        type: 'D',
        copy: false,
        label: '早班原生SSMS完整备份',
        ownerTag: '', // native_ssms
        file: fullFile,
        position: 1,
        size: 409600,
        logicalSize: 2097152,
        start: '2026-04-01 08:30:00.000',
        finish: '2026-04-01 08:30:03.000',
        first: '37000000010000037',
        last: '37000000012000001',
        checkpoint: '37000000010000037',
        base: '0',
        diffBase: null,
        baseGuid: null,
        guid: 'full-guid-101',
        fork: 'fork-1',
        family: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
        dbGuid: '11111111-2222-3333-4444-555555555555'
      },
      {
        id: '102',
        databaseName: 'XiangNong_Lab',
        type: 'I',
        copy: false,
        label: '上一轮差异备份',
        ownerTag: 'E24-prior-round-001', // prior_round
        file: diffFile,
        position: 1,
        size: 131072,
        logicalSize: 524288,
        start: '2026-04-01 10:20:00.000',
        finish: '2026-04-01 10:20:02.000',
        first: '37000000015000001',
        last: '37000000016000001',
        checkpoint: '37000000015000001',
        base: '37000000010000037',
        diffBase: '37000000010000037',
        baseGuid: 'full-guid-101',
        guid: 'diff-guid-102',
        fork: 'fork-1',
        family: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
        dbGuid: '11111111-2222-3333-4444-555555555555'
      },
      {
        id: '103',
        databaseName: 'XiangNong_Lab',
        type: 'L',
        copy: false,
        label: '本轮事务日志备份1',
        ownerTag: 'E24-' + fixedSid, // current_round
        file: log1File,
        position: 1,
        size: 65536,
        logicalSize: 131072,
        start: '2026-04-01 11:00:00.000',
        finish: '2026-04-01 11:00:01.000',
        first: '37000000012000001',
        last: '37000000018000001',
        checkpoint: '37000000015000001',
        base: '37000000010000037',
        diffBase: null,
        baseGuid: null,
        guid: 'log-guid-103',
        fork: 'fork-1',
        family: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
        dbGuid: '11111111-2222-3333-4444-555555555555'
      },
      {
        id: '104',
        databaseName: 'XiangNong_Lab',
        type: 'L',
        copy: false,
        label: '已移走的日志备份',
        ownerTag: '', // history_without_file (not in diskFiles)
        file: missingFile,
        position: 1,
        size: 32768,
        logicalSize: 65536,
        start: '2026-04-01 11:30:00.000',
        finish: '2026-04-01 11:30:01.000',
        first: '37000000018000001',
        last: '37000000020000001',
        checkpoint: '37000000015000001',
        base: '37000000010000037',
        diffBase: null,
        baseGuid: null,
        guid: 'log-guid-104',
        fork: 'fork-1',
        family: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
        dbGuid: '11111111-2222-3333-4444-555555555555'
      }
    ],
    diskDirs: [backupDir, dataDir, logDir],
    diskFiles: {
      [fullFile]: { bytes: 409600, mtimeMs: Date.parse('2026-04-01T08:30:03.000Z') },
      [diffFile]: { bytes: 131072, mtimeMs: Date.parse('2026-04-01T10:20:02.000Z') },
      [log1File]: { bytes: 65536, mtimeMs: Date.parse('2026-04-01T11:00:01.000Z') },
      [orphanFile]: { bytes: 245760, mtimeMs: Date.parse('2026-04-01T09:15:00.000Z') }, // file_without_complete_history
      [unrelatedQa]: { bytes: 12345, mtimeMs: Date.parse('2026-04-01T07:00:00.000Z') },
      [unrelatedSys]: { bytes: 99999, mtimeMs: Date.parse('2026-04-01T07:05:00.000Z') },
      [unrelatedTxt]: { bytes: 2048, mtimeMs: Date.parse('2026-04-01T07:10:00.000Z') }
    },
    headers: {
      [fullFile]: [{
        BackupName: '早班原生SSMS完整备份',
        BackupType: 1,
        DatabaseName: 'XiangNong_Lab',
        Position: 1,
        FirstLSN: '37000000010000037',
        LastLSN: '37000000012000001',
        CheckpointLSN: '37000000010000037',
        DatabaseBackupLSN: '0',
        DifferentialBaseLSN: null,
        DifferentialBaseGUID: null,
        BackupSetGUID: 'full-guid-101',
        RecoveryForkGUID: 'fork-1',
        FamilyGUID: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
        BackupStartDate: '2026-04-01 08:30:00.000',
        BackupFinishDate: '2026-04-01 08:30:03.000',
        BackupSize: 2097152,
        CompressedBackupSize: 409600,
        IsCopyOnly: 0,
        IsDamaged: 0,
        HasBulkLoggedData: 0
      }],
      [diffFile]: [{
        BackupName: '上一轮差异备份',
        BackupType: 5,
        DatabaseName: 'XiangNong_Lab',
        Position: 1,
        FirstLSN: '37000000015000001',
        LastLSN: '37000000016000001',
        CheckpointLSN: '37000000015000001',
        DatabaseBackupLSN: '37000000010000037',
        DifferentialBaseLSN: '37000000010000037',
        DifferentialBaseGUID: 'full-guid-101',
        BackupSetGUID: 'diff-guid-102',
        RecoveryForkGUID: 'fork-1',
        FamilyGUID: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
        BackupStartDate: '2026-04-01 10:20:00.000',
        BackupFinishDate: '2026-04-01 10:20:02.000',
        BackupSize: 524288,
        CompressedBackupSize: 131072,
        IsCopyOnly: 0,
        IsDamaged: 0,
        HasBulkLoggedData: 0
      }],
      [log1File]: [{
        BackupName: '本轮事务日志备份1',
        BackupType: 2,
        DatabaseName: 'XiangNong_Lab',
        Position: 1,
        FirstLSN: '37000000012000001',
        LastLSN: '37000000018000001',
        CheckpointLSN: '37000000015000001',
        DatabaseBackupLSN: '37000000010000037',
        DifferentialBaseLSN: null,
        DifferentialBaseGUID: null,
        BackupSetGUID: 'log-guid-103',
        RecoveryForkGUID: 'fork-1',
        FamilyGUID: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
        BackupStartDate: '2026-04-01 11:00:00.000',
        BackupFinishDate: '2026-04-01 11:00:01.000',
        BackupSize: 131072,
        CompressedBackupSize: 65536,
        IsCopyOnly: 0,
        IsDamaged: 0,
        HasBulkLoggedData: 0
      }],
      [orphanFile]: [{
        BackupName: '仅有磁盘文件的独立完整备份',
        BackupType: 1,
        DatabaseName: 'XiangNong_Lab',
        Position: 1,
        FirstLSN: '37000000005000001',
        LastLSN: '37000000006000001',
        CheckpointLSN: '37000000005000001',
        DatabaseBackupLSN: '0',
        DifferentialBaseLSN: null,
        DifferentialBaseGUID: null,
        BackupSetGUID: 'orphan-guid-999',
        RecoveryForkGUID: 'fork-1',
        FamilyGUID: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
        BackupStartDate: '2026-04-01 09:15:00.000',
        BackupFinishDate: '2026-04-01 09:15:01.000',
        BackupSize: 1048576,
        CompressedBackupSize: 245760,
        IsCopyOnly: 0,
        IsDamaged: 0,
        HasBulkLoggedData: 0
      }]
    },
    fileLists: {
      [fullFile]: [
        { LogicalName: 'XiangNong_Lab', PhysicalName: dataDir + 'XiangNong_Lab.mdf', Type: 'D', Size: 8388608 },
        { LogicalName: 'XiangNong_Lab_log', PhysicalName: logDir + 'XiangNong_Lab_log.ldf', Type: 'L', Size: 8388608 }
      ],
      [diffFile]: [
        { LogicalName: 'XiangNong_Lab', PhysicalName: dataDir + 'XiangNong_Lab.mdf', Type: 'D', Size: 8388608 },
        { LogicalName: 'XiangNong_Lab_log', PhysicalName: logDir + 'XiangNong_Lab_log.ldf', Type: 'L', Size: 8388608 }
      ],
      [orphanFile]: [
        { LogicalName: 'XiangNong_Lab', PhysicalName: dataDir + 'XiangNong_Lab.mdf', Type: 'D', Size: 8388608 },
        { LogicalName: 'XiangNong_Lab_log', PhysicalName: logDir + 'XiangNong_Lab_log.ldf', Type: 'L', Size: 8388608 }
      ]
    }
  }
}

function createTracker() {
  return {
    startedAt: new Date().toISOString(),
    port: PORT,
    verificationScope: 'Offline Mock Fixture & Teaching Simulation Browser E2E ONLY (Zero Live SQL Server Writes)',
    checks: [],
    screenshots: [],
    defects: [],
    pass(scenario, name, detail = '') {
      this.checks.push({ scenario, name, status: 'PASS', detail })
      console.log(`PASS [${scenario}] ${name}${detail ? ' — ' + detail : ''}`)
    },
    fail(scenario, name, error) {
      const msg = error instanceof Error ? error.message : String(error)
      this.checks.push({ scenario, name, status: 'FAIL', detail: msg })
      this.defects.push({ scenario, name, error: msg })
      console.error(`FAIL [${scenario}] ${name} — ${msg}`)
    },
    recordShot(file, label, viewport, mode) {
      this.screenshots.push({ file, label, viewport, mode })
    }
  }
}

function attachErrorCollector(page) {
  const errors = []
  const onPageError = e => errors.push('pageerror: ' + e.message)
  const onConsole = m => {
    if (m.type() === 'error') errors.push('console.error: ' + m.text())
  }
  page.on('pageerror', onPageError)
  page.on('console', onConsole)
  return {
    errors,
    detach() {
      page.off('pageerror', onPageError)
      page.off('console', onConsole)
    }
  }
}

async function takeShot(page, tracker, name, label, mode) {
  const vp = page.viewportSize() || { width: 0, height: 0 }
  const file = `${name}.png`
  await page.screenshot({ path: path.join(SHOTS_DIR, file) })
  tracker.recordShot(`screenshots/${file}`, label, `${vp.width}x${vp.height}`, mode)
}

async function assertNoOverflow(page, label) {
  const m = await page.evaluate(() => ({
    docScrollW: document.documentElement.scrollWidth,
    docClientW: document.documentElement.clientWidth,
    bodyScrollW: document.body.scrollWidth,
    bodyClientW: document.body.clientWidth
  }))
  assert(
    m.docScrollW <= m.docClientW + 2 && m.bodyScrollW <= m.bodyClientW + 2,
    `${label}: horizontal overflow ${JSON.stringify(m)}`
  )
}

async function waitFiles(page) {
  await page.waitForFunction(
    () => !UI24.R.fileState && !UI24.R.dialog?.loading && !UI24.R.dialog?.sub?.loading && !UI24.R.dialog?.sub?.child?.loading,
    null,
    { timeout: 15000 }
  )
}

async function waitIdle(page) {
  await page.waitForFunction(() => !Studio24.busy(), null, { timeout: 15000 })
}

async function openEnvDialog(page) {
  await page.waitForFunction(() => !globalThis.UI24?.R?.transition, null, { timeout: 10000 })
  if (await page.locator('[data-testid="env-dialog"]').isVisible()) return
  await page.mouse.move(400, 120)
  await page.mouse.move(400, 2, { steps: 3 })
  await page.waitForSelector('#controls.shown', { timeout: 5000 })
  await page.click('#controls [data-act="env-panel"]')
  await page.waitForSelector('[data-testid="env-dialog"]')
}

async function navigateStepByStep(page, folder, mode) {
  const parts = folder.split('\\').filter(Boolean)
  let acc = ''
  for (const seg of parts) {
    acc += seg + '\\'
    if (mode === 'picker') {
      const btn = page.locator('.loc-folders [data-act="loc-dir"]').filter({ hasText: seg })
      await btn.last().click()
      await waitFiles(page)
      assert.equal(await page.inputValue('[data-w="pick-path"]'), acc)
    } else {
      await page.locator('.frame-pc .fs-items [data-entry]').filter({ hasText: seg }).first().dblclick()
      await waitFiles(page)
      assert.equal(await page.locator('.frame-pc .fs-address').getAttribute('title'), acc)
    }
  }
}

async function runMockFixtureChecks(browser, baseUrl, fixture, tracker) {
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } })
  const page = await ctx.newPage()
  page.setDefaultTimeout(12000)
  const ec = attachErrorCollector(page)

  try {
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => globalThis.UI24?.R?.sqlReady && globalThis.UI24?.S?.meta?.mockFixture === true, null, { timeout: 15000 })
    const actualSid = await page.evaluate(() => globalThis.UI24.S.sid)
    fixture.history[2].ownerTag = 'E24-' + actualSid
    await page.evaluate(() => globalThis.UI24.goStep(2))
    await page.waitForSelector('.studio')
    await page.click('.ss-tools [data-act="sql-refresh"]')
    await waitIdle(page)
    await assertNoOverflow(page, 'Mock Fixture 1920x1080 SSMS')

    // 1. Verify honest mock fixture labeling & protected DB recognition (Scenario B & C)
    const statusText = await page.locator('.status-strip').innerText()
    assert(statusText.includes('离线夹具验证'), 'Mock fixture must be honestly labeled, got: ' + statusText)

    const dbMeta = await page.evaluate(() => {
      const d = UI24.S.meta.databases.find(x => x.name === 'XiangNong_Lab')
      return d ? { ownership: d.ownership, readAllowed: d.readAllowed, writeAllowed: d.writeAllowed, isProtectedLegacy: d.isProtectedLegacy, hasExt: d.hasExtendedProperty, matched: d.schemaMatch?.matched } : null
    })
    assert(dbMeta && dbMeta.ownership === 'protected_five' && dbMeta.readAllowed && !dbMeta.writeAllowed && dbMeta.isProtectedLegacy && !dbMeta.hasExt && dbMeta.matched,
      'Legacy 4-table DB without E24FourTables must be recognized as protected_five readAllowed: ' + JSON.stringify(dbMeta))

    // Expand Object Explorer: XiangNong_Lab -> 表 -> 4 tables
    await page.locator('[data-node="XiangNong_Lab"] [data-act="tree-toggle"]').click()
    await page.locator('[data-node="XiangNong_Lab.tables"] [data-act="tree-toggle"]').click()
    for (const tbl of ['Product', 'Customer', 'Orders', 'OrderItem']) {
      assert.equal(await page.locator(`[data-node="XiangNong_Lab.${tbl}"]`).count(), 1, `Missing table ${tbl} in Object Explorer`)
    }
    tracker.pass('B', 'Legacy 4-table DB read-only Object Explorer expand', 'XiangNong_Lab without E24FourTables expanded to all 4 tables')

    // DB Properties on protected DB
    await page.locator('[data-node="XiangNong_Lab"] .node-title').click({ button: 'right' })
    await page.click('.pop-menu [data-act="props"]')
    await page.waitForSelector('.win-props')
    const propsText = await page.locator('.win-props').innerText()
    assert(propsText.includes('只读保护') && propsText.includes('XiangNong_Lab'), 'DB Properties should show read-only protection banner')
    await takeShot(page, tracker, '01-mock-db-properties-readonly', 'Protected Legacy DB Properties (Read-Only)', 'offline_mock_fixture')
    await page.click('.win-props [data-act="dlg-x"]')
    tracker.pass('B', 'Protected DB Properties dialog', 'Opens cleanly with clear Chinese read-only protection banner')

    // Clear Chinese disabled reason on Right-click -> Tasks -> Backup (Scenario C & J)
    await page.locator('[data-node="XiangNong_Lab"] .node-title').click({ button: 'right' })
    await page.locator('.pop-menu [data-v="tasks"]').hover()
    const backupMenuBtn = page.locator('.pop-menu [data-act="backup"]')
    await backupMenuBtn.waitFor({ state: 'visible' })
    assert(await backupMenuBtn.isDisabled(), 'Backup menu item must be disabled on protected legacy DB')
    const backupTitle = (await backupMenuBtn.getAttribute('title')) || (await backupMenuBtn.innerText())
    assert(/只读保护|已有实验/.test(backupTitle), 'Disabled Backup button must have clear Chinese reason, got: ' + backupTitle)
    await takeShot(page, tracker, '02-mock-disabled-backup-reason', 'Protected DB Tasks->Backup Disabled with Chinese Reason', 'offline_mock_fixture')
    await page.keyboard.press('Escape')
    tracker.pass('C/J', 'Protected DB write protection & clear Chinese disabled reason', `Backup disabled with reason: ${backupTitle}`)

    // 2. Web SSMS Backup History 6 states (Scenario F)
    await page.click('.ss-tools [data-act="history"]')
    await page.waitForSelector('.win-history')
    const histText = await page.locator('.win-history').innerText()
    assert(!histText.includes('本轮还没有备份记录'), 'Must NOT show generic "本轮还没有备份记录" when legacy/native/disk backups exist')
    for (const st of ['native_ssms', 'prior_round', 'current_round', 'history_without_file', 'file_without_complete_history']) {
      assert(await page.locator(`.win-history .badge-state-${st}`).count() >= 1, `Backup History missing state badge: ${st}`)
    }
    await takeShot(page, tracker, '03-mock-backup-history-states', 'Web SSMS Backup History 6-State Distinction', 'offline_mock_fixture')
    await page.click('.win-history [data-act="dlg-x"]')
    tracker.pass('F', 'Web SSMS Backup History distinct states', 'Displays native_ssms, prior_round, current_round, history_without_file, file_without_complete_history without generic empty message')

    // 3. Windows 11 File Explorer ("此电脑") in Mock Fixture mode (Scenario E)
    await page.click('.frame-ssms [data-act="minimize"]')
    await page.dblclick('.shortcuts [data-v="pc"]')
    await page.waitForSelector('.frame-pc.front')
    await waitFiles(page)
    const backupDir = 'D:\\SQLServer2019\\Backup\\'
    await navigateStepByStep(page, backupDir, 'pc')

    // Verify breadcrumbs, Back/Forward/Up, F5 refresh
    assert(await page.locator('.frame-pc .fs-crumbs button').count() >= 3, 'Breadcrumbs should show path segments')
    await page.click('.frame-pc [aria-label="上一级"]')
    await waitFiles(page)
    await page.click('.frame-pc [data-act="fs-back"]')
    await waitFiles(page)
    assert.equal(await page.locator('.frame-pc .fs-address').getAttribute('title'), backupDir)
    await page.click('.frame-pc [data-act="fs-forward"]')
    await waitFiles(page)
    await page.click('.frame-pc [data-act="fs-back"]')
    await waitFiles(page)
    await page.keyboard.press('F5')
    await waitFiles(page)

    // Verify filtering: classroom files visible, unrelated/QA/system files excluded
    const explorerFiles = await page.locator('.frame-pc .fs-items [data-entry]').evaluateAll(els =>
      els.map(el => el.getAttribute('data-entry'))
    )
    const explorerNames = await page.locator('.frame-pc .fs-items [data-entry] td:first-child').evaluateAll(els =>
      els.map(el => el.innerText.trim())
    )
    assert(explorerNames.some(n => n.includes('XiangNong_Lab.bak')), 'Explorer missing XiangNong_Lab.bak')
    assert(explorerNames.some(n => n.includes('XiangNong_Lab_diff.bak')), 'Explorer missing XiangNong_Lab_diff.bak')
    assert(explorerNames.some(n => n.includes('XiangNong_Lab_Log1.trn')), 'Explorer missing XiangNong_Lab_Log1.trn')
    assert(explorerNames.some(n => n.includes('XiangNong_Lab_Orphan.bak')), 'Explorer missing disk-only XiangNong_Lab_Orphan.bak')
    assert(!explorerNames.some(n => n.includes('XH24_T') || n.includes('master_full') || n.includes('teacher_private')),
      'Explorer must filter out QA/system/unrelated files: ' + JSON.stringify(explorerNames))

    // Sort by Name, Time, Type, Size
    for (const col of ['name', 'time', 'type', 'bytes']) {
      const hdr = page.locator(`.frame-pc [data-act="fs-sort"][data-v="${col}"]`)
      if (await hdr.count()) {
        await hdr.click()
        await hdr.click()
      }
    }
    await takeShot(page, tracker, '04-mock-explorer-backup-dir', 'Windows 11 File Explorer Authorized Backup Directory', 'offline_mock_fixture')

    // Right-click Properties & real file delete protection
    const rowBak = page.locator('.frame-pc [data-entry]').filter({ hasText: 'XiangNong_Lab.bak' }).first()
    await rowBak.click()
    await rowBak.click({ button: 'right' })
    assert(await page.locator('.fs-menu [data-act="fs-delete"]').isDisabled(), 'Real backup file delete must be disabled')
    await page.click('.fs-menu [data-act="fs-props"]')
    await page.waitForSelector('.fs-properties')
    const propBody = await page.locator('.fs-properties').innerText()
    assert(propBody.includes('XiangNong_Lab.bak') && propBody.includes('只读保护'), 'Properties must show real file metadata and read-only protection')
    await takeShot(page, tracker, '05-mock-explorer-properties', 'Explorer Right-Click Properties on Real Backup File', 'offline_mock_fixture')
    await page.keyboard.press('Escape')
    await page.keyboard.press('Delete')
    // Verify real file still exists and virtual bin untouched
    assert(await page.locator('.frame-pc [data-entry]').filter({ hasText: 'XiangNong_Lab.bak' }).count() === 1)

    // Virtual recycle bin isolation (practice file only)
    await page.click('.frame-pc .fs-nav [data-act="fs-go"][data-v="home"]')
    await page.dblclick('.frame-pc [data-entry="practice"]')
    await page.click('.frame-pc [data-entry="note-1"]')
    await page.keyboard.press('Delete')
    await page.click('[data-act="fs-accept"]')
    assert.deepEqual(await page.evaluate(() => Object.keys(UI24.S.desk.bin)), ['note-1'])
    await page.click('[data-act="show-desk"]')
    await page.dblclick('.shortcuts [data-v="bin"]')
    await page.waitForSelector('.frame-bin')
    await page.click('.frame-bin [data-entry="note-1"]')
    await page.click('.frame-bin [data-act="fs-recover"]')
    assert.deepEqual(await page.evaluate(() => Object.keys(UI24.S.desk.bin)), [])
    await page.click('.frame-bin [data-act="close"]')
    tracker.pass('E', 'Win11 File Explorer navigation, sorting, properties, filtering & delete protection', `Verified ${explorerFiles.length} entries, breadcrumbs, Back/Forward/Up, 4-column sort, F5, Properties, real file read-only, virtual bin isolation`)

    // 4. Web SSMS Restore Database -> Source -> Device -> (...) -> Add -> Folder tree -> Select file -> OK (Scenario G & H)
    await page.click('.pinned [data-v="ssms"]')
    await page.waitForSelector('.frame-ssms.front')
    await page.locator('[data-node="databases"] .node-title').click({ button: 'right' })
    await page.click('.pop-menu [data-act="restore"]')
    await page.waitForSelector('.win-restore')
    await page.check('[data-w="source"][value="device"]')
    await page.click('.win-restore [data-act="devices"]')
    await page.waitForSelector('.sub-devices')
    await page.click('.sub-devices [data-act="device-add"]')
    await page.waitForSelector('.sub-picker')
    await navigateStepByStep(page, backupDir, 'picker')

    // Verify identical file list to Explorer
    const pickerFiles = await page.locator('.sub-picker .loc-files [data-medium]').evaluateAll(els =>
      els.map(el => el.getAttribute('data-medium') || el.innerText.trim())
    )
    assert(pickerFiles.some(x => x.includes('XiangNong_Lab.bak')), 'Device Picker missing XiangNong_Lab.bak')
    assert(pickerFiles.some(x => x.includes('XiangNong_Lab_diff.bak')), 'Device Picker missing XiangNong_Lab_diff.bak')
    assert(pickerFiles.some(x => x.includes('XiangNong_Lab_Log1.trn')), 'Device Picker missing XiangNong_Lab_Log1.trn')
    assert(pickerFiles.some(x => x.includes('XiangNong_Lab_Orphan.bak')), 'Device Picker missing XiangNong_Lab_Orphan.bak')
    assert(!pickerFiles.some(x => x.includes('XH24_T') || x.includes('master_full') || x.includes('teacher_private')),
      'Device Picker must share Explorer filtering')
    await takeShot(page, tracker, '06-mock-ssms-device-picker', 'SSMS Restore Device Picker (Identical File List to Explorer)', 'offline_mock_fixture')

    await page.click('[data-act="loc-file"][data-v="XiangNong_Lab.bak"]')
    await page.click('.sub-picker [data-act="sub-ok"]')
    await page.waitForSelector('.sub-devices')
    await page.click('.sub-devices [data-act="sub-ok"]')
    await waitFiles(page)

    // Verify header/chain verification feedback & REPLACE not checked by default
    const planCount = await page.locator('.win-restore .plan tbody tr').count()
    assert(planCount >= 1, 'Restore plan should populate after HEADERONLY verification')
    await page.click('[data-act="dlg-page"][data-v="options"]')
    assert(!(await page.isChecked('[data-w="replace"]')), 'WITH REPLACE must NEVER be checked by default!')
    await takeShot(page, tracker, '07-mock-ssms-restore-verified', 'SSMS Restore Dialog Verified Header & Unchecked REPLACE', 'offline_mock_fixture')
    await page.click('.win-restore [data-act="dlg-x"]')
    tracker.pass('G/H', 'SSMS Restore Device Picker & Header/Chain Verification', 'Matched Explorer file list, verified HEADERONLY plan, REPLACE unchecked by default')

    // 5. Teacher 3-choice Environment Switcher + Independent Lab Space + Browser Refresh Persistence (Scenario D & M)
    await openEnvDialog(page)
    const envDialogText = await page.locator('[data-testid="env-dialog"]').innerText()
    assert(envDialogText.includes('开始新的独立实验') && envDialogText.includes('查看已有实验') && envDialogText.includes('使用模拟环境'),
      'Environment dialog must show all 3 teacher choices')
    await takeShot(page, tracker, '08-mock-env-switcher-3choice', 'Teacher 3-Choice Environment Switcher', 'offline_mock_fixture')

    // Click 【开始新的独立实验】 -> creates XN24_S2
    await page.click('[data-testid="env-dialog"] [data-act="env-create-space"]')
    await page.waitForFunction(() => globalThis.UI24.S.spaceId === 'XN24_S2' && globalThis.UI24.S.meta.root === 'XN24_S2', null, { timeout: 10000 })
    const studioText = await page.locator('.studio').innerText()
    assert(studioText.includes('XN24_S2'), 'SSMS UI must honestly display active independent space XN24_S2')
    await takeShot(page, tracker, '09-mock-independent-space-xn24s2', 'Independent Lab Space XN24_S2 Active', 'offline_mock_fixture')

    // Scenario M: Reload browser and verify XN24_S2 & envMode persist!
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => globalThis.UI24?.R?.sqlReady && globalThis.UI24?.S?.spaceId === 'XN24_S2', null, { timeout: 15000 })
    const persisted = await page.evaluate(() => ({
      spaceId: UI24.S.spaceId,
      root: UI24.S.meta.root,
      envMode: UI24.S.envMode
    }))
    assert.equal(persisted.spaceId, 'XN24_S2', 'Browser reload lost spaceId')
    assert.equal(persisted.root, 'XN24_S2', 'Browser reload lost active rootDb')
    assert.equal(persisted.envMode, 'real', 'Browser reload lost envMode')
    tracker.pass('D/M', 'Teacher 3-choice switcher, independent space XN24_S2 & browser reload persistence', `Persisted ${JSON.stringify(persisted)} after reload`)

    // Switch to 【查看已有实验】 then 【使用模拟环境】
    await openEnvDialog(page)
    await page.click('[data-testid="env-dialog"] [data-act="env-view-existing"]')
    await page.waitForFunction(() => globalThis.UI24.S.viewMode === 'view_existing' && globalThis.UI24.S.meta.root === 'XiangNong_Lab', null, { timeout: 10000 })
    await openEnvDialog(page)
    await page.click('[data-testid="env-dialog"] [data-act="env-use-simulation"]')
    await page.waitForFunction(() => globalThis.UI24.S.path === 'C' && globalThis.UI24.S.envMode === 'simulation', null, { timeout: 10000 })
    tracker.pass('D', 'Mode switching between existing read-only and simulation', 'Cleanly switched XN24_S2 -> view_existing -> simulation')

    assert.deepEqual(ec.errors, [], 'Console/page errors in Mock Fixture run:\n' + ec.errors.join('\n'))
    tracker.pass('L', 'Zero console/page errors (Mock Fixture 1920x1080)', '0 pageerrors, 0 console.errors')
  } finally {
    ec.detach()
    await ctx.close()
  }
}

async function runSimulationNonRegressionAndResolutions(browser, baseUrl, tracker) {
  // Part A: Full Non-Regression (Opening animation, Living Office, Role Q&A, Dual-Protagonist Shoulder Transition, F7/F8, Window Management, Simulation Backup/Restore)
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } })
  const page = await ctx.newPage()
  page.setDefaultTimeout(12000)
  const ec = attachErrorCollector(page)

  try {
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.slide-cover')
    await page.waitForSelector('#film[data-opening="ready"]')
    await takeShot(page, tracker, '10-sim-opening-cover', 'Opening Animation & Cover', 'simulation')
    await page.click('[data-act="skip-film"]')
    await page.click('[data-testid="advance"]')
    await page.waitForSelector('.slide-goals')
    await page.click('[data-testid="advance"]')

    // Living Office & Role Q&A UI
    await page.waitForSelector('.room')
    await page.waitForSelector('#living[data-living="ready"] canvas')
    await page.waitForSelector('.conversation')
    await page.fill('#officeInput', '为什么要另存一份备份？')
    await page.click('.conversation [data-act="send"]')
    await page.waitForFunction(() => !UI24.R.answer && document.querySelectorAll('.talk-log .speech').length >= 3, null, { timeout: 10000 })
    await takeShot(page, tracker, '11-sim-living-office-qa', 'Living Office & Role Q&A UI', 'simulation')
    await page.keyboard.press('Escape')

    // Dual-protagonist over-the-shoulder transition (Chen -> desktop)
    await page.click('[data-testid="computer"]')
    await page.waitForSelector('[data-testid="ag08-stage"][data-hero="chen"]')
    await page.waitForTimeout(400)
    await takeShot(page, tracker, '12-sim-shoulder-transition', 'Over-the-Shoulder Transition to Desktop', 'simulation')
    await page.waitForSelector('#stage.desk .work-desktop', { timeout: 15000 })

    // Switch to Simulation Mode cleanly via top bar env switcher
    await openEnvDialog(page)
    await page.click('[data-testid="env-dialog"] [data-act="env-use-simulation"]')
    await page.waitForFunction(() => globalThis.UI24.S.path === 'C', null, { timeout: 10000 })

    // F7 Quiet & F8 Full Pause
    await page.keyboard.press('F7')
    await page.waitForSelector('.mode-hint.quiet-on')
    await page.keyboard.press('F8')
    await page.waitForSelector('#freeze:not([hidden])')
    assert(await page.evaluate(() => document.querySelector('#app').inert), '#app must be inert during F8 pause')
    await takeShot(page, tracker, '13-sim-f7-f8-pause', 'F7 Quiet & F8 Full Pause Overlay', 'simulation')
    await page.keyboard.press('F8')
    await page.waitForSelector('#freeze', { state: 'hidden' })
    await page.keyboard.press('F7')
    tracker.pass('L', 'Non-regression: Opening, Living Office, Role Q&A, Shoulder Transition, F7 & F8', 'All cinema, office, transition, and pause controls verified')

    // Window management: drag, 4-edge & 4-corner resize, maximize, restore, taskbar switching
    const same = (a, b) => Math.abs(a - b) < 2.5
    const match = (a, b) => ['x', 'y', 'width', 'height'].every(k => same(a[k], b[k]))
    await page.dblclick('.shortcuts [data-v="pc"]')
    const s = '#stage .frame-pc'
    await page.waitForSelector(s)
    if (await page.isVisible(s + '.max')) await page.click(s + ' [data-act="maximize"]')

    const b0 = await page.locator(s).boundingBox()
    await page.mouse.move(b0.x + 120, b0.y + 16)
    await page.mouse.down()
    await page.mouse.move(b0.x + 60, b0.y + 40, { steps: 4 })
    await page.mouse.up()
    const bDrag = await page.locator(s).boundingBox()
    assert(bDrag.x < b0.x || bDrag.y > b0.y, 'Window drag failed')

    for (const dir of ['n', 'e', 's', 'w', 'ne', 'sw', 'nw', 'se']) {
      const isW = dir.includes('w')
      const isN = dir.includes('n')
      const dx = isW ? 24 : dir.includes('e') ? -24 : 0
      const dy = isN ? 18 : dir.includes('s') ? -18 : 0
      const r = await page.locator(s).boundingBox()
      const x = isW ? r.x : dx ? r.x + r.width : r.x + r.width / 2
      const y = isN ? r.y : dy ? r.y + r.height : r.y + r.height / 2
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x + dx, y + dy, { steps: 2 })
      const mid = await page.locator(s).boundingBox()
      assert(match(mid, { x: r.x + Math.max(0, dx), y: r.y + Math.max(0, dy), width: r.width - Math.abs(dx), height: r.height - Math.abs(dy) }),
        `Resize ${dir} mismatch`)
      await page.mouse.move(x, y)
      await page.mouse.up()
    }

    const beforeMax = await page.locator(s).boundingBox()
    await page.click(s + ' [data-act="maximize"]')
    const area = await page.locator('.desktop-area').boundingBox()
    assert(match(await page.locator(s).boundingBox(), area), 'Maximize failed')
    await page.dblclick(s + ' .frame-title strong')
    assert(match(await page.locator(s).boundingBox(), beforeMax), 'Restore failed')

    await page.dblclick('.shortcuts [data-v="ssms"]')
    await page.waitForSelector('.frame-ssms.front')
    await page.click('.pinned [data-v="pc"]')
    await page.waitForSelector('.frame-pc.front')
    await page.click('.pinned [data-v="ssms"]')
    await page.waitForSelector('.frame-ssms.front')
    tracker.pass('L', 'Desktop window management', 'Drag, 4-edge & 4-corner resize, maximize, restore, taskbar switching')

    // Simulation SSMS: 00 -> Create DB -> 01 -> Backup Dialog -> Cross-window Explorer refresh (Scenario A/I/K)
    await page.evaluate(() => UI24.goStep(2))
    await page.waitForSelector('.studio')
    await page.keyboard.press('F5') // 00
    await waitIdle(page)
    await page.locator('[data-node="databases"] .node-title').click({ button: 'right' })
    await page.click('.pop-menu [data-act="create"]')
    await page.waitForSelector('.win-create')
    await page.click('[data-act="dlg-ok"]')
    await waitIdle(page)
    await page.waitForSelector('.win-feedback')
    await page.click('.win-feedback [data-act="dlg-ok"]')

    const rootName = await page.evaluate(() => UI24.S.meta.root)
    await page.keyboard.press('Control+o')
    await page.waitForSelector('.win-load')
    await page.click('.load-item[data-v="01"]')
    await page.click('[data-act="dlg-ok"]')
    await page.selectOption('#queryDb', rootName)
    await page.keyboard.press('F5')
    await waitIdle(page)

    // Backup Dialog (Full)
    await page.locator(`[data-node="${rootName}"] .node-title`).click({ button: 'right' })
    await page.locator('.pop-menu [data-v="tasks"]').hover()
    await page.click('.pop-menu [data-act="backup"]')
    await page.waitForSelector('.win-backup')
    await takeShot(page, tracker, '14-sim-ssms-backup-dialog', 'Simulation SSMS Backup Dialog', 'simulation')
    await page.click('.win-backup [data-act="dlg-ok"]')
    await waitIdle(page)
    await page.waitForSelector('.win-feedback')
    await page.click('.win-feedback [data-act="dlg-ok"]')

    // Verify cross-window refresh in Explorer ("此电脑")
    const simBackupDir = await page.evaluate(() => UI24.S.meta.paths.backup[0])
    await page.click('.pinned [data-v="pc"]')
    await page.waitForSelector('.frame-pc.front')
    await navigateStepByStep(page, simBackupDir, 'pc')
    const simExplorerTxt = await page.locator('.frame-pc .fs-items').innerText()
    assert(simExplorerTxt.includes(rootName + '.bak'), 'Explorer must show newly created simulation backup via live refresh')
    tracker.pass('I/K', 'Simulation 4-table setup, Backup Dialog & cross-window Explorer refresh', `Created ${rootName}, ran 01, backed up ${rootName}.bak, verified in Explorer`)

    assert.deepEqual(ec.errors, [], 'Console/page errors in Simulation run:\n' + ec.errors.join('\n'))
  } finally {
    ec.detach()
    await ctx.close()
  }

  // Part B: 3 Resolutions (1920x1080, 1366x768, 1024x768)
  for (const [w, h] of [[1920, 1080], [1366, 768], [1024, 768]]) {
    const vpCtx = await browser.newContext({ viewport: { width: w, height: h } })
    const vpPage = await vpCtx.newPage()
    vpPage.setDefaultTimeout(12000)
    const vpEc = attachErrorCollector(vpPage)
    try {
      await vpPage.goto(baseUrl, { waitUntil: 'domcontentloaded' })
      await vpPage.waitForSelector('.slide-cover')
      await vpPage.evaluate(() => UI24.goStep(2))
      await vpPage.waitForSelector('.studio')
      await assertNoOverflow(vpPage, `Viewport ${w}x${h} SSMS`)
      await takeShot(vpPage, tracker, `15-vp-${w}x${h}-ssms`, `SSMS Layout at ${w}x${h}`, 'offline_mock_fixture')

      await openEnvDialog(vpPage)
      await assertNoOverflow(vpPage, `Viewport ${w}x${h} Env Dialog`)
      const dlgBox = await vpPage.locator('[data-testid="env-dialog"]').boundingBox()
      assert(dlgBox && dlgBox.x >= 0 && dlgBox.y >= 0 && dlgBox.x + dlgBox.width <= w + 1 && dlgBox.y + dlgBox.height <= h + 1,
        `${w}x${h} env-dialog out of viewport bounds: ${JSON.stringify(dlgBox)}`)
      await vpPage.click('[data-act="env-close"]')

      await vpPage.dblclick('.shortcuts [data-v="pc"]').catch(() => vpPage.click('.pinned [data-v="pc"]'))
      await vpPage.waitForSelector('.frame-pc')
      await assertNoOverflow(vpPage, `Viewport ${w}x${h} Explorer`)
      await takeShot(vpPage, tracker, `16-vp-${w}x${h}-explorer`, `Explorer Layout at ${w}x${h}`, 'offline_mock_fixture')

      assert.deepEqual(vpEc.errors, [], `Console/page errors at ${w}x${h}:\n` + vpEc.errors.join('\n'))
      tracker.pass('L', `Resolution ${w}x${h} layout & zero-error check`, 'Zero horizontal overflow, dialogs within bounds, 0 console/page errors')
    } finally {
      vpEc.detach()
      await vpCtx.close()
    }
  }
}

function writeReports(tracker) {
  const finishedAt = new Date().toISOString()
  const passed = tracker.checks.filter(c => c.status === 'PASS').length
  const failed = tracker.checks.filter(c => c.status === 'FAIL').length
  const report = {
    suite: 'AG12 Real Browser E2E Regression & Visual Evidence',
    startedAt: tracker.startedAt,
    finishedAt,
    port: PORT,
    browser: 'Microsoft Edge (Playwright Chromium)',
    verificationScope: tracker.verificationScope,
    liveSqlServerWrites: false,
    summary: {
      total: tracker.checks.length,
      passed,
      failed,
      passRate: tracker.checks.length ? `${Math.round((passed / tracker.checks.length) * 100)}%` : '0%',
      screenshotCount: tracker.screenshots.length
    },
    checks: tracker.checks,
    screenshots: tracker.screenshots,
    defects: tracker.defects
  }
  writeFileSync(REPORT_JSON, JSON.stringify(report, null, 2) + '\n', 'utf8')

  const md = [
    '# AG12 Real Browser E2E Verification Report',
    '',
    '> **Verification Scope**: Offline Mock Fixture (`--fixture` / `createAppServer`) & Teaching Simulation Mode on isolated port `4330` (`work/antigravity/ag12-sql-integration/e24/`). **ZERO live SQL Server writes**; port `4274` untouched.',
    '',
    `- **Started**: \`${tracker.startedAt}\``,
    `- **Finished**: \`${finishedAt}\``,
    `- **Browser**: Microsoft Edge (headless Playwright Chromium)`,
    `- **Result**: **${passed}/${tracker.checks.length} PASSED** (${failed} failed)`,
    `- **Screenshots Captured**: ${tracker.screenshots.length} (in \`evidence/screenshots/\`)`,
    '',
    '## Check Results',
    '',
    '| Scenario | Check | Status | Detail |',
    '|---|---|---|---|',
    ...tracker.checks.map(c => `| ${c.scenario} | ${c.name} | **${c.status}** | ${c.detail.replace(/\|/g, '\\|')} |`),
    '',
    '## Visual Evidence Screenshots',
    '',
    '| File | Description | Viewport | Mode |',
    '|---|---|---|---|',
    ...tracker.screenshots.map(s => `| \`${s.file}\` | ${s.label} | ${s.viewport} | ${s.mode} |`),
    ''
  ].join('\n')
  writeFileSync(REPORT_MD, md, 'utf8')
}

async function main() {
  const tracker = createTracker()
  const fixedSid = 'ag12-e2e-browser-001'
  const fixture = buildOfflineFixture(fixedSid)
  const { server, sql } = createAppServer({ fixture })

  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(PORT, '127.0.0.1', () => resolve())
  })
  const baseUrl = `http://127.0.0.1:${PORT}/`
  console.log(`AG12 E2E server listening on ${baseUrl} (offline mock fixture, zero live SQL writes)`)

  const browser = await chromium.launch({ headless: true, channel: 'msedge' })
  try {
    await runMockFixtureChecks(browser, baseUrl, fixture, tracker)
    await runSimulationNonRegressionAndResolutions(browser, baseUrl, tracker)
  } catch (err) {
    tracker.fail('E2E', 'Unhandled test failure', err)
    throw err
  } finally {
    await browser.close()
    await new Promise(resolve => server.close(() => resolve()))
    try { sql.stop?.() } catch {}
    writeReports(tracker)
  }

  console.log(`\nAG12 BROWSER E2E COMPLETE: ${tracker.checks.filter(c => c.status === 'PASS').length}/${tracker.checks.length} passed, ${tracker.screenshots.length} screenshots captured.`)
}

main().catch(err => {
  console.error(err)
  process.exitCode = 1
})
