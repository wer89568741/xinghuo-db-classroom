import type { Run } from './state.ts'
import type { Case } from './course.ts'

export const guessLabel = { accept: '会写入', reject: '会拒绝', discuss: '已口头预测' }
export function statusText(run: Run) {
  const r = run.result
  if (r.status === 'ok') {
    if (r.affected === null) return '已查询'
    return r.affected === 0 ? '未改动' : '已写入'
  }
  if (r.status === 'error') {
    if (r.message.includes('constraint failed')) return '已拒绝'
    return '语句错误'
  }
  return ({ unsupported: '不支持', canceled: '已取消', timeout: '已超时', failed: '未执行' })[r.status]
}

export function readback(item: Case, run: Run) {
  const facts = run.result.actual
  if (!facts) return run.result.readError ? '回查失败' : '未回查'
  if (item.kind === 'stock') return facts.stock == null ? '未找到 P1' : signed(facts.stock) + ' 箱'
  return facts.orders + ' 单'
}
export function signed(value: number) {
  return String(value).replace(/^-/, '−')
}
export function orderDetail(run: Run) {
  const result = run.result.actual
  if (!result) return ''
  if (result.customer === null) return '无第 5 单 · ' + result.orphanCount + ' 单无归属'
  return `第 5 单 ${result.customer} · ${result.orphanCount ? result.orphanCount + ' 单无归属' : '全部有归属'}`
}
