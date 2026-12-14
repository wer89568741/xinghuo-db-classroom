import initSqlJs from 'sql.js'
import wasm from 'sql.js/dist/sql-wasm-browser.wasm?url'
import { execute, type Job, type Reply } from './engine.ts'
import { runWorkshop, type WorkJob } from './work-engine.ts'

self.onmessage = async ({ data }: MessageEvent<Job | WorkJob>) => {
  try {
    // Resolve the packaged binary ourselves so a missing file becomes a recoverable
    // classroom message, without the loader retrying via synchronous XHR.
    const binary = await fetch(wasm)
    if (!binary.ok) throw new Error('课包中的数据库引擎不可用。')
    const SQL = await initSqlJs({ wasmBinary: await binary.arrayBuffer() })
    if ('lesson' in data) {
      self.postMessage(runWorkshop(SQL, data))
      return
    }
    for (const side of data.sides) {
      const result = execute(SQL, data.kind, side, data.sql)
      self.postMessage({ side, result } satisfies Reply)
    }
  } catch {
    self.postMessage({ failure: true })
  }
}
