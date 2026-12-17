/**
 * E13《范式与候选码》动态计算与校验引擎（纯 ESM，零 DOM 依赖，Node/浏览器双端兼容）
 * 口径：沙盒实算（sandbox-compute）——所有闭包 X+、候选码枚举、1NF/2NF/3NF/BCNF 判定及异常行数均按输入动态重算。
 */

const DEFAULT_SCHEMAS = {
  raw_order_sheet: {
    name: 'RawOrderSheet（原始订单宽表 · 1NF）',
    is1NF: true,
    attributes: [
      'OrderID', 'ProductID', 'OrderTime', 'CustomerID', 'CustomerName', 'CustomerPhone',
      'ProductName', 'CategoryID', 'CategoryName', 'CoopID', 'CoopName', 'CoopPhone',
      'Quantity', 'UnitPrice',
    ],
    fds: [
      { id: 'FD1', lhs: ['OrderID', 'ProductID'], rhs: ['Quantity', 'UnitPrice'] },
      { id: 'FD2', lhs: ['OrderID'], rhs: ['OrderTime', 'CustomerID'] },
      { id: 'FD3', lhs: ['CustomerID'], rhs: ['CustomerName', 'CustomerPhone'] },
      { id: 'FD4', lhs: ['ProductID'], rhs: ['ProductName', 'CategoryID', 'CoopID'] },
      { id: 'FD5', lhs: ['CategoryID'], rhs: ['CategoryName'] },
      { id: 'FD6', lhs: ['CoopID'], rhs: ['CoopName', 'CoopPhone'] },
    ],
  },
  order_with_customer_2nf: {
    name: 'OrderWithCustomer（2NF 中间态订单表）',
    is1NF: true,
    attributes: ['OrderID', 'OrderTime', 'CustomerID', 'CustomerName', 'CustomerPhone'],
    fds: [
      { id: 'FD2', lhs: ['OrderID'], rhs: ['OrderTime', 'CustomerID'] },
      { id: 'FD3', lhs: ['CustomerID'], rhs: ['CustomerName', 'CustomerPhone'] },
    ],
  },
  order_item_3nf: {
    name: 'OrderItem（3NF/BCNF 订单明细表）',
    is1NF: true,
    attributes: ['OrderID', 'ProductID', 'Quantity', 'UnitPrice'],
    fds: [
      { id: 'FD1', lhs: ['OrderID', 'ProductID'], rhs: ['Quantity', 'UnitPrice'] },
    ],
  },
  coop_warehouse_dispatch: {
    name: 'CoopWarehouseDispatch（湘农冷链专仓分配表 · 3NF 非 BCNF 反例）',
    is1NF: true,
    attributes: ['County', 'CategoryID', 'WarehouseID'],
    fds: [
      { id: 'FD-A', lhs: ['County', 'CategoryID'], rhs: ['WarehouseID'] },
      { id: 'FD-B', lhs: ['WarehouseID'], rhs: ['CategoryID'] },
    ],
  },
};

const DEFAULT_CURRENT_PRICES = { P1: 59, P2: 39, P4: 68 };

