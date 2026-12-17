/**
 * E14《模式分解》动态计算与校验引擎（纯 ESM，零 DOM 依赖，Node/浏览器双端兼容）
 * 口径：沙盒实算（sandbox-compute）——所有 Chase 无损连接矩阵、自然连接虚假元组、依赖保持投影闭包、3NF 合成与七表回连均按输入动态重算。
 */

const SEVEN_TABLES = {
  Cooperative: [
    { CoopID: 'COOP_A', CoopName: '桥头合作社', County: '黔阳县', ContactPhone: '0745-0000001' },
    { CoopID: 'COOP_B', CoopName: '青溪合作社', County: '麻阳县', ContactPhone: '0745-0000002' },
    { CoopID: 'COOP_C', CoopName: '山南合作社', County: '通道县', ContactPhone: '0745-0000003' },
  ],
  Category: [
    { CategoryID: 'FR', CategoryName: '鲜果' },
    { CategoryID: 'TE', CategoryName: '茶叶' },
    { CategoryID: 'ME', CategoryName: '生鲜肉品' },
  ],
  Product: [
    { ProductID: 'P1', ProductName: '黔阳冰糖橙', CoopID: 'COOP_A', CategoryID: 'FR', Origin: '黔阳', Price: 59, Stock: 40 },
    { ProductID: 'P2', ProductName: '湘西猕猴桃', CoopID: 'COOP_B', CategoryID: 'FR', Origin: '麻阳', Price: 39, Stock: 60 },
    { ProductID: 'P3', ProductName: '安化黑茶', CoopID: 'COOP_C', CategoryID: 'TE', Origin: '通道', Price: 88, Stock: 20 },
    { ProductID: 'P4', ProductName: '宁乡花猪肉', CoopID: 'COOP_B', CategoryID: 'ME', Origin: '麻阳', Price: 68, Stock: 35 },
  ],
  Customer: [
    { CustomerID: 'C1', Name: '陈明远', Phone: '00000000001', Address: '麓山路 18 号', City: '长沙市' },
    { CustomerID: 'C2', Name: '陈志强', Phone: '00000000002', Address: '芙蓉路 28 号', City: '株洲市' },
    { CustomerID: 'C3', Name: '李梅', Phone: '00000000003', Address: '样例路 3 号', City: '湘潭市' },
  ],
  Orders: [
    { OrderID: 'O1401', CustomerID: 'C1', OrderTime: '2026-10-08 10:00:00', Status: '已支付' },
    { OrderID: 'O1402', CustomerID: 'C2', OrderTime: '2026-10-09 11:30:00', Status: '已支付' },
  ],
  OrderItem: [
    { OrderID: 'O1401', ProductID: 'P1', Quantity: 2, UnitPrice: 55 },
    { OrderID: 'O1401', ProductID: 'P2', Quantity: 1, UnitPrice: 39 },
    { OrderID: 'O1402', ProductID: 'P3', Quantity: 1, UnitPrice: 88 },
  ],
  SettlementLog: [
    { LogID: 1, OrderID: 'O1401', CoopID: 'COOP_A', LogType: '成交', Amount: 110, LoggedAt: '2026-10-08 10:00:00' },
    { LogID: 2, OrderID: 'O1401', CoopID: 'COOP_B', LogType: '成交', Amount: 39, LoggedAt: '2026-10-08 10:00:00' },
    { LogID: 3, OrderID: 'O1402', CoopID: 'COOP_C', LogType: '成交', Amount: 88, LoggedAt: '2026-10-09 11:30:00' },
  ],
};

const WIDE_ATTRS = [
  'OrderID', 'ProductID', 'Quantity', 'UnitPrice',
  'CustomerID', 'OrderTime', 'Status',
  'Name', 'Phone', 'Address', 'City',
  'ProductName', 'CoopID', 'CategoryID', 'Origin', 'Price', 'Stock',
  'CategoryName', 'CoopName', 'County', 'ContactPhone',
];

const WIDE_FDS = [
  { id: 'FD1', lhs: ['OrderID', 'ProductID'], rhs: ['Quantity', 'UnitPrice'] },
  { id: 'FD2', lhs: ['OrderID'], rhs: ['CustomerID', 'OrderTime', 'Status'] },
  { id: 'FD3', lhs: ['CustomerID'], rhs: ['Name', 'Phone', 'Address', 'City'] },
  { id: 'FD4', lhs: ['ProductID'], rhs: ['ProductName', 'CoopID', 'CategoryID', 'Origin', 'Price', 'Stock'] },
  { id: 'FD5', lhs: ['CategoryID'], rhs: ['CategoryName'] },
  { id: 'FD6', lhs: ['CoopID'], rhs: ['CoopName', 'County', 'ContactPhone'] },
];

