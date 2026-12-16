// AG12 离线单元测试与模拟适配器总入口（覆盖场景 A–M，零真实 SQL Server 连接）
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { OFFLINE_TEST_LABEL } from './mock-scenarios.mjs'
import { runCoreModelTests } from './unit-core-model.mjs'
import { runFsInventoryTests } from './unit-fs-inventory.mjs'
import { runEngineSqlTests } from './unit-engine-sql.mjs'
import { runServerApiTests } from './unit-server-api.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const ag12Root = resolve(here, '..')
const e24Root = join(ag12Root, 'e24')
const evidenceDir = join(ag12Root, 'evidence')

const SCENARIO_TITLES = {
  A: '干净实验完整四表流程（00–08 / 3→4→5 订单 / STOPAT / 08 权限）',
  B: '已有四表库无扩展属性（允许只读浏览与 03/04/07 对比，严禁写入/备份/补写扩展属性）',
  C: '原生 SSMS 4 个备份文件真实磁盘扫描（无硬编码文件名，自动过滤无关文件）',
  D: 'msdb 有历史但物理磁盘文件缺失（history_without_file / missing）',
  E: '磁盘有合法备份文件但 msdb 历史不完整（file_without_complete_history / 未验链前不可安全还原）',
  F: '同名数据库表结构不匹配（schema_mismatch 拦截与清晰中文提示）',
  G: '重复授课独立实验空间（XN24_S2 隔离四库、脚本适配、受保护 5 库零触碰）',
  H: '真实模式与模拟模式干净切换（绝不伪装模拟为真实）',
  I: '此电脑文件资源管理器与 SSMS 还原设备选择器返回完全一致的授权文件清单',
  J: '受保护 5 库与真实备份文件防写/删/改/移动/REPLACE 保护',
  K: '权限不足、SQL 服务不可用、连接中断诚实报错与脱敏（绝不谎报权限全通过）',
  L: '错误顺序、错差异基线、日志断链、多备份集、目标库/物理文件冲突与 REPLACE 拦截',
  M: '浏览器刷新与重连持久化保留空间归属、模式与历史'
}

const results = []
async function record(scenario, id, title, fn) {
  const start = Date.now()
  try {
    await fn()
    const durationMs = Date.now() - start
    results.push({ scenario, id, title, passed: true, durationMs, error: null })
    console.log(`PASS [${scenario}/${id}] ${title} (${durationMs}ms)`)
  } catch (err) {
    const durationMs = Date.now() - start
    const msg = err && err.stack ? err.stack : String(err)
    results.push({ scenario, id, title, passed: false, durationMs, error: err?.message || String(err), stack: msg })
    console.error(`FAIL [${scenario}/${id}] ${title} (${durationMs}ms)\n  -> ${err?.message || err}`)
  }
}

async function main() {
  const writeEvidence = !process.argv.includes('--no-evidence')
  const startedAt = new Date().toISOString()

  console.log('============================================================')
  console.log(`AG12 单元测试与模拟适配器验证`)
  console.log(`执行环境声明：${OFFLINE_TEST_LABEL}`)
  console.log(`目标目录：${e24Root}`)
  console.log('============================================================')

  await runCoreModelTests(e24Root, record)
  await runFsInventoryTests(e24Root, record)
  await runEngineSqlTests(e24Root, record)
  await runServerApiTests(e24Root, record)

  const finishedAt = new Date().toISOString()
  const passedCount = results.filter(r => r.passed).length
  const failedCount = results.filter(r => !r.passed).length

  const byScenario = {}
  for (const key of Object.keys(SCENARIO_TITLES)) {
    const items = results.filter(r => r.scenario === key)
    byScenario[key] = {
      title: SCENARIO_TITLES[key],
      total: items.length,
      passed: items.filter(r => r.passed).length,
      failed: items.filter(r => !r.passed).length,
      status: items.length > 0 && items.every(r => r.passed) ? 'PASS' : 'FAIL'
    }
  }

  const report = {
    suite: 'AG12 Offline Unit & Mock-Adapter Test Suite',
    label: OFFLINE_TEST_LABEL,
    liveSqlServerConnected: false,
    startedAt,
    finishedAt,
    targetDir: e24Root,
    summary: {
      total: results.length,
      passed: passedCount,
      failed: failedCount,
      allGreen: failedCount === 0 && Object.values(byScenario).every(s => s.status === 'PASS')
    },
    scenarios: byScenario,
    cases: results
  }

  if (writeEvidence) {
    mkdirSync(evidenceDir, { recursive: true })
    writeFileSync(join(evidenceDir, 'unit-report.json'), JSON.stringify(report, null, 2), 'utf8')
    writeFileSync(join(evidenceDir, 'UNIT_TEST_REPORT.md'), renderMarkdown(report), 'utf8')
  }

  console.log('============================================================')
  console.log(`总计：${passedCount}/${results.length} 通过，失败：${failedCount}`)
  if (failedCount > 0) {
    process.exitCode = 1
  }
}

function renderMarkdown(report) {
  const lines = [
    '# AG12 离线单元测试与模拟适配器验证报告（UNIT_TEST_REPORT）',
    '',
    `> **测试性质声明**：${report.label}。本报告全部用例均通过纯内存 Mock SQL Server 与 Mock FS 适配器执行（\`liveSqlServerConnected: false\`），**未连接也未写入任何真实 SQL Server 实例或真实磁盘备份文件**。`,
    '',
    `- **执行时间**：${report.startedAt} ~ ${report.finishedAt}`,
    `- **被测目标**：\`work/antigravity/ag12-sql-integration/e24/\``,
    `- **总体结果**：**${report.summary.allGreen ? 'ALL GREEN（13/13 场景全部通过）' : '存在失败项'}**（通过 ${report.summary.passed} / 总计 ${report.summary.total}，失败 ${report.summary.failed}）`,
    '',
    '## 场景覆盖矩阵（A–M）',
    '',
    '| 场景 | 验证主题 | 用例数 | 通过 | 失败 | 状态 |',
    '|------|---------|-------|------|------|------|'
  ]
  for (const [k, s] of Object.entries(report.scenarios)) {
    lines.push(`| **${k}** | ${s.title} | ${s.total} | ${s.passed} | ${s.failed} | ${s.status === 'PASS' ? 'PASS' : 'FAIL'} |`)
  }
  lines.push('', '## 用例明细', '', '| 用例编号 | 场景 | 测试项 | 耗时(ms) | 结果 | 备注/错误 |', '|----------|------|--------|---------|------|-----------|')
  for (const c of report.cases) {
    const note = c.passed ? '通过（离线模拟）' : String(c.error || '').replace(/\r?\n/g, ' ').slice(0, 160)
    lines.push(`| ${c.id} | ${c.scenario} | ${c.title} | ${c.durationMs} | ${c.passed ? 'PASS' : 'FAIL'} | ${note} |`)
  }
  lines.push('')
  return lines.join('\n')
}

await main()
