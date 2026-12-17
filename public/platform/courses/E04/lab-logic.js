/**
 * AG14 E04《实验一 · E-R 图转关系模型》专属动态计算与校验引擎
 * 纯 ESM，零 DOM 依赖，Node.js 与浏览器双端可直接导入。
 * 口径：沙盒实算（sandbox-compute）——改变实体/联系/基数/主外键或测试订单数据时，
 * 关系模式转换结果、一单多品/一品多单校验与金额核对全部真实重算，严禁固定成功。
 */

export const DEFAULT_SAMPLE_DATA = {
  cooperatives: [
    { CoopID: 'COOP_A', CoopName: '桥头合作社', County: '黔阳县', ContactPhone: '0745-0000001' },
    { CoopID: 'COOP_B', CoopName: '青溪合作社', County: '麻阳县', ContactPhone: '0745-0000002' },
    { CoopID: 'COOP_C', CoopName: '山南合作社', County: '通道县', ContactPhone: '0745-0000003' },
  ],
  products: [
    { ProductID: 'P1', ProductName: '黔阳冰糖橙', CoopID: 'COOP_A', CurrentPrice: 59, Unit: '箱' },
    { ProductID: 'P3', ProductName: '湘西高山猕猴桃', CoopID: 'COOP_B', CurrentPrice: 39, Unit: '箱' },
    { ProductID: 'P5', ProductName: '永兴黄桃', CoopID: 'COOP_B', CurrentPrice: 48, Unit: '箱' },
  ],
  customers: [
    { CustomerID: 'C1', CustomerName: '陈明远', PaperSlipAlias: '陈老师', Phone: '00000000001', Address: '麓山路 18 号' },
    { CustomerID: 'C2', CustomerName: '陈志强', PaperSlipAlias: '陈老师', Phone: '00000000002', Address: '芙蓉路 28 号' },
  ],
  orders: [
    { OrderID: 'O0401', CustomerID: 'C1', OrderTime: '2026-09-10 14:00:00', Status: '待发货' },
    { OrderID: 'O0402', CustomerID: 'C2', OrderTime: '2026-09-11 09:30:00', Status: '已支付' },
  ],
  orderItems: [
    { OrderID: 'O0401', ProductID: 'P1', Quantity: 5, UnitPrice: 55 },
    { OrderID: 'O0401', ProductID: 'P5', Quantity: 2, UnitPrice: 48 },
    { OrderID: 'O0402', ProductID: 'P1', Quantity: 3, UnitPrice: 59 },
    { OrderID: 'O0402', ProductID: 'P3', Quantity: 1, UnitPrice: 39 },
  ],
  multiBatchShipmentExtension: {
    inCoreSchema: false,
    orderId: 'O0401',
    productId: 'P1',
    orderedBoxes: 5,
    batches: [
      { shipmentId: 'SH01', batchNo: 1, shippedQty: 3, status: '已签收' },
      { shipmentId: 'SH02', batchNo: 2, shippedQty: 2, status: '待发运' },
    ],
  },
};

export const INITIAL_BROKEN_ER_MODEL = {
  strategy: 'org_tree',
  entities: [
    { id: 'Cooperative', chineseName: '合作社', pk: ['CoopID'], attributes: ['CoopID', 'CoopName', 'County', 'ContactPhone'] },
    { id: 'Product', chineseName: '商品', pk: ['ProductID'], attributes: ['ProductID', 'ProductName', 'CurrentPrice', 'Unit'] },
    { id: 'Customer', chineseName: '顾客', pk: ['CustomerID'], attributes: ['CustomerID', 'CustomerName', 'Phone', 'Address'] },
    { id: 'Orders', chineseName: '订单', pk: ['OrderID'], attributes: ['OrderID', 'OrderTime', 'Status'] },
  ],
  relationships: [
    { id: 'REL_SUPPLY', name: '供货', from: 'Cooperative', to: 'Product', cardinality: '1:N', attributes: [], bridgeTable: null },
    { id: 'REL_PLACE', name: '下单', from: 'Customer', to: 'Orders', cardinality: '1:N', attributes: [], bridgeTable: null },
    { id: 'REL_CONTAINS', name: '包含', from: 'Product', to: 'Orders', cardinality: '1:N', attributes: ['Quantity'], bridgeTable: null },
  ],
  schemaOverrides: {},
};

export const STANDARD_ER_MODEL = {
  strategy: 'normalized',
  entities: [
    { id: 'Cooperative', chineseName: '合作社', pk: ['CoopID'], attributes: ['CoopID', 'CoopName', 'County', 'ContactPhone'] },
    { id: 'Product', chineseName: '商品', pk: ['ProductID'], attributes: ['ProductID', 'ProductName', 'CurrentPrice', 'Unit'] },
    { id: 'Customer', chineseName: '顾客', pk: ['CustomerID'], attributes: ['CustomerID', 'CustomerName', 'Phone', 'Address'] },
    { id: 'Orders', chineseName: '订单', pk: ['OrderID'], attributes: ['OrderID', 'OrderTime', 'Status'] },
  ],
  relationships: [
    { id: 'REL_SUPPLY', name: '供货', from: 'Cooperative', to: 'Product', cardinality: '1:N', attributes: [], bridgeTable: null },
    { id: 'REL_PLACE', name: '下单', from: 'Customer', to: 'Orders', cardinality: '1:N', attributes: [], bridgeTable: null },
    { id: 'REL_CONTAINS', name: '包含', from: 'Orders', to: 'Product', cardinality: 'M:N', attributes: ['Quantity', 'UnitPrice'], bridgeTable: 'OrderItem' },
  ],
  schemaOverrides: {},
};

