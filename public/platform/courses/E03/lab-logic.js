/**
 * E03《两位陈老师，五箱橙子》动态沙盒实算模块（零 DOM 依赖，Node/浏览器双端兼容）
 * 能力：
 *  1. 实体与 12 个纸单字段归类校验（classify_fields）
 *  2. 联系基数实时样例规则引擎（set_cardinality / validate_cardinalities）：
 *     真正扫描 Customer/Product/Orders/OrderItem 样例数据，错设 1:1 时实时触发基数冲突并指明冲突记录！
 *  3. 历史成交价冻结算账模拟器（simulate_price_change）：随输入目录价与箱数动态重算 440 vs 472（+32）
 *  4. 三类完整性守门员实测引擎（test_integrity_record）：真实校验 K022 实体 / K023 参照 / K024 用户定义完整性
 *  5. 完整模型联合验收（validate_full_model）
 */

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

const EXPECTED_FIELD_ENTITY = {
  f_cust_id: 'Customer',
  f_cust_name: 'Customer',
  f_cust_addr: 'Customer',
  f_cust_phone: 'Customer',
  f_prod_id: 'Product',
  f_prod_name: 'Product',
  f_prod_price: 'Product',
  f_order_id: 'Orders',
  f_order_cust: 'Orders',
  f_order_date: 'Orders',
  f_item_qty: 'OrderItem',
  f_item_deal_price: 'OrderItem',
};

const VALID_CARDINALITIES = new Set(['1:1', '1:N', 'N:1', 'M:N']);

/**
 * 基于真实样例数据动态检验联系基数（严禁硬编码固定通过！）
 */
