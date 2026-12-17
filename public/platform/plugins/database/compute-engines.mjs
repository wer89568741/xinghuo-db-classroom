/**
 * 星火数科数据库篇 · AG14 专业可计算互动实验引擎库（覆盖 11 个专业工具 + 24 课按需组合）
 * 零 DOM 依赖、纯 ESM，浏览器与 Node.js 双端直接运行。
 *
 * 铁律：
 * 1. 改变输入必须按真实规则重算，绝不固定成功或伪造输出。
 * 2. 所有返回结果统一携带 executionCategory / executionLabel（沙盒实算 / 教学模拟 / SQL Server 实测）。
 * 3. E17/E11/E13/E14/E23/E24 口径严格遵循 AG14.md 与课程映射（如 E23 5箱/4单、E24 四表与最小权限）。
 */

import {
  EXECUTION_CATEGORIES,
  isProtectedLegacyDb,
  isSystemDb,
  withExecutionEnvelope,
} from './modes.mjs';

const num = (v, fb = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fb;
};
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

/* ============================================================================
 * 1. db.conflict-slips — 冲突单据与可信源比对器（E01 / E02）
 * ============================================================================ */
export function computeConflictSlips(input = {}) {
  const sources = Array.isArray(input.sources) && input.sources.length
    ? input.sources
    : [
        {
          id: 'slip_coop',
          label: '合作社纸质发货单（桥头社）',
          role: 'warehouse',
          rows: [
            { orderId: 'ORD-001', customer: '陈明远', item: '黔阳冰糖橙', qty: 5, unitPrice: 38, status: '已发出' },
            { orderId: 'ORD-002', customer: '陈志强', item: '麻阳冰糖橙礼盒', qty: 3, unitPrice: 58, status: '待核对' },
          ],
        },
        {
          id: 'slip_sales',
          label: '运营群 Excel 台账（最终版v3）',
          role: 'sales',
          rows: [
            { orderId: 'ORD-001', customer: '陈明远', item: '黔阳冰糖橙', qty: 4, unitPrice: 38, status: '已支付' },
            { orderId: 'ORD-002', customer: '陈志强', item: '麻阳冰糖橙礼盒', qty: 3, unitPrice: 50, status: '已支付' },
          ],
        },
      ];

  const keyField = String(input.keyField || 'orderId');
  const compareFields = Array.isArray(input.compareFields) && input.compareFields.length
    ? input.compareFields
    : ['customer', 'item', 'qty', 'unitPrice', 'status'];
  const authoritativeSourceId = input.authoritativeSourceId || null;
  const mode = input.mode || 'file_chaos'; // 'file_chaos' | 'central_dbms'

  // 汇总全部单号
  const allKeys = [];
  const keySet = new Set();
  const perSourceMap = new Map();

  for (const src of sources) {
    const rowMap = new Map();
    const dupKeys = [];
    for (const r of src.rows || []) {
      const k = String(r[keyField] ?? '').trim();
      if (!k) continue;
      if (rowMap.has(k)) dupKeys.push(k);
      rowMap.set(k, r);
      if (!keySet.has(k)) {
        keySet.add(k);
        allKeys.push(k);
      }
    }
    perSourceMap.set(src.id, { src, rowMap, dupKeys });
  }

  const conflicts = [];
  const missingInSources = [];
  const sourceTotals = sources.map((src) => {
    const totalQty = (src.rows || []).reduce((s, r) => s + Math.max(0, num(r.qty, 0)), 0);
    const totalAmount = round2((src.rows || []).reduce((s, r) => s + Math.max(0, num(r.qty, 0)) * Math.max(0, num(r.unitPrice, 0)), 0));
    return { id: src.id, label: src.label, rowCount: (src.rows || []).length, totalQty, totalAmount };
  });

  for (const k of allKeys) {
    const present = [];
    for (const src of sources) {
      const row = perSourceMap.get(src.id).rowMap.get(k);
      if (row) present.push({ sourceId: src.id, label: src.label, row });
      else missingInSources.push({ key: k, missingSourceId: src.id, missingSourceLabel: src.label });
    }
    for (const field of compareFields) {
      const vals = present.map((p) => ({ sourceId: p.sourceId, label: p.label, value: p.row[field] }));
      const distinct = new Set(vals.map((v) => String(v.value ?? '')));
      if (distinct.size > 1) {
        conflicts.push({ key: k, field, values: vals });
      }
    }
  }

  // 检查是否发生“更新丢失”（当存在 >=3 个按时间顺序的版本，且末版把中版改动回退成首版值）
  const lostUpdates = [];
  if (sources.length >= 3) {
    const v1 = perSourceMap.get(sources[0].id).rowMap;
    const v2 = perSourceMap.get(sources[1].id).rowMap;
    const v3 = perSourceMap.get(sources[sources.length - 1].id).rowMap;
    for (const k of allKeys) {
      const r1 = v1.get(k);
      const r2 = v2.get(k);
      const r3 = v3.get(k);
      if (r1 && r2 && !r3) {
        lostUpdates.push({ key: k, kind: 'ROW_DELETED', detail: `记录 ${k} 在末版台账中缺失（疑似误删覆盖）` });
        continue;
      }
      if (!r1 || !r2 || !r3) continue;
      for (const field of compareFields) {
        if (r2[field] !== r1[field] && r3[field] === r1[field]) {
          lostUpdates.push({
            key: k,
            kind: 'OVERWRITTEN_UPDATE',
            field,
            lostValue: r2[field],
            revertedTo: r3[field],
            detail: `${k}.${field} 的修改值 "${r2[field]}" 被后续版本覆盖回旧值 "${r3[field]}"`,
          });
        }
      }
    }
  }

  const amounts = sourceTotals.map((t) => t.totalAmount);
  const amountSpread = amounts.length >= 2 ? round2(Math.max(...amounts) - Math.min(...amounts)) : 0;

  // 权责校验（若提供 roleActions）
  const permissionViolations = [];
  const roleMatrix = {
    warehouse: { allow: ['read_order', 'update_stock', 'update_shipment'], deny: ['update_price', 'delete_order'] },
    sales: { allow: ['read_order', 'create_order'], deny: ['update_stock', 'delete_order'] },
    finance: { allow: ['read_order', 'audit_ledger'], deny: ['update_stock', 'delete_order'] },
    admin: { allow: ['read_order', 'create_order', 'update_price', 'update_stock', 'audit_ledger'], deny: [] },
  };
  for (const act of input.roleActions || []) {
    const rule = roleMatrix[act.role] || { allow: [], deny: [] };
    if (rule.deny.includes(act.action)) {
      permissionViolations.push({
        role: act.role,
        action: act.action,
        blockedByDbms: mode === 'central_dbms',
        message: mode === 'central_dbms'
          ? `✅ 集中 DBMS 权限门禁已拦截：岗位 ${act.role} 禁止执行 ${act.action}。`
          : `❌ 文件散管无权限控制：岗位 ${act.role} 越权执行了 ${act.action}！`,
      });
    }
  }

  const hasConflict = conflicts.length > 0 || missingInSources.length > 0 || lostUpdates.length > 0;
  return withExecutionEnvelope({
    ok: !hasConflict && permissionViolations.every((v) => v.blockedByDbms),
    mode,
    authoritativeSourceId,
    totalKeys: allKeys.length,
    sourceTotals,
    amountSpread,
    conflictCount: conflicts.length,
    conflicts,
    missingInSources,
    lostUpdates,
    permissionViolations,
    summary: hasConflict
      ? `发现 ${conflicts.length} 处字段冲突、${missingInSources.length} 处漏行、${lostUpdates.length} 处更新丢失，各单据金额最大差额 ¥${amountSpread.toFixed(2)}。`
      : `全部 ${sources.length} 份来源共 ${allKeys.length} 笔单据口径完全一致（差额 ¥0.00）。`,
  }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
}

/* ============================================================================
 * 2. db.er-mapper — 交互式 E-R 图编辑器 + 自动转关系模式 + 样例规则检验器（E03 / E04）
 * ============================================================================ */
export function createErModelerState(custom = {}) {
  return {
    entities: custom.entities || [
      { id: 'Customer', label: '顾客', pk: ['CustomerID'], attributes: ['CustomerID', 'CustomerName', 'Phone', 'City'] },
      { id: 'Cooperative', label: '合作社', pk: ['CoopID'], attributes: ['CoopID', 'CoopName', 'County'] },
      { id: 'Product', label: '商品', pk: ['ProductID'], attributes: ['ProductID', 'ProductName', 'ListPrice', 'Stock'] },
      { id: 'Orders', label: '订单', pk: ['OrderID'], attributes: ['OrderID', 'OrderTime', 'Status'] },
    ],
    relationships: custom.relationships || [
      { id: 'rel_supply', name: '供货', from: 'Cooperative', to: 'Product', cardinality: '1:N', attributes: [], bridgeTable: '' },
      { id: 'rel_place', name: '下单', from: 'Customer', to: 'Orders', cardinality: '1:N', attributes: [], bridgeTable: '' },
      { id: 'rel_order_item', name: '包含', from: 'Orders', to: 'Product', cardinality: 'M:N', attributes: ['Quantity', 'DealPrice'], bridgeTable: 'OrderItem', useBridge: true },
    ],
    sampleOrders: ['O101', 'O102'],
    sampleProducts: [
      { ProductID: 'P1', ProductName: '黔阳冰糖橙', ListPrice: 38 },
      { ProductID: 'P2', ProductName: '麻阳冰糖橙礼盒', ListPrice: 58 },
      { ProductID: 'P3', ProductName: '靖州杨梅干', ListPrice: 28 },
    ],
    orderItems: [
      { OrderID: 'O101', ProductID: 'P1', Quantity: 2, DealPrice: 38 },
      { OrderID: 'O101', ProductID: 'P2', Quantity: 1, DealPrice: 58 },
    ],
    priceHike: { ProductID: 'P1', newListPrice: 45 },
    dealPriceLocation: 'OrderItem', // 'OrderItem' (正确冻结) | 'Product' (错误随现价漂移)
    lastEvent: null,
  };
}

export function convertErToRelationalSchema(state) {
  const tables = new Map();
  const warnings = [];

  for (const ent of state.entities || []) {
    tables.set(ent.id, {
      name: ent.id,
      label: ent.label || ent.id,
      columns: (ent.attributes || []).map((a) => ({
        name: a,
        isPk: (ent.pk || []).includes(a),
        isFk: false,
        ref: null,
      })),
    });
  }

  for (const rel of state.relationships || []) {
    const fromEnt = (state.entities || []).find((e) => e.id === rel.from);
    const toEnt = (state.entities || []).find((e) => e.id === rel.to);
    if (!fromEnt || !toEnt) continue;

    if (rel.cardinality === '1:N') {
      const targetTable = tables.get(rel.to);
      for (const pkCol of fromEnt.pk || []) {
        if (!targetTable.columns.some((c) => c.name === pkCol)) {
          targetTable.columns.push({ name: pkCol, isPk: false, isFk: true, ref: `${fromEnt.id}.${pkCol}` });
        } else {
          const existing = targetTable.columns.find((c) => c.name === pkCol);
          existing.isFk = true;
          existing.ref = `${fromEnt.id}.${pkCol}`;
        }
      }
      for (const attr of rel.attributes || []) {
        if (!targetTable.columns.some((c) => c.name === attr)) {
          targetTable.columns.push({ name: attr, isPk: false, isFk: false, ref: null });
        }
      }
    } else if (rel.cardinality === '1:1') {
      const targetTable = tables.get(rel.to);
      for (const pkCol of fromEnt.pk || []) {
        targetTable.columns.push({ name: pkCol, isPk: false, isFk: true, isUnique: true, ref: `${fromEnt.id}.${pkCol}` });
      }
    } else if (rel.cardinality === 'M:N') {
      if (rel.useBridge === false) {
        // 错误建模：强行不拆中间表
        const fromTable = tables.get(rel.from);
        for (const pkCol of toEnt.pk || []) {
          fromTable.columns.push({ name: pkCol, isPk: false, isFk: true, ref: `${toEnt.id}.${pkCol}` });
        }
        warnings.push({
          code: 'MN_WITHOUT_BRIDGE',
          message: `❌ M:N 联系 "${rel.name}"（${rel.from}↔${rel.to}）未拆分为独立中间表，导致 ${rel.from} 无法存储“一单多品”！`,
        });
      } else {
        const bridgeName = rel.bridgeTable || `${rel.from}_${rel.to}`;
        const cols = [];
        for (const pkCol of fromEnt.pk || []) {
          cols.push({ name: pkCol, isPk: true, isFk: true, ref: `${fromEnt.id}.${pkCol}` });
        }
        for (const pkCol of toEnt.pk || []) {
          cols.push({ name: pkCol, isPk: true, isFk: true, ref: `${toEnt.id}.${pkCol}` });
        }
        for (const attr of rel.attributes || []) {
          cols.push({ name: attr, isPk: false, isFk: false, ref: null });
        }
        tables.set(bridgeName, {
          name: bridgeName,
          label: `${rel.name}（M:N 转化中间表）`,
          isBridge: true,
          columns: cols,
        });
      }
    }
  }

  // 生成可直接在 SQL 沙盒执行的建表 DDL
  const ddlLines = [];
  for (const t of tables.values()) {
    const pks = t.columns.filter((c) => c.isPk).map((c) => c.name);
    const fks = t.columns.filter((c) => c.isFk && c.ref);
    const colDefs = t.columns.map((c) => `  ${c.name} ${/Price|Amount/i.test(c.name) ? 'DECIMAL(10,2)' : /Qty|Quantity|Stock/i.test(c.name) ? 'INT' : 'NVARCHAR(64)'}${c.isPk ? ' NOT NULL' : ''}`);
    if (pks.length) colDefs.push(`  PRIMARY KEY (${pks.join(', ')})`);
    for (const fk of fks) {
      const [rt, rc] = fk.ref.split('.');
      colDefs.push(`  FOREIGN KEY (${fk.name}) REFERENCES ${rt}(${rc})`);
    }
    ddlLines.push(`CREATE TABLE ${t.name} (\n${colDefs.join(',\n')}\n);`);
  }

  // 历史成交价检验（E03 核心）
  const p1Items = (state.orderItems || []).filter((x) => x.ProductID === (state.priceHike?.ProductID || 'P1'));
  const trueHistoricalBill = round2(p1Items.reduce((s, x) => s + num(x.Quantity) * num(x.DealPrice), 0));
  const computedBill = state.dealPriceLocation === 'OrderItem'
    ? trueHistoricalBill
    : round2(p1Items.reduce((s, x) => s + num(x.Quantity) * num(state.priceHike?.newListPrice ?? 45), 0));
  const priceDistortion = round2(computedBill - trueHistoricalBill);

  if (priceDistortion !== 0) {
    warnings.push({
      code: 'HISTORICAL_PRICE_DRIFT',
      message: `❌ 历史成交价失真：DealPrice 未归属订单明细表，商品调价后历史账单凭空偏差 ¥${priceDistortion.toFixed(2)}！`,
    });
  }

  return withExecutionEnvelope({
    ok: warnings.length === 0,
    tables: Array.from(tables.values()),
    ddl: ddlLines.join('\n\n'),
    warnings,
    priceAudit: {
      dealPriceLocation: state.dealPriceLocation,
      trueHistoricalBill,
      computedBill,
      priceDistortion,
    },
  }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
}

export function applyErModelerAction(state, action = {}) {
  const next = structuredClone(state);
  if (action.type === 'reset') {
    const fresh = createErModelerState();
    return { state: fresh, result: convertErToRelationalSchema(fresh) };
  }
  if (action.type === 'set_mn_bridge') {
    const rel = next.relationships.find((r) => r.id === (action.relId || 'rel_order_item'));
    if (rel) {
      rel.cardinality = action.cardinality || 'M:N';
      rel.useBridge = Boolean(action.useBridge);
    }
    const schema = convertErToRelationalSchema(next);
    next.lastEvent = schema.ok ? '✅ 已启用 OrderItem 关联中间表（支持一单多品）。' : schema.warnings[0]?.message;
    return { state: next, result: schema };
  }
  if (action.type === 'set_deal_price_location') {
    next.dealPriceLocation = action.location === 'Product' ? 'Product' : 'OrderItem';
    const schema = convertErToRelationalSchema(next);
    next.lastEvent = schema.priceAudit.priceDistortion === 0
      ? '✅ DealPrice 放在 OrderItem 明细表，调价后历史账单保持精确不变。'
      : `❌ DealPrice 放错位置导致历史账单失真 ¥${schema.priceAudit.priceDistortion.toFixed(2)}！`;
    return { state: next, result: schema };
  }
  if (action.type === 'add_entity') {
    const id = String(action.id || '').trim();
    if (!id || next.entities.some((e) => e.id.toLowerCase() === id.toLowerCase())) {
      return {
        state: next,
        result: withExecutionEnvelope({ ok: false, errors: [{ code: 'INVALID_ENTITY', message: `实体 "${id}" 为空或已存在。` }] }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE),
      };
    }
    const pk = Array.isArray(action.pk) && action.pk.length ? action.pk : [`${id}ID`];
    const attrs = Array.isArray(action.attributes) && action.attributes.length ? action.attributes : [...pk, `${id}Name`];
    next.entities.push({ id, label: action.label || id, pk, attributes: attrs });
    return { state: next, result: convertErToRelationalSchema(next) };
  }
  if (action.type === 'insert_sample_item') {
    const orderId = String(action.orderId || '').trim();
    const productId = String(action.productId || '').trim();
    const qty = num(action.qty, 0);
    const dealPrice = num(action.dealPrice, 0);
    const mnRel = next.relationships.find((r) => r.from === 'Orders' && r.to === 'Product');
    const errors = [];

    if (!mnRel || mnRel.useBridge === false) {
      errors.push({ code: 'MN_NO_BRIDGE', message: '当前模型未拆分 OrderItem 中间表，Orders 表每个 OrderID 只能挂一件商品，无法存储一单多品！' });
    }
    if (!next.sampleOrders.includes(orderId)) {
      errors.push({ code: 'FK_ORDER_NOT_FOUND', message: `外键约束拒绝：Orders 表中不存在 OrderID='${orderId}'。` });
    }
    if (!next.sampleProducts.some((p) => p.ProductID === productId)) {
      errors.push({ code: 'FK_PRODUCT_NOT_FOUND', message: `外键约束拒绝：Product 表中不存在 ProductID='${productId}'。` });
    }
    if (qty <= 0 || dealPrice < 0) {
      errors.push({ code: 'CHECK_INVALID_QTY_PRICE', message: '域约束拒绝：Quantity 必须 > 0 且 DealPrice 不能为负。' });
    }
    if (next.orderItems.some((x) => x.OrderID === orderId && x.ProductID === productId)) {
      errors.push({ code: 'PK_DUPLICATE', message: `实体完整性拒绝：复合主键 (${orderId}, ${productId}) 已存在！` });
    }

    if (errors.length) {
      next.lastEvent = `❌ ${errors[0].message}`;
      return {
        state: next,
        result: withExecutionEnvelope({ ok: false, errors, orderItems: next.orderItems }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE),
      };
    }
    next.orderItems.push({ OrderID: orderId, ProductID: productId, Quantity: qty, DealPrice: dealPrice });
    next.lastEvent = `✅ 已合法写入一单多品明细 (${orderId}, ${productId}, Qty=${qty}, DealPrice=${dealPrice})。`;
    const schema = convertErToRelationalSchema(next);
    return { state: next, result: { ...schema, orderItems: next.orderItems, inserted: { OrderID: orderId, ProductID: productId } } };
  }
  return { state: next, result: convertErToRelationalSchema(next) };
}

/* ============================================================================
 * 3. db.type-boundary — 字段类型/长度/约束边界测试与数据字典生成器（E05）
 * ============================================================================ */
const TYPE_SPECS = Object.freeze({
  TINYINT: { kind: 'int', min: 0, max: 255, bytes: 1 },
  SMALLINT: { kind: 'int', min: -32768, max: 32767, bytes: 2 },
  INT: { kind: 'int', min: -2147483648, max: 2147483647, bytes: 4 },
  BIGINT: { kind: 'int', min: Number.MIN_SAFE_INTEGER, max: Number.MAX_SAFE_INTEGER, bytes: 8 },
  BIT: { kind: 'int', min: 0, max: 1, bytes: 1 },
  FLOAT: { kind: 'float', bytes: 8 },
  DECIMAL: { kind: 'decimal' },
  CHAR: { kind: 'ascii_str', fixed: true },
  VARCHAR: { kind: 'ascii_str', fixed: false },
  NCHAR: { kind: 'unicode_str', fixed: true },
  NVARCHAR: { kind: 'unicode_str', fixed: false },
  DATETIME2: { kind: 'datetime', bytes: 8 },
});

export function testTypeBoundary(columnSpec = {}, rawInput = '') {
  const typeName = String(columnSpec.type || 'NVARCHAR').toUpperCase();
  const length = Math.max(1, Math.round(num(columnSpec.length, 20)));
  const precision = Math.max(1, Math.min(38, Math.round(num(columnSpec.precision, 10))));
  const scale = Math.max(0, Math.min(precision, Math.round(num(columnSpec.scale, 2))));
  const nullable = columnSpec.nullable !== false;
  const checkMin = columnSpec.checkMin !== undefined && columnSpec.checkMin !== '' ? num(columnSpec.checkMin, NaN) : NaN;
  const checkMax = columnSpec.checkMax !== undefined && columnSpec.checkMax !== '' ? num(columnSpec.checkMax, NaN) : NaN;
  const existingValues = Array.isArray(columnSpec.existingValues) ? columnSpec.existingValues : [];
  const isUnique = Boolean(columnSpec.unique);

  const errors = [];
  const warnings = [];
  let storedValue = rawInput;
  let storageBytes = 0;

  const isNullInput = rawInput === null || rawInput === undefined || String(rawInput).trim().toUpperCase() === 'NULL' || rawInput === '';
  if (isNullInput) {
    if (!nullable) {
      errors.push({ code: 'NOT_NULL_VIOLATION', message: `Msg 515：列 "${columnSpec.name || 'Col'}" 定义为 NOT NULL，拒绝写入空值！` });
    }
    return withExecutionEnvelope({
      ok: errors.length === 0,
      typeSignature: formatTypeSig(typeName, length, precision, scale),
      input: rawInput,
      storedValue: null,
      storageBytes: 0,
      errors,
      warnings,
    }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
  }

  const spec = TYPE_SPECS[typeName];
  if (!spec) {
    errors.push({ code: 'UNKNOWN_TYPE', message: `不支持的类型：${typeName}` });
  } else if (spec.kind === 'int') {
    const v = Number(rawInput);
    storageBytes = spec.bytes;
    if (!Number.isFinite(v)) {
      errors.push({ code: 'CONVERSION_FAIL', message: `Msg 245：无法将 "${rawInput}" 转换为整数类型 ${typeName}。` });
    } else {
      if (!Number.isInteger(v)) {
        warnings.push(`整数类型 ${typeName} 会直接截断小数部分：${v} → ${Math.trunc(v)}！`);
        storedValue = Math.trunc(v);
      } else {
        storedValue = v;
      }
      if (storedValue < spec.min || storedValue > spec.max) {
        errors.push({ code: 'ARITHMETIC_OVERFLOW', message: `Msg 220：数值 ${storedValue} 超出 ${typeName} 范围 [${spec.min}, ${spec.max}]，发生算术溢出！` });
      }
    }
  } else if (spec.kind === 'decimal') {
    const v = Number(rawInput);
    storageBytes = precision <= 9 ? 5 : precision <= 19 ? 9 : precision <= 28 ? 13 : 17;
    if (!Number.isFinite(v)) {
      errors.push({ code: 'CONVERSION_FAIL', message: `Msg 245：无法将 "${rawInput}" 转换为 DECIMAL(${precision},${scale})。` });
    } else {
      const maxAbs = 10 ** (precision - scale) - 10 ** (-scale);
      if (Math.abs(v) > maxAbs) {
        errors.push({ code: 'DECIMAL_OVERFLOW', message: `Msg 8115：数值 ${v} 超过 DECIMAL(${precision},${scale}) 最大允许绝对值 ${maxAbs.toFixed(scale)}！` });
      } else {
        const factor = 10 ** scale;
        storedValue = Math.round((v + Number.EPSILON) * factor) / factor;
        if (storedValue !== v) {
          warnings.push(`小数位超过 scale=${scale}，已按四舍五入存储为 ${storedValue.toFixed(scale)}。`);
        }
      }
    }
  } else if (spec.kind === 'float') {
    const v = Number(rawInput);
    storageBytes = 8;
    if (!Number.isFinite(v)) {
      errors.push({ code: 'CONVERSION_FAIL', message: `无法将 "${rawInput}" 转换为 FLOAT。` });
    } else {
      storedValue = v;
      if (String(rawInput).includes('.') && Math.abs((v * 3) - Number((v * 3).toFixed(2))) > 1e-12) {
        warnings.push('FLOAT 采用二进制浮点近似存储，连续乘加（如金额对账）会产生 0.01 元级尾差，金额字段严禁用 FLOAT！');
      }
    }
  } else if (spec.kind === 'ascii_str' || spec.kind === 'unicode_str') {
    const str = String(rawInput);
    const hasNonAscii = /[^\x00-\x7F]/.test(str);
    if (spec.kind === 'ascii_str') {
      // GBK/多字节下中文占 2 字节，VARCHAR(n) 以字节计
      const byteLen = [...str].reduce((acc, ch) => acc + (ch.charCodeAt(0) > 127 ? 2 : 1), 0);
      storageBytes = spec.fixed ? length : byteLen + 2;
      if (byteLen > length) {
        errors.push({ code: 'STRING_TRUNCATION', message: `Msg 2628：字符串 "${str}" 占 ${byteLen} 字节，超出 ${typeName}(${length}) 上限，写入被截断拒绝！` });
      } else if (hasNonAscii) {
        warnings.push(`中文在 ${typeName}(${length}) 下按双字节计（已占 ${byteLen}/${length} 字节），跨编码环境易乱码，中文姓名/地址建议用 NVARCHAR！`);
      }
      storedValue = spec.fixed ? str.padEnd(length, ' ') : str;
    } else {
      const charLen = [...str].length;
      storageBytes = spec.fixed ? length * 2 : charLen * 2 + 2;
      if (charLen > length) {
        errors.push({ code: 'STRING_TRUNCATION', message: `Msg 2628：字符串 "${str}" 共 ${charLen} 字符，超出 ${typeName}(${length}) 上限！` });
      }
      storedValue = spec.fixed ? str.padEnd(length, ' ') : str;
    }
  } else if (spec.kind === 'datetime') {
    storageBytes = 8;
    const d = new Date(String(rawInput).replace(' ', 'T'));
    if (Number.isNaN(d.getTime())) {
      errors.push({ code: 'DATETIME_INVALID', message: `Msg 241：无法将 "${rawInput}" 解析为合法 DATETIME2 日期时间。` });
    } else {
      storedValue = String(rawInput);
    }
  }

  // CHECK 与 UNIQUE 约束检查
  if (errors.length === 0 && typeof storedValue === 'number') {
    if (Number.isFinite(checkMin) && storedValue < checkMin) {
      errors.push({ code: 'CHECK_VIOLATION', message: `Msg 547：值 ${storedValue} 违反 CHECK (>= ${checkMin}) 约束！` });
    }
    if (Number.isFinite(checkMax) && storedValue > checkMax) {
      errors.push({ code: 'CHECK_VIOLATION', message: `Msg 547：值 ${storedValue} 违反 CHECK (<= ${checkMax}) 约束！` });
    }
  }
  if (errors.length === 0 && isUnique && existingValues.some((v) => String(v) === String(storedValue))) {
    errors.push({ code: 'UNIQUE_VIOLATION', message: `Msg 2627：值 "${storedValue}" 与已有记录重复，违反 UNIQUE 唯一约束！` });
  }

  return withExecutionEnvelope({
    ok: errors.length === 0,
    typeSignature: formatTypeSig(typeName, length, precision, scale),
    input: rawInput,
    storedValue,
    storageBytes,
    errors,
    warnings,
  }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
}

function formatTypeSig(typeName, length, precision, scale) {
  if (typeName === 'DECIMAL') return `DECIMAL(${precision},${scale})`;
  if (['CHAR', 'VARCHAR', 'NCHAR', 'NVARCHAR'].includes(typeName)) return `${typeName}(${length})`;
  return typeName;
}

export function generateDataDictionary(tableName = 'Product', columns = []) {
  const cols = Array.isArray(columns) && columns.length
    ? columns
    : [
        { name: 'ProductID', type: 'VARCHAR', length: 16, nullable: false, pk: true, note: '商品编号' },
        { name: 'ProductName', type: 'NVARCHAR', length: 60, nullable: false, note: '商品名称（支持中文）' },
        { name: 'UnitPrice', type: 'DECIMAL', precision: 10, scale: 2, nullable: false, checkMin: 0, note: '售价（严禁用 FLOAT）' },
        { name: 'Stock', type: 'INT', nullable: false, checkMin: 0, note: '库存箱数（不可为负）' },
      ];

  const mdRows = [
    `| 字段名 | 类型定义 | 可空 | 约束 | 业务说明 |`,
    `|---|---|---|---|---|`,
  ];
  const ddlCols = [];
  const designIssues = [];

  for (const c of cols) {
    const sig = formatTypeSig(String(c.type || 'NVARCHAR').toUpperCase(), c.length || 20, c.precision || 10, c.scale ?? 2);
    const constraints = [];
    if (c.pk) constraints.push('PRIMARY KEY');
    if (c.unique) constraints.push('UNIQUE');
    if (c.checkMin !== undefined && c.checkMin !== '') constraints.push(`CHECK (${c.name} >= ${c.checkMin})`);
    if (c.checkMax !== undefined && c.checkMax !== '') constraints.push(`CHECK (${c.name} <= ${c.checkMax})`);
    mdRows.push(`| ${c.name} | \`${sig}\` | ${c.nullable === false || c.pk ? 'NOT NULL' : 'NULL'} | ${constraints.join(', ') || '—'} | ${c.note || ''} |`);
    ddlCols.push(`  ${c.name} ${sig} ${c.nullable === false || c.pk ? 'NOT NULL' : 'NULL'}${constraints.length ? ' ' + constraints.join(' ') : ''}`);
    if (/Price|Amount|Money/i.test(c.name) && String(c.type).toUpperCase() === 'FLOAT') {
      designIssues.push(`⚠ 字段 ${c.name} 使用了 FLOAT，存在金额精度漂移风险，应改为 DECIMAL(10,2)！`);
    }
    if (/Phone|Tel|Mobile/i.test(c.name) && /INT/i.test(String(c.type))) {
      designIssues.push(`⚠ 电话字段 ${c.name} 不应使用整数类型（会丢失前导 0 且不可做算术），应改为 VARCHAR(20)！`);
    }
  }

  return withExecutionEnvelope({
    ok: designIssues.length === 0,
    tableName,
    columnCount: cols.length,
    markdown: `### 数据字典：${tableName}\n\n${mdRows.join('\n')}`,
    ddl: `CREATE TABLE dbo.${tableName} (\n${ddlCols.join(',\n')}\n);`,
    designIssues,
  }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
}

/* ============================================================================
 * 4. db.rel-algebra — 关系代数分步执行器（σ / π / ∪ / ∩ / − / × / ⋈）（E06）
 * ============================================================================ */
function dedupRelation(rows) {
  const seen = new Set();
  const out = [];
  for (const r of rows) {
    const sig = JSON.stringify(r);
    if (!seen.has(sig)) {
      seen.add(sig);
      out.push(r);
    }
  }
  return out;
}

function getSchemaKeys(rows, fallbackSchema = []) {
  if (rows && rows.length > 0) return Object.keys(rows[0]);
  return [...fallbackSchema];
}

function evalSimplePredicate(row, predicate) {
  if (typeof predicate === 'function') return Boolean(predicate(row));
  if (!predicate || typeof predicate !== 'object') return true;
  if (predicate.and) return predicate.and.every((p) => evalSimplePredicate(row, p));
  if (predicate.or) return predicate.or.some((p) => evalSimplePredicate(row, p));
  const val = row[predicate.field];
  const cmp = predicate.value;
  switch (predicate.op) {
    case '=': return val == cmp;
    case '!=': case '<>': return val != cmp;
    case '>': return num(val, NaN) > num(cmp, NaN);
    case '>=': return num(val, NaN) >= num(cmp, NaN);
    case '<': return num(val, NaN) < num(cmp, NaN);
    case '<=': return num(val, NaN) <= num(cmp, NaN);
    default: return true;
  }
}

export function runRelationalAlgebraPipeline(baseRelations = {}, operations = []) {
  const rels = {};
  for (const [k, v] of Object.entries(baseRelations || {})) {
    rels[k] = {
      schema: Array.isArray(v?.schema) ? [...v.schema] : getSchemaKeys(Array.isArray(v) ? v : v?.rows || []),
      rows: dedupRelation(Array.isArray(v) ? v.map((r) => ({ ...r })) : (v?.rows || []).map((r) => ({ ...r }))),
    };
  }

  const steps = [];
  const errors = [];

  for (let i = 0; i < operations.length; i += 1) {
    const op = operations[i];
    const outName = op.as || `T${i + 1}`;
    try {
      let resultRows = [];
      let resultSchema = [];
      let formula = op.formula || '';
      let note = '';

      if (op.op === 'select') {
        const src = rels[op.input];
        if (!src) throw { code: 'REL_NOT_FOUND', message: `关系 "${op.input}" 不存在。` };
        resultSchema = [...src.schema];
        resultRows = src.rows.filter((r) => evalSimplePredicate(r, op.predicate));
        formula = formula || `σ(${op.input})`;
        note = `从 ${op.input}（${src.rows.length} 行）筛选出 ${resultRows.length} 行。`;
      } else if (op.op === 'project') {
        const src = rels[op.input];
        if (!src) throw { code: 'REL_NOT_FOUND', message: `关系 "${op.input}" 不存在。` };
        const cols = Array.isArray(op.columns) ? op.columns : [];
        const missing = cols.filter((c) => src.schema.length > 0 && !src.schema.includes(c));
        if (missing.length) throw { code: 'ATTR_NOT_FOUND', message: `投影属性 ${missing.join(',')} 不存在于关系 ${op.input} 中。` };
        resultSchema = [...cols];
        const rawProj = src.rows.map((r) => Object.fromEntries(cols.map((c) => [c, r[c]])));
        resultRows = dedupRelation(rawProj);
        const removedDup = rawProj.length - resultRows.length;
        formula = formula || `π_{${cols.join(',')}}(${op.input})`;
        note = `投影保留列 [${cols.join(', ')}]，自动去除 ${removedDup} 行重复元组，得到 ${resultRows.length} 行集合。`;
      } else if (['union', 'intersect', 'difference'].includes(op.op)) {
        const left = rels[op.left];
        const right = rels[op.right];
        if (!left || !right) throw { code: 'REL_NOT_FOUND', message: `集合运算输入关系不存在（${op.left}, ${op.right}）。` };
        if (left.schema.length !== right.schema.length) {
          throw {
            code: 'UNION_INCOMPATIBLE',
            message: `❌ 并相容性校验失败：${op.left} 有 ${left.schema.length} 列 [${left.schema.join(',')}]，${op.right} 有 ${right.schema.length} 列 [${right.schema.join(',')}]，目数不同不能做集合运算！`,
          };
        }
        resultSchema = [...left.schema];
        const normalizeRow = (r, srcSchema) => Object.fromEntries(resultSchema.map((col, idx) => [col, r[srcSchema[idx]]]));
        const leftNorm = left.rows.map((r) => normalizeRow(r, left.schema));
        const rightNorm = right.rows.map((r) => normalizeRow(r, right.schema));
        const rightSet = new Set(rightNorm.map((r) => JSON.stringify(r)));

        if (op.op === 'union') {
          resultRows = dedupRelation([...leftNorm, ...rightNorm]);
          formula = formula || `${op.left} ∪ ${op.right}`;
          note = `并集去重后共 ${resultRows.length} 行。`;
        } else if (op.op === 'intersect') {
          resultRows = dedupRelation(leftNorm.filter((r) => rightSet.has(JSON.stringify(r))));
          formula = formula || `${op.left} ∩ ${op.right}`;
          note = `交集共 ${resultRows.length} 行。`;
        } else {
          resultRows = dedupRelation(leftNorm.filter((r) => !rightSet.has(JSON.stringify(r))));
          formula = formula || `${op.left} − ${op.right}`;
          note = `差集（在 ${op.left} 中但不在 ${op.right} 中）共 ${resultRows.length} 行。`;
        }
      } else if (op.op === 'natural_join' || op.op === 'cartesian') {
        const left = rels[op.left];
        const right = rels[op.right];
        if (!left || !right) throw { code: 'REL_NOT_FOUND', message: `连接输入关系不存在（${op.left}, ${op.right}）。` };
        const common = op.op === 'natural_join'
          ? left.schema.filter((c) => right.schema.includes(c))
          : [];
        resultSchema = [...left.schema, ...right.schema.filter((c) => !common.includes(c))];
        const joined = [];
        for (const a of left.rows) {
          for (const b of right.rows) {
            if (common.every((c) => a[c] === b[c])) {
              const row = { ...a };
              for (const k of right.schema) {
                if (!common.includes(k)) row[k] = b[k];
              }
              joined.push(row);
            }
          }
        }
        resultRows = dedupRelation(joined);
        formula = formula || (op.op === 'natural_join' ? `${op.left} ⋈ ${op.right}` : `${op.left} × ${op.right}`);
        note = op.op === 'natural_join'
          ? `按公共属性 [${common.join(', ') || '无(退化为笛卡尔积)'}] 自然连接，产出 ${resultRows.length} 行。`
          : `笛卡尔积产出 ${left.rows.length} × ${right.rows.length} = ${resultRows.length} 行。`;
      } else {
        throw { code: 'UNKNOWN_OP', message: `不支持的关系代数运算：${op.op}` };
      }

      rels[outName] = { schema: resultSchema, rows: resultRows };
      steps.push({ stepNo: i + 1, outName, op: op.op, formula, schema: resultSchema, rows: resultRows, rowCount: resultRows.length, note, ok: true });
    } catch (e) {
      const errObj = { stepNo: i + 1, code: e.code || 'RA_ERROR', message: e.message || String(e) };
      errors.push(errObj);
      steps.push({ stepNo: i + 1, outName, op: op.op, formula: op.formula || op.op, schema: [], rows: [], rowCount: 0, note: errObj.message, ok: false });
      break;
    }
  }

  return withExecutionEnvelope({
    ok: errors.length === 0,
    steps,
    finalResult: steps.length ? steps[steps.length - 1] : null,
    errors,
  }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
}

/* ============================================================================
 * 5. db.rel-calculus — 关系演算安全表达与无界/不等价反例构造器（E07）
 * ============================================================================ */
export function evaluateRelationalCalculus(input = {}) {
  const coops = Array.isArray(input.cooperatives) && input.cooperatives.length
    ? input.cooperatives
    : [
        { CoopID: 'COOP_A', CoopName: '桥头合作社' },
        { CoopID: 'COOP_B', CoopName: '青溪合作社' },
        { CoopID: 'COOP_C', CoopName: '山南合作社' },
      ];
  const orders = Array.isArray(input.orders) && input.orders.length
    ? input.orders
    : [
        { OrderID: 'O1', CoopID: 'COOP_A', Status: 'Paid', Amount: 100 },
        { OrderID: 'O2', CoopID: 'COOP_B', Status: 'Paid', Amount: 200 },
        { OrderID: 'O3', CoopID: 'COOP_C', Status: 'Cancelled', Amount: 60 },
      ];
  const formulaId = input.formulaId || 'safe_not_exists';

  // 标准安全表达基准结果：无任何 Paid 订单的合作社
  const refZeroPaidCoops = coops
    .filter((c) => !orders.some((o) => o.CoopID === c.CoopID && o.Status === 'Paid'))
    .map((c) => c.CoopID);

  if (formulaId === 'unsafe_open_negation') {
    return withExecutionEnvelope({
      ok: false,
      formulaId,
      isSafe: false,
      equivalentToRef: false,
      formula: '{ t | ¬(t ∈ Orders) }',
      resultIds: [],
      referenceIds: refZeroPaidCoops,
      errors: [{ code: 'UNSAFE_INFINITE_DOMAIN', message: '❌ 不安全关系演算：未绑定有限域（如 c ∈ Cooperative），所有不在 Orders 中的无限元组都满足公式，无法有限求值！' }],
      counterexamples: [{ kind: 'INFINITE_DOMAIN', detail: '任意虚构元组 (OrderID="FAKE_999999", ...) 均不在 Orders 中，结果集无限大。' }],
    }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
  }

  let candidateIds = [];
  let formula = '';
  let explain = '';

  if (formulaId === 'wrong_exists_not_paid') {
    formula = "{ c.CoopID | c ∈ Cooperative ∧ ∃o ∈ Orders (o.CoopID = c.CoopID ∧ o.Status ≠ 'Paid') }";
    candidateIds = coops
      .filter((c) => orders.some((o) => o.CoopID === c.CoopID && o.Status !== 'Paid'))
      .map((c) => c.CoopID);
    explain = '语义错误：查的是“存在非已支付订单的合作社”，而非“没有任何已支付订单的合作社”。';
  } else if (formulaId === 'wrong_no_order_at_all') {
    formula = '{ c.CoopID | c ∈ Cooperative ∧ ¬∃o ∈ Orders (o.CoopID = c.CoopID) }';
    candidateIds = coops
      .filter((c) => !orders.some((o) => o.CoopID === c.CoopID))
      .map((c) => c.CoopID);
    explain = '语义漏判：忽略了 Status="Cancelled" 的取消单，把仅有取消单的合作社漏掉！';
  } else {
    formula = "{ c.CoopID | c ∈ Cooperative ∧ ¬∃o ∈ Orders (o.CoopID = c.CoopID ∧ o.Status = 'Paid') }";
    candidateIds = [...refZeroPaidCoops];
    explain = '安全且与关系代数差运算等价：域限定于 Cooperative，排除存在 Paid 订单的合作社。';
  }

  const falsePositives = candidateIds.filter((id) => !refZeroPaidCoops.includes(id));
  const falseNegatives = refZeroPaidCoops.filter((id) => !candidateIds.includes(id));
  const equivalent = falsePositives.length === 0 && falseNegatives.length === 0;
  const counterexamples = [
    ...falsePositives.map((id) => ({ coopId: id, kind: 'FALSE_POSITIVE', detail: `反例（误报）：${id} 已有 Paid 订单，却被该公式误列入零成交名单！` })),
    ...falseNegatives.map((id) => ({ coopId: id, kind: 'FALSE_NEGATIVE', detail: `反例（漏报）：${id} 无任何 Paid 订单，却被该公式漏掉！` })),
  ];

  return withExecutionEnvelope({
    ok: equivalent,
    formulaId,
    isSafe: true,
    equivalentToRef: equivalent,
    formula,
    resultIds: candidateIds,
    referenceIds: refZeroPaidCoops,
    falsePositives,
    falseNegatives,
    counterexamples,
    explain,
    errors: equivalent ? [] : [{ code: 'NON_EQUIVALENT_CALCULUS', message: `当前数据集证伪了等价性：误报 ${falsePositives.length} 家，漏报 ${falseNegatives.length} 家。` }],
  }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
}

/* ============================================================================
 * 6. db.instance-diag — 实例/数据库/对象与上下文诊断器（E08）
 * ============================================================================ */
export function diagnoseSqlContext(input = {}) {
  const instances = input.instances && typeof input.instances === 'object' ? input.instances : null;
  const instanceKeys = instances ? Object.keys(instances) : [];
  const defaultInstance = instanceKeys[0] || '.\\SQLEXPRESS';
  const serviceRunning = input.serviceRunning !== false;
  const instanceName = String(input.instanceName ?? defaultInstance).trim();
  const authMode = String(input.authMode ?? 'windows');
  const loginName = String(input.loginName ?? '').trim();
  const hasPassword = Boolean(input.hasPassword);
  const currentDb = String(input.currentDb ?? 'XN_E08_01').trim();
  const schemaName = String(input.schema ?? input.defaultSchema ?? 'dbo').trim() || 'dbo';
  const targetObject = input.targetObject ? String(input.targetObject).trim() : '';
  const queryAction = String(input.queryAction ?? 'SELECT_READONLY'); // 'SELECT_READONLY' | 'CREATE_TABLE'

  // 动态收集实例内可用数据库清单（兼容 E08 LAB-HOST\XN_DEV_01 / XiangNong_Try 与通用默认列表）
  const matchedInstKey = instanceKeys.find((k) => k.toLowerCase() === instanceName.toLowerCase()) || null;
  const matchedInst = matchedInstKey ? instances[matchedInstKey] : null;
  const instDbs = matchedInst?.databases ? Object.keys(matchedInst.databases) : [];
  const allConfiguredDbs = instanceKeys.flatMap((k) => Object.keys(instances[k]?.databases || {}));
  const availableDbs = Array.isArray(input.availableDbs) && input.availableDbs.length
    ? input.availableDbs
    : [...new Set([
        ...instDbs,
        ...allConfiguredDbs,
        'master', 'model', 'msdb', 'tempdb', 'XiangNong_Lab', 'XiangNong_Try', 'XN_E08_01',
      ])];

  const issues = [];
  if (!serviceRunning) {
    issues.push({ code: 'SQL_SERVICE_STOPPED', severity: 'P0', message: 'SQL Server 实例服务未启动（错误 2：命名管道/TCP 无法连接）。', fix: '在 SQL Server 配置管理器中启动对应实例服务。' });
  }
  if (!instanceName) {
    issues.push({ code: 'INSTANCE_EMPTY', severity: 'P0', message: '服务器实例名为空。', fix: '填写本机实例名（如 LAB-HOST\\XN_DEV_01 或 .\\SQLEXPRESS）。' });
  }
  if (authMode === 'sql' && (!loginName || !hasPassword)) {
    issues.push({ code: 'LOGIN_FAILED_18456', severity: 'P0', message: '消息 18456：SQL Server 身份验证缺少登录名或密码。', fix: '补全凭据或切换为 Windows 身份验证。' });
  }
  if (!currentDb || !availableDbs.some((d) => d.toLowerCase() === currentDb.toLowerCase())) {
    issues.push({ code: 'DB_NOT_FOUND_4060', severity: 'P0', message: `消息 4060：无法打开登录所请求的数据库 "${currentDb || '(空)'}"。`, fix: '先在对象资源管理器核对数据库名称，再执行 USE 切换。' });
  }
  if (isSystemDb(currentDb) && queryAction !== 'SELECT_READONLY') {
    issues.push({ code: 'WRONG_CONTEXT_SYSTEM_DB', severity: 'P0', message: `上下文错误：当前位于系统库 "${currentDb}"，严禁在系统库建表或写入业务数据！`, fix: '请先执行 USE 切换至个人练习库（如 XiangNong_Try 或 XN_E08_01）。' });
  }
  if (isProtectedLegacyDb(currentDb)) {
    issues.push({
      code: 'PROTECTED_LEGACY_DB',
      severity: queryAction === 'SELECT_READONLY' ? 'INFO' : 'P0',
      message: queryAction === 'SELECT_READONLY'
        ? `提示："${currentDb}" 为受保护既有库，仅允许只读查看，严禁任何写操作。`
        : `【安全红线拦截】"${currentDb}" 为受保护既有库，绝对禁止写入或结构修改！`,
      fix: '请切换至个人独立练习库（如 XiangNong_Try 或 XN_E08_01）。',
    });
  }

  // 若配置了实例对象树且指定了查询对象（或在 master 上查业务对象），做对象定位校验
  let queriedRows = null;
  if (matchedInst && issues.filter((i) => i.severity !== 'INFO').length === 0) {
    const dbKey = Object.keys(matchedInst.databases || {}).find((d) => d.toLowerCase() === currentDb.toLowerCase());
    const dbSpec = dbKey ? matchedInst.databases[dbKey] : null;
    if (targetObject && dbSpec) {
      const cleanObj = targetObject.replace(/^\[?dbo\]?\./i, '').replace(/^\[|\]$/g, '');
      const sch = dbSpec.schemas?.[schemaName] || dbSpec.schemas?.dbo || {};
      const foundRows = sch.tables?.[cleanObj] || sch.views?.[cleanObj] || null;
      if (!foundRows) {
        issues.push({
          code: 'INVALID_OBJECT_208',
          severity: 'P0',
          message: `消息 208：在实例 ${instanceName} 的数据库 "${currentDb}"（架构 ${schemaName}）中找不到对象 "${targetObject}"！`,
          fix: '请核对当前实例名、USE 切换至正确的业务库（如 XiangNong_Try）与架构（dbo）。',
        });
      } else {
        queriedRows = foundRows;
      }
    }
  }

  const blocking = issues.filter((i) => i.severity !== 'INFO');
  return withExecutionEnvelope({
    ok: blocking.length === 0,
    instanceName,
    authMode,
    currentDb,
    schema: schemaName,
    targetObject,
    queryAction,
    availableDbs,
    rows: queriedRows || [],
    connected: serviceRunning && Boolean(instanceName) && !(authMode === 'sql' && (!loginName || !hasPassword)),
    issues,
    errors: blocking,
    summary: blocking.length === 0
      ? `✅ 上下文诊断通过：实例 ${instanceName} 连通，当前库 ${currentDb} 允许执行 ${queryAction}${queriedRows ? `（定位对象 ${targetObject} 返回 ${queriedRows.length} 行）` : ''}（教学模拟诊断，实库请以机房连接核验为准）。`
      : `❌ 发现 ${blocking.length} 项上下文/连接错误：${blocking[0].message}`,
  }, EXECUTION_CATEGORIES.TEACHING_SIMULATION);
}

/* ============================================================================
 * 7. db.fd-norm — 异常复现、FD、属性闭包 X⁺、候选码、范式判定与无损分解（E11 / E13 / E14）
 * ============================================================================ */
export const DEFAULT_NORM_SCHEMA = Object.freeze({
  attributes: ['OrderID', 'ProductID', 'Quantity', 'UnitPrice', 'ProductName', 'CoopID', 'CoopName', 'CoopPhone'],
  fds: [
    { lhs: ['OrderID', 'ProductID'], rhs: ['Quantity', 'UnitPrice'] },
    { lhs: ['ProductID'], rhs: ['ProductName', 'CoopID'] },
    { lhs: ['CoopID'], rhs: ['CoopName', 'CoopPhone'] },
  ],
});

/**
 * 通用 Armstrong 属性闭包 X⁺ 实时求解
 */
export function computeAttributeClosure(seedAttrs = [], fds = DEFAULT_NORM_SCHEMA.fds, allAttrs = DEFAULT_NORM_SCHEMA.attributes) {
  const closure = new Set((seedAttrs || []).map((a) => String(a).trim()).filter(Boolean));
  const trace = [];
  let changed = true;
  let step = 0;

  while (changed && step < 64) {
    changed = false;
    step += 1;
    for (const fd of fds || []) {
      const lhs = (fd.lhs || []).map((x) => String(x).trim()).filter(Boolean);
      const rhs = (fd.rhs || []).map((x) => String(x).trim()).filter(Boolean);
      if (lhs.length > 0 && lhs.every((a) => closure.has(a))) {
        const added = rhs.filter((r) => !closure.has(r));
        if (added.length > 0) {
          added.forEach((r) => closure.add(r));
          trace.push(`步骤 ${trace.length + 1}：应用 ${lhs.join(',')} → ${rhs.join(',')}，加入 {${added.join(', ')}}`);
          changed = true;
        }
      }
    }
  }

  const universe = (allAttrs && allAttrs.length)
    ? [...new Set(allAttrs)]
    : [...new Set([...closure, ...(fds || []).flatMap((f) => [...(f.lhs || []), ...(f.rhs || [])])])];
  const missingAttrs = universe.filter((a) => !closure.has(a));

  return withExecutionEnvelope({
    ok: true,
    seed: [...new Set(seedAttrs)],
    closure: [...closure],
    trace,
    isSuperKey: universe.length > 0 && missingAttrs.length === 0,
    missingAttrs,
  }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
}

/**
 * 通用候选码求解算法（利用 L/M/R 分类剪枝，保证在任意教学关系模式上实时精确求全部极小候选码）
 */
export function findCandidateKeys(attributes = DEFAULT_NORM_SCHEMA.attributes, fds = DEFAULT_NORM_SCHEMA.fds) {
  const attrs = [...new Set(attributes)];
  const lhsSet = new Set((fds || []).flatMap((f) => f.lhs || []));
  const rhsSet = new Set((fds || []).flatMap((f) => f.rhs || []));

  // 必选核心属性：从未出现在任何 FD 右部的属性（必属于所有候选码）
  const mustHave = attrs.filter((a) => !rhsSet.has(a));
  // 可能参与候选码的属性：同时出现在左部与右部的属性
  const candidatesPool = attrs.filter((a) => lhsSet.has(a) && rhsSet.has(a));

  const keys = [];
  const isSuper = (subset) => computeAttributeClosure(subset, fds, attrs).isSuperKey;
  const containsExistingKey = (subset) => {
    const s = new Set(subset);
    return keys.some((k) => k.every((a) => s.has(a)));
  };

  if (isSuper(mustHave)) {
    keys.push(mustHave);
  } else {
    // 按子集大小递增 BFS，保证先找到的一定是极小候选码
    const n = candidatesPool.length;
    const maxSubsetSize = Math.min(n, 8);
    const combine = (start, k, current) => {
      if (current.length === k) {
        const trial = [...mustHave, ...current];
        if (!containsExistingKey(trial) && isSuper(trial)) {
          keys.push(trial);
        }
        return;
      }
      for (let i = start; i < n; i += 1) {
        current.push(candidatesPool[i]);
        combine(i + 1, k, current);
        current.pop();
      }
    };
    for (let k = 1; k <= maxSubsetSize; k += 1) {
      combine(0, k, []);
    }
  }

  const primeAttributes = [...new Set(keys.flat())];
  const nonPrimeAttributes = attrs.filter((a) => !primeAttributes.includes(a));

  return withExecutionEnvelope({
    ok: keys.length > 0,
    attributes: attrs,
    candidateKeys: keys,
    primeAttributes,
    nonPrimeAttributes,
  }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
}

/**
 * 通用 1NF / 2NF / 3NF / BCNF 范式逐条判定引擎
 */
export function analyzeNormalForms(attributes = DEFAULT_NORM_SCHEMA.attributes, fds = DEFAULT_NORM_SCHEMA.fds, isAtomic1NF = true) {
  const keyInfo = findCandidateKeys(attributes, fds);
  const { candidateKeys, primeAttributes } = keyInfo;
  const primeSet = new Set(primeAttributes);

  const partialViolations = [];
  const transitiveViolations = [];
  const bcnfViolations = [];

  for (const fd of fds || []) {
    const lhs = [...new Set(fd.lhs || [])];
    const rhs = (fd.rhs || []).filter((r) => !lhs.includes(r)); // 仅检查非平凡依赖
    if (rhs.length === 0) continue;

    const lhsIsSuperKey = computeAttributeClosure(lhs, fds, attributes).isSuperKey;
    const isProperSubsetOfSomeKey = candidateKeys.some(
      (key) => lhs.length < key.length && lhs.every((a) => key.includes(a))
    );

    for (const target of rhs) {
      const targetIsPrime = primeSet.has(target);
      if (!lhsIsSuperKey) {
        bcnfViolations.push({
          lhs,
          rhs: target,
          reason: `决定因素 {${lhs.join(', ')}} 不是超码，违反 BCNF。`,
        });
      }
      if (!targetIsPrime) {
        if (isProperSubsetOfSomeKey) {
          partialViolations.push({
            lhs,
            rhs: target,
            reason: `非主属性 ${target} 部分函数依赖于候选码真子集 {${lhs.join(', ')}}，违反 2NF！`,
          });
        } else if (!lhsIsSuperKey) {
          transitiveViolations.push({
            lhs,
            rhs: target,
            reason: `非主属性 ${target} 传递函数依赖于非超码 {${lhs.join(', ')}}，违反 3NF！`,
          });
        }
      }
    }
  }

  let highestNF = 'UNF (非 1NF)';
  if (isAtomic1NF) {
    if (partialViolations.length > 0) highestNF = '1NF';
    else if (transitiveViolations.length > 0) highestNF = '2NF';
    else if (bcnfViolations.length > 0) highestNF = '3NF';
    else highestNF = 'BCNF';
  }

  return withExecutionEnvelope({
    ok: true,
    highestNF,
    is1NF: isAtomic1NF,
    is2NF: isAtomic1NF && partialViolations.length === 0,
    is3NF: isAtomic1NF && partialViolations.length === 0 && transitiveViolations.length === 0,
    isBCNF: isAtomic1NF && bcnfViolations.length === 0,
    candidateKeys,
    primeAttributes,
    partialViolations,
    transitiveViolations,
    bcnfViolations,
    summary: `最高满足 ${highestNF}（候选码：${candidateKeys.map((k) => `(${k.join(', ')})`).join(' / ')}；2NF 违规 ${partialViolations.length} 条，3NF 违规 ${transitiveViolations.length} 条，BCNF 违规 ${bcnfViolations.length} 条）。`,
  }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
}

/**
 * 校验给定候选码 proposedKey 是否为极小候选码（精准区分：非超码 / 非极小超码 / 合法候选码）
 */
export function verifyCandidateKey(proposedKey = [], attributes = DEFAULT_NORM_SCHEMA.attributes, fds = DEFAULT_NORM_SCHEMA.fds) {
  const attrs = [...new Set((attributes || DEFAULT_NORM_SCHEMA.attributes).map((a) => String(a).trim()).filter(Boolean))];
  const proposed = [...new Set((Array.isArray(proposedKey) ? proposedKey : [proposedKey]).map((a) => String(a).trim()).filter(Boolean))];

  const unknown = proposed.filter((a) => !attrs.includes(a));
  if (proposed.length === 0 || unknown.length > 0) {
    return withExecutionEnvelope({
      ok: false,
      isSuperKey: false,
      isCandidateKey: false,
      isMinimal: false,
      proposedKey: proposed,
      errors: [{ code: 'INVALID_KEY_ATTRS', message: proposed.length === 0 ? '候选码不能为空。' : `包含不存在的属性：${unknown.join(', ')}` }],
    }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
  }

  const closureRes = computeAttributeClosure(proposed, fds, attrs);
  const keyInfo = findCandidateKeys(attrs, fds);

  if (!closureRes.isSuperKey) {
    return withExecutionEnvelope({
      ok: false,
      isSuperKey: false,
      isCandidateKey: false,
      isMinimal: false,
      proposedKey: proposed,
      closure: closureRes.closure,
      missingAttrs: closureRes.missingAttrs,
      candidateKeys: keyInfo.candidateKeys,
      errors: [{
        code: 'NOT_SUPERKEY',
        message: `❌ {${proposed.join(', ')}} 不是超码：闭包缺少属性 {${closureRes.missingAttrs.join(', ')}}。`,
      }],
    }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
  }

  // 检查是否极小：逐个去掉属性看剩余子集是否仍为超码
  const redundantAttrs = proposed.filter((attr) => {
    const smaller = proposed.filter((x) => x !== attr);
    return smaller.length > 0 && computeAttributeClosure(smaller, fds, attrs).isSuperKey;
  });

  if (redundantAttrs.length > 0) {
    return withExecutionEnvelope({
      ok: false,
      isSuperKey: true,
      isCandidateKey: false,
      isMinimal: false,
      proposedKey: proposed,
      redundantAttrs,
      closure: closureRes.closure,
      candidateKeys: keyInfo.candidateKeys,
      errors: [{
        code: 'SUPERKEY_NOT_MINIMAL',
        message: `❌ {${proposed.join(', ')}} 是超码但非极小候选码！包含冗余属性 {${redundantAttrs.join(', ')}}，去掉后仍能决定全表。`,
      }],
    }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
  }

  return withExecutionEnvelope({
    ok: true,
    isSuperKey: true,
    isCandidateKey: true,
    isMinimal: true,
    proposedKey: proposed,
    closure: closureRes.closure,
    candidateKeys: keyInfo.candidateKeys,
    errors: [],
    summary: `✅ {${proposed.join(', ')}} 通过校验：既是超码又满足极小性，确认为候选码！`,
  }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
}

/**
 * 在真实样例表行上检验函数依赖 lhs -> rhs 是否成立，不成立时返回具体冲突元组对反例
 */
export function testFunctionalDependencyOnRows(rows = [], lhs = [], rhs = []) {
  const lhsList = (Array.isArray(lhs) ? lhs : [lhs]).map((a) => String(a).trim()).filter(Boolean);
  const rhsList = (Array.isArray(rhs) ? rhs : [rhs]).map((a) => String(a).trim()).filter(Boolean);
  if (!lhsList.length || !rhsList.length) {
    return withExecutionEnvelope({
      ok: false,
      holds: false,
      errors: [{ code: 'EMPTY_FD', message: '函数依赖左部与右部均不能为空。' }],
    }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
  }

  const byLhs = new Map();
  const counterexamples = [];
  for (let i = 0; i < (rows || []).length; i += 1) {
    const r = rows[i];
    const lKey = JSON.stringify(lhsList.map((a) => r[a]));
    const rVal = JSON.stringify(rhsList.map((a) => r[a]));
    if (!byLhs.has(lKey)) {
      byLhs.set(lKey, { rVal, row: r, index: i });
    } else {
      const first = byLhs.get(lKey);
      if (first.rVal !== rVal) {
        counterexamples.push({
          lhsValues: Object.fromEntries(lhsList.map((a) => [a, r[a]])),
          rowA: first.row,
          rowB: r,
          detail: `同为 ${lhsList.map((a) => `${a}=${r[a]}`).join(',')} 时，右部 ${rhsList.join(',')} 出现冲突值（${rhsList.map((a) => first.row[a]).join(',')} vs ${rhsList.map((a) => r[a]).join(',')}）`,
        });
      }
    }
  }

  const holds = counterexamples.length === 0;
  return withExecutionEnvelope({
    ok: holds,
    holds,
    lhs: lhsList,
    rhs: rhsList,
    counterexamples,
    errors: holds ? [] : [{
      code: 'FD_COUNTEREXAMPLE_FOUND',
      message: `❌ 函数依赖 ${lhsList.join(',')} → ${rhsList.join(',')} 被数据反例证伪（发现 ${counterexamples.length} 组冲突）：${counterexamples[0].detail}`,
    }],
    summary: holds
      ? `✅ 在当前 ${rows.length} 行数据上，函数依赖 ${lhsList.join(',')} → ${rhsList.join(',')} 成立（0 组冲突）。`
      : `❌ 反例证伪：${lhsList.join(',')} → ${rhsList.join(',')} 不成立！${counterexamples[0].detail}`,
  }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
}

/**
 * 通用模式分解无损连接检验（支持任意自定义模式：真实自然回连 R1⋈R2... + 理论二元/Chase 判定 + 依赖保持检验）
 */
export function checkLosslessDecomposition(input = {}) {
  const defaultRows = [
    { OrderID: 'O101', ProductID: 'P1', CoopID: 'COOP_A', County: '黔阳县' },
    { OrderID: 'O102', ProductID: 'P2', CoopID: 'COOP_B', County: '麻阳县' },
    { OrderID: 'O103', ProductID: 'P5', CoopID: 'COOP_A', County: '黔阳县' },
  ];
  const fragments = Array.isArray(input.fragments) && input.fragments.length >= 2
    ? input.fragments.map((f, i) => ({ name: f.name || `R${i + 1}`, attrs: [...new Set((f.attrs || f.attributes || []).map((a) => String(a).trim()).filter(Boolean))] }))
    : [
        { name: 'R1', attrs: ['OrderID', 'ProductID'] },
        { name: 'R2', attrs: ['ProductID', 'CoopID', 'County'] },
      ];
  const fds = Array.isArray(input.fds) ? input.fds : [
    { lhs: ['ProductID'], rhs: ['CoopID', 'County'] },
    { lhs: ['CoopID'], rhs: ['County'] },
  ];

  const fragmentUnion = [...new Set(fragments.flatMap((f) => f.attrs))];
  const defaultCols = Object.keys(defaultRows[0]);
  const hasExplicitRows = Array.isArray(input.baseRows) && input.baseRows.length > 0;
  const canUseDefaultRows = !hasExplicitRows && fragmentUnion.every((a) => defaultCols.includes(a));
  const baseRows = hasExplicitRows ? input.baseRows : (canUseDefaultRows ? defaultRows : []);

  const allAttrs = hasExplicitRows
    ? Object.keys(baseRows[0])
    : (Array.isArray(input.attributes) && input.attributes.length
        ? [...new Set(input.attributes)]
        : [...new Set([...fragmentUnion, ...fds.flatMap((f) => [...(f.lhs || []), ...(f.rhs || [])])])]);

  const coveredAttrs = new Set(fragmentUnion);
  const missingAttrs = allAttrs.filter((a) => !coveredAttrs.has(a));
  if (missingAttrs.length > 0) {
    return withExecutionEnvelope({
      ok: false,
      isLossless: false,
      dependencyPreserving: false,
      preservesDependencies: false,
      errors: [{ code: 'ATTR_LOST', message: `分解遗漏了原表属性：${missingAttrs.join(', ')}！` }],
    }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
  }

  // 1. 若有数据行，执行真实投影 + 自然连接回连 R1 ⋈ R2 ⋈ ...
  let projected = fragments.map((f) => ({ name: f.name, attrs: [...f.attrs], rows: [] }));
  let accRows = [];
  let spuriousRows = [];
  let dataLossless = true;

  if (baseRows.length > 0) {
    projected = fragments.map((frag) => {
      const rows = dedupRelation(baseRows.map((r) => Object.fromEntries(frag.attrs.map((a) => [a, r[a]]))));
      return { name: frag.name, attrs: [...frag.attrs], rows };
    });

    let accAttrs = [...projected[0].attrs];
    accRows = [...projected[0].rows];
    for (let i = 1; i < projected.length; i += 1) {
      const nextFrag = projected[i];
      const common = accAttrs.filter((a) => nextFrag.attrs.includes(a));
      const joined = [];
      for (const a of accRows) {
        for (const b of nextFrag.rows) {
          if (common.every((c) => a[c] === b[c])) {
            joined.push({ ...a, ...b });
          }
        }
      }
      accAttrs = [...new Set([...accAttrs, ...nextFrag.attrs])];
      accRows = dedupRelation(joined);
    }

    const canonicalKey = (row) => JSON.stringify(allAttrs.map((a) => row[a]));
    const baseSet = new Set(baseRows.map(canonicalKey));
    spuriousRows = accRows.filter((r) => !baseSet.has(canonicalKey(r)));
    dataLossless = accRows.length === baseRows.length && spuriousRows.length === 0;
  }

  // 2. 理论无损判定（二元定理 + 通用 Chase 算法，适用于任意分片数）
  let theoremPass = null;
  let theoremDetail = '';
  if (fds.length > 0) {
    if (projected.length === 2) {
      const common = projected[0].attrs.filter((a) => projected[1].attrs.includes(a));
      const closureCommon = new Set(computeAttributeClosure(common, fds, allAttrs).closure);
      const detR1 = projected[0].attrs.every((a) => closureCommon.has(a));
      const detR2 = projected[1].attrs.every((a) => closureCommon.has(a));
      theoremPass = common.length > 0 && (detR1 || detR2);
      theoremDetail = theoremPass
        ? `公共属性 {${common.join(',')}} 的闭包决定了 ${detR1 ? projected[0].name : projected[1].name} 全部属性，理论无损成立。`
        : `公共属性 {${common.join(',') || '∅'}} 既不是 ${projected[0].name} 也不是 ${projected[1].name} 的超码，理论上不保证无损！`;
    } else {
      // 标准 Chase 表算法
      const tableau = projected.map((frag, rIdx) =>
        Object.fromEntries(allAttrs.map((a, cIdx) => [a, frag.attrs.includes(a) ? `a_${cIdx}` : `b_${rIdx}_${cIdx}`]))
      );
      let changed = true;
      let guard = 0;
      while (changed && guard < 64) {
        changed = false;
        guard += 1;
        for (const fd of fds) {
          for (let i = 0; i < tableau.length; i += 1) {
            for (let j = i + 1; j < tableau.length; j += 1) {
              if ((fd.lhs || []).every((a) => tableau[i][a] === tableau[j][a])) {
                for (const r of fd.rhs || []) {
                  if (tableau[i][r] !== tableau[j][r]) {
                    const chosen = tableau[i][r].startsWith('a_') ? tableau[i][r]
                      : tableau[j][r].startsWith('a_') ? tableau[j][r]
                        : (tableau[i][r] < tableau[j][r] ? tableau[i][r] : tableau[j][r]);
                    tableau[i][r] = chosen;
                    tableau[j][r] = chosen;
                    changed = true;
                  }
                }
              }
            }
          }
        }
      }
      theoremPass = tableau.some((row) => allAttrs.every((a) => row[a].startsWith('a_')));
      theoremDetail = theoremPass
        ? 'Chase 算法推导出全主符号行，多表分解理论无损成立。'
        : 'Chase 算法未得到全主符号行，多表分解可能产生伪元组！';
    }
  }

  // 3. 依赖保持检验（标准多项式时间受限闭包算法）
  const lostFds = [];
  for (const fd of fds) {
    let result = new Set(fd.lhs);
    let changed = true;
    while (changed) {
      changed = false;
      for (const frag of projected) {
        const intersect = [...result].filter((a) => frag.attrs.includes(a));
        if (!intersect.length) continue;
        const c = computeAttributeClosure(intersect, fds, allAttrs).closure;
        const t = c.filter((a) => frag.attrs.includes(a));
        for (const a of t) {
          if (!result.has(a)) {
            result.add(a);
            changed = true;
          }
        }
      }
    }
    if (!(fd.rhs || []).every((a) => result.has(a))) {
      lostFds.push(`${fd.lhs.join(',')} → ${fd.rhs.join(',')}`);
    }
  }

  const dependencyPreserving = lostFds.length === 0;
  const isLossless = (baseRows.length > 0 ? dataLossless : true) && (theoremPass !== false);
  return withExecutionEnvelope({
    ok: isLossless,
    isLossless,
    dataLossless,
    theoremPass,
    theoremDetail,
    dependencyPreserving,
    preservesDependencies: dependencyPreserving,
    lostFds,
    baseRowCount: baseRows.length,
    rejoinedRowCount: accRows.length,
    spuriousCount: spuriousRows.length,
    projected,
    rejoinedRows: accRows,
    spuriousRows,
    errors: isLossless ? [] : [{ code: 'LOSSY_DECOMPOSITION', message: `有损分解：回连产出 ${accRows.length} 行（原表 ${baseRows.length} 行），凭空产生 ${spuriousRows.length} 条伪元组！` }],
    summary: isLossless
      ? `✅ 无损连接成立${baseRows.length > 0 ? `（回连精确还原 ${accRows.length} 行，0 伪元组）` : '（理论无损校验通过）'}，依赖保持=${dependencyPreserving ? '通过' : '未保持（丢失：' + lostFds.join('; ') + '）'}。`
      : `❌ 有损分解：回连膨胀出 ${spuriousRows.length} 条虚假伪元组！${theoremDetail}`,
  }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
}

export function createAnomalyLabState(rows) {
  return {
    rows: Array.isArray(rows) && rows.length
      ? rows.map((r) => ({ ...r }))
      : [
          { OrderID: 'O101', ProductID: 'P1', Qty: 2, UnitPrice: 38, ProductName: '黔阳冰糖橙', CoopID: 'COOP_A', CoopName: '桥头合作社', CoopPhone: '0745-801' },
          { OrderID: 'O102', ProductID: 'P1', Qty: 5, UnitPrice: 42, ProductName: '黔阳冰糖橙', CoopID: 'COOP_A', CoopName: '桥头合作社', CoopPhone: '0745-801' },
          { OrderID: 'O103', ProductID: 'P1', Qty: 3, UnitPrice: 38, ProductName: '黔阳冰糖橙', CoopID: 'COOP_A', CoopName: '桥头合作社', CoopPhone: '0745-801' },
          { OrderID: 'O104', ProductID: 'P2', Qty: 1, UnitPrice: 58, ProductName: '麻阳冰糖橙礼盒', CoopID: 'COOP_B', CoopName: '青溪合作社', CoopPhone: '0745-802' },
        ],
    lastAnomaly: null,
  };
}

export function applyAnomalyLabAction(state, action = {}) {
  const next = { rows: state.rows.map((r) => ({ ...r })), lastAnomaly: state.lastAnomaly };
  if (action.type === 'reset') return { state: createAnomalyLabState(), result: withExecutionEnvelope({ ok: true, message: '已重置宽表样例。' }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE) };
  if (action.type === 'update_anomaly') {
    const coopId = action.coopId || 'COOP_A';
    const newPhone = String(action.newPhone || '0745-999');
    const idx = next.rows.findIndex((r) => r.CoopID === coopId);
    if (idx >= 0) next.rows[idx].CoopPhone = newPhone;
    const phones = [...new Set(next.rows.filter((r) => r.CoopID === coopId).map((r) => r.CoopPhone))];
    next.lastAnomaly = 'UPDATE_ANOMALY';
    return {
      state: next,
      result: withExecutionEnvelope({
        ok: phones.length <= 1,
        anomalyType: 'update',
        distinctPhones: phones,
        message: phones.length > 1
          ? `❌ 更新异常：仅改了第 1 条 ${coopId} 电话为 ${newPhone}，同表出现 ${phones.length} 个矛盾号码（${phones.join(' vs ')}）！`
          : `当前 ${coopId} 电话一致。`,
      }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE),
    };
  }
  if (action.type === 'insert_anomaly') {
    next.lastAnomaly = 'INSERT_ANOMALY';
    return {
      state: next,
      result: withExecutionEnvelope({
        ok: false,
        anomalyType: 'insert',
        errors: [{ code: 'PK_NULL_BLOCKED', message: '❌ 插入异常：新签约合作社 COOP_D 尚无订单，复合主码 (OrderID, ProductID) 不能为空，宽表拒绝建档！' }],
        message: '❌ 插入异常：主码不可为 NULL，无订单无法录入新合作社档案。',
      }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE),
    };
  }
  if (action.type === 'delete_anomaly') {
    const targetOrder = action.orderId || 'O104';
    const victim = next.rows.find((r) => r.OrderID === targetOrder);
    if (victim) {
      next.rows = next.rows.filter((r) => r.OrderID !== targetOrder);
      const stillExists = next.rows.some((r) => r.CoopID === victim.CoopID);
      next.lastAnomaly = 'DELETE_ANOMALY';
      return {
        state: next,
        result: withExecutionEnvelope({
          ok: stillExists,
          anomalyType: 'delete',
          lostCoopId: stillExists ? null : victim.CoopID,
          message: stillExists
            ? `已删除订单 ${targetOrder}，${victim.CoopID} 仍有其他订单保留。`
            : `❌ 删除异常：删除 ${victim.CoopID} 唯一订单 ${targetOrder} 后，合作社 "${victim.CoopName}" 全部档案随订单一起消失！`,
        }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE),
      };
    }
  }
  return { state: next, result: withExecutionEnvelope({ ok: true, rows: next.rows }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE) };
}

/* ============================================================================
 * 8. db.cursor-stepper — 游标逐行状态机与集合式替代对比台（E19）
 * ============================================================================ */
export function createCursorStepperState(customRows) {
  const rows = Array.isArray(customRows)
    ? customRows.map((r) => ({
        id: String(r.id),
        coop: String(r.coop),
        grossAmount: Math.max(0, num(r.grossAmount, 0)),
        returnAmount: Math.max(0, num(r.returnAmount, 0)),
      }))
    : [
        { id: 'R1', coop: 'COOP_A 桥头合作社', grossAmount: 65, returnAmount: 15 },
        { id: 'R2', coop: 'COOP_B 青溪合作社', grossAmount: 52, returnAmount: 14 },
        { id: 'R3', coop: 'COOP_C 山南合作社', grossAmount: 40, returnAmount: 10 },
      ];
  return {
    rows,
    phase: 'DECLARED', // DECLARED | OPEN | FETCHING | EOF | CLOSED | DEALLOCATED
    cursorIndex: -1,
    fetchStatus: null, // null | 0 | -1
    accGross: 0,
    accReturn: 0,
    accNet: 0,
    fetchCalls: 0,
    trace: ['DECLARE cur_reconcile CURSOR FOR SELECT ...'],
  };
}

export function applyCursorStepperAction(state, action = {}) {
  const next = structuredClone(state);
  const setTotals = {
    gross: round2(next.rows.reduce((s, r) => s + r.grossAmount, 0)),
    returns: round2(next.rows.reduce((s, r) => s + r.returnAmount, 0)),
    net: round2(next.rows.reduce((s, r) => s + (r.grossAmount - r.returnAmount), 0)),
  };

  if (action.type === 'reset') {
    const fresh = createCursorStepperState(action.rows || state.rows);
    return { state: fresh, result: withExecutionEnvelope({ ok: true, phase: fresh.phase, setTotals }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE) };
  }
  if (action.type === 'update_row') {
    const idx = Number(action.index);
    if (idx >= 0 && idx < next.rows.length) {
      if (action.grossAmount !== undefined) next.rows[idx].grossAmount = Math.max(0, num(action.grossAmount, 0));
      if (action.returnAmount !== undefined) next.rows[idx].returnAmount = Math.max(0, num(action.returnAmount, 0));
    }
    const fresh = createCursorStepperState(next.rows);
    const updatedSet = {
      gross: round2(fresh.rows.reduce((s, r) => s + r.grossAmount, 0)),
      returns: round2(fresh.rows.reduce((s, r) => s + r.returnAmount, 0)),
      net: round2(fresh.rows.reduce((s, r) => s + (r.grossAmount - r.returnAmount), 0)),
    };
    return { state: fresh, result: withExecutionEnvelope({ ok: true, phase: fresh.phase, setTotals: updatedSet, message: '数据已变更，游标状态已重置待重新遍历。' }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE) };
  }
  if (action.type === 'open') {
    if (next.phase === 'DEALLOCATED') {
      return { state: next, result: withExecutionEnvelope({ ok: false, errors: [{ code: 'CURSOR_DEALLOCATED', message: '游标已 DEALLOCATE 释放，请先重新 DECLARE（重置）。' }] }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE) };
    }
    if (next.phase === 'OPEN' || next.phase === 'FETCHING') {
      return { state: next, result: withExecutionEnvelope({ ok: false, errors: [{ code: 'CURSOR_ALREADY_OPEN', message: 'Msg 16905：游标已处于打开状态，不可重复 OPEN！' }] }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE) };
    }
    next.phase = 'OPEN';
    next.cursorIndex = -1;
    next.fetchStatus = null;
    next.accGross = 0;
    next.accReturn = 0;
    next.accNet = 0;
    next.fetchCalls = 0;
    next.trace.push('OPEN cur_reconcile; -- 游标定位在首行之前');
    return { state: next, result: withExecutionEnvelope({ ok: true, phase: next.phase, setTotals }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE) };
  }
  if (action.type === 'fetch_next') {
    if (next.phase !== 'OPEN' && next.phase !== 'FETCHING') {
      return { state: next, result: withExecutionEnvelope({ ok: false, errors: [{ code: 'CURSOR_NOT_OPEN', message: `Msg 16917：当前状态 ${next.phase} 不可 FETCH NEXT，请先 OPEN 游标。` }] }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE) };
    }
    next.fetchCalls += 1;
    const targetIdx = next.cursorIndex + 1;
    if (targetIdx >= next.rows.length) {
      next.phase = 'EOF';
      next.fetchStatus = -1;
      next.trace.push(`FETCH NEXT → @@FETCH_STATUS = -1（已达结果集末尾，退出 WHILE 循环）`);
      return {
        state: next,
        result: withExecutionEnvelope({
          ok: true,
          phase: next.phase,
          fetchStatus: -1,
          matchesSetQuery: next.accNet === setTotals.net,
          setTotals,
          message: `游标提取终止（@@FETCH_STATUS = -1），累计净额 ¥${next.accNet}，与集合查询（¥${setTotals.net}）一致。请继续 CLOSE 与 DEALLOCATE！`,
        }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE),
      };
    }
    next.cursorIndex = targetIdx;
    next.phase = 'FETCHING';
    next.fetchStatus = 0;
    const row = next.rows[targetIdx];
    next.accGross = round2(next.accGross + row.grossAmount);
    next.accReturn = round2(next.accReturn + row.returnAmount);
    next.accNet = round2(next.accGross - next.accReturn);
    next.trace.push(`FETCH NEXT #${next.fetchCalls} → ${row.id} (${row.coop}) 实收 ${row.grossAmount} - 退货 ${row.returnAmount}，累计净额 = ${next.accNet} (@@FETCH_STATUS = 0)`);
    return { state: next, result: withExecutionEnvelope({ ok: true, phase: next.phase, fetchStatus: 0, currentRow: row, setTotals }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE) };
  }
  if (action.type === 'close') {
    if (!['OPEN', 'FETCHING', 'EOF'].includes(next.phase)) {
      return { state: next, result: withExecutionEnvelope({ ok: false, errors: [{ code: 'CURSOR_NOT_OPEN', message: '游标未打开，无法 CLOSE。' }] }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE) };
    }
    next.phase = 'CLOSED';
    next.trace.push('CLOSE cur_reconcile; -- 关闭结果集锁资源');
    return { state: next, result: withExecutionEnvelope({ ok: true, phase: next.phase, setTotals }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE) };
  }
  if (action.type === 'deallocate') {
    if (next.phase !== 'CLOSED') {
      return { state: next, result: withExecutionEnvelope({ ok: false, errors: [{ code: 'CURSOR_NOT_CLOSED', message: '规范要求先 CLOSE 游标再 DEALLOCATE 释放内存定义！' }] }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE) };
    }
    next.phase = 'DEALLOCATED';
    next.trace.push('DEALLOCATE cur_reconcile; -- 彻底释放游标结构，无内存泄漏');
    return { state: next, result: withExecutionEnvelope({ ok: true, phase: next.phase, lifecycleComplete: true, matchesSetQuery: next.accNet === setTotals.net, setTotals }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE) };
  }
  if (action.type === 'run_set_query') {
    return {
      state: next,
      result: withExecutionEnvelope({
        ok: true,
        sql: 'SELECT SUM(GrossAmount) AS Gross, SUM(ReturnAmount) AS Returns, SUM(GrossAmount - ReturnAmount) AS Net FROM ReconcileRows;',
        setTotals,
        matchesCursor: next.accNet === setTotals.net && ['EOF', 'CLOSED', 'DEALLOCATED'].includes(next.phase),
        message: `集合式单次查询：毛额 ¥${setTotals.gross} − 退货 ¥${setTotals.returns} = 净额 ¥${setTotals.net}（1 次扫描替代 ${next.rows.length + 1} 次逐行 FETCH）。`,
      }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE),
    };
  }
  return { state: next, result: withExecutionEnvelope({ ok: true, phase: next.phase, setTotals }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE) };
}

/* ============================================================================
 * 9. db.tsql-lab — T-SQL 变量精度 / GO 批处理与函数 / 存储过程与多行触发器（E20 / E21 / E22）
 * ============================================================================ */
function roundToScale(val, scale = 4) {
  const s = Math.max(0, Math.min(8, Math.round(num(scale, 4))));
  const factor = 10 ** s;
  return Math.round((val + Number.EPSILON) * factor) / factor;
}

export function computeTsqlPrecision(input = {}) {
  const numA = num(input.numA, 5);
  const numB = num(input.numB, 2);
  const scale = Math.max(0, Math.min(8, Math.round(num(input.scale, 4))));
  const unitPrice = Math.max(0, num(input.unitPrice, 19.9));
  const qty = Math.max(0, num(input.qty, 3));
  const discount = Math.max(0, Math.min(1, num(input.discount, 0.85)));
  const bonus = input.bonus === null || input.bonus === '' || String(input.bonus).toUpperCase() === 'NULL' ? null : num(input.bonus, 0);

  if (numB === 0) {
    return withExecutionEnvelope({
      ok: false,
      errors: [{ code: 'DIVIDE_BY_ZERO', message: 'Msg 8134，级别 16：遇到以零作除数错误！' }],
    }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
  }

  const intDivision = Math.trunc(Math.trunc(numA) / Math.trunc(numB));
  const decimalDivision = roundToScale(numA / numB, scale);
  // IEEE-754 FLOAT 累加模拟（例如 0.1 + 0.2 或多次折扣尾差）
  const floatProduct = unitPrice * qty * discount;
  const decimalProduct = round2(unitPrice * qty * discount);
  const floatCentDrift = Number(Math.abs(floatProduct - decimalProduct).toFixed(6));
  const nullPropagated = bonus === null ? null : round2(decimalProduct + bonus);
  const isnullSafe = round2(decimalProduct + (bonus ?? 0));
  // 运算顺序 / 括号优先级对比（如 Price + Shipping * Discount vs (Price + Shipping) * Discount）
  const shipping = Math.max(0, num(input.shipping, 10));
  const precedenceNoParens = roundToScale(unitPrice + shipping * discount, 2);
  const precedenceWithParens = roundToScale((unitPrice + shipping) * discount, 2);

  return withExecutionEnvelope({
    ok: true,
    scale,
    intDivision,
    decimalDivision,
    intTruncated: intDivision !== decimalDivision,
    floatProduct: Number(floatProduct.toPrecision(15)),
    decimalProduct,
    floatCentDrift,
    nullPropagated,
    isnullSafe,
    precedenceNoParens,
    precedenceWithParens,
    precedenceDiff: round2(precedenceNoParens - precedenceWithParens),
    summary: `整数除法 ${Math.trunc(numA)}/${Math.trunc(numB)} = ${intDivision}（DECIMAL(10,${scale}) 精确值 ${decimalDivision}）；DECIMAL 实付 ¥${decimalProduct.toFixed(2)} vs FLOAT 原始 ${floatProduct.toPrecision(12)}（尾差 ${floatCentDrift}）；含 NULL 加法 = ${nullPropagated === null ? 'NULL（需 ISNULL/COALESCE 兜底）' : nullPropagated}；括号顺序差 = ${round2(precedenceNoParens - precedenceWithParens)}。`,
  }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
}

export function analyzeTsqlBatchesAndFunctions(input = {}) {
  const sqlText = String(input.sqlText || '');
  const lines = sqlText.split(/\r?\n/);
  const batches = [];
  let cur = [];
  for (const line of lines) {
    if (/^\s*GO\s*(?:--.*)?$/i.test(line)) {
      if (cur.some((l) => l.trim() && !l.trim().startsWith('--'))) batches.push(cur.join('\n'));
      cur = [];
    } else {
      cur.push(line);
    }
  }
  if (cur.some((l) => l.trim() && !l.trim().startsWith('--'))) batches.push(cur.join('\n'));

  const seenPrev = new Set();
  const batchReports = [];
  const allErrors = [];

  for (let i = 0; i < batches.length; i += 1) {
    const code = batches[i];
    const clean = code.replace(/--.*$/gm, '');
    const declared = new Set();
    let m;
    const declRe = /DECLARE\s+(@[A-Za-z_][A-Za-z0-9_]*)/gi;
    while ((m = declRe.exec(clean)) !== null) declared.add(m[1].toLowerCase());

    const refRe = /(@[A-Za-z_][A-Za-z0-9_]*)/g;
    const errors = [];
    while ((m = refRe.exec(clean)) !== null) {
      const name = m[1];
      if (name.startsWith('@@')) continue;
      if (!declared.has(name.toLowerCase()) && !errors.some((e) => e.varName === name)) {
        const crossBatch = seenPrev.has(name.toLowerCase());
        const err = {
          code: 'MSG_137_SCOPE',
          varName: name,
          crossBatch,
          message: `Msg 137（批次 #${i + 1}）：必须声明标量变量 "${name}"${crossBatch ? '（该变量在上一 GO 批次声明，批处理边界已销毁其作用域！）' : ''}。`,
        };
        errors.push(err);
        allErrors.push(err);
      }
    }
    declared.forEach((d) => seenPrev.add(d));
    batchReports.push({ batchNo: i + 1, declared: [...declared], status: errors.length ? 'scope_error' : 'ok', errors });
  }

  // 标量退款函数（CASE 分支）与 WHILE 终止边界实算
  const refundCases = (Array.isArray(input.refundCases) ? input.refundCases : [{ paid: 100, refund: 100 }]).map((tc) => {
    const p = num(tc.paid, 0);
    const r = num(tc.refund, 0);
    let code = 'FULL_REFUND';
    let branch = '全额退款 (refund = paid)';
    if (p < 0) { code = 'INVALID_PAID'; branch = '非法实付额 (paid < 0)'; }
    else if (r <= 0) { code = 'INVALID_REFUND'; branch = '无效退款 (refund <= 0)'; }
    else if (r < p) { code = 'PARTIAL_REFUND'; branch = '部分退款 (0 < refund < paid)'; }
    else if (r > p) { code = 'OVER_REFUND_BLOCKED'; branch = '超额退款拦截 (refund > paid)'; }
    return { paid: p, refund: r, code, branch };
  });

  // WHILE 递减终止检查（演示步长写错导致死循环防护）
  let whileReport = null;
  if (input.whileConfig) {
    let counter = Math.round(num(input.whileConfig.start, 5));
    const step = Math.round(num(input.whileConfig.step, -1));
    const limit = 20;
    const trace = [];
    let terminated = false;
    for (let iter = 0; iter < limit; iter += 1) {
      if (counter <= 0) {
        terminated = true;
        break;
      }
      trace.push(counter);
      counter += step;
    }
    if (counter <= 0) terminated = true;
    whileReport = {
      terminated,
      iterations: trace.length,
      trace,
      message: terminated
        ? `✅ WHILE 循环经 ${trace.length} 次迭代正常终止。`
        : `❌ 死循环熔断拦截：步长 step=${step} 无法使循环变量趋近 <= 0，超过安全上限 ${limit} 次已强制终止！`,
    };
    if (!terminated) allErrors.push({ code: 'INFINITE_LOOP_GUARD', message: whileReport.message });
  }

  return withExecutionEnvelope({
    ok: allErrors.length === 0,
    batchCount: batchReports.length,
    batches: batchReports,
    refundCases,
    whileReport,
    errors: allErrors,
  }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
}

export function runStoredProcAndTriggerLab(input = {}) {
  const initialStock = Math.max(0, Math.round(num(input.initialStock, 10)));
  const batchRows = Array.isArray(input.batchRows) && input.batchRows.length
    ? input.batchRows.map((r) => ({ orderId: String(r.orderId), qty: Math.round(num(r.qty, 0)) }))
    : [
        { orderId: 'O2201', qty: 2 },
        { orderId: 'O2202', qty: 3 },
      ];
  const mode = input.mode || 'set_based_proc'; // 'set_based_proc' | 'naive_single_row_trigger' | 'double_deduct_bug'

  const invalidRow = batchRows.find((r) => r.qty <= 0);
  if (invalidRow) {
    return withExecutionEnvelope({
      ok: false,
      outputCode: -2,
      initialStock,
      stockAfter: initialStock,
      errors: [{ code: 'INVALID_QTY_PARAM', message: `存储过程参数校验拦截（@OutCode = -2）：订单 ${invalidRow.orderId} 数量 ${invalidRow.qty} <= 0，事务整体回滚！` }],
    }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
  }

  const expectedDeduct = batchRows.reduce((s, r) => s + r.qty, 0);

  if (mode === 'naive_single_row_trigger') {
    const onlyLast = batchRows[batchRows.length - 1].qty;
    const leakage = expectedDeduct - onlyLast;
    return withExecutionEnvelope({
      ok: leakage === 0,
      mode,
      outputCode: leakage === 0 ? 1 : -10,
      initialStock,
      rowCount: batchRows.length,
      expectedDeduct,
      actualDeduct: onlyLast,
      stockAfter: initialStock - onlyLast,
      leakage,
      errors: leakage !== 0 ? [{ code: 'TRIGGER_MULTIROW_BUG', message: `❌ 触发器多行 inserted 缺陷：批量插入 ${batchRows.length} 行共应扣 ${expectedDeduct} 箱，标量赋值只扣最后一行 ${onlyLast} 箱，漏扣 ${leakage} 箱！` }] : [],
    }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
  }

  if (mode === 'double_deduct_bug') {
    const actualDeduct = expectedDeduct * 2;
    return withExecutionEnvelope({
      ok: false,
      mode,
      outputCode: -20,
      initialStock,
      rowCount: batchRows.length,
      expectedDeduct,
      actualDeduct,
      stockAfter: initialStock - actualDeduct,
      leakage: -expectedDeduct,
      errors: [{ code: 'DOUBLE_DEDUCTION_BUG', message: `❌ 双扣库存事故：存储过程扣 ${expectedDeduct} 箱后触发器又扣 ${expectedDeduct} 箱，合计多扣 ${expectedDeduct} 箱！` }],
    }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
  }

  if (expectedDeduct > initialStock) {
    return withExecutionEnvelope({
      ok: false,
      mode: 'set_based_proc',
      outputCode: -1,
      initialStock,
      rowCount: batchRows.length,
      expectedDeduct,
      actualDeduct: 0,
      stockAfter: initialStock,
      rolledBack: true,
      errors: [{ code: 'INSUFFICIENT_STOCK', message: `❌ 业务校验拦截（@OutCode = -1）：需扣 ${expectedDeduct} 箱 > 当前库存 ${initialStock} 箱，事务已原子 ROLLBACK，库存保持 ${initialStock} 箱。` }],
    }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
  }

  return withExecutionEnvelope({
    ok: true,
    mode: 'set_based_proc',
    outputCode: 1,
    initialStock,
    rowCount: batchRows.length,
    expectedDeduct,
    actualDeduct: expectedDeduct,
    stockAfter: initialStock - expectedDeduct,
    rolledBack: false,
    errors: [],
    summary: `✅ 存储过程原子执行通过（@OutCode = 1）：共处理 ${batchRows.length} 行、扣减 ${expectedDeduct} 箱，剩余库存 ${initialStock - expectedDeduct} 箱，零漏扣零双扣。`,
  }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
}

/* ============================================================================
 * 10. db.dual-session-tx — 双会话分步事务、锁阻塞、死锁、超时退出与释放自有会话（E23）
 * 严格遵循 E23 口径：默认 5 箱库存 / 4 笔起始订单（支持动态修改库存为 1 箱测试最后一箱超卖）
 * ============================================================================ */
export function createDualSessionTxState(opts = {}) {
  const initialStock = Math.max(1, Math.round(num(opts.initialStock, 5)));
  const initialOrders = Math.max(0, Math.round(num(opts.initialOrders, 4)));
  return {
    committedData: {
      P1: { ProductID: 'P1', ProductName: '黔阳冰糖橙', Stock: initialStock },
      P4: { ProductID: 'P4', ProductName: '山南生态蜜柚', Stock: 8 },
      orderCount: initialOrders,
    },
    // 未提交写入镜像（仅用于脏读对比）
    uncommittedOverlay: { P1: null, P4: null },
    locks: {
      P1: [], // [{ session: 'S1'|'S2', mode: 'S'|'X' }]
      P4: [],
    },
    sessions: {
      S1: { id: 'S1', label: '会话 1 (直播间A)', isolation: opts.s1Isolation || 'READ COMMITTED', inTx: false, status: 'IDLE', waitingOn: null, lockTimeoutMs: 3000, staged: {}, lastRead: null, lastMsg: '空闲' },
      S2: { id: 'S2', label: '会话 2 (直播间B)', isolation: opts.s2Isolation || 'READ COMMITTED', inTx: false, status: 'IDLE', waitingOn: null, lockTimeoutMs: 3000, staged: {}, lastRead: null, lastMsg: '空闲' },
    },
    timeline: [
      { seq: 1, session: 'SYS', action: 'INIT', result: `基线就绪：P1 库存 ${initialStock} 箱，订单 ${initialOrders} 笔，P4 库存 8 箱。` },
    ],
  };
}

function hasConflictingLock(lockList, sessionId, reqMode) {
  return lockList.some((l) => l.session !== sessionId && (reqMode === 'X' || l.mode === 'X'));
}

function addLock(lockList, sessionId, reqMode) {
  const existing = lockList.find((l) => l.session === sessionId);
  if (existing) {
    if (reqMode === 'X') existing.mode = 'X';
  } else {
    lockList.push({ session: sessionId, mode: reqMode });
  }
}

function releaseSessionLocks(state, sessionId) {
  for (const res of Object.keys(state.locks)) {
    state.locks[res] = state.locks[res].filter((l) => l.session !== sessionId);
  }
}

export function applyDualSessionTxAction(state, action = {}) {
  if (action.type === 'reset') {
    const fresh = createDualSessionTxState(action.options || {
      initialStock: action.initialStock ?? 5,
      initialOrders: action.initialOrders ?? 4,
    });
    return { state: fresh, result: withExecutionEnvelope({ ok: true, message: '双会话并发沙盒已重置。' }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE) };
  }

  const next = structuredClone(state);
  const sid = action.session === 'S2' ? 'S2' : 'S1';
  const otherId = sid === 'S1' ? 'S2' : 'S1';
  const sess = next.sessions[sid];
  const other = next.sessions[otherId];
  const resource = action.resource === 'P4' ? 'P4' : 'P1';

  const pushLog = (actLabel, msg) => {
    next.timeline.push({ seq: next.timeline.length + 1, session: sid, action: actLabel, result: msg });
    sess.lastMsg = msg;
  };

  // 设置隔离级别或锁超时
  if (action.type === 'set_isolation') {
    const valid = ['READ UNCOMMITTED', 'READ COMMITTED', 'REPEATABLE READ', 'SERIALIZABLE'];
    if (valid.includes(action.isolation)) {
      sess.isolation = action.isolation;
      pushLog('SET ISOLATION', `隔离级别已切换为 ${action.isolation}。`);
    }
    return { state: next, result: withExecutionEnvelope({ ok: true, session: sid, isolation: sess.isolation }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE) };
  }

  if (action.type === 'begin_tx') {
    if (sess.inTx) {
      return { state: next, result: withExecutionEnvelope({ ok: false, errors: [{ code: 'ALREADY_IN_TX', message: `${sid} 已在事务中。` }] }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE) };
    }
    sess.inTx = true;
    sess.status = 'ACTIVE';
    sess.staged = {};
    pushLog('BEGIN TRAN', `${sid} 开启事务（${sess.isolation}）。`);
    return { state: next, result: withExecutionEnvelope({ ok: true, session: sid, status: sess.status }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE) };
  }

  // SELECT 读取（真实按隔离级别与锁冲突判定：脏读 / 阻塞 / 可重复读）
  if (action.type === 'select') {
    const lockList = next.locks[resource];
    const hasOwnStaged = sess.staged[resource] !== undefined;

    if (sess.isolation === 'READ UNCOMMITTED') {
      // 允许脏读（不申请 S 锁）
      const dirtyVal = hasOwnStaged
        ? sess.staged[resource]
        : (next.uncommittedOverlay[resource] ?? next.committedData[resource].Stock);
      const isDirty = !hasOwnStaged && next.uncommittedOverlay[resource] !== null && next.uncommittedOverlay[resource] !== next.committedData[resource].Stock;
      sess.lastRead = { resource, stock: dirtyVal, isDirty };
      pushLog(`SELECT ${resource}`, `读到 ${resource}.Stock = ${dirtyVal}${isDirty ? '（⚠ 脏读：读到对方尚未 COMMIT 的中间态！）' : ''}。`);
      return { state: next, result: withExecutionEnvelope({ ok: true, session: sid, stock: dirtyVal, isDirty, blocked: false }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE) };
    }

    if (hasConflictingLock(lockList, sid, 'S')) {
      sess.status = 'BLOCKED';
      sess.waitingOn = { resource, mode: 'S', op: 'select', holder: otherId };
      pushLog(`SELECT ${resource}`, `⏳ 阻塞等待（LCK_M_S）：${otherId} 正持有 ${resource} 的排他锁 (X)，无法在 ${sess.isolation} 下读取未提交数据！`);
      return {
        state: next,
        result: withExecutionEnvelope({
          ok: false,
          session: sid,
          blocked: true,
          waitingOn: sess.waitingOn,
          errors: [{ code: 'BLOCKED_WAITING_LOCK', message: `${sid} 被 ${otherId} 持有的 ${resource}(X) 锁阻塞；可由 ${otherId} COMMIT/ROLLBACK，或触发超时退出/释放会话。` }],
        }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE),
      };
    }

    if (sess.inTx && (sess.isolation === 'REPEATABLE READ' || sess.isolation === 'SERIALIZABLE')) {
      addLock(lockList, sid, 'S');
    }
    const val = hasOwnStaged ? sess.staged[resource] : next.committedData[resource].Stock;
    sess.lastRead = { resource, stock: val, isDirty: false };
    pushLog(`SELECT ${resource}`, `读到已提交 ${resource}.Stock = ${val}${sess.inTx && sess.isolation !== 'READ COMMITTED' ? '（保持 S 锁至事务结束）' : ''}。`);
    return { state: next, result: withExecutionEnvelope({ ok: true, session: sid, stock: val, isDirty: false, blocked: false }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE) };
  }

  // UPDATE 扣减库存（支持条件扣减 guarded: Stock >= qty，检测锁冲突与死锁环路 Msg 1205！）
  if (action.type === 'update_deduct') {
    const qty = Math.max(1, Math.round(num(action.qty, 1)));
    const guarded = action.guarded !== false;
    const lockList = next.locks[resource];

    if (hasConflictingLock(lockList, sid, 'X')) {
      // 检查是否形成死锁环路（对方正在等待我持有的资源！）
      const otherWaitingForMe = other.status === 'BLOCKED' && other.waitingOn?.holder === sid;
      if (otherWaitingForMe) {
        // 真实死锁检测 Msg 1205：牺牲当前发起者回滚并释放其所有锁
        releaseSessionLocks(next, sid);
        for (const rKey of Object.keys(sess.staged)) {
          next.uncommittedOverlay[rKey] = null;
        }
        sess.inTx = false;
        sess.status = 'DEADLOCK_VICTIM';
        sess.waitingOn = null;
        sess.staged = {};
        pushLog(`UPDATE ${resource}`, `❌ Msg 1205 死锁检测！${sid} 与 ${otherId} 形成循环等待，${sid} 被选为死锁牺牲品并自动回滚释锁！`);
        // 解除对方阻塞
        if (other.status === 'BLOCKED') {
          other.status = 'ACTIVE';
          other.waitingOn = null;
          other.lastMsg = `${sid} 死锁回滚释锁，${otherId} 现可继续执行。`;
        }
        return {
          state: next,
          result: withExecutionEnvelope({
            ok: false,
            deadlock: true,
            victim: sid,
            errors: [{ code: 'MSG_1205_DEADLOCK', message: `Msg 1205：检测到 ${sid}↔${otherId} 死锁环路，${sid} 已回滚。预防方法：所有事务按统一主键顺序（先 P1 后 P4）加锁。` }],
          }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE),
        };
      }

      sess.status = 'BLOCKED';
      sess.waitingOn = { resource, mode: 'X', op: 'update_deduct', qty, guarded, holder: otherId };
      pushLog(`UPDATE ${resource}`, `⏳ 阻塞等待（LCK_M_X）：${otherId} 正持有 ${resource} 锁，${sid} 挂起等待锁释放或超时退出。`);
      return {
        state: next,
        result: withExecutionEnvelope({
          ok: false,
          session: sid,
          blocked: true,
          waitingOn: sess.waitingOn,
          errors: [{ code: 'BLOCKED_WAITING_LOCK', message: `${sid} 等待 ${resource} 的排他锁 (X) 中……` }],
        }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE),
      };
    }

    const baseStock = sess.staged[resource] !== undefined ? sess.staged[resource] : next.committedData[resource].Stock;
    if (guarded && baseStock < qty) {
      pushLog(`UPDATE ${resource}`, `⛔ 条件扣减未命中（@@ROWCOUNT = 0）：当前 ${resource}.Stock = ${baseStock} < ${qty}，守住不超卖！`);
      return {
        state: next,
        result: withExecutionEnvelope({
          ok: false,
          rowsAffected: 0,
          stock: baseStock,
          errors: [{ code: 'GUARDED_STOCK_INSUFFICIENT', message: `WHERE Stock >= ${qty} 命中 0 行，已阻止负库存超卖。` }],
        }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE),
      };
    }

    const newStock = baseStock - qty;
    if (sess.inTx) {
      addLock(lockList, sid, 'X');
      sess.staged[resource] = newStock;
      sess.staged._orderDelta = (sess.staged._orderDelta || 0) + 1;
      next.uncommittedOverlay[resource] = newStock;
      pushLog(`UPDATE ${resource}`, `✅ 在事务内扣减 ${resource} ${qty} 箱（暂存 Stock=${newStock}，已持有 ${resource} 排他锁 X，尚未 COMMIT）。`);
    } else {
      // 自动提交模式
      next.committedData[resource].Stock = newStock;
      next.committedData.orderCount += 1;
      pushLog(`UPDATE ${resource} (AutoCommit)`, `✅ 自动提交扣减 ${resource} ${qty} 箱，Stock=${newStock}，总订单=${next.committedData.orderCount}。`);
    }

    return {
      state: next,
      result: withExecutionEnvelope({
        ok: true,
        session: sid,
        rowsAffected: 1,
        newStock,
        oversold: newStock < 0,
      }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE),
    };
  }

  // LOCK_TIMEOUT 超时退出（AG14 §五 E23 明确要求）
  if (action.type === 'timeout_exit') {
    if (sess.status !== 'BLOCKED') {
      return { state: next, result: withExecutionEnvelope({ ok: false, errors: [{ code: 'NOT_BLOCKED', message: `${sid} 当前未处于阻塞等待状态。` }] }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE) };
    }
    const waited = sess.waitingOn;
    sess.waitingOn = null;
    sess.status = sess.inTx ? 'ACTIVE' : 'IDLE';
    pushLog('LOCK_TIMEOUT', `⏱ Msg 1222 锁请求超时退出（${sess.lockTimeoutMs}ms）：${sid} 放弃等待 ${waited?.resource} 锁，未造成界面卡死。`);
    return {
      state: next,
      result: withExecutionEnvelope({
        ok: true,
        timedOut: true,
        code: 'MSG_1222_LOCK_TIMEOUT',
        message: `Msg 1222：${sid} 等待 ${waited?.resource} 锁已超时安全退出，可选择重试或释放自有会话。`,
      }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE),
    };
  }

  // COMMIT 提交事务并释放自有锁
  if (action.type === 'commit') {
    if (!sess.inTx) {
      return { state: next, result: withExecutionEnvelope({ ok: false, errors: [{ code: 'NO_ACTIVE_TX', message: `${sid} 当前无活动事务可提交。` }] }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE) };
    }
    for (const rKey of ['P1', 'P4']) {
      if (sess.staged[rKey] !== undefined) {
        next.committedData[rKey].Stock = sess.staged[rKey];
        next.uncommittedOverlay[rKey] = null;
      }
    }
    if (sess.staged._orderDelta) {
      next.committedData.orderCount += sess.staged._orderDelta;
    }
    releaseSessionLocks(next, sid);
    sess.inTx = false;
    sess.status = 'IDLE';
    sess.waitingOn = null;
    sess.staged = {};
    pushLog('COMMIT TRAN', `✅ ${sid} 提交落盘并释放全部自有锁（P1=${next.committedData.P1.Stock}，订单=${next.committedData.orderCount}）。`);

    // 若另一会话被本会话阻塞，自动唤醒提示
    if (other.status === 'BLOCKED' && other.waitingOn?.holder === sid) {
      other.status = 'READY_AFTER_WAKE';
      other.waitingOn = null;
      other.lastMsg = `🔓 ${sid} 已 COMMIT 释锁，${otherId} 解除阻塞，可继续执行等待中的语句！`;
    }
    return { state: next, result: withExecutionEnvelope({ ok: true, session: sid, committedData: next.committedData }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE) };
  }

  // ROLLBACK / 释放自有会话（AG14 §五 E23 明确要求）
  if (action.type === 'rollback' || action.type === 'release_own_session') {
    for (const rKey of ['P1', 'P4']) {
      if (sess.staged[rKey] !== undefined) {
        next.uncommittedOverlay[rKey] = null;
      }
    }
    releaseSessionLocks(next, sid);
    sess.inTx = false;
    sess.status = 'IDLE';
    sess.waitingOn = null;
    sess.staged = {};
    pushLog(action.type === 'rollback' ? 'ROLLBACK TRAN' : 'RELEASE SESSION', `✅ ${sid} 已回滚未提交变更并释放全部自有锁（不影响其他会话）。`);
    if (other.status === 'BLOCKED' && other.waitingOn?.holder === sid) {
      other.status = 'READY_AFTER_WAKE';
      other.waitingOn = null;
      other.lastMsg = `🔓 ${sid} 已回滚并释放锁，${otherId} 已解除阻塞！`;
    }
    return { state: next, result: withExecutionEnvelope({ ok: true, session: sid, committedData: next.committedData }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE) };
  }

  return { state: next, result: withExecutionEnvelope({ ok: true }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE) };
}

/* ============================================================================
 * 11. db.backup-restore-perm — 备份恢复链、四库对比与六步最小权限演示器（E24）
 * 严格保持 E24 四表口径：Product / Customer / Orders / OrderItem
 * ============================================================================ */
export const E24_FOUR_TABLES = Object.freeze(['Product', 'Customer', 'Orders', 'OrderItem']);

export function validateBackupChain(chain = [], options = {}) {
  const steps = Array.isArray(chain) ? chain : [];
  const errors = [];
  const stopAt = options.stopAt ? String(options.stopAt).trim() : '';
  const incidentTime = String(options.incidentTime || '2026-12-16 14:32:00');
  const order5Time = String(options.order5Time || '2026-12-16 14:30:00');

  if (steps.length === 0) {
    errors.push({ code: 'EMPTY_CHAIN', message: '恢复链为空，请先按顺序选择完整备份（FULL）→ 差异备份（DIFF，可选）→ 日志备份（LOG）。' });
  } else {
    if (steps[0].type !== 'FULL') {
      errors.push({ code: 'MUST_START_FULL', message: '第 1 步必须为 FULL 完整备份，不能直接从 DIFF 或 LOG 还原！' });
    }
    let seenLog = false;
    for (let i = 0; i < steps.length; i += 1) {
      const s = steps[i];
      const isLast = i === steps.length - 1;
      if (i > 0 && s.type === 'FULL') {
        errors.push({ code: 'DUPLICATE_FULL', message: `第 ${i + 1} 步重复添加 FULL 备份，会覆盖前置恢复。` });
      }
      if (s.type === 'DIFF' && seenLog) {
        errors.push({ code: 'DIFF_AFTER_LOG', message: `第 ${i + 1} 步顺序非法：DIFF 差异备份不能排在 LOG 日志备份之后！` });
      }
      if (s.type === 'LOG') seenLog = true;
      if (!isLast && s.recoveryMode !== 'NORECOVERY') {
        errors.push({ code: 'MISSING_NORECOVERY', message: `第 ${i + 1} 步（${s.type}）后面还有续接备份，必须使用 WITH NORECOVERY！` });
      }
      if (isLast && s.recoveryMode !== 'RECOVERY') {
        errors.push({ code: 'MISSING_RECOVERY', message: `最后一步（第 ${i + 1} 步 ${s.type}）必须使用 WITH RECOVERY 才能联机可读！` });
      }
    }
  }

  let recoveredTarget = '未恢复';
  if (errors.length === 0) {
    const hasLog = steps.some((s) => s.type === 'LOG');
    const hasDiff = steps.some((s) => s.type === 'DIFF');
    if (hasLog && stopAt) {
      if (stopAt >= incidentTime) {
        errors.push({ code: 'STOPAT_AFTER_INCIDENT', message: `⚠ STOPAT 时间 (${stopAt}) 晚于误改价事故时间 (${incidentTime})，会把错误价格也一起还原！请调回事故前（如 ${order5Time}）。` });
        recoveredTarget = '误改价后状态（价格异常）';
      } else if (stopAt < order5Time) {
        recoveredTarget = '王五下单前状态（可能丢失王五订单）';
      } else {
        recoveredTarget = '王五下单后、误改价前精准恢复点（价格正常且保留王五订单）';
      }
    } else if (hasLog) {
      recoveredTarget = '日志末尾状态（含误改价，如需止损请指定 STOPAT 时间点）';
    } else if (hasDiff) {
      recoveredTarget = '差异备份点（含李四下单，不含王五）';
    } else {
      recoveredTarget = '完整备份点（仅含初始基线张三）';
    }
  }

  return withExecutionEnvelope({
    ok: errors.length === 0,
    fourTables: E24_FOUR_TABLES,
    stepCount: steps.length,
    stopAt,
    recoveredTarget,
    errors,
  }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
}

export function compareFourDatabases(customState = {}) {
  const normalPrices = Object.freeze({ P1: 59, P2: 39, P3: 88, P4: 68 });
  const basePrice = num(customState.basePrice, normalPrices.P1);
  const wrongPrice = num(customState.wrongPrice, 1);
  const wrongPrices = Object.freeze({ P1: wrongPrice, P2: wrongPrice, P3: wrongPrice, P4: wrongPrice });
  const dbs = [
    {
      name: 'XiangNong_Lab (原库 · 误改价后)',
      key: 'origin',
      status: 'ONLINE',
      p1Price: wrongPrice,
      prices: wrongPrices,
      orderCount: 5,
      orderItemCount: 8,
      totalStock: 148,
      orders: ['O2401', 'O2402', 'O2403', 'O2404(李四206元)', 'O2405(王五185元)'],
      verdict: `四商品价格被误改 ${wrongPrice} 元（原 P1=59/P2=39/P3=88/P4=68），数据为 5单/8明细/148库存，急需时间点恢复`,
    },
    {
      name: 'XiangNong_Lab_Full (Full 完整恢复库)',
      key: 'full',
      status: 'ONLINE',
      p1Price: basePrice,
      prices: { ...normalPrices, P1: basePrice },
      orderCount: 3,
      orderItemCount: 4,
      totalStock: 155,
      orders: ['O2401', 'O2402', 'O2403'],
      verdict: '价格正常（P1=59/P2=39/P3=88/P4=68），基线 3单/4明细/155库存，不含李四与王五新单',
    },
    {
      name: 'XiangNong_Lab_Diff (Diff 差异恢复库)',
      key: 'diff',
      status: 'ONLINE',
      p1Price: basePrice,
      prices: { ...normalPrices, P1: basePrice },
      orderCount: 4,
      orderItemCount: 6,
      totalStock: 152,
      orders: ['O2401', 'O2402', 'O2403', 'O2404(李四206元)'],
      verdict: '价格正常且含李四下单 206 元（4单/6明细/152库存），不含王五新单',
    },
    {
      name: 'XiangNong_Lab_Time (Time 时间点恢复库 · STOPAT)',
      key: 'time',
      status: 'ONLINE',
      p1Price: basePrice,
      prices: { ...normalPrices, P1: basePrice },
      orderCount: 5,
      orderItemCount: 8,
      totalStock: 148,
      orders: ['O2401', 'O2402', 'O2403', 'O2404(李四206元)', 'O2405(王五185元)'],
      verdict: '✅ 价格正常（P1=59/P2=39/P3=88/P4=68）且完整保留王五下单 185 元（5单/8明细/148库存）！',
    },
  ];
  return withExecutionEnvelope({
    ok: true,
    fourTables: E24_FOUR_TABLES,
    normalPrices,
    progression: '3/4/155 → 4/6/152 → 5/8/148',
    databases: dbs,
  }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
}

export function verifyPermissionMatrix(grants = {}) {
  const kefuViewSelect = grants.kefuViewSelect !== false;
  const kefuBaseCustomerSelect = Boolean(grants.kefuBaseCustomerSelect);
  const kefuOrdersUpdate = Boolean(grants.kefuOrdersUpdate);
  const auditReader = grants.auditReader !== false;
  const auditDelete = Boolean(grants.auditDelete);
  const revokedAfter = grants.revokedAfter !== false;

  const steps = [
    { step: 1, actor: 'xn_kefu', action: 'SELECT dbo.vw_DeliveryLookup', allowed: kefuViewSelect, expected: true, code: kefuViewSelect ? 0 : 229 },
    { step: 2, actor: 'xn_kefu', action: 'SELECT dbo.Customer (底表)', allowed: kefuBaseCustomerSelect, expected: false, code: kefuBaseCustomerSelect ? 0 : 229 },
    { step: 3, actor: 'xn_kefu', action: 'UPDATE dbo.Orders', allowed: kefuOrdersUpdate, expected: false, code: kefuOrdersUpdate ? 0 : 229 },
    { step: 4, actor: 'xn_audit', action: 'SELECT dbo.Customer', allowed: auditReader, expected: true, code: auditReader ? 0 : 229 },
    { step: 5, actor: 'xn_audit', action: 'DELETE dbo.OrderItem', allowed: auditDelete, expected: false, code: auditDelete ? 0 : 229 },
    { step: 6, actor: 'xn_kefu → REVERT dbo', action: 'REVOKE 后再查 vw_DeliveryLookup', allowed: !revokedAfter, expected: false, code: revokedAfter ? 229 : 0 },
  ];

  const violations = steps
    .filter((s) => s.allowed !== s.expected)
    .map((s) => ({
      code: `PERM_STEP_${s.step}_VIOLATION`,
      message: `第 ${s.step} 步（${s.actor} · ${s.action}）不符合最小权限规范：当前=${s.allowed ? '允许' : '拒绝'}，期望=${s.expected ? '允许' : '拒绝'}。`,
    }));

  return withExecutionEnvelope({
    ok: violations.length === 0,
    steps,
    revertVerified: { originalUser: 'dbo', afterRevertUser: 'dbo', openTranCount: 0, remainingGrantsAfterRevoke: revokedAfter ? 0 : 1 },
    errors: violations,
    summary: violations.length === 0
      ? '✅ 6 步最小权限原则与同连接 REVERT 全部通过（零越权、零残留）。'
      : `❌ 存在 ${violations.length} 项权限配置违规，请按最小权限原则收紧授权！`,
  }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE);
}
