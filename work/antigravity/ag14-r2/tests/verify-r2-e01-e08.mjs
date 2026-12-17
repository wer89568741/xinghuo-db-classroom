/**
 * AG14-R2 独立课次业务复核脚本（E01–E08）
 * 维护人：r2-reviewer-e01-e08（独立复审官，绝不修改业务实现代码）
 *
 * 严格遵循 AG14-R2.md §四 与审验铁律：
 * 1. 全程走真实正式挂载链：mountTool -> runtime.applyLabResult -> labLogic -> runtime.submitDeliverable / handoffDesk -> export
 * 2. 绝不直接写 runtime.getState().evidence，绝不绕过 mountTool 调 labLogic.compute 冒充正式链，绝不在测试里提前灌表！
 * 3. 每课至少校验 5 类独立断言：
 *    (A) 初始挂载不误通过（交接必拒）
 *    (B) 业务反例触发拦截且仅反例状态下交接必拒
 *    (C) 修复并完成核心业务操作后交接通过（含独立期望值核对，不让待测函数自算答案）
 *    (D) 改变输入数据后结果按独立期望真实重算
 *    (E) 真实导出交接产物（JSON / Markdown）内容与脱敏/口径一致性核对
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '..', '..', '..', '..');
const COURSES_DIR = path.join(ROOT, 'public', 'platform', 'courses');

const { DATABASE_PLUGIN } = await import(pathToFileURL(path.join(ROOT, 'public/platform/plugins/database/index.js')).href);
const { createLessonRuntime } = await import(pathToFileURL(path.join(ROOT, 'public/platform/shared/engine/lesson-runtime.js')).href);
const { createHandoffDesk } = await import(pathToFileURL(path.join(ROOT, 'public/platform/shared/apps/handoff-desk.js')).href);

function loadManifest(ep) {
  return JSON.parse(fs.readFileSync(path.join(COURSES_DIR, ep, 'manifest.json'), 'utf8'));
}

async function loadLabLogic(ep, manifest, heroId = 'chen') {
  const mod = await import(pathToFileURL(path.join(COURSES_DIR, ep, 'lab-logic.js')).href);
  return mod.createLessonLabLogic({ manifest, heroId, runMode: 'simulation' });
}

/**
 * 严格镜像 public/platform/classroom/unified-classroom.js L624–641 与 L683–700 的正式挂载链
 */
async function mountOfficialLessonChain(ep, heroId = 'chen') {
  const manifest = loadManifest(ep);
  const labLogic = await loadLabLogic(ep, manifest, heroId);
  const runtime = createLessonRuntime({
    manifest,
    labLogic,
    mode: 'official',
    runMode: 'simulation',
    initialHeroId: heroId,
  });

  const onResultLog = [];
  const handleResult = (result) => {
    onResultLog.push(result);
    runtime.applyLabResult(manifest.lab.primaryToolId, 'plugin_compute', result);
  };

  const tool = DATABASE_PLUGIN.mountTool(null, manifest.lab.primaryToolId, {
    manifest,
    episodeId: manifest.meta.episodeId,
    heroId: runtime.getState().heroId,
    runtime,
    config: manifest.lab?.config || {},
    labLogic,
    initialState: runtime.getState().labState,
    paused: false,
    runMode: runtime.getState().runMode,
    onResult: handleResult,
    onComputeResult: handleResult,
  });

  const handoffDesk = createHandoffDesk({
    manifest,
    getHeroId: () => runtime.getState().heroId,
    getRunMode: () => manifest.lab?.executionCategory || 'sandbox-compute',
    getEvidenceMap: () => runtime.getState().evidence,
    onRecordEvidence: (key, entry) => {
      runtime.getState().evidence[key] = entry;
    },
  });

  return {
    manifest,
    labLogic,
    runtime,
    tool,
    handoffDesk,
    onResultLog,
    cleanup() {
      try { tool?.destroy?.(); } catch {}
      try { handoffDesk?.destroy?.(); } catch {}
      try { runtime?.destroy?.(); } catch {}
    },
  };
}

function createLessonReport(ep, title, primaryToolId) {
  return {
    episodeId: ep,
    title,
    primaryToolId,
    checks: [],
    defects: [],
    passed: 0,
    failed: 0,
    check(id, desc, cond, actual = null, expected = null, severity = 'P0') {
      const ok = Boolean(cond);
      const item = { id, desc, ok, actual, expected };
      this.checks.push(item);
      if (ok) {
        this.passed += 1;
      } else {
        this.failed += 1;
        this.defects.push({ id, severity, desc, actual, expected });
      }
      return ok;
    },
  };
}

function inspectExportQuality(report, ep, runtime, handoffDesk, mustIncludeTokens = []) {
  const handoffObj = runtime.exportHandoff();
  const mdText = handoffDesk.buildReportText('md');
  const jsonText = handoffDesk.buildReportText('json');
  let parsedJson = null;
  try {
    parsedJson = JSON.parse(jsonText);
  } catch {
    parsedJson = null;
  }

  report.check(
    `${ep}-EXP-01`,
    '导出 JSON 合法且包含本课课号、双主角与非虚标环境口径',
    Boolean(
      parsedJson &&
      parsedJson.episodeId === ep &&
      parsedJson.hero?.name &&
      parsedJson.partner?.name &&
      !String(parsedJson.executionLabel || '').includes('SQL Server 实测') &&
      !mdText.includes('SQL Server 实测')
    ),
    {
      episodeId: parsedJson?.episodeId,
      hero: parsedJson?.hero?.name,
      partner: parsedJson?.partner?.name,
      executionLabel: parsedJson?.executionLabel,
    },
    { episodeId: ep, notLiveSqlClaim: true },
    'P1'
  );

  // 核查导出的 Markdown / JSON 是否真的把本轮证据明细带入，而非全篇“已记录操作证据”空洞占位
  const nonDeliverableRows = (parsedJson?.checklist || []).filter((r) => r.stepKind !== 'deliverable');
  const placeholderOnlyCount = nonDeliverableRows.filter((r) => r.passed && r.detail === '已记录操作证据').length;
  report.check(
    `${ep}-EXP-02`,
    '导出报告真实包含本轮计算/证据细节（不能全是“已记录操作证据”占位符）',
    nonDeliverableRows.length > 0 && nonDeliverableRows.every((r) => r.passed) && placeholderOnlyCount === 0,
    {
      passedRows: nonDeliverableRows.filter((r) => r.passed).length,
      totalRows: nonDeliverableRows.length,
      placeholderOnlyCount,
      sampleDetails: nonDeliverableRows.map((r) => ({ key: r.evidenceKey, passed: r.passed, detail: r.detail })),
    },
    { allPassed: true, placeholderOnlyCount: 0 },
    'P0'
  );

  const combinedExport = `${jsonText}\n${mdText}\n${JSON.stringify(handoffObj)}`;
  const missingTokens = mustIncludeTokens.filter((tok) => !combinedExport.includes(String(tok)));
  report.check(
    `${ep}-EXP-03`,
    `导出产物包含本轮关键业务证据标记（${mustIncludeTokens.join(', ')}）`,
    missingTokens.length === 0,
    { missingTokens },
    { missingTokens: [] },
    'P1'
  );
}

