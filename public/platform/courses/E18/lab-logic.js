/**
 * E18《视图与索引》动态视图实算与索引访问方式对比逻辑（纯 ESM，零 DOM 依赖）
 * 铁律：
 * 1) 视图/查询结果集由小样本沙盒真实计算（sandbox-compute / 沙盒实算），改基表或改条件必重算；
 * 2) 索引访问方式与估算扫描行数显式标注为“教学模拟估算”（teaching-simulation），
 *    与“真实执行计划（待机房 SQL Server Ctrl+M / SET STATISTICS IO ON 实测）”严格分离；
 * 3) 严禁伪造任何毫秒级（ms）性能提升数据！
 */

function createBaseTables() {
  return {
    Cooperative: [
      { CoopID: 'COOP_A', CoopName: '桥头合作社', County: '黔阳县' },
      { CoopID: 'COOP_B', CoopName: '青溪合作社', County: '麻阳县' },
      { CoopID: 'COOP_C', CoopName: '山南合作社', County: '通道县' },
    ],
    Product: [
      { ProductID: 'P1', ProductName: '黔阳冰糖橙', CoopID: 'COOP_A', Price: 50.0, Stock: 40 },
      { ProductID: 'P2', ProductName: '麻阳冰糖橙礼盒', CoopID: 'COOP_B', Price: 100.0, Stock: 30 },
      { ProductID: 'P3', ProductName: '湘西高山猕猴桃', CoopID: 'COOP_B', Price: 50.0, Stock: 25 },
      { ProductID: 'P4', ProductName: '山南生态蜜柚', CoopID: 'COOP_C', Price: 45.0, Stock: 35 },
    ],
    Customer: [
      { CustomerID: 'C1', Name: '陈明远', Phone: '00000000001', Address: '长沙市合成测试路1号', City: '长沙市' },
      { CustomerID: 'C2', Name: '陈志强', Phone: '00000000002', Address: '株洲市合成测试路2号', City: '株洲市' },
      { CustomerID: 'C3', Name: '李梅', Phone: '00000000003', Address: '湘潭市合成测试路3号', City: '湘潭市' },
    ],
    Orders: [
      { OrderID: 'O1801', CustomerID: 'C1', OrderTime: '2026-10-05T10:15:00', Status: '已支付' },
      { OrderID: 'O1802', CustomerID: 'C2', OrderTime: '2026-10-12T14:20:00', Status: '已支付' },
      { OrderID: 'O1803', CustomerID: 'C3', OrderTime: '2026-10-31T21:45:00', Status: '已支付' },
      { OrderID: 'O1804', CustomerID: 'C1', OrderTime: '2026-10-18T09:30:00', Status: '已取消' },
      { OrderID: 'O1805', CustomerID: 'C2', OrderTime: '2026-11-01T08:00:00', Status: '已支付' },
    ],
    OrderItem: [
      { OrderID: 'O1801', ProductID: 'P1', Quantity: 2, UnitPrice: 50.0 },
      { OrderID: 'O1802', ProductID: 'P2', Quantity: 1, UnitPrice: 100.0 },
      { OrderID: 'O1803', ProductID: 'P3', Quantity: 2, UnitPrice: 50.0 },
      { OrderID: 'O1804', ProductID: 'P4', Quantity: 1, UnitPrice: 45.0 },
      { OrderID: 'O1805', ProductID: 'P4', Quantity: 2, UnitPrice: 45.0 },
    ],
  };
}

function maskPhone(phone) {
  const s = String(phone || '');
  if (s.length < 7) return '***';
  return `${s.slice(0, 3)}****${s.slice(-4)}`;
}

function computeCoopMonthlySales(tables) {
  const orderMap = new Map(tables.Orders.map((o) => [o.OrderID, o]));
  const productMap = new Map(tables.Product.map((p) => [p.ProductID, p]));
  const totals = new Map(tables.Cooperative.map((c) => [c.CoopID, 0]));

  for (const oi of tables.OrderItem) {
    const o = orderMap.get(oi.OrderID);
    const p = productMap.get(oi.ProductID);
    if (!o || !p) continue;
    if (o.Status === '已支付' && o.OrderTime >= '2026-10-01' && o.OrderTime < '2026-11-01') {
      totals.set(p.CoopID, Number((totals.get(p.CoopID) + oi.Quantity * oi.UnitPrice).toFixed(2)));
    }
  }

  return tables.Cooperative.map((c) => ({
    CoopID: c.CoopID,
    CoopName: c.CoopName,
    County: c.County,
    PaidAmount: totals.get(c.CoopID) || 0,
  }));
}

