/**
 * E20（变量、数据类型与表达式 · 少了一分钱）纯 ESM 动态计算逻辑
 * 零 DOM 依赖，支持 Node.js 与浏览器双端直接 import。
 * 运行口径：sandbox-compute（沙盒实算）；原生 SQL Server 报错与标度推导标注“隔离实库待验证”。
 */

const SAMPLE_ORDERS_FOR_VAR = {
  O2001: 120.0,
  O2002: 200.0,
  O2003: 85.5,
};

const DEFAULT_FILTER_ORDERS = [
  { id: 'O2001', coopId: 'COOP_A', status: '已支付', amount: 20.0 },
  { id: 'O2002', coopId: 'COOP_A', status: '已支付', amount: 150.0 },
  { id: 'O2003', coopId: 'COOP_B', status: '已完成', amount: 120.0 },
  { id: 'O2004', coopId: 'COOP_C', status: '已取消', amount: 180.0 },
];

function roundTo(val, digits) {
  const factor = 10 ** digits;
  return Math.round((val + Number.EPSILON) * factor) / factor;
}

function formatFixed(val, digits) {
  return Number(roundTo(val, digits)).toFixed(digits);
}

/**
 * 估算 GBK/非 Unicode 字节长度（中文按 2 字节、ASCII 按 1 字节）
 */
function calcAnsiByteLength(str) {
  let bytes = 0;
  for (const ch of String(str)) {
    bytes += ch.charCodeAt(0) > 127 ? 2 : 1;
  }
  return bytes;
}