const DEFAULT_RAW_ROWS = [
  { OrderID: 'O1301', ProductID: 'P1', CustomerID: 'C1', CoopID: 'COOP_A', CoopPhone: '0745-0000001', Quantity: 2, UnitPrice: 55 },
  { OrderID: 'O1301', ProductID: 'P2', CustomerID: 'C1', CoopID: 'COOP_B', CoopPhone: '0745-0000011', Quantity: 1, UnitPrice: 39 },
  { OrderID: 'O1302', ProductID: 'P1', CustomerID: 'C2', CoopID: 'COOP_A', CoopPhone: '0745-0000001', Quantity: 1, UnitPrice: 59 },
  { OrderID: 'O1303', ProductID: 'P1', CustomerID: 'C3', CoopID: 'COOP_A', CoopPhone: '0745-0000002', Quantity: 3, UnitPrice: 59 },
  { OrderID: 'O1304', ProductID: 'P1', CustomerID: 'C1', CoopID: 'COOP_A', CoopPhone: '0745-0000002', Quantity: 1, UnitPrice: 59 },
  { OrderID: 'O1305', ProductID: 'P1', CustomerID: 'C2', CoopID: 'COOP_A', CoopPhone: '0745-0000003', Quantity: 2, UnitPrice: 59 },
  { OrderID: 'O1306', ProductID: 'P1', CustomerID: 'C3', CoopID: 'COOP_A', CoopPhone: '0745-0000003', Quantity: 1, UnitPrice: 59 },
  { OrderID: 'O1307', ProductID: 'P1', CustomerID: 'C1', CoopID: 'COOP_A', CoopPhone: '0745-0000001', Quantity: 4, UnitPrice: 55 },
  { OrderID: 'O1308', ProductID: 'P1', CustomerID: 'C1', CoopID: 'COOP_A', CoopPhone: '0745-0000002', Quantity: 2, UnitPrice: 55 },
  { OrderID: 'O1308', ProductID: 'P4', CustomerID: 'C1', CoopID: 'COOP_C', CoopPhone: '0745-0000021', Quantity: 1, UnitPrice: 68 },
];

function unique(arr) {
  return [...new Set(arr)];
}

function normalizeFds(fds = []) {
  return fds.map((fd, idx) => ({
    id: fd.id || `FD${idx + 1}`,
    lhs: unique((fd.lhs || []).map(String)),
    rhs: unique((fd.rhs || []).map(String)),
  }));
}

/**
 * 动态计算属性集闭包 X+（Armstrong 公理推导）
 */
export function computeClosure(targetAttrs, fds, allAttributes = []) {
  const closure = new Set(unique(targetAttrs.map(String)));
  const steps = [];
  const normFds = normalizeFds(fds);
  let changed = true;

  while (changed) {
    changed = false;
    for (const fd of normFds) {
      if (fd.lhs.length > 0 && fd.lhs.every((a) => closure.has(a))) {
        const added = [];
        for (const r of fd.rhs) {
          if (!closure.has(r)) {
            closure.add(r);
            added.push(r);
            changed = true;
          }
        }
        if (added.length > 0) {
          steps.push({
            fdId: fd.id,
            rule: `${fd.lhs.join(', ')} → ${fd.rhs.join(', ')}`,
            added,
          });
        }
      }
    }
  }

  const closureArr = [...closure];
  const universe = unique(allAttributes.length ? allAttributes : [...closureArr, ...normFds.flatMap((f) => [...f.lhs, ...f.rhs])]);
  const missingAttrs = universe.filter((a) => !closure.has(a));
  return {
    targetAttrs: unique(targetAttrs.map(String)),
    closure: closureArr,
    steps,
    isSuperkey: universe.length > 0 && missingAttrs.length === 0,
    missingAttrs,
  };
}

/**
 * 属性四类划分（L / LR / R / N）与全部候选码枚举
 */
