/**
 * E11《为什么一个电话要改八遍》宽表异常复现与函数依赖实时计算引擎（纯 ESM，零 DOM / 零 Node fs 依赖）
 * - 10 行 RawOrderSheet 实时增删改与更新/插入/删除三类异常量化诊断
 * - 动态函数依赖校验（真实扫描表行给出反例行 + 业务语义反例拦截）
 * - Armstrong 属性闭包 X⁺、三步法最小函数依赖集 Fm（11 条）、L/R/LR/N 候选码求解
 */

export const INITIAL_COLUMNS = [
  'OrderID',
  'ProductID',
  'OrderTime',
  'CustomerID',
  'CustomerName',
  'ProductName',
  'CategoryID',
  'CategoryName',
  'CoopID',
  'CoopName',
  'CoopPhone',
  'Quantity',
  'UnitPrice',
];

export const INITIAL_WIDE_ROWS = [
  { OrderID: 'O1101', ProductID: 'P1', OrderTime: '2026-10-01', CustomerID: 'C1', CustomerName: '陈明远', ProductName: '黔阳冰糖橙', CategoryID: 'CAT_CJ', CategoryName: '柑橘', CoopID: 'COOP_A', CoopName: '桥头合作社', CoopPhone: '0745-0000001', Quantity: 2, UnitPrice: 59 },
  { OrderID: 'O1102', ProductID: 'P1', OrderTime: '2026-10-02', CustomerID: 'C2', CustomerName: '陈志强', ProductName: '黔阳冰糖橙', CategoryID: 'CAT_CJ', CategoryName: '柑橘', CoopID: 'COOP_A', CoopName: '桥头合作社', CoopPhone: '0745-0000001', Quantity: 1, UnitPrice: 59 },
  { OrderID: 'O1103', ProductID: 'P1', OrderTime: '2026-10-03', CustomerID: 'C3', CustomerName: '李梅', ProductName: '黔阳冰糖橙', CategoryID: 'CAT_CJ', CategoryName: '柑橘', CoopID: 'COOP_A', CoopName: '桥头合作社', CoopPhone: '0745-0000002', Quantity: 3, UnitPrice: 59 },
  { OrderID: 'O1104', ProductID: 'P1', OrderTime: '2026-10-04', CustomerID: 'C1', CustomerName: '陈明远', ProductName: '黔阳冰糖橙', CategoryID: 'CAT_CJ', CategoryName: '柑橘', CoopID: 'COOP_A', CoopName: '桥头合作社', CoopPhone: '0745-0000002', Quantity: 1, UnitPrice: 59 },
  { OrderID: 'O1105', ProductID: 'P1', OrderTime: '2026-10-05', CustomerID: 'C2', CustomerName: '陈志强', ProductName: '黔阳冰糖橙', CategoryID: 'CAT_CJ', CategoryName: '柑橘', CoopID: 'COOP_A', CoopName: '桥头合作社', CoopPhone: '0745-0000003', Quantity: 2, UnitPrice: 59 },
  { OrderID: 'O1106', ProductID: 'P1', OrderTime: '2026-10-06', CustomerID: 'C3', CustomerName: '李梅', ProductName: '黔阳冰糖橙', CategoryID: 'CAT_CJ', CategoryName: '柑橘', CoopID: 'COOP_A', CoopName: '桥头合作社', CoopPhone: '0745-0000003', Quantity: 1, UnitPrice: 59 },
  { OrderID: 'O1107', ProductID: 'P1', OrderTime: '2026-10-07', CustomerID: 'C1', CustomerName: '陈明远', ProductName: '黔阳冰糖橙', CategoryID: 'CAT_CJ', CategoryName: '柑橘', CoopID: 'COOP_A', CoopName: '桥头合作社', CoopPhone: '0745-0000001', Quantity: 4, UnitPrice: 55 },
  { OrderID: 'O1108', ProductID: 'P1', OrderTime: '2026-10-08', CustomerID: 'C2', CustomerName: '陈志强', ProductName: '黔阳冰糖橙', CategoryID: 'CAT_CJ', CategoryName: '柑橘', CoopID: 'COOP_A', CoopName: '桥头合作社', CoopPhone: '0745-0000002', Quantity: 2, UnitPrice: 55 },
  { OrderID: 'O1109', ProductID: 'P2', OrderTime: '2026-10-09', CustomerID: 'C3', CustomerName: '李梅', ProductName: '麻阳冰糖橙礼盒', CategoryID: 'CAT_CJ', CategoryName: '柑橘', CoopID: 'COOP_B', CoopName: '青溪合作社', CoopPhone: '0743-0000001', Quantity: 2, UnitPrice: 68 },
  { OrderID: 'O1110', ProductID: 'P4', OrderTime: '2026-10-10', CustomerID: 'C1', CustomerName: '陈明远', ProductName: '山南生态蜜柚', CategoryID: 'CAT_MY', CategoryName: '蜜柚', CoopID: 'COOP_C', CoopName: '山南合作社', CoopPhone: '0745-0000301', Quantity: 1, UnitPrice: 42 },
];

