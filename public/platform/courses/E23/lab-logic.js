/**
 * E23《事务与并发控制》（最后一箱冰糖橙 · 工单 T09）
 * 统一单课动态计算与双会话并发事务状态机（纯 ESM，零 DOM 依赖，Node/浏览器双端可运行）
 * 遵循 LESSON_CONTRACT_V1 §3 契约；所有计算均按输入动态重算，绝无硬编码固定成功。
 */

const BASELINE_ORDER_IDS = ['O23001', 'O23011', 'O23012', 'O23013'];
const ISOLATION_LEVELS = [
  'READ UNCOMMITTED',
  'READ COMMITTED',
  'REPEATABLE READ',
  'SERIALIZABLE',
];

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function createEmptySession(id, isolationLevel = 'READ COMMITTED', lockTimeoutMs = 5000) {
  return {
    id,
    inTx: false,
    isolationLevel,
    lockTimeoutMs,
    status: 'idle', // idle | active | blocked | committed | rolled_back | timeout_exited | deadlock_victim
    blockedBy: null, // { holder, resource, requestedLock, pendingOp }
    locksHeld: [], // [{ resource, mode: 'S'|'U'|'X'|'RANGE_S' }]
    cachedRead: {},
    lastRowcount: 0,
    pendingWrites: [], // [{ productId, qty, nextStock, isUnsafeOverwrite }]
    pendingOrders: [], // [{ orderId, customerId, productId, qty }]
    readHistory: [],
  };
}

function createBaseOrders() {
  return [
    { orderId: 'O23001', customerId: 'C3', productId: 'P4', qty: 2, period: '2026-12', coopId: 'COOP_C', status: '已支付' },
    { orderId: 'O23011', customerId: 'C4', productId: 'P1', qty: 1, period: '2026-12', coopId: 'COOP_A', status: '已支付' },
    { orderId: 'O23012', customerId: 'C5', productId: 'P2', qty: 1, period: '2026-12', coopId: 'COOP_B', status: '已支付' },
    { orderId: 'O23013', customerId: 'C6', productId: 'P1', qty: 1, period: '2026-12', coopId: 'COOP_A', status: '已支付' },
  ];
}

function createInitialState({
  scenario = 'last_box',
  branch = 'live_incident',
  p1Stock,
  p2Stock = 5,
  lockTimeoutMs = 5000,
} = {}) {
  const resolvedP1 = Number.isFinite(p1Stock) ? p1Stock : (scenario === 'last_box' ? 1 : 5);
  return {
    episodeId: 'E23',
    scenario, // last_box | isolation | deadlock
    branch, // proactive_rehearsal | live_incident
    verificationLabel: '沙盒实算',
    liveSqlStatus: '适用真实 SQL，隔离实库待验证',
    initialSnapshot: {
      P1: resolvedP1,
      P2: p2Stock,
      ordersCount: BASELINE_ORDER_IDS.length,
    },
    db: {
      products: {
        P1: { productId: 'P1', name: '黔阳冰糖橙', coopId: 'COOP_A', stock: resolvedP1 },
        P2: { productId: 'P2', name: '翠冠梨', coopId: 'COOP_B', stock: p2Stock },
      },
      orders: createBaseOrders(),
      p1RushOrders: [], // 本轮 P1 抢购新增成功单
      notices: [], // 已发送给顾客的成功通知
    },
    sessions: {
      A: createEmptySession('A', 'READ COMMITTED', lockTimeoutMs),
      B: createEmptySession('B', 'READ COMMITTED', lockTimeoutMs),
    },
    timeline: [],
    metrics: {
      oversoldReproduced: false,
      conditionalFixVerified: false,
      timeoutOrReleaseVerified: false,
      isolationLevelsTested: [],
      deadlockReproduced: false,
      deadlockFixed: false,
    },
    pluginTrace: {
      begunSessions: [],
      testedIsolations: [],
      sawDeduct: false,
      sawLockBlocking: false,
      sawDirtyRead: false,
      sawDeadlock1205: false,
      sawGuardedReject: false,
      sawOversold: false,
      sawCommit: false,
      sawRollbackOrRelease: false,
      sawTimeoutExit: false,
      lastCommittedStock: resolvedP1,
      lastCommittedOrders: BASELINE_ORDER_IDS.length,
      observedActions: [],
    },
    evidence: {},
  };
}

function getOtherSessionId(sid) {
  return sid === 'A' ? 'B' : 'A';
}

function locksConflict(heldMode, requestedMode) {
  // SQL Server 行级锁相容矩阵简化：
  // S 与 S/U 相容，与 X 冲突；U 与 S 相容，与 U/X 冲突；X 与任意锁冲突；RANGE_S 阻止 INSERT/X
  if (heldMode === 'X' || requestedMode === 'X') return true;
  if (heldMode === 'U' && (requestedMode === 'U' || requestedMode === 'X')) return true;
  if (heldMode === 'RANGE_S' && (requestedMode === 'INSERT' || requestedMode === 'X')) return true;
  if (requestedMode === 'RANGE_S' && (heldMode === 'INSERT' || heldMode === 'X')) return true;
  return false;
}

function findConflictingHolder(state, sid, resource, requestedMode) {
  const otherId = getOtherSessionId(sid);
  const other = state.sessions[otherId];
  for (const lock of other.locksHeld) {
    if (lock.resource === resource && locksConflict(lock.mode, requestedMode)) {
      return { holder: otherId, heldMode: lock.mode, resource };
    }
  }
  return null;
}

function grantLock(session, resource, mode) {
  const existing = session.locksHeld.find((l) => l.resource === resource);
  if (!existing) {
    session.locksHeld.push({ resource, mode });
    return;
  }
  // 锁升级：S -> U -> X
  const rank = { S: 1, RANGE_S: 2, U: 3, INSERT: 3, X: 4 };
  if ((rank[mode] || 0) > (rank[existing.mode] || 0)) {
    existing.mode = mode;
  }
}

function getEffectiveStockForSession(state, sid, productId) {
  const session = state.sessions[sid];
  const other = state.sessions[getOtherSessionId(sid)];
  // 先看本会话未提交写
  const ownWrite = [...session.pendingWrites].reverse().find((w) => w.productId === productId);
  if (ownWrite) return ownWrite.nextStock;
  // 若本会话为 READ UNCOMMITTED，可读到对方未提交的脏数据
  if (session.isolationLevel === 'READ UNCOMMITTED') {
    const dirtyWrite = [...other.pendingWrites].reverse().find((w) => w.productId === productId);
    if (dirtyWrite) return dirtyWrite.nextStock;
  }
  return state.db.products[productId]?.stock ?? 0;
}

function getEffectiveOrdersCountForSession(state, sid) {
  const session = state.sessions[sid];
  const other = state.sessions[getOtherSessionId(sid)];
  let count = state.db.orders.length + session.pendingOrders.length;
  if (session.isolationLevel === 'READ UNCOMMITTED') {
    count += other.pendingOrders.length;
  }
  return count;
}

function recordTimeline(state, entry) {
  state.timeline.push({
    step: state.timeline.length + 1,
    ...entry,
  });
}

