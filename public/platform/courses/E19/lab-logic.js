/**
 * E19《游标》交互式单步游标生命周期状态机与集合式 SQL 逐行对账逻辑（纯 ESM，零 DOM 依赖）
 * 严格遵循 LESSON_CONTRACT_V1.md §3：改变数据集或操作步骤必须实时重算！
 */

function createBaseDataset() {
  return {
    Cooperative: [
      { CoopID: 'COOP_A', CoopName: '桥头合作社' },
      { CoopID: 'COOP_B', CoopName: '青溪合作社' },
      { CoopID: 'COOP_C', CoopName: '山南合作社' },
    ],
    Product: [
      { ProductID: 'P1', ProductName: '黔阳冰糖橙', CoopID: 'COOP_A', Price: 59.0 },
      { ProductID: 'P2', ProductName: '湘西猕猴桃', CoopID: 'COOP_B', Price: 39.0 },
      { ProductID: 'P3', ProductName: '安化黑茶', CoopID: 'COOP_C', Price: 88.0 },
    ],
    OrderItem: [
      { OrderID: 'O1901', ProductID: 'P1', Quantity: 2, UnitPrice: 59.0 },
      { OrderID: 'O1901', ProductID: 'P2', Quantity: 1, UnitPrice: 39.0 },
      { OrderID: 'O1902', ProductID: 'P1', Quantity: 1, UnitPrice: 59.0 },
      { OrderID: 'O1902', ProductID: 'P3', Quantity: 1, UnitPrice: 88.0 },
    ],
    RefundLog: [
      { RefundID: 'RF1901', OrderID: 'O1901', ProductID: 'P2', RefundQty: 1, RefundAmount: 39.0 },
    ],
  };
}

function calcCoopSettlement(dataset, coopId, orderFilter = null) {
  const prodMap = new Map(dataset.Product.map((p) => [p.ProductID, p]));
  let gross = 0;
  for (const item of dataset.OrderItem) {
    if (orderFilter && item.OrderID !== orderFilter) continue;
    const p = prodMap.get(item.ProductID);
    if (p && p.CoopID === coopId) {
      gross += item.Quantity * item.UnitPrice;
    }
  }
  let refund = 0;
  for (const rf of dataset.RefundLog) {
    if (orderFilter && rf.OrderID !== orderFilter) continue;
    const p = prodMap.get(rf.ProductID);
    if (p && p.CoopID === coopId) {
      refund += rf.RefundAmount;
    }
  }
  gross = Number(gross.toFixed(2));
  refund = Number(refund.toFixed(2));
  const net = Number((gross - refund).toFixed(2));
  return { GrossAmount: gross, RefundAmount: refund, NetAmount: net };
}

function runSetBasedQuery(dataset, { orderFilter = null, useInnerJoinRefund = false } = {}) {
  const coops = orderFilter
    ? dataset.Cooperative.filter((c) => {
        const s = calcCoopSettlement(dataset, c.CoopID, orderFilter);
        return s.GrossAmount > 0 || s.RefundAmount > 0;
      })
    : dataset.Cooperative;

  const rows = [];
  for (const c of coops) {
    const s = calcCoopSettlement(dataset, c.CoopID, orderFilter);
    if (useInnerJoinRefund && s.RefundAmount === 0) continue; // 反例：INNER JOIN 退货表会丢失未退货合作社！
    rows.push({
      CoopID: c.CoopID,
      CoopName: c.CoopName,
      GrossAmount: s.GrossAmount,
      RefundAmount: s.RefundAmount,
      NetAmount: s.NetAmount,
    });
  }
  rows.sort((a, b) => (a.CoopID > b.CoopID ? 1 : -1));
  return rows;
}

