/**
 * E06《关系代数基本与组合运算》动态计算引擎（纯 ESM，零 DOM/外部依赖）
 * 完整实现 K026–K035 十类关系代数运算：
 *   基本运算：σ 选择、π 投影(自动去重)、∪ 并、− 差、× 笛卡尔积
 *   组合运算：∩ 交、⋈_θ 等值/θ连接、⋈ 自然连接(追踪悬浮元组)、÷ 除、⟕/⟖/⟗ 外连接
 * 运行类别：sandbox-compute（沙盒实算）
 */

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function tupleKey(row, cols) {
  return JSON.stringify(cols.map((c) => (row[c] === undefined ? null : row[c])));
}

function dedupeWithStats(rows, cols) {
  const seen = new Set();
  const out = [];
  let removedDuplicates = 0;
  for (const r of rows) {
    const k = tupleKey(r, cols);
    if (!seen.has(k)) {
      seen.add(k);
      out.push(r);
    } else {
      removedDuplicates += 1;
    }
  }
  return { rows: out, removedDuplicates };
}

function makeError(code, message, hint) {
  const err = new Error(message);
  err.code = code;
  err.hint = hint;
  return err;
}

function inferDomain(rel, col) {
  if (rel.columnDomains && rel.columnDomains[col]) return rel.columnDomains[col];
  for (const r of rel.rows || []) {
    const v = r[col];
    if (v !== null && v !== undefined) {
      return typeof v === 'number' ? 'number' : 'text';
    }
  }
  return 'unknown';
}

function assertUnionCompatible(relA, relB, opLabel) {
  if (relA.columns.length !== relB.columns.length) {
    throw makeError(
      'UNION_INCOMPATIBLE',
      `${opLabel} 违反并相容性：关系列数（目数）不一致（左表 ${relA.columns.length} 列 [${relA.columns.join(', ')}] vs 右表 ${relB.columns.length} 列 [${relB.columns.join(', ')}]）。`,
      '请先分别使用投影 π 将左右关系裁剪为相同列数且对应属性域相容的关系（例如都投影为单列 CoopID），再执行集合运算。'
    );
  }
  for (let i = 0; i < relA.columns.length; i += 1) {
    const cA = relA.columns[i];
    const cB = relB.columns[i];
    const dA = inferDomain(relA, cA);
    const dB = inferDomain(relB, cB);
    if (dA !== 'unknown' && dB !== 'unknown' && dA !== dB) {
      throw makeError(
        'UNION_INCOMPATIBLE',
        `${opLabel} 违反并相容性：第 ${i + 1} 列属性域不匹配（${cA}:${dA} vs ${cB}:${dB}）。`,
        '请确保对应位置的属性来自同一语义域（例如同为 CoopID 编号域），避免把编号列与金额/品类列直接做集合运算。'
      );
    }
  }
}

function evalPredicate(row, predicate) {
  if (typeof predicate === 'function') return Boolean(predicate(row));
  if (!predicate || typeof predicate !== 'object') return true;
  if (Array.isArray(predicate.and)) {
    return predicate.and.every((sub) => evalPredicate(row, sub));
  }
  if (Array.isArray(predicate.or)) {
    return predicate.or.some((sub) => evalPredicate(row, sub));
  }
  const { column, op = '=', value } = predicate;
  if (!(column in row)) {
    throw makeError(
      'ATTR_NOT_FOUND',
      `选择条件引用的属性不存在：${column}（当前可用属性：${Object.keys(row).join(', ')}）。`,
      '请检查属性名拼写，或在连接后再筛选来自另一张表的属性。'
    );
  }
  const actual = row[column];
  switch (op) {
    case '=':
    case '==':
      return actual === value;
    case '!=':
    case '<>':
      return actual !== value;
    case '>':
      return actual > value;
    case '>=':
      return actual >= value;
    case '<':
      return actual < value;
    case '<=':
      return actual <= value;
    case 'in':
      return Array.isArray(value) && value.includes(actual);
    default:
      throw makeError('INVALID_OPERATOR', `不支持的比较运算符：${op}`, '可用运算符：=、!=、>、>=、<、<=、in。');
  }
}

/** K031 选择 σ */
export function select(rel, predicate) {
  if (predicate && typeof predicate === 'object' && predicate.column && !rel.columns.includes(predicate.column)) {
    throw makeError(
      'ATTR_NOT_FOUND',
      `选择 σ 引用的属性不存在：${predicate.column}（表内属性：${rel.columns.join(', ')}）。`,
      '请核对属性名是否属于当前关系表。'
    );
  }
  const rows = rel.rows.filter((r) => evalPredicate(r, predicate));
  return {
    columns: [...rel.columns],
    columnDomains: deepClone(rel.columnDomains || {}),
    rows: deepClone(rows),
    meta: { op: 'select', inputRows: rel.rows.length, outputRows: rows.length, removedDuplicates: 0 },
  };
}