function executeStepTx(state, input) {
  const sid = input.session === 'B' ? 'B' : 'A';
  const otherId = getOtherSessionId(sid);
  const session = state.sessions[sid];
  const other = state.sessions[otherId];
  const op = String(input.op || '').toUpperCase();
  const productId = input.productId || 'P1';
  const qty = Number.isFinite(Number(input.qty)) ? Number(input.qty) : 1;

  if (!['BEGIN_TRAN', 'COMMIT', 'ROLLBACK'].includes(op) && session.status === 'blocked') {
    return {
      ok: false,
      errors: [{
        code: 'E23_SESSION_BLOCKED',
        message: `会话 ${sid} 当前正被会话 ${session.blockedBy?.holder} 阻塞在资源 ${session.blockedBy?.resource} 上，无法继续执行新语句。`,
        hint: '请先在持锁会话执行 COMMIT/ROLLBACK，或对阻塞会话执行“超时退出 / 释放自有会话”。',
      }],
    };
  }

  if (op === 'BEGIN_TRAN') {
    session.inTx = true;
    session.status = 'active';
    session.blockedBy = null;
    session.lastRowcount = 0;
    recordTimeline(state, {
      session: sid,
      op,
      sql: 'BEGIN TRANSACTION;',
      lockState: `会话 ${sid} 开启显式事务（隔离级别：${session.isolationLevel}）`,
      status: 'active',
    });
    return { ok: true, businessMessage: `会话 ${sid} 已开启显式事务（${session.isolationLevel}）。` };
  }

  if (op === 'SELECT_STOCK') {
    if (!state.db.products[productId]) {
      return {
        ok: false,
        errors: [{ code: 'E23_UNKNOWN_PRODUCT', message: `未找到商品 ${productId}`, hint: '请使用 P1 或 P2。' }],
      };
    }
    const useUpdlock = Boolean(input.updlock);
    const reqMode = useUpdlock
      ? 'U'
      : (session.isolationLevel === 'READ UNCOMMITTED' ? null : 'S');

    if (reqMode) {
      const conflict = findConflictingHolder(state, sid, productId, reqMode);
      if (conflict) {
        // 检测死锁
        if (other.status === 'blocked' && other.blockedBy?.holder === sid) {
          return triggerDeadlockResolution(state, sid, productId, `SELECT Stock FROM dbo.Product WHERE ProductID='${productId}'`);
        }
        session.status = 'blocked';
        session.blockedBy = {
          holder: conflict.holder,
          resource: productId,
          requestedLock: reqMode,
          pendingOp: { op, productId, qty, updlock: useUpdlock },
        };
        recordTimeline(state, {
          session: sid,
          op,
          sql: useUpdlock
            ? `SELECT Stock FROM dbo.Product WITH (UPDLOCK, ROWLOCK) WHERE ProductID = '${productId}';`
            : `SELECT Stock FROM dbo.Product WHERE ProductID = '${productId}';`,
          lockState: `请求 ${productId} ${reqMode} 锁，被会话 ${conflict.holder}（持 ${conflict.heldMode} 锁）阻塞等待`,
          status: 'blocked',
        });
        return {
          ok: true,
          blocked: true,
          businessMessage: `会话 ${sid} 在读取 ${productId} 时被会话 ${conflict.holder} 阻塞（可等待对方提交/回滚，或触发超时退出/释放会话）。`,
        };
      }
      if (useUpdlock || session.isolationLevel === 'REPEATABLE READ' || session.isolationLevel === 'SERIALIZABLE') {
        grantLock(session, productId, reqMode);
      }
    }

    const stockRead = getEffectiveStockForSession(state, sid, productId);
    const isDirty = session.isolationLevel === 'READ UNCOMMITTED'
      && other.pendingWrites.some((w) => w.productId === productId);
    session.cachedRead[productId] = stockRead;
    session.lastRowcount = 1;
    session.readHistory.push({ kind: 'stock', productId, value: stockRead, isDirty });

    recordTimeline(state, {
      session: sid,
      op,
      sql: useUpdlock
        ? `SELECT Stock FROM dbo.Product WITH (UPDLOCK, ROWLOCK) WHERE ProductID = '${productId}';`
        : `SELECT Stock FROM dbo.Product WHERE ProductID = '${productId}';`,
      stockRead,
      rowcount: 1,
      isDirty,
      lockState: reqMode
        ? (useUpdlock
          ? `获得 ${productId} 更新锁（U 锁），读到 Stock=${stockRead}`
          : (session.isolationLevel === 'READ COMMITTED'
            ? `短暂申请并释放 ${productId} S 锁，读到已提交 Stock=${stockRead}`
            : `持有 ${productId} S 锁至事务结束，读到 Stock=${stockRead}`))
        : `READ UNCOMMITTED 无锁读取 Stock=${stockRead}${isDirty ? '（脏读未提交数据！）' : ''}`,
      status: 'active',
    });

    if (isDirty) {
      return {
        ok: false,
        errors: [{
          code: 'E23_DIRTY_READ',
          message: `会话 ${sid} 在 READ UNCOMMITTED 下发生了脏读：读到会话 ${otherId} 未提交的 ${productId} 库存 ${stockRead}。`,
          hint: '将隔离级别提升至 READ COMMITTED（SQL Server 默认）即可杜绝脏读。',
        }],
        outputs: { stockRead, isDirty: true },
      };
    }

    return {
      ok: true,
      outputs: { stockRead, isDirty: false },
      businessMessage: `会话 ${sid} 读取 ${productId} 库存为 ${stockRead} 箱。`,
    };
  }

  if (op === 'SELECT_ORDERS_COUNT') {
    const reqMode = session.isolationLevel === 'SERIALIZABLE'
      ? 'RANGE_S'
      : (session.isolationLevel === 'READ UNCOMMITTED' ? null : 'S');
    if (reqMode) {
      const conflict = findConflictingHolder(state, sid, 'ORDERS_RANGE', reqMode);
      if (conflict) {
        session.status = 'blocked';
        session.blockedBy = {
          holder: conflict.holder,
          resource: 'ORDERS_RANGE',
          requestedLock: reqMode,
          pendingOp: { op },
        };
        recordTimeline(state, {
          session: sid,
          op,
          sql: 'SELECT COUNT(*) AS OrderCount FROM dbo.Orders;',
          lockState: `请求 ORDERS_RANGE ${reqMode} 锁，被会话 ${conflict.holder} 阻塞`,
          status: 'blocked',
        });
        return { ok: true, blocked: true, businessMessage: `会话 ${sid} 统计订单数时被阻塞。` };
      }
      if (session.isolationLevel === 'SERIALIZABLE') {
        grantLock(session, 'ORDERS_RANGE', 'RANGE_S');
      }
    }

    const orderCount = getEffectiveOrdersCountForSession(state, sid);
    const isDirty = session.isolationLevel === 'READ UNCOMMITTED' && other.pendingOrders.length > 0;
    session.readHistory.push({ kind: 'orders_count', value: orderCount, isDirty });
    recordTimeline(state, {
      session: sid,
      op,
      sql: 'SELECT COUNT(*) AS OrderCount FROM dbo.Orders;',
      orderCount,
      isDirty,
      lockState: session.isolationLevel === 'SERIALIZABLE'
        ? `持有 ORDERS_RANGE 键范围锁，读到 ${orderCount} 笔订单`
        : `读到 ${orderCount} 笔订单${isDirty ? '（含未提交脏行）' : ''}`,
      status: 'active',
    });
    return { ok: true, outputs: { orderCount, isDirty }, businessMessage: `会话 ${sid} 查得订单总数 ${orderCount} 笔。` };
  }

  if (op === 'UPDATE_UNSAFE_SET') {
    // 反例：基于先前 SELECT 的旧读数直接 SET Stock = cachedRead - qty（丢失修改）
    const cached = session.cachedRead[productId];
    if (!Number.isFinite(cached)) {
      return {
        ok: false,
        errors: [{
          code: 'E23_NEED_PRIOR_SELECT',
          message: `先读后改模式要求会话 ${sid} 先执行 SELECT_STOCK 读取 ${productId}。`,
          hint: '先调用 SELECT_STOCK，再执行 UPDATE_UNSAFE_SET。',
        }],
      };
    }
    const conflict = findConflictingHolder(state, sid, productId, 'X');
    if (conflict) {
      if (other.status === 'blocked' && other.blockedBy?.holder === sid) {
        return triggerDeadlockResolution(state, sid, productId, `UPDATE dbo.Product SET Stock = ${Math.max(0, cached - qty)} WHERE ProductID = '${productId}'`);
      }
      session.status = 'blocked';
      session.blockedBy = {
        holder: conflict.holder,
        resource: productId,
        requestedLock: 'X',
        pendingOp: { op, productId, qty, orderId: input.orderId, customerId: input.customerId },
      };
      recordTimeline(state, {
        session: sid,
        op,
        sql: `UPDATE dbo.Product SET Stock = ${cached - qty} WHERE ProductID = '${productId}';`,
        lockState: `请求 ${productId} X 锁，被会话 ${conflict.holder} 阻塞等待`,
        status: 'blocked',
      });
      return { ok: true, blocked: true, businessMessage: `会话 ${sid} 更新 ${productId} 时被会话 ${conflict.holder} 的锁阻塞。` };
    }

    const nextStock = cached - qty;
    if (nextStock < 0) {
      return {
        ok: false,
        errors: [{
          code: 'E23_CHECK_STOCK_NONNEGATIVE',
          message: `写入库存 ${nextStock} 违反 CHECK (Stock >= 0) 约束。`,
          hint: '确认购买数量不超过旧读数。',
        }],
      };
    }

    grantLock(session, productId, 'X');
    session.pendingWrites.push({ productId, qty, nextStock, isUnsafeOverwrite: true });
    session.lastRowcount = 1;
    const orderId = input.orderId || (sid === 'A' ? 'O23002' : 'O23003');
    const customerId = input.customerId || (sid === 'A' ? 'C1' : 'C2');
    session.pendingOrders.push({ orderId, customerId, productId, qty, status: '已支付' });

    recordTimeline(state, {
      session: sid,
      op,
      sql: `UPDATE dbo.Product SET Stock = ${nextStock} WHERE ProductID = '${productId}'; INSERT INTO dbo.Orders VALUES ('${orderId}','${customerId}',...);`,
      stockRead: cached,
      stockAfter: nextStock,
      rowcount: 1,
      lockState: `持有 ${productId} X 锁（基于旧读数 ${cached} 覆写为 ${nextStock}，@@ROWCOUNT=1）`,
      status: 'active',
    });
    return {
      ok: true,
      outputs: { rowcount: 1, nextStock, orderId },
      businessMessage: `会话 ${sid} 按旧读数 ${cached} 将 ${productId} 覆写为 ${nextStock} 并暂存订单 ${orderId}（未提交）。`,
    };
  }

  if (op === 'UPDATE_CONDITIONAL') {
    // 推荐修复：原子条件扣减 UPDATE dbo.Product SET Stock = Stock - @Qty WHERE ProductID = @Pid AND Stock >= @Qty
    if (!state.db.products[productId]) {
      return {
        ok: false,
        errors: [{ code: 'E23_UNKNOWN_PRODUCT', message: `未找到商品 ${productId}`, hint: '请使用 P1 或 P2。' }],
      };
    }
    if (qty <= 0) {
      return {
        ok: false,
        errors: [{ code: 'E23_INVALID_QTY', message: `购买数量必须为正整数，当前为 ${qty}`, hint: '请输入 >= 1 的整数。' }],
      };
    }
    const conflict = findConflictingHolder(state, sid, productId, 'X');
    if (conflict) {
      if (other.status === 'blocked' && other.blockedBy?.holder === sid) {
        return triggerDeadlockResolution(state, sid, productId, `UPDATE dbo.Product SET Stock = Stock - ${qty} WHERE ProductID = '${productId}' AND Stock >= ${qty}`);
      }
      session.status = 'blocked';
      session.blockedBy = {
        holder: conflict.holder,
        resource: productId,
        requestedLock: 'X',
        pendingOp: { op, productId, qty, orderId: input.orderId, customerId: input.customerId, autoInsertOrder: input.autoInsertOrder !== false },
      };
      recordTimeline(state, {
        session: sid,
        op,
        sql: `UPDATE dbo.Product SET Stock = Stock - ${qty} WHERE ProductID = '${productId}' AND Stock >= ${qty};`,
        lockState: `请求 ${productId} U/X 锁，因会话 ${conflict.holder} 持有 ${conflict.heldMode} 锁而阻塞等待`,
        rowcount: 0,
        status: 'blocked',
      });
      return {
        ok: true,
        blocked: true,
        outputs: { blocked: true, blockedBy: conflict.holder, resource: productId },
        businessMessage: `会话 ${sid} 执行条件扣减时在 ${productId} 行锁处阻塞等待会话 ${conflict.holder}（可等待提交/回滚，或触发超时退出/释放会话）。`,
      };
    }

    const currentStock = getEffectiveStockForSession(state, sid, productId);
    if (currentStock >= qty) {
      grantLock(session, productId, 'X');
      const nextStock = currentStock - qty;
      session.pendingWrites.push({ productId, qty, nextStock, isUnsafeOverwrite: false });
      session.lastRowcount = 1;
      const orderId = input.orderId || (sid === 'A' ? 'O23002' : 'O23003');
      const customerId = input.customerId || (sid === 'A' ? 'C1' : 'C2');
      if (input.autoInsertOrder !== false && state.scenario === 'last_box') {
        session.pendingOrders.push({ orderId, customerId, productId, qty, status: '已支付' });
      }
      recordTimeline(state, {
        session: sid,
        op,
        sql: `UPDATE dbo.Product SET Stock = Stock - ${qty} WHERE ProductID = '${productId}' AND Stock >= ${qty}; -- @@ROWCOUNT = 1`,
        stockRead: currentStock,
        stockAfter: nextStock,
        rowcount: 1,
        lockState: `获得 ${productId} X 锁，条件成立（${currentStock} >= ${qty}），扣减后 Stock=${nextStock}，@@ROWCOUNT=1`,
        status: 'active',
      });
      return {
        ok: true,
        outputs: { rowcount: 1, stockBefore: currentStock, stockAfter: nextStock },
        businessMessage: `会话 ${sid} 条件扣减成功（@@ROWCOUNT = 1），${productId} 暂扣至 ${nextStock} 箱。`,
      };
    } else {
      session.lastRowcount = 0;
      recordTimeline(state, {
        session: sid,
        op,
        sql: `UPDATE dbo.Product SET Stock = Stock - ${qty} WHERE ProductID = '${productId}' AND Stock >= ${qty}; -- @@ROWCOUNT = 0`,
        stockRead: currentStock,
        stockAfter: currentStock,
        rowcount: 0,
        lockState: `重新评估条件失败（当前 Stock=${currentStock} < ${qty}），影响 0 行（@@ROWCOUNT=0），不插订单，待回滚`,
        status: 'active',
      });
      return {
        ok: true,
        outputs: { rowcount: 0, stockBefore: currentStock, stockAfter: currentStock, soldOut: true },
        businessMessage: `会话 ${sid} 重新评估 WHERE Stock >= ${qty} 不成立（当前 ${currentStock} 箱），@@ROWCOUNT = 0，应立即 ROLLBACK。`,
      };
    }
  }

  if (op === 'INSERT_ORDER') {
    const conflict = findConflictingHolder(state, sid, 'ORDERS_RANGE', 'INSERT');
    if (conflict) {
      session.status = 'blocked';
      session.blockedBy = {
        holder: conflict.holder,
        resource: 'ORDERS_RANGE',
        requestedLock: 'INSERT',
        pendingOp: { op, orderId: input.orderId, customerId: input.customerId, productId, qty },
      };
      recordTimeline(state, {
        session: sid,
        op,
        sql: `INSERT INTO dbo.Orders (OrderID, CustomerID, Status) VALUES ('${input.orderId || 'O23901'}', '${input.customerId || 'C7'}', N'已支付');`,
        lockState: `被会话 ${conflict.holder} 的 ORDERS_RANGE 键范围锁（SERIALIZABLE）阻塞等待`,
        status: 'blocked',
      });
      return { ok: true, blocked: true, businessMessage: `会话 ${sid} 插入新单被 SERIALIZABLE 范围锁阻塞。` };
    }
    grantLock(session, 'ORDERS_RANGE', 'INSERT');
    const orderId = input.orderId || 'O23901';
    const customerId = input.customerId || 'C7';
    session.pendingOrders.push({ orderId, customerId, productId, qty, status: '已支付' });
    session.lastRowcount = 1;
    recordTimeline(state, {
      session: sid,
      op,
      sql: `INSERT INTO dbo.Orders (OrderID, CustomerID, Status) VALUES ('${orderId}', '${customerId}', N'已支付');`,
      rowcount: 1,
      lockState: `会话 ${sid} 写入未提交新单 ${orderId}`,
      status: 'active',
    });
    return { ok: true, outputs: { orderId, rowcount: 1 }, businessMessage: `会话 ${sid} 已暂存新订单 ${orderId}（未提交）。` };
  }

  if (op === 'COMMIT') {
    // 应用未提交写入
    for (const w of session.pendingWrites) {
      state.db.products[w.productId].stock = w.nextStock;
    }
    for (const ord of session.pendingOrders) {
      if (!state.db.orders.some((o) => o.orderId === ord.orderId)) {
        state.db.orders.push(ord);
      }
      if (state.scenario === 'last_box' && ord.productId === 'P1') {
        state.db.p1RushOrders.push(ord);
        state.db.notices.push({ orderId: ord.orderId, customerId: ord.customerId, status: '抢购成功' });
      }
    }
    session.pendingWrites = [];
    session.pendingOrders = [];
    session.locksHeld = [];
    session.inTx = false;
    session.status = 'committed';
    session.blockedBy = null;

    recordTimeline(state, {
      session: sid,
      op,
      sql: 'COMMIT TRANSACTION;',
      lockState: `会话 ${sid} 提交并释放全部锁`,
      status: 'committed',
    });

    // 唤醒被本会话阻塞的另一会话
    let resumedResult = null;
    if (other.status === 'blocked' && other.blockedBy?.holder === sid) {
      const pending = other.blockedBy.pendingOp;
      other.status = 'active';
      other.blockedBy = null;
      if (pending) {
        resumedResult = executeStepTx(state, { session: otherId, ...pending });
      }
    }

    // 检查是否发生超卖（仅在 last_box 场景）
    const totalRushQty = state.db.p1RushOrders.reduce((acc, o) => acc + (o.qty || 1), 0);
    const oversoldQty = state.scenario === 'last_box'
      ? Math.max(0, totalRushQty - state.initialSnapshot.P1)
      : 0;

    if (oversoldQty > 0) {
      state.metrics.oversoldReproduced = true;
      return {
        ok: false,
        errors: [{
          code: 'E23_LOST_UPDATE_OVERSOLD',
          message: `检测到丢失修改超卖！初始 P1 库存 ${state.initialSnapshot.P1} 箱，但已提交抢购总量 ${totalRushQty} 箱（成功订单 ${state.db.p1RushOrders.length} 单，成功通知 ${state.db.notices.length} 条），超卖 ${oversoldQty} 箱，而库存显示 ${state.db.products.P1.stock} 箱未触发 CHECK 约束。`,
          hint: '改用显式事务 + 原子条件扣减 UPDATE dbo.Product SET Stock = Stock - @Qty WHERE ProductID = \'P1\' AND Stock >= @Qty + @@ROWCOUNT 核验。',
        }],
        outputs: {
          finalStock: state.db.products.P1.stock,
          successOrders: state.db.p1RushOrders.length,
          noticesSent: state.db.notices.length,
          oversoldQty,
          resumedResult,
        },
        chatTriggerEvent: 'evt_e23_oversold_reproduced',
      };
    }

    return {
      ok: true,
      outputs: {
        finalStock: state.db.products.P1.stock,
        successOrders: state.db.p1RushOrders.length,
        noticesSent: state.db.notices.length,
        oversoldQty: 0,
        resumedResult,
      },
      businessMessage: `会话 ${sid} 提交成功并释放锁。`,
    };
  }

  if (op === 'ROLLBACK') {
    session.pendingWrites = [];
    session.pendingOrders = [];
    session.locksHeld = [];
    session.inTx = false;
    session.status = 'rolled_back';
    session.blockedBy = null;
    recordTimeline(state, {
      session: sid,
      op,
      sql: 'ROLLBACK TRANSACTION;',
      lockState: `会话 ${sid} 已回滚未提交修改并释放全部锁`,
      status: 'rolled_back',
    });

    let resumedResult = null;
    if (other.status === 'blocked' && other.blockedBy?.holder === sid) {
      const pending = other.blockedBy.pendingOp;
      other.status = 'active';
      other.blockedBy = null;
      if (pending) {
        resumedResult = executeStepTx(state, { session: otherId, ...pending });
      }
    }
    return {
      ok: true,
      outputs: { rolledBackSession: sid, resumedResult },
      businessMessage: `会话 ${sid} 已回滚并释放自有锁。`,
    };
  }

  return {
    ok: false,
    errors: [{
      code: 'E23_UNKNOWN_OP',
      message: `不支持的事务操作：${op}`,
      hint: '支持 BEGIN_TRAN / SELECT_STOCK / SELECT_ORDERS_COUNT / UPDATE_UNSAFE_SET / UPDATE_CONDITIONAL / INSERT_ORDER / COMMIT / ROLLBACK。',
    }],
  };
}