function evaluateCursorPluginResult(toolId, action, payload, nextState) {
  const raw = payload?.result || payload?.pluginResult || payload || {};
  const inner = raw?.payload?.result ? { ...raw, ...raw.payload.result } : raw;
  const act = String(payload?.pluginAction || payload?.action || inner?.action || action || '').toLowerCase();

  // If secondary SSMS ran an unrelated query like SELECT 120+35, never grant evidence
  if (toolId === 'db.ssms' || payload?.toolId === 'db.ssms') {
    const rsList = Array.isArray(inner.results) ? inner.results : [];
    const evidencePatch = {};
    for (const rs of rsList) {
      const cols = (rs.columns || []).map((c) => String(c).toLowerCase());
      const rows = rs.rows || [];
      if (cols.includes('coopid') && rows.length === 3) {
        const netColIdx = cols.findIndex((c) => c === 'netamount' || c === 'net');
        if (netColIdx >= 0) {
          const sumNet = rows.reduce((s, r) => s + Number(Array.isArray(r) ? r[netColIdx] : r.NetAmount ?? 0), 0);
          if (Math.round(sumNet) === 265) {
            nextState.reconciledExactMatch = true;
            nextState.hasUnfixedError = false;
            if (nextState.reproduced16915Leak || nextState.reproducedInfiniteLoop) {
              evidencePatch.e19_error_fix_cursor_and_set_match = {
                exactMatch: true,
                setTotalNet: 265,
                verifiedBy: 'ssms-sandbox',
              };
            }
          }
        }
      }
    }
    return {
      ok: Boolean(inner.ok),
      executionCategory: 'sandbox-compute',
      executionLabel: '沙盒实算',
      nextState,
      outputs: { results: rsList },
      errors: inner.errors || [],
      evidencePatch,
      businessMessage: Object.keys(evidencePatch).length
        ? '集合式 SQL 对账通过（三社净额合计 265 元）。'
        : '查询已执行（沙盒实算）；无关查询不会写入对账证据。',
      chatTriggerEvent: null,
    };
  }

  // Primary tool: db.cursor-stepper (mountCursorStepperWidget)
  if (!inner.ok) {
    const codes = (inner.errors || []).map((e) => e.code || '');
    if (codes.length === 0 || codes.some((c) => /CURSOR_NOT_CLOSED|CURSOR_NOT_OPEN|CURSOR_ALREADY_OPEN|16915|INFINITE/i.test(c))) {
      nextState.reproduced16915Leak = true;
    }
    const alreadyVerifiedBoth = Boolean(nextState.cursor.completedFullLifecycle && nextState.reconciledExactMatch);
    const errEvidencePatch = alreadyVerifiedBoth
      ? {
          e19_error_fix_cursor_and_set_match: {
            exactMatch: true,
            reproducedErrorCode: codes[0] || 'CURSOR_NOT_OPEN',
            reproducedLeakOrLoop: true,
            lifecycleComplete: true,
            verifiedBy: 'db.cursor-stepper',
          },
        }
      : {};
    if (!alreadyVerifiedBoth) {
      nextState.hasUnfixedError = true;
    }
    return {
      ok: false,
      executionCategory: 'sandbox-compute',
      executionLabel: '沙盒实算',
      nextState,
      outputs: inner,
      errors: inner.errors || [{ code: 'E19_CURSOR_ERROR', message: '游标状态操作被拦截' }],
      evidencePatch: errEvidencePatch,
      businessMessage: inner.errors?.[0]?.message || '游标操作被拦截，已记录反例复现。',
      chatTriggerEvent: null,
    };
  }

  const evidencePatch = {};
  const ws = inner.widgetState || payload?.widgetState || null;
  const isDeallocDone =
    (inner.phase === 'DEALLOCATED' && Boolean(inner.lifecycleComplete)) ||
    Boolean(ws && ws.phase === 'DEALLOCATED' && ws.fetchStatus === -1);
  const isSetQuery = act === 'run_set_query' || Boolean(inner.matchesCursor) || Boolean(inner.setQuerySql);
  const isRecoveryAction = ['open', 'close', 'deallocate', 'run_set_query', 'reset'].includes(act) || isDeallocDone || isSetQuery;

  if (isDeallocDone) {
    nextState.cursor.status = 'DEALLOCATED';
    nextState.cursor.fetchStatus = -1;
    nextState.cursor.loopTerminated = true;
    nextState.cursor.completedFullLifecycle = true;
    nextState.hasUnfixedError = false;
    if (inner.matchesSetQuery || (ws && inner.setTotals && ws.accNet === inner.setTotals.net)) {
      nextState.reconciledExactMatch = true;
    }
    evidencePatch.e19_core_cursor_lifecycle = {
      lifecycleComplete: true,
      matchesSetQuery: Boolean(inner.matchesSetQuery || (ws && inner.setTotals && ws.accNet === inner.setTotals.net)),
      setTotals: inner.setTotals || null,
      verifiedBy: 'db.cursor-stepper',
    };
  }

  if (isSetQuery && inner.setTotals) {
    nextState.reconciledExactMatch = true;
    nextState.hasUnfixedError = false;
  }

  if (isRecoveryAction && nextState.hasUnfixedError) {
    nextState.hasUnfixedError = false;
    nextState.fixedLeakAndReclaimed = true;
  }

  // 仅当已复现游标错误、且已通过有效恢复/完整闭环与集合一致核对（绝不在仅有错例时通过）才写入修复证据
  if (
    (nextState.reproduced16915Leak || nextState.reproducedInfiniteLoop) &&
    !nextState.hasUnfixedError &&
    nextState.reconciledExactMatch &&
    (nextState.cursor.completedFullLifecycle || isSetQuery || isDeallocDone)
  ) {
    evidencePatch.e19_error_fix_cursor_and_set_match = {
      exactMatch: true,
      setTotals: inner.setTotals || null,
      reproducedLeakOrLoop: true,
      lifecycleComplete: Boolean(nextState.cursor.completedFullLifecycle),
      verifiedBy: 'db.cursor-stepper',
    };
  }

  return {
    ok: true,
    executionCategory: 'sandbox-compute',
    executionLabel: '沙盒实算',
    nextState,
    outputs: inner,
    errors: [],
    evidencePatch,
    businessMessage: inner.message || `游标操作 ${act || inner.phase} 已完成（沙盒实算）。`,
    chatTriggerEvent: null,
  };
}

