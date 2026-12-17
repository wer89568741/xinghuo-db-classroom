/**
 * E09《仓库欠我们五箱橙子》双副本约束对照动态计算引擎（纯 ESM，零 DOM 依赖）
 * - 支持无约束副本（plain）与有约束副本（guarded）同步或单侧执行
 * - 真实校验 CHECK (Stock >= 0) / 误写反例 CHECK (Stock > 0) / PK / FOREIGN KEY (CustomerID)
 * - 真实解析并执行 UPDATE / INSERT / SELECT SQL 语句，改变输入必动态重算
 */

function cloneCopy(copy) {
  return {
    products: copy.products.map((p) => ({ ...p })),
    customers: copy.customers.map((c) => ({ ...c })),
    orders: copy.orders.map((o) => ({ ...o })),
  };
}

function createCleanCopy() {
  return {
    products: [{ ProductID: 'P1', ProductName: '黔阳冰糖橙', Stock: 5 }],
    customers: [
      { CustomerID: 'C1', CustomerName: '陈明远' },
      { CustomerID: 'C2', CustomerName: '陈志强' },
    ],
    orders: [
      { OrderID: 1, CustomerID: 'C1' },
      { OrderID: 2, CustomerID: 'C2' },
      { OrderID: 3, CustomerID: 'C1' },
      { OrderID: 4, CustomerID: 'C2' },
    ],
  };
}

function countOrphanOrders(copy) {
  const validCustomers = new Set(copy.customers.map((c) => c.CustomerID));
  return copy.orders.filter((o) => !validCustomers.has(o.CustomerID)).length;
}

function summarizeCopy(copy) {
  const p1 = copy.products.find((p) => p.ProductID === 'P1');
  return {
    p1Stock: p1 ? p1.Stock : null,
    products: copy.products.map((p) => ({ ...p })),
    customerCount: copy.customers.length,
    orderCount: copy.orders.length,
    orphanOrderCount: countOrphanOrders(copy),
    orders: copy.orders.map((o) => ({ ...o })),
  };
}

function executeStockUpdateOnCopy(copy, productId, newStock, enforceConstraints, checkOp = '>=') {
  const next = cloneCopy(copy);
  const target = next.products.find((p) => p.ProductID === productId);
  if (!target) {
    return {
      ok: false,
      affectedRows: 0,
      copy: next,
      error: {
        code: 'PRODUCT_NOT_FOUND',
        message: `商品 ${productId} 不存在，影响 0 行。`,
        hint: '请核对 ProductID（本课起点商品为 P1）。',
      },
    };
  }
  if (!Number.isFinite(newStock) || !Number.isInteger(newStock)) {
    return {
      ok: false,
      affectedRows: 0,
      copy: next,
      error: {
        code: 'INVALID_STOCK_TYPE',
        message: `库存值必须为整数，收到 ${JSON.stringify(newStock)}。`,
        hint: 'Stock 列类型为 INT，请输入整数值（如 -5、0、8）。',
      },
    };
  }
  if (enforceConstraints) {
    if (checkOp === '>' && !(newStock > 0)) {
      return {
        ok: false,
        affectedRows: 0,
        copy: next,
        error: {
          code: 'CK_Product_Stock_GT0',
          message: `写入被拒绝：违反误写的检查约束 CHECK (Stock > 0)，导致 ${newStock} 被拦下，回查 ${productId} 库存仍为 ${target.Stock}。`,
          hint: '售罄时库存为 0 是合法业务，请将约束修正为 CHECK (Stock >= 0)。',
        },
      };
    }
    if (checkOp === '>=' && !(newStock >= 0)) {
      return {
        ok: false,
        affectedRows: 0,
        copy: next,
        error: {
          code: 'CK_Product_Stock',
          message: `写入被拒绝：违反检查约束 CHECK (Stock >= 0)（沙盒实算拦截；SQL Server 实机对应 Msg 547 待验证）。回查 ${productId} 库存仍为 ${target.Stock}。`,
          hint: '非法负库存已被底层数据库拦截，请核对数据来源或改为非负库存（如 0 或 8）。',
        },
      };
    }
  }
  target.Stock = newStock;
  return {
    ok: true,
    affectedRows: 1,
    copy: next,
    error: null,
  };
}

