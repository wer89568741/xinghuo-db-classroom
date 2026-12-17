/**
 * E07《关系演算、安全性与等价性》动态计算引擎（纯 ESM，零 DOM/外部依赖）
 * 覆盖 K036 (TRC) / K037 (DRC) / K038 (安全性 Safety) / K039 (等价变换与反例证伪)
 * 运行类别：sandbox-compute（沙盒实算）
 */

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function sortUnique(arr) {
  return [...new Set(arr)].sort();
}

/** K036 元组关系演算 TRC */
export function evalTrc(coops, orders, { includePaidFilter = false, targetStatus = '已支付', quantifierMode = 'not_exists' } = {}) {
  const matchOrder = (t, u) =>
    u.CoopID === t.CoopID && (!includePaidFilter || u.Status === targetStatus);

  if (quantifierMode === 'forall') {
    // { t.CoopID | Cooperative(t) ∧ ∀u (¬OrderRecord(u) ∨ ¬matchOrder(t, u)) }
    return sortUnique(
      coops.filter((t) => orders.every((u) => !matchOrder(t, u))).map((t) => t.CoopID)
    );
  }
  // { t.CoopID | Cooperative(t) ∧ ¬∃u (OrderRecord(u) ∧ matchOrder(t, u)) }
  return sortUnique(
    coops.filter((t) => !orders.some((u) => matchOrder(t, u))).map((t) => t.CoopID)
  );
}

/** K037 域关系演算 DRC */
export function evalDrc(coops, orders, { includePaidFilter = false, targetStatus = '已支付' } = {}) {
  const out = [];
  for (const { CoopID: cid, CoopName: cname, County: cty } of coops) {
    if (cid !== undefined && cname !== undefined && cty !== undefined) {
      const existsMatch = orders.some(
        ({ CoopID: ocid, Status: st }) => ocid === cid && (!includePaidFilter || st === targetStatus)
      );
      if (!existsMatch) out.push(cid);
    }
  }
  return sortUnique(out);
}

/** 关系代数差集等价求值 */
export function evalAlgebra(coops, orders, { includePaidFilter = false, targetStatus = '已支付' } = {}) {
  const allIds = new Set(coops.map((c) => c.CoopID));
  const filteredOrders = includePaidFilter ? orders.filter((o) => o.Status === targetStatus) : orders;
  const matchedIds = new Set(filteredOrders.map((o) => o.CoopID));
  return sortUnique([...allIds].filter((id) => !matchedIds.has(id)));
}

/** K038 安全性检查（检测无域限定 ¬P(t) 导致的越界无限元组泄漏） */
export function evaluateSafety(coops, orders, probeTuples, { hasDomainGuard = true, includePaidFilter = false, targetStatus = '已支付' } = {}) {
  const coopIdSet = new Set(coops.map((c) => c.CoopID));
  const formula = hasDomainGuard
    ? includePaidFilter
      ? `{ t.CoopID | Cooperative(t) ∧ ¬∃u (OrderRecord(u) ∧ u.CoopID = t.CoopID ∧ u.Status = '${targetStatus}') }`
      : `{ t.CoopID | Cooperative(t) ∧ ¬∃u (OrderRecord(u) ∧ u.CoopID = t.CoopID) }`
    : includePaidFilter
      ? `{ t.CoopID | ¬∃u (OrderRecord(u) ∧ u.CoopID = t.CoopID ∧ u.Status = '${targetStatus}') }`
      : `{ t.CoopID | ¬∃u (OrderRecord(u) ∧ u.CoopID = t.CoopID) }`;

  const matchOrder = (t, u) =>
    u.CoopID === t.CoopID && (!includePaidFilter || u.Status === targetStatus);

  if (!hasDomainGuard) {
    const expandedUniverse = [...coops, ...probeTuples];
    const unsafeResult = sortUnique(
      expandedUniverse.filter((t) => !orders.some((u) => matchOrder(t, u))).map((t) => t.CoopID)
    );
    const leakedPhantoms = unsafeResult.filter((id) => !coopIdSet.has(id));
    return {
      isSafe: false,
      formula,
      resultIds: unsafeResult,
      leakedPhantoms,
    };
  }

  const safeResult = evalTrc(coops, orders, { includePaidFilter, targetStatus });
  return {
    isSafe: true,
    formula,
    resultIds: safeResult,
    leakedPhantoms: [],
  };
}