export const ANTI_PATTERN_PRESETS = {
  org_tree: {
    id: 'org_tree',
    label: '错图反例 1：合作社→商品→订单层级组织架构图',
    erModel: INITIAL_BROKEN_ER_MODEL,
  },
  repeat_columns: {
    id: 'repeat_columns',
    label: '错图反例 2：Orders 表硬塞 ProductID_1/Qty_1/ProductID_2/Qty_2 重复列',
    erModel: {
      strategy: 'repeat_columns',
      repeatColumnCap: 2,
      entities: [
        { id: 'Cooperative', chineseName: '合作社', pk: ['CoopID'], attributes: ['CoopID', 'CoopName', 'County', 'ContactPhone'] },
        { id: 'Product', chineseName: '商品', pk: ['ProductID'], attributes: ['ProductID', 'ProductName', 'CurrentPrice', 'Unit'] },
        { id: 'Customer', chineseName: '顾客', pk: ['CustomerID'], attributes: ['CustomerID', 'CustomerName', 'Phone', 'Address'] },
        {
          id: 'Orders',
          chineseName: '订单',
          pk: ['OrderID'],
          attributes: ['OrderID', 'OrderTime', 'Status', 'ProductID_1', 'Qty_1', 'Price_1', 'ProductID_2', 'Qty_2', 'Price_2'],
        },
      ],
      relationships: [
        { id: 'REL_SUPPLY', name: '供货', from: 'Cooperative', to: 'Product', cardinality: '1:N', attributes: [], bridgeTable: null },
        { id: 'REL_PLACE', name: '下单', from: 'Customer', to: 'Orders', cardinality: '1:N', attributes: [], bridgeTable: null },
      ],
      schemaOverrides: {},
    },
  },
  missing_unitprice: {
    id: 'missing_unitprice',
    label: '错图反例 3：拆出 OrderItem 但遗漏成交单价 UnitPrice',
    erModel: {
      strategy: 'normalized',
      entities: STANDARD_ER_MODEL.entities,
      relationships: [
        { id: 'REL_SUPPLY', name: '供货', from: 'Cooperative', to: 'Product', cardinality: '1:N', attributes: [], bridgeTable: null },
        { id: 'REL_PLACE', name: '下单', from: 'Customer', to: 'Orders', cardinality: '1:N', attributes: [], bridgeTable: null },
        { id: 'REL_CONTAINS', name: '包含', from: 'Orders', to: 'Product', cardinality: 'M:N', attributes: ['Quantity'], bridgeTable: 'OrderItem' },
      ],
      schemaOverrides: {},
    },
  },
  missing_composite_pk: {
    id: 'missing_composite_pk',
    label: '错图反例 4：OrderItem 仅用 OrderID 作单列主码（漏设复合主码）',
    erModel: {
      strategy: 'normalized',
      entities: STANDARD_ER_MODEL.entities,
      relationships: STANDARD_ER_MODEL.relationships,
      schemaOverrides: {
        OrderItem: {
          primaryKey: ['OrderID'],
        },
      },
    },
  },
};

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function uniqueList(arr) {
  return Array.from(new Set((arr || []).filter(Boolean)));
}

function buildNotation(table) {
  const fkMap = new Map((table.foreignKeys || []).map((fk) => [fk.column, fk]));
  const pkSet = new Set(table.primaryKey || []);
  const parts = (table.columns || []).map((col) => {
    const base = pkSet.has(col) ? `<u>${col}</u>` : col;
    const fk = fkMap.get(col);
    return fk ? `${base}[FK->${fk.refTable}.${fk.refColumn}]` : base;
  });
  return `${table.tableName}(${parts.join(', ')})`;
}

/**
 * 动态将 E-R 图转换为关系模式清单（严格遵循 1:1 / 1:N / M:N 转换规则）
 */
export function convertErToSchemas(erModel) {
  const entities = Array.isArray(erModel?.entities) ? erModel.entities : [];
  const relationships = Array.isArray(erModel?.relationships) ? erModel.relationships : [];
  const overrides = erModel?.schemaOverrides || {};

  const entityMap = new Map();
  const tableMap = new Map();

  for (const ent of entities) {
    if (!ent || !ent.id) continue;
    const pk = Array.isArray(ent.pk) ? uniqueList(ent.pk) : ent.pk ? [ent.pk] : [];
    const cols = uniqueList([...pk, ...(ent.attributes || [])]);
    entityMap.set(ent.id, { ...ent, pk });
    tableMap.set(ent.id, {
      tableName: ent.id,
      chineseName: ent.chineseName || ent.id,
      primaryKey: [...pk],
      foreignKeys: [],
      columns: cols,
      sourceRule: `强实体 ${ent.id} 直接转换为独立关系模式`,
    });
  }

  for (const rel of relationships) {
    if (!rel || !rel.from || !rel.to) continue;
    const fromEnt = entityMap.get(rel.from);
    const toEnt = entityMap.get(rel.to);
    if (!fromEnt || !toEnt) continue;

    const card = String(rel.cardinality || '').toUpperCase();
    const relAttrs = Array.isArray(rel.attributes) ? rel.attributes : [];

    if (card === '1:N' || card === '1:1') {
      // 1 端主码合入 N 端（或目标端）作外码
      const targetTable = tableMap.get(toEnt.id);
      if (!targetTable) continue;
      for (const pkCol of fromEnt.pk) {
        if (!targetTable.columns.includes(pkCol)) {
          targetTable.columns.push(pkCol);
        }
        if (!targetTable.foreignKeys.some((fk) => fk.column === pkCol && fk.refTable === fromEnt.id)) {
          targetTable.foreignKeys.push({
            column: pkCol,
            refTable: fromEnt.id,
            refColumn: pkCol,
            fromRelationship: `${rel.name || rel.id} (${card})`,
          });
        }
      }
      for (const attr of relAttrs) {
        if (!targetTable.columns.includes(attr)) {
          targetTable.columns.push(attr);
        }
      }
      targetTable.sourceRule = `实体 ${toEnt.id} 吸纳 ${card} 联系「${rel.name || rel.id}」的一端主码 ${fromEnt.pk.join(',')} 作外码`;
    } else if (card === 'N:1') {
      // 反向 N:1，toEnt 为 1 端，合入 fromEnt（多端）
      const targetTable = tableMap.get(fromEnt.id);
      if (!targetTable) continue;
      for (const pkCol of toEnt.pk) {
        if (!targetTable.columns.includes(pkCol)) {
          targetTable.columns.push(pkCol);
        }
        if (!targetTable.foreignKeys.some((fk) => fk.column === pkCol && fk.refTable === toEnt.id)) {
          targetTable.foreignKeys.push({
            column: pkCol,
            refTable: toEnt.id,
            refColumn: pkCol,
            fromRelationship: `${rel.name || rel.id} (N:1)`,
          });
        }
      }
      for (const attr of relAttrs) {
        if (!targetTable.columns.includes(attr)) {
          targetTable.columns.push(attr);
        }
      }
      targetTable.sourceRule = `实体 ${fromEnt.id} 吸纳 N:1 联系「${rel.name || rel.id}」的一端主码 ${toEnt.pk.join(',')} 作外码`;
    } else if (card === 'M:N' || card === 'N:M') {
      const bridgeName = (rel.bridgeTable && String(rel.bridgeTable).trim()) || `${fromEnt.id}_${toEnt.id}`;
      const pkCols = uniqueList([...fromEnt.pk, ...toEnt.pk]);
      const cols = uniqueList([...pkCols, ...relAttrs]);
      const fks = [
        ...fromEnt.pk.map((col) => ({
          column: col,
          refTable: fromEnt.id,
          refColumn: col,
          fromRelationship: `${rel.name || rel.id} (M:N)`,
        })),
        ...toEnt.pk.map((col) => ({
          column: col,
          refTable: toEnt.id,
          refColumn: col,
          fromRelationship: `${rel.name || rel.id} (M:N)`,
        })),
      ];
      tableMap.set(bridgeName, {
        tableName: bridgeName,
        chineseName: bridgeName === 'OrderItem' ? '订单明细' : `${rel.name || '关联'}明细`,
        primaryKey: pkCols,
        foreignKeys: fks,
        columns: cols,
        isBridgeTable: true,
        sourceRule: `M:N 联系「${rel.name || rel.id}」独立转换为关联表 ${bridgeName}，两端主码组合为复合主码并分别设外码`,
      });
    }
  }

  // 应用用户手工编辑覆盖（如主码/外码/列改动），以便真实测试漏设复合主码或漏设外码
  for (const [tblName, patch] of Object.entries(overrides)) {
    const tbl = tableMap.get(tblName);
    if (!tbl || !patch || typeof patch !== 'object') continue;
    if (Array.isArray(patch.primaryKey)) {
      tbl.primaryKey = uniqueList(patch.primaryKey);
    }
    if (Array.isArray(patch.foreignKeys)) {
      tbl.foreignKeys = deepClone(patch.foreignKeys);
    }
    if (Array.isArray(patch.columns)) {
      tbl.columns = uniqueList(patch.columns);
    }
  }

  const schemas = Array.from(tableMap.values()).map((t) => ({
    ...t,
    notation: buildNotation(t),
  }));

  return schemas;
}

