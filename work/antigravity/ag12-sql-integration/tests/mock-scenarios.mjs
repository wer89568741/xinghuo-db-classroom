// AG12 离线模拟适配器与场景夹具（纯内存，零真实 SQL Server 连接，零真实磁盘写入）
// 严禁导入或触发 bridge.mjs 真机连接；所有结果均标注为离线模拟/单元测试。

export const OFFLINE_TEST_LABEL = '离线单元测试 / 模拟适配器（未连接真实 SQL Server）'

export const PROTECTED_FIVE = Object.freeze([
  'XiangNong_Lab',
  'XiangNong_Lab_Full',
  'XiangNong_Lab_Diff',
  'XiangNong_Lab_Time',
  'XN24_01'
])

export const DEFAULT_PATHS = Object.freeze({
  backupDir: 'M:\\MockSQL\\Backup\\',
  dataDir: 'M:\\MockSQL\\Data\\',
  logDir: 'M:\\MockSQL\\Log\\'
})

export const DEFAULT_DISPLAY = Object.freeze({
  'backup-0': 'D:\\SQLServer2019\\Backup\\',
  data: 'D:\\SQLServer2019\\Data\\',
  log: 'D:\\SQLServer2019\\Log\\'
})

export const TEST_SID = '11111111-2222-4333-8444-555555555555'
export const OTHER_SID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'

/**
 * 将对象数组转换为 sql-exec.ps1 兼容的 { columns, rows } 结果集格式
 */
export function makeResultSet(columns, rowObjects = []) {
  return {
    columns,
    rows: rowObjects.map(obj => columns.map(col => (obj[col] === undefined ? null : obj[col])))
  }
}

/**
 * 标准四表列定义（用于模拟 sys.objects + sys.columns 查询结果）
 */
export function standardFourTableColumns() {
  return [
    { obj: 'Product', col: 'ProductID', dataType: 'varchar', nullable: '0', objType: 'U ' },
    { obj: 'Product', col: 'ProductName', dataType: 'nvarchar', nullable: '0', objType: 'U ' },
    { obj: 'Product', col: 'Price', dataType: 'decimal', nullable: '0', objType: 'U ' },
    { obj: 'Product', col: 'Stock', dataType: 'int', nullable: '0', objType: 'U ' },
    { obj: 'Customer', col: 'CustomerID', dataType: 'varchar', nullable: '0', objType: 'U ' },
    { obj: 'Customer', col: 'Name', dataType: 'nvarchar', nullable: '0', objType: 'U ' },
    { obj: 'Customer', col: 'Phone', dataType: 'varchar', nullable: '1', objType: 'U ' },
    { obj: 'Customer', col: 'City', dataType: 'nvarchar', nullable: '1', objType: 'U ' },
    { obj: 'Orders', col: 'OrderID', dataType: 'varchar', nullable: '0', objType: 'U ' },
    { obj: 'Orders', col: 'CustomerID', dataType: 'varchar', nullable: '0', objType: 'U ' },
    { obj: 'Orders', col: 'OrderTime', dataType: 'datetime', nullable: '0', objType: 'U ' },
    { obj: 'Orders', col: 'Status', dataType: 'nvarchar', nullable: '0', objType: 'U ' },
    { obj: 'OrderItem', col: 'OrderID', dataType: 'varchar', nullable: '0', objType: 'U ' },
    { obj: 'OrderItem', col: 'ProductID', dataType: 'varchar', nullable: '0', objType: 'U ' },
    { obj: 'OrderItem', col: 'Quantity', dataType: 'int', nullable: '0', objType: 'U ' },
    { obj: 'OrderItem', col: 'UnitPrice', dataType: 'decimal', nullable: '0', objType: 'U ' }
  ]
}

export function standardPrimaryKeys() {
  return [
    { tableName: 'Product', colName: 'ProductID' },
    { tableName: 'Customer', colName: 'CustomerID' },
    { tableName: 'Orders', colName: 'OrderID' },
    { tableName: 'OrderItem', colName: 'OrderID' },
    { tableName: 'OrderItem', colName: 'ProductID' }
  ]
}

