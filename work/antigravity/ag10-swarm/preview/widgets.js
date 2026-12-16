/**
 * 星火数科 · 湘农鲜达（AG10）全学期 24 课课堂互动组件渲染层
 * 零外部依赖、纯 ES Modules，底层计算全部委托给 ./widgets-compute.mjs。
 *
 * 关键保障：
 * 1. E01–E24 全部 24 课均有专属互动组件，绝不套壳敷衍。
 * 2. 所有组件顶部显式展示三类官方运行方式之一：[沙盒实时计算] / [教学模拟与预设推演] / [SQL Server 真实执行(待实机接入)]。
 * 3. 修复 AG10-P1-003 (E17 0/0 分母与四类情景)、AG10-P1-004 (E10 真实状态机)、AG10-P1-005 (E11/E13/E14 严格隔离)。
 * 4. 全面防呆（空值/0/负数/超大数/错序/高频连点/零 NaN/零 Infinity），切课自动清理定时器与状态。
 */

import {
  RUNTIME_MODES,
  EPISODE_WIDGET_META,
  WIDGET_CATALOG,
  EPISODE_WIDGET_MAP,
  getWidgetMeta,
  resolveWidgetType,
  computeE01Onboarding,
  computeE02ExcelDiff,
  computeE03EntityPrice,
  E04_SCHEMA_DEF,
  createE04ErState,
  applyE04Action,
  computeE05DesignImpact,
  computeE06RelationalAlgebra,
  computeE07CalculusSafety,
  computeE08ConnectionDiag,
  createE09ConstraintState,
  applyE09Action,
  createE10SchemaState,
  applyE10Action,
  E11_DEFAULT_FDS,
  computeAttributeClosure,
  createE11AnomalyState,
  applyE11Anomaly,
  createE12DmlState,
  applyE12Action,
  createE13NormalizationState,
  applyE13Action,
  E14_DEFAULT_BASE_ROWS,
  E14_SEVEN_TABLES,
  computeE14LosslessJoin,
  verifyE14SevenTables,
  E15_DEFAULT_ORDERS,
  computeE15MultiQuery,
  E16_DEFAULT_PRODUCTS,
  computeE16NullLogic,
  E17_DEFAULT_COOPS,
  normalizeE17Coops,
  computeE17ReportMetrics,
  computeE18ViewIndexCost,
  E19_DEFAULT_ROWS,
  createE19CursorState,
  applyE19Action,
  computeE20TsqlPrecision,
  analyzeE21TsqlBatches,
  evalE21RefundBranch,
  computeE22ProcTrigger,
  computeE23Concurrency,
  E24_FOUR_TABLES,
  computeE24BackupSecurity,
} from './widgets-compute.mjs';

export {
  RUNTIME_MODES,
  EPISODE_WIDGET_META,
  WIDGET_CATALOG,
  EPISODE_WIDGET_MAP,
  getWidgetMeta,
  resolveWidgetType,
};

function esc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function runtimeBadgeHtml(mode, secondary = null) {
  const cls = mode === RUNTIME_MODES.SANDBOX_LIVE
    ? 'badge-green'
    : mode === RUNTIME_MODES.SQLSERVER_PENDING
      ? 'badge-amber'
      : 'badge-teal';
  return `<span class="badge ${cls}" data-runtime-mode="${esc(mode)}">${esc(mode)}</span>${
    secondary ? ` <span class="badge badge-amber" data-secondary-mode="${esc(secondary)}">${esc(secondary)}</span>` : ''
  }`;
}

function renderSimpleTable(rows, highlightFn) {
  if (!rows || !rows.length) return '<div style="color:var(--text-muted);padding:8px;">（空结果集 0 行）</div>';
  const cols = Object.keys(rows[0]);
  return `<table class="data-table">
    <thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((r) => `<tr class="${highlightFn?.(r) || ''}">${cols.map((c) => `<td>${esc(r[c] === null ? 'NULL' : r[c])}</td>`).join('')}</tr>`).join('')}</tbody>
  </table>`;
}

/* ============================================================================
 * E01: 入职首单字段对齐与连接参数实时核验台
 * ============================================================================ */
function mountE01Onboarding(container, ctx) {
  let server = '.\\SQLEXPRESS';
  let database = 'XN_Stu01';
  let authMode = 'windows';
  let username = '';
  let slips = [
    { orderId: 'ORD-001', customer: '陈明远', item: '黔阳冰糖橙', qty: 5, unitPrice: 38 },
    { orderId: 'ORD-002', customer: '陈志强', item: '麻阳冰糖橙礼盒', qty: 3, unitPrice: 58 },
  ];

  function render() {
    const res = computeE01Onboarding({ server, database, authMode, username, slips });
    container.innerHTML = `
      <div class="widget-toolbar">
        <div>
          <strong>E01 · 入职首单字段对齐与连接参数核验台</strong>
          ${runtimeBadgeHtml(res.runtimeMode)}
          <span class="badge ${res.ready ? 'badge-green' : 'badge-red'}">${res.ready ? '✅ 校验通过' : `❌ 发现 ${res.errors.length} 项阻塞`}</span>
        </div>
        <div class="control-group">
          <button class="btn btn-sm btn-warn" data-act="test-master">反例：切到 master 库</button>
          <button class="btn btn-sm btn-danger" data-act="test-dup">反例：制造重复单号</button>
          <button class="btn btn-sm" data-act="reset">↺ 重置本课</button>
        </div>
      </div>
      <div class="grid-2">
        <div class="card">
          <h4 class="card-title">1. SSMS 首次连接参数检查</h4>
          <div style="display:grid;gap:8px;margin-top:8px;">
            <label>服务器实例名：<input type="text" data-in="server" value="${esc(server)}" style="width:100%;padding:6px;border:1px solid var(--border-strong);border-radius:6px;"></label>
            <label>目标数据库名：<input type="text" data-in="database" value="${esc(database)}" style="width:100%;padding:6px;border:1px solid var(--border-strong);border-radius:6px;"></label>
            <label>身份验证：
              <select data-in="authMode" style="padding:5px 8px;border:1px solid var(--border-strong);border-radius:6px;">
                <option value="windows" ${authMode === 'windows' ? 'selected' : ''}>Windows 身份验证</option>
                <option value="sql" ${authMode === 'sql' ? 'selected' : ''}>SQL Server 身份验证</option>
              </select>
            </label>
            ${authMode === 'sql' ? `<label>登录名：<input type="text" data-in="username" value="${esc(username)}" placeholder="如 sa 或 stu01" style="width:100%;padding:6px;border:1px solid var(--border-strong);border-radius:6px;"></label>` : ''}
          </div>
        </div>
        <div class="card">
          <h4 class="card-title">2. 首单纸条实时汇总（改数量即刻复算）</h4>
          <table class="data-table" style="margin-top:8px;">
            <thead><tr><th>订单号</th><th>客户</th><th>商品</th><th>箱数</th><th>单价</th></tr></thead>
            <tbody>
              ${slips.map((s, idx) => `<tr>
                <td><input type="text" data-slip-id="${idx}" value="${esc(s.orderId)}" style="width:92px;padding:3px 5px;border:1px solid var(--border-strong);border-radius:4px;"></td>
                <td>${esc(s.customer)}</td>
                <td>${esc(s.item)}</td>
                <td><input type="number" min="0" data-slip-qty="${idx}" value="${s.qty}" style="width:64px;padding:3px 5px;border:1px solid var(--border-strong);border-radius:4px;"></td>
                <td>¥${s.unitPrice}</td>
              </tr>`).join('')}
            </tbody>
          </table>
          <div style="margin-top:8px;font-weight:600;">合计：${res.totalQty} 箱 ｜ 总额：¥${res.totalAmount.toFixed(2)}</div>
        </div>
      </div>
      <div class="card" style="background:${res.ready ? 'var(--success-soft)' : 'var(--danger-soft)'};">
        <strong>实时核验诊断：</strong>
        ${res.ready ? '✅ 连接库名安全且纸单字段无重复/非法数量，可进入首日工作流。' : `<ul style="margin:6px 0 0 18px;">${res.errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>`}
      </div>
    `;
    container.querySelectorAll('[data-in]').forEach((el) => {
      el.addEventListener('change', () => {
        const k = el.dataset.in;
        if (k === 'server') server = el.value;
        if (k === 'database') database = el.value;
        if (k === 'authMode') authMode = el.value;
        if (k === 'username') username = el.value;
        render();
      });
    });
    container.querySelectorAll('[data-slip-qty]').forEach((el) => {
      el.addEventListener('change', () => {
        slips[Number(el.dataset.slipQty)].qty = Number(el.value);
        render();
      });
    });
    container.querySelectorAll('[data-slip-id]').forEach((el) => {
      el.addEventListener('change', () => {
        slips[Number(el.dataset.slipId)].orderId = el.value;
        render();
      });
    });
    container.querySelector('[data-act="test-master"]')?.addEventListener('click', () => { database = 'master'; render(); });
    container.querySelector('[data-act="test-dup"]')?.addEventListener('click', () => { slips[1].orderId = slips[0].orderId; render(); });
    container.querySelector('[data-act="reset"]')?.addEventListener('click', reset);
    ctx.onEvidence?.({ widgetType: 'e01_onboarding_triage', episodeId: 'E01', runtimeMode: res.runtimeMode, ready: res.ready, totalAmount: res.totalAmount });
  }

  function reset() {
    server = '.\\SQLEXPRESS';
    database = 'XN_Stu01';
    authMode = 'windows';
    username = '';
    slips = [
      { orderId: 'ORD-001', customer: '陈明远', item: '黔阳冰糖橙', qty: 5, unitPrice: 38 },
      { orderId: 'ORD-002', customer: '陈志强', item: '麻阳冰糖橙礼盒', qty: 3, unitPrice: 58 },
    ];
    render();
  }

  render();
  return { reset };
}

/* ============================================================================
 * E02: 三份“最终版”台账覆盖回放与权限矩阵
 * ============================================================================ */
function mountExcelVersionDiff(container, ctx) {
  const cfg = ctx.interactions?.primaryWidget?.config || {};
  const defaultVersions = [
    {
      id: 'v1', label: 'v1 · 助农进销存_最终版.xlsx', time: '09:00', author: '周明（老周）',
      note: '初始台账分发到工作群，合作社与仓库同时下载本地副本。',
      rows: [
        { orderId: 'ORD-001', customer: '陈明远', address: '黔阳老街12号', qty: 5, status: '待发货' },
        { orderId: 'ORD-002', customer: '陈志强', address: '麻阳东路8号', qty: 3, status: '已发货' },
      ],
    },
    {
      id: 'v2', label: 'v2 · 助农进销存_最终版2.xlsx', time: '09:20', author: '桥头社负责人',
      note: '合作社将 ORD-001 收货地址更新为“黔阳新农贸3栋”，上传覆盖。',
      rows: [
        { orderId: 'ORD-001', customer: '陈明远', address: '黔阳新农贸3栋', qty: 5, status: '待发货' },
        { orderId: 'ORD-002', customer: '陈志强', address: '麻阳东路8号', qty: 3, status: '已发货' },
      ],
    },
    {
      id: 'v3', label: 'v3 · 助农进销存_绝对最终版.xlsx', time: '09:35', author: '仓库老赵',
      note: '仓库基于 09:00 旧副本改数量为 3 箱并保存，直接覆盖掉 09:20 的新地址！',
      rows: [
        { orderId: 'ORD-001', customer: '陈明远', address: '黔阳老街12号', qty: 3, status: '部分发出' },
        { orderId: 'ORD-002', customer: '陈志强', address: '麻阳东路8号', qty: 3, status: '已发货' },
      ],
    },
  ];
  const versions = Array.isArray(cfg.versions) && cfg.versions.length >= 2 ? cfg.versions : defaultVersions;
  const permissionQuestions = Array.isArray(cfg.permissionQuestions) && cfg.permissionQuestions.length
    ? cfg.permissionQuestions
    : [
        { id: 'perm-1', role: '仓库管理员（老赵）', prompt: '仓库员登记发货箱数，是否应拥有直接覆盖“收货地址”或删表权限？', options: ['只授予发货数量/物流状态更新权限（最小权限）', '授予整张台账完全覆盖权限'], answerIndex: 0, reason: 'DBMS 按列与操作隔离职责，避免误覆盖地址。' },
        { id: 'perm-2', role: '并发保存冲突', prompt: '09:20 改地址与 09:35 改数量基于旧副本保存，属于哪类问题？', options: ['丢失更新（Lost Update）', '数据压缩误差'], answerIndex: 0, reason: '文件共享缺少行锁与事务隔离。' },
      ];

  let stepIdx = 0;
  let timer = null;
  const answers = {};

  function render() {
    const diff = computeE02ExcelDiff(versions, stepIdx, answers, permissionQuestions);
    const cur = versions[diff.stepIdx];
    const prev = diff.stepIdx > 0 ? versions[diff.stepIdx - 1] : null;
    const cols = Object.keys(cur.rows?.[0] || { orderId: '', customer: '', address: '', qty: '', status: '' });
    const colLabel = { orderId: '单号', customer: '客户', address: '收货地址', qty: '箱数', status: '状态' };

    container.innerHTML = `
      <div class="widget-toolbar">
        <div>
          <strong>E02 · 台账版本覆盖回放（第 ${diff.stepIdx + 1} / ${versions.length} 步）</strong>
          ${runtimeBadgeHtml(RUNTIME_MODES.TEACHING_SIM)}
          <span class="badge badge-blue">${esc(cur.time || '')} · ${esc(cur.author || '')}</span>
        </div>
        <div class="control-group">
          <button class="btn btn-sm" data-act="prev" ${diff.stepIdx === 0 ? 'disabled' : ''}>← 上一版本</button>
          <button class="btn btn-sm btn-primary" data-act="next" ${diff.stepIdx === versions.length - 1 ? 'disabled' : ''}>下一版本 →</button>
          <button class="btn btn-sm btn-accent" data-act="play">${timer ? '⏹ 停止回放' : '▶ 自动回放'}</button>
          <button class="btn btn-sm" data-act="reset">↺ 重置本课</button>
        </div>
      </div>
      <div class="card" style="background:var(--surface-alt);">
        <div><strong>当前文件：</strong>${esc(cur.label || cur.id)}</div>
        <div style="color:var(--text-muted);margin-top:4px;">${esc(cur.summary || cur.note || '')}</div>
        ${diff.lostUpdateDetected ? `<div style="margin-top:8px;padding:8px 10px;border-radius:6px;background:var(--danger-soft);color:var(--danger);font-weight:600;">⚠ 检测到丢失更新（Lost Update）：${diff.overwrittenCells.map((c) => `${c.orderId}.${c.field} 丢掉了“${c.lostValue}”`).join('；')}</div>` : ''}
      </div>
      <table class="data-table">
        <thead><tr>${cols.map((c) => `<th>${esc(colLabel[c] || c)}</th>`).join('')}</tr></thead>
        <tbody>
          ${(cur.rows || []).map((row) => `<tr>${cols.map((c) => {
            const ow = diff.overwrittenCells.find((x) => x.orderId === row.orderId && x.field === c);
            const ch = diff.changedCells.find((x) => x.orderId === row.orderId && x.field === c);
            const cls = ow ? 'cell-overwritten' : ch ? 'cell-changed' : '';
            const tip = ow ? `（覆盖丢失：${ow.lostValue}）` : ch ? `（原：${ch.from}）` : '';
            return `<td class="${cls}">${esc(row[c])} <span style="font-size:12px;">${esc(tip)}</span></td>`;
          }).join('')}</tr>`).join('')}
        </tbody>
      </table>
      <div class="card" style="margin-top:12px;">
        <h4 class="card-title">权限边界判断（已答对 ${diff.permCorrect}/${diff.permTotal}）</h4>
        ${permissionQuestions.map((q, qIdx) => {
          const opts = Array.isArray(q.options) && q.options.length ? q.options : ['最小权限', '全表覆盖'];
          const correctIdx = Number.isInteger(q.answerIndex) ? q.answerIndex : 0;
          const picked = answers[q.id];
          return `<div style="padding:8px;border:1px solid var(--border);border-radius:6px;margin-top:8px;">
            <div><strong>Q${qIdx + 1} [${esc(q.role || '岗位')}]：</strong>${esc(q.prompt)}</div>
            <div class="tag-row" style="margin-top:6px;">
              ${opts.map((opt, oIdx) => `<button class="btn btn-sm ${picked === oIdx ? (oIdx === correctIdx ? 'btn-accent' : 'btn-danger') : ''}" data-q="${esc(q.id)}" data-opt="${oIdx}">${esc(opt)}</button>`).join('')}
            </div>
            ${picked !== undefined ? `<div style="margin-top:4px;font-size:13px;color:${picked === correctIdx ? 'var(--success)' : 'var(--danger)'};">${picked === correctIdx ? '✅ ' : '❌ '}${esc(q.reason || '')}</div>` : ''}
          </div>`;
        }).join('')}
      </div>
    `;
    container.querySelector('[data-act="prev"]')?.addEventListener('click', () => { if (stepIdx > 0) { stepIdx -= 1; render(); } });
    container.querySelector('[data-act="next"]')?.addEventListener('click', () => { if (stepIdx < versions.length - 1) { stepIdx += 1; render(); } });
    container.querySelector('[data-act="play"]')?.addEventListener('click', () => {
      if (timer) { clearInterval(timer); timer = null; render(); return; }
      stepIdx = 0; render();
      timer = setInterval(() => {
        if (stepIdx < versions.length - 1) { stepIdx += 1; render(); }
        else { clearInterval(timer); timer = null; render(); }
      }, 1400);
    });
    container.querySelector('[data-act="reset"]')?.addEventListener('click', reset);
    container.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => { answers[b.dataset.q] = Number(b.dataset.opt); render(); }));
    ctx.onEvidence?.({ widgetType: 'excel_version_diff', episodeId: 'E02', runtimeMode: RUNTIME_MODES.TEACHING_SIM, currentVersion: cur.id, permCorrect: diff.permCorrect });
  }

  function reset() {
    if (timer) { clearInterval(timer); timer = null; }
    stepIdx = 0;
    for (const k of Object.keys(answers)) delete answers[k];
    render();
  }

  render();
  return { reset, destroy() { if (timer) clearInterval(timer); } };
}