const SEVEN_TABLE_CORE_SUBSCHEMAS = [
  ['OrderID', 'ProductID', 'Quantity', 'UnitPrice'],
  ['OrderID', 'CustomerID', 'OrderTime', 'Status'],
  ['CustomerID', 'Name', 'Phone', 'Address', 'City'],
  ['ProductID', 'ProductName', 'CoopID', 'CategoryID', 'Origin', 'Price', 'Stock'],
  ['CategoryID', 'CategoryName'],
  ['CoopID', 'CoopName', 'County', 'ContactPhone'],
];

const PRESETS = {
  lossy_category_split: {
    name: '有损反例：按非码属性 CategoryName 拆表',
    attributes: ['OrderID', 'CoopID', 'CategoryName'],
    fds: [
      { id: 'FD-L1', lhs: ['OrderID'], rhs: ['CoopID'] },
      { id: 'FD-L2', lhs: ['CoopID'], rhs: ['CategoryName'] },
    ],
    subSchemas: [
      ['OrderID', 'CategoryName'],
      ['CoopID', 'CategoryName'],
    ],
    sampleRows: [
      { OrderID: 'O1401', CoopID: 'COOP_A', CategoryName: '鲜果' },
      { OrderID: 'O1402', CoopID: 'COOP_B', CategoryName: '鲜果' },
    ],
  },
  lossless_coop_split: {
    name: '无损修正：以超码公共属性 CoopID 作为连接锚点',
    attributes: ['OrderID', 'CoopID', 'CategoryName'],
    fds: [
      { id: 'FD-L1', lhs: ['OrderID'], rhs: ['CoopID'] },
      { id: 'FD-L2', lhs: ['CoopID'], rhs: ['CategoryName'] },
    ],
    subSchemas: [
      ['OrderID', 'CoopID'],
      ['CoopID', 'CategoryName'],
    ],
    sampleRows: [
      { OrderID: 'O1401', CoopID: 'COOP_A', CategoryName: '鲜果' },
      { OrderID: 'O1402', CoopID: 'COOP_B', CategoryName: '鲜果' },
    ],
  },
  seven_table_core: {
    name: '湘农鲜达完整七表（六张业务基础表 + SettlementLog）',
    attributes: WIDE_ATTRS,
    fds: WIDE_FDS,
    subSchemas: SEVEN_TABLE_CORE_SUBSCHEMAS,
    sampleRows: null,
  },
  ship_rule_bcnf: {
    name: 'K058 反例：ShipRule 硬拆 BCNF（无损但丢失函数依赖）',
    attributes: ['County', 'CoopID', 'WarehouseCode'],
    fds: [
      { id: 'FD-S1', lhs: ['CoopID'], rhs: ['County'] },
      { id: 'FD-S2', lhs: ['County', 'WarehouseCode'], rhs: ['CoopID'] },
    ],
    subSchemas: [
      ['CoopID', 'County'],
      ['CoopID', 'WarehouseCode'],
    ],
    sampleRows: null,
  },
};

function unique(arr) {
  return [...new Set(arr)];
}

export function computeClosure(attrs, fds) {
  const closure = new Set(attrs);
  let changed = true;
  while (changed) {
    changed = false;
    for (const fd of fds) {
      if (fd.lhs.length > 0 && fd.lhs.every((a) => closure.has(a))) {
        for (const r of fd.rhs) {
          if (!closure.has(r)) {
            closure.add(r);
            changed = true;
          }
        }
      }
    }
  }
  return closure;
}

export function project(rows, cols) {
  const seen = new Set();
  const out = [];
  for (const r of rows) {
    const obj = {};
    for (const c of cols) obj[c] = r[c];
    const key = JSON.stringify(obj);
    if (!seen.has(key)) {
      seen.add(key);
      out.push(obj);
    }
  }
  return out;
}