/** K039 选择下推等价变换验证：σ_{Status=s}(C ⋈ O) ≡ C ⋈ σ_{Status=s}(O) */
export function evalSelectionPushdown(coops, orders, targetStatus = '已支付') {
  const joinedFirst = [];
  for (const c of coops) {
    for (const o of orders) {
      if (c.CoopID === o.CoopID) joinedFirst.push({ ...c, ...o });
    }
  }
  const beforePushdown = joinedFirst
    .filter((r) => r.Status === targetStatus)
    .map((r) => `${r.CoopID}:${r.OrderID}`)
    .sort();

  const filteredOrders = orders.filter((o) => o.Status === targetStatus);
  const joinedAfter = [];
  for (const c of coops) {
    for (const o of filteredOrders) {
      if (c.CoopID === o.CoopID) joinedAfter.push({ ...c, ...o });
    }
  }
  const afterPushdown = joinedAfter.map((r) => `${r.CoopID}:${r.OrderID}`).sort();

  return {
    targetStatus,
    intermediateRowsBeforePushdown: joinedFirst.length,
    intermediateRowsAfterPushdown: filteredOrders.length,
    rowsSaved: joinedFirst.length - filteredOrders.length,
    beforePushdown,
    afterPushdown,
    identical: JSON.stringify(beforePushdown) === JSON.stringify(afterPushdown),
  };
}