export const RAW_FDS_WITH_REDUNDANCY = [
  { lhs: ['OrderID', 'ProductID'], rhs: ['Quantity', 'UnitPrice', 'ProductName'] },
  { lhs: ['OrderID'], rhs: ['OrderTime', 'CustomerID', 'CustomerName'] },
  { lhs: ['ProductID'], rhs: ['ProductName', 'CategoryID', 'CategoryName', 'CoopID', 'CoopName', 'CoopPhone'] },
  { lhs: ['CustomerID'], rhs: ['CustomerName'] },
  { lhs: ['CategoryID'], rhs: ['CategoryName'] },
  { lhs: ['CoopID'], rhs: ['CoopName', 'CoopPhone'] },
];

/** K049 属性闭包 X_F^+ */
export function computeClosure(attrs, fds) {
  const closure = new Set(attrs);
  let changed = true;
  while (changed) {
    changed = false;
    for (const fd of fds) {
      if (fd.lhs.every((a) => closure.has(a))) {
        for (const b of fd.rhs) {
          if (!closure.has(b)) {
            closure.add(b);
            changed = true;
          }
        }
      }
    }
  }
  return [...closure];
}

function splitToSingletonRhs(fds) {
  const out = [];
  const seen = new Set();
  for (const fd of fds) {
    const lhsSorted = [...new Set(fd.lhs)].sort();
    for (const r of fd.rhs) {
      if (lhsSorted.includes(r)) continue;
      const key = `${lhsSorted.join(',')}->${r}`;
      if (!seen.has(key)) {
        seen.add(key);
        out.push({ lhs: lhsSorted, rhs: [r] });
      }
    }
  }
  return out;
}

/** K050 三步法求最小函数依赖集 Fm */
export function computeMinimalCover(rawFds) {
  let fds = splitToSingletonRhs(rawFds);
  const step2Removed = [];
  fds = fds.map((fd) => {
    let curLhs = [...fd.lhs];
    if (curLhs.length > 1) {
      for (const attr of [...curLhs]) {
        const reduced = curLhs.filter((a) => a !== attr);
        if (reduced.length === 0) continue;
        const cl = computeClosure(reduced, fds);
        if (cl.includes(fd.rhs[0])) {
          step2Removed.push({
            before: `${curLhs.join(',')} -> ${fd.rhs[0]}`,
            removedAttr: attr,
            after: `${reduced.join(',')} -> ${fd.rhs[0]}`,
          });
          curLhs = reduced;
        }
      }
    }
    return { lhs: curLhs.sort(), rhs: fd.rhs };
  });
  fds = splitToSingletonRhs(fds);

  const step3Removed = [];
  const minimal = [...fds];
  for (let i = minimal.length - 1; i >= 0; i -= 1) {
    const target = minimal[i];
    const others = minimal.filter((_, idx) => idx !== i);
    const cl = computeClosure(target.lhs, others);
    if (cl.includes(target.rhs[0])) {
      step3Removed.push(`${target.lhs.join(',')} -> ${target.rhs[0]}`);
      minimal.splice(i, 1);
    }
  }

  return { minimal, step2Removed, step3Removed };
}