/** K030 投影 π（集合语义自动去重） */
export function project(rel, cols) {
  if (!Array.isArray(cols) || cols.length === 0) {
    throw makeError('ATTR_NOT_FOUND', '投影 π 必须至少指定一个属性列。', '请指定要保留的属性名数组，如 ["CoopID"]。');
  }
  for (const c of cols) {
    if (!rel.columns.includes(c)) {
      throw makeError(
        'ATTR_NOT_FOUND',
        `投影 π 属性不匹配：关系中不存在属性 "${c}"（当前属性：${rel.columns.join(', ')}）。`,
        '请从当前关系的实际表头中选择属性名，或在投影前先与包含该属性的表完成连接。'
      );
    }
  }
  const projected = rel.rows.map((r) => {
    const obj = {};
    for (const c of cols) obj[c] = r[c];
    return obj;
  });
  const { rows, removedDuplicates } = dedupeWithStats(projected, cols);
  const columnDomains = {};
  for (const c of cols) columnDomains[c] = inferDomain(rel, c);
  return {
    columns: [...cols],
    columnDomains,
    rows,
    meta: { op: 'project', inputRows: rel.rows.length, outputRows: rows.length, removedDuplicates },
  };
}

/** K026 并运算 ∪ */
export function union(relA, relB) {
  assertUnionCompatible(relA, relB, '并运算 ∪');
  const cols = [...relA.columns];
  const mappedB = relB.rows.map((r) => {
    const obj = {};
    cols.forEach((c, idx) => {
      obj[c] = r[relB.columns[idx]];
    });
    return obj;
  });
  const { rows, removedDuplicates } = dedupeWithStats([...deepClone(relA.rows), ...mappedB], cols);
  return {
    columns: cols,
    columnDomains: deepClone(relA.columnDomains || {}),
    rows,
    meta: { op: 'union', inputRows: relA.rows.length + relB.rows.length, outputRows: rows.length, removedDuplicates },
  };
}

/** K027 差运算 − */
export function difference(relA, relB) {
  assertUnionCompatible(relA, relB, '差运算 −');
  const cols = [...relA.columns];
  const setB = new Set(
    relB.rows.map((r) => JSON.stringify(relB.columns.map((c) => (r[c] === undefined ? null : r[c]))))
  );
  const filtered = relA.rows.filter((r) => !setB.has(tupleKey(r, cols)));
  const { rows, removedDuplicates } = dedupeWithStats(deepClone(filtered), cols);
  return {
    columns: cols,
    columnDomains: deepClone(relA.columnDomains || {}),
    rows,
    meta: { op: 'difference', inputRows: relA.rows.length, outputRows: rows.length, removedDuplicates },
  };
}

/** K028 交运算 ∩ */
export function intersect(relA, relB) {
  assertUnionCompatible(relA, relB, '交运算 ∩');
  const cols = [...relA.columns];
  const setB = new Set(
    relB.rows.map((r) => JSON.stringify(relB.columns.map((c) => (r[c] === undefined ? null : r[c]))))
  );
  const filtered = relA.rows.filter((r) => setB.has(tupleKey(r, cols)));
  const { rows, removedDuplicates } = dedupeWithStats(deepClone(filtered), cols);
  return {
    columns: cols,
    columnDomains: deepClone(relA.columnDomains || {}),
    rows,
    meta: { op: 'intersect', inputRows: relA.rows.length, outputRows: rows.length, removedDuplicates },
  };
}

/** K029 笛卡尔积 × */
export function cartesian(relA, relB, prefixA = 'L', prefixB = 'R') {
  const overlap = new Set(relA.columns.filter((c) => relB.columns.includes(c)));
  const colsA = relA.columns.map((c) => (overlap.has(c) ? `${prefixA}.${c}` : c));
  const colsB = relB.columns.map((c) => (overlap.has(c) ? `${prefixB}.${c}` : c));
  const columns = [...colsA, ...colsB];
  const columnDomains = {};
  relA.columns.forEach((c, i) => {
    columnDomains[colsA[i]] = inferDomain(relA, c);
  });
  relB.columns.forEach((c, i) => {
    columnDomains[colsB[i]] = inferDomain(relB, c);
  });
  const rows = [];
  let mismatchCount = 0;
  for (const a of relA.rows) {
    for (const b of relB.rows) {
      const obj = {};
      relA.columns.forEach((c, i) => {
        obj[colsA[i]] = a[c];
      });
      relB.columns.forEach((c, i) => {
        obj[colsB[i]] = b[c];
      });
      if (overlap.size > 0) {
        const allEqual = [...overlap].every((c) => a[c] === b[c]);
        if (!allEqual) mismatchCount += 1;
      }
      rows.push(obj);
    }
  }
  return {
    columns,
    columnDomains,
    rows,
    meta: { op: 'cartesian', inputRows: relA.rows.length * relB.rows.length, outputRows: rows.length, mismatchCount },
  };
}