/* ============================================================================
 * E03: 纸单字段归类与历史成交价实时复算台
 * ============================================================================ */
function mountEntityFieldClassifier(container, ctx) {
  const cfg = ctx.interactions?.primaryWidget?.config || {};
  const entities = Array.isArray(cfg.entities) && cfg.entities.length ? cfg.entities : ['顾客', '商品', '订单', '订单明细'];
  const defaultFields = [
    { id: 'f1', label: '顾客编号 (CustomerID)', sampleValue: 'C1 / C2', targetEntity: '顾客', explanation: '区分同名“陈老师”的唯一标识。' },
    { id: 'f2', label: '顾客姓名 (CustomerName)', sampleValue: '陈明远 / 陈志强', targetEntity: '顾客', explanation: '顾客姓名可重名，不能单独做主码。' },
    { id: 'f4', label: '商品编号 (ProductID)', sampleValue: 'P1', targetEntity: '商品', explanation: '唯一标识农产品。' },
    { id: 'f6', label: '当前标价 (ListPrice)', sampleValue: '38→45元', targetEntity: '商品', explanation: '商品当前对外标价，会随行情调整。' },
    { id: 'f8', label: '订单号 (OrderID)', sampleValue: 'ORD-001', targetEntity: '订单', explanation: '唯一标识交易单头。' },
    { id: 'f11', label: '购买数量 (Quantity)', sampleValue: '5 箱', targetEntity: '订单明细', explanation: '多对多联系属性。' },
    { id: 'f12', label: '成交单价 (DealPrice)', sampleValue: '38.00 元（历史锁定）', targetEntity: '订单明细', explanation: '必须落盘在订单明细，避免今日涨价篡改昨日账单！' },
  ];
  const fields = Array.isArray(cfg.sourceSlip?.fields) && cfg.sourceSlip.fields.length ? cfg.sourceSlip.fields : defaultFields;
  const placed = {};
  let selectedFieldId = null;
  let checked = false;
  let currentListPrice = 45;
  let qty = 5;

  function render() {
    const res = computeE03EntityPrice(fields, placed, { historyDealPrice: 38, currentListPrice, qty, dealPriceFrozen: placed.f12 === '订单明细' });
    const unplaced = fields.filter((f) => !placed[f.id]);
    container.innerHTML = `
      <div class="widget-toolbar">
        <div>
          <strong>E03 · 纸单字段归类与历史成交价实时复算台</strong>
          ${runtimeBadgeHtml(res.runtimeMode)}
          <span class="badge badge-blue">已归类 ${res.assigned} / ${res.total}</span>
          ${checked ? `<span class="badge ${res.allCorrect ? 'badge-green' : 'badge-amber'}">核验 ${res.correct} / ${res.total}</span>` : ''}
        </div>
        <div class="control-group">
          <button class="btn btn-sm btn-primary" data-act="check">✓ 核验归类</button>
          <button class="btn btn-sm" data-act="autofill">演示标准归类</button>
          <button class="btn btn-sm" data-act="reset">↺ 重置本课</button>
        </div>
      </div>
      <div class="card" style="background:var(--surface-alt);">
        <div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;">
          <strong>历史成交价实时复算：</strong>
          <label>今日商品标价：<input type="number" min="0" data-in="listPrice" value="${res.currentListPrice}" style="width:76px;padding:4px;border:1px solid var(--border-strong);border-radius:5px;"> 元</label>
          <label>昨日下单箱数：<input type="number" min="0" data-in="qty" value="${res.qty}" style="width:66px;padding:4px;border:1px solid var(--border-strong);border-radius:5px;"> 箱</label>
          <span>昨日应结（锁定38元）：<strong>¥${res.trueBill.toFixed(2)}</strong></span>
          <span>当前归类算得：<strong style="color:${res.hasPriceDistortion ? 'var(--danger)' : 'var(--success)'};">¥${res.computedBill.toFixed(2)}</strong>（偏差 ${res.distortion >= 0 ? '+' : ''}¥${res.distortion.toFixed(2)}）</span>
        </div>
      </div>
      <div class="card">
        <div style="font-weight:700;margin-bottom:6px;">待归类字段（先点字段再点实体框，共 ${unplaced.length} 项）</div>
        <div class="tag-row">
          ${unplaced.length ? unplaced.map((f) => `<button class="btn btn-sm ${selectedFieldId === f.id ? 'btn-primary' : ''}" data-field="${esc(f.id)}">${esc(f.label)}</button>`).join('') : '<span style="color:var(--success);">全部已归类！</span>'}
        </div>
      </div>
      <div class="bucket-grid">
        ${entities.map((ent) => {
          const items = fields.filter((f) => placed[f.id] === ent);
          return `<div class="drop-bucket" data-bucket="${esc(ent)}">
            <div style="font-weight:700;margin-bottom:6px;">📦 ${esc(ent)} (${items.length})</div>
            <div class="tag-row">${items.map((f) => `<button class="btn btn-sm ${checked ? (f.targetEntity === ent ? 'btn-accent' : 'btn-danger') : ''}" data-unplace="${esc(f.id)}">${esc(f.label)} ✕</button>`).join('')}</div>
          </div>`;
        }).join('')}
      </div>
    `;
    container.querySelector('[data-in="listPrice"]')?.addEventListener('change', (e) => { currentListPrice = Number(e.target.value); render(); });
    container.querySelector('[data-in="qty"]')?.addEventListener('change', (e) => { qty = Number(e.target.value); render(); });
    container.querySelectorAll('[data-field]').forEach((b) => b.addEventListener('click', () => { selectedFieldId = b.dataset.field; render(); }));
    container.querySelectorAll('[data-unplace]').forEach((b) => b.addEventListener('click', (ev) => { ev.stopPropagation(); delete placed[b.dataset.unplace]; checked = false; render(); }));
    container.querySelectorAll('[data-bucket]').forEach((b) => b.addEventListener('click', () => { if (selectedFieldId) { placed[selectedFieldId] = b.dataset.bucket; selectedFieldId = null; checked = false; render(); } }));
    container.querySelector('[data-act="check"]')?.addEventListener('click', () => { checked = true; render(); });
    container.querySelector('[data-act="autofill"]')?.addEventListener('click', () => { fields.forEach((f) => { placed[f.id] = f.targetEntity; }); checked = true; render(); });
    container.querySelector('[data-act="reset"]')?.addEventListener('click', reset);
    ctx.onEvidence?.({ widgetType: 'entity_field_classifier', episodeId: 'E03', runtimeMode: res.runtimeMode, correct: res.correct, total: res.total, distortion: res.distortion });
  }

  function reset() {
    for (const k of Object.keys(placed)) delete placed[k];
    selectedFieldId = null;
    checked = false;
    currentListPrice = 45;
    qty = 5;
    render();
  }
  render();
  return { reset };
}

/* ============================================================================
 * E04: E-R 图 M:N 转关系模式（PK/FK 与一单多品实算）
 * ============================================================================ */
function mountErToRelationMapper(container, ctx) {
  let st = createE04ErState();

  function render() {
    let correct = 0;
    let total = 0;
    E04_SCHEMA_DEF.forEach((t) => t.cols.forEach((c) => {
      total += 1;
      if (st.userTags[`${t.table}.${c.name}`] === c.expected) correct += 1;
    }));
    container.innerHTML = `
      <div class="widget-toolbar">
        <div>
          <strong>E04 · E-R 图 M:N 转换与主外键实算</strong>
          ${runtimeBadgeHtml(RUNTIME_MODES.SANDBOX_LIVE)}
          ${st.checkedKeys ? `<span class="badge ${correct === total ? 'badge-green' : 'badge-amber'}">PK/FK 核对 ${correct}/${total}</span>` : ''}
        </div>
        <div class="control-group">
          <button class="btn btn-sm ${st.mode === 'direct' ? 'btn-danger' : ''}" data-mode="direct">反例：错误直连</button>
          <button class="btn btn-sm ${st.mode === 'bridge' ? 'btn-primary' : ''}" data-mode="bridge">正解：OrderItem 中间表</button>
          <button class="btn btn-sm btn-accent" data-act="check">✓ 校验 PK/FK</button>
          <button class="btn btn-sm" data-act="fill">标出标准 PK/FK</button>
          <button class="btn btn-sm" data-act="reset">↺ 重置本课</button>
        </div>
      </div>
      <div class="grid-2">
        <div class="card">
          <h4 class="card-title">1. 点击字段循环标定 NONE → PK → FK → PK+FK</h4>
          ${E04_SCHEMA_DEF.map((t) => `<div style="margin-top:8px;padding:8px;border:1px solid var(--border);border-radius:6px;">
            <div style="font-weight:700;margin-bottom:4px;">${esc(t.table)}</div>
            <div class="tag-row">${t.cols.map((c) => {
              const key = `${t.table}.${c.name}`;
              const tag = st.userTags[key];
              const ok = tag === c.expected;
              return `<button class="btn btn-sm" data-col="${esc(key)}" style="${st.checkedKeys ? (ok ? 'border-color:var(--success);background:var(--success-soft);' : 'border-color:var(--danger);background:var(--danger-soft);') : ''}">${esc(c.name)} [${esc(tag)}]</button>`;
            }).join('')}</div>
          </div>`).join('')}
        </div>
        <div class="card">
          <h4 class="card-title">2. 一单多品 & 约束实时写入验证</h4>
          <div class="tag-row" style="margin:8px 0;">
            <button class="btn btn-sm btn-primary" data-ins="O101|P4|山南生态蜜柚|2|42">+ O101 追加 P4 蜜柚</button>
            <button class="btn btn-sm btn-warn" data-ins="O101|P1|黔阳冰糖橙|1|38">反例：重复主键 (O101,P1)</button>
            <button class="btn btn-sm btn-danger" data-ins="O101|P999|不存在商品|1|10">反例：非法外键 P999</button>
          </div>
          <div style="padding:8px;border-radius:6px;background:${st.lastResult.ok ? 'var(--success-soft)' : 'var(--danger-soft)'};margin-bottom:8px;">${esc(st.lastResult.message)}</div>
          ${renderSimpleTable(st.orderItems)}
        </div>
      </div>
    `;
    container.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { st = applyE04Action(st, { type: 'set_mode', mode: b.dataset.mode }); render(); }));
    container.querySelectorAll('[data-col]').forEach((b) => b.addEventListener('click', () => { st = applyE04Action(st, { type: 'cycle_tag', key: b.dataset.col }); render(); }));
    container.querySelector('[data-act="check"]')?.addEventListener('click', () => { st = applyE04Action(st, { type: 'check_keys' }); render(); });
    container.querySelector('[data-act="fill"]')?.addEventListener('click', () => { st = applyE04Action(st, { type: 'fill_keys' }); render(); });
    container.querySelector('[data-act="reset"]')?.addEventListener('click', reset);
    container.querySelectorAll('[data-ins]').forEach((b) => b.addEventListener('click', () => {
      const [orderId, productId, productName, qty, price] = b.dataset.ins.split('|');
      st = applyE04Action(st, { type: 'insert_item', orderId, productId, productName, qty: Number(qty), price: Number(price) });
      render();
    }));
    ctx.onEvidence?.({ widgetType: 'er_to_relation_mapper', episodeId: 'E04', runtimeMode: RUNTIME_MODES.SANDBOX_LIVE, mode: st.mode, rowCount: st.orderItems.length, keyScore: `${correct}/${total}` });
  }
  function reset() { st = createE04ErState(); render(); }
  render();
  return { reset };
}