/* ============================================================================
 * E01：双主角入职、两张纸单冲突、保留原始记录、回信列出待核实项 + QA-E01-001
 * ========================================================================== */
async function verifyE01() {
  const rep = createLessonReport('E01', '入职与工具准备 · 差一分钟', 'db.conflict-slips');
  const ctx = await mountOfficialLessonChain('E01', 'chen');
  try {
    const { runtime, tool, handoffDesk, manifest } = ctx;

    // A1: 双主角切换校验（陈一航 A <-> 唐悦 B）
    rep.check(
      'E01-HERO-01',
      '双主角陈一航/唐悦切换后主角与邻座工位互换正确',
      (() => {
        const s1 = runtime.getSnapshot();
        runtime.setHero('tang');
        const s2 = runtime.getSnapshot();
        runtime.setHero('chen');
        return s1.hero === 'chen' && s1.partner === 'tang' && s2.hero === 'tang' && s2.partner === 'chen';
      })(),
      { checked: ['chen', 'tang'] },
      { swapValid: true },
      'P1'
    );

    // A2: 初始挂载检查——应加载 E01 两张冲突纸单（5箱 vs 3箱），且不能自动通过交接
    const initState = tool.getState();
    const initQtys = (initState.sources || []).flatMap((s) => (s.rows || []).map((r) => r.qty)).sort((a, b) => a - b);
    rep.check(
      'E01-INIT-01',
      '正式插件首次挂载即加载 E01 两张纸单（3 箱 vs 5 箱），非 E02 硬编码数据',
      initQtys.length === 2 && initQtys[0] === 3 && initQtys[1] === 5,
      { initQtys, labels: (initState.sources || []).map((s) => s.label) },
      { initQtys: [3, 5] },
      'P1'
    );

    const earlySubmit = runtime.submitDeliverable('未操作直接交接');
    rep.check(
      'E01-INIT-02',
      '初始状态未完成排查时提交交接必须被拒绝',
      earlySubmit.ok === false && Array.isArray(earlySubmit.missingKeys) && earlySubmit.missingKeys.length >= 3,
      { ok: earlySubmit.ok, missingKeys: earlySubmit.missingKeys },
      { ok: false, missingKeysMin: 3 },
      'P0'
    );

    // B: 错误反例——在文件散管模式触发越权操作或冲突未核实，交接必须拒绝
    runtime.recordPrediction(manifest.fiveStepLoop.prediction.choices[0].id);
    const errRes = await tool.runAction('test_role_action', { role: 'warehouse', op: 'update_price' });
    runtime.recordBusinessImpact('两张纸单存在 5 箱与 3 箱表观差额且缺少共同订单号，不能盲目补发 2 箱，必须保留原始纸单先核实三问。');
    const submitOnErr = runtime.submitDeliverable('在冲突未核实且存在越权风险时尝试强行交接');
    rep.check(
      'E01-ERR-01',
      '反例触发（散管越权 + 5箱 vs 3箱未核实）后提交交接必须被拒绝',
      submitOnErr.ok === false,
      { errOk: errRes?.ok, submitOk: submitOnErr.ok, missingKeys: submitOnErr.missingKeys, evidenceKeys: Object.keys(runtime.getState().evidence) },
      { submitOk: false },
      'P0'
    );

    // C: 保留原始纸单（绝不篡改 5箱/3箱原始记录！）前提下，通过正式插件完成受控核对并验证能否交接
    // 先验证“保留原始记录”路径：切换集中受控模式 + 验证权限拦截，但不篡改原始 5箱/3箱 纸单！
    await tool.runAction('set_mode', { mode: 'central_dbms' });
    await tool.runAction('test_role_action', { role: 'warehouse', op: 'update_price' });
    // 同时检查如果 E01 有显式确认“保留原单并核实三问”的动作或插件动作，看正式链是否放行
    const afterKeepOrigState = tool.getState();
    const keepOrigQtys = (afterKeepOrigState.sources || []).flatMap((s) => (s.rows || []).map((r) => r.qty)).sort((a, b) => a - b);
    const submitAfterFixKeepOrig = runtime.submitDeliverable('保留原始 5 箱与 3 箱冲突纸单，不擅自修改原单，已列三问交老周回电核实。');

    rep.check(
      'E01-FIX-01',
      '保留原始冲突纸单（5箱 vs 3箱未篡改）并在集中受控模式完成核查后，正式链写入 e01_slips_verified 与 e01_error_fixed 并成功交接',
      keepOrigQtys[0] === 3 && keepOrigQtys[1] === 5 && submitAfterFixKeepOrig.ok === true,
      {
        keepOrigQtys,
        submitOk: submitAfterFixKeepOrig.ok,
        missingKeys: submitAfterFixKeepOrig.missingKeys || [],
        evidenceKeys: Object.keys(runtime.getState().evidence),
      },
      { keepOrigQtys: [3, 5], submitOk: true, requiredEvidence: manifest.fiveStepLoop.deliverable.requiredEvidenceKeys },
      'P0'
    );

    // D: 数据变化重算——把纸单数量改为 8 箱 vs 2 箱（独立期望差额 = 6，amountSpread = 6 * 38 = 228）
    const mutatedRes = await tool.runAction('replace_sources', {
      sources: [
        {
          id: 'slip_coop',
          label: '桥头合作社接单纸条（改数测试）',
          role: 'sales',
          rows: [{ orderId: 'MISSING-ORDER-02', customer: '陈老师', item: '黔阳冰糖橙', qty: 8, unitPrice: 38, status: '接单待核实' }],
        },
        {
          id: 'slip_wh',
          label: '仓库发货登记本（改数测试）',
          role: 'warehouse',
          rows: [{ orderId: 'MISSING-ORDER-02', customer: '陈老师', item: '黔阳冰糖橙', qty: 2, unitPrice: 38, status: '本车已发完' }],
        },
      ],
    });
    const expectedSpread = (8 - 2) * 38; // 228
    rep.check(
      'E01-DYN-01',
      '改变纸单数量（8 箱 vs 2 箱，单价 38）后实时重算冲突与金额差额 = 228',
      Number(mutatedRes?.amountSpread) === expectedSpread && Number(mutatedRes?.conflictCount) >= 2,
      { amountSpread: mutatedRes?.amountSpread, conflictCount: mutatedRes?.conflictCount },
      { amountSpread: expectedSpread, conflictCountMin: 2 },
      'P1'
    );

    // QA-E01-001 脱敏一致性专项复核（sk-proj_... 下划线与连字符）
    const secretProbe = 'sk-proj_abc1234567890XYZ_99';
    const secImpactRes = ctx.labLogic.compute('explain_business_impact', {
      selectedPoints: ['no_blind_reship', 'batch_semantics'],
      summaryText: `测试合成占位密钥 ${secretProbe}`,
    });
    const secReplyRes = ctx.labLogic.compute('submit_handover_reply', {
      decision: 'hold_and_verify',
      knownFact: '合作社接单5箱仓库发3箱',
      unverifiedAssumption: '尚未核实是否分车',
      missingField: `共同订单号 ${secretProbe}`,
      questions: ['是否同一订单号与同一位陈老师？', '本车已发完是否还有第二车批次？', '收货人实际签收几箱及签收凭据？'],
    });
    rep.check(
      'E01-SEC-QA001',
      'QA-E01-001 复核：带下划线的合成密钥占位符 sk-proj_... 必须被业务说明与三问回信双重拦截',
      secImpactRes.ok === false && secImpactRes.errors?.[0]?.code === 'ERR_E01_SECRET_DETECTED' &&
      secReplyRes.ok === false && secReplyRes.errors?.[0]?.code === 'ERR_E01_SECRET_DETECTED',
      { impactErr: secImpactRes.errors?.[0]?.code, replyErr: secReplyRes.errors?.[0]?.code },
      { impactErr: 'ERR_E01_SECRET_DETECTED', replyErr: 'ERR_E01_SECRET_DETECTED' },
      'P2'
    );

    // E: 真实导出产物核对
    inspectExportQuality(rep, 'E01', runtime, handoffDesk, ['E01', 'e01_slips_verified']);
  } finally {
    ctx.cleanup();
  }
  return rep;
}

