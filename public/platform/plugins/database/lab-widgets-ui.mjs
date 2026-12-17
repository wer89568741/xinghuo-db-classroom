/**
 * 星火数科数据库篇 · AG14 专业可计算互动实验 UI 组件工厂（覆盖 11 个专业工具）
 * 每个工具均支持：
 * - 浏览器真实 DOM 渲染与实时输入重算（带「沙盒实算 / 教学模拟 / SQL Server 实测」清晰徽章）
 * - Node/无头测试通过 runAction(action, input) / getState() / setPaused(b) / destroy() 直接调用
 * - 切课 destroy() 彻底卸载监听与 DOM，零状态串课
 */

import {
  DB_TOOL_IDS,
  EXECUTION_CATEGORIES,
  describeExecutionCategory,
} from './modes.mjs';
import {
  computeConflictSlips,
  createErModelerState,
  convertErToRelationalSchema,
  applyErModelerAction,
  testTypeBoundary,
  generateDataDictionary,
  runRelationalAlgebraPipeline,
  evaluateRelationalCalculus,
  diagnoseSqlContext,
  DEFAULT_NORM_SCHEMA,
  computeAttributeClosure,
  findCandidateKeys,
  verifyCandidateKey,
  testFunctionalDependencyOnRows,
  analyzeNormalForms,
  checkLosslessDecomposition,
  createAnomalyLabState,
  applyAnomalyLabAction,
  createCursorStepperState,
  applyCursorStepperAction,
  computeTsqlPrecision,
  analyzeTsqlBatchesAndFunctions,
  runStoredProcAndTriggerLab,
  createDualSessionTxState,
  applyDualSessionTxAction,
  validateBackupChain,
  compareFourDatabases,
  verifyPermissionMatrix,
} from './compute-engines.mjs';

function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function ensureWidgetCss() {
  if (typeof document === 'undefined') return;
  if (!document.getElementById('ag14-lab-widgets-css')) {
    const link = document.createElement('link');
    link.id = 'ag14-lab-widgets-css';
    link.rel = 'stylesheet';
    link.href = new URL('./lab-widgets.css', import.meta.url).href;
    document.head.appendChild(link);
  }
  if (!document.getElementById('ag14-ssms-workbench-css')) {
    const link = document.createElement('link');
    link.id = 'ag14-ssms-workbench-css';
    link.rel = 'stylesheet';
    link.href = new URL('./ssms-workbench.css', import.meta.url).href;
    document.head.appendChild(link);
  }
}

function renderModeBadge(category) {
  const b = describeExecutionCategory(category);
  return `<span class="ag14-mode-badge" data-mode="${esc(b.executionCategory)}" title="${esc(b.description)}">${esc(b.executionLabel)}</span>`;
}

function renderDataTable(rows, columns = null, highlightFn = null) {
  if (!rows || rows.length === 0) return '<div style="color:#64748b">（0 行）</div>';
  const cols = columns || Object.keys(rows[0]);
  return `<table class="ag14-table">
    <thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((r, idx) => `<tr class="${highlightFn ? highlightFn(r, idx) : ''}">${cols.map((c) => `<td>${r[c] === null || r[c] === undefined ? '<i>NULL</i>' : esc(r[c])}</td>`).join('')}</tr>`).join('')}</tbody>
  </table>`;
}

/**
 * 通用工具壳：统一管理 paused、destroy、事件总线广播与 DOM 委托
 */
function createWidgetHost({ container, toolId, title, category, ctx, initialState, computeFn, renderFn, bindEventsFn }) {
  const isBrowser = typeof document !== 'undefined' && container && typeof container.appendChild === 'function';
  if (isBrowser) ensureWidgetCss();

  let state = structuredClone(initialState);
  let lastResult = null;
  let paused = Boolean(ctx?.paused);
  let destroyed = false;
  const cleanups = [];
  const root = isBrowser ? document.createElement('div') : null;

  function emitResult(action, result, input = {}) {
    const enriched = {
      ...(result && typeof result === 'object' ? result : { value: result }),
      toolId,
      action,
      input: input && typeof input === 'object' ? structuredClone(input) : {},
      widgetState: structuredClone(state),
    };
    enriched.payload = {
      toolId,
      action,
      ok: Boolean(enriched.ok),
      input: enriched.input,
      errors: Array.isArray(enriched.errors) ? enriched.errors : [],
      result: result && typeof result === 'object' ? result : { value: result },
    };
    if (ctx?.bus && typeof ctx.bus.emit === 'function') {
      ctx.bus.emit('lab:compute-result', { toolId, action, result: enriched });
    }
    const primaryCb = typeof ctx?.onResult === 'function' ? ctx.onResult : null;
    const secondaryCb = typeof ctx?.onComputeResult === 'function' ? ctx.onComputeResult : null;
    if (primaryCb) primaryCb(enriched);
    if (secondaryCb && secondaryCb !== primaryCb) secondaryCb(enriched);
    return enriched;
  }

  function runAction(action, input = {}) {
    if (destroyed) return { ok: false, errors: [{ code: 'DISPOSED', message: '工具已销毁' }] };
    if (paused && action !== 'inspect') {
      return { ok: false, paused: true, executionCategory: category, executionLabel: describeExecutionCategory(category).executionLabel, errors: [{ code: 'PAUSED_REJECT_NEW', message: '课堂已暂停（F8），暂不接受新操作。' }] };
    }
    const silent = Boolean(input && input.__silentInit);
    const cleanInput = silent ? { ...input } : input;
    if (silent) delete cleanInput.__silentInit;
    const out = computeFn(state, action, cleanInput);
    if (out && out.state !== undefined) state = out.state;
    const rawResult = out?.result ?? out;
    if (silent) {
      lastResult = { ...(rawResult && typeof rawResult === 'object' ? rawResult : { value: rawResult }), toolId, action };
    } else {
      lastResult = emitResult(action, rawResult, cleanInput);
    }
    render();
    return lastResult;
  }

  function render() {
    if (!isBrowser || destroyed) return;
    const cat = lastResult?.executionCategory || category;
    root.className = 'ag14-lab-card';
    root.innerHTML = `
      <div class="ag14-lab-head">
        <h3>${esc(title)}</h3>
        ${renderModeBadge(cat)}
      </div>
      ${paused ? '<div class="ag14-ssms-pause-banner">⏸ 课堂已暂停（F8）</div>' : ''}
      <div class="ag14-lab-body">${renderFn(state, lastResult, paused)}</div>
    `;
  }

  if (isBrowser) {
    container.innerHTML = '';
    container.appendChild(root);
    if (ctx?.bus && typeof ctx.bus.on === 'function') {
      const offP = ctx.bus.on('teacher:pause-changed', (p) => setPaused(Boolean(p?.paused)));
      const offU = ctx.bus.on('lesson:unloading', () => destroy());
      if (typeof offP === 'function') cleanups.push(offP);
      if (typeof offU === 'function') cleanups.push(offU);
    }
    if (typeof bindEventsFn === 'function') {
      const disposeBind = bindEventsFn(root, { runAction, getState: () => state });
      if (typeof disposeBind === 'function') cleanups.push(disposeBind);
    }
    render();
  }

  function setPaused(p) {
    paused = Boolean(p);
    render();
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    while (cleanups.length) {
      try { cleanups.pop()(); } catch { /* ignore */ }
    }
    if (isBrowser && container) container.innerHTML = '';
  }

  return {
    toolId,
    runAction,
    getState: () => structuredClone({ ...state, lastResult, paused }),
    setPaused,
    destroy,
  };
}