/**
 * 动态校验转换后的关系模式能否正确存储并核算“一单多品 / 一品多单 / 历史成交价冻结”
 */
export function validateSchemasAgainstDataset(erModel, schemas, dataset = DEFAULT_SAMPLE_DATA, options = {}) {
  const errors = [];
  const warnings = [];
  const tableMap = new Map(schemas.map((s) => [s.tableName, s]));

  // 合并可选动态测试输入（例如新增第 3 种水果、修改数量/单价/商品现价）
  const products = deepClone(dataset.products || DEFAULT_SAMPLE_DATA.products);
  if (options.priceOverrides && typeof options.priceOverrides === 'object') {
    for (const [pid, rawPrice] of Object.entries(options.priceOverrides)) {
      const num = Number(rawPrice);
      if (!Number.isFinite(num) || num <= 0) {
        errors.push({
          code: 'ERR_INVALID_NUMERIC_INPUT',
          message: `商品 ${pid} 的现价输入非法（${JSON.stringify(rawPrice)}），必须为大于 0 的有限数值。`,
          hint: '请输入大于 0 的合法价格数字。',
        });
      } else {
        const target = products.find((p) => p.ProductID === pid);
        if (target) target.CurrentPrice = num;
      }
    }
  }
  const cooperatives = deepClone(dataset.cooperatives || DEFAULT_SAMPLE_DATA.cooperatives);
  const customers = deepClone(dataset.customers || DEFAULT_SAMPLE_DATA.customers);
  const orders = deepClone(dataset.orders || DEFAULT_SAMPLE_DATA.orders);
  const orderItems = deepClone(
    Array.isArray(options.customOrderItems) && options.customOrderItems.length > 0
      ? options.customOrderItems
      : dataset.orderItems || DEFAULT_SAMPLE_DATA.orderItems
  );
  for (const item of orderItems) {
    const qty = Number(item.Quantity);
    const price = Number(item.UnitPrice);
    if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(price) || price <= 0) {
      errors.push({
        code: 'ERR_INVALID_NUMERIC_INPUT',
        message: `订单明细 (${item.OrderID || '?'}, ${item.ProductID || '?'}) 的数量(${item.Quantity})或成交单价(${item.UnitPrice})非法，必须为大于 0 的有限数值。`,
        hint: '请确保 Quantity 与 UnitPrice 均为大于 0 的数字，避免产生 NaN 或负金额。',
      });
    }
  }

  const productMap = new Map(products.map((p) => [p.ProductID, p]));
  const coopIds = new Set(cooperatives.map((c) => c.CoopID));
  const customerIds = new Set(customers.map((c) => c.CustomerID));
  const orderMap = new Map(orders.map((o) => [o.OrderID, o]));

  // 1. 必选基础实体表检查
  for (const baseTable of ['Cooperative', 'Product', 'Customer', 'Orders']) {
    if (!tableMap.has(baseTable)) {
      errors.push({
        code: 'ERR_MISSING_ENTITY_TABLE',
        message: `缺少核心实体表 ${baseTable}，无法承载湘农鲜达混合订单业务。`,
        hint: `请确保 E-R 图中包含 Cooperative、Product、Customer、Orders 四个独立强实体。`,
      });
    }
  }

  // 2. 检测重复列反例（Orders 表塞入 ProductID_1 / ProductID_2）
  const ordersTable = tableMap.get('Orders');
  const repeatCols = ordersTable
    ? ordersTable.columns.filter((c) => /^(ProductID|Product|Qty|Price)_\d+$/i.test(c))
    : [];
  const isRepeatColStrategy = erModel?.strategy === 'repeat_columns' || repeatCols.length > 0;

  if (isRepeatColStrategy) {
    const cap = Number(erModel?.repeatColumnCap) || Math.max(1, Math.floor(repeatCols.filter((c) => /Product/i.test(c)).length));
    const maxItemsInAnyOrder = orders.reduce((mx, o) => {
      const cnt = orderItems.filter((i) => i.OrderID === o.OrderID).length;
      return Math.max(mx, cnt);
    }, 0);
    const stressThirdProductCount = Math.max(maxItemsInAnyOrder, 3);
    errors.push({
      code: 'ERR_REPEAT_COLUMNS',
      message: `Orders 表存在重复列（${repeatCols.join(', ') || 'ProductID_1/ProductID_2'}），列上限写死为 ${cap} 种水果：当 O0401 加购第 ${stressThirdProductCount} 种水果（如 P3 猕猴桃）时表结构溢出，且统计 P1 总销量须横扫全部重复列。`,
      hint: '删除 Orders 表中的重复列，将 Orders 与 Product 改为 M:N 联系并拆出独立关联表 OrderItem。',
    });
  }

  // 3. 查找承载 Orders <-> Product 的关联表（优先 OrderItem，也兼容自定义桥表名）
  const bridgeTable =
    tableMap.get('OrderItem') ||
    schemas.find(
      (s) =>
        s.tableName !== 'Orders' &&
        s.tableName !== 'Product' &&
        s.columns.includes('OrderID') &&
        s.columns.includes('ProductID')
    );

  if (!bridgeTable) {
    // 复现“未拆 M:N / 组织架构树”在写入 O0401 一单多品时的真实主键冲突
    const o0401Items = orderItems.filter((i) => i.OrderID === 'O0401');
    const o0401Coops = new Set(o0401Items.map((i) => productMap.get(i.ProductID)?.CoopID).filter(Boolean));
    errors.push({
      code: 'ERR_MN_NOT_SPLIT',
      message: `未将 Orders 与 Product 的 M:N 联系拆为独立关联表（如 OrderItem）：写入混合订单 O0401（含 ${o0401Items.map((i) => i.ProductID).join(' + ')}，横跨 ${o0401Coops.size} 家合作社）时，Orders 表主码 OrderID='O0401' 发生重复主键冲突，无法存储“一单多品”。`,
      hint: '把 Orders 与 Product 之间的联系基数设为 M:N，生成独立关联表 OrderItem，并携带 Quantity 与 UnitPrice。',
    });
  } else {
    // 4. 模拟逐行插入 orderItems 检验复合主码是否真正支持“一单多品”与“一品多单”
    const pkCols = bridgeTable.primaryKey || [];
    if (pkCols.length === 0) {
      errors.push({
        code: 'ERR_MISSING_COMPOSITE_PK',
        message: `${bridgeTable.tableName} 未设置主码，无法唯一标识每笔订单的每项商品明细。`,
        hint: `请将 ${bridgeTable.tableName} 的主码设为复合主码 (OrderID, ProductID)。`,
      });
    } else {
      const seenPk = new Map();
      let pkCollision = null;
      for (const item of orderItems) {
        const keyVal = pkCols.map((k) => `${k}=${item[k] ?? 'NULL'}`).join(' | ');
        if (seenPk.has(keyVal)) {
          pkCollision = { keyVal, first: seenPk.get(keyVal), duplicate: item };
          break;
        }
        seenPk.set(keyVal, item);
      }
      if (pkCollision) {
        const reason =
          pkCols.length === 1 && pkCols[0] === 'OrderID'
            ? `仅以 OrderID 作单列主码，录入 O0401 第 2 种水果 ${pkCollision.duplicate.ProductID} 时与 ${pkCollision.first.ProductID} 撞车（无法存储一单多品）`
            : pkCols.length === 1 && pkCols[0] === 'ProductID'
              ? `仅以 ProductID 作单列主码，录入 ${pkCollision.duplicate.OrderID} 中的 ${pkCollision.duplicate.ProductID} 时与 ${pkCollision.first.OrderID} 撞车（无法存储一品多单）`
              : `在主码 (${pkCols.join(', ')}) 上发生重复键冲突：${pkCollision.keyVal}`;
        errors.push({
          code: 'ERR_MISSING_COMPOSITE_PK',
          message: `${bridgeTable.tableName} 主码校验失败：${reason}。`,
          hint: `将 ${bridgeTable.tableName} 主码修改为复合主码 (OrderID, ProductID)。`,
        });
      } else if (!pkCols.includes('OrderID') || !pkCols.includes('ProductID')) {
        errors.push({
          code: 'ERR_MISSING_COMPOSITE_PK',
          message: `${bridgeTable.tableName} 主码当前为 (${pkCols.join(', ')})，未同时包含 OrderID 与 ProductID。`,
          hint: `请将 ${bridgeTable.tableName} 主码设为复合主码 (OrderID, ProductID)。`,
        });
      }
    }

    // 5. 检验联系属性 Quantity 与 UnitPrice
    if (!bridgeTable.columns.includes('Quantity')) {
      errors.push({
        code: 'ERR_MISSING_QUANTITY',
        message: `${bridgeTable.tableName} 缺少购买箱数属性 Quantity，无法统计各单箱数与单品累计销量。`,
        hint: `在 Orders-Product 的 M:N 联系属性中加入 Quantity。`,
      });
    }
    if (!bridgeTable.columns.includes('UnitPrice')) {
      const o0401Items = orderItems.filter((i) => i.OrderID === 'O0401');
      const hist = o0401Items.reduce((s, i) => s + i.Quantity * i.UnitPrice, 0);
      const wrong = o0401Items.reduce((s, i) => s + i.Quantity * (productMap.get(i.ProductID)?.CurrentPrice ?? i.UnitPrice), 0);
      errors.push({
        code: 'ERR_MISSING_UNITPRICE',
        message: `${bridgeTable.tableName} 缺少历史成交单价 UnitPrice：被迫回连 Product.CurrentPrice 重算 O0401 得 ${wrong} 元（正确历史账目应为 ${hist} 元，偏差 ${wrong - hist} 元）。`,
        hint: `在 Orders-Product 的 M:N 联系属性中加入 UnitPrice，冻结下单瞬间的历史成交价。`,
      });
    }
  }

  // 6. 全表外码参照闭合校验（含 4 条必选外码与参照目标检查）
  let validFkCount = 0;
  for (const tbl of schemas) {
    for (const fk of tbl.foreignKeys || []) {
      const parent = tableMap.get(fk.refTable);
      if (!parent) {
        errors.push({
          code: 'ERR_BROKEN_FK',
          message: `外码 ${tbl.tableName}.${fk.column} 指向不存在的父表 ${fk.refTable}。`,
          hint: `确认父表 ${fk.refTable} 已作为实体转换为关系模式。`,
        });
      } else if (!parent.primaryKey.includes(fk.refColumn)) {
        errors.push({
          code: 'ERR_BROKEN_FK',
          message: `外码 ${tbl.tableName}.${fk.column} 指向的 ${fk.refTable}.${fk.refColumn} 不是父表主码。`,
          hint: `外码必须参照父表的主码列（如 ${fk.refTable}.${parent.primaryKey.join('/')}）。`,
        });
      } else {
        validFkCount += 1;
      }
    }
  }

  // 检查 4 条核心业务外码是否齐全
  const hasFk = (tblName, col, refTable) => {
    const t = tableMap.get(tblName);
    return Boolean(t && (t.foreignKeys || []).some((fk) => fk.column === col && fk.refTable === refTable));
  };

  if (tableMap.has('Product') && !hasFk('Product', 'CoopID', 'Cooperative')) {
    errors.push({
      code: 'ERR_BROKEN_FK',
      message: 'Product 表缺少外码 CoopID -> Cooperative(CoopID)，无法按合作社追溯商品来源。',
      hint: '确认 Cooperative(1) — 供货 — (N)Product 联系方向与基数为 1:N。',
    });
  }
  if (tableMap.has('Orders') && !hasFk('Orders', 'CustomerID', 'Customer')) {
    errors.push({
      code: 'ERR_BROKEN_FK',
      message: 'Orders 表缺少外码 CustomerID -> Customer(CustomerID)，无法区分两位同名“陈老师”(C1/C2)。',
      hint: '确认 Customer(1) — 下单 — (N)Orders 联系方向与基数为 1:N。',
    });
  }
  if (bridgeTable) {
    if (!hasFk(bridgeTable.tableName, 'OrderID', 'Orders')) {
      errors.push({
        code: 'ERR_BROKEN_FK',
        message: `${bridgeTable.tableName} 缺少外码 OrderID -> Orders(OrderID)，明细行无法挂回订单主表。`,
        hint: `为 ${bridgeTable.tableName}.OrderID 添加参照 Orders(OrderID) 的外码。`,
      });
    }
    if (!hasFk(bridgeTable.tableName, 'ProductID', 'Product')) {
      errors.push({
        code: 'ERR_BROKEN_FK',
        message: `${bridgeTable.tableName} 缺少外码 ProductID -> Product(ProductID)，明细行无法追溯商品与合作社。`,
        hint: `为 ${bridgeTable.tableName}.ProductID 添加参照 Product(ProductID) 的外码。`,
      });
    }
  }

  // 7. 实时按当前测试数据集复算业务指标（改变数量/单价/商品行结果真实变化）
  const dataIntegrityErrors = [];
  for (const p of products) {
    if (!coopIds.has(p.CoopID)) {
      dataIntegrityErrors.push(`商品 ${p.ProductID} 的 CoopID=${p.CoopID} 在 Cooperative 中不存在`);
    }
  }
  for (const o of orders) {
    if (!customerIds.has(o.CustomerID)) {
      dataIntegrityErrors.push(`订单 ${o.OrderID} 的 CustomerID=${o.CustomerID} 在 Customer 中不存在`);
    }
  }
  for (const item of orderItems) {
    if (!orderMap.has(item.OrderID)) {
      dataIntegrityErrors.push(`明细 OrderID=${item.OrderID} 在 Orders 中不存在`);
    }
    if (!productMap.has(item.ProductID)) {
      dataIntegrityErrors.push(`明细 ProductID=${item.ProductID} 在 Product 中不存在`);
    }
  }
  if (dataIntegrityErrors.length > 0) {
    errors.push({
      code: 'ERR_SAMPLE_DATA_FK_VIOLATION',
      message: `样例数据参照完整性校验失败：${dataIntegrityErrors.join('；')}`,
      hint: '检查样例记录中的外码编号是否存在于对应父表。',
    });
  }

  const orderBreakdown = {};
  for (const o of orders) {
    const items = orderItems.filter((i) => i.OrderID === o.OrderID);
    const hasUnitPrice = Boolean(bridgeTable && bridgeTable.columns.includes('UnitPrice'));
    const historicalTotal = items.reduce((s, i) => s + Number(i.Quantity) * Number(i.UnitPrice), 0);
    const currentPriceTotal = items.reduce(
      (s, i) => s + Number(i.Quantity) * Number(productMap.get(i.ProductID)?.CurrentPrice ?? i.UnitPrice),
      0
    );
    const effectiveTotal = hasUnitPrice ? historicalTotal : currentPriceTotal;
    const totalBoxes = items.reduce((s, i) => s + Number(i.Quantity), 0);
    const distinctProducts = new Set(items.map((i) => i.ProductID)).size;
    const distinctCoops = new Set(items.map((i) => productMap.get(i.ProductID)?.CoopID).filter(Boolean)).size;
    orderBreakdown[o.OrderID] = {
      orderId: o.OrderID,
      customerId: o.CustomerID,
      itemCount: items.length,
      distinctProducts,
      distinctCoops,
      totalBoxes,
      historicalTotal,
      currentPriceTotal,
      effectiveTotal,
      priceDrift: currentPriceTotal - historicalTotal,
    };
  }

  const p1Items = orderItems.filter((i) => i.ProductID === 'P1');
  const p1Metrics = {
    productId: 'P1',
    orderCount: new Set(p1Items.map((i) => i.OrderID)).size,
    totalBoxes: p1Items.reduce((s, i) => s + Number(i.Quantity), 0),
    distinctUnitPrices: uniqueList(p1Items.map((i) => Number(i.UnitPrice))),
  };

  const allOrdersHistoricalTotal = Object.values(orderBreakdown).reduce((s, x) => s + x.historicalTotal, 0);
  const allOrdersTotalBoxes = Object.values(orderBreakdown).reduce((s, x) => s + x.totalBoxes, 0);

  const ext = dataset.multiBatchShipmentExtension || DEFAULT_SAMPLE_DATA.multiBatchShipmentExtension;
  const batchSum = (ext.batches || []).reduce((s, b) => s + Number(b.shippedQty || 0), 0);
  const hasShipmentColumnInCore = Boolean(
    bridgeTable && bridgeTable.columns.some((c) => /shipment|batch/i.test(c))
  );
  if (hasShipmentColumnInCore) {
    warnings.push('检测到在 OrderItem 中加入了发货批次列：多批发货应单列为扩展表 Shipment/ShipmentItem，避免在核心明细表中产生重复列。');
  }

  const ok = errors.length === 0;
  return {
    ok,
    errors,
    warnings,
    metrics: {
      tableCount: schemas.length,
      validFkCount,
      bridgeTableName: bridgeTable ? bridgeTable.tableName : null,
      orderBreakdown,
      o0401: orderBreakdown.O0401 || null,
      o0402: orderBreakdown.O0402 || null,
      p1Metrics,
      allOrdersHistoricalTotal,
      allOrdersTotalBoxes,
      multiBatchBoundary: {
        inCoreSchema: false,
        orderedBoxes: ext.orderedBoxes,
        batchSum,
        note: '首期核心五表不存储分车发运批次（首车 3 箱 + 次车 2 箱 = 5 箱），需在交接说明中单列 Shipment/ShipmentItem 扩展建议并向仓库核实。',
      },
    },
  };
}

