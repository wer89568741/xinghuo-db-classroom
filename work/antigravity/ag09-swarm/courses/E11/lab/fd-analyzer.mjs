#!/usr/bin/env node
/**
 * E11《设计异常与函数依赖》离线异常诊断与函数依赖算法引擎（沙盒实算）
 * 零外部依赖，完整覆盖 K040–K051：
 * - K040–K043：数据冗余统计、更新异常冲突检测、插入异常拦截模拟、删除异常数据丢失模拟
 * - K044–K047：函数依赖验证、完全/部分/传递依赖自动判别
 * - K048–K051：Armstrong 公理闭包计算 X+、三步法最小函数依赖集 Fm、L/R/LR/N 候选码求解
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function loadE11Dataset() {
  const filePath = path.join(__dirname, 'raw-wide-table-e11.json');
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

/** K049 属性闭包 X_F^+（基于 Armstrong 公理固定点迭代） */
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

/** 规范化单属性右部并去重 */
function splitToSingletonRhs(fds) {
  const out = [];
  const seen = new Set();
  for (const fd of fds) {
    const lhsSorted = [...new Set(fd.lhs)].sort();
    for (const r of fd.rhs) {
      if (lhsSorted.includes(r)) continue; // 跳过平凡依赖
      const key = `${lhsSorted.join(',')}->${r}`;
      if (!seen.has(key)) {
        seen.add(key);
        out.push({ lhs: lhsSorted, rhs: [r] });
      }
    }
  }
  return out;
}

/** K050 三步法求最小函数依赖集（正则覆盖 Fm） */
export function computeMinimalCover(rawFds) {
  // 第 1 步：右部单属性化并去除平凡依赖
  let fds = splitToSingletonRhs(rawFds);

  // 第 2 步：消去左部多余属性（检测部分函数依赖）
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

  // 第 3 步：逐条检查并消去冗余函数依赖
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
  const allSet = new Set(allAttrs);

  function isSuperKey(cand) {
    const cl = computeClosure(cand, fds);
    return allAttrs.every((a) => cl.includes(a));
  }

  // 生成 LR 的按大小递增子集，仅保留极小超码（候选码）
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
      // 检查是否已被更小的候选码包含
      const coveredByExisting = keys.some((k) => k.every((x) => cand.includes(x)));
      if (!coveredByExisting) {
        keys.push(cand);
      }
    }
  }

  return {
    classification: { L, R, LR, N },
    candidateKeys: keys,
    totalAttrCount: allSet.size,
  };
}

/** 检验样本数据上是否违背某条函数依赖（演示更新异常如何破坏语义约束） */
export function checkFdViolationsInData(rows, lhsCols, rhsCol) {
  const map = new Map();
  for (const row of rows) {
    const key = lhsCols.map((c) => row[c]).join('|');
    if (!map.has(key)) map.set(key, new Set());
    map.get(key).add(row[rhsCol]);
  }
  const violations = [];
  for (const [key, valSet] of map.entries()) {
    if (valSet.size > 1) {
      violations.push({ lhsValue: key, distinctValues: [...valSet] });
    }
  }
  return violations;
}

