// AG12 单元测试：HTTP API 路由与 AG11 公共环境接口、只读文件保护 403 拦截（纯内存 Mock 引擎，随机临时端口，零真机 SQL 连接）
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  DEFAULT_PATHS,
  PROTECTED_FIVE,
  TEST_SID,
  createMockFsAdapter,
  createMockSqlAdapter,
  makeLegacyFourTableDb,
  makeStandardFourBackups
} from './mock-scenarios.mjs'

export async function runServerApiTests(e24Root, record) {
  const { createAppServer } = await import(pathToFileURL(join(e24Root, 'server.mjs')).href)
  const { engine } = await import(pathToFileURL(join(e24Root, 'engine.mjs')).href)

  const dbs = PROTECTED_FIVE.map(name => makeLegacyFourTableDb(name, { hasExtendedProperty: false }))
  const backups = makeStandardFourBackups('XiangNong_Lab')
  const files = Object.fromEntries(backups.map(b => [b.file, { size: b.size }]))
  const io = createMockFsAdapter({ files })
  const sqlMock = createMockSqlAdapter({ databases: dbs, backups, fsAdapter: io })
  const eng = engine({ query: sqlMock.query, io })

  const { server } = createAppServer({ sql: eng })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const port = server.address().port
  const baseUrl = `http://127.0.0.1:${port}`

  const post = async (path, body) => {
    const res = await fetch(baseUrl + path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-E24': '3',
        Origin: baseUrl
      },
      body: JSON.stringify(body)
    })
    return { status: res.status, json: await res.json() }
  }

  const get = async path => {
    const res = await fetch(baseUrl + path)
    return { status: res.status, json: await res.json() }
  }

  try {
    await record('I', 'I-02', 'HTTP /api/version、/api/connect、/api/fs/list、/api/fs/properties 与 /api/backup/history 完整联通且返回一致文件清单', async () => {
      const ver = await get('/api/version')
      assert.equal(ver.status, 200)
      assert.equal(ver.json.apiVersion, 'ag12-1')

      const conn = await post('/api/connect', { sid: TEST_SID })
      assert.equal(conn.status, 200)
      assert.ok(conn.json.meta && conn.json.envStatus && conn.json.spaces)

      const fsHome = await post('/api/fs/list', { sid: TEST_SID })
      assert.equal(fsHome.status, 200)
      assert.equal(fsHome.json.readOnly, true)
      assert.equal(fsHome.json.currentPath, 'home')
      assert.ok(fsHome.json.folders.length > 0, '此电脑根目录应返回驱动器节点')

      const backupMountPath = conn.json.meta.mounts[0].path
      const fsList = await post('/api/fs/list', { sid: TEST_SID, path: backupMountPath })
      assert.equal(fsList.status, 200)
      assert.equal(fsList.json.readOnly, true)
      assert.equal(fsList.json.files.length, 4)

      // 与 connect meta.disk 文件列表完全一致
      const listNames = fsList.json.files.map(f => f.name).sort()
      const metaNames = conn.json.meta.disk.map(f => f.name).sort()
      assert.deepEqual(listNames, metaNames)

      const props = await post('/api/fs/properties', { sid: TEST_SID, file: fsList.json.files[0].file })
      assert.equal(props.status, 200)
      assert.equal(props.json.entry.readOnly, true)
      assert.ok(props.json.readOnlyNote)

      const hist = await post('/api/backup/history', { sid: TEST_SID })
      assert.equal(hist.status, 200)
      assert.equal(hist.json.history.length, 4)
      assert.ok(hist.json.counts && hist.json.counts.native_ssms === 4)
    })

    await record('J', 'J-04', 'HTTP /api/fs/delete、/api/fs/rename、/api/fs/move 对真实备份文件一律返回 HTTP 403 只读保护错误', async () => {
      for (const ep of ['/api/fs/delete', '/api/fs/rename', '/api/fs/move']) {
        const res = await post(ep, { sid: TEST_SID, file: DEFAULT_PATHS.backupDir + 'XiangNong_Lab_Full_Morning.bak' })
        assert.equal(res.status, 403, `${ep} 必须返回 HTTP 403`)
        assert.match(res.json.error || '', /只读保护/)
      }
    })

    await record('G', 'G-02', 'AG11 公共环境管理接口 /api/env/status、/api/env/spaces、/api/env/create-space、/api/env/select-space、/api/env/mode 契约完整通过', async () => {
      const st = await get(`/api/env/status?sid=${TEST_SID}`)
      assert.equal(st.status, 200)
      assert.equal(st.json.adapterId, 'db-env-adapter')
      assert.equal(st.json.nonDestructive, true)
      assert.equal(st.json.protectedLegacyDetected, true)

      const sp = await get(`/api/env/spaces?sid=${TEST_SID}`)
      assert.equal(sp.status, 200)
      assert.ok(Array.isArray(sp.json.spaces))
      assert.ok(sp.json.protectedDbs.includes('XiangNong_Lab'))

      const created = await post('/api/env/create-space', { sid: TEST_SID })
      assert.equal(created.status, 200)
      assert.match(created.json.space.spaceId, /^XN24_S[1-9]\d{0,3}$/)

      const selected = await post('/api/env/select-space', { sid: TEST_SID, spaceId: 'default' })
      assert.equal(selected.status, 200)
      assert.equal(selected.json.activeSpace.spaceId, 'default')

      const modeRes = await post('/api/env/mode', { sid: TEST_SID, mode: 'simulation' })
      assert.equal(modeRes.status, 200)
      assert.equal(modeRes.json.mode, 'simulation')
    })
  } finally {
    await new Promise(resolve => server.close(resolve))
  }
}
