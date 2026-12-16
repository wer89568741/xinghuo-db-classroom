#!/usr/bin/env node
/**
 * AG10 蜂群一键全量自动化验收总入口（run-all-checks.mjs）
 *
 * 严格分层依次执行：
 *   Stage 1: 全量静态、结构、安全与 24 课 verify-e##.mjs（tests/validate-all.mjs）
 *   Stage 2: 离线 SQL 安全护栏校验（database/offline-sql-verifier.mjs，若已落盘）
 *   Stage 3: 预览服务资源访问 + 三档分辨率 + 24 课真实浏览器全交互 + Codex 5 项回归（tests/e2e-browser.mjs）
 *
 * 声明：本入口绝不连接真实 SQL Server，不含真人视觉审片与真实机房并发实测。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SWARM_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(SWARM_ROOT, '..', '..', '..');

const VALIDATE_ALL = path.join(__dirname, 'validate-all.mjs');
const E2E_BROWSER = path.join(__dirname, 'e2e-browser.mjs');
const SQL_VERIFIER = path.join(SWARM_ROOT, 'database', 'offline-sql-verifier.mjs');

function runStep(title, scriptPath, extraArgs = []) {
  console.log(`\n============================================================`);
  console.log(`[AG10-CHECK] ${title}`);
  console.log(`  CMD: node ${path.relative(REPO_ROOT, scriptPath).replace(/\\/g, '/')} ${extraArgs.join(' ')}`.trim());
  console.log(`============================================================`);
  if (!fs.existsSync(scriptPath)) {
    console.log(`  [SKIP/MISSING] 脚本尚未落盘: ${scriptPath}`);
    return { title, status: 'MISSING', exitCode: 2 };
  }
  const proc = spawnSync(process.execPath, [scriptPath, ...extraArgs], {
    cwd: REPO_ROOT,
    stdio: 'inherit',
    encoding: 'utf8',
  });
  const ok = proc.status === 0;
  return { title, status: ok ? 'PASS' : 'FAIL', exitCode: proc.status ?? 1 };
}

function main() {
  const results = [];

  results.push(runStep('Stage 1 · 静态/结构/安全/24课 verify-e##.mjs', VALIDATE_ALL, ['--run-lesson-tests']));
  results.push(runStep('Stage 2 · 离线 SQL 安全护栏校验', SQL_VERIFIER, []));
  results.push(runStep('Stage 3 · 资源访问 + 真实浏览器 E2E（三档分辨率 + 24课 + Codex回归）', E2E_BROWSER, ['--port', '4322']));

  console.log('\n============================================================');
  console.log('AG10 分层自动化验收汇总（严禁混统）：');
  for (const r of results) {
    console.log(`  - ${r.title}: ${r.status} (exit=${r.exitCode})`);
  }
  console.log('  - 人工视觉复核: 未做（详见 reports/e2e-screenshots/）');
  console.log('  - 真实 SQL Server 验证: 未实测（严禁连接保护五库）');
  console.log('  - 真实机房验证: 未实测');
  console.log('============================================================\n');

  const anyFail = results.some((r) => r.status !== 'PASS');
  process.exit(anyFail ? 1 : 0);
}

main();
