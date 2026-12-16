// AG12 单元测试：核心四表模型、模拟引擎、证据回执、模式切换与刷新恢复（离线纯内存）
// 覆盖场景：A（完整四表 00-08 流程）、H（真实/模拟模式切换）、M（浏览器刷新持久化）
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { readFileSync } from 'node:fs'
import { PROTECTED_FIVE, TEST_SID } from './mock-scenarios.mjs'

export async function runCoreModelTests(e24Root, record) {
  for (const n of ['course', 'platform', 'core', 'lab-bundle', 'simulation', 'evidence']) {
    await import(pathToFileURL(join(e24Root, n + '.js')).href)
  }
  const { X24: C, LAB24: L, Sim24: E, Proof24: P, Platform24: Plat, Course24: course } = globalThis

  // === Scenario A: 完整四表实验流程（00-08，含 3/4/155 -> 李四 4/6/152 -> 王五 5/8/148 -> STOPAT -> 08 权限） ===
  await record('A', 'A-01', '九份四表脚本（00–08）与离线包同版，嵌套注释和字符串内 GO 不分批', () => {
    for (const [id, l] of Object.entries(L)) {
      const diskText = readFileSync(join(e24Root, 'lab', l.name), 'utf8').replace(/^\ufeff/, '').replace(/\r\n/g, '\n')
      assert.equal(l.body, diskText, `脚本 ${id} 与 lab/${l.name} 不一致`)
      assert.equal(C.sqlId(l.body + '\n/* BACKUP LOG\nGO\n*/ -- GO', L).id, id)
    }
    assert.equal(C.batches("SELECT N'abc\nGO\nend';\nGO -- 结束\n/* a /* b */ c */ SELECT 1;").length, 2)
    assert.throws(() => C.sqlId('SELECT 1;\nGO 2', L), /重复计数/)
  })

  await record('A', 'A-02', '完整四表模拟主流程（00→建库→01→完整备份→02李四→差异备份→_Full/_Diff→03/04→Log1→05王五→06事故→Log2→_Time STOPAT→07四库对比→08权限）', () => {
    let m = E.newSim()
    const base = m.root
    assert.equal(base, 'XiangNong_Lab')
    const act = (op, r = {}) => {
      const res = E.simulate(m, { op, db: base, ...r })
      m = res.meta
      return res
    }
    const exec = (id, db = base) => {
      const r = act('exec', { db, text: L[id].body })
      P.one(id, r.results, m)
      return r
    }
    const backup = kind => act('backup', {
      kind,
      file: C.device(m, kind),
      label: '湘农鲜达备份',
      checksum: true,
      verify: true,
      compression: 'default'
    })
    const restore = (s, ids, recover = true, point = '', source = s === '_Time' ? 'history' : 'device') =>
      act('restore', {
        source,
        devices: ids.map(id => C.backupAt(m, id)?.file),
        target: base + s,
        ids,
        files: C.targets(m, base + s),
        relocate: true,
        recover,
        point
      })

    // 跳过 00 不得建库
    assert.throws(() => act('create', { target: base, model: 'FULL' }), /00-检查环境/)
    exec('00', 'master')
    assert.equal(m.checked, true)

    // 建库、改完整恢复模式、初始化 01（3订单/4明细/155库存）
    act('create', { target: base, model: 'SIMPLE' })
    assert.throws(() => exec('01'), /完整/)
    act('model', { model: 'FULL' })
    exec('01')

    // 完整备份 -> 02 李四订单（4订单/6明细/152库存） -> 差异备份
    backup('D')
    assert(m.history[0].file.endsWith('XiangNong_Lab.bak'))
    exec('02')
    backup('I')
    assert(m.history[1].file.endsWith('XiangNong_Lab_diff.bak'))
    assert(C.sameBase(m.history[0], m.history[1]))

    // 还原 _Full（3/4/155）与 _Diff（4/6/152），执行 03 & 04
    restore('_Full', ['1'])
    exec('03', 'master')
    restore('_Diff', ['1'], false)
    assert.throws(() => exec('04', 'master'), /RESTORING/)
    restore('_Diff', ['2'])
    exec('04', 'master')

    // Log1 -> 05 王五订单（5/8/148） -> 06 误改价 -> Log2 -> STOPAT 还原 _Time
    backup('L')
    exec('05')
    exec('06')
    backup('L')
    const safePoint = m.safe
    const ids = C.recommend(m, base + '_Time', safePoint)
    assert.deepEqual(ids, ['1', '2', '3', '4'])
    restore('_Time', ids, true, safePoint)

    // 07 四库对比：原库 5/8/148、_Full 3/4/155、_Diff 4/6/152、_Time 5/8/148
    const four = exec('07', 'master')
    assert.deepEqual(
      four.results[0].rows.map(x => x.slice(1)),
      [[5, 8, 148], [3, 4, 155], [4, 6, 152], [5, 8, 148]]
    )

    // 08 权限最小化演示与回执撤销
    const auth = exec('08')
    const s = { path: 'C', sid: m.context.round, meta: m, book: {}, trace: [] }
    P.capture(s, { op: 'exec', script: '08' }, auth)
    assert(P.checklist(s)[4].proof)
    P.capture(s, { op: 'exec', script: '08' }, { error: true, messages: [{ kind: 'error', text: '模拟失败' }] })
    assert(!P.checklist(s)[4].proof && s.reviewDue)
  })

  // === Scenario H: 模拟模式与真实模式切换，严禁模拟伪装成真实 ===
  await record('H', 'H-01', '模拟环境元信息诚实标识为模拟数据库，绝不伪装成真实 SQL Server', () => {
    const simMeta = E.newSim()
    assert.equal(simMeta.context.mode, 'simulation')
    const localScope = course.scope('local', TEST_SID, 'hash-local')
    const simScope = course.scope('simulation', TEST_SID, 'hash-sim')
    assert.equal(localScope.course, simScope.course)
    assert.notEqual(localScope.mode, simScope.mode)
    // 检查模拟环境磁盘/来源标记不伪装成 real_disk
    if (simMeta.disk && simMeta.disk.length) {
      for (const f of simMeta.disk) {
        assert.notEqual(f.source, 'real_disk')
      }
    }
  })

  // === Scenario J (core 保护规则): 受保护历史库常量与只读拦截 ===
  await record('J', 'J-01', '核心模块对受保护历史库/非本轮归属库严格拦截写脚本、备份、还原、改恢复模式与覆盖建库', () => {
    const m = E.newSim()
    m.checked = true
    m.databases = PROTECTED_FIVE.map(dbName => ({
      name: dbName,
      model: 'FULL',
      state: 'ONLINE',
      round: '',
      owned: false,
      ownership: 'protected_five',
      writeAllowed: false,
      readAllowed: true,
      isProtectedLegacy: true,
      schemaMatch: { matched: true, tablesFound: ['Product', 'Customer', 'Orders', 'OrderItem'], missingTables: [], columnMismatches: [] }
    }))
    for (const dbName of PROTECTED_FIVE) {
      for (const op of ['backup', 'model']) {
        assert.throws(() => C.validate(m, { op, db: dbName }, L), /禁止|保护|只读|权限|当前/)
      }
      for (const id of ['01', '02', '05', '06', '08']) {
        assert.throws(() => C.validate(m, { op: 'exec', db: dbName, text: L[id].body }, L), /只读|保护|禁止|不可/)
      }
      assert.throws(() => C.validate(m, { op: 'create', target: dbName, model: 'FULL' }, L), /已有|存在|保护/)
    }
  })

  // === Scenario L (core 链校验): 错误顺序、错误差异基线、日志缺口 4305、过早 4326、大容量 4327 ===
  await record('L', 'L-01', 'core 恢复链校验拒绝错误顺序、错误差异基线、日志缺口 4305、过早 4326、大容量段 4327', () => {
    let m = E.newSim()
    const base = m.root
    const act = (op, r = {}) => { const res = E.simulate(m, { op, db: base, ...r }); m = res.meta; return res }
    act('exec', { db: 'master', text: L['00'].body })
    act('create', { target: base, model: 'FULL' })
    act('exec', { db: base, text: L['01'].body })
    act('backup', { kind: 'D', file: C.device(m, 'D'), label: 'Full', checksum: true, verify: true, compression: 'default' })
    act('exec', { db: base, text: L['02'].body })
    act('backup', { kind: 'I', file: C.device(m, 'I'), label: 'Diff', checksum: true, verify: true, compression: 'default' })
    act('backup', { kind: 'L', file: C.device(m, 'L'), label: 'Log1', checksum: true, verify: true, compression: 'default' })
    act('exec', { db: base, text: L['05'].body })
    act('exec', { db: base, text: L['06'].body })
    act('backup', { kind: 'L', file: C.device(m, 'L'), label: 'Log2', checksum: true, verify: true, compression: 'default' })

    // 单独差异还原被拒（3118）
    assert.throws(() => act('restore', {
      source: 'device', devices: [m.history[1].file], target: base + '_Diff', ids: ['2'],
      files: C.targets(m, base + '_Diff'), relocate: true, recover: true, point: ''
    }), /3118/)

    // 差异基线 LSN 不匹配
    const [d, i] = m.history
    assert(!C.sameBase(d, { ...i, base: '990000' + i.base.slice(-6) }))

    // 日志缺口 4305
    assert.throws(() => act('restore', {
      source: 'history', devices: ['1', '2', '4'].map(id => C.backupAt(m, id)?.file),
      target: base + '_Time', ids: ['1', '2', '4'], files: C.targets(m, base + '_Time'),
      relocate: true, recover: true, point: m.safe
    }), /4305/)

    // 日志过早 4326
    const gap = structuredClone(m)
    gap.history[2].last = gap.history[1].last
    assert.throws(() => C.plan(gap, ['1', '2', '3', '4'], m.safe), /4326/)

    // 大容量最小日志段 4327
    const bulk = structuredClone(m)
    bulk.history[3].bulk = true
    assert.throws(() => C.plan(bulk, ['1', '2', '3', '4'], m.safe), /4327/)
  })

  // === Scenario M: 浏览器刷新持久化（Platform24.snapshot / restore 保留 spaceId、envMode、viewMode、sid 与历史） ===
  await record('M', 'M-01', '浏览器刷新/恢复快照保留 spaceId、envMode、viewMode、sid 与实训归属，并拒绝跨课程/跨轮次错恢复', () => {
    const m = E.newSim()
    const sid = m.context.round
    const original = {
      sid,
      meta: m,
      path: 'C',
      spaceId: 'XN24_S2',
      envMode: 'real',
      viewMode: 'active_space',
      messages: {},
      book: { '00': { ok: true } },
      desk: { tab: 'ssms' },
      step: 8
    }
    const snap = Plat.snapshot(original)
    const restored = Plat.restore(snap)
    assert.ok(restored, '快照应成功恢复')
    assert.equal(restored.sid, sid)
    assert.equal(restored.step, 8)
    assert.equal(restored.spaceId, 'XN24_S2', '刷新后必须保留 spaceId')
    assert.equal(restored.envMode, 'real', '刷新后必须保留 envMode')
    assert.equal(restored.viewMode, 'active_space', '刷新后必须保留 viewMode')
    assert.deepEqual(restored.book, original.book)

    // 跨课程/跨轮次/跨环境拒绝恢复
    for (const key of ['course', 'episode', 'round', 'project', 'position', 'environment']) {
      assert.equal(Plat.restore({ ...snap, context: { ...snap.context, [key]: 'tampered' } }), null)
    }
  })
}
