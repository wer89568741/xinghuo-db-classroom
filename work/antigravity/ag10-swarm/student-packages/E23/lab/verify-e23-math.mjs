#!/usr/bin/env node
/**
 * E23《事务与并发控制》离线业务算术与并发模型复核脚本（零外部依赖）
 * 验证口径：沙盒实算 / 教学模拟模型核对（严禁冒充 SQL Server 正式实测）
 *
 * 运行方式：node work/antigravity/ag09-swarm/courses/E23/lab/verify-e23-math.mjs
 */

import assert from 'node:assert/strict';

// 1. 复算场景一：最后一箱（初始库存 1 箱）三种并发写法
function simulateLastBox(mode) {
  const db = { stock: 1, orders: [], notices: [] };
  const s1 = { read: null, rowcount: 0, committed: false };
  const s2 = { read: null, rowcount: 0, committed: false };

  if (mode === 'unsafe_read_then_update') {
    // S1、S2 并发读到旧快照 1
    s1.read = db.stock;
    s2.read = db.stock;
    // S1 写 0 并提交
    db.stock = s1.read - 1;
    assert(db.stock >= 0, 'CHECK (Stock >= 0) 未拦截 S1');
    s1.rowcount = 1;
    db.orders.push({ orderId: 'O23002', customerId: 'C1', qty: 1 });
    s1.committed = true;
    db.notices.push({ customerId: 'C1', status: 'success' });
    // S2 仍按旧读数 1 算得 0 覆写并提交（丢失修改）
    db.stock = s2.read - 1;
    assert(db.stock >= 0, 'CHECK (Stock >= 0) 未拦截 S2');
    s2.rowcount = 1;
    db.orders.push({ orderId: 'O23003', customerId: 'C2', qty: 1 });
    s2.committed = true;
    db.notices.push({ customerId: 'C2', status: 'success' });
  } else if (mode === 'guarded_conditional_update') {
    // S1 原子条件扣减：WHERE Stock >= 1
    if (db.stock >= 1) {
      db.stock -= 1;
      s1.rowcount = 1;
      db.orders.push({ orderId: 'O23002', customerId: 'C1', qty: 1 });
      s1.committed = true;
      db.notices.push({ customerId: 'C1', status: 'success' });
    }
    // S2 等待 S1 释放 X 锁后重新评估 WHERE Stock >= 1
    if (db.stock >= 1) {
      db.stock -= 1;
      s2.rowcount = 1;
      db.orders.push({ orderId: 'O23003', customerId: 'C2', qty: 1 });
      s2.committed = true;
      db.notices.push({ customerId: 'C2', status: 'success' });
    } else {
      s2.rowcount = 0;
      s2.committed = false;
    }
  } else if (mode === 'lock_before_read_updlock') {
    // S1 先加 UPDLOCK 读 1 -> 扣减 -> 提交
    s1.read = db.stock;
    if (s1.read >= 1) {
      db.stock -= 1;
      s1.rowcount = 1;
      db.orders.push({ orderId: 'O23002', customerId: 'C1', qty: 1 });
      s1.committed = true;
      db.notices.push({ customerId: 'C1', status: 'success' });
    }
    // S2 获得 UPDLOCK 后读到 0 -> 回滚
    s2.read = db.stock;
    s2.rowcount = 0;
    s2.committed = false;
  } else {
    throw new Error(`未知模拟模式: ${mode}`);
  }

  return {
    mode,
    finalStock: db.stock,
    successOrders: db.orders.length,
    noticesSent: db.notices.length,
    oversoldQty: Math.max(0, db.orders.length - 1),
    s1Rowcount: s1.rowcount,
    s2Rowcount: s2.rowcount,
  };
}