/* ============================================================================
 * E02：多份记录出现重复和更新冲突，明确可信来源，复核修复后的记录
 * ========================================================================== */
async function verifyE02() {
  const rep = createLessonReport('E02', '数据管理与数据库系统 · 到底听谁的 Excel', 'db.conflict-slips');
  const ctx = await mountOfficialLessonChain('E02', 'chen');
  try {
    const { runtime, tool, handoffDesk, manifest } = ctx;

    // A: 初始挂载不可直接交接，且插件不应加载无关硬编码数据
    const earlySubmit = runtime.submitDeliverable('未操作直接交接');
    rep.check(
      'E02-INIT-01',
      '初始挂载未完成操作时提交交接必须被拒绝',
      earlySubmit.ok === false && earlySubmit.missingKeys?.includes('e02_core_action'),
      { ok: earlySubmit.ok, missingKeys: earlySubmit.missingKeys },
      { ok: false, includes: 'e02_core_action' },
      'P0'
    );

    // B: 反例——在文件散管模式复现冲突与越权改价，交接必须被拒绝
    runtime.recordPrediction(manifest.fiveStepLoop.prediction.choices[0].id);
    await tool.runAction('set_mode', { mode: 'file_chaos' });
    const violRes = await tool.runAction('test_role_action', { role: 'warehouse', op: 'update_price' });
    runtime.recordBusinessImpact('文件共享模式无并发锁和列级权限，v3 覆盖 v2 导致地址丢失、越权改价、R02 漏单，账面减少 244 元。');
    const submitOnErr = runtime.submitDeliverable('仅复现越权冲突未修复即提交');
    rep.check(
      'E02-ERR-01',
      '散管越权与多份冲突未修复时交接必须拒绝',
      submitOnErr.ok === false && (violRes?.permissionViolations?.length > 0 || violRes?.ok === false),
      { violCount: violRes?.permissionViolations?.length, submitOk: submitOnErr.ok, missingKeys: submitOnErr.missingKeys },
      { submitOk: false },
      'P0'
    );

    // 专项检查：直接调用 labLogic.reconcile_and_configure 但未复现任何错误时，不得误发 e02_error_fix！
    const freshLogic = await loadLabLogic('E02', manifest, 'chen');
    const skipErrRes = freshLogic.compute('reconcile_and_configure', {
      mode: 'centralized_dbms',
      trustedSelections: {
        'R01.address': 'v2',
        'R01.unitPrice': 'v1',
        'R01.qty': 'pending_confirm',
        'R01.coopPhone': 'pending_confirm',
        'R02.row': 'restore_from_v1',
      },
      rolePermissions: {
        warehouse: ['qty', 'status'],
        zhou: ['address', 'coopPhone', 'unitPrice'],
        lu: ['schema_ddl', 'role_grants', 'backup_restore'],
        xu: ['read_audit', 'approve_change'],
        intern: ['read_sandbox'],
      },
    });
    rep.check(
      'E02-LOGIC-01',
      '未先复现错误直接调用 reconcile_and_configure 不得误授予 e02_error_fix 证据',
      !skipErrRes.evidencePatch?.e02_error_fix,
      { errorReproduced: skipErrRes.nextState?.errorReproduced, grantedErrorFix: Boolean(skipErrRes.evidencePatch?.e02_error_fix) },
      { grantedErrorFix: false },
      'P1'
    );

    // C: 切集中 DBMS 模式、拦截越权并对齐可信来源后，应通过正式链成功交接
    await tool.runAction('set_mode', { mode: 'central_dbms' });
    await tool.runAction('test_role_action', { role: 'warehouse', op: 'update_price' });
    // 修复单元格冲突（如果插件加载的是 sources，对齐各来源 qty/unitPrice/status）
    const stNow = tool.getState();
    if (Array.isArray(stNow.sources) && stNow.sources.length >= 2) {
      const refSrc = stNow.sources[0];
      for (let i = 1; i < stNow.sources.length; i++) {
        for (const refRow of refSrc.rows || []) {
          await tool.runAction('edit_cell', { sourceId: stNow.sources[i].id, orderId: refRow.orderId, field: 'qty', value: refRow.qty });
          await tool.runAction('edit_cell', { sourceId: stNow.sources[i].id, orderId: refRow.orderId, field: 'unitPrice', value: refRow.unitPrice });
          await tool.runAction('edit_cell', { sourceId: stNow.sources[i].id, orderId: refRow.orderId, field: 'status', value: refRow.status });
        }
      }
    }
    const submitAfterFix = runtime.submitDeliverable('已完成集中 DBMS 权限拦截与多版本可信源核对，保留待业务确认项。');
    rep.check(
      'E02-FIX-01',
      '通过正式插件完成错误复现、切换集中 DBMS 拦截越权与核对修复后，正式链写入证据并成功交接',
      submitAfterFix.ok === true,
      { submitOk: submitAfterFix.ok, missingKeys: submitAfterFix.missingKeys || [], evidenceKeys: Object.keys(runtime.getState().evidence) },
      { submitOk: true, requiredEvidence: manifest.fiveStepLoop.deliverable.requiredEvidenceKeys },
      'P0'
    );

    // D: 数据变化独立重算（改变单价与数量后验证重算结果：src1 = 4*60=240, src2 = 4*45=180, spread = 60）
    const dynRes = await tool.runAction('replace_sources', {
      sources: [
        { id: 'v1', label: '底表', role: 'sales', rows: [{ orderId: 'R99', item: '冰糖橙', qty: 4, unitPrice: 60, status: '已确认' }] },
        { id: 'v3', label: '仓库表', role: 'warehouse', rows: [{ orderId: 'R99', item: '冰糖橙', qty: 4, unitPrice: 45, status: '已确认' }] },
      ],
    });
    rep.check(
      'E02-DYN-01',
      '替换多份记录数据（4×60=240 vs 4×45=180）后动态重算金额差额 = 60 且检出 unitPrice 冲突',
      Number(dynRes?.amountSpread) === 60 && (dynRes?.conflicts || []).some((c) => c.field === 'unitPrice'),
      { amountSpread: dynRes?.amountSpread, conflicts: dynRes?.conflicts },
      { amountSpread: 60, conflictField: 'unitPrice' },
      'P1'
    );

    // E: 导出核对
    inspectExportQuality(rep, 'E02', runtime, handoffDesk, ['E02', 'e02_core_action']);
  } finally {
    ctx.cleanup();
  }
  return rep;
}