/* ============================================================================
 * E05: 逻辑设计与物理设计变更影响实时评估器
 * ============================================================================ */
function mountE05DesignImpact(container, ctx) {
  let changes = { add_index: true, move_filegroup: false, compress_page: false, rename_col: false, split_table_with_view: false, drop_fk_col: false };
  const labels = {
    add_index: '[物理] 在 Orders(OrderTime) 新建非聚集索引',
    move_filegroup: '[物理] 迁移历史订单表至独立文件组/SSD',
    compress_page: '[物理] 启用 PAGE 数据页压缩',
    rename_col: '[逻辑·破坏] Product.UnitPrice 直接改名（无兼容视图）',
    split_table_with_view: '[逻辑·兼容] 拆表并用外模式视图兼容旧查询',
    drop_fk_col: '[逻辑·破坏] 删除 Orders.CustomerID 外键列',
  };
  function render() {
    const res = computeE05DesignImpact(changes);
    container.innerHTML = `
      <div class="widget-toolbar">
        <div>
          <strong>E05 · 逻辑设计与物理设计变更影响实时评估器</strong>
          ${runtimeBadgeHtml(res.runtimeMode)}
          <span class="badge ${res.logicalIndependenceHeld ? 'badge-green' : 'badge-red'}">${res.logicalIndependenceHeld ? '应用 SQL 兼容' : '应用 SQL 报错'}</span>
        </div>
        <div class="control-group"><button class="btn btn-sm" data-act="reset">↺ 重置本课</button></div>
      </div>
      <div class="card">
        <div style="display:grid;gap:8px;">
          ${Object.entries(labels).map(([k, txt]) => `<label style="display:flex;gap:8px;align-items:center;cursor:pointer;"><input type="checkbox" data-chk="${k}" ${changes[k] ? 'checked' : ''}><span>${esc(txt)}</span></label>`).join('')}
        </div>
      </div>
      <div class="stats-strip" style="margin-bottom:10px;">
        <div class="stat-box"><div class="stat-val">${res.physicalCount} 项</div><div class="stat-label">物理层变更</div></div>
        <div class="stat-box"><div class="stat-val">${res.logicalCount} 项</div><div class="stat-label">逻辑层变更</div></div>
        <div class="stat-box"><div class="stat-val">${res.estQueryMs} ms</div><div class="stat-label">预估查询耗时</div></div>
      </div>
      <div class="card" style="background:${res.logicalIndependenceHeld ? 'var(--success-soft)' : 'var(--danger-soft)'};">${esc(res.verdict)}</div>
    `;
    container.querySelectorAll('[data-chk]').forEach((el) => el.addEventListener('change', () => { changes[el.dataset.chk] = el.checked; render(); }));
    container.querySelector('[data-act="reset"]')?.addEventListener('click', reset);
    ctx.onEvidence?.({ widgetType: 'e05_logical_physical_impact', episodeId: 'E05', runtimeMode: res.runtimeMode, estQueryMs: res.estQueryMs, logicalIndependenceHeld: res.logicalIndependenceHeld });
  }
  function reset() { changes = { add_index: true, move_filegroup: false, compress_page: false, rename_col: false, split_table_with_view: false, drop_fk_col: false }; render(); }
  render();
  return { reset };
}

/* ============================================================================
 * E06: 关系代数 σ/π/⋈/− 实时运算推演器
 * ============================================================================ */
function mountRelationalAlgebraStepper(container, ctx) {
  let orders = [
    { OrderID: 'O1', ProductID: 'P1', Status: 'Paid', Amount: 100 },
    { OrderID: 'O2', ProductID: 'P2', Status: 'Paid', Amount: 200 },
    { OrderID: 'O3', ProductID: 'P4', Status: 'Cancelled', Amount: 60 },
  ];
  let mode = 'right_difference';
  let stepIdx = 0;

  function render() {
    const res = computeE06RelationalAlgebra({ OrderPaid: orders }, mode, stepIdx);
    const st = res.currentStep;
    container.innerHTML = `
      <div class="widget-toolbar">
        <div>
          <strong>E06 · 关系代数 σ/π/⋈/− 实时运算推演器</strong>
          ${runtimeBadgeHtml(res.runtimeMode)}
          <span class="badge ${st.hasCoopC ? 'badge-green' : 'badge-red'}">COOP_C：${st.hasCoopC ? '在当前集合中 ✓' : '不在当前集合 ✗'}</span>
        </div>
        <div class="control-group">
          <button class="btn btn-sm ${mode === 'wrong_order_first' ? 'btn-danger' : ''}" data-mode="wrong_order_first">反例：从订单内连接</button>
          <button class="btn btn-sm ${mode === 'right_difference' ? 'btn-primary' : ''}" data-mode="right_difference">正解：差运算 R − S</button>
          <button class="btn btn-sm btn-warn" data-act="toggle-o3">切换 O3 状态（当前：${esc(orders[2].Status)}）</button>
          <button class="btn btn-sm" data-act="reset">↺ 重置本课</button>
        </div>
      </div>
      <div class="tag-row" style="margin-bottom:10px;">
        ${res.steps.map((s, idx) => `<button class="btn btn-sm ${idx === res.stepIdx ? 'btn-primary' : ''}" data-step="${idx}">Step ${idx + 1} · ${esc(s.op)} (${s.rows.length}行)</button>`).join('')}
      </div>
      <div class="card">
        <div class="code-block">${esc(st.formula)}</div>
        ${renderSimpleTable(st.rows, (r) => (Object.values(r).includes('COOP_C') ? 'row-highlight' : ''))}
        <div style="margin-top:8px;color:var(--text-muted);">${esc(st.note)}</div>
      </div>
    `;
    container.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { mode = b.dataset.mode; stepIdx = 0; render(); }));
    container.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', () => { stepIdx = Number(b.dataset.step); render(); }));
    container.querySelector('[data-act="toggle-o3"]')?.addEventListener('click', () => { orders[2].Status = orders[2].Status === 'Cancelled' ? 'Paid' : 'Cancelled'; render(); });
    container.querySelector('[data-act="reset"]')?.addEventListener('click', reset);
    ctx.onEvidence?.({ widgetType: 'relational_algebra_stepper', episodeId: 'E06', runtimeMode: res.runtimeMode, mode, step: res.stepIdx + 1, zeroCoopIds: res.zeroCoopIds });
  }
  function reset() {
    orders = [
      { OrderID: 'O1', ProductID: 'P1', Status: 'Paid', Amount: 100 },
      { OrderID: 'O2', ProductID: 'P2', Status: 'Paid', Amount: 200 },
      { OrderID: 'O3', ProductID: 'P4', Status: 'Cancelled', Amount: 60 },
    ];
    mode = 'right_difference';
    stepIdx = 0;
    render();
  }
  render();
  return { reset };
}

/* ============================================================================
 * E07: 关系演算安全性判定与取消单反例证伪台
 * ============================================================================ */
function mountE07CalculusSafety(container, ctx) {
  let orders = [
    { OrderID: 'O1', CoopID: 'COOP_A', Status: 'Paid', Amount: 100 },
    { OrderID: 'O2', CoopID: 'COOP_B', Status: 'Paid', Amount: 200 },
    { OrderID: 'O3', CoopID: 'COOP_C', Status: 'Cancelled', Amount: 60 },
  ];
  let formulaType = 'safe_not_exists';
  function render() {
    const res = computeE07CalculusSafety(orders, { formulaType });
    container.innerHTML = `
      <div class="widget-toolbar">
        <div>
          <strong>E07 · 关系演算安全性判定与取消单反例证伪台</strong>
          ${runtimeBadgeHtml(res.runtimeMode)}
          <span class="badge ${res.isSafe ? 'badge-green' : 'badge-red'}">${res.isSafe ? '安全公式' : '不安全（无穷域）'}</span>
        </div>
        <div class="control-group">
          <button class="btn btn-sm btn-warn" data-act="toggle-o3">切换 O3 状态（${esc(orders[2].Status)}）</button>
          <button class="btn btn-sm" data-act="reset">↺ 重置本课</button>
        </div>
      </div>
      <div class="tag-row" style="margin-bottom:10px;">
        <button class="btn btn-sm ${formulaType === 'safe_not_exists' ? 'btn-primary' : ''}" data-ft="safe_not_exists">① 安全正解：¬∃ Paid 订单</button>
        <button class="btn btn-sm ${formulaType === 'wrong_status_negation' ? 'btn-warn' : ''}" data-ft="wrong_status_negation">② 语义陷阱：∃ Status ≠ Paid</button>
        <button class="btn btn-sm ${formulaType === 'unsafe_open_negation' ? 'btn-danger' : ''}" data-ft="unsafe_open_negation">③ 不安全公式：¬(t ∈ Orders)</button>
      </div>
      <div class="code-block">${esc(res.formula)}</div>
      <div class="card" style="background:${res.isSafe && formulaType === 'safe_not_exists' ? 'var(--success-soft)' : 'var(--danger-soft)'};">
        <div><strong>命中合作社：</strong>${res.isSafe ? (res.matchedCoops.join('、') || '∅（空集）') : '∞（无法有限计算）'}</div>
        <div style="margin-top:6px;">${esc(res.verdict)}</div>
      </div>
    `;
    container.querySelectorAll('[data-ft]').forEach((b) => b.addEventListener('click', () => { formulaType = b.dataset.ft; render(); }));
    container.querySelector('[data-act="toggle-o3"]')?.addEventListener('click', () => { orders[2].Status = orders[2].Status === 'Cancelled' ? 'Paid' : 'Cancelled'; render(); });
    container.querySelector('[data-act="reset"]')?.addEventListener('click', reset);
    ctx.onEvidence?.({ widgetType: 'e07_relational_calculus_safety', episodeId: 'E07', runtimeMode: res.runtimeMode, formulaType, isSafe: res.isSafe, matchedCoops: res.matchedCoops });
  }
  function reset() {
    orders = [
      { OrderID: 'O1', CoopID: 'COOP_A', Status: 'Paid', Amount: 100 },
      { OrderID: 'O2', CoopID: 'COOP_B', Status: 'Paid', Amount: 200 },
      { OrderID: 'O3', CoopID: 'COOP_C', Status: 'Cancelled', Amount: 60 },
    ];
    formulaType = 'safe_not_exists';
    render();
  }
  render();
  return { reset };
}

/* ============================================================================
 * E08: SQL Server 连接环境诊断与排错决策器
 * ============================================================================ */
function mountE08ConnDiag(container, ctx) {
  let params = { serviceRunning: true, instanceName: '.\\SQLEXPRESS', authType: 'windows', hasPassword: true, targetDb: 'master' };
  function render() {
    const res = computeE08ConnectionDiag(params);
    container.innerHTML = `
      <div class="widget-toolbar">
        <div>
          <strong>E08 · SQL Server 连接环境诊断与排错决策器</strong>
          ${runtimeBadgeHtml(res.runtimeMode, res.secondaryMode)}
        </div>
        <div class="control-group"><button class="btn btn-sm" data-act="reset">↺ 重置本课</button></div>
      </div>
      <div class="card">
        <div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;">
          <label><input type="checkbox" data-in="serviceRunning" ${params.serviceRunning ? 'checked' : ''}> SQL Server 服务已启动</label>
          <label>实例名：<input type="text" data-in="instanceName" value="${esc(params.instanceName)}" style="width:140px;padding:4px;border:1px solid var(--border-strong);border-radius:5px;"></label>
          <label>目标库：<input type="text" data-in="targetDb" value="${esc(params.targetDb)}" style="width:130px;padding:4px;border:1px solid var(--border-strong);border-radius:5px;"></label>
          <button class="btn btn-sm btn-accent" data-act="fix-db">一键切到个人库 XN_Stu01</button>
        </div>
      </div>
      <div class="card" style="background:${res.connected ? 'var(--success-soft)' : 'var(--danger-soft)'};">
        <div><strong>${esc(res.summary)}</strong></div>
        ${res.issues.length ? `<ul style="margin:6px 0 0 18px;">${res.issues.map((i) => `<li><code>${esc(i.code)}</code>：${esc(i.fix)}</li>`).join('')}</ul>` : ''}
      </div>
    `;
    container.querySelector('[data-in="serviceRunning"]')?.addEventListener('change', (e) => { params.serviceRunning = e.target.checked; render(); });
    container.querySelector('[data-in="instanceName"]')?.addEventListener('change', (e) => { params.instanceName = e.target.value; render(); });
    container.querySelector('[data-in="targetDb"]')?.addEventListener('change', (e) => { params.targetDb = e.target.value; render(); });
    container.querySelector('[data-act="fix-db"]')?.addEventListener('click', () => { params.targetDb = 'XN_Stu01'; params.serviceRunning = true; render(); });
    container.querySelector('[data-act="reset"]')?.addEventListener('click', reset);
    ctx.onEvidence?.({ widgetType: 'e08_sqlserver_conn_diag', episodeId: 'E08', runtimeMode: res.runtimeMode, connected: res.connected, issueCount: res.issues.length });
  }
  function reset() { params = { serviceRunning: true, instanceName: '.\\SQLEXPRESS', authType: 'windows', hasPassword: true, targetDb: 'master' }; render(); }
  render();
  return { reset };
}

/* ============================================================================
 * E09: CHECK 约束 & 外键多组写入对照实验台
 * ============================================================================ */