/** K032 θ/等值连接 ⋈_θ */
export function thetaJoin(relA, relB, leftCol, rightCol, op = '=', prefixA = 'L', prefixB = 'R') {
  if (!relA.columns.includes(leftCol)) {
    throw makeError('ATTR_NOT_FOUND', `θ-连接左表属性不存在：${leftCol}`, `左表可用属性：${relA.columns.join(', ')}`);
  }
  if (!relB.columns.includes(rightCol)) {
    throw makeError('ATTR_NOT_FOUND', `θ-连接右表属性不存在：${rightCol}`, `右表可用属性：${relB.columns.join(', ')}`);
  }
  const prod = cartesian(relA, relB, prefixA, prefixB);
  const overlap = new Set(relA.columns.filter((c) => relB.columns.includes(c)));
  const lKey = overlap.has(leftCol) ? `${prefixA}.${leftCol}` : leftCol;
  const rKey = overlap.has(rightCol) ? `${prefixB}.${rightCol}` : rightCol;
  const rows = prod.rows.filter((r) => {
    const lv = r[lKey];
    const rv = r[rKey];
    if (op === '=' || op === '==') return lv === rv;
    if (op === '!=' || op === '<>') return lv !== rv;
    if (op === '>') return lv > rv;
    if (op === '>=') return lv >= rv;
    if (op === '<') return lv < rv;
    if (op === '<=') return lv <= rv;
    return false;
  });
  return {
    columns: prod.columns,
    columnDomains: prod.columnDomains,
    rows,
    meta: { op: 'thetaJoin', leftCol: lKey, rightCol: rKey, outputRows: rows.length, removedDuplicates: 0 },
  };
}

/** K033 自然连接 ⋈（追踪悬浮元组） */
export function naturalJoin(relA, relB) {
  const common = relA.columns.filter((c) => relB.columns.includes(c));
  if (common.length === 0) {
    throw makeError(
      'NO_COMMON_ATTR',
      `自然连接 ⋈ 失败：两个关系没有同名公共属性（左表：[${relA.columns.join(', ')}]，右表：[${relB.columns.join(', ')}]）。`,
      '自然连接要求两表存在至少一个同名公共属性；若无同名列，请检查是否漏连中间桥接表（如 Product）。'
    );
  }
  const rightExtra = relB.columns.filter((c) => !common.includes(c));
  const columns = [...relA.columns, ...rightExtra];
  const columnDomains = deepClone(relA.columnDomains || {});
  for (const c of rightExtra) columnDomains[c] = inferDomain(relB, c);

  const rawRows = [];
  const danglingLeft = [];
  const matchedRightIdx = new Set();

  for (const a of relA.rows) {
    let matched = false;
    relB.rows.forEach((b, idx) => {
      if (common.every((c) => a[c] === b[c])) {
        matched = true;
        matchedRightIdx.add(idx);
        const obj = { ...a };
        for (const c of rightExtra) obj[c] = b[c];
        rawRows.push(obj);
      }
    });
    if (!matched) danglingLeft.push(deepClone(a));
  }
  const danglingRight = relB.rows.filter((_, idx) => !matchedRightIdx.has(idx)).map(deepClone);
  const { rows, removedDuplicates } = dedupeWithStats(rawRows, columns);
  return {
    columns,
    columnDomains,
    rows,
    danglingLeft,
    danglingRight,
    meta: {
      op: 'naturalJoin',
      commonColumns: common,
      outputRows: rows.length,
      danglingLeftCount: danglingLeft.length,
      danglingRightCount: danglingRight.length,
      removedDuplicates,
    },
  };
}