function triggerDeadlockResolution(state, triggeringSid, resource, sql) {
  // 教学中固定演示会话 B 为牺牲者（真实 SQL Server 按回滚日志代价与 DEADLOCK_PRIORITY 裁决）
  const victimId = 'B';
  const survivorId = 'A';
  const victim = state.sessions[victimId];
  const survivor = state.sessions[survivorId];

  recordTimeline(state, {
    session: triggeringSid,
    op: 'DEADLOCK_DETECTED',
    sql,
    lockState: `循环等待形成：A 与 B 互等锁资源（${resource}），SQL Server 死锁检测器选中会话 ${victimId} 为牺牲者抛出 1205 并自动回滚`,
    errorCode: 1205,
    status: 'deadlock_victim',
  });

  victim.pendingWrites = [];
  victim.pendingOrders = [];
  victim.locksHeld = [];
  victim.inTx = false;
  victim.blockedBy = null;
  victim.status = 'deadlock_victim';

  // 幸存者解除阻塞并继续执行待定操作
  if (survivor.status === 'blocked' && survivor.blockedBy?.pendingOp) {
    const pending = survivor.blockedBy.pendingOp;
    survivor.status = 'active';
    survivor.blockedBy = null;
    executeStepTx(state, { session: survivorId, ...pending });
  }

  state.metrics.deadlockReproduced = true;
  return {
    ok: false,
    errors: [{
      code: 'E23_DEADLOCK_1205',
      sqlErrorCode: 1205,
      message: `检测到循环等待死锁（SQL Server 错误 1205）：会话 ${victimId} 被选为牺牲者自动回滚并释放锁，会话 ${survivorId} 解除阻塞。（注：教学中固定演示 B 为牺牲者，真实 SQL Server 按回滚代价裁决。）`,
      hint: '根治方案：所有多商品更新事务统一按 ProductID 升序（先 P1 后 P2）申请锁，彻底打破循环等待。',
    }],
    outputs: {
      deadlockTriggered: true,
      errorCode: 1205,
      victim: victimId,
      survivor: survivorId,
    },
  };
}