function executeOrderInsertOnCopy(copy, orderId, customerId, enforceConstraints) {
  const next = cloneCopy(copy);
  if (!Number.isInteger(orderId) || orderId <= 0) {
    return {
      ok: false,
      affectedRows: 0,
      copy: next,
      error: {
        code: 'INVALID_ORDER_ID',
        message: `订单号必须为正整数，收到 ${JSON.stringify(orderId)}。`,
        hint: '请传入合法正整数订单号（如 5）。',
      },
    };
  }
  if (next.orders.some((o) => o.OrderID === orderId)) {
    return {
      ok: false,
      affectedRows: 0,
      copy: next,
      error: {
        code: 'PK_Orders_Duplicate',
        message: `写入被拒绝：订单号 ${orderId} 已存在，违反 PRIMARY KEY 约束。`,
        hint: '请使用新的订单号（如 5）或先复位干净副本。',
      },
    };
  }
  const customerExists = next.customers.some((c) => c.CustomerID === customerId);
  if (enforceConstraints && !customerExists) {
    return {
      ok: false,
      affectedRows: 0,
      copy: next,
      error: {
        code: 'FK_Orders_Customer',
        message: `写入被拒绝：客户 ${customerId} 不在 Customer 表中，违反外键约束 FOREIGN KEY (CustomerID) REFERENCES Customer(CustomerID)。回查订单仍为 ${next.orders.length} 单，孤儿订单为 0。`,
        hint: 'C999 查无此人，请先在 Customer 表建档或更正为已建档客户（如 C1、C2）。',
      },
    };
  }
  next.orders.push({ OrderID: orderId, CustomerID: customerId });
  return {
    ok: true,
    affectedRows: 1,
    copy: next,
    error: null,
  };
}

function parseSimpleSql(sqlText) {
  const cleaned = String(sqlText || '').replace(/--[^\n]*/g, ' ').replace(/\s+/g, ' ').trim().replace(/;$/, '');
  const updMatch = /^UPDATE\s+Product\s+SET\s+Stock\s*=\s*(-?\d+)\s+WHERE\s+ProductID\s*=\s*'([^']+)'$/i.exec(cleaned);
  if (updMatch) {
    return { type: 'update_stock', newStock: Number(updMatch[1]), productId: updMatch[2] };
  }
  const insMatch = /^INSERT\s+INTO\s+Orders\s*\(\s*OrderID\s*,\s*CustomerID\s*\)\s*VALUES\s*\(\s*(\d+)\s*,\s*'([^']+)'\s*\)$/i.exec(cleaned);
  if (insMatch) {
    return { type: 'insert_order', orderId: Number(insMatch[1]), customerId: insMatch[2] };
  }
  const selProd = /^SELECT\s+.+\s+FROM\s+Product(?:\s+WHERE\s+ProductID\s*=\s*'([^']+)')?$/i.exec(cleaned);
  if (selProd) {
    return { type: 'select_product', productId: selProd[1] || null };
  }
  const selOrd = /^SELECT\s+.+\s+FROM\s+Orders$/i.exec(cleaned);
  if (selOrd) {
    return { type: 'select_orders' };
  }
  return { type: 'unsupported', raw: cleaned };
}