export function standardForeignKeys() {
  return [
    { tableName: 'Orders', colName: 'CustomerID', refTable: 'Customer', refCol: 'CustomerID' },
    { tableName: 'OrderItem', colName: 'OrderID', refTable: 'Orders', refCol: 'OrderID' },
    { tableName: 'OrderItem', colName: 'ProductID', refTable: 'Product', refCol: 'ProductID' }
  ]
}

export function mismatchedColumns() {
  return [
    { obj: 'Product', col: 'ProductID', dataType: 'varchar', nullable: '0', objType: 'U ' },
    { obj: 'Product', col: 'WrongCol', dataType: 'nvarchar', nullable: '1', objType: 'U ' },
    { obj: 'LegacyNotes', col: 'NoteID', dataType: 'int', nullable: '0', objType: 'U ' }
  ]
}

export function sampleStorefront() {
  return [
    { id: 'P001', name: '赣南脐橙 5斤装', stock: 45, price: 39.0 },
    { id: 'P002', name: '五常稻花香大米 10斤', stock: 60, price: 68.0 },
    { id: 'P003', name: '农家土鸡蛋 30枚', stock: 50, price: 42.0 }
  ]
}

export function sampleOrders() {
  return [
    { id: 'O24001', customer: '张三', time: '2026-04-01 09:00:00', status: '已支付' },
    { id: 'O24002', customer: '赵六', time: '2026-04-01 09:15:00', status: '已支付' },
    { id: 'O24003', customer: '钱七', time: '2026-04-01 09:30:00', status: '已支付' }
  ]
}

/**
 * 创建纯内存 Mock 文件系统适配器（支持 lstatSync, realpathSync, readdirSync, mkdirSync, existsSync）
 */
export function createMockFsAdapter({
  dirs = [DEFAULT_PATHS.backupDir, DEFAULT_PATHS.dataDir, DEFAULT_PATHS.logDir],
  files = {},
  dirErrors = {},
  fileErrors = {},
  linkTargets = {}
} = {}) {
  const norm = p => String(p).replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase()
  const dirSet = new Set(dirs.map(norm))
  const fileMap = new Map()
  for (const [k, v] of Object.entries(files)) {
    fileMap.set(norm(k), {
      size: 2048000,
      mtime: new Date('2026-04-10T08:30:00.000Z'),
      mtimeMs: new Date('2026-04-10T08:30:00.000Z').getTime(),
      nlink: 1,
      isSymLink: false,
      isDir: false,
      ...v,
      rawPath: k
    })
  }
  const dirErrMap = new Map(Object.entries(dirErrors).map(([k, v]) => [norm(k), v]))
  const fileErrMap = new Map(Object.entries(fileErrors).map(([k, v]) => [norm(k), v]))
  const linkMap = new Map(Object.entries(linkTargets).map(([k, v]) => [norm(k), v]))

  const mkErr = code => Object.assign(new Error(`Mock FS error: ${code}`), { code })

  return {
    _dirs: dirSet,
    _files: fileMap,
    addDir(p) {
      dirSet.add(norm(p))
    },
    addFile(p, meta = {}) {
      fileMap.set(norm(p), {
        size: 1024000,
        mtime: new Date('2026-04-10T09:00:00.000Z'),
        mtimeMs: new Date('2026-04-10T09:00:00.000Z').getTime(),
        nlink: 1,
        isSymLink: false,
        isDir: false,
        ...meta,
        rawPath: p
      })
    },
    removeFile(p) {
      fileMap.delete(norm(p))
    },
    lstatSync(p) {
      const k = norm(p)
      if (fileErrMap.has(k)) throw mkErr(fileErrMap.get(k))
      if (dirErrMap.has(k)) throw mkErr(dirErrMap.get(k))
      if (fileMap.has(k)) {
        const f = fileMap.get(k)
        return {
          size: f.size,
          mtime: f.mtime,
          mtimeMs: f.mtimeMs,
          nlink: f.nlink,
          isFile: () => !f.isDir && !f.isSymLink,
          isDirectory: () => !!f.isDir,
          isSymbolicLink: () => !!f.isSymLink
        }
      }
      if (dirSet.has(k)) {
        return {
          size: 0,
          mtime: new Date('2026-04-10T08:00:00.000Z'),
          mtimeMs: new Date('2026-04-10T08:00:00.000Z').getTime(),
          nlink: 1,
          isFile: () => false,
          isDirectory: () => true,
          isSymbolicLink: () => false
        }
      }
      throw mkErr('ENOENT')
    },
    statSync(p) {
      return this.lstatSync(p)
    },
    realpathSync(p) {
      const k = norm(p)
      if (linkMap.has(k)) return linkMap.get(k)
      if (fileErrMap.has(k)) throw mkErr(fileErrMap.get(k))
      if (dirErrMap.has(k)) throw mkErr(dirErrMap.get(k))
      if (fileMap.has(k) || dirSet.has(k)) return p
      throw mkErr('ENOENT')
    },
    readdirSync(dirPath, opts) {
      const k = norm(dirPath)
      if (dirErrMap.has(k)) throw mkErr(dirErrMap.get(k))
      if (!dirSet.has(k)) throw mkErr('ENOENT')
      const prefix = k + '\\'
      const names = new Map()
      for (const d of dirSet) {
        if (d.startsWith(prefix)) {
          const rest = d.slice(prefix.length)
          if (rest && !rest.includes('\\')) {
            names.set(rest, { name: rest, isDir: true, isFile: false, isSymLink: false })
          }
        }
      }
      for (const [fk, f] of fileMap.entries()) {
        if (fk.startsWith(prefix)) {
          const rest = fk.slice(prefix.length)
          if (rest && !rest.includes('\\')) {
            const origName = f.rawPath.split('\\').pop()
            names.set(origName, {
              name: origName,
              isDir: !!f.isDir,
              isFile: !f.isDir && !f.isSymLink,
              isSymLink: !!f.isSymLink
            })
          }
        }
      }
      const entries = [...names.values()]
      if (opts && opts.withFileTypes) {
        return entries.map(e => ({
          name: e.name,
          isDirectory: () => e.isDir,
          isFile: () => e.isFile,
          isSymbolicLink: () => e.isSymLink
        }))
      }
      return entries.map(e => e.name)
    },
    mkdirSync(p) {
      dirSet.add(norm(p))
    },
    existsSync(p) {
      const k = norm(p)
      return dirSet.has(k) || fileMap.has(k)
    }
  }
}