function runPresetComparison(state, input) {
  const mode = input.mode || 'guarded_conditional_update';
  const initialStock = Number.isFinite(Number(input.initialStock)) ? Number(input.initialStock) : 1;
  const qtyA = Number.isFinite(Number(input.qtyA)) ? Number(input.qtyA) : 1;
  const qtyB = Number.isFinite(Number(input.qtyB)) ? Number(input.qtyB) : 1;

  if (initialStock < 0 || qtyA <= 0 || qtyB <= 0) {
    return {
      ok: false,
      errors: [{
        code: 'E23_INVALID_PARAMS',
        message: '库存须为非负整数且购买数量须为正整数。',
        hint: '例如 initialStock=1, qtyA=1, qtyB=1 或 initialStock=3, qtyA=2, qtyB=2。',
      }],
    };
  }

  const next = createInitialState({
    scenario: 'last_box',
    branch: state.branch,
    p1Stock: initialStock,
    p2Stock: state.db.products.P2.stock,
  });
  next.metrics = clone(state.metrics);
  next.evidence = clone(state.evidence);

  let finalRes = null;
  if (mode === 'unsafe_read_then_update') {
    executeStepTx(next, { session: 'A', op: 'BEGIN_TRAN' });
    executeStepTx(next, { session: 'B', op: 'BEGIN_TRAN' });
    executeStepTx(next, { session: 'A', op: 'SELECT_STOCK', productId: 'P1' });
    executeStepTx(next, { session: 'B', op: 'SELECT_STOCK', productId: 'P1' });
    executeStepTx(next, { session: 'A', op: 'UPDATE_UNSAFE_SET', productId: 'P1', qty: qtyA, orderId: 'O23002', customerId: 'C1' });
    executeStepTx(next, { session: 'B', op: 'UPDATE_UNSAFE_SET', productId: 'P1', qty: qtyB, orderId: 'O23003', customerId: 'C2' });
    executeStepTx(next, { session: 'A', op: 'COMMIT' });
    finalRes = executeStepTx(next, { session: 'B', op: 'COMMIT' });
  } else if (mode === 'guarded_conditional_update') {
    executeStepTx(next, { session: 'A', op: 'BEGIN_TRAN' });
    executeStepTx(next, { session: 'B', op: 'BEGIN_TRAN' });
    executeStepTx(next, { session: 'A', op: 'UPDATE_CONDITIONAL', productId: 'P1', qty: qtyA, orderId: 'O23002', customerId: 'C1' });
    executeStepTx(next, { session: 'B', op: 'UPDATE_CONDITIONAL', productId: 'P1', qty: qtyB, orderId: 'O23003', customerId: 'C2' });
    if (next.sessions.A.lastRowcount === 1) {
      executeStepTx(next, { session: 'A', op: 'COMMIT' });
    } else {
      executeStepTx(next, { session: 'A', op: 'ROLLBACK' });
    }
    if (next.sessions.B.lastRowcount === 1) {
      finalRes = executeStepTx(next, { session: 'B', op: 'COMMIT' });
    } else {
      finalRes = executeStepTx(next, { session: 'B', op: 'ROLLBACK' });
    }
  } else if (mode === 'lock_before_read_updlock') {
    executeStepTx(next, { session: 'A', op: 'BEGIN_TRAN' });
    executeStepTx(next, { session: 'B', op: 'BEGIN_TRAN' });
    executeStepTx(next, { session: 'A', op: 'SELECT_STOCK', productId: 'P1', updlock: true });
    executeStepTx(next, { session: 'B', op: 'SELECT_STOCK', productId: 'P1', updlock: true });
    executeStepTx(next, { session: 'A', op: 'UPDATE_CONDITIONAL', productId: 'P1', qty: qtyA, orderId: 'O23002', customerId: 'C1' });
    if (next.sessions.A.lastRowcount === 1) {
      executeStepTx(next, { session: 'A', op: 'COMMIT' });
    } else {
      executeStepTx(next, { session: 'A', op: 'ROLLBACK' });
    }
    const bStockAfterWake = next.sessions.B.cachedRead.P1 ?? next.db.products.P1.stock;
    if (bStockAfterWake >= qtyB) {
      executeStepTx(next, { session: 'B', op: 'UPDATE_CONDITIONAL', productId: 'P1', qty: qtyB, orderId: 'O23003', customerId: 'C2' });
      finalRes = executeStepTx(next, { session: 'B', op: 'COMMIT' });
    } else {
      next.sessions.B.lastRowcount = 0;
      finalRes = executeStepTx(next, { session: 'B', op: 'ROLLBACK' });
    }
  } else {
    return {
      ok: false,
      errors: [{ code: 'E23_UNKNOWN_MODE', message: `未知对比模式：${mode}`, hint: '支持 unsafe_read_then_update / guarded_conditional_update / lock_before_read_updlock。' }],
    };
  }

  const soldQty = next.db.p1RushOrders.reduce((s, o) => s + o.qty, 0);
  const oversoldQty = Math.max(0, soldQty - initialStock);
  const outputs = {
    mode,
    initialStock,
    qtyA,
    qtyB,
    finalStock: next.db.products.P1.stock,
    successOrders: next.db.p1RushOrders.length,
    noticesSent: next.db.notices.length,
    soldQty,
    oversoldQty,
    rowcountA: next.sessions.A.lastRowcount,
    rowcountB: next.sessions.B.lastRowcount,
    timelineSteps: next.timeline.length,
  };

  const evidencePatch = {};
  if (oversoldQty > 0) {
    next.metrics.oversoldReproduced = true;
    return {
      ok: false,
      nextState: next,
      outputs,
      errors: finalRes?.errors || [{
        code: 'E23_LOST_UPDATE_OVERSOLD',
        message: `超卖 ${oversoldQty} 箱：初始 ${initialStock} 箱，实际卖出 ${soldQty} 箱（${outputs.successOrders} 单、${outputs.noticesSent} 条通知）。`,
        hint: '改用 guarded_conditional_update 条件扣减并核验 @@ROWCOUNT。',
      }],
      evidencePatch,
      businessMessage: `反例复现成功：库存归 ${outputs.finalStock} 但售出 ${outputs.successOrders} 单，超卖 ${oversoldQty} 箱。`,
      chatTriggerEvent: 'evt_e23_oversold_reproduced',
    };
  }

  if (mode === 'guarded_conditional_update' || mode === 'lock_before_read_updlock') {
    next.metrics.conditionalFixVerified = true;
    evidencePatch.e23_dual_tx_verified = {
      passed: true,
      mode,
      initialStock,
      finalStock: outputs.finalStock,
      successOrders: outputs.successOrders,
      noticesSent: outputs.noticesSent,
      rowcountA: outputs.rowcountA,
      rowcountB: outputs.rowcountB,
      executionLabel: '沙盒实算',
    };
    next.evidence.e23_dual_tx_verified = evidencePatch.e23_dual_tx_verified;

    if (next.metrics.oversoldReproduced) {
      evidencePatch.e23_error_and_fix_verified = {
        passed: true,
        reproducedErrorCode: 'E23_LOST_UPDATE_OVERSOLD',
        fixedMode: mode,
        verifiedAtStock: initialStock,
        finalStock: outputs.finalStock,
        successOrders: outputs.successOrders,
      };
      next.evidence.e23_error_and_fix_verified = evidencePatch.e23_error_and_fix_verified;
    }
  }

  return {
    ok: true,
    nextState: next,
    outputs,
    errors: [],
    evidencePatch,
    businessMessage: `条件扣减复测通过：初始 ${initialStock} 箱，最终库存 ${outputs.finalStock} 箱、成功订单 ${outputs.successOrders} 单、通知 ${outputs.noticesSent} 条（A @@ROWCOUNT=${outputs.rowcountA}, B @@ROWCOUNT=${outputs.rowcountB}）。`,
    chatTriggerEvent: 'evt_e23_conditional_passed',
  };
}