export function naturalJoin(left, right) {
  if (!left.length || !right.length) return [];
  const leftCols = Object.keys(left[0]);
  const rightCols = Object.keys(right[0]);
  const common = leftCols.filter((c) => rightCols.includes(c));
  const out = [];
  for (const l of left) {
    for (const r of right) {
      if (common.every((c) => l[c] === r[c])) {
        out.push({ ...l, ...r });
      }
    }
  }
  return out;
}

/**
 * 多元无损连接 Chase 表格算法（附带二元交集定理说明）
 */
export function runChaseAlgorithm(allAttrs, subSchemas, fds) {
  const U = unique(allAttrs);
  const attrIdx = new Map(U.map((a, j) => [a, j]));
  const table = subSchemas.map((cols, i) =>
    U.map((attr, j) => (cols.includes(attr) ? `a_${j}` : `b_${i}_${j}`))
  );
  const initialMatrix = table.map((row) => [...row]);
  const steps = [];

  let changed = true;
  while (changed) {
    changed = false;
    for (const fd of fds) {
      const lhsIndices = fd.lhs.map((a) => attrIdx.get(a)).filter((idx) => idx !== undefined);
      const rhsIndices = fd.rhs.map((a) => attrIdx.get(a)).filter((idx) => idx !== undefined);
      if (lhsIndices.length !== fd.lhs.length) continue;

      for (let i = 0; i < table.length; i++) {
        for (let k = i + 1; k < table.length; k++) {
          if (lhsIndices.every((idx) => table[i][idx] === table[k][idx])) {
            for (const rIdx of rhsIndices) {
              const v1 = table[i][rIdx];
              const v2 = table[k][rIdx];
              if (v1 !== v2) {
                const target = v1.startsWith('a_') ? v1 : v2.startsWith('a_') ? v2 : v1;
                table[i][rIdx] = target;
                table[k][rIdx] = target;
                changed = true;
                steps.push({
                  fd: `${fd.lhs.join(',')} -> ${fd.rhs.join(',')}`,
                  rows: [i, k],
                  attr: U[rIdx],
                  unifiedTo: target,
                });
              }
            }
          }
        }
      }
    }
  }

  const winningRowIndex = table.findIndex((row) => row.every((cell) => cell.startsWith('a_')));
  const isLossless = winningRowIndex !== -1;

  // 二元分解补充交集定理诊断
  let binaryCheck = null;
  if (subSchemas.length === 2) {
    const [r1, r2] = subSchemas;
    const inter = r1.filter((a) => r2.includes(a));
    const cl = computeClosure(inter, fds);
    const determinesR1 = r1.every((a) => cl.has(a));
    const determinesR2 = r2.every((a) => cl.has(a));
    binaryCheck = {
      intersection: inter,
      intersectionClosure: [...cl],
      determinesR1,
      determinesR2,
      passesIntersectionTheorem: inter.length > 0 && (determinesR1 || determinesR2),
    };
  }

  return {
    isLossless,
    winningRowIndex,
    initialMatrix,
    finalMatrix: table,
    steps,
    binaryCheck,
  };
}

/**
 * 通用多项式时间依赖保持算法（检验每条 X -> Y ∈ F 是否可由 ∪ π_Ri(F) 推出）
 */
export function checkDependencyPreservation(subSchemas, fds) {
  const details = [];
  const lostFds = [];
  const preservedFds = [];

  for (const fd of fds) {
    const result = new Set(fd.lhs);
    let changed = true;
    while (changed) {
      changed = false;
      for (const ri of subSchemas) {
        const riSet = new Set(ri);
        const inter = [...result].filter((a) => riSet.has(a));
        if (inter.length === 0) continue;
        const cl = computeClosure(inter, fds);
        for (const attr of cl) {
          if (riSet.has(attr) && !result.has(attr)) {
            result.add(attr);
            changed = true;
          }
        }
      }
    }

    const preserved = fd.rhs.every((a) => result.has(a));
    const directSingleSub = subSchemas.some(
      (ri) => fd.lhs.every((a) => ri.includes(a)) && fd.rhs.every((a) => ri.includes(a))
    );
    const label = `${fd.lhs.join(', ')} -> ${fd.rhs.join(', ')}`;
    const entry = { id: fd.id || label, label, preserved, directSingleSub };
    details.push(entry);
    if (preserved) preservedFds.push(label);
    else lostFds.push(label);
  }

  return {
    preservesDependencies: lostFds.length === 0,
    preservedFds,
    lostFds,
    details,
  };
}