export function evaluateCardinalitiesAgainstSample(cardinalities, dataset) {
  const conflicts = [];
  const orders = dataset.Orders || [];
  const items = dataset.OrderItem || [];
  const products = dataset.Product || [];

  // 0. 枚举合法性前置校验（QA-E03-001）
  for (const relId of ['rel_cust_order', 'rel_order_prod', 'rel_coop_prod']) {
    const val = cardinalities[relId];
    if (!VALID_CARDINALITIES.has(val)) {
      conflicts.push({
        relationId: relId,
        code: 'E03_INVALID_CARDINALITY',
        configured: val,
        violatingRows: [],
        message: `非法联系基数 "${val}"：${relId} 仅支持标准 E-R 基数枚举 1:1 / 1:N / N:1 / M:N！`,
        hint: '请从 1:1、1:N、N:1、M:N 中选择有效基数。',
      });
    }
  }
  if (conflicts.length > 0) {
    return { passed: false, conflictCount: conflicts.length, conflicts };
  }

  // 1. 检验 Customer — Orders 基数
  const custOrderMap = new Map();
  for (const o of orders) {
    if (!custOrderMap.has(o.CustomerID)) custOrderMap.set(o.CustomerID, []);
    custOrderMap.get(o.CustomerID).push(o.OrderID);
  }
  const multiOrderCustomers = Array.from(custOrderMap.entries()).filter(([, oids]) => oids.length > 1);
  if ((cardinalities.rel_cust_order === '1:1' || cardinalities.rel_cust_order === 'N:1') && multiOrderCustomers.length > 0) {
    const [cid, oids] = multiOrderCustomers[0];
    conflicts.push({
      relationId: 'rel_cust_order',
      code: cardinalities.rel_cust_order === '1:1' ? 'E03_CARDINALITY_CONFLICT_1_TO_1' : 'E03_CARDINALITY_CONFLICT_REVERSED_N_TO_1',
      configured: cardinalities.rel_cust_order,
      violatingRows: oids,
      message: `基数冲突（顾客—订单设为 ${cardinalities.rel_cust_order}）：真实样例中顾客 ${cid} 下了 ${oids.length} 笔订单（${oids.join('、')}），单顾客最多 1 单的限制会导致复购记录无法写入！`,
      hint: '同一位顾客可下多笔订单，而每笔订单只属于一位顾客，应设为 1:N。',
    });
  } else if (cardinalities.rel_cust_order === 'M:N') {
    conflicts.push({
      relationId: 'rel_cust_order',
      code: 'E03_CARDINALITY_OVERWIDE_MN',
      configured: 'M:N',
      violatingRows: orders.map((o) => o.OrderID),
      message: '基数过宽（顾客—订单设为 M:N）：一笔助农订单在业务上归属唯一一位下单顾客，不应允许一单多主。',
      hint: '顾客与订单是标准的 1:N 联系。',
    });
  }

  // 2. 检验 Orders — Product 基数
  const orderProdMap = new Map();
  const prodOrderMap = new Map();
  for (const it of items) {
    if (!orderProdMap.has(it.OrderID)) orderProdMap.set(it.OrderID, new Set());
    orderProdMap.get(it.OrderID).add(it.ProductID);
    if (!prodOrderMap.has(it.ProductID)) prodOrderMap.set(it.ProductID, new Set());
    prodOrderMap.get(it.ProductID).add(it.OrderID);
  }
  const multiProdOrders = Array.from(orderProdMap.entries()).filter(([, pids]) => pids.size > 1);
  const multiOrderProds = Array.from(prodOrderMap.entries()).filter(([, oids]) => oids.size > 1);

  if (cardinalities.rel_order_prod !== 'M:N' && (multiProdOrders.length > 0 || multiOrderProds.length > 0)) {
    const details = [];
    if (multiProdOrders.length > 0) {
      const [oid, pids] = multiProdOrders[0];
      details.push(`订单 ${oid} 同时买了 ${Array.from(pids).join('、')} 共 ${pids.size} 种商品`);
    }
    if (multiOrderProds.length > 0) {
      const [pid, oids] = multiOrderProds[0];
      details.push(`商品 ${pid} 出现在 ${Array.from(oids).join('、')} 共 ${oids.size} 笔订单中`);
    }
    conflicts.push({
      relationId: 'rel_order_prod',
      code: 'E03_CARDINALITY_CONFLICT_MN_REQUIRED',
      configured: cardinalities.rel_order_prod,
      violatingRows: [...(multiProdOrders[0] ? [multiProdOrders[0][0]] : []), ...(multiOrderProds[0] ? Array.from(multiOrderProds[0][1]) : [])],
      message: `基数冲突（订单—商品设为 ${cardinalities.rel_order_prod}）：${details.join('；')}，双向一对多必须建模为 M:N 并拆出 OrderItem 订单明细！`,
      hint: '请将 rel_order_prod 设为 M:N。',
    });
  }

  // 3. 检验 Cooperative — Product 基数
  const coopProdMap = new Map();
  for (const p of products) {
    if (!coopProdMap.has(p.CoopID)) coopProdMap.set(p.CoopID, []);
    coopProdMap.get(p.CoopID).push(p.ProductID);
  }
  const multiProdCoops = Array.from(coopProdMap.entries()).filter(([, pids]) => pids.length > 1);
  if ((cardinalities.rel_coop_prod === '1:1' || cardinalities.rel_coop_prod === 'N:1') && multiProdCoops.length > 0) {
    const [coopId, pids] = multiProdCoops[0];
    conflicts.push({
      relationId: 'rel_coop_prod',
      code: 'E03_CARDINALITY_CONFLICT_COOP_PROD',
      configured: cardinalities.rel_coop_prod,
      violatingRows: pids,
      message: `基数冲突（合作社—商品设为 ${cardinalities.rel_coop_prod}）：样例中 ${coopId} 供应了 ${pids.join('、')} 共 ${pids.length} 款农产品，无法容纳多品上架！`,
      hint: '一家合作社可供应多种商品，应设为 1:N。',
    });
  } else if (cardinalities.rel_coop_prod === 'M:N') {
    conflicts.push({
      relationId: 'rel_coop_prod',
      code: 'E03_CARDINALITY_OVERWIDE_COOP_PROD',
      configured: 'M:N',
      violatingRows: products.map((p) => p.ProductID),
      message: '基数过宽（合作社—商品设为 M:N）：当前阶段每款商品 SKU 归属唯一合作社供货，应设为 1:N。',
      hint: '请将 rel_coop_prod 设为 1:N。',
    });
  }

  return {
    passed: conflicts.length === 0,
    conflictCount: conflicts.length,
    conflicts,
  };
}