function runIsolationMatrix(state, input) {
  const level = String(input.isolationLevel || 'READ COMMITTED').toUpperCase();
  if (!ISOLATION_LEVELS.includes(level)) {
    return {
      ok: false,
      errors: [{
        code: 'E23_INVALID_ISOLATION',
        message: `无效隔离级别：${level}`,
        hint: `可选：${ISOLATION_LEVELS.join(' / ')}`,
      }],
    };
  }
  // 统一 5 箱 / 4 单基线，支持传入自定义 initialStock / delta1 / delta2 验证动态重算
  const baseStock = Number.isFinite(Number(input.initialStock)) ? Number(input.initialStock) : 5;
  const delta1 = Number.isFinite(Number(input.delta1)) ? Number(input.delta1) : 1;
  const delta2 = Number.isFinite(Number(input.delta2)) ? Number(input.delta2) : 1;
  const baseOrders = BASELINE_ORDER_IDS.length; // 4

  const stockAfterFirstWrite = Math.max(0, baseStock - delta1);
  const stockAfterSecondWrite = Math.max(0, stockAfterFirstWrite - delta2);

  let dirtyRead = false;
  let nonRepeatableRead = false;
  let phantomRead = false;
  let bOrderCounts = [baseOrders, baseOrders + 1];
  let bStockReads = [stockAfterFirstWrite, stockAfterSecondWrite];
  let lockBehavior = '';

  if (level === 'READ UNCOMMITTED') {
    dirtyRead = true;
    nonRepeatableRead = true;
    phantomRead = true;
    bOrderCounts = [baseOrders, baseOrders + 1];
    bStockReads = [stockAfterFirstWrite, stockAfterSecondWrite];
    lockBehavior = '无读锁，直接读到会话 A 未提交的 O23901（5 单）与未提交库存，三类读异常全部出现。';
  } else if (level === 'READ COMMITTED') {
    dirtyRead = false;
    nonRepeatableRead = true;
    phantomRead = true;
    bOrderCounts = [baseOrders, baseOrders + 1];
    bStockReads = [stockAfterFirstWrite, stockAfterSecondWrite];
    lockBehavior = '读操作等待 A 提交后再读（无脏读）；读完即释放 S 锁，仍存在不可重复读与幻读（4 笔变 5 笔）。';
  } else if (level === 'REPEATABLE READ') {
    dirtyRead = false;
    nonRepeatableRead = false;
    phantomRead = true;
    bOrderCounts = [baseOrders, baseOrders + 1];
    bStockReads = [stockAfterFirstWrite, stockAfterFirstWrite];
    lockBehavior = '对已读行 P1 保持 S 锁至事务结束（杜绝脏读与不可重复读），但不锁范围，新插 O23901 仍导致幻读（4 笔变 5 笔）。';
  } else if (level === 'SERIALIZABLE') {
    dirtyRead = false;
    nonRepeatableRead = false;
    phantomRead = false;
    bOrderCounts = [baseOrders, baseOrders];
    bStockReads = [baseStock, baseStock];
    lockBehavior = '持有键范围锁（RANGE_S），阻止会话 A 在查询范围内插入或修改，三类读异常全防，但并发阻塞代价最高。';
  }

  const next = clone(state);
  next.scenario = 'isolation';
  next.db.products.P1.stock = baseStock;
  next.db.orders = createBaseOrders();
  next.sessions.B.isolationLevel = level;
  if (!next.metrics.isolationLevelsTested.includes(level)) {
    next.metrics.isolationLevelsTested.push(level);
  }

  return {
    ok: !dirtyRead,
    nextState: next,
    outputs: {
      isolationLevel: level,
      unifiedBaseline: { p1Stock: baseStock, ordersCount: baseOrders, initialOrderIds: BASELINE_ORDER_IDS },
      dirtyRead,
      nonRepeatableRead,
      phantomRead,
      bOrderCounts,
      bStockReads,
      lockBehavior,
      testedCount: next.metrics.isolationLevelsTested.length,
    },
    errors: dirtyRead ? [{
      code: 'E23_DIRTY_READ',
      message: 'READ UNCOMMITTED 允许脏读未提交数据（可能读到随后回滚的虚假库存与订单）。',
      hint: '生产下单至少使用 READ COMMITTED（SQL Server 默认级别）。',
    }] : [],
    evidencePatch: {},
    businessMessage: `隔离级别 ${level} 演练完成：订单读数 ${bOrderCounts.join('→')}，库存读数 ${bStockReads.join('→')}。`,
    chatTriggerEvent: next.metrics.isolationLevelsTested.length >= 2 ? 'evt_e23_isolation_checked' : null,
  };
}

