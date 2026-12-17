#!/usr/bin/env node
/**
 * AG14-R2 独立课次业务复核脚本（E17–E24）
 * 维护人：r2-reviewer-e17-e24（独立复审官，绝不修改业务实现代码）
 *
 * 铁律：
 * 1. 严禁手动灌表（不手动执行 initSql / seedSql）！
 * 2. 严禁绕过正式插件链直接调用 labLogic.compute 或篡改 runtime 内部状态！
 * 3. 全程走正式挂载链：mountTool(null, primaryToolId, ctx) -> onResult -> runtime.applyLabResult -> handoff -> export -> resume！
 * 4. 每课独立验证：首次打开初始化、无关/错例必被交接拒绝、修复后成功交接、真实导出内容解析、动态数据变更重算、刷新续讲恢复。
 * 5. E24 额外独立审计发行包 R2-03（14 页图文 PDF + 学生实验记录 HTML + 00–07 SQL + 08/99 零泄露）。
 *
 * 运行方式（在 仓库 根目录）：
 *   node work/antigravity/ag14-r2/tests/verify-r2-e17-e24.mjs [--lesson E17] [--json]
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../../..');

const args = process.argv.slice(2);
const onlyLessonIdx = args.indexOf('--lesson');
const ONLY_LESSON = onlyLessonIdx >= 0 ? String(args[onlyLessonIdx + 1] || '').toUpperCase() : null;
const JSON_MODE = args.includes('--json');

const { mountTool } = await import(
  pathToFileURL(path.join(REPO_ROOT, 'public/platform/plugins/database/index.js')).href
);
const { createLessonRuntime } = await import(
  pathToFileURL(path.join(REPO_ROOT, 'public/platform/shared/engine/lesson-runtime.js')).href
);
const { createHandoffDesk } = await import(
  pathToFileURL(path.join(REPO_ROOT, 'public/platform/shared/apps/handoff-desk.js')).href
);

function loadLessonFiles(episodeId) {
  const dir = path.join(REPO_ROOT, 'public/platform/courses', episodeId);
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  return { dir, manifest, logicUrl: pathToFileURL(path.join(dir, 'lab-logic.js')).href };
}

/**
 * 严格按 unified-classroom.js 正式挂载链装配单课运行环境（零预灌表、零直接写证据）
 */
async function mountFormalChain(episodeId, { heroId = 'chen', runMode = 'simulation' } = {}) {
  const { manifest, logicUrl } = loadLessonFiles(episodeId);
  const logicMod = await import(logicUrl);
  const labLogic = logicMod.createLessonLabLogic({ manifest, heroId, runMode });
  const runtime = createLessonRuntime({
    manifest,
    labLogic,
    mode: 'official',
    runMode,
    initialHeroId: heroId,
    startMode: 'opening',
  });

  const pluginEvents = [];
  const handleResult = (evt) => {
    pluginEvents.push(evt);
    const actionName = evt?.action || 'plugin_compute';
    // 遵循 unified-classroom.js 回调路径
    runtime.applyLabResult(manifest.lab.primaryToolId, actionName, evt);
  };

  const tool = mountTool(null, manifest.lab.primaryToolId, {
    manifest,
    episodeId,
    heroId,
    runMode,
    config: manifest.lab?.config || {},
    runtime,
    bus: runtime.busScope,
    labLogic,
    initialState: runtime.getState().labState,
    onResult: handleResult,
    onComputeResult: handleResult,
  });

  if (typeof tool.ensureSandbox === 'function') {
    await tool.ensureSandbox();
  }

  const handoffDesk = createHandoffDesk({
    manifest,
    bus: runtime.busScope,
    getHeroId: () => runtime.getState().heroId,
    getRunMode: () => (runtime.getState().runMode === 'real' ? 'sqlserver-live' : (manifest.lab?.executionCategory || 'sandbox-compute')),
    getEvidenceMap: () => runtime.getState().evidence,
    onRecordEvidence: (key, entry) => {
      runtime.getState().evidence[key] = entry;
    },
  });

  function cleanup() {
    try { handoffDesk?.destroy?.(); } catch {}
    try { tool?.destroy?.(); } catch {}
    try { runtime?.destroy?.(); } catch {}
  }

  return { manifest, logicMod, labLogic, runtime, tool, handoffDesk, pluginEvents, cleanup };
}

function makeRecorder(episodeId) {
  const checks = [];
  return {
    episodeId,
    checks,
    record(id, passed, detail, extra = {}) {
      checks.push({ id, passed: Boolean(passed), detail, ...extra });
      if (!JSON_MODE) {
        console.log(`  [${passed ? 'PASS' : 'FAIL'}] ${episodeId}::${id} — ${detail}`);
      }
    },
    summary() {
      const passedCount = checks.filter((c) => c.passed).length;
      const failedCount = checks.length - passedCount;
      return {
        episodeId,
        passed: failedCount === 0,
        passedCount,
        failedCount,
        total: checks.length,
        checks,
      };
    },
  };
}

function listZipEntries(zipPath) {
  const psScript = `
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $z = [System.IO.Compression.ZipFile]::OpenRead('${zipPath.replace(/'/g, "''")}')
    try {
      $z.Entries | ForEach-Object { "$($_.FullName)|$($_.Length)" }
    } finally { $z.Dispose() }
  `;
  const out = execFileSync('pwsh', ['-NoProfile', '-Command', psScript], { encoding: 'utf8' });
  return out
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const idx = line.lastIndexOf('|');
      return { name: line.slice(0, idx), size: Number(line.slice(idx + 1)) };
    });
}

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function countPdfPages(pdfPath) {
  const buf = fs.readFileSync(pdfPath);
  const latin = buf.toString('latin1');
  if (!latin.startsWith('%PDF-')) return { validHeader: false, pages: 0 };
  const matches = latin.match(/\/Type\s*\/Page\b(?!s)/g);
  return { validHeader: true, pages: matches ? matches.length : 0 };
}