function mountConstraintContrastLab(container, ctx) {
  const initialStock = ctx.interactions?.primaryWidget?.config?.initialState?.product?.stock ?? 5;
  const customers = ctx.interactions?.primaryWidget?.config?.initialState?.customers || ['C1', 'C2'];
  let st = createE09ConstraintState({ initialStock, customers });
  let customStock = -5;

  function render() {
    const plainOrphans = st.plain.orders.filter((o) => !st.customers.includes(o.CustomerID)).length;
    const guardedOrphans = st.guarded.orders.filter((o) => !st.customers.includes(o.CustomerID)).length;
    container.innerHTML = `
      <div class="widget-toolbar">
        <div>
          <strong>E09 · CHECK 约束 & 外键五组写入对照实验台</strong>
          ${runtimeBadgeHtml(RUNTIME_MODES.SANDBOX_LIVE, RUNTIME_MODES.SQLSERVER_PENDING)}
        </div>
        <div class="control-group">
          <button class="btn btn-sm ${st.checkStrictGtZero ? 'btn-warn' : ''}" data-act="toggle-bound">
            CHECK 边界：${st.checkStrictGtZero ? 'Stock > 0（反例：误拦 0）' : 'Stock >= 0（推荐：允许 0 售罄）'}
          </button>
          <button class="btn btn-sm" data-act="reset">↺ 重置本课</button>
        </div>
      </div>
      <div class="tag-row" style="margin-bottom:10px;">
        <button class="btn btn-sm btn-danger" data-stock="-5">① 负库存 (-5)</button>
        <button class="btn btn-sm btn-warn" data-stock="0">② 售罄 (0)</button>
        <button class="btn btn-sm btn-primary" data-stock="8">③ 补货 (8)</button>
        <button class="btn btn-sm btn-danger" data-order="C999">④ 陌生客户 (C999)</button>
        <button class="btn btn-sm btn-accent" data-order="C1">⑤ 已知客户 (C1)</button>
        <input type="number" data-in="customStock" value="${customStock}" style="width:76px;padding:4px;border:1px solid var(--border-strong);border-radius:5px;">
        <button class="btn btn-sm" data-act="run-custom">自定义库存写入</button>
      </div>
      <div class="grid-2">
        <div class="card" style="border-top:4px solid var(--danger);">
          <h4 class="card-title">🅰 无约束库（Plain）｜ P1=${st.plain.stock} 箱 ｜ 孤儿单=${plainOrphans}</h4>
          <div style="margin:6px 0;font-size:13px;">${esc(st.plain.lastMsg)}</div>
          ${renderSimpleTable(st.plain.orders, (o) => (st.customers.includes(o.CustomerID) ? '' : 'row-missing'))}
        </div>
        <div class="card" style="border-top:4px solid var(--success);">
          <h4 class="card-title">🅱 有约束规范库（Guarded）｜ P1=${st.guarded.stock} 箱 ｜ 孤儿单=${guardedOrphans}</h4>
          <div style="margin:6px 0;font-size:13px;">${esc(st.guarded.lastMsg)}</div>
          ${renderSimpleTable(st.guarded.orders)}
        </div>
      </div>
    `;
    container.querySelectorAll('[data-stock]').forEach((b) => b.addEventListener('click', () => { st = applyE09Action(st, { type: 'run_stock', value: Number(b.dataset.stock), label: b.textContent.trim() }); render(); }));
    container.querySelectorAll('[data-order]').forEach((b) => b.addEventListener('click', () => { st = applyE09Action(st, { type: 'run_order', customerId: b.dataset.order, label: b.textContent.trim() }); render(); }));
    container.querySelector('[data-in="customStock"]')?.addEventListener('change', (e) => { customStock = Number(e.target.value); });
    container.querySelector('[data-act="run-custom"]')?.addEventListener('click', () => { st = applyE09Action(st, { type: 'run_stock', value: customStock, label: `自定义(${customStock})` }); render(); });
    container.querySelector('[data-act="toggle-bound"]')?.addEventListener('click', () => { st = applyE09Action(st, { type: 'toggle_bound' }); render(); });
    container.querySelector('[data-act="reset"]')?.addEventListener('click', reset);
    ctx.onEvidence?.({ widgetType: 'constraint_contrast_lab', episodeId: 'E09', runtimeMode: RUNTIME_MODES.SANDBOX_LIVE, plainStock: st.plain.stock, guardedStock: st.guarded.stock, plainOrphans, guardedOrphans });
  }
  function reset() { st = createE09ConstraintState({ initialStock, customers }); render(); }
  render();
  return { reset };
}

/* ============================================================================
 * E10 (AG10-P1-004 核心修复): 真实 DDL 动作状态机
 * ============================================================================ */
function mountE10DdlSchemaLab(container, ctx) {
  let st = createE10SchemaState();
  let originInput = '黔阳';

  function render() {
    const doneCount = Object.values(st.completedSteps).filter(Boolean).length;
    const totalSteps = Object.keys(st.completedSteps).length;
    const hasOrigin = st.schema.Product.columns.includes('Origin');
    container.innerHTML = `
      <div class="widget-toolbar">
        <div>
          <strong>E10 · 实验二真实 DDL 动作状态机（无损加列 & 幂等复跑）</strong>
          ${runtimeBadgeHtml(RUNTIME_MODES.SANDBOX_LIVE, RUNTIME_MODES.SQLSERVER_PENDING)}
          <span class="badge badge-blue">真实完成 ${doneCount} / ${totalSteps}</span>
        </div>
        <div class="control-group"><button class="btn btn-sm" data-act="reset">↺ 重置为空库</button></div>
      </div>

      <div class="tag-row" style="margin-bottom:10px;">
        <button class="btn btn-sm btn-primary" data-e10="create_tables">1. CREATE 三表</button>
        <button class="btn btn-sm btn-danger" data-e10="insert_orders_without_customers">反例：先插订单（无客户）</button>
        <button class="btn btn-sm btn-primary" data-e10="insert_customers">2. INSERT 客户 (C1,C2)</button>
        <button class="btn btn-sm btn-primary" data-e10="insert_orders">3. INSERT 4 笔订单</button>
        <button class="btn btn-sm btn-accent" data-e10="alter_add_origin">4. ALTER TABLE ADD Origin</button>
        <input type="text" data-in="origin" value="${esc(originInput)}" style="width:76px;padding:4px;border:1px solid var(--border-strong);border-radius:5px;" title="回填产地值">
        <button class="btn btn-sm btn-accent" data-e10="backfill_origin">5. UPDATE 回填产地</button>
        <button class="btn btn-sm btn-warn" data-e10="check_tables">🔍 校验三表（只读）</button>
        <button class="btn btn-sm" data-e10="peer_replay_test">6. 幂等复跑</button>
        <button class="btn btn-sm" data-e10="orderitem_migration">7. 迁移 OrderItem</button>
      </div>

      <div class="card" style="background:${st.lastResult.ok ? 'var(--success-soft)' : 'var(--danger-soft)'};">
        <strong>执行反馈 [${esc(st.lastResult.code)}]：</strong>${esc(st.lastResult.message)}
      </div>

      <div class="grid-2">
        <div class="card">
          <h4 class="card-title">当前真实 Schema 与行数状态</h4>
          <table class="data-table" style="margin-top:8px;">
            <thead><tr><th>表名</th><th>存在</th><th>当前列集合</th><th>行数</th></tr></thead>
            <tbody>
              ${['Product', 'Customer', 'Orders', 'OrderItem'].map((t) => `<tr>
                <td><strong>${t}</strong></td>
                <td>${st.schema[t].exists ? '✅ 已建' : '— 未建'}</td>
                <td><code>${st.schema[t].columns.length ? esc(st.schema[t].columns.join(', ')) : '（空）'}</code></td>
                <td>${st.rows[t].length}</td>
              </tr>`).join('')}
            </tbody>
          </table>
          <div style="margin-top:8px;font-size:13px;">
            Origin 列状态：<span class="badge ${hasOrigin ? 'badge-green' : 'badge-red'}">${hasOrigin ? '已存在（真实 ALTER 生效）' : '尚未添加（严禁伪造完成）'}</span>
          </div>
        </div>
        <div class="card">
          <h4 class="card-title">Product 表实时数据</h4>
          ${renderSimpleTable(st.rows.Product)}
          <div style="margin-top:8px;font-size:12.5px;color:var(--text-muted);">
            状态机里程碑：建表(${st.completedSteps.create_tables ? '✓' : '✗'}) · 客户(${st.completedSteps.seed_customers ? '✓' : '✗'}) · 订单(${st.completedSteps.seed_orders ? '✓' : '✗'}) · 加Origin(${st.completedSteps.alter_add_origin ? '✓' : '✗'}) · 回填(${st.completedSteps.backfill_origin ? '✓' : '✗'}) · 三表通过(${st.completedSteps.verify_three_tables ? '✓' : '✗'})
          </div>
        </div>
      </div>
    `;
    container.querySelector('[data-in="origin"]')?.addEventListener('change', (e) => { originInput = e.target.value; });
    container.querySelectorAll('[data-e10]').forEach((b) => b.addEventListener('click', () => {
      st = applyE10Action(st, { type: b.dataset.e10, originValue: originInput });
      render();
    }));
    container.querySelector('[data-act="reset"]')?.addEventListener('click', reset);
    ctx.onEvidence?.({
      widgetType: 'ddl_schema_evolution_lab',
      episodeId: 'E10',
      runtimeMode: RUNTIME_MODES.SANDBOX_LIVE,
      hasOrigin,
      completedSteps: { ...st.completedSteps },
      lastCode: st.lastResult.code,
    });
  }
  function reset() { st = createE10SchemaState(); originInput = '黔阳'; render(); }
  render();
  return { reset };
}

/* ============================================================================
 * E11 (AG10-P1-005 独立引擎): 宽表三类异常 + 属性闭包 X+ 实时计算器
 * ============================================================================ */
function mountE11AnomalyFdLab(container, ctx) {
  const cfg = ctx.interactions?.primaryWidget?.config || {};
  let st = createE11AnomalyState(cfg.wideTableRows);
  let selectedAttrs = new Set(['ProductID']);
  const allAttrs = ['OrderID', 'ProductID', 'Qty', 'UnitPrice', 'ProductName', 'CoopID', 'CoopName', 'CoopPhone'];

  function render() {
    const closureRes = computeAttributeClosure([...selectedAttrs], E11_DEFAULT_FDS);
    container.innerHTML = `
      <div class="widget-toolbar">
        <div>
          <strong>E11 · 宽表三类异常实测 & 属性闭包 X⁺ 实时计算器</strong>
          ${runtimeBadgeHtml(RUNTIME_MODES.SANDBOX_LIVE)}
          <span class="badge badge-blue">本课专属：E11</span>
        </div>
        <div class="control-group"><button class="btn btn-sm" data-act="reset">↺ 重置本课</button></div>
      </div>
      <div class="card">
        <h4 class="card-title">1. 属性闭包 X⁺ 实时求解（勾选起始属性集 X，验证是否为超码）</h4>
        <div class="tag-row" style="margin:8px 0;">
          ${allAttrs.map((a) => `<button class="btn btn-sm ${selectedAttrs.has(a) ? 'btn-primary' : ''}" data-attr="${a}">${a}</button>`).join('')}
        </div>
        <div style="padding:8px;border-radius:6px;background:${closureRes.isSuperKey ? 'var(--success-soft)' : 'var(--surface-alt)'};">
          <strong>{${esc(closureRes.seed.join(', ') || '∅')}}⁺ = {${esc(closureRes.closure.join(', ') || '∅')}}</strong>
          <span class="badge ${closureRes.isSuperKey ? 'badge-green' : 'badge-amber'}">${closureRes.isSuperKey ? '✅ 覆盖全属性（是超码）' : `缺少 ${closureRes.missingAttrs.length} 个属性（非超码）`}</span>
          ${closureRes.trace.length ? `<div style="font-size:12.5px;margin-top:4px;color:var(--text-muted);">推导步骤：${esc(closureRes.trace.join(' → '))}</div>` : ''}
        </div>
      </div>
      <div class="card">
        <h4 class="card-title">2. 宽表三类异常实测（当前 ${st.rows.length} 行）</h4>
        <div class="tag-row" style="margin:8px 0;">
          <button class="btn btn-sm btn-warn" data-anom="update_single">⚡ 更新异常（只改首行 COOP_A 电话）</button>
          <button class="btn btn-sm btn-danger" data-anom="insert_no_order">⚡ 插入异常（无订单录入 COOP_D）</button>
          <button class="btn btn-sm btn-danger" data-anom="delete_last_order">⚡ 删除异常（删 COOP_B 唯一单）</button>
        </div>
        <div style="padding:8px;border-radius:6px;background:var(--primary-soft);margin-bottom:8px;">${esc(st.lastMsg)}</div>
        ${renderSimpleTable(st.rows)}
      </div>
    `;
    container.querySelectorAll('[data-attr]').forEach((b) => b.addEventListener('click', () => {
      const a = b.dataset.attr;
      if (selectedAttrs.has(a)) selectedAttrs.delete(a); else selectedAttrs.add(a);
      render();
    }));
    container.querySelectorAll('[data-anom]').forEach((b) => b.addEventListener('click', () => { st = applyE11Anomaly(st, { type: b.dataset.anom }); render(); }));
    container.querySelector('[data-act="reset"]')?.addEventListener('click', reset);
    ctx.onEvidence?.({ widgetType: 'e11_anomaly_fd_lab', episodeId: 'E11', runtimeMode: RUNTIME_MODES.SANDBOX_LIVE, isSuperKey: closureRes.isSuperKey, rowCount: st.rows.length });
  }
  function reset() { st = createE11AnomalyState(cfg.wideTableRows); selectedAttrs = new Set(['ProductID']); render(); }
  render();
  return { reset };
}

/* ============================================================================
 * E12: “全场一元”止损与 DML 事务安全实算沙盒
 * ============================================================================ */
