/**
 * E22（参数化存储过程、业务校验、触发器与事务一致性 · 苏瑾的最终测试）纯 ESM 动态计算逻辑
 * 零 DOM 依赖，支持 Node.js 与浏览器双端直接 import。
 * 运行口径：sandbox-compute（沙盒实算）；SQL Server 语句级 inserted / OUTPUT / DDL 触发器实测标注“隔离实库待验证”。
 */

const BASE_PRODUCTS = {
  P1: { productId: 'P1', name: '黔阳冰糖橙', coopId: 'COOP_A', price: 59.0, initStock: 40 },
  P2: { productId: 'P2', name: '麻阳冰糖橙礼盒', coopId: 'COOP_B', price: 39.0, initStock: 60 },
};

function round2(v) {
  return Math.round((Number(v) + Number.EPSILON) * 100) / 100;
}

function cloneStock(stockObj) {
  return { ...stockObj };
}

export function createLessonLabLogic(context = {}) {
  let destroyed = false;

  function getInitialState() {
    return {
      episodeId: 'E22',
      stock: {
        P1: BASE_PRODUCTS.P1.initStock,
        P2: BASE_PRODUCTS.P2.initStock,
      },
      orderItems: [],
      settlementLog: [],
      ddlGuardEnabled: false,
      predictionSubmitted: false,
      procValidated: false,
      txRollbackVerified: false,
      ddlGuardVerified: false,
      businessImpactSubmitted: false,
      deliverableSubmitted: false,
      e22EarlyConcurrencyFound: false,
      lastResult: null,
    };
  }

  function makeResult({
    ok,
    nextState,
    outputs,
    errors = [],
    evidencePatch = {},
    businessMessage = '',
    chatTriggerEvent = null,
  }) {
    return {
      ok,
      executionCategory: 'sandbox-compute',
      executionLabel: '沙盒实算',
      liveVerificationNote: '适用真实 SQL，当前为沙盒实算（SQL Server 语句级触发器/OUTPUT/DDL 触发器隔离实库待验证）',
      nextState,
      outputs,
      errors,
      evidencePatch,
      businessMessage,
      chatTriggerEvent,
    };
  }

  function compute(action, input = {}, state = getInitialState()) {
    if (destroyed) {
      return makeResult({
        ok: false,
        nextState: state,
        outputs: {},
        errors: [{ code: 'LAB_DESTROYED', message: '实验逻辑已卸载', hint: '请重新加载当前课次' }],
      });
    }

    const baseState = {
      ...getInitialState(),
      ...state,
      stock: state?.stock ? cloneStock(state.stock) : { P1: BASE_PRODUCTS.P1.initStock, P2: BASE_PRODUCTS.P2.initStock },
      orderItems: Array.isArray(state?.orderItems) ? [...state.orderItems] : [],
      settlementLog: Array.isArray(state?.settlementLog) ? [...state.settlementLog] : [],
    };

    // 复位练习库库存到 40/60 起点
    if (action === 'reset_stock') {
      const nextState = {
        ...baseState,
        stock: { P1: BASE_PRODUCTS.P1.initStock, P2: BASE_PRODUCTS.P2.initStock },
        orderItems: [],
        settlementLog: [],
      };
      return makeResult({
        ok: true,
        nextState,
        outputs: { stock: nextState.stock },
        businessMessage: '练习库库存已复位为 P1=40、P2=60。',
      });
    }

    // 1. 调用带参数存储过程 usp_PlaceOrder + 业务校验 + 触发器模式 + TRY/CATCH 事务一致性
    if (action === 'exec_place_order') {
      const orderId = String(input.orderId || 'O2201');
      const customerId = String(input.customerId || 'C1');
      const items = Array.isArray(input.items) && input.items.length > 0
        ? input.items
        : [
            { productId: 'P1', qty: 2, unitPrice: 59.0 },
            { productId: 'P2', qty: 3, unitPrice: 39.0 },
          ];
      const callerIncludesOutputKeyword = input.callerIncludesOutputKeyword !== undefined
        ? Boolean(input.callerIncludesOutputKeyword)
        : true;
      const useTryCatchTransaction = Boolean(input.useTryCatchTransaction);
      const triggerMode = String(input.triggerMode || 'set_audit_only');
      const startFromBaseline = Boolean(input.resetBeforeRun ?? true);

      const initialStock = startFromBaseline
        ? { P1: BASE_PRODUCTS.P1.initStock, P2: BASE_PRODUCTS.P2.initStock }
        : cloneStock(baseState.stock);

      const workingStock = cloneStock(initialStock);
      const insertedItems = [];
      let midFailure = null;

      // 逐行执行业务校验与库存扣减（模拟多行订单处理中的中途异常）
      for (let i = 0; i < items.length; i += 1) {
        const it = items[i];
        const prod = BASE_PRODUCTS[it.productId];
        const qty = Number(it.qty);
        const unitPrice = it.unitPrice !== undefined ? Number(it.unitPrice) : (prod ? prod.price : 0);

        if (!prod) {
          midFailure = {
            index: i,
            code: 'E22_UNKNOWN_PRODUCT',
            message: `商品 ${it.productId} 不存在，业务校验拦截`,
            hint: '请使用合法商品编号（如 P1 / P2）。',
          };
          break;
        }
        if (!Number.isInteger(qty) || qty <= 0 || !Number.isFinite(unitPrice) || unitPrice <= 0) {
          midFailure = {
            index: i,
            code: 'E22_INVALID_ORDER_PARAM',
            message: `业务校验拦截：第 ${i + 1} 行 ${it.productId} 的数量(${qty})或单价(${unitPrice})非法（必须 > 0）`,
            hint: '存储过程入口应校验 @Qty > 0 且 @UnitPrice > 0，拒绝写入异常单据。',
          };
          break;
        }
        if (qty > workingStock[it.productId]) {
          midFailure = {
            index: i,
            code: 'E22_INSUFFICIENT_STOCK',
            message: `库存校验拦截：第 ${i + 1} 行 ${it.productId} 购买 ${qty} 箱超过可用库存 ${workingStock[it.productId]} 箱`,
            hint: '库存不足时必须拦截扣减并返回失败状态码。',
          };
          break;
        }

        // 通过校验，扣减库存并写入明细
        workingStock[it.productId] -= qty;
        insertedItems.push({
          orderId,
          productId: it.productId,
          coopId: prod.coopId,
          qty,
          unitPrice,
          lineTotal: round2(qty * unitPrice),
        });
      }

      // 处理中途失败分支（验证无事务部分写入不一致 vs TRY/CATCH 原子回滚）
      if (midFailure) {
        const hasPartialWrites = insertedItems.length > 0;
        if (hasPartialWrites && !useTryCatchTransaction) {
          // 复现无事务导致的部分写入不一致脏数据！
          const partialSettlement = {};
          for (const row of insertedItems) {
            partialSettlement[row.coopId] = round2((partialSettlement[row.coopId] || 0) + row.lineTotal);
          }
          const outputs = {
            orderId,
            initialStock,
            finalStock: workingStock,
            committedItemsCount: insertedItems.length,
            failedAtIndex: midFailure.index,
            failureReason: midFailure.message,
            partialSettlement,
            atomicConsistent: false,
            outputParams: {
              resultCode: callerIncludesOutputKeyword ? -99 : null,
              orderAmount: callerIncludesOutputKeyword ? round2(insertedItems.reduce((s, r) => s + r.lineTotal, 0)) : null,
            },
          };
          return makeResult({
            ok: false,
            nextState: { ...baseState, stock: workingStock, lastResult: outputs },
            outputs,
            errors: [
              {
                code: 'E22_PARTIAL_WRITE_INCONSISTENCY',
                message: `中途异常导致部分写入不一致：第 ${midFailure.index + 1} 行失败（${midFailure.message}），但前 ${insertedItems.length} 行已扣库存（P1=${workingStock.P1}, P2=${workingStock.P2}）未回滚！`,
                hint: '请将多行下单过程包裹在 BEGIN TRAN + TRY/CATCH 中，捕获异常后执行 ROLLBACK TRAN 恢复原子一致。',
              },
            ],
            businessMessage: '未加事务导致订单失败却扣掉部分商品库存，出现账实不符的半截脏账！',
          });
        }

        if (hasPartialWrites && useTryCatchTransaction) {
          // TRY/CATCH + ROLLBACK TRAN 原子回滚成功！
          const rolledBackStock = cloneStock(initialStock);
          const outputs = {
            orderId,
            initialStock,
            finalStock: rolledBackStock,
            rolledBack: true,
            committedItemsCount: 0,
            failedAtIndex: midFailure.index,
            failureReason: midFailure.message,
            atomicConsistent: true,
            outputParams: {
              resultCode: callerIncludesOutputKeyword ? -99 : null,
              orderAmount: callerIncludesOutputKeyword ? 0 : null,
            },
          };
          const nextState = {
            ...baseState,
            stock: rolledBackStock,
            txRollbackVerified: true,
            lastResult: outputs,
          };
          return makeResult({
            ok: true,
            nextState,
            outputs,
            evidencePatch: {
              e22_tx_atomic_rollback_verified: {
                orderId,
                initialStock,
                finalStock: rolledBackStock,
                failedAtIndex: midFailure.index,
                atomicConsistent: true,
              },
            },
            businessMessage: `TRY/CATCH 捕获第 ${midFailure.index + 1} 行异常并执行 ROLLBACK TRAN，库存已原子恢复为 P1=${rolledBackStock.P1}、P2=${rolledBackStock.P2}，零部分写入！`,
            chatTriggerEvent: 'e22_tx_atomic_rollback_verified',
          });
        }

        // 首行即被业务校验拦住（单行/首行缺货或非法价格）
        const outputs = {
          orderId,
          initialStock,
          finalStock: cloneStock(initialStock),
          interceptedByValidation: true,
          outputParams: {
            resultCode: callerIncludesOutputKeyword ? -1 : null,
            orderAmount: callerIncludesOutputKeyword ? 0 : null,
          },
        };
        return makeResult({
          ok: false,
          nextState: { ...baseState, stock: cloneStock(initialStock), lastResult: outputs },
          outputs,
          errors: [{ code: midFailure.code, message: midFailure.message, hint: midFailure.hint }],
          businessMessage: `存储过程业务校验拦截成功，库存保持 P1=${initialStock.P1}、P2=${initialStock.P2} 不变。`,
        });
      }

      // 全部行校验通过，按 triggerMode 模拟触发器行为
      const settlementByCoop = {};
      if (triggerMode === 'double_deduct') {
        // 反例：触发器又扣了一次库存！
        for (const row of insertedItems) {
          workingStock[row.productId] -= row.qty;
          settlementByCoop[row.coopId] = round2((settlementByCoop[row.coopId] || 0) + row.lineTotal);
        }
        const outputs = {
          orderId,
          triggerMode,
          initialStock,
          finalStock: workingStock,
          orderTotal: round2(insertedItems.reduce((s, r) => s + r.lineTotal, 0)),
          settlementByCoop,
        };
        return makeResult({
          ok: false,
          nextState: { ...baseState, stock: workingStock, lastResult: outputs },
          outputs,
          errors: [{
            code: 'E22_DOUBLE_STOCK_DEDUCTION',
            message: `库存双扣缺陷：过程扣一次 + 触发器再扣一次，最终库存跌至 P1=${workingStock.P1}、P2=${workingStock.P2}`,
            hint: '请划清单一职责：仅在 usp_PlaceOrder 中扣库存，触发器改为 set_audit_only 仅写 SettlementLog。',
          }],
          businessMessage: `库存虚减一倍（P1=${workingStock.P1}, P2=${workingStock.P2}），须立刻移除触发器中的库存扣减。`,
        });
      }

      if (triggerMode === 'scalar_first' || triggerMode === 'scalar_last') {
        // 反例：标量触发器只处理 inserted 中的 1 行（模拟未扣减其余行或漏记其余合作社流水）
        const picked = triggerMode === 'scalar_first' ? insertedItems[0] : insertedItems[insertedItems.length - 1];
        const scalarStock = cloneStock(initialStock);
        scalarStock[picked.productId] -= picked.qty;
        settlementByCoop[picked.coopId] = picked.lineTotal;
        const orderTotal = round2(insertedItems.reduce((s, r) => s + r.lineTotal, 0));
        const settlementTotal = round2(Object.values(settlementByCoop).reduce((s, v) => s + v, 0));
        const outputs = {
          orderId,
          triggerMode,
          initialStock,
          finalStock: scalarStock,
          orderTotal,
          settlementByCoop,
          settlementTotal,
        };
        if (insertedItems.length > 1) {
          return makeResult({
            ok: false,
            nextState: { ...baseState, stock: scalarStock, lastResult: outputs },
            outputs,
            errors: [{
              code: 'E22_SCALAR_TRIGGER_ROW_LOSS',
              message: `标量触发器漏行：一次插入 ${insertedItems.length} 行仅处理了 ${picked.productId}（库存 P1=${scalarStock.P1}, P2=${scalarStock.P2}，结算仅 ${settlementTotal.toFixed(2)}/${orderTotal.toFixed(2)} 元）`,
              hint: 'SQL Server DML 触发器为语句级，必须用 FROM inserted JOIN Product GROUP BY (OrderID, CoopID) 集合写法。',
            }],
            businessMessage: `多行订单漏扣另一件商品且丢失合作社结算流水！`,
          });
        }
      }

      // 正常模式：set_audit_only（过程唯一扣减 + 触发器按 inserted 集合聚合写结算流水）
      for (const row of insertedItems) {
        settlementByCoop[row.coopId] = round2((settlementByCoop[row.coopId] || 0) + row.lineTotal);
      }
      const orderTotal = round2(insertedItems.reduce((s, r) => s + r.lineTotal, 0));
      const settlementTotal = round2(Object.values(settlementByCoop).reduce((s, v) => s + v, 0));

      const outputParams = {
        resultCode: callerIncludesOutputKeyword ? 0 : null,
        orderAmount: callerIncludesOutputKeyword ? orderTotal : null,
      };

      const outputs = {
        orderId,
        customerId,
        triggerMode: 'set_audit_only',
        initialStock,
        finalStock: workingStock,
        itemCount: insertedItems.length,
        orderTotal,
        settlementByCoop,
        settlementTotal,
        reconciled: Math.abs(orderTotal - settlementTotal) < 1e-9,
        outputParams,
      };

      if (!callerIncludesOutputKeyword) {
        return makeResult({
          ok: false,
          nextState: { ...baseState, stock: workingStock, lastResult: outputs },
          outputs,
          errors: [{
            code: 'E22_MISSING_OUTPUT_KEYWORD',
            message: 'EXEC 调用方遗漏 OUTPUT 关键字：外部接收变量 @ResultCode 与 @OrderAmount 仍为 NULL',
            hint: '定义存储过程与 EXEC 调用两处均须显式标明 OUTPUT。',
          }],
          businessMessage: '虽然库内已落单，但调用端因漏写 OUTPUT 未收到成功状态码。',
        });
      }

      const nextState = {
        ...baseState,
        stock: workingStock,
        orderItems: insertedItems,
        settlementLog: Object.entries(settlementByCoop).map(([coopId, amount]) => ({ orderId, coopId, amount })),
        procValidated: true,
        lastResult: outputs,
      };
      return makeResult({
        ok: true,
        nextState,
        outputs,
        evidencePatch: {
          e22_proc_and_multirow_ok: {
            orderId,
            finalStock: workingStock,
            orderTotal,
            settlementByCoop,
            settlementTotal,
            outputParams,
          },
        },
        businessMessage: `订单 ${orderId} 下单与三方对账闭合：库存 P1=${workingStock.P1}、P2=${workingStock.P2}，分社结算合计 ${settlementTotal.toFixed(2)} 元，OUTPUT 状态码 0。`,
        chatTriggerEvent: 'e22_proc_and_multirow_ok',
      });
    }

    // 2. 库级 DDL 触发器防误删表演练与 ON DATABASE 清理
    if (action === 'eval_ddl_guard') {
      const ddlGuardEnabled = Boolean(input.ddlGuardEnabled);
      const attemptedDdl = String(input.attemptedDdl || 'DROP TABLE dbo.OrderItem');
      const isCleanup = Boolean(input.isCleanup);
      const hasOnDatabase = Boolean(input.hasOnDatabase);

      if (isCleanup) {
        if (!hasOnDatabase) {
          return makeResult({
            ok: false,
            nextState: baseState,
            outputs: { isCleanup, hasOnDatabase },
            errors: [{
              code: 'E22_DDL_DROP_MISSING_SCOPE',
              message: '卸载库级 DDL 触发器失败：遗漏 ON DATABASE 作用域声明',
              hint: '必须执行 DROP TRIGGER trg_DB_FreezeSchema ON DATABASE 才能安全卸载。',
            }],
          });
        }
        return makeResult({
          ok: true,
          nextState: { ...baseState, ddlGuardEnabled: false, ddlGuardVerified: true },
          outputs: { isCleanup: true, hasOnDatabase: true, ddlGuardEnabled: false },
          evidencePatch: { e22_ddl_guard_cleaned: true },
          businessMessage: '已通过 ON DATABASE 安全卸载 DDL 触发器。',
        });
      }

      const isDestructive = /\b(DROP|ALTER)\s+TABLE\b/i.test(attemptedDdl);
      if (isDestructive && !ddlGuardEnabled) {
        return makeResult({
          ok: false,
          nextState: baseState,
          outputs: { attemptedDdl, ddlGuardEnabled, blocked: false },
          errors: [{
            code: 'E22_DDL_UNPROTECTED',
            message: `未开启 DDL 封板护栏，危险语句 “${attemptedDdl}” 将直接破坏核心表结构！`,
            hint: '请启用库级 DDL 触发器（ON DATABASE FOR DROP_TABLE, ALTER_TABLE）并配合 ROLLBACK 拦截。',
          }],
        });
      }

      return makeResult({
        ok: true,
        nextState: { ...baseState, ddlGuardEnabled: true, ddlGuardVerified: true },
        outputs: {
          attemptedDdl,
          ddlGuardEnabled: true,
          blocked: isDestructive,
          eventDataAudit: { eventType: 'DROP_TABLE', action: 'ROLLBACK' },
        },
        evidencePatch: { e22_ddl_guard_verified: { attemptedDdl, blocked: isDestructive } },
        businessMessage: `库级 DDL 触发器成功拦截 “${attemptedDdl}” 并记录 EVENTDATA() 审计日志。`,
      });
    }

    // 3. 预测 / 100 箱覆盖边界（含 R22 彩排拦截） / 交接
    if (action === 'submit_prediction') {
      const ok = input.choiceId === 'pred-e22-right' || input.choiceId === 'rep-e22-split';
      return makeResult({
        ok,
        nextState: { ...baseState, predictionSubmitted: ok ? true : baseState.predictionSubmitted },
        outputs: { choiceId: input.choiceId, matched: ok },
        errors: ok ? [] : [{ code: 'E22_PREDICTION_MISMATCH', message: '请核对职责重叠与 SQL Server 语句级触发器语义', hint: 'SQL Server DML 触发器一次批量插入只触发 1 次，inserted 包含全部行。' }],
        evidencePatch: ok ? { e22_prediction_done: { choiceId: input.choiceId } } : {},
      });
    }

    if (action === 'submit_business_impact') {
      const proactiveCatchOneBox = Boolean(input.proactiveCatchOneBox);
      const summary = String(input.explanation || input.text || input.impact || input.summary || '').trim();
      const ok = summary.length >= 8;
      return makeResult({
        ok,
        nextState: {
          ...baseState,
          businessImpactSubmitted: ok ? true : baseState.businessImpactSubmitted,
          e22EarlyConcurrencyFound: ok ? proactiveCatchOneBox : baseState.e22EarlyConcurrencyFound,
        },
        outputs: {
          summary,
          proactiveCatchOneBox,
          e23RouteHint: proactiveCatchOneBox ? 'E23_PROACTIVE_REHEARSAL' : 'E23_STANDARD_HANDOVER',
          stock100AfterTwoOrders: 98,
        },
        errors: ok ? [] : [{ code: 'E22_IMPACT_TOO_SHORT', message: '边界分析说明过短', hint: '请说明 100 箱测试局限性及无事务回滚的业务风险。' }],
        evidencePatch: ok ? {
          e22_business_impact_done: {
            summary,
            e22EarlyConcurrencyFound: proactiveCatchOneBox,
          },
        } : {},
        businessMessage: proactiveCatchOneBox
          ? '已登记 R22 彩排前瞻拦截（E22_EARLY_CONCURRENCY_FOUND），将在 E23 彩排副本验证 1 箱并发，绝不捏造线上受害者！'
          : '已如实标注 100 箱测试局限性，将极低库存并发列为待测项交接至 E23。',
      });
    }

    if (action === 'submit_deliverable') {
      const liveDisclaimer = Boolean(input.includeLiveDisclaimer ?? true);
      if (!liveDisclaimer) {
        return makeResult({
          ok: false,
          nextState: baseState,
          outputs: {},
          errors: [{ code: 'E22_MISSING_LIVE_DISCLAIMER', message: '交接单必须如实标注“隔离实库待验证”', hint: '不得用沙盒或 SQLite 触发器冒充 SQL Server 实测。' }],
        });
      }
      return makeResult({
        ok: true,
        nextState: { ...baseState, deliverableSubmitted: true },
        outputs: {
          status: 'submitted_to_xu',
          liveDisclaimer,
          e22EarlyConcurrencyFound: baseState.e22EarlyConcurrencyFound,
        },
        evidencePatch: {
          e22_deliverable_done: {
            target: 'xu',
            liveDisclaimer,
            e22EarlyConcurrencyFound: baseState.e22EarlyConcurrencyFound,
          },
        },
        businessMessage: '已向许岚提交 T08B 存储过程与触发器复测报告及测试覆盖边界声明。',
        chatTriggerEvent: 'e22_deliverable_done',
      });
    }

    // 4. 对接公共插件 db.tsql-lab（run_proc / plugin_compute）
    if (action === 'run_proc' || action === 'plugin_compute') {
      const raw = input && input.pluginResult ? input.pluginResult : input;
      const res = raw && raw.result && typeof raw.result === 'object' ? raw.result : raw;
      if (!res || typeof res !== 'object') {
        return makeResult({
          ok: false,
          nextState: baseState,
          outputs: {},
          errors: [{ code: 'E22_EMPTY_PLUGIN_RESULT', message: '未收到存储过程与触发器计算结果', hint: '请选择模式并运行下单联调。' }],
        });
      }
      // 业务校验拦截并原子回滚（如数量 <= 0 返回 outputCode === -2，或 INSUFFICIENT_STOCK + rolledBack === true 且库存原子复原不变）
      const isRollbackIntercept = (
        res.rolledBack === true
        || res.atomicConsistent === true
        || res.outputCode === -2
        || (Array.isArray(res.errors) && res.errors.some((e) => e.code === 'INSUFFICIENT_STOCK' || e.code === 'INVALID_QTY_PARAM'))
      ) && res.stockAfter === res.initialStock && res.mode !== 'double_deduct_bug' && res.mode !== 'naive_single_row_trigger';

      if (isRollbackIntercept) {
        const nextState = { ...baseState, txRollbackVerified: true, lastResult: res };
        return makeResult({
          ok: true,
          nextState,
          outputs: res,
          evidencePatch: {
            e22_tx_atomic_rollback_verified: {
              outputCode: res.outputCode,
              initialStock: res.initialStock,
              stockAfter: res.stockAfter,
              rolledBack: true,
              atomicConsistent: true,
            },
          },
          businessMessage: '存储过程业务校验拦截异常并执行事务原子回滚，库存保持不变。',
          chatTriggerEvent: 'e22_tx_atomic_rollback_verified',
        });
      }
      if (res.ok === false || (Array.isArray(res.errors) && res.errors.length > 0)) {
        return makeResult({
          ok: false,
          nextState: { ...baseState, lastResult: res },
          outputs: res,
          errors: Array.isArray(res.errors) && res.errors.length > 0
            ? res.errors
            : [{ code: 'E22_PROC_TRIGGER_BUG', message: '触发双扣或单行漏扣反例', hint: '请切换至集合式存储过程（set_based_proc）修复。' }],
          businessMessage: res.summary || '复现存储过程/触发器缺陷，请修复后重测。',
        });
      }
      const nextState = { ...baseState, procValidated: true, lastResult: res };
      return makeResult({
        ok: true,
        nextState,
        outputs: res,
        evidencePatch: {
          e22_proc_and_multirow_ok: {
            mode: res.mode,
            initialStock: res.initialStock,
            stockAfter: res.stockAfter,
            outputCode: res.outputCode,
            executionLabel: '沙盒实算',
          },
        },
        businessMessage: res.summary || '存储过程与集合触发器多行对账通过。',
        chatTriggerEvent: 'e22_proc_and_multirow_ok',
      });
    }

    return makeResult({
      ok: false,
      nextState: baseState,
      outputs: {},
      errors: [{ code: 'E22_UNKNOWN_ACTION', message: `未知操作: ${action}`, hint: '支持 exec_place_order / eval_ddl_guard / reset_stock / run_proc' }],
    });
  }

  function evaluatePluginResult(toolId, action, pluginResult, state = getInitialState()) {
    if (action === 'switch_tab') {
      return makeResult({ ok: true, nextState: state, outputs: { tabSwitched: true } });
    }
    return compute('plugin_compute', { toolId, action, pluginResult }, state);
  }

  function getJumpInLabState(actId, currentState = getInitialState()) {
    const s = { ...getInitialState(), ...currentState };
    if (actId === 'act-2') s.predictionSubmitted = true;
    if (actId === 'act-3') {
      s.predictionSubmitted = true;
      s.procValidated = true;
    }
    if (actId === 'act-4') {
      s.predictionSubmitted = true;
      s.procValidated = true;
      s.txRollbackVerified = true;
    }
    if (actId === 'act-5') {
      s.predictionSubmitted = true;
      s.procValidated = true;
      s.txRollbackVerified = true;
      s.ddlGuardVerified = true;
    }
    return s;
  }

  function validateEvidence(stepId, state = {}, evidence = {}) {
    if (evidence && evidence[stepId]) return { passed: true, reason: `证据 ${stepId} 已记录` };
    if (stepId === 'e22_prediction_done' && state.predictionSubmitted) return { passed: true, reason: '已完成职责划界预测' };
    if (stepId === 'e22_proc_and_multirow_ok' && state.procValidated) return { passed: true, reason: '已验证存储过程与多行对账' };
    if (stepId === 'e22_tx_atomic_rollback_verified' && state.txRollbackVerified) return { passed: true, reason: '已验证 TRY/CATCH 原子回滚' };
    if (stepId === 'e22_business_impact_done' && state.businessImpactSubmitted) return { passed: true, reason: '已完成覆盖边界分析' };
    if (stepId === 'e22_deliverable_done' && state.deliverableSubmitted) return { passed: true, reason: '已提交交接报告' };
    return { passed: false, reason: `尚未满足步骤 ${stepId} 的实算或交付证据` };
  }

  function destroy() {
    destroyed = true;
  }

  return {
    getInitialState,
    compute,
    evaluatePluginResult,
    getJumpInLabState,
    validateEvidence,
    destroy,
  };
}

export default createLessonLabLogic;
