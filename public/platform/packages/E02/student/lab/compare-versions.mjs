#!/usr/bin/env node
/**
 * E02《数据管理与数据库系统》版本对比与离线算术复核脚本
 * 验证口径：教学模拟 / 离线算术复核（不连接真实 SQL Server，不访问任何外部数据库）
 * 用途：逐行逐单元格比对 v1（09:10）、v2（09:15）、v3（09:18）三份 9 列（A-I）合成台账，
 *       严格校验 CSV 列序与 JSON columns 逐列一致，精确识别并发覆盖（丢失更新）、
 *       数据冗余不一致、越权改价与无留痕整行删除。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

function readJson(filename) {
  return JSON.parse(fs.readFileSync(path.join(__dirname, filename), 'utf8'))
}

function parseCsvWithHeaders(filename) {
  const raw = fs.readFileSync(path.join(__dirname, filename), 'utf8').trim()
  const lines = raw.split(/\r?\n/)
  const headers = lines[0].split(',')
  const rows = lines.slice(1).map((line, index) => {
    const values = line.split(',')
    const row = { rowNumber: index + 2 }
    headers.forEach((h, i) => {
      const val = values[i] ?? ''
      row[h] = (h === 'qty_boxes' || h === 'unit_price_yuan') ? Number(val) : val
    })
    return row
  })
  return { headers, rows }
}

const COL_MAP = {
  record_hint: 'A',
  coop_name: 'B',
  coop_phone: 'C',
  item_name: 'D',
  qty_boxes: 'E',
  receiver_name: 'F',
  shipping_address: 'G',
  unit_price_yuan: 'H',
  note: 'I',
}

export function compareE02Versions() {
  const v1 = readJson('v1_原始台账.json')
  const v2 = readJson('v2_合作社改地址.json')
  const v3 = readJson('v3_仓库改数量_最终版.json')

  const expectedHeaders = v1.columns.map((c) => c.key)
  const expectedColLetters = v1.columns.map((c) => c.col)

  // 校验三份 CSV 表头列序与 JSON columns（9 列 A–I）逐列一致，且行内容完全一致
  const csvChecks = [
    ['v1', v1.rows, parseCsvWithHeaders('v1_原始台账.csv')],
    ['v2', v2.rows, parseCsvWithHeaders('v2_合作社改地址.csv')],
    ['v3', v3.rows, parseCsvWithHeaders('v3_仓库改数量_最终版.csv')],
  ]
  const csvMismatches = []
  if (JSON.stringify(expectedHeaders) !== JSON.stringify(Object.keys(COL_MAP))) {
    csvMismatches.push(`v1.json columns 与 COL_MAP 不一致: ${expectedHeaders.join(',')}`)
  }
  if (JSON.stringify(expectedColLetters) !== JSON.stringify(Object.values(COL_MAP))) {
    csvMismatches.push(`v1.json 列标不是 A-I: ${expectedColLetters.join(',')}`)
  }
  for (const [ver, jsonRows, csvParsed] of csvChecks) {
    if (JSON.stringify(csvParsed.headers) !== JSON.stringify(expectedHeaders)) {
      csvMismatches.push(
        `${ver}: CSV 表头列序与 JSON columns 不一致 (csv=${csvParsed.headers.join(',')} vs json=${expectedHeaders.join(',')})`
      )
      continue
    }
    if (jsonRows.length !== csvParsed.rows.length) {
      csvMismatches.push(`${ver}: 行数不一致 (json=${jsonRows.length}, csv=${csvParsed.rows.length})`)
      continue
    }
    for (let i = 0; i < jsonRows.length; i++) {
      for (const key of expectedHeaders) {
        if (String(jsonRows[i][key]) !== String(csvParsed.rows[i][key])) {
          csvMismatches.push(`${ver}[${i}].${key}: json=${jsonRows[i][key]} vs csv=${csvParsed.rows[i][key]}`)
        }
      }
    }
  }

  const indexById = (rows) => new Map(rows.map((r) => [r.record_id, r]))
  const m1 = indexById(v1.rows)
  const m2 = indexById(v2.rows)
  const m3 = indexById(v3.rows)

  const recordIds = [...new Set([...m1.keys(), ...m2.keys(), ...m3.keys()])]
  const diffs = []
  const findings = {
    lostUpdates: [],
    redundancyConflicts: [],
    permissionViolations: [],
    deletedRows: [],
    businessConfirmNeeded: [],
  }

  for (const rid of recordIds) {
    const r1 = m1.get(rid) ?? null
    const r2 = m2.get(rid) ?? null
    const r3 = m3.get(rid) ?? null

    if (r1 && !r3) {
      findings.deletedRows.push({
        record_id: rid,
        rowNumber: r1.rowNumber,
        range: `A${r1.rowNumber}:I${r1.rowNumber}`,
        lostSummary: `${r1.coop_name} / ${r1.item_name} / ${r1.qty_boxes}箱 / ${r1.receiver_name}`,
        version: 'v3 (09:18)',
      })
      continue
    }

    for (const [field, col] of Object.entries(COL_MAP)) {
      const val1 = r1 ? r1[field] : null
      const val2 = r2 ? r2[field] : null
      const val3 = r3 ? r3[field] : null
      if (val1 !== val2 || val1 !== val3 || val2 !== val3) {
        const cell = `${col}${r1?.rowNumber ?? r2?.rowNumber ?? r3?.rowNumber}`
        diffs.push({ record_id: rid, cell, field, v1: val1, v2: val2, v3: val3 })

        if (val2 !== val1 && val3 === val1 && field === 'shipping_address') {
          findings.lostUpdates.push({
            record_id: rid,
            cell,
            field,
            keptIfUseV3: val3,
            lostFromV2: val2,
            explanation: 'v3(09:18)基于v1(09:10)保存，覆盖丢失了v2(09:15)更新的新收货地址。',
          })
        }
        if (field === 'unit_price_yuan' && val3 !== val1) {
          findings.permissionViolations.push({
            record_id: rid,
            cell,
            field,
            before: val1,
            after: val3,
            editor: v3.editor,
            explanation: '仓库岗位无权变更商品成交单价（¥58 -> ¥50），共享 Excel 缺少列级权限拦截。',
          })
        }
      }
    }
  }

  const phoneByCoopV2 = new Map()
  for (const row of v2.rows) {
    const set = phoneByCoopV2.get(row.coop_name) ?? new Set()
    set.add(row.coop_phone)
    phoneByCoopV2.set(row.coop_name, set)
  }
  for (const [coop, phones] of phoneByCoopV2.entries()) {
    if (phones.size > 1) {
      findings.redundancyConflicts.push({
        version: 'v2 (09:15)',
        coop_name: coop,
        phones: [...phones],
        cells: ['C2', 'C3'],
        explanation: '合作社信息在每条订单行重复冗余存储，只修改 C3 未同步 C2 造成更新不一致。',
      })
    }
  }

  findings.businessConfirmNeeded = [
    {
      item: 'R01 实发数量与接单数量差额（5 箱 vs 3 箱）',
      reason: 'v1/v2 为 5 箱，v3 为 3 箱且备注“本车已发完”，仍需合作社与仓库按共同单号核对是分车发货还是有两位陈老师。',
    },
    {
      item: '桥头合作社有效联系电话（模拟专线-0101 vs 模拟专线-0999）',
      reason: 'v2 中 C2 与 C3 电话冲突，须向合作社确认现用专线，并在拆表后只维护唯一一条合作社记录。',
    },
    {
      item: 'R01 成交单价（¥58/箱 vs ¥50/箱）',
      reason: 'v3 仓库误改为 50 元，须以运营/合作社确认的原成交价 ¥58/箱为准并禁止仓库修改单价列。',
    },
    {
      item: 'R02 林老师 2 箱黔阳冰糖橙礼盒待发草稿',
      reason: 'v3 整行误删，须从 v1/v2 核对恢复并与运营确认下午是否安排发货。',
    },
  ]

  const arithmeticSummary = {
    v1_total_yuan: v1.rows.reduce((sum, r) => sum + r.qty_boxes * r.unit_price_yuan, 0),
    v2_total_yuan: v2.rows.reduce((sum, r) => sum + r.qty_boxes * r.unit_price_yuan, 0),
    v3_total_yuan: v3.rows.reduce((sum, r) => sum + r.qty_boxes * r.unit_price_yuan, 0),
    v1_r01_yuan: 5 * 58,
    v3_r01_yuan: 3 * 50,
    v3_missing_r02_yuan: 2 * 52,
  }

  return {
    verificationMode: '教学模拟 / 离线算术复核',
    columnHeaders: expectedHeaders,
    timestamps: { v1: v1.savedAt, v2: v2.savedAt, v3: v3.savedAt },
    csvMismatches,
    diffs,
    findings,
    arithmeticSummary,
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const report = compareE02Versions()
  console.log(JSON.stringify(report, null, 2))
  if (report.csvMismatches.length > 0) {
    process.exitCode = 1
  }
}