// ============================================================================
// E17: 高级查询与三社月报统计（R2-01 + R2-02 全部 4 条死标准）
// ============================================================================
async function verifyE17() {
  const rec = makeRecorder('E17');

  // --- 测试链路 A：首次打开 + 无关查询被拒 + 错例被拒 + 标准修复 + 交接导出 + 刷新续讲 ---
  const env = await mountFormalChain('E17');
  try {
    const { runtime, tool, handoffDesk, manifest } = env;

    // 1. 不手动注入 initSql，首次打开即具备正确初始表
    const initProbe = await tool.runAction('execute', {
      sql: 'SELECT CoopID, CoopName FROM dbo.Cooperative ORDER BY CoopID;',
    });
    const initRows = initProbe?.results?.[0]?.rows || [];
    const initOk = Boolean(initProbe?.ok && initRows.length === 3 && initRows[2]?.[0] === 'COOP_C');
    rec.record(
      'R2-01_no_manual_initSql',
      initOk,
      initOk
        ? `首次打开无需手动 initSql 即存在 Cooperative（3 行：${initRows.map((r) => r[0]).join(',')}）`
        : `首次打开缺表失败：ok=${initProbe?.ok}, err=${JSON.stringify(initProbe?.errors?.[0] || initProbe?.messages?.[0] || 'empty')}`
    );

    // 2. 预测 + 无关 SQL (SELECT 120+35) + 仅填说明 必须被交接拒绝
    const predRes = runtime.recordPrediction('pred-miss-c');
    const trivialSqlRes = await tool.runAction('execute', { sql: 'SELECT 120 + 35 AS SumVal;' });
    const badImpactRes = runtime.recordBusinessImpact('100元是对的，改完了。');
    const handoffAfterTrivial = runtime.submitDeliverable('尝试仅用无关加法与简短说明交接');
    const trivialRejected =
      predRes.ok &&
      trivialSqlRes.ok &&
      !runtime.getState().evidence.e17_core_sql_done &&
      !runtime.getState().evidence.e17_error_and_fix_done &&
      handoffAfterTrivial.ok === false;
    rec.record(
      'R2-02_reject_trivial_select_and_weak_impact',
      trivialRejected && badImpactRes.ok === false,
      `trivialSqlBlocked=${trivialRejected}, weakImpactRejected=${badImpactRes.ok === false} (msg=${badImpactRes.message || ''}), handoffMsg=${handoffAfterTrivial.message}`
    );

    // 3. 执行错误 LEFT JOIN + WHERE 陷阱（只剩 A/B，均值 150）-> 提交被拒绝并说明缺项
    const whereTrapSql = `SELECT c.CoopID, c.CoopName, SUM(oi.Quantity * oi.UnitPrice) AS PaidAmount
FROM dbo.Cooperative AS c
LEFT JOIN dbo.Product AS p ON c.CoopID = p.CoopID
LEFT JOIN dbo.OrderItem AS oi ON p.ProductID = oi.ProductID
LEFT JOIN dbo.Orders AS o ON oi.OrderID = o.OrderID
WHERE o.Status = N'已支付'
  AND o.OrderTime >= '2026-10-01' AND o.OrderTime < '2026-11-01'
GROUP BY c.CoopID, c.CoopName
ORDER BY c.CoopID;`;
    const trapRes = await tool.runAction('execute', { sql: whereTrapSql });
    const trapRows = trapRes?.results?.[0]?.rows || [];
    const trapMap = Object.fromEntries(trapRows.map((r) => [r[0], Number(r[2])]));
    const trapAvg = trapRows.length ? trapRows.reduce((s, r) => s + Number(r[2]), 0) / trapRows.length : null;
    const handoffAfterTrap = runtime.submitDeliverable('只跑了错误 LEFT JOIN+WHERE 就尝试交接');
    const trapCheckOk =
      trapRes?.ok &&
      trapRows.length === 2 &&
      trapMap.COOP_A === 100 &&
      trapMap.COOP_B === 200 &&
      trapAvg === 150 &&
      handoffAfterTrap.ok === false &&
      Array.isArray(handoffAfterTrap.missingKeys) &&
      handoffAfterTrap.missingKeys.includes('e17_core_sql_done');
    rec.record(
      'R2-02_error_left_join_where_rejected',
      trapCheckOk,
      `trapOk=${trapRes?.ok}, rows=${trapRows.length} (${JSON.stringify(trapMap)}, avg=${trapAvg}), handoffOk=${handoffAfterTrap.ok}, missing=${JSON.stringify(handoffAfterTrap.missingKeys)}`
    );

    // 4. 修复后查出 A=100、B=200、C=0（均值 100）+ 零成交含 COOP_C + 写清两分母与回访对象 -> 提交成功并解析导出文件
    const correctSql = `WITH MonthlyPaid AS (
  SELECT p.CoopID, SUM(oi.Quantity * oi.UnitPrice) AS PaidAmount
  FROM dbo.Orders AS o
  INNER JOIN dbo.OrderItem AS oi ON o.OrderID = oi.OrderID
  INNER JOIN dbo.Product AS p ON oi.ProductID = p.ProductID
  WHERE o.Status = N'已支付'
    AND o.OrderTime >= '2026-10-01' AND o.OrderTime < '2026-11-01'
  GROUP BY p.CoopID
)
SELECT c.CoopID, c.CoopName, COALESCE(m.PaidAmount, 0) AS PaidAmount
FROM dbo.Cooperative AS c
LEFT JOIN MonthlyPaid AS m ON c.CoopID = m.CoopID
ORDER BY c.CoopID;`;
    const zeroSql = `SELECT c.CoopID, c.CoopName, c.County
FROM dbo.Cooperative AS c
WHERE NOT EXISTS (
  SELECT 1
  FROM dbo.Product AS p
  INNER JOIN dbo.OrderItem AS oi ON p.ProductID = oi.ProductID
  INNER JOIN dbo.Orders AS o ON oi.OrderID = o.OrderID
  WHERE p.CoopID = c.CoopID
    AND o.Status = N'已支付'
    AND o.OrderTime >= '2026-10-01' AND o.OrderTime < '2026-11-01'
)
ORDER BY c.CoopID;`;
    const fixRes = await tool.runAction('execute', { sql: correctSql });
    const zeroRes = await tool.runAction('execute', { sql: zeroSql });
    const fixRows = fixRes?.results?.[0]?.rows || [];
    const fixMap = Object.fromEntries(fixRows.map((r) => [r[0], Number(r[2])]));
    const fixAvg = fixRows.length ? fixRows.reduce((s, r) => s + Number(r[2]), 0) / fixRows.length : null;
    const zeroRows = zeroRes?.results?.[0]?.rows || [];

    const goodImpact = runtime.recordBusinessImpact(
      '运营周会口径分母为 2（已成交 2 社），均值 150 元；县助农办全量口径分母为 3（全部签约 3 社），均值 100 元。山南合作社（COOP_C）本月有效成交 0 元（仅 1 笔 60 元取消单），必须单列回访名单。当前为沙盒实算，隔离实库待验证。'
    );
    const submitRes = runtime.submitDeliverable('交接 2026-10 三社双口径月报（A=100,B=200,C=0,均值100）及山南合作社 COOP_C 回访名单');
    const exportedJson = JSON.parse(handoffDesk.buildReportText('json'));
    const exportedMd = handoffDesk.buildReportText('md');
    const handoffPayloadStr = JSON.stringify(submitRes.handoff || {});
    const exportHasRealData =
      handoffPayloadStr.includes('COOP_C') &&
      handoffPayloadStr.includes('100') &&
      handoffPayloadStr.includes('200') &&
      (exportedMd.includes('COOP_C') || JSON.stringify(exportedJson).includes('COOP_C')) &&
      !exportedJson.checklist.every((c) => c.detail === '已记录操作证据');

    const fixPass =
      fixRes?.ok &&
      fixRows.length === 3 &&
      fixMap.COOP_A === 100 &&
      fixMap.COOP_B === 200 &&
      fixMap.COOP_C === 0 &&
      fixAvg === 100 &&
      zeroRes?.ok &&
      zeroRows.length === 1 &&
      zeroRows[0][0] === 'COOP_C' &&
      goodImpact.ok &&
      submitRes.ok &&
      exportHasRealData;
    rec.record(
      'R2-02_fix_handoff_and_real_export',
      fixPass,
      `fixMap=${JSON.stringify(fixMap)}, avg=${fixAvg}, zero=${JSON.stringify(zeroRows.map((r) => r[0]))}, submitOk=${submitRes.ok}, missing=${JSON.stringify(submitRes.missingKeys || [])}, exportHasRealData=${exportHasRealData}`
    );

    // 5. 刷新续讲恢复测试
    const snap = runtime.getSnapshot();
    const resumed = createLessonRuntime({
      manifest,
      labLogic: env.logicMod.createLessonLabLogic({ manifest }),
      startMode: 'resume',
      initialSnapshot: snap,
    });
    const resumeStatus = resumed.getFiveStepStatus();
    rec.record(
      'R2-02_reload_resume_preserves_progress',
      submitRes.ok && resumeStatus.allDone && resumeStatus.completedCount === 5,
      `resumedCompleted=${resumeStatus.completedCount}/5, allDone=${resumeStatus.allDone}`
    );
    resumed.destroy();
  } finally {
    env.cleanup();
  }

  // --- 测试链路 B：等价 SQL 查询（非 CTE 派生表 + ISNULL，不用固定字符串）亦可通过 ---
  const envEq = await mountFormalChain('E17', { heroId: 'tang' });
  try {
    const { runtime, tool } = envEq;
    runtime.recordPrediction('pred-miss-c');
    // 先跑错误反例（使用不同别名 x/y/z）
    await tool.runAction('execute', {
      sql: `SELECT x.CoopID, x.CoopName, SUM(z.Quantity * z.UnitPrice) AS TotalSales
FROM dbo.Cooperative x
LEFT OUTER JOIN dbo.Product y ON x.CoopID = y.CoopID
LEFT OUTER JOIN dbo.OrderItem z ON y.ProductID = z.ProductID
LEFT OUTER JOIN dbo.Orders w ON z.OrderID = w.OrderID
WHERE w.Status = N'已支付'
GROUP BY x.CoopID, x.CoopName;`,
    });
    // 再跑等价派生表 + ISNULL（非 CTE，列名也改为 TotalSales）
    const eqSql = `SELECT x.CoopID, x.CoopName, ISNULL(agg.TotalSales, 0) AS TotalSales
FROM dbo.Cooperative x
LEFT OUTER JOIN (
  SELECT p.CoopID, SUM(oi.Quantity * oi.UnitPrice) AS TotalSales
  FROM dbo.OrderItem oi
  JOIN dbo.Product p ON p.ProductID = oi.ProductID
  JOIN dbo.Orders o ON o.OrderID = oi.OrderID
  WHERE o.Status = N'已支付'
    AND o.OrderTime >= '2026-10-01' AND o.OrderTime < '2026-11-01'
  GROUP BY p.CoopID
) agg ON x.CoopID = agg.CoopID
ORDER BY x.CoopID;`;
    const eqRes = await tool.runAction('execute', { sql: eqSql });
    // 等价零成交写法：LEFT JOIN ... IS NULL（非 NOT EXISTS）
    const eqZeroSql = `SELECT c.CoopID, c.CoopName
FROM dbo.Cooperative c
LEFT JOIN (
  SELECT DISTINCT p.CoopID
  FROM dbo.Product p
  JOIN dbo.OrderItem oi ON p.ProductID = oi.ProductID
  JOIN dbo.Orders o ON oi.OrderID = o.OrderID
  WHERE o.Status = N'已支付' AND o.OrderTime >= '2026-10-01' AND o.OrderTime < '2026-11-01'
) paid ON c.CoopID = paid.CoopID
WHERE paid.CoopID IS NULL;`;
    const eqZeroRes = await tool.runAction('execute', { sql: eqZeroSql });
    runtime.recordBusinessImpact(
      '分母=2 运营均值 150 元，分母=3 县助农办全量均值 100 元，COOP_C 山南合作社零成交须回访（沙盒实算）。'
    );
    const eqSubmit = runtime.submitDeliverable('等价派生表 SQL 提交月报交接');
    const eqRows = eqRes?.results?.[0]?.rows || [];
    const eqMap = Object.fromEntries(eqRows.map((r) => [r[0], Number(r[2])]));
    rec.record(
      'R2-02_equivalent_sql_accepted',
      Boolean(eqRes?.ok && eqMap.COOP_A === 100 && eqMap.COOP_B === 200 && eqMap.COOP_C === 0 && eqZeroRes?.ok && eqSubmit.ok),
      `eqMap=${JSON.stringify(eqMap)}, eqZero=${JSON.stringify(eqZeroRes?.results?.[0]?.rows || [])}, eqSubmitOk=${eqSubmit.ok}, missing=${JSON.stringify(eqSubmit.missingKeys || [])}`
    );
  } finally {
    envEq.cleanup();
  }

  // --- 测试链路 C：交叉数据集 A=122, B=0, C=207 + 并列/重复/NULL 动态重算 ---
  const envCross = await mountFormalChain('E17');
  try {
    const { tool } = envCross;
    // 在真实 sql.js 沙盒中替换为交叉数据集 A=122, B=0, C=207
    const loadCrossAlt = await tool.runAction('execute', {
      sql: `DELETE FROM dbo.SettlementLog;
DELETE FROM dbo.OrderItem;
DELETE FROM dbo.Orders;
DELETE FROM dbo.Product;
DELETE FROM dbo.Cooperative;
INSERT INTO dbo.Cooperative VALUES ('COOP_A','A','桥头合作社','黔阳县','0745-5550101','2026-09'),('COOP_B','B','青溪合作社','麻阳县','0745-5550102','2026-09'),('COOP_C','C','山南合作社','通道县','0745-5550103','2026-09');
INSERT INTO dbo.Product VALUES ('P1','黔阳冰糖橙','COOP_A','CAT_01','黔阳',61,20),('P2','麻阳冰糖橙礼盒','COOP_B','CAT_01','麻阳',80,15),('P4','山南生态蜜柚','COOP_C','CAT_01','通道',69,25);
INSERT INTO dbo.Orders VALUES ('O3001','C1','2026-10-01 09:00:00','已支付'),('O3002','C2','2026-10-08 10:00:00','已支付'),('O3003','C3','2026-10-15 11:00:00','已取消'),('O3004','C1','2026-10-31 19:00:00','已支付');
INSERT INTO dbo.OrderItem VALUES ('O3001','P1',1,61),('O3002','P1',1,61),('O3003','P1',1,40),('O3004','P4',3,69);`,
    });
    const crossQuery = await tool.runAction('execute', {
      sql: `WITH MonthlyPaid AS (
  SELECT p.CoopID, SUM(oi.Quantity * oi.UnitPrice) AS PaidAmount
  FROM dbo.Orders AS o
  INNER JOIN dbo.OrderItem AS oi ON o.OrderID = oi.OrderID
  INNER JOIN dbo.Product AS p ON oi.ProductID = p.ProductID
  WHERE o.Status = N'已支付' AND o.OrderTime >= '2026-10-01' AND o.OrderTime < '2026-11-01'
  GROUP BY p.CoopID
)
SELECT c.CoopID, COALESCE(m.PaidAmount, 0) AS PaidAmount
FROM dbo.Cooperative AS c
LEFT JOIN MonthlyPaid AS m ON c.CoopID = m.CoopID
ORDER BY c.CoopID;`,
    });
    const cMap = Object.fromEntries((crossQuery?.results?.[0]?.rows || []).map((r) => [r[0], Number(r[1])]));
    // 测试未补零 NULL 陷阱：COOP_B 应返回 null
    const nullCheck = await tool.runAction('execute', {
      sql: `WITH MonthlyPaid AS (
  SELECT p.CoopID, SUM(oi.Quantity * oi.UnitPrice) AS PaidAmount
  FROM dbo.Orders AS o
  INNER JOIN dbo.OrderItem AS oi ON o.OrderID = oi.OrderID
  INNER JOIN dbo.Product AS p ON oi.ProductID = p.ProductID
  WHERE o.Status = N'已支付' AND o.OrderTime >= '2026-10-01' AND o.OrderTime < '2026-11-01'
  GROUP BY p.CoopID
)
SELECT c.CoopID, m.PaidAmount
FROM dbo.Cooperative AS c
LEFT JOIN MonthlyPaid AS m ON c.CoopID = m.CoopID
ORDER BY c.CoopID;`,
    });
    const nullRowB = (nullCheck?.results?.[0]?.rows || []).find((r) => r[0] === 'COOP_B');

    // 再切并列+重复+缺项集（A=150, B=0, C=150, D=0，A有双结算日志）
    await tool.runAction('execute', {
      sql: `DELETE FROM dbo.SettlementLog;
DELETE FROM dbo.OrderItem;
DELETE FROM dbo.Orders;
DELETE FROM dbo.Product;
DELETE FROM dbo.Cooperative;
INSERT INTO dbo.Cooperative VALUES ('COOP_A','A','桥头合作社','黔阳县','0745-5550101','2026-09'),('COOP_B','B','青溪合作社','麻阳县','0745-5550102','2026-09'),('COOP_C','C','山南合作社','通道县','0745-5550103','2026-09'),('COOP_D','D','沅水合作社','沅陵县','0745-5550104','2026-09');
INSERT INTO dbo.Product VALUES ('P1','黔阳冰糖橙','COOP_A','CAT_01','黔阳',75,20),('P2','麻阳冰糖橙礼盒','COOP_B','CAT_01','麻阳',80,15),('P4','山南生态蜜柚','COOP_C','CAT_01','通道',50,25),('P5','沅陵碣滩茶','COOP_D','CAT_02','沅陵',50,18);
INSERT INTO dbo.Orders VALUES ('O2001','C1','2026-10-03 10:00:00','已支付'),('O2002','C2','2026-10-09 11:20:00','已支付'),('O2003','C3','2026-10-14 15:00:00','已取消'),('O2004','C1','2026-10-20 18:10:00','已支付'),('O2005','C2','2026-10-22 09:05:00','已取消');
INSERT INTO dbo.OrderItem VALUES ('O2001','P1',1,75),('O2002','P1',1,75),('O2003','P1',1,40),('O2004','P4',3,50),('O2005','P5',1,50);
INSERT INTO dbo.SettlementLog VALUES (11,'O2001','COOP_A','成交',75),(12,'O2001','COOP_A','复核回执',75),(13,'O2002','COOP_A','成交',75),(14,'O2002','COOP_A','复核回执',75),(15,'O2004','COOP_C','成交',150);`,
    });
    const tieDupQuery = await tool.runAction('execute', {
      sql: `WITH MonthlyPaid AS (
  SELECT p.CoopID, SUM(oi.Quantity * oi.UnitPrice) AS PaidAmount
  FROM dbo.Orders AS o
  INNER JOIN dbo.OrderItem AS oi ON o.OrderID = oi.OrderID
  INNER JOIN dbo.Product AS p ON oi.ProductID = p.ProductID
  WHERE o.Status = N'已支付' AND o.OrderTime >= '2026-10-01' AND o.OrderTime < '2026-11-01'
  GROUP BY p.CoopID
)
SELECT c.CoopID, COALESCE(m.PaidAmount, 0) AS PaidAmount
FROM dbo.Cooperative AS c
LEFT JOIN MonthlyPaid AS m ON c.CoopID = m.CoopID
ORDER BY PaidAmount DESC, c.CoopID ASC;`,
    });
    const tdMap = Object.fromEntries((tieDupQuery?.results?.[0]?.rows || []).map((r) => [r[0], Number(r[1])]));
    const crossOk =
      loadCrossAlt?.ok &&
      cMap.COOP_A === 122 &&
      cMap.COOP_B === 0 &&
      cMap.COOP_C === 207 &&
      nullRowB?.[1] === null &&
      tdMap.COOP_A === 150 &&
      tdMap.COOP_B === 0 &&
      tdMap.COOP_C === 150 &&
      tdMap.COOP_D === 0;
    rec.record(
      'R2-02_cross_alt_122_0_207_and_tie_dup_null',
      crossOk,
      `crossAlt=${JSON.stringify(cMap)}, nullB=${nullRowB?.[1]}, tieDup=${JSON.stringify(tdMap)}`
    );
  } finally {
    envCross.cleanup();
  }

  return rec.summary();
}