export function computePriceComparison(newCatalogPriceYuan, keepDealPriceInOrderItem, items) {
  // 聚焦 09-08 两位陈老师的首日两单（O0301 5箱、O0302 3箱，历史价 55 元）
  const day1Items = (items || []).filter((it) => it.OrderID === 'O0301' || it.OrderID === 'O0302');
  const targetPrice = Number(newCatalogPriceYuan);
  let historicalTotal = 0;
  let catalogPriceTotal = 0;
  const breakdown = day1Items.map((it) => {
    const hist = Number(it.Quantity) * Number(it.DealUnitPriceYuan);
    const curr = Number(it.Quantity) * targetPrice;
    historicalTotal += hist;
    catalogPriceTotal += curr;
    return {
      orderId: it.OrderID,
      qty: it.Quantity,
      dealPrice: it.DealUnitPriceYuan,
      newCatalogPrice: targetPrice,
      historicalSubtotal: hist,
      catalogSubtotal: curr,
      delta: curr - hist,
    };
  });
  const reportedTotal = keepDealPriceInOrderItem ? historicalTotal : catalogPriceTotal;
  const overchargeDelta = reportedTotal - historicalTotal;
  return {
    newCatalogPriceYuan: targetPrice,
    keepDealPriceInOrderItem: Boolean(keepDealPriceInOrderItem),
    historicalTotal,
    catalogPriceTotal,
    reportedTotal,
    overchargeDelta,
    breakdown,
  };
}

