#!/usr/bin/env node
/**
 * E07 关系演算（TRC/DRC）、安全性边界与等价变换离线沙盒实算脚本（零外部依赖）
 * 验证口径：沙盒实算（纯内存关系运算推演，不连接任何 SQL Server）
 * 用法：node work/antigravity/ag09-swarm/courses/E07/lab/02-eval-calculus-e07.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const samplePath = path.join(__dirname, '01-samples-e07.json');
const data = JSON.parse(fs.readFileSync(samplePath, 'utf8'));

function sortIds(arr) {
  return [...new Set(arr)].sort();
}

// 1. 元组关系演算（TRC）求值
function evalTrcRuleA(coops, orders) {
  // { t.CoopID | Cooperative(t) ∧ ¬∃u (OrderRecord(u) ∧ u.CoopID = t.CoopID) }
  return sortIds(
    coops
      .filter((t) => !orders.some((u) => u.CoopID === t.CoopID))
      .map((t) => t.CoopID)
  );
}

function evalTrcRuleB(coops, orders) {
  // { t.CoopID | Cooperative(t) ∧ ¬∃u (OrderRecord(u) ∧ u.CoopID = t.CoopID ∧ u.Status = '已支付') }
  return sortIds(
    coops
      .filter((t) => !orders.some((u) => u.CoopID === t.CoopID && u.Status === '已支付'))
      .map((t) => t.CoopID)
  );
}

// 2. 域关系演算（DRC）求值
function evalDrcRuleA(coops, orders) {
  // { <cid, cname> | ∃cty (Cooperative(cid, cname, cty) ∧ ¬∃oid, amt, st (OrderRecord(oid, cid, amt, st))) }
  const out = [];
  for (const { CoopID: cid, CoopName: cname, County: cty } of coops) {
    if (cty !== undefined) {
      const hasAnyOrder = orders.some(({ CoopID: ocid }) => ocid === cid);
      if (!hasAnyOrder) out.push(cid);
    }
  }
  return sortIds(out);
}

function evalDrcRuleB(coops, orders) {
  // { <cid, cname> | ∃cty (Cooperative(cid, cname, cty) ∧ ¬∃oid, amt, st (OrderRecord(oid, cid, amt, st) ∧ st = '已支付')) }
  const out = [];
  for (const { CoopID: cid, CoopName: cname, County: cty } of coops) {
    if (cty !== undefined) {
      const hasPaidOrder = orders.some(({ CoopID: ocid, Status: st }) => ocid === cid && st === '已支付');
      if (!hasPaidOrder) out.push(cid);
    }
  }
  return sortIds(out);
}

// 3. 关系代数差集求值
function evalAlgebraRuleA(coops, orders) {
  const allCoops = new Set(coops.map((c) => c.CoopID));
  const orderedCoops = new Set(orders.map((o) => o.CoopID));
  return sortIds([...allCoops].filter((id) => !orderedCoops.has(id)));
}

function evalAlgebraRuleB(coops, orders) {
  const allCoops = new Set(coops.map((c) => c.CoopID));
  const paidCoops = new Set(orders.filter((o) => o.Status === '已支付').map((o) => o.CoopID));
  return sortIds([...allCoops].filter((id) => !paidCoops.has(id)));
}

// 4. 关系代数合法等价变换验证：选择下推 σ_{Status='已支付'}(C ⋈ O) ≡ C ⋈ σ_{Status='已支付'}(O)
function evalSelectionPushdown(coops, orders) {
  // 写法一：先自然连接再选择
  const joinedFirst = [];
  for (const c of coops) {
    for (const o of orders) {
      if (c.CoopID === o.CoopID) joinedFirst.push({ ...c, ...o });
    }
  }
  const resBeforePushdown = joinedFirst
    .filter((r) => r.Status === '已支付')
    .map((r) => `${r.CoopID}:${r.OrderID}`)
    .sort();

  // 写法二：选择下推（先筛选 OrderRecord 再自然连接）
  const filteredOrders = orders.filter((o) => o.Status === '已支付');
  const joinedAfterPushdown = [];
  for (const c of coops) {
    for (const o of filteredOrders) {
      if (c.CoopID === o.CoopID) joinedAfterPushdown.push({ ...c, ...o });
    }
  }
  const resAfterPushdown = joinedAfterPushdown
    .map((r) => `${r.CoopID}:${r.OrderID}`)
    .sort();

  return {
    intermediateRowsBeforePushdown: joinedFirst.length,
    intermediateRowsAfterPushdown: filteredOrders.length,
    resBeforePushdown,
    resAfterPushdown,
    identical: JSON.stringify(resBeforePushdown) === JSON.stringify(resAfterPushdown),
  };
}

// 5. 安全性反例模拟：在包含越界虚拟元组的扩展域上对比有无 Cooperative(t) 限定
function evalSafetyDemo(coops, orders, probeTuples) {
  const expandedUniverse = [...coops, ...probeTuples];
  const unsafeOut = sortIds(
    expandedUniverse
      .filter((t) => !orders.some((u) => u.CoopID === t.CoopID))
      .map((t) => t.CoopID)
  );
  const safeOut = evalTrcRuleA(coops, orders);
  const leakedPhantoms = unsafeOut.filter((id) => !coops.some((c) => c.CoopID === id));
  return { unsafeOut, safeOut, leakedPhantoms };
}

function runAll() {
  const dsA = data.datasetA_coincident;
  const dsB = data.datasetB_counterexample;

  const aTrcA = evalTrcRuleA(dsA.Cooperative, dsA.OrderRecord);
  const aTrcB = evalTrcRuleB(dsA.Cooperative, dsA.OrderRecord);
  const aDrcA = evalDrcRuleA(dsA.Cooperative, dsA.OrderRecord);
  const aDrcB = evalDrcRuleB(dsA.Cooperative, dsA.OrderRecord);
  const aAlgA = evalAlgebraRuleA(dsA.Cooperative, dsA.OrderRecord);
  const aAlgB = evalAlgebraRuleB(dsA.Cooperative, dsA.OrderRecord);

  const bTrcA = evalTrcRuleA(dsB.Cooperative, dsB.OrderRecord);
  const bTrcB = evalTrcRuleB(dsB.Cooperative, dsB.OrderRecord);
  const bDrcA = evalDrcRuleA(dsB.Cooperative, dsB.OrderRecord);
  const bDrcB = evalDrcRuleB(dsB.Cooperative, dsB.OrderRecord);
  const bAlgA = evalAlgebraRuleA(dsB.Cooperative, dsB.OrderRecord);
  const bAlgB = evalAlgebraRuleB(dsB.Cooperative, dsB.OrderRecord);

  const pushdown = evalSelectionPushdown(dsB.Cooperative, dsB.OrderRecord);
  const safety = evalSafetyDemo(dsB.Cooperative, dsB.OrderRecord, data.unsafeDemoProbeTuples);

  const report = {
    verificationLabel: '沙盒实算',
    datasetA: {
      trc: { ruleA: aTrcA, ruleB: aTrcB },
      drc: { ruleA: aDrcA, ruleB: aDrcB },
      algebra: { ruleA: aAlgA, ruleB: aAlgB },
      allThreeEnginesMatch:
        JSON.stringify(aTrcA) === JSON.stringify(aDrcA) &&
        JSON.stringify(aTrcA) === JSON.stringify(aAlgA) &&
        JSON.stringify(aTrcB) === JSON.stringify(aDrcB) &&
        JSON.stringify(aTrcB) === JSON.stringify(aAlgB),
      rulesCoincideOnDatasetA: JSON.stringify(aTrcA) === JSON.stringify(aTrcB),
    },
    datasetB: {
      trc: { ruleA: bTrcA, ruleB: bTrcB },
      drc: { ruleA: bDrcA, ruleB: bDrcB },
      algebra: { ruleA: bAlgA, ruleB: bAlgB },
      allThreeEnginesMatch:
        JSON.stringify(bTrcA) === JSON.stringify(bDrcA) &&
        JSON.stringify(bTrcA) === JSON.stringify(bAlgA) &&
        JSON.stringify(bTrcB) === JSON.stringify(bDrcB) &&
        JSON.stringify(bTrcB) === JSON.stringify(bAlgB),
      rulesDivergeOnDatasetB: JSON.stringify(bTrcA) !== JSON.stringify(bTrcB),
      onlyInRuleB: bTrcB.filter((id) => !bTrcA.includes(id)),
    },
    selectionPushdown: pushdown,
    safetyCheck: safety,
  };

  // 硬断言校验
  if (!report.datasetA.allThreeEnginesMatch || !report.datasetA.rulesCoincideOnDatasetA) {
    console.error('[eval-calculus-e07] FAIL: Dataset A 未满足巧合一致或三引擎一致断言');
    process.exit(1);
  }
  if (
    !report.datasetB.allThreeEnginesMatch ||
    !report.datasetB.rulesDivergeOnDatasetB ||
    JSON.stringify(report.datasetB.onlyInRuleB) !== JSON.stringify(['COOP_TEST_CANCEL'])
  ) {
    console.error('[eval-calculus-e07] FAIL: Dataset B 未准确复现 COOP_TEST_CANCEL 分叉');
    process.exit(1);
  }
  if (!pushdown.identical || pushdown.intermediateRowsAfterPushdown >= pushdown.intermediateRowsBeforePushdown) {
    console.error('[eval-calculus-e07] FAIL: 选择下推等价性与中间行缩减未通过');
    process.exit(1);
  }
  if (safety.leakedPhantoms.length !== 2 || safety.safeOut.includes('COOP_99999')) {
    console.error('[eval-calculus-e07] FAIL: 安全性反例未拦截越界虚拟元组');
    process.exit(1);
  }

  console.log(JSON.stringify(report, null, 2));
}

runAll();