/** K034 除运算 ÷ */
export function divide(relR, relS) {
  const yCols = [...relS.columns];
  const xCols = relR.columns.filter((c) => !yCols.includes(c));
  if (xCols.length === 0 || yCols.some((c) => !relR.columns.includes(c))) {
    throw makeError(
      'DIVIDE_SCHEMA_ERROR',
      '除运算 ÷ 属性不匹配：除数 S 的属性集必须是被除数 R 属性集的真子集。',
      '请先将 R 投影为 (目标标识列, 需求列)，并确保 S 仅包含需求列（如 ReqCategory(Category)）。'
    );
  }
  const requiredY = new Set(relS.rows.map((r) => tupleKey(r, yCols)));
  const imageSets = new Map();
  const xRowMap = new Map();

  for (const r of relR.rows) {
    const xk = tupleKey(r, xCols);
    if (!imageSets.has(xk)) {
      imageSets.set(xk, new Set());
      const xObj = {};
      for (const c of xCols) xObj[c] = r[c];
      xRowMap.set(xk, xObj);
    }
    imageSets.get(xk).add(tupleKey(r, yCols));
  }

  const rows = [];
  for (const [xk, ySet] of imageSets.entries()) {
    if ([...requiredY].every((yk) => ySet.has(yk))) {
      rows.push(xRowMap.get(xk));
    }
  }
  const columnDomains = {};
  for (const c of xCols) columnDomains[c] = inferDomain(relR, c);
  return {
    columns: xCols,
    columnDomains,
    rows,
    meta: { op: 'divide', outputRows: rows.length, removedDuplicates: 0 },
  };
}

/** K035 外连接 ⟕ / ⟖ / ⟗ */
export function outerJoin(relA, relB, direction = 'left') {
  const nat = naturalJoin(relA, relB);
  const common = nat.meta.commonColumns;
  const rightExtra = relB.columns.filter((c) => !common.includes(c));
  const leftExtra = relA.columns.filter((c) => !common.includes(c));
  const rawRows = [...deepClone(nat.rows)];

  if (direction === 'left' || direction === 'full') {
    for (const a of nat.danglingLeft) {
      const obj = { ...a };
      for (const c of rightExtra) obj[c] = null;
      rawRows.push(obj);
    }
  }
  if (direction === 'right' || direction === 'full') {
    for (const b of nat.danglingRight) {
      const obj = {};
      for (const c of leftExtra) obj[c] = null;
      for (const c of common) obj[c] = b[c];
      for (const c of rightExtra) obj[c] = b[c];
      rawRows.push(obj);
    }
  }
  const { rows, removedDuplicates } = dedupeWithStats(rawRows, nat.columns);
  return {
    columns: nat.columns,
    columnDomains: nat.columnDomains,
    rows,
    meta: { op: `outerJoin:${direction}`, outputRows: rows.length, removedDuplicates },
  };
}

function getBaseRelations(manifest) {
  return deepClone(manifest?.lab?.config?.relations || {});
}

function executeSingleStep(step, relPool) {
  const getRel = (name) => {
    const r = relPool[name];
    if (!r) {
      throw makeError('RELATION_NOT_FOUND', `未找到关系表：${name}`, `当前可用关系：${Object.keys(relPool).join(', ')}`);
    }
    return r;
  };
  switch (step.op) {
    case 'select':
      return select(getRel(step.source || step.left), step.predicate);
    case 'project':
      return project(getRel(step.source || step.left), step.columns);
    case 'union':
      return union(getRel(step.left), getRel(step.right));
    case 'difference':
      return difference(getRel(step.left), getRel(step.right));
    case 'intersect':
      return intersect(getRel(step.left), getRel(step.right));
    case 'cartesian':
      return cartesian(getRel(step.left), getRel(step.right), step.prefixA || 'L', step.prefixB || 'R');
    case 'thetaJoin':
      return thetaJoin(
        getRel(step.left),
        getRel(step.right),
        step.leftCol,
        step.rightCol,
        step.compareOp || '=',
        step.prefixA || 'L',
        step.prefixB || 'R'
      );
    case 'naturalJoin':
      return naturalJoin(getRel(step.left), getRel(step.right));
    case 'divide':
      return divide(getRel(step.left), getRel(step.right));
    case 'outerJoin':
      return outerJoin(getRel(step.left), getRel(step.right), step.direction || 'left');
    default:
      throw makeError('UNKNOWN_OP', `不支持的关系代数运算：${step.op}`, '支持：select/project/union/difference/intersect/cartesian/thetaJoin/naturalJoin/divide/outerJoin。');
  }
}