/* ============================================================================
 * E03：修改实体、属性和基数，用一单多品反例验证错误关系
 * ========================================================================== */
async function verifyE03() {
  const rep = createLessonReport('E03', '数据模型、实体与联系 · 两位陈老师，五箱橙子', 'db.er-mapper');
  const ctx = await mountOfficialLessonChain('E03', 'chen');
  try {
    const { runtime, tool, handoffDesk, manifest } = ctx;

    // A: 初始挂载交接必拒
    const earlySubmit = runtime.submitDeliverable('未操作直接交接');
    rep.check(
      'E03-INIT-01',
      '初始挂载未完成基数与模型校验时提交交接必须被拒绝',
      earlySubmit.ok === false,
      { ok: earlySubmit.ok, missingKeys: earlySubmit.missingKeys },
      { ok: false },
      'P0'
    );

    // B: 一单多品反例（不拆 M:N 直接挂商品，试图写入一单多品）必须报错且交接必拒
    runtime.recordPrediction(manifest.fiveStepLoop.prediction.choices[0].id);
    await tool.runAction('set_mn_bridge', { useBridge: false });
    const badInsert = await tool.runAction('insert_sample_item', { orderId: 'O101', productId: 'P3', qty: 2, dealPrice: 28 });
    runtime.recordBusinessImpact('顾客与订单为 1:N，订单与商品为 M:N 必须拆出 OrderItem 并冻结成交单价，避免涨价篡改 440 元历史账目。');
    const submitOnErr = runtime.submitDeliverable('一单多品反例未修复时尝试提交');
    rep.check(
      'E03-ERR-01',
      '未拆 M:N 时录入一单多品被拦截（ok=false）且提交交接被拒绝',
      badInsert?.ok === false && submitOnErr.ok === false,
      { badInsertOk: badInsert?.ok, badInsertErr: badInsert?.errors?.[0]?.code, submitOk: submitOnErr.ok, missingKeys: submitOnErr.missingKeys },
      { badInsertOk: false, submitOk: false },
      'P0'
    );

    // C: 修复为 M:N 拆出 OrderItem + 冻结成交价 + 成功写入一单多品，交接必须通过
    await tool.runAction('set_mn_bridge', { useBridge: true });
    await tool.runAction('set_deal_price_location', { location: 'OrderItem' });
    const goodInsert = await tool.runAction('insert_sample_item', { orderId: 'O101', productId: 'P3', qty: 2, dealPrice: 28 });
    const submitAfterFix = runtime.submitDeliverable('已修复为 M:N 拆出 OrderItem 并通过一单多品及成交价冻结检验。');
    rep.check(
      'E03-FIX-01',
      '修复 M:N 并成功写入一单多品后，正式链写入 e03_core_action 与 e03_error_fix 并成功交接',
      goodInsert?.ok === true && submitAfterFix.ok === true,
      { goodInsertOk: goodInsert?.ok, submitOk: submitAfterFix.ok, missingKeys: submitAfterFix.missingKeys || [], evidenceKeys: Object.keys(runtime.getState().evidence) },
      { goodInsertOk: true, submitOk: true, requiredEvidence: manifest.fiveStepLoop.deliverable.requiredEvidenceKeys },
      'P0'
    );

    // D: 改变实体/数据检验动态重算——切换成交价放 Product 观察独立计算的价差（O101 含 P1:2@38->现价45 差+14，P2:1@58->58，P3:2@28->现价28；现价漂移 = +14）
    const driftRes = await tool.runAction('set_deal_price_location', { location: 'Product' });
    const expectedDrift = (45 - 38) * 2; // +14
    rep.check(
      'E03-DYN-01',
      '改变成交价归属位置至 Product 后，动态重算历史订单价差 = 14 且产生告警',
      Number(driftRes?.priceAudit?.priceDistortion) === expectedDrift && (driftRes?.warnings?.length || 0) > 0,
      { priceAudit: driftRes?.priceAudit, warnings: driftRes?.warnings },
      { priceDistortion: expectedDrift, warningsMin: 1 },
      'P1'
    );

    // E: 导出核对
    inspectExportQuality(rep, 'E03', runtime, handoffDesk, ['E03', 'e03_core_action']);
  } finally {
    ctx.cleanup();
  }
  return rep;
}

/* ============================================================================
 * E04：编辑 E-R 图、转关系模式，检查多对多中间表、主外键及可录入样例
 * ========================================================================== */