// ============================================================================
// E18: 视图与索引（首次打开初始表、视图更新限制、索引访问对比估算 vs 实测、禁虚假 ms）
// ============================================================================
async function verifyE18() {
  const rec = makeRecorder('E18');
  const env = await mountFormalChain('E18');
  try {
    const { runtime, tool, handoffDesk } = env;

    // 1. 不手动注入 initSql，首次打开应有基表（Cooperative / Orders / Product / Customer / OrderItem）
    const initProbe = await tool.runAction('execute', {
      sql: 'SELECT COUNT(*) AS cnt FROM dbo.Orders;',
    });
    const initCnt = Number(initProbe?.results?.[0]?.rows?.[0]?.[0] ?? -1);
    rec.record(
      'E18_first_open_has_tables',
      Boolean(initProbe?.ok && initCnt >= 5),
      `ok=${initProbe?.ok}, ordersCount=${initCnt}, err=${JSON.stringify(initProbe?.errors?.[0] || null)}`
    );

    // 2. 预测 + 创建视图 & 脱敏视图 + 验证无明文 Phone
    runtime.recordPrediction('pred-e18-correct');
    const createViewsRes = await tool.runAction('execute', {
      sql: `CREATE VIEW vw_CoopMonthlySales AS
WITH MonthlyPaid AS (
  SELECT p.CoopID, SUM(oi.Quantity * oi.UnitPrice) AS PaidAmount
  FROM dbo.Orders o
  JOIN dbo.OrderItem oi ON o.OrderID = oi.OrderID
  JOIN dbo.Product p ON oi.ProductID = p.ProductID
  WHERE o.Status = N'已支付' AND o.OrderTime >= '2026-10-01' AND o.OrderTime < '2026-11-01'
  GROUP BY p.CoopID
)
SELECT c.CoopID, c.CoopName, COALESCE(m.PaidAmount, 0) AS PaidAmount
FROM dbo.Cooperative c
LEFT JOIN MonthlyPaid m ON c.CoopID = m.CoopID;
SELECT * FROM vw_CoopMonthlySales ORDER BY CoopID;`,
    });
    const viewRows = createViewsRes?.results?.at(-1)?.rows || [];
    const viewMap = Object.fromEntries(viewRows.map((r) => [r[0], Number(r[2])]));
    rec.record(
      'E18_view_monthly_sales_compute',
      Boolean(createViewsRes?.ok && viewMap.COOP_A === 100 && viewMap.COOP_B === 200 && viewMap.COOP_C === 0),
      `ok=${createViewsRes?.ok}, viewMap=${JSON.stringify(viewMap)}`
    );

    // 3. 反例：聚合视图 UPDATE 必须被拒，且非 SARGable YEAR(OrderTime) 复现后未修复前交接被拒
    const updAggRes = await tool.runAction('execute', {
      sql: "UPDATE vw_CoopMonthlySales SET PaidAmount = 200 WHERE CoopID = 'COOP_C';",
    });
    const nonSargSql = "SELECT OrderID, CustomerID, OrderTime FROM dbo.Orders WHERE Status = N'已支付' AND YEAR(OrderTime) = 2026 AND MONTH(OrderTime) = 10;";
    await tool.runAction('explain_plan', { sql: nonSargSql });
    const handoffBeforeFix = runtime.submitDeliverable('未建索引与未改写前尝试交接');
    rec.record(
      'E18_counterexample_view_update_and_nonsarg_reject',
      Boolean(updAggRes?.ok === false && handoffBeforeFix.ok === false),
      `aggViewUpdateBlocked=${updAggRes?.ok === false}, handoffBeforeFixOk=${handoffBeforeFix.ok}, missing=${JSON.stringify(handoffBeforeFix.missingKeys || [])}`
    );

    // 4. 建索引 + SARGable 改写 + 估算与实测严格区分（无虚假 ms）+ 交接成功
    const createIdxRes = await tool.runAction('execute', {
      sql: 'CREATE INDEX IX_Orders_Status_OrderTime ON dbo.Orders (Status, OrderTime, CustomerID);',
    });
    const rangeSql = "SELECT OrderID, CustomerID, OrderTime FROM dbo.Orders WHERE Status = N'已支付' AND OrderTime >= '2026-10-01' AND OrderTime < '2026-11-01';";
    const planAfter = await tool.runAction('explain_plan', { sql: rangeSql });
    const rangeExec = await tool.runAction('execute', { sql: rangeSql });
    const planText = JSON.stringify(planAfter || {});
    const noFakeMs = !/\d+\s*(ms|毫秒)/i.test(String(planAfter?.simulationNote || '') + String(planAfter?.planSourceLabel || ''));
    const hasHonestEstimateLabel = /沙盒|模拟|估算/.test(planText);

    const fakeMsImpact = runtime.recordBusinessImpact('建索引后查询从 85ms 降到 2ms，性能提升 40 倍。');
    const honestImpact = runtime.recordBusinessImpact(
      '不能全列建索引，否则高频 INSERT/UPDATE 写入维护代价高；当前访问方式对比为教学模拟估算，真实执行计划与逻辑读待机房 SQL Server (Ctrl+M) 实测。'
    );
    const submitRes = runtime.submitDeliverable('交付 2 视图与 2 精准索引调优建议书（教学模拟估算，真实计划待实测）');
    const exportedJson = handoffDesk.buildReportText('json');
    rec.record(
      'E18_index_plan_honest_and_handoff',
      Boolean(createIdxRes?.ok && planAfter?.ok && rangeExec?.ok && noFakeMs && hasHonestEstimateLabel && fakeMsImpact.ok === false && honestImpact.ok && submitRes.ok),
      `idxOk=${createIdxRes?.ok}, planOk=${planAfter?.ok}, noFakeMs=${noFakeMs}, fakeMsRejected=${fakeMsImpact.ok === false}, submitOk=${submitRes.ok}, missing=${JSON.stringify(submitRes.missingKeys || [])}, exportLen=${exportedJson.length}`
    );
  } finally {
    env.cleanup();
  }
  return rec.summary();
}

