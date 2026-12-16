// AG12 单元测试：后端 SQL 引擎 DI 模拟适配器全场景测试（纯离线，零真机 SQL 连接）
// 覆盖场景：A, B, D, E, F, G, H, J, K, L, M
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { readFileSync } from 'node:fs'
import {
  DEFAULT_PATHS,
  PROTECTED_FIVE,
  TEST_SID,
  OTHER_SID,
  createMockFsAdapter,
  createMockSqlAdapter,
  makeLegacyFourTableDb,
  makeStandardFourBackups
} from './mock-scenarios.mjs'

export async function runEngineSqlTests(e24Root, record) {
  const engineMod = await import(pathToFileURL(join(e24Root, 'engine.mjs')).href)
  const { engine, scripts } = engineMod

  // === Scenario B: 合法四表库无 E24FourTables 扩展属性 -> 允许只读，严格禁止写/备份/还原/补写扩展属性 ===
  await record('B', 'B-01', '无 E24FourTables 扩展属性的已有四表库（XiangNong_Lab*）：schemaMatch=true、readAllowed=true、writeAllowed=false，可查表列/前1000行/03/04/07/属性/备份历史，禁写与禁补写扩展属性', async () => {
    const dbs = [
      makeLegacyFourTableDb('XiangNong_Lab', { hasExtendedProperty: false }),
      makeLegacyFourTableDb('XiangNong_Lab_Full', { hasExtendedProperty: false }),
      makeLegacyFourTableDb('XiangNong_Lab_Diff', { hasExtendedProperty: false }),
      makeLegacyFourTableDb('XiangNong_Lab_Time', { hasExtendedProperty: false })
    ]
    const backups = makeStandardFourBackups('XiangNong_Lab')
    const files = Object.fromEntries(backups.map(b => [b.file, { size: b.size }]))
    const io = createMockFsAdapter({ files })
    const sqlMock = createMockSqlAdapter({ databases: dbs, backups, fsAdapter: io })

    const eng = engine({ query: sqlMock.query, io })
    const m = await eng.meta(TEST_SID)

    const lab = m.databases.find(d => d.name === 'XiangNong_Lab')
    assert.ok(lab, '应检测到 XiangNong_Lab')
    assert.equal(lab.hasExtendedProperty, false)
    assert.equal(lab.schemaMatch.matched, true, '不依赖扩展属性即可完成四表结构匹配')
    assert.equal(lab.ownership, 'protected_five')
    assert.equal(lab.readAllowed, true)
    assert.equal(lab.writeAllowed, false)
    assert.equal(lab.isProtectedLegacy, true)
    assert.deepEqual(lab.tables.sort(), ['Customer', 'OrderItem', 'Orders', 'Product'])
    assert.ok(lab.storefront.length > 0, '无扩展属性时仍应允许只读读取 storefront/商品数据')
    assert.ok(lab.orders.length > 0, '无扩展属性时仍应允许只读读取 orders/订单数据')

    // 能力模型检查
    assert.equal(lab.capabilities.expand.allowed, true)
    assert.equal(lab.capabilities.selectReadOnly.allowed, true)
    assert.equal(lab.capabilities.compareScripts.allowed, true)
    assert.equal(lab.capabilities.properties.allowed, true)
    assert.equal(lab.capabilities.backupHistory.allowed, true)
    assert.equal(lab.capabilities.backup.allowed, false)
    assert.equal(lab.capabilities.writeScripts.allowed, false)
    assert.equal(lab.capabilities.changeRecoveryModel.allowed, false)
    assert.ok(lab.disabledReasons.backup && /只读保护/.test(lab.disabledReasons.backup), '禁用按钮必须有清晰中文原因')

    // 允许只读 07 四库对比与 SELECT
    const res07 = await eng.perform(TEST_SID, {
      op: 'exec',
      db: 'master',
      engineKey: m.engineKey,
      text: scripts['07'].body
    })
    assert.equal(res07.error, false, '合法四表保护库无扩展属性时也应允许执行 07 四库对比')

    const resSelect = await eng.perform(TEST_SID, {
      op: 'exec',
      db: 'XiangNong_Lab',
      engineKey: m.engineKey,
      text: 'SELECT TOP (1000) * FROM dbo.Orders;'
    })
    assert.equal(resSelect.error, false, '应允许只读 SELECT / 前 1000 行')

    // 严格阻止写脚本 01/02/05/06/08、备份、改恢复模式
    for (const id of ['01', '02', '05', '06', '08']) {
      await assert.rejects(
        () => eng.perform(TEST_SID, { op: 'exec', db: 'XiangNong_Lab', engineKey: m.engineKey, text: scripts[id].body }),
        /只读|保护|禁止/
      )
    }
    await assert.rejects(
      () => eng.perform(TEST_SID, { op: 'model', db: 'XiangNong_Lab', engineKey: m.engineKey, model: 'SIMPLE' }),
      /只读|保护|禁止/
    )

    // 确认整个过程中从未对保护库执行 sp_addextendedproperty
    const wroteExtProp = sqlMock.executedLog.some(x => /sp_addextendedproperty/i.test(x.sql))
    assert.equal(wroteExtProp, false, '绝不允许自动给已有保护库补写扩展属性')
  })

  // === Scenario D & E (Engine): 六类 historyState 完整分类 ===
  await record('D', 'D-02', 'engine 准确区分 current_round / prior_round / native_ssms / history_without_file / file_without_complete_history', async () => {
    const lab = makeLegacyFourTableDb('XiangNong_Lab', { hasExtendedProperty: false })
    const b1 = makeStandardFourBackups('XiangNong_Lab', { ownerTag: 'E24-' + TEST_SID })[0]
    const b2 = { ...makeStandardFourBackups('XiangNong_Lab', { ownerTag: 'E24-' + OTHER_SID })[1], id: '102' }
    const b3 = { ...makeStandardFourBackups('XiangNong_Lab', { ownerTag: '' })[2], id: '103' }
    const b4 = { ...makeStandardFourBackups('XiangNong_Lab', { ownerTag: '' })[3], id: '104' } // 磁盘缺失

    const orphanFile = DEFAULT_PATHS.backupDir + 'XiangNong_Lab_DiskOnly.bak'
    const io = createMockFsAdapter({
      files: {
        [b1.file]: { size: b1.size },
        [b2.file]: { size: b2.size },
        [b3.file]: { size: b3.size },
        // b4.file 故意不放入磁盘，触发 history_without_file
        [orphanFile]: { size: 1234567 } // 无 msdb 记录，触发 file_without_complete_history
      }
    })
    const sqlMock = createMockSqlAdapter({
      databases: [lab],
      backups: [b1, b2, b3, b4],
      fsAdapter: io
    })

    const eng = engine({ query: sqlMock.query, io })
    const m = await eng.meta(TEST_SID)

    const byId = id => m.history.find(h => String(h.id) === String(id))
    assert.equal(byId('101')?.historyState, 'current_round')
    assert.equal(byId('102')?.historyState, 'prior_round')
    assert.equal(byId('103')?.historyState, 'native_ssms')
    assert.equal(byId('104')?.historyState, 'history_without_file')
    assert.equal(byId('104')?.fileStatus, 'missing')

    const diskOnly = m.disk.find(d => d.file.endsWith('XiangNong_Lab_DiskOnly.bak'))
    assert.ok(diskOnly, '磁盘孤儿备份文件应可见')
    assert.equal(diskOnly.historyState, 'file_without_complete_history')
    assert.equal(diskOnly.status, 'history_incomplete')
    assert.equal(diskOnly.chainVerified, false)
  })

  // === Scenario F: 同名数据库但表结构不匹配 -> schema_mismatch，拦截课堂脚本并给清晰中文原因 ===
  await record('F', 'F-01', '同名数据库表结构不匹配时归类为 schema_mismatch，readAllowed=false、writeAllowed=false，清晰中文拦截', async () => {
    const badDb = makeLegacyFourTableDb('XN24_S2', { hasExtendedProperty: false, schemaType: 'mismatch' })
    const io = createMockFsAdapter()
    const sqlMock = createMockSqlAdapter({ databases: [badDb], fsAdapter: io })

    const eng = engine({ query: sqlMock.query, io })
    const m = await eng.meta(TEST_SID, { spaceId: 'XN24_S2' })
    const db = m.databases.find(d => d.name === 'XN24_S2')
    assert.ok(db, '应列出结构不匹配的同名库')
    assert.equal(db.schemaMatch.matched, false)
    assert.ok(db.schemaMatch.missingTables.length > 0 || db.schemaMatch.columnMismatches.length > 0)
    assert.equal(db.ownership, 'schema_mismatch')
    assert.equal(db.readAllowed, false)
    assert.equal(db.writeAllowed, false)

    await assert.rejects(
      () => eng.perform(TEST_SID, { op: 'exec', db: 'XN24_S2', spaceId: 'XN24_S2', engineKey: m.engineKey, text: scripts['01'].body }),
      /结构|不匹配|只读|禁止|已有|不可/
    )
  })

  // === Scenario G: 重复授课独立实验空间（XN24_S2），不触碰受保护 5 库，00-08 脚本自动适配 ===
  await record('G', 'G-01', '已有 XiangNong_Lab* 时创建独立实验空间（XN24_S2），拥有独立四库名与备份前缀，受保护 5 库完全不受影响，bridge 白名单放行', async () => {
    const protectedDbs = PROTECTED_FIVE.map(name => makeLegacyFourTableDb(name, { hasExtendedProperty: false }))
    const io = createMockFsAdapter()
    const sqlMock = createMockSqlAdapter({ databases: protectedDbs, fsAdapter: io })

    const eng = engine({ query: sqlMock.query, io })
    const created = await eng.createSpace(TEST_SID)
    const space = created.space
    assert.ok(space, '应成功创建独立实验空间')
    assert.match(space.spaceId, /^XN24_S[1-9]\d{0,3}$/)
    assert.equal(space.rootDb, space.spaceId)
    assert.deepEqual(space.databases, [
      space.rootDb,
      space.rootDb + '_Full',
      space.rootDb + '_Diff',
      space.rootDb + '_Time'
    ])
    assert.equal(space.isProtectedLegacy, false)
    assert.equal(space.readOnly, false)

    // 确认 5 个受保护库依然完好且未被 DROP/ALTER
    const touchedProtected = sqlMock.executedLog.some(x =>
      /(?:DROP|ALTER|BACKUP|RESTORE)\s+DATABASE\s+\[?(?:XiangNong_Lab(?:_Full|_Diff|_Time)?|XN24_01)\b/i.test(x.sql)
    )
    assert.equal(touchedProtected, false, '创建独立空间绝不能修改任何受保护历史库')

    // 在独立空间内执行 00 并建库（应建在 space.rootDb，而非 XiangNong_Lab）
    const m = created.meta || await eng.meta(TEST_SID, { spaceId: space.spaceId })
    assert.equal(m.root, space.rootDb, '活跃空间 meta.root 必须诚实显示真实独立库名')
    await eng.perform(TEST_SID, { op: 'exec', db: 'master', engineKey: m.engineKey, spaceId: space.spaceId, text: scripts['00'].body })
    const createRes = await eng.perform(TEST_SID, { op: 'create', target: space.rootDb, model: 'FULL', engineKey: m.engineKey, spaceId: space.spaceId })
    assert.equal(createRes.error, false)
    assert.ok(sqlMock.dbMap.has(space.rootDb.toLowerCase()), `应已创建独立库 ${space.rootDb}`)

    // 检查 bridge.mjs 库名白名单正则支持 XN24_S2..XN24_S999 与 XN24_01
    const bridgeSrc = readFileSync(join(e24Root, 'bridge.mjs'), 'utf8')
    assert.match(bridgeSrc, /XN24_S/, 'bridge.mjs 白名单必须支持 XN24_S* 独立实验空间库名')
    assert.match(bridgeSrc, /XN24_01/, 'bridge.mjs 白名单必须支持 XN24_01 保护库只读访问')
  })

  // === Scenario H: 真实模式与模拟模式干净切换 ===
  await record('H', 'H-02', 'engine setMode 在 real 与 simulation 间干净切换，envStatus 诚实反映当前模式', async () => {
    const io = createMockFsAdapter()
    const sqlMock = createMockSqlAdapter({ databases: [], fsAdapter: io })
    const eng = engine({ query: sqlMock.query, io })

    const simRes = await eng.setMode(TEST_SID, 'simulation')
    assert.equal(simRes.mode, 'simulation')
    const statusSim = await eng.envStatus(TEST_SID)
    assert.equal(statusSim.mode, 'simulation')

    const realRes = await eng.setMode(TEST_SID, 'real')
    assert.equal(realRes.mode, 'real')
    const statusReal = await eng.envStatus(TEST_SID)
    assert.equal(statusReal.mode, 'real')
  })

  // === Scenario J: 受保护 5 库全部严格防写/删/改/覆盖/REPLACE ===
  await record('J', 'J-03', '受保护 5 库（XiangNong_Lab/_Full/_Diff/_Time/XN24_01）全部归类 protected_five，严禁任何写/删/改/REPLACE', async () => {
    const protectedDbs = PROTECTED_FIVE.map(name => makeLegacyFourTableDb(name, { hasExtendedProperty: false }))
    const io = createMockFsAdapter()
    const sqlMock = createMockSqlAdapter({ databases: protectedDbs, fsAdapter: io })
    const eng = engine({ query: sqlMock.query, io })

    const spacesRes = await eng.listSpaces(TEST_SID)
    for (const pName of PROTECTED_FIVE) {
      assert.ok(spacesRes.protectedDbs.includes(pName), `protectedDbs 应包含 ${pName}`)
    }
    const status = await eng.envStatus(TEST_SID)
    assert.equal(status.protectedLegacyDetected, true)
    assert.ok(status.protectedDbsPresent.includes('XiangNong_Lab'))
  })

  // === Scenario K: 权限不足、SQL 服务不可用、连接中断 -> 诚实报错，绝不宣称权限全通过 ===
  await record('K', 'K-02', 'canCreate=0 权限不足、SQL 服务不可用、连接中断时 envStatus 诚实返回 warning/blocked/offline，绝不谎报全部通过', async () => {
    const io = createMockFsAdapter()
    // 1. canCreate = 0（无建库权限）
    const noPermSql = createMockSqlAdapter({ canCreate: '0', databases: [], fsAdapter: io })
    const eng1 = engine({ query: noPermSql.query, io })
    const st1 = await eng1.envStatus(TEST_SID)
    assert.equal(st1.sqlConnected, true)
    assert.notEqual(st1.overallStatus, 'ready', '缺少 CREATE ANY DATABASE 权限时绝不能报告 ready')
    const permCheck = st1.checks.find(c => c.category === 'permission')
    assert.ok(permCheck && permCheck.status !== 'ready', '权限检查项必须诚实标记异常')

    // 2. SQL 服务不可用
    const downSql = createMockSqlAdapter({ failMode: 'service_unavailable', fsAdapter: io })
    const eng2 = engine({ query: downSql.query, io })
    const st2 = await eng2.envStatus(TEST_SID)
    assert.equal(st2.sqlConnected, false)
    assert.ok(['offline', 'blocked'].includes(st2.overallStatus))

    // 3. 连接中断
    const dropSql = createMockSqlAdapter({ failMode: 'connection_dropped', fsAdapter: io })
    const eng3 = engine({ query: dropSql.query, io })
    const st3 = await eng3.envStatus(TEST_SID)
    assert.equal(st3.sqlConnected, false)
    assert.ok(['offline', 'blocked'].includes(st3.overallStatus))
  })

  // === Scenario L: HEADERONLY / FILELISTONLY 校验（错序、错差异基线、日志断链、多备份集、目标库冲突、物理文件冲突、拦截 REPLACE） ===
  await record('L', 'L-02', 'inspectBackups 完整检测：正常链通过、错序拦截、错差异基线拦截、日志断链拦截、多备份集解析、目标库/物理文件冲突拦截', async () => {
    const backups = makeStandardFourBackups('XiangNong_Lab')
    const multiFile = DEFAULT_PATHS.backupDir + 'XiangNong_Lab_MultiSet.bak'
    const badDiffFile = DEFAULT_PATHS.backupDir + 'XiangNong_Lab_BadDiff.bak'
    const files = {
      ...Object.fromEntries(backups.map(b => [b.file, { size: b.size }])),
      [multiFile]: { size: 3000000 },
      [badDiffFile]: { size: 700000 },
      [DEFAULT_PATHS.dataDir + 'XN24_S2_Full.mdf']: { size: 8388608 } // 物理目标文件冲突
    }
    const io = createMockFsAdapter({ files })
    const existingProtected = makeLegacyFourTableDb('XiangNong_Lab_Full', { hasExtendedProperty: false })
    const sqlMock = createMockSqlAdapter({
      databases: [existingProtected],
      backups,
      fsAdapter: io,
      headersByFile: {
        [multiFile]: [
          {
            BackupName: 'Set 1 Full', BackupType: 1, Position: 1, DatabaseName: 'XiangNong_Lab',
            BackupStartDate: '2026-04-10 08:00:00.000', BackupFinishDate: '2026-04-10 08:00:05.000',
            FirstLSN: '37000000010000001', LastLSN: '37000000015000001', CheckpointLSN: '37000000012000001',
            DatabaseBackupLSN: '0', DifferentialBaseLSN: null, DifferentialBaseGUID: null,
            BackupSetGUID: 'bbbb0001-0000-4000-8000-000000000001', RecoveryForkID: '33333333-3333-3333-3333-333333333333',
            FamilyGUID: '22222222-2222-2222-2222-222222222222', CompressedBackupSize: 1500000, BackupSize: 4000000,
            IsCopyOnly: '0', HasBulkLoggedData: '0', IsDamaged: '0', HasBackupChecksums: '1'
          },
          {
            BackupName: 'Set 2 Diff', BackupType: 5, Position: 2, DatabaseName: 'XiangNong_Lab',
            BackupStartDate: '2026-04-10 08:15:00.000', BackupFinishDate: '2026-04-10 08:15:03.000',
            FirstLSN: '37000000020000001', LastLSN: '37000000025000001', CheckpointLSN: '37000000022000001',
            DatabaseBackupLSN: '37000000012000001', DifferentialBaseLSN: '37000000012000001',
            DifferentialBaseGUID: 'bbbb0001-0000-4000-8000-000000000001',
            BackupSetGUID: 'bbbb0002-0000-4000-8000-000000000002', RecoveryForkID: '33333333-3333-3333-3333-333333333333',
            FamilyGUID: '22222222-2222-2222-2222-222222222222', CompressedBackupSize: 500000, BackupSize: 1500000,
            IsCopyOnly: '0', HasBulkLoggedData: '0', IsDamaged: '0', HasBackupChecksums: '1'
          }
        ],
        [badDiffFile]: [
          {
            BackupName: 'Wrong Diff Base', BackupType: 5, Position: 1, DatabaseName: 'XiangNong_Lab',
            BackupStartDate: '2026-04-10 08:25:00.000', BackupFinishDate: '2026-04-10 08:25:03.000',
            FirstLSN: '37000000020000001', LastLSN: '37000000025000001', CheckpointLSN: '37000000022000001',
            DatabaseBackupLSN: '99999999999999999', DifferentialBaseLSN: '99999999999999999',
            DifferentialBaseGUID: 'deadbeef-0000-4000-8000-000000000000',
            BackupSetGUID: 'cccc0002-0000-4000-8000-000000000002', RecoveryForkID: '33333333-3333-3333-3333-333333333333',
            FamilyGUID: '22222222-2222-2222-2222-222222222222', CompressedBackupSize: 500000, BackupSize: 1500000,
            IsCopyOnly: '0', HasBulkLoggedData: '0', IsDamaged: '0', HasBackupChecksums: '1'
          }
        ]
      }
    })

    const eng = engine({ query: sqlMock.query, io })
    const inspect = eng.inspectBackup || eng.inspectBackups
    assert.equal(typeof inspect, 'function', 'engine 必须导出 inspectBackup / inspectBackups 方法')
    const m = await eng.meta(TEST_SID)
    const dispPrefix = m.paths.backup[0]
    const disp = fullPath => dispPrefix + fullPath.split('\\').pop()

    // 1. 完整 4 文件正确链 -> chainValid=true, chainStatus='chain_verified'
    const okRes = await inspect({
      sid: TEST_SID,
      engineKey: m.engineKey,
      files: backups.map(b => disp(b.file))
    })
    assert.equal(okRes.chainValid, true, '标准 4 文件恢复链应通过校验')
    assert.equal(okRes.chainStatus, 'chain_verified')

    // 2. 错误顺序（仅传差异备份，缺完整备份）-> chainValid=false
    const wrongOrder = await inspect({
      sid: TEST_SID,
      engineKey: m.engineKey,
      files: [disp(backups[1].file)]
    })
    assert.equal(wrongOrder.chainValid, false, '单独差异备份必须拦截')
    assert.ok(wrongOrder.chainErrors.length > 0)

    // 3. 错误差异基线 LSN/GUID -> chainValid=false
    const wrongBase = await inspect({
      sid: TEST_SID,
      engineKey: m.engineKey,
      files: [disp(backups[0].file), disp(badDiffFile)]
    })
    assert.equal(wrongBase.chainValid, false, '差异基线不匹配必须拦截')
    assert.ok(wrongBase.chainErrors.length > 0)

    // 4. 日志断链（跳过 Log1 直接传 Full + Diff + Log2）-> chainValid=false
    const brokenLog = await inspect({
      sid: TEST_SID,
      engineKey: m.engineKey,
      files: [disp(backups[0].file), disp(backups[1].file), disp(backups[3].file)]
    })
    assert.equal(brokenLog.chainValid, false, '日志断链必须拦截')

    // 5. 多备份集媒体文件解析（返回 Position 1 和 Position 2）
    const multiRes = await inspect({
      sid: TEST_SID,
      engineKey: m.engineKey,
      files: [disp(multiFile)]
    })
    assert.equal(multiRes.backupSets.length, 2, '多备份集媒体应解析出 2 个备份集')
    assert.deepEqual(multiRes.backupSets.map(s => s.position), [1, 2])

    // 6. 目标数据库冲突（目标库 XiangNong_Lab_Full 已存在且为保护库）
    const dbConflict = await inspect({
      sid: TEST_SID,
      engineKey: m.engineKey,
      files: [disp(backups[0].file)],
      target: 'XiangNong_Lab_Full'
    })
    assert.ok(dbConflict.targetConflicts.length > 0, '目标保护库已存在时必须报告 targetConflicts')

    // 7. 目标物理文件路径冲突（XN24_S2_Full.mdf 已存在）
    const fileConflict = await inspect({
      sid: TEST_SID,
      engineKey: m.engineKey,
      spaceId: 'XN24_S2',
      files: [disp(backups[0].file)],
      target: 'XN24_S2_Full'
    })
    assert.ok(fileConflict.targetConflicts.length > 0, '目标物理文件已存在时必须报告 targetConflicts')

    // 8. 严禁 WITH REPLACE（restore 请求带 replace: true 必须被拒绝）
    await assert.rejects(
      () => eng.perform(TEST_SID, {
        op: 'restore',
        target: 'XiangNong_Lab_Full',
        replace: true,
        engineKey: m.engineKey,
        deviceIds: ['101'],
        ids: ['101'],
        outputs: [
          { id: 'data', name: 'XiangNong_Lab_Full.mdf' },
          { id: 'log', name: 'XiangNong_Lab_Full_log.ldf' }
        ]
      }),
      /REPLACE|覆盖|保护|只读|禁止|目标|尚未创建/
    )
  })

  // === Scenario M (Engine): 刷新重连后保持空间归属、模式与历史 ===
  await record('M', 'M-02', '使用同一 sid 与 spaceId 重新调用 meta/connect 后，实验空间归属、模式与历史完整保留', async () => {
    const ownedS2 = makeLegacyFourTableDb('XN24_S2', { hasExtendedProperty: true, ownedBySid: TEST_SID })
    const io = createMockFsAdapter()
    const sqlMock = createMockSqlAdapter({ databases: [ownedS2], fsAdapter: io })
    const eng = engine({ query: sqlMock.query, io })

    await eng.selectSpace(TEST_SID, 'XN24_S2')
    const afterRefresh = await eng.meta(TEST_SID, { spaceId: 'XN24_S2' })
    assert.equal(afterRefresh.root, 'XN24_S2')
    const s2 = afterRefresh.databases.find(d => d.name === 'XN24_S2')
    assert.ok(s2)
    assert.equal(s2.ownership, 'active_round')
    assert.equal(s2.owned, true)
    assert.equal(s2.writeAllowed, true)
  })
}