function runDeadlockExperiment(state, input) {
  const p1Stock = Number.isFinite(Number(input.p1Stock)) ? Number(input.p1Stock) : 5;
  const p2Stock = Number.isFinite(Number(input.p2Stock)) ? Number(input.p2Stock) : 5;
  const orderA = Array.isArray(input.orderA) && input.orderA.length === 2 ? input.orderA : ['P1', 'P2'];
  const orderB = Array.isArray(input.orderB) && input.orderB.length === 2 ? input.orderB : ['P2', 'P1'];
  const qtyA = Number.isFinite(Number(input.qtyA)) ? Number(input.qtyA) : 1;
  const qtyB = Number.isFinite(Number(input.qtyB)) ? Number(input.qtyB) : 1;

  const next = createInitialState({
    scenario: 'deadlock',
    branch: state.branch,
    p1Stock,
    p2Stock,
  });
  next.metrics = clone(state.metrics);
  next.evidence = clone(state.evidence);

  executeStepTx(next, { session: 'A', op: 'BEGIN_TRAN' });
  executeStepTx(next, { session: 'B', op: 'BEGIN_TRAN' });

  // 交错推进：A 拿第 1 个，B 拿第 1 个，A 拿第 2 个，B 拿第 2 个
  executeStepTx(next, { session: 'A', op: 'UPDATE_CONDITIONAL', productId: orderA[0], qty: qtyA, autoInsertOrder: false });
  executeStepTx(next, { session: 'B', op: 'UPDATE_CONDITIONAL', productId: orderB[0], qty: qtyB, autoInsertOrder: false });

  // 如果 orderA[0] === orderB[0]（统一升序），此时 B 已在第一个资源上排队阻塞
  if (next.sessions.B.status === 'blocked') {
    executeStepTx(next, { session: 'A', op: 'UPDATE_CONDITIONAL', productId: orderA[1], qty: qtyA, autoInsertOrder: false });
    executeStepTx(next, { session: 'A', op: 'COMMIT' });
    // A 提交后已自动唤醒 B 完成 orderB[0]，现在执行 B 的 orderB[1] 并提交
    executeStepTx(next, { session: 'B', op: 'UPDATE_CONDITIONAL', productId: orderB[1], qty: qtyB, autoInsertOrder: false });
    executeStepTx(next, { session: 'B', op: 'COMMIT' });

    next.metrics.deadlockFixed = true;
    const evidencePatch = {};
    if (next.metrics.deadlockReproduced || next.metrics.oversoldReproduced) {
      evidencePatch.e23_error_and_fix_verified = {
        passed: true,
        reproducedErrorCode: next.metrics.deadlockReproduced ? 'E23_DEADLOCK_1205' : 'E23_LOST_UPDATE_OVERSOLD',
        deadlockPreventedOrder: orderA,
        finalStock: { P1: next.db.products.P1.stock, P2: next.db.products.P2.stock },
      };
      next.evidence.e23_error_and_fix_verified = evidencePatch.e23_error_and_fix_verified;
    }

    return {
      ok: true,
      nextState: next,
      outputs: {
        deadlockTriggered: false,
        errorCode: null,
        victim: null,
        committedSessions: 2,
        finalStock: { P1: next.db.products.P1.stock, P2: next.db.products.P2.stock },
        orderA,
        orderB,
      },
      errors: [],
      evidencePatch,
      businessMessage: `统一加锁顺序（${orderA.join('→')}）消除死锁：两会话依次提交，最终库存 P1=${next.db.products.P1.stock}、P2=${next.db.products.P2.stock}。`,
      chatTriggerEvent: 'evt_e23_deadlock_fixed',
    };
  }

  // 相反顺序：A 拿 orderA[1] 被 B 阻塞，B 拿 orderB[1] 形成环路触发 1205
  executeStepTx(next, { session: 'A', op: 'UPDATE_CONDITIONAL', productId: orderA[1], qty: qtyA, autoInsertOrder: false });
  const dlRes = executeStepTx(next, { session: 'B', op: 'UPDATE_CONDITIONAL', productId: orderB[1], qty: qtyB, autoInsertOrder: false });
  executeStepTx(next, { session: 'A', op: 'COMMIT' });

  return {
    ok: false,
    nextState: next,
    outputs: {
      deadlockTriggered: true,
      errorCode: 1205,
      victim: 'B',
      committedSessions: 1,
      finalStock: { P1: next.db.products.P1.stock, P2: next.db.products.P2.stock },
      orderA,
      orderB,
    },
    errors: dlRes.errors,
    evidencePatch: {},
    businessMessage: `交叉加锁（A:${orderA.join('→')} vs B:${orderB.join('→')}）触发 1205 死锁，牺牲者 B 回滚，A 提交后 P1=${next.db.products.P1.stock}、P2=${next.db.products.P2.stock}。`,
    chatTriggerEvent: null,
  };
}

function evaluateDualSessionPluginResult(toolId, action, rawPayload, state) {
  const current = state ? clone(state) : createInitialState({ scenario: 'last_box', p1Stock: 5 });
  if (!current.pluginTrace) {
    current.pluginTrace = createInitialState().pluginTrace;
  }
  const trace = current.pluginTrace;

  // 解包 { toolId, action, result } 或直接的 result 对象
  const unwrappedTool = rawPayload?.toolId || toolId || '';
  const unwrappedAction = String(rawPayload?.action || action || '').toLowerCase();
  const res = (rawPayload && typeof rawPayload === 'object' && rawPayload.result && typeof rawPayload.result === 'object')
    ? rawPayload.result
    : (rawPayload || {});

  // 严禁无关 SQL（如 SELECT 120+35）或非双会话并发操作蒙混过关
  if (unwrappedTool && unwrappedTool !== 'db.dual-session-tx') {
    return {
      ok: Boolean(res.ok),
      executionCategory: res.executionCategory || 'sandbox-compute',
      executionLabel: res.executionLabel || '沙盒实算',
      nextState: current,
      outputs: { ignoredByE23: true, toolId: unwrappedTool, action: unwrappedAction },
      errors: Array.isArray(res.errors) ? res.errors : [],
      evidencePatch: {},
      businessMessage: '',
      chatTriggerEvent: null,
    };
  }

  const errors = Array.isArray(res.errors) ? res.errors : [];
  const errCodes = errors.map((e) => String(e?.code || ''));
  const session = res.session || rawPayload?.session || '';

  if (unwrappedAction === 'reset') {
    trace.lastCommittedStock = res.committedData?.P1?.Stock ?? 5;
    trace.lastCommittedOrders = res.committedData?.orderCount ?? 4;
    trace.observedActions.push('reset');
    return {
      ok: true,
      executionCategory: 'sandbox-compute',
      executionLabel: '沙盒实算',
      nextState: current,
      outputs: { action: 'reset', stock: trace.lastCommittedStock, orderCount: trace.lastCommittedOrders },
      errors: [],
      evidencePatch: {},
      businessMessage: '双会话并发沙盒已复位。',
      chatTriggerEvent: null,
    };
  }

  trace.observedActions.push(`${session || 'SYS'}:${unwrappedAction}`);
  if (trace.observedActions.length > 60) {
    trace.observedActions = trace.observedActions.slice(-60);
  }

  // 追踪会话开启、隔离级别、扣减、阻塞、脏读、死锁、提交、回滚/释放、超时退出
  if (unwrappedAction === 'begin_tx' && res.ok && session) {
    if (!trace.begunSessions.includes(session)) trace.begunSessions.push(session);
  }
  if (unwrappedAction === 'set_isolation' && res.ok && res.isolation) {
    if (!trace.testedIsolations.includes(res.isolation)) trace.testedIsolations.push(res.isolation);
  }
  if (unwrappedAction === 'update_deduct' && res.ok && res.rowsAffected === 1) {
    trace.sawDeduct = true;
    if (res.oversold) trace.sawOversold = true;
  }
  if (res.blocked === true || errCodes.includes('BLOCKED_WAITING_LOCK')) {
    trace.sawLockBlocking = true;
  }
  if (res.isDirty === true) {
    trace.sawDirtyRead = true;
  }
  if (res.deadlock === true || errCodes.includes('MSG_1205_DEADLOCK')) {
    trace.sawDeadlock1205 = true;
    current.metrics.deadlockReproduced = true;
  }
  if (errCodes.includes('GUARDED_STOCK_INSUFFICIENT') || (unwrappedAction === 'update_deduct' && res.rowsAffected === 0)) {
    trace.sawGuardedReject = true;
  }
  if (unwrappedAction === 'commit' && res.ok) {
    trace.sawCommit = true;
    if (res.committedData?.P1?.Stock !== undefined) {
      trace.lastCommittedStock = res.committedData.P1.Stock;
      current.db.products.P1.stock = res.committedData.P1.Stock;
    }
    if (res.committedData?.orderCount !== undefined) {
      trace.lastCommittedOrders = res.committedData.orderCount;
    }
  }
  if ((unwrappedAction === 'rollback' || unwrappedAction === 'release_own_session') && res.ok) {
    trace.sawRollbackOrRelease = true;
    current.metrics.timeoutOrReleaseVerified = true;
    if (res.committedData?.P1?.Stock !== undefined) {
      trace.lastCommittedStock = res.committedData.P1.Stock;
      current.db.products.P1.stock = res.committedData.P1.Stock;
    }
    if (res.committedData?.orderCount !== undefined) {
      trace.lastCommittedOrders = res.committedData.orderCount;
    }
  }
  if (unwrappedAction === 'timeout_exit' && (res.timedOut === true || res.code === 'MSG_1222_LOCK_TIMEOUT')) {
    trace.sawTimeoutExit = true;
    current.metrics.timeoutOrReleaseVerified = true;
  }

  const evidencePatch = {};
  let chatTriggerEvent = null;

  // 核心动作达标判定：必须真实完成事务开启 + 扣减库存 + 提交 +（回滚/释放/超时退出/观察锁阻塞）且库存非负
  const coreReady = trace.begunSessions.length >= 1
    && trace.sawDeduct
    && trace.sawCommit
    && (trace.sawRollbackOrRelease || trace.sawTimeoutExit || trace.sawLockBlocking)
    && trace.lastCommittedStock >= 0;

  if (coreReady && !current.evidence.e23_dual_tx_verified?.passed) {
    current.metrics.conditionalFixVerified = true;
    evidencePatch.e23_dual_tx_verified = {
      passed: true,
      source: 'db.dual-session-tx',
      committedStock: trace.lastCommittedStock,
      orderCount: trace.lastCommittedOrders,
      begunSessions: [...trace.begunSessions],
      testedIsolations: [...trace.testedIsolations],
      sawLockBlocking: trace.sawLockBlocking,
      sawCommit: trace.sawCommit,
      sawRollbackOrRelease: trace.sawRollbackOrRelease,
      sawTimeoutExit: trace.sawTimeoutExit,
      executionLabel: '沙盒实算',
    };
    current.evidence.e23_dual_tx_verified = evidencePatch.e23_dual_tx_verified;
    chatTriggerEvent = 'evt_e23_conditional_passed';
  }

  // 反例与修复达标判定：必须真实复现至少一项并发冲突/异常，且随后完成安全提交与释放/回滚/防超卖拦截
  const conflictKinds = [];
  if (trace.sawLockBlocking) conflictKinds.push('BLOCKED_WAITING_LOCK');
  if (trace.sawDirtyRead) conflictKinds.push('DIRTY_READ');
  if (trace.sawDeadlock1205) conflictKinds.push('MSG_1205_DEADLOCK');
  if (trace.sawGuardedReject) conflictKinds.push('GUARDED_STOCK_INSUFFICIENT');
  if (trace.sawOversold) conflictKinds.push('OVERSOLD');

  const fixReady = conflictKinds.length > 0
    && trace.sawCommit
    && (trace.sawRollbackOrRelease || trace.sawTimeoutExit || trace.sawGuardedReject)
    && trace.lastCommittedStock >= 0;

  if (fixReady && !current.evidence.e23_error_and_fix_verified?.passed) {
    evidencePatch.e23_error_and_fix_verified = {
      passed: true,
      source: 'db.dual-session-tx',
      reproducedConflicts: conflictKinds,
      committedStock: trace.lastCommittedStock,
      orderCount: trace.lastCommittedOrders,
      recoveredCleanly: trace.sawRollbackOrRelease || trace.sawTimeoutExit,
      executionLabel: '沙盒实算',
    };
    current.evidence.e23_error_and_fix_verified = evidencePatch.e23_error_and_fix_verified;
  }

  return {
    ok: Boolean(res.ok),
    executionCategory: res.executionCategory || 'sandbox-compute',
    executionLabel: res.executionLabel || '沙盒实算',
    nextState: current,
    outputs: {
      toolId: 'db.dual-session-tx',
      action: unwrappedAction,
      session,
      committedStock: trace.lastCommittedStock,
      orderCount: trace.lastCommittedOrders,
      conflictKinds,
      coreReady,
      fixReady,
    },
    errors,
    evidencePatch,
    businessMessage: res.message || (errors[0]?.message ? `并发事件：${errors[0].message}` : ''),
    chatTriggerEvent,
  };
}

