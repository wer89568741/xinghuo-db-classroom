import { cases, people, ruleName, VERSION } from './course.ts'
import { scopeLabels, type Receipt } from './state.ts'
import { guessLabel, statusText, readback, orderDetail } from './feedback.ts'

export function saveText(name: string, content: string) {
  const blob = new Blob(['\ufeff', content.replace(/\r?\n/g, '\r\n')], { type: 'text/plain;charset=utf-8' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 5000)
}

export function summarize(group: string, r: Receipt) {
  return [
    `星火数科　${group}　工单 04　${VERSION}`,
    `教师确认时间　${new Date(r.when).toLocaleString('zh-CN')}`,
    `本班主角　${r.hero ? people[r.hero].name : '未选择'}`,
    `可以演示　${r.scope === 'hold' ? '暂缓' : '库存和订单的副本验证'}`,
    `可以上线　${r.scope === 'sample' ? scopeLabels.sample : '暂不开放正式导入'}`,
    `待复核输入　${r.pending.map(i => cases[i].input).join('、') || '无'}`,
    `本班说明　${r.notes || '未填写'}`,
    '仓库入口为教学模拟，SQL 在 SQLite 临时副本执行。每侧从独立合成起点开始。',
    '起点　P1 有 5 箱，客户 C1 和 C2，订单 1、3 归 C1，2、4 归 C2。',
    r.file ? `教师另核的合成文件记录　${r.file.sample} / ${r.file.environment}\n${r.file.verification}` : '文件导入待验',
    ...r.runs.map(run => {
      const item = cases.find(c => c.id === run.sample)!
      return [
        `\n运行 #${run.id}　${item.title}　${ruleName(item, run.side)}　预测 ${guessLabel[run.guess]}`,
        run.inputSql, `${statusText(run)}　${readback(item, run)}　${item.kind === 'order' ? orderDetail(run) : ''}`,
        run.result.affected === null ? '' : '影响行数　' + run.result.affected,
        run.result.columns.join('　'), ...run.result.rows.map(row => row.join('　')),
        run.result.clipped ? '查询结果按课堂显示上限截取。' : '',
        run.result.message, run.result.readError,
      ].filter(Boolean).join('\n')
    }),
  ].join('\n')
}
