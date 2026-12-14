import { incomplete, type Job, type Reply } from './engine.ts'
import { workFailure, type WorkshopResult } from './workshop.ts'
import type { WorkJob } from './work-engine.ts'

export function startWorkshop(job: WorkJob, receive: (result: WorkshopResult) => void) {
  const worker = new Worker(new URL('./sql.worker.ts', import.meta.url), { type: 'module' })
  let ended = false
  const timeout = setTimeout(() => stop(workFailure('timeout', '运行超过 6 秒，已停止。')), 6000)
  function stop(result: WorkshopResult) {
    if (ended) return
    ended = true
    clearTimeout(timeout)
    worker.terminate()
    receive(result)
  }
  function failed() { stop(workFailure('failed', '未能启动沙盒，请核对本机课包。')) }
  worker.onmessage = ({ data }) => 'failure' in data ? failed() : stop(data)
  worker.onerror = worker.onmessageerror = failed
  worker.postMessage(job)
  return () => stop(workFailure('canceled', '教师已取消运行，未使用本轮结果。'))
}

export function startRun(job: Job, receive: (entry: Reply) => void, finish: () => void) {
  const pending = new Set(job.sides)
  let disposed = false
  const worker = new Worker(new URL('./sql.worker.ts', import.meta.url), { type: 'module' })
  const timeout = setTimeout(() => stop('timeout'), 6000)
  function stop(reason?: 'canceled' | 'timeout' | 'failed') {
    if (disposed) return
    disposed = true
    clearTimeout(timeout)
    worker.terminate()
    if (reason) {
      const message = {
        canceled: '已取消，未取得本轮回查。',
        timeout: '运行超过 6 秒，已停止。请缩小查询范围。',
        failed: '实验引擎未就绪，请检查本地课包后重试。',
      }[reason]
      pending.forEach(side => receive({ side, result: incomplete(reason, message) }))
    }
    finish()
  }
  worker.onerror = () => stop('failed')
  worker.onmessageerror = () => stop('failed')
  worker.onmessage = ({ data }: MessageEvent<Reply | { failure: true }>) => {
    if (disposed) return
    if ('failure' in data) return stop('failed')
    if (!pending.delete(data.side)) return
    receive(data)
    if (!pending.size) stop()
  }
  worker.postMessage(job)
  return () => stop('canceled')
}