function mountE12DmlGuardLab(container, ctx) {
  const cfg = ctx.interactions?.primaryWidget?.config || {};
  let st = createE12DmlState(cfg.initialProducts);
  let targetPid = 'P1';
  let newPrice = 42;

  function render() {
    container.innerHTML = `
      <div class="widget-toolbar">
        <div>
          <strong>E12 · “全场一元”止损与 DML 事务安全实算沙盒</strong>
          ${runtimeBadgeHtml(RUNTIME_MODES.SANDBOX_LIVE, RUNTIME_MODES.SQLSERVER_PENDING)}
          <span class="badge ${st.inTransaction ? 'badge-amber' : 'badge-gray'}">${st.inTransaction ? '事务进行中（可回滚）' : '自动提交模式'}</span>
        </div>
        <div class="control-group"><button class="btn btn-sm" data-act="reset">↺ 重置本课</button></div>
      </div>
      <div class="tag-row" style="margin-bottom:10px;">
        <button class="btn btn-sm btn-primary" data-dml="begin_tran">1. BEGIN TRAN</button>
        <button class="btn btn-sm btn-danger" data-dml="update_no_where">⚠ 反例：无 WHERE 全场改 1 元</button>
        <button class="btn btn-sm btn-accent" data-dml="rollback">↩ ROLLBACK 止损</button>
        <select data-in="pid" style="padding:4px 8px;border:1px solid var(--border-strong);border-radius:5px;">
          ${st.products.map((p) => `<option value="${esc(p.ProductID)}" ${p.ProductID === targetPid ? 'selected' : ''}>${esc(p.ProductID)}</option>`).join('')}
        </select>
        <input type="number" min="0" data-in="price" value="${newPrice}" style="width:72px;padding:4px;border:1px solid var(--border-strong);border-radius:5px;">
        <button class="btn btn-sm btn-primary" data-dml="update_with_where">✓ WHERE 精准改价</button>
        <button class="btn btn-sm" data-dml="insert_product">+ INSERT P4</button>
        <button class="btn btn-sm" data-dml="delete_product">− DELETE P4</button>
        <button class="btn btn-sm btn-accent" data-dml="commit">COMMIT</button>
      </div>
      <div class="card" style="background:${st.lastResult.ok ? 'var(--success-soft)' : 'var(--danger-soft)'};">
        ${esc(st.lastResult.message)}
      </div>
      ${renderSimpleTable(st.products, (p) => (p.UnitPrice === 1 ? 'row-missing' : ''))}
    `;
    container.querySelector('[data-in="pid"]')?.addEventListener('change', (e) => { targetPid = e.target.value; });
    container.querySelector('[data-in="price"]')?.addEventListener('change', (e) => { newPrice = Number(e.target.value); });
    container.querySelectorAll('[data-dml]').forEach((b) => b.addEventListener('click', () => {
      st = applyE12Action(st, { type: b.dataset.dml, productId: targetPid, price: b.dataset.dml === 'update_no_where' ? 1 : newPrice });
      render();
    }));
    container.querySelector('[data-act="reset"]')?.addEventListener('click', reset);
    ctx.onEvidence?.({ widgetType: 'dml_price_guard_lab', episodeId: 'E12', runtimeMode: RUNTIME_MODES.SANDBOX_LIVE, inTransaction: st.inTransaction, productCount: st.products.length });
  }
  function reset() { st = createE12DmlState(cfg.initialProducts); targetPid = 'P1'; newPrice = 42; render(); }
  render();
  return { reset };
}

/* ============================================================================
 * E13 (AG10-P1-005 修复): 范式分解工作台（动态 episodeId，绝不硬编码）
 * ============================================================================ */
function mountNormalizationWorkbench(container, ctx) {
  const ep = String(ctx.episodeId || 'E13').toUpperCase();
  const cfg = ctx.interactions?.primaryWidget?.config || {};
  let st = createE13NormalizationState(cfg.wideTableRows, ep);

  function render() {
    const uniqueProducts = [...new Map(st.baseRows.map((r) => [r.ProductID, r])).values()];
    const uniqueCoops = [...new Map(st.baseRows.map((r) => [r.CoopID, r])).values()];
    container.innerHTML = `
      <div class="widget-toolbar">
        <div>
          <strong>${esc(ep)} · 候选码求解与 1NF→2NF→3NF 范式分解工作台</strong>
          ${runtimeBadgeHtml(RUNTIME_MODES.SANDBOX_LIVE)}
          <span class="badge badge-blue">数据源：${esc(st.dataSource)}</span>
          <span class="badge badge-purple">当前范式：${st.stage}</span>
        </div>
        <div class="control-group">
          <button class="btn btn-sm ${st.stage === '1NF' ? 'btn-primary' : ''}" data-stage="1NF">1NF 原始宽表</button>
          <button class="btn btn-sm ${st.stage === '2NF' ? 'btn-primary' : ''}" data-stage="2NF">2NF 消部分依赖</button>
          <button class="btn btn-sm ${st.stage === '3NF' ? 'btn-primary' : ''}" data-stage="3NF">3NF 消传递依赖</button>
          <button class="btn btn-sm" data-act="reset">↺ 重置本课</button>
        </div>
      </div>
      ${st.stage === '1NF' ? `
        <div class="tag-row" style="margin-bottom:8px;">
          <button class="btn btn-sm btn-warn" data-act="anom_update">⚡ 模拟更新异常</button>
          <button class="btn btn-sm btn-danger" data-act="anom_insert">⚡ 模拟插入异常</button>
          <button class="btn btn-sm btn-danger" data-act="anom_delete">⚡ 模拟删除异常</button>
        </div>
        <div class="card" style="background:var(--primary-soft);">${esc(st.anomalyLog)}</div>
        ${renderSimpleTable(st.wideRows)}
      ` : st.stage === '2NF' ? `
        <div class="grid-2">
          <div class="card"><strong>表 1：OrderItem (OrderID, ProductID, Qty, DealPrice)</strong>${renderSimpleTable(st.baseRows.map((r) => ({ OrderID: r.OrderID, ProductID: r.ProductID, Qty: r.Qty, DealPrice: r.DealPrice })))}</div>
          <div class="card"><strong>表 2：Product_WithCoop（仍含传递依赖）</strong>${renderSimpleTable(uniqueProducts.map((p) => ({ ProductID: p.ProductID, ProductName: p.ProductName, CoopID: p.CoopID, CoopName: p.CoopName, CoopTel: p.CoopTel })))}</div>
        </div>
      ` : `
        <div class="tag-row" style="margin-bottom:8px;">
          <button class="btn btn-sm btn-accent" data-act="edit_3nf_tel">✓ 单点更新 COOP_A 电话（只需改 1 处）</button>
        </div>
        <div class="grid-3">
          <div class="card"><strong>① OrderItem</strong>${renderSimpleTable(st.baseRows.map((r) => ({ OrderID: r.OrderID, ProductID: r.ProductID, Qty: r.Qty, DealPrice: r.DealPrice })))}</div>
          <div class="card"><strong>② Product</strong>${renderSimpleTable(uniqueProducts.map((p) => ({ ProductID: p.ProductID, ProductName: p.ProductName, CoopID: p.CoopID })))}</div>
          <div class="card"><strong>③ Cooperative</strong>${renderSimpleTable(uniqueCoops.map((c) => ({ CoopID: c.CoopID, CoopName: c.CoopName, CoopTel: c.CoopID === 'COOP_A' ? st.coopATel3NF : c.CoopTel })))}</div>
        </div>
      `}
    `;
    container.querySelectorAll('[data-stage]').forEach((b) => b.addEventListener('click', () => { st = applyE13Action(st, { type: 'set_stage', stage: b.dataset.stage }); render(); }));
    container.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => {
      if (b.dataset.act === 'reset') { reset(); return; }
      st = applyE13Action(st, { type: b.dataset.act });
      render();
    }));
    ctx.onEvidence?.({ widgetType: 'normalization_workbench', episodeId: ep, runtimeMode: RUNTIME_MODES.SANDBOX_LIVE, stage: st.stage, dataSource: st.dataSource, wideRowCount: st.wideRows.length });
  }
  function reset() { st = createE13NormalizationState(cfg.wideTableRows, ep); render(); }
  render();
  return { reset };
}

/* ============================================================================
 * E14 (AG10-P1-005 核心修复): 模式分解无损连接检验 R1⋈R2 + 七表定稿工作台
 * ============================================================================ */
function mountE14LosslessLab(container, ctx) {
  let mode = 'lossy_by_county';
  let rows = E14_DEFAULT_BASE_ROWS.map((r) => ({ ...r }));

  function render() {
    const res = computeE14LosslessJoin(rows, mode);
    const sevenCheck = verifyE14SevenTables(E14_SEVEN_TABLES);
    container.innerHTML = `
      <div class="widget-toolbar">
        <div>
          <strong>E14 · 模式分解无损回连 R₁⋈R₂ 检验与七表定稿工作台</strong>
          ${runtimeBadgeHtml(res.runtimeMode)}
          <span class="badge badge-blue">数据源：${esc(res.dataSource)}</span>
          <span class="badge ${res.isLossless ? 'badge-green' : 'badge-red'}">${res.isLossless ? '✅ 无损连接' : `❌ 有损（多出 ${res.spuriousCount} 伪元组）`}</span>
        </div>
        <div class="control-group">
          <button class="btn btn-sm ${mode === 'lossy_by_county' ? 'btn-danger' : ''}" data-mode="lossy_by_county">反例：按非键 County 拆表</button>
          <button class="btn btn-sm ${mode === 'lossless_by_pk' ? 'btn-primary' : ''}" data-mode="lossless_by_pk">正解：按候选码 ProductID 拆表</button>
          <button class="btn btn-sm" data-act="add-row">+ 追加同县订单 O104</button>
          <button class="btn btn-sm" data-act="reset">↺ 重置本课</button>
        </div>
      </div>
      <div class="card" style="background:${res.isLossless ? 'var(--success-soft)' : 'var(--danger-soft)'};">
        <div><strong>${esc(res.schemaDesc)}</strong></div>
        <div style="margin-top:4px;">${esc(res.verdict)}</div>
      </div>
      <div class="grid-3">
        <div class="card"><strong>原表 R（${res.baseRowCount} 行）</strong>${renderSimpleTable(rows)}</div>
        <div class="card"><strong>分表 R₁（${res.r1.length} 行） & R₂（${res.r2.length} 行）</strong>${renderSimpleTable(res.r1)}${renderSimpleTable(res.r2)}</div>
        <div class="card"><strong>自然连接回连 R₁ ⋈ R₂（${res.rejoinedRowCount} 行）</strong>${renderSimpleTable(res.rejoined, (r) => (res.spuriousRows.includes(r) ? 'row-missing' : ''))}</div>
      </div>
      <div class="card" style="margin-top:10px;">
        <h4 class="card-title">E14 湘农鲜达七表定稿清单（${sevenCheck.totalTables} 表均含主外键闭环）</h4>
        ${renderSimpleTable(E14_SEVEN_TABLES.map((t) => ({ 表名: t.name, 主键PK: t.pk.join(', '), 外键FK: t.fks.join(' / ') || '无', 业务职责: t.purpose })))}
      </div>
    `;
    container.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { mode = b.dataset.mode; render(); }));
    container.querySelector('[data-act="add-row"]')?.addEventListener('click', () => {
      if (!rows.some((r) => r.OrderID === 'O104')) {
        rows.push({ OrderID: 'O104', ProductID: 'P6', CoopID: 'COOP_A', County: '黔阳县' });
      }
      render();
    });
    container.querySelector('[data-act="reset"]')?.addEventListener('click', reset);
    ctx.onEvidence?.({ widgetType: 'decomposition_lossless_lab', episodeId: 'E14', runtimeMode: res.runtimeMode, dataSource: res.dataSource, isLossless: res.isLossless, spuriousCount: res.spuriousCount });
  }
  function reset() { mode = 'lossy_by_county'; rows = E14_DEFAULT_BASE_ROWS.map((r) => ({ ...r })); render(); }
  render();
  return { reset };
}

/* ============================================================================
 * E15: 多表查询、子查询与双口径聚合实时沙盒
 * ============================================================================ */
function mountE15MultiQuery(container, ctx) {
  let status = 'Paid';
  let minGroupTotal = 0;
  function render() {
    const res = computeE15MultiQuery(E15_DEFAULT_ORDERS, { status, minGroupTotal });
    container.innerHTML = `
      <div class="widget-toolbar">
        <div>
          <strong>E15 · 多表查询与 WHERE / HAVING 聚合实时沙盒</strong>
          ${runtimeBadgeHtml(res.runtimeMode)}
        </div>
        <div class="control-group"><button class="btn btn-sm" data-act="reset">↺ 重置本课</button></div>
      </div>
      <div class="card">
        <div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;">
          <label>WHERE Status：
            <select data-in="status" style="padding:4px 8px;border:1px solid var(--border-strong);border-radius:5px;">
              <option value="Paid" ${status === 'Paid' ? 'selected' : ''}>Paid（仅已支付）</option>
              <option value="ALL" ${status === 'ALL' ? 'selected' : ''}>ALL（不过滤状态）</option>
              <option value="Cancelled" ${status === 'Cancelled' ? 'selected' : ''}>Cancelled（仅取消单）</option>
            </select>
          </label>
          <label>HAVING SUM(Amount) >= <input type="number" min="0" step="20" data-in="minTotal" value="${minGroupTotal}" style="width:80px;padding:4px;border:1px solid var(--border-strong);border-radius:5px;"> 元</label>
          <span class="badge badge-blue">命中行数：${res.filteredCount}</span>
          <span class="badge badge-green">分组后合计：¥${res.grandTotal.toFixed(2)}</span>
        </div>
      </div>
      ${renderSimpleTable(res.groups)}
    `;
    container.querySelector('[data-in="status"]')?.addEventListener('change', (e) => { status = e.target.value; render(); });
    container.querySelector('[data-in="minTotal"]')?.addEventListener('change', (e) => { minGroupTotal = Number(e.target.value); render(); });
    container.querySelector('[data-act="reset"]')?.addEventListener('click', reset);
    ctx.onEvidence?.({ widgetType: 'e15_multi_query_sandbox', episodeId: 'E15', runtimeMode: res.runtimeMode, groupCount: res.groups.length, grandTotal: res.grandTotal });
  }
  function reset() { status = 'Paid'; minGroupTotal = 0; render(); }
  render();
  return { reset };
}

/* ============================================================================
 * E16: 实验四单表查询与三值逻辑 NULL 陷阱实验室
 * ============================================================================ */
function mountE16NullLab(container, ctx) {
  let mode = 'eq_null_trap';
  let minPrice = 0;
  function render() {
    const res = computeE16NullLogic(E16_DEFAULT_PRODUCTS, { mode, minPrice });
    container.innerHTML = `
      <div class="widget-toolbar">
        <div>
          <strong>E16 · 实验四单表查询与三值逻辑 NULL 陷阱实验室</strong>
          ${runtimeBadgeHtml(res.runtimeMode, RUNTIME_MODES.SQLSERVER_PENDING)}
        </div>
        <div class="control-group"><button class="btn btn-sm" data-act="reset">↺ 重置本课</button></div>
      </div>
      <div class="tag-row" style="margin-bottom:10px;">
        <button class="btn btn-sm ${mode === 'eq_null_trap' ? 'btn-danger' : ''}" data-mode="eq_null_trap">反例：WHERE Origin = NULL</button>
        <button class="btn btn-sm ${mode === 'is_null' ? 'btn-primary' : ''}" data-mode="is_null">正解：WHERE Origin IS NULL</button>
        <button class="btn btn-sm ${mode === 'not_in_null_trap' ? 'btn-danger' : ''}" data-mode="not_in_null_trap">反例：NOT IN ('黔阳', NULL)</button>
        <button class="btn btn-sm ${mode === 'not_exists_safe' ? 'btn-accent' : ''}" data-mode="not_exists_safe">正解：安全排除非黔阳</button>
        <label>最低单价：<input type="number" min="0" data-in="minPrice" value="${minPrice}" style="width:72px;padding:4px;border:1px solid var(--border-strong);border-radius:5px;"></label>
      </div>
      <div class="card" style="background:${mode.includes('trap') ? 'var(--danger-soft)' : 'var(--success-soft)'};">
        <div>${esc(res.explain)}</div>
        <div style="margin-top:6px;font-size:13px;">聚合对照：<code>COUNT(*) = ${res.countStar}</code> ｜ <code>COUNT(Origin) = ${res.countOrigin}</code> ｜ <code>COUNT(Stock) = ${res.countStock}</code>（聚合自动忽略 NULL）</div>
      </div>
      ${renderSimpleTable(res.matched)}
    `;
    container.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { mode = b.dataset.mode; render(); }));
    container.querySelector('[data-in="minPrice"]')?.addEventListener('change', (e) => { minPrice = Number(e.target.value); render(); });
    container.querySelector('[data-act="reset"]')?.addEventListener('click', reset);
    ctx.onEvidence?.({ widgetType: 'e16_single_table_null_lab', episodeId: 'E16', runtimeMode: res.runtimeMode, mode, matchedCount: res.matchedCount, countStar: res.countStar, countOrigin: res.countOrigin });
  }
  function reset() { mode = 'eq_null_trap'; minPrice = 0; render(); }
  render();
  return { reset };
}

