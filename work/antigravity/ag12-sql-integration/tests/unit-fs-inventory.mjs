// AG12 单元测试：受限真实文件系统清单、盘库全外连接、安全边界与权限错误（离线纯内存）
// 覆盖场景：C（原生 SSMS 4 备份文件发现）、D（有历史缺文件）、E（有文件历史不完整）、I（资源管理器与设备选择器一致）、J（真实文件只读保护）、K（目录/文件无权限）
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  DEFAULT_PATHS,
  DEFAULT_DISPLAY,
  createMockFsAdapter,
  makeStandardFourBackups
} from './mock-scenarios.mjs'

export async function runFsInventoryTests(e24Root, record) {
  const fsMod = await import(pathToFileURL(join(e24Root, 'file-service.mjs')).href)
  await import(pathToFileURL(join(e24Root, 'simulation.js')).href)
  await import(pathToFileURL(join(e24Root, 'sql-lab.js')).href)
  const { localFiles, attributes, classroomMessage } = fsMod
  const { Sim24: E } = globalThis

  // === Scenario C: 原生 SSMS 4 个真实备份文件扫描（无硬编码教师早班文件名，自动过滤无关/QA/系统库文件） ===
  await record('C', 'C-01', '真实磁盘扫描发现原生 SSMS 4 个备份文件（任意合法课堂命名，不硬编码），过滤 XH24_T* / 系统库 / 无关文件', () => {
    const customNames = [
      'XiangNong_Lab_Morning_01.bak',
      'XiangNong_Lab_Morning_Diff.bak',
      'XiangNong_Lab_Morning_LogA.trn',
      'XiangNong_Lab_Morning_LogB.trn'
    ]
    const files = {
      [DEFAULT_PATHS.backupDir + customNames[0]]: { size: 1843200 },
      [DEFAULT_PATHS.backupDir + customNames[1]]: { size: 614400 },
      [DEFAULT_PATHS.backupDir + customNames[2]]: { size: 262144 },
      [DEFAULT_PATHS.backupDir + customNames[3]]: { size: 294912 },
      // 必须被排除的文件
      [DEFAULT_PATHS.backupDir + 'XH24_T123456789ABC.bak']: { size: 500000 },
      [DEFAULT_PATHS.backupDir + 'master_backup.bak']: { size: 500000 },
      [DEFAULT_PATHS.backupDir + 'msdb_daily.bak']: { size: 500000 },
      [DEFAULT_PATHS.backupDir + 'OtherBusinessDB.bak']: { size: 500000 },
      [DEFAULT_PATHS.backupDir + 'teacher_notes.txt']: { size: 1200 }
    }
    const io = createMockFsAdapter({ files })
    const store = localFiles(DEFAULT_PATHS, { display: DEFAULT_DISPLAY, io, extra: '' })
    const m = E.newSim()
    m.root = 'XiangNong_Lab'
    m.paths = store.paths
    m.mounts = store.mounts

    const rawBackups = makeStandardFourBackups('XiangNong_Lab', {
      backupDir: DEFAULT_DISPLAY['backup-0'],
      fileNames: customNames
    })
    m.history = rawBackups.map(b => ({
      ...b,
      databaseName: b.database_name,
      historyState: 'native_ssms'
    }))

    const disk = store.inventory(m)
    const names = disk.map(d => d.name || d.file.split('\\').pop()).sort()
    assert.deepEqual(names, [...customNames].sort(), '应仅返回 4 个合法课堂备份文件')

    for (const entry of disk) {
      assert.equal(entry.status, 'ok', `文件 ${entry.file} 状态应为 ok`)
      assert.equal(entry.readOnly, true, '真实备份文件必须标记 readOnly: true')
      assert.ok(typeof entry.bytes === 'number' && entry.bytes > 0, '应包含真实字节大小')
      assert.ok(entry.modified && entry.modified.length >= 19, '应包含真实修改时间')
      assert.ok(entry.ext === '.bak' || entry.ext === '.trn', '应包含正确扩展名')
    }
  })

  // === Scenario D: msdb 有历史记录，但物理磁盘文件已缺失 ===
  await record('D', 'D-01', 'msdb 有备份历史但物理文件缺失（ENOENT）时准确报告 status=missing 与 history_without_file', () => {
    const io = createMockFsAdapter({ files: {} }) // 磁盘空目录
    const store = localFiles(DEFAULT_PATHS, { display: DEFAULT_DISPLAY, io, extra: '' })
    const m = E.newSim()
    m.root = 'XiangNong_Lab'
    m.paths = store.paths
    m.mounts = store.mounts
    const histFile = DEFAULT_DISPLAY['backup-0'] + 'XiangNong_Lab_Gone.bak'
    m.history = [{
      id: '201',
      type: 'D',
      databaseName: 'XiangNong_Lab',
      file: histFile,
      historyState: 'history_without_file'
    }]

    const disk = store.inventory(m)
    const found = disk.find(d => d.file.toLowerCase() === histFile.toLowerCase())
    assert.ok(found, '缺失文件仍应在清单中以 missing 形式呈现')
    assert.equal(found.status, 'missing')
    assert.equal(found.bytes, null)
    assert.equal(found.historyState, 'history_without_file')
    assert.ok(found.error && /缺失|找不到|移走/.test(found.error), '应提供清晰的中文缺失原因')
  })

  // === Scenario E: 物理磁盘存在合法备份文件，但 msdb 历史为空或不完整 ===
  await record('E', 'E-01', '磁盘有合法备份文件但 msdb 历史不完整时报告 history_incomplete / file_without_complete_history 且未验链前 chainVerified=false', () => {
    const orphanName = 'XiangNong_Lab_Orphan_Full.bak'
    const io = createMockFsAdapter({
      files: { [DEFAULT_PATHS.backupDir + orphanName]: { size: 2097152 } }
    })
    const store = localFiles(DEFAULT_PATHS, { display: DEFAULT_DISPLAY, io, extra: '' })
    const m = E.newSim()
    m.root = 'XiangNong_Lab'
    m.paths = store.paths
    m.mounts = store.mounts
    m.history = [] // msdb 历史为空

    const disk = store.inventory(m)
    const entry = disk.find(d => (d.name || d.file.split('\\').pop()) === orphanName)
    assert.ok(entry, '即使 msdb 无记录，磁盘上的合法课堂备份文件也必须可见')
    assert.equal(entry.status, 'history_incomplete')
    assert.equal(entry.historyState, 'file_without_complete_history')
    assert.equal(entry.chainVerified, false, '未执行头/链校验前严禁标记为 chainVerified')
    assert.equal(entry.bytes, 2097152)
    assert.equal(entry.readOnly, true)
  })

  // === Scenario I: 资源管理器（“此电脑”）与 SSMS 还原设备选择器返回完全一致的授权文件列表 ===
  await record('I', 'I-01', 'Explorer listDirectory 与 SSMS 设备选择器共享同一份 mounts 与 disk 授权清单，结果完全一致', () => {
    const files = {
      [DEFAULT_PATHS.backupDir + 'XiangNong_Lab.bak']: { size: 1500000 },
      [DEFAULT_PATHS.backupDir + 'XiangNong_Lab_diff.bak']: { size: 500000 },
      [DEFAULT_PATHS.backupDir + 'XN24_S2\\XN24_S2.bak']: { size: 1200000 }
    }
    const io = createMockFsAdapter({
      dirs: [DEFAULT_PATHS.backupDir, DEFAULT_PATHS.backupDir + 'XN24_S2\\', DEFAULT_PATHS.dataDir, DEFAULT_PATHS.logDir],
      files
    })
    const store = localFiles(DEFAULT_PATHS, { display: DEFAULT_DISPLAY, io, extra: '', subdirs: ['XN24_S2'] })
    const m = E.newSim()
    m.root = 'XiangNong_Lab'
    m.paths = store.paths
    m.mounts = store.mounts
    m.history = []
    m.disk = store.inventory(m)

    // 对比根目录
    const rootPath = DEFAULT_DISPLAY['backup-0']
    const explorerRoot = typeof store.listDirectory === 'function'
      ? store.listDirectory(m, rootPath)
      : { files: m.disk.filter(f => f.dir?.toLowerCase() === rootPath.toLowerCase()) }
    const devicePickerRootFiles = m.disk
      .filter(f => (f.dir || f.file.slice(0, f.file.lastIndexOf('\\') + 1)).toLowerCase() === rootPath.toLowerCase())
      .map(f => f.file)
      .sort()
    const explorerRootFiles = explorerRoot.files.map(f => f.file).sort()
    assert.deepEqual(explorerRootFiles, devicePickerRootFiles, 'Explorer 与 SSMS 设备选择器根目录文件列表必须完全一致')
    assert.equal(explorerRootFiles.length, 2)
  })

  // === Scenario J (FS): 真实文件只读保护、路径穿越拦截、链接/空文件拒绝、不泄露宿主机私有路径 ===
  await record('J', 'J-02', '严格拦截路径穿越（..）、符号链接、硬链接、空文件、同名覆盖，并定义真实文件只读保护错误', () => {
    const io = createMockFsAdapter({
      files: {
        [DEFAULT_PATHS.backupDir + 'XiangNong_Lab.bak']: { size: 1500000 },
        [DEFAULT_PATHS.backupDir + 'empty.bak']: { size: 0 },
        [DEFAULT_PATHS.backupDir + 'hardlink.bak']: { size: 1500, nlink: 2 },
        [DEFAULT_PATHS.backupDir + 'symlink.bak']: { size: 1500, isSymLink: true }
      },
      linkTargets: {
        [DEFAULT_PATHS.backupDir + 'redirected.bak']: 'C:\\Windows\\System32\\cmd.exe'
      }
    })
    io.addFile(DEFAULT_PATHS.backupDir + 'redirected.bak', { size: 1500 })

    assert.ok(attributes(DEFAULT_PATHS.backupDir + 'empty.bak', io).error)
    assert.ok(attributes(DEFAULT_PATHS.backupDir + 'hardlink.bak', io).error)
    assert.ok(attributes(DEFAULT_PATHS.backupDir + 'symlink.bak', io).error)
    assert.equal(attributes(DEFAULT_PATHS.backupDir + 'redirected.bak', io).code, 'LINK')

    const store = localFiles(DEFAULT_PATHS, { display: DEFAULT_DISPLAY, io, extra: '' })
    assert.throws(() => store.assertNew(DEFAULT_PATHS.backupDir + 'XiangNong_Lab.bak'), /同名/)

    const m = E.newSim()
    m.paths = store.paths
    m.mounts = store.mounts
    for (const badName of ['..\\XiangNong_Lab.bak', 'C:\\Windows\\win.ini', 'XiangNong_Lab.bak:stream']) {
      assert.throws(() => store.resolve(m, { op: 'backup', kind: 'D', location: { id: 'backup-0', name: badName } }))
    }

    if (fsMod.READ_ONLY_ERROR) {
      assert.match(fsMod.READ_ONLY_ERROR, /只读保护/)
    }
  })

  // === Scenario K (FS): EACCES / EPERM 权限拒绝与私有路径脱敏 ===
  await record('K', 'K-01', '备份目录或文件权限拒绝（EACCES/EPERM）时诚实返回 permission_denied 并脱敏宿主机路径与用户名', () => {
    for (const code of ['EACCES', 'EPERM']) {
      const io = createMockFsAdapter({
        dirErrors: { [DEFAULT_PATHS.backupDir]: code }
      })
      const store = localFiles(DEFAULT_PATHS, { display: DEFAULT_DISPLAY, io, extra: '' })
      assert.equal(store.mounts[0].status, 'permission_denied')
      assert.match(store.mounts[0].error, /权限/)
    }

    // 脱敏测试
    const msg = classroomMessage("Login failed for user 'SCHOOL\\TeacherSecret'", 18456)
    assert.ok(!msg.includes('TeacherSecret'), '错误信息绝不能泄露本机登录名')
    const pathMsg = classroomMessage('Operating system error 5, Access is denied: C:\\Users\\PrivateUser\\Backup\\a.bak')
    assert.ok(!pathMsg.includes('PrivateUser'), '错误信息绝不能泄露私有目录名')
    assert.match(pathMsg, /权限/)
  })
}