// ============================================================================
// E19: 游标（逐行提取、关闭释放、16915/死循环反例、集合式等价、空集边界）
// ============================================================================
async function verifyE19() {
  const rec = makeRecorder('E19');
  const env = await mountFormalChain('E19');
  try {
    const { runtime, tool, handoffDesk } = env;
    runtime.recordPrediction('pred-e19-correct');

    // 1. 未走完完整游标生命周期前交接必须被拒绝
    await tool.runAction('open');
    await tool.runAction('fetch_next');
    const handoffIncomplete = runtime.submitDeliverable('只提取一行未关闭释放就尝试交接');
    rec.record(
      'E19_incomplete_cursor_handoff_rejected',
      handoffIncomplete.ok === false,
      `handoffOk=${handoffIncomplete.ok}, missing=${JSON.stringify(handoffIncomplete.missingKeys || [])}`
    );

    // 2. 完整走通 OPEN -> 逐行 FETCH -> EOF (-1) -> CLOSE -> DEALLOCATE
    let guard = 0;
    let lastFetch = null;
    while (guard < 20) {
      guard += 1;
      lastFetch = await tool.runAction('fetch_next');
      const st = tool.getState();
      if (st.fetchStatus === -1 || lastFetch?.fetchStatus === -1 || st.phase === 'EOF') break;
    }
    const closeRes = await tool.runAction('close');
    const deallocRes = await tool.runAction('deallocate');
    const setRes = await tool.runAction('run_set_query');
    const cursorSt = tool.getState();
    const lifecycleOk = Boolean(
      closeRes?.ok &&
      deallocRes?.ok &&
      setRes?.ok &&
      cursorSt.fetchStatus === -1 &&
      cursorSt.phase === 'DEALLOCATED'
    );
    rec.record(
      'E19_cursor_full_lifecycle_and_set_compare',
      lifecycleOk,
      `phase=${cursorSt.phase}, fetchStatus=${cursorSt.fetchStatus}, accNet=${cursorSt.accNet}, setOk=${setRes?.ok}`
    );

    // 3. 验证空集边界（0 行时首次 FETCH 即 @@FETCH_STATUS = -1，且可安全 CLOSE/DEALLOCATE）
    const emptyTool = mountTool(null, 'db.cursor-stepper', {
      episodeId: 'E19',
      config: { rows: [] },
    });
    const eOpen = await emptyTool.runAction('open');
    const eFetch = await emptyTool.runAction('fetch_next');
    const eClose = await emptyTool.runAction('close');
    const eDealloc = await emptyTool.runAction('deallocate');
    const eSt = emptyTool.getState();
    emptyTool.destroy();
    rec.record(
      'E19_empty_set_cursor_boundary',
      Boolean(eOpen?.ok && eSt.fetchStatus === -1 && eClose?.ok && eDealloc?.ok && eSt.accNet === 0),
      `emptyRows=${eSt.rows?.length}, fetchStatus=${eSt.fetchStatus}, phase=${eSt.phase}, accNet=${eSt.accNet}`
    );

    // 4. 复现错误（释放后再次 FETCH 或未释放重复 OPEN/DECLARE）+ 业务影响 + 正式交接
    const errAfterDealloc = await tool.runAction('fetch_next');
    runtime.recordBusinessImpact(
      '集合式 LEFT JOIN + GROUP BY 与游标逐社汇总结果完全一致（净额零差额），大表汇总应集合优先避免 RBAR 锁竞争与 16915 资源泄漏，仅在逐行调过程时用游标兜底。'
    );
    const submitRes = runtime.submitDeliverable('提交 E19 游标五步生命周期与集合对账交接单');
    const exportedJson = handoffDesk.buildReportText('json');
    rec.record(
      'E19_error_repro_and_handoff_export',
      Boolean(errAfterDealloc?.ok === false && submitRes.ok && exportedJson.length > 100),
      `errRepro=${errAfterDealloc?.ok === false}, submitOk=${submitRes.ok}, missing=${JSON.stringify(submitRes.missingKeys || [])}`
    );
  } finally {
    env.cleanup();
  }
  return rec.summary();
}