function computeCoopOrderMasked(tables) {
  const orderMap = new Map(tables.Orders.map((o) => [o.OrderID, o]));
  const productMap = new Map(tables.Product.map((p) => [p.ProductID, p]));
  const customerMap = new Map(tables.Customer.map((cu) => [cu.CustomerID, cu]));

  return tables.OrderItem.map((oi) => {
    const o = orderMap.get(oi.OrderID);
    const p = productMap.get(oi.ProductID);
    const cu = o ? customerMap.get(o.CustomerID) : null;
    return {
      OrderID: oi.OrderID,
      OrderTime: o?.OrderTime || '',
      Status: o?.Status || '',
      CoopID: p?.CoopID || '',
      ProductID: oi.ProductID,
      ProductName: p?.ProductName || '',
      Quantity: oi.Quantity,
      UnitPrice: oi.UnitPrice,
      LineAmount: Number((oi.Quantity * oi.UnitPrice).toFixed(2)),
      City: cu?.City || '',
      MaskedPhone: maskPhone(cu?.Phone),
    };
  });
}

function computeActiveProducts(tables) {
  return tables.Product.filter((p) => p.Price >= 10.0).map((p) => ({ ...p }));
}

function runOrdersOctQuery(tables, sql) {
  const s = String(sql || '').trim();
  const usesYearFunc = /\bYEAR\s*\(\s*OrderTime\s*\)/i.test(s) || /\bMONTH\s*\(\s*OrderTime\s*\)/i.test(s);
  const usesRange = /OrderTime\s*>=\s*'2026-10-01'/i.test(s) && /OrderTime\s*<\s*'2026-11-01'/i.test(s);
  const usesStatusPaid = /Status\s*=\s*(?:N)?'已支付'/i.test(s);
  const usesLeadingWildcard = /LIKE\s+(?:N)?'%/i.test(s);
  const usesImplicitTypeCast = /OrderID\s*=\s*\d+/i.test(s);

  let rows = [...tables.Orders];
  if (usesStatusPaid) rows = rows.filter((o) => o.Status === '已支付');
  if (usesYearFunc || usesRange) {
    rows = rows.filter((o) => o.OrderTime >= '2026-10-01' && o.OrderTime < '2026-11-01');
  }
  rows.sort((a, b) => (a.OrderTime > b.OrderTime ? 1 : -1));

  return {
    rows: rows.map((o) => ({
      OrderID: o.OrderID,
      CustomerID: o.CustomerID,
      OrderTime: o.OrderTime,
      Status: o.Status,
    })),
    usesYearFunc,
    usesRange,
    usesStatusPaid,
    usesLeadingWildcard,
    usesImplicitTypeCast,
  };
}

function normalizeResultSet(rs) {
  if (!rs) return { columns: [], rows: [] };
  const cols = Array.isArray(rs.columns) ? rs.columns : [];
  const rawRows = Array.isArray(rs.rows) ? rs.rows : [];
  const rows = rawRows.map((r) => {
    if (Array.isArray(r)) {
      const obj = {};
      cols.forEach((c, i) => {
        obj[String(c).toLowerCase()] = r[i];
      });
      return obj;
    }
    const obj = {};
    for (const [k, v] of Object.entries(r || {})) {
      obj[String(k).toLowerCase()] = v;
    }
    return obj;
  });
  return { columns: cols.map((c) => String(c).toLowerCase()), rows };
}