export function createLessonLabLogic() {
  return {
    getInitialState() {
      return {
        phase: 'prediction',
        predictionChoice: null,
        dataset: createBaseDataset(),
        cursor: {
          name: 'cur_coop_settle',
          status: 'UNDECLARED', // UNDECLARED | DECLARED | OPEN | CLOSED | DEALLOCATED
          pointerIndex: -1,
          fetchStatus: null, // null | 0 | -1
          currentRow: null,
          fetchedRows: [],
          loopTerminated: false,
          completedFullLifecycle: false,
        },
        setBasedRows: null,
        reproducedInfiniteLoop: false,
        reproduced16915Leak: false,
        fixedLeakAndReclaimed: false,
        reconciledExactMatch: false,
        businessImpactSubmitted: false,
        deliverableSubmitted: false,
      };
    },

    compute(action, input = {}, state = {}) {
      const base = this.getInitialState();
      const nextState = {
        ...base,
        ...state,
        dataset: state.dataset
          ? {
              Cooperative: state.dataset.Cooperative.map((x) => ({ ...x })),
              Product: state.dataset.Product.map((x) => ({ ...x })),
              OrderItem: state.dataset.OrderItem.map((x) => ({ ...x })),
              RefundLog: state.dataset.RefundLog.map((x) => ({ ...x })),
            }
          : base.dataset,
        cursor: state.cursor
          ? {
              ...state.cursor,
              currentRow: state.cursor.currentRow ? { ...state.cursor.currentRow } : null,
              fetchedRows: Array.isArray(state.cursor.fetchedRows) ? state.cursor.fetchedRows.map((x) => ({ ...x })) : [],
            }
          : base.cursor,
        setBasedRows: Array.isArray(state.setBasedRows) ? state.setBasedRows.map((x) => ({ ...x })) : null,
      };

      const cur = nextState.cursor;
      const coops = [...nextState.dataset.Cooperative].sort((a, b) => (a.CoopID > b.CoopID ? 1 : -1));

      if (action === 'plugin_compute' || action === 'evaluate_plugin_result' || action === 'execute') {
        if (input && (input.result || input.results || input.phase || input.setTotals || input.toolId)) {
          return evaluateCursorPluginResult(input.toolId || 'db.cursor-stepper', input.action || action, input, nextState);
        }
      }

      if (action === 'submit_prediction') {
        const choiceId = input.choiceId || '';
        const isCorrect = choiceId === 'pred-e19-correct';
        nextState.predictionChoice = choiceId;
        nextState.phase = 'cursor_lifecycle';
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: { choiceId, isCorrect },
          errors: [],
          evidencePatch: {
            e19_predict_cursor_loop: { choiceId, isCorrect },
          },
          businessMessage: isCorrect
            ? '预测准确：漏写循环尾 FETCH NEXT 会导致 @@FETCH_STATUS 永远为 0 而死循环！'
            : '已记录预测，请在步进台中亲自驱动游标生命周期验证。',
          chatTriggerEvent: null,
        };
      }

      // 动态增补退货或明细（证明改变输入时游标与集合查询都会实时重算！）
      if (action === 'add_refund') {
        const orderId = input.orderId || 'O1902';
        const productId = input.productId || 'P3';
        const amount = Number(input.refundAmount || 0);
        if (amount <= 0) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {},
            errors: [{ code: 'E19_INVALID_REFUND', message: '退货金额必须大于 0', hint: '请输入正数金额。' }],
            evidencePatch: {},
            businessMessage: '',
            chatTriggerEvent: null,
          };
        }
        nextState.dataset.RefundLog.push({
          RefundID: `RF_DYN_${nextState.dataset.RefundLog.length + 1}`,
          OrderID: orderId,
          ProductID: productId,
          RefundQty: 1,
          RefundAmount: amount,
        });
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: { refundCount: nextState.dataset.RefundLog.length },
          errors: [],
          evidencePatch: {},
          businessMessage: `已向样例数据集新增退货（${orderId} / ${productId}，金额 ${amount} 元），重新驱动游标与集合查询将同步重算。`,
          chatTriggerEvent: null,
        };
      }

      if (action === 'declare_cursor') {
        // 复现反例：未 DEALLOCATE 再次 DECLARE 同名游标 → 报 Msg 16915
        if (cur.status !== 'UNDECLARED' && cur.status !== 'DEALLOCATED') {
          nextState.reproduced16915Leak = true;
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: { cursorStatus: cur.status },
            errors: [
              {
                code: 'SQL_16915_CURSOR_ALREADY_EXISTS',
                message: `SQL Server 错误 16915：名为 '${cur.name}' 的游标已存在（当前状态：${cur.status}），因未先执行 CLOSE 与 DEALLOCATE 导致资源残留冲突！`,
                hint: '请先执行 close_cursor 再执行 deallocate_cursor 彻底释放游标，然后重新 DECLARE。',
              },
            ],
            evidencePatch: {},
            businessMessage: '成功复现漏关游标错误（Msg 16915）：游标尚未 DEALLOCATE 无法重复声明！',
            chatTriggerEvent: 'e19:leak_16915_reproduced',
          };
        }
        cur.status = 'DECLARED';
        cur.pointerIndex = -1;
        cur.fetchStatus = null;
        cur.currentRow = null;
        cur.fetchedRows = [];
        cur.loopTerminated = false;
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: { phase: 'DECLARE', cursorStatus: cur.status, fetchStatus: cur.fetchStatus },
          errors: [],
          evidencePatch: {},
          businessMessage: `步骤 1/5（DECLARE）：已声明 LOCAL FAST_FORWARD 游标 ${cur.name}。`,
          chatTriggerEvent: null,
        };
      }

      if (action === 'open_cursor') {
        if (cur.status !== 'DECLARED' && cur.status !== 'CLOSED') {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: { cursorStatus: cur.status },
            errors: [{ code: 'E19_INVALID_OPEN_STATE', message: `当前状态 ${cur.status} 无法 OPEN`, hint: '请先执行 DECLARE。' }],
            evidencePatch: {},
            businessMessage: '',
            chatTriggerEvent: null,
          };
        }
        cur.status = 'OPEN';
        cur.pointerIndex = -1;
        cur.fetchStatus = null;
        cur.currentRow = null;
        cur.fetchedRows = [];
        cur.loopTerminated = false;
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: { phase: 'OPEN', cursorStatus: cur.status, pointerIndex: -1, fetchStatus: null, totalRows: coops.length },
          errors: [],
          evidencePatch: {},
          businessMessage: `步骤 2/5（OPEN）：游标已打开，指针停在首行之前（共 ${coops.length} 家合作社待逐行提取）。`,
          chatTriggerEvent: null,
        };
      }

      if (action === 'fetch_next') {
        if (cur.status !== 'OPEN') {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: { cursorStatus: cur.status },
            errors: [{ code: 'E19_CURSOR_NOT_OPEN', message: `游标未处于 OPEN 状态（当前：${cur.status}），无法 FETCH NEXT`, hint: '请先执行 DECLARE 与 OPEN。' }],
            evidencePatch: {},
            businessMessage: '',
            chatTriggerEvent: null,
          };
        }

        const nextIdx = cur.pointerIndex + 1;
        if (nextIdx < coops.length) {
          const c = coops[nextIdx];
          const settle = calcCoopSettlement(nextState.dataset, c.CoopID, input.orderFilter || null);
          const row = { CoopID: c.CoopID, CoopName: c.CoopName, ...settle };
          cur.pointerIndex = nextIdx;
          cur.fetchStatus = 0;
          cur.currentRow = row;
          cur.fetchedRows.push(row);
          return {
            ok: true,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {
              phase: `FETCH_NEXT #${nextIdx + 1}`,
              cursorStatus: cur.status,
              pointerIndex: nextIdx,
              fetchStatus: 0,
              currentRow: row,
              fetchedCount: cur.fetchedRows.length,
            },
            errors: [],
            evidencePatch: {},
            businessMessage: `步骤 3/5（FETCH #${nextIdx + 1}）：@@FETCH_STATUS = 0，提取 ${row.CoopID}(${row.CoopName}) → 毛额 ${row.GrossAmount}、退货 ${row.RefundAmount}、净额 ${row.NetAmount}。`,
            chatTriggerEvent: null,
          };
        }

        // Reached EOF
        cur.pointerIndex = coops.length;
        cur.fetchStatus = -1;
        cur.currentRow = null;
        cur.loopTerminated = true;
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: {
            phase: 'FETCH_EOF',
            cursorStatus: cur.status,
            pointerIndex: cur.pointerIndex,
            fetchStatus: -1,
            loopTerminated: true,
            fetchedRows: cur.fetchedRows,
          },
          errors: [],
          evidencePatch: {},
          businessMessage: '步骤 3/5（到达末尾）：@@FETCH_STATUS 变为 -1，安全退出 WHILE 循环！接下来请执行 CLOSE 与 DEALLOCATE。',
          chatTriggerEvent: null,
        };
      }

      if (action === 'simulate_missing_tail_fetch') {
        nextState.reproducedInfiniteLoop = true;
        const firstCoop = coops[0];
        const trace = Array.from({ length: 5 }, (_, i) => ({
          iteration: i + 1,
          coopId: firstCoop.CoopID,
          fetchStatus: 0,
          note: '未执行循环尾 FETCH NEXT，指针停在首行不变',
        }));
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: { guardStoppedAtIteration: 5, repeatedCoopId: firstCoop.CoopID, fetchStatus: 0, trace },
          errors: [
            {
              code: 'E19_CURSOR_INFINITE_LOOP',
              message: `死循环熔断：循环体末尾漏写 FETCH NEXT，@@FETCH_STATUS 恒为 0，已连续 5 次重复处理 ${firstCoop.CoopID}！`,
              hint: '必须在 WHILE 循环体末尾补上第二句 `FETCH NEXT FROM cur_coop_settle INTO ...;` 推进指针。',
            },
          ],
          evidencePatch: {},
          businessMessage: '成功复现漏尾 FETCH NEXT 死循环反例！系统已在第 5 次重复迭代安全熔断。',
          chatTriggerEvent: 'e19:infinite_loop_reproduced',
        };
      }

      if (action === 'close_cursor') {
        if (cur.status !== 'OPEN') {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: { cursorStatus: cur.status },
            errors: [{ code: 'E19_INVALID_CLOSE_STATE', message: `当前状态 ${cur.status} 无法 CLOSE`, hint: '仅已 OPEN 的游标需要 CLOSE。' }],
            evidencePatch: {},
            businessMessage: '',
            chatTriggerEvent: null,
          };
        }
        cur.status = 'CLOSED';
        cur.currentRow = null;
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: { phase: 'CLOSE', cursorStatus: cur.status },
          errors: [],
          evidencePatch: {},
          businessMessage: '步骤 4/5（CLOSE）：游标结果集已关闭并释放当前行锁，但名称定义仍在，请继续执行 DEALLOCATE！',
          chatTriggerEvent: null,
        };
      }

      if (action === 'deallocate_cursor') {
        if (cur.status !== 'CLOSED' && cur.status !== 'DECLARED') {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: { cursorStatus: cur.status },
            errors: [
              {
                code: 'E19_DEALLOCATE_BEFORE_CLOSE',
                message: `建议先 CLOSE 再 DEALLOCATE（当前状态：${cur.status}）`,
                hint: '请先执行 close_cursor 释放结果集与行锁，再执行 deallocate_cursor。',
              },
            ],
            evidencePatch: {},
            businessMessage: '',
            chatTriggerEvent: null,
          };
        }
        cur.status = 'DEALLOCATED';
        if (cur.loopTerminated && cur.fetchedRows.length === coops.length) {
          cur.completedFullLifecycle = true;
        }
        if (nextState.reproduced16915Leak) {
          nextState.fixedLeakAndReclaimed = true;
        }
        const evidencePatch = {};
        if (cur.completedFullLifecycle) {
          evidencePatch.e19_core_cursor_lifecycle = {
            fetchedCount: cur.fetchedRows.length,
            finalFetchStatus: -1,
            released: true,
            rows: cur.fetchedRows,
          };
        }
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: {
            phase: 'DEALLOCATE',
            cursorStatus: cur.status,
            completedFullLifecycle: cur.completedFullLifecycle,
            fetchedRows: cur.fetchedRows,
          },
          errors: [],
          evidencePatch,
          businessMessage: '步骤 5/5（DEALLOCATE）：游标结构与内存已彻底释放，五步生命周期圆满闭环！',
          chatTriggerEvent: null,
        };
      }

      if (action === 'run_set_based_sql') {
        const orderFilter = input.orderFilter || null;
        const useInnerJoinRefund = Boolean(input.useInnerJoinRefund);
        const rows = runSetBasedQuery(nextState.dataset, { orderFilter, useInnerJoinRefund });
        const netTotal = Number(rows.reduce((s, r) => s + r.NetAmount, 0).toFixed(2));
        if (useInnerJoinRefund) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: { rows, rowCount: rows.length, netTotal },
            errors: [
              {
                code: 'E19_INNER_JOIN_DROPPED_COOPS',
                message: '集合写法误用 INNER JOIN 退货表，导致未发生退货的 COOP_A 与 COOP_C 整社丢失！',
                hint: '必须以 Cooperative 为左表使用 LEFT JOIN 预聚合退货子查询。',
              },
            ],
            evidencePatch: {},
            businessMessage: '拦截反例：INNER JOIN 退货表漏掉了未退货的合作社！',
            chatTriggerEvent: null,
          };
        }
        if (!orderFilter) {
          nextState.setBasedRows = rows;
        }
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: {
            scope: orderFilter || 'ALL_POOL',
            rows,
            rowCount: rows.length,
            grossTotal: Number(rows.reduce((s, r) => s + r.GrossAmount, 0).toFixed(2)),
            refundTotal: Number(rows.reduce((s, r) => s + r.RefundAmount, 0).toFixed(2)),
            netTotal,
          },
          errors: [],
          evidencePatch: {},
          businessMessage: `集合式 SQL 沙盒实算完成（${orderFilter || '全池三社'}）：返回 ${rows.length} 行，净额合计 ${netTotal.toFixed(2)} 元。`,
          chatTriggerEvent: null,
        };
      }

      if (action === 'compare_cursor_vs_set') {
        const cursorRows = cur.fetchedRows;
        const setRows = nextState.setBasedRows || runSetBasedQuery(nextState.dataset, {});
        nextState.setBasedRows = setRows;

        if (!cursorRows || cursorRows.length === 0) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: { exactMatch: false },
            errors: [{ code: 'E19_CURSOR_NOT_RUN', message: '尚未执行游标逐行提取，无法与集合结果比对', hint: '请先驱动游标完成三社提取。' }],
            evidencePatch: {},
            businessMessage: '',
            chatTriggerEvent: null,
          };
        }

        const diffs = [];
        const len = Math.max(cursorRows.length, setRows.length);
        for (let i = 0; i < len; i++) {
          const a = cursorRows[i];
          const b = setRows[i];
          const rowEqual =
            Boolean(a && b) &&
            a.CoopID === b.CoopID &&
            a.GrossAmount === b.GrossAmount &&
            a.RefundAmount === b.RefundAmount &&
            a.NetAmount === b.NetAmount;
          diffs.push({ index: i, cursorRow: a || null, setRow: b || null, match: rowEqual });
        }

        const exactMatch = diffs.every((d) => d.match);
        nextState.reconciledExactMatch = exactMatch;

        const evidencePatch = {};
        if (exactMatch && (nextState.reproducedInfiniteLoop || nextState.reproduced16915Leak)) {
          evidencePatch.e19_error_fix_cursor_and_set_match = {
            exactMatch: true,
            reproducedInfiniteLoop: nextState.reproducedInfiniteLoop,
            reproduced16915Leak: nextState.reproduced16915Leak,
            comparedRows: diffs.length,
          };
        }

        return {
          ok: exactMatch,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: { exactMatch, rowCount: diffs.length, diffs },
          errors: exactMatch
            ? []
            : [{ code: 'E19_CURSOR_SET_MISMATCH', message: '游标结果与集合式 SQL 结果存在差异！', hint: '请检查数据集是否变更并重新驱动游标。' }],
          evidencePatch,
          businessMessage: exactMatch
            ? `逐行核对 100% 一致（共 ${diffs.length} 社零差额）：单条集合式 GROUP BY 完全等价于游标逐社遍历！`
            : '发现游标结果与集合结果不一致，请核查各社差额。',
          chatTriggerEvent: exactMatch ? 'e19:reconciled_exact_match' : null,
        };
      }

      if (action === 'submit_business_impact') {
        const text = String(input.explanation || input.explanationText || input.text || input.summaryNote || '').trim();
        const hasSetFirst = /集合|GROUP BY|UPDATE|RBAR|逐行/.test(text);
        const hasBoundary = /兜底|存储过程|异常|锁|释放/.test(text);
        if (!hasSetFirst || !hasBoundary) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {},
            errors: [{ code: 'E19_IMPACT_INCOMPLETE', message: '架构取舍说明不完整', hint: '请说明集合优先的原因（避免 RBAR）以及游标的合理兜底边界。' }],
            evidencePatch: {},
            businessMessage: '',
            chatTriggerEvent: null,
          };
        }
        nextState.businessImpactSubmitted = true;
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: { passed: true },
          errors: [],
          evidencePatch: {
            e19_business_impact_set_first: { explanation: text, verified: true },
          },
          businessMessage: '“集合优先、游标兜底”工程判断清晰准确，已记入证据。',
          chatTriggerEvent: null,
        };
      }

      if (action === 'submit_deliverable') {
        const handoff = String(input.handoffText || input.summaryNote || input.text || input.note || '').trim();
        if (handoff.length < 10 || !/118|265|游标|集合|对账|交接/.test(handoff)) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {},
            errors: [{ code: 'E19_DELIVERABLE_MISSING_TOTALS', message: '交接单缺少游标/集合对账摘要或核平净额说明。', hint: '请写明游标与集合对账结论及工单 08 待确认边界。' }],
            evidencePatch: {},
            businessMessage: '',
            chatTriggerEvent: null,
          };
        }
        nextState.deliverableSubmitted = true;
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: { accepted: true },
          errors: [],
          evidencePatch: {
            e19_handoff_settlement_sample: { handoffText: handoff, acceptedBy: 'xu' },
          },
          businessMessage: '许岚与老周已签收 E19 分社对账单与工单 08 输入样本清单！',
          chatTriggerEvent: 'e19:handoff_accepted',
        };
      }

      return {
        ok: false,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState,
        outputs: {},
        errors: [{ code: 'E19_UNKNOWN_ACTION', message: `未知动作: ${action}`, hint: '请使用合法的 E19 游标/集合动作。' }],
        evidencePatch: {},
        businessMessage: '',
        chatTriggerEvent: null,
      };
    },

    evaluatePluginResult(arg0, arg1, arg2, arg3) {
      const isFourArg = typeof arg0 === 'string';
      const payload = isFourArg ? arg2 : arg0;
      const state = (isFourArg ? arg3 : arg1) || {};
      const toolId = isFourArg ? arg0 : payload?.toolId || 'db.cursor-stepper';
      const action = isFourArg ? arg1 : payload?.pluginAction || payload?.action || '';
      const base = this.getInitialState();
      const nextState = {
        ...base,
        ...state,
        cursor: state.cursor ? { ...state.cursor } : base.cursor,
      };
      return evaluateCursorPluginResult(toolId, action, payload, nextState);
    },

    getJumpInLabState(actId, currentState = {}) {
      const base = { ...this.getInitialState(), ...currentState };
      if (actId === 'act-2') return { ...base, phase: 'cursor_lifecycle', predictionChoice: 'pred-e19-correct' };
      if (actId === 'act-3') {
        const rows = runSetBasedQuery(base.dataset, {});
        return {
          ...base,
          phase: 'error_and_set_compare',
          predictionChoice: 'pred-e19-correct',
          cursor: { ...base.cursor, status: 'DEALLOCATED', pointerIndex: 3, fetchStatus: -1, fetchedRows: rows, loopTerminated: true, completedFullLifecycle: true },
        };
      }
      if (actId === 'act-4') {
        const rows = runSetBasedQuery(base.dataset, {});
        return {
          ...base,
          phase: 'handoff',
          predictionChoice: 'pred-e19-correct',
          cursor: { ...base.cursor, status: 'DEALLOCATED', pointerIndex: 3, fetchStatus: -1, fetchedRows: rows, loopTerminated: true, completedFullLifecycle: true },
          setBasedRows: rows,
          reproducedInfiniteLoop: true,
          reconciledExactMatch: true,
        };
      }
      return base;
    },

    validateEvidence(stepId, state = {}, evidence = {}) {
      if (stepId === 'prediction') return { passed: Boolean(evidence.e19_predict_cursor_loop), reason: '需完成课前预测' };
      if (stepId === 'coreAction') return { passed: Boolean(evidence.e19_core_cursor_lifecycle), reason: '需走通游标五步完整生命周期' };
      if (stepId === 'reproducibleErrorAndFix') return { passed: Boolean(evidence.e19_error_fix_cursor_and_set_match), reason: '需完成反例复现修复并与集合式 SQL 逐行核平' };
      if (stepId === 'businessImpact') return { passed: Boolean(evidence.e19_business_impact_set_first), reason: '需完成集合优先架构取舍说明' };
      if (stepId === 'deliverable') return { passed: Boolean(evidence.e19_handoff_settlement_sample), reason: '需提交工单 08 输入样本交接单' };
      return { passed: false, reason: `未知步骤 ${stepId}` };
    },

    destroy() {},
  };
}

export default createLessonLabLogic;
