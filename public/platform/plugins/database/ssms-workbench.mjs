/**
 * 星火数科数据库篇 · AG14 可复用 SSMS 工作台组件（db.ssms · R2 升级版）
 * 供 E08–E24 与 E24 迁移后共同复用：
 * - 统一初始化契约（R2-01）：同时支持 initSql / seedSql / bootstrapSql / databaseName / initialDb / primaryDbName / peerDbName /
 *   scripts / sqlTemplates / presets / presetScripts / presetCases 与 startBlank: true（E10 等空白建库课严禁预灌表）；
 *   防重开窗口重复灌库，续讲保留进度，初始化失败显式报错不静默吞错。
 * - 完整回调与证据链（R2-02）：所有执行/预览/计划/复跑回调统一携带 toolId / action / sql / db / results / rows(对象数组) /
 *   columns / errors / rowsAffected / tranCount / catalog / sandboxSnapshot / payload，供 lesson-runtime.js 转发给单课 lab-logic.js 真实判定；
 *   onResult 与 onComputeResult 同引用去重，防止双触发。
 * - 受控实库适配与诚实标识（R2-05）：绝不把沙盒或离线替身标为“SQL Server 实测”；F8 暂停拦截新提交、放行在途 SQL 并在恢复时同步。
 */

import {
  DB_TOOL_IDS,
  EXECUTION_CATEGORIES,
  describeExecutionCategory,
  withExecutionEnvelope,
} from './modes.mjs';
import { createSqlSandbox } from './sql-sandbox.mjs';

function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function sqlLit(v) {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'NULL';
  return `'${String(v).replaceAll("'", "''")}'`;
}

function ensureCssLoaded() {
  if (typeof document === 'undefined') return;
  const id = 'ag14-ssms-workbench-css';
  if (document.getElementById(id)) return;
  const link = document.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  link.href = new URL('./ssms-workbench.css', import.meta.url).href;
  document.head.appendChild(link);
}

const DEFAULT_VIRTUAL_DEVICES = Object.freeze([
  {
    folder: 'V:\\星火实训\\Backup\\',
    label: '模拟盘 V:\\星火实训\\Backup（虚拟练习目录）',
    files: [
      { name: 'XN_Lab_Full.bak', type: 'FULL', size: '2.4 MB', modified: '2026-12-16 14:10:00', isVirtual: true },
      { name: 'XN_Lab_Diff.bak', type: 'DIFF', size: '512 KB', modified: '2026-12-16 14:22:00', isVirtual: true },
      { name: 'XN_Lab_Log.trn', type: 'LOG', size: '184 KB', modified: '2026-12-16 14:35:00', isVirtual: true },
    ],
  },
  {
    folder: 'V:\\星火实训\\Backup\\XN24_S1\\',
    label: '独立空间子目录 XN24_S1',
    files: [
      { name: 'XN24_S1_Full.bak', type: 'FULL', size: '2.5 MB', modified: '2026-12-16 14:40:00', isVirtual: true },
    ],
  },
]);

/**
 * 将 SQL 结果集首表转为对象数组 [{ Col: Val }]，便于单课 lab-logic.js 直接按列名校验
 */
export function resultSetToRowObjects(rs) {
  if (!rs || !Array.isArray(rs.columns) || !Array.isArray(rs.rows)) return [];
  return rs.rows.map((row) => {
    const obj = {};
    for (let i = 0; i < rs.columns.length; i += 1) {
      obj[rs.columns[i]] = row[i] === undefined ? null : row[i];
    }
    return obj;
  });
}

/**
 * 统一解析课程 manifest.lab.config 中的初始化参数（兼容 initSql / seedSql / bootstrapSql / 结构化初始数据 / startBlank）
 */
export function resolveSsmsBootstrapConfig(config = {}, ctx = {}) {
  const cfg = config || {};
  const initialDb = String(
    cfg.initialDb || cfg.databaseName || cfg.primaryDbName || 'XN_Lab_Sandbox',
  ).trim() || 'XN_Lab_Sandbox';
  const peerDbName = cfg.peerDbName ? String(cfg.peerDbName).trim() : '';
  const startBlank = Boolean(cfg.startBlank);

  let bootstrapSql = '';
  let bootstrapSource = startBlank ? 'startBlank' : 'none';

  if (!startBlank) {
    const rawSql = cfg.initSql ?? cfg.seedSql ?? cfg.bootstrapSql ?? null;
    if (Array.isArray(rawSql)) {
      bootstrapSql = rawSql.filter(Boolean).join('\n');
      bootstrapSource = cfg.initSql ? 'initSql' : cfg.seedSql ? 'seedSql' : 'bootstrapSql';
    } else if (typeof rawSql === 'string' && rawSql.trim()) {
      bootstrapSql = rawSql.trim();
      bootstrapSource = cfg.initSql ? 'initSql' : cfg.seedSql ? 'seedSql' : 'bootstrapSql';
    } else if (typeof ctx.labLogic?.getInitialSeedSql === 'function') {
      const dynamicSql = ctx.labLogic.getInitialSeedSql();
      if (typeof dynamicSql === 'string' && dynamicSql.trim()) {
        bootstrapSql = dynamicSql.trim();
        bootstrapSource = 'labLogic.getInitialSeedSql';
      }
    } else {
      // 兼容结构化基线配置（如 E09 initialProduct/initialCustomers/initialOrders，E12 initialProducts）
      const synthLines = [];
      if (cfg.initialProduct && Array.isArray(cfg.initialCustomers)) {
        synthLines.push(
          'CREATE TABLE Customer (CustomerID VARCHAR(16) PRIMARY KEY, CustomerName NVARCHAR(60) NOT NULL);',
          'CREATE TABLE Product (ProductID VARCHAR(16) PRIMARY KEY, ProductName NVARCHAR(60) NOT NULL, Stock INT NOT NULL CHECK (Stock >= 0));',
          'CREATE TABLE Orders (OrderID INT PRIMARY KEY, CustomerID VARCHAR(16) NOT NULL REFERENCES Customer(CustomerID));',
        );
        for (const c of cfg.initialCustomers) {
          synthLines.push(`INSERT INTO Customer (CustomerID, CustomerName) VALUES (${sqlLit(c.CustomerID)}, ${sqlLit(c.CustomerName || c.Name || c.CustomerID)});`);
        }
        const p = cfg.initialProduct;
        synthLines.push(`INSERT INTO Product (ProductID, ProductName, Stock) VALUES (${sqlLit(p.ProductID)}, ${sqlLit(p.ProductName)}, ${Number(p.Stock ?? 0)});`);
        for (const o of cfg.initialOrders || []) {
          synthLines.push(`INSERT INTO Orders (OrderID, CustomerID) VALUES (${Number(o.OrderID)}, ${sqlLit(o.CustomerID)});`);
        }
        bootstrapSource = 'structured.initialProduct';
      } else if (Array.isArray(cfg.initialProducts) && cfg.initialProducts.length > 0) {
        synthLines.push(
          'CREATE TABLE Product (ProductID VARCHAR(16) PRIMARY KEY, ProductName NVARCHAR(60) NOT NULL, Price DECIMAL(10,2) NOT NULL CHECK (Price >= 0));',
        );
        for (const p of cfg.initialProducts) {
          synthLines.push(`INSERT INTO Product (ProductID, ProductName, Price) VALUES (${sqlLit(p.ProductID)}, ${sqlLit(p.ProductName)}, ${Number(p.Price ?? p.UnitPrice ?? 0)});`);
        }
        bootstrapSource = 'structured.initialProducts';
      }
      if (synthLines.length > 0) {
        bootstrapSql = synthLines.join('\n');
      }
    }
  }

  // 统一提取课程预设脚本/模板（仅加载到下拉列表或编辑器，绝不自动替学生提交！）
  const presets = [];
  const rawCollections = [
    ...(Array.isArray(cfg.scripts) ? cfg.scripts : []),
    ...(Array.isArray(cfg.sqlTemplates) ? cfg.sqlTemplates : []),
    ...(Array.isArray(cfg.presets) ? cfg.presets : []),
    ...(Array.isArray(cfg.presetScripts) ? cfg.presetScripts : []),
    ...(Array.isArray(cfg.presetCases) ? cfg.presetCases : []),
  ];
  for (let i = 0; i < rawCollections.length; i += 1) {
    const item = rawCollections[i];
    if (!item || typeof item !== 'object') continue;
    const sql = item.sql ?? item.body ?? item.code ?? '';
    if (!sql && !item.title && !item.label) continue;
    presets.push({
      id: item.id || `preset-${i + 1}`,
      title: item.title || item.label || item.name || `脚本 ${i + 1}`,
      sql: String(sql),
      env: item.env || '',
    });
  }

  return { initialDb, peerDbName, startBlank, bootstrapSql, bootstrapSource, presets };
}