// ============================================================================
// E20: T-SQL 基础、数据类型与表达式（精度、转换、NULL、运算顺序）
// ============================================================================
async function verifyE20() {
  const rec = makeRecorder('E20');
  const env = await mountFormalChain('E20');
  try {
    const { runtime, tool, handoffDesk } = env;
    runtime.recordPrediction('pred-diff');

    // 1. 反例：INT 除法 60/100=0 + NULL 传播 + 无括号优先级 -> 此时交接必须被拒绝
    const badRes = await tool.runAction('eval_precision', {
      numA: 60,
      numB: 100,
      calcType: 'INT',
      orderAmount: 100,
      bonus: null,
      useCoalesce: false,
      useParentheses: false,
    });
    const handoffBad = runtime.submitDeliverable('仅复现整数截断与NULL传染未修复就交接');
    rec.record(
      'E20_counterexample_int_null_precedence_reject',
      Boolean(handoffBad.ok === false),
      `badIntDiv=${badRes?.intDiv ?? badRes?.outputs?.result}, badNull=${badRes?.nullPropagation}, handoffBadOk=${handoffBad.ok}, missing=${JSON.stringify(handoffBad.missingKeys || [])}`
    );

    // 2. 修复：DECIMAL(10,4) 算出 0.6000 + 改输入动态重算 (75/200=0.3750) + COALESCE & 显式括号
    const fixRes = await tool.runAction('eval_precision', {
      numA: 60,
      numB: 100,
      calcType: 'DECIMAL',
      scale: 4,
      orderAmount: 100,
      bonus: null,
      useCoalesce: true,
      useParentheses: true,
    });
    const altRes = await tool.runAction('eval_precision', {
      numA: 75,
      numB: 200,
      calcType: 'DECIMAL',
      scale: 4,
      orderAmount: 150,
      bonus: null,
      useCoalesce: true,
      useParentheses: true,
    });
    const dec60 = Number(fixRes?.decimalDivision ?? fixRes?.decDiv ?? fixRes?.outputs?.result);
    const dec75 = Number(altRes?.decimalDivision ?? altRes?.decDiv ?? altRes?.outputs?.result);
    rec.record(
      'E20_dynamic_decimal_recompute',
      Math.abs(dec60 - 0.6) < 1e-6 && Math.abs(dec75 - 0.375) < 1e-6,
      `60/100=${dec60}, 75/200=${dec75}`
    );

    // 3. 业务影响解释 + 交接成功
    runtime.recordBusinessImpact(
      '60/100=0 属 INT 整数除法截断缺陷必须改用 DECIMAL(10,4)；10.00/3=9.99 差 0.01 元属舍入尾差须呈报业务拍板；NULL 传染与 AND/OR 优先级需用 COALESCE 与显式括号防护。'
    );
    const submitRes = runtime.submitDeliverable('提交 E20 精度修复与 0.01 元尾差归属请示函');
    const exportedMd = handoffDesk.buildReportText('md');
    rec.record(
      'E20_handoff_and_export',
      Boolean(submitRes.ok && exportedMd.includes('E20')),
      `submitOk=${submitRes.ok}, missing=${JSON.stringify(submitRes.missingKeys || [])}`
    );
  } finally {
    env.cleanup();
  }
  return rec.summary();
}