/* ============================================================================
 * E17 (AG10-P1-003 核心修复): 三家合作社月报统计口径实时对比器
 * ============================================================================ */
function mountReportMetricComparator(container, ctx) {
  const cfgCoops = ctx.interactions?.primaryWidget?.config?.cooperatives;
  const initCoops = () => normalizeE17Coops(cfgCoops || E17_DEFAULT_COOPS);
  let coops = initCoops();
  let mode = 'left_join_where_trap';

  const MODES = {
    inner_join: {
      label: '① INNER JOIN（仅算有成交合作社）',
      sql: `SELECT c.CoopID, c.CoopName, SUM(o.Amount) AS PaidTotal
FROM Cooperative c
INNER JOIN Orders o ON o.CoopID = c.CoopID AND o.Status = 'Paid'
GROUP BY c.CoopID, c.CoopName;`,
    },
    left_join_where_trap: {
      label: '② LEFT JOIN + WHERE 陷阱（静默退化！）',
      sql: `SELECT c.CoopID, c.CoopName, SUM(o.Amount) AS PaidTotal
FROM Cooperative c
LEFT JOIN Orders o ON o.CoopID = c.CoopID
WHERE o.Status = 'Paid'   -- ⚠ 陷阱：把右表 NULL/取消单行滤掉！
GROUP BY c.CoopID, c.CoopName;`,
    },
    left_join_on_coalesce: {
      label: '③ LEFT JOIN + ON/CTE + COALESCE 补零（全量签约社）',
      sql: `SELECT c.CoopID, c.CoopName, COALESCE(SUM(o.Amount), 0) AS PaidTotal
FROM Cooperative c
LEFT JOIN Orders o ON o.CoopID = c.CoopID AND o.Status = 'Paid'
GROUP BY c.CoopID, c.CoopName;`,
    },
  };

  function render() {
    const res = computeE17ReportMetrics(coops, mode);
    const cur = MODES[res.mode];
    container.innerHTML = `
      <div class="widget-toolbar">
        <div>
          <strong>E17 · 三家合作社月报统计口径实时对比器</strong>
          ${runtimeBadgeHtml(res.runtimeMode, RUNTIME_MODES.SQLSERVER_PENDING)}
          <span class="badge badge-purple">${esc(res.scenarioLabel)}</span>
        </div>
        <div class="control-group">
          <button class="btn btn-sm btn-danger" data-preset="all_zero">反例：三社全 0（验证 0/0）</button>
          <button class="btn btn-sm btn-warn" data-preset="cross">交叉样本 (122/0/207)</button>
          <button class="btn btn-sm btn-accent" data-preset="all_paid">全部参与 (100/200/150)</button>
          <button class="btn btn-sm" data-act="reset">↺ 恢复标准样例 (100/200/0)</button>
        </div>
      </div>

      <div class="tag-row" style="margin-bottom:10px;">
        ${Object.entries(MODES).map(([k, m]) => `
          <button class="btn btn-sm ${res.mode === k ? (k === 'left_join_where_trap' ? 'btn-danger' : k === 'left_join_on_coalesce' ? 'btn-accent' : 'btn-primary') : ''}" data-mode="${k}">${esc(m.label)}</button>
        `).join('')}
      </div>

      <div class="grid-2">
        <div>
          <div class="code-block">${esc(cur.sql)}</div>
          <div class="card" style="background:${res.denom === 0 || res.mode === 'left_join_where_trap' ? 'var(--danger-soft)' : 'var(--success-soft)'};">
            <strong>情景判定 [${esc(res.scenarioLabel)}]：</strong>${esc(res.scenarioExplain)}
          </div>
          <div class="card">
            <strong>动态修改各社有效成交额 & 取消单金额（实时复算）：</strong>
            ${coops.map((c, idx) => `
              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:8px;">
                <span style="min-width:130px;font-weight:600;">${esc(c.id)} ${esc(c.name)}</span>
                <label>已支付：<input type="number" min="0" step="10" value="${c.paid}" data-paid="${idx}" style="width:76px;padding:3px 6px;border:1px solid var(--border-strong);border-radius:5px;"> 元</label>
                <label>已取消：<input type="number" min="0" step="10" value="${c.cancelled}" data-cancelled="${idx}" style="width:70px;padding:3px 6px;border:1px solid var(--border-strong);border-radius:5px;"> 元</label>
              </div>
            `).join('')}
          </div>
        </div>

        <div>
          <div class="stats-strip" style="margin-bottom:10px;">
            <div class="stat-box">
              <div class="stat-val" style="font-size:${res.denom === 0 ? '15px' : '22px'};color:${res.denom === 0 ? 'var(--danger)' : 'var(--primary)'};">${esc(res.avgDisplay)}</div>
              <div class="stat-label">当前查询社均金额</div>
            </div>
            <div class="stat-box">
              <div class="stat-val">${res.denom} 家</div>
              <div class="stat-label">计算分母（实际返回行数）</div>
            </div>
            <div class="stat-box">
              <div class="stat-val" style="color:${res.missing.length ? 'var(--danger)' : 'var(--success)'};">${res.missing.length} 家</div>
              <div class="stat-label">漏报签约合作社</div>
            </div>
          </div>

          <table class="data-table">
            <thead><tr><th>合作社</th><th>本月有效成交额</th><th>状态说明</th></tr></thead>
            <tbody>
              ${res.rows.length ? res.rows.map((r) => `
                <tr class="${r.shownAmount === 0 ? 'row-highlight' : ''}">
                  <td>${esc(r.id)} · ${esc(r.name)}</td>
                  <td><strong>¥${r.shownAmount.toFixed(2)}</strong></td>
                  <td>${r.shownAmount === 0 ? '<span class="badge badge-amber">零成交 · 纳入回访名单</span>' : '<span class="badge badge-green">有效成交</span>'}</td>
                </tr>
              `).join('') : '<tr class="row-missing"><td colspan="3">（查询返回 0 行：无符合条件记录，分母 = 0，无法计算均值）</td></tr>'}
              ${res.missing.length ? `<tr class="row-missing"><td colspan="3">❌ 漏报签约社：${esc(res.missing.join('、'))}</td></tr>` : ''}
            </tbody>
          </table>

          <div style="font-size:13px;color:var(--text-muted);margin-top:8px;">
            实时双口径对照：已成交社口径（分母 ${res.dynamicComparison.soldDenom} 家）= <strong>${esc(res.dynamicComparison.soldAvgDisplay)}</strong> ｜ 全部签约社口径（分母 ${res.dynamicComparison.allDenom} 家）= <strong>${esc(res.dynamicComparison.allAvgDisplay)}</strong> ｜ 取消单合计 ¥${res.totalCancelled.toFixed(2)}（不计入有效成交）。
          </div>
        </div>
      </div>
    `;
    container.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { mode = b.dataset.mode; render(); }));
    container.querySelectorAll('[data-paid]').forEach((inp) => inp.addEventListener('change', () => { coops[Number(inp.dataset.paid)].paid = Math.max(0, Number(inp.value) || 0); render(); }));
    container.querySelectorAll('[data-cancelled]').forEach((inp) => inp.addEventListener('change', () => { coops[Number(inp.dataset.cancelled)].cancelled = Math.max(0, Number(inp.value) || 0); render(); }));
    container.querySelectorAll('[data-preset]').forEach((b) => b.addEventListener('click', () => {
      const p = b.dataset.preset;
      if (p === 'all_zero') {
        coops = [
          { id: 'COOP_A', name: '桥头合作社', paid: 0, cancelled: 0 },
          { id: 'COOP_B', name: '青溪合作社', paid: 0, cancelled: 0 },
          { id: 'COOP_C', name: '山南合作社', paid: 0, cancelled: 60 },
        ];
        mode = 'inner_join';
      } else if (p === 'cross') {
        coops = [
          { id: 'COOP_A', name: '桥头合作社', paid: 122, cancelled: 40 },
          { id: 'COOP_B', name: '青溪合作社', paid: 0, cancelled: 0 },
          { id: 'COOP_C', name: '山南合作社', paid: 207, cancelled: 0 },
        ];
      } else if (p === 'all_paid') {
        coops = [
          { id: 'COOP_A', name: '桥头合作社', paid: 100, cancelled: 0 },
          { id: 'COOP_B', name: '青溪合作社', paid: 200, cancelled: 0 },
          { id: 'COOP_C', name: '山南合作社', paid: 150, cancelled: 60 },
        ];
      }
      render();
    }));
    container.querySelector('[data-act="reset"]')?.addEventListener('click', reset);
    ctx.onEvidence?.({
      widgetType: 'report_metric_comparator',
      episodeId: 'E17',
      runtimeMode: res.runtimeMode,
      mode: res.mode,
      denominator: res.denom,
      average: res.avg,
      avgDisplay: res.avgDisplay,
      scenarioCode: res.scenarioCode,
      missing: res.missing,
    });
  }
  function reset() { coops = initCoops(); mode = 'left_join_where_trap'; render(); }
  render();
  return { reset };
}

/* ============================================================================
 * E18: 运营视图边界 × 索引扫描代价 × SARGable 改写实时对比台
 * ============================================================================ */
function mountE18ViewIndexLab(container, ctx) {
  let params = { rowCount: 100000, hasIndex: true, isSargable: false, selectivity: 0.05, viewAction: 'select' };
  function render() {
    const res = computeE18ViewIndexCost(params);
    container.innerHTML = `
      <div class="widget-toolbar">
        <div>
          <strong>E18 · 运营视图边界 × 索引扫描代价 × SARGable 改写台</strong>
          ${runtimeBadgeHtml(res.runtimeMode, RUNTIME_MODES.SQLSERVER_PENDING)}
        </div>
        <div class="control-group"><button class="btn btn-sm" data-act="reset">↺ 重置本课</button></div>
      </div>
      <div class="card">
        <div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;">
          <label>订单表行数：<input type="number" min="100" step="10000" data-in="rowCount" value="${res.rowCount}" style="width:100px;padding:4px;border:1px solid var(--border-strong);border-radius:5px;"></label>
          <label><input type="checkbox" data-in="hasIndex" ${params.hasIndex ? 'checked' : ''}> 已建 IX_Orders_OrderTime 索引</label>
          <label><input type="checkbox" data-in="isSargable" ${params.isSargable ? 'checked' : ''}> 使用 SARGable 范围写法（非 YEAR(OrderTime)=2026）</label>
          <button class="btn btn-sm ${params.viewAction === 'update_agg_view' ? 'btn-danger' : ''}" data-act="toggle-view">
            ${params.viewAction === 'update_agg_view' ? '反例：尝试直接 UPDATE 聚合视图' : '测试：向聚合视图发 UPDATE'}
          </button>
        </div>
      </div>
      <div class="stats-strip" style="margin-bottom:10px;">
        <div class="stat-box"><div class="stat-val" style="font-size:15px;">${esc(res.planType)}</div><div class="stat-label">执行计划方式</div></div>
        <div class="stat-box"><div class="stat-val" style="color:${res.canSeek ? 'var(--success)' : 'var(--danger)'};">${res.scannedRows.toLocaleString()} 行</div><div class="stat-label">预估扫描行数</div></div>
        <div class="stat-box"><div class="stat-val">${res.logicalReads.toLocaleString()} 页</div><div class="stat-label">预估逻辑读</div></div>
      </div>
      <div class="card" style="background:${res.viewUpdateBlocked ? 'var(--danger-soft)' : 'var(--success-soft)'};">${esc(res.viewMessage)}</div>
    `;
    container.querySelector('[data-in="rowCount"]')?.addEventListener('change', (e) => { params.rowCount = Number(e.target.value); render(); });
    container.querySelector('[data-in="hasIndex"]')?.addEventListener('change', (e) => { params.hasIndex = e.target.checked; render(); });
    container.querySelector('[data-in="isSargable"]')?.addEventListener('change', (e) => { params.isSargable = e.target.checked; render(); });
    container.querySelector('[data-act="toggle-view"]')?.addEventListener('click', () => { params.viewAction = params.viewAction === 'select' ? 'update_agg_view' : 'select'; render(); });
    container.querySelector('[data-act="reset"]')?.addEventListener('click', reset);
    ctx.onEvidence?.({ widgetType: 'e18_view_index_sargable_lab', episodeId: 'E18', runtimeMode: res.runtimeMode, canSeek: res.canSeek, scannedRows: res.scannedRows });
  }
  function reset() { params = { rowCount: 100000, hasIndex: true, isSargable: false, selectivity: 0.05, viewAction: 'select' }; render(); }
  render();
  return { reset };
}

/* ============================================================================
 * E19: 跨社退货对账（157→118）游标步进 vs 集合查询实算台
 * ============================================================================ */