export function findCandidateKeys(attributes, fds) {
  const U = unique(attributes.map(String));
  const normFds = normalizeFds(fds);
  const lhsSet = new Set();
  const rhsSet = new Set();

  for (const fd of normFds) {
    fd.lhs.forEach((a) => lhsSet.add(a));
    fd.rhs.forEach((a) => rhsSet.add(a));
  }

  const L = [];
  const LR = [];
  const R = [];
  const N = [];
  for (const attr of U) {
    const inL = lhsSet.has(attr);
    const inR = rhsSet.has(attr);
    if (inL && !inR) L.push(attr);
    else if (inL && inR) LR.push(attr);
    else if (!inL && inR) R.push(attr);
    else N.push(attr);
  }

  // 必入码基础集 = L ∪ N
  const base = unique([...L, ...N]);
  const candidateKeys = [];

  const isSupersetOfExisting = (subset) => {
    const s = new Set(subset);
    return candidateKeys.some((k) => k.every((a) => s.has(a)));
  };

  if (base.length > 0 && computeClosure(base, normFds, U).isSuperkey) {
    candidateKeys.push(base);
  } else {
    // 按组合大小从小到大枚举 LR 子集，确保先找到的都是极小超码
    const maxK = LR.length;
    for (let size = 1; size <= maxK; size++) {
      const combine = (start, current) => {
        if (current.length === size) {
          const testSet = unique([...base, ...current]);
          if (isSupersetOfExisting(testSet)) return;
          if (computeClosure(testSet, normFds, U).isSuperkey) {
            candidateKeys.push(testSet);
          }
          return;
        }
        for (let i = start; i < LR.length; i++) {
          current.push(LR[i]);
          combine(i + 1, current);
          current.pop();
        }
      };
      combine(0, []);
    }
  }

  if (candidateKeys.length === 0 && U.length > 0) {
    candidateKeys.push(U);
  }

  const primeAttributes = unique(candidateKeys.flat());
  const nonPrimeAttributes = U.filter((a) => !primeAttributes.includes(a));

  return {
    classification: { L, LR, R, N },
    candidateKeys,
    primeAttributes,
    nonPrimeAttributes,
  };
}

function getNonEmptyProperSubsets(arr) {
  const subsets = [];
  const total = 1 << arr.length;
  for (let mask = 1; mask < total - 1; mask++) {
    const sub = [];
    for (let i = 0; i < arr.length; i++) {
      if (mask & (1 << i)) sub.push(arr[i]);
    }
    subsets.push(sub);
  }
  return subsets;
}

/**
 * 动态 1NF / 2NF / 3NF / BCNF 逐级判定引擎
 */
