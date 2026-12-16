#!/usr/bin/env node
/**
 * E14《模式分解》离线无损连接、虚假元组复现、Chase 判定与七表回连沙盒验算引擎（零外部依赖）
 * 验证口径：沙盒实算 + 教学模拟（绝不连接本机真实 SQL Server）
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const data = JSON.parse(fs.readFileSync(path.join(__dirname, 'seven-table-dataset.json'), 'utf8'));

function assert(cond, msg) {
  if (!cond) throw new Error(`[E14-VERIFIER FAIL] ${msg}`);
}

// 通用关系投影与自然连接运算（纯离线集合运算）
function project(rows, cols) {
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

function naturalJoin(left, right) {
  if (left.length === 0 || right.length === 0) return [];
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

// 通用属性集闭包计算 X+ (基于函数依赖集 F)
function computeClosure(attrs, fds) {
  const closure = new Set(attrs);
  let changed = true;
  while (changed) {
    changed = false;
    for (const fd of fds) {
      if (fd.lhs.every((a) => closure.has(a))) {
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

// 多元无损连接 Chase 表格算法判定
function isLosslessByChase(allAttrs, subSchemas, fds) {
  // 初始化矩阵：属性在子模式内记 a_j，否则记 b_{i,j}
  const table = subSchemas.map((cols, i) =>
    allAttrs.map((attr, j) => (cols.includes(attr) ? `a_${j}` : `b_${i}_${j}`))
  );
  const attrIdx = new Map(allAttrs.map((a, j) => [a, j]));

  let changed = true;
  while (changed) {
    changed = false;
    for (const fd of fds) {
      const lhsIndices = fd.lhs.map((a) => attrIdx.get(a));
      const rhsIndices = fd.rhs.map((a) => attrIdx.get(a));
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
              }
            }
          }
        }
      }
    }
  }

  // 存在任意一行全为 a_j 即严格证明无损连接
  return table.some((row) => row.every((cell) => cell.startsWith('a_')));
}

// ---------------------------------------------------------------------------
// 1. 复现有损分解反例：2 行 → 4 行（2 条虚假跨社元组）
// ---------------------------------------------------------------------------
const lossy = data.lossyDecompositionSample;
const r1 = project(lossy.originalRows, lossy.r1Cols);
const r2 = project(lossy.originalRows, lossy.r2Cols);
const joinedLossy = naturalJoin(r1, r2);

const origKeys = new Set(lossy.originalRows.map((x) => `${x.OrderID}|${x.CoopID}|${x.CategoryName}`));
const spurious = joinedLossy.filter((x) => !origKeys.has(`${x.OrderID}|${x.CoopID}|${x.CategoryName}`));
assert(joinedLossy.length === 4, `有损分解自然连接应输出 4 行，实际 ${joinedLossy.length}`);
assert(spurious.length === 2, `有损分解应产生 2 条虚假元组，实际 ${spurious.length}`);

// ---------------------------------------------------------------------------
// 2. 用 Chase 算法证明完整六张业务基础表（加结算日志共七表）无损连接
// ---------------------------------------------------------------------------
const wideAttrs = [
  'OrderID', 'ProductID', 'Quantity', 'UnitPrice',
  'CustomerID', 'OrderTime', 'Status',
  'Name', 'Phone', 'Address', 'City',
  'ProductName', 'CoopID', 'CategoryID', 'Origin', 'Price', 'Stock',
  'CategoryName', 'CoopName', 'County', 'ContactPhone',
];
const wideFds = [
  { lhs: ['OrderID', 'ProductID'], rhs: ['Quantity', 'UnitPrice'] },
  { lhs: ['OrderID'], rhs: ['CustomerID', 'OrderTime', 'Status'] },
  { lhs: ['CustomerID'], rhs: ['Name', 'Phone', 'Address', 'City'] },
  { lhs: ['ProductID'], rhs: ['ProductName', 'CoopID', 'CategoryID', 'Origin', 'Price', 'Stock'] },
  { lhs: ['CategoryID'], rhs: ['CategoryName'] },
  { lhs: ['CoopID'], rhs: ['CoopName', 'County', 'ContactPhone'] },
];
const decomposedSubSchemas = [
  ['OrderID', 'ProductID', 'Quantity', 'UnitPrice'],
  ['OrderID', 'CustomerID', 'OrderTime', 'Status'],
  ['CustomerID', 'Name', 'Phone', 'Address', 'City'],
  ['ProductID', 'ProductName', 'CoopID', 'CategoryID', 'Origin', 'Price', 'Stock'],
  ['CategoryID', 'CategoryName'],
  ['CoopID', 'CoopName', 'County', 'ContactPhone'],
];
const chaseResult = isLosslessByChase(wideAttrs, decomposedSubSchemas, wideFds);
assert(chaseResult === true, 'Chase 算法应判定六张基础业务表分解严格无损连接');

// 验证全部 6 组核心函数依赖均可在单表内部校验（保持函数依赖 K058）
for (const fd of wideFds) {
  const contained = decomposedSubSchemas.some((cols) =>
    fd.lhs.every((a) => cols.includes(a)) && fd.rhs.every((a) => cols.includes(a))
  );
  assert(contained, `函数依赖 ${fd.lhs.join(',')} -> ${fd.rhs.join(',')} 未在任一子表完整保留`);
}

// 验证反例 ShipRule 硬拆 BCNF：无损但丢依赖
const depLoss = data.dependencyLossSample;
const shipLossless = isLosslessByChase(depLoss.attributes, depLoss.bcnfSplit, depLoss.fds);
const lostFdHeldInSingleSub = depLoss.bcnfSplit.some((cols) =>
  ['County', 'WarehouseCode', 'CoopID'].every((a) => cols.includes(a))
);
assert(shipLossless === true && lostFdHeldInSingleSub === false, 'ShipRule 反例应表现为无损但丢失 (County, WarehouseCode)->CoopID');

// 验证 (OrderID, ProductID)+ 覆盖原宽表全部属性（确认候选码）
const keyClosure = computeClosure(['OrderID', 'ProductID'], wideFds);
assert(wideAttrs.every((a) => keyClosure.has(a)), '(OrderID, ProductID) 闭包应覆盖原宽表全部属性');

// ---------------------------------------------------------------------------
// 3. 完整七表样本自然连接回拼与 149 元 vs 157 元核算闭合
// ---------------------------------------------------------------------------
const st = data.sevenTables;
assert(Object.keys(st).length === 7, `定稿应严格为 7 张核心表，实际 ${Object.keys(st).length}`);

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

assert(rejoined.length === 3, `七表回连明细总行数应为 3，实际 ${rejoined.length}`);

const o1401Rows = rejoined.filter((r) => r.OrderID === 'O1401');
const o1401Historical = o1401Rows.reduce((s, r) => s + r.Quantity * r.UnitPrice, 0);
const o1401WrongCurrent = o1401Rows.reduce((s, r) => s + r.Quantity * r.Price, 0);
const o1401Settlement = st.SettlementLog.filter((l) => l.OrderID === 'O1401').reduce((s, l) => s + l.Amount, 0);

assert(o1401Rows.length === 2, 'O1401 回连后应严格为 2 行明细');
assert(o1401Historical === 149, `O1401 历史成交总额应为 149，实际 ${o1401Historical}`);
assert(o1401WrongCurrent === 157, `O1401 误用商品现价总额应为 157，实际 ${o1401WrongCurrent}`);
assert(o1401Settlement === 149, `O1401 结算日志合计应为 149，实际 ${o1401Settlement}`);

const o1402Rows = rejoined.filter((r) => r.OrderID === 'O1402');
const o1402Historical = o1402Rows.reduce((s, r) => s + r.Quantity * r.UnitPrice, 0);
assert(o1402Historical === 88, `O1402 历史总额应为 88，实际 ${o1402Historical}`);

console.log(
  `[E14-VERIFIER PASS] 有损反例2→${joinedLossy.length}行(${spurious.length}条虚假元组) | Chase判定七表严格无损且保持6组核心FD | O1401回连=${o1401Historical}元(现价误算${o1401WrongCurrent}元, 偏差+${o1401WrongCurrent - o1401Historical}元) = SettlementLog(${o1401Settlement}元) | O1402=${o1402Historical}元（口径：沙盒实算+教学模拟）`
);
