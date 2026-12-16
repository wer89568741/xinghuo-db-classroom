#!/usr/bin/env node
/**
 * E08 离线连接环境差异诊断器（教学模拟，零外部依赖，严禁连接真实 SQL Server）
 *
 * 读取 lab/connection-snapshots.json 中的脱敏窗口快照对（windowA vs windowB），
 * 按“环境类型 → 实例名 → 系统库红线 → 数据库名 → 架构名”五级优先级自动诊断
 * 为什么同事说建好了表、另一端刷新却一片空白，并与预期归因码逐项核对。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SYSTEM_DBS = new Set(['master', 'model', 'msdb', 'tempdb']);

export function diagnosePair(windowA, windowB) {
  const diffs = [];
  if (windowA.tool !== windowB.tool) {
    diffs.push(`工具环境不同：${windowA.tool} vs ${windowB.tool}`);
    return {
      code: 'SANDBOX_VS_REAL_ENGINE_CONFUSION',
      summary: '一端在浏览器离线沙盒内存副本操作，另一端在机房 SSMS 查询真实 SQL Server 实例，两者数据彻底隔离。',
      diffs,
    };
  }
  if (windowA.serverInstance.toUpperCase() !== windowB.serverInstance.toUpperCase()) {
    diffs.push(`实例名不同：${windowA.serverInstance} vs ${windowB.serverInstance}`);
    return {
      code: 'DIFFERENT_INSTANCE',
      summary: '即便数据库同名，分属不同 SQL Server 实例即完全独立，刷新当前实例无法看到另一实例的表。',
      diffs,
    };
  }
  const aIsSys = SYSTEM_DBS.has(windowA.currentDatabase.toLowerCase());
  const bIsSys = SYSTEM_DBS.has(windowB.currentDatabase.toLowerCase());
  if (aIsSys || bIsSys) {
    diffs.push(`检测到系统数据库落点：A=${windowA.currentDatabase}, B=${windowB.currentDatabase}`);
    return {
      code: 'SYSTEM_DATABASE_POLLUTION',
      summary: '至少一个查询窗口误停在系统数据库（master/model/msdb/tempdb），严禁在系统库建业务表。',
      diffs,
    };
  }
  if (windowA.currentDatabase.toLowerCase() !== windowB.currentDatabase.toLowerCase()) {
    diffs.push(`目标库名不同：${windowA.currentDatabase} vs ${windowB.currentDatabase}`);
    return {
      code: 'DIFFERENT_DATABASE',
      summary: '同一实例下的两个不同用户数据库彼此隔离，请先执行 USE 切换到约定的练习库。',
      diffs,
    };
  }
  if (windowA.defaultSchema.toLowerCase() !== windowB.defaultSchema.toLowerCase()) {
    diffs.push(`默认架构不同：${windowA.defaultSchema} vs ${windowB.defaultSchema}`);
    return {
      code: 'SCHEMA_MISMATCH',
      summary: '同一实例与同一数据库下架构不一致，请用 sys.tables 关联 sys.schemas 查清两段式对象名。',
      diffs,
    };
  }
  return {
    code: 'ALIGNED_OK',
    summary: '环境、实例、用户库与默认架构四项完全对齐，两边可见同一张业务表。',
    diffs,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const dataPath = path.join(__dirname, 'connection-snapshots.json');
  const dataset = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
  let failed = 0;
  console.log('=== E08 脱敏连接窗口诊断推演（教学模拟） ===');
  for (const item of dataset.diagnosticCases) {
    const res = diagnosePair(item.windowA, item.windowB);
    const ok = res.code === item.expectedRootCauseCode;
    if (!ok) failed++;
    console.log(`${ok ? '[PASS]' : '[FAIL]'} ${item.caseId} -> ${res.code}（预期 ${item.expectedRootCauseCode}）| ${res.summary}`);
  }
  if (failed > 0) {
    console.error(`\n共有 ${failed} 组诊断不匹配！`);
    process.exit(1);
  }
  console.log(`\n全部 ${dataset.diagnosticCases.length} 组连接环境诊断推演核对通过！`);
}
