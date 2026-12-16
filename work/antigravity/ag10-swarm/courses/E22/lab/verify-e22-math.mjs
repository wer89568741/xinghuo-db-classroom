#!/usr/bin/env node
/**
 * E22《存储过程与触发器》离线算术与多行触发器模型复核脚本（零外部依赖）
 * 验证口径：沙盒实算（对齐 database/synthetic-datasets.json e22_proc_trigger_multi_row，严禁冒充 SQL Server 实测）
 *
 * 运行方式：node work/antigravity/ag09-swarm/courses/E22/lab/verify-e22-math.mjs
 */

import assert from 'node:assert/strict';

const PRODUCTS = {
  P1: { name: '黔阳冰糖橙', coopId: 'COOP_A', price: 59.0, initStock: 40 },
  P2: { name: '麻阳冰糖橙礼盒', coopId: 'COOP_B', price: 39.0, initStock: 60 },
};

const ORDER_O2201 = {
  orderId: 'O2201',
  customerId: 'C1',
  items: [
    { productId: 'P1', qty: 2, unitPrice: 59.0 },
    { productId: 'P2', qty: 3, unitPrice: 39.0 },
  ],
};

function runScenario(mode) {
  const stock = { P1: PRODUCTS.P1.initStock, P2: PRODUCTS.P2.initStock };
  const settlementByCoop = {};

  if (mode === 'double_deduction_bug') {
    // 存储过程扣一次 + 触发器再扣一次
    for (const item of ORDER_O2201.items) {
      stock[item.productId] -= item.qty;
      stock[item.productId] -= item.qty;
    }
  } else if (mode === 'scalar_trigger_first_row') {
    // 标量赋值仅捕获第一行 P1
    const first = ORDER_O2201.items[0];
    stock[first.productId] -= first.qty;
    const coop = PRODUCTS[first.productId].coopId;
    settlementByCoop[coop] = (settlementByCoop[coop] || 0) + first.qty * first.unitPrice;
  } else if (mode === 'scalar_trigger_last_row') {
    // 标量赋值仅捕获最后一行 P2
    const last = ORDER_O2201.items[ORDER_O2201.items.length - 1];
    stock[last.productId] -= last.qty;
    const coop = PRODUCTS[last.productId].coopId;
    settlementByCoop[coop] = (settlementByCoop[coop] || 0) + last.qty * last.unitPrice;
  } else if (mode === 'correct_single_deduct_and_set_trigger') {
    // 过程唯一扣减 + 集合触发器按 (OrderID, CoopID) 聚合写入 SettlementLog
    for (const item of ORDER_O2201.items) {
      stock[item.productId] -= item.qty;
      const coop = PRODUCTS[item.productId].coopId;
      settlementByCoop[coop] = (settlementByCoop[coop] || 0) + item.qty * item.unitPrice;
    }
  } else {
    throw new Error(`未知场景: ${mode}`);
  }

  const orderTotal = ORDER_O2201.items.reduce((s, x) => s + x.qty * x.unitPrice, 0);
  const settlementTotal = Object.values(settlementByCoop).reduce((s, v) => s + v, 0);
  return { mode, stock, orderTotal, settlementByCoop, settlementTotal };
}

const doubleBug = runScenario('double_deduction_bug');
assert.deepEqual(doubleBug.stock, { P1: 36, P2: 54 });

const scalarFirst = runScenario('scalar_trigger_first_row');
assert.deepEqual(scalarFirst.stock, { P1: 38, P2: 60 });
assert.equal(scalarFirst.settlementTotal, 118.0);

const scalarLast = runScenario('scalar_trigger_last_row');
assert.deepEqual(scalarLast.stock, { P1: 40, P2: 57 });
assert.equal(scalarLast.settlementTotal, 117.0);

const fixed = runScenario('correct_single_deduct_and_set_trigger');
assert.deepEqual(fixed.stock, { P1: 38, P2: 57 });
assert.equal(fixed.orderTotal, 235.0);
assert.deepEqual(fixed.settlementByCoop, { COOP_A: 118.0, COOP_B: 117.0 });
assert.equal(fixed.settlementTotal, 235.0);

// 100 箱双窗测试（掩盖 1 箱竞态）
const stock100AfterTwoOrders = 100 - 1 - 1;
assert.equal(stock100AfterTwoOrders, 98);

console.log(JSON.stringify({
  verificationLabel: '沙盒实算',
  note: 'O2201 四组算术对照及 100 箱余量全部闭合；SQL Server 语句级 inserted/OUTPUT/DDL 触发器实测仍标注为尚待机房验证。',
  doubleBug,
  scalarFirst,
  scalarLast,
  fixed,
  stock100AfterTwoOrders,
}, null, 2));