function mountE19CursorLab(container, ctx) {
  let st = createE19CursorState(E19_DEFAULT_ROWS);
  function render() {
    container.innerHTML = `
      <div class="widget-toolbar">
        <div>
          <strong>E19 · 跨社退货对账（157→118）游标步进 vs 集合查询实算台</strong>
          ${runtimeBadgeHtml(RUNTIME_MODES.SANDBOX_LIVE)}
          <span class="badge badge-blue">游标状态：${esc(st.cursorStatus)}</span>
        </div>
        <div class="control-group">
          <button class="btn btn-sm btn-primary" data-act="open">1. OPEN 游标</button>
          <button class="btn btn-sm btn-accent" data-act="fetch_next">2. FETCH NEXT 逐行</button>
          <button class="btn btn-sm btn-warn" data-act="set_query_all">⚡ 集合 SQL 一次性汇总</button>
          <button class="btn btn-sm" data-act="reset">↺ 重置本课</button>
        </div>
      </div>
      <div class="stats-strip" style="margin-bottom:10px;">
        <div class="stat-box"><div class="stat-val">¥${st.accGross}</div><div class="stat-label">累计毛成交额</div></div>
        <div class="stat-box"><div class="stat-val" style="color:var(--danger);">−¥${st.accReturn}</div><div class="stat-label">累计退货冲减</div></div>
        <div class="stat-box"><div class="stat-val" style="color:var(--success);">¥${st.accNet}</div><div class="stat-label">实结净额</div></div>
      </div>
      <table class="data-table">
        <thead><tr><th>序号</th><th>合作社</th><th>毛成交额</th><th>退货冲减（可修改实时重算）</th><th>游标指针</th></tr></thead>
        <tbody>
          ${st.rows.map((r, idx) => `<tr class="${idx === st.cursorPos ? 'row-highlight' : ''}">
            <td>${esc(r.id)}</td><td>${esc(r.coop)}</td><td>¥${r.grossAmount}</td>
            <td><input type="number" min="0" data-ret="${idx}" value="${r.returnAmount}" style="width:74px;padding:3px 5px;border:1px solid var(--border-strong);border-radius:4px;"> 元</td>
            <td>${idx === st.cursorPos ? '◀ 当前 FETCH 行' : idx < st.cursorPos ? '✓ 已累计' : '待读取'}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    `;
    container.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => {
      if (b.dataset.act === 'reset') { reset(); return; }
      st = applyE19Action(st, { type: b.dataset.act });
      render();
    }));
    container.querySelectorAll('[data-ret]').forEach((inp) => inp.addEventListener('change', () => {
      st = applyE19Action(st, { type: 'update_return', index: Number(inp.dataset.ret), value: Number(inp.value) });
      render();
    }));
    ctx.onEvidence?.({ widgetType: 'e19_cursor_vs_set_lab', episodeId: 'E19', runtimeMode: RUNTIME_MODES.SANDBOX_LIVE, cursorStatus: st.cursorStatus, accGross: st.accGross, accNet: st.accNet });
  }
  function reset() { st = createE19CursorState(E19_DEFAULT_ROWS); render(); }
  render();
  return { reset };
}

/* ============================================================================
 * E20: T-SQL 整数截断、FLOAT 漂移与 DECIMAL 0.01 元尾差试算器
 * ============================================================================ */
function mountE20TypesPrecisionLab(container, ctx) {
  let params = { numA: 5, numB: 2, unitPrice: 19.9, qty: 3, discount: 0.85 };
  function render() {
    const res = computeE20TsqlPrecision(params);
    container.innerHTML = `
      <div class="widget-toolbar">
        <div>
          <strong>E20 · T-SQL 整数除法截断与 DECIMAL 0.01 元尾差试算器</strong>
          ${runtimeBadgeHtml(res.runtimeMode)}
        </div>
        <div class="control-group"><button class="btn btn-sm" data-act="reset">↺ 重置本课</button></div>
      </div>
      <div class="grid-2">
        <div class="card">
          <h4 class="card-title">1. 整数除法截断对照（INT / INT vs DECIMAL）</h4>
          <div style="display:flex;gap:8px;align-items:center;margin:8px 0;">
            <input type="number" data-in="numA" value="${params.numA}" style="width:72px;padding:4px;border:1px solid var(--border-strong);border-radius:5px;"> ÷
            <input type="number" data-in="numB" value="${params.numB}" style="width:72px;padding:4px;border:1px solid var(--border-strong);border-radius:5px;">
          </div>
          <div>${res.divByZero ? '<span style="color:var(--danger);font-weight:700;">❌ 除数为 0（Msg 8134 除以零错误）</span>' : `INT 截断结果：<strong>${res.intDiv}</strong> ｜ DECIMAL 精确结果：<strong>${res.decDiv}</strong> ${res.intTruncated ? '<span class="badge badge-red">⚠ 小数已被截断！</span>' : ''}`}</div>
        </div>
        <div class="card">
          <h4 class="card-title">2. 金额精度与 0.01 元尾差对照</h4>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin:8px 0;">
            <label>单价：<input type="number" step="0.1" min="0" data-in="unitPrice" value="${params.unitPrice}" style="width:72px;padding:4px;border:1px solid var(--border-strong);border-radius:5px;"></label>
            <label>数量：<input type="number" min="0" data-in="qty" value="${params.qty}" style="width:62px;padding:4px;border:1px solid var(--border-strong);border-radius:5px;"></label>
            <label>折扣：<input type="number" step="0.05" min="0" max="1" data-in="discount" value="${params.discount}" style="width:68px;padding:4px;border:1px solid var(--border-strong);border-radius:5px;"></label>
          </div>
          <div>FLOAT 原始值：<code>${res.floatRaw}</code> ｜ DECIMAL(10,2) 财务入账：<strong>¥${res.decimalExact.toFixed(2)}</strong> ｜ 尾差：<code>${res.tailDiff}</code></div>
        </div>
      </div>
    `;
    container.querySelectorAll('[data-in]').forEach((el) => el.addEventListener('change', () => { params[el.dataset.in] = Number(el.value); render(); }));
    container.querySelector('[data-act="reset"]')?.addEventListener('click', reset);
    ctx.onEvidence?.({ widgetType: 'e20_tsql_types_precision_lab', episodeId: 'E20', runtimeMode: res.runtimeMode, intDiv: res.intDiv, decimalExact: res.decimalExact });
  }
  function reset() { params = { numA: 5, numB: 2, unitPrice: 19.9, qty: 3, discount: 0.85 }; render(); }
  render();
  return { reset };
}

/* ============================================================================
 * E21: T-SQL GO 批次切分词法器与 CASE 退款边界实算台
 * ============================================================================ */
function mountTsqlBatchScopeSim(container, ctx) {
  const PRESETS = {
    cross_go_error: `DECLARE @paidAmount DECIMAL(10,2) = 100.00;\nDECLARE @refundAmount DECIMAL(10,2) = 100.00;\nGO\nSELECT @paidAmount AS Paid, @refundAmount AS Refund;`,
    single_batch_ok: `DECLARE @paidAmount DECIMAL(10,2) = 100.00;\nDECLARE @refundAmount DECIMAL(10,2) = 100.00;\nSELECT @paidAmount AS Paid, @refundAmount AS Refund;\nGO`,
  };
  let code = PRESETS.cross_go_error;
  let paidVal = 100;
  let refundVal = 100;

  function render() {
    const results = analyzeE21TsqlBatches(code);
    const branchRes = evalE21RefundBranch(paidVal, refundVal);
    container.innerHTML = `
      <div class="widget-toolbar">
        <div>
          <strong>E21 · T-SQL GO 批次切分 & CASE 退款边界实算台</strong>
          ${runtimeBadgeHtml(RUNTIME_MODES.SANDBOX_LIVE, RUNTIME_MODES.SQLSERVER_PENDING)}
        </div>
        <div class="control-group">
          <button class="btn btn-sm btn-danger" data-preset="cross_go_error">反例：跨 GO 引用</button>
          <button class="btn btn-sm btn-accent" data-preset="single_batch_ok">正解：同批次合并</button>
          <button class="btn btn-sm btn-primary" data-act="run">▶ 重新切分</button>
          <button class="btn btn-sm" data-act="reset">↺ 重置本课</button>
        </div>
      </div>
      <div class="grid-2">
        <div>
          <textarea id="e21-sql-editor" rows="7" style="width:100%;font-family:var(--font-mono);font-size:13px;padding:8px;border:1px solid var(--border-strong);border-radius:8px;background:#0f172a;color:#e2e8f0;">${esc(code)}</textarea>
          <div class="card" style="margin-top:8px;">
            <strong>CASE 退款边界试算：</strong>
            <div style="display:flex;gap:8px;align-items:center;margin:8px 0;">
              <label>实付：<input type="number" id="e21-paid" value="${paidVal}" style="width:76px;padding:4px;border:1px solid var(--border-strong);border-radius:5px;"></label>
              <label>退款：<input type="number" id="e21-refund" value="${refundVal}" style="width:76px;padding:4px;border:1px solid var(--border-strong);border-radius:5px;"></label>
              <span class="badge ${branchRes.badge}">${esc(branchRes.branch)}</span>
            </div>
          </div>
        </div>
        <div>
          ${results.map((b) => `<div class="card" style="border-left:4px solid ${b.status === 'ok' ? 'var(--success)' : 'var(--danger)'};margin-bottom:8px;">
            <strong>Batch #${b.batchNo}</strong> <span class="badge ${b.status === 'ok' ? 'badge-green' : 'badge-red'}">${b.status === 'ok' ? '✅ 作用域合法' : '❌ Msg 137'}</span>
            ${b.errors.map((e) => `<div style="color:var(--danger);font-size:13px;margin-top:4px;">${esc(e.msg)}${e.wasInPrevBatch ? '（已被上一行 GO 销毁）' : ''}</div>`).join('')}
          </div>`).join('')}
        </div>
      </div>
    `;
    container.querySelector('[data-act="run"]')?.addEventListener('click', () => { code = container.querySelector('#e21-sql-editor').value; render(); });
    container.querySelectorAll('[data-preset]').forEach((b) => b.addEventListener('click', () => { code = PRESETS[b.dataset.preset]; render(); }));
    container.querySelector('#e21-paid')?.addEventListener('change', (e) => { paidVal = Number(e.target.value); render(); });
    container.querySelector('#e21-refund')?.addEventListener('change', (e) => { refundVal = Number(e.target.value); render(); });
    container.querySelector('[data-act="reset"]')?.addEventListener('click', reset);
    ctx.onEvidence?.({ widgetType: 'tsql_batch_scope_sim', episodeId: 'E21', runtimeMode: RUNTIME_MODES.SANDBOX_LIVE, batchCount: results.length, scopeErrors: results.filter((b) => b.status === 'scope_error').length, branch: branchRes.code });
  }
  function reset() { code = PRESETS.cross_go_error; paidVal = 100; refundVal = 100; render(); }
  render();
  return { reset };
}

/* ============================================================================
 * E22: 存储过程防双扣（OUTPUT）与触发器多行 inserted 对账沙盒
 * ============================================================================ */
function mountE22ProcTriggerLab(container, ctx) {
  let initialStock = 10;
  let triggerMode = 'naive_single_row';
  let batchRows = [{ orderId: 'O2201', qty: 2 }, { orderId: 'O2202', qty: 3 }];

  function render() {
    const res = computeE22ProcTrigger(initialStock, batchRows, triggerMode);
    container.innerHTML = `
      <div class="widget-toolbar">
        <div>
          <strong>E22 · 存储过程防双扣 & 多行 inserted 触发器对账沙盒</strong>
          ${runtimeBadgeHtml(res.runtimeMode, RUNTIME_MODES.SQLSERVER_PENDING)}
        </div>
        <div class="control-group"><button class="btn btn-sm" data-act="reset">↺ 重置本课</button></div>
      </div>
      <div class="tag-row" style="margin-bottom:10px;">
        <button class="btn btn-sm ${triggerMode === 'naive_single_row' ? 'btn-danger' : ''}" data-tm="naive_single_row">反例1：单行标量触发器（漏扣）</button>
        <button class="btn btn-sm ${triggerMode === 'double_deduct_bug' ? 'btn-danger' : ''}" data-tm="double_deduct_bug">反例2：过程+触发器双扣</button>
        <button class="btn btn-sm ${triggerMode === 'set_based' ? 'btn-accent' : ''}" data-tm="set_based">正解：集合式单次扣减 + OUTPUT</button>
        <label>初始库存：<input type="number" min="0" data-in="stock" value="${initialStock}" style="width:68px;padding:4px;border:1px solid var(--border-strong);border-radius:5px;"></label>
        <button class="btn btn-sm" data-act="add-row">+ 追加批量行 (2箱)</button>
      </div>
      <div class="stats-strip" style="margin-bottom:10px;">
        <div class="stat-box"><div class="stat-val">${res.expectedDeduct} 箱</div><div class="stat-label">应扣总箱数（${res.rowCount}行）</div></div>
        <div class="stat-box"><div class="stat-val" style="color:${res.ok ? 'var(--success)' : 'var(--danger)'};">${res.actualDeduct} 箱</div><div class="stat-label">实际扣减箱数</div></div>
        <div class="stat-box"><div class="stat-val">${res.stockAfter} 箱</div><div class="stat-label">执行后剩余库存</div></div>
      </div>
      <div class="card" style="background:${res.ok ? 'var(--success-soft)' : 'var(--danger-soft)'};">${esc(res.verdict)}</div>
    `;
    container.querySelectorAll('[data-tm]').forEach((b) => b.addEventListener('click', () => { triggerMode = b.dataset.tm; render(); }));
    container.querySelector('[data-in="stock"]')?.addEventListener('change', (e) => { initialStock = Math.max(0, Number(e.target.value) || 0); render(); });
    container.querySelector('[data-act="add-row"]')?.addEventListener('click', () => { batchRows.push({ orderId: `O220${batchRows.length + 1}`, qty: 2 }); render(); });
    container.querySelector('[data-act="reset"]')?.addEventListener('click', reset);
    ctx.onEvidence?.({ widgetType: 'e22_proc_trigger_lab', episodeId: 'E22', runtimeMode: res.runtimeMode, triggerMode, ok: res.ok, stockAfter: res.stockAfter });
  }
  function reset() { initialStock = 10; triggerMode = 'naive_single_row'; batchRows = [{ orderId: 'O2201', qty: 2 }, { orderId: 'O2202', qty: 3 }]; render(); }
  render();
  return { reset };
}

/* ============================================================================
 * E23: 双会话并发争抢“最后一箱”时序步进器（对齐 5箱/4单基准）
 * ============================================================================ */
function mountConcurrencyDualSession(container, ctx) {
  let mode = 'guarded';
  let isolation = 'READ COMMITTED';
  let initialStock = 5;
  let baseOrders = 4;
  let stepIdx = 0;
  let timer = null;

  function render() {
    const res = computeE23Concurrency(mode, stepIdx, { initialStock, baseOrders, isolation });
    const cur = res.currentStep;
    container.innerHTML = `
      <div class="widget-toolbar">
        <div>
          <strong>E23 · 双会话并发争抢“最后一箱”时序步进器</strong>
          ${runtimeBadgeHtml(res.runtimeMode, res.secondaryMode)}
        </div>
        <div class="control-group">
          <button class="btn btn-sm" data-act="prev" ${res.stepIdx === 0 ? 'disabled' : ''}>← 上一步</button>
          <button class="btn btn-sm btn-primary" data-act="next" ${res.stepIdx === res.steps.length - 1 ? 'disabled' : ''}>下一步 →</button>
          <button class="btn btn-sm btn-accent" data-act="play">${timer ? '⏹ 停止' : '▶ 自动步进'}</button>
          <button class="btn btn-sm" data-act="reset">↺ 重置本课</button>
        </div>
      </div>
      <div class="tag-row" style="margin-bottom:10px;">
        <button class="btn btn-sm ${mode === 'unsafe' ? 'btn-danger' : ''}" data-mode="unsafe">① 无锁先读后写（超卖）</button>
        <button class="btn btn-sm ${mode === 'guarded' ? 'btn-accent' : ''}" data-mode="guarded">② 事务 + 条件扣减 + @@ROWCOUNT</button>
        <button class="btn btn-sm ${mode === 'deadlock' ? 'btn-warn' : ''}" data-mode="deadlock">③ 交叉加锁死锁（Msg 1205）</button>
        <button class="btn btn-sm" data-stock-preset="${initialStock === 1 ? 5 : 1}">切换初始库存（当前 ${initialStock} 箱 / 起始 ${baseOrders} 单）</button>
      </div>
      <div class="stats-strip" style="margin-bottom:10px;">
        <div class="stat-box"><div class="stat-val">${cur.t}</div><div class="stat-label">时序点 (${res.stepIdx + 1}/${res.steps.length})</div></div>
        <div class="stat-box"><div class="stat-val" style="color:${cur.stock < 0 ? 'var(--danger)' : 'var(--primary)'};">${cur.stock} 箱</div><div class="stat-label">P1 实时库存</div></div>
        <div class="stat-box"><div class="stat-val">${cur.orders} 笔</div><div class="stat-label">总订单数（起点 ${baseOrders} 笔）</div></div>
        <div class="stat-box"><div class="stat-val">${cur.notices} 条</div><div class="stat-label">已发成功通知</div></div>
      </div>
      <div class="card" style="background:${cur.stock < 0 ? 'var(--danger-soft)' : 'var(--primary-soft)'};">
        <strong>[${esc(cur.lock)}]：</strong>${esc(cur.alert)}
      </div>
      <div class="grid-2">
        <div class="card"><strong>会话 S1</strong><div style="margin-top:6px;">${esc(cur.s1)}</div></div>
        <div class="card"><strong>会话 S2</strong><div style="margin-top:6px;">${esc(cur.s2)}</div></div>
      </div>
    `;
    container.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { if (timer) { clearInterval(timer); timer = null; } mode = b.dataset.mode; stepIdx = 0; render(); }));
    container.querySelector('[data-stock-preset]')?.addEventListener('click', (e) => { initialStock = Number(e.target.dataset.stockPreset); stepIdx = 0; render(); });
    container.querySelector('[data-act="prev"]')?.addEventListener('click', () => { if (stepIdx > 0) { stepIdx -= 1; render(); } });
    container.querySelector('[data-act="next"]')?.addEventListener('click', () => { if (stepIdx < res.steps.length - 1) { stepIdx += 1; render(); } });
    container.querySelector('[data-act="play"]')?.addEventListener('click', () => {
      if (timer) { clearInterval(timer); timer = null; render(); return; }
      stepIdx = 0; render();
      timer = setInterval(() => {
        if (stepIdx < res.steps.length - 1) { stepIdx += 1; render(); }
        else { clearInterval(timer); timer = null; render(); }
      }, 1300);
    });
    container.querySelector('[data-act="reset"]')?.addEventListener('click', reset);
    ctx.onEvidence?.({ widgetType: 'concurrency_dual_session', episodeId: 'E23', runtimeMode: res.runtimeMode, mode, step: cur.t, stock: cur.stock, orders: cur.orders });
  }
  function reset() { if (timer) { clearInterval(timer); timer = null; } mode = 'guarded'; initialStock = 5; baseOrders = 4; stepIdx = 0; render(); }
  render();
  return { reset, destroy() { if (timer) clearInterval(timer); } };
}

/* ============================================================================
 * E24: 四表 XiangNong_Lab 备份恢复链校验与最小权限矩阵台
 * ============================================================================ */
function mountE24BackupSecurityLab(container, ctx) {
  let chain = [
    { type: 'FULL', recoveryMode: 'NORECOVERY' },
    { type: 'DIFF', recoveryMode: 'NORECOVERY' },
    { type: 'LOG', recoveryMode: 'RECOVERY' },
  ];
  let grants = { intern_select: true, intern_delete: false, intern_drop: false };

  function render() {
    const res = computeE24BackupSecurity(chain, grants);
    container.innerHTML = `
      <div class="widget-toolbar">
        <div>
          <strong>E24 · 四表 XiangNong_Lab 备份恢复链 & 最小权限矩阵台</strong>
          ${runtimeBadgeHtml(res.runtimeMode, res.secondaryMode)}
        </div>
        <div class="control-group"><button class="btn btn-sm" data-act="reset">↺ 重置本课</button></div>
      </div>
      <div class="card" style="background:var(--surface-alt);">
        <strong>终极值守库结构口径：</strong><code>${esc(E24_FOUR_TABLES.join(' / '))}</code>（严格四表，不恢复七表）
      </div>
      <div class="grid-2">
        <div class="card">
          <h4 class="card-title">1. 备份恢复顺序链实时校验</h4>
          <div class="tag-row" style="margin:8px 0;">
            <button class="btn btn-sm btn-primary" data-preset="valid">标准链：FULL(NR)→DIFF(NR)→LOG(R)</button>
            <button class="btn btn-sm btn-danger" data-preset="early_rec">反例1：FULL 就用 RECOVERY</button>
            <button class="btn btn-sm btn-danger" data-preset="bad_order">反例2：LOG 放在 DIFF 前面</button>
          </div>
          <div style="padding:8px;border-radius:6px;background:${res.restoreValid ? 'var(--success-soft)' : 'var(--danger-soft)'};">
            ${res.restoreValid ? '✅ 恢复链顺序与 NORECOVERY/RECOVERY 参数完全合法！' : `<ul style="margin:0 0 0 18px;">${res.restoreErrors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>`}
          </div>
        </div>
        <div class="card">
          <h4 class="card-title">2. 实习分析师（intern_analyst）最小权限矩阵</h4>
          <div style="display:grid;gap:6px;margin:8px 0;">
            <label><input type="checkbox" data-g="intern_select" ${grants.intern_select ? 'checked' : ''}> GRANT SELECT（只读查询四表）</label>
            <label><input type="checkbox" data-g="intern_delete" ${grants.intern_delete ? 'checked' : ''}> GRANT DELETE（删除订单数据）</label>
            <label><input type="checkbox" data-g="intern_drop" ${grants.intern_drop ? 'checked' : ''}> GRANT DROP/ALTER（删表改结构）</label>
          </div>
          <div style="padding:8px;border-radius:6px;background:${res.permissionValid ? 'var(--success-soft)' : 'var(--danger-soft)'};">
            ${res.permissionValid ? '✅ 满足最小权限原则！' : `<ul style="margin:0 0 0 18px;">${res.permissionIssues.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>`}
          </div>
        </div>
      </div>
    `;
    container.querySelectorAll('[data-preset]').forEach((b) => b.addEventListener('click', () => {
      if (b.dataset.preset === 'valid') chain = [{ type: 'FULL', recoveryMode: 'NORECOVERY' }, { type: 'DIFF', recoveryMode: 'NORECOVERY' }, { type: 'LOG', recoveryMode: 'RECOVERY' }];
      if (b.dataset.preset === 'early_rec') chain = [{ type: 'FULL', recoveryMode: 'RECOVERY' }, { type: 'LOG', recoveryMode: 'RECOVERY' }];
      if (b.dataset.preset === 'bad_order') chain = [{ type: 'FULL', recoveryMode: 'NORECOVERY' }, { type: 'LOG', recoveryMode: 'NORECOVERY' }, { type: 'DIFF', recoveryMode: 'RECOVERY' }];
      render();
    }));
    container.querySelectorAll('[data-g]').forEach((el) => el.addEventListener('change', () => { grants[el.dataset.g] = el.checked; render(); }));
    container.querySelector('[data-act="reset"]')?.addEventListener('click', reset);
    ctx.onEvidence?.({ widgetType: 'e24_backup_restore_security_lab', episodeId: 'E24', runtimeMode: res.runtimeMode, restoreValid: res.restoreValid, permissionValid: res.permissionValid });
  }
  function reset() {
    chain = [{ type: 'FULL', recoveryMode: 'NORECOVERY' }, { type: 'DIFF', recoveryMode: 'NORECOVERY' }, { type: 'LOG', recoveryMode: 'RECOVERY' }];
    grants = { intern_select: true, intern_delete: false, intern_drop: false };
    render();
  }
  render();
  return { reset };
}

/* ============================================================================
 * 通用教学卡片流（仅作下拉覆盖备选，一律强制标 [教学模拟与预设推演]，绝不冒充实算！）
 * ============================================================================ */
export function mountSevenStepCardFlow(container, ctx) {
  const pw = ctx.interactions?.primaryWidget;
  const ep = String(ctx.episodeId || 'E01').toUpperCase();
  const cards = Array.isArray(pw?.config?.cards) && pw.config.cards.length
    ? pw.config.cards.map((c, idx) => ({
        id: c.id || `card-${idx + 1}`,
        stage: c.step || `环节 ${idx + 1}`,
        title: c.title || `步骤 ${idx + 1}`,
        prompt: c.prompt || '',
        evidence: c.revealEvidence || c.expectedOutcome || '',
      }))
    : [{ id: 'c1', stage: '教学引导', title: `${ep} 教学预设卡片流`, prompt: '本视图为静态预设引导模式，建议使用本课专属实时沙盒组件。', evidence: '已确认运行方式为教学模拟与预设推演。' }];

  let activeIdx = 0;
  const revealed = new Set();

  function render() {
    const cur = cards[activeIdx];
    container.innerHTML = `
      <div class="widget-toolbar">
        <div>
          <strong>${esc(pw?.title || `${ep} 教学预设卡片流`)}</strong>
          ${runtimeBadgeHtml(RUNTIME_MODES.TEACHING_SIM)}
          <span class="badge badge-blue">卡片 ${activeIdx + 1} / ${cards.length}</span>
        </div>
        <div class="control-group">
          <button class="btn btn-sm" data-act="prev" ${activeIdx === 0 ? 'disabled' : ''}>← 上一页</button>
          <button class="btn btn-sm btn-primary" data-act="next" ${activeIdx === cards.length - 1 ? 'disabled' : ''}>下一页 →</button>
          <button class="btn btn-sm" data-act="reset">↺ 重置</button>
        </div>
      </div>
      <div class="card">
        <span class="badge badge-purple">${esc(cur.stage)}</span>
        <h3 style="margin:8px 0;">${esc(cur.title)}</h3>
        <p>${esc(cur.prompt)}</p>
        <button class="btn btn-sm btn-accent" data-act="reveal">${revealed.has(cur.id) ? '✓ 已查看预设说明' : '▶ 查看预设推演说明'}</button>
        ${revealed.has(cur.id) ? `<div style="margin-top:10px;padding:10px;border-radius:6px;background:var(--surface-alt);">${esc(cur.evidence)}</div>` : ''}
      </div>
    `;
    container.querySelector('[data-act="prev"]')?.addEventListener('click', () => { if (activeIdx > 0) { activeIdx -= 1; render(); } });
    container.querySelector('[data-act="next"]')?.addEventListener('click', () => { if (activeIdx < cards.length - 1) { activeIdx += 1; render(); } });
    container.querySelector('[data-act="reveal"]')?.addEventListener('click', () => { revealed.add(cur.id); render(); });
    container.querySelector('[data-act="reset"]')?.addEventListener('click', reset);
    ctx.onEvidence?.({ widgetType: 'seven_step_card_flow', episodeId: ep, runtimeMode: RUNTIME_MODES.TEACHING_SIM, revealedCount: revealed.size });
  }
  function reset() { activeIdx = 0; revealed.clear(); render(); }
  render();
  return { reset };
}

/* ============================================================================
 * 统一挂载路由器（含 E11/E14 防串台保护）
 * ============================================================================ */
export function mountWidget(container, widgetType, ctx = {}) {
  const ep = String(ctx.episodeId || '').toUpperCase();
  // 防跨课串台硬保护（AG10-P1-005）
  if (widgetType === 'normalization_workbench') {
    if (ep === 'E11') return mountE11AnomalyFdLab(container, ctx);
    if (ep === 'E14') return mountE14LosslessLab(container, ctx);
  }
  switch (widgetType) {
    case 'e01_onboarding_triage': return mountE01Onboarding(container, ctx);
    case 'excel_version_diff': return mountExcelVersionDiff(container, ctx);
    case 'entity_field_classifier': return mountEntityFieldClassifier(container, ctx);
    case 'er_to_relation_mapper': return mountErToRelationMapper(container, ctx);
    case 'e05_logical_physical_impact': return mountE05DesignImpact(container, ctx);
    case 'relational_algebra_stepper': return mountRelationalAlgebraStepper(container, ctx);
    case 'e07_relational_calculus_safety': return mountE07CalculusSafety(container, ctx);
    case 'e08_sqlserver_conn_diag': return mountE08ConnDiag(container, ctx);
    case 'constraint_contrast_lab': return mountConstraintContrastLab(container, ctx);
    case 'ddl_schema_evolution_lab': return mountE10DdlSchemaLab(container, ctx);
    case 'e11_anomaly_fd_lab': return mountE11AnomalyFdLab(container, ctx);
    case 'dml_price_guard_lab': return mountE12DmlGuardLab(container, ctx);
    case 'normalization_workbench': return mountNormalizationWorkbench(container, ctx);
    case 'decomposition_lossless_lab': return mountE14LosslessLab(container, ctx);
    case 'e15_multi_query_sandbox': return mountE15MultiQuery(container, ctx);
    case 'e16_single_table_null_lab': return mountE16NullLab(container, ctx);
    case 'report_metric_comparator': return mountReportMetricComparator(container, ctx);
    case 'e18_view_index_sargable_lab': return mountE18ViewIndexLab(container, ctx);
    case 'e19_cursor_vs_set_lab': return mountE19CursorLab(container, ctx);
    case 'e20_tsql_types_precision_lab': return mountE20TypesPrecisionLab(container, ctx);
    case 'tsql_batch_scope_sim': return mountTsqlBatchScopeSim(container, ctx);
    case 'e22_proc_trigger_lab': return mountE22ProcTriggerLab(container, ctx);
    case 'concurrency_dual_session': return mountConcurrencyDualSession(container, ctx);
    case 'e24_backup_restore_security_lab': return mountE24BackupSecurityLab(container, ctx);
    default: return mountSevenStepCardFlow(container, ctx);
  }
}