export function createLessonLabLogic(context = {}) {
  const cfg = context.manifest?.lab?.config || {};
  const datasetA = deepClone(cfg.datasetA || { Cooperative: [], OrderRecord: [] });
  const datasetB = deepClone(cfg.datasetB || { Cooperative: [], OrderRecord: [] });
  const defaultProbes = deepClone(cfg.unsafeDemoProbeTuples || []);

  return {
    getInitialState() {
      return {
        currentDatasetName: 'datasetA',
        Cooperative: deepClone(datasetA.Cooperative),
        OrderRecord: deepClone(datasetA.OrderRecord),
        unsafeTriggered: false,
        safetyFixed: false,
        counterexampleFound: false,
        divergingCoopIds: [],
        pushdownVerified: false,
        cardSubmitted: false,
      };
    },

    compute(action, input = {}, state = {}) {
      const nextState = deepClone({ ...this.getInitialState(), ...state });

      // 0. 对接公共插件 db.rel-calculus（mountRelCalculusWidget）真实计算回调
      if (action === 'plugin_compute' || action === 'evaluate_plugin_result') {
        const rawObj = input?.pluginResult || input?.result || input;
        const pluginRes = rawObj?.pluginResult || rawObj?.result || rawObj;
        if (!pluginRes || typeof pluginRes !== 'object') {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {},
            errors: [{ code: 'INVALID_PLUGIN_RESULT', message: '未收到有效的关系演算插件计算结果。', hint: '请在关系演算验证器中切换公式或构造反例。' }],
            evidencePatch: {},
            businessMessage: '未收到有效的关系演算计算结果。',
            chatTriggerEvent: null,
          };
        }

        const isUnsafe = pluginRes.isSafe === false || pluginRes.formulaId === 'unsafe_open_negation' ||
          (Array.isArray(pluginRes.errors) && pluginRes.errors.some((e) => e.code === 'UNSAFE_INFINITE_DOMAIN' || e.code === 'UNSAFE_UNBOUNDED_EXPRESSION'));

        // 反例一：无界/不安全开放否定公式 -> 记录已复现不安全错误，严禁写入修复证据
        if (isUnsafe) {
          nextState.unsafeTriggered = true;
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {
              isSafe: false,
              formula: pluginRes.formula,
              counterexamples: pluginRes.counterexamples || [],
            },
            errors: [
              {
                code: 'UNSAFE_UNBOUNDED_EXPRESSION',
                message: pluginRes.errors?.[0]?.message || '不安全关系演算表达式：缺少正向有限域限定 Cooperative(t)。',
                hint: '请切换或补全有限域限定 c ∈ Cooperative ∧ ¬∃o ∈ Orders(...) 修复为安全表达式。',
              },
            ],
            evidencePatch: {},
            businessMessage: '已复现不安全无界关系演算拦截：缺少有限域限定会导致无限结果集。',
            chatTriggerEvent: 'e07:unsafe-caught',
          };
        }

        // 反例二：安全但不等价（检出反例元组）-> 记录反例证伪证据
        const ceList = Array.isArray(pluginRes.counterexamples) ? pluginRes.counterexamples : [];
        if (pluginRes.equivalentToRef === false && ceList.length > 0) {
          const diverging = sortUnique(ceList.map((c) => c.coopId).filter(Boolean));
          nextState.counterexampleFound = true;
          nextState.divergingCoopIds = diverging;
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {
              isSafe: true,
              equivalentToRef: false,
              formula: pluginRes.formula,
              resultIds: pluginRes.resultIds || [],
              referenceIds: pluginRes.referenceIds || [],
              counterexamples: ceList,
              divergingCoopIds: diverging,
            },
            errors: pluginRes.errors?.length ? pluginRes.errors : [{ code: 'NON_EQUIVALENT_CALCULUS', message: `检测到不等价反例元组：${diverging.join(', ')}。`, hint: '请修正为安全且与基准等价的否定存在量词表达式。' }],
            evidencePatch: {
              e07_core_calculus: {
                formulaId: pluginRes.formulaId,
                resultIds: pluginRes.resultIds || [],
                referenceIds: pluginRes.referenceIds || [],
                divergingCoopIds: diverging,
                counterexamples: ceList,
                antiSpoilerChecked: true,
              },
            },
            businessMessage: `反例证伪成功！当前公式与基准不等价，检出反例元组：${diverging.join(', ') || ceList[0].detail}。`,
            chatTriggerEvent: 'e07:counterexample-found',
          };
        }

        // 正例：安全且与基准等价 -> 仅当已触发不安全错误后才写入安全修复证据（防止挂载初渲染误判过关）
        if (pluginRes.ok && pluginRes.isSafe && pluginRes.equivalentToRef === true) {
          const evidencePatch = {};
          if (nextState.unsafeTriggered) {
            nextState.safetyFixed = true;
            evidencePatch.e07_safety_error_fix = {
              triggeredError: 'UNSAFE_UNBOUNDED_EXPRESSION',
              fixedFormula: pluginRes.formula,
              leakedPhantomsAfterFix: 0,
              verified: true,
            };
          }
          if (nextState.counterexampleFound) {
            evidencePatch.e07_core_calculus = {
              formulaId: pluginRes.formulaId,
              fixedSafeFormula: pluginRes.formula,
              resultIds: pluginRes.resultIds || [],
              referenceIds: pluginRes.referenceIds || [],
              divergingCoopIds: nextState.divergingCoopIds,
              antiSpoilerChecked: true,
            };
          }
          return {
            ok: true,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {
              isSafe: true,
              equivalentToRef: true,
              formula: pluginRes.formula,
              resultIds: pluginRes.resultIds || [],
              referenceIds: pluginRes.referenceIds || [],
            },
            errors: [],
            evidencePatch,
            businessMessage: nextState.unsafeTriggered
              ? `安全等价表达式修复通过：有限域求值输出 {${(pluginRes.resultIds || []).join(', ')}}。`
              : `安全基准表达式求值输出 {${(pluginRes.resultIds || []).join(', ')}}（请继续触发无界不安全与不等价反例以完成闭环）。`,
            chatTriggerEvent: null,
          };
        }

        return {
          ok: Boolean(pluginRes.ok),
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: pluginRes,
          errors: pluginRes.errors || [],
          evidencePatch: {},
          businessMessage: '关系演算求值已刷新。',
          chatTriggerEvent: null,
        };
      }

      // 1. 安全性检测与不安全表达式拦截/修复（K038）
      if (action === 'check_safety') {
        const hasDomainGuard = input.hasDomainGuard !== undefined
          ? Boolean(input.hasDomainGuard)
          : typeof input.formula === 'string'
            ? /Cooperative\s*\(\s*t\s*\)/i.test(input.formula)
            : false;
        const includePaidFilter = Boolean(input.includePaidFilter);
        const targetStatus = input.targetStatus || '已支付';
        const probes = Array.isArray(input.probeTuples) && input.probeTuples.length > 0
          ? input.probeTuples
          : defaultProbes;

        const safety = evaluateSafety(nextState.Cooperative, nextState.OrderRecord, probes, {
          hasDomainGuard,
          includePaidFilter,
          targetStatus,
        });

        if (!safety.isSafe) {
          nextState.unsafeTriggered = true;
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {
              isSafe: false,
              formula: safety.formula,
              leakedPhantoms: safety.leakedPhantoms,
              unsafeResultIds: safety.resultIds,
            },
            errors: [
              {
                code: 'UNSAFE_UNBOUNDED_EXPRESSION',
                message: `不安全关系演算表达式（无界）：缺少正向关系域限定 Cooperative(t)，在扩展域中泄漏了 ${safety.leakedPhantoms.length} 个表外幻影元组（${safety.leakedPhantoms.join(', ')}）。`,
                hint: '请补加正向关系约束 Cooperative(t) ∧ ¬∃u(...)，把自由变量 t 严格限定在有限活动域 dom(P) 内。',
              },
            ],
            evidencePatch: {},
            businessMessage: `拦截不安全表达式！表外越界元组 ${safety.leakedPhantoms.join(', ')} 混入结果集。`,
            chatTriggerEvent: 'e07:unsafe-caught',
          };
        }

        const evidencePatch = {};
        if (nextState.unsafeTriggered) {
          nextState.safetyFixed = true;
          evidencePatch.e07_safety_error_fix = {
            triggeredError: 'UNSAFE_UNBOUNDED_EXPRESSION',
            fixedFormula: safety.formula,
            leakedPhantomsAfterFix: 0,
            verified: true,
          };
        }

        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: {
            isSafe: true,
            formula: safety.formula,
            leakedPhantoms: [],
            resultIds: safety.resultIds,
          },
          errors: [],
          evidencePatch,
          businessMessage: `安全表达式验证通过：取值严格限定在 Cooperative 活动域内，无表外幻影元组，返回 {${safety.resultIds.join(', ')}}。`,
          chatTriggerEvent: null,
        };
      }

      // 2. 动态修改/切换可控数据集并实时求值规则甲 vs 规则乙（K036 / K037 / K039）
      if (action === 'evaluate_equivalence' || action === 'inject_counterexample') {
        if (input.useDataset === 'datasetA') {
          nextState.currentDatasetName = 'datasetA';
          nextState.Cooperative = deepClone(datasetA.Cooperative);
          nextState.OrderRecord = deepClone(datasetA.OrderRecord);
        } else if (input.useDataset === 'datasetB') {
          nextState.currentDatasetName = 'datasetB';
          nextState.Cooperative = deepClone(datasetB.Cooperative);
          nextState.OrderRecord = deepClone(datasetB.OrderRecord);
        }

        if (input.addCoop && input.addCoop.CoopID) {
          if (!nextState.Cooperative.some((c) => c.CoopID === input.addCoop.CoopID)) {
            nextState.Cooperative.push(deepClone(input.addCoop));
          }
        }
        if (input.addOrder && input.addOrder.OrderID) {
          const idx = nextState.OrderRecord.findIndex((o) => o.OrderID === input.addOrder.OrderID);
          if (idx >= 0) {
            nextState.OrderRecord[idx] = deepClone(input.addOrder);
          } else {
            nextState.OrderRecord.push(deepClone(input.addOrder));
          }
        }
        if (input.updateOrderStatus && input.updateOrderStatus.OrderID) {
          const target = nextState.OrderRecord.find((o) => o.OrderID === input.updateOrderStatus.OrderID);
          if (target) target.Status = input.updateOrderStatus.Status;
        }
        if (Array.isArray(input.Cooperative)) nextState.Cooperative = deepClone(input.Cooperative);
        if (Array.isArray(input.OrderRecord)) nextState.OrderRecord = deepClone(input.OrderRecord);

        const targetStatus = input.targetStatus || '已支付';
        const quantifierMode = input.quantifierMode || 'not_exists';

        const trcRuleA = evalTrc(nextState.Cooperative, nextState.OrderRecord, { includePaidFilter: false, quantifierMode });
        const trcRuleB = evalTrc(nextState.Cooperative, nextState.OrderRecord, { includePaidFilter: true, targetStatus, quantifierMode });
        const drcRuleA = evalDrc(nextState.Cooperative, nextState.OrderRecord, { includePaidFilter: false });
        const drcRuleB = evalDrc(nextState.Cooperative, nextState.OrderRecord, { includePaidFilter: true, targetStatus });
        const algRuleA = evalAlgebra(nextState.Cooperative, nextState.OrderRecord, { includePaidFilter: false });
        const algRuleB = evalAlgebra(nextState.Cooperative, nextState.OrderRecord, { includePaidFilter: true, targetStatus });

        const allThreeEnginesMatch =
          JSON.stringify(trcRuleA) === JSON.stringify(drcRuleA) &&
          JSON.stringify(trcRuleA) === JSON.stringify(algRuleA) &&
          JSON.stringify(trcRuleB) === JSON.stringify(drcRuleB) &&
          JSON.stringify(trcRuleB) === JSON.stringify(algRuleB);

        const onlyInRuleB = trcRuleB.filter((id) => !trcRuleA.includes(id));
        const onlyInRuleA = trcRuleA.filter((id) => !trcRuleB.includes(id));
        const divergingCoopIds = sortUnique([...onlyInRuleA, ...onlyInRuleB]);
        const areEqual = divergingCoopIds.length === 0;

        const evidencePatch = {};
        let chatTriggerEvent = null;
        if (!areEqual && allThreeEnginesMatch) {
          nextState.counterexampleFound = true;
          nextState.divergingCoopIds = divergingCoopIds;
          evidencePatch.e07_core_calculus = {
            ruleA: trcRuleA,
            ruleB: trcRuleB,
            divergingCoopIds,
            allThreeEnginesMatch: true,
            antiSpoilerChecked: true,
          };
          chatTriggerEvent = 'e07:counterexample-found';
        }

        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: {
            datasetName: nextState.currentDatasetName,
            trc: { ruleA: trcRuleA, ruleB: trcRuleB },
            drc: { ruleA: drcRuleA, ruleB: drcRuleB },
            algebra: { ruleA: algRuleA, ruleB: algRuleB },
            allThreeEnginesMatch,
            areEqual,
            divergingCoopIds,
            onlyInRuleB,
          },
          errors: [],
          evidencePatch,
          businessMessage: areEqual
            ? `当前数据集上规则甲与规则乙碰巧输出相同名单 {${trcRuleA.join(', ')}}（仅是特例巧合，尚未证伪等价性）。`
            : `反例证伪成功！规则甲输出 {${trcRuleA.join(', ')}}（${trcRuleA.length}行），规则乙输出 {${trcRuleB.join(', ')}}（${trcRuleB.length}行），分叉反例元组：${divergingCoopIds.join(', ')}。`,
          chatTriggerEvent,
        };
      }

      // 3. 选择下推合法等价变换校验（K039）
      if (action === 'verify_pushdown') {
        const targetStatus = input.targetStatus || '已支付';
        const pushdown = evalSelectionPushdown(nextState.Cooperative, nextState.OrderRecord, targetStatus);
        if (pushdown.identical) nextState.pushdownVerified = true;
        return {
          ok: pushdown.identical,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: pushdown,
          errors: pushdown.identical ? [] : [{ code: 'PUSHDOWN_MISMATCH', message: '选择下推前后结果不一致', hint: '请检查连接与筛选条件' }],
          evidencePatch: {},
          businessMessage: `选择下推验证通过：结果完全一致，中间行数从 ${pushdown.intermediateRowsBeforePushdown} 行降至 ${pushdown.intermediateRowsAfterPushdown} 行。`,
          chatTriggerEvent: null,
        };
      }

      // 4. 提交反例归档卡交接
      if (action === 'submit_counterexample_card') {
        if (!nextState.safetyFixed || !nextState.counterexampleFound) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {},
            errors: [
              {
                code: 'DELIVERABLE_INCOMPLETE',
                message: '尚不能归档反例卡：需先完成不安全表达式修复并找到使规则甲/乙分叉的合法反例元组。',
                hint: '先执行 check_safety 复现并修复 UNSAFE_UNBOUNDED_EXPRESSION，再通过 evaluate_equivalence 检出取消单反例。',
              },
            ],
            evidencePatch: {},
            businessMessage: '请补齐安全性修复与取消单反例证伪后再提交归档。',
            chatTriggerEvent: null,
          };
        }
        nextState.cardSubmitted = true;
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: {
            submitted: true,
            divergingCoopIds: nextState.divergingCoopIds,
            antiSpoilerNotice: '本反例仅用于证伪口径等价性，绝不在实查月报前臆测真实 COOP_C 状态。',
          },
          errors: [],
          evidencePatch: {
            e07_deliverable_card: {
              submitted: true,
              divergingCoopIds: nextState.divergingCoopIds,
              safetyFixed: true,
            },
          },
          businessMessage: 'E07 安全关系演算与反例归档卡已通过核验并交付苏瑾！',
          chatTriggerEvent: null,
        };
      }

      return {
        ok: false,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState,
        outputs: {},
        errors: [{ code: 'UNKNOWN_ACTION', message: `未知动作：${action}`, hint: '支持 check_safety / evaluate_equivalence / inject_counterexample / verify_pushdown / submit_counterexample_card。' }],
        evidencePatch: {},
        businessMessage: `不支持的动作：${action}`,
        chatTriggerEvent: null,
      };
    },

    evaluatePluginResult(toolId, action, pluginResult, state = {}) {
      return this.compute('plugin_compute', { toolId, action, result: pluginResult }, state);
    },

    getJumpInLabState(actId, currentState = {}) {
      const base = deepClone({ ...this.getInitialState(), ...currentState });
      if (actId === 'act-3') {
        base.unsafeTriggered = true;
        base.safetyFixed = true;
      } else if (actId === 'act-4') {
        base.currentDatasetName = 'datasetB';
        base.Cooperative = deepClone(datasetB.Cooperative);
        base.OrderRecord = deepClone(datasetB.OrderRecord);
        base.unsafeTriggered = true;
        base.safetyFixed = true;
        base.counterexampleFound = true;
        base.divergingCoopIds = ['COOP_TEST_CANCEL'];
        base.pushdownVerified = true;
      }
      return base;
    },

    validateEvidence(stepId, state = {}, evidence = {}) {
      if (stepId === 'e07_safety_error_fix' || stepId === 'reproducibleErrorAndFix') {
        const ok = Boolean(state.safetyFixed || evidence.e07_safety_error_fix);
        return { passed: ok, reason: ok ? '已完成安全性纠错' : '尚未完成安全性纠错' };
      }
      if (stepId === 'e07_core_calculus' || stepId === 'coreAction') {
        const ok = Boolean(state.counterexampleFound || evidence.e07_core_calculus);
        return { passed: ok, reason: ok ? '已检出取消单反例' : '尚未构造反例分叉' };
      }
      if (stepId === 'prediction') {
        const ok = Boolean(evidence.e07_prediction);
        return { passed: ok, reason: ok ? '已完成初始预测' : '尚未完成初始预测' };
      }
      if (stepId === 'businessImpact') {
        const ok = Boolean(evidence.e07_business_impact);
        return { passed: ok, reason: ok ? '已完成业务影响解释' : '尚未填写业务影响解释' };
      }
      if (stepId === 'deliverable') {
        const ok = Boolean(evidence.e07_deliverable_card);
        return { passed: ok, reason: ok ? '已完成交接交付' : '尚未提交交接' };
      }
      return { passed: Boolean(evidence[stepId]), reason: evidence[stepId] ? '证据已就绪' : '缺少步骤证据' };
    },

    destroy() {},
  };
}

export default createLessonLabLogic;
