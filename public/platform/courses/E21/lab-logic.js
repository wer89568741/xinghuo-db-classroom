/**
 * E21（批处理边界、控制流与函数 · 岚姐说需求只改一点点）纯 ESM 动态计算逻辑
 * 零 DOM 依赖，支持 Node.js 与浏览器双端直接 import。
 * 运行口径：sandbox-compute（沙盒实算）；原生 SQL Server Msg 137 与执行计划标注“隔离实库待验证”。
 */

const SYNTHETIC_COOPS = [
  { coopId: 'COOP_A', coopName: '黔阳桥头合作社' },
  { coopId: 'COOP_B', coopName: '麻阳锦江合作社' },
  { coopId: 'COOP_C', coopName: '芷江高山果园社' },
];

const DEFAULT_PERIOD_ORDERS = [
  { orderId: 'O2101', coopId: 'COOP_A', orderDate: '2026-10-12', status: '已完成', paidAmount: 100.0, refundAmount: 0.0 },
  { orderId: 'O2102', coopId: 'COOP_B', orderDate: '2026-10-18', status: '已完成', paidAmount: 200.0, refundAmount: 30.0 },
  { orderId: 'O2103', coopId: 'COOP_C', orderDate: '2026-10-20', status: '已取消', paidAmount: 0.0, refundAmount: 0.0 },
];

function round2(v) {
  return Math.round((Number(v) + Number.EPSILON) * 100) / 100;
}

/**
 * 解析 T-SQL 脚本文本中的 GO 批处理边界，检查每批次的 DECLARE 与 @var 引用
 */
function analyzeSqlBatches(scriptText) {
  const rawBatches = String(scriptText || '')
    .split(/^\s*GO\s*(?:--.*)?$/gim)
    .map((b) => b.trim())
    .filter(Boolean);

  return rawBatches.map((code, idx) => {
    // 去掉行注释再扫描变量声明和引用
    const clean = code.replace(/--.*$/gm, '');
    const declared = new Set();
    const declareRe = /\bDECLARE\s+([^;]+)/gi;
    let m;
    while ((m = declareRe.exec(clean)) !== null) {
      const varMatches = m[1].match(/@[a-zA-Z_][a-zA-Z0-9_]*/g) || [];
      for (const v of varMatches) declared.add(v.toLowerCase());
    }

    const allRefs = new Set();
    const refMatches = clean.match(/(?<!@)@[a-zA-Z_][a-zA-Z0-9_]*/g) || [];
    for (const r of refMatches) allRefs.add(r.toLowerCase());

    const missingVars = Array.from(allRefs).filter((v) => !declared.has(v));
    return {
      batchNo: idx + 1,
      code,
      declaredVars: Array.from(declared),
      referencedVars: Array.from(allRefs),
      missingVars,
      status: missingVars.length === 0 ? 'ok' : 'scope_error',
    };
  });
}

function evaluateSingleRefundCase({ paidAmount, refundAmount, hasBeginEnd, hasEqualBranch, guardNull }) {
  const isNullInput = paidAmount === null || paidAmount === undefined || refundAmount === null || refundAmount === undefined;
  let actualBranch;
  let expectedBranch;

  if (isNullInput) {
    expectedBranch = '空值拦截';
    actualBranch = guardNull ? '空值拦截' : '未知状态(ELSE)';
  } else {
    const paid = Number(paidAmount);
    const refund = Number(refundAmount);
    if (refund <= 0) {
      expectedBranch = '无效退款';
      actualBranch = '无效退款';
    } else if (refund < paid) {
      expectedBranch = '部分退款';
      actualBranch = '部分退款';
    } else if (refund === paid) {
      expectedBranch = '整单退款';
      actualBranch = hasEqualBranch ? '整单退款' : '未知状态(ELSE)';
    } else {
      expectedBranch = '超额拒绝';
      actualBranch = '超额拒绝';
    }
  }

  const isOverRefund = !isNullInput && Number(refundAmount) > Number(paidAmount);
  const expectedAlertRows = isOverRefund ? 1 : 0;
  // 缺少 BEGIN...END 时，紧随其后的第二条 INSERT 告警语句无条件执行！
  const actualAlertRows = hasBeginEnd ? expectedAlertRows : 1;

  const branchMatched = actualBranch === expectedBranch;
  const alertMatched = actualAlertRows === expectedAlertRows;

  return {
    paidAmount,
    refundAmount,
    expectedBranch,
    actualBranch,
    expectedAlertRows,
    actualAlertRows,
    branchMatched,
    alertMatched,
    passed: branchMatched && alertMatched,
  };
}