/**
 * 3NF 合成算法（最小依赖集 → 按左部归并 → 补全候选码子关系）
 */
export function synthesize3NF(allAttrs, fds) {
  const U = unique(allAttrs);
  // 1) 展开右部为单属性并去冗余
  let atomicFds = [];
  for (const fd of fds) {
    for (const r of fd.rhs) {
      if (!fd.lhs.includes(r)) {
        atomicFds.push({ lhs: unique(fd.lhs), rhs: [r] });
      }
    }
  }
  // 2) 消除左部冗余属性
  atomicFds = atomicFds.map((fd) => {
    let lhs = [...fd.lhs];
    for (const a of [...lhs]) {
      if (lhs.length <= 1) break;
      const reduced = lhs.filter((x) => x !== a);
      if (computeClosure(reduced, atomicFds).has(fd.rhs[0])) {
        lhs = reduced;
      }
    }
    return { lhs, rhs: fd.rhs };
  });
  // 3) 消除冗余 FD
  const minimalFds = [];
  for (let i = 0; i < atomicFds.length; i++) {
    const others = [...minimalFds, ...atomicFds.slice(i + 1)];
    const cl = computeClosure(atomicFds[i].lhs, others);
    if (!cl.has(atomicFds[i].rhs[0])) {
      minimalFds.push(atomicFds[i]);
    }
  }
  // 4) 按相同左部归并为子关系
  const grouped = new Map();
  for (const fd of minimalFds) {
    const key = [...fd.lhs].sort().join('|');
    if (!grouped.has(key)) grouped.set(key, new Set(fd.lhs));
    grouped.get(key).add(fd.rhs[0]);
  }
  let subSchemas = [...grouped.values()].map((s) => [...s]);
  // 移除被其他子关系完全包含的子关系
  subSchemas = subSchemas.filter(
    (s, i) => !subSchemas.some((other, j) => i !== j && s.every((a) => other.includes(a)))
  );
  // 5) 检查是否有子关系包含一个候选码（求一个极小候选码）
  let candidateKey = [...U];
  for (const a of [...U]) {
    const reduced = candidateKey.filter((x) => x !== a);
    if (reduced.length > 0 && U.every((u) => computeClosure(reduced, minimalFds).has(u))) {
      candidateKey = reduced;
    }
  }
  const hasKey = subSchemas.some((s) => candidateKey.every((k) => s.includes(k)));
  if (!hasKey) {
    subSchemas.push(candidateKey);
  }

  const chase = runChaseAlgorithm(U, subSchemas, fds);
  const dep = checkDependencyPreservation(subSchemas, fds);
  return {
    minimalFds,
    candidateKey,
    subSchemas,
    isLossless: chase.isLossless,
    preservesDependencies: dep.preservesDependencies,
  };
}

/**
 * 统一工厂导出（符合 LESSON_CONTRACT_V1 §3）
 */