async function verifyE04() {
  const rep = createLessonReport('E04', '实验一 · E-R 图转关系模型 · 你画的是组织架构图吗', 'db.er-mapper');
  const ctx = await mountOfficialLessonChain('E04', 'tang');
  try {
    const { runtime, tool, handoffDesk, manifest } = ctx;

    // A: 初始挂载不能自动写入证据，交接必拒
    const earlySubmit = runtime.submitDeliverable('未操作直接交接');
    rep.check(
      'E04-INIT-01',
      '初始挂载不自动通过，提交交接必须被拒绝',
      earlySubmit.ok === false && !runtime.getState().evidence.e04_er_convert_passed,
      { ok: earlySubmit.ok, evidenceKeys: Object.keys(runtime.getState().evidence) },
      { ok: false, hasCoreEvidence: false },
      'P0'
    );

    // B: 反例——不拆 M:N + 非法外键商品 P999 均报错，且交接必拒
    runtime.recordPrediction(manifest.fiveStepLoop.prediction.choices[0].id);
    const badBridge = await tool.runAction('set_mn_bridge', { useBridge: false });
    const badFk = await tool.runAction('insert_sample_item', { orderId: 'O101', productId: 'P999', qty: 1, dealPrice: 10 });
    runtime.recordBusinessImpact('拆出 OrderItem 复合主码(OrderID,ProductID)并冻结 UnitPrice 可支撑一单多品与 371 元对账；多批发货(3+2)单列 Shipment 扩展边界。');
    const submitOnErr = runtime.submitDeliverable('未拆中间表且外键失败时尝试交接');
    rep.check(
      'E04-ERR-01',
      '不拆 M:N 与非法外键 P999 被拦截，且错误态交接必拒',
      badBridge?.ok === false && badFk?.ok === false && submitOnErr.ok === false,
      { badBridgeOk: badBridge?.ok, badFkOk: badFk?.ok, submitOk: submitOnErr.ok, missingKeys: submitOnErr.missingKeys },
      { badBridgeOk: false, badFkOk: false, submitOk: false },
      'P0'
    );

    // C: 修复——拆出 OrderItem 中间表、核查 5 表主外键与 DDL、录入合法一单多品，交接通过
    const fixedSchema = await tool.runAction('set_mn_bridge', { useBridge: true });
    await tool.runAction('set_deal_price_location', { location: 'OrderItem' });
    const validInsert = await tool.runAction('insert_sample_item', { orderId: 'O101', productId: 'P3', qty: 2, dealPrice: 28 });

    const oiTable = (fixedSchema?.tables || []).find((t) => t.name === 'OrderItem');
    const oiPks = (oiTable?.columns || []).filter((c) => c.isPk).map((c) => c.name);
    const oiFks = (oiTable?.columns || []).filter((c) => c.isFk).map((c) => c.name);
    const submitAfterFix = runtime.submitDeliverable('五表关系模式含 OrderItem 复合主码与双外码，单列多批发货扩展边界。');

    rep.check(
      'E04-FIX-01',
      '修复后生成 OrderItem 复合主码(OrderID,ProductID)与双外码、成功录入一单多品并通过正式链交接',
      oiPks.includes('OrderID') && oiPks.includes('ProductID') &&
      oiFks.includes('OrderID') && oiFks.includes('ProductID') &&
      validInsert?.ok === true && submitAfterFix.ok === true,
      { oiPks, oiFks, validInsertOk: validInsert?.ok, submitOk: submitAfterFix.ok, missingKeys: submitAfterFix.missingKeys || [], evidenceKeys: Object.keys(runtime.getState().evidence) },
      { compositePk: ['OrderID', 'ProductID'], fks: ['OrderID', 'ProductID'], submitOk: true },
      'P0'
    );

    // D: 动态编辑 E-R 图（新增实体 Shipment）后关系模式表数与 DDL 真实重算增加
    const beforeCount = (fixedSchema?.tables || []).length;
    const addedRes = await tool.runAction('add_entity', { id: 'Shipment', label: '发运批次', pk: ['ShipmentID'], attributes: ['ShipmentID', 'BatchNo', 'ShippedQty'] });
    rep.check(
      'E04-DYN-01',
      '新增实体 Shipment 后自动转关系模式表数量 +1 且 DDL 包含 CREATE TABLE Shipment',
      (addedRes?.tables || []).length === beforeCount + 1 && /CREATE TABLE\s+(dbo\.)?Shipment/i.test(String(addedRes?.ddl || '')),
      { beforeCount, afterCount: (addedRes?.tables || []).length, hasDdl: /CREATE TABLE\s+(dbo\.)?Shipment/i.test(String(addedRes?.ddl || '')) },
      { afterCount: beforeCount + 1, hasDdl: true },
      'P1'
    );

    // E: 导出核对
    inspectExportQuality(rep, 'E04', runtime, handoffDesk, ['E04', 'e04_er_convert_passed']);
  } finally {
    ctx.cleanup();
  }
  return rep;
}

/* ============================================================================
 * E05：用长度、金额精度、约束边界验证字段设计，交付实际数据字典
 * ========================================================================== */
