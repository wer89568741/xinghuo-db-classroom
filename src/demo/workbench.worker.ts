import initSqlJs from 'sql.js'
import wasm from 'sql.js/dist/sql-wasm-browser.wasm?url'
import { createWorkbench, emptyEvidence, type QueryReply, type ReplayResult } from './workbench.ts'

async function start() {
  const binary = await fetch(wasm)
  if (!binary.ok) throw new Error('数据库引擎加载失败。')
  return createWorkbench(await initSqlJs({ wasmBinary: await binary.arrayBuffer() }))
}

// 每个工作线程独立持有一组内存库。初始化期间收到的消息按提交顺序处理。
let ready: ReturnType<typeof start> | undefined
self.onmessage = async ({ data }: MessageEvent<{ sql: string; replay?: boolean }>) => {
  try {
    ready ??= start().catch(error => { ready = undefined; throw error })
    const session = await ready
    self.postMessage(data.replay === true ? { replay: session.replay(data.sql) } : session.run(data.sql))
  } catch {
    if (data?.replay === true) {
      const failed = { error: true, messages: ['复跑未能完成，请检查沙盒后重试。'], evidence: emptyEvidence() }
      self.postMessage({ replay: { first: failed, second: failed } satisfies ReplayResult })
      return
    }
    self.postMessage({
      database: 'master', databases: ['master'], tables: [], storefront: null, evidence: emptyEvidence(), results: [], error: true,
      messages: ['沙盒无法启动，请检查本机课包后重试。'],
    } satisfies QueryReply)
  }
}