/* 1. db.conflict-slips (E01 / E02) */
export function mountConflictSlipsWidget(container, ctx = {}) {
  const initSources = ctx.config?.sources || [
    {
      id: 'slip_coop',
      label: '合作社发货单（桥头社）',
      role: 'warehouse',
      rows: [
        { orderId: 'ORD-001', customer: '陈明远', item: '黔阳冰糖橙', qty: 5, unitPrice: 38, status: '已发出' },
        { orderId: 'ORD-002', customer: '陈志强', item: '麻阳冰糖橙礼盒', qty: 3, unitPrice: 58, status: '待核对' },
      ],
    },
    {
      id: 'slip_sales',
      label: '运营群台账（最终版v3）',
      role: 'sales',
      rows: [
        { orderId: 'ORD-001', customer: '陈明远', item: '黔阳冰糖橙', qty: 4, unitPrice: 38, status: '已支付' },
        { orderId: 'ORD-002', customer: '陈志强', item: '麻阳冰糖橙礼盒', qty: 3, unitPrice: 50, status: '已支付' },
      ],
    },
  ];
  const initialState = { sources: initSources, mode: 'file_chaos', roleActions: [] };

  const host = createWidgetHost({
    container,
    toolId: DB_TOOL_IDS.CONFLICT_SLIPS,
    title: '冲突单据与可信源比对器',
    category: EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
    ctx,
    initialState,
    computeFn(st, action, input) {
      const next = structuredClone(st);
      if (action === 'edit_cell') {
        const src = next.sources.find((s) => s.id === input.sourceId);
        const row = src?.rows?.find((r) => r.orderId === input.orderId);
        if (row && input.field) {
          row[input.field] = ['qty', 'unitPrice'].includes(input.field) ? Number(input.value) : input.value;
        }
      } else if (action === 'set_mode') {
        next.mode = input.mode === 'central_dbms' ? 'central_dbms' : 'file_chaos';
      } else if (action === 'test_role_action') {
        next.roleActions = [{ role: input.role || 'warehouse', action: input.op || 'update_price' }];
      } else if (action === 'reconcile_trusted') {
        // 按首份权威主数据（sources[0]）对齐后续来源，归零字段冲突
        const authSrc = next.sources[0];
        if (authSrc && Array.isArray(authSrc.rows)) {
          const authById = new Map(authSrc.rows.map((r) => [r.orderId, r]));
          for (let i = 1; i < next.sources.length; i += 1) {
            next.sources[i].rows = (next.sources[i].rows || []).map((row) => {
              const ref = authById.get(row.orderId);
              return ref ? { ...row, customer: ref.customer, item: ref.item, qty: ref.qty, unitPrice: ref.unitPrice, status: ref.status } : row;
            });
          }
          next.authoritativeSourceId = authSrc.id;
        }
      } else if (action === 'replace_sources' && Array.isArray(input.sources)) {
        next.sources = structuredClone(input.sources);
      }
      return { state: next, result: computeConflictSlips(next) };
    },
    renderFn(st, res) {
      const r = res || computeConflictSlips(st);
      return `
        <div class="ag14-lab-bar">
          <button type="button" class="ag14-btn ${st.mode === 'file_chaos' ? 'primary' : ''}" data-act="mode" data-val="file_chaos">文件散管模式</button>
          <button type="button" class="ag14-btn ${st.mode === 'central_dbms' ? 'primary' : ''}" data-act="mode" data-val="central_dbms">集中 DBMS 权限模式</button>
          <button type="button" class="ag14-btn warn" data-act="role-test">测试仓库越权改价</button>
          <button type="button" class="ag14-btn primary" data-act="reconcile-trusted">对齐可信源归零冲突</button>
        </div>
        <div class="${r.ok ? 'ag14-status-ok' : 'ag14-status-err'}">${esc(r.summary)}</div>
        <div class="ag14-panel-grid">
          ${st.sources.map((src) => `<div class="ag14-panel">
            <strong>${esc(src.label)}</strong>
            <table class="ag14-table" style="margin-top:6px">
              <thead><tr><th>单号</th><th>商品</th><th>数量</th><th>单价</th><th>状态</th></tr></thead>
              <tbody>${src.rows.map((row) => `<tr>
                <td>${esc(row.orderId)}</td><td>${esc(row.item)}</td>
                <td><input class="ag14-input" style="width:62px" type="number" data-cell="${esc(src.id)}|${esc(row.orderId)}|qty" value="${esc(row.qty)}"></td>
                <td><input class="ag14-input" style="width:68px" type="number" data-cell="${esc(src.id)}|${esc(row.orderId)}|unitPrice" value="${esc(row.unitPrice)}"></td>
                <td><input class="ag14-input" style="width:105px" type="text" data-cell="${esc(src.id)}|${esc(row.orderId)}|status" value="${esc(row.status)}"></td>
              </tr>`).join('')}</tbody>
            </table>
          </div>`).join('')}
        </div>
        ${r.conflicts.length ? `<div class="ag14-panel"><strong>冲突明细（${r.conflicts.length} 项）</strong>
          ${r.conflicts.map((c) => `<div style="margin-top:4px">• <b>${esc(c.key)}.${esc(c.field)}</b>：${c.values.map((v) => `${esc(v.label)}=${esc(v.value)}`).join(' vs ')}</div>`).join('')}
        </div>` : ''}
        ${r.permissionViolations.map((v) => `<div class="${v.blockedByDbms ? 'ag14-status-ok' : 'ag14-status-err'}">${esc(v.message)}</div>`).join('')}
      `;
    },
    bindEventsFn(root, { runAction }) {
      const onClick = (e) => {
        const b = e.target.closest('[data-act]');
        if (!b) return;
        if (b.dataset.act === 'mode') runAction('set_mode', { mode: b.dataset.val });
        if (b.dataset.act === 'role-test') runAction('test_role_action', { role: 'warehouse', op: 'update_price' });
        if (b.dataset.act === 'reconcile-trusted') runAction('reconcile_trusted', {});
      };
      const onChange = (e) => {
        if (!e.target.dataset.cell) return;
        const [sourceId, orderId, field] = e.target.dataset.cell.split('|');
        runAction('edit_cell', { sourceId, orderId, field, value: e.target.value });
      };
      root.addEventListener('click', onClick);
      root.addEventListener('change', onChange);
      return () => { root.removeEventListener('click', onClick); root.removeEventListener('change', onChange); };
    },
  });
  host.runAction('compare', { __silentInit: true });
  return host;
}

/* 2. db.er-mapper (E03 / E04) */
export function mountErMapperWidget(container, ctx = {}) {
  const initialState = createErModelerState(ctx.config);
  const host = createWidgetHost({
    container,
    toolId: DB_TOOL_IDS.ER_MAPPER,
    title: '交互式 E-R 图编辑器 · 自动转关系模式 · 样例规则检验器',
    category: EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
    ctx,
    initialState,
    computeFn(st, action, input) {
      return applyErModelerAction(st, { type: action, ...input });
    },
    renderFn(st, res) {
      const schema = res?.tables ? res : convertErToRelationalSchema(st);
      const mnRel = st.relationships.find((r) => r.id === 'rel_order_item');
      return `
        <div class="ag14-lab-bar">
          <button type="button" class="ag14-btn ${mnRel?.useBridge ? 'primary' : ''}" data-act="bridge" data-val="1">M:N 拆中间表 OrderItem</button>
          <button type="button" class="ag14-btn ${mnRel?.useBridge === false ? 'danger' : ''}" data-act="bridge" data-val="0">反例：Orders 直接挂商品（不拆表）</button>
          <button type="button" class="ag14-btn ${st.dealPriceLocation === 'OrderItem' ? 'primary' : ''}" data-act="price-loc" data-val="OrderItem">DealPrice 放明细表（冻结）</button>
          <button type="button" class="ag14-btn ${st.dealPriceLocation === 'Product' ? 'danger' : ''}" data-act="price-loc" data-val="Product">反例：仅用商品现价</button>
          <button type="button" class="ag14-btn" data-act="insert-valid">测试一单多品 (O101+P3)</button>
          <button type="button" class="ag14-btn warn" data-act="insert-bad-fk">反例：非法商品 P999</button>
        </div>
        ${st.lastEvent ? `<div class="${schema.ok && res?.ok !== false ? 'ag14-status-ok' : 'ag14-status-err'}">${esc(st.lastEvent)}</div>` : ''}
        <div class="ag14-panel-grid">
          ${schema.tables.map((t) => `<div class="ag14-panel">
            <strong>${esc(t.name)}</strong> <span style="color:#64748b">${esc(t.label)}</span>
            <div style="margin-top:6px">${t.columns.map((c) => `<div>
              ${c.isPk ? '<span class="ag14-chip pk">PK</span>' : ''}${c.isFk ? `<span class="ag14-chip fk">FK→${esc(c.ref)}</span>` : ''}${esc(c.name)}
            </div>`).join('')}</div>
          </div>`).join('')}
        </div>
        <div class="ag14-panel"><strong>自动生成关系模式 DDL</strong><pre class="ag14-pre" style="margin-top:6px">${esc(schema.ddl)}</pre></div>
      `;
    },
    bindEventsFn(root, { runAction }) {
      const onClick = (e) => {
        const b = e.target.closest('[data-act]');
        if (!b) return;
        const act = b.dataset.act;
        if (act === 'bridge') runAction('set_mn_bridge', { useBridge: b.dataset.val === '1' });
        if (act === 'price-loc') runAction('set_deal_price_location', { location: b.dataset.val });
        if (act === 'insert-valid') runAction('insert_sample_item', { orderId: 'O101', productId: 'P3', qty: 2, dealPrice: 28 });
        if (act === 'insert-bad-fk') runAction('insert_sample_item', { orderId: 'O101', productId: 'P999', qty: 1, dealPrice: 10 });
      };
      root.addEventListener('click', onClick);
      return () => root.removeEventListener('click', onClick);
    },
  });
  host.runAction('convert', { __silentInit: true });
  return host;
}

