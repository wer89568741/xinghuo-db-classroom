#!/usr/bin/env node
/**
 * E06《关系代数基本与组合运算》离线关系代数分步推演引擎（沙盒实算）
 * 零外部依赖，完整实现 K026–K035 全部十类运算：
 * - 基本运算：选择 σ (K031)、投影 π (K030)、并 ∪ (K026)、差 − (K027)、笛卡尔积 × (K029)
 * - 组合运算：交 ∩ (K028)、θ/等值连接 ⋈_θ (K032)、自然连接 ⋈ (K033)、除 ÷ (K034)
 * - 扩充运算：左/右/全外连接 ⟕/⟖/⟗ (K035)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function loadE06Dataset() {
  const filePath = path.join(__dirname, 'relations-e06.json');
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function tupleKey(row, cols) {
  return JSON.stringify(cols.map((c) => (row[c] === undefined ? null : row[c])));
}

function dedupe(rows, cols) {
  const seen = new Set();
  const out = [];
  for (const r of rows) {
    const k = tupleKey(r, cols);
    if (!seen.has(k)) {
      seen.add(k);
      out.push(r);
    }
  }
  return out;
}

function assertUnionCompatible(relA, relB, opName) {
  if (relA.columns.length !== relB.columns.length) {
    throw new Error(
      `${opName} 违反并相容性：关系列数不一致（${relA.columns.length} 列 vs ${relB.columns.length} 列）`
    );
  }
}

/** K031 选择 σ */
export function select(rel, predicate) {
  return {
    columns: [...rel.columns],
    rows: rel.rows.filter(predicate),
  };
}

/** K030 投影 π（集合语义自动去重） */
export function project(rel, cols) {
  for (const c of cols) {
    if (!rel.columns.includes(c)) {
      throw new Error(`投影属性不存在：${c}`);
    }
  }
  const projected = rel.rows.map((r) => {
    const obj = {};
    for (const c of cols) obj[c] = r[c];
    return obj;
  });
  return {
    columns: [...cols],
    rows: dedupe(projected, cols),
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
  return {
    columns: cols,
    rows: dedupe([...relA.rows, ...mappedB], cols),
  };
}

/** K027 差运算 − */
export function difference(relA, relB) {
  assertUnionCompatible(relA, relB, '差运算 −');
  const cols = [...relA.columns];
  const setB = new Set(
    relB.rows.map((r) =>
      JSON.stringify(relB.columns.map((c) => (r[c] === undefined ? null : r[c])))
    )
  );
  return {
    columns: cols,
    rows: relA.rows.filter((r) => !setB.has(tupleKey(r, cols))),
  };
}

/** K028 交运算 ∩ */
export function intersect(relA, relB) {
  assertUnionCompatible(relA, relB, '交运算 ∩');
  const cols = [...relA.columns];
  const setB = new Set(
    relB.rows.map((r) =>
      JSON.stringify(relB.columns.map((c) => (r[c] === undefined ? null : r[c])))
    )
  );
  return {
    columns: cols,
    rows: dedupe(
      relA.rows.filter((r) => setB.has(tupleKey(r, cols))),
      cols
    ),
  };
}

/** K029 笛卡尔积 ×（同名列保留前缀以区分来源） */
export function cartesian(relA, relB, prefixA = 'L', prefixB = 'R') {
  const overlap = new Set(relA.columns.filter((c) => relB.columns.includes(c)));
  const colsA = relA.columns.map((c) => (overlap.has(c) ? `${prefixA}.${c}` : c));
  const colsB = relB.columns.map((c) => (overlap.has(c) ? `${prefixB}.${c}` : c));
  const columns = [...colsA, ...colsB];
  const rows = [];
  for (const a of relA.rows) {
    for (const b of relB.rows) {
      const obj = {};
      relA.columns.forEach((c, i) => {
        obj[colsA[i]] = a[c];
      });
      relB.columns.forEach((c, i) => {
        obj[colsB[i]] = b[c];
      });
      rows.push(obj);
    }
  }
  return { columns, rows };
}

/** K032 θ-连接 / 等值连接 ⋈_θ（不合并重复连接列） */
export function thetaJoin(relA, relB, predicate, prefixA = 'L', prefixB = 'R') {
  const prod = cartesian(relA, relB, prefixA, prefixB);
  return {
    columns: prod.columns,
    rows: prod.rows.filter(predicate),
  };
}

/** K033 自然连接 ⋈（按全部同名公共属性等值连接并合并重复列） */
export function naturalJoin(relA, relB) {
  const common = relA.columns.filter((c) => relB.columns.includes(c));
  const rightExtra = relB.columns.filter((c) => !common.includes(c));
  const columns = [...relA.columns, ...rightExtra];
  const rows = [];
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
        rows.push(obj);
      }
    });
    if (!matched) danglingLeft.push(a);
  }
  const danglingRight = relB.rows.filter((_, idx) => !matchedRightIdx.has(idx));
  return { columns, rows: dedupe(rows, columns), common, danglingLeft, danglingRight };
}