export function createLessonLabLogic(context = {}) {
  let destroyed = false;

  return {
    getInitialState() {
      return createInitialState({
        scenario: 'last_box',
        branch: context.branch || 'live_incident',
        p1Stock: 1,
        p2Stock: 5,
      });
    },

    compute(action, input = {}, state = null) {
      if (destroyed) {
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: {},
          errors: [{ code: 'E23_LOGIC_DESTROYED', message: '课程实验模块已卸载。', hint: '请重新进入课程。' }],
          evidencePatch: {},
          businessMessage: '',
          chatTriggerEvent: null,
        };
      }

      const current = state ? clone(state) : createInitialState({ scenario: 'last_box', p1Stock: 1 });
      const wrap = (res) => ({
        ok: Boolean(res.ok),
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState: res.nextState || current,
        outputs: res.outputs || {},
        errors: res.errors || [],
        evidencePatch: res.evidencePatch || {},
        businessMessage: res.businessMessage || '',
        chatTriggerEvent: res.chatTriggerEvent || null,
      });

      const DUAL_TX_WIDGET_ACTIONS = new Set([
        'plugin_result', 'evaluate_plugin_result', 'plugin_compute',
        'begin_tx', 'select', 'update_deduct', 'commit', 'rollback',
        'timeout_exit', 'release_own_session', 'reset',
      ]);
      if (DUAL_TX_WIDGET_ACTIONS.has(action) || (action === 'set_isolation' && input && 'isolation' in input && !('isolationLevel' in input))) {
        return evaluateDualSessionPluginResult(input?.toolId || 'db.dual-session-tx', input?.action || action, input, current);
      }

      if (action === 'init_scenario' || action === 'reset_baseline') {
        const scenario = input.scenario || current.scenario || 'last_box';
        const branch = input.branch || current.branch || 'live_incident';
        const fresh = createInitialState({
          scenario,
          branch,
          p1Stock: input.p1Stock,
          p2Stock: input.p2Stock ?? 5,
          lockTimeoutMs: input.lockTimeoutMs ?? 5000,
        });
        fresh.metrics = current.metrics;
        fresh.evidence = current.evidence;
        return wrap({
          ok: true,
          nextState: fresh,
          outputs: {
            scenario,
            branch,
            p1Stock: fresh.db.products.P1.stock,
            p2Stock: fresh.db.products.P2.stock,
            ordersCount: fresh.db.orders.length,
          },
          businessMessage: `已复位至场景 ${scenario}（P1=${fresh.db.products.P1.stock} 箱，P2=${fresh.db.products.P2.stock} 箱，起始订单 ${fresh.db.orders.length} 笔）。`,
        });
      }

      if (action === 'set_isolation') {
        const sid = input.session === 'B' ? 'B' : 'A';
        const level = String(input.isolationLevel || '').toUpperCase();
        if (!ISOLATION_LEVELS.includes(level)) {
          return wrap({
            ok: false,
            errors: [{ code: 'E23_INVALID_ISOLATION', message: `不支持的隔离级别：${level}`, hint: ISOLATION_LEVELS.join(' / ') }],
          });
        }
        current.sessions[sid].isolationLevel = level;
        return wrap({
          ok: true,
          outputs: { session: sid, isolationLevel: level },
          businessMessage: `会话 ${sid} 隔离级别已切换为 ${level}。`,
        });
      }

      if (action === 'set_lock_timeout') {
        const sid = input.session === 'B' ? 'B' : 'A';
        const ms = Number(input.lockTimeoutMs);
        if (!Number.isFinite(ms) || ms < 100 || ms > 60000) {
          return wrap({
            ok: false,
            errors: [{ code: 'E23_INVALID_TIMEOUT', message: 'LOCK_TIMEOUT 需在 100–60000 ms 之间。', hint: '推荐 3000–5000 ms。' }],
          });
        }
        current.sessions[sid].lockTimeoutMs = ms;
        return wrap({
          ok: true,
          outputs: { session: sid, lockTimeoutMs: ms },
          businessMessage: `会话 ${sid} 已设置 SET LOCK_TIMEOUT ${ms}。`,
        });
      }

      if (action === 'step_tx') {
        const res = executeStepTx(current, input);
        return wrap(res);
      }

      if (action === 'trigger_timeout') {
        const sid = input.session === 'B' ? 'B' : 'A';
        const session = current.sessions[sid];
        if (session.status !== 'blocked') {
          return wrap({
            ok: false,
            errors: [{ code: 'E23_NOT_BLOCKED', message: `会话 ${sid} 当前未处于锁阻塞状态，无需超时退出。`, hint: '请先制造双会话行锁阻塞后再测试超时退出。' }],
          });
        }
        const waitedResource = session.blockedBy?.resource || 'P1';
        const holder = session.blockedBy?.holder || getOtherSessionId(sid);
        session.status = 'timeout_exited';
        session.blockedBy = null;
        session.lastRowcount = 0;
        current.metrics.timeoutOrReleaseVerified = true;
        recordTimeline(current, {
          session: sid,
          op: 'LOCK_TIMEOUT',
          sql: `SET LOCK_TIMEOUT ${session.lockTimeoutMs}; -- 超时退出等待`,
          lockState: `会话 ${sid} 等待 ${waitedResource}（由会话 ${holder} 持有）超过 ${session.lockTimeoutMs}ms，触发 1222 锁超时安全退出`,
          errorCode: 1222,
          status: 'timeout_exited',
        });
        return wrap({
          ok: false,
          outputs: { session: sid, errorCode: 1222, waitedResource, timeoutMs: session.lockTimeoutMs, recoveredFromBlock: true },
          errors: [{
            code: 'E23_LOCK_TIMEOUT_1222',
            sqlErrorCode: 1222,
            message: `会话 ${sid} 锁请求超时（错误 1222，超过 ${session.lockTimeoutMs}ms）已主动退出等待，未造成界面或连接卡死。`,
            hint: '超时后可选择回滚释放自有会话，或等待持锁会话提交后重试。',
          }],
          businessMessage: `会话 ${sid} 已按 LOCK_TIMEOUT 安全超时退出（错误 1222）。`,
        });
      }

      if (action === 'release_session') {
        const sid = input.session === 'B' ? 'B' : 'A';
        const otherId = getOtherSessionId(sid);
        const session = current.sessions[sid];
        const other = current.sessions[otherId];
        const releasedLocks = session.locksHeld.map((l) => `${l.resource}:${l.mode}`);
        session.pendingWrites = [];
        session.pendingOrders = [];
        session.locksHeld = [];
        session.inTx = false;
        session.blockedBy = null;
        session.status = 'idle';
        session.lastRowcount = 0;
        current.metrics.timeoutOrReleaseVerified = true;

        let unblockedOther = false;
        if (other.status === 'blocked' && other.blockedBy?.holder === sid) {
          other.status = 'active';
          other.blockedBy = null;
          unblockedOther = true;
        }
        recordTimeline(current, {
          session: sid,
          op: 'RELEASE_SESSION',
          sql: '-- 释放自有会话（自动回滚未提交事务并清空所持锁）',
          lockState: `会话 ${sid} 已释放 [${releasedLocks.join(', ') || '无锁'}]${unblockedOther ? `，并解除会话 ${otherId} 的阻塞` : ''}`,
          status: 'idle',
        });
        return wrap({
          ok: true,
          outputs: { session: sid, releasedLocks, unblockedOther, status: 'idle' },
          businessMessage: `会话 ${sid} 已安全释放并回到空闲状态${unblockedOther ? `（会话 ${otherId} 已解除阻塞）` : ''}。`,
        });
      }

      if (action === 'run_preset_comparison') {
        return wrap(runPresetComparison(current, input));
      }

      if (action === 'run_isolation_matrix') {
        return wrap(runIsolationMatrix(current, input));
      }

      if (action === 'run_deadlock_experiment') {
        return wrap(runDeadlockExperiment(current, input));
      }

      if (action === 'submit_prediction') {
        const choiceId = String(input.choiceId || '');
        const isCorrect = choiceId === 'pred-a';
        const evidencePatch = {
          e23_prediction_done: {
            passed: true,
            choiceId,
            isRecommended: isCorrect,
          },
        };
        current.evidence.e23_prediction_done = evidencePatch.e23_prediction_done;
        return wrap({
          ok: true,
          outputs: { choiceId, isRecommended: isCorrect },
          evidencePatch,
          businessMessage: isCorrect
            ? '预测记录已保存：你敏锐识破了 CHECK (Stock >= 0) 挡不住丢失修改超卖。'
            : '预测记录已保存：带着你的猜测进入双会话实测验证结果吧。',
        });
      }

      if (action === 'submit_business_impact') {
        const points = Array.isArray(input.selectedPoints) ? input.selectedPoints : [];
        const rawText = String(input.explanation || input.text || input.impact || input.summary || '').trim();
        let passed = false;
        let matchedPoints = [];

        if (points.length > 0) {
          const hasThreeProofs = points.includes('three_proofs');
          const hasIsoTradeoff = points.includes('isolation_tradeoff');
          const hasBranchBoundary = points.includes('branch_boundary');
          passed = hasThreeProofs && hasIsoTradeoff && hasBranchBoundary;
          matchedPoints = points;
        } else if (rawText.length > 0) {
          const hasThreeProofs = /(三证|超卖|库存|订单|通知|ROWCOUNT|条件扣减|丢失修改|归零)/i.test(rawText);
          const hasIsoTradeoff = /(隔离级别|READ\s*COMMITTED|SERIALIZABLE|锁|阻塞|超时|1222|死锁|1205|回滚|释放|吞吐)/i.test(rawText);
          const hasBranchBoundary = /(彩排|线上|受害|原单|老周|许岚|陆工|分支|履约|C社|COOP_C|O23001|待验证|实测|大促|直播)/i.test(rawText);
          if (hasThreeProofs) matchedPoints.push('three_proofs');
          if (hasIsoTradeoff) matchedPoints.push('isolation_tradeoff');
          if (hasBranchBoundary) matchedPoints.push('branch_boundary');
          passed = rawText.length >= 12 && hasThreeProofs && hasIsoTradeoff && hasBranchBoundary;
        }

        if (!passed) {
          const missing = [];
          if (!matchedPoints.includes('three_proofs')) missing.push('三证齐查/防超卖（库存、成功订单、通知与 @@ROWCOUNT）');
          if (!matchedPoints.includes('isolation_tradeoff')) missing.push('隔离级别/锁阻塞与大促吞吐权衡（READ COMMITTED vs SERIALIZABLE、超时与释放）');
          if (!matchedPoints.includes('branch_boundary')) missing.push('彩排/线上双分支处置边界与履约/实库待验证说明');
          return wrap({
            ok: false,
            errors: [{
              code: 'E23_INCOMPLETE_BUSINESS_IMPACT',
              message: `业务影响解释尚不完整，缺少：${missing.join('；')}。`,
              hint: '请结合三证齐查、隔离级别与锁权衡、彩排/线上分支及实库待验证边界完整说明（或勾选三项要点）。',
            }],
          });
        }
        const evidencePatch = {
          e23_business_impact_explained: {
            passed: true,
            selectedPoints: matchedPoints,
            explanation: rawText || undefined,
            branch: current.branch,
          },
        };
        current.evidence.e23_business_impact_explained = evidencePatch.e23_business_impact_explained;
        return wrap({
          ok: true,
          outputs: { passed: true, selectedPoints: matchedPoints, explanation: rawText || undefined },
          evidencePatch,
          businessMessage: '业务影响解释已通过许岚核验。',
        });
      }

      if (action === 'submit_handoff') {
        const branch = input.branch || current.branch || 'live_incident';
        const noteText = String(input.note || input.text || input.summary || '').trim();
        const fabricatedVictimInRehearsal = branch === 'proactive_rehearsal' && Boolean(input.includesFakeOnlineVictims);
        if (fabricatedVictimInRehearsal) {
          return wrap({
            ok: false,
            errors: [{
              code: 'E23_FABRICATED_VICTIM_FORBIDDEN',
              message: '彩排提前拦截路线严禁虚构线上受害顾客或赔偿清单！',
              hint: '彩排路线仅提交彩排副本三证与放行前提即可。',
            }],
          });
        }
        if (/(实库已实测通过|SQL\s*Server\s*正式实测通过|已连机房实库通过)/i.test(noteText)) {
          return wrap({
            ok: false,
            errors: [{
              code: 'E23_MISSING_ENV_DECLARATION',
              message: '严禁将沙盒实算结果冒充机房 SQL Server 正式实测，交接单必须标注“适用真实 SQL，隔离实库待验证”。',
              hint: '请更正执行环境口径说明。',
            }],
          });
        }
        const explicitAck = 'ackLivePending' in input ? Boolean(input.ackLivePending) : (noteText.length >= 6);
        if (!explicitAck) {
          return wrap({
            ok: false,
            errors: [{
              code: 'E23_MISSING_ENV_DECLARATION',
              message: '交接单必须明确勾选“适用真实 SQL，隔离实库待验证”，严禁将沙盒结果冒充机房实测。',
              hint: '请设置 ackLivePending: true 或提交完整交接说明。',
            }],
          });
        }
        const evidencePatch = {
          e23_handoff_submitted: {
            passed: true,
            branch,
            note: noteText || undefined,
            targetRole: input.targetRoleId || 'xu',
            liveSqlDeclaration: '适用真实 SQL，隔离实库待验证',
            luStatus: '本课在岗协助，次日 E24 休假',
          },
        };
        current.branch = branch;
        current.evidence.e23_handoff_submitted = evidencePatch.e23_handoff_submitted;
        return wrap({
          ok: true,
          outputs: evidencePatch.e23_handoff_submitted,
          evidencePatch,
          businessMessage: `T09 并发压测交接单已按【${branch === 'proactive_rehearsal' ? '彩排提前拦截路线' : '直播现场发现路线'}】提交许岚与陆工！`,
        });
      }

      return wrap({
        ok: false,
        errors: [{ code: 'E23_UNKNOWN_ACTION', message: `未知动作：${action}`, hint: '请检查 action 名称。' }],
      });
    },

    evaluatePluginResult(toolId, action, payload, state = null) {
      if (destroyed) {
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: {},
          errors: [{ code: 'E23_LOGIC_DESTROYED', message: '课程实验模块已卸载。', hint: '请重新进入课程。' }],
          evidencePatch: {},
          businessMessage: '',
          chatTriggerEvent: null,
        };
      }
      return evaluateDualSessionPluginResult(toolId, action, payload, state);
    },

    getJumpInLabState(actId, currentState = null) {
      const base = currentState ? clone(currentState) : createInitialState({ scenario: 'last_box', p1Stock: 1 });
      if (actId === 'act-4') {
        const fresh = createInitialState({ scenario: 'isolation', branch: base.branch, p1Stock: 5, p2Stock: 5 });
        fresh.evidence = { ...base.evidence, e23_prediction_done: base.evidence.e23_prediction_done || { passed: true, jumpIn: true } };
        return fresh;
      }
      if (actId === 'act-5') {
        const fresh = createInitialState({ scenario: 'deadlock', branch: base.branch, p1Stock: 5, p2Stock: 5 });
        fresh.evidence = { ...base.evidence };
        return fresh;
      }
      if (actId === 'act-6') {
        base.evidence = {
          ...base.evidence,
          e23_prediction_done: base.evidence.e23_prediction_done || { passed: true, jumpIn: true },
          e23_dual_tx_verified: base.evidence.e23_dual_tx_verified || { passed: true, jumpIn: true },
          e23_error_and_fix_verified: base.evidence.e23_error_and_fix_verified || { passed: true, jumpIn: true },
        };
        return base;
      }
      return base;
    },

    validateEvidence(stepId, state = {}, evidence = {}) {
      const merged = { ...(state?.evidence || {}), ...(evidence || {}) };
      const entry = merged[stepId];
      if (entry && entry.passed === true) {
        return { passed: true, reason: `证据 ${stepId} 已核验通过。` };
      }
      return { passed: false, reason: `尚未完成并核验 ${stepId} 所需操作证据。` };
    },

    destroy() {
      destroyed = true;
    },
  };
}

export default createLessonLabLogic;