export function createLessonLabLogic(context = {}) {
  let destroyed = false;

  function makeInitialState() {
    return {
      plain: createCleanCopy(),
      guarded: createCleanCopy(),
      checkOperator: '>=',
      history: [],
      checks: {
        negativeIntercepted: false,
        zeroAllowed: false,
        restockAllowed: false,
        c999Intercepted: false,
        c1Allowed: false,
        migrationPassed: false,
        decisionPassed: false,
      },
    };
  }

  function buildEvidencePatch(checks) {
    const patch = {};
    if (checks.zeroAllowed && checks.restockAllowed && checks.c1Allowed) {
      patch.e09_core_constraints = {
        passed: true,
        summary: '已验证 0(售罄)、8(盘点赋值) 与合法客户 C1 均正常放行。',
      };
    }
    if (checks.negativeIntercepted && checks.c999Intercepted) {
      patch.e09_error_and_fix = {
        passed: true,
        summary: '已复现无约束写入 -5/C999 异常，并验证有约束副本拒绝 -5（回查仍为 5）与 C999（订单仍为 4、孤儿 0）。',
      };
    }
    if (checks.migrationPassed) {
      patch.e09_business_impact = {
        passed: true,
        summary: '已完成 OrderItem 约束迁移判断（CHECK (Quantity > 0) 与 ProductID 外键）。',
      };
    }
    if (checks.decisionPassed) {
      patch.e09_deliverable = {
        passed: true,
        summary: '已向许岚提交“可以演示 / 暂缓正式导单上线”两栏评估单。',
      };
    }
    return patch;
  }

  return {
    getInitialState() {
      return makeInitialState();
    },

    compute(action, input = {}, state = makeInitialState()) {
      if (destroyed) {
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: {},
          errors: [{ code: 'LOGIC_DESTROYED', message: '实验逻辑实例已卸载。', hint: '请重新加载本课。' }],
          evidencePatch: {},
          businessMessage: '',
          chatTriggerEvent: null,
        };
      }

      const nextState = {
        plain: cloneCopy(state.plain || createCleanCopy()),
        guarded: cloneCopy(state.guarded || createCleanCopy()),
        checkOperator: input.checkOperator || state.checkOperator || '>=',
        history: [...(state.history || [])],
        checks: { ...(state.checks || makeInitialState().checks) },
      };

      if (action === 'plugin_compute' || action === 'evaluate_plugin_result' || action === 'execute') {
        return this.evaluatePluginResult(input.toolId || 'db.ssms', input.action || action, input.result || input, state);
      }

      if (action === 'reset_clean') {
        nextState.plain = createCleanCopy();
        nextState.guarded = createCleanCopy();
        nextState.checkOperator = input.checkOperator || '>=';
        nextState.history.push({ action: 'reset_clean' });
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: {
            plain: summarizeCopy(nextState.plain),
            guarded: summarizeCopy(nextState.guarded),
          },
          errors: [],
          evidencePatch: {},
          businessMessage: '双副本已复位至统一干净起点：P1=5 箱，客户 C1/C2，订单 1..4，孤儿单 0 条。',
          chatTriggerEvent: null,
        };
      }

      if (action === 'set_check_rule') {
        const op = input.checkOperator === '>' ? '>' : '>=';
        nextState.checkOperator = op;
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: { checkOperator: op },
          errors: [],
          evidencePatch: {},
          businessMessage: `有约束副本库存规则已切换为 CHECK (Stock ${op} 0)。`,
          chatTriggerEvent: null,
        };
      }

      if (action === 'run_sql') {
        const parsed = parseSimpleSql(input.sql);
        if (parsed.type === 'update_stock') {
          return this.compute(
            'update_stock',
            {
              productId: parsed.productId,
              newStock: parsed.newStock,
              targetCopy: input.targetCopy || 'both',
              checkOperator: input.checkOperator || nextState.checkOperator,
              autoResetBeforeRun: input.autoResetBeforeRun === true,
            },
            state
          );
        }
        if (parsed.type === 'insert_order') {
          return this.compute(
            'insert_order',
            {
              orderId: parsed.orderId,
              customerId: parsed.customerId,
              targetCopy: input.targetCopy || 'both',
              autoResetBeforeRun: input.autoResetBeforeRun === true,
            },
            state
          );
        }
        if (parsed.type === 'select_product' || parsed.type === 'select_orders') {
          return {
            ok: true,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {
              plain: summarizeCopy(nextState.plain),
              guarded: summarizeCopy(nextState.guarded),
            },
            errors: [],
            evidencePatch: {},
            businessMessage: '回查完成：已返回无约束副本与有约束副本的当前实际数据。',
            chatTriggerEvent: null,
          };
        }
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: {},
          errors: [
            {
              code: 'SQL_SYNTAX_UNSUPPORTED',
              message: `当前沙盒不支持该语句：${parsed.raw || '(空语句)'}`,
              hint: "请使用 UPDATE Product SET Stock = <整数> WHERE ProductID = 'P1'; 或 INSERT INTO Orders (OrderID, CustomerID) VALUES (5, 'C999');",
            },
          ],
          evidencePatch: {},
          businessMessage: '语句解析失败，未修改任何副本数据。',
          chatTriggerEvent: null,
        };
      }

      if (action === 'update_stock') {
        if (input.autoResetBeforeRun) {
          nextState.plain = createCleanCopy();
          nextState.guarded = createCleanCopy();
        }
        const productId = input.productId || 'P1';
        const newStock = Number(input.newStock);
        const targetCopy = input.targetCopy || 'both';
        const checkOp = input.checkOperator || nextState.checkOperator || '>=';

        let plainRes = null;
        let guardedRes = null;
        if (targetCopy === 'both' || targetCopy === 'plain') {
          plainRes = executeStockUpdateOnCopy(nextState.plain, productId, newStock, false, checkOp);
          nextState.plain = plainRes.copy;
        }
        if (targetCopy === 'both' || targetCopy === 'guarded') {
          guardedRes = executeStockUpdateOnCopy(nextState.guarded, productId, newStock, true, checkOp);
          nextState.guarded = guardedRes.copy;
        }

        if (newStock === -5 && guardedRes && !guardedRes.ok && guardedRes.error?.code === 'CK_Product_Stock') {
          nextState.checks.negativeIntercepted = true;
        }
        if (newStock === 0 && guardedRes && guardedRes.ok) {
          nextState.checks.zeroAllowed = true;
        }
        if (newStock === 8 && guardedRes && guardedRes.ok) {
          nextState.checks.restockAllowed = true;
        }

        const errors = [];
        if (guardedRes && !guardedRes.ok && guardedRes.error) errors.push(guardedRes.error);
        if (plainRes && !plainRes.ok && plainRes.error) errors.push(plainRes.error);

        const ok = targetCopy === 'plain'
          ? Boolean(plainRes?.ok)
          : targetCopy === 'guarded'
            ? Boolean(guardedRes?.ok)
            : Boolean(guardedRes?.ok);

        nextState.history.push({ action: 'update_stock', productId, newStock, targetCopy, ok });
        const guardedSummary = summarizeCopy(nextState.guarded);
        const plainSummary = summarizeCopy(nextState.plain);

        return {
          ok,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: {
            targetCopy,
            newStock,
            checkOperator: checkOp,
            plain: plainRes ? { ok: plainRes.ok, affectedRows: plainRes.affectedRows, ...plainSummary } : null,
            guarded: guardedRes ? { ok: guardedRes.ok, affectedRows: guardedRes.affectedRows, ...guardedSummary } : null,
          },
          errors,
          evidencePatch: buildEvidencePatch(nextState.checks),
          businessMessage: guardedRes && !guardedRes.ok
            ? `有约束副本已拦截 ${productId} 库存=${newStock}，回查仍为 ${guardedSummary.p1Stock} 箱${plainRes ? `；无约束副本已被改写为 ${plainSummary.p1Stock} 箱` : ''}。`
            : `库存更新完成：${productId} 当前库存为 ${guardedRes ? guardedSummary.p1Stock : plainSummary.p1Stock} 箱。`,
          chatTriggerEvent: newStock < 0 ? 'e09:negative-tested' : null,
        };
      }

      if (action === 'insert_order') {
        if (input.autoResetBeforeRun) {
          nextState.plain = createCleanCopy();
          nextState.guarded = createCleanCopy();
        }
        const orderId = Number(input.orderId ?? 5);
        const customerId = String(input.customerId || '').trim();
        const targetCopy = input.targetCopy || 'both';

        let plainRes = null;
        let guardedRes = null;
        if (targetCopy === 'both' || targetCopy === 'plain') {
          plainRes = executeOrderInsertOnCopy(nextState.plain, orderId, customerId, false);
          nextState.plain = plainRes.copy;
        }
        if (targetCopy === 'both' || targetCopy === 'guarded') {
          guardedRes = executeOrderInsertOnCopy(nextState.guarded, orderId, customerId, true);
          nextState.guarded = guardedRes.copy;
        }

        if (customerId === 'C999' && guardedRes && !guardedRes.ok && guardedRes.error?.code === 'FK_Orders_Customer') {
          nextState.checks.c999Intercepted = true;
        }
        if (customerId === 'C1' && guardedRes && guardedRes.ok) {
          nextState.checks.c1Allowed = true;
        }

        const errors = [];
        if (guardedRes && !guardedRes.ok && guardedRes.error) errors.push(guardedRes.error);
        if (plainRes && !plainRes.ok && plainRes.error) errors.push(plainRes.error);

        const ok = targetCopy === 'plain' ? Boolean(plainRes?.ok) : Boolean(guardedRes?.ok);
        nextState.history.push({ action: 'insert_order', orderId, customerId, targetCopy, ok });
        const guardedSummary = summarizeCopy(nextState.guarded);
        const plainSummary = summarizeCopy(nextState.plain);

        return {
          ok,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: {
            targetCopy,
            orderId,
            customerId,
            plain: plainRes ? { ok: plainRes.ok, affectedRows: plainRes.affectedRows, ...plainSummary } : null,
            guarded: guardedRes ? { ok: guardedRes.ok, affectedRows: guardedRes.affectedRows, ...guardedSummary } : null,
          },
          errors,
          evidencePatch: buildEvidencePatch(nextState.checks),
          businessMessage: guardedRes && !guardedRes.ok
            ? `有约束副本已拦截订单 ${orderId}(${customerId})，订单数保持 ${guardedSummary.orderCount} 单、孤儿单 0${plainRes ? `；无约束副本已变成 ${plainSummary.orderCount} 单含 ${plainSummary.orphanOrderCount} 条孤儿单` : ''}。`
            : `订单 ${orderId}(${customerId}) 写入成功，当前共 ${guardedRes ? guardedSummary.orderCount : plainSummary.orderCount} 单，孤儿单 0 条。`,
          chatTriggerEvent: customerId === 'C999' ? 'e09:fk-tested' : null,
        };
      }

      if (action === 'evaluate_migration') {
        const qtyRule = String(input.quantityConstraint || '').replace(/\s+/g, ' ').toUpperCase();
        const prodRule = String(input.productConstraint || '').replace(/\s+/g, ' ').toUpperCase();
        const qtyOk = /\bCHECK\b/.test(qtyRule) && /\bQUANTITY\s*>\s*0\b/.test(qtyRule) && !/\bQUANTITY\s*>=\s*0\b/.test(qtyRule);
        const prodOk = /\bFOREIGN\s+KEY\b/.test(prodRule) && /\bREFERENCES\s+PRODUCT\b/.test(prodRule);
        const errors = [];
        if (!qtyOk) {
          errors.push({
            code: 'MIGRATION_QTY_RULE_ERROR',
            message: '订单明细购买数量不能为 0 或负数，应使用 CHECK (Quantity > 0)。',
            hint: '注意与商品库存（允许售罄 >= 0）的业务差异。',
          });
        }
        if (!prodOk) {
          errors.push({
            code: 'MIGRATION_FK_RULE_ERROR',
            message: '订单明细防止写入不存在商品 P999 需使用 FOREIGN KEY 引用 Product(ProductID)。',
            hint: '跨表存在性核对属于参照完整性。',
          });
        }
        const ok = errors.length === 0;
        if (ok) nextState.checks.migrationPassed = true;
        return {
          ok,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: { qtyOk, prodOk },
          errors,
          evidencePatch: buildEvidencePatch(nextState.checks),
          businessMessage: ok
            ? 'OrderItem 迁移检验通过：已准确区分 CHECK (Quantity > 0) 与 ProductID 外键。'
            : 'OrderItem 迁移判断有误，请检查数量边界与跨表外键。',
          chatTriggerEvent: null,
        };
      }

      if (action === 'submit_decision') {
        const canDemo = Boolean(input.canDemo);
        const canGoLive = Boolean(input.canGoLive);
        const batchFileTested = Boolean(input.batchFileTested);
        const errors = [];
        if (canGoLive && !batchFileTested) {
          errors.push({
            code: 'OVERCLAIM_GO_LIVE',
            message: '真实批量导入文件尚未验证，不能勾画“可以直接上线正式导单”。',
            hint: '请区分“可以演示（true）”与“可以上线（false，待真实样本导入验证）”。',
          });
        }
        if (!canDemo) {
          errors.push({
            code: 'DEMO_BLOCKED_UNNECESSARILY',
            message: '数据库约束五组对照已给出清晰证据，周五演示可按约进行。',
            hint: '请确认“可以演示”栏为 true。',
          });
        }
        const ok = errors.length === 0;
        if (ok) nextState.checks.decisionPassed = true;
        return {
          ok,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: { canDemo, canGoLive, batchFileTested },
          errors,
          evidencePatch: buildEvidencePatch(nextState.checks),
          businessMessage: ok
            ? '蓝文件夹两栏汇报已通过许岚验收：周五可演示，正式导单待真实文件样本验证后开放。'
            : '汇报越界或口径不准确，请调整两栏结论。',
          chatTriggerEvent: null,
        };
      }

      return {
        ok: false,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState,
        outputs: {},
        errors: [{ code: 'UNKNOWN_ACTION', message: `未知动作: ${action}`, hint: '支持 reset_clean / update_stock / insert_order / run_sql / evaluate_migration / submit_decision' }],
        evidencePatch: {},
        businessMessage: '',
        chatTriggerEvent: null,
      };
    },

    evaluatePluginResult(arg1, arg2, arg3, arg4) {
      const isObjSig = arg1 && typeof arg1 === 'object';
      const toolId = isObjSig ? (arg1.toolId || 'db.ssms') : arg1;
      const action = isObjSig ? (arg1.pluginAction || arg1.action || 'execute') : arg2;
      const payload = isObjSig ? arg1 : (arg3 || {});
      const state = (isObjSig ? arg2 : arg4) || makeInitialState();

      if (destroyed) {
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: {},
          errors: [{ code: 'LOGIC_DESTROYED', message: '实验逻辑实例已卸载。', hint: '请重新加载本课。' }],
          evidencePatch: {},
          businessMessage: '',
          chatTriggerEvent: null,
        };
      }
      const nextState = {
        plain: cloneCopy(state?.plain || createCleanCopy()),
        guarded: cloneCopy(state?.guarded || createCleanCopy()),
        checkOperator: state?.checkOperator || '>=',
        history: [...(state?.history || [])],
        checks: { ...makeInitialState().checks, ...(state?.checks || {}) },
      };

      const res = payload?.pluginResult || (payload?.result && typeof payload.result === 'object' ? payload.result : payload);
      const sql = String(payload?.sql || res?.sql || '');
      const errors = Array.isArray(res?.errors) ? res.errors : (Array.isArray(payload?.errors) ? payload.errors : []);
      const results = Array.isArray(res?.results) ? res.results : (Array.isArray(res?.resultSets) ? res.resultSets : (Array.isArray(payload?.results) ? payload.results : []));
      const rowsAffected = Number(res?.rowsAffected || 0);

      // 1. 检测 CHECK (Stock >= 0) 拦截 -5
      if (res?.ok === false && errors.some((e) => e.code === 'CHECK_VIOLATION' || /CHECK/i.test(String(e.message || '')))) {
        nextState.checks.negativeIntercepted = true;
      }
      // 2. 检测 FOREIGN KEY (CustomerID) 拦截 C999
      if (res?.ok === false && errors.some((e) => e.code === 'FK_VIOLATION' || /FOREIGN\s+KEY/i.test(String(e.message || '')))) {
        nextState.checks.c999Intercepted = true;
      }
      // 3. 检测合法边界 0、8 与 C1（绝不接受无关 SELECT 120+35）
      if (res?.ok === true) {
        if (/UPDATE\s+Product\s+SET\s+Stock\s*=\s*0\b/i.test(sql) && rowsAffected >= 1) {
          nextState.checks.zeroAllowed = true;
        }
        if (/UPDATE\s+Product\s+SET\s+Stock\s*=\s*8\b/i.test(sql) && rowsAffected >= 1) {
          nextState.checks.restockAllowed = true;
        }
        if (/INSERT\s+INTO\s+Orders\b[\s\S]*'C1'/i.test(sql) && rowsAffected >= 1) {
          nextState.checks.c1Allowed = true;
        }
        for (const rs of results) {
          const cols = (rs.columns || []).map((c) => String(c).toLowerCase());
          const rows = Array.isArray(rs.rows) ? rs.rows : [];
          const stockIdx = cols.indexOf('stock');
          const prodIdx = cols.indexOf('productid');
          if (stockIdx >= 0) {
            for (const row of rows) {
              const isP1 = prodIdx < 0 || String(row[prodIdx]) === 'P1';
              if (isP1 && Number(row[stockIdx]) === 0) nextState.checks.zeroAllowed = true;
              if (isP1 && Number(row[stockIdx]) === 8) nextState.checks.restockAllowed = true;
            }
          }
          const ordCntIdx = cols.findIndex((c) => c === 'ordercount' || c === 'cnt' || c === 'count(*)');
          if (ordCntIdx >= 0 && rows.some((r) => Number(r[ordCntIdx]) === 5) && /Orders/i.test(sql)) {
            nextState.checks.c1Allowed = true;
          }
          const ordIdIdx = cols.indexOf('orderid');
          const custIdIdx = cols.indexOf('customerid');
          if (ordIdIdx >= 0 && custIdIdx >= 0 && rows.length >= 5 && rows.some((r) => Number(r[ordIdIdx]) === 5 && String(r[custIdIdx]) === 'C1')) {
            nextState.checks.c1Allowed = true;
          }
        }
      }

      const evidencePatch = buildEvidencePatch(nextState.checks);
      return {
        ok: Boolean(res?.ok),
        executionCategory: res?.executionCategory || 'sandbox-compute',
        executionLabel: res?.executionLabel || '沙盒实算',
        nextState,
        outputs: {
          toolId,
          action,
          rowsAffected,
          resultCount: results.length,
          checks: { ...nextState.checks },
        },
        errors,
        evidencePatch,
        businessMessage: Object.keys(evidencePatch).length > 0
          ? `已根据真实 SQL 沙盒结果更新 E09 验收证据（${Object.keys(evidencePatch).join(', ')}）。`
          : '',
        chatTriggerEvent: nextState.checks.negativeIntercepted && res?.ok === false ? 'e09:negative-tested' : null,
      };
    },

    getJumpInLabState(actId, currentState = makeInitialState()) {
      const next = {
        ...makeInitialState(),
        ...currentState,
        plain: createCleanCopy(),
        guarded: createCleanCopy(),
        checks: { ...makeInitialState().checks, ...(currentState?.checks || {}) },
      };
      if (actId === 'act-3') {
        next.checks.negativeIntercepted = true;
        next.checks.zeroAllowed = true;
        next.checks.restockAllowed = true;
      } else if (actId === 'act-4') {
        next.checks.negativeIntercepted = true;
        next.checks.zeroAllowed = true;
        next.checks.restockAllowed = true;
        next.checks.c999Intercepted = true;
        next.checks.c1Allowed = true;
      }
      return next;
    },

    validateEvidence(stepId, state, evidence = {}) {
      const aliasMap = {
        prediction: 'e09_prediction',
        coreAction: 'e09_core_constraints',
        reproducibleErrorAndFix: 'e09_error_and_fix',
        businessImpact: 'e09_business_impact',
        deliverable: 'e09_deliverable',
      };
      const key = aliasMap[stepId] || stepId;
      if (evidence?.[key]?.passed || evidence?.[key]?.payload?.passed) {
        return { passed: true, reason: evidence[key].payload?.summary || evidence[key].summary || '已达标' };
      }
      if ((key === 'e09_prediction' || key === 'e09_business_impact') && evidence?.[key]) {
        return { passed: true, reason: '已记录并核验' };
      }
      const c = state?.checks || {};
      if (key === 'e09_core_constraints') {
        const passed = Boolean(c.zeroAllowed && c.restockAllowed && c.c1Allowed);
        return { passed, reason: passed ? '合法边界 0/8/C1 均已实测通过' : '请完成 0、8 与 C1 三组放行验证' };
      }
      if (key === 'e09_error_and_fix') {
        const passed = Boolean(c.negativeIntercepted && c.c999Intercepted);
        return { passed, reason: passed ? '非法写入 -5 与 C999 均已拦截并回查' : '请完成 -5 与 C999 约束拦截对照' };
      }
      if (key === 'e09_business_impact') {
        return { passed: Boolean(c.migrationPassed), reason: c.migrationPassed ? '迁移判断通过' : '请完成 OrderItem 约束选型或提交业务影响说明' };
      }
      if (key === 'e09_deliverable') {
        return { passed: Boolean(c.decisionPassed), reason: c.decisionPassed ? '蓝文件夹两栏汇报已验收' : '请提交蓝文件夹两栏汇报' };
      }
      return { passed: false, reason: '缺少该步骤验收证据' };
    },

    destroy() {
      destroyed = true;
    },
  };
}

export default createLessonLabLogic;