function evaluateSsmsPluginResult(payload, nextState) {
  const inner = payload?.result || payload || {};
  const sql = String(payload?.sql || inner?.sql || '').trim();
  const rsList = Array.isArray(inner.results) && inner.results.length
    ? inner.results
    : Array.isArray(inner.resultSets)
      ? inner.resultSets
      : [];

  // 1. Check aggregate view update error (SQLite: cannot modify view / T-SQL: 4406)
  if (!inner.ok) {
    const errText = (inner.errors || []).map((e) => e.message || '').join(' ') + ' ' + (inner.error || '');
    if (/cannot modify .* view|4406|view .* read[- ]?only/i.test(errText)) {
      nextState.reproducedError = true;
      return {
        ok: false,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState,
        outputs: { rejected: true, error: errText.trim() },
        errors: [
          {
            code: 'SQL_4406_AGG_VIEW_READONLY',
            message: '成功复现聚合视图不可直接 UPDATE（SQLite 拦截 / SQL Server 4406）：汇总报表视图必须保持只读！',
            hint: '请通过基表订单或合规业务单据修改，或改写非 SARGable 慢查询恢复 Index Seek。',
          },
        ],
        evidencePatch: {},
        businessMessage: '成功复现聚合视图更新限制：数据库已拒绝直接改写汇总视图！',
        chatTriggerEvent: 'e18:view_4406_blocked',
      };
    }
    return {
      ok: false,
      executionCategory: inner.executionCategory || 'sandbox-compute',
      executionLabel: inner.executionLabel || '沙盒实算',
      nextState,
      outputs: { results: rsList },
      errors: Array.isArray(inner.errors) && inner.errors.length
        ? inner.errors
        : [{ code: 'E18_SQL_ERROR', message: errText.trim() || 'SQL 执行失败', hint: '请检查语法与对象名。' }],
      evidencePatch: {},
      businessMessage: inner.errors?.[0]?.message || 'SQL 执行未通过，未写入证据。',
      chatTriggerEvent: null,
    };
  }

  const evidencePatch = {};
  const messages = [];
  const isNonSargSql = /\b(YEAR|MONTH|SUBSTR|strftime)\s*\(\s*OrderTime/i.test(sql) || /LIKE\s+(?:N)?'%/i.test(sql);
  const createdIdxInSql = /CREATE\s+(?:UNIQUE\s+)?(?:NONCLUSTERED\s+)?INDEX\b/i.test(sql);
  if (createdIdxInSql && !nextState.indexes.some((i) => i.name === 'IX_Orders_Status_OrderTime')) {
    nextState.indexes.push({
      name: 'IX_Orders_Status_OrderTime',
      table: 'Orders',
      type: 'NONCLUSTERED',
      keyColumns: ['Status', 'OrderTime'],
      includeColumns: ['CustomerID'],
    });
  }

  for (const rawRs of rsList) {
    const { columns, rows } = normalizeResultSet(rawRs);

    // Check vw_CoopMonthlySales result: COOP_A=100, COOP_B=200, COOP_C=0
    if (columns.includes('coopid') && rows.length === 3) {
      const map = new Map(rows.map((r) => [String(r.coopid), Number(r.paidamount ?? r.totalamount ?? Object.values(r).find((v) => typeof v === 'number') ?? -1)]));
      if (map.get('COOP_A') === 100 && map.get('COOP_B') === 200 && map.get('COOP_C') === 0) {
        nextState.views.vw_CoopMonthlySales.created = true;
        nextState.verifiedMonthlyView = true;
        messages.push('运营汇总视图核验通过（沙盒实算：COOP_A=100、COOP_B=200、COOP_C=0）。');
      }
    }

    // Check Orders October paid 3 rows (O1801, O1802, O1803)
    if (columns.includes('orderid') && rows.length === 3) {
      const ids = rows.map((r) => String(r.orderid || '')).sort();
      if (JSON.stringify(ids) === JSON.stringify(['O1801', 'O1802', 'O1803'])) {
        if (isNonSargSql) {
          nextState.reproducedError = true;
          return {
            ok: false,
            executionCategory: 'teaching-simulation',
            executionLabel: '教学模拟',
            nextState,
            outputs: {
              sandboxRowCount: 3,
              resultVerificationLabel: '沙盒实算（返回行等价）',
              planEstimateLabel: '教学模拟估算（非真实执行计划，严禁冒充 SQL Server 实测耗时）',
              accessMethod: 'Index Scan（列套函数导致索引失效退化全扫描）',
            },
            errors: [
              {
                code: 'E18_NON_SARGABLE_INDEX_SCAN',
                message: '复现索引失效（非 SARGable）：对索引列 OrderTime 套函数导致教学模拟估算退化为全扫描！',
                hint: "请改写为半开日期区间 OrderTime >= '2026-10-01' AND OrderTime < '2026-11-01' 恢复 Index Seek。",
              },
            ],
            evidencePatch: {},
            businessMessage: '成功复现非 SARGable 索引失效反例！请改用半开日期区间修正。',
            chatTriggerEvent: 'e18:nonsarg_reproduced',
          };
        }

        nextState.comparedPlanBeforeAndAfter = true;
        if (nextState.reproducedError) {
          nextState.fixedError = true;
        }
        messages.push('范围查询核验通过（沙盒实算返回 O1801/O1802/O1803 共 3 笔；访问方式为教学模拟估算，真实执行计划待机房 SQL Server 验证）。');
      }
    }
  }

  if (nextState.views.vw_CoopMonthlySales.created && nextState.comparedPlanBeforeAndAfter) {
    evidencePatch.e18_core_view_and_index_plan = {
      viewVerified: true,
      sandboxRowCount: 3,
      planEstimateLabel: '教学模拟估算（非真实执行计划）',
      realPlanStatus: '待机房 SQL Server Ctrl+M / SET STATISTICS IO ON 实测',
    };
  }
  if (nextState.reproducedError && nextState.fixedError) {
    evidencePatch.e18_error_fix_nonsarg_and_4406 = {
      reproducedError: true,
      fixedError: true,
      verifiedBy: 'ssms-sandbox',
    };
  }

  return {
    ok: true,
    executionCategory: 'sandbox-compute',
    executionLabel: '沙盒实算',
    nextState,
    outputs: { results: rsList },
    errors: [],
    evidencePatch,
    businessMessage: messages.length ? messages.join(' ') : 'SQL 已执行（沙盒实算）；仅完成视图与索引访问方式对比才会记入交接证据。',
    chatTriggerEvent: null,
  };
}

export function createLessonLabLogic() {
  return {
    getInitialState() {
      return {
        phase: 'prediction',
        predictionChoice: null,
        tables: createBaseTables(),
        views: {
          vw_CoopMonthlySales: { created: false, updatable: false },
          vw_CoopOrderMasked: { created: false, updatable: false },
          vw_ActiveProduct: { created: false, updatable: true, withCheckOption: false },
        },
        indexes: [
          { name: 'PK_Orders', table: 'Orders', type: 'CLUSTERED', keyColumns: ['OrderID'], includeColumns: [] },
        ],
        comparedPlanBeforeAndAfter: false,
        reproducedError: false,
        fixedError: false,
        tradeoffSubmitted: false,
        deliverableSubmitted: false,
      };
    },

    compute(action, input = {}, state = {}) {
      const base = this.getInitialState();
      const nextState = {
        ...base,
        ...state,
        tables: state.tables
          ? {
              Cooperative: state.tables.Cooperative.map((x) => ({ ...x })),
              Product: state.tables.Product.map((x) => ({ ...x })),
              Customer: state.tables.Customer.map((x) => ({ ...x })),
              Orders: state.tables.Orders.map((x) => ({ ...x })),
              OrderItem: state.tables.OrderItem.map((x) => ({ ...x })),
            }
          : base.tables,
        views: state.views
          ? {
              vw_CoopMonthlySales: { ...state.views.vw_CoopMonthlySales },
              vw_CoopOrderMasked: { ...state.views.vw_CoopOrderMasked },
              vw_ActiveProduct: { ...state.views.vw_ActiveProduct },
            }
          : base.views,
        indexes: Array.isArray(state.indexes) ? state.indexes.map((x) => ({ ...x })) : base.indexes,
      };

      if (action === 'plugin_compute' || action === 'evaluate_plugin_result' || action === 'execute') {
        if (input && (input.result || input.results || input.resultSets || input.toolId)) {
          return evaluateSsmsPluginResult(input, nextState);
        }
      }

      if (action === 'submit_prediction') {
        const choiceId = input.choiceId || '';
        const isCorrect = choiceId === 'pred-e18-correct';
        nextState.predictionChoice = choiceId;
        nextState.phase = 'views';
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: { choiceId, isCorrect },
          errors: [],
          evidencePatch: {
            e18_predict_view_and_index: { choiceId, isCorrect },
          },
          businessMessage: isCorrect
            ? '预测准确！普通视图不自动提速且聚合视图禁止直接 UPDATE。'
            : '已记录你的预测，接下来在沙盒中实测验证视图与索引的真实边界。',
          chatTriggerEvent: null,
        };
      }

      if (action === 'create_view') {
        const viewName = input.viewName;
        if (!nextState.views[viewName]) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {},
            errors: [{ code: 'E18_UNKNOWN_VIEW', message: `未知视图名: ${viewName}`, hint: '支持 vw_CoopMonthlySales / vw_CoopOrderMasked / vw_ActiveProduct' }],
            evidencePatch: {},
            businessMessage: '',
            chatTriggerEvent: null,
          };
        }
        nextState.views[viewName].created = true;
        if (viewName === 'vw_ActiveProduct') {
          nextState.views[viewName].withCheckOption = Boolean(input.withCheckOption);
        }
        let previewRows = [];
        if (viewName === 'vw_CoopMonthlySales') previewRows = computeCoopMonthlySales(nextState.tables);
        if (viewName === 'vw_CoopOrderMasked') previewRows = computeCoopOrderMasked(nextState.tables);
        if (viewName === 'vw_ActiveProduct') previewRows = computeActiveProducts(nextState.tables);

        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: {
            viewName,
            withCheckOption: nextState.views[viewName].withCheckOption || false,
            rows: previewRows,
            rowCount: previewRows.length,
            exposesRawPhone: previewRows.some((r) => 'Phone' in r || 'Address' in r),
          },
          errors: [],
          evidencePatch: {},
          businessMessage: `视图 ${viewName} 创建成功（沙盒实算返回 ${previewRows.length} 行，明文手机号已隔离）。`,
          chatTriggerEvent: null,
        };
      }

      if (action === 'query_view') {
        const viewName = input.viewName;
        if (!nextState.views[viewName]?.created) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {},
            errors: [{ code: 'E18_VIEW_NOT_FOUND', message: `视图 ${viewName} 尚未创建`, hint: '请先执行 create_view 创建该视图。' }],
            evidencePatch: {},
            businessMessage: '',
            chatTriggerEvent: null,
          };
        }
        let rows = [];
        if (viewName === 'vw_CoopMonthlySales') rows = computeCoopMonthlySales(nextState.tables);
        if (viewName === 'vw_CoopOrderMasked') rows = computeCoopOrderMasked(nextState.tables);
        if (viewName === 'vw_ActiveProduct') rows = computeActiveProducts(nextState.tables);
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: { viewName, rows, rowCount: rows.length },
          errors: [],
          evidencePatch: {},
          businessMessage: `实时查询视图 ${viewName} 完成（随基表实时重算，返回 ${rows.length} 行）。`,
          chatTriggerEvent: null,
        };
      }

      if (action === 'insert_base_order') {
        const orderId = input.orderId || `O18_NEW_${nextState.tables.Orders.length + 1}`;
        const productId = input.productId || 'P4';
        const qty = Number(input.quantity || 1);
        const product = nextState.tables.Product.find((p) => p.ProductID === productId);
        if (!product || qty <= 0) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {},
            errors: [{ code: 'E18_INVALID_ORDER', message: '商品不存在或数量无效', hint: '请指定有效商品编号与正整数数量。' }],
            evidencePatch: {},
            businessMessage: '',
            chatTriggerEvent: null,
          };
        }
        nextState.tables.Orders.push({
          OrderID: orderId,
          CustomerID: input.customerId || 'C1',
          OrderTime: input.orderTime || '2026-10-20T12:00:00',
          Status: input.status || '已支付',
        });
        nextState.tables.OrderItem.push({
          OrderID: orderId,
          ProductID: productId,
          Quantity: qty,
          UnitPrice: product.Price,
        });
        const nonClusteredCount = nextState.indexes.filter((idx) => idx.type !== 'CLUSTERED').length;
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: {
            insertedOrderId: orderId,
            maintainedIndexTrees: 1 + nonClusteredCount,
            writeCostNote: `本次基表写入需同步维护 ${1 + nonClusteredCount} 棵 B+ 树索引（教学模拟机制说明）`,
          },
          errors: [],
          evidencePatch: {},
          businessMessage: `已在基表写入新订单 ${orderId}；重新查询 vw_CoopMonthlySales 可立即看到汇总变化！`,
          chatTriggerEvent: null,
        };
      }

      if (action === 'update_view') {
        const viewName = input.viewName;
        if (viewName === 'vw_CoopMonthlySales') {
          nextState.reproducedError = true;
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: { rejected: true },
            errors: [
              {
                code: 'SQL_4406_AGG_VIEW_READONLY',
                message: 'SQL Server 错误 4406：聚合/派生列视图 vw_CoopMonthlySales 不可直接 UPDATE！',
                hint: '汇总金额由多笔订单明细聚合而来，必须保持只读；业务金额修正须走基表订单或规范结算单。',
              },
            ],
            evidencePatch: {},
            businessMessage: '成功复现聚合视图更新限制（4406）：数据库已拒绝直接改写汇总报表！',
            chatTriggerEvent: 'e18:view_4406_blocked',
          };
        }

        if (viewName === 'vw_ActiveProduct') {
          const productId = input.productId || 'P1';
          const newPrice = Number(input.newPrice);
          const viewMeta = nextState.views.vw_ActiveProduct;
          if (!viewMeta.created) {
            return {
              ok: false,
              executionCategory: 'sandbox-compute',
              executionLabel: '沙盒实算',
              nextState,
              outputs: {},
              errors: [{ code: 'E18_VIEW_NOT_FOUND', message: '请先创建 vw_ActiveProduct 视图', hint: '调用 create_view 创建后再测更新。' }],
              evidencePatch: {},
              businessMessage: '',
              chatTriggerEvent: null,
            };
          }
          if (viewMeta.withCheckOption && newPrice < 10.0) {
            return {
              ok: false,
              executionCategory: 'sandbox-compute',
              executionLabel: '沙盒实算',
              nextState,
              outputs: { blockedByCheckOption: true },
              errors: [
                {
                  code: 'SQL_550_CHECK_OPTION_VIOLATION',
                  message: `SQL Server 错误 550：违反 WITH CHECK OPTION，拒绝将 ${productId} 价格修改为 ${newPrice}（低于视图过滤条件 Price >= 10）！`,
                  hint: '带 WITH CHECK OPTION 的视图会拦截越界写入，防止记录改完后从视图“消失”。',
                },
              ],
              evidencePatch: {},
              businessMessage: 'WITH CHECK OPTION 生效：成功拦截把商品改价为低价越界值的操作！',
              chatTriggerEvent: null,
            };
          }
          const prod = nextState.tables.Product.find((p) => p.ProductID === productId);
          if (prod) prod.Price = newPrice;
          const remaining = computeActiveProducts(nextState.tables);
          return {
            ok: true,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {
              updatedProductId: productId,
              newPrice,
              disappearedFromView: newPrice < 10.0,
              remainingViewRows: remaining.length,
            },
            errors: [],
            evidencePatch: {},
            businessMessage:
              newPrice < 10.0
                ? `警告：因未加 WITH CHECK OPTION，${productId} 改价为 ${newPrice} 已写入基表并立刻从视图中“消失”！`
                : `已合规更新 ${productId} 价格为 ${newPrice}。`,
            chatTriggerEvent: null,
          };
        }
      }

      if (action === 'create_index') {
        const indexName = String(input.indexName || '').trim();
        const table = String(input.table || 'Orders').trim();
        const keyColumns = Array.isArray(input.keyColumns) ? input.keyColumns : [];
        const includeColumns = Array.isArray(input.includeColumns) ? input.includeColumns : [];
        const indexType = String(input.type || 'NONCLUSTERED').toUpperCase();

        if (indexType === 'CLUSTERED' && nextState.indexes.some((i) => i.table === table && i.type === 'CLUSTERED')) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {},
            errors: [
              {
                code: 'SQL_1902_SECOND_CLUSTERED_INDEX',
                message: `表 ${table} 已存在聚集索引，每张表至多只能创建 1 个聚集索引！`,
                hint: '请改用 CREATE NONCLUSTERED INDEX 创建非聚集索引。',
              },
            ],
            evidencePatch: {},
            businessMessage: '拦截成功：每张表只能有一个聚集索引（决定数据页物理顺序）。',
            chatTriggerEvent: null,
          };
        }

        const existingIdx = nextState.indexes.findIndex((i) => i.name === indexName);
        const def = { name: indexName, table, type: indexType, keyColumns, includeColumns };
        if (existingIdx >= 0) nextState.indexes[existingIdx] = def;
        else nextState.indexes.push(def);

        const nonClusteredOnOrders = nextState.indexes.filter((i) => i.table === 'Orders' && i.type !== 'CLUSTERED').length;
        const overIndexedWarning = nonClusteredOnOrders >= 4;

        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: {
            index: def,
            totalIndexesOnTable: nextState.indexes.filter((i) => i.table === table).length,
            overIndexedWarning,
            writeCostLevel: overIndexedWarning ? '高（写放大风险：高频录单 INSERT/UPDATE 维护代价大）' : nonClusteredOnOrders >= 1 ? '适中（读收益大于写维护代价）' : '低',
          },
          errors: [],
          evidencePatch: {},
          businessMessage: overIndexedWarning
            ? `已创建 ${indexName}，但警告：${table} 表非聚集索引过多（${nonClusteredOnOrders} 个），将显著拖慢直播下单写入！`
            : `已创建非聚集索引 ${indexName}（键列：${keyColumns.join(', ')}${includeColumns.length ? `；INCLUDE：${includeColumns.join(', ')}` : ''}）。`,
          chatTriggerEvent: null,
        };
      }

      if (action === 'drop_index') {
        const indexName = String(input.indexName || '').trim();
        nextState.indexes = nextState.indexes.filter((i) => i.name !== indexName);
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: { dropped: indexName, remainingIndexes: nextState.indexes.map((i) => i.name) },
          errors: [],
          evidencePatch: {},
          businessMessage: `已安全删除冗余索引 ${indexName}，基础表业务数据零损失。`,
          chatTriggerEvent: null,
        };
      }

      if (action === 'analyze_query_plan') {
        const sql = String(input.sql || '');
        const simulatedScale = Number(input.estimatedTableRows || 50000);
        const queryRes = runOrdersOctQuery(nextState.tables, sql);

        const ordersIdx = nextState.indexes.find(
          (i) =>
            i.table === 'Orders' &&
            i.type === 'NONCLUSTERED' &&
            i.keyColumns[0] === 'Status' &&
            i.keyColumns[1] === 'OrderTime'
        );
        const isCovering = Boolean(ordersIdx && ordersIdx.includeColumns.includes('CustomerID'));

        // Non-SARGable check
        if (queryRes.usesYearFunc || queryRes.usesLeadingWildcard || queryRes.usesImplicitTypeCast) {
          nextState.reproducedError = true;
          const reason = queryRes.usesYearFunc
            ? '对索引列 OrderTime 套用 YEAR()/MONTH() 函数破坏了 B+ 树有序范围查找'
            : queryRes.usesLeadingWildcard
              ? '前导通配符 LIKE %... 破坏了前缀有序定位'
              : '隐式类型转换导致索引列无法直接匹配';
          return {
            ok: false,
            executionCategory: 'teaching-simulation',
            executionLabel: '教学模拟',
            nextState,
            outputs: {
              sandboxResultRows: queryRes.rows,
              sandboxRowCount: queryRes.rows.length,
              resultVerificationLabel: '沙盒实算（返回行等价核验）',
              planEstimateLabel: '教学模拟估算（非真实执行计划，严禁冒充 SQL Server 实测耗时）',
              realPlanStatus: '真实执行计划待机房 SQL Server (Ctrl+M / SET STATISTICS IO ON) 实测验证',
              accessMethod: ordersIdx ? 'Index Scan（索引失效退化全扫描）' : 'Clustered Index Scan（全表扫描）',
              estimatedTableRows: simulatedScale,
              estimatedScannedRows: simulatedScale,
              keyLookupRequired: false,
              sargable: false,
            },
            errors: [
              {
                code: 'E18_NON_SARGABLE_INDEX_SCAN',
                message: `索引失效（非 SARGable）：${reason}，教学模拟估算退化为全扫描（${simulatedScale} 行）！`,
                hint: "请改写为半开日期区间 `OrderTime >= '2026-10-01' AND OrderTime < '2026-11-01'` 让索引列保持裸露。",
              },
            ],
            evidencePatch: {},
            businessMessage: `复现非 SARGable 索引失效：虽然结果行相同（${queryRes.rows.length} 行），但访问方式退化为全扫描！`,
            chatTriggerEvent: 'e18:nonsarg_reproduced',
          };
        }

        // SARGable range query
        let accessMethod = 'Clustered Index Scan（全表扫描）';
        let estimatedScannedRows = simulatedScale;
        let keyLookupRequired = false;

        if (ordersIdx && queryRes.usesStatusPaid && queryRes.usesRange) {
          estimatedScannedRows = Math.max(1, Math.round(simulatedScale * 0.06));
          if (isCovering) {
            accessMethod = 'Index Seek（非聚集覆盖索引查找，消除回表）';
            keyLookupRequired = false;
          } else {
            accessMethod = 'Index Seek + Key Lookup（索引查找 + 书签回表）';
            keyLookupRequired = true;
          }
          nextState.comparedPlanBeforeAndAfter = true;
          if (nextState.reproducedError) {
            nextState.fixedError = true;
          }
        }

        const evidencePatch = {};
        if (nextState.comparedPlanBeforeAndAfter && nextState.views.vw_CoopMonthlySales.created) {
          evidencePatch.e18_core_view_and_index_plan = {
            accessMethod,
            estimatedScannedRows,
            sandboxRowCount: queryRes.rows.length,
            planEstimateLabel: '教学模拟估算',
          };
        }
        if (nextState.fixedError) {
          evidencePatch.e18_error_fix_nonsarg_and_4406 = {
            fixedSql: sql,
            restoredAccessMethod: accessMethod,
          };
        }

        return {
          ok: true,
          executionCategory: 'teaching-simulation',
          executionLabel: '教学模拟',
          nextState,
          outputs: {
            sandboxResultRows: queryRes.rows,
            sandboxRowCount: queryRes.rows.length,
            resultVerificationLabel: '沙盒实算（返回行等价核验）',
            planEstimateLabel: '教学模拟估算（非真实执行计划，严禁冒充 SQL Server 实测耗时）',
            realPlanStatus: '真实执行计划待机房 SQL Server (Ctrl+M / SET STATISTICS IO ON) 实测验证',
            accessMethod,
            estimatedTableRows: simulatedScale,
            estimatedScannedRows,
            keyLookupRequired,
            sargable: true,
          },
          errors: [],
          evidencePatch,
          businessMessage: `沙盒实算返回 ${queryRes.rows.length} 行（结果一致）；教学模拟估算访问方式：${accessMethod}，估算扫描行数 ${estimatedScannedRows} / ${simulatedScale} 行（真实执行计划待机房实测）。`,
          chatTriggerEvent: null,
        };
      }

      if (action === 'submit_business_impact') {
        const text = String(input.explanation || input.explanationText || input.text || input.summaryNote || '').trim();
        const hasWriteCost = /写入|INSERT|UPDATE|维护|写放大/.test(text);
        const hasHonestLabel = /教学模拟|估算|真实执行计划|机房|实测/.test(text);
        const hasFakeMs = /\d+\s*(ms|毫秒)/i.test(text);
        if (hasFakeMs) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {},
            errors: [
              {
                code: 'E18_FORBIDDEN_FAKE_MS',
                message: '红线拦截：严禁在报告中伪造未经真实 SQL Server 实测的毫秒级性能提升数据！',
                hint: '请删去虚假的毫秒数，改用“教学模拟估算扫描行数”并注明真实执行计划待机房验证。',
              },
            ],
            evidencePatch: {},
            businessMessage: '苏瑾退回：严禁写虚假毫秒数，必须严分教学模拟估算与真实执行计划！',
            chatTriggerEvent: null,
          };
        }
        if (!hasWriteCost || !hasHonestLabel) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {},
            errors: [
              {
                code: 'E18_IMPACT_INCOMPLETE',
                message: '读写权衡说明不完整。',
                hint: '请同时说明全列建索引对高频写入的代价，以及教学模拟估算与真实执行计划的区别。',
              },
            ],
            evidencePatch: {},
            businessMessage: '',
            chatTriggerEvent: null,
          };
        }
        nextState.tradeoffSubmitted = true;
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: { passed: true },
          errors: [],
          evidencePatch: {
            e18_business_impact_tradeoff: { explanation: text, verified: true },
          },
          businessMessage: '读写权衡与口径声明严谨准确，已记入证据。',
          chatTriggerEvent: null,
        };
      }

      if (action === 'submit_deliverable') {
        const proposal = String(input.proposalText || input.summaryNote || input.text || input.note || '').trim();
        if (/\d+\s*(ms|毫秒)/i.test(proposal)) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {},
            errors: [{ code: 'E18_FORBIDDEN_FAKE_MS', message: '交接建议书严禁包含伪造的毫秒级性能数据！', hint: '请移除毫秒数字，改为标注教学模拟估算与待机房实测。' }],
            evidencePatch: {},
            businessMessage: '',
            chatTriggerEvent: null,
          };
        }
        if (proposal.length < 15 || !/视图|索引/.test(proposal)) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {},
            errors: [{ code: 'E18_DELIVERABLE_INCOMPLETE', message: '建议书缺少视图或索引保留方案说明。', hint: '请写明保留的视图、核心索引及待机房实测口径。' }],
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
            e18_handoff_tuning_proposal: { proposalText: proposal, acceptedBy: 'xu' },
          },
          businessMessage: '许岚与老周已签收工单 T07 视图与索引调优建议书！',
          chatTriggerEvent: 'e18:handoff_accepted',
        };
      }

      return {
        ok: false,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState,
        outputs: {},
        errors: [{ code: 'E18_UNKNOWN_ACTION', message: `未知动作: ${action}`, hint: '请使用合法的 E18 实验动作。' }],
        evidencePatch: {},
        businessMessage: '',
        chatTriggerEvent: null,
      };
    },

    evaluatePluginResult(arg0, arg1, arg2, arg3) {
      const payload = typeof arg0 === 'string' ? arg2 : arg0;
      const state = (typeof arg0 === 'string' ? arg3 : arg1) || {};
      const base = this.getInitialState();
      const nextState = {
        ...base,
        ...state,
        views: state.views
          ? {
              vw_CoopMonthlySales: { ...state.views.vw_CoopMonthlySales },
              vw_CoopOrderMasked: { ...state.views.vw_CoopOrderMasked },
              vw_ActiveProduct: { ...state.views.vw_ActiveProduct },
            }
          : base.views,
        indexes: Array.isArray(state.indexes) ? state.indexes.map((x) => ({ ...x })) : base.indexes,
      };
      return evaluateSsmsPluginResult(payload, nextState);
    },

    getJumpInLabState(actId, currentState = {}) {
      const base = { ...this.getInitialState(), ...currentState };
      if (actId === 'act-2') return { ...base, phase: 'views', predictionChoice: 'pred-e18-correct' };
      if (actId === 'act-3') {
        base.views.vw_CoopMonthlySales.created = true;
        base.views.vw_CoopOrderMasked.created = true;
        return { ...base, phase: 'index_plan', predictionChoice: 'pred-e18-correct' };
      }
      if (actId === 'act-4') {
        base.views.vw_CoopMonthlySales.created = true;
        base.views.vw_CoopOrderMasked.created = true;
        base.indexes.push({ name: 'IX_Orders_Status_OrderTime', table: 'Orders', type: 'NONCLUSTERED', keyColumns: ['Status', 'OrderTime'], includeColumns: ['CustomerID'] });
        return { ...base, phase: 'handoff', predictionChoice: 'pred-e18-correct', comparedPlanBeforeAndAfter: true, reproducedError: true, fixedError: true };
      }
      return base;
    },

    validateEvidence(stepId, state = {}, evidence = {}) {
      if (stepId === 'prediction') return { passed: Boolean(evidence.e18_predict_view_and_index), reason: '需完成课前预测' };
      if (stepId === 'coreAction') return { passed: Boolean(evidence.e18_core_view_and_index_plan), reason: '需完成视图创建与索引访问方式对比' };
      if (stepId === 'reproducibleErrorAndFix') return { passed: Boolean(evidence.e18_error_fix_nonsarg_and_4406), reason: '需完成 4406 或非 SARGable 失效复现与修复' };
      if (stepId === 'businessImpact') return { passed: Boolean(evidence.e18_business_impact_tradeoff), reason: '需完成读写权衡与口径说明' };
      if (stepId === 'deliverable') return { passed: Boolean(evidence.e18_handoff_tuning_proposal), reason: '需提交调优建议书' };
      return { passed: false, reason: `未知步骤 ${stepId}` };
    },

    destroy() {},
  };
}

export default createLessonLabLogic;