async function verifyE05() {
  const rep = createLessonReport('E05', '逻辑设计与物理设计 · 陆工的抽屉里有什么', 'db.type-boundary');
  const ctx = await mountOfficialLessonChain('E05', 'chen');
  try {
    const { runtime, tool, handoffDesk, manifest } = ctx;

    // A: 初始挂载交接必拒
    const earlySubmit = runtime.submitDeliverable('未操作直接交接');
    rep.check(
      'E05-INIT-01',
      '初始挂载未完成边界检验与数据字典交付时交接必拒',
      earlySubmit.ok === false,
      { ok: earlySubmit.ok, missingKeys: earlySubmit.missingKeys },
      { ok: false },
      'P0'
    );

    // B: 反例——长度截断/负值约束/精度溢出被拦截，且交接必拒
    runtime.recordPrediction(manifest.fiveStepLoop.prediction.choices[0].id);
    const truncErr = await tool.runAction('update_spec', {
      column: { name: 'ProductName', type: 'NVARCHAR', length: 6, nullable: false },
      testValue: '湘农鲜达黔阳冰糖橙特级礼盒装',
    });
    const negPriceErr = await tool.runAction('update_spec', {
      column: { name: 'UnitPrice', type: 'DECIMAL', precision: 6, scale: 2, nullable: false, checkMin: 0 },
      testValue: '-12.50',
    });
    runtime.recordBusinessImpact('长度不足导致中文截断、INT/FLOAT 导致金额精度损失或漂移，应区分逻辑与物理设计并交付完整数据字典。');
    const submitOnErr = runtime.submitDeliverable('边界报错未修复时尝试交接');
    rep.check(
      'E05-ERR-01',
      '超长字符截断与负值违反 CHECK 约束均被真实拦截，且错例态交接必拒',
      truncErr?.ok === false && negPriceErr?.ok === false && submitOnErr.ok === false,
      { truncOk: truncErr?.ok, negPriceOk: negPriceErr?.ok, submitOk: submitOnErr.ok, missingKeys: submitOnErr.missingKeys },
      { truncOk: false, negPriceOk: false, submitOk: false },
      'P0'
    );

    // 专项检查 E05/lab-logic.js 串字段误判漏洞：UnitPrice(INT) 报精度错后，测一个毫不相干的 OrderDate 合法值不应误发 e05_error_fix！
    const freshLogic = await loadLabLogic('E05', manifest, 'chen');
    const s1 = freshLogic.compute('test_boundary_value', { fieldName: 'UnitPrice', value: 58.75 });
    const s2 = freshLogic.compute('test_boundary_value', { fieldName: 'OrderDate', value: '2026-09-10' }, s1.nextState);
    rep.check(
      'E05-LOGIC-01',
      'UnitPrice 报精度截断后未修复该字段、仅测试另一字段 OrderDate 合法值时，不得误授予 e05_error_fix',
      !s2.evidencePatch?.e05_error_fix,
      { unitPriceType: s2.nextState?.fields?.UnitPrice?.dataType, grantedErrorFix: Boolean(s2.evidencePatch?.e05_error_fix) },
      { unitPriceType: 'INT', grantedErrorFix: false },
      'P1'
    );

    // C: 修复字段定义并生成实际数据字典，正式链交接通过
    const fixedPrice = await tool.runAction('update_spec', {
      column: { name: 'UnitPrice', type: 'DECIMAL', precision: 10, scale: 2, nullable: false, checkMin: 0 },
      testValue: '58.75',
    });
    const dictRes = await tool.runAction('generate_dict', {
      tableName: 'Product',
      columns: [
        { name: 'ProductID', type: 'VARCHAR', length: 16, nullable: false, pk: true, note: '商品编号' },
        { name: 'ProductName', type: 'NVARCHAR', length: 50, nullable: false, note: '商品名称' },
        { name: 'UnitPrice', type: 'DECIMAL', precision: 10, scale: 2, nullable: false, checkMin: 0, note: '历史成交单价' },
        { name: 'Stock', type: 'INT', nullable: false, checkMin: 0, note: '库存箱数' },
      ],
    });
    const submitAfterFix = runtime.submitDeliverable('已完成边界修复并交付含主外键/约束/DDL 的实际数据字典。');
    rep.check(
      'E05-FIX-01',
      '修复为 DECIMAL(10,2) 通过 58.75 校验并生成数据字典（含 Markdown 与 CREATE TABLE DDL），且正式链成功交接',
      fixedPrice?.ok === true && /CREATE TABLE\s+(dbo\.)?Product/i.test(String(dictRes?.ddl || '')) && String(dictRes?.markdown || '').includes('DECIMAL(10,2)') && submitAfterFix.ok === true,
      { fixedOk: fixedPrice?.ok, hasDdl: /CREATE TABLE\s+(dbo\.)?Product/i.test(String(dictRes?.ddl || '')), submitOk: submitAfterFix.ok, missingKeys: submitAfterFix.missingKeys || [], evidenceKeys: Object.keys(runtime.getState().evidence) },
      { fixedOk: true, hasDdl: true, submitOk: true },
      'P0'
    );

    // D: 数据变化独立重算——修改精度为 DECIMAL(5,2) 输入 1000.00（超 <1000 溢出上限）应拒绝，输入 999.99 应通过
    const overflowRes = await tool.runAction('update_spec', {
      column: { name: 'UnitPrice', type: 'DECIMAL', precision: 5, scale: 2, nullable: false, checkMin: 0 },
      testValue: '1000.00',
    });
    const borderOkRes = await tool.runAction('update_spec', {
      column: { name: 'UnitPrice', type: 'DECIMAL', precision: 5, scale: 2, nullable: false, checkMin: 0 },
      testValue: '999.99',
    });
    rep.check(
      'E05-DYN-01',
      '改精度为 DECIMAL(5,2) 后 1000.00 溢出被拒、999.99 精确存入（独立边界期望）',
      overflowRes?.ok === false && borderOkRes?.ok === true && String(borderOkRes?.storedValue) === '999.99',
      { overflowOk: overflowRes?.ok, borderOk: borderOkRes?.ok, storedValue: borderOkRes?.storedValue },
      { overflowOk: false, borderOk: true, storedValue: '999.99' },
      'P1'
    );

    // E: 导出核对
    inspectExportQuality(rep, 'E05', runtime, handoffDesk, ['E05', 'e05_core_action']);
  } finally {
    ctx.cleanup();
  }
  return rep;
}

/* ============================================================================
 * E06：选择、投影、集合与连接逐步重算，核对去重和不相容集合错误
 * ========================================================================== */
async function verifyE06() {
  const rep = createLessonReport('E06', '关系代数基本与组合运算 · 名单上少了一个人', 'db.rel-algebra');
  const ctx = await mountOfficialLessonChain('E06', 'chen');
  try {
    const { runtime, tool, handoffDesk, manifest } = ctx;

    // A: 初始挂载交接必拒
    const earlySubmit = runtime.submitDeliverable('未操作直接交接');
    rep.check(
      'E06-INIT-01',
      '初始挂载未完成操作时提交交接必须被拒绝',
      earlySubmit.ok === false,
      { ok: earlySubmit.ok, missingKeys: earlySubmit.missingKeys },
      { ok: false },
      'P0'
    );

    // B: 反例——不相容集合差集报错（Cooperative − Orders 目数不等），且交接必拒
    runtime.recordPrediction(manifest.fiveStepLoop.prediction.choices[0].id);
    const incompatRes = await tool.runAction('set_preset', { preset: 'incompatible_error' });
    runtime.recordBusinessImpact('自然连接丢弃无匹配悬浮元组 COOP_C，且集合差集须先投影对齐满足并相容性，最终找回零成交社 COOP_C。');
    const submitOnErr = runtime.submitDeliverable('仅触发并相容报错未修复时提交');
    rep.check(
      'E06-ERR-01',
      '目数不同做差集被并相容性规则拒绝，且错例态交接必拒',
      incompatRes?.ok === false && submitOnErr.ok === false,
      { incompatOk: incompatRes?.ok, err: incompatRes?.errors?.[0]?.message, submitOk: submitOnErr.ok, missingKeys: submitOnErr.missingKeys },
      { incompatOk: false, submitOk: false },
      'P0'
    );

    // C: 修正——投影对齐后做差集 R − S，逐步重算找回唯一 COOP_C，且正式链成功交接
    const fixedRes = await tool.runAction('set_preset', { preset: 'right_diff' });
    const finalCoops = (fixedRes?.finalResult?.rows || []).map((r) => r.CoopID);
    const submitAfterFix = runtime.submitDeliverable('已完成 σ/π/⋈/− 分步推演与并相容修复，找回 COOP_C。');
    rep.check(
      'E06-FIX-01',
      '投影对齐差集精准找回 [COOP_C]（共 5 步）且正式链写入 e06_core_derivation 与 e06_error_and_fix 成功交接',
      fixedRes?.ok === true && JSON.stringify(finalCoops) === '["COOP_C"]' && submitAfterFix.ok === true,
      { ok: fixedRes?.ok, finalCoops, stepCount: fixedRes?.steps?.length, submitOk: submitAfterFix.ok, missingKeys: submitAfterFix.missingKeys || [], evidenceKeys: Object.keys(runtime.getState().evidence) },
      { ok: true, finalCoops: ['COOP_C'], submitOk: true },
      'P0'
    );

    // D: 数据变化独立重算（含投影去重验证）：
    // Cooperative = {COOP_A, COOP_B, COOP_C, COOP_D}；COOP_A 有 2 笔已支付单（验证投影去重 2->1）、COOP_C 有 1 笔已支付单；
    // 独立期望：零成交社 = [COOP_B, COOP_D]（2 行）！
    const dynRes = await tool.runAction('run_pipeline', {
      baseRelations: {
        Cooperative: [
          { CoopID: 'COOP_A', CoopName: '桥头合作社' },
          { CoopID: 'COOP_B', CoopName: '青溪合作社' },
          { CoopID: 'COOP_C', CoopName: '山南合作社' },
          { CoopID: 'COOP_D', CoopName: '沅江合作社' },
        ],
        Product: [
          { ProductID: 'P1', CoopID: 'COOP_A' },
          { ProductID: 'P2', CoopID: 'COOP_A' },
          { ProductID: 'P3', CoopID: 'COOP_C' },
        ],
        Orders: [
          { OrderID: 'O1', ProductID: 'P1', Status: 'Paid' },
          { OrderID: 'O2', ProductID: 'P2', Status: 'Paid' },
          { OrderID: 'O3', ProductID: 'P3', Status: 'Paid' },
        ],
      },
      operations: [
        { op: 'project', input: 'Cooperative', columns: ['CoopID'], as: 'R_All' },
        { op: 'select', input: 'Orders', predicate: { field: 'Status', op: '=', value: 'Paid' }, as: 'S1_Paid' },
        { op: 'natural_join', left: 'S1_Paid', right: 'Product', as: 'S2_Join' },
        { op: 'project', input: 'S2_Join', columns: ['CoopID'], as: 'S_Sold' },
        { op: 'difference', left: 'R_All', right: 'S_Sold', as: 'Result_Zero' },
      ],
    });
    const soldStep = (dynRes?.steps || []).find((s) => s.outName === 'S_Sold');
    const dynCoops = (dynRes?.finalResult?.rows || []).map((r) => r.CoopID).sort();
    rep.check(
      'E06-DYN-01',
      '改变基础关系（4 社、COOP_A 两笔已支付去重、COOP_C 成交）后实时重算：S_Sold 去重为 2 行且差集 = [COOP_B, COOP_D]',
      soldStep?.rowCount === 2 && JSON.stringify(dynCoops) === '["COOP_B","COOP_D"]',
      { soldRowCount: soldStep?.rowCount, dynCoops },
      { soldRowCount: 2, dynCoops: ['COOP_B', 'COOP_D'] },
      'P1'
    );

    // E: 导出核对
    inspectExportQuality(rep, 'E06', runtime, handoffDesk, ['E06', 'e06_core_derivation']);
  } finally {
    ctx.cleanup();
  }
  return rep;
}