/* 3. db.type-boundary (E05) */
export function mountTypeBoundaryWidget(container, ctx = {}) {
  const initialState = {
    column: { name: 'UnitPrice', type: 'DECIMAL', length: 10, precision: 6, scale: 2, nullable: false, checkMin: 0 },
    testValue: '38.50',
    columns: [
      { name: 'ProductID', type: 'VARCHAR', length: 16, nullable: false, pk: true, note: '商品编号' },
      { name: 'ProductName', type: 'NVARCHAR', length: 60, nullable: false, note: '商品名称' },
      { name: 'UnitPrice', type: 'DECIMAL', precision: 10, scale: 2, nullable: false, checkMin: 0, note: '售价' },
      { name: 'Stock', type: 'INT', nullable: false, checkMin: 0, note: '库存箱数' },
    ],
  };

  const host = createWidgetHost({
    container,
    toolId: DB_TOOL_IDS.TYPE_BOUNDARY,
    title: '数据类型 / 长度 / 约束边界测试与数据字典生成器',
    category: EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
    ctx,
    initialState,
    computeFn(st, action, input) {
      const next = structuredClone(st);
      if (action === 'update_spec') {
        next.column = { ...next.column, ...input.column };
        if (input.testValue !== undefined) next.testValue = input.testValue;
      } else if (action === 'generate_dict') {
        return { state: next, result: generateDataDictionary(input.tableName || 'Product', input.columns || next.columns) };
      }
      const boundary = testTypeBoundary(next.column, input.testValue ?? next.testValue);
      const dict = generateDataDictionary('Product', next.columns);
      return { state: next, result: { ...boundary, dictionary: dict } };
    },
    renderFn(st, res) {
      const isDictRes = res && !res.typeSignature && res.ddl;
      const r = !res || isDictRes ? testTypeBoundary(st.column, st.testValue) : res;
      const dict = isDictRes ? res : (r.dictionary || generateDataDictionary('Product', st.columns));
      return `
        <div class="ag14-lab-bar">
          <label>类型 <select class="ag14-select" data-f="type">${['TINYINT', 'SMALLINT', 'INT', 'DECIMAL', 'FLOAT', 'VARCHAR', 'NVARCHAR', 'DATETIME2'].map((t) => `<option ${st.column.type === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
          <label>长度/精度 <input class="ag14-input" style="width:65px" type="number" data-f="length" value="${esc(st.column.length)}"></label>
          <label>测试输入值 <input class="ag14-input" style="width:150px" data-f="testValue" value="${esc(st.testValue)}"></label>
          <button type="button" class="ag14-btn primary" data-act="run-test">执行边界检验</button>
          <button type="button" class="ag14-btn" data-act="generate-dict">生成数据字典与DDL</button>
        </div>
        <div class="${(isDictRes ? dict.ok : r.ok) ? 'ag14-status-ok' : 'ag14-status-err'}">
          ${isDictRes
            ? `✅ 已生成数据字典与 DDL（表：${esc(dict.tableName)}，共 ${dict.columnCount} 列）`
            : `类型签名：${esc(r.typeSignature)} ｜ 存储占用：${r.storageBytes} 字节 ｜ 存储值：${esc(r.storedValue)}`}
          ${r.errors?.length && !isDictRes ? `<br>${esc(r.errors.map((e) => e.message).join('；'))}` : ''}
          ${r.warnings?.length && !isDictRes ? `<br>⚠ ${esc(r.warnings.join('；'))}` : ''}
        </div>
        <div class="ag14-panel"><strong>自动生成数据字典与建表 DDL</strong><pre class="ag14-pre" style="margin-top:6px">${esc(dict.markdown + '\n\n' + dict.ddl)}</pre></div>
      `;
    },
    bindEventsFn(root, { runAction, getState }) {
      const trigger = () => {
        const st = getState();
        const type = root.querySelector('[data-f="type"]')?.value || st.column.type;
        const length = Number(root.querySelector('[data-f="length"]')?.value || 10);
        const testValue = root.querySelector('[data-f="testValue"]')?.value ?? '';
        runAction('update_spec', { column: { type, length, precision: length }, testValue });
      };
      const onClick = (e) => {
        if (e.target.closest('[data-act="run-test"]')) trigger();
        else if (e.target.closest('[data-act="generate-dict"]')) runAction('generate_dict', {});
      };
      const onChange = (e) => { if (e.target.dataset.f) trigger(); };
      root.addEventListener('click', onClick);
      root.addEventListener('change', onChange);
      return () => { root.removeEventListener('click', onClick); root.removeEventListener('change', onChange); };
    },
  });
  host.runAction('test', { __silentInit: true });
  return host;
}

/* 4. db.rel-algebra (E06) */
export function mountRelAlgebraWidget(container, ctx = {}) {
  const defaultBase = ctx.config?.baseRelations || {
    Cooperative: [
      { CoopID: 'COOP_A', CoopName: '桥头合作社' },
      { CoopID: 'COOP_B', CoopName: '青溪合作社' },
      { CoopID: 'COOP_C', CoopName: '山南合作社' },
    ],
    Product: [
      { ProductID: 'P1', ProductName: '黔阳冰糖橙', CoopID: 'COOP_A' },
      { ProductID: 'P2', ProductName: '麻阳冰糖橙礼盒', CoopID: 'COOP_B' },
      { ProductID: 'P4', ProductName: '山南生态蜜柚', CoopID: 'COOP_C' },
    ],
    Orders: [
      { OrderID: 'O1', ProductID: 'P1', Status: 'Paid', Amount: 100 },
      { OrderID: 'O2', ProductID: 'P2', Status: 'Paid', Amount: 200 },
      { OrderID: 'O3', ProductID: 'P4', Status: 'Cancelled', Amount: 60 },
    ],
  };

  const PRESET_PIPELINES = {
    right_diff: [
      { op: 'project', input: 'Cooperative', columns: ['CoopID'], as: 'R_AllCoops' },
      { op: 'select', input: 'Orders', predicate: { field: 'Status', op: '=', value: 'Paid' }, as: 'S1_Paid' },
      { op: 'natural_join', left: 'S1_Paid', right: 'Product', as: 'S2_Joined' },
      { op: 'project', input: 'S2_Joined', columns: ['CoopID'], as: 'S_SoldCoops' },
      { op: 'difference', left: 'R_AllCoops', right: 'S_SoldCoops', as: 'Result_ZeroCoops' },
    ],
    wrong_no_diff: [
      { op: 'select', input: 'Orders', predicate: { field: 'Status', op: '=', value: 'Paid' }, as: 'S1_Paid' },
      { op: 'natural_join', left: 'S1_Paid', right: 'Product', as: 'S2_Joined' },
      { op: 'project', input: 'S2_Joined', columns: ['CoopID'], as: 'Result_OnlySold' },
    ],
    incompatible_error: [
      { op: 'difference', left: 'Cooperative', right: 'Orders', as: 'BadDiff' },
    ],
  };

  const host = createWidgetHost({
    container,
    toolId: DB_TOOL_IDS.REL_ALGEBRA,
    title: '关系代数分步执行器（σ / π / ∪ / ∩ / − / ⋈）',
    category: EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
    ctx,
    initialState: { baseRelations: defaultBase, preset: 'right_diff', customOps: null },
    computeFn(st, action, input) {
      const next = structuredClone(st);
      if (action === 'set_preset') {
        next.preset = input.preset || 'right_diff';
        next.customOps = null;
      } else if (action === 'run_pipeline') {
        if (input.baseRelations) next.baseRelations = structuredClone(input.baseRelations);
        if (Array.isArray(input.operations)) next.customOps = input.operations;
      }
      const ops = next.customOps || PRESET_PIPELINES[next.preset] || PRESET_PIPELINES.right_diff;
      return { state: next, result: runRelationalAlgebraPipeline(next.baseRelations, ops) };
    },
    renderFn(st, res) {
      const r = res || runRelationalAlgebraPipeline(st.baseRelations, PRESET_PIPELINES[st.preset]);
      return `
        <div class="ag14-lab-bar">
          <button type="button" class="ag14-btn ${st.preset === 'right_diff' ? 'primary' : ''}" data-preset="right_diff">正确差集：R − S（找回 COOP_C）</button>
          <button type="button" class="ag14-btn ${st.preset === 'wrong_no_diff' ? 'warn' : ''}" data-preset="wrong_no_diff">反例：只连订单（漏掉零成交社）</button>
          <button type="button" class="ag14-btn ${st.preset === 'incompatible_error' ? 'danger' : ''}" data-preset="incompatible_error">反例：目数不同做差集（并相容性报错）</button>
        </div>
        ${r.errors?.length ? `<div class="ag14-status-err">${esc(r.errors[0].message)}</div>` : `<div class="ag14-status-ok">共完成 ${r.steps.length} 步关系代数实算，最终产出 ${r.finalResult?.rowCount ?? 0} 行。</div>`}
        ${r.steps.map((s) => `<div class="ag14-panel">
          <strong>步骤 ${s.stepNo}：${esc(s.formula)} → ${esc(s.outName)}（${s.rowCount} 行）</strong>
          <div style="color:#475569;margin:4px 0">${esc(s.note)}</div>
          ${renderDataTable(s.rows, s.schema)}
        </div>`).join('')}
      `;
    },
    bindEventsFn(root, { runAction }) {
      const onClick = (e) => {
        const b = e.target.closest('[data-preset]');
        if (b) runAction('set_preset', { preset: b.dataset.preset });
      };
      root.addEventListener('click', onClick);
      return () => root.removeEventListener('click', onClick);
    },
  });
  host.runAction('run_pipeline', { __silentInit: true });
  return host;
}

/* 5. db.rel-calculus (E07) */
export function mountRelCalculusWidget(container, ctx = {}) {
  const initialState = {
    formulaId: 'safe_not_exists',
    orders: [
      { OrderID: 'O1', CoopID: 'COOP_A', Status: 'Paid', Amount: 100 },
      { OrderID: 'O2', CoopID: 'COOP_B', Status: 'Paid', Amount: 200 },
      { OrderID: 'O3', CoopID: 'COOP_C', Status: 'Cancelled', Amount: 60 },
    ],
  };

  const host = createWidgetHost({
    container,
    toolId: DB_TOOL_IDS.REL_CALCULUS,
    title: '关系演算安全表达与无界 / 不等价反例构造器',
    category: EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
    ctx,
    initialState,
    computeFn(st, action, input) {
      const next = structuredClone(st);
      if (action === 'set_formula') next.formulaId = input.formulaId || 'safe_not_exists';
      if (action === 'add_counterexample_order') {
        next.orders.push({
          OrderID: `O${next.orders.length + 1}`,
          CoopID: input.coopId || 'COOP_A',
          Status: input.status || 'Cancelled',
          Amount: Number(input.amount || 50),
        });
      }
      if (action === 'reset_orders') {
        next.orders = structuredClone(initialState.orders);
      }
      return { state: next, result: evaluateRelationalCalculus(next) };
    },
    renderFn(st, res) {
      const r = res || evaluateRelationalCalculus(st);
      return `
        <div class="ag14-lab-bar">
          <button type="button" class="ag14-btn ${st.formulaId === 'safe_not_exists' ? 'primary' : ''}" data-f="safe_not_exists">安全正确公式 (¬∃ Paid)</button>
          <button type="button" class="ag14-btn ${st.formulaId === 'unsafe_open_negation' ? 'danger' : ''}" data-f="unsafe_open_negation">反例：无界开放否定</button>
          <button type="button" class="ag14-btn ${st.formulaId === 'wrong_exists_not_paid' ? 'warn' : ''}" data-f="wrong_exists_not_paid">反例：∃ Status≠'Paid'</button>
          <button type="button" class="ag14-btn" data-act="add-ce">构造反例：给 COOP_A 加取消单</button>
        </div>
        <div class="${r.ok ? 'ag14-status-ok' : 'ag14-status-err'}">
          <div><b>公式：</b><code>${esc(r.formula)}</code></div>
          <div>安全域判定：${r.isSafe ? '安全（有限域）' : '❌ 不安全（无穷结果）'} ｜ 结果：${esc(r.resultIds.join('、') || '∅')} ｜ 基准：${esc(r.referenceIds.join('、') || '∅')}</div>
          ${r.counterexamples?.map((c) => `<div>• ${esc(c.detail)}</div>`).join('') || ''}
        </div>
        <div class="ag14-panel"><strong>当前测试订单集（${st.orders.length} 条）</strong>${renderDataTable(st.orders)}</div>
      `;
    },
    bindEventsFn(root, { runAction }) {
      const onClick = (e) => {
        const bf = e.target.closest('[data-f]');
        if (bf) runAction('set_formula', { formulaId: bf.dataset.f });
        if (e.target.closest('[data-act="add-ce"]')) runAction('add_counterexample_order', { coopId: 'COOP_A', status: 'Cancelled' });
      };
      root.addEventListener('click', onClick);
      return () => root.removeEventListener('click', onClick);
    },
  });
  host.runAction('evaluate', { __silentInit: true });
  return host;
}

/* 6. db.instance-diag (E08) */
export function mountInstanceDiagWidget(container, ctx = {}) {
  const cfg = ctx.config || {};
  const instances = cfg.instances && typeof cfg.instances === 'object' ? cfg.instances : null;
  const instanceNames = instances ? Object.keys(instances) : ['.\\SQLEXPRESS'];
  const defaultInstance = instanceNames[0] || '.\\SQLEXPRESS';
  const configuredDbs = instances
    ? [...new Set(instanceNames.flatMap((k) => Object.keys(instances[k]?.databases || {})))]
    : [];
  const dbOptions = [...new Set([...configuredDbs, 'master', 'XiangNong_Try', 'XiangNong_Lab', 'XN_E08_01', 'NonExistDB'])];

  const initialState = {
    serviceRunning: true,
    instanceName: defaultInstance,
    authMode: 'windows',
    loginName: '',
    hasPassword: false,
    currentDb: 'master',
    schema: 'dbo',
    targetObject: '',
    queryAction: 'CREATE_TABLE',
    instances,
    dbOptions,
  };

  const host = createWidgetHost({
    container,
    toolId: DB_TOOL_IDS.INSTANCE_DIAG,
    title: 'SQL Server 实例 / 数据库 / 上下文诊断器',
    category: EXECUTION_CATEGORIES.TEACHING_SIMULATION,
    ctx,
    initialState,
    computeFn(st, action, input = {}) {
      const next = { ...st, ...input, instances: st.instances };
      return { state: next, result: diagnoseSqlContext(next) };
    },
    renderFn(st, res) {
      const r = res || diagnoseSqlContext(st);
      return `
        <div class="ag14-lab-bar">
          <label>实例 ${instanceNames.length > 1
            ? `<select class="ag14-select" data-f="instanceName">${instanceNames.map((n) => `<option value="${esc(n)}" ${st.instanceName === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`
            : `<input class="ag14-input" data-f="instanceName" value="${esc(st.instanceName)}">`}</label>
          <label>当前库 <select class="ag14-select" data-f="currentDb">${st.dbOptions.map((d) => `<option value="${esc(d)}" ${st.currentDb === d ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select></label>
          <label>目标操作 <select class="ag14-select" data-f="queryAction"><option value="SELECT_READONLY" ${st.queryAction === 'SELECT_READONLY' ? 'selected' : ''}>只读查询</option><option value="CREATE_TABLE" ${st.queryAction === 'CREATE_TABLE' ? 'selected' : ''}>建表/写入</option></select></label>
          <label><input type="checkbox" data-f="serviceRunning" ${st.serviceRunning ? 'checked' : ''}> 实例服务运行中</label>
          <button type="button" class="ag14-btn primary" data-act="diagnose">执行诊断</button>
          <button type="button" class="ag14-btn" data-act="switch-try">切至 XiangNong_Try 只读查 Product</button>
        </div>
        <div class="${r.ok ? 'ag14-status-ok' : 'ag14-status-err'}">${esc(r.summary)}</div>
        ${r.issues.map((i) => `<div class="ag14-panel"><b>[${esc(i.code)}]</b> ${esc(i.message)}<div style="color:#0b5394;margin-top:3px">修复建议：${esc(i.fix)}</div></div>`).join('')}
        ${r.rows?.length ? `<div class="ag14-panel"><strong>只读定位结果（${esc(r.targetObject)}）</strong>${renderDataTable(r.rows)}</div>` : ''}
      `;
    },
    bindEventsFn(root, { runAction, getState }) {
      const readAndRun = () => {
        const st = getState();
        runAction('diagnose', {
          instanceName: root.querySelector('[data-f="instanceName"]')?.value ?? st.instanceName,
          currentDb: root.querySelector('[data-f="currentDb"]')?.value ?? st.currentDb,
          queryAction: root.querySelector('[data-f="queryAction"]')?.value ?? st.queryAction,
          serviceRunning: Boolean(root.querySelector('[data-f="serviceRunning"]')?.checked),
        });
      };
      const onClick = (e) => {
        const b = e.target.closest('[data-act]');
        if (!b) return;
        if (b.dataset.act === 'diagnose') readAndRun();
        else if (b.dataset.act === 'switch-try') {
          runAction('diagnose', {
            instanceName: defaultInstance,
            currentDb: 'XiangNong_Try',
            schema: 'dbo',
            targetObject: 'Product',
            queryAction: 'SELECT_READONLY',
            serviceRunning: true,
          });
        }
      };
      root.addEventListener('change', readAndRun);
      root.addEventListener('click', onClick);
      return () => { root.removeEventListener('change', readAndRun); root.removeEventListener('click', onClick); };
    },
  });
  host.runAction('diagnose', { __silentInit: true });
  return host;
}

/* 7. db.fd-norm (E11 / E13 / E14) */
export function mountFdNormWidget(container, ctx = {}) {
  const cfg = ctx.config || {};
  const initialState = {
    anomaly: createAnomalyLabState(cfg.rows || cfg.initialRows),
    seedAttrs: ['ProductID'],
    attributes: Array.isArray(cfg.attributes) && cfg.attributes.length ? [...cfg.attributes] : [...DEFAULT_NORM_SCHEMA.attributes],
    fds: Array.isArray(cfg.fds) && cfg.fds.length ? structuredClone(cfg.fds) : structuredClone(DEFAULT_NORM_SCHEMA.fds),
    decompMode: 'lossless', // 'lossless' | 'lossy'
  };

  const host = createWidgetHost({
    container,
    toolId: DB_TOOL_IDS.FD_NORM,
    title: '异常复现 · 属性闭包 X⁺ · 候选码 · 范式判定 · 无损分解校验引擎',
    category: EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
    ctx,
    initialState,
    computeFn(st, action, input = {}) {
      const next = structuredClone(st);
      if (['update_anomaly', 'insert_anomaly', 'delete_anomaly', 'reset'].includes(action)) {
        const aRes = applyAnomalyLabAction(next.anomaly, { type: action, ...input });
        next.anomaly = aRes.state;
        return { state: next, result: aRes.result };
      }
      if (action === 'test_fd') {
        const targetRows = Array.isArray(input.rows) && input.rows.length ? input.rows : next.anomaly.rows;
        return { state: next, result: testFunctionalDependencyOnRows(targetRows, input.lhs, input.rhs) };
      }
      if (action === 'verify_candidate_key' || action === 'check_candidate_key') {
        const attrs = Array.isArray(input.attributes) && input.attributes.length ? input.attributes : next.attributes;
        const fds = Array.isArray(input.fds) && input.fds.length ? input.fds : next.fds;
        const proposed = input.proposedKey ?? input.key ?? input.seedAttrs ?? [];
        return { state: next, result: verifyCandidateKey(proposed, attrs, fds) };
      }
      if (action === 'closure') {
        if (Array.isArray(input.seedAttrs)) next.seedAttrs = input.seedAttrs;
        return { state: next, result: computeAttributeClosure(next.seedAttrs, input.fds || next.fds, input.attributes || next.attributes) };
      }
      if (action === 'analyze_nf') {
        const attrs = Array.isArray(input.attributes) && input.attributes.length ? input.attributes : next.attributes;
        const fds = Array.isArray(input.fds) && input.fds.length ? input.fds : next.fds;
        return { state: next, result: analyzeNormalForms(attrs, fds) };
      }
      if (action === 'check_decomp') {
        next.decompMode = input.mode || next.decompMode;
        const fragments = Array.isArray(input.fragments) && input.fragments.length >= 2
          ? input.fragments
          : (next.decompMode === 'lossy'
              ? [{ name: 'R1', attrs: ['OrderID', 'County'] }, { name: 'R2', attrs: ['County', 'ProductID', 'CoopID'] }]
              : [{ name: 'R1', attrs: ['OrderID', 'ProductID'] }, { name: 'R2', attrs: ['ProductID', 'CoopID', 'County'] }]);
        return {
          state: next,
          result: checkLosslessDecomposition({
            fragments,
            baseRows: input.baseRows,
            attributes: input.attributes,
            fds: input.fds,
          }),
        };
      }
      return { state: next, result: analyzeNormalForms(next.attributes, next.fds) };
    },
    renderFn(st, res) {
      const closureRes = computeAttributeClosure(st.seedAttrs, st.fds, st.attributes);
      const nfRes = analyzeNormalForms(st.attributes, st.fds);
      const decRes = checkLosslessDecomposition({
        fragments: st.decompMode === 'lossy'
          ? [{ name: 'R1', attrs: ['OrderID', 'County'] }, { name: 'R2', attrs: ['County', 'ProductID', 'CoopID'] }]
          : [{ name: 'R1', attrs: ['OrderID', 'ProductID'] }, { name: 'R2', attrs: ['ProductID', 'CoopID', 'County'] }],
      });
      const lastBanner = res && (res.summary || res.message || res.errors?.[0]?.message)
        ? `<div class="${res.ok === false ? 'ag14-status-err' : 'ag14-status-ok'}">${esc(res.summary || res.message || res.errors?.[0]?.message)}</div>`
        : '';
      return `
        <div class="ag14-lab-bar">
          <button type="button" class="ag14-btn warn" data-act="update_anomaly">复现更新异常</button>
          <button type="button" class="ag14-btn danger" data-act="insert_anomaly">复现插入异常</button>
          <button type="button" class="ag14-btn danger" data-act="delete_anomaly">复现删除异常</button>
          <button type="button" class="ag14-btn" data-act="reset">重置宽表</button>
        </div>
        <div class="ag14-lab-bar">
          <button type="button" class="ag14-btn danger" data-act="test-fd-bad">反例 FD：ProductID → UnitPrice</button>
          <button type="button" class="ag14-btn primary" data-act="test-fd-good">修正 FD：(OrderID,ProductID) → UnitPrice</button>
          <button type="button" class="ag14-btn" data-act="closure-pk">求闭包 (OrderID,ProductID)⁺</button>
          <button type="button" class="ag14-btn danger" data-act="key-bad">反例候选码：非极小超码 (OrderID,ProductID,CoopID)</button>
          <button type="button" class="ag14-btn primary" data-act="key-good">校验极小候选码：(OrderID,ProductID)</button>
          <button type="button" class="ag14-btn" data-act="nf-3nf-alt">换依赖集复算 (3NF 非 BCNF)</button>
        </div>
        <div class="ag14-lab-bar">
          <button type="button" class="ag14-btn ${st.decompMode === 'lossless' ? 'primary' : ''}" data-act="decomp-ok">无损分解检验</button>
          <button type="button" class="ag14-btn ${st.decompMode === 'lossy' ? 'danger' : ''}" data-act="decomp-bad">有损分解（伪元组）</button>
          <button type="button" class="ag14-btn warn" data-act="decomp-dep">BCNF 依赖保持检验</button>
        </div>
        ${lastBanner}
        <div class="ag14-panel">
          <strong>范式与候选码实时判定：</strong>${esc(nfRes.summary)}
          <div style="margin-top:6px"><b>闭包测试 X = {${esc(st.seedAttrs.join(', '))}}</b> → X⁺ = {${esc(closureRes.closure.join(', '))}}（超码：${closureRes.isSuperKey ? '是' : '否'}）</div>
        </div>
        <div class="${decRes.isLossless ? 'ag14-status-ok' : 'ag14-status-err'}">${esc(decRes.summary)}</div>
        <div class="ag14-panel"><strong>回连结果 R₁ ⋈ R₂（伪元组红底高亮）</strong>
          ${renderDataTable(decRes.rejoinedRows, null, (r) => decRes.spuriousRows.some((s) => JSON.stringify(s) === JSON.stringify(r)) ? 'is-spurious' : '')}
        </div>
      `;
    },
    bindEventsFn(root, { runAction }) {
      const onClick = (e) => {
        const b = e.target.closest('[data-act]');
        if (!b) return;
        const act = b.dataset.act;
        if (act === 'decomp-ok') runAction('check_decomp', { mode: 'lossless' });
        else if (act === 'decomp-bad') runAction('check_decomp', { mode: 'lossy' });
        else if (act === 'decomp-dep') {
          runAction('check_decomp', {
            presetId: 'ship_rule_bcnf',
            fragments: [
              { name: 'S1', attrs: ['CoopID', 'County'] },
              { name: 'S2', attrs: ['CoopID', 'WarehouseCode'] },
            ],
            fds: [
              { lhs: ['CoopID'], rhs: ['County'] },
              { lhs: ['County', 'WarehouseCode'], rhs: ['CoopID'] },
            ],
          });
        } else if (act === 'test-fd-bad') runAction('test_fd', { lhs: ['ProductID'], rhs: 'UnitPrice' });
        else if (act === 'test-fd-good') runAction('test_fd', { lhs: ['OrderID', 'ProductID'], rhs: 'UnitPrice' });
        else if (act === 'closure-pk') runAction('closure', { seedAttrs: ['OrderID', 'ProductID'] });
        else if (act === 'key-bad') runAction('verify_candidate_key', { schemaId: 'raw_order_sheet', proposedKey: ['OrderID', 'ProductID', 'CoopID'] });
        else if (act === 'key-good') runAction('verify_candidate_key', { schemaId: 'raw_order_sheet', proposedKey: ['OrderID', 'ProductID'] });
        else if (act === 'nf-3nf-alt') {
          runAction('analyze_nf', {
            attributes: ['County', 'CategoryID', 'WarehouseID'],
            fds: [
              { lhs: ['County', 'CategoryID'], rhs: ['WarehouseID'] },
              { lhs: ['WarehouseID'], rhs: ['CategoryID'] },
            ],
          });
        } else runAction(act);
      };
      root.addEventListener('click', onClick);
      return () => root.removeEventListener('click', onClick);
    },
  });
  host.runAction('analyze_nf', { __silentInit: true });
  return host;
}

/* 8. db.cursor-stepper (E19) */
export function mountCursorStepperWidget(container, ctx = {}) {
  const host = createWidgetHost({
    container,
    toolId: DB_TOOL_IDS.CURSOR_STEPPER,
    title: '游标生命周期逐行状态机与集合式替代对比台',
    category: EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
    ctx,
    initialState: createCursorStepperState(ctx.config?.rows),
    computeFn(st, action, input) {
      return applyCursorStepperAction(st, { type: action, ...input });
    },
    renderFn(st, res) {
      return `
        <div class="ag14-lab-bar">
          <button type="button" class="ag14-btn primary" data-act="open">1. OPEN</button>
          <button type="button" class="ag14-btn primary" data-act="fetch_next">2. FETCH NEXT</button>
          <button type="button" class="ag14-btn" data-act="close">3. CLOSE</button>
          <button type="button" class="ag14-btn" data-act="deallocate">4. DEALLOCATE</button>
          <button type="button" class="ag14-btn warn" data-act="run_set_query">集合式 SQL 对照</button>
          <button type="button" class="ag14-btn" data-act="reset">重置</button>
        </div>
        <div class="${res?.ok === false ? 'ag14-status-err' : 'ag14-status-ok'}">
          游标阶段：<b>${esc(st.phase)}</b> ｜ @@FETCH_STATUS = <b>${st.fetchStatus === null ? 'NULL' : st.fetchStatus}</b> ｜ 累计毛额 ¥${st.accGross} − 退货 ¥${st.accReturn} = 净额 <b>¥${st.accNet}</b>
          ${res?.errors?.length ? `<br>${esc(res.errors[0].message)}` : ''}
        </div>
        ${renderDataTable(st.rows, ['id', 'coop', 'grossAmount', 'returnAmount'], (_, i) => i === st.cursorIndex ? 'is-active' : '')}
        <pre class="ag14-pre">${esc(st.trace.join('\n'))}</pre>
      `;
    },
    bindEventsFn(root, { runAction }) {
      const onClick = (e) => {
        const b = e.target.closest('[data-act]');
        if (b) runAction(b.dataset.act);
      };
      root.addEventListener('click', onClick);
      return () => root.removeEventListener('click', onClick);
    },
  });
  return host;
}

/* 9. db.tsql-lab (E20 / E21 / E22) */
export function mountTsqlLabWidget(container, ctx = {}) {
  const ep = String(ctx.episodeId || '').toUpperCase();
  const autoTab = ep === 'E21' ? 'batches' : ep === 'E22' ? 'proc' : 'precision';
  const initialState = {
    tab: ctx.config?.defaultTab || autoTab, // 'precision' | 'batches' | 'proc'
    precision: { numA: 5, numB: 2, unitPrice: 19.9, qty: 3, discount: 0.85, bonus: null },
    batchSql: 'DECLARE @Rate DECIMAL(4,2) = 0.85;\nGO\nSELECT 100 * @Rate AS Discounted;',
    proc: { initialStock: 10, mode: 'set_based_proc', batchRows: [{ orderId: 'O2201', qty: 2 }, { orderId: 'O2202', qty: 3 }] },
  };

  const host = createWidgetHost({
    container,
    toolId: DB_TOOL_IDS.TSQL_LAB,
    title: 'T-SQL 变量精度 · GO 批处理与函数 · 存储过程/多行触发器沙盒',
    category: EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
    ctx,
    initialState,
    computeFn(st, action, input) {
      const next = structuredClone(st);
      if (action === 'switch_tab') next.tab = input.tab || 'precision';
      if (action === 'eval_precision') {
        next.precision = { ...next.precision, ...input };
        return { state: next, result: computeTsqlPrecision(next.precision) };
      }
      if (action === 'analyze_batches') {
        if (input.sqlText !== undefined) next.batchSql = input.sqlText;
        return { state: next, result: analyzeTsqlBatchesAndFunctions({ sqlText: next.batchSql, refundCases: input.refundCases, whileConfig: input.whileConfig }) };
      }
      if (action === 'run_proc') {
        next.proc = { ...next.proc, ...input };
        return { state: next, result: runStoredProcAndTriggerLab(next.proc) };
      }
      if (next.tab === 'batches') return { state: next, result: analyzeTsqlBatchesAndFunctions({ sqlText: next.batchSql }) };
      if (next.tab === 'proc') return { state: next, result: runStoredProcAndTriggerLab(next.proc) };
      return { state: next, result: computeTsqlPrecision(next.precision) };
    },
    renderFn(st) {
      const pRes = computeTsqlPrecision(st.precision);
      const bRes = analyzeTsqlBatchesAndFunctions({ sqlText: st.batchSql });
      const spRes = runStoredProcAndTriggerLab(st.proc);
      return `
        <div class="ag14-lab-bar">
          <button type="button" class="ag14-btn ${st.tab === 'precision' ? 'primary' : ''}" data-tab="precision">E20 精度与空值</button>
          <button type="button" class="ag14-btn ${st.tab === 'batches' ? 'primary' : ''}" data-tab="batches">E21 GO 批次与函数</button>
          <button type="button" class="ag14-btn ${st.tab === 'proc' ? 'primary' : ''}" data-tab="proc">E22 存储过程与多行触发器</button>
        </div>
        ${st.tab === 'precision' ? `
          <div class="ag14-lab-bar">
            <label>分子 A <input class="ag14-input" style="width:68px" type="number" data-pf="numA" value="${esc(st.precision.numA)}"></label>
            <label>分母 B <input class="ag14-input" style="width:68px" type="number" data-pf="numB" value="${esc(st.precision.numB)}"></label>
            <label>单价 <input class="ag14-input" style="width:74px" type="number" step="0.01" data-pf="unitPrice" value="${esc(st.precision.unitPrice)}"></label>
            <label>数量 <input class="ag14-input" style="width:60px" type="number" data-pf="qty" value="${esc(st.precision.qty)}"></label>
            <label>折扣 <input class="ag14-input" style="width:66px" type="number" step="0.01" data-pf="discount" value="${esc(st.precision.discount)}"></label>
            <label>补贴/NULL <input class="ag14-input" style="width:74px" type="text" data-pf="bonus" value="${st.precision.bonus === null ? 'NULL' : esc(st.precision.bonus)}"></label>
          </div>
          <div class="ag14-lab-bar">
            <button type="button" class="ag14-btn primary" data-act="eval-precision">执行精度与空值重算</button>
            <button type="button" class="ag14-btn danger" data-act="eval-div0">反例：除零拦截 (numB=0)</button>
            <button type="button" class="ag14-btn" data-act="eval-decimal-fix">修正：60/100 DECIMAL + ISNULL 核算</button>
          </div>
          <div class="${pRes.ok ? 'ag14-status-ok' : 'ag14-status-err'}">${esc(pRes.summary || pRes.errors?.[0]?.message)}</div>
        ` : ''}
        ${st.tab === 'batches' ? `
          <textarea class="ag14-textarea" data-f="batchSql">${esc(st.batchSql)}</textarea>
          <div class="ag14-lab-bar">
            <button type="button" class="ag14-btn danger" data-act="eval-batches">检验 GO 跨批次反例 (Msg 137)</button>
            <button type="button" class="ag14-btn primary" data-act="fix-batches">修正：同批次声明 + 退款分支/WHILE 终止</button>
          </div>
          <div class="${bRes.ok ? 'ag14-status-ok' : 'ag14-status-err'}">${bRes.ok ? `✅ 全部 ${bRes.batchCount} 批次变量作用域校验通过` : esc(bRes.errors.map((e) => e.message).join('；'))}</div>
        ` : ''}
        ${st.tab === 'proc' ? `
          <div class="ag14-lab-bar">
            <button type="button" class="ag14-btn ${st.proc.mode === 'set_based_proc' ? 'primary' : ''}" data-pm="set_based_proc">集合式存储过程 (OUTPUT)</button>
            <button type="button" class="ag14-btn ${st.proc.mode === 'naive_single_row_trigger' ? 'warn' : ''}" data-pm="naive_single_row_trigger">反例：单行触发器漏扣</button>
            <button type="button" class="ag14-btn ${st.proc.mode === 'double_deduct_bug' ? 'danger' : ''}" data-pm="double_deduct_bug">反例：过程+触发器双扣</button>
            <button type="button" class="ag14-btn danger" data-act="proc-overstock">反例：超库存回滚 (@OutCode=-1)</button>
          </div>
          <div class="${spRes.ok ? 'ag14-status-ok' : 'ag14-status-err'}">${esc(spRes.summary || spRes.errors?.[0]?.message)}（剩余库存：${spRes.stockAfter}）</div>
        ` : ''}
      `;
    },
    bindEventsFn(root, { runAction, getState }) {
      const readPrecisionInputs = () => {
        const st = getState().precision;
        const getV = (k, fb) => root.querySelector(`[data-pf="${k}"]`)?.value ?? fb;
        const rawBonus = String(getV('bonus', 'NULL')).trim();
        return {
          numA: Number(getV('numA', st.numA)),
          numB: Number(getV('numB', st.numB)),
          unitPrice: Number(getV('unitPrice', st.unitPrice)),
          qty: Number(getV('qty', st.qty)),
          discount: Number(getV('discount', st.discount)),
          bonus: rawBonus === '' || rawBonus.toUpperCase() === 'NULL' ? null : Number(rawBonus),
        };
      };
      const onClick = (e) => {
        const bt = e.target.closest('[data-tab]');
        if (bt) { runAction('switch_tab', { tab: bt.dataset.tab }); return; }
        const bm = e.target.closest('[data-pm]');
        if (bm) { runAction('run_proc', { mode: bm.dataset.pm, initialStock: 10, batchRows: [{ orderId: 'O2201', qty: 2 }, { orderId: 'O2202', qty: 3 }] }); return; }
        const ba = e.target.closest('[data-act]');
        if (!ba) return;
        const act = ba.dataset.act;
        if (act === 'eval-precision') runAction('eval_precision', readPrecisionInputs());
        else if (act === 'eval-div0') runAction('eval_precision', { ...readPrecisionInputs(), numB: 0 });
        else if (act === 'eval-decimal-fix') runAction('eval_precision', { numA: 60, numB: 100, unitPrice: 19.9, qty: 3, discount: 0.85, bonus: null });
        else if (act === 'eval-batches') runAction('analyze_batches', { sqlText: root.querySelector('[data-f="batchSql"]')?.value ?? getState().batchSql });
        else if (act === 'fix-batches') {
          runAction('analyze_batches', {
            sqlText: 'DECLARE @Rate DECIMAL(4,2) = 0.85;\nSELECT 100 * @Rate AS Discounted;',
            refundCases: [{ paid: 100, refund: 60 }, { paid: 100, refund: 100 }, { paid: 100, refund: 120 }],
            whileConfig: { start: 3, step: -1 },
          });
        } else if (act === 'proc-overstock') {
          runAction('run_proc', { mode: 'set_based_proc', initialStock: 2, batchRows: [{ orderId: 'O2201', qty: 2 }, { orderId: 'O2202', qty: 3 }] });
        }
      };
      const onInput = (e) => {
        if (e.target.dataset.f === 'batchSql') runAction('analyze_batches', { sqlText: e.target.value });
      };
      root.addEventListener('click', onClick);
      root.addEventListener('input', onInput);
      return () => { root.removeEventListener('click', onClick); root.removeEventListener('input', onInput); };
    },
  });
  return host;
}

/* 10. db.dual-session-tx (E23) */
export function mountDualSessionTxWidget(container, ctx = {}) {
  const host = createWidgetHost({
    container,
    toolId: DB_TOOL_IDS.DUAL_SESSION_TX,
    title: '双会话分步事务、锁阻塞、超时退出与释放自有会话引擎',
    category: EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
    ctx,
    initialState: createDualSessionTxState(ctx.config),
    computeFn(st, action, input) {
      return applyDualSessionTxAction(st, { type: action, ...input });
    },
    renderFn(st) {
      const renderSession = (sid) => {
        const s = st.sessions[sid];
        return `<div class="ag14-panel">
          <strong>${esc(s.label)} [${esc(s.status)}]</strong>
          <div style="margin:6px 0">
            <select class="ag14-select" data-iso="${sid}">${['READ UNCOMMITTED', 'READ COMMITTED', 'REPEATABLE READ', 'SERIALIZABLE'].map((iso) => `<option ${s.isolation === iso ? 'selected' : ''}>${iso}</option>`).join('')}</select>
          </div>
          <div class="ag14-lab-bar">
            <button type="button" class="ag14-btn" data-tx="${sid}|begin_tx">BEGIN TRAN</button>
            <button type="button" class="ag14-btn" data-tx="${sid}|select">SELECT P1</button>
            <button type="button" class="ag14-btn primary" data-tx="${sid}|update_deduct">扣减 P1(1箱)</button>
            <button type="button" class="ag14-btn" data-tx="${sid}|commit">COMMIT</button>
            <button type="button" class="ag14-btn warn" data-tx="${sid}|rollback">ROLLBACK</button>
            <button type="button" class="ag14-btn warn" data-tx="${sid}|timeout_exit" ${s.status === 'BLOCKED' ? '' : 'disabled'}>超时退出 (1222)</button>
            <button type="button" class="ag14-btn danger" data-tx="${sid}|release_own_session">释放自有会话</button>
          </div>
          <div style="margin-top:6px;color:#334155">${esc(s.lastMsg)}</div>
        </div>`;
      };
      return `
        <div class="ag14-panel">
          <strong>已提交库基线：</strong>P1 库存 <b>${st.committedData.P1.Stock}</b> 箱 ｜ 订单数 <b>${st.committedData.orderCount}</b> 笔 ｜ 持有锁：
          ${(st.locks.P1 || []).map((l) => `<span class="ag14-chip ${l.mode === 'X' ? 'lock-x' : 'lock-s'}">${esc(l.session)}:${esc(l.mode)}(P1)</span>`).join('') || '无'}
          <button type="button" class="ag14-btn" style="float:right" data-tx="S1|reset">重置 (5箱/4单)</button>
        </div>
        <div class="ag14-panel-grid">${renderSession('S1')}${renderSession('S2')}</div>
        <pre class="ag14-pre">${esc(st.timeline.slice(-8).map((t) => `[#${t.seq} ${t.session}] ${t.action}: ${t.result}`).join('\n'))}</pre>
      `;
    },
    bindEventsFn(root, { runAction }) {
      const onClick = (e) => {
        const b = e.target.closest('[data-tx]');
        if (!b) return;
        const [session, type] = b.dataset.tx.split('|');
        runAction(type, { session });
      };
      const onChange = (e) => {
        if (e.target.dataset.iso) runAction('set_isolation', { session: e.target.dataset.iso, isolation: e.target.value });
      };
      root.addEventListener('click', onClick);
      root.addEventListener('change', onChange);
      return () => { root.removeEventListener('click', onClick); root.removeEventListener('change', onChange); };
    },
  });
  return host;
}

/* 11. db.backup-restore-perm (E24) */
export function mountBackupRestorePermWidget(container, ctx = {}) {
  const initialState = {
    chain: [
      { type: 'FULL', recoveryMode: 'NORECOVERY' },
      { type: 'DIFF', recoveryMode: 'NORECOVERY' },
      { type: 'LOG', recoveryMode: 'RECOVERY' },
    ],
    stopAt: '2026-12-16 14:31:00',
    grants: { kefuViewSelect: true, kefuBaseCustomerSelect: false, kefuOrdersUpdate: false, auditReader: true, auditDelete: false, revokedAfter: true },
  };

  const host = createWidgetHost({
    container,
    toolId: DB_TOOL_IDS.BACKUP_RESTORE_PERM,
    title: 'E24 四表备份恢复链 · STOPAT 时间点 · 四库对比 · 六步最小权限演示器',
    category: EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
    ctx,
    initialState,
    computeFn(st, action, input) {
      const next = structuredClone(st);
      if (action === 'set_chain') {
        if (Array.isArray(input.chain)) next.chain = input.chain;
        if (input.stopAt !== undefined) next.stopAt = input.stopAt;
      } else if (action === 'set_grants') {
        next.grants = { ...next.grants, ...input };
      }
      const chainRes = validateBackupChain(next.chain, { stopAt: next.stopAt });
      const fourDb = compareFourDatabases();
      const permRes = verifyPermissionMatrix(next.grants);
      return {
        state: next,
        result: {
          ...chainRes,
          ok: chainRes.ok && permRes.ok,
          fourDb,
          permRes,
          errors: [...(chainRes.errors || []), ...(permRes.errors || [])],
        },
      };
    },
    renderFn(st) {
      const chainRes = validateBackupChain(st.chain, { stopAt: st.stopAt });
      const fourDb = compareFourDatabases();
      const permRes = verifyPermissionMatrix(st.grants);
      return `
        <div class="ag14-lab-bar">
          <button type="button" class="ag14-btn primary" data-c="valid">正确恢复链 (FULL→DIFF→LOG + STOPAT)</button>
          <button type="button" class="ag14-btn danger" data-c="bad-order">反例：DIFF 放在 LOG 之后</button>
          <button type="button" class="ag14-btn warn" data-c="bad-stopat">反例：STOPAT 晚于误改价</button>
        </div>
        <div class="${chainRes.ok ? 'ag14-status-ok' : 'ag14-status-err'}">恢复链结论：${esc(chainRes.recoveredTarget)} ${chainRes.errors?.[0]?.message || ''}</div>
        <div class="ag14-panel"><strong>四表四库对比（Product / Customer / Orders / OrderItem · 3/4/155 → 4/6/152 → 5/8/148）</strong>${renderDataTable(fourDb.databases, ['name', 'orderCount', 'orderItemCount', 'totalStock', 'p1Price', 'verdict'])}</div>
        <div class="${permRes.ok ? 'ag14-status-ok' : 'ag14-status-err'}">${esc(permRes.summary)}</div>
        <div class="ag14-panel"><strong>08 六步最小权限与 REVERT 核验</strong>${renderDataTable(permRes.steps, ['step', 'actor', 'action', 'code'])}</div>
      `;
    },
    bindEventsFn(root, { runAction }) {
      const onClick = (e) => {
        const b = e.target.closest('[data-c]');
        if (!b) return;
        if (b.dataset.c === 'valid') {
          runAction('set_chain', { chain: [{ type: 'FULL', recoveryMode: 'NORECOVERY' }, { type: 'DIFF', recoveryMode: 'NORECOVERY' }, { type: 'LOG', recoveryMode: 'RECOVERY' }], stopAt: '2026-12-16 14:31:00' });
        } else if (b.dataset.c === 'bad-order') {
          runAction('set_chain', { chain: [{ type: 'FULL', recoveryMode: 'NORECOVERY' }, { type: 'LOG', recoveryMode: 'NORECOVERY' }, { type: 'DIFF', recoveryMode: 'RECOVERY' }], stopAt: '2026-12-16 14:31:00' });
        } else if (b.dataset.c === 'bad-stopat') {
          runAction('set_chain', { chain: [{ type: 'FULL', recoveryMode: 'NORECOVERY' }, { type: 'DIFF', recoveryMode: 'NORECOVERY' }, { type: 'LOG', recoveryMode: 'RECOVERY' }], stopAt: '2026-12-16 14:35:00' });
        }
      };
      root.addEventListener('click', onClick);
      return () => root.removeEventListener('click', onClick);
    },
  });
  host.runAction('validate', { __silentInit: true });
  return host;
}