/** K051 候选码求解（L/R/LR/N 属性分类法） */
export function findCandidateKeys(allAttrs, fds) {
  const lhsSet = new Set();
  const rhsSet = new Set();
  for (const fd of fds) {
    fd.lhs.forEach((a) => lhsSet.add(a));
    fd.rhs.forEach((b) => rhsSet.add(b));
  }
  const L = [];
  const R = [];
  const LR = [];
  const N = [];
  for (const a of allAttrs) {
    const inL = lhsSet.has(a);
    const inR = rhsSet.has(a);
    if (inL && !inR) L.push(a);
    else if (!inL && inR) R.push(a);
    else if (inL && inR) LR.push(a);
    else N.push(a);
  }

  const base = [...L, ...N];
  const keys = [];
  function isSuperKey(cand) {
    const cl = computeClosure(cand, fds);
    return allAttrs.every((a) => cl.includes(a));
  }

  const n = LR.length;
  for (let size = 0; size <= n; size += 1) {
    const subsets = [];
    function comb(start, acc) {
      if (acc.length === size) {
        subsets.push([...acc]);
        return;
      }
      for (let i = start; i < n; i += 1) {
        acc.push(LR[i]);
        comb(i + 1, acc);
        acc.pop();
      }
    }
    comb(0, []);
    for (const sub of subsets) {
      const cand = [...base, ...sub];
      if (!isSuperKey(cand)) continue;
      const covered = keys.some((k) => k.every((x) => cand.includes(x)));
      if (!covered) keys.push(cand);
    }
  }
  return { classification: { L, R, LR, N }, candidateKeys: keys, totalAttrCount: allAttrs.length };
}

/** 扫描宽表数据行校验某条候选 FD 是否存在真实数据反例 */
export function checkFdViolationsInData(rows, lhsCols, rhsCol) {
  const map = new Map();
  for (const row of rows) {
    const key = lhsCols.map((c) => String(row[c] ?? '')).join('|');
    if (!map.has(key)) map.set(key, { values: new Set(), sampleRows: [] });
    const entry = map.get(key);
    entry.values.add(row[rhsCol]);
    entry.sampleRows.push({ OrderID: row.OrderID, ProductID: row.ProductID, [rhsCol]: row[rhsCol] });
  }
  const violations = [];
  for (const [key, entry] of map.entries()) {
    if (entry.values.size > 1) {
      violations.push({
        lhsValue: key,
        distinctValues: [...entry.values],
        sampleRows: entry.sampleRows,
      });
    }
  }
  return violations;
}

function cloneRows(rows) {
  return rows.map((r) => ({ ...r }));
}