/**
 * 构建一个标准保护库条目（不含 E24FourTables 扩展属性，模拟原生 SSMS 创建）
 */
export function makeLegacyFourTableDb(name, {
  hasExtendedProperty = false,
  ownedBySid = null,
  model = 'FULL',
  state = 'ONLINE',
  dbGuid = '11111111-1111-1111-1111-111111111111',
  family = '22222222-2222-2222-2222-222222222222',
  schemaType = 'valid', // 'valid' | 'mismatch' | 'empty'
  orderCount = 3,
  itemCount = 4,
  stockSum = 155
} = {}) {
  const extProps = []
  if (hasExtendedProperty) {
    extProps.push({ marker: 'E24FourTables', val: 'StudentLab_v1' })
  }
  if (ownedBySid) {
    extProps.push({ marker: 'E24.Web', val: ownedBySid })
    extProps.push({ marker: 'E24.WorkspaceVersion', val: '4' })
  }
  return {
    name,
    state,
    model,
    dbGuid,
    family,
    files: [
      { logicalName: name, physical: DEFAULT_PATHS.dataDir + name + '.mdf', fileType: 0 },
      { logicalName: name + '_log', physical: DEFAULT_PATHS.logDir + name + '_log.ldf', fileType: 1 }
    ],
    extProps,
    columns: schemaType === 'valid' ? standardFourTableColumns() : schemaType === 'mismatch' ? mismatchedColumns() : [],
    primaryKeys: schemaType === 'valid' ? standardPrimaryKeys() : [],
    foreignKeys: schemaType === 'valid' ? standardForeignKeys() : [],
    storefront: schemaType === 'valid' ? sampleStorefront() : [],
    orders: schemaType === 'valid' ? sampleOrders() : [],
    stats: { orderCount, itemCount, stockSum }
  }
}