export function analyzeNormalForm(attributes, fds, is1NF = true) {
  const U = unique(attributes.map(String));
  const normFds = normalizeFds(fds);
  const keyInfo = findCandidateKeys(U, normFds);
  const primeSet = new Set(keyInfo.primeAttributes);
  const nonPrimeSet = new Set(keyInfo.nonPrimeAttributes);

  if (!is1NF) {
    return {
      ...keyInfo,
      is1NF: false,
      is2NF: false,
      is3NF: false,
      isBCNF: false,
      highestNF: '0NF',
      partialViolations: [],
      transitiveViolations: [],
      bcnfViolations: [],
      summary: '存在非原子拼接属性，未满足第一范式（1NF）。',
    };
  }

  // 1) 检验 2NF：检查是否存在任意候选码的非空真子集，其闭包包含非主属性
  const partialViolations = [];
  const seenPartial = new Set();
  for (const key of keyInfo.candidateKeys) {
    if (key.length <= 1) continue;
    for (const sub of getNonEmptyProperSubsets(key)) {
      const cl = computeClosure(sub, normFds, U);
      const determinedNonPrimes = cl.closure.filter((a) => nonPrimeSet.has(a));
      if (determinedNonPrimes.length > 0) {
        const sig = `${sub.join(',')}->${determinedNonPrimes.join(',')}`;
        if (!seenPartial.has(sig)) {
          seenPartial.add(sig);
          partialViolations.push({
            candidateKey: key,
            properSubset: sub,
            determinedNonPrimes,
            explanation: `非主属性 {${determinedNonPrimes.join(', ')}} 仅部分依赖于候选码 (${key.join(', ')}) 的真子集 (${sub.join(', ')})`,
          });
        }
      }
    }
  }
  const is2NF = partialViolations.length === 0;

  // 2) 检验 3NF 与 BCNF（逐条检查非平凡 FD：X -> A，其中 A ∉ X）
  const transitiveViolations = [];
  const bcnfViolations = [];

  for (const fd of normFds) {
    const lhsCl = computeClosure(fd.lhs, normFds, U);
    const lhsIsSuperkey = lhsCl.isSuperkey;
    const nonTrivialRhs = fd.rhs.filter((a) => !fd.lhs.includes(a));
    if (nonTrivialRhs.length === 0) continue;

    if (!lhsIsSuperkey) {
      bcnfViolations.push({
        fdId: fd.id,
        lhs: fd.lhs,
        rhs: nonTrivialRhs,
        explanation: `非平凡依赖 ${fd.lhs.join(', ')} → ${nonTrivialRhs.join(', ')} 的左部 (${fd.lhs.join(', ')}) 不是超码`,
      });

      const nonPrimeRhs = nonTrivialRhs.filter((a) => !primeSet.has(a));
      if (nonPrimeRhs.length > 0) {
        // 区分是否已被部分依赖覆盖，同时明确指出 3NF 违规
        const isProperSubsetOfAnyKey = keyInfo.candidateKeys.some(
          (k) => fd.lhs.length < k.length && fd.lhs.every((a) => k.includes(a))
        );
        transitiveViolations.push({
          fdId: fd.id,
          lhs: fd.lhs,
          rhs: nonPrimeRhs,
          kind: isProperSubsetOfAnyKey ? 'partial_dependency' : 'transitive_dependency',
          explanation: isProperSubsetOfAnyKey
            ? `${fd.lhs.join(', ')} → ${nonPrimeRhs.join(', ')} 为对复合码的部分依赖`
            : `非主属性 {${nonPrimeRhs.join(', ')}} 通过非超码决定因素 (${fd.lhs.join(', ')}) 构成传递依赖`,
        });
      }
    }
  }

  const is3NF = is2NF && transitiveViolations.length === 0;
  const isBCNF = is3NF && bcnfViolations.length === 0;
  const highestNF = isBCNF ? 'BCNF' : is3NF ? '3NF' : is2NF ? '2NF' : '1NF';

  return {
    ...keyInfo,
    is1NF: true,
    is2NF,
    is3NF,
    isBCNF,
    highestNF,
    partialViolations,
    transitiveViolations,
    bcnfViolations,
    summary: isBCNF
      ? '满足 BCNF：所有非平凡函数依赖的决定因素均为超码。'
      : is3NF
        ? `最高达到 3NF（不满足 BCNF）：存在 ${bcnfViolations.length} 条左部非超码的依赖（全部右部均为主属性）。`
        : is2NF
          ? `最高达到 2NF（不满足 3NF）：存在 ${transitiveViolations.length} 组传递依赖。`
          : `最高达到 1NF（不满足 2NF）：存在 ${partialViolations.length} 组部分函数依赖。`,
  };
}

/**
 * 统一工厂导出（符合 LESSON_CONTRACT_V1 §3）
 */