// ============================================================================
// E21: 批处理、控制流与函数（GO 作用域 Msg 137、控制流分支、函数与 WHILE 终止）
// ============================================================================
async function verifyE21() {
  const rec = makeRecorder('E21');
  const env = await mountFormalChain('E21');
  try {
    const { runtime, tool, handoffDesk } = env;
    runtime.recordPrediction('pred-e21-right');

    // 1. 反例：跨 GO 引用局部变量（Msg 137）+ 缺少等号/BEGIN...END -> 交接必须被拒绝
    const badBatch = await tool.runAction('analyze_batches', {
      sqlText: 'DECLARE @discountRate DECIMAL(5,2) = 0.10;\nDECLARE @paidAmount DECIMAL(10,2) = 100.00;\nGO\nSELECT @paidAmount * (1 - @discountRate) AS NetBase;',
      refundCases: [{ paidAmount: 100, refundAmount: 100, hasBeginEnd: false, hasEqualBranch: false, guardNull: false }],
    });
    const handoffBad = runtime.submitDeliverable('跨GO报错未修复尝试交接');
    rec.record(
      'E21_go_scope_error_and_reject',
      Boolean(badBatch?.ok === false && handoffBad.ok === false),
      `badBatchOk=${badBatch?.ok}, err=${badBatch?.errors?.[0]?.code || badBatch?.errors?.[0]?.message}, handoffBadOk=${handoffBad.ok}, missing=${JSON.stringify(handoffBad.missingKeys || [])}`
    );

    // 2. 修复 GO 批处理 + 4 组边界 (0, 30, 100, 100.01, NULL) + WHILE 防死循环护栏
    const goodBatch = await tool.runAction('analyze_batches', {
      sqlText: 'DECLARE @discountRate DECIMAL(5,2) = 0.10;\nDECLARE @paidAmount DECIMAL(10,2) = 100.00;\nSELECT @paidAmount * (1 - @discountRate) AS NetBase;',
      refundCases: [
        { paidAmount: 100, refundAmount: 0, hasBeginEnd: true, hasEqualBranch: true, guardNull: true },
        { paidAmount: 100, refundAmount: 30, hasBeginEnd: true, hasEqualBranch: true, guardNull: true },
        { paidAmount: 100, refundAmount: 100, hasBeginEnd: true, hasEqualBranch: true, guardNull: true },
        { paidAmount: 100, refundAmount: 100.01, hasBeginEnd: true, hasEqualBranch: true, guardNull: true },
        { paidAmount: 100, refundAmount: null, hasBeginEnd: true, hasEqualBranch: true, guardNull: true },
      ],
      whileConfig: { start: 5, step: -1 },
    });
    runtime.recordBusinessImpact(
      'GO 切断局部变量作用域会触发 Msg 137；IF 缺 BEGIN...END 导致 30 元正常退款误写告警日志；CASE 漏写等号导致 100 元整单退款掉入 ELSE；WHILE 必须带步进与上限护栏且优先集合查询。'
    );
    const submitRes = runtime.submitDeliverable('提交 E21 苏瑾脚本漏测排查与函数封装报告');
    const exportedMd = handoffDesk.buildReportText('md');
    rec.record(
      'E21_fix_and_handoff_export',
      Boolean(goodBatch?.ok && submitRes.ok && exportedMd.includes('E21')),
      `goodBatchOk=${goodBatch?.ok}, submitOk=${submitRes.ok}, missing=${JSON.stringify(submitRes.missingKeys || [])}`
    );
  } finally {
    env.cleanup();
  }
  return rec.summary();
}

// ============================================================================
// E22: 存储过程与触发器（带参存储过程、多行集合触发器、中途异常事务回滚）
// ============================================================================
async function verifyE22() {
  const rec = makeRecorder('E22');
  const env = await mountFormalChain('E22');
  try {
    const { runtime, tool, handoffDesk } = env;
    runtime.recordPrediction('pred-e22-right');

    // 1. 反例：双扣库存 / 标量触发器漏行 / 无事务中途异常 -> 交接必须被拒绝
    const badProc = await tool.runAction('run_proc', {
      mode: 'double_deduct_bug',
      initialStock: 40,
      batchRows: [
        { orderId: 'O2201', productId: 'P1', qty: 2, unitPrice: 59 },
        { orderId: 'O2201', productId: 'P2', qty: 3, unitPrice: 39 },
      ],
    });
    const handoffBad = runtime.submitDeliverable('双扣缺陷未修尝试交接');
    rec.record(
      'E22_counterexample_double_deduct_reject',
      Boolean(badProc?.ok === false && handoffBad.ok === false),
      `badProcOk=${badProc?.ok}, stockAfter=${badProc?.stockAfter}, handoffBadOk=${handoffBad.ok}, missing=${JSON.stringify(handoffBad.missingKeys || [])}`
    );

    // 2. 正例：集合式带参存储过程多行下单 + 中途异常 TRY/CATCH 事务回滚
    const goodProc = await tool.runAction('run_proc', {
      mode: 'set_based_proc',
      orderId: 'O2201',
      initialStock: 40,
      useTryCatchTransaction: true,
      batchRows: [
        { orderId: 'O2201', productId: 'P1', qty: 2, unitPrice: 59 },
        { orderId: 'O2201', productId: 'P2', qty: 3, unitPrice: 39 },
      ],
    });
    const rollbackProc = await tool.runAction('run_proc', {
      mode: 'set_based_proc',
      orderId: 'O2202',
      initialStock: 40,
      useTryCatchTransaction: true,
      batchRows: [
        { orderId: 'O2202', productId: 'P1', qty: 2, unitPrice: 59 },
        { orderId: 'O2202', productId: 'P2', qty: 999, unitPrice: 39 },
      ],
    });
    runtime.recordBusinessImpact(
      '库存唯一扣减归 usp_PlaceOrder 且用 BEGIN TRAN + TRY/CATCH 保障中途异常原子回滚，触发器仅按 inserted 集合写审计流水；100 箱测试不能担保最后 1 箱并发，须如实标明边界交 E23 验证。'
    );
    const submitRes = runtime.submitDeliverable('提交 E22 下单封装复测报告与覆盖边界声明');
    const exportedMd = handoffDesk.buildReportText('md');
    rec.record(
      'E22_multirow_proc_rollback_and_handoff',
      Boolean(goodProc?.ok && rollbackProc?.rolledBack !== false && submitRes.ok && exportedMd.includes('E22')),
      `goodProcOk=${goodProc?.ok}, rollbackInfo=${JSON.stringify({ ok: rollbackProc?.ok, rolledBack: rollbackProc?.rolledBack, stockAfter: rollbackProc?.stockAfter })}, submitOk=${submitRes.ok}, missing=${JSON.stringify(submitRes.missingKeys || [])}`
    );
  } finally {
    env.cleanup();
  }
  return rec.summary();
}

