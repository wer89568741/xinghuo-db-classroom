#!/usr/bin/env node
/**
 * E04 关系模式静态语法核对与混合订单教学模拟验算脚本（零外部依赖）
 * 验证口径：静态语法核对 + 教学模拟（绝不连接真实 SQL Server）
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const sample = JSON.parse(fs.readFileSync(path.join(__dirname, 'mixed-order-sample.json'), 'utf8'));
const schemas = JSON.parse(fs.readFileSync(path.join(__dirname, 'correct-relation-schemas.json'), 'utf8'));

function assert(cond, msg) {
  if (!cond) {
    throw new Error(`[E04-LAB-CHECK FAIL] ${msg}`);
  }
}

// 1. 核对五表结构完整性与复合主码、外码参照闭合
const tableMap = new Map(schemas.schemas.map((s) => [s.tableName, s]));
const expectedTables = ['Cooperative', 'Product', 'Customer', 'Orders', 'OrderItem'];
assert(tableMap.size === 5, `期望 5 张关系表，实际 ${tableMap.size}`);
for (const name of expectedTables) {
  assert(tableMap.has(name), `缺少关系表 ${name}`);
}

const orderItemSchema = tableMap.get('OrderItem');
assert(
  JSON.stringify(orderItemSchema.primaryKey) === JSON.stringify(['OrderID', 'ProductID']),
  'OrderItem 主码必须为复合主码 (OrderID, ProductID)'
);
const orderItemColNames = orderItemSchema.columns.map((c) => c.name);
assert(orderItemColNames.includes('Quantity') && orderItemColNames.includes('UnitPrice'), 'OrderItem 必须包含 Quantity 与 UnitPrice');

let fkTotal = 0;
for (const tbl of schemas.schemas) {
  for (const fk of tbl.foreignKeys) {
    fkTotal += 1;
    const parent = tableMap.get(fk.refTable);
    assert(parent, `外码 ${tbl.tableName}.${fk.column} 参照的父表 ${fk.refTable} 不存在`);
    assert(
      parent.primaryKey.includes(fk.refColumn),
      `外码 ${tbl.tableName}.${fk.column} 参照列 ${fk.refTable}.${fk.refColumn} 不是父表主码`
    );
  }
}
assert(fkTotal === 4, `期望 4 条外码参照，实际 ${fkTotal}`);

// 2. 核对样本数据的主码唯一性与外码参照完整性
const coopIds = new Set(sample.cooperatives.map((c) => c.CoopID));
const productMap = new Map(sample.products.map((p) => [p.ProductID, p]));
const customerIds = new Set(sample.customers.map((c) => c.CustomerID));
const orderMap = new Map(sample.orders.map((o) => [o.OrderID, o]));

assert(coopIds.size === sample.cooperatives.length, 'Cooperative 主码存在重复');
assert(productMap.size === sample.products.length, 'Product 主码存在重复');
assert(customerIds.size === sample.customers.length, 'Customer 主码存在重复');
assert(orderMap.size === sample.orders.length, 'Orders 主码存在重复');

for (const p of sample.products) {
  assert(coopIds.has(p.CoopID), `Product.${p.ProductID} 外码 CoopID=${p.CoopID} 参照断裂`);
}
for (const o of sample.orders) {
  assert(customerIds.has(o.CustomerID), `Orders.${o.OrderID} 外码 CustomerID=${o.CustomerID} 参照断裂`);
}

const itemPkSet = new Set();
for (const item of sample.orderItems) {
  const pkKey = `${item.OrderID}::${item.ProductID}`;
  assert(!itemPkSet.has(pkKey), `OrderItem 复合主码重复: ${pkKey}`);
  itemPkSet.add(pkKey);
  assert(orderMap.has(item.OrderID), `OrderItem 外码 OrderID=${item.OrderID} 参照断裂`);
  assert(productMap.has(item.ProductID), `OrderItem 外码 ProductID=${item.ProductID} 参照断裂`);
  assert(item.Quantity * item.UnitPrice === item.LineAmount, `明细 ${pkKey} 行金额计算不符`);
}

// 3. 独立复算一单多品（O0401）、现价误算对照、一品多单（P1）及多批发货求和
const o0401Items = sample.orderItems.filter((i) => i.OrderID === 'O0401');
const o0401Historical = o0401Items.reduce((s, i) => s + i.Quantity * i.UnitPrice, 0);
const o0401WrongCurrent = o0401Items.reduce((s, i) => s + i.Quantity * productMap.get(i.ProductID).CurrentPrice, 0);
const o0401Coops = new Set(o0401Items.map((i) => productMap.get(i.ProductID).CoopID));

assert(o0401Items.length === 2, 'O0401 应包含 2 种商品');
assert(o0401Coops.size === 2, 'O0401 应横跨 2 家合作社');
assert(o0401Historical === 371, `O0401 历史成交总额应为 371，实际 ${o0401Historical}`);
assert(o0401WrongCurrent === 391, `O0401 按现价误算应为 391，实际 ${o0401WrongCurrent}`);

const o0402Items = sample.orderItems.filter((i) => i.OrderID === 'O0402');
const o0402Historical = o0402Items.reduce((s, i) => s + i.Quantity * i.UnitPrice, 0);
assert(o0402Historical === 216, `O0402 历史成交总额应为 216，实际 ${o0402Historical}`);

const p1Items = sample.orderItems.filter((i) => i.ProductID === 'P1');
const p1TotalBoxes = p1Items.reduce((s, i) => s + i.Quantity, 0);
assert(p1Items.length === 2, 'P1 应出现在 2 笔订单中（验证一品多单）');
assert(p1TotalBoxes === 8, `P1 累计订购应为 8 箱，实际 ${p1TotalBoxes}`);

const batchSum = sample.outOfScopeExtension.shipmentBatches.reduce((s, b) => s + b.ShippedQty, 0);
assert(batchSum === sample.outOfScopeExtension.targetOrderItem.OrderedBoxes, '多批发货分车箱数之和应等于订购 5 箱');

console.log(
  `[E04-LAB-CHECK PASS] 5表关系模式与4条外码闭合 | O0401=${o0401Historical}元(现价误算${o0401WrongCurrent}元, 跨${o0401Coops.size}社) | O0402=${o0402Historical}元 | P1跨${p1Items.length}单共${p1TotalBoxes}箱 | 分批发货3+2=${batchSum}箱（口径：静态语法核对+教学模拟）`
);