// 2. 复算场景二：统一并发起点（库存 5 箱、起始订单 4 笔）与四种隔离级别防护矩阵（AG10-P1-007）
const unifiedBaseline = {
  p1Stock: 5,
  p2Stock: 5,
  initialOrderIds: ['O23001', 'O23011', 'O23012', 'O23013'],
};
function simulateIsolationResetAndPhantom() {
  let stock = 1;
  let orders = ['O23001', 'O23002', 'O23003', 'O23901'];
  // 模拟 04 安全复位：删除非基线单、补齐 4 笔基线订单、恢复 P1=5 箱
  orders = orders.filter((id) => unifiedBaseline.initialOrderIds.includes(id));
  for (const id of unifiedBaseline.initialOrderIds) {
    if (!orders.includes(id)) orders.push(id);
  }
  stock = unifiedBaseline.p1Stock;
  const beforeCount = orders.length;
  // 模拟幻读实验：会话 A 插入 O23901 后观察 4 笔变 5 笔
  orders.push('O23901');
  const afterPhantomCount = orders.length;
  return { resetStock: stock, beforeCount, afterPhantomCount };
}
const isolationCheck = simulateIsolationResetAndPhantom();
assert.equal(isolationCheck.resetStock, 5);
assert.equal(isolationCheck.beforeCount, 4);
assert.equal(isolationCheck.afterPhantomCount, 5);

const isolationMatrix = {
  READ_UNCOMMITTED: { dirtyRead: true, nonRepeatableRead: true, phantomRead: true },
  READ_COMMITTED: { dirtyRead: false, nonRepeatableRead: true, phantomRead: true },
  REPEATABLE_READ: { dirtyRead: false, nonRepeatableRead: false, phantomRead: true },
  SERIALIZABLE: { dirtyRead: false, nonRepeatableRead: false, phantomRead: false },
};

// 3. 复算场景三：死锁独立初态（P1=5, P2=5）
function simulateDeadlock(orderedLock) {
  const stock = { P1: 5, P2: 5 };
  if (!orderedLock) {
    // 相反加锁顺序：S1(P1->P2) vs S2(P2->P1) -> 检测环路，回滚 S2，S1 提交
    stock.P1 -= 1;
    stock.P2 -= 1;
    return { deadlockTriggered: true, errorCode: 1205, victim: 'S2', finalStock: stock, committedSessions: 1 };
  }
  // 统一升序 P1 -> P2：S1 提交后 S2 顺序提交
  stock.P1 -= 1;
  stock.P2 -= 1;
  stock.P1 -= 1;
  stock.P2 -= 1;
  return { deadlockTriggered: false, errorCode: null, victim: null, finalStock: stock, committedSessions: 2 };
}

// 执行断言校验
const unsafe = simulateLastBox('unsafe_read_then_update');
assert.equal(unsafe.finalStock, 0);
assert.equal(unsafe.successOrders, 2);
assert.equal(unsafe.noticesSent, 2);
assert.equal(unsafe.oversoldQty, 1);

const guarded = simulateLastBox('guarded_conditional_update');
assert.equal(guarded.finalStock, 0);
assert.equal(guarded.successOrders, 1);
assert.equal(guarded.noticesSent, 1);
assert.equal(guarded.oversoldQty, 0);
assert.equal(guarded.s1Rowcount, 1);
assert.equal(guarded.s2Rowcount, 0);

const updlock = simulateLastBox('lock_before_read_updlock');
assert.equal(updlock.finalStock, 0);
assert.equal(updlock.successOrders, 1);
assert.equal(updlock.oversoldQty, 0);

assert.equal(isolationMatrix.READ_UNCOMMITTED.dirtyRead, true);
assert.equal(isolationMatrix.READ_COMMITTED.dirtyRead, false);
assert.equal(isolationMatrix.READ_COMMITTED.nonRepeatableRead, true);
assert.equal(isolationMatrix.REPEATABLE_READ.nonRepeatableRead, false);
assert.equal(isolationMatrix.REPEATABLE_READ.phantomRead, true);
assert.equal(isolationMatrix.SERIALIZABLE.phantomRead, false);

const dlFail = simulateDeadlock(false);
assert.equal(dlFail.deadlockTriggered, true);
assert.equal(dlFail.errorCode, 1205);
assert.deepEqual(dlFail.finalStock, { P1: 4, P2: 4 });

const dlFixed = simulateDeadlock(true);
assert.equal(dlFixed.deadlockTriggered, false);
assert.deepEqual(dlFixed.finalStock, { P1: 3, P2: 3 });

console.log(JSON.stringify({
  verificationLabel: '沙盒实算',
  note: '离线并发模型算术复核通过；真实双会话阻塞与 SQL Server 1205 报错仍标注为尚待机房验证。',
  lastBoxModes: { unsafe, guarded, updlock },
  isolationMatrix,
  deadlock: { dlFail, dlFixed },
}, null, 2));