/**
 * 创建标准 4 个原生 SSMS 备份历史记录与物理头文件元数据
 */
export function makeStandardFourBackups(dbName = 'XiangNong_Lab', {
  backupDir = DEFAULT_PATHS.backupDir,
  ownerTag = '',
  dbGuid = '11111111-1111-1111-1111-111111111111',
  family = '22222222-2222-2222-2222-222222222222',
  fork = '33333333-3333-3333-3333-333333333333',
  fileNames = [
    `${dbName}_Full_Morning.bak`,
    `${dbName}_Diff_Morning.bak`,
    `${dbName}_Log1_Morning.trn`,
    `${dbName}_Log2_Morning.trn`
  ]
} = {}) {
  const fullGuid = 'aaaa0001-0000-4000-8000-000000000001'
  const diffGuid = 'aaaa0002-0000-4000-8000-000000000002'
  const log1Guid = 'aaaa0003-0000-4000-8000-000000000003'
  const log2Guid = 'aaaa0004-0000-4000-8000-000000000004'

  const entries = [
    {
      id: '101',
      database_name: dbName,
      type: 'D',
      headerType: 1,
      copy: '0',
      label: `${dbName} 完整备份`,
      ownerTag,
      file: backupDir + fileNames[0],
      position: 1,
      size: 1843200,
      logicalSize: 4194304,
      start: '2026-04-10 08:10:00.000',
      finish: '2026-04-10 08:10:05.000',
      first: '37000000010000001',
      last: '37000000015000001',
      checkpoint: '37000000012000001',
      base: '0',
      diffBase: null,
      baseGuid: null,
      guid: fullGuid,
      fork,
      family,
      bulk: '0',
      damaged: '0',
      checks: '1',
      dbGuid
    },
    {
      id: '102',
      database_name: dbName,
      type: 'I',
      headerType: 5,
      copy: '0',
      label: `${dbName} 差异备份`,
      ownerTag,
      file: backupDir + fileNames[1],
      position: 1,
      size: 614400,
      logicalSize: 1572864,
      start: '2026-04-10 08:20:00.000',
      finish: '2026-04-10 08:20:03.000',
      first: '37000000020000001',
      last: '37000000025000001',
      checkpoint: '37000000022000001',
      base: '37000000012000001',
      diffBase: '37000000012000001',
      baseGuid: fullGuid,
      guid: diffGuid,
      fork,
      family,
      bulk: '0',
      damaged: '0',
      checks: '1',
      dbGuid
    },
    {
      id: '103',
      database_name: dbName,
      type: 'L',
      headerType: 2,
      copy: '0',
      label: `${dbName} 事务日志1`,
      ownerTag,
      file: backupDir + fileNames[2],
      position: 1,
      size: 262144,
      logicalSize: 524288,
      start: '2026-04-10 08:30:00.000',
      finish: '2026-04-10 08:30:02.000',
      first: '37000000015000001',
      last: '37000000030000001',
      checkpoint: '37000000022000001',
      base: '37000000012000001',
      diffBase: null,
      baseGuid: null,
      guid: log1Guid,
      fork,
      family,
      bulk: '0',
      damaged: '0',
      checks: '1',
      dbGuid
    },
    {
      id: '104',
      database_name: dbName,
      type: 'L',
      headerType: 2,
      copy: '0',
      label: `${dbName} 事务日志2`,
      ownerTag,
      file: backupDir + fileNames[3],
      position: 1,
      size: 294912,
      logicalSize: 589824,
      start: '2026-04-10 08:40:00.000',
      finish: '2026-04-10 08:40:02.000',
      first: '37000000030000001',
      last: '37000000040000001',
      checkpoint: '37000000022000001',
      base: '37000000012000001',
      diffBase: null,
      baseGuid: null,
      guid: log2Guid,
      fork,
      family,
      bulk: '0',
      damaged: '0',
      checks: '1',
      dbGuid
    }
  ]

  return entries
}

/**
 * 创建纯内存 Mock SQL Server 查询适配器（用于注入 engine({ query, io })）
 */