export function mountSsmsWorkbench(container, ctx = {}) {
  const config = ctx.config || ctx.manifest?.lab?.config || {};
  const bus = ctx.bus || null;
  const runMode = ctx.runMode === 'real' ? 'real' : 'simulation';
  const bootstrap = resolveSsmsBootstrapConfig(config, ctx);
  const initialDb = bootstrap.initialDb;
  const isBrowser = typeof document !== 'undefined' && container && typeof container.appendChild === 'function';

  if (isBrowser) ensureCssLoaded();

  let sandbox = ctx.sqlSandbox || null;
  const ownsSandbox = !ctx.sqlSandbox;
  let sandboxReadyPromise = null;
  let paused = Boolean(ctx.paused);
  let destroyed = false;
  let inFlightCount = 0;
  let pendingSyncResult = null;
  let seq = 1;

  // 若配置提供了显式 scripts 则建成多标签；否则新建默认查询标签，并将 presets 放入工具栏快捷载入下拉框
  const initialTabs = Array.isArray(config.scripts) && config.scripts.length
    ? config.scripts.map((s, idx) => ({
        id: s.id || `tab-${idx + 1}`,
        title: s.title || s.name || `SQLQuery${idx + 1}.sql`,
        sql: s.sql || s.body || '',
        result: null,
        impact: null,
        plan: null,
        activePane: 'results',
      }))
    : [
        {
          id: 'tab-1',
          title: config.defaultTabTitle || 'SQLQuery1.sql',
          sql: config.defaultSql || (bootstrap.startBlank
            ? `-- 当前为空白独立练习库（${initialDb}），请按实验要求编写 CREATE TABLE / INSERT 语句并按 F5 执行\n`
            : `-- 已就绪：${initialDb}（可从上方「预设脚本」载入或手写 SQL，按 F5 执行）\nSELECT DB_NAME() AS CurrentDatabase;`),
          result: null,
          impact: null,
          plan: null,
          activePane: 'results',
        },
      ];

  const hasLiveExecutor = runMode === 'real' && typeof ctx.executeRemoteSql === 'function';

  const state = {
    runMode,
    hasLiveExecutor,
    executionCategory: hasLiveExecutor
      ? EXECUTION_CATEGORIES.SQLSERVER_LIVE
      : (runMode === 'real' ? EXECUTION_CATEGORIES.TEACHING_SIMULATION : EXECUTION_CATEGORIES.SANDBOX_COMPUTE),
    currentDb: initialDb,
    peerDbName: bootstrap.peerDbName,
    startBlank: bootstrap.startBlank,
    bootstrapSource: bootstrap.bootstrapSource,
    initStatus: 'pending', // 'pending' | 'ready' | 'restored' | 'blank' | 'failed'
    initError: null,
    presets: bootstrap.presets,
    catalog: { currentDb: initialDb, databases: [] },
    lastSnapshot: null,
    tabs: initialTabs,
    activeTabId: initialTabs[0].id,
    codeScale: 1,
    oeWidthPct: 25,
    resHeightPct: 46,
    expandedNodes: { server: true, databases: true, [initialDb]: true },
    deviceModal: {
      open: false,
      step: 'source', // 'source' | 'devices' | 'locate'
      folders: Array.isArray(config.virtualDevices) ? config.virtualDevices : DEFAULT_VIRTUAL_DEVICES,
      selectedFolderIdx: 0,
      selectedFile: null,
      chosenDevices: [],
    },
  };

  function getSavedSnapshotFromContext() {
    if (ctx.initialState?.__sandboxSnapshot?.dbScripts) return ctx.initialState.__sandboxSnapshot;
    const rtState = typeof ctx.runtime?.getState === 'function' ? ctx.runtime.getState() : null;
    if (rtState?.labState?.__sandboxSnapshot?.dbScripts) return rtState.labState.__sandboxSnapshot;
    return null;
  }

  async function ensureSandbox() {
    if (sandbox && state.initStatus !== 'pending') return sandbox;
    if (!sandboxReadyPromise) {
      sandboxReadyPromise = (async () => {
        const sb = sandbox || (await createSqlSandbox({ initialDb }));
        sandbox = sb;

        // 创建空白对端验证库（如 E10 的 XN_E10_ENV_B），但不自动灌入表
        if (bootstrap.peerDbName && !sb.listDatabases().some((d) => d.toLowerCase() === bootstrap.peerDbName.toLowerCase())) {
          sb.execute(`CREATE DATABASE [${bootstrap.peerDbName}];`);
          sb.switchDatabase(initialDb);
        }

        // 1. 若有续讲/重开窗口保存的快照，优先恢复快照（防重开窗口覆盖学生进度）
        const savedSnap = getSavedSnapshotFromContext();
        if (savedSnap && !sb.hasUserObjects(initialDb)) {
          sb.importSnapshot(savedSnap);
          state.initStatus = 'restored';
          state.initError = null;
        } else if (sb.hasUserObjects(initialDb)) {
          // 2. 外部传入或已初始化过的沙盒，防重复灌库
          state.initStatus = 'ready';
          state.initError = null;
        } else if (bootstrap.startBlank) {
          // 3. 空白建库实验（如 E10）严格保持空库
          state.initStatus = 'blank';
          state.initError = null;
        } else if (bootstrap.bootstrapSql) {
          // 4. 首次初始化课程数据表，失败必须显式报告，绝不静默吞错！
          const initRes = sb.execute(bootstrap.bootstrapSql, { db: initialDb });
          if (!initRes.ok) {
            state.initStatus = 'failed';
            state.initError = initRes.errors || [{ code: 'INIT_SQL_FAILED', message: '课程初始化 SQL 执行失败。' }];
            const tab = getActiveTab();
            if (tab) {
              tab.result = initRes;
              tab.activePane = 'messages';
            }
          } else {
            state.initStatus = 'ready';
            state.initError = null;
          }
        } else {
          state.initStatus = 'blank';
          state.initError = null;
        }

        state.catalog = sb.getCatalog();
        state.currentDb = sb.currentDb;
        state.lastSnapshot = sb.exportSnapshot();
        if (isBrowser && !destroyed) render();
        return sb;
      })();
    }
    return sandboxReadyPromise;
  }

  function getActiveTab() {
    return state.tabs.find((t) => t.id === state.activeTabId) || state.tabs[0];
  }

  function buildEnrichedResult(action, rawResult, extra = {}) {
    const firstRs = Array.isArray(rawResult?.results) && rawResult.results.length > 0 ? rawResult.results[0] : null;
    const columns = firstRs?.columns ? [...firstRs.columns] : [];
    const rowArrays = firstRs?.rows ? firstRs.rows.map((r) => [...r]) : [];
    const rows = firstRs ? resultSetToRowObjects(firstRs) : [];
    const enriched = {
      ...rawResult,
      toolId: DB_TOOL_IDS.SSMS,
      action,
      sql: extra.sql !== undefined ? extra.sql : (rawResult?.sql ?? ''),
      db: rawResult?.db || state.currentDb,
      columns,
      rows,
      rowArrays,
      results: Array.isArray(rawResult?.results) ? rawResult.results : [],
      resultSets: Array.isArray(rawResult?.results) ? rawResult.results : [],
      errors: Array.isArray(rawResult?.errors) ? rawResult.errors : [],
      catalog: state.catalog,
      initStatus: state.initStatus,
      initError: state.initError,
      sandboxSnapshot: state.lastSnapshot,
      input: extra.input || (extra.sql !== undefined ? { sql: extra.sql } : {}),
    };
    enriched.payload = {
      toolId: enriched.toolId,
      action: enriched.action,
      sql: enriched.sql,
      db: enriched.db,
      ok: Boolean(enriched.ok),
      columns: enriched.columns,
      rows: enriched.rows,
      results: enriched.results,
      errors: enriched.errors,
      rowsAffected: enriched.rowsAffected ?? 0,
      tranCount: enriched.tranCount ?? 0,
    };
    return enriched;
  }

  function emitLabResult(action, enrichedResult) {
    if (bus && typeof bus.emit === 'function') {
      bus.emit('lab:compute-result', { toolId: DB_TOOL_IDS.SSMS, action, result: enrichedResult });
    }
    // 兼容 onResult 与 onComputeResult，若两者为同一函数引用仅触发一次，避免事件重复写入
    const primaryCb = typeof ctx.onResult === 'function' ? ctx.onResult : null;
    const secondaryCb = typeof ctx.onComputeResult === 'function' ? ctx.onComputeResult : null;
    if (primaryCb) primaryCb(enrichedResult);
    if (secondaryCb && secondaryCb !== primaryCb) secondaryCb(enrichedResult);
  }

  async function executeSql(sqlText, opts = {}) {
    if (paused) {
      const blocked = buildEnrichedResult('execute', withExecutionEnvelope({
        ok: false,
        paused: true,
        errors: [{ code: 'PAUSED_REJECT_NEW', message: '课堂已暂停（F8）：当前拒绝提交新的 SQL，请恢复授课后再执行。' }],
        messages: [{ kind: 'error', text: '课堂已暂停（F8）：已拦截新的 SQL 提交。' }],
      }, state.executionCategory), { sql: sqlText, input: opts });
      const tab = getActiveTab();
      if (tab) {
        tab.result = blocked;
        tab.activePane = 'messages';
      }
      if (isBrowser && !destroyed) render();
      return blocked;
    }

    inFlightCount += 1;
    try {
      let res;
      if (state.runMode === 'real') {
        if (typeof ctx.executeRemoteSql === 'function') {
          res = await ctx.executeRemoteSql({
            episodeId: ctx.episodeId || '',
            sql: sqlText,
            db: opts.db || state.currentDb,
            paused,
          });
        } else {
          // R2-05 铁律：无受控后端执行器时诚实报错，绝不悄悄跑沙盒并标成 SQL Server 实测！
          res = withExecutionEnvelope({
            ok: false,
            code: 'LIVE_SQL_NOT_CONNECTED',
            errors: [{ code: 'LIVE_SQL_NOT_CONNECTED', message: '真实数据库执行器未配置或不可用：如需继续上课，请由教师明确切换至「模拟数据库（沙盒实算）」。' }],
            messages: [{ kind: 'error', text: '真实数据库未接入（绝不将沙盒结果伪装为 SQL Server 实测）。' }],
          }, EXECUTION_CATEGORIES.TEACHING_SIMULATION);
        }
      } else {
        const sb = await ensureSandbox();
        res = sb.execute(sqlText, { db: opts.db || state.currentDb });
        state.catalog = sb.getCatalog();
        state.currentDb = sb.currentDb;
        state.lastSnapshot = sb.exportSnapshot();
      }

      const enriched = buildEnrichedResult('execute', res, { sql: sqlText, input: { ...opts, sql: sqlText } });

      if (paused) {
        // 已提交 SQL 完成后若此时处于 F8 暂停，暂存结果并在恢复时同步
        pendingSyncResult = { action: 'execute', res: enriched };
      } else {
        const tab = getActiveTab();
        if (tab) {
          tab.result = enriched;
          tab.activePane = enriched.ok && enriched.results?.length ? 'results' : 'messages';
        }
        emitLabResult('execute', enriched);
        if (isBrowser && !destroyed) render();
      }
      return enriched;
    } finally {
      inFlightCount = Math.max(0, inFlightCount - 1);
    }
  }

  async function runAction(action, input = {}) {
    if (destroyed) {
      return withExecutionEnvelope({ ok: false, errors: [{ code: 'DISPOSED', message: '工作台已销毁。' }] }, state.executionCategory);
    }
    const tab = getActiveTab();
    const sqlText = input.sql !== undefined ? String(input.sql) : (tab?.sql || '');

    if (action === 'execute' || action === 'run_sql') {
      if (tab && input.sql !== undefined) tab.sql = sqlText;
      return executeSql(sqlText, input);
    }
    if (action === 'check_syntax') {
      const sb = await ensureSandbox();
      const res = buildEnrichedResult('check_syntax', sb.checkSyntax(sqlText), { sql: sqlText, input });
      if (tab) {
        tab.result = {
          ...res,
          results: [],
          messages: res.ok
            ? [{ kind: 'info', text: res.message }]
            : res.errors.map((e) => ({ kind: 'error', text: e.message })),
        };
        tab.activePane = 'messages';
      }
      emitLabResult('check_syntax', res);
      if (isBrowser && !destroyed) render();
      return res;
    }
    if (action === 'preview_impact') {
      const sb = await ensureSandbox();
      const res = buildEnrichedResult('preview_impact', sb.previewImpact(sqlText), { sql: sqlText, input });
      if (tab) {
        tab.impact = res;
        tab.activePane = 'impact';
      }
      emitLabResult('preview_impact', res);
      if (isBrowser && !destroyed) render();
      return res;
    }
    if (action === 'explain_plan') {
      const sb = await ensureSandbox();
      const res = buildEnrichedResult('explain_plan', sb.explainPlan(sqlText), { sql: sqlText, input });
      if (tab) {
        tab.plan = res;
        tab.activePane = 'plan';
      }
      emitLabResult('explain_plan', res);
      if (isBrowser && !destroyed) render();
      return res;
    }
    if (action === 'export_script') {
      const sb = await ensureSandbox();
      const script = sb.exportSchemaScript(input.db || state.currentDb);
      const res = buildEnrichedResult('export_script', withExecutionEnvelope({ ok: true, db: input.db || state.currentDb, script }, EXECUTION_CATEGORIES.SANDBOX_COMPUTE), { sql: script, input });
      emitLabResult('export_script', res);
      return res;
    }
    if (action === 'replay_fresh_db') {
      const sb = await ensureSandbox();
      const res = buildEnrichedResult('replay_fresh_db', sb.replayInFreshDatabase(input.sourceDb || state.currentDb, input.targetDb, input.script), { sql: input.script || '', input });
      state.catalog = sb.getCatalog();
      state.lastSnapshot = sb.exportSnapshot();
      emitLabResult('replay_fresh_db', res);
      if (isBrowser && !destroyed) render();
      return res;
    }
    if (action === 'reset_sandbox' || action === 'load_dataset') {
      const sb = await ensureSandbox();
      const targetDb = input.db || initialDb;
      const seed = input.initSql ?? input.seedSql ?? (action === 'reset_sandbox' && !bootstrap.startBlank ? bootstrap.bootstrapSql : '');
      const raw = sb.resetDatabase(targetDb, seed);
      state.catalog = sb.getCatalog();
      state.currentDb = sb.currentDb;
      state.lastSnapshot = sb.exportSnapshot();
      state.initStatus = raw.ok ? (seed ? 'ready' : 'blank') : 'failed';
      state.initError = raw.ok ? null : raw.errors;
      const res = buildEnrichedResult(action, raw, { sql: seed, input });
      emitLabResult(action, res);
      if (isBrowser && !destroyed) render();
      return res;
    }
    if (action === 'switch_db') {
      const sb = await ensureSandbox();
      const res = buildEnrichedResult('switch_db', sb.switchDatabase(input.db), { sql: `USE [${input.db}];`, input });
      state.currentDb = sb.currentDb;
      state.catalog = sb.getCatalog();
      if (isBrowser && !destroyed) render();
      return res;
    }
    if (action === 'open_device_locator') {
      state.deviceModal.open = true;
      state.deviceModal.step = input.step || 'source';
      if (isBrowser && !destroyed) render();
      return withExecutionEnvelope({ ok: true, modalOpen: true }, state.executionCategory);
    }
    return withExecutionEnvelope({ ok: false, errors: [{ code: 'UNKNOWN_ACTION', message: `未知 SSMS 动作：${action}` }] }, state.executionCategory);
  }

  function setPaused(nextPaused) {
    paused = Boolean(nextPaused);
    if (!paused && pendingSyncResult) {
      const { action, res } = pendingSyncResult;
      pendingSyncResult = null;
      const tab = getActiveTab();
      if (tab) {
        tab.result = res;
        tab.activePane = res.ok && res.results?.length ? 'results' : 'messages';
      }
      emitLabResult(action, res);
    }
    if (isBrowser && !destroyed) render();
  }

  function getState() {
    return {
      runMode: state.runMode,
      executionCategory: state.executionCategory,
      currentDb: state.currentDb,
      startBlank: state.startBlank,
      bootstrapSource: state.bootstrapSource,
      initStatus: state.initStatus,
      initError: state.initError,
      paused,
      inFlightCount,
      tabCount: state.tabs.length,
      activeTabId: state.activeTabId,
      catalog: state.catalog,
      chosenDevices: [...state.deviceModal.chosenDevices],
      __sandboxSnapshot: state.lastSnapshot,
    };
  }

  // -------------------- 浏览器 DOM 渲染与交互 --------------------
  const rootEl = isBrowser ? document.createElement('div') : null;
  const cleanups = [];

  if (isBrowser) {
    rootEl.className = 'ag14-ssms';
    container.innerHTML = '';
    container.appendChild(rootEl);

    if (bus && typeof bus.on === 'function') {
      const offPause = bus.on('teacher:pause-changed', (p) => setPaused(Boolean(p?.paused)));
      const offUnload = bus.on('lesson:unloading', () => destroy());
      if (typeof offPause === 'function') cleanups.push(offPause);
      if (typeof offUnload === 'function') cleanups.push(offUnload);
    }

    const onClick = async (ev) => {
      const btn = ev.target.closest('[data-act]');
      if (!btn) return;
      const act = btn.dataset.act;
      const val = btn.dataset.val || '';
      const tab = getActiveTab();

      if (act === 'execute') await runAction('execute');
      else if (act === 'syntax') await runAction('check_syntax');
      else if (act === 'impact') await runAction('preview_impact');
      else if (act === 'plan') await runAction('explain_plan');
      else if (act === 'export-script') {
        const exp = await runAction('export_script', { db: state.currentDb });
        if (tab && exp.ok) {
          tab.result = {
            ...exp,
            results: [],
            messages: [{ kind: 'info', text: `已导出 ${exp.db} 建表与数据脚本（共 ${exp.script.length} 字符）：\n${exp.script}` }],
          };
          tab.activePane = 'messages';
          render();
        }
      } else if (act === 'replay-fresh') {
        const exp = await runAction('export_script', { db: state.currentDb });
        const rep = await runAction('replay_fresh_db', {
          sourceDb: state.currentDb,
          targetDb: state.peerDbName || `${state.currentDb}_Replay`,
          script: exp.script,
        });
        if (tab) {
          tab.result = {
            ...rep,
            results: [],
            messages: [
              { kind: rep.ok ? 'info' : 'error', text: rep.summary || rep.errors?.[0]?.message || '复跑完成。' },
            ],
          };
          tab.activePane = 'messages';
          render();
        }
      } else if (act === 'new-tab') {
        seq += 1;
        const nt = { id: `tab-${seq}`, title: `SQLQuery${seq}.sql`, sql: '', result: null, impact: null, plan: null, activePane: 'results' };
        state.tabs.push(nt);
        state.activeTabId = nt.id;
        render();
      } else if (act === 'pick-tab') {
        state.activeTabId = val;
        render();
      } else if (act === 'res-pane') {
        if (tab) tab.activePane = val;
        render();
      } else if (act === 'zoom-in') {
        state.codeScale = Math.min(1.65, Math.round((state.codeScale + 0.1) * 100) / 100);
        render();
      } else if (act === 'zoom-out') {
        state.codeScale = Math.max(0.8, Math.round((state.codeScale - 0.1) * 100) / 100);
        render();
      } else if (act === 'refresh-oe') {
        const sb = await ensureSandbox();
        state.catalog = sb.getCatalog();
        render();
      } else if (act === 'toggle-oe') {
        state.expandedNodes[val] = !state.expandedNodes[val];
        render();
      } else if (act === 'select-top') {
        const [dbName, tblName] = val.split('.');
        if (tab) tab.sql = `SELECT TOP (1000) * FROM [${tblName}];`;
        await runAction('execute', { db: dbName });
      } else if (act === 'open-device') {
        state.deviceModal.open = true;
        state.deviceModal.step = 'source';
        render();
      } else if (act === 'device-step') {
        state.deviceModal.step = val;
        render();
      } else if (act === 'device-folder') {
        state.deviceModal.selectedFolderIdx = Number(val) || 0;
        state.deviceModal.selectedFile = null;
        render();
      } else if (act === 'device-file') {
        state.deviceModal.selectedFile = val;
        render();
      } else if (act === 'device-confirm-file') {
        const folder = state.deviceModal.folders[state.deviceModal.selectedFolderIdx];
        if (folder && state.deviceModal.selectedFile) {
          const fullPath = folder.folder + state.deviceModal.selectedFile;
          if (!state.deviceModal.chosenDevices.includes(fullPath)) {
            state.deviceModal.chosenDevices.push(fullPath);
          }
          state.deviceModal.step = 'devices';
          render();
        }
      } else if (act === 'device-finish') {
        state.deviceModal.open = false;
        emitLabResult('device_selected', buildEnrichedResult('device_selected', withExecutionEnvelope({
          ok: true,
          devices: [...state.deviceModal.chosenDevices],
        }, EXECUTION_CATEGORIES.TEACHING_SIMULATION)));
        render();
      } else if (act === 'device-close') {
        state.deviceModal.open = false;
        render();
      }
    };

    const onChange = async (ev) => {
      if (ev.target.matches('[data-role="db-select"]')) {
        await runAction('switch_db', { db: ev.target.value });
      } else if (ev.target.matches('[data-role="preset-select"]')) {
        const preset = state.presets.find((p) => p.id === ev.target.value);
        const tab = getActiveTab();
        if (preset && tab) {
          tab.sql = preset.sql;
          render();
        }
      }
    };

    const onInput = (ev) => {
      if (ev.target.matches('.ag14-ssms-textarea')) {
        const tab = getActiveTab();
        if (tab) tab.sql = ev.target.value;
        const gutter = rootEl.querySelector('.ag14-ssms-gutter');
        if (gutter) {
          gutter.textContent = ev.target.value.split('\n').map((_, i) => i + 1).join('\n');
        }
      }
    };

    const onKeyDown = async (ev) => {
      if (ev.key === 'F5' && !ev.ctrlKey) {
        ev.preventDefault();
        await runAction('execute');
      } else if (ev.key === 'F5' && ev.ctrlKey) {
        ev.preventDefault();
        await runAction('check_syntax');
      }
    };

    const onPointerDown = (ev) => {
      const sash = ev.target.closest('[data-sash]');
      if (!sash) return;
      ev.preventDefault();
      const kind = sash.dataset.sash;
      const rect = rootEl.getBoundingClientRect();
      const onMove = (mEv) => {
        if (kind === 'v') {
          const pct = Math.max(15, Math.min(45, ((mEv.clientX - rect.left) / Math.max(300, rect.width)) * 100));
          state.oeWidthPct = Math.round(pct * 10) / 10;
          rootEl.style.setProperty('--ssms-oe-pct', `${state.oeWidthPct}%`);
        } else if (kind === 'h') {
          const mainEl = rootEl.querySelector('.ag14-ssms-main');
          const mRect = mainEl ? mainEl.getBoundingClientRect() : rect;
          const pct = Math.max(20, Math.min(75, ((mRect.bottom - mEv.clientY) / Math.max(200, mRect.height)) * 100));
          state.resHeightPct = Math.round(pct * 10) / 10;
          rootEl.style.setProperty('--ssms-res-pct', `${state.resHeightPct}%`);
        }
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    };

    rootEl.addEventListener('click', onClick);
    rootEl.addEventListener('change', onChange);
    rootEl.addEventListener('input', onInput);
    rootEl.addEventListener('keydown', onKeyDown);
    rootEl.addEventListener('pointerdown', onPointerDown);

    cleanups.push(() => {
      rootEl.removeEventListener('click', onClick);
      rootEl.removeEventListener('change', onChange);
      rootEl.removeEventListener('input', onInput);
      rootEl.removeEventListener('keydown', onKeyDown);
      rootEl.removeEventListener('pointerdown', onPointerDown);
    });

    render();
    ensureSandbox().catch((err) => {
      state.initStatus = 'failed';
      state.initError = [{ code: 'SANDBOX_BOOT_FAILED', message: String(err?.message || err) }];
      if (isBrowser && !destroyed) render();
    });
  }

  function renderObjectExplorer() {
    const dbs = state.catalog?.databases || [];
    const exp = state.expandedNodes;
    let html = `<div class="ag14-oe-node" data-act="toggle-oe" data-val="server">${exp.server ? '▾' : '▸'} 🖥 ${state.runMode === 'real' ? '本机 SQL Server（受控实库）' : 'SPARK-SANDBOX（内置 sql.js 沙盒）'}</div>`;
    if (exp.server) {
      html += `<div class="ag14-oe-node" style="padding-left:16px" data-act="toggle-oe" data-val="databases">${exp.databases ? '▾' : '▸'} 📁 数据库</div>`;
      if (exp.databases) {
        for (const db of dbs) {
          const isOpen = !!exp[db.name];
          const isActive = db.name === state.currentDb;
          html += `<div class="ag14-oe-node ${isActive ? 'is-active' : ''}" style="padding-left:28px" data-act="toggle-oe" data-val="${esc(db.name)}">
            ${isOpen ? '▾' : '▸'} 🗄 ${esc(db.name)}
            ${db.readOnly ? '<span class="ag14-oe-badge is-ro">只读</span>' : ''}
          </div>`;
          if (isOpen) {
            for (const tbl of db.tables || []) {
              const tKey = `${db.name}.${tbl}`;
              const tOpen = !!exp[tKey];
              html += `<div class="ag14-oe-node" style="padding-left:44px" data-act="toggle-oe" data-val="${esc(tKey)}" title="展开列或点击右侧查前1000行">
                ${tOpen ? '▾' : '▸'} ▦ dbo.${esc(tbl)}
                <button type="button" class="ag14-oe-badge" data-act="select-top" data-val="${esc(tKey)}">查数据</button>
              </div>`;
              if (tOpen) {
                for (const col of db.columns?.[tbl] || []) {
                  html += `<div class="ag14-oe-node" style="padding-left:62px;color:#4a5a6c">
                    ${col.isPk ? '🔑' : '·'} ${esc(col.name)} <span style="opacity:.7">(${esc(col.type)})</span>
                  </div>`;
                }
              }
            }
            for (const vw of db.views || []) {
              html += `<div class="ag14-oe-node" style="padding-left:44px" data-act="select-top" data-val="${esc(db.name + '.' + vw)}">👁 视图 dbo.${esc(vw)}</div>`;
            }
            for (const idx of db.indexes || []) {
              html += `<div class="ag14-oe-node" style="padding-left:44px;color:#556374">⚡ 索引 ${esc(idx.name)} (${esc(idx.table)})</div>`;
            }
          }
        }
      }
    }
    return html;
  }

  function renderResultsBody(tab) {
    if (!tab) return '';
    if (tab.activePane === 'impact') {
      const imp = tab.impact;
      if (!imp) return '<div style="color:#667587">点击工具栏「影响行预览」可在执行 UPDATE / DELETE 前安全预演受影响行。</div>';
      if (!imp.ok) return `<div class="ag14-msg-line is-error">${esc(imp.message || imp.errors?.[0]?.message)}</div>`;
      return `
        <div class="${imp.dangerFullTable ? 'ag14-impact-danger' : 'ag14-impact-safe'}">
          ${esc(imp.warning)} [${esc(imp.executionLabel)}]
        </div>
        ${imp.diffs?.length ? `<table class="ag14-grid">
          <thead><tr><th>变更类型</th>${imp.columns.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>
          <tbody>${imp.diffs.map((d) => `<tr>
            <td><strong>${esc(d.kind)}</strong></td>
            ${d.before.map((v, idx) => `<td>${esc(v)}${d.after ? ` → <b>${esc(d.after[idx])}</b>` : ' → (删除)'}</td>`).join('')}
          </tr>`).join('')}</tbody>
        </table>` : '<div>预计影响 0 行。</div>'}
      `;
    }

    if (tab.activePane === 'plan') {
      const p = tab.plan;
      if (!p) return '<div style="color:#667587">点击工具栏「执行计划」查看当前查询的访问路径。</div>';
      if (!p.ok) return `<div class="ag14-msg-line is-error">${esc(p.errors?.[0]?.message)}</div>`;
      return `
        <div class="ag14-plan-banner">
          <strong>${esc(p.accessPattern)}</strong> · ${esc(p.planSourceLabel)}
          <div style="margin-top:4px;font-size:12px;opacity:.9">${esc(p.simulationNote)}</div>
        </div>
        <table class="ag14-grid">
          <thead><tr><th>ID</th><th>Parent</th><th>执行步骤（EXPLAIN QUERY PLAN）</th></tr></thead>
          <tbody>${(p.steps || []).map((s) => `<tr><td>${s.id}</td><td>${s.parent}</td><td>${esc(s.detail)}</td></tr>`).join('')}</tbody>
        </table>
      `;
    }

    const res = tab.result;
    if (!res) return '<div style="color:#667587">按 F5 或点击「执行」查看真实沙盒计算结果与消息。</div>';

    if (tab.activePane === 'messages') {
      return (res.messages || []).map((m) => `<div class="ag14-msg-line ${m.kind === 'error' ? 'is-error' : m.kind === 'print' ? 'is-print' : ''}">${esc(m.text)}</div>`).join('')
        || '<div style="color:#667587">命令已完成，无附加消息。</div>';
    }

    if (!res.results || res.results.length === 0) {
      return (res.messages || []).map((m) => `<div class="ag14-msg-line ${m.kind === 'error' ? 'is-error' : ''}">${esc(m.text)}</div>`).join('')
        || '<div style="color:#667587">无结果集返回，请切换「消息」页签查看详情。</div>';
    }

    return res.results.map((rs) => `
      <table class="ag14-grid">
        <thead><tr>${rs.columns.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>
        <tbody>
          ${rs.rows.length
            ? rs.rows.map((r) => `<tr>${r.map((cell) => `<td>${cell === null ? '<i style="color:#888">NULL</i>' : esc(cell)}</td>`).join('')}</tr>`).join('')
            : `<tr><td colspan="${Math.max(1, rs.columns.length)}" style="color:#778">（0 行返回）</td></tr>`}
        </tbody>
      </table>
    `).join('');
  }

  function renderDeviceModal() {
    const dm = state.deviceModal;
    if (!dm.open) return '';
    const folder = dm.folders[dm.selectedFolderIdx] || dm.folders[0];
    let body = '';
    if (dm.step === 'source') {
      body = `
        <p><strong>步骤 1 / 3 · 选择还原源</strong>（与真实 SSMS 路径一致：设备 → … → 添加 → 逐层定位）</p>
        <div style="display:flex;align-items:center;gap:8px;margin:10px 0">
          <label><input type="radio" checked readonly> 设备（虚拟/受控备份介质）</label>
          <input type="text" readonly value="${esc(dm.chosenDevices.join('; ') || '（尚未选择设备）')}" style="flex:1;padding:4px 8px">
          <button type="button" class="ag14-ssms-btn is-primary" data-act="device-step" data-val="devices">…</button>
        </div>
      `;
    } else if (dm.step === 'devices') {
      body = `
        <p><strong>步骤 2 / 3 · 选择备份设备</strong></p>
        <div style="background:#fff;border:1px solid #aaa;min-height:90px;padding:6px;margin:8px 0">
          ${dm.chosenDevices.length
            ? dm.chosenDevices.map((d) => `<div style="font-family:var(--ssms-mono);padding:2px 0">📄 ${esc(d)}</div>`).join('')
            : '<div style="color:#777">尚未添加备份介质，请点击下方「添加…」逐层定位备份文件。</div>'}
        </div>
        <button type="button" class="ag14-ssms-btn is-primary" data-act="device-step" data-val="locate">添加…</button>
      `;
    } else {
      body = `
        <p><strong>步骤 3 / 3 · 定位备份文件</strong>（仅显示获准目录；模拟模式标注虚拟路径 V:\\）</p>
        <div class="ag14-locator-grid">
          <div class="ag14-locator-pane">
            ${dm.folders.map((f, idx) => `<div class="ag14-oe-node ${idx === dm.selectedFolderIdx ? 'is-active' : ''}" data-act="device-folder" data-val="${idx}">📁 ${esc(f.label)}</div>`).join('')}
          </div>
          <div class="ag14-locator-pane">
            ${(folder?.files || []).map((file) => `<div class="ag14-oe-node ${dm.selectedFile === file.name ? 'is-active' : ''}" data-act="device-file" data-val="${esc(file.name)}">
              💾 ${esc(file.name)} <span class="ag14-oe-badge">${esc(file.type)} · ${esc(file.size)}</span>
            </div>`).join('')}
          </div>
        </div>
      `;
    }

    return `
      <div class="ag14-device-backdrop" role="dialog" aria-label="SSMS 备份恢复设备选择器">
        <div class="ag14-device-modal">
          <div class="ag14-device-head">
            <span>备份/还原设备选择器（选择设备 → … → 添加 → 逐层定位）</span>
            <button type="button" class="ag14-ssms-btn" data-act="device-close">×</button>
          </div>
          <div class="ag14-device-body">${body}</div>
          <div class="ag14-device-foot">
            ${dm.step === 'locate'
              ? `<button type="button" class="ag14-ssms-btn is-primary" data-act="device-confirm-file" ${dm.selectedFile ? '' : 'disabled'}>确定添加所选文件</button>`
              : `<button type="button" class="ag14-ssms-btn is-primary" data-act="device-finish">完成选择</button>`}
            <button type="button" class="ag14-ssms-btn" data-act="device-close">取消</button>
          </div>
        </div>
      </div>
    `;
  }

  function render() {
    if (!isBrowser || destroyed) return;
    const badge = describeExecutionCategory(state.executionCategory);
    const tab = getActiveTab();
    const dbs = state.catalog?.databases || [];
    const lines = (tab?.sql || '').split('\n').map((_, i) => i + 1).join('\n');

    rootEl.style.setProperty('--ssms-oe-pct', `${state.oeWidthPct}%`);
    rootEl.style.setProperty('--ssms-res-pct', `${state.resHeightPct}%`);
    rootEl.style.setProperty('--ssms-code-scale', String(state.codeScale));

    const badgeLabel = state.runMode === 'real' && !state.hasLiveExecutor
      ? `真实实库未接入（不可用）· ${state.currentDb}`
      : `${badge.executionLabel} · ${state.currentDb}`;

    rootEl.innerHTML = `
      <div class="ag14-ssms-menubar">
        <span class="ag14-ssms-title">SQL Server Management Studio（共享教学工作台）</span>
        <span class="ag14-ssms-spacer"></span>
        <span class="ag14-mode-badge" data-mode="${esc(badge.executionCategory)}" title="${esc(badge.description)}">${esc(badgeLabel)}</span>
      </div>
      ${state.runMode === 'real' && !state.hasLiveExecutor ? '<div class="ag14-ssms-pause-banner">⚠ 真实数据库当前未接入执行器（不可用）；绝不将沙盒结果标为 SQL Server 实测。请由教师明确切换至「模拟数据库（沙盒实算）」。</div>' : ''}
      ${state.initStatus === 'failed' ? `<div class="ag14-impact-danger" style="margin:0;border-radius:0">❌ 课程沙盒初始化失败：${esc(state.initError?.[0]?.message || '请检查初始化脚本')}</div>` : ''}
      ${paused ? '<div class="ag14-ssms-pause-banner">⏸ 课堂已暂停（F8）：禁止提交新 SQL；已提交语句将自然完成并在恢复后同步结果。</div>' : ''}
      <div class="ag14-ssms-toolbar">
        <select class="ag14-ssms-select" data-role="db-select" aria-label="当前数据库">
          ${dbs.length ? dbs.map((d) => `<option value="${esc(d.name)}" ${d.name === state.currentDb ? 'selected' : ''}>${esc(d.name)}${d.readOnly ? ' (只读)' : ''}</option>`).join('')
            : `<option value="${esc(state.currentDb)}">${esc(state.currentDb)}</option>`}
        </select>
        <button type="button" class="ag14-ssms-btn is-primary" data-act="execute" ${paused ? 'disabled' : ''}>▶ 执行 (F5)</button>
        <button type="button" class="ag14-ssms-btn" data-act="syntax">✓ 语法检查</button>
        <button type="button" class="ag14-ssms-btn is-warn" data-act="impact">👁 影响行预览</button>
        <button type="button" class="ag14-ssms-btn" data-act="plan">📊 执行计划</button>
        ${state.peerDbName ? `<button type="button" class="ag14-ssms-btn" data-act="export-script">📤 导出脚本</button>
        <button type="button" class="ag14-ssms-btn is-primary" data-act="replay-fresh">🔁 导出并在对端空库复跑 (${esc(state.peerDbName)})</button>` : ''}
        <button type="button" class="ag14-ssms-btn" data-act="open-device">💾 设备选择器…</button>
        <button type="button" class="ag14-ssms-btn" data-act="new-tab">＋ 新建查询</button>
        ${state.presets.length ? `<select class="ag14-ssms-select" data-role="preset-select" aria-label="载入课程预设脚本">
          <option value="">载入本课预设脚本…</option>
          ${state.presets.map((p) => `<option value="${esc(p.id)}">${esc(p.title)}</option>`).join('')}
        </select>` : ''}
        <span class="ag14-ssms-spacer"></span>
        <button type="button" class="ag14-ssms-btn" data-act="zoom-out" title="缩小字号">A-</button>
        <span style="font-size:12px;color:#4a5a6c">${Math.round(state.codeScale * 100)}%</span>
        <button type="button" class="ag14-ssms-btn" data-act="zoom-in" title="放大字号">A+</button>
      </div>
      <div class="ag14-ssms-body">
        <aside class="ag14-ssms-oe">
          <div class="ag14-ssms-oe-head">
            <span>对象资源管理器</span>
            <button type="button" class="ag14-ssms-btn" style="padding:1px 6px;font-size:11px" data-act="refresh-oe">⟳ 刷新</button>
          </div>
          <div class="ag14-ssms-oe-tree">${renderObjectExplorer()}</div>
        </aside>
        <div class="ag14-sash-v" data-sash="v" title="拖动调整对象树宽度"></div>
        <section class="ag14-ssms-main">
          <div class="ag14-ssms-tabs">
            ${state.tabs.map((t) => `<button type="button" class="ag14-ssms-tab ${t.id === state.activeTabId ? 'is-active' : ''}" data-act="pick-tab" data-val="${esc(t.id)}">${esc(t.title)}</button>`).join('')}
          </div>
          <div class="ag14-ssms-editor-wrap">
            <div class="ag14-ssms-gutter" aria-hidden="true">${esc(lines)}</div>
            <textarea class="ag14-ssms-textarea" spellcheck="false" aria-label="SQL 查询编辑器">${esc(tab?.sql || '')}</textarea>
          </div>
          <div class="ag14-sash-h" data-sash="h" title="拖动调整结果区高度"></div>
          <div class="ag14-ssms-results">
            <div class="ag14-ssms-res-tabs">
              <button type="button" class="ag14-ssms-res-tab ${tab?.activePane === 'results' ? 'is-active' : ''}" data-act="res-pane" data-val="results">结果</button>
              <button type="button" class="ag14-ssms-res-tab ${tab?.activePane === 'messages' ? 'is-active' : ''}" data-act="res-pane" data-val="messages">消息${tab?.result?.error ? ' ●' : ''}</button>
              <button type="button" class="ag14-ssms-res-tab ${tab?.activePane === 'impact' ? 'is-active' : ''}" data-act="res-pane" data-val="impact">影响行预览</button>
              <button type="button" class="ag14-ssms-res-tab ${tab?.activePane === 'plan' ? 'is-active' : ''}" data-act="res-pane" data-val="plan">执行计划</button>
              <span class="ag14-ssms-spacer"></span>
              <span style="font-size:12px;color:#4a5a6c">数据库：${esc(state.currentDb)}${tab?.result?.elapsedMs !== undefined ? ` · ${tab.result.elapsedMs} ms` : ''}</span>
            </div>
            <div class="ag14-ssms-res-body">${renderResultsBody(tab)}</div>
          </div>
        </section>
      </div>
      <div class="ag14-ssms-foot">
        <span>${state.runMode === 'real' ? '受控后端实库连接' : '内置 sql.js 3.54.1 WASM 沙盒实算'}</span>
        <span class="ag14-ssms-spacer"></span>
        <span>目标库：${esc(state.currentDb)}</span>
        <span>|</span>
        <span>${esc(badge.executionLabel)}</span>
      </div>
      ${renderDeviceModal()}
    `;
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    while (cleanups.length) {
      try { cleanups.pop()(); } catch { /* ignore */ }
    }
    if (ownsSandbox && sandbox) {
      try { sandbox.destroy(); } catch { /* ignore */ }
      sandbox = null;
    }
    if (isBrowser && container) {
      container.innerHTML = '';
    }
  }

  return {
    toolId: DB_TOOL_IDS.SSMS,
    runAction,
    getState,
    setPaused,
    ensureSandbox,
    destroy,
  };
}