/* ============================================================================
 * E07：判断安全性，给出不等价反例并用数据集验证修正后的关系表达式
 * ========================================================================== */
async function verifyE07() {
  const rep = createLessonReport('E07', '关系演算、安全性与等价性 · 你确定这两种写法一样吗', 'db.rel-calculus');
  const ctx = await mountOfficialLessonChain('E07', 'tang');
  try {
    const { runtime, tool, handoffDesk, manifest } = ctx;

    // A: 初始挂载交接必拒
    const earlySubmit = runtime.submitDeliverable('未操作直接交接');
    rep.check(
      'E07-INIT-01',
      '初始挂载未完成安全性与反例验证时交接必须被拒绝',
      earlySubmit.ok === false,
      { ok: earlySubmit.ok, missingKeys: earlySubmit.missingKeys },
      { ok: false },
      'P0'
    );

    // B: 反例——① 无界开放否定判定为不安全（isSafe=false）；② 不等价公式 wrong_exists_not_paid 遇取消单产生误判反例；交接必拒
    runtime.recordPrediction(manifest.fiveStepLoop.prediction.choices[0].id);
    const unsafeRes = await tool.runAction('set_formula', { formulaId: 'unsafe_open_negation' });
    await tool.runAction('add_counterexample_order', { coopId: 'COOP_A', status: 'Cancelled', amount: 50 });
    const inequivRes = await tool.runAction('set_formula', { formulaId: 'wrong_exists_not_paid' });
    runtime.recordBusinessImpact('缺少 Cooperative(t) 值域限定的开放否定是不安全的；给 COOP_A 加取消单后 ∃(Status≠Paid) 误报 COOP_A，证伪了与 ¬∃Paid 的等价性。');
    const submitOnErr = runtime.submitDeliverable('停留在不安全/不等价错误表达式时尝试交接');

    rep.check(
      'E07-ERR-01',
      '无界否定判不安全（isSafe=false）、不等价公式给 COOP_A 取消单后误报 COOP_A（falsePositives 含 COOP_A），且错例态交接必拒',
      unsafeRes?.isSafe === false && inequivRes?.ok === false && (inequivRes?.falsePositives || []).includes('COOP_A') && submitOnErr.ok === false,
      { unsafeIsSafe: unsafeRes?.isSafe, inequivOk: inequivRes?.ok, falsePositives: inequivRes?.falsePositives, submitOk: submitOnErr.ok, missingKeys: submitOnErr.missingKeys },
      { unsafeIsSafe: false, inequivOk: false, falsePositivesIncludes: 'COOP_A', submitOk: false },
      'P0'
    );

    // C: 修正为安全等价公式 safe_not_exists 并验证结果 = [COOP_C]，正式链交接通过
    const fixedRes = await tool.runAction('set_formula', { formulaId: 'safe_not_exists' });
    const submitAfterFix = runtime.submitDeliverable('已完成安全性修复与取消单反例证伪，安全公式精确返回 [COOP_C]。');
    rep.check(
      'E07-FIX-01',
      '修正为安全公式 safe_not_exists 后 isSafe=true、结果严格等于 [COOP_C]，且正式链写入证据成功交接',
      fixedRes?.ok === true && fixedRes?.isSafe === true && JSON.stringify(fixedRes?.resultIds) === '["COOP_C"]' && submitAfterFix.ok === true,
      { ok: fixedRes?.ok, isSafe: fixedRes?.isSafe, resultIds: fixedRes?.resultIds, submitOk: submitAfterFix.ok, missingKeys: submitAfterFix.missingKeys || [], evidenceKeys: Object.keys(runtime.getState().evidence) },
      { ok: true, isSafe: true, resultIds: ['COOP_C'], submitOk: true },
      'P0'
    );

    // D: 数据变化独立重算——给 COOP_C 新增一笔 Paid 订单后，独立期望安全公式结果变为空集 []！
    const dynRes = await tool.runAction('add_counterexample_order', { coopId: 'COOP_C', status: 'Paid', amount: 88 });
    rep.check(
      'E07-DYN-01',
      '向数据集给 COOP_C 写入已支付订单后，安全公式实时重算为空集 []',
      dynRes?.ok === true && Array.isArray(dynRes?.resultIds) && dynRes.resultIds.length === 0,
      { resultIds: dynRes?.resultIds, referenceIds: dynRes?.referenceIds },
      { resultIds: [] },
      'P1'
    );

    // E: 导出核对
    inspectExportQuality(rep, 'E07', runtime, handoffDesk, ['E07', 'e07_core_calculus']);
  } finally {
    ctx.cleanup();
  }
  return rep;
}

