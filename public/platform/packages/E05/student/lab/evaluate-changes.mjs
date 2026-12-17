#!/usr/bin/env node
/**
 * E05《逻辑设计与物理设计》离线教学模拟验算脚本（零外部依赖，绝不连接真实数据库）
 * 验证口径：【教学模拟】
 * 功能：独立复算 CHG-01～CHG-06 分层数量、ORD-1001 历史金额（240 vs 275，差额 35）
 *       以及抽屉三社签约清单与两家旧运营报表的客观集合差（COOP_C 缺失待查）。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const changeData = JSON.parse(fs.readFileSync(path.join(__dirname, 'change-requests-e05.json'), 'utf8'));
const coopData = JSON.parse(fs.readFileSync(path.join(__dirname, 'coop-signing-vs-report-e05.json'), 'utf8'));

const logical = changeData.changeRequests.filter((c) => c.layer === 'logical');
const physical = changeData.changeRequests.filter((c) => c.layer === 'physical');

const ord = changeData.sampleOrder;
const calcOriginal = ord.quantity * ord.historicalUnitPrice;
const calcDistorted = ord.quantity * ord.nextDayCurrentPrice;
const calcDelta = calcDistorted - calcOriginal;

const signedIds = coopData.signedCooperativesDrawerList.map((c) => c.coopId);
const reportIds = new Set(coopData.oldOperationReportCoops.map((c) => c.coopId));
const missingIds = signedIds.filter((id) => !reportIds.has(id));

const checks = [
  { name: '逻辑变更数量为 3 (CHG-01/02/03)', pass: logical.length === 3 && logical.every((c) => c.requiresBusinessConfirm) },
  { name: '物理变更数量为 3 (CHG-04/05/06)', pass: physical.length === 3 && physical.every((c) => !c.altersOrderSemantics && !c.requiresBusinessConfirm) },
  { name: 'ORD-1001 历史成交总额 = 240 元', pass: calcOriginal === 240 && calcOriginal === ord.historicalTotal },
  { name: '误删单价改拼现价 55 元后失真 = 275 元 (+35 元)', pass: calcDistorted === 275 && calcDelta === 35 && calcDelta === ord.distortionDelta },
  { name: '三社清单(3) vs 旧报表(2) 差集 = [COOP_C]', pass: signedIds.length === 3 && reportIds.size === 2 && missingIds.length === 1 && missingIds[0] === 'COOP_C' },
  { name: '防剧透守卫：E05 尚不提前下结论 COOP_C 原因', pass: coopData.objectiveGapSummary.reasonKnownAtE05 === false },
];

console.log('=== E05 逻辑设计与物理设计【教学模拟】离线验算 ===');
for (const c of checks) {
  console.log(`${c.pass ? '[PASS]' : '[FAIL]'} ${c.name}`);
}
if (checks.some((c) => !c.pass)) {
  process.exit(1);
}
console.log('ALL E05 SIMULATION CHECKS PASSED (6/6).');