export function createLessonLabLogic(context = {}) {
  const cfg = context.manifest?.lab?.config || {};
  const schemas = cfg.schemas || DEFAULT_SCHEMAS;
  const rawRows = cfg.rawOrderSheet1NF || DEFAULT_RAW_ROWS;
  const currentCatalogPrices = cfg.currentCatalogPrices || DEFAULT_CURRENT_PRICES;

  function resolveSchema(input = {}) {
    if (Array.isArray(input.attributes) && Array.isArray(input.fds)) {
      return {
        name: input.schemaName || '自定义关系模式',
        is1NF: input.is1NF !== false,
        attributes: input.attributes,
        fds: input.fds,
      };
    }
    const id = input.schemaId || 'raw_order_sheet';
    return schemas[id] || schemas.raw_order_sheet;
  }

  return {
    getInitialState() {
      return {
        predictionChoice: null,
        lastClosure: null,
        candidateKeyVerified: false,
        errorReproduced: false,
        errorFixed: false,
        nfReports: {},
        anomalyComparison: null,
        businessImpactSummary: null,
        deliverableSubmitted: false,
      };
    },

    compute(action, input = {}, state = {}) {
      if (action === 'plugin_compute') {
        return this.evaluatePluginResult(input, state);
      }
      const nextState = { ...state, nfReports: { ...(state.nfReports || {}) } };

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
            errors: [{ code: 'E13_EMPTY_PREDICTION', message: '请先选择一项预测观点', hint: '先表态再进工作台验算' }],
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
            e13_prediction_recorded: { choiceId, recordedAt: new Date().toISOString() },
          },
          businessMessage: `已记录预测选择（${choiceId}），现在进入闭包与候选码工作台实算验证。`,
          chatTriggerEvent: null,
        };
      }

      // 2) 动态计算任意属性集闭包 X+（兼容 db.fd-norm 插件动作名 closure）
      if (action === 'compute_closure' || action === 'closure') {
        const schema = resolveSchema(input);
        const targetAttrs = Array.isArray(input.targetAttrs)
          ? input.targetAttrs
          : Array.isArray(input.seedAttrs)
            ? input.seedAttrs
            : [];
        if (targetAttrs.length === 0) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {},
            errors: [{ code: 'E13_EMPTY_TARGET_ATTRS', message: '请至少选择一个属性用于计算闭包 X+', hint: '例如尝试 OrderID 或 (OrderID, ProductID)' }],
            evidencePatch: {},
            businessMessage: '',
            chatTriggerEvent: null,
          };
        }
        const result = computeClosure(targetAttrs, schema.fds, schema.attributes);
        nextState.lastClosure = result;
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: { schemaName: schema.name, ...result },
          errors: [],
          evidencePatch: {},
          businessMessage: `(${result.targetAttrs.join(', ')})+ 包含 ${result.closure.length}/${schema.attributes.length} 个属性${result.isSuperkey ? '（已覆盖全集，为超码）' : `（缺失：${result.missingAttrs.join(', ')}）`}。`,
          chatTriggerEvent: null,
        };
      }

      // 3) 枚举并验证候选码（含反例：不完整码 / 非极小三列超码）
      if (action === 'verify_candidate_key') {
        const schema = resolveSchema(input);
        const proposedKey = unique((input.proposedKey || []).map(String));
        const keyInfo = findCandidateKeys(schema.attributes, schema.fds);

        if (proposedKey.length === 0) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: { ...keyInfo },
            errors: [{ code: 'E13_KEY_EMPTY', message: '候选码不能为空', hint: '请从 L 类属性出发选择属性组合' }],
            evidencePatch: {},
            businessMessage: '',
            chatTriggerEvent: null,
          };
        }

        const cl = computeClosure(proposedKey, schema.fds, schema.attributes);
        if (!cl.isSuperkey) {
          nextState.errorReproduced = true;
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: { proposedKey, closure: cl.closure, missingAttrs: cl.missingAttrs, steps: cl.steps },
            errors: [{
              code: 'E13_KEY_INCOMPLETE',
              message: `(${proposedKey.join(', ')}) 不是超码：其闭包仅覆盖 ${cl.closure.length}/${schema.attributes.length} 列，无法决定 ${cl.missingAttrs.join(', ')}。`,
              hint: '请补齐仅出现在 FD 左部的 L 类属性再重新计算闭包。',
            }],
            evidencePatch: {},
            businessMessage: `证伪成功：(${proposedKey.join(', ')}) 无法覆盖全表属性，不能作为候选码。`,
            chatTriggerEvent: 'e13:error_reproduced',
          };
        }

        // 检查极小性：是否存在真子集仍是超码
        const redundantAttrs = proposedKey.filter((attr) => {
          const reduced = proposedKey.filter((a) => a !== attr);
          return reduced.length > 0 && computeClosure(reduced, schema.fds, schema.attributes).isSuperkey;
        });

        if (redundantAttrs.length > 0) {
          nextState.errorReproduced = true;
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: { proposedKey, closure: cl.closure, redundantAttrs, steps: cl.steps },
            errors: [{
              code: 'E13_KEY_NOT_MINIMAL',
              message: `(${proposedKey.join(', ')}) 是超码但不是候选码！移除冗余属性 [${redundantAttrs.join(', ')}] 后仍能推出全部 ${schema.attributes.length} 列，违反极小性。`,
              hint: '加长主键无法消除更新异常，请剔除冗余属性后重新验证极小候选码。',
            }],
            evidencePatch: {},
            businessMessage: `反例拦截：(${proposedKey.join(', ')}) 含冗余属性 ${redundantAttrs.join(', ')}，并非极小候选码，且无法消灭 COOP_A 8 行重复修改！`,
            chatTriggerEvent: 'e13:error_reproduced',
          };
        }

        nextState.candidateKeyVerified = true;
        if (nextState.errorReproduced) {
          nextState.errorFixed = true;
        }
        const evidencePatch = {
          e13_core_closure_and_key: {
            schemaName: schema.name,
            verifiedKey: proposedKey,
            allCandidateKeys: keyInfo.candidateKeys,
            primeCount: keyInfo.primeAttributes.length,
            nonPrimeCount: keyInfo.nonPrimeAttributes.length,
          },
        };
        if (nextState.errorFixed) {
          evidencePatch.e13_error_and_fix = {
            reproduced: true,
            fixedKey: proposedKey,
          };
        }

        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: {
            proposedKey,
            closure: cl.closure,
            steps: cl.steps,
            ...keyInfo,
          },
          errors: [],
          evidencePatch,
          businessMessage: `验证通过！(${proposedKey.join(', ')}) 是极小候选码（主属性 ${keyInfo.primeAttributes.length} 个，非主属性 ${keyInfo.nonPrimeAttributes.length} 个）。`,
          chatTriggerEvent: null,
        };
      }

      // 4) 逐步判定 1NF / 2NF / 3NF / BCNF（兼容 db.fd-norm 插件动作名 analyze_nf）
      if (action === 'analyze_normal_form' || action === 'analyze_nf') {
        const schema = resolveSchema(input);
        const report = analyzeNormalForm(schema.attributes, schema.fds, input.is1NF !== undefined ? Boolean(input.is1NF) : schema.is1NF);
        const key = input.schemaId || schema.name;
        nextState.nfReports[key] = report;

        const isFail = !report.is1NF;
        return {
          ok: !isFail,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: { schemaName: schema.name, ...report },
          errors: isFail
            ? [{ code: 'E13_VIOLATES_1NF', message: '存在非原子拼接单元格，违反第一范式（1NF）', hint: '先拆分多值单元格为原子列再判定候选码与高阶范式' }]
            : [],
          evidencePatch: {},
          businessMessage: `${schema.name} 判定结论：最高达到 ${report.highestNF}。${report.summary}`,
          chatTriggerEvent: null,
        };
      }

      // 5) 动态量化对比宽表 / 2NF / 3NF 改动行数与 O1301 历史价
      if (action === 'simulate_anomaly_impact') {
        const stage = input.schemaStage || 'split_3nf';
        const useCurrentPrice = Boolean(input.useCurrentPriceForO1301);

        const coopAWideRows = rawRows.filter((r) => r.CoopID === 'COOP_A').length;
        const coopADistinctPhones = new Set(rawRows.filter((r) => r.CoopID === 'COOP_A').map((r) => r.CoopPhone)).size;
        const c1WideRows = rawRows.filter((r) => r.CustomerID === 'C1').length;
        const c1DistinctOrders = new Set(rawRows.filter((r) => r.CustomerID === 'C1').map((r) => r.OrderID)).size;

        const o1301Rows = rawRows.filter((r) => r.OrderID === 'O1301');
        const o1301HistoricalTotal = o1301Rows.reduce((sum, r) => sum + r.Quantity * r.UnitPrice, 0);
        const o1301ComputedTotal = useCurrentPrice
          ? o1301Rows.reduce((sum, r) => sum + r.Quantity * (currentCatalogPrices[r.ProductID] ?? r.UnitPrice), 0)
          : o1301HistoricalTotal;
        const priceDrift = o1301ComputedTotal - o1301HistoricalTotal;

        const stageMetrics = {
          wide_1nf: {
            highestNF: '1NF',
            coopAPhoneUpdateRows: coopAWideRows,
            coopADistinctPhones,
            c1PhoneUpdateRows: c1WideRows,
            canInsertCoopDWithoutOrder: false,
            preservesCoopCAfterDeletingO1308P4: false,
          },
          split_2nf: {
            highestNF: '2NF',
            coopAPhoneUpdateRows: new Set(rawRows.filter((r) => r.CoopID === 'COOP_A').map((r) => r.ProductID)).size,
            coopADistinctPhones: 1,
            c1PhoneUpdateRows: c1DistinctOrders,
            canInsertCoopDWithoutOrder: false,
            preservesCoopCAfterDeletingO1308P4: false,
          },
          split_3nf: {
            highestNF: '3NF',
            coopAPhoneUpdateRows: 1,
            coopADistinctPhones: 1,
            c1PhoneUpdateRows: 1,
            canInsertCoopDWithoutOrder: true,
            preservesCoopCAfterDeletingO1308P4: true,
          },
        };

        const currentMetrics = stageMetrics[stage] || stageMetrics.split_3nf;
        const outputs = {
          schemaStage: stage,
          ...currentMetrics,
          o1301HistoricalTotal,
          o1301ComputedTotal,
          priceDrift,
          benchmarks: {
            coopAWideRows,
            c1WideRows,
            c1OrdersIn2NF: c1DistinctOrders,
            c1RowsIn3NF: 1,
          },
        };

        if (useCurrentPrice && priceDrift !== 0) {
          nextState.errorReproduced = true;
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs,
            errors: [{
              code: 'E13_HISTORICAL_PRICE_DRIFT',
              message: `删掉 OrderItem.UnitPrice 改用今日商品现价后，O1301 总额从 ${o1301HistoricalTotal} 元被篡改为 ${o1301ComputedTotal} 元（偏差 +${priceDrift} 元）！`,
              hint: 'UnitPrice 完全依赖于 (OrderID, ProductID)，必须保留在 OrderItem 表中。',
            }],
            evidencePatch: {},
            businessMessage: `账目预警：误用现价导致 O1301 多算 ${priceDrift} 元！`,
            chatTriggerEvent: null,
          };
        }

        nextState.anomalyComparison = outputs;
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs,
          errors: [],
          evidencePatch: stage === 'split_3nf'
            ? {
                e13_business_impact: {
                  coopAPhoneUpdateRows: `${coopAWideRows}→1`,
                  c1PhoneUpdateRows: `${c1WideRows}→${c1DistinctOrders}→1`,
                  o1301HistoricalTotal,
                  bcnfNote: 'CoopWarehouseDispatch 满足 3NF 但因 WarehouseID→CategoryID 违反 BCNF',
                },
              }
            : {},
          businessMessage: `核算完成（${currentMetrics.highestNF}）：改 COOP_A 电话影响 ${currentMetrics.coopAPhoneUpdateRows} 行，改 C1 电话影响 ${currentMetrics.c1PhoneUpdateRows} 行，O1301 历史实付总额准确为 ${o1301ComputedTotal} 元。`,
          chatTriggerEvent: null,
        };
      }

      // 6) 记录业务影响说明（同时兼容结构化 summary 与 runtime.recordBusinessImpact 传入的 explanation/text/impact）
      if (action === 'record_business_impact') {
        const summary = String(input.summary || input.explanation || input.text || input.impact || '').trim();
        if (summary.length < 10) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {},
            errors: [{ code: 'E13_IMPACT_TOO_SHORT', message: '业务影响说明过短', hint: '请写清改电话行数变化、149元历史价底线与 BCNF 边界' }],
            evidencePatch: {},
            businessMessage: '',
            chatTriggerEvent: null,
          };
        }
        nextState.businessImpactSummary = summary;
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: { summary },
          errors: [],
          evidencePatch: {
            e13_business_impact: { summary, recordedAt: new Date().toISOString() },
          },
          businessMessage: '已保存业务影响与 BCNF 边界说明。',
          chatTriggerEvent: null,
        };
      }

      // 7) 提交评审回信与交接单（严格白名单校验；同时支持 runtime.submitDeliverable({ summary }) 在前置证据齐备后提交）
      if (action === 'submit_deliverable') {
        const hasOptionId = input.optionId !== undefined;
        const optionId = hasOptionId ? String(input.optionId || '').trim() : 'reply-e13-good';
        const summaryNote = String(input.summary || input.summaryNote || '').trim();
        if (hasOptionId ? optionId !== 'reply-e13-good' : summaryNote.length < 4) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: { optionId },
            errors: [{
              code: 'E13_DELIVERABLE_REJECTED',
              message: optionId === 'reply-e13-bad-key'
                ? '许岚退回评审回信：三列长主键非极小候选码且删除 UnitPrice 会导致 149 元错账为 157 元。'
                : `非法或未通过审核的评审回信选项：${optionId || '(空)'}`,
              hint: '请提交基于唯一候选码 (OrderID, ProductID) 与 3NF 六表且保留 UnitPrice 的评审结论（reply-e13-good）。',
            }],
            evidencePatch: {},
            businessMessage: '评审回信被退回，请修正结论后重交。',
            chatTriggerEvent: null,
          };
        }
        nextState.deliverableSubmitted = true;
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: { optionId, handoverTarget: 'E14' },
          errors: [],
          evidencePatch: {
            e13_deliverable_handover: {
              optionId,
              targetRoleId: 'xu',
              nextEpisode: 'E14',
              submittedAt: new Date().toISOString(),
            },
          },
          businessMessage: '已向许岚提交 E13 规范化评审回信，并将无损回连验证移交 E14。',
          chatTriggerEvent: 'e13:deliverable_submitted',
        };
      }

      return {
        ok: false,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState,
        outputs: {},
        errors: [{ code: 'E13_UNKNOWN_ACTION', message: `未知动作: ${action}`, hint: '支持 compute_closure / verify_candidate_key / analyze_normal_form / simulate_anomaly_impact' }],
        evidencePatch: {},
        businessMessage: '',
        chatTriggerEvent: null,
      };
    },

    evaluatePluginResult(payload = {}, state = {}) {
      const act = payload.pluginAction || payload.action || '';
      const rawInput = payload.input ? { ...payload, ...payload.input } : payload;
      const pluginRes = payload.pluginResult || payload.result || {};
      if (act === 'verify_candidate_key') {
        return this.compute('verify_candidate_key', rawInput, state);
      }
      if (act === 'closure' || act === 'compute_closure') {
        return this.compute('compute_closure', {
          ...rawInput,
          targetAttrs: rawInput.targetAttrs || rawInput.seedAttrs || pluginRes.seedAttrs || [],
        }, state);
      }
      if (act === 'analyze_nf' || act === 'analyze_normal_form') {
        return this.compute('analyze_normal_form', rawInput, state);
      }
      if (act === 'simulate_anomaly_impact') {
        return this.compute('simulate_anomaly_impact', rawInput, state);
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
      if (actId === 'act-2') return { ...base, predictionChoice: base.predictionChoice || 'pred-cannot' };
      if (actId === 'act-3') return { ...base, predictionChoice: base.predictionChoice || 'pred-cannot', candidateKeyVerified: true };
      if (actId === 'act-4') return { ...base, predictionChoice: base.predictionChoice || 'pred-cannot', candidateKeyVerified: true, errorReproduced: true, errorFixed: true };
      return base;
    },

    validateEvidence(stepId, _state, evidence = {}) {
      const map = {
        prediction: 'e13_prediction_recorded',
        coreAction: 'e13_core_closure_and_key',
        reproducibleErrorAndFix: 'e13_error_and_fix',
        businessImpact: 'e13_business_impact',
        deliverable: 'e13_deliverable_handover',
      };
      const key = map[stepId] || stepId;
      const passed = Boolean(evidence && evidence[key]);
      return { passed, reason: passed ? '已具备有效证据' : `缺少步骤证据 ${key}` };
    },

    destroy() {},
  };
}

export default createLessonLabLogic;