export function createMockSqlAdapter({
  version = '15.0.2000.5',
  edition = 'Developer Edition (64-bit)',
  serverId = 'MOCK-SQL-2019',
  userId = '0x010500000000000515000000MOCKUSER',
  backupDir = DEFAULT_PATHS.backupDir,
  dataDir = DEFAULT_PATHS.dataDir,
  logDir = DEFAULT_PATHS.logDir,
  canCreate = '1',
  now = '2026-04-10 10:00:00.000',
  databases = [],
  backups = [],
  restores = [],
  headersByFile = {},
  fileListByFile = {},
  fsAdapter = null,
  failMode = null // null | 'service_unavailable' | 'connection_dropped' | 'permission_denied' | 'login_failed'
} = {}) {
  const dbMap = new Map(databases.map(d => [d.name.toLowerCase(), d]))
  const executedLog = []

  const normPath = p => String(p).replace(/\//g, '\\').toLowerCase()
  const headerMap = new Map()
  for (const b of backups) {
    const k = normPath(b.file)
    if (!headerMap.has(k)) headerMap.set(k, [])
    headerMap.get(k).push({
      BackupName: b.label,
      BackupType: b.headerType || (b.type === 'D' ? 1 : b.type === 'I' ? 5 : 2),
      Position: b.position || 1,
      DatabaseName: b.database_name,
      BackupStartDate: b.start,
      BackupFinishDate: b.finish,
      FirstLSN: b.first,
      LastLSN: b.last,
      CheckpointLSN: b.checkpoint,
      DatabaseBackupLSN: b.base,
      DifferentialBaseLSN: b.diffBase,
      DifferentialBaseGUID: b.baseGuid,
      BackupSetGUID: b.guid,
      RecoveryForkID: b.fork,
      FirstRecoveryForkID: b.fork,
      FamilyGUID: b.family,
      CompressedBackupSize: b.size,
      BackupSize: b.logicalSize,
      IsCopyOnly: b.copy === '1' ? '1' : '0',
      HasBulkLoggedData: b.bulk === '1' ? '1' : '0',
      IsDamaged: b.damaged === '1' ? '1' : '0',
      HasBackupChecksums: b.checks === '1' ? '1' : '0',
      DatabaseGUID: b.dbGuid
    })
  }
  for (const [k, v] of Object.entries(headersByFile)) {
    headerMap.set(normPath(k), v)
  }

  const fileListMap = new Map()
  for (const [k, v] of Object.entries(fileListByFile)) {
    fileListMap.set(normPath(k), v)
  }

  async function query(db, sqlInput) {
    const sql = Array.isArray(sqlInput) ? sqlInput.map(b => b.sql).join('\nGO\n') : String(sqlInput || '')
    executedLog.push({ db, sql })

    if (failMode === 'service_unavailable') {
      return {
        error: true,
        results: [],
        messages: [{ kind: 'error', number: 2, text: 'A network-related or instance-specific error occurred while establishing a connection to SQL Server. The server was not found or was not accessible.' }]
      }
    }
    if (failMode === 'connection_dropped') {
      throw new Error('未取得本机执行结果。请先刷新状态并核对已提交操作，勿重复提交。')
    }
    if (failMode === 'login_failed') {
      return {
        error: true,
        results: [],
        messages: [{ kind: 'error', number: 18456, text: "Login failed for user 'MOCKDOMAIN\\teacher'." }]
      }
    }
    if (failMode === 'permission_denied' && /CREATE DATABASE|BACKUP|RESTORE|ALTER DATABASE|sp_addextendedproperty/i.test(sql)) {
      return {
        error: true,
        results: [],
        messages: [{ kind: 'error', number: 229, text: 'The EXECUTE permission was denied on the object.' }]
      }
    }

    // 1. RESTORE HEADERONLY / FILELISTONLY
    if (/RESTORE\s+HEADERONLY/i.test(sql) || /RESTORE\s+FILELISTONLY/i.test(sql)) {
      const results = []
      const matches = [...sql.matchAll(/RESTORE\s+(HEADERONLY|FILELISTONLY)\s+FROM\s+DISK\s*=\s*N'([^']+)'/gi)]
      for (const m of matches) {
        const kind = m[1].toUpperCase()
        const filePath = m[2].replaceAll("''", "'")
        const k = normPath(filePath)
        if (fsAdapter && !fsAdapter.existsSync(filePath)) {
          return {
            error: true,
            results: [],
            messages: [{ kind: 'error', number: 3201, text: `Cannot open backup device '${filePath}'. Operating system error 2(The system cannot find the file specified.).` }]
          }
        }
        if (kind === 'HEADERONLY') {
          const rows = headerMap.get(k) || []
          const cols = rows.length ? Object.keys(rows[0]) : ['BackupName', 'BackupType', 'Position', 'DatabaseName']
          results.push(makeResultSet(cols, rows))
        } else {
          const rows = fileListMap.get(k) || [
            { LogicalName: 'XiangNong_Lab', PhysicalName: dataDir + 'XiangNong_Lab.mdf', Type: 'D', Size: 8388608 },
            { LogicalName: 'XiangNong_Lab_log', PhysicalName: logDir + 'XiangNong_Lab_log.ldf', Type: 'L', Size: 8388608 }
          ]
          results.push(makeResultSet(['LogicalName', 'PhysicalName', 'Type', 'Size'], rows))
        }
      }
      return { error: false, results, messages: [] }
    }

    // 2. sys.dm_os_file_exists 批量探测
    if (/sys\.dm_os_file_exists/i.test(sql) && !/SERVERPROPERTY/i.test(sql) && !/CREATE DATABASE/i.test(sql) && !/BACKUP/i.test(sql)) {
      const matches = [...sql.matchAll(/sys\.dm_os_file_exists\(N'([^']+)'\)/gi)]
      const results = matches.map(m => {
        const p = m[1].replaceAll("''", "'")
        const exists = fsAdapter ? (fsAdapter.existsSync(p) ? '1' : '0') : '0'
        return makeResultSet(['file_exists'], [{ file_exists: exists }])
      })
      return { error: false, results, messages: [] }
    }

    // 3. master infoQuery + historyQuery
    if (db === 'master' && /SERVERPROPERTY\('ProductVersion'\)/i.test(sql)) {
      const infoSet = makeResultSet(
        ['version', 'edition', 'serverId', 'userId', 'backupDir', 'dataDir', 'logDir', 'canCreate', 'now'],
        [{ version, edition, serverId, userId, backupDir, dataDir, logDir, canCreate, now }]
      )

      const dbRows = []
      for (const d of dbMap.values()) {
        for (const f of d.files) {
          dbRows.push({
            name: d.name,
            state: d.state,
            model: d.model,
            dbGuid: d.dbGuid,
            family: d.family,
            logicalName: f.logicalName,
            physical: f.physical,
            fileType: f.fileType
          })
        }
      }
      const dbSet = makeResultSet(
        ['name', 'state', 'model', 'dbGuid', 'family', 'logicalName', 'physical', 'fileType'],
        dbRows
      )

      const histSet = makeResultSet(
        ['id', 'database_name', 'type', 'copy', 'label', 'ownerTag', 'file', 'position', 'size', 'logicalSize', 'start', 'finish', 'first', 'last', 'checkpoint', 'base', 'diffBase', 'baseGuid', 'guid', 'fork', 'family', 'bulk', 'damaged', 'checks', 'dbGuid'],
        backups
      )

      const restoreSet = makeResultSet(
        ['dest', 'backupId', 'recovered', 'point', 'restoreType'],
        restores
      )

      // 若 engine 额外查询全部课堂库列表，提供第 5 个结果集兼容
      const results = [infoSet, dbSet, histSet, restoreSet]
      if (/sys\.databases/i.test(sql) && (sql.match(/FROM\s+sys\.databases/gi) || []).length > 1) {
        results.push(makeResultSet(['name', 'state', 'model'], [...dbMap.values()].map(d => ({ name: d.name, state: d.state, model: d.model }))))
      }
      return { error: false, results, messages: [] }
    }

    // 4. detailsQuery（单库元数据）
    if (/sys\.extended_properties/i.test(sql) && /sys\.objects/i.test(sql)) {
      const d = dbMap.get(db.toLowerCase())
      if (!d) {
        return { error: true, results: [], messages: [{ kind: 'error', number: 911, text: `Database '${db}' does not exist.` }] }
      }
      const extSet = makeResultSet(['marker', 'val'], d.extProps || [])
      const colSet = makeResultSet(['obj', 'col', 'dataType', 'nullable', 'objType'], d.columns || [])
      const prinSet = makeResultSet(['principal', 'kind'], [{ principal: 'dbo', kind: 'SQL_USER' }])
      const memSet = makeResultSet(['roleName', 'memberName'], [])
      const grantSet = makeResultSet(['grantee', 'permission', 'state', 'obj'], [])
      const storeSet = makeResultSet(['id', 'name', 'stock', 'price'], d.storefront || [])
      const orderSet = makeResultSet(['id', 'customer', 'time', 'status'], d.orders || [])

      const results = [extSet, colSet, prinSet, memSet, grantSet]
      // 如果 detailsQuery 包含 PK/FK 查询，也兼容返回
      if (/sys\.key_constraints/i.test(sql)) {
        results.push(makeResultSet(['tableName', 'colName'], d.primaryKeys || []))
      }
      if (/sys\.foreign_keys/i.test(sql)) {
        results.push(makeResultSet(['tableName', 'colName', 'refTable', 'refCol'], d.foreignKeys || []))
      }
      if (d.columns && d.columns.some(c => c.obj === 'Product') && d.columns.some(c => c.obj === 'Orders')) {
        results.push(storeSet, orderSet)
      }
      return { error: false, results, messages: [] }
    }

    // 5. 00-检查环境.sql
    if (/SERVERPROPERTY\('ProductVersion'\)/i.test(sql) || /00-检查环境/i.test(sql)) {
      return {
        error: false,
        results: [
          makeResultSet(['服务器', '版本', '版本号', '登录名'], [{ 服务器: serverId, 版本: edition, 版本号: version, 登录名: 'dbo' }])
        ],
        messages: [{ kind: 'info', text: '环境检查完成（离线模拟）。' }]
      }
    }

    // 6. CREATE DATABASE
    if (/CREATE\s+DATABASE\s+\[?([A-Za-z0-9_]+)\]?/i.test(sql)) {
      const m = sql.match(/CREATE\s+DATABASE\s+\[?([A-Za-z0-9_]+)\]?/i)
      const target = m[1]
      if (dbMap.has(target.toLowerCase())) {
        return { error: true, results: [], messages: [{ kind: 'error', number: 1801, text: `Database '${target}' already exists.` }] }
      }
      const sidMatch = sql.match(/N'E24\.Web'[^']*'([^']+)'/i)
      const ownerSid = sidMatch ? sidMatch[1] : TEST_SID
      const modelMatch = sql.match(/SET\s+RECOVERY\s+(FULL|SIMPLE|BULK_LOGGED)/i)
      const newDb = makeLegacyFourTableDb(target, {
        hasExtendedProperty: true,
        ownedBySid: ownerSid,
        model: modelMatch ? modelMatch[1].toUpperCase() : 'FULL',
        schemaType: 'empty',
        dbGuid: '99999999-9999-4999-8999-' + String(dbMap.size + 1).padStart(12, '0')
      })
      dbMap.set(target.toLowerCase(), newDb)
      return { error: false, results: [], messages: [{ kind: 'info', text: `已创建数据库 ${target}（离线模拟）。` }] }
    }

    // 7. 只读 SELECT / 03 / 04 / 07 对比脚本
    if (/^\s*(--[^\n]*\n|\s)*(USE|SELECT|WITH)\b/i.test(sql)) {
      return {
        error: false,
        results: [
          makeResultSet(['数据库', '订单数', '明细数', '库存总计'], [
            { 数据库: db, 订单数: 3, 明细数: 4, 库存总计: 155 }
          ])
        ],
        messages: []
      }
    }

    return { error: false, results: [], messages: [{ kind: 'info', text: '模拟执行完成。' }] }
  }

  return {
    query,
    stop: () => {},
    executedLog,
    dbMap,
    backups,
    restores,
    headerMap,
    setFailMode(mode) {
      failMode = mode
    }
  }
}