export function createLessonLabLogic(context = {}) {
  let destroyed = false;

  function getInitialState() {
    return {
      episodeId: 'E21',
      predictionSubmitted: false,
      batchScopeFixed: false,
      controlFlowFixed: false,
      whileAndUdfDone: false,
      businessImpactSubmitted: false,
      deliverableSubmitted: false,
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
      liveVerificationNote: '适用真实 SQL，当前为沙盒实算，隔离实库待验证',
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

    const baseState = { ...getInitialState(), ...state };

    // 1. GO 批处理边界与局部变量作用域动态解析
    if (action === 'eval_batch_scope') {
      const paidAmount = Number(input.paidAmount ?? 100.0);
      const discountRate = Number(input.discountRate ?? 0.1);
      const refundAmount = Number(input.refundAmount ?? 100.0);
      const defaultBuggy = [
        `DECLARE @discountRate DECIMAL(5,2) = ${discountRate};`,
        `DECLARE @paidAmount DECIMAL(10,2) = ${paidAmount};`,
        'GO',
        `DECLARE @refundAmount DECIMAL(10,2) = ${refundAmount};`,
        'SELECT @paidAmount * (1 - @discountRate) AS NetBase, @refundAmount AS RefundAmount;',
      ].join('\n');
      const defaultFixed = defaultBuggy.replace(/\nGO\n/, '\n');

      const script = typeof input.script === 'string' && input.script.trim()
        ? input.script
        : (input.splitWithGo ? defaultBuggy : defaultFixed);

      const batches = analyzeSqlBatches(script);
      const failedBatches = batches.filter((b) => b.status === 'scope_error');

      if (failedBatches.length > 0) {
        const firstErr = failedBatches[0];
        return makeResult({
          ok: false,
          nextState: { ...baseState, lastResult: { batches } },
          outputs: {
            batchCount: batches.length,
            batches,
            sqlServerErrorNo: 137,
          },
          errors: [{
            code: 'E21_GO_SCOPE_ERROR_137',
            message: `批次 ${firstErr.batchNo} 编译失败（模拟 SQL Server Msg 137）：Must declare the scalar variable ${firstErr.missingVars.join(', ')}`,
            hint: 'GO 是客户端批处理分隔符，上一批次的局部变量在 GO 后立即销毁。请删除多余 GO 合并同一批次，或在当前批次重新 DECLARE。',
          }],
          businessMessage: `跨 GO 引用局部变量导致第 ${firstErr.batchNo} 批中断，退款脚本无法执行。`,
        });
      }

      const netBase = round2(paidAmount * (1 - discountRate));
      const outputs = {
        batchCount: batches.length,
        batches,
        paidAmount: round2(paidAmount),
        discountRate,
        refundAmount: round2(refundAmount),
        netBase,
      };
      const nextState = { ...baseState, batchScopeFixed: true, lastResult: outputs };
      return makeResult({
        ok: true,
        nextState,
        outputs,
        evidencePatch: {
          e21_batch_scope_fixed: {
            batchCount: batches.length,
            netBase,
            paidAmount: outputs.paidAmount,
            discountRate,
          },
        },
        businessMessage: `批处理作用域核验通过（共 ${batches.length} 批），动态算出折后基准 NetBase = ${netBase.toFixed(2)} 元。`,
        chatTriggerEvent: 'e21_batch_scope_fixed',
      });
    }

    // 2. IF 缺 BEGIN...END 与 CASE 边界多组输入动态测试
    if (action === 'eval_control_flow') {
      const hasBeginEnd = Boolean(input.hasBeginEnd);
      const hasEqualBranch = Boolean(input.hasEqualBranch);
      const guardNull = Boolean(input.guardNull ?? true);
      const casesInput = Array.isArray(input.cases) && input.cases.length > 0
        ? input.cases
        : [{ paidAmount: input.paidAmount ?? 100.0, refundAmount: input.refundAmount ?? 100.0 }];

      const results = casesInput.map((c) => evaluateSingleRefundCase({
        paidAmount: c.paidAmount,
        refundAmount: c.refundAmount,
        hasBeginEnd,
        hasEqualBranch,
        guardNull,
      }));

      const errors = [];
      for (const r of results) {
        if (!r.branchMatched) {
          if (r.expectedBranch === '整单退款') {
            errors.push({
              code: 'E21_CASE_MISSING_EQUAL_BOUNDARY',
              message: `边界漏洞：实付 ${r.paidAmount}、退款 ${r.refundAmount} 应为“整单退款”，实际落入“${r.actualBranch}”`,
              hint: '请在 CASE 中补全 WHEN @RefundAmount = @PaidAmount THEN N\'整单退款\' 分支。',
            });
          } else {
            errors.push({
              code: 'E21_CASE_NULL_FALLTHROUGH',
              message: `空值边界漏判：输入含 NULL 时落入“${r.actualBranch}”`,
              hint: '请在 CASE 首位增加 WHEN @RefundAmount IS NULL OR @PaidAmount IS NULL THEN N\'空值拦截\'。',
            });
          }
        }
        if (!r.alertMatched) {
          errors.push({
            code: 'E21_IF_MISSING_BEGIN_END',
            message: `缩进陷阱：退款 ${r.refundAmount}（未超实付 ${r.paidAmount}）却误插入 ${r.actualAlertRows} 条超额告警日志！`,
            hint: 'T-SQL 不按缩进划代码块，请用 BEGIN...END 包裹 IF 分支内的多条语句。',
          });
        }
      }

      const outputs = {
        hasBeginEnd,
        hasEqualBranch,
        guardNull,
        caseCount: results.length,
        passedCount: results.filter((r) => r.passed).length,
        results,
      };

      if (errors.length > 0) {
        return makeResult({
          ok: false,
          nextState: { ...baseState, lastResult: outputs },
          outputs,
          errors,
          businessMessage: `控制流测试发现 ${errors.length} 处缺陷，正常退款或整单退完边界将出现误判。`,
        });
      }

      const nextState = { ...baseState, controlFlowFixed: true, lastResult: outputs };
      return makeResult({
        ok: true,
        nextState,
        outputs,
        evidencePatch: {
          e21_control_flow_fixed: {
            caseCount: results.length,
            passedCount: results.length,
            results,
          },
        },
        businessMessage: `全部 ${results.length} 组退款边界与 IF 代码块校验 100% 通过，零误写日志、零边界穿透。`,
        chatTriggerEvent: 'e21_control_flow_fixed',
      });
    }

    // 3. WHILE 循环终止条件防死循环与集合查询等价对照
    if (action === 'eval_while_loop') {
      const items = Array.isArray(input.items) && input.items.length > 0
        ? input.items.map(Number)
        : [20.0, 30.0, 50.0];
      const hasStepIncrement = Boolean(input.hasStepIncrement);
      const maxGuard = Number.isInteger(input.maxGuard) && input.maxGuard > 0 ? input.maxGuard : 50;

      const setBasedSum = round2(items.reduce((acc, v) => acc + v, 0));
      let idx = 0;
      let iterations = 0;
      let loopSum = 0;
      let guardTriggered = false;

      while (idx < items.length) {
        iterations += 1;
        loopSum = round2(loopSum + items[idx]);
        if (hasStepIncrement) {
          idx += 1;
        }
        if (iterations >= maxGuard && idx < items.length) {
          guardTriggered = true;
          break;
        }
      }

      const outputs = {
        items,
        hasStepIncrement,
        maxGuard,
        iterations,
        loopSum,
        setBasedSum,
        guardTriggered,
        matchesSetQuery: !guardTriggered && Math.abs(loopSum - setBasedSum) < 1e-9,
      };

      if (guardTriggered) {
        return makeResult({
          ok: false,
          nextState: { ...baseState, lastResult: outputs },
          outputs,
          errors: [{
            code: 'E21_WHILE_INFINITE_LOOP',
            message: `死循环熔断：循环体缺失步进语句（SET @idx = @idx + 1），执行达最大护栏 ${maxGuard} 次仍停留在第 1 项`,
            hint: 'WHILE 循环必须保证每条分支推进终止条件；汇总类计算更应优先改用 SUM() 集合查询。',
          }],
          businessMessage: '触发 WHILE 死循环护栏告警，若在生产库运行将持续占满会话资源。',
        });
      }

      const nextState = { ...baseState, whileAndUdfDone: true, lastResult: outputs };
      return makeResult({
        ok: true,
        nextState,
        outputs,
        evidencePatch: {
          e21_while_and_udf_done: {
            iterations,
            loopSum,
            setBasedSum,
            matchesSetQuery: true,
          },
        },
        businessMessage: `WHILE 循环在 ${iterations} 轮后正常终止，汇总 ${loopSum.toFixed(2)} 元与集合查询 SUM() 完全一致。`,
      });
    }

    // 4. 三类自定义函数（标量 / 内联表值 / 多语句表值）动态实算
    if (action === 'eval_udf') {
      const udfType = String(input.udfType || 'inline_tvf');
      if (udfType === 'scalar') {
        const res = evaluateSingleRefundCase({
          paidAmount: input.paidAmount ?? 100.0,
          refundAmount: input.refundAmount ?? 100.0,
          hasBeginEnd: true,
          hasEqualBranch: true,
          guardNull: true,
        });
        const outputs = {
          udfType: 'scalar',
          functionName: 'dbo.fn_CalcRefundStatus',
          input: { paidAmount: res.paidAmount, refundAmount: res.refundAmount },
          returnValue: res.actualBranch,
        };
        return makeResult({
          ok: true,
          nextState: { ...baseState, whileAndUdfDone: true, lastResult: outputs },
          outputs,
          evidencePatch: { e21_udf_scalar_tested: outputs },
          businessMessage: `标量函数 dbo.fn_CalcRefundStatus 返回：${res.actualBranch}。`,
        });
      }

      const startDate = String(input.startDate || '2026-10-01');
      const endDate = String(input.endDate || '2026-10-31');
      const orders = Array.isArray(input.orders) ? input.orders : DEFAULT_PERIOD_ORDERS;

      if (udfType === 'inline_tvf') {
        // 内联表值函数：LEFT JOIN 保留零成交合作社（COOP_C）
        const rows = SYNTHETIC_COOPS.map((coop) => {
          const validOrders = orders.filter(
            (o) => o.coopId === coop.coopId
              && o.status !== '已取消'
              && o.orderDate >= startDate
              && o.orderDate <= endDate
          );
          const validPaidSum = round2(validOrders.reduce((s, o) => s + Number(o.paidAmount || 0), 0));
          const refundSum = round2(validOrders.reduce((s, o) => s + Number(o.refundAmount || 0), 0));
          return {
            coopId: coop.coopId,
            coopName: coop.coopName,
            validOrderCount: validOrders.length,
            validPaidSum,
            refundSum,
            netSettlement: round2(validPaidSum - refundSum),
          };
        });
        const outputs = {
          udfType: 'inline_tvf',
          functionName: 'dbo.tvf_CoopPeriodSummary',
          period: { startDate, endDate },
          rowCount: rows.length,
          rows,
        };
        return makeResult({
          ok: true,
          nextState: { ...baseState, whileAndUdfDone: true, lastResult: outputs },
          outputs,
          evidencePatch: { e21_while_and_udf_done: { udfType, rowCount: rows.length } },
          businessMessage: `内联表值函数返回全部 ${rows.length} 家合作社区间汇总（保留 COOP_C 零成交行）。`,
        });
      }

      // multi_tvf 多语句表值函数
      const targetCoop = input.coopId ? String(input.coopId) : null;
      const filtered = orders.filter((o) => (!targetCoop || o.coopId === targetCoop) && o.orderDate >= startDate && o.orderDate <= endDate);
      const rows = filtered.map((o) => {
        const evalRes = evaluateSingleRefundCase({
          paidAmount: o.paidAmount,
          refundAmount: o.refundAmount,
          hasBeginEnd: true,
          hasEqualBranch: true,
          guardNull: true,
        });
        return {
          orderId: o.orderId,
          coopId: o.coopId,
          paidAmount: o.paidAmount,
          refundAmount: o.refundAmount,
          refundStatus: evalRes.actualBranch,
          auditFlag: evalRes.expectedAlertRows > 0 ? 'RISK_OVER_REFUND' : 'NORMAL',
        };
      });
      const outputs = {
        udfType: 'multi_tvf',
        functionName: 'dbo.mstvf_RefundAuditDetail',
        rowCount: rows.length,
        rows,
      };
      return makeResult({
        ok: true,
        nextState: { ...baseState, whileAndUdfDone: true, lastResult: outputs },
        outputs,
        evidencePatch: { e21_udf_multi_tvf_tested: { rowCount: rows.length } },
        businessMessage: `多语句表值函数生成 ${rows.length} 条退款审计明细。`,
      });
    }

    if (action === 'submit_prediction') {
      const ok = input.choiceId === 'pred-e21-right' || input.choiceId === 'rep-e21-catch';
      return makeResult({
        ok,
        nextState: { ...baseState, predictionSubmitted: ok ? true : baseState.predictionSubmitted },
        outputs: { choiceId: input.choiceId, matched: ok },
        errors: ok ? [] : [{ code: 'E21_PREDICTION_MISMATCH', message: '请检查 GO 跨批作用域、IF 缩进与 100.00 等号边界', hint: 'GO 会销毁上一批局部变量，且 CASE 漏写了等号。' }],
        evidencePatch: ok ? { e21_prediction_done: { choiceId: input.choiceId } } : {},
      });
    }

    if (action === 'submit_business_impact') {
      const summary = String(input.explanation || input.text || input.impact || input.summary || '').trim();
      const ok = summary.length >= 8;
      return makeResult({
        ok,
        nextState: { ...baseState, businessImpactSubmitted: ok ? true : baseState.businessImpactSubmitted },
        outputs: { summary },
        errors: ok ? [] : [{ code: 'E21_IMPACT_TOO_SHORT', message: '业务影响说明过短', hint: '请写清等号漏测、误写日志与死循环的业务后果。' }],
        evidencePatch: ok ? { e21_business_impact_done: { summary } } : {},
      });
    }

    if (action === 'submit_deliverable') {
      const liveDisclaimer = Boolean(input.includeLiveDisclaimer ?? true);
      if (!liveDisclaimer) {
        return makeResult({
          ok: false,
          nextState: baseState,
          outputs: {},
          errors: [{ code: 'E21_MISSING_LIVE_DISCLAIMER', message: '必须如实标注“隔离实库待验证”', hint: '不得把沙盒模拟冒充 SSMS 实测。' }],
        });
      }
      return makeResult({
        ok: true,
        nextState: { ...baseState, deliverableSubmitted: true },
        outputs: { status: 'submitted_to_xu_and_su', liveDisclaimer },
        evidencePatch: { e21_deliverable_done: { target: 'xu', liveDisclaimer } },
        businessMessage: '已提交工单 T08A（下）退款脚本排查与函数封装报告。',
        chatTriggerEvent: 'e21_deliverable_done',
      });
    }

    // 5. 对接公共插件 db.tsql-lab（analyze_batches / plugin_compute）
    if (action === 'analyze_batches' || action === 'plugin_compute') {
      const raw = input && input.pluginResult ? input.pluginResult : input;
      const res = raw && raw.result && typeof raw.result === 'object' ? raw.result : raw;
      if (!res || typeof res !== 'object') {
        return makeResult({
          ok: false,
          nextState: baseState,
          outputs: {},
          errors: [{ code: 'E21_EMPTY_PLUGIN_RESULT', message: '未收到批处理与函数分析结果', hint: '请在编辑器输入 T-SQL 脚本并运行。' }],
        });
      }
      if (res.ok === false || (Array.isArray(res.errors) && res.errors.length > 0)) {
        return makeResult({
          ok: false,
          nextState: { ...baseState, lastResult: res },
          outputs: res,
          errors: Array.isArray(res.errors) && res.errors.length > 0
            ? res.errors
            : [{ code: 'E21_GO_SCOPE_ERROR_137', message: '跨 GO 批处理变量作用域校验失败', hint: '请合并批次或在当前批次重新 DECLARE 变量。' }],
          businessMessage: '触发 GO 批处理作用域或控制流反例错误，请修正后重测。',
        });
      }
      const nextState = { ...baseState, batchScopeFixed: true, lastResult: res };
      const evidencePatch = {
        e21_batch_scope_fixed: {
          batchCount: res.batchCount || 1,
          executionLabel: '沙盒实算',
        },
      };
      const refundList = Array.isArray(res.refundCases)
        ? res.refundCases
        : (Array.isArray(res.refundResults) ? res.refundResults : []);
      if (refundList.length > 0 && refundList.every((r) => r.ok !== false && r.code !== 'UNKNOWN')) {
        nextState.controlFlowFixed = true;
        evidencePatch.e21_control_flow_fixed = {
          caseCount: refundList.length,
          cases: refundList,
          executionLabel: '沙盒实算',
        };
      }
      const whileRep = res.whileReport || res.whileResult;
      if (whileRep && (whileRep.terminated === true || whileRep.terminatedSafely === true)) {
        nextState.whileAndUdfDone = true;
        evidencePatch.e21_while_and_udf_done = {
          iterations: whileRep.iterations,
          executionLabel: '沙盒实算',
        };
      }
      return makeResult({
        ok: true,
        nextState,
        outputs: res,
        evidencePatch,
        businessMessage: `全部 ${res.batchCount || 1} 批次变量作用域校验通过。`,
        chatTriggerEvent: 'e21_batch_scope_fixed',
      });
    }

    return makeResult({
      ok: false,
      nextState: baseState,
      outputs: {},
      errors: [{ code: 'E21_UNKNOWN_ACTION', message: `未知操作: ${action}`, hint: '支持 eval_batch_scope / eval_control_flow / eval_while_loop / eval_udf / analyze_batches' }],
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
      s.batchScopeFixed = true;
    }
    if (actId === 'act-4') {
      s.predictionSubmitted = true;
      s.batchScopeFixed = true;
      s.controlFlowFixed = true;
    }
    if (actId === 'act-5') {
      s.predictionSubmitted = true;
      s.batchScopeFixed = true;
      s.controlFlowFixed = true;
      s.whileAndUdfDone = true;
    }
    return s;
  }

  function validateEvidence(stepId, state = {}, evidence = {}) {
    if (evidence && evidence[stepId]) return { passed: true, reason: `证据 ${stepId} 已记录` };
    if (stepId === 'e21_prediction_done' && state.predictionSubmitted) return { passed: true, reason: '已完成预测' };
    if (stepId === 'e21_batch_scope_fixed' && state.batchScopeFixed) return { passed: true, reason: '已修复 GO 作用域' };
    if (stepId === 'e21_control_flow_fixed' && state.controlFlowFixed) return { passed: true, reason: '已修复控制流边界' };
    if (stepId === 'e21_business_impact_done' && state.businessImpactSubmitted) return { passed: true, reason: '已完成业务影响说明' };
    if (stepId === 'e21_deliverable_done' && state.deliverableSubmitted) return { passed: true, reason: '已提交报告' };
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