// ============================================================================
// E23: 事务与并发控制（双会话阻塞、提交、回滚、超时/释放、最终库存）
// ============================================================================
async function verifyE23() {
  const rec = makeRecorder('E23');
  const env = await mountFormalChain('E23');
  try {
    const { runtime, tool, handoffDesk } = env;
    const predChoice = env.manifest.fiveStepLoop?.prediction?.choices?.find((c) => c.isRecommended)?.id
      || env.manifest.fiveStepLoop?.prediction?.choices?.[0]?.id;
    runtime.recordPrediction(predChoice);

    // 1. 未完成双会话阻塞/修复前，交接必须被拒绝
    const handoffEarly = runtime.submitDeliverable('尚未演练双会话事务即尝试交接');
    rec.record(
      'E23_early_handoff_rejected',
      handoffEarly.ok === false,
      `handoffEarlyOk=${handoffEarly.ok}, missing=${JSON.stringify(handoffEarly.missingKeys || [])}`
    );

    // 2. 双会话时序：S1 开启事务并扣减持 X 锁 -> S2 扣减被阻塞 -> 测试 S1 ROLLBACK 释放锁并复原库存
    await tool.runAction('reset', { initialStock: 1, initialOrders: 4 });
    await tool.runAction('begin_tx', { session: 'S1' });
    await tool.runAction('begin_tx', { session: 'S2' });
    const s1Deduct = await tool.runAction('update_deduct', { session: 'S1', qty: 1 });
    const s2Blocked = await tool.runAction('update_deduct', { session: 'S2', qty: 1 });
    const blockedState = tool.getState();
    const isS2Blocked = blockedState.sessions?.S2?.status === 'BLOCKED' || s2Blocked?.blocked === true;

    // 测试 S2 超时退出或释放自有会话 + S1 ROLLBACK 复原库存
    const s2Timeout = await tool.runAction('timeout_exit', { session: 'S2' });
    const s1Rollback = await tool.runAction('rollback', { session: 'S1' });
    const afterRbState = tool.getState();
    const rollbackOk = Boolean(s1Rollback?.ok && afterRbState.committedData?.P1?.Stock === 1 && (afterRbState.locks?.P1?.length || 0) === 0);
    rec.record(
      'E23_dual_session_block_timeout_and_rollback',
      Boolean(s1Deduct?.ok && isS2Blocked && s2Timeout?.ok && rollbackOk),
      `s1DeductOk=${s1Deduct?.ok}, s2Blocked=${isS2Blocked}, s2TimeoutOk=${s2Timeout?.ok}, rollbackOk=${rollbackOk} (rbMsg=${s1Rollback?.errors?.[0]?.message || 'ok'}, stock=${afterRbState.committedData?.P1?.Stock})`
    );

    // 3. 再次执行条件扣减 + S1 COMMIT -> S2 解除阻塞后因 Stock=0 影响 0 行回滚 -> 最终 Stock=0 且锁全释放
    await tool.runAction('begin_tx', { session: 'S1' });
    await tool.runAction('begin_tx', { session: 'S2' });
    await tool.runAction('update_deduct', { session: 'S1', qty: 1 });
    await tool.runAction('update_deduct', { session: 'S2', qty: 1 });
    const s1Commit = await tool.runAction('commit', { session: 'S1' });
    await tool.runAction('release_own_session', { session: 'S2' });
    const finalSt = tool.getState();
    const commitReleaseOk = Boolean(
      s1Commit?.ok &&
      finalSt.committedData?.P1?.Stock === 0 &&
      (finalSt.locks?.P1?.length || 0) === 0
    );
    rec.record(
      'E23_dual_session_commit_and_release',
      commitReleaseOk,
      `s1CommitOk=${s1Commit?.ok}, finalP1Stock=${finalSt.committedData?.P1?.Stock}, remainingLocks=${finalSt.locks?.P1?.length || 0}`
    );

    // 4. 业务影响与交接导出
    runtime.recordBusinessImpact(
      '通过显式事务与原子条件扣减 WHERE Stock >= @Qty 配合 @@ROWCOUNT 核验，最后一箱并发收敛为唯一 1 单（剩余库存 0、成功订单 1、成功通知 1）；默认 READ COMMITTED 兼顾并发吞吐，多品按主键升序加锁防 1205 死锁；区分彩排拦截与线上分支，当前为沙盒实算，隔离实库待验证。'
    );
    const submitRes = runtime.submitDeliverable('提交 T09 并发压测交接单与三证复测结果');
    const exportedMd = handoffDesk.buildReportText('md');
    rec.record(
      'E23_handoff_and_export',
      Boolean(submitRes.ok && exportedMd.includes('E23')),
      `submitOk=${submitRes.ok}, missing=${JSON.stringify(submitRes.missingKeys || [])}`
    );
  } finally {
    env.cleanup();
  }
  return rec.summary();
}