/* ============================================================================
 * E08：识别实例与库，在错误上下文定位失败，切换后正确只读查询
 * ========================================================================== */
async function verifyE08() {
  const rep = createLessonReport('E08', 'SQL Server 实例与对象诊断 · 恭喜你，连错库了', 'db.instance-diag');
  const ctx = await mountOfficialLessonChain('E08', 'chen');
  try {
    const { runtime, tool, handoffDesk, manifest } = ctx;

    // A: 初始挂载交接必拒
    const earlySubmit = runtime.submitDeliverable('未操作直接交接');
    rep.check(
      'E08-INIT-01',
      '初始挂载未完成实例诊断与切库修复时交接必须被拒绝',
      earlySubmit.ok === false,
      { ok: earlySubmit.ok, missingKeys: earlySubmit.missingKeys },
      { ok: false },
      'P0'
    );

    // B: 错误上下文复现——停留在 master 系统库执行定位/建表或查询 dbo.Product 必须报错，且交接必拒
    runtime.recordPrediction(manifest.fiveStepLoop.prediction.choices[0].id);
    const wrongCtxRes = await tool.runAction('diagnose', {
      serviceRunning: true,
      instanceName: 'LAB-HOST\\XN_DEV_01',
      currentDb: 'master',
      queryAction: 'CREATE_TABLE',
      sql: 'SELECT * FROM dbo.Product;',
    });
    runtime.recordBusinessImpact('新建查询默认落在系统库 master 导致对象名无效 Msg 208 且严禁在 master 建表；切换至 XiangNong_Try 后只读查询 dbo.Product 成功。');
    const submitOnErr = runtime.submitDeliverable('停留在 master 错误上下文未切换时尝试交接');
    rep.check(
      'E08-ERR-01',
      '错误上下文（master 系统库）触发拦截且交接必须被拒绝',
      wrongCtxRes?.ok === false && submitOnErr.ok === false,
      { wrongCtxOk: wrongCtxRes?.ok, issues: wrongCtxRes?.issues?.map((i) => i.code), submitOk: submitOnErr.ok, missingKeys: submitOnErr.missingKeys },
      { wrongCtxOk: false, submitOk: false },
      'P0'
    );

    // C: 切换正确上下文（LAB-HOST\XN_DEV_01 + XiangNong_Try + 只读查询）后诊断通过并成功交接
    const fixedCtxRes = await tool.runAction('diagnose', {
      serviceRunning: true,
      instanceName: 'LAB-HOST\\XN_DEV_01',
      currentDb: 'XiangNong_Try',
      queryAction: 'SELECT_READONLY',
      sql: 'USE XiangNong_Try; SELECT * FROM dbo.Product;',
    });
    const submitAfterFix = runtime.submitDeliverable('已完成实例与库上下文排错，切入 XiangNong_Try 只读核验通过（教学模拟，隔离实库待验证）。');
    rep.check(
      'E08-FIX-01',
      '切换至 LAB-HOST\\XN_DEV_01 / XiangNong_Try 执行只读查询通过，且正式链写入 e08_core_diag 与 e08_context_error_fix 成功交接',
      fixedCtxRes?.ok === true && submitAfterFix.ok === true,
      {
        fixedOk: fixedCtxRes?.ok,
        issues: fixedCtxRes?.issues,
        submitOk: submitAfterFix.ok,
        missingKeys: submitAfterFix.missingKeys || [],
        evidenceKeys: Object.keys(runtime.getState().evidence),
      },
      { fixedOk: true, submitOk: true, requiredEvidence: manifest.fiveStepLoop.deliverable.requiredEvidenceKeys },
      'P0'
    );

    // D: 数据/环境变化重算——① 切换到保护库 XiangNong_Lab 尝试写入被拒；② 关闭实例服务 serviceRunning=false 被拒
    const protRes = await tool.runAction('diagnose', {
      serviceRunning: true,
      instanceName: 'LAB-HOST\\XN_DEV_01',
      currentDb: 'XiangNong_Lab',
      queryAction: 'CREATE_TABLE',
    });
    const stoppedRes = await tool.runAction('diagnose', {
      serviceRunning: false,
      instanceName: 'LAB-HOST\\XN_DEV_01',
      currentDb: 'XiangNong_Try',
      queryAction: 'SELECT_READONLY',
    });
    rep.check(
      'E08-DYN-01',
      '改变环境输入后动态重算：保护库 XiangNong_Lab 写入拦截 + 实例服务停止（ERR_SERVICE_STOPPED）拦截',
      protRes?.ok === false && stoppedRes?.ok === false,
      { protOk: protRes?.ok, protIssues: protRes?.issues?.map((i) => i.code), stoppedOk: stoppedRes?.ok, stoppedIssues: stoppedRes?.issues?.map((i) => i.code) },
      { protOk: false, stoppedOk: false },
      'P1'
    );

    // E: 导出核对（严禁将教学模拟标成 SQL Server 实测）
    inspectExportQuality(rep, 'E08', runtime, handoffDesk, ['E08', 'e08_core_diag']);
  } finally {
    ctx.cleanup();
  }
  return rep;
}

const RUNNERS = [verifyE01, verifyE02, verifyE03, verifyE04, verifyE05, verifyE06, verifyE07, verifyE08];
const results = [];

for (const fn of RUNNERS) {
  const res = await fn();
  results.push(res);
}

const totalPassed = results.reduce((s, r) => s + r.passed, 0);
const totalFailed = results.reduce((s, r) => s + r.failed, 0);
const passedLessons = results.filter((r) => r.failed === 0).length;

const summary = {
  executedAt: new Date().toISOString(),
  nodeVersion: process.version,
  scope: 'E01-E08',
  lessonsPassed: `${passedLessons}/${results.length}`,
  checksPassed: `${totalPassed}/${totalPassed + totalFailed}`,
  results,
};

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(summary, null, 2));
} else {
  console.log(`=== AG14-R2 Independent Formal-Chain Verification (E01–E08) ===`);
  console.log(`Node: ${process.version} | Lessons PASS: ${passedLessons}/${results.length} | Checks PASS: ${totalPassed}/${totalPassed + totalFailed}\n`);
  for (const r of results) {
    console.log(`[${r.failed === 0 ? 'PASS' : 'FAIL'}] ${r.episodeId} (${r.primaryToolId}) — ${r.passed}/${r.passed + r.failed}`);
    for (const c of r.checks) {
      if (!c.ok) {
        console.log(`  ✗ ${c.id}: ${c.desc}`);
        console.log(`      actual:   ${JSON.stringify(c.actual)}`);
        console.log(`      expected: ${JSON.stringify(c.expected)}`);
      }
    }
  }
}

process.exit(totalFailed === 0 ? 0 : 1);
