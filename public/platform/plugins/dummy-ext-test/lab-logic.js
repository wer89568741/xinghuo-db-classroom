/**
 * 非数据库扩展测试插件 · 组合逻辑门真值表实算引擎（纯 ESM，零 DOM 依赖）
 * 用于证明平台核心与运行引擎完全不依赖 SQL / 数据库领域概念。
 */

function evalGate(gate, a, b) {
  const x = a ? 1 : 0;
  const y = b ? 1 : 0;
  switch (String(gate || '').toUpperCase()) {
    case 'AND': return x & y;
    case 'OR': return x | y;
    case 'XOR': return x ^ y;
    case 'NAND': return (x & y) ? 0 : 1;
    case 'NOR': return (x | y) ? 0 : 1;
    default: return 0;
  }
}

export function createLessonLabLogic() {
  const EXPECTED = [
    { a: 0, b: 0, sum: 0, carry: 0 },
    { a: 0, b: 1, sum: 1, carry: 0 },
    { a: 1, b: 0, sum: 1, carry: 0 },
    { a: 1, b: 1, sum: 0, carry: 1 },
  ];

  function getInitialState() {
    return {
      sumGate: 'OR',
      carryGate: 'AND',
      probeA: 1,
      probeB: 1,
      errorReproduced: false,
      fixedVerified: false,
      lastRows: [],
    };
  }

  function compute(action, input = {}, state = getInitialState()) {
    const sumGate = String(input.sumGate || state.sumGate || 'OR').toUpperCase();
    const carryGate = String(input.carryGate || state.carryGate || 'AND').toUpperCase();
    const probeA = input.probeA !== undefined ? (Number(input.probeA) ? 1 : 0) : state.probeA;
    const probeB = input.probeB !== undefined ? (Number(input.probeB) ? 1 : 0) : state.probeB;

    if (action === 'probe_single') {
      const sum = evalGate(sumGate, probeA, probeB);
      const carry = evalGate(carryGate, probeA, probeB);
      const nextState = { ...state, sumGate, carryGate, probeA, probeB };
      return {
        ok: true,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState,
        outputs: { probeA, probeB, sumGate, carryGate, sum, carry },
        errors: [],
        evidencePatch: {},
        businessMessage: `单点信号实算：(${probeA}, ${probeB}) 经 ${sumGate}/${carryGate} 输出 Sum=${sum}, Carry=${carry}`,
      };
    }

    // 默认动作：evaluate_truth_table
    const rows = EXPECTED.map((exp) => {
      const actualSum = evalGate(sumGate, exp.a, exp.b);
      const actualCarry = evalGate(carryGate, exp.a, exp.b);
      const match = actualSum === exp.sum && actualCarry === exp.carry;
      return {
        a: exp.a,
        b: exp.b,
        expectedSum: exp.sum,
        expectedCarry: exp.carry,
        actualSum,
        actualCarry,
        match,
      };
    });

    const mismatches = rows.filter((r) => !r.match);
    const allPass = mismatches.length === 0;
    const errorReproduced = state.errorReproduced || !allPass;
    const fixedVerified = allPass && errorReproduced;

    const nextState = {
      ...state,
      sumGate,
      carryGate,
      probeA,
      probeB,
      errorReproduced,
      fixedVerified,
      lastRows: rows,
    };

    if (!allPass) {
      const firstBad = mismatches[0];
      return {
        ok: false,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState,
        outputs: { sumGate, carryGate, rows, mismatchCount: mismatches.length },
        errors: [
          {
            code: 'GATE_TRUTH_MISMATCH',
            message: `输入 (${firstBad.a}, ${firstBad.b}) 输出 (${firstBad.actualSum}, ${firstBad.actualCarry})，与期望 (${firstBad.expectedSum}, ${firstBad.expectedCarry}) 不符`,
            hint: '检查 Sum 门是否应使用 XOR，Carry 门是否应使用 AND。',
          },
        ],
        evidencePatch: {
          d01_error_reproduced: {
            sumGate,
            carryGate,
            mismatchCount: mismatches.length,
            firstBad,
          },
        },
        businessMessage: `复现误触发故障：共 ${mismatches.length} 组输入不匹配，(${firstBad.a},${firstBad.b}) 导致双灯冲突。`,
      };
    }

    const evidencePatch = {
      d01_core_action: { sumGate, carryGate, passedRows: rows.length },
    };
    if (errorReproduced) {
      evidencePatch.d01_error_fix = {
        reproduced: true,
        fixedSumGate: sumGate,
        fixedCarryGate: carryGate,
      };
    }

    return {
      ok: true,
      executionCategory: 'sandbox-compute',
      executionLabel: '沙盒实算',
      nextState,
      outputs: { sumGate, carryGate, rows, mismatchCount: 0 },
      errors: [],
      evidencePatch,
      businessMessage: `半加器真值表实算全部通过（Sum=${sumGate}, Carry=${carryGate}，4/4 匹配）。`,
    };
  }

  function getJumpInLabState(actId, currentState) {
    if (actId === 'act-3') {
      return { ...currentState, sumGate: 'XOR', carryGate: 'AND', errorReproduced: true, fixedVerified: true };
    }
    return { ...currentState };
  }

  function validateEvidence(stepId, _state, evidence = {}) {
    if (stepId === 'coreAction') return { passed: Boolean(evidence.d01_core_action), reason: '需完成四组真值表校验' };
    if (stepId === 'reproducibleErrorAndFix') return { passed: Boolean(evidence.d01_error_fix), reason: '需先复现错接再修复' };
    return { passed: Boolean(evidence[stepId]), reason: '' };
  }

  return {
    getInitialState,
    compute,
    getJumpInLabState,
    validateEvidence,
    destroy() {},
  };
}

export default createLessonLabLogic;