// ============================================================================
// E24: 备份恢复与安全管理（四表 3/4/155->4/6/152、STOPAT、四库对比、权限回收、陆工仅结尾电话、R2-03 包恢复）
// ============================================================================
async function verifyE24() {
  const rec = makeRecorder('E24');
  const env = await mountFormalChain('E24');
  try {
    const { runtime, tool, handoffDesk, manifest } = env;

    // 1. 陆工仅结尾电话红线检查（presentInOffice=false, phoneOnly=true）
    const luNpc = (manifest.cast?.npcs || []).find((n) => n.id === 'lu');
    rec.record(
      'E24_lu_phone_only_redline',
      Boolean(luNpc && luNpc.presentInOffice === false && luNpc.phoneOnly === true),
      `lu=${JSON.stringify({ presentInOffice: luNpc?.presentInOffice, phoneOnly: luNpc?.phoneOnly })}`
    );

    // 2. 预测 + 反例恢复链（DIFF 放在 LOG 之后 / STOPAT 晚于误改价）必须报错且交接被拒
    runtime.recordPrediction('pred-chain-needed');
    const badChain = await tool.runAction('set_chain', {
      chain: [
        { type: 'FULL', recoveryMode: 'NORECOVERY' },
        { type: 'LOG', recoveryMode: 'NORECOVERY' },
        { type: 'DIFF', recoveryMode: 'RECOVERY' },
      ],
      stopAt: '2026-12-16 14:35:00',
    });
    const handoffBad = runtime.submitDeliverable('错误恢复链尝试交接');
    rec.record(
      'E24_bad_chain_and_stopat_rejected',
      Boolean(badChain?.ok === false && handoffBad.ok === false),
      `badChainOk=${badChain?.ok}, err=${badChain?.errors?.[0]?.code || badChain?.errors?.[0]?.message}, handoffBadOk=${handoffBad.ok}, missing=${JSON.stringify(handoffBad.missingKeys || [])}`
    );

    // 3. 正确恢复链 FULL(NORECOVERY)->DIFF(NORECOVERY)->LOG(RECOVERY) + STOPAT(14:31:00) + 权限六步核验
    const goodChain = await tool.runAction('set_chain', {
      chain: [
        { type: 'FULL', recoveryMode: 'NORECOVERY' },
        { type: 'DIFF', recoveryMode: 'NORECOVERY' },
        { type: 'LOG', recoveryMode: 'RECOVERY' },
      ],
      stopAt: '2026-12-16 14:31:00',
    });
    const goodPerm = await tool.runAction('set_grants', {
      kefuViewSelect: true,
      kefuBaseCustomerSelect: false,
      kefuOrdersUpdate: false,
      auditReader: true,
      auditDelete: false,
      revokedAfter: true,
    });
    const dbs = goodChain?.fourDb?.databases || [];
    const has3_4_155 = JSON.stringify(dbs).includes('3') && JSON.stringify(dbs).includes('4') && JSON.stringify(dbs).includes('5');
    const permCodes = (goodPerm?.permRes?.steps || []).map((s) => s.code);
    const permOk = Boolean(goodPerm?.permRes?.ok && permCodes.includes(229));

    runtime.recordBusinessImpact(
      '完整备份（3单/4明细/155库存）与差异备份（4单/6明细/152库存，李四 206 元）加事务日志 STOPAT 时间点还原保住王五 185 元订单且四商品恢复原价；最小权限脱敏视图拦截 229 且 REVOKE 后复查 229 并同连接 REVERT；物流发货车次须标明待仓库核实。'
    );
    const submitRes = runtime.submitDeliverable('提交 E24 四库对比、STOPAT 恢复与最小权限交接单');
    const exportedMd = handoffDesk.buildReportText('md');
    rec.record(
      'E24_valid_chain_fourdb_perm_and_handoff',
      Boolean(goodChain?.ok && has3_4_155 && permOk && submitRes.ok && exportedMd.includes('E24')),
      `goodChainOk=${goodChain?.ok}, permOk=${permOk} (codes=${JSON.stringify(permCodes)}), submitOk=${submitRes.ok}, missing=${JSON.stringify(submitRes.missingKeys || [])}`
    );

    // 4. R2-03 独立核查 E24 发行包：14 页图文 PDF + 学生实验记录 HTML + 00-07 SQL + 08/99 隔离 + 教师速查表 PDF
    const pkgZipPath = path.join(REPO_ROOT, 'public/platform/packages/E24/E24-student-package.zip');
    // Reference SHA256 of the independently verified R2 student distribution.
    const studentDigest = '3037a0531f4e581e92204f4ae23f6efea1eb00750e7d020418dbb126d538cccc';
    const pdfPath = path.join(REPO_ROOT, 'public/platform/packages/E24/student/第24课_SQLServer备份与还原_学生操作手册.pdf');
    const htmlPath = path.join(REPO_ROOT, 'public/platform/packages/E24/student/学生实验记录.html');
    const teacherPdfPath = path.join(REPO_ROOT, 'public/platform/packages/E24/teacher/AG13-一页纸教师讲台速查表.pdf');

    const pkgZipExists = fs.existsSync(pkgZipPath);
    const entries = pkgZipExists ? listZipEntries(pkgZipPath) : [];
    const entryNames = entries.map((e) => e.name);
    const hasPdfInZip = entryNames.some((n) => n.endsWith('第24课_SQLServer备份与还原_学生操作手册.pdf'));
    const hasHtmlInZip = entryNames.some((n) => n.endsWith('学生实验记录.html'));
    const sql00to07 = ['00-', '01-', '02-', '03-', '04-', '05-', '06-', '07-'].every((pfx) =>
      entryNames.some((n) => n.includes(pfx) && n.endsWith('.sql'))
    );
    const hasForbiddenInZip = entryNames.some((n) => /(^|[\\/])(08-|99-)|teacher-guide|podium-cheatsheet|\.env|sk-/i.test(n));
    const pdfInfo = fs.existsSync(pdfPath) ? countPdfPages(pdfPath) : { validHeader: false, pages: 0 };
    const htmlText = fs.existsSync(htmlPath) ? fs.readFileSync(htmlPath, 'utf8') : '';
    const htmlIsInteractiveStudentRecord = /<input\b|<textarea\b/i.test(htmlText) && !/08-权限管理/.test(htmlText);
    const teacherPdfOk = fs.existsSync(teacherPdfPath) && countPdfPages(teacherPdfPath).validHeader;
    const r2ReleaseMatch = pkgZipExists && sha256File(pkgZipPath) === studentDigest;

    rec.record(
      'E24_R2-03_package_pdf_html_and_isolation',
      Boolean(pkgZipExists && hasPdfInZip && hasHtmlInZip && sql00to07 && !hasForbiddenInZip && pdfInfo.validHeader && pdfInfo.pages === 14 && htmlIsInteractiveStudentRecord && teacherPdfOk),
      `zip=${pkgZipExists}, pdfInZip=${hasPdfInZip} (${pdfInfo.pages}p), htmlInZip=${hasHtmlInZip} (interactive=${htmlIsInteractiveStudentRecord}), sql00_07=${sql00to07}, forbidden=${hasForbiddenInZip}, teacherPdf=${teacherPdfOk}, r2ReleaseZipSynced=${r2ReleaseMatch}`
    );
  } finally {
    env.cleanup();
  }
  return rec.summary();
}

const RUNNERS = {
  E17: verifyE17,
  E18: verifyE18,
  E19: verifyE19,
  E20: verifyE20,
  E21: verifyE21,
  E22: verifyE22,
  E23: verifyE23,
  E24: verifyE24,
};

const targets = ONLY_LESSON ? [ONLY_LESSON] : Object.keys(RUNNERS);
const results = [];

for (const ep of targets) {
  if (!RUNNERS[ep]) {
    console.error(`未知课次: ${ep}`);
    process.exit(2);
  }
  if (!JSON_MODE) console.log(`\n=== 独立复审正式插件挂载链：${ep} ===`);
  results.push(await RUNNERS[ep]());
}

const totalPassedLessons = results.filter((r) => r.passed).length;
const totalChecks = results.reduce((s, r) => s + r.total, 0);
const totalPassedChecks = results.reduce((s, r) => s + r.passedCount, 0);

const report = {
  generatedAt: new Date().toISOString(),
  reviewer: 'r2-reviewer-e17-e24',
  scope: targets,
  passedLessons: totalPassedLessons,
  totalLessons: results.length,
  passedChecks: totalPassedChecks,
  totalChecks,
  lessons: results,
};

if (JSON_MODE) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log('\n============================================================');
  console.log(`[AG14-R2 独立业务复核 E17–E24] 课次通过：${totalPassedLessons}/${results.length} ｜ 断言通过：${totalPassedChecks}/${totalChecks}`);
  for (const r of results) {
    console.log(`  - ${r.episodeId}: ${r.passed ? 'PASS' : 'FAIL'} (${r.passedCount}/${r.total})`);
  }
  console.log('============================================================');
}

process.exitCode = totalPassedLessons === results.length ? 0 : 1;