export function createLessonLabLogic(context = {}) {
  let destroyed = false;

  function makeInitialState() {
    return {
      rows: cloneRows(INITIAL_WIDE_ROWS),
      checks: {
        updateAnomalyVerified: false,
        insertAnomalyVerified: false,
        deleteAnomalyVerified: false,
        fdCounterexampleVerified: false,
        fdFixedVerified: false,
        minimalCoverVerified: false,
        candidateKeyVerified: false,
        deliverableSubmitted: false,
      },
    };
  }

  function buildEvidencePatch(checks) {
    const patch = {};
    if (checks.updateAnomalyVerified && checks.insertAnomalyVerified && checks.deleteAnomalyVerified) {
      patch.e11_core_anomalies = {
        passed: true,
        summary: '已亲手复现更新异常（COOP_A 冲突电话）、插入异常（COOP_D 主码为空被拒）与删除异常（删 O1110 丢失 COOP_C）。',
      };
    }
    if (checks.fdCounterexampleVerified && checks.fdFixedVerified) {
      patch.e11_fd_counterexample = {
        passed: true,
        summary: '已证伪 ProductID → UnitPrice 反例并修正为完全函数依赖 (OrderID, ProductID) → UnitPrice。',
      };
    }
    if (checks.minimalCoverVerified && checks.candidateKeyVerified) {
      patch.e11_business_impact = {
        passed: true,
        summary: '已算得 11 条最小覆盖 Fm 与唯一候选码 (OrderID, ProductID)，确立按依赖拆表改造依据。',
      };
    }
    if (checks.deliverableSubmitted) {
      patch.e11_deliverable = {
        passed: true,
        summary: '已向陆工与老周提交宽表三类异常与函数依赖诊断交接单。',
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
        rows: cloneRows(state.rows || INITIAL_WIDE_ROWS),
        checks: { ...makeInitialState().checks, ...(state.checks || {}) },
      };

      if (action === 'plugin_compute' || action === 'evaluate_plugin_result') {
        return this.evaluatePluginResult(input.toolId || 'db.fd-norm', input.action || action, input.result || input, state);
      }

      if (action === 'reset_table') {
        nextState.rows = cloneRows(INITIAL_WIDE_ROWS);
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: { totalRows: nextState.rows.length },
          errors: [],
          evidencePatch: {},
          businessMessage: '已重置 10 行原始宽表 RawOrderSheet（含 O1110 与 COOP_A 三冲突号码）。',
          chatTriggerEvent: null,
        };
      }

      if (action === 'trigger_update_anomaly') {
        const coopId = input.coopId || 'COOP_A';
        const newPhone = String(input.newPhone || '0745-8888999');
        const targetOrderIds = Array.isArray(input.targetOrderIds) ? input.targetOrderIds : null;
        let updatedCount = 0;
        for (const row of nextState.rows) {
          if (row.CoopID === coopId && (!targetOrderIds || targetOrderIds.includes(row.OrderID))) {
            row.CoopPhone = newPhone;
            updatedCount += 1;
          }
        }
        const coopRows = nextState.rows.filter((r) => r.CoopID === coopId);
        const distinctPhones = [...new Set(coopRows.map((r) => r.CoopPhone))];
        const hasConflict = distinctPhones.length > 1;
        if (hasConflict || updatedCount > 1) {
          nextState.checks.updateAnomalyVerified = true;
        }
        return {
          ok: !hasConflict,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: {
            coopId,
            updatedCount,
            totalCoopRows: coopRows.length,
            distinctPhones,
            conflictDetected: hasConflict,
          },
          errors: hasConflict
            ? [
                {
                  code: 'FD_VIOLATION_UPDATE_ANOMALY',
                  message: `更新异常：仅改了 ${coopId} 的 ${updatedCount}/${coopRows.length} 行，导致表内并存 ${distinctPhones.length} 个矛盾电话（${distinctPhones.join(' / ')}）。`,
                  hint: '宽表把合作社电话重复存放在多条订单行中，漏改任意一行即破坏 CoopID → CoopPhone。',
                },
              ]
            : [],
          evidencePatch: buildEvidencePatch(nextState.checks),
          businessMessage: hasConflict
            ? `已复现更新异常：${coopId} 存在 ${distinctPhones.length} 个互相矛盾的电话号码。`
            : `虽已同步改动全部 ${updatedCount} 行消除当前冲突，但改一个号码必须动 ${updatedCount} 行的冗余结构仍未根治。`,
          chatTriggerEvent: null,
        };
      }

      if (action === 'trigger_insert_anomaly') {
        const row = {
          OrderID: input.OrderID ?? null,
          ProductID: input.ProductID ?? null,
          CoopID: input.CoopID || 'COOP_D',
          CoopName: input.CoopName || '辰溪助农社',
          CoopPhone: input.CoopPhone || '0745-0000401',
        };
        if (!row.OrderID || !row.ProductID) {
          nextState.checks.insertAnomalyVerified = true;
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: { rejectedRow: row, totalRows: nextState.rows.length },
            errors: [
              {
                code: 'PK_NULL_INSERT_ANOMALY',
                message: `插入异常：新合作社 ${row.CoopID}(${row.CoopName}) 尚无订单，主码 (OrderID, ProductID) 为空，违反实体完整性被拒绝写入！`,
                hint: '在未拆分独立合作社表前，无法提前录入暂无订单的新合作社。',
              },
            ],
            evidencePatch: buildEvidencePatch(nextState.checks),
            businessMessage: `已复现插入异常：${row.CoopID} 因主码为空无法写入宽表。`,
            chatTriggerEvent: null,
          };
        }
        nextState.rows.push(row);
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: { insertedRow: row, totalRows: nextState.rows.length },
          errors: [],
          evidencePatch: buildEvidencePatch(nextState.checks),
          businessMessage: `已写入带完整主码 (${row.OrderID}, ${row.ProductID}) 的记录，当前共 ${nextState.rows.length} 行。`,
          chatTriggerEvent: null,
        };
      }

      if (action === 'trigger_delete_anomaly') {
        const orderId = String(input.orderId || 'O1110');
        const target = nextState.rows.find((r) => r.OrderID === orderId);
        if (!target) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: { totalRows: nextState.rows.length },
            errors: [{ code: 'ORDER_NOT_FOUND', message: `宽表中不存在订单 ${orderId}。`, hint: '请先重置宽表或指定已有订单号（如 O1110）。' }],
            evidencePatch: {},
            businessMessage: '',
            chatTriggerEvent: null,
          };
        }
        const coopId = target.CoopID;
        const coopName = target.CoopName;
        const coopPhone = target.CoopPhone;
        nextState.rows = nextState.rows.filter((r) => r.OrderID !== orderId);
        const remainingForCoop = nextState.rows.filter((r) => r.CoopID === coopId).length;
        const coopLost = remainingForCoop === 0;
        if (coopLost) {
          nextState.checks.deleteAnomalyVerified = true;
        }
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: {
            deletedOrderId: orderId,
            remainingRows: nextState.rows.length,
            affectedCoopId: coopId,
            coopRemainingRows: remainingForCoop,
            coopInfoLost: coopLost,
          },
          errors: [],
          evidencePatch: buildEvidencePatch(nextState.checks),
          businessMessage: coopLost
            ? `已复现删除异常：删除 ${orderId} 后剩余 ${nextState.rows.length} 行，${coopId}(${coopName}, ${coopPhone}) 档案已从表内彻底丢失！`
            : `已删除 ${orderId}，${coopId} 在表中仍剩余 ${remainingForCoop} 行。`,
          chatTriggerEvent: coopLost ? 'e11:delete-anomaly' : null,
        };
      }

      if (action === 'test_fd') {
        const lhs = Array.isArray(input.lhs) ? input.lhs.filter(Boolean) : [];
        const rhs = String(input.rhs || '').trim();
        if (lhs.length === 0 || !rhs) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {},
            errors: [{ code: 'INVALID_FD_INPUT', message: '请同时提供非空决定因素 lhs 数组与被决定属性 rhs。', hint: '例如 lhs: ["ProductID"], rhs: "UnitPrice"。' }],
            evidencePatch: {},
            businessMessage: '',
            chatTriggerEvent: null,
          };
        }
        const violations = checkFdViolationsInData(nextState.rows, lhs, rhs);
        // 业务语义反例校验：如 CustomerName -> CustomerID 即使当前快照无重名也在业务语义上不成立
        const isNameToIdTrap = lhs.length === 1 && lhs[0] === 'CustomerName' && rhs === 'CustomerID';
        if (violations.length > 0) {
          nextState.checks.fdCounterexampleVerified = true;
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {
              fd: `${lhs.join(', ')} -> ${rhs}`,
              holdsInData: false,
              violations,
            },
            errors: [
              {
                code: 'FD_COUNTEREXAMPLE_FOUND',
                message: `函数依赖 ${lhs.join(', ')} → ${rhs} 不成立！在当前宽表中发现 ${violations.length} 组反例（如 ${violations[0].lhsValue} 对应多个值：${violations[0].distinctValues.join(' vs ')}）。`,
                hint: rhs === 'UnitPrice'
                  ? '历史成交价依赖订单与商品组合，请改为 (OrderID, ProductID) → UnitPrice 重新校验。'
                  : '请检查左部决定因素是否漏掉了关键属性，或表内是否已存在更新异常脏数据。',
              },
            ],
            evidencePatch: buildEvidencePatch(nextState.checks),
            businessMessage: `引擎已用真实数据行证伪 ${lhs.join(', ')} → ${rhs}。`,
            chatTriggerEvent: 'e11:fd-refuted',
          };
        }
        if (isNameToIdTrap) {
          nextState.checks.fdCounterexampleVerified = true;
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {
              fd: `${lhs.join(', ')} -> ${rhs}`,
              holdsInData: true,
              holdsSemantically: false,
              violations: [],
            },
            errors: [
              {
                code: 'FD_SEMANTIC_TRAP',
                message: '语义反例拦截：虽然当前 10 行快照凑巧没有同名顾客，但现实业务中允许同名顾客，CustomerName → CustomerID 绝不成立！',
                hint: '函数依赖是模式级语义约束，不能凭单一时刻快照无重值反推。',
              },
            ],
            evidencePatch: buildEvidencePatch(nextState.checks),
            businessMessage: '已识破快照巧合陷阱：CustomerName 不能唯一决定 CustomerID。',
            chatTriggerEvent: null,
          };
        }

        if (lhs.includes('OrderID') && lhs.includes('ProductID') && rhs === 'UnitPrice') {
          nextState.checks.fdFixedVerified = true;
        }
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: {
            fd: `${lhs.join(', ')} -> ${rhs}`,
            holdsInData: true,
            holdsSemantically: true,
            violations: [],
          },
          errors: [],
          evidencePatch: buildEvidencePatch(nextState.checks),
          businessMessage: `函数依赖 ${lhs.join(', ')} → ${rhs} 在当前数据与业务语义下均成立！`,
          chatTriggerEvent: null,
        };
      }

      if (action === 'compute_closure') {
        const attrs = Array.isArray(input.attrs) ? input.attrs : [];
        const fds = Array.isArray(input.fds) ? input.fds : computeMinimalCover(RAW_FDS_WITH_REDUNDANCY).minimal;
        const closure = computeClosure(attrs, fds);
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: {
            inputAttrs: attrs,
            closure,
            size: closure.length,
            coversAll13: INITIAL_COLUMNS.every((c) => closure.includes(c)),
          },
          errors: [],
          evidencePatch: buildEvidencePatch(nextState.checks),
          businessMessage: `{${attrs.join(', ')}}⁺ 包含 ${closure.length} 个属性${INITIAL_COLUMNS.every((c) => closure.includes(c)) ? '（覆盖全表 13 列，是超码）' : '（未覆盖全表）'}。`,
          chatTriggerEvent: null,
        };
      }

      if (action === 'compute_minimal_cover') {
        const rawFds = Array.isArray(input.fds) ? input.fds : RAW_FDS_WITH_REDUNDANCY;
        const result = computeMinimalCover(rawFds);
        if (!Array.isArray(input.fds) && result.minimal.length === 11) {
          nextState.checks.minimalCoverVerified = true;
        }
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: {
            minimalCount: result.minimal.length,
            minimal: result.minimal,
            step2Removed: result.step2Removed,
            step3Removed: result.step3Removed,
          },
          errors: [],
          evidencePatch: buildEvidencePatch(nextState.checks),
          businessMessage: `最小函数依赖集 Fm 计算完成：共保留 ${result.minimal.length} 条核心依赖，消去左部多余属性 ${result.step2Removed.length} 处、传递冗余 ${result.step3Removed.length} 条。`,
          chatTriggerEvent: null,
        };
      }

      if (action === 'find_candidate_keys') {
        const attrs = Array.isArray(input.attributes) ? input.attributes : INITIAL_COLUMNS;
        const fds = Array.isArray(input.fds) ? input.fds : computeMinimalCover(RAW_FDS_WITH_REDUNDANCY).minimal;
        const res = findCandidateKeys(attrs, fds);
        if (!Array.isArray(input.attributes) && res.candidateKeys.length === 1) {
          nextState.checks.candidateKeyVerified = true;
        }
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: res,
          errors: [],
          evidencePatch: buildEvidencePatch(nextState.checks),
          businessMessage: `候选码求解完成：共找到 ${res.candidateKeys.length} 个候选码（${res.candidateKeys.map((k) => `(${k.join(', ')})`).join('、')}）。`,
          chatTriggerEvent: null,
        };
      }

      if (action === 'submit_diagnostic') {
        const blameStaff = Boolean(input.blameStaffOnly);
        const recommendsSplit = Boolean(input.recommendsDecomposition);
        if (blameStaff || !recommendsSplit) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: { blameStaff, recommendsSplit },
            errors: [
              {
                code: 'WRONG_ROOT_CAUSE',
                message: '改造依据不成立：三类异常源于宽表的部分依赖与传递依赖，单靠人工细心无法根治，必须按函数依赖拆分独立实体表。',
                hint: '请取消“仅靠人工复核”，勾选“按最小覆盖拆分独立表”。',
              },
            ],
            evidencePatch: {},
            businessMessage: '诊断报告被退回，请修正根因归属。',
            chatTriggerEvent: null,
          };
        }
        nextState.checks.deliverableSubmitted = true;
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: { accepted: true },
          errors: [],
          evidencePatch: buildEvidencePatch(nextState.checks),
          businessMessage: '工单 T03 宽表异常与函数依赖诊断交接单已通过陆工验收！',
          chatTriggerEvent: null,
        };
      }

      return {
        ok: false,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState,
        outputs: {},
        errors: [{ code: 'UNKNOWN_ACTION', message: `未知动作: ${action}`, hint: '支持 reset_table / trigger_update_anomaly / trigger_insert_anomaly / trigger_delete_anomaly / test_fd / compute_closure / compute_minimal_cover / find_candidate_keys / submit_diagnostic' }],
        evidencePatch: {},
        businessMessage: '',
        chatTriggerEvent: null,
      };
    },

    evaluatePluginResult(arg1, arg2, arg3, arg4) {
      const isObjSig = arg1 && typeof arg1 === 'object';
      const toolId = isObjSig ? (arg1.toolId || 'db.fd-norm') : arg1;
      const action = isObjSig ? (arg1.pluginAction || arg1.action || 'plugin_compute') : arg2;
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
        rows: cloneRows(state?.rows || INITIAL_WIDE_ROWS),
        checks: { ...makeInitialState().checks, ...(state?.checks || {}) },
      };

      const res = payload?.pluginResult || (payload?.result && typeof payload.result === 'object' ? payload.result : payload);
      const act = String(res?.action || payload?.pluginAction || payload?.action || action || '');

      // 严禁 reset 或空结果授予任何证据
      if (act === 'reset' || !res || typeof res !== 'object') {
        return {
          ok: Boolean(res?.ok ?? true),
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: { toolId, action: act, checks: { ...nextState.checks } },
          errors: Array.isArray(res?.errors) ? res.errors : [],
          evidencePatch: {},
          businessMessage: '',
          chatTriggerEvent: null,
        };
      }

      if (act === 'update_anomaly' || res.anomalyType === 'update') {
        if (res.anomalyType === 'update' || res.inconsistent || res.conflictDetected || res.ok === false || (Array.isArray(res.distinctPhones) && res.distinctPhones.length > 1) || (Array.isArray(res.distinctValues) && res.distinctValues.length > 1)) {
          nextState.checks.updateAnomalyVerified = true;
        }
      } else if (act === 'insert_anomaly' || res.anomalyType === 'insert') {
        if (res.anomalyType === 'insert' || res.blocked || res.ok === false || (Array.isArray(res.errors) && res.errors.length > 0) || res.rejected) {
          nextState.checks.insertAnomalyVerified = true;
        }
      } else if (act === 'delete_anomaly' || res.anomalyType === 'delete') {
        if (res.anomalyType === 'delete' || res.lostCoopId || res.lostEntity || res.entityLost || res.coopInfoLost || res.deletedRows > 0 || res.remainingRows !== undefined) {
          nextState.checks.deleteAnomalyVerified = true;
        }
      } else if (act === 'test_fd') {
        if (res.ok === false || res.holdsInData === false || (Array.isArray(res.violations) && res.violations.length > 0) || (Array.isArray(res.errors) && res.errors.length > 0)) {
          nextState.checks.fdCounterexampleVerified = true;
        } else if (res.ok === true && res.holdsInData !== false) {
          nextState.checks.fdFixedVerified = true;
        }
      } else if (act === 'closure') {
        if (Array.isArray(res.closure) && res.closure.length >= 2) {
          if (res.isSuperkey) nextState.checks.candidateKeyVerified = true;
        }
      } else if (act === 'analyze_nf') {
        if (Array.isArray(res.candidateKeys) && res.candidateKeys.length >= 1) {
          nextState.checks.candidateKeyVerified = true;
        }
        if (res.normalForm || res.highestNF || Array.isArray(res.minimalCover) || Array.isArray(res.partialViolations) || Array.isArray(res.partialDependencies) || Array.isArray(res.transitiveDependencies)) {
          nextState.checks.minimalCoverVerified = true;
        }
      } else if (act === 'check_decomp') {
        if (res.isLossless === false || res.lossless === false || res.dataLossless === false || res.ok === false) {
          nextState.checks.fdCounterexampleVerified = true;
        } else if (res.isLossless === true || res.lossless === true) {
          nextState.checks.fdFixedVerified = true;
        }
      }

      const evidencePatch = buildEvidencePatch(nextState.checks);
      return {
        ok: Boolean(res.ok ?? true),
        executionCategory: res.executionCategory || 'sandbox-compute',
        executionLabel: res.executionLabel || '沙盒实算',
        nextState,
        outputs: { toolId, action: act, checks: { ...nextState.checks } },
        errors: Array.isArray(res.errors) ? res.errors : [],
        evidencePatch,
        businessMessage: Object.keys(evidencePatch).length > 0
          ? `已根据 db.fd-norm 实时计算结果更新 E11 验收证据（${Object.keys(evidencePatch).join(', ')}）。`
          : '',
        chatTriggerEvent: act === 'delete_anomaly' && nextState.checks.deleteAnomalyVerified ? 'e11:delete-anomaly' : null,
      };
    },

    getJumpInLabState(actId, currentState = makeInitialState()) {
      const next = {
        rows: cloneRows(INITIAL_WIDE_ROWS),
        checks: { ...makeInitialState().checks, ...(currentState?.checks || {}) },
      };
      if (actId === 'act-3') {
        next.checks.updateAnomalyVerified = true;
        next.checks.insertAnomalyVerified = true;
        next.checks.deleteAnomalyVerified = true;
      } else if (actId === 'act-4') {
        next.checks.updateAnomalyVerified = true;
        next.checks.insertAnomalyVerified = true;
        next.checks.deleteAnomalyVerified = true;
        next.checks.fdCounterexampleVerified = true;
        next.checks.fdFixedVerified = true;
        next.checks.minimalCoverVerified = true;
        next.checks.candidateKeyVerified = true;
      }
      return next;
    },

    validateEvidence(stepId, state, evidence = {}) {
      const aliasMap = {
        prediction: 'e11_prediction',
        coreAction: 'e11_core_anomalies',
        reproducibleErrorAndFix: 'e11_fd_counterexample',
        businessImpact: 'e11_business_impact',
        deliverable: 'e11_deliverable',
      };
      const key = aliasMap[stepId] || stepId;
      if (evidence?.[key]?.passed || evidence?.[key]?.payload?.passed) {
        return { passed: true, reason: evidence[key].payload?.summary || evidence[key].summary || '已达标' };
      }
      if ((key === 'e11_prediction' || key === 'e11_business_impact') && evidence?.[key]) {
        return { passed: true, reason: '已记录并核验' };
      }
      const c = state?.checks || {};
      if (key === 'e11_core_anomalies') {
        const passed = Boolean(c.updateAnomalyVerified && c.insertAnomalyVerified && c.deleteAnomalyVerified);
        return { passed, reason: passed ? '三类异常已全部复现' : '请完成更新、插入、删除三类异常复现' };
      }
      if (key === 'e11_fd_counterexample') {
        const passed = Boolean(c.fdCounterexampleVerified && c.fdFixedVerified);
        return { passed, reason: passed ? '函数依赖反例与修正已通过' : '请证伪 ProductID→UnitPrice 并验证修正后依赖' };
      }
      if (key === 'e11_business_impact') {
        const passed = Boolean(c.minimalCoverVerified && c.candidateKeyVerified);
        return { passed, reason: passed ? '11 条最小覆盖与候选码已算清' : '请完成最小覆盖 Fm 与候选码求解' };
      }
      if (key === 'e11_deliverable') {
        return { passed: Boolean(c.deliverableSubmitted), reason: c.deliverableSubmitted ? '诊断报告已提交' : '请提交诊断交接单' };
      }
      return { passed: false, reason: '缺少该步骤验收证据' };
    },

    destroy() {
      destroyed = true;
    },
  };
}

export default createLessonLabLogic;