/** K034 除运算 ÷（R(X, Y) ÷ S(Y) -> 满足象集包含 S 的全部 X 值） */
export function divide(relR, relS) {
  const yCols = [...relS.columns];
  const xCols = relR.columns.filter((c) => !yCols.includes(c));
  if (xCols.length === 0 || yCols.some((c) => !relR.columns.includes(c))) {
    throw new Error('除运算 ÷ 要求 S 的属性集合为 R 属性集合的真子集');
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
    const coversAll = [...requiredY].every((yk) => ySet.has(yk));
    if (coversAll) rows.push(xRowMap.get(xk));
  }
  return { columns: xCols, rows };
}

/** K035 外连接（left / right / full，悬浮元组缺失侧补 null） */
export function outerJoin(relA, relB, direction = 'left') {
  const nat = naturalJoin(relA, relB);
  const common = nat.common;
  const rightExtra = relB.columns.filter((c) => !common.includes(c));
  const leftExtra = relA.columns.filter((c) => !common.includes(c));
  const rows = [...nat.rows];

  if (direction === 'left' || direction === 'full') {
    for (const a of nat.danglingLeft) {
      const obj = { ...a };
      for (const c of rightExtra) obj[c] = null;
      rows.push(obj);
    }
  }
  if (direction === 'right' || direction === 'full') {
    for (const b of nat.danglingRight) {
      const obj = {};
      for (const c of leftExtra) obj[c] = null;
      for (const c of common) obj[c] = b[c];
      for (const c of rightExtra) obj[c] = b[c];
      rows.push(obj);
    }
  }
  return { columns: nat.columns, rows: dedupe(rows, nat.columns) };
}