export function createLessonLabLogic(context = {}) {
  const defaultDataset = context.manifest?.lab?.config?.sampleDataset || {
    Customer: [
      { CustomerID: 'C1', CustomerName: '陈明远（陈老师A）', Address: '麓山南路18号' },
      { CustomerID: 'C2', CustomerName: '陈志强（陈老师B）', Address: '芙蓉路28号' },
    ],
    Product: [
      { ProductID: 'P1', ProductName: '黔阳冰糖橙', CoopID: 'COOP_A', YesterdayPrice: 55, CurrentPrice: 59 },
      { ProductID: 'P2', ProductName: '麻阳冰糖橙礼盒', CoopID: 'COOP_B', YesterdayPrice: 48, CurrentPrice: 52 },
      { ProductID: 'P3', ProductName: '桥头高山脐橙', CoopID: 'COOP_A', YesterdayPrice: 60, CurrentPrice: 62 },
    ],
    Orders: [
      { OrderID: 'O0301', CustomerID: 'C1', OrderDate: '2026-09-08' },
      { OrderID: 'O0302', CustomerID: 'C2', OrderDate: '2026-09-08' },
      { OrderID: 'O0304', CustomerID: 'C1', OrderDate: '2026-09-09' },
    ],
    OrderItem: [
      { OrderID: 'O0301', ProductID: 'P1', Quantity: 5, DealUnitPriceYuan: 55 },
      { OrderID: 'O0302', ProductID: 'P1', Quantity: 3, DealUnitPriceYuan: 55 },
      { OrderID: 'O0304', ProductID: 'P1', Quantity: 2, DealUnitPriceYuan: 59 },
      { OrderID: 'O0304', ProductID: 'P2', Quantity: 1, DealUnitPriceYuan: 52 },
    ],
  };

  function getInitialState() {
    const dataset = deepClone(defaultDataset);
    const cardinalities = {
      rel_cust_order: '1:N',
      rel_order_prod: 'M:N',
      rel_coop_prod: '1:N',
    };
    return {
      dataset,
      fieldAssignments: {},
      cardinalities,
      cardinalityEval: evaluateCardinalitiesAgainstSample(cardinalities, dataset),
      priceSim: computePriceComparison(59, true, dataset.OrderItem),
      integrityLog: [],
      cardinalityErrorReproduced: false,
      cardinalityFixedAfterError: false,
      modelValidatedOk: false,
    };
  }

  function compute(action, input = {}, prevState = null) {
    const state = prevState ? deepClone(prevState) : getInitialState();

    if (action === 'reset') {
      const fresh = getInitialState();
      return {
        ok: true,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState: fresh,
        outputs: { cardinalityEval: fresh.cardinalityEval, priceSim: fresh.priceSim },
        errors: [],
        evidencePatch: {},
        businessMessage: '已重置 E03 实体归类、联系基数与样例数据至初始状态。',
        chatTriggerEvent: null,
      };
    }

    if (action === 'set_cardinality') {
      const { relationId, cardinality } = input;
      if (!['rel_cust_order', 'rel_order_prod', 'rel_coop_prod'].includes(relationId)) {
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: {},
          errors: [{ code: 'E03_UNKNOWN_RELATION', message: `未知联系: ${relationId}`, hint: '支持 rel_cust_order / rel_order_prod / rel_coop_prod' }],
          evidencePatch: {},
          businessMessage: '',
          chatTriggerEvent: null,
        };
      }
      if (!VALID_CARDINALITIES.has(cardinality)) {
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: { cardinalities: state.cardinalities, cardinalityEval: state.cardinalityEval },
          errors: [{
            code: 'E03_INVALID_CARDINALITY',
            message: `非法联系基数 "${cardinality}"：仅支持 1:1 / 1:N / N:1 / M:N！`,
            hint: '请传入合法的标准 E-R 联系基数枚举值。',
          }],
          evidencePatch: {},
          businessMessage: `输入被拦截：${cardinality} 不是合法的联系基数枚举。`,
          chatTriggerEvent: null,
        };
      }
      state.cardinalities[relationId] = cardinality;
      state.cardinalityEval = evaluateCardinalitiesAgainstSample(state.cardinalities, state.dataset);

      if (!state.cardinalityEval.passed) {
        state.cardinalityErrorReproduced = true;
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: {
            cardinalities: state.cardinalities,
            cardinalityEval: state.cardinalityEval,
          },
          errors: state.cardinalityEval.conflicts.map((c) => ({
            code: c.code,
            message: c.message,
            hint: c.hint,
          })),
          evidencePatch: {
            e03_cardinality_error: {
              relationId,
              attempted: cardinality,
              code: state.cardinalityEval.conflicts[0].code,
              violatingRows: state.cardinalityEval.conflicts[0].violatingRows,
            },
          },
          businessMessage: state.cardinalityEval.conflicts[0].message,
          chatTriggerEvent: null,
        };
      }

      if (state.cardinalityErrorReproduced) {
        state.cardinalityFixedAfterError = true;
      }

      return {
        ok: true,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState: state,
        outputs: {
          cardinalities: state.cardinalities,
          cardinalityEval: state.cardinalityEval,
        },
        errors: [],
        evidencePatch: state.cardinalityFixedAfterError
          ? {
              e03_error_fix: {
                reproduced: true,
                fixedCardinalities: state.cardinalities,
                conflictCount: 0,
              },
            }
          : {},
        businessMessage: `联系 ${relationId} 已设为 ${cardinality}，全部真实样例数据校验通过（0 冲突）！`,
        chatTriggerEvent: state.cardinalityFixedAfterError ? 'e03_cardinality_fixed' : null,
      };
    }

    if (action === 'classify_fields') {
      const assignments = input.fieldAssignments || {};
      state.fieldAssignments = { ...state.fieldAssignments, ...assignments };
      const mismatches = [];
      let matchedCount = 0;

      for (const [fid, expectedEntity] of Object.entries(EXPECTED_FIELD_ENTITY)) {
        const chosen = state.fieldAssignments[fid];
        if (chosen === expectedEntity) {
          matchedCount += 1;
        } else {
          let code = 'E03_FIELD_MISPLACED';
          let hint = `请思考 ${fid} 描述的是哪类独立对象或联系属性。`;
          if (fid === 'f_item_deal_price' && chosen === 'Product') {
            code = 'E03_PRICE_MISPLACED_IN_PRODUCT';
            hint = '商品现价会随行情波动，历史成交单价必须归属 OrderItem（订单明细）才能锁住 440 元老账！';
          } else if (fid === 'f_item_qty' && chosen === 'Orders') {
            code = 'E03_QTY_MISPLACED_IN_ORDERS';
            hint = '一笔订单可能包含多种商品，购买数量是订单—商品 M:N 联系的属性，须归属 OrderItem。';
          }
          mismatches.push({
            fieldId: fid,
            chosen: chosen || '(未归类)',
            expected: expectedEntity,
            code,
            message: `字段 ${fid} 当前归入 ${chosen || '未选'}，不符合业务语义`,
            hint,
          });
        }
      }

      const ok = mismatches.length === 0;
      return {
        ok,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState: state,
        outputs: {
          matchedCount,
          totalFields: Object.keys(EXPECTED_FIELD_ENTITY).length,
          mismatches,
        },
        errors: mismatches.map((m) => ({ code: m.code, message: m.message, hint: m.hint })),
        evidencePatch: ok ? { e03_fields_classified: { matchedCount: 12 } } : {},
        businessMessage: ok
          ? '12/12 个纸单字段全部精准归入四张候选表！'
          : `字段归类完成 ${matchedCount}/12，仍有 ${mismatches.length} 项需调整。`,
        chatTriggerEvent: null,
      };
    }

    if (action === 'simulate_price_change') {
      const newPrice = input.newCatalogPriceYuan !== undefined ? Number(input.newCatalogPriceYuan) : 59;
      if (!Number.isFinite(newPrice) || newPrice <= 0) {
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: { priceSim: state.priceSim },
          errors: [{ code: 'E03_INVALID_PRICE', message: `目录现价 "${input.newCatalogPriceYuan}" 非法（须为正数）`, hint: '请输入大于 0 的数字单价（如 59）。' }],
          evidencePatch: {},
          businessMessage: '',
          chatTriggerEvent: null,
        };
      }
      const keepDeal = input.keepDealPriceInOrderItem !== undefined ? Boolean(input.keepDealPriceInOrderItem) : true;
      state.priceSim = computePriceComparison(newPrice, keepDeal, state.dataset.OrderItem);

      if (!keepDeal && state.priceSim.overchargeDelta !== 0) {
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: { priceSim: state.priceSim },
          errors: [
            {
              code: 'E03_HISTORICAL_PRICE_DISTORTED',
              message: `未在 OrderItem 冻结历史成交价！目录价调至 ¥${newPrice} 后，昨日两单由 ¥${state.priceSim.historicalTotal} 被篡改为 ¥${state.priceSim.reportedTotal}（偏差 ${state.priceSim.overchargeDelta > 0 ? '+' : ''}${state.priceSim.overchargeDelta} 元）！`,
              hint: '请开启 keepDealPriceInOrderItem=true，将历史成交单价固化在订单明细表。',
            },
          ],
          evidencePatch: {},
          businessMessage: `反例重算：错用现价 ¥${newPrice} 导致老账虚增 ¥${state.priceSim.overchargeDelta}。`,
          chatTriggerEvent: null,
        };
      }

      return {
        ok: true,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState: state,
        outputs: { priceSim: state.priceSim },
        errors: [],
        evidencePatch: {
          e03_price_verified: {
            historicalTotal: state.priceSim.historicalTotal,
            catalogPriceTotal: state.priceSim.catalogPriceTotal,
            overchargeAvoided: state.priceSim.catalogPriceTotal - state.priceSim.historicalTotal,
          },
        },
        businessMessage: `历史成交价冻结生效：即便今早目录价调至 ¥${newPrice}，昨日两单总额仍精确锁定为 ¥${state.priceSim.historicalTotal}（避免多算 ¥${state.priceSim.catalogPriceTotal - state.priceSim.historicalTotal}）。`,
        chatTriggerEvent: null,
      };
    }

    if (action === 'test_integrity_record') {
      const { table, record = {} } = input;
      const errors = [];

      if (table === 'Customer') {
        if (!record.CustomerID || String(record.CustomerID).trim() === '') {
          errors.push({
            code: 'E03_ENTITY_INTEGRITY_NULL_PK',
            integrityType: '实体完整性（K022）',
            message: '实体完整性拦截：Customer 主码 CustomerID 不允许为 NULL 或空值！',
            hint: '请为新顾客分配唯一非空编号（如 C3）。',
          });
        } else if (state.dataset.Customer.some((c) => c.CustomerID === record.CustomerID)) {
          errors.push({
            code: 'E03_ENTITY_INTEGRITY_DUP_PK',
            integrityType: '实体完整性（K022）',
            message: `实体完整性拦截：CustomerID='${record.CustomerID}' 已存在，主码不可重复！`,
            hint: '请更换未使用的顾客编号。',
          });
        }
      } else if (table === 'Orders') {
        if (!record.OrderID || String(record.OrderID).trim() === '') {
          errors.push({
            code: 'E03_ENTITY_INTEGRITY_NULL_PK',
            integrityType: '实体完整性（K022）',
            message: '实体完整性拦截：Orders 主码 OrderID 不允许为空！',
            hint: '请填写唯一订单编号。',
          });
        } else if (state.dataset.Orders.some((o) => o.OrderID === record.OrderID)) {
          errors.push({
            code: 'E03_ENTITY_INTEGRITY_DUP_PK',
            integrityType: '实体完整性（K022）',
            message: `实体完整性拦截：OrderID='${record.OrderID}' 已存在，违反主码唯一性！`,
            hint: '每笔订单必须分配全新唯一单号。',
          });
        }
        if (!state.dataset.Customer.some((c) => c.CustomerID === record.CustomerID)) {
          errors.push({
            code: 'E03_REFERENTIAL_INTEGRITY_ORPHAN_FK',
            integrityType: '参照完整性（K023）',
            message: `参照完整性拦截：外码 CustomerID='${record.CustomerID}' 在 Customer 表中不存在，拒绝写入无主孤儿单！`,
            hint: '请先在 Customer 表建档，或引用已有顾客编号（C1/C2）。',
          });
        }
      } else if (table === 'OrderItem') {
        if (!state.dataset.Orders.some((o) => o.OrderID === record.OrderID)) {
          errors.push({
            code: 'E03_REFERENTIAL_INTEGRITY_ORPHAN_FK',
            integrityType: '参照完整性（K023）',
            message: `参照完整性拦截：OrderID='${record.OrderID}' 在 Orders 表中不存在！`,
            hint: '明细行必须挂靠在已有订单头上。',
          });
        }
        if (!state.dataset.Product.some((p) => p.ProductID === record.ProductID)) {
          errors.push({
            code: 'E03_REFERENTIAL_INTEGRITY_ORPHAN_FK',
            integrityType: '参照完整性（K023）',
            message: `参照完整性拦截：ProductID='${record.ProductID}' 在 Product 表中不存在！`,
            hint: '请引用已有商品编号（P1/P2/P3）。',
          });
        }
        if (Number(record.Quantity) <= 0 || Number.isNaN(Number(record.Quantity))) {
          errors.push({
            code: 'E03_USER_DEFINED_INTEGRITY_QTY',
            integrityType: '用户定义完整性（K024）',
            message: `用户定义完整性拦截：Quantity=${record.Quantity} 违反业务规则（订购箱数必须大于 0）！`,
            hint: '订购数量应为正整数。',
          });
        }
        if (Number(record.DealUnitPriceYuan) <= 0 || Number.isNaN(Number(record.DealUnitPriceYuan))) {
          errors.push({
            code: 'E03_USER_DEFINED_INTEGRITY_PRICE',
            integrityType: '用户定义完整性（K024）',
            message: `用户定义完整性拦截：DealUnitPriceYuan=${record.DealUnitPriceYuan} 必须大于 0！`,
            hint: '成交单价必须为正数。',
          });
        }
      }

      if (errors.length > 0) {
        state.integrityLog.push({ table, record, rejected: true, codes: errors.map((e) => e.code) });
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: { rejected: true, table, record, blockedCount: state.integrityLog.filter((l) => l.rejected).length },
          errors,
          evidencePatch: {
            e03_integrity_blocked: state.integrityLog.filter((l) => l.rejected).map((l) => l.codes).flat(),
          },
          businessMessage: errors[0].message,
          chatTriggerEvent: null,
        };
      }

      // 合法记录真实写入沙盒表并重算基数
      state.dataset[table].push(deepClone(record));
      state.cardinalityEval = evaluateCardinalitiesAgainstSample(state.cardinalities, state.dataset);
      state.integrityLog.push({ table, record, rejected: false, codes: [] });

      return {
        ok: true,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState: state,
        outputs: { rejected: false, table, record, rowCount: state.dataset[table].length, cardinalityEval: state.cardinalityEval },
        errors: [],
        evidencePatch: {},
        businessMessage: `记录通过三类完整性校验，已写入沙盒 ${table} 表（当前 ${state.dataset[table].length} 行）。`,
        chatTriggerEvent: null,
      };
    }

    if (action === 'validate_full_model') {
      const classRes = compute('classify_fields', { fieldAssignments: input.fieldAssignments || state.fieldAssignments }, state);
      let next = classRes.nextState;
      if (input.cardinalities) {
        next.cardinalities = { ...next.cardinalities, ...input.cardinalities };
      }
      next.cardinalityEval = evaluateCardinalitiesAgainstSample(next.cardinalities, next.dataset);
      const priceRes = compute('simulate_price_change', {
        newCatalogPriceYuan: input.newCatalogPriceYuan ?? 59,
        keepDealPriceInOrderItem: input.keepDealPriceInOrderItem ?? true,
      }, next);
      next = priceRes.nextState;

      const allErrors = [
        ...classRes.errors,
        ...next.cardinalityEval.conflicts.map((c) => ({ code: c.code, message: c.message, hint: c.hint })),
        ...priceRes.errors,
      ];

      if (allErrors.length > 0) {
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: next,
          outputs: {
            fieldsMatched: classRes.outputs.matchedCount,
            cardinalityEval: next.cardinalityEval,
            priceSim: next.priceSim,
          },
          errors: allErrors,
          evidencePatch: {},
          businessMessage: `模型联合校验未通过，发现 ${allErrors.length} 处问题。`,
          chatTriggerEvent: null,
        };
      }

      next.modelValidatedOk = true;
      return {
        ok: true,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState: next,
        outputs: {
          fieldsMatched: 12,
          cardinalityPassed: true,
          historicalTotal: next.priceSim.historicalTotal,
          overchargeDelta: next.priceSim.catalogPriceTotal - next.priceSim.historicalTotal,
          integrityBlockedCount: next.integrityLog.filter((l) => l.rejected).length,
        },
        errors: [],
        evidencePatch: {
          e03_core_action: {
            fieldsMatched: 12,
            cardinalities: next.cardinalities,
            historicalTotal: next.priceSim.historicalTotal,
            overchargeAvoided: next.priceSim.catalogPriceTotal - next.priceSim.historicalTotal,
          },
        },
        businessMessage: '四实体字段归类（12/12）、联系基数样例检验（0 冲突）与历史成交价锁定（¥440）全部通过！',
        chatTriggerEvent: 'e03_handoff_ready',
      };
    }

    return {
      ok: false,
      executionCategory: 'sandbox-compute',
      executionLabel: '沙盒实算',
      nextState: state,
      outputs: {},
      errors: [{ code: 'E03_UNKNOWN_ACTION', message: `未知动作: ${action}`, hint: '支持 set_cardinality / classify_fields / simulate_price_change / test_integrity_record / validate_full_model / reset' }],
      evidencePatch: {},
      businessMessage: '',
      chatTriggerEvent: null,
    };
  }

  function getJumpInLabState(actId, currentState) {
    const base = currentState ? deepClone(currentState) : getInitialState();
    if (actId === 'act-3' || actId === 'act-4') {
      base.cardinalityErrorReproduced = true;
      base.cardinalityFixedAfterError = true;
      base.fieldAssignments = { ...EXPECTED_FIELD_ENTITY };
    }
    return base;
  }

  function validateEvidence(stepId, state, evidence = {}) {
    if (stepId === 'e03_error_fix') {
      const ok = Boolean((state?.cardinalityErrorReproduced && state?.cardinalityFixedAfterError) || evidence?.e03_error_fix);
      return { passed: ok, reason: ok ? '已触发基数冲突并修正通过' : '需先复现错误基数冲突并修正' };
    }
    if (stepId === 'e03_core_action') {
      const ok = Boolean(state?.modelValidatedOk || evidence?.e03_core_action);
      return { passed: ok, reason: ok ? '模型校验通过' : '尚未完成四实体与基数联合校验' };
    }
    return { passed: Boolean(evidence?.[stepId]), reason: evidence?.[stepId] ? '证据已就绪' : `缺少证据 ${stepId}` };
  }

  function evaluatePluginResult(toolId, action, payload = {}, prevState = null) {
    const state = prevState ? deepClone(prevState) : getInitialState();
    const res = payload?.pluginResult || payload?.result || payload || {};
    const act = String(action || payload?.action || '');

    // 首次挂载 convert/inspect 绝不误授予任何证据
    if (act === 'convert' || act === 'inspect') {
      return { ok: Boolean(res.ok), nextState: state, evidencePatch: {}, businessMessage: '' };
    }

    const evidencePatch = {};
    const hasOrderItemTable = Array.isArray(res.tables)
      ? res.tables.some((t) => t.name === 'OrderItem')
      : Boolean(state.pluginBridgeEnabled);
    if (Array.isArray(res.tables)) {
      state.pluginBridgeEnabled = hasOrderItemTable;
    }
    const hasPriceDistortion = Number(res.priceAudit?.priceDistortion || 0) !== 0;
    const isError = res.ok === false || (Array.isArray(res.errors) && res.errors.length > 0) || !hasOrderItemTable || hasPriceDistortion;
    let businessMessage = res.summary || res.message || '';
    let chatTriggerEvent = null;

    if (isError) {
      state.cardinalityErrorReproduced = true;
      businessMessage = res.errors?.[0]?.message || (!hasOrderItemTable ? '未拆出 M:N 中间表 OrderItem，一单多品冲突！' : '历史成交价归属异常导致账目漂移！');
    } else if (res.ok === true && hasOrderItemTable && !hasPriceDistortion && state.cardinalityErrorReproduced) {
      // 仅在复现过错误后，重新修复为 M:N OrderItem 且锁定成交价并通过检验才授予证据
      state.modelValidatedOk = true;
      state.cardinalityFixedAfterError = true;
      evidencePatch.e03_core_action = {
        hasOrderItemBridge: true,
        dealPriceFrozen: true,
        sampleValidated: true,
        tableCount: Array.isArray(res.tables) ? res.tables.length : 4,
      };
      evidencePatch.e03_error_fix = {
        reproduced: true,
        fixedWithOrderItemBridge: true,
        sampleInsertPassed: true,
      };
      businessMessage = '已修复为 M:N 拆出 OrderItem、锁定历史成交单价并通过一单多品样例校验！';
      chatTriggerEvent = 'e03_cardinality_fixed';
    }

    return {
      ok: !isError,
      executionCategory: 'sandbox-compute',
      executionLabel: '沙盒实算',
      nextState: state,
      outputs: res,
      errors: Array.isArray(res.errors) ? res.errors : [],
      evidencePatch,
      businessMessage,
      chatTriggerEvent,
    };
  }

  function destroy() {}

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
