#!/usr/bin/env node
/**
 * E03《数据模型、实体与联系》离线实体关系与历史成交价算术核验脚本
 * 验证口径：教学模拟 / 离线算术复核（纯离线 Node.js 计算，不连接真实 SQL Server）
 * 核验内容：
 *   1. 同名顾客区分（C1 vs C2 主码唯一性，K020/K022）
 *   2. 外码参照完整性（Orders.CustomerID -> Customer，OrderItem -> Orders & Product，K021/K023）
 *   3. 用户定义完整性（Quantity > 0, DealUnitPriceYuan > 0，K024）
 *   4. 商品今日涨价（55 -> 59）前后对比：历史成交价冻结（275+165=440）vs 错用现价回算（295+177=472，虚增32元）
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export function verifyE03Model() {
  const data = JSON.parse(fs.readFileSync(path.join(__dirname, 'paper-slips-raw.json'), 'utf8'))
  const { Customer, Product, Orders, OrderItem } = data.structuredEntities

  // 1. 实体完整性检验（主码非空且唯一）
  const checkPk = (rows, keyCols) => {
    const seen = new Set()
    for (const r of rows) {
      const vals = keyCols.map((k) => r[k])
      if (vals.some((v) => v === null || v === undefined || String(v).trim() === '')) {
        return { ok: false, reason: `主码含空值: ${keyCols.join('+')}` }
      }
      const sig = vals.join('|')
      if (seen.has(sig)) return { ok: false, reason: `主码重复: ${sig}` }
      seen.add(sig)
    }
    return { ok: true, count: rows.length }
  }

  const pkChecks = {
    Customer: checkPk(Customer, ['CustomerID']),
    Product: checkPk(Product, ['ProductID']),
    Orders: checkPk(Orders, ['OrderID']),
    OrderItem: checkPk(OrderItem, ['OrderID', 'ProductID']),
  }

  // 2. 参照完整性检验（外码必须命中父表主码）
  const customerIds = new Set(Customer.map((c) => c.CustomerID))
  const productMap = new Map(Product.map((p) => [p.ProductID, p]))
  const orderIds = new Set(Orders.map((o) => o.OrderID))

  const fkViolations = []
  for (const o of Orders) {
    if (!customerIds.has(o.CustomerID)) fkViolations.push(`Orders(${o.OrderID}).CustomerID=${o.CustomerID} 找不到顾客`)
  }
  for (const item of OrderItem) {
    if (!orderIds.has(item.OrderID)) fkViolations.push(`OrderItem.OrderID=${item.OrderID} 找不到订单`)
    if (!productMap.has(item.ProductID)) fkViolations.push(`OrderItem.ProductID=${item.ProductID} 找不到商品`)
  }

  // 3. 用户定义完整性检验（数量>0 且 单价>0）
  const domainViolations = []
  for (const item of OrderItem) {
    if (!(item.Quantity > 0)) domainViolations.push(`OrderItem(${item.OrderID},${item.ProductID}) 数量非法: ${item.Quantity}`)
    if (!(item.DealUnitPriceYuan > 0)) domainViolations.push(`OrderItem(${item.OrderID},${item.ProductID}) 成交价非法: ${item.DealUnitPriceYuan}`)
  }

  // 4. 历史成交价冻结 vs 今日现价误算对照
  const orderComparisons = OrderItem.map((item) => {
    const prod = productMap.get(item.ProductID)
    const historicalTotal = item.Quantity * item.DealUnitPriceYuan
    const wrongCurrentTotal = item.Quantity * prod.CurrentCatalogPriceYuan
    return {
      orderId: item.OrderID,
      productId: item.ProductID,
      quantity: item.Quantity,
      dealUnitPrice: item.DealUnitPriceYuan,
      currentCatalogPrice: prod.CurrentCatalogPriceYuan,
      historicalTotal,
      wrongCurrentTotal,
      overchargeDelta: wrongCurrentTotal - historicalTotal,
    }
  })

  const sumHistorical = orderComparisons.reduce((s, r) => s + r.historicalTotal, 0)
  const sumWrongCurrent = orderComparisons.reduce((s, r) => s + r.wrongCurrentTotal, 0)

  // 5. 同名冲突反例模拟：若只按“陈老师”作为键会导致两位不同顾客碰撞
  const homonymGroups = Customer.reduce((acc, c) => {
    const shortName = c.CustomerName.includes('陈老师') ? '陈老师' : c.CustomerName
    acc[shortName] = (acc[shortName] || 0) + 1
    return acc
  }, {})

  return {
    verificationMode: '教学模拟 / 离线算术复核',
    pkChecks,
    fkViolations,
    domainViolations,
    homonymCollisionDemo: {
      sharedShortName: '陈老师',
      distinctCustomersWithSameShortName: homonymGroups['陈老师'] || 0,
      conclusion: '同一称呼对应两位不同收货地址的顾客，证明姓名不能充当主码，必须使用 CustomerID（C1 / C2）。',
    },
    priceFreezeCheck: {
      perOrder: orderComparisons,
      sumHistoricalYuan: sumHistorical,
      sumWrongCurrentYuan: sumWrongCurrent,
      totalOverchargeIfNotFrozen: sumWrongCurrent - sumHistorical,
    },
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const report = verifyE03Model()
  console.log(JSON.stringify(report, null, 2))
  const pkAllOk = Object.values(report.pkChecks).every((p) => p.ok)
  if (!pkAllOk || report.fkViolations.length > 0 || report.domainViolations.length > 0) {
    process.exitCode = 1
  }
}