/** 运行 E11 全部异常诊断与函数依赖推导 */
export function runE11Diagnostics() {
  const ds = loadE11Dataset();
  const rows = ds.wideTable.rows;
  const cols = ds.wideTable.columns;
  const rawFds = ds.functionalDependencies.rawWithRedundancy;

  // 1. K040 & K043 冗余与更新异常统计
  const coopARows = rows.filter((r) => r.CoopID === 'COOP_A');
  const coopAPhones = [...new Set(coopARows.map((r) => r.CoopPhone))];
  const phoneViolations = checkFdViolationsInData(rows, ['CoopID'], 'CoopPhone');
  const unitPriceByProductViolations = checkFdViolationsInData(rows, ['ProductID'], 'UnitPrice');

  // 2. K041 插入异常模拟：尝试插入 COOP_D（OrderID=null, ProductID=null）
  const insSample = ds.insertAnomalySample;
  const insertRejected = insSample.OrderID === null || insSample.ProductID === null;

  // 3. K042 删除异常模拟：删除 O1110 后核查 COOP_C 是否彻底消失
  const afterDeleteO1110 = rows.filter((r) => r.OrderID !== ds.deleteAnomalyTarget.OrderID);
  const coopCRemaining = afterDeleteO1110.filter((r) => r.CoopID === 'COOP_C');

  // 4. K050 最小函数依赖集 Fm
  const minCover = computeMinimalCover(rawFds);

  // 5. K049 关键属性闭包
  const clProduct = computeClosure(['ProductID'], minCover.minimal);
  const clOrder = computeClosure(['OrderID'], minCover.minimal);
  const clKey = computeClosure(['OrderID', 'ProductID'], minCover.minimal);

  // 6. K051 候选码求解
  const keyResult = findCandidateKeys(cols, minCover.minimal);

  // 7. K045/K046/K047 依赖分类核验
  const key = keyResult.candidateKeys[0]; // ['OrderID', 'ProductID']
  const fullDepCheck = {
    Quantity:
      clKey.includes('Quantity') && !clOrder.includes('Quantity') && !clProduct.includes('Quantity'),
    UnitPrice:
      clKey.includes('UnitPrice') && !clOrder.includes('UnitPrice') && !clProduct.includes('UnitPrice'),
  };
  const partialDeps = [
    { lhs: 'OrderID', rhs: 'OrderTime', isProperSubsetOfKey: key.includes('OrderID') && key.length > 1 },
    { lhs: 'ProductID', rhs: 'ProductName', isProperSubsetOfKey: key.includes('ProductID') && key.length > 1 },
  ];
  const transitiveDeps = [
    {
      chain: 'ProductID -> CoopID -> CoopPhone',
      verified:
        computeClosure(['ProductID'], minCover.minimal).includes('CoopID') &&
        !computeClosure(['CoopID'], minCover.minimal).includes('ProductID') &&
        computeClosure(['CoopID'], minCover.minimal).includes('CoopPhone'),
    },
    {
      chain: 'ProductID -> CategoryID -> CategoryName',
      verified:
        computeClosure(['ProductID'], minCover.minimal).includes('CategoryID') &&
        !computeClosure(['CategoryID'], minCover.minimal).includes('ProductID') &&
        computeClosure(['CategoryID'], minCover.minimal).includes('CategoryName'),
    },
    {
      chain: 'OrderID -> CustomerID -> CustomerName',
      verified:
        computeClosure(['OrderID'], minCover.minimal).includes('CustomerID') &&
        !computeClosure(['CustomerID'], minCover.minimal).includes('OrderID') &&
        computeClosure(['CustomerID'], minCover.minimal).includes('CustomerName'),
    },
  ];

  // 8. 双候选码对照小示例（K051 拓展：含唯一条码 Barcode）
  const multiKeyResult = findCandidateKeys(
    ['ProductID', 'Barcode', 'ProductName', 'CoopID'],
    [
      { lhs: ['ProductID'], rhs: ['Barcode', 'ProductName', 'CoopID'] },
      { lhs: ['Barcode'], rhs: ['ProductID'] },
    ]
  );

  return {
    anomalies: {
      totalRows: rows.length,
      coopARowCount: coopARows.length,
      coopADistinctPhones: coopAPhones,
      phoneViolations,
      unitPriceByProductViolations,
      insertRejected,
      afterDeleteRowCount: afterDeleteO1110.length,
      coopCLostAfterDelete: coopCRemaining.length === 0,
    },
    closures: {
      ProductID: clProduct,
      OrderID: clOrder,
      OrderID_ProductID: clKey,
    },
    minimalCover: minCover,
    candidateKeyAnalysis: keyResult,
    dependencyClassification: {
      fullDepCheck,
      partialDeps,
      transitiveDeps,
    },
    multiKeyExample: multiKeyResult,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const res = runE11Diagnostics();
  console.log('=== E11 原始宽表异常诊断与函数依赖分析（沙盒实算） ===');
  console.log('[K040/K043] 宽表总行数:', res.anomalies.totalRows, '| COOP_A 出现次数:', res.anomalies.coopARowCount);
  console.log('[K043] COOP_A 冲突电话数:', res.anomalies.coopADistinctPhones.length, res.anomalies.coopADistinctPhones);
  console.log('[K041] 插入无订单新合作社 COOP_D 被拒:', res.anomalies.insertRejected);
  console.log('[K042] 删除 O1110 后 COOP_C 信息彻底丢失:', res.anomalies.coopCLostAfterDelete);
  console.log('[K049] {ProductID}+ 大小:', res.closures.ProductID.length, res.closures.ProductID);
  console.log('[K049] {OrderID}+ 大小:', res.closures.OrderID.length, res.closures.OrderID);
  console.log('[K049] {OrderID, ProductID}+ 大小:', res.closures.OrderID_ProductID.length);
  console.log('[K050] 最小函数依赖集 Fm 条数:', res.minimalCover.minimal.length);
  console.log('[K050] 左部消冗余:', res.minimalCover.step2Removed);
  console.log('[K050] 消去冗余依赖:', res.minimalCover.step3Removed);
  console.log('[K051] L/R/LR/N 分类:', res.candidateKeyAnalysis.classification);
  console.log('[K051] 候选码:', res.candidateKeyAnalysis.candidateKeys);
  console.log('[K051] 双候选码对照:', res.multiKeyExample.candidateKeys);
}