/** 运行 E06 全部教学推演步骤与反例核验 */
export function runE06Derivation() {
  const ds = loadE06Dataset();
  const { Cooperative, Product, OrderPaid, ReqCategory, CoopSalesSummary } = ds.relations;

  // 任务一：查询黔阳县在售商品清单（σ + ⋈ + π）
  const r1QianyangCoop = select(Cooperative, (r) => r.County === '黔阳县');
  const r2OnSaleProduct = select(Product, (r) => r.SaleStatus === '在售');
  const r3EquiJoin = thetaJoin(
    r1QianyangCoop,
    r2OnSaleProduct,
    (r) => r['Coop.CoopID'] === r['Prod.CoopID'],
    'Coop',
    'Prod'
  );
  const r3NatJoin = naturalJoin(r1QianyangCoop, r2OnSaleProduct);
  const r4Task1Final = project(r3NatJoin, [
    'CoopID',
    'CoopName',
    'ProductID',
    'ProductName',
    'UnitPrice',
  ]);

  // 反例一：笛卡尔积误用（漏写连接条件）
  const badCartesian = cartesian(Cooperative, r2OnSaleProduct, 'Coop', 'Prod');

  // 任务二：找回名单上少掉的零成交合作社（π全集 + σ + ⋈ + π去重 + −差运算）
  const allCoops = project(Cooperative, ['CoopID']);
  const paidOrders = select(OrderPaid, (r) => r.PayStatus === '已支付');
  const soldProducts = naturalJoin(Product, paidOrders);
  const dealCoops = project(soldProducts, ['CoopID']);
  const zeroDealCoops = difference(allCoops, dealCoops);
  const zeroDealDetail = naturalJoin(zeroDealCoops, Cooperative);

  // 反例二：差运算反写（DealCoops - AllCoops = 空集）
  const badReverseDiff = difference(dealCoops, allCoops);

  // 任务三：并、交、除、外连接全覆盖验证
  const restoredByUnion = union(dealCoops, zeroDealCoops);
  const matchedByIntersect = intersect(allCoops, dealCoops);
  const intersectViaDiff = difference(allCoops, difference(allCoops, dealCoops));

  const supplyCategory = project(r2OnSaleProduct, ['CoopID', 'Category']);
  const allCategoryCoops = divide(supplyCategory, ReqCategory);
  // 基本运算等价验证：R ÷ S = π_X(R) - π_X((π_X(R) × S) - R)
  const piX = project(supplyCategory, ['CoopID']);
  const fullPairs = cartesian(piX, ReqCategory);
  const missingPairs = difference(fullPairs, supplyCategory);
  const failCoops = project(missingPairs, ['CoopID']);
  const divideViaBasic = difference(piX, failCoops);

  const natCoopSales = naturalJoin(Cooperative, CoopSalesSummary);
  const leftOuterCoopSales = outerJoin(Cooperative, CoopSalesSummary, 'left');
  const rightOuterCoopSales = outerJoin(Cooperative, CoopSalesSummary, 'right');
  const fullOuterCoopSales = outerJoin(Cooperative, CoopSalesSummary, 'full');

  return {
    task1: {
      r1QianyangCoop,
      r2OnSaleProduct,
      r3EquiJoin,
      r3NatJoin,
      r4Task1Final,
    },
    task2: {
      allCoops,
      paidOrders,
      soldProducts,
      dealCoops,
      zeroDealCoops,
      zeroDealDetail,
    },
    task3: {
      restoredByUnion,
      matchedByIntersect,
      intersectViaDiff,
      supplyCategory,
      allCategoryCoops,
      divideViaBasic,
      natCoopSales,
      leftOuterCoopSales,
      rightOuterCoopSales,
      fullOuterCoopSales,
    },
    counterexamples: {
      badCartesian,
      badReverseDiff,
    },
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const res = runE06Derivation();
  console.log('=== E06 关系代数离线推演结果（沙盒实算） ===');
  console.log('[任务1] 黔阳县在售商品行数:', res.task1.r4Task1Final.rows.length);
  console.table(res.task1.r4Task1Final.rows);
  console.log('[反例1] 笛卡尔积 Coop × 在售Product 行数:', res.counterexamples.badCartesian.rows.length);
  console.log('[任务2] 签约社全集:', res.task2.allCoops.rows.map((r) => r.CoopID));
  console.log('[任务2] 有成交社集合:', res.task2.dealCoops.rows.map((r) => r.CoopID));
  console.log('[任务2] 差运算找回零成交社:', res.task2.zeroDealCoops.rows.map((r) => r.CoopID));
  console.table(res.task2.zeroDealDetail.rows);
  console.log('[反例2] 差运算反写 Deal - All 行数:', res.counterexamples.badReverseDiff.rows.length);
  console.log('[任务3] 并运算复原全集:', res.task3.restoredByUnion.rows.map((r) => r.CoopID));
  console.log('[任务3] 交运算已成交社:', res.task3.matchedByIntersect.rows.map((r) => r.CoopID));
  console.log('[任务3] 除运算全品类社:', res.task3.allCategoryCoops.rows.map((r) => r.CoopID));
  console.log('[任务3] 左外连接保留悬浮元组结果:');
  console.table(res.task3.leftOuterCoopSales.rows);
}