export function createLessonLabLogic(context = {}) {
  const baseRelations = getBaseRelations(context.manifest);

  return {
    getInitialState() {
      return {
        intermediates: {},
        lastPipelineSteps: [],
        errorTriggeredCodes: [],
        dedupObserved: false,
        task1Completed: false,
        task2Completed: false,
        errorFixed: false,
        derivationChainSubmitted: false,
      };
    },

    compute(action, input = {}, state = {}) {
      const nextState = deepClone({ ...this.getInitialState(), ...state });
      const relPool = { ...deepClone(baseRelations), ...nextState.intermediates };

      try {
        // 0. 对接公共插件 db.rel-algebra（mountRelAlgebraWidget）真实计算回调
        if (action === 'plugin_compute' || action === 'evaluate_plugin_result') {
          const rawObj = input?.pluginResult || input?.result || input;
          const pluginRes = rawObj?.pluginResult || rawObj?.result || rawObj;
          if (!pluginRes || typeof pluginRes !== 'object') {
            throw makeError('INVALID_PLUGIN_RESULT', '未收到有效的关系代数插件计算结果。', '请在关系代数推演器中执行运算。');
          }
          const errs = Array.isArray(pluginRes.errors) ? pluginRes.errors : [];
          const steps = Array.isArray(pluginRes.steps) ? pluginRes.steps : [];
          const finalRows = Array.isArray(pluginRes.finalResult?.rows) ? pluginRes.finalResult.rows : [];
          const hasDedup = steps.some((s) => s.op === 'project');
          if (hasDedup) nextState.dedupObserved = true;

          // 反例拦截：并相容性报错或属性缺失（严禁直接给通过证据，仅记录已复现错误）
          if (!pluginRes.ok && errs.length > 0) {
            const errCode = errs[0].code || 'UNION_INCOMPATIBLE';
            if (!nextState.errorTriggeredCodes.includes(errCode)) {
              nextState.errorTriggeredCodes.push(errCode);
            }
            return {
              ok: false,
              executionCategory: 'sandbox-compute',
              executionLabel: '沙盒实算',
              nextState,
              outputs: { steps, finalResult: pluginRes.finalResult || null },
              errors: errs.map((e) => ({
                code: e.code || 'UNION_INCOMPATIBLE',
                message: e.message || '并相容性校验失败',
                hint: '请先将左右关系投影为相同列数与相容域（如单列 CoopID），再执行差运算 R − S。',
              })),
              evidencePatch: {},
              businessMessage: `关系代数运算被拦截（${errCode}）：${errs[0].message}`,
              chatTriggerEvent: errCode === 'UNION_INCOMPATIBLE' ? 'e06:union-error-triggered' : null,
            };
          }

          // 正例判定：必须包含差运算 difference 且最终结果精准找回唯一零成交社 COOP_C
          const usedDiff = steps.some((s) => s.op === 'difference');
          const coopIds = finalRows.map((r) => r.CoopID).filter(Boolean);
          const recoveredCoopC = usedDiff && coopIds.length === 1 && coopIds[0] === 'COOP_C';

          if (!recoveredCoopC) {
            return {
              ok: true,
              executionCategory: 'sandbox-compute',
              executionLabel: '沙盒实算',
              nextState,
              outputs: { steps, finalResult: pluginRes.finalResult || null, recoveredCoopC: false },
              errors: [],
              evidencePatch: {},
              businessMessage: `当前推导结果含 ${finalRows.length} 行（${coopIds.join('、') || '空集'}），尚未通过差运算找回零成交社 COOP_C。`,
              chatTriggerEvent: null,
            };
          }

          nextState.task2Completed = true;
          const evidencePatch = {
            e06_core_derivation: {
              steps: steps.map((s) => ({ stepNo: s.stepNo, op: s.op, outName: s.outName, rowCount: s.rowCount })),
              recoveredCoops: coopIds,
              dedupObserved: nextState.dedupObserved,
            },
          };
          if (nextState.errorTriggeredCodes.includes('UNION_INCOMPATIBLE')) {
            nextState.errorFixed = true;
            evidencePatch.e06_error_and_fix = {
              triggeredError: 'UNION_INCOMPATIBLE',
              fixedByPlugin: true,
              recoveredCoops: coopIds,
              verified: true,
            };
          }
          return {
            ok: true,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: { steps, finalResult: pluginRes.finalResult, recoveredCoopC: true },
            errors: [],
            evidencePatch,
            businessMessage: `关系代数差集推导通过：经 ${steps.length} 步中间表实算，精准找回零成交社 COOP_C。`,
            chatTriggerEvent: 'e06:coop-c-recovered',
          };
        }

        if (action === 'run_step') {
          const step = input;
          const resultRel = executeSingleStep(step, relPool);
          const outName = step.as || step.id || `Step_${Object.keys(nextState.intermediates).length + 1}`;
          nextState.intermediates[outName] = resultRel;
          if (resultRel.meta?.removedDuplicates > 0) {
            nextState.dedupObserved = true;
          }
          const evidencePatch = {};
          let chatTriggerEvent = null;
          if (
            step.op === 'difference' &&
            resultRel.columns.length === 1 &&
            resultRel.columns[0] === 'CoopID' &&
            resultRel.rows.length === 1 &&
            resultRel.rows[0].CoopID === 'COOP_C'
          ) {
            nextState.task2Completed = true;
            if (nextState.errorTriggeredCodes.includes('UNION_INCOMPATIBLE')) {
              nextState.errorFixed = true;
              evidencePatch.e06_error_and_fix = {
                triggeredError: 'UNION_INCOMPATIBLE',
                fixedExpression: `${step.left} − ${step.right}`,
                recoveredCoops: ['COOP_C'],
                verified: true,
              };
            }
            evidencePatch.e06_core_derivation = {
              recoveredZeroDealCoops: ['COOP_C'],
              dedupObserved: nextState.dedupObserved,
              stepName: outName,
            };
            chatTriggerEvent = 'e06:coop-c-recovered';
          }
          return {
            ok: true,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {
              relationName: outName,
              columns: resultRel.columns,
              rows: resultRel.rows,
              rowCount: resultRel.rows.length,
              removedDuplicates: resultRel.meta?.removedDuplicates || 0,
              danglingLeft: resultRel.danglingLeft || [],
              danglingRight: resultRel.danglingRight || [],
              meta: resultRel.meta,
            },
            errors: [],
            evidencePatch,
            businessMessage: `步骤 ${outName}（${step.op}）执行完成：输出 ${resultRel.rows.length} 行` +
              (resultRel.meta?.removedDuplicates ? `，投影/集合自动去重 ${resultRel.meta.removedDuplicates} 行` : '') +
              (resultRel.danglingLeft?.length ? `，丢弃左表悬浮元组 ${resultRel.danglingLeft.length} 行` : '') + '。',
            chatTriggerEvent,
          };
        }

        if (action === 'run_pipeline') {
          const steps = Array.isArray(input.steps) ? input.steps : [];
          if (steps.length === 0) {
            throw makeError('EMPTY_PIPELINE', '推演链不能为空，请至少提供一步关系代数运算。', '例如先执行 select、naturalJoin 或 project。');
          }
          const stepResults = [];
          let lastRel = null;
          for (let i = 0; i < steps.length; i += 1) {
            const st = steps[i];
            const res = executeSingleStep(st, relPool);
            const name = st.as || st.id || `R${i + 1}`;
            relPool[name] = res;
            nextState.intermediates[name] = res;
            if (res.meta?.removedDuplicates > 0) {
              nextState.dedupObserved = true;
            }
            stepResults.push({
              stepIndex: i + 1,
              name,
              op: st.op,
              label: st.label || `${st.op} -> ${name}`,
              columns: res.columns,
              rows: res.rows,
              rowCount: res.rows.length,
              removedDuplicates: res.meta?.removedDuplicates || 0,
              danglingLeft: res.danglingLeft || [],
              danglingRight: res.danglingRight || [],
            });
            lastRel = res;
          }
          nextState.lastPipelineSteps = stepResults.map((s) => ({ name: s.name, op: s.op, rowCount: s.rowCount }));

          const evidencePatch = {};
          let chatTriggerEvent = null;
          const finalIds = lastRel?.columns?.includes('CoopID') ? lastRel.rows.map((r) => r.CoopID) : [];
          const finalPids = lastRel?.columns?.includes('ProductID') ? lastRel.rows.map((r) => r.ProductID) : [];

          if (finalPids.length === 2 && finalPids.includes('P1') && finalPids.includes('P6')) {
            nextState.task1Completed = true;
          }
          if (finalIds.length === 1 && finalIds[0] === 'COOP_C' && steps.some((s) => s.op === 'difference')) {
            nextState.task2Completed = true;
            evidencePatch.e06_core_derivation = {
              steps: nextState.lastPipelineSteps,
              recoveredCoops: finalIds,
              dedupObserved: nextState.dedupObserved,
            };
            if (nextState.errorTriggeredCodes.includes('UNION_INCOMPATIBLE')) {
              nextState.errorFixed = true;
              evidencePatch.e06_error_and_fix = {
                triggeredError: 'UNION_INCOMPATIBLE',
                fixedByPipeline: true,
                recoveredCoops: finalIds,
                verified: true,
              };
            }
            chatTriggerEvent = 'e06:coop-c-recovered';
          }

          return {
            ok: true,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {
              stepResults,
              finalResult: {
                columns: lastRel.columns,
                rows: lastRel.rows,
                rowCount: lastRel.rows.length,
              },
              dedupObserved: nextState.dedupObserved,
            },
            errors: [],
            evidencePatch,
            businessMessage: `推导链共执行 ${stepResults.length} 步，最终输出 ${lastRel.rows.length} 行关系表。`,
            chatTriggerEvent,
          };
        }

        if (action === 'run_preset') {
          const { presetId, county = '黔阳县', saleStatus = '在售', reverseDiff = false } = input;
          if (presetId === 'task1_qianyang') {
            return this.compute(
              'run_pipeline',
              {
                steps: [
                  { as: 'R1_Coop', op: 'select', source: 'Cooperative', predicate: { column: 'County', op: '=', value: county }, label: `σ_{County='${county}'}(Cooperative)` },
                  { as: 'R2_Prod', op: 'select', source: 'Product', predicate: { column: 'SaleStatus', op: '=', value: saleStatus }, label: `σ_{SaleStatus='${saleStatus}'}(Product)` },
                  { as: 'R3_Join', op: 'naturalJoin', left: 'R1_Coop', right: 'R2_Prod', label: 'R1_Coop ⋈ R2_Prod' },
                  { as: 'R4_Final', op: 'project', source: 'R3_Join', columns: ['CoopID', 'CoopName', 'ProductID', 'ProductName', 'UnitPrice'], label: 'π_{CoopID,CoopName,ProductID,ProductName,UnitPrice}' },
                ],
              },
              nextState
            );
          }
          if (presetId === 'task2_zero_deal') {
            return this.compute(
              'run_pipeline',
              {
                steps: [
                  { as: 'AllCoops', op: 'project', source: 'Cooperative', columns: ['CoopID'], label: 'π_{CoopID}(Cooperative)' },
                  { as: 'PaidOrders', op: 'select', source: 'OrderPaid', predicate: { column: 'PayStatus', op: '=', value: '已支付' }, label: "σ_{PayStatus='已支付'}(OrderPaid)" },
                  { as: 'SoldProducts', op: 'naturalJoin', left: 'Product', right: 'PaidOrders', label: 'Product ⋈ PaidOrders（追踪悬浮元组）' },
                  { as: 'DealCoops', op: 'project', source: 'SoldProducts', columns: ['CoopID'], label: 'π_{CoopID}(SoldProducts)（自动去重）' },
                  {
                    as: 'ZeroDealCoops',
                    op: 'difference',
                    left: reverseDiff ? 'DealCoops' : 'AllCoops',
                    right: reverseDiff ? 'AllCoops' : 'DealCoops',
                    label: reverseDiff ? '反例：DealCoops − AllCoops' : 'AllCoops − DealCoops',
                  },
                ],
              },
              nextState
            );
          }
          if (presetId === 'counter_union_incompat') {
            return this.compute(
              'run_step',
              { as: 'BadDiff', op: 'difference', left: 'Cooperative', right: 'OrderPaid' },
              nextState
            );
          }
          if (presetId === 'counter_cartesian') {
            return this.compute(
              'run_pipeline',
              {
                steps: [
                  { as: 'OnSaleProd', op: 'select', source: 'Product', predicate: { column: 'SaleStatus', op: '=', value: saleStatus } },
                  { as: 'BadCartesian', op: 'cartesian', left: 'Cooperative', right: 'OnSaleProd', prefixA: 'Coop', prefixB: 'Prod' },
                ],
              },
              nextState
            );
          }
          if (presetId === 'task3_extensions') {
            return this.compute(
              'run_pipeline',
              {
                steps: [
                  { as: 'AllCoops', op: 'project', source: 'Cooperative', columns: ['CoopID'] },
                  { as: 'SoldProducts', op: 'naturalJoin', left: 'Product', right: 'OrderPaid' },
                  { as: 'DealCoops', op: 'project', source: 'SoldProducts', columns: ['CoopID'] },
                  { as: 'ZeroDealCoops', op: 'difference', left: 'AllCoops', right: 'DealCoops' },
                  { as: 'RestoredUnion', op: 'union', left: 'DealCoops', right: 'ZeroDealCoops', label: 'DealCoops ∪ ZeroDealCoops' },
                  { as: 'MatchedIntersect', op: 'intersect', left: 'AllCoops', right: 'DealCoops', label: 'AllCoops ∩ DealCoops' },
                  { as: 'OnSaleProd', op: 'select', source: 'Product', predicate: { column: 'SaleStatus', op: '=', value: '在售' } },
                  { as: 'SupplyCat', op: 'project', source: 'OnSaleProd', columns: ['CoopID', 'Category'] },
                  { as: 'FullCatCoops', op: 'divide', left: 'SupplyCat', right: 'ReqCategory', label: 'SupplyCat ÷ ReqCategory' },
                  { as: 'LeftOuterSummary', op: 'outerJoin', left: 'Cooperative', right: 'CoopSalesSummary', direction: 'left', label: 'Cooperative ⟕ CoopSalesSummary' },
                ],
              },
              nextState
            );
          }
          throw makeError('UNKNOWN_PRESET', `未找到预设方案：${presetId}`, '请使用 task1_qianyang / task2_zero_deal / counter_union_incompat / counter_cartesian / task3_extensions。');
        }

        if (action === 'submit_derivation_chain') {
          const hasCore = nextState.task2Completed;
          const hasFix = nextState.errorFixed;
          if (!hasCore || !hasFix) {
            throw makeError(
              'CHAIN_INCOMPLETE',
              '尚不能提交推导链：请先完成差集找回 COOP_C 并复现修复并相容性报错。',
              '先触发一次并相容性报错（如 Cooperative − OrderPaid），再通过投影对齐执行 AllCoops − DealCoops 找回 COOP_C。'
            );
          }
          nextState.derivationChainSubmitted = true;
          return {
            ok: true,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {
              submitted: true,
              boundaryNotice: '样本表无已支付记录不等同于确认从未下单，留待 E07 关系演算检验。',
            },
            errors: [],
            evidencePatch: {
              e06_deliverable_chain: {
                submitted: true,
                stepsRecorded: nextState.lastPipelineSteps.length,
                recoveredCoop: 'COOP_C',
              },
            },
            businessMessage: 'E06 查询推导链与双名单已通过核验，可正式向老周交接！',
            chatTriggerEvent: null,
          };
        }

        throw makeError('UNKNOWN_ACTION', `未知动作：${action}`, '支持 run_step / run_pipeline / run_preset / submit_derivation_chain。');
      } catch (err) {
        const code = err.code || 'COMPUTE_ERROR';
        if (!nextState.errorTriggeredCodes.includes(code)) {
          nextState.errorTriggeredCodes.push(code);
        }
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: {},
          errors: [
            {
              code,
              message: err.message,
              hint: err.hint || '请检查运算输入关系与属性列是否符合关系代数规则。',
            },
          ],
          evidencePatch: {},
          businessMessage: `运算被规则拦截（${code}）：${err.message}`,
          chatTriggerEvent: code === 'UNION_INCOMPATIBLE' ? 'e06:union-error-triggered' : null,
        };
      }
    },

    evaluatePluginResult(toolId, action, pluginResult, state = {}) {
      return this.compute('plugin_compute', { toolId, action, result: pluginResult }, state);
    },

    getJumpInLabState(actId, currentState = {}) {
      const base = deepClone({ ...this.getInitialState(), ...currentState });
      if (actId === 'act-3') {
        base.task1Completed = true;
      } else if (actId === 'act-4') {
        base.task1Completed = true;
        base.task2Completed = true;
        base.errorTriggeredCodes = ['UNION_INCOMPATIBLE'];
        base.errorFixed = true;
        base.dedupObserved = true;
      }
      return base;
    },

    validateEvidence(stepId, state = {}, evidence = {}) {
      if (stepId === 'e06_core_derivation' || stepId === 'coreAction') {
        const ok = Boolean(state.task2Completed || evidence.e06_core_derivation);
        return { passed: ok, reason: ok ? '已完成关系代数推导链' : '尚未找回 COOP_C' };
      }
      if (stepId === 'e06_error_and_fix' || stepId === 'reproducibleErrorAndFix') {
        const ok = Boolean(state.errorFixed || evidence.e06_error_and_fix);
        return { passed: ok, reason: ok ? '已触发并修正并相容性报错' : '尚未复现并修正并相容性报错' };
      }
      if (stepId === 'prediction') {
        const ok = Boolean(evidence.e06_prediction);
        return { passed: ok, reason: ok ? '已完成初始预测' : '尚未完成初始预测' };
      }
      if (stepId === 'businessImpact') {
        const ok = Boolean(evidence.e06_business_impact);
        return { passed: ok, reason: ok ? '已完成业务影响解释' : '尚未填写业务影响解释' };
      }
      if (stepId === 'deliverable') {
        const ok = Boolean(evidence.e06_deliverable_chain);
        return { passed: ok, reason: ok ? '已完成交接交付' : '尚未提交交接' };
      }
      return { passed: Boolean(evidence[stepId]), reason: evidence[stepId] ? '证据已就绪' : '缺少步骤证据' };
    },

    destroy() {},
  };
}

export default createLessonLabLogic;