export function createLessonLabLogic(context = {}) {
  const _manifest = context.manifest || {};

  return {
    getInitialState() {
      return {
        predictionChoice: null,
        spuriousReproduced: false,
        losslessFixed: false,
        chaseVerified: false,
        rejoinVerified: false,
        deliverableSubmitted: false,
        lastDecompositionResult: null,
      };
    },

    compute(action, input = {}, state = {}) {
      if (action === 'plugin_compute') {
        return this.evaluatePluginResult(input, state);
      }
      const nextState = { ...state };

      // 1) 记录课前预测
      if (action === 'record_prediction') {
        const choiceId = String(input.choiceId || '');
        if (!choiceId) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {},
            errors: [{ code: 'E14_EMPTY_PREDICTION', message: '请先选择行数预测选项', hint: '预测 2 行样本拆表后自然连接会输出几行' }],
            evidencePatch: {},
            businessMessage: '',
            chatTriggerEvent: null,
          };
        }
        nextState.predictionChoice = choiceId;
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: { choiceId },
          errors: [],
          evidencePatch: {
            e14_prediction_recorded: { choiceId, recordedAt: new Date().toISOString() },
          },
          businessMessage: `已记录行数预测（${choiceId}），进入拆表回连验算台实测自然连接与 Chase 检验。`,
          chatTriggerEvent: null,
        };
      }

      // 2) 模式分解检验（Chase 无损 + 依赖保持 + 样本自然连接虚假元组；兼容 db.fd-norm 插件动作名 check_decomp）
      if (action === 'test_lossless_decomposition' || action === 'check_decomp') {
        const mappedPresetId = input.presetId
          || (action === 'check_decomp' && !Array.isArray(input.fragments)
            ? (input.mode === 'lossy' ? 'lossy_category_split' : 'lossless_coop_split')
            : null);
        const preset = mappedPresetId ? PRESETS[mappedPresetId] : null;
        const rawSubSchemas = Array.isArray(input.subSchemas)
          ? input.subSchemas
          : Array.isArray(input.fragments)
            ? input.fragments.map((f) => (Array.isArray(f) ? f : f.attrs || []))
            : preset?.subSchemas || PRESETS.lossy_category_split.subSchemas;
        const attributes = Array.isArray(input.attributes)
          ? input.attributes
          : preset?.attributes || unique(rawSubSchemas.flat());
        const fds = Array.isArray(input.fds) ? input.fds : preset?.fds || PRESETS.lossy_category_split.fds;
        const subSchemas = rawSubSchemas;
        const sampleRows = input.sampleRows !== undefined
          ? input.sampleRows
          : input.baseRows !== undefined
            ? input.baseRows
            : preset?.sampleRows || null;

        // 校验子模式覆盖全部属性
        const covered = new Set(subSchemas.flat());
        const uncovered = attributes.filter((a) => !covered.has(a));
        if (uncovered.length > 0) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: { uncovered },
            errors: [{
              code: 'E14_ATTRS_MISSING',
              message: `分解方案遗漏了原模式属性：${uncovered.join(', ')}`,
              hint: '模式分解必须满足 ∪Ri = U，不能丢列！',
            }],
            evidencePatch: {},
            businessMessage: `拆表遗漏属性 ${uncovered.join(', ')}，无法构成合法分解。`,
            chatTriggerEvent: null,
          };
        }

        const chase = runChaseAlgorithm(attributes, subSchemas, fds);
        const dep = checkDependencyPreservation(subSchemas, fds);

        let joinedRows = null;
        let spuriousTuples = [];
        if (Array.isArray(sampleRows) && sampleRows.length > 0) {
          const projections = subSchemas.map((cols) => project(sampleRows, cols));
          joinedRows = projections.reduce((acc, cur) => (acc === null ? cur : naturalJoin(acc, cur)), null) || [];
          const origKeySet = new Set(sampleRows.map((r) => attributes.map((a) => String(r[a])).join('|')));
          spuriousTuples = joinedRows.filter((r) => !origKeySet.has(attributes.map((a) => String(r[a])).join('|')));
        }

        const outputs = {
          presetId: input.presetId || 'custom',
          subSchemas,
          chase,
          dependencyPreservation: dep,
          originalRowCount: sampleRows ? sampleRows.length : null,
          joinedRowCount: joinedRows ? joinedRows.length : null,
          joinedRows,
          spuriousCount: spuriousTuples.length,
          spuriousTuples,
        };
        nextState.lastDecompositionResult = outputs;

        // 有损分解拦截（并展示虚假元组）
        if (!chase.isLossless || spuriousTuples.length > 0) {
          nextState.spuriousReproduced = true;
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs,
            errors: [{
              code: 'E14_LOSSY_SPURIOUS_TUPLES',
              message: `有损分解警告！Chase 矩阵无全 a_j 行${spuriousTuples.length > 0 ? `，样本自然连接由 ${sampleRows.length} 行膨胀为 ${joinedRows.length} 行，凭空产生 ${spuriousTuples.length} 条虚假元组` : ''}。`,
              hint: '公共属性必须函数决定至少一个子模式（成为超码），请调整分解方案后重新验证。',
            }],
            evidencePatch: {},
            businessMessage: `复现有损分解反例：产生 ${spuriousTuples.length} 条虚假元组，公共属性不是超码！`,
            chatTriggerEvent: 'e14:spurious_reproduced',
          };
        }

        // 无损但丢依赖拦截（如 ShipRule 硬拆 BCNF）
        if (!dep.preservesDependencies) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs,
            errors: [{
              code: 'E14_DEPENDENCY_LOST',
              message: `该分解虽满足无损连接，但丢失了关键函数依赖：${dep.lostFds.join('；')}！`,
              hint: '如需同时兼顾无损连接与依赖保持，请使用 3NF 合成算法而非硬拆 BCNF。',
            }],
            evidencePatch: {},
            businessMessage: `无损但丢依赖：丢失 ${dep.lostFds.join('、')}。`,
            chatTriggerEvent: null,
          };
        }

        // 无损且保持全部依赖
        const evidencePatch = {};
        if (nextState.spuriousReproduced && sampleRows) {
          nextState.losslessFixed = true;
          evidencePatch.e14_error_spurious_and_fix = {
            reproducedSpurious: true,
            fixedSubSchemas: subSchemas,
            spuriousCount: 0,
            isLossless: true,
          };
        }
        nextState.chaseVerified = true;
        evidencePatch.e14_core_chase_and_dep = {
          presetId: input.presetId || 'custom',
          subSchemaCount: subSchemas.length,
          isLossless: true,
          preservesDependencies: true,
          preservedFdCount: dep.preservedFds.length,
        };

        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs,
          errors: [],
          evidencePatch,
          businessMessage: `验证通过！Chase 判定严格无损连接（第 ${chase.winningRowIndex + 1} 行全为 a_j），保持全部 ${dep.preservedFds.length} 组函数依赖${sampleRows ? `，自然连接严格还原 ${joinedRows.length} 行且零虚假元组` : ''}。`,
          chatTriggerEvent: null,
        };
      }

      // 3) 完整七表自然连接回拼与 O1401 149 元 vs 157 元核算
      if (action === 'rejoin_seven_tables') {
        const includeUnitPrice = input.includeUnitPriceInOrderItem !== false;
        const orderId = input.orderId || 'O1401';
        const st = SEVEN_TABLES;

        const rejoined = naturalJoin(
          naturalJoin(
            naturalJoin(
              naturalJoin(
                naturalJoin(st.OrderItem, st.Orders),
                st.Customer
              ),
              st.Product
            ),
            st.Category
          ),
          st.Cooperative
        );

        const targetRows = rejoined.filter((r) => r.OrderID === orderId);
        const historicalTotal = targetRows.reduce((s, r) => s + r.Quantity * r.UnitPrice, 0);
        const computedTotal = includeUnitPrice
          ? historicalTotal
          : targetRows.reduce((s, r) => s + r.Quantity * r.Price, 0);
        const settlementSum = st.SettlementLog
          .filter((l) => l.OrderID === orderId)
          .reduce((s, l) => s + l.Amount, 0);
        const drift = computedTotal - settlementSum;

        const outputs = {
          orderId,
          tableCount: Object.keys(st).length,
          rejoinedTotalRows: rejoined.length,
          targetOrderRows: targetRows.length,
          historicalTotal,
          computedTotal,
          settlementSum,
          drift,
          includeUnitPrice,
        };

        if (!includeUnitPrice || drift !== 0) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs,
            errors: [{
              code: 'E14_UNIT_PRICE_FD_LOST',
              message: `丢失 (OrderID, ProductID)→UnitPrice 后按今日现价回连，${orderId} 总额变为 ${computedTotal} 元，与 SettlementLog（${settlementSum} 元）偏差 +${drift} 元！`,
              hint: '必须保留 OrderItem.UnitPrice 以保持历史成交价函数依赖。',
            }],
            evidencePatch: {},
            businessMessage: `对账失败：${orderId} 误算为 ${computedTotal} 元，偏离结算日志 ${drift} 元！`,
            chatTriggerEvent: null,
          };
        }

        nextState.rejoinVerified = true;
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs,
          errors: [],
          evidencePatch: {
            e14_business_impact_149: {
              orderId,
              computedTotal,
              settlementSum,
              drift: 0,
              tableCount: 7,
            },
          },
          businessMessage: `七表回连对账闭环！${orderId} 还原 ${targetRows.length} 行明细，历史总额 ${computedTotal} 元 = SettlementLog(${settlementSum} 元)，零虚假元组、零价差。`,
          chatTriggerEvent: null,
        };
      }

      // 4) 动态运行 3NF 合成算法
      if (action === 'synthesize_3nf') {
        const attrs = Array.isArray(input.attributes) ? input.attributes : WIDE_ATTRS;
        const fds = Array.isArray(input.fds) ? input.fds : WIDE_FDS;
        const synth = synthesize3NF(attrs, fds);
        return {
          ok: synth.isLossless && synth.preservesDependencies,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: synth,
          errors: [],
          evidencePatch: {},
          businessMessage: `3NF 合成算法生成 ${synth.subSchemas.length} 张核心子表（候选码：${synth.candidateKey.join(', ')}），无损=${synth.isLossless}，依赖保持=${synth.preservesDependencies}。`,
          chatTriggerEvent: null,
        };
      }

      // 5) 双人联合署名定稿交付（严格白名单校验；同时支持 runtime.submitDeliverable({ summary })）
      if (action === 'submit_deliverable') {
        const hasOptionId = input.optionId !== undefined;
        const optionId = hasOptionId ? String(input.optionId || '').trim() : 'reply-e14-signoff';
        const summaryNote = String(input.summary || input.summaryNote || '').trim();
        if (hasOptionId ? optionId !== 'reply-e14-signoff' : summaryNote.length < 4) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: { optionId },
            errors: [{
              code: 'E14_SIGNOFF_REJECTED',
              message: '陆工退回定稿单：按 CategoryName 拆表有损且删 UnitPrice 破坏 149 元账目。',
              hint: '请提交经 Chase 无损与依赖保持验证的完整七表定稿方案。',
            }],
            evidencePatch: {},
            businessMessage: '定稿回信被退回，请修正后重新署名提交。',
            chatTriggerEvent: null,
          };
        }
        nextState.deliverableSubmitted = true;
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: { optionId, signedOffTables: Object.keys(SEVEN_TABLES), nextEpisode: 'E15' },
          errors: [],
          evidencePatch: {
            e14_deliverable_signoff: {
              optionId,
              tableCount: 7,
              outOfScope: '多批发货仍属七表之外扩展',
              submittedAt: new Date().toISOString(),
            },
          },
          businessMessage: '湘农鲜达完整七表正式联合署名定稿，已交接 E15 开启第三幕月报统计。',
          chatTriggerEvent: 'e14:signoff_done',
        };
      }

      return {
        ok: false,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState,
        outputs: {},
        errors: [{ code: 'E14_UNKNOWN_ACTION', message: `未知动作: ${action}`, hint: '支持 test_lossless_decomposition / rejoin_seven_tables / synthesize_3nf' }],
        evidencePatch: {},
        businessMessage: '',
        chatTriggerEvent: null,
      };
    },

    evaluatePluginResult(payload = {}, state = {}) {
      const act = payload.pluginAction || payload.action || '';
      const rawInput = payload.input ? { ...payload, ...payload.input } : payload;
      const pluginRes = payload.pluginResult || payload.result || {};
      if (act === 'check_decomp' || act === 'test_lossless_decomposition') {
        return this.compute('check_decomp', rawInput, state);
      }
      if (act === 'rejoin_seven_tables') {
        return this.compute('rejoin_seven_tables', rawInput, state);
      }
      if (act === 'synthesize_3nf') {
        return this.compute('synthesize_3nf', rawInput, state);
      }
      return {
        ok: pluginRes.ok !== false,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState: { ...state },
        outputs: pluginRes,
        errors: Array.isArray(pluginRes.errors) ? pluginRes.errors : [],
        evidencePatch: {},
        businessMessage: pluginRes.summary || '',
        chatTriggerEvent: null,
      };
    },

    getJumpInLabState(actId, currentState = {}) {
      const base = { ...this.getInitialState(), ...currentState };
      if (actId === 'act-2') return { ...base, predictionChoice: base.predictionChoice || 'pred-4-spurious' };
      if (actId === 'act-3') return { ...base, predictionChoice: base.predictionChoice || 'pred-4-spurious', spuriousReproduced: true, losslessFixed: true };
      if (actId === 'act-4') return { ...base, predictionChoice: base.predictionChoice || 'pred-4-spurious', spuriousReproduced: true, losslessFixed: true, chaseVerified: true, rejoinVerified: true };
      return base;
    },

    validateEvidence(stepId, _state, evidence = {}) {
      const map = {
        prediction: 'e14_prediction_recorded',
        coreAction: 'e14_core_chase_and_dep',
        reproducibleErrorAndFix: 'e14_error_spurious_and_fix',
        businessImpact: 'e14_business_impact_149',
        deliverable: 'e14_deliverable_signoff',
      };
      const key = map[stepId] || stepId;
      const passed = Boolean(evidence && evidence[key]);
      return { passed, reason: passed ? '已具备有效证据' : `缺少步骤证据 ${key}` };
    },

    destroy() {},
  };
}

export default createLessonLabLogic;