/**
 * AG14 统一单课实验逻辑工厂导出
 * @param {object} context - { manifest, heroId, runMode }
 */
export function createLessonLabLogic(context = {}) {
  const dataset = deepClone(context?.manifest?.lab?.config?.sampleData || DEFAULT_SAMPLE_DATA);

  function getInitialState() {
    const erModel = deepClone(INITIAL_BROKEN_ER_MODEL);
    const schemas = convertErToSchemas(erModel);
    return {
      erModel,
      schemas,
      predictionChoiceId: null,
      observedErrorCodes: [],
      lastValidation: null,
      businessImpactText: '',
      deliverableSubmitted: false,
      deliverableSummary: null,
      historyCount: 0,
    };
  }

  function compute(action, input = {}, state = getInitialState()) {
    const prevState = state ? deepClone(state) : getInitialState();
    prevState.historyCount = (prevState.historyCount || 0) + 1;

    if (action === 'reset') {
      const fresh = getInitialState();
      return {
        ok: true,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState: fresh,
        outputs: { schemas: fresh.schemas, reset: true },
        errors: [],
        evidencePatch: {},
        businessMessage: '已重置 E-R 图工作台至陈一航白板初始草图状态。',
        chatTriggerEvent: null,
      };
    }

    if (action === 'submit_prediction') {
      const choiceId = String(input?.choiceId || '').trim();
      const validChoices = new Set(['overflow_and_cross_col', 'single_table_works', 'put_qty_on_product']);
      if (!choiceId || !validChoices.has(choiceId)) {
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: prevState,
          outputs: {},
          errors: [{ code: 'ERR_INVALID_PREDICTION', message: '请先选择一项预测结论再继续操作。', hint: '结合 O0401 同时购买 2 种水果及可能加购第 3 种水果的场景做判断。' }],
          evidencePatch: {},
          businessMessage: '',
          chatTriggerEvent: null,
        };
      }
      prevState.predictionChoiceId = choiceId;
      const isRecommended = choiceId === 'overflow_and_cross_col';
      const feedback = isRecommended
        ? '判断准确！在 Orders 表硬塞重复列会在加购第 3 种水果时当场溢出，且跨列统计 P1 总销量极易漏算；数量和成交价属于“订单-商品”M:N 联系。'
        : '已记录你的初始假设！保留这份预测，稍后我们直接在实验台用 O0401 加购第 3 种水果和橙子涨价现场撞墙验证。';
      return {
        ok: true,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState: prevState,
        outputs: { choiceId, isRecommended, feedback },
        errors: [],
        evidencePatch: {
          e04_prediction_done: {
            choiceId,
            isRecommended,
            recordedAt: new Date().toISOString(),
          },
        },
        businessMessage: feedback,
        chatTriggerEvent: 'ACT_E04_PREDICTION_RECORDED',
      };
    }

    if (action === 'test_anti_pattern') {
      const presetKey = String(input?.presetId || 'repeat_columns');
      const preset = ANTI_PATTERN_PRESETS[presetKey];
      if (!preset) {
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: prevState,
          outputs: {},
          errors: [{ code: 'ERR_UNKNOWN_PRESET', message: `未知反例预设：${presetKey}`, hint: '可选 org_tree / repeat_columns / missing_unitprice / missing_composite_pk。' }],
          evidencePatch: {},
          businessMessage: '',
          chatTriggerEvent: null,
        };
      }
      return compute('convert_er', { erModel: deepClone(preset.erModel), customOrderItems: input?.customOrderItems, priceOverrides: input?.priceOverrides }, prevState);
    }

    if (action === 'edit_er' || action === 'convert_er' || action === 'validate_schema') {
      const nextEr = input?.erModel ? deepClone(input.erModel) : deepClone(prevState.erModel);

      // 支持局部增量编辑：修改单条联系基数/属性、修改某表主码或外码
      if (input?.relationshipPatch && Array.isArray(nextEr.relationships)) {
        const { id, ...patch } = input.relationshipPatch;
        const targetRel = nextEr.relationships.find((r) => r.id === id);
        if (targetRel) {
          Object.assign(targetRel, patch);
        } else if (id) {
          nextEr.relationships.push({ id, ...patch });
        }
      }
      if (input?.schemaOverride && input.schemaOverride.tableName) {
        nextEr.schemaOverrides = nextEr.schemaOverrides || {};
        nextEr.schemaOverrides[input.schemaOverride.tableName] = {
          ...(nextEr.schemaOverrides[input.schemaOverride.tableName] || {}),
          ...input.schemaOverride.patch,
        };
      }

      const schemas = convertErToSchemas(nextEr);
      const validation = validateSchemasAgainstDataset(nextEr, schemas, dataset, {
        customOrderItems: input?.customOrderItems,
        priceOverrides: input?.priceOverrides,
      });

      prevState.erModel = nextEr;
      prevState.schemas = schemas;
      prevState.lastValidation = validation;

      const evidencePatch = {};
      if (!validation.ok) {
        const newCodes = validation.errors.map((e) => e.code);
        prevState.observedErrorCodes = uniqueList([...(prevState.observedErrorCodes || []), ...newCodes]);
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: prevState,
          outputs: {
            schemas,
            metrics: validation.metrics,
            warnings: validation.warnings,
          },
          errors: validation.errors,
          evidencePatch: {
            e04_error_reproduced: {
              errorCodes: prevState.observedErrorCodes,
              firstError: validation.errors[0]?.message || '',
            },
          },
          businessMessage: `动态检验拦截（共 ${validation.errors.length} 项结构缺陷）：${validation.errors[0]?.message || ''}`,
          chatTriggerEvent: 'ACT_E04_ERROR_INTERCEPTED',
        };
      }

      // 通过全部动态检验
      evidencePatch.e04_er_convert_passed = {
        tableNames: schemas.map((s) => s.tableName),
        o0401HistoricalTotal: validation.metrics.o0401?.historicalTotal,
        o0401CurrentPriceTotal: validation.metrics.o0401?.currentPriceTotal,
        p1TotalBoxes: validation.metrics.p1Metrics?.totalBoxes,
        validFkCount: validation.metrics.validFkCount,
      };
      if ((prevState.observedErrorCodes || []).length > 0) {
        evidencePatch.e04_counterexample_fixed = {
          reproducedErrorCodes: [...prevState.observedErrorCodes],
          fixedToTables: schemas.map((s) => s.tableName),
          verifiedOneOrderMultiProd: true,
        };
      }

      const o41 = validation.metrics.o0401;
      const p1 = validation.metrics.p1Metrics;
      return {
        ok: true,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState: prevState,
        outputs: {
          schemas,
          metrics: validation.metrics,
          warnings: validation.warnings,
        },
        errors: [],
        evidencePatch,
        businessMessage: `五表关系模式校验通过！O0401 一单多品（${o41?.distinctProducts} 种水果，跨 ${o41?.distinctCoops} 家合作社）历史总额 ${o41?.historicalTotal} 元（区别于现价 ${o41?.currentPriceTotal} 元），P1 跨 ${p1?.orderCount} 单累计 ${p1?.totalBoxes} 箱。`,
        chatTriggerEvent: 'ACT_E04_SCHEMA_VERIFIED',
      };
    }

    if (action === 'submit_business_impact') {
      const text = String(input?.explanation || '').trim();
      const selectedPoints = Array.isArray(input?.selectedPoints) ? input.selectedPoints : [];
      const combined = `${text} ${selectedPoints.join(' ')}`;

      const hasHistoricalPrice = /(371|391|20|成交价|UnitPrice|历史价)/i.test(combined);
      const hasMultiProdOrOrder = /(一单多品|一品多单|OrderItem|多对多|M:N|8\s*箱|跨两家|跨社)/i.test(combined);
      const hasBoundary = /(多批发货|分车|Shipment|边界|3\s*箱|2\s*箱|仓库|扩展)/i.test(combined);

      const missing = [];
      if (!hasHistoricalPrice) missing.push('说明历史成交价 UnitPrice 冻结（O0401 371元 vs 现价 391元）');
      if (!hasMultiProdOrOrder) missing.push('说明 OrderItem 支撑一单多品与一品多单（P1 共 8 箱）');
      if (!hasBoundary) missing.push('单列多批发货（首车 3 箱 + 次车 2 箱）属于五表外扩展边界');

      if (missing.length > 0) {
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: prevState,
          outputs: { missingPoints: missing },
          errors: [
            {
              code: 'ERR_INCOMPLETE_BUSINESS_IMPACT',
              message: `业务影响解释尚缺 ${missing.length} 项要点：${missing.join('；')}。`,
              hint: '请结合 O0401 的 371 元对账、P1 两单共 8 箱，以及多批发货需另建 Shipment/向仓库核实补全说明。',
            },
          ],
          evidencePatch: {},
          businessMessage: '',
          chatTriggerEvent: null,
        };
      }

      prevState.businessImpactText = text || selectedPoints.join('；');
      return {
        ok: true,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState: prevState,
        outputs: { coveredAllRubricPoints: true },
        errors: [],
        evidencePatch: {
          e04_business_impact_explained: {
            summary: prevState.businessImpactText.slice(0, 240),
            hasHistoricalPrice,
            hasMultiProdOrOrder,
            hasBoundary,
          },
        },
        businessMessage: '业务影响与模型边界解释完整，可进入关系模式清单交接环节。',
        chatTriggerEvent: 'ACT_E04_IMPACT_EXPLAINED',
      };
    }

    if (action === 'submit_deliverable') {
      const evidence = input?.evidence || {};
      const requiredKeys = [
        'e04_prediction_done',
        'e04_er_convert_passed',
        'e04_counterexample_fixed',
        'e04_business_impact_explained',
      ];
      const missingKeys = requiredKeys.filter((k) => !evidence[k]);
      const boundaryIncluded = Boolean(input?.includeMultiBatchBoundary !== false);

      if (missingKeys.length > 0) {
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: prevState,
          outputs: { missingKeys },
          errors: [
            {
              code: 'ERR_MISSING_PREREQ_EVIDENCE',
              message: `尚有前置闭环证据未完成（${missingKeys.join(', ')}），无法提交关系模式交接单。`,
              hint: '请先完成预测、错误复现与修复、五表转换校验及业务影响解释。',
            },
          ],
          evidencePatch: {},
          businessMessage: '',
          chatTriggerEvent: null,
        };
      }

      if (!boundaryIncluded) {
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: prevState,
          outputs: {},
          errors: [
            {
              code: 'ERR_MISSING_BOUNDARY_NOTE',
              message: '交接回信未单列“多批发货（首车 3 箱 + 次车 2 箱）”边界说明，不能把核心五表包装成已覆盖物流分批。',
              hint: '勾选或写明多批发货需扩展 Shipment/ShipmentItem 并向仓库核实。',
            },
          ],
          evidencePatch: {},
          businessMessage: '',
          chatTriggerEvent: null,
        };
      }

      const summary = {
        targetRoleId: 'lu',
        tables: prevState.schemas.map((s) => s.notation),
        o0401HistoricalTotal: prevState.lastValidation?.metrics?.o0401?.historicalTotal ?? 371,
        p1TotalBoxes: prevState.lastValidation?.metrics?.p1Metrics?.totalBoxes ?? 8,
        multiBatchBoundaryNote: '多批发货（O0401 中 P1 首车 3 箱 + 次车 2 箱）不在首期五表核心范围内，单列为 Shipment/ShipmentItem 扩展建议并另向仓库核实。',
        submittedAt: new Date().toISOString(),
      };
      prevState.deliverableSubmitted = true;
      prevState.deliverableSummary = summary;

      return {
        ok: true,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState: prevState,
        outputs: { deliverable: summary },
        errors: [],
        evidencePatch: {
          e04_handover_submitted: summary,
        },
        businessMessage: '五表关系模式清单、同桌互检结论与多批发货边界说明已正式提交陆工验收！',
        chatTriggerEvent: 'ACT_E04_HANDOVER_DONE',
      };
    }

    if (
      action === 'plugin_compute' ||
      action === 'set_mn_bridge' ||
      action === 'set_deal_price_location' ||
      action === 'insert_sample_item' ||
      action === 'convert' ||
      action === 'add_entity'
    ) {
      return evaluatePluginResult(
        input?.toolId || 'db.er-mapper',
        action === 'plugin_compute' ? (input?.action || input?.pluginAction || 'convert') : action,
        input?.result || input,
        prevState
      );
    }

    return {
      ok: false,
      executionCategory: 'sandbox-compute',
      executionLabel: '沙盒实算',
      nextState: prevState,
      outputs: {},
      errors: [{ code: 'ERR_UNKNOWN_ACTION', message: `不支持的实验动作：${action}`, hint: '支持 submit_prediction / edit_er / convert_er / test_anti_pattern / submit_business_impact / submit_deliverable / plugin_compute / reset。' }],
      evidencePatch: {},
      businessMessage: '',
      chatTriggerEvent: null,
    };
  }

  /**
   * 对接公共插件（db.er-mapper）的真实结果回调判定：
   * 绝不放行错误反例或被动初始化；仅在真实触发错例拦截后修正并通过一单多品/主外键/价格冻结校验时写入对应证据键。
   */
  function evaluatePluginResult(toolId, pluginAction, rawPayload = {}, state = getInitialState()) {
    const prevState = state ? deepClone(state) : getInitialState();
    const res = rawPayload?.result && typeof rawPayload.result === 'object' ? rawPayload.result : rawPayload;
    const act = String(pluginAction || rawPayload?.action || 'convert');
    const warnings = Array.isArray(res?.warnings) ? res.warnings : [];
    const errs = Array.isArray(res?.errors) ? res.errors : [];
    const tables = Array.isArray(res?.tables) ? res.tables : [];
    const priceAudit = res?.priceAudit || null;

    const allIssues = [
      ...errs.map((e) => ({ code: e.code || 'ERR_PLUGIN_VALIDATION', message: e.message || String(e), hint: e.hint || '请按报错提示修正 E-R 模型或主外键约束。' })),
      ...warnings.map((w) => ({ code: w.code || 'ERR_PLUGIN_WARNING', message: w.message || String(w), hint: '请拆出独立关联表 OrderItem 并保持成交单价冻结。' })),
    ];

    // 检查是否存在未拆 M:N、价格漂移、外键/主键约束拒绝等真实错误
    if (res?.ok === false || allIssues.length > 0 || (priceAudit && Number(priceAudit.priceDistortion) !== 0)) {
      const codes = uniqueList(allIssues.map((x) => x.code));
      if (codes.length === 0) codes.push('ERR_MN_NOT_SPLIT');
      prevState.observedErrorCodes = uniqueList([...(prevState.observedErrorCodes || []), ...codes]);
      return {
        ok: false,
        executionCategory: res?.executionCategory || 'sandbox-compute',
        executionLabel: res?.executionLabel || '沙盒实算',
        nextState: prevState,
        outputs: {
          toolId,
          pluginAction: act,
          tables,
          ddl: res?.ddl || '',
          priceAudit,
          orderItems: res?.orderItems || [],
        },
        errors: allIssues.length > 0 ? allIssues : [{ code: codes[0], message: 'E-R 模型校验未通过，请修正后再试。', hint: '确认 M:N 已拆出 OrderItem 且成交价已冻结。' }],
        evidencePatch: {
          e04_error_reproduced: {
            source: 'db.er-mapper',
            pluginAction: act,
            errorCodes: prevState.observedErrorCodes,
            firstError: allIssues[0]?.message || '模型校验拦截',
          },
        },
        businessMessage: `动态检验拦截（${codes.join(', ')}）：${allIssues[0]?.message || '模型存在结构缺陷'}`,
        chatTriggerEvent: 'ACT_E04_ERROR_INTERCEPTED',
      };
    }

    // 校验转换后的表结构是否满足 E04 核心要求：>=5 张表，含 OrderItem 复合主码 (OrderID, ProductID) 与双外码
    const orderItemTbl = tables.find((t) => (t.name || t.tableName) === 'OrderItem');
    const cols = Array.isArray(orderItemTbl?.columns) ? orderItemTbl.columns : [];
    const pkNames = cols.filter((c) => c.isPk).map((c) => c.name);
    const fkNames = cols.filter((c) => c.isFk).map((c) => c.name);
    const hasCompositePk = pkNames.includes('OrderID') && pkNames.includes('ProductID');
    const hasBothFks = fkNames.includes('OrderID') && fkNames.includes('ProductID');
    const hasValidSchema = tables.length >= 5 && Boolean(orderItemTbl) && hasCompositePk && hasBothFks;

    if (!hasValidSchema) {
      prevState.observedErrorCodes = uniqueList([...(prevState.observedErrorCodes || []), 'ERR_MN_NOT_SPLIT']);
      return {
        ok: false,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState: prevState,
        outputs: { toolId, pluginAction: act, tables, ddl: res?.ddl || '', priceAudit },
        errors: [{ code: 'ERR_MN_NOT_SPLIT', message: '关系模式尚未包含带复合主码 (OrderID, ProductID) 与双外码的独立关联表 OrderItem。', hint: '启用 M:N 拆中间表 OrderItem 并验证一单多品。' }],
        evidencePatch: {},
        businessMessage: '当前模式尚未满足五表主外键规范，请拆出 OrderItem 并复核复合主码。',
        chatTriggerEvent: null,
      };
    }

    // 仅在用户主动操作（非初次挂载默认 convert）时写入通过证据，防止打开页面即自动通过
    const isInteractiveAction = act !== 'convert' && act !== 'init';
    const evidencePatch = {};
    if (isInteractiveAction) {
      evidencePatch.e04_er_convert_passed = {
        source: 'db.er-mapper',
        pluginAction: act,
        tableNames: tables.map((t) => t.name || t.tableName),
        compositePk: pkNames,
        foreignKeys: fkNames,
        priceAudit,
        orderItemCount: Array.isArray(res?.orderItems) ? res.orderItems.length : undefined,
      };
      if ((prevState.observedErrorCodes || []).length > 0) {
        evidencePatch.e04_counterexample_fixed = {
          source: 'db.er-mapper',
          reproducedErrorCodes: [...prevState.observedErrorCodes],
          fixedByAction: act,
          verifiedOneOrderMultiProd: true,
        };
      }
    }

    return {
      ok: true,
      executionCategory: res?.executionCategory || 'sandbox-compute',
      executionLabel: res?.executionLabel || '沙盒实算',
      nextState: prevState,
      outputs: {
        toolId,
        pluginAction: act,
        tables,
        ddl: res?.ddl || '',
        priceAudit,
        orderItems: res?.orderItems || [],
        inserted: res?.inserted || null,
      },
      errors: [],
      evidencePatch,
      businessMessage: isInteractiveAction
        ? `五表关系模式实算通过（动作：${act}），OrderItem 复合主码 (${pkNames.join(', ')}) 与双外码闭合，支持一单多品与历史成交价冻结。`
        : 'E-R 建模工作台已就绪，请动手切换反例或验证一单多品写入。',
      chatTriggerEvent: isInteractiveAction ? 'ACT_E04_SCHEMA_VERIFIED' : null,
    };
  }

  function getJumpInLabState(actId, currentState) {
    const base = currentState ? deepClone(currentState) : getInitialState();
    if (actId === 'act-1') {
      return getInitialState();
    }
    if (actId === 'act-2') {
      base.predictionChoiceId = base.predictionChoiceId || 'overflow_and_cross_col';
      return base;
    }
    if (actId === 'act-3') {
      base.predictionChoiceId = base.predictionChoiceId || 'overflow_and_cross_col';
      base.observedErrorCodes = uniqueList([...(base.observedErrorCodes || []), 'ERR_MN_NOT_SPLIT']);
      return base;
    }
    if (actId === 'act-4') {
      const std = deepClone(STANDARD_ER_MODEL);
      const schemas = convertErToSchemas(std);
      const validation = validateSchemasAgainstDataset(std, schemas, dataset);
      return {
        ...base,
        erModel: std,
        schemas,
        predictionChoiceId: 'overflow_and_cross_col',
        observedErrorCodes: uniqueList([...(base.observedErrorCodes || []), 'ERR_MN_NOT_SPLIT', 'ERR_REPEAT_COLUMNS']),
        lastValidation: validation,
      };
    }
    return base;
  }

  function validateEvidence(stepId, state, evidence = {}) {
    const map = {
      prediction: 'e04_prediction_done',
      coreAction: 'e04_er_convert_passed',
      reproducibleErrorAndFix: 'e04_counterexample_fixed',
      businessImpact: 'e04_business_impact_explained',
      deliverable: 'e04_handover_submitted',
    };
    const key = map[stepId] || stepId;
    if (evidence && evidence[key]) {
      return { passed: true, reason: `证据 ${key} 已核验通过` };
    }
    return { passed: false, reason: `缺少证据 ${key}` };
  }

  function destroy() {
    // 纯逻辑模块无常驻定时器或外部句柄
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