export function createLessonLabLogic(context = {}) {
  let destroyed = false;

  function getInitialState() {
    return {
      episodeId: 'E20',
      predictionSubmitted: false,
      observedIntOrNullBug: false,
      ratioFixed: false,
      couponSplitClosed: false,
      nullPrecedenceFixed: false,
      varAssignmentChecked: false,
      businessImpactSubmitted: false,
      deliverableSubmitted: false,
      lastCalc: null,
      history: [],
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

    // 1. 比例与类型精度动态计算（INT 截断 / FLOAT 漂移 / DECIMAL 精确）
    if (action === 'eval_ratio') {
      const numerator = Number(input.numerator ?? 60);
      const denominator = Number(input.denominator ?? 100);
      const calcType = String(input.calcType || 'DECIMAL').toUpperCase();
      const scale = Number.isInteger(input.scale) ? Math.min(Math.max(input.scale, 0), 8) : 4;

      if (!['INT', 'FLOAT', 'DECIMAL'].includes(calcType)) {
        return makeResult({
          ok: false,
          nextState: baseState,
          outputs: { calcType },
          errors: [{ code: 'E20_INVALID_CALC_TYPE', message: `不支持的计算类型: ${calcType}`, hint: '仅支持 INT / FLOAT / DECIMAL 三类类型对比' }],
        });
      }

      if (!Number.isFinite(numerator) || !Number.isFinite(denominator)) {
        return makeResult({
          ok: false,
          nextState: baseState,
          outputs: {},
          errors: [{ code: 'E20_INVALID_NUMBER', message: '分子或分母不是有效数字', hint: '请输入合法数值' }],
        });
      }
      if (denominator === 0) {
        return makeResult({
          ok: false,
          nextState: baseState,
          outputs: { numerator, denominator, calcType },
          errors: [{
            code: 'E20_DIV_BY_ZERO',
            message: '模拟 SQL Server Msg 8134：遇到以零作除数错误',
            hint: '分母不可为 0，请使用 NULLIF(@orig, 0) 防护或输入非零原价。',
          }],
          businessMessage: '触发除零异常，实付比例无法计算。',
        });
      }

      const exactRatio = numerator / denominator;

      if (calcType === 'INT') {
        const intNum = Math.trunc(numerator);
        const intDen = Math.trunc(denominator);
        const intResult = Math.trunc(intNum / intDen);
        const loss = roundTo(exactRatio - intResult, 6);
        const truncated = Math.abs(loss) > 1e-9;

        const outputs = {
          calcType: 'INT',
          expression: `CAST(${intNum} AS INT) / CAST(${intDen} AS INT)`,
          result: intResult,
          exactReference: roundTo(exactRatio, scale),
          truncationLoss: loss,
          commissionOn1000: roundTo(intResult * 1000, 2),
          expectedCommissionOn1000: roundTo(exactRatio * 1000, 2),
        };
        const nextState = { ...baseState, lastCalc: outputs };

        if (truncated) {
          return makeResult({
            ok: false,
            nextState,
            outputs,
            errors: [{
              code: 'E20_INT_DIV_TRUNCATION',
              message: `整数除法截断：${intNum} / ${intDen} = ${intResult}（丢失小数 ${loss}）`,
              hint: 'T-SQL 中两个 INT 相除直接向零截断小数，请改用 DECIMAL(10,4) 显式转换任一操作数。',
            }],
            businessMessage: `按 INT 除法算得比例 ${intResult}，导致 1000 元基数提成少算 ${roundTo((exactRatio - intResult) * 1000, 2)} 元！`,
          });
        }
        return makeResult({
          ok: true,
          nextState,
          outputs,
          businessMessage: `整除场景下 ${intNum}/${intDen}=${intResult} 未发生小数丢失，但非整除订单仍存在截断风险。`,
        });
      }

      if (calcType === 'FLOAT') {
        const floatA = Number(input.floatA ?? 0.1);
        const floatB = Number(input.floatB ?? 0.2);
        const floatSum = floatA + floatB;
        const expectedDecSum = roundTo(floatA + floatB, 2);
        const hasDrift = Math.abs(floatSum - expectedDecSum) > 0;
        const ratioVal = numerator / denominator;
        const outputs = {
          calcType: 'FLOAT',
          ratioResult: ratioVal,
          floatAddExpression: `CAST(${floatA} AS FLOAT) + CAST(${floatB} AS FLOAT)`,
          floatAddResult: floatSum,
          decimalExpectedSum: expectedDecSum,
          binaryDriftDetected: hasDrift,
        };
        const nextState = { ...baseState, lastCalc: outputs };
        return makeResult({
          ok: false,
          nextState,
          outputs,
          errors: [{
            code: 'E20_FLOAT_PRECISION_RISK',
            message: `FLOAT 属于二进制近似浮点类型（示例 ${floatA} + ${floatB} = ${floatSum}），不可用于货币对账`,
            hint: '请改用精确十进制类型 DECIMAL(10,2) 或 DECIMAL(10,4)。',
          }],
          businessMessage: 'FLOAT 存在 IEEE-754 尾数误差，财务结算禁止使用 FLOAT。',
        });
      }

      // DECIMAL 精确计算
      const decResult = roundTo(exactRatio, scale);
      const outputs = {
        calcType: 'DECIMAL',
        scale,
        expression: `CAST(${numerator} AS DECIMAL(10,${scale})) / ${denominator}`,
        result: decResult,
        formatted: formatFixed(decResult, scale),
        commissionOn1000: roundTo(decResult * 1000, 2),
      };
      const nextState = {
        ...baseState,
        ratioFixed: true,
        lastCalc: outputs,
      };
      return makeResult({
        ok: true,
        nextState,
        outputs,
        evidencePatch: {
          e20_ratio_fixed: {
            numerator,
            denominator,
            result: decResult,
            formatted: outputs.formatted,
            executionLabel: '沙盒实算',
          },
        },
        businessMessage: `已使用 DECIMAL(10,${scale}) 精确算出实付比例 ${outputs.formatted}，消除整数除法截断。`,
        chatTriggerEvent: 'e20_ratio_fixed',
      });
    }

    // 2. 优惠券分摊与 0.01 元尾差动态拆解
    if (action === 'split_coupon') {
      const totalAmount = Number(input.totalAmount ?? 10.0);
      const shares = Number(input.shares ?? 3);
      const remainderPolicy = String(input.remainderPolicy || 'drop');
      const ALLOWED_POLICIES = ['drop', 'first', 'last', 'platform'];

      if (!ALLOWED_POLICIES.includes(remainderPolicy)) {
        return makeResult({
          ok: false,
          nextState: baseState,
          outputs: { totalAmount, shares, remainderPolicy, balanced: false },
          errors: [{
            code: 'E20_INVALID_REMAINDER_POLICY',
            message: `非法尾差处理策略: ${remainderPolicy}`,
            hint: '仅允许使用 drop（反例演示）/ first（归首项）/ last（归末项）/ platform（平台承担）。',
          }],
          businessMessage: '拒绝非法尾差策略，财务分摊必须采用明确合规的入账口径。',
        });
      }

      if (!Number.isFinite(totalAmount) || totalAmount <= 0 || !Number.isInteger(shares) || shares <= 0) {
        return makeResult({
          ok: false,
          nextState: baseState,
          outputs: {},
          errors: [{ code: 'E20_INVALID_SPLIT_PARAM', message: '优惠总额与份数必须为正数', hint: '请检查 totalAmount 与 shares' }],
        });
      }

      const totalCents = Math.round(totalAmount * 100);
      const eachCents = Math.floor(totalCents / shares);
      const naiveSumCents = eachCents * shares;
      const remainderCents = totalCents - naiveSumCents;
      const naiveEach = eachCents / 100;
      const naiveSum = naiveSumCents / 100;
      const remainder = remainderCents / 100;

      const allocations = Array.from({ length: shares }, () => naiveEach);
      let platformSubsidy = 0;

      if (remainderPolicy === 'drop' && remainderCents !== 0) {
        const outputs = {
          totalAmount: roundTo(totalAmount, 2),
          shares,
          exactQuotient: roundTo(totalAmount / shares, 6),
          roundedEach: naiveEach,
          naiveSum,
          remainder,
          remainderPolicy,
          allocations,
        };
        return makeResult({
          ok: false,
          nextState: { ...baseState, lastCalc: outputs },
          outputs,
          errors: [{
            code: 'E20_PENNY_REMAINDER_DROPPED',
            message: `逐行保留两位小数合计 ${naiveSum.toFixed(2)} 元，与总额 ${totalAmount.toFixed(2)} 元存在 ${remainder.toFixed(2)} 元尾差，严禁静默丢弃！`,
            hint: '请显式选择尾差归属方案（first 归首项 / last 归末项 / platform 平台承担）并呈报业务方确认。',
          }],
          businessMessage: `分摊出现 ${remainder.toFixed(2)} 元尾差，直接丢弃会导致每日对账不平。`,
        });
      }

      if (remainderCents !== 0) {
        if (remainderPolicy === 'first') {
          allocations[0] = roundTo((eachCents + remainderCents) / 100, 2);
        } else if (remainderPolicy === 'last') {
          allocations[shares - 1] = roundTo((eachCents + remainderCents) / 100, 2);
        } else if (remainderPolicy === 'platform') {
          platformSubsidy = remainder;
        }
      }

      const closedSum = roundTo(
        allocations.reduce((acc, v) => acc + v, 0) + platformSubsidy,
        2
      );
      const outputs = {
        totalAmount: roundTo(totalAmount, 2),
        shares,
        exactQuotient: roundTo(totalAmount / shares, 6),
        roundedEach: naiveEach,
        naiveSum,
        remainder,
        remainderPolicy,
        allocations,
        platformSubsidy,
        closedSum,
        balanced: Math.abs(closedSum - roundTo(totalAmount, 2)) < 1e-9,
      };
      const nextState = { ...baseState, couponSplitClosed: true, lastCalc: outputs };
      return makeResult({
        ok: true,
        nextState,
        outputs,
        evidencePatch: {
          e20_coupon_split_closed: {
            totalAmount: outputs.totalAmount,
            shares,
            remainder,
            remainderPolicy,
            allocations,
            closedSum,
          },
        },
        businessMessage: `采用 ${remainderPolicy} 方案后分摊闭合至 ${closedSum.toFixed(2)} 元（尾差 ${remainder.toFixed(2)} 元明示入账）。`,
      });
    }

    // 3. NULL 传播与 AND/OR 运算符优先级动态验证
    if (action === 'eval_null_and_precedence') {
      const orderAmount = Number(input.orderAmount ?? 100.0);
      const couponValue = input.couponValue === undefined ? null : input.couponValue;
      const useCoalesce = Boolean(input.useCoalesce);
      const coopName = String(input.coopName ?? '桥头社');
      const remarkValue = input.remarkValue === undefined ? null : input.remarkValue;
      const useParentheses = Boolean(input.useParentheses);
      const threshold = Number(input.amountThreshold ?? 100.0);
      const orders = Array.isArray(input.testOrders) && input.testOrders.length > 0
        ? input.testOrders
        : DEFAULT_FILTER_ORDERS;

      // NULL 算术与字符串拼接
      const payableAmount = couponValue === null
        ? (useCoalesce ? roundTo(orderAmount - 0, 2) : null)
        : roundTo(orderAmount - Number(couponValue), 2);
      const orderTag = remarkValue === null
        ? (useCoalesce ? `${coopName}-无备注` : null)
        : `${coopName}-${remarkValue}`;

      // 逻辑优先级筛选：无括号 AND 高于 OR vs 有括号 (OR) AND
      const matchedOrders = orders.filter((o) => {
        if (useParentheses) {
          return (o.status === '已支付' || o.status === '已完成') && Number(o.amount) >= threshold;
        }
        return o.status === '已支付' || (o.status === '已完成' && Number(o.amount) >= threshold);
      });
      const leakedSmallOrders = matchedOrders.filter((o) => Number(o.amount) < threshold);

      const errors = [];
      if (payableAmount === null || orderTag === null) {
        errors.push({
          code: 'E20_NULL_PROPAGATION',
          message: `NULL 传染生效：实付金额=${String(payableAmount)}，订单标签=${String(orderTag)}`,
          hint: '在 T-SQL 中任何数值或字符串与 NULL 做算术/拼接运算都会变 NULL，请启用 COALESCE/ISNULL 防护。',
        });
      }
      if (!useParentheses && leakedSmallOrders.length > 0) {
        errors.push({
          code: 'E20_PRECEDENCE_LEAK',
          message: `运算优先级错筛：无括号时 AND 优先于 OR，误放行 ${leakedSmallOrders.length} 笔低于 ${threshold} 元的订单（${leakedSmallOrders.map((o) => o.id).join(', ')}）`,
          hint: '请为 (Status = N\'已支付\' OR Status = N\'已完成\') 加上显式括号后再与 Amount >= 100 做 AND。',
        });
      }

      const outputs = {
        orderAmount,
        couponValue,
        useCoalesce,
        payableAmount,
        orderTag,
        useParentheses,
        threshold,
        matchedOrderIds: matchedOrders.map((o) => o.id),
        leakedOrderIds: leakedSmallOrders.map((o) => o.id),
      };

      if (errors.length > 0) {
        return makeResult({
          ok: false,
          nextState: { ...baseState, lastCalc: outputs },
          outputs,
          errors,
          businessMessage: `检测到 ${errors.length} 处表达式缺陷，可能导致实付清空或低额订单误入满额结算单。`,
        });
      }

      const nextState = { ...baseState, nullPrecedenceFixed: true, lastCalc: outputs };
      return makeResult({
        ok: true,
        nextState,
        outputs,
        evidencePatch: {
          e20_null_precedence_fixed: {
            payableAmount,
            orderTag,
            matchedOrderIds: outputs.matchedOrderIds,
            leakedCount: 0,
          },
        },
        businessMessage: `NULL 防护与显式括号全部生效：实付 ${payableAmount.toFixed(2)} 元，命中 ${matchedOrders.length} 笔合规订单，零误放行。`,
        chatTriggerEvent: 'e20_null_precedence_fixed',
      });
    }

    // 4. 变量赋值（SET vs SELECT 0 行残留）与 VARCHAR/NVARCHAR 中文截断
    if (action === 'eval_var_assignment') {
      const prevAmount = Number(input.prevAmount ?? 200.0);
      const queryOrderId = String(input.queryOrderId || 'O9999');
      const assignMode = String(input.assignMode || 'SELECT').toUpperCase();
      const resetBeforeQuery = Boolean(input.resetBeforeQuery);
      const textSample = input.textSample !== undefined ? String(input.textSample) : '黔阳冰糖橙';
      const charType = String(input.charType || 'NVARCHAR').toUpperCase();
      const charLen = Number(input.charLen ?? 10);

      const hasRow = Object.prototype.hasOwnProperty.call(SAMPLE_ORDERS_FOR_VAR, queryOrderId);
      const rowCount = hasRow ? 1 : 0;
      let nextAmount = resetBeforeQuery ? null : prevAmount;
      if (hasRow) {
        nextAmount = SAMPLE_ORDERS_FOR_VAR[queryOrderId];
      } else if (assignMode === 'SET') {
        nextAmount = null;
      }

      const errors = [];
      if (!hasRow && assignMode === 'SELECT' && !resetBeforeQuery && nextAmount === prevAmount) {
        errors.push({
          code: 'E20_SELECT_STALE_VAR',
          message: `串单风险：查询 ${queryOrderId} 返回 0 行（@@ROWCOUNT=0），SELECT 赋值保留了上一单旧值 ${prevAmount.toFixed(2)}`,
          hint: '单值查询请改用 SET @amt = (SELECT ...)，或在使用 SELECT 赋值前显式重置为 NULL 并立刻检查 @@ROWCOUNT。',
        });
      }

      const requiredLen = charType === 'VARCHAR' ? calcAnsiByteLength(textSample) : Array.from(textSample).length;
      if (requiredLen > charLen) {
        errors.push({
          code: 'E20_VARCHAR_TRUNCATION',
          message: `字符截断：${charType}(${charLen}) 仅能容纳 ${charLen} ${charType === 'VARCHAR' ? '字节' : '字符'}，无法完整存储“${textSample}”（需 ${requiredLen}）`,
          hint: '中文商品/合作社名称请使用足够长度的 NVARCHAR(n) 并加 N\'...\' 前缀。',
        });
      }

      const outputs = {
        queryOrderId,
        rowCount,
        assignMode,
        resetBeforeQuery,
        prevAmount,
        resultAmount: nextAmount,
        charCheck: { charType, charLen, textSample, requiredLen, fits: requiredLen <= charLen },
      };

      return makeResult({
        ok: errors.length === 0,
        nextState: { ...baseState, varAssignmentChecked: errors.length === 0, lastCalc: outputs },
        outputs,
        errors,
        evidencePatch: errors.length === 0 ? { e20_var_assignment_checked: outputs } : {},
        businessMessage: errors.length === 0
          ? `变量赋值与字符类型核验通过（@@ROWCOUNT=${rowCount}，结果=${String(nextAmount)}）。`
          : '检测到变量残留旧值或字符截断隐患。',
      });
    }

    // 5. 课堂预测 / 业务影响 / 交接确认
    if (action === 'submit_prediction') {
      const choiceId = String(input.choiceId || '');
      const ok = choiceId === 'pred-diff' || choiceId === 'rep-e20-split';
      return makeResult({
        ok,
        nextState: { ...baseState, predictionSubmitted: ok ? true : baseState.predictionSubmitted },
        outputs: { choiceId, matched: ok },
        errors: ok ? [] : [{ code: 'E20_PREDICTION_MISMATCH', message: '两张异常单成因并不相同', hint: '请分别思考 60/100 截断与 10/3 循环小数舍入的差异。' }],
        evidencePatch: ok ? { e20_prediction_done: { choiceId } } : {},
        businessMessage: ok ? '预测准确：已区分整数除法截断与舍入尾差。' : '请重新核对两种异常成因。',
      });
    }

    if (action === 'submit_business_impact') {
      const summary = String(input.explanation || input.text || input.impact || input.summary || '').trim();
      const ok = summary.length >= 8;
      return makeResult({
        ok,
        nextState: { ...baseState, businessImpactSubmitted: ok ? true : baseState.businessImpactSubmitted },
        outputs: { summary },
        errors: ok ? [] : [{ code: 'E20_IMPACT_TOO_SHORT', message: '业务影响说明过于简略', hint: '请明确区分技术修复项与 0.01 元业务拍板项。' }],
        evidencePatch: ok ? { e20_business_impact_done: { summary } } : {},
        businessMessage: ok ? '业务影响分栏说明已归档。' : '请补充业务影响分析。',
      });
    }

    if (action === 'submit_deliverable') {
      const policy = String(input.recommendedPolicy || 'first');
      const liveDisclaimer = Boolean(input.includeLiveDisclaimer ?? true);
      if (!['first', 'last', 'platform'].includes(policy)) {
        return makeResult({
          ok: false,
          nextState: baseState,
          outputs: { policy, liveDisclaimer },
          errors: [{ code: 'E20_INVALID_REMAINDER_POLICY', message: `交接请示函尾差建议方案非法: ${policy}`, hint: '仅允许选填 first / last / platform。' }],
        });
      }
      if (!liveDisclaimer) {
        return makeResult({
          ok: false,
          nextState: baseState,
          outputs: { policy, liveDisclaimer },
          errors: [{ code: 'E20_MISSING_LIVE_DISCLAIMER', message: '交接请示函必须如实标注“隔离实库待验证”', hint: '严禁将沙盒实算冒充 SQL Server 实测通过。' }],
        });
      }
      return makeResult({
        ok: true,
        nextState: { ...baseState, deliverableSubmitted: true },
        outputs: { policy, liveDisclaimer, status: 'submitted_to_xu' },
        evidencePatch: { e20_deliverable_done: { policy, liveDisclaimer, target: 'xu' } },
        businessMessage: '已向许岚提交 T08A（上）精度修复与 0.01 元尾差归属请示函。',
        chatTriggerEvent: 'e20_deliverable_done',
      });
    }

    // 6. 对接公共插件 db.tsql-lab（eval_precision / plugin_compute）
    if (action === 'eval_precision' || action === 'plugin_compute') {
      const raw = input && input.pluginResult ? input.pluginResult : input;
      const res = raw && raw.result && typeof raw.result === 'object' ? raw.result : raw;
      if (!res || typeof res !== 'object') {
        return makeResult({
          ok: false,
          nextState: baseState,
          outputs: {},
          errors: [{ code: 'E20_EMPTY_PLUGIN_RESULT', message: '未收到有效沙盒计算结果', hint: '请先修改变量/类型参数并执行计算。' }],
        });
      }
      if (res.ok === false || (Array.isArray(res.errors) && res.errors.length > 0)) {
        return makeResult({
          ok: false,
          nextState: { ...baseState, observedIntOrNullBug: true, lastCalc: res },
          outputs: res,
          errors: Array.isArray(res.errors) && res.errors.length > 0
            ? res.errors
            : [{ code: 'E20_PLUGIN_CALC_FAILED', message: '表达式计算失败', hint: '请检查除数是否为 0 或表达式合法性。' }],
          businessMessage: res.summary || '触发反例异常，请根据提示修正表达式。',
        });
      }

      const calcTypeHint = String(res.calcType || input.calcType || '').toUpperCase();
      const isCounterexampleOnly = calcTypeHint === 'INT' || calcTypeHint === 'FLOAT';
      const coalesceExplicitOff = res.useCoalesce === false || input.useCoalesce === false;

      if (isCounterexampleOnly) {
        return makeResult({
          ok: false,
          nextState: { ...baseState, observedIntOrNullBug: true, lastCalc: res },
          outputs: res,
          errors: [{
            code: calcTypeHint === 'INT' ? 'E20_INT_DIV_TRUNCATION' : 'E20_FLOAT_PRECISION_RISK',
            message: `当前仅复现 ${calcTypeHint} 精度反例，尚未改用 DECIMAL 修复`,
            hint: '请改用 DECIMAL(10,4) 精确计算实付比例。',
          }],
          businessMessage: res.summary || '已复现精度反例，请改用 DECIMAL 修复。',
        });
      }

      if (coalesceExplicitOff) {
        return makeResult({
          ok: false,
          nextState: { ...baseState, observedIntOrNullBug: true, lastCalc: res },
          outputs: res,
          errors: [{
            code: 'E20_NULL_PROPAGATION',
            message: '当前未启用 COALESCE/ISNULL 防护，NULL 传播导致结果为空',
            hint: '请启用 COALESCE/ISNULL 防护后重算。',
          }],
          businessMessage: res.summary || '已复现 NULL 传播反例，请启用 COALESCE 防护。',
        });
      }

      const nextState = { ...baseState, lastCalc: res };
      const evidencePatch = {};
      if (res.intTruncated === true && Number.isFinite(res.decimalDivision)) {
        nextState.ratioFixed = true;
        nextState.observedIntOrNullBug = true;
        evidencePatch.e20_ratio_fixed = {
          intDivision: res.intDivision,
          decimalDivision: res.decimalDivision,
          floatCentDrift: res.floatCentDrift,
          executionLabel: '沙盒实算',
        };
      }
      if (!coalesceExplicitOff && res.nullPropagated === null && Number.isFinite(res.isnullSafe)) {
        nextState.observedIntOrNullBug = true;
        nextState.nullPrecedenceFixed = true;
        evidencePatch.e20_null_precedence_fixed = {
          nullPropagated: null,
          isnullSafe: res.isnullSafe,
          executionLabel: '沙盒实算',
        };
      }
      return makeResult({
        ok: true,
        nextState,
        outputs: res,
        evidencePatch,
        businessMessage: res.summary || '已完成 T-SQL 变量精度与空值传播动态重算。',
        chatTriggerEvent: evidencePatch.e20_ratio_fixed ? 'e20_ratio_fixed' : null,
      });
    }

    return makeResult({
      ok: false,
      nextState: baseState,
      outputs: {},
      errors: [{ code: 'E20_UNKNOWN_ACTION', message: `未知操作: ${action}`, hint: '支持 eval_ratio / split_coupon / eval_null_and_precedence / eval_var_assignment / eval_precision' }],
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
    if (actId === 'act-2') {
      s.predictionSubmitted = true;
    } else if (actId === 'act-3') {
      s.predictionSubmitted = true;
      s.ratioFixed = true;
    } else if (actId === 'act-4') {
      s.predictionSubmitted = true;
      s.ratioFixed = true;
      s.couponSplitClosed = true;
      s.nullPrecedenceFixed = true;
    }
    return s;
  }

  function validateEvidence(stepId, state = {}, evidence = {}) {
    if (evidence && evidence[stepId]) {
      return { passed: true, reason: `证据 ${stepId} 已记录` };
    }
    if (stepId === 'e20_prediction_done' && state.predictionSubmitted) return { passed: true, reason: '已完成预测' };
    if (stepId === 'e20_ratio_fixed' && state.ratioFixed) return { passed: true, reason: '已完成精确比例计算' };
    if (stepId === 'e20_null_precedence_fixed' && state.nullPrecedenceFixed) return { passed: true, reason: '已修复 NULL 与优先级' };
    if (stepId === 'e20_business_impact_done' && state.businessImpactSubmitted) return { passed: true, reason: '已完成业务影响说明' };
    if (stepId === 'e20_deliverable_done' && state.deliverableSubmitted) return { passed: true, reason: '已提交请示函' };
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
