/**
 * 星火数科 · 湘农鲜达（AG09）课内特色交互组件库
 * 覆盖 9 个重点课专用交互组件 + 通用 interactions.json 卡片流渲染器。
 * 全部采用原生 ES Modules，零外部依赖，实时计算反馈，无假按钮。
 */

function esc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const WIDGET_CATALOG = [
  { episode: 'E02', widgetType: 'excel_version_diff', title: 'E02 · 三份“最终版”台账覆盖回放与权限矩阵', verificationLabel: '教学模拟' },
  { episode: 'E03', widgetType: 'entity_field_classifier', title: 'E03 · 纸单字段拖拽/点选归类与历史价验证', verificationLabel: '教学模拟' },
  { episode: 'E04', widgetType: 'er_to_relation_mapper', title: 'E04 · E-R图 M:N 转关系模式（PK/FK与一单多品）', verificationLabel: '教学模拟' },
  { episode: 'E06', widgetType: 'relational_algebra_stepper', title: 'E06 · 关系代数分步可视化推演器（找回 COOP_C）', verificationLabel: '教学模拟' },
  { episode: 'E09', widgetType: 'constraint_contrast_lab', title: 'E09 · CHECK & 外键五组写入对照实验台', verificationLabel: '沙盒实算' },
  { episode: 'E13', widgetType: 'normalization_workbench', title: 'E13 · 宽表异常诊断与 1NF→2NF→3NF 范式分解', verificationLabel: '教学模拟' },
  { episode: 'E17', widgetType: 'report_metric_comparator', title: 'E17 · 三家合作社月报口径实时对比器（150 vs 100）', verificationLabel: '沙盒实算' },
  { episode: 'E21', widgetType: 'tsql_batch_scope_sim', title: 'E21 · T-SQL GO 批次切分与 @变量作用域模拟', verificationLabel: '教学模拟' },
  { episode: 'E23', widgetType: 'concurrency_dual_session', title: 'E23 · 双会话并发争抢“最后一箱”时序步进器', verificationLabel: '教学模拟' },
];

export function resolveWidgetType(episodeId, interactionsData) {
  const declared = interactionsData?.primaryWidget?.widgetType;
  if (declared) return declared;
  const hit = WIDGET_CATALOG.find((w) => w.episode === String(episodeId || '').toUpperCase());
  return hit ? hit.widgetType : 'seven_step_card_flow';
}

/* ============================================================================
 * 1. E02: 三份“最终版”台账多人覆盖时间线回放 + 单元格差异高亮 + 权限判断
 * ============================================================================ */
function mountExcelVersionDiff(container, ctx) {
  const cfg = ctx.interactions?.primaryWidget?.config || {};
  const defaultVersions = [
    {
      id: 'v1',
      label: 'v1 · 助农进销存_最终版.xlsx',
      time: '09:00',
      author: '周明（老周）',
      note: '初始台账分发到工作群，合作社与仓库同时下载本地副本。',
      rows: [
        { orderId: 'ORD-001', customer: '陈明远（陈老师A）', address: '黔阳老街12号', qty: 5, status: '待发货' },
        { orderId: 'ORD-002', customer: '陈志强（陈老师B）', address: '麻阳东路8号', qty: 3, status: '已发货' },
      ],
    },
    {
      id: 'v2',
      label: 'v2 · 助农进销存_最终版2.xlsx',
      time: '09:20',
      author: '桥头社负责人',
      note: '合作社将 ORD-001 收货地址更新为“黔阳新农贸3栋”，数量未改动（仍为 5 箱），上传覆盖。',
      rows: [
        { orderId: 'ORD-001', customer: '陈明远（陈老师A）', address: '黔阳新农贸3栋', qty: 5, status: '待发货' },
        { orderId: 'ORD-002', customer: '陈志强（陈老师B）', address: '麻阳东路8号', qty: 3, status: '已发货' },
      ],
    },
    {
      id: 'v3',
      label: 'v3 · 助农进销存_绝对最终版.xlsx',
      time: '09:35',
      author: '仓库老赵',
      note: '仓库基于 09:00 旧副本修改 ORD-001 实发数量为 3 箱并保存，直接覆盖掉 09:20 的新地址！',
      rows: [
        { orderId: 'ORD-001', customer: '陈明远（陈老师A）', address: '黔阳老街12号', qty: 3, status: '部分发出' },
        { orderId: 'ORD-002', customer: '陈志强（陈老师B）', address: '麻阳东路8号', qty: 3, status: '已发货' },
      ],
    },
  ];

  const versions = Array.isArray(cfg.versions) && cfg.versions.length >= 2 ? cfg.versions : defaultVersions;
  const permissionQuestions = Array.isArray(cfg.permissionQuestions) && cfg.permissionQuestions.length > 0
    ? cfg.permissionQuestions
    : [
        {
          id: 'perm-1',
          role: '仓库管理员（老赵）',
          prompt: '仓库员需要登记发货箱数，是否应该拥有直接修改“合作社收货地址”或删表的权限？',
          options: ['只授予发货数量/物流状态更新权限（最小权限）', '授予整张台账完全覆盖权限'],
          answerIndex: 0,
          reason: 'DBMS 通过权限控制（GRANT/REVOKE）按列与操作隔离职责，避免仓库误覆盖地址信息。',
        },
        {
          id: 'perm-2',
          role: '并发保存冲突',
          prompt: '09:20 改地址与 09:35 改数量同时基于旧副本保存，属于哪类数据库管理能力缺失？',
          options: ['并发控制（丢失更新 Lost Update）', '数据压缩能力'],
          answerIndex: 0,
          reason: '文件共享无法对同一记录加锁或做版本冲突检测，导致后写覆盖先写，需要 DBMS 并发控制。',
        },
        {
          id: 'perm-3',
          role: '实习生（陈一航 / 唐悦）',
          prompt: '发现三份“最终版”后，未向业务方核实前可以直接按 v3 补发 2 箱橙子吗？',
          options: ['不能，须标出冲突单元格并向合作社与仓库核实', '可以直接按最新版 v3 补发'],
          answerIndex: 0,
          reason: 'v3 虽晚保存但丢掉了 v2 的地址修改，且实发 3 箱是否分批未确认，不能盲信文件名。',
        },
      ];

  let stepIdx = 0;
  let timer = null;
  const answers = {};

  function emitEvidence() {
    ctx.onEvidence?.({
      widgetType: 'excel_version_diff',
      currentVersion: versions[stepIdx]?.id,
      permissionAnswered: Object.keys(answers).length,
      permissionTotal: permissionQuestions.length,
    });
  }

  function render() {
    const cur = versions[stepIdx];
    const prev = stepIdx > 0 ? versions[stepIdx - 1] : null;
    const base = versions[0];
    const cols = Object.keys(cur.rows?.[0] || { orderId: '', customer: '', address: '', qty: '', status: '' });
    const colLabel = { orderId: '单号', customer: '客户', address: '收货地址', qty: '箱数', status: '状态' };

    const lostDetected = stepIdx === versions.length - 1;

    container.innerHTML = `
      <div class="widget-toolbar">
        <div>
          <strong>时间线回放（第 ${stepIdx + 1} / ${versions.length} 步）</strong>
          <span class="badge badge-teal">教学模拟</span>
          <span class="badge badge-blue">${esc(cur.time || '')} · ${esc(cur.author || '')}</span>
        </div>
        <div class="control-group">
          <button class="btn btn-sm" data-act="prev" ${stepIdx === 0 ? 'disabled' : ''}>← 上一版本</button>
          <button class="btn btn-sm btn-primary" data-act="next" ${stepIdx === versions.length - 1 ? 'disabled' : ''}>下一版本 →</button>
          <button class="btn btn-sm btn-accent" data-act="play">${timer ? '⏹ 停止回放' : '▶ 自动回放'}</button>
          <button class="btn btn-sm" data-act="reset">↺ 重置</button>
        </div>
      </div>

      <div class="tag-row" style="margin-bottom:10px;">
        ${versions.map((v, idx) => `
          <button class="btn btn-sm ${idx === stepIdx ? 'btn-primary' : ''}" data-jump="${idx}">
            ${idx + 1}. ${esc(v.time || '')} ${esc(v.label || v.id)}
          </button>
        `).join('')}
      </div>

      <div class="card" style="background:var(--surface-alt);margin-bottom:12px;">
        <div><strong>当前文件：</strong>${esc(cur.label || cur.id)} ${cur.filename ? `<code>${esc(cur.filename)}</code>` : ''}</div>
        <div style="color:var(--text-muted);margin-top:4px;">${esc(cur.summary || cur.note || '')}</div>
        ${lostDetected ? `
          <div class="branch-box" style="border-color:var(--danger);background:var(--danger-soft);margin-top:10px;">
            <strong style="color:var(--danger);">⚠ 检测到“丢失更新（Lost Update）”${prev && prev.rows?.length > cur.rows?.length ? '与误删记录' : ''}！</strong>
            <div>仓库保存 <code>${esc(cur.label || cur.id)}</code> 时改了数量，但因为基于旧副本，<strong>覆盖丢失了合作社此前修改的新地址</strong>${prev && prev.rows?.length > cur.rows?.length ? `，且丢失了 ${prev.rows.length - cur.rows.length} 行订单记录` : ''}！</div>
          </div>
        ` : ''}
      </div>

      <table class="data-table">
        <thead>
          <tr>${cols.map((c) => `<th>${esc(colLabel[c] || c)}</th>`).join('')}</tr>
        </thead>
        <tbody>
          ${(cur.rows || []).map((row, rIdx) => {
            const prevRow = prev?.rows?.find((r) => r.orderId && r.orderId === row.orderId) || prev?.rows?.[rIdx];
            const baseRow = base?.rows?.find((r) => r.orderId && r.orderId === row.orderId) || base?.rows?.[rIdx];
            return `<tr>
              ${cols.map((c) => {
                const val = row[c];
                const prevVal = prevRow ? prevRow[c] : val;
                const baseVal = baseRow ? baseRow[c] : val;
                let cls = '';
                let tip = '';
                if (prevRow && val !== prevVal) {
                  if (stepIdx === versions.length - 1 && val === baseVal && prevVal !== baseVal) {
                    cls = 'cell-overwritten';
                    tip = `（覆盖丢失了“${prevVal}”）`;
                  } else {
                    cls = 'cell-changed';
                    tip = `（原：${prevVal}）`;
                  }
                }
                return `<td class="${cls}">${esc(val)} <span style="font-size:11px;font-weight:400;">${esc(tip)}</span></td>`;
              }).join('')}
            </tr>`;
          }).join('')}
          ${prev && (prev.rows || []).filter((pr) => pr.orderId && !(cur.rows || []).some((cr) => cr.orderId === pr.orderId)).map((lost) => `
            <tr class="row-missing">
              <td colspan="${cols.length}">❌ 整行在当前版本被误删：${esc(lost.orderId)}（${esc(lost.customer || '')} · ${esc(lost.item || '')} · ${esc(lost.address || '')}）</td>
            </tr>
          `).join('')}
        </tbody>
      </table>

      <div class="card" style="margin-top:14px;">
        <div class="card-header">
          <h4 class="card-title">权限边界与 DBMS 核心能力判断（点击即刻检验）</h4>
          <span class="badge badge-purple">交互测验</span>
        </div>
        ${permissionQuestions.map((q, qIdx) => {
          const opts = Array.isArray(q.options) && q.options.length
            ? q.options
            : [q.answer || '按角色最小权限分配', '开放全表任意覆盖'];
          const correctIdx = Number.isInteger(q.answerIndex) ? q.answerIndex : 0;
          const picked = answers[q.id];
          return `
            <div style="padding:10px;border:1px solid var(--border);border-radius:8px;margin-bottom:8px;">
              <div><strong>Q${qIdx + 1} [${esc(q.role || '岗位')}]：</strong>${esc(q.prompt)}</div>
              <div class="tag-row" style="margin-top:8px;">
                ${opts.map((opt, oIdx) => `
                  <button class="btn btn-sm ${picked === oIdx ? (oIdx === correctIdx ? 'btn-accent' : 'btn-danger') : ''}" data-q="${esc(q.id)}" data-opt="${oIdx}">
                    ${esc(opt)}
                  </button>
                `).join('')}
              </div>
              ${picked !== undefined ? `
                <div style="margin-top:6px;font-size:12.5px;color:${picked === correctIdx ? 'var(--success)' : 'var(--danger)'};">
                  ${picked === correctIdx ? '✅ 判断正确：' : '❌ 再想想：'}${esc(q.reason || '')}
                </div>
              ` : ''}
            </div>
          `;
        }).join('')}
      </div>
    `;

    container.querySelector('[data-act="prev"]')?.addEventListener('click', () => {
      if (stepIdx > 0) { stepIdx -= 1; render(); emitEvidence(); }
    });
    container.querySelector('[data-act="next"]')?.addEventListener('click', () => {
      if (stepIdx < versions.length - 1) { stepIdx += 1; render(); emitEvidence(); }
    });
    container.querySelector('[data-act="reset"]')?.addEventListener('click', () => {
      if (timer) { clearInterval(timer); timer = null; }
      stepIdx = 0;
      for (const k of Object.keys(answers)) delete answers[k];
      render();
      emitEvidence();
    });
    container.querySelector('[data-act="play"]')?.addEventListener('click', () => {
      if (timer) {
        clearInterval(timer);
        timer = null;
        render();
        return;
      }
      stepIdx = 0;
      render();
      timer = setInterval(() => {
        if (stepIdx < versions.length - 1) {
          stepIdx += 1;
          render();
          emitEvidence();
        } else {
          clearInterval(timer);
          timer = null;
          render();
        }
      }, 1500);
    });
    container.querySelectorAll('[data-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        stepIdx = Number(btn.dataset.jump);
        render();
        emitEvidence();
      });
    });
    container.querySelectorAll('[data-q]').forEach((btn) => {
      btn.addEventListener('click', () => {
        answers[btn.dataset.q] = Number(btn.dataset.opt);
        render();
        emitEvidence();
      });
    });
  }

  render();
  emitEvidence();
  return {
    reset() {
      if (timer) { clearInterval(timer); timer = null; }
      stepIdx = 0;
      for (const k of Object.keys(answers)) delete answers[k];
      render();
      emitEvidence();
    },
    destroy() {
      if (timer) clearInterval(timer);
    },
  };
}

/* ============================================================================
 * 2. E03: 纸单字段拖拽/点选归类（顾客/商品/订单/订单明细 + 涨价对照）
 * ============================================================================ */
function mountEntityFieldClassifier(container, ctx) {
  const cfg = ctx.interactions?.primaryWidget?.config || {};
  const entities = Array.isArray(cfg.entities) && cfg.entities.length
    ? cfg.entities
    : ['顾客', '商品', '订单', '订单明细'];
  const defaultFields = [
    { id: 'f1', label: '顾客编号 (CustomerID)', sampleValue: 'C1 / C2', targetEntity: '顾客', explanation: '区分两位同名“陈老师”的唯一标识。' },
    { id: 'f2', label: '顾客姓名 (CustomerName)', sampleValue: '陈明远 / 陈志强', targetEntity: '顾客', explanation: '顾客实体的基本属性，可能重名，不能单独做主码。' },
    { id: 'f3', label: '收货联系说明 (ContactNote)', sampleValue: '桥头社区代收点', targetEntity: '顾客', explanation: '归属顾客或地址档案属性。' },
    { id: 'f4', label: '商品编号 (ProductID)', sampleValue: 'P1', targetEntity: '商品', explanation: '唯一标识一款农产品。' },
    { id: 'f5', label: '商品名称 (ProductName)', sampleValue: '黔阳冰糖橙', targetEntity: '商品', explanation: '商品实体固有名称。' },
    { id: 'f6', label: '当前标价 (ListPrice)', sampleValue: '38.00 元/箱', targetEntity: '商品', explanation: '商品当前对外售价，会随行情变动。' },
    { id: 'f7', label: '所属合作社 (CoopID)', sampleValue: 'COOP_A', targetEntity: '商品', explanation: '标识商品由哪家合作社供货。' },
    { id: 'f8', label: '订单号 (OrderID)', sampleValue: 'ORD-20260910-01', targetEntity: '订单', explanation: '唯一标识每一笔交易单头。' },
    { id: 'f9', label: '下单时间 (OrderTime)', sampleValue: '2026-09-10 09:15', targetEntity: '订单', explanation: '订单交易发生时刻。' },
    { id: 'f10', label: '订单状态 (OrderStatus)', sampleValue: '已支付', targetEntity: '订单', explanation: '整张订单所处状态。' },
    { id: 'f11', label: '购买数量 (Quantity)', sampleValue: '5 箱', targetEntity: '订单明细', explanation: '属于“订单—商品”多对多联系上的属性，每条明细独立记录。' },
    { id: 'f12', label: '成交单价 (DealPrice)', sampleValue: '38.00 元/箱（历史锁定）', targetEntity: '订单明细', explanation: '必须落盘在订单明细，避免今日商品涨价篡改昨日对账单！' },
  ];
  const fields = Array.isArray(cfg.sourceSlip?.fields) && cfg.sourceSlip.fields.length ? cfg.sourceSlip.fields : defaultFields;

  const placed = {}; // fieldId -> entityName
  let selectedFieldId = null;
  let checked = false;
  let priceHiked = false;

  function emitEvidence() {
    const total = fields.length;
    const assigned = Object.keys(placed).length;
    const correct = fields.filter((f) => placed[f.id] === f.targetEntity).length;
    ctx.onEvidence?.({ widgetType: 'entity_field_classifier', assigned, correct, total, priceHiked });
  }

  function render() {
    const unplaced = fields.filter((f) => !placed[f.id]);
    const correctCount = fields.filter((f) => placed[f.id] === f.targetEntity).length;

    container.innerHTML = `
      <div class="widget-toolbar">
        <div>
          <strong>纸单字段归类工作台</strong>
          <span class="badge badge-teal">教学模拟</span>
          <span class="badge badge-blue">已归类 ${Object.keys(placed).length} / ${fields.length}</span>
          ${checked ? `<span class="badge ${correctCount === fields.length ? 'badge-green' : 'badge-amber'}">核验通过 ${correctCount} / ${fields.length}</span>` : ''}
        </div>
        <div class="control-group">
          <button class="btn btn-sm btn-primary" data-act="check">✓ 核验归类结果</button>
          <button class="btn btn-sm btn-warn" data-act="hike">${priceHiked ? '恢复昨日标价 38元' : '📈 模拟今日橙子涨价 38→45元'}</button>
          <button class="btn btn-sm" data-act="autofill">演示标准归类</button>
          <button class="btn btn-sm" data-act="reset">↺ 重置</button>
        </div>
      </div>

      <div class="card" style="background:var(--surface-alt);margin-bottom:12px;">
        <strong>操作说明：</strong>拖拽下方任意字段卡片到对应实体框，或<strong>先点击字段再点击目标实体框</strong>（适配教室触屏/投屏）。
        <div style="margin-top:8px;padding:8px 10px;border-radius:7px;background:${priceHiked ? '#fffbeb' : '#f8fafc'};border:1px solid var(--border);">
          <strong>涨价验证对照：</strong>
          商品表 <code>P1 黔阳冰糖橙</code> 当前标价 = <strong>${priceHiked ? '45.00 元（今日已涨价）' : '38.00 元'}</strong> ｜
          昨日订单 <code>ORD-001</code> 应结算成交价 = <strong>38.00 元</strong>（若未将“成交单价”放入<strong>订单明细</strong>，昨日账单就会被误算为 ${priceHiked ? '45×5=225元（多算35元！）' : '190元'}）。
        </div>
      </div>

      <div class="card" style="margin-bottom:12px;">
        <div style="font-weight:700;margin-bottom:6px;">待归类纸单字段池（${unplaced.length} 项）</div>
        <div id="e03-pool">
          ${unplaced.length === 0
            ? '<span style="color:var(--success);font-weight:600;">全部字段已归类，请点击“核验归类结果”查看反馈！</span>'
            : unplaced.map((f) => `
              <span class="field-chip ${selectedFieldId === f.id ? 'selected-chip' : ''}" draggable="true" data-field="${esc(f.id)}">
                ${esc(f.label)} <span style="color:var(--text-subtle);font-weight:400;">(${esc(f.sampleValue || '')})</span>
              </span>
            `).join('')}
        </div>
      </div>

      <div class="bucket-grid">
        ${entities.map((ent) => {
          const items = fields.filter((f) => placed[f.id] === ent);
          return `
            <div class="drop-bucket" data-bucket="${esc(ent)}">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                <strong>📦 ${esc(ent)}</strong>
                <span class="badge badge-gray">${items.length} 字段</span>
              </div>
              <div>
                ${items.map((f) => {
                  const statusCls = checked ? (f.targetEntity === ent ? 'correct' : 'wrong') : '';
                  return `
                    <span class="field-chip ${statusCls}" draggable="true" data-field="${esc(f.id)}" title="点击移回待归类池">
                      ${checked ? (f.targetEntity === ent ? '✅' : '❌') : ''} ${esc(f.label)}
                    </span>
                  `;
                }).join('')}
              </div>
            </div>
          `;
        }).join('')}
      </div>

      ${checked ? `
        <div class="card" style="margin-top:12px;">
          <h4 class="card-title" style="margin-bottom:8px;">归类诊断明细</h4>
          <table class="data-table">
            <thead><tr><th>字段</th><th>当前归属</th><th>判定</th><th>业务解释</th></tr></thead>
            <tbody>
              ${fields.map((f) => {
                const cur = placed[f.id] || '未归类';
                const ok = cur === f.targetEntity;
                return `<tr class="${ok ? '' : 'row-missing'}">
                  <td>${esc(f.label)}</td>
                  <td>${esc(cur)}</td>
                  <td>${ok ? '✅ 正确' : `❌ 应归属【${esc(f.targetEntity)}】`}</td>
                  <td>${esc(f.explanation || '')}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      ` : ''}
    `;

    container.querySelectorAll('[data-field]').forEach((chip) => {
      const fid = chip.dataset.field;
      chip.addEventListener('dragstart', (ev) => {
        ev.dataTransfer.setData('text/plain', fid);
        selectedFieldId = fid;
      });
      chip.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (placed[fid]) {
          delete placed[fid];
          checked = false;
          selectedFieldId = null;
        } else {
          selectedFieldId = selectedFieldId === fid ? null : fid;
        }
        render();
        emitEvidence();
      });
    });

    container.querySelectorAll('[data-bucket]').forEach((bucket) => {
      const ent = bucket.dataset.bucket;
      bucket.addEventListener('dragover', (ev) => {
        ev.preventDefault();
        bucket.classList.add('drag-over');
      });
      bucket.addEventListener('dragleave', () => bucket.classList.remove('drag-over'));
      bucket.addEventListener('drop', (ev) => {
        ev.preventDefault();
        bucket.classList.remove('drag-over');
        const fid = ev.dataTransfer.getData('text/plain') || selectedFieldId;
        if (fid) {
          placed[fid] = ent;
          selectedFieldId = null;
          checked = false;
          render();
          emitEvidence();
        }
      });
      bucket.addEventListener('click', () => {
        if (selectedFieldId) {
          placed[selectedFieldId] = ent;
          selectedFieldId = null;
          checked = false;
          render();
          emitEvidence();
        }
      });
    });

    container.querySelector('[data-act="check"]')?.addEventListener('click', () => { checked = true; render(); emitEvidence(); });
    container.querySelector('[data-act="hike"]')?.addEventListener('click', () => { priceHiked = !priceHiked; render(); emitEvidence(); });
    container.querySelector('[data-act="autofill"]')?.addEventListener('click', () => {
      fields.forEach((f) => { placed[f.id] = f.targetEntity; });
      checked = true;
      render();
      emitEvidence();
    });
    container.querySelector('[data-act="reset"]')?.addEventListener('click', () => {
      for (const k of Object.keys(placed)) delete placed[k];
      selectedFieldId = null;
      checked = false;
      priceHiked = false;
      render();
      emitEvidence();
    });
  }

  render();
  emitEvidence();
  return {
    reset() {
      for (const k of Object.keys(placed)) delete placed[k];
      selectedFieldId = null;
      checked = false;
      priceHiked = false;
      render();
      emitEvidence();
    },
  };
}

/* ============================================================================
 * 3. E04: E-R 图多对多联系转关系模式交互（标 PK/FK 与一单多品验证）
 * ============================================================================ */
function mountErToRelationMapper(container, ctx) {
  let mode = 'bridge'; // 'direct' | 'bridge'
  const schemaDef = [
    {
      table: 'Customer（顾客）',
      cols: [
        { name: 'CustomerID', expected: 'PK' },
        { name: 'CustomerName', expected: 'NONE' },
      ],
    },
    {
      table: 'Cooperative（合作社）',
      cols: [
        { name: 'CoopID', expected: 'PK' },
        { name: 'CoopName', expected: 'NONE' },
      ],
    },
    {
      table: 'Product（商品）',
      cols: [
        { name: 'ProductID', expected: 'PK' },
        { name: 'ProductName', expected: 'NONE' },
        { name: 'CoopID', expected: 'FK' },
      ],
    },
    {
      table: 'Orders（订单）',
      cols: [
        { name: 'OrderID', expected: 'PK' },
        { name: 'CustomerID', expected: 'FK' },
        { name: 'OrderDate', expected: 'NONE' },
      ],
    },
    {
      table: 'OrderItem（订单明细 · M:N联系转化表）',
      cols: [
        { name: 'OrderID', expected: 'PK+FK' },
        { name: 'ProductID', expected: 'PK+FK' },
        { name: 'Quantity', expected: 'NONE' },
        { name: 'DealPrice', expected: 'NONE' },
      ],
    },
  ];

  const userTags = {};
  schemaDef.forEach((t) => {
    t.cols.forEach((c) => {
      userTags[`${t.table}.${c.name}`] = 'NONE';
    });
  });

  const orderItems = [
    { orderId: 'O101', productId: 'P1', productName: '黔阳冰糖橙', qty: 2, price: 38 },
    { orderId: 'O101', productId: 'P2', productName: '麻阳冰糖橙礼盒', qty: 1, price: 58 },
    { orderId: 'O102', productId: 'P1', productName: '黔阳冰糖橙', qty: 3, price: 38 },
  ];
  let checkedKeys = false;
  let lastTestMsg = '';

  const TAG_CYCLE = ['NONE', 'PK', 'FK', 'PK+FK'];

  function emitEvidence() {
    let correct = 0;
    let total = 0;
    schemaDef.forEach((t) => t.cols.forEach((c) => {
      total += 1;
      if (userTags[`${t.table}.${c.name}`] === c.expected) correct += 1;
    }));
    ctx.onEvidence?.({ widgetType: 'er_to_relation_mapper', mode, keyScore: `${correct}/${total}`, sampleRows: orderItems.length });
  }

  function render() {
    let correct = 0;
    let total = 0;
    schemaDef.forEach((t) => t.cols.forEach((c) => {
      total += 1;
      if (userTags[`${t.table}.${c.name}`] === c.expected) correct += 1;
    }));

    container.innerHTML = `
      <div class="widget-toolbar">
        <div>
          <strong>E-R 图 M:N 转换与主外键标定</strong>
          <span class="badge badge-teal">教学模拟</span>
          ${checkedKeys ? `<span class="badge ${correct === total ? 'badge-green' : 'badge-amber'}">主外键核对 ${correct}/${total}</span>` : ''}
        </div>
        <div class="control-group">
          <button class="btn btn-sm ${mode === 'direct' ? 'btn-danger' : ''}" data-mode="direct">对比：错误直连（无明细表）</button>
          <button class="btn btn-sm ${mode === 'bridge' ? 'btn-primary' : ''}" data-mode="bridge">正确：拆分 OrderItem 中间表</button>
          <button class="btn btn-sm btn-accent" data-act="check-keys">✓ 校验 PK/FK</button>
          <button class="btn btn-sm" data-act="fill-keys">标出标准 PK/FK</button>
          <button class="btn btn-sm" data-act="reset">↺ 重置</button>
        </div>
      </div>

      <div class="card" style="background:#f8fafc;">
        <svg viewBox="0 0 820 155" style="width:100%;max-height:165px;display:block;">
          <rect x="10" y="50" width="110" height="52" rx="8" fill="#dbeafe" stroke="#2563eb" stroke-width="2"></rect>
          <text x="65" y="81" text-anchor="middle" font-size="14" font-weight="700" fill="#1e3a8a">顾客 Customer</text>
          <line x1="120" y1="76" x2="185" y2="76" stroke="#334155" stroke-width="2"></line>
          <text x="152" y="68" text-anchor="middle" font-size="12" fill="#0f172a">1 : N</text>

          <rect x="185" y="50" width="115" height="52" rx="8" fill="#dbeafe" stroke="#2563eb" stroke-width="2"></rect>
          <text x="242" y="81" text-anchor="middle" font-size="14" font-weight="700" fill="#1e3a8a">订单 Orders</text>

          ${mode === 'bridge' ? `
            <line x1="300" y1="76" x2="365" y2="76" stroke="#15803d" stroke-width="2.5"></line>
            <text x="332" y="68" text-anchor="middle" font-size="12" font-weight="700" fill="#15803d">1 : N</text>
            <polygon points="435,28 505,76 435,124 365,76" fill="#dcfce7" stroke="#15803d" stroke-width="2"></polygon>
            <text x="435" y="72" text-anchor="middle" font-size="13" font-weight="700" fill="#14532d">订单明细</text>
            <text x="435" y="90" text-anchor="middle" font-size="11" fill="#166534">数量 · 成交价</text>
            <line x1="505" y1="76" x2="570" y2="76" stroke="#15803d" stroke-width="2.5"></line>
            <text x="537" y="68" text-anchor="middle" font-size="12" font-weight="700" fill="#15803d">N : 1</text>
          ` : `
            <line x1="300" y1="76" x2="570" y2="76" stroke="#dc2626" stroke-width="2.5" stroke-dasharray="6 4"></line>
            <text x="435" y="64" text-anchor="middle" font-size="13" font-weight="700" fill="#b91c1c">M : N 直连（关系表无法直接存多组商品与数量！）</text>
          `}

          <rect x="570" y="50" width="110" height="52" rx="8" fill="#dbeafe" stroke="#2563eb" stroke-width="2"></rect>
          <text x="625" y="81" text-anchor="middle" font-size="14" font-weight="700" fill="#1e3a8a">商品 Product</text>

          <line x1="680" y1="76" x2="720" y2="76" stroke="#334155" stroke-width="2"></line>
          <text x="700" y="68" text-anchor="middle" font-size="11" fill="#0f172a">N:1</text>
          <rect x="720" y="50" width="92" height="52" rx="8" fill="#f0fdfa" stroke="#0f766e" stroke-width="2"></rect>
          <text x="766" y="81" text-anchor="middle" font-size="13" font-weight="700" fill="#115e59">合作社</text>
        </svg>
      </div>

      <div class="grid-2">
        <div class="card">
          <h4 class="card-title" style="margin-bottom:8px;">交互标定 PK / FK（点击字段按钮循环切换 NONE → PK → FK → PK+FK）</h4>
          ${schemaDef.map((t) => `
            <div style="margin-bottom:10px;padding:8px 10px;border:1px solid var(--border);border-radius:8px;">
              <div style="font-weight:700;margin-bottom:6px;">${esc(t.table)}</div>
              <div class="tag-row">
                ${t.cols.map((c) => {
                  const key = `${t.table}.${c.name}`;
                  const tag = userTags[key];
                  const ok = tag === c.expected;
                  const badgeCls = tag === 'PK' ? 'badge-amber' : tag === 'FK' ? 'badge-purple' : tag === 'PK+FK' ? 'badge-blue' : 'badge-gray';
                  return `
                    <button class="btn btn-sm" data-col="${esc(key)}" style="${checkedKeys ? (ok ? 'border-color:var(--success);background:var(--success-soft);' : 'border-color:var(--danger);background:var(--danger-soft);') : ''}">
                      ${esc(c.name)} <span class="badge ${badgeCls}">${esc(tag)}</span>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>
          `).join('')}
        </div>

        <div class="card">
          <h4 class="card-title" style="margin-bottom:8px;">“一单多品 & 一品多单” 实测验证器</h4>
          <div class="tag-row" style="margin-bottom:10px;">
            <button class="btn btn-sm btn-primary" data-add="O101|P4|山南生态蜜柚|2|42">+ 给 O101 追加第 3 种水果（P4 蜜柚）</button>
            <button class="btn btn-sm btn-warn" data-add="O101|P1|黔阳冰糖橙|1|38">测试重复复合主码 (O101, P1)</button>
            <button class="btn btn-sm btn-danger" data-add="O101|P999|不存在商品|1|10">测试非法外键 (P999)</button>
          </div>
          ${lastTestMsg ? `<div style="padding:8px 10px;border-radius:7px;background:var(--surface-alt);border:1px solid var(--border);margin-bottom:8px;font-weight:600;">${esc(lastTestMsg)}</div>` : ''}
          <table class="data-table">
            <thead><tr><th>OrderID (PK+FK)</th><th>ProductID (PK+FK)</th><th>商品</th><th>数量</th><th>成交价</th></tr></thead>
            <tbody>
              ${orderItems.map((r) => `
                <tr><td>${esc(r.orderId)}</td><td>${esc(r.productId)}</td><td>${esc(r.productName)}</td><td>${r.qty}</td><td>${r.price} 元</td></tr>
              `).join('')}
            </tbody>
          </table>
          <div style="font-size:12.5px;color:var(--text-muted);margin-top:6px;">
            验证观察：O101 同时买了多种水果（一单多品），P1 同时出现在 O101 和 O102（一品多单）；单靠 OrderID 或 ProductID 均不唯一，必须以 <code>(OrderID, ProductID)</code> 作复合主码！
          </div>
        </div>
      </div>
    `;

    container.querySelectorAll('[data-mode]').forEach((b) => {
      b.addEventListener('click', () => { mode = b.dataset.mode; render(); emitEvidence(); });
    });
    container.querySelectorAll('[data-col]').forEach((b) => {
      b.addEventListener('click', () => {
        const key = b.dataset.col;
        const idx = TAG_CYCLE.indexOf(userTags[key]);
        userTags[key] = TAG_CYCLE[(idx + 1) % TAG_CYCLE.length];
        checkedKeys = false;
        render();
        emitEvidence();
      });
    });
    container.querySelector('[data-act="check-keys"]')?.addEventListener('click', () => { checkedKeys = true; render(); emitEvidence(); });
    container.querySelector('[data-act="fill-keys"]')?.addEventListener('click', () => {
      schemaDef.forEach((t) => t.cols.forEach((c) => { userTags[`${t.table}.${c.name}`] = c.expected; }));
      checkedKeys = true;
      render();
      emitEvidence();
    });
    container.querySelector('[data-act="reset"]')?.addEventListener('click', () => {
      mode = 'bridge';
      checkedKeys = false;
      lastTestMsg = '';
      schemaDef.forEach((t) => t.cols.forEach((c) => { userTags[`${t.table}.${c.name}`] = 'NONE'; }));
      orderItems.splice(3);
      render();
      emitEvidence();
    });
    container.querySelectorAll('[data-add]').forEach((b) => {
      b.addEventListener('click', () => {
        const [orderId, productId, productName, qty, price] = b.dataset.add.split('|');
        if (mode === 'direct') {
          lastTestMsg = '❌ 当前处于“错误直连”模式：Orders 表每行只能放一个 ProductID，无法记录一单多品！请先切换为 OrderItem 中间表。';
          render();
          return;
        }
        if (productId === 'P999') {
          lastTestMsg = '❌ 外键拦截：Product 表中不存在 ProductID = P999，参照完整性拒绝写入！';
          render();
          return;
        }
        if (orderItems.some((x) => x.orderId === orderId && x.productId === productId)) {
          lastTestMsg = `❌ 实体完整性拦截：复合主码 (${orderId}, ${productId}) 已存在，同一订单相同商品应合并数量而非重复插行！`;
          render();
          return;
        }
        orderItems.push({ orderId, productId, productName, qty: Number(qty), price: Number(price) });
        lastTestMsg = `✅ 写入成功：订单 ${orderId} 成功新增明细 (${productId} ${productName})，支持一单多品！`;
        render();
        emitEvidence();
      });
    });
  }

  render();
  emitEvidence();
  return {
    reset() {
      mode = 'bridge';
      checkedKeys = false;
      lastTestMsg = '';
      schemaDef.forEach((t) => t.cols.forEach((c) => { userTags[`${t.table}.${c.name}`] = 'NONE'; }));
      orderItems.splice(3);
      render();
      emitEvidence();
    },
  };
}

/* ============================================================================
 * 4. E06: 关系代数分步可视化推演器（σ / π / ⋈ / − 找回 COOP_C）
 * ============================================================================ */
function mountRelationalAlgebraStepper(container, ctx) {
  const cfg = ctx.interactions?.primaryWidget?.config || {};
  const baseCoop = cfg.baseRelations?.Cooperative || [
    { CoopID: 'COOP_A', CoopName: '桥头合作社', County: '黔阳县' },
    { CoopID: 'COOP_B', CoopName: '青溪合作社', County: '麻阳县' },
    { CoopID: 'COOP_C', CoopName: '山南合作社', County: '通道县' },
  ];
  const baseProd = cfg.baseRelations?.Product || [
    { ProductID: 'P1', ProductName: '黔阳冰糖橙', CoopID: 'COOP_A', OnSale: '在售' },
    { ProductID: 'P2', ProductName: '麻阳冰糖橙礼盒', CoopID: 'COOP_B', OnSale: '在售' },
    { ProductID: 'P4', ProductName: '山南生态蜜柚', CoopID: 'COOP_C', OnSale: '在售' },
  ];
  const baseOrder = cfg.baseRelations?.OrderPaid || [
    { OrderID: 'O1', ProductID: 'P1', Status: 'Paid', Amount: 100 },
    { OrderID: 'O2', ProductID: 'P2', Status: 'Paid', Amount: 200 },
    { OrderID: 'O3', ProductID: 'P4', Status: 'Cancelled', Amount: 80 },
  ];

  const pipelines = {
    wrong_order_first: {
      name: '反例路径：从已支付订单出发内连接（COOP_C 消失！）',
      steps: [
        {
          op: 'σ 选择',
          formula: "σ_{Status='Paid'}(Orders)",
          rows: baseOrder.filter((o) => o.Status === 'Paid'),
          note: '筛选已支付订单后，O3（Cancelled）被排除，仅剩 O1(P1) 和 O2(P2)。',
          hasCoopC: false,
        },
        {
          op: '⋈ 连接',
          formula: "σ_{Status='Paid'}(Orders) ⋈ Product",
          rows: [
            { OrderID: 'O1', ProductID: 'P1', ProductName: '黔阳冰糖橙', CoopID: 'COOP_A' },
            { OrderID: 'O2', ProductID: 'P2', ProductName: '麻阳冰糖橙礼盒', CoopID: 'COOP_B' },
          ],
          note: '与商品表做自然连接，P4（属于 COOP_C）无匹配行，COOP_C 彻底消失！',
          hasCoopC: false,
        },
        {
          op: 'π 投影',
          formula: "π_{CoopID}(σ_{Status='Paid'}(Orders) ⋈ Product)",
          rows: [{ CoopID: 'COOP_A' }, { CoopID: 'COOP_B' }],
          note: '只得到有成交的合作社集合 {COOP_A, COOP_B}，漏掉了未成交的 COOP_C！',
          hasCoopC: false,
        },
      ],
    },
    right_difference: {
      name: '正确路径：用差运算（−）从签约社全集找回零成交 COOP_C',
      steps: [
        {
          op: 'π 投影（全集 R）',
          formula: 'R = π_{CoopID}(Cooperative)',
          rows: baseCoop.map((c) => ({ CoopID: c.CoopID, CoopName: c.CoopName })),
          note: '先从签约合作社主表提取全集：{COOP_A, COOP_B, COOP_C}（3 行）。',
          hasCoopC: true,
        },
        {
          op: 'σ 选择',
          formula: "S1 = σ_{Status='Paid'}(Orders)",
          rows: baseOrder.filter((o) => o.Status === 'Paid'),
          note: '筛出有效已支付订单：O1(P1)、O2(P2)；O3 为取消单不计入成交。',
          hasCoopC: false,
        },
        {
          op: '⋈ 连接 + π 投影（已成交集合 S）',
          formula: "S = π_{CoopID}(σ_{Status='Paid'}(Orders) ⋈ Product)",
          rows: [{ CoopID: 'COOP_A' }, { CoopID: 'COOP_B' }],
          note: '求出本月有有效成交的合作社集合：{COOP_A, COOP_B}（2 行）。',
          hasCoopC: false,
        },
        {
          op: '− 差运算（找回零成交社）',
          formula: 'Result = π_{CoopID}(Cooperative) − π_{CoopID}(σ_{Status="Paid"}(Orders) ⋈ Product)',
          rows: [{ CoopID: 'COOP_C', CoopName: '山南合作社', Verdict: '零成交待回访！' }],
          note: '全集 {COOP_A, COOP_B, COOP_C} − 已成交 {COOP_A, COOP_B} = {COOP_C}，精准找回山南合作社！',
          hasCoopC: true,
        },
      ],
    },
  };

  const hasDiskSteps = Array.isArray(cfg.steps) && cfg.steps.length > 0;
  if (hasDiskSteps) {
    pipelines.course_package = {
      name: `本课实盘推演序列（来自 interactions.json，共 ${cfg.steps.length} 步）`,
      steps: cfg.steps.map((s) => {
        const rows = Array.isArray(s.outputRows) ? s.outputRows : [];
        const hasCoopC = rows.some((r) => Object.values(r).some((v) => String(v).includes('COOP_C')));
        const removed = Array.isArray(s.removedIds) && s.removedIds.length ? ` ｜ 本步剔除：${s.removedIds.join('、')}` : '';
        return {
          op: s.op || s.id,
          formula: s.formula || '',
          rows,
          note: `${s.explanation || ''}${removed}`,
          hasCoopC,
        };
      }),
    };
  }

  let mode = hasDiskSteps ? 'course_package' : 'right_difference';
  let stepIdx = 0;

  function emitEvidence() {
    const p = pipelines[mode];
    const st = p.steps[stepIdx];
    ctx.onEvidence?.({ widgetType: 'relational_algebra_stepper', mode, step: stepIdx + 1, op: st.op, hasCoopC: st.hasCoopC });
  }

  function renderTable(rows) {
    if (!rows || !rows.length) return '<div style="color:var(--text-muted);">（空关系 ∅）</div>';
    const cols = Object.keys(rows[0]);
    return `<table class="data-table">
      <thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map((r) => `<tr class="${Object.values(r).includes('COOP_C') ? 'row-highlight' : ''}">
        ${cols.map((c) => `<td>${esc(r[c])}</td>`).join('')}
      </tr>`).join('')}</tbody>
    </table>`;
  }

  function render() {
    const p = pipelines[mode];
    const st = p.steps[stepIdx];

    container.innerHTML = `
      <div class="widget-toolbar">
        <div>
          <strong>关系代数分步推演器</strong>
          <span class="badge badge-teal">教学模拟</span>
          <span class="badge ${st.hasCoopC ? 'badge-green' : 'badge-red'}">
            COOP_C（山南合作社）：${st.hasCoopC ? '在当前结果集中 ✓' : '未出现在当前集合 ✗'}
          </span>
        </div>
        <div class="control-group">
          ${hasDiskSteps ? `<button class="btn btn-sm ${mode === 'course_package' ? 'btn-primary' : ''}" data-mode="course_package">实盘完整推演 (${cfg.steps.length}步)</button>` : ''}
          <button class="btn btn-sm ${mode === 'wrong_order_first' ? 'btn-danger' : ''}" data-mode="wrong_order_first">反例：从订单内连接出发</button>
          <button class="btn btn-sm ${mode === 'right_difference' ? 'btn-primary' : ''}" data-mode="right_difference">正解：差运算（−）找回 COOP_C</button>
          <button class="btn btn-sm" data-act="prev" ${stepIdx === 0 ? 'disabled' : ''}>← 上一步</button>
          <button class="btn btn-sm btn-accent" data-act="next" ${stepIdx === p.steps.length - 1 ? 'disabled' : ''}>下一步 →</button>
        </div>
      </div>

      <div class="grid-3" style="margin-bottom:12px;">
        <div class="card" style="margin-bottom:0;">
          <div style="font-weight:700;margin-bottom:4px;">基表 1：Cooperative（签约全集）</div>
          ${renderTable(baseCoop)}
        </div>
        <div class="card" style="margin-bottom:0;">
          <div style="font-weight:700;margin-bottom:4px;">基表 2：Product（商品）</div>
          ${renderTable(baseProd)}
        </div>
        <div class="card" style="margin-bottom:0;">
          <div style="font-weight:700;margin-bottom:4px;">基表 3：Orders（订单含取消单）</div>
          ${renderTable(baseOrder)}
        </div>
      </div>

      <div class="card" style="border-left:4px solid var(--primary);">
        <div class="tag-row" style="margin-bottom:10px;">
          ${p.steps.map((s, idx) => `
            <button class="btn btn-sm ${idx === stepIdx ? 'btn-primary' : ''}" data-step="${idx}">
              Step ${idx + 1} · ${esc(s.op)} (${s.rows.length}行)
            </button>
          `).join('')}
        </div>
        <div class="code-block">${esc(st.formula)}</div>
        <div style="margin:8px 0;font-weight:600;">当前步输出关系（共 ${st.rows.length} 行）：</div>
        ${renderTable(st.rows)}
        <div style="margin-top:8px;color:var(--text-muted);"><strong>推演解释：</strong>${esc(st.note)}</div>
      </div>
    `;

    container.querySelectorAll('[data-mode]').forEach((b) => {
      b.addEventListener('click', () => { mode = b.dataset.mode; stepIdx = 0; render(); emitEvidence(); });
    });
    container.querySelectorAll('[data-step]').forEach((b) => {
      b.addEventListener('click', () => { stepIdx = Number(b.dataset.step); render(); emitEvidence(); });
    });
    container.querySelector('[data-act="prev"]')?.addEventListener('click', () => {
      if (stepIdx > 0) { stepIdx -= 1; render(); emitEvidence(); }
    });
    container.querySelector('[data-act="next"]')?.addEventListener('click', () => {
      if (stepIdx < p.steps.length - 1) { stepIdx += 1; render(); emitEvidence(); }
    });
  }

  render();
  emitEvidence();
  return {
    reset() { mode = 'right_difference'; stepIdx = 0; render(); emitEvidence(); },
  };
}

/* ============================================================================
 * 5. E09: CHECK 约束 & 外键五组写入对照实验台 (-5 / 0 / 8 / C999 / C1)
 * ============================================================================ */
function mountConstraintContrastLab(container, ctx) {
  const initialStock = ctx.interactions?.primaryWidget?.config?.initialState?.product?.stock ?? 5;
  const customers = ctx.interactions?.primaryWidget?.config?.initialState?.customers || ['C1', 'C2'];

  function freshDb() {
    return {
      stock: initialStock,
      orders: [
        { OrderID: 1, CustomerID: 'C1' },
        { OrderID: 2, CustomerID: 'C2' },
        { OrderID: 3, CustomerID: 'C1' },
        { OrderID: 4, CustomerID: 'C2' },
      ],
      lastMsg: '等待执行写入测试……',
      lastAccepted: null,
    };
  }

  let plain = freshDb();
  let guarded = freshDb();
  let checkStrictGtZero = false; // false: Stock >= 0 (正确), true: Stock > 0 (边界反例)
  let activeCase = null;
  const history = [];

  const CASES = [
    {
      id: 'negative', kind: 'stock', label: '① 负库存 (-5)', value: -5,
      sql: "UPDATE Product SET Stock = -5 WHERE ProductID = 'P1';",
      explain: '绕过网页从仓库批量导单写入 -5：无约束库直接接受变成 -5 箱，有 CHECK (Stock >= 0) 的库立即拒绝并保持原库存不变！',
    },
    {
      id: 'zero', kind: 'stock', label: '② 售罄 (0)', value: 0,
      sql: "UPDATE Product SET Stock = 0 WHERE ProductID = 'P1';",
      explain: '卖完最后一箱库存应为 0：CHECK (Stock >= 0) 允许售罄；若误写成 Stock > 0 则会误拦合法售罄！',
    },
    {
      id: 'restock', kind: 'stock', label: '③ 补货 (8)', value: 8,
      sql: "UPDATE Product SET Stock = 8 WHERE ProductID = 'P1';",
      explain: '合法正库存 8 箱：有无约束两库均成功更新为 8（注意 SET Stock = 8 是设为最终箱数，而非新增 8 箱）。',
    },
    {
      id: 'unknown', kind: 'order', label: '④ 陌生客户 (C999)', value: 'C999',
      sql: "INSERT INTO Orders (OrderID, CustomerID) VALUES (5, 'C999');",
      explain: 'C999 不在 Customer(C1, C2) 表中：无外键库写进孤儿订单（无收货人），有 FOREIGN KEY 约束的库直接拦截！',
    },
    {
      id: 'known', kind: 'order', label: '⑤ 已知客户 (C1)', value: 'C1',
      sql: "INSERT INTO Orders (OrderID, CustomerID) VALUES (5, 'C1');",
      explain: 'C1 在 Customer 表中存在：两库均合法写入第 5 单，且孤儿订单计数保持为 0。',
    },
  ];

  function runCase(c) {
    activeCase = c;
    if (c.kind === 'stock') {
      const val = Number(c.value);
      plain.stock = val;
      plain.lastAccepted = true;
      plain.lastMsg = `✅ (1 row affected) P1 库存被直接改写为 ${val} 箱！`;

      const ok = checkStrictGtZero ? val > 0 : val >= 0;
      if (ok) {
        guarded.stock = val;
        guarded.lastAccepted = true;
        guarded.lastMsg = `✅ (1 row affected) 满足 ${checkStrictGtZero ? 'CHECK (Stock > 0)' : 'CHECK (Stock >= 0)'}，P1 库存更新为 ${val} 箱。`;
      } else {
        guarded.lastAccepted = false;
        guarded.lastMsg = `❌ Msg 547 拦截：与 CHECK 约束 "${checkStrictGtZero ? 'CK_Product_Stock_GT0 (Stock > 0)' : 'CK_Product_Stock (Stock >= 0)'}" 冲突，P1 保持 ${guarded.stock} 箱！`;
      }
    } else {
      const cid = String(c.value);
      const nextId = Math.max(...plain.orders.map((o) => o.OrderID)) + 1;
      plain.orders.push({ OrderID: nextId, CustomerID: cid });
      plain.lastAccepted = true;
      plain.lastMsg = `✅ (1 row affected) 已写入订单 #${nextId}（客户 ${cid}${customers.includes(cid) ? '' : ' · 孤儿订单！'}）。`;

      if (customers.includes(cid)) {
        const gNextId = Math.max(...guarded.orders.map((o) => o.OrderID)) + 1;
        guarded.orders.push({ OrderID: gNextId, CustomerID: cid });
        guarded.lastAccepted = true;
        guarded.lastMsg = `✅ (1 row affected) 客户 ${cid} 存在于 Customer 表，外键放行并写入订单 #${gNextId}。`;
      } else {
        guarded.lastAccepted = false;
        guarded.lastMsg = `❌ Msg 547 拦截：INSERT 与 FOREIGN KEY 约束 "FK_Orders_Customer" 冲突，客户 ${cid} 不存在！`;
      }
    }
    history.unshift({ label: c.label, plainStock: plain.stock, guardedStock: guarded.stock, guardedOk: guarded.lastAccepted });
    if (history.length > 6) history.pop();
    render();
    ctx.onEvidence?.({
      widgetType: 'constraint_contrast_lab',
      caseId: c.id,
      plainStock: plain.stock,
      guardedStock: guarded.stock,
      plainOrphans: plain.orders.filter((o) => !customers.includes(o.CustomerID)).length,
      guardedOrphans: guarded.orders.filter((o) => !customers.includes(o.CustomerID)).length,
    });
  }

  function render() {
    const plainOrphans = plain.orders.filter((o) => !customers.includes(o.CustomerID)).length;
    const guardedOrphans = guarded.orders.filter((o) => !customers.includes(o.CustomerID)).length;

    container.innerHTML = `
      <div class="widget-toolbar">
        <div>
          <strong>五组边界写入对照实验台</strong>
          <span class="badge badge-green">沙盒实算（逻辑等价引擎）</span>
          <span class="badge badge-amber">尚待机房验证（SQL Server Msg 547 原生错误码）</span>
        </div>
        <div class="control-group">
          <button class="btn btn-sm ${checkStrictGtZero ? 'btn-warn' : ''}" data-act="toggle-bound">
            CHECK 边界：${checkStrictGtZero ? 'Stock > 0（错误边界：会误拦0售罄）' : 'Stock >= 0（推荐：允许0售罄）'}
          </button>
          <button class="btn btn-sm" data-act="reset">↺ 重置两库到起点（P1=5箱, 4单）</button>
        </div>
      </div>

      <div class="tag-row" style="margin-bottom:12px;">
        ${CASES.map((c) => `
          <button class="btn ${activeCase?.id === c.id ? 'btn-primary' : ''}" data-case="${c.id}">${esc(c.label)}</button>
        `).join('')}
      </div>

      ${activeCase ? `
        <div class="code-block">${esc(activeCase.sql)}</div>
        <div style="margin-bottom:12px;padding:8px 12px;border-radius:7px;background:var(--primary-soft);border:1px solid #bfdbfe;">
          <strong>本轮观察要点：</strong>${esc(activeCase.explain)}
        </div>
      ` : ''}

      <div class="grid-2">
        <div class="card" style="border-top:4px solid #dc2626;margin-bottom:0;">
          <div class="card-header">
            <h4 class="card-title">🅰 无约束试运行库（Plain）</h4>
            <span class="badge ${plain.stock < 0 || plainOrphans > 0 ? 'badge-red' : 'badge-gray'}">
              ${plain.stock < 0 || plainOrphans > 0 ? '⚠ 脏数据已入库' : '无 CHECK / 无 FK'}
            </span>
          </div>
          <div style="font-size:13px;padding:8px;border-radius:6px;background:var(--surface-alt);margin-bottom:8px;">
            ${esc(plain.lastMsg)}
          </div>
          <div class="tag-row" style="margin-bottom:8px;">
            <span class="badge ${plain.stock < 0 ? 'badge-red' : 'badge-blue'}">P1 黔阳冰糖橙库存：${plain.stock} 箱</span>
            <span class="badge badge-gray">订单总数：${plain.orders.length}</span>
            <span class="badge ${plainOrphans > 0 ? 'badge-red' : 'badge-green'}">找不到客户的孤儿单：${plainOrphans}</span>
          </div>
          <table class="data-table">
            <thead><tr><th>OrderID</th><th>CustomerID</th><th>归属核查</th></tr></thead>
            <tbody>
              ${plain.orders.map((o) => {
                const ok = customers.includes(o.CustomerID);
                return `<tr class="${ok ? '' : 'row-missing'}"><td>${o.OrderID}</td><td>${esc(o.CustomerID)}</td><td>${ok ? '✅ 合法客户' : '❌ 查无此人（孤儿单）'}</td></tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>

        <div class="card" style="border-top:4px solid #15803d;margin-bottom:0;">
          <div class="card-header">
            <h4 class="card-title">🅱 有约束规范库（Guarded）</h4>
            <span class="badge badge-green">CHECK (${checkStrictGtZero ? 'Stock > 0' : 'Stock >= 0'}) + FK</span>
          </div>
          <div style="font-size:13px;padding:8px;border-radius:6px;background:${guarded.lastAccepted === false ? 'var(--danger-soft)' : 'var(--success-soft)'};margin-bottom:8px;">
            ${esc(guarded.lastMsg)}
          </div>
          <div class="tag-row" style="margin-bottom:8px;">
            <span class="badge badge-green">P1 黔阳冰糖橙库存：${guarded.stock} 箱</span>
            <span class="badge badge-gray">订单总数：${guarded.orders.length}</span>
            <span class="badge badge-green">孤儿单：${guardedOrphans}</span>
          </div>
          <table class="data-table">
            <thead><tr><th>OrderID</th><th>CustomerID</th><th>归属核查</th></tr></thead>
            <tbody>
              ${guarded.orders.map((o) => `<tr><td>${o.OrderID}</td><td>${esc(o.CustomerID)}</td><td>✅ 合法客户</td></tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>

      ${history.length ? `
        <div style="margin-top:10px;font-size:12.5px;color:var(--text-muted);">
          <strong>最近测试轨迹：</strong>
          ${history.map((h) => `[${h.label} → 无约束P1=${h.plainStock} / 有约束P1=${h.guardedStock}(${h.guardedOk ? '通过' : '拦截'})]`).join(' · ')}
        </div>
      ` : ''}
    `;

    container.querySelectorAll('[data-case]').forEach((b) => {
      b.addEventListener('click', () => {
        const c = CASES.find((x) => x.id === b.dataset.case);
        if (c) runCase(c);
      });
    });
    container.querySelector('[data-act="toggle-bound"]')?.addEventListener('click', () => {
      checkStrictGtZero = !checkStrictGtZero;
      render();
    });
    container.querySelector('[data-act="reset"]')?.addEventListener('click', () => {
      plain = freshDb();
      guarded = freshDb();
      activeCase = null;
      history.length = 0;
      render();
    });
  }

  render();
  return {
    reset() {
      plain = freshDb();
      guarded = freshDb();
      activeCase = null;
      history.length = 0;
      checkStrictGtZero = false;
      render();
    },
  };
}

/* ============================================================================
 * 6. E13: 宽表异常诊断 + 函数依赖与 1NF→2NF→3NF 范式分解交互
 * ============================================================================ */
function mountNormalizationWorkbench(container, ctx) {
  const cfg = ctx.interactions?.primaryWidget?.config || {};
  const hasDiskRows = Array.isArray(cfg.wideTableRows) && cfg.wideTableRows.length > 0;

  function normalizeRow(r) {
    return {
      OrderID: r.OrderID,
      ProductID: r.ProductID,
      Qty: r.Quantity ?? r.Qty ?? 1,
      DealPrice: r.UnitPrice ?? r.DealPrice ?? 0,
      ProductName: r.ProductName || '',
      CoopID: r.CoopID || '',
      CoopName: r.CoopName || '',
      CoopTel: r.CoopPhone || r.CoopTel || '',
    };
  }

  function initRows() {
    if (hasDiskRows) {
      return cfg.wideTableRows.map(normalizeRow);
    }
    return [
      { OrderID: 'O101', ProductID: 'P1', Qty: 2, DealPrice: 38, ProductName: '黔阳冰糖橙', CoopID: 'COOP_A', CoopName: '桥头合作社', CoopTel: '分机 801' },
      { OrderID: 'O102', ProductID: 'P1', Qty: 5, DealPrice: 38, ProductName: '黔阳冰糖橙', CoopID: 'COOP_A', CoopName: '桥头合作社', CoopTel: '分机 801' },
      { OrderID: 'O103', ProductID: 'P1', Qty: 3, DealPrice: 38, ProductName: '黔阳冰糖橙', CoopID: 'COOP_A', CoopName: '桥头合作社', CoopTel: '分机 801' },
      { OrderID: 'O104', ProductID: 'P2', Qty: 1, DealPrice: 58, ProductName: '麻阳冰糖橙礼盒', CoopID: 'COOP_B', CoopName: '青溪合作社', CoopTel: '分机 802' },
    ];
  }

  let wideRows = initRows();
  let stage = '1NF'; // '1NF' | '2NF' | '3NF'
  const firstCoopARow = wideRows.find((r) => r.CoopID === 'COOP_A');
  const firstDeleteTarget = wideRows.find((r) => r.CoopID === 'COOP_C') || wideRows.find((r) => r.CoopID === 'COOP_B') || wideRows[wideRows.length - 1];
  let anomalyLog = hasDiskRows
    ? `已自动加载 E13 实盘 ${wideRows.length} 行 RawOrderSheet 宽表（COOP_A 重复 ${wideRows.filter((r) => r.CoopID === 'COOP_A').length} 行且已含 ${new Set(wideRows.filter((r) => r.CoopID === 'COOP_A').map((r) => r.CoopTel)).size} 个冲突号码）。点击上方三大异常按钮实测诊断，再逐步分解至 2NF/3NF。`
    : '点击上方三大异常演示按钮，观察宽表冗余引发的问题，再逐步分解至 2NF 与 3NF。';
  let coopATel3NF = firstCoopARow?.CoopTel || '分机 801';

  function emitEvidence() {
    ctx.onEvidence?.({
      widgetType: 'normalization_workbench',
      stage,
      wideRowCount: wideRows.length,
      dataSource: hasDiskRows ? 'E13/interactions.json (10行实盘)' : '内置基线样本',
    });
  }

  function render() {
    const coopARows = wideRows.filter((r) => r.CoopID === 'COOP_A');
    const coopATels = new Set(coopARows.map((r) => r.CoopTel));
    const hasInconsistentTel = coopATels.size > 1;
    const baseSnapshot = initRows();
    const uniqueProducts = [...new Map(baseSnapshot.map((r) => [r.ProductID, r])).values()];
    const uniqueCoops = [...new Map(baseSnapshot.map((r) => [r.CoopID, r])).values()];

    container.innerHTML = `
      <div class="widget-toolbar">
        <div>
          <strong>宽表异常诊断 & 范式分解工作台</strong>
          <span class="badge badge-teal">教学模拟</span>
          <span class="badge ${hasDiskRows ? 'badge-green' : 'badge-gray'}">${hasDiskRows ? `实盘 ${wideRows.length} 行载荷` : `${wideRows.length} 行样本`}</span>
          <span class="badge badge-blue">当前范式：${stage}</span>
        </div>
        <div class="control-group">
          <button class="btn btn-sm ${stage === '1NF' ? 'btn-primary' : ''}" data-stage="1NF">1NF 原始宽表 (${wideRows.length}行)</button>
          <button class="btn btn-sm ${stage === '2NF' ? 'btn-primary' : ''}" data-stage="2NF">2NF 消除部分依赖</button>
          <button class="btn btn-sm ${stage === '3NF' ? 'btn-primary' : ''}" data-stage="3NF">3NF 消除传递依赖</button>
          <button class="btn btn-sm" data-act="reset">↺ 重置</button>
        </div>
      </div>

      <div class="card" style="background:var(--surface-alt);margin-bottom:12px;">
        <strong>候选码与函数依赖分析：</strong>
        <div class="tag-row" style="margin-top:6px;">
          <span class="badge badge-blue">唯一候选码：(OrderID, ProductID)</span>
          <span class="badge badge-green">完全依赖：(OrderID, ProductID) → Qty, UnitPrice</span>
          <span class="badge badge-amber">部分依赖：ProductID → ProductName, CoopID（破坏 2NF！）</span>
          <span class="badge badge-red">传递依赖：ProductID → CoopID → CoopName, CoopPhone（破坏 3NF！）</span>
          <span class="badge badge-purple">COOP_A 当前出现 ${coopARows.length} 行 / ${coopATels.size} 个不同号码</span>
        </div>
        ${cfg.non1nfCounterexample ? `
          <div style="margin-top:8px;padding:7px 10px;border-radius:6px;background:#fff;border:1px dashed var(--border-strong);font-size:12.5px;">
            <strong>非 1NF 反例对照（${esc(cfg.non1nfCounterexample.tableName)}）：</strong>${esc(cfg.non1nfCounterexample.issue)}
          </div>
        ` : ''}
      </div>

      ${stage === '1NF' ? `
        <div class="tag-row" style="margin-bottom:10px;">
          <button class="btn btn-sm btn-warn" data-anom="update">⚡ 模拟更新异常：仅改第 1 行 COOP_A 号码→0745-0000888</button>
          <button class="btn btn-sm btn-danger" data-anom="insert">⚡ 模拟插入异常：录入新签约 COOP_D（暂无订单）</button>
          <button class="btn btn-sm btn-danger" data-anom="delete">⚡ 模拟删除异常：删除 ${esc(firstDeleteTarget?.CoopID || 'COOP_B')} 唯一订单 ${esc(firstDeleteTarget?.OrderID || 'O104')}</button>
        </div>
        <div style="padding:8px 12px;border-radius:7px;background:${hasInconsistentTel ? 'var(--danger-soft)' : 'var(--primary-soft)'};border:1px solid var(--border);margin-bottom:10px;">
          <strong>诊断反馈：</strong>${esc(anomalyLog)}
        </div>
        <table class="data-table">
          <thead><tr><th>OrderID</th><th>ProductID</th><th>Qty</th><th>UnitPrice</th><th>ProductName</th><th>CoopID</th><th>CoopName</th><th>CoopPhone</th></tr></thead>
          <tbody>
            ${wideRows.map((r) => `
              <tr>
                <td>${esc(r.OrderID)}</td><td>${esc(r.ProductID)}</td><td>${r.Qty}</td><td>${r.DealPrice}</td>
                <td>${esc(r.ProductName)}</td><td>${esc(r.CoopID)}</td><td>${esc(r.CoopName)}</td>
                <td class="${r.CoopID === 'COOP_A' && hasInconsistentTel ? 'cell-warn' : ''}">${esc(r.CoopTel)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      ` : stage === '2NF' ? `
        <div style="margin-bottom:10px;padding:8px 12px;border-radius:7px;background:var(--warn-soft);border:1px solid #fde68a;">
          <strong>2NF 阶段诊断：</strong>已消除 <code>ProductID → ProductName</code> 的部分依赖，但右侧商品表中仍存在传递依赖 <code>ProductID → CoopID → CoopName, CoopPhone</code>，同一合作社多款商品仍会导致号码冗余！
        </div>
        <div class="grid-2">
          <div class="card" style="margin-bottom:0;">
            <strong>表 1：OrderItem (<u>OrderID, ProductID</u>, Qty, UnitPrice)（共 ${baseSnapshot.length} 行）</strong>
            <table class="data-table">
              <thead><tr><th>OrderID</th><th>ProductID</th><th>Qty</th><th>UnitPrice</th></tr></thead>
              <tbody>${baseSnapshot.map((r) => `<tr><td>${esc(r.OrderID)}</td><td>${esc(r.ProductID)}</td><td>${r.Qty}</td><td>${r.DealPrice}</td></tr>`).join('')}</tbody>
            </table>
          </div>
          <div class="card" style="margin-bottom:0;">
            <strong>表 2：Product_WithCoop (<u>ProductID</u>, ProductName, CoopID, CoopName, CoopPhone)</strong>
            <table class="data-table">
              <thead><tr><th>ProductID</th><th>ProductName</th><th>CoopID</th><th>CoopName</th><th>CoopPhone</th></tr></thead>
              <tbody>
                ${uniqueProducts.map((p) => `
                  <tr><td>${esc(p.ProductID)}</td><td>${esc(p.ProductName)}</td><td>${esc(p.CoopID)}</td><td>${esc(p.CoopName)}</td><td class="${p.CoopID === 'COOP_A' ? 'cell-warn' : ''}">${esc(p.CoopTel)}</td></tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      ` : `
        <div class="tag-row" style="margin-bottom:10px;">
          <button class="btn btn-sm btn-accent" data-act="edit-3nf">✓ 验证 3NF 修改 COOP_A 号码（只需改 1 处，不再改 ${coopARows.length} 遍！）</button>
          <span class="badge badge-green">无损连接检验：OrderItem ⋈ Product ⋈ Cooperative 完整还原全部 ${baseSnapshot.length} 行明细！</span>
        </div>
        <div class="grid-3">
          <div class="card" style="margin-bottom:0;">
            <strong>① OrderItem (3NF · ${baseSnapshot.length} 行)</strong>
            <table class="data-table">
              <thead><tr><th>OrderID</th><th>ProductID</th><th>Qty</th><th>UnitPrice</th></tr></thead>
              <tbody>${baseSnapshot.map((r) => `<tr><td>${esc(r.OrderID)}</td><td>${esc(r.ProductID)}</td><td>${r.Qty}</td><td>${r.DealPrice}</td></tr>`).join('')}</tbody>
            </table>
          </div>
          <div class="card" style="margin-bottom:0;">
            <strong>② Product (3NF · ${uniqueProducts.length} 行)</strong>
            <table class="data-table">
              <thead><tr><th>ProductID</th><th>ProductName</th><th>CoopID (FK)</th></tr></thead>
              <tbody>
                ${uniqueProducts.map((p) => `<tr><td>${esc(p.ProductID)}</td><td>${esc(p.ProductName)}</td><td>${esc(p.CoopID)}</td></tr>`).join('')}
              </tbody>
            </table>
          </div>
          <div class="card" style="margin-bottom:0;">
            <strong>③ Cooperative (3NF · 单点维护)</strong>
            <table class="data-table">
              <thead><tr><th>CoopID (PK)</th><th>CoopName</th><th>CoopPhone</th></tr></thead>
              <tbody>
                ${uniqueCoops.map((c) => `
                  <tr class="${c.CoopID === 'COOP_A' ? 'row-highlight' : ''}">
                    <td>${esc(c.CoopID)}</td>
                    <td>${esc(c.CoopName)}</td>
                    <td class="${c.CoopID === 'COOP_A' && coopATel3NF.includes('单点更新') ? 'cell-changed' : ''}">${esc(c.CoopID === 'COOP_A' ? coopATel3NF : c.CoopTel)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `}
    `;

    container.querySelectorAll('[data-stage]').forEach((b) => {
      b.addEventListener('click', () => { stage = b.dataset.stage; render(); emitEvidence(); });
    });
    container.querySelectorAll('[data-anom]').forEach((b) => {
      b.addEventListener('click', () => {
        const t = b.dataset.anom;
        if (t === 'update') {
          const targetIdx = wideRows.findIndex((r) => r.CoopID === 'COOP_A');
          if (targetIdx >= 0) wideRows[targetIdx].CoopTel = '0745-0000888';
          const countA = wideRows.filter((r) => r.CoopID === 'COOP_A').length;
          anomalyLog = `⚠ 更新异常：只改了第 1 条 COOP_A 记录的号码，其余 ${countA - 1} 行仍保留旧号码，同一合作社出现多个冲突电话！`;
        } else if (t === 'insert') {
          anomalyLog = '❌ 插入异常：新签约 COOP_D 尚无订单与商品，主码 (OrderID, ProductID) 不能为空（违反实体完整性），档案根本录不进宽表！';
        } else if (t === 'delete') {
          const targetOid = firstDeleteTarget?.OrderID || 'O104';
          const targetCoop = firstDeleteTarget?.CoopID || 'COOP_B';
          wideRows = wideRows.filter((r) => r.OrderID !== targetOid);
          anomalyLog = `❌ 删除异常：删除唯一订单 ${targetOid} 后，合作社 ${targetCoop} 及其联系方式随订单一起彻底蒸发！`;
        }
        render();
        emitEvidence();
      });
    });
    container.querySelector('[data-act="edit-3nf"]')?.addEventListener('click', () => {
      const orig = firstCoopARow?.CoopTel || '分机 801';
      coopATel3NF = coopATel3NF === orig ? '0745-0000888（单点更新）' : orig;
      render();
      emitEvidence();
    });
    container.querySelector('[data-act="reset"]')?.addEventListener('click', () => {
      wideRows = initRows();
      stage = '1NF';
      coopATel3NF = firstCoopARow?.CoopTel || '分机 801';
      anomalyLog = '已复位原始宽表。';
      render();
      emitEvidence();
    });
  }

  render();
  emitEvidence();
  return {
    reset() {
      wideRows = initRows();
      stage = '1NF';
      coopATel3NF = firstCoopARow?.CoopTel || '分机 801';
      anomalyLog = '已复位原始宽表。';
      render();
      emitEvidence();
    },
  };
}

/* ============================================================================
 * 7. E17: 三家合作社月报统计口径实时对比器（150 元 vs 100 元）
 * ============================================================================ */
function mountReportMetricComparator(container, ctx) {
  let coops = [
    { id: 'COOP_A', name: '桥头合作社', paid: 100, cancelled: 0 },
    { id: 'COOP_B', name: '青溪合作社', paid: 200, cancelled: 0 },
    { id: 'COOP_C', name: '山南合作社', paid: 0, cancelled: 80 },
  ];
  let mode = 'left_join_where_trap'; // 'inner_join' | 'left_join_where_trap' | 'left_join_on_coalesce'

  const MODES = {
    inner_join: {
      label: '① INNER JOIN（仅统计有成交合作社）',
      sql: `SELECT c.CoopID, c.CoopName, SUM(o.Amount) AS PaidTotal
FROM Cooperative c
INNER JOIN Orders o ON o.CoopID = c.CoopID AND o.Status = 'Paid'
GROUP BY c.CoopID, c.CoopName;`,
      explain: 'INNER JOIN 只保留匹配到已支付订单的合作社，用于“已成交合作社平均销售额”口径，但会遗漏零成交社。',
    },
    left_join_where_trap: {
      label: '② LEFT JOIN + WHERE 陷阱（常见错写！）',
      sql: `SELECT c.CoopID, c.CoopName, SUM(o.Amount) AS PaidTotal
FROM Cooperative c
LEFT JOIN Orders o ON o.CoopID = c.CoopID
WHERE o.Status = 'Paid'   -- ⚠ 陷阱：把右表 NULL/Cancelled 过滤掉了！
GROUP BY c.CoopID, c.CoopName;`,
      explain: '虽然写了 LEFT JOIN，但 WHERE o.Status = \'Paid\' 在连接之后执行，把只有取消单或无订单的 COOP_C 再次滤除，退化成了 INNER JOIN！',
    },
    left_join_on_coalesce: {
      label: '③ LEFT JOIN + ON 条件 + COALESCE（全部签约社口径）',
      sql: `SELECT c.CoopID, c.CoopName, COALESCE(SUM(o.Amount), 0) AS PaidTotal
FROM Cooperative c
LEFT JOIN Orders o
  ON o.CoopID = c.CoopID AND o.Status = 'Paid'
GROUP BY c.CoopID, c.CoopName;`,
      explain: '把右表过滤条件放进 ON（或先聚合已支付订单再左连），并用 COALESCE/ISNULL 补 0：全部 3 家签约社完整保留，零成交社清晰可见！',
    },
  };

  function compute() {
    const keepAll = mode === 'left_join_on_coalesce';
    const rows = coops
      .filter((c) => keepAll || c.paid > 0)
      .map((c) => ({ ...c, shownAmount: c.paid }));
    const total = rows.reduce((s, r) => s + r.shownAmount, 0);
    const denom = rows.length || 1;
    const avg = (total / denom).toFixed(2);
    const missing = coops.filter((c) => !rows.some((r) => r.id === c.id)).map((c) => `${c.id}(${c.name})`);
    return { rows, total, denom, avg, missing };
  }

  function emitEvidence() {
    const res = compute();
    ctx.onEvidence?.({ widgetType: 'report_metric_comparator', mode, denominator: res.denom, average: Number(res.avg), missing: res.missing });
  }

  function render() {
    const res = compute();
    const cur = MODES[mode];

    container.innerHTML = `
      <div class="widget-toolbar">
        <div>
          <strong>三家合作社月报口径实时对比器</strong>
          <span class="badge badge-green">沙盒实算</span>
        </div>
        <div class="control-group">
          <button class="btn btn-sm" data-act="reset">↺ 恢复标准样例 (100 / 200 / 0)</button>
        </div>
      </div>

      <div class="tag-row" style="margin-bottom:12px;">
        ${Object.entries(MODES).map(([k, m]) => `
          <button class="btn ${mode === k ? (k === 'left_join_where_trap' ? 'btn-danger' : k === 'left_join_on_coalesce' ? 'btn-accent' : 'btn-primary') : ''}" data-mode="${k}">
            ${esc(m.label)}
          </button>
        `).join('')}
      </div>

      <div class="grid-2">
        <div>
          <div class="code-block">${esc(cur.sql)}</div>
          <div style="padding:10px 12px;border-radius:8px;background:${mode === 'left_join_where_trap' ? 'var(--danger-soft)' : mode === 'left_join_on_coalesce' ? 'var(--success-soft)' : 'var(--primary-soft)'};border:1px solid var(--border);">
            <strong>口径诊断：</strong>${esc(cur.explain)}
          </div>
          <div class="card" style="margin-top:10px;margin-bottom:0;">
            <strong style="display:block;margin-bottom:6px;">动态调整本月已支付成交额（元）实时复算：</strong>
            ${coops.map((c, idx) => `
              <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
                <span style="min-width:140px;">${esc(c.id)} ${esc(c.name)}</span>
                <input type="number" min="0" step="10" value="${c.paid}" data-paid="${idx}" style="width:90px;padding:3px 6px;border:1px solid var(--border-strong);border-radius:5px;" />
                <span style="font-size:12px;color:var(--text-muted);">元（取消单：${c.cancelled} 元，不计成交）</span>
              </div>
            `).join('')}
          </div>
        </div>

        <div>
          <div class="stats-strip" style="margin-bottom:10px;">
            <div class="stat-box">
              <div class="stat-val" style="color:${mode === 'left_join_on_coalesce' ? 'var(--success)' : 'var(--primary)'};">¥${res.avg}</div>
              <div class="stat-label">当前查询社均金额</div>
            </div>
            <div class="stat-box">
              <div class="stat-val">${res.denom} 家</div>
              <div class="stat-label">计算分母（返回行数）</div>
            </div>
            <div class="stat-box">
              <div class="stat-val" style="color:${res.missing.length ? 'var(--danger)' : 'var(--success)'};">${res.missing.length} 家</div>
              <div class="stat-label">漏报签约合作社</div>
            </div>
          </div>

          <table class="data-table">
            <thead><tr><th>合作社</th><th>本月有效成交额</th><th>状态说明</th></tr></thead>
            <tbody>
              ${res.rows.map((r) => `
                <tr class="${r.shownAmount === 0 ? 'row-highlight' : ''}">
                  <td>${esc(r.id)} · ${esc(r.name)}</td>
                  <td><strong>${r.shownAmount} 元</strong></td>
                  <td>${r.shownAmount === 0 ? '<span class="badge badge-amber">零成交 · 纳入县里回访名单</span>' : '<span class="badge badge-green">有效成交</span>'}</td>
                </tr>
              `).join('')}
              ${res.missing.length ? `
                <tr class="row-missing">
                  <td colspan="3">❌ 丢失行：${esc(res.missing.join('、'))} 未出现在当前结果集！</td>
                </tr>
              ` : ''}
            </tbody>
          </table>
          <div style="font-size:12.5px;color:var(--text-muted);margin-top:6px;">
            对照总结：运营看“已成交社均” = (100+200)/2 = <strong>150 元</strong>；县里看“全部签约社均” = (100+200+0)/3 = <strong>100 元</strong>，且必须附零成交社明细清单！
          </div>
        </div>
      </div>
    `;

    container.querySelectorAll('[data-mode]').forEach((b) => {
      b.addEventListener('click', () => { mode = b.dataset.mode; render(); emitEvidence(); });
    });
    container.querySelectorAll('[data-paid]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const idx = Number(inp.dataset.paid);
        coops[idx].paid = Math.max(0, Number(inp.value) || 0);
        render();
        emitEvidence();
      });
    });
    container.querySelector('[data-act="reset"]')?.addEventListener('click', () => {
      coops = [
        { id: 'COOP_A', name: '桥头合作社', paid: 100, cancelled: 0 },
        { id: 'COOP_B', name: '青溪合作社', paid: 200, cancelled: 0 },
        { id: 'COOP_C', name: '山南合作社', paid: 0, cancelled: 80 },
      ];
      mode = 'left_join_where_trap';
      render();
      emitEvidence();
    });
  }

  render();
  emitEvidence();
  return {
    reset() {
      coops = [
        { id: 'COOP_A', name: '桥头合作社', paid: 100, cancelled: 0 },
        { id: 'COOP_B', name: '青溪合作社', paid: 200, cancelled: 0 },
        { id: 'COOP_C', name: '山南合作社', paid: 0, cancelled: 80 },
      ];
      mode = 'left_join_where_trap';
      render();
      emitEvidence();
    },
  };
}

/* ============================================================================
 * 8. E21: T-SQL GO 批次切分与 @变量作用域模拟执行器 + CASE 退款边界试算
 * ============================================================================ */
function mountTsqlBatchScopeSim(container, ctx) {
  const PRESETS = {
    cross_go_error: `DECLARE @paidAmount DECIMAL(10,2) = 100.00;
DECLARE @refundAmount DECIMAL(10,2) = 100.00;
PRINT N'第 1 批次声明完成';
GO
-- 第 2 批次尝试引用上一批次的局部变量
SELECT @paidAmount AS Paid, @refundAmount AS Refund,
       CASE
         WHEN @refundAmount <= 0 THEN N'无效退款'
         WHEN @refundAmount < @paidAmount THEN N'部分退款'
         WHEN @refundAmount = @paidAmount THEN N'恰好退完（全额退）'
         ELSE N'超额退款拦截'
       END AS RefundBranch;`,
    single_batch_ok: `DECLARE @paidAmount DECIMAL(10,2) = 100.00;
DECLARE @refundAmount DECIMAL(10,2) = 100.00;
-- 同批次内声明并使用局部变量，去掉中间多余 GO
SELECT @paidAmount AS Paid, @refundAmount AS Refund,
       CASE
         WHEN @refundAmount <= 0 THEN N'无效退款'
         WHEN @refundAmount < @paidAmount THEN N'部分退款'
         WHEN @refundAmount = @paidAmount THEN N'恰好退完（全额退）'
         ELSE N'超额退款拦截'
       END AS RefundBranch;
GO`,
  };

  let code = PRESETS.cross_go_error;
  let paidVal = 100;
  let refundVal = 100;

  function analyzeBatches(sqlText) {
    const lines = sqlText.split(/\r?\n/);
    const batches = [];
    let currentLines = [];
    for (const line of lines) {
      if (/^\s*GO\s*(?:--.*)?$/i.test(line)) {
        if (currentLines.some((l) => l.trim() && !l.trim().startsWith('--'))) {
          batches.push(currentLines.join('\n'));
        }
        currentLines = [];
      } else {
        currentLines.push(line);
      }
    }
    if (currentLines.some((l) => l.trim() && !l.trim().startsWith('--'))) {
      batches.push(currentLines.join('\n'));
    }

    const seenInPrevBatches = new Set();
    return batches.map((bCode, idx) => {
      const stripped = bCode.replace(/--.*$/gm, '');
      const declared = new Set();
      const declRegex = /DECLARE\s+(@[A-Za-z_][A-Za-z0-9_]*)/gi;
      let m;
      while ((m = declRegex.exec(stripped)) !== null) {
        declared.add(m[1].toLowerCase());
      }
      const refRegex = /(@[A-Za-z_][A-Za-z0-9_]*)/g;
      const missing = [];
      const referenced = new Set();
      while ((m = refRegex.exec(stripped)) !== null) {
        const name = m[1];
        if (name.startsWith('@@')) continue;
        const lower = name.toLowerCase();
        referenced.add(name);
        if (!declared.has(lower) && !missing.includes(name)) {
          missing.push(name);
        }
      }
      const errors = missing.map((v) => ({
        varName: v,
        wasInPrevBatch: seenInPrevBatches.has(v.toLowerCase()),
        msg: `Msg 137, Level 15, State 2: 必须声明标量变量 "${v}"。`,
      }));
      declared.forEach((d) => seenInPrevBatches.add(d));
      return {
        batchNo: idx + 1,
        code: bCode,
        declared: [...declared],
        referenced: [...referenced],
        status: errors.length ? 'scope_error' : 'ok',
        errors,
      };
    });
  }

  function evalRefundBranch(paid, refund) {
    if (refund <= 0) return { branch: '无效退款（<= 0）', badge: 'badge-gray' };
    if (refund < paid) return { branch: '部分退款（0 < refund < paid）', badge: 'badge-blue' };
    if (refund === paid) return { branch: '恰好退完 · 全额退款（refund = paid）', badge: 'badge-green' };
    return { branch: '超额退款拦截（refund > paid）', badge: 'badge-red' };
  }

  function emitEvidence(results) {
    ctx.onEvidence?.({
      widgetType: 'tsql_batch_scope_sim',
      batchCount: results.length,
      scopeErrors: results.filter((b) => b.status === 'scope_error').length,
      paidVal,
      refundVal,
    });
  }

  function render() {
    const results = analyzeBatches(code);
    const branchRes = evalRefundBranch(paidVal, refundVal);

    container.innerHTML = `
      <div class="widget-toolbar">
        <div>
          <strong>T-SQL GO 批次切分 & @变量作用域模拟执行器</strong>
          <span class="badge badge-teal">教学模拟</span>
          <span class="badge badge-amber">尚待机房验证（SSMS 专有批处理分隔符）</span>
        </div>
        <div class="control-group">
          <button class="btn btn-sm btn-danger" data-preset="cross_go_error">加载反例：跨 GO 引用报错</button>
          <button class="btn btn-sm btn-accent" data-preset="single_batch_ok">加载正解：合并单批次</button>
          <button class="btn btn-sm btn-primary" data-act="run">▶ 重新切分并模拟执行</button>
        </div>
      </div>

      <div class="grid-2">
        <div>
          <label style="font-weight:700;display:block;margin-bottom:6px;">可编辑 T-SQL 脚本（插入或删除独立行 GO 实时观察作用域变化）：</label>
          <textarea id="e21-sql-editor" rows="12" style="width:100%;font-family:var(--font-mono);font-size:13px;padding:10px;border:1px solid var(--border-strong);border-radius:8px;background:#0f172a;color:#e2e8f0;">${esc(code)}</textarea>
          <div class="card" style="margin-top:10px;margin-bottom:0;">
            <strong style="display:block;margin-bottom:8px;">CASE 退款边界试算台（检验“恰好退完”）</strong>
            <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:8px;">
              <label>实付额 @paidAmount：<input type="number" id="e21-paid" value="${paidVal}" style="width:85px;padding:4px;border:1px solid var(--border-strong);border-radius:5px;"></label>
              <label>退款额 @refundAmount：<input type="number" id="e21-refund" value="${refundVal}" style="width:85px;padding:4px;border:1px solid var(--border-strong);border-radius:5px;"></label>
            </div>
            <div class="tag-row" style="margin-bottom:8px;">
              <button class="btn btn-sm" data-bc="100|0">0元边界</button>
              <button class="btn btn-sm" data-bc="100|30">部分退 (30/100)</button>
              <button class="btn btn-sm btn-accent" data-bc="100|100">恰好退完 (100/100)</button>
              <button class="btn btn-sm btn-danger" data-bc="100|120">超额退 (120/100)</button>
            </div>
            <div>命中分支：<span class="badge ${branchRes.badge}">${esc(branchRes.branch)}</span></div>
          </div>
        </div>

        <div>
          <strong style="display:block;margin-bottom:6px;">批处理切分结果（共切分为 ${results.length} 个 Batch）：</strong>
          ${results.map((b) => `
            <div class="card" style="border-left:4px solid ${b.status === 'ok' ? 'var(--success)' : 'var(--danger)'};margin-bottom:10px;">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                <strong>Batch #${b.batchNo}</strong>
                <span class="badge ${b.status === 'ok' ? 'badge-green' : 'badge-red'}">${b.status === 'ok' ? '✅ 作用域合法' : '❌ 作用域报错 (Msg 137)'}</span>
              </div>
              <div style="font-size:12px;color:var(--text-muted);margin-bottom:6px;">
                本批声明变量：<code>${b.declared.length ? esc(b.declared.join(', ')) : '（无）'}</code>
              </div>
              <pre class="code-block" style="margin:4px 0;padding:8px 10px;">${esc(b.code)}</pre>
              ${b.errors.length ? b.errors.map((e) => `
                <div style="margin-top:6px;padding:6px 8px;border-radius:6px;background:var(--danger-soft);color:var(--danger);font-size:12.5px;">
                  ${esc(e.msg)} ${e.wasInPrevBatch ? '<strong>（该变量已在前一批次结束时被 GO 销毁！）</strong>' : ''}
                </div>
              `).join('') : `
                <div style="margin-top:6px;color:var(--success);font-size:12.5px;">✅ 本批所有局部变量均在同批次内有效；遇 GO 后生命周期自动终止。</div>
              `}
            </div>
          `).join('')}
        </div>
      </div>
    `;

    container.querySelector('[data-act="run"]')?.addEventListener('click', () => {
      code = container.querySelector('#e21-sql-editor').value;
      render();
    });
    container.querySelectorAll('[data-preset]').forEach((b) => {
      b.addEventListener('click', () => { code = PRESETS[b.dataset.preset]; render(); });
    });
    container.querySelector('#e21-paid')?.addEventListener('change', (ev) => {
      paidVal = Number(ev.target.value) || 0;
      render();
    });
    container.querySelector('#e21-refund')?.addEventListener('change', (ev) => {
      refundVal = Number(ev.target.value) || 0;
      render();
    });
    container.querySelectorAll('[data-bc]').forEach((b) => {
      b.addEventListener('click', () => {
        const [p, r] = b.dataset.bc.split('|').map(Number);
        paidVal = p;
        refundVal = r;
        render();
      });
    });

    emitEvidence(results);
  }

  render();
  return {
    reset() {
      code = PRESETS.cross_go_error;
      paidVal = 100;
      refundVal = 100;
      render();
    },
  };
}

/* ============================================================================
 * 9. E23: 双会话并发争抢“最后一箱”时序步进器 + 隔离级别切换
 * ============================================================================ */
function mountConcurrencyDualSession(container, ctx) {
  const ISOLATIONS = {
    'READ UNCOMMITTED': '不加共享锁，可能读到未提交脏数据（脏读/不可重复读/幻读均可能发生）。',
    'READ COMMITTED': 'SQL Server 默认级别；阻止脏读，但普通 SELECT 读完即释锁，仍需条件 UPDATE / UPDLOCK 防超卖。',
    'REPEATABLE READ': '持有读取行共享锁直至事务结束；可防不可重复读，但双会话同时升写锁易触发死锁。',
    'SERIALIZABLE': '范围锁彻底串行化，防幻读，并发吞吐最低、锁等待显著增加。',
  };

  const MODES = {
    unsafe: {
      name: '① 无锁先读后写（超卖 2 单事故！）',
      steps: [
        { t: 'T1', s1: 'SELECT Stock FROM Product WHERE ProductID=\'P1\' → 读到 1 箱', s2: '（等待接入）', stock: 1, orders: 0, notices: 0, lock: '无锁', alert: 'S1 看到库存 = 1，准备放行。' },
        { t: 'T2', s1: '应用层校验 1 >= 1 通过，准备下单', s2: 'SELECT Stock FROM Product WHERE ProductID=\'P1\' → 也读到 1 箱！', stock: 1, orders: 0, notices: 0, lock: '无锁', alert: '⚠ 危险窗口：S2 在 S1 扣减前也读到了库存 = 1！' },
        { t: 'T3', s1: 'UPDATE Product SET Stock = Stock - 1 WHERE ProductID=\'P1\' → Stock=0', s2: '应用层校验 1 >= 1 通过，准备下单', stock: 0, orders: 1, notices: 1, lock: '无事务保护', alert: 'S1 扣减完成，写入订单 #201 并发送“抢购成功”通知。' },
        { t: 'T4', s1: '结束', s2: 'UPDATE Product SET Stock = Stock - 1 WHERE ProductID=\'P1\' → Stock=-1！', stock: -1, orders: 2, notices: 2, lock: '无条件扣减', alert: '❌ 事故发生！最后一箱卖出了 2 单，库存跌至 -1，两位顾客都收到成功通知！' },
      ],
    },
    guarded: {
      name: '② 事务 + 条件扣减 + @@ROWCOUNT 核查（仅成交 1 单）',
      steps: [
        { t: 'T1', s1: 'BEGIN TRAN; UPDATE Product SET Stock=Stock-1 WHERE ProductID=\'P1\' AND Stock>=1', s2: 'BEGIN TRAN; 准备执行同一条条件扣减', stock: 0, orders: 0, notices: 0, lock: 'S1 持有 P1 排他锁 (X)', alert: 'S1 原子化检查并扣减成功（@@ROWCOUNT = 1），锁定 P1 行。' },
        { t: 'T2', s1: 'INSERT Orders(#201); 准备 COMMIT', s2: '执行 UPDATE ... WHERE Stock>=1 → 阻塞等待 S1 释放锁 (LCK_M_X)', stock: 0, orders: 1, notices: 0, lock: 'S1 持 X 锁 / S2 阻塞等待', alert: 'S2 被数据库行锁挡在外面，读不到脏中间态。' },
        { t: 'T3', s1: 'COMMIT TRAN → 释放锁；确认提交后再发“抢购成功”通知！', s2: '获得锁并继续扫描 P1：此时 Stock = 0，不满足 Stock >= 1！', stock: 0, orders: 1, notices: 1, lock: 'S1 已提交释锁 / S2 判定 0 行', alert: 'S2 收到 @@ROWCOUNT = 0，触发 ROLLBACK 并提示“已售罄”。' },
        { t: 'T4', s1: '归档完成（1 单成功）', s2: 'ROLLBACK TRAN（0 单成交，提示售罄）', stock: 0, orders: 1, notices: 1, lock: '全部释放', alert: '✅ 完美守住最后一箱：最终库存 0，成交 1 单，通知 1 条，零超卖！' },
      ],
    },
    deadlock: {
      name: '③ 补充演示：交叉加锁死锁（Error 1205）',
      steps: [
        { t: 'T1', s1: 'BEGIN TRAN; UPDATE Product SET ... WHERE ProductID=\'P1\'（持 P1 锁）', s2: 'BEGIN TRAN; UPDATE Product SET ... WHERE ProductID=\'P4\'（持 P4 锁）', stock: 1, orders: 0, notices: 0, lock: 'S1→P1, S2→P4', alert: '两个会话各自锁定不同商品行。' },
        { t: 'T2', s1: '尝试 UPDATE P4 → 等待 S2 释放 P4', s2: '尝试 UPDATE P1 → 等待 S1 释放 P1', stock: 1, orders: 0, notices: 0, lock: '循环等待（死锁形成）', alert: '❌ 循环等待！双方互相等待对方释放锁。' },
        { t: 'T3', s1: '继续执行并 COMMIT', s2: 'SQL Server 死锁检测选中 S2 为牺牲品：Msg 1205 回滚重试！', stock: 1, orders: 1, notices: 1, lock: '死锁解除', alert: '预防铁律：所有事务按统一主键升序（如先 P1 后 P4）访问资源即可打破环路！' },
      ],
    },
  };

  const cfg = ctx.interactions?.primaryWidget?.config || {};
  if (Array.isArray(cfg.modes) && cfg.modes.length > 0) {
    for (const dm of cfg.modes) {
      if (!dm.id || !Array.isArray(dm.timeline) || !dm.timeline.length) continue;
      let orderCounter = 0;
      let noticeCounter = 0;
      MODES[`disk_${dm.id}`] = {
        name: `★ 实盘：${dm.label || dm.id}`,
        steps: dm.timeline.map((t, idx) => {
          if (t.noticeSent) {
            noticeCounter += 1;
            orderCounter = Math.max(orderCounter, noticeCounter);
          } else if (t.sql && /INSERT\s+INTO/i.test(t.sql)) {
            orderCounter += 1;
          }
          const isLast = idx === dm.timeline.length - 1;
          return {
            t: `T${t.step ?? idx + 1}`,
            s1: t.session === 'S1' ? t.sql : '（保持当前状态/等待）',
            s2: t.session === 'S2' ? t.sql : '（保持当前状态/等待）',
            stock: t.stockAfter ?? t.stockRead ?? cfg.initialStock ?? 1,
            orders: isLast && Number.isFinite(dm.successOrders) ? dm.successOrders : orderCounter,
            notices: isLast && Number.isFinite(dm.noticesSent) ? dm.noticesSent : noticeCounter,
            lock: t.lockState || '运行中',
            alert: isLast && dm.verdict ? dm.verdict : `[${t.session}] rowcount=${t.rowcount ?? 0} · ${t.lockState || ''}`,
          };
        }),
      };
    }
  }

  let mode = Object.keys(MODES).find((k) => k.startsWith('disk_')) || 'guarded';
  let iso = 'READ COMMITTED';
  let stepIdx = 0;
  let timer = null;

  function emitEvidence() {
    const cur = MODES[mode].steps[stepIdx];
    ctx.onEvidence?.({ widgetType: 'concurrency_dual_session', mode, isolation: iso, step: cur.t, stock: cur.stock, orders: cur.orders });
  }

  function render() {
    const m = MODES[mode];
    const cur = m.steps[stepIdx];

    container.innerHTML = `
      <div class="widget-toolbar">
        <div>
          <strong>双会话并发争抢“最后一箱”时序步进器</strong>
          <span class="badge badge-teal">教学模拟</span>
          <span class="badge badge-amber">尚待机房验证（双 SSMS 会话实测）</span>
        </div>
        <div class="control-group">
          <button class="btn btn-sm" data-act="prev" ${stepIdx === 0 ? 'disabled' : ''}>← 上一步</button>
          <button class="btn btn-sm btn-primary" data-act="next" ${stepIdx === m.steps.length - 1 ? 'disabled' : ''}>下一步 →</button>
          <button class="btn btn-sm btn-accent" data-act="play">${timer ? '⏹ 停止' : '▶ 自动步进'}</button>
          <button class="btn btn-sm" data-act="reset">↺ 重置</button>
        </div>
      </div>

      <div class="tag-row" style="margin-bottom:10px;">
        ${Object.entries(MODES).map(([k, v]) => `
          <button class="btn btn-sm ${mode === k ? (k === 'unsafe' ? 'btn-danger' : k === 'guarded' ? 'btn-accent' : 'btn-warn') : ''}" data-mode="${k}">${esc(v.name)}</button>
        `).join('')}
      </div>

      <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px;padding:8px 12px;border-radius:8px;background:var(--surface-alt);border:1px solid var(--border);">
        <strong>隔离级别：</strong>
        <select id="e23-iso" style="padding:4px 8px;border:1px solid var(--border-strong);border-radius:6px;">
          ${Object.keys(ISOLATIONS).map((k) => `<option value="${k}" ${iso === k ? 'selected' : ''}>${k}</option>`).join('')}
        </select>
        <span style="font-size:12.5px;color:var(--text-muted);">${esc(ISOLATIONS[iso])}</span>
      </div>

      <div class="stats-strip" style="margin-bottom:12px;">
        <div class="stat-box"><div class="stat-val">${cur.t}</div><div class="stat-label">当前时序点 (${stepIdx + 1}/${m.steps.length})</div></div>
        <div class="stat-box"><div class="stat-val" style="color:${cur.stock < 0 ? 'var(--danger)' : 'var(--primary)'};">${cur.stock} 箱</div><div class="stat-label">P1 实时库存</div></div>
        <div class="stat-box"><div class="stat-val" style="color:${cur.orders > 1 ? 'var(--danger)' : 'var(--success)'};">${cur.orders} 单</div><div class="stat-label">成交订单数</div></div>
        <div class="stat-box"><div class="stat-val" style="color:${cur.notices > 1 ? 'var(--danger)' : 'var(--accent)'};">${cur.notices} 条</div><div class="stat-label">已发成功通知</div></div>
      </div>

      <div style="padding:10px 12px;border-radius:8px;margin-bottom:12px;background:${cur.orders > 1 || cur.stock < 0 ? 'var(--danger-soft)' : 'var(--primary-soft)'};border:1px solid var(--border);">
        <strong>锁与状态 [${esc(cur.lock)}]：</strong>${esc(cur.alert)}
      </div>

      <div class="grid-2">
        <div class="card" style="border-top:4px solid #2563eb;margin-bottom:0;">
          <h4 class="card-title" style="margin-bottom:8px;">会话 S1（顾客甲）</h4>
          ${m.steps.slice(0, stepIdx + 1).map((s, idx) => `
            <div style="padding:7px 10px;border-radius:6px;margin-bottom:6px;background:${idx === stepIdx ? '#eff6ff' : '#f8fafc'};border:1px solid ${idx === stepIdx ? '#3b82f6' : 'var(--border)'};font-size:13px;">
              <strong>${s.t}：</strong>${esc(s.s1)}
            </div>
          `).join('')}
        </div>
        <div class="card" style="border-top:4px solid #db2777;margin-bottom:0;">
          <h4 class="card-title" style="margin-bottom:8px;">会话 S2（顾客乙）</h4>
          ${m.steps.slice(0, stepIdx + 1).map((s, idx) => `
            <div style="padding:7px 10px;border-radius:6px;margin-bottom:6px;background:${idx === stepIdx ? '#fdf2f8' : '#f8fafc'};border:1px solid ${idx === stepIdx ? '#db2777' : 'var(--border)'};font-size:13px;">
              <strong>${s.t}：</strong>${esc(s.s2)}
            </div>
          `).join('')}
        </div>
      </div>
    `;

    container.querySelectorAll('[data-mode]').forEach((b) => {
      b.addEventListener('click', () => {
        if (timer) { clearInterval(timer); timer = null; }
        mode = b.dataset.mode;
        stepIdx = 0;
        render();
        emitEvidence();
      });
    });
    container.querySelector('#e23-iso')?.addEventListener('change', (ev) => {
      iso = ev.target.value;
      render();
      emitEvidence();
    });
    container.querySelector('[data-act="prev"]')?.addEventListener('click', () => {
      if (stepIdx > 0) { stepIdx -= 1; render(); emitEvidence(); }
    });
    container.querySelector('[data-act="next"]')?.addEventListener('click', () => {
      if (stepIdx < m.steps.length - 1) { stepIdx += 1; render(); emitEvidence(); }
    });
    container.querySelector('[data-act="play"]')?.addEventListener('click', () => {
      if (timer) { clearInterval(timer); timer = null; render(); return; }
      stepIdx = 0;
      render();
      timer = setInterval(() => {
        if (stepIdx < m.steps.length - 1) {
          stepIdx += 1;
          render();
          emitEvidence();
        } else {
          clearInterval(timer);
          timer = null;
          render();
        }
      }, 1400);
    });
    container.querySelector('[data-act="reset"]')?.addEventListener('click', () => {
      if (timer) { clearInterval(timer); timer = null; }
      stepIdx = 0;
      render();
      emitEvidence();
    });
  }

  render();
  emitEvidence();
  return {
    reset() {
      if (timer) { clearInterval(timer); timer = null; }
      mode = 'guarded';
      iso = 'READ COMMITTED';
      stepIdx = 0;
      render();
      emitEvidence();
    },
    destroy() {
      if (timer) clearInterval(timer);
    },
  };
}

/* ============================================================================
 * 10. 通用互动渲染器（seven_step_card_flow：预测→操作→观察→反例→解释）
 * ============================================================================ */
export function mountSevenStepCardFlow(container, ctx) {
  const pw = ctx.interactions?.primaryWidget;
  const lesson = ctx.baseline;
  const verificationLabel = pw?.verificationLabel || '教学模拟';

  let cards = [];
  if (Array.isArray(pw?.config?.cards) && pw.config.cards.length > 0) {
    cards = pw.config.cards.map((c, idx) => ({
      id: c.id || `card-${idx + 1}`,
      stage: c.step || `环节 ${idx + 1}`,
      title: c.title || `互动步骤 ${idx + 1}`,
      prompt: c.prompt || '',
      actionLabel: typeof c.optionsOrAction === 'string' ? c.optionsOrAction : '执行本步检验',
      options: Array.isArray(c.optionsOrAction) ? c.optionsOrAction : null,
      evidence: c.revealEvidence || c.expectedOutcome || '',
      counterexample: c.counterexample || '',
      takeaway: c.businessTakeaway || '',
    }));
  } else if (Array.isArray(pw?.steps) && pw.steps.length > 0) {
    cards = pw.steps.map((s, idx) => ({
      id: s.stepId || `step-${idx + 1}`,
      stage: ['预测', '操作', '观察', '反例', '解释'][idx % 5],
      title: s.title || `步骤 ${idx + 1}`,
      prompt: s.prompt || '',
      actionLabel: '运行并查看观察结果',
      options: null,
      evidence: s.expectedOutcome || '',
      counterexample: pw.counterexamples?.[idx]?.observedFailure || '',
      takeaway: pw.counterexamples?.[idx]?.rootCause || '',
    }));
  } else {
    cards = [
      {
        id: 'c-predict', stage: '① 预测', title: '先做判断再动手',
        prompt: lesson.prediction || lesson.subject,
        actionLabel: '记录全班预测并进入操作',
        options: ['认为会直接成立 / 没问题', '认为存在边界风险，需要实测回查'],
        evidence: `本课任务焦点：${lesson.task}`,
        counterexample: '',
        takeaway: '先预测再执行，避免把“命令成功”误当成“业务正确”。',
      },
      {
        id: 'c-action', stage: '② 操作', title: '按步骤执行验证',
        prompt: lesson.action,
        actionLabel: '模拟执行并采集回查证据',
        options: null,
        evidence: `核对要点：${lesson.proof}`,
        counterexample: '',
        takeaway: '操作前后均须保留原始输入与回查结果对照。',
      },
      {
        id: 'c-observe', stage: '③ 观察', title: '核对数据库与业务结果',
        prompt: lesson.proof,
        actionLabel: '确认观察到的关键差异',
        options: null,
        evidence: `学习目标达成证据：${lesson.goal}`,
        counterexample: '',
        takeaway: '用数据行数、键值与业务状态作为验收依据。',
      },
      {
        id: 'c-counter', stage: '④ 反例', title: '边界反例与恢复方案',
        prompt: lesson.recap,
        actionLabel: '触发反例检验与复位',
        options: null,
        evidence: '若跳过边界检查直接交付，业务方将收到缺失或失真的数据。',
        counterexample: `反思追问：${lesson.recap}`,
        takeaway: '每次实验必须验证至少一条边界/反例并演练恢复路径。',
      },
      {
        id: 'c-explain', stage: '⑤ 解释', title: '向业务方给出专业说明',
        prompt: `交付物要求：${lesson.deliverable}`,
        actionLabel: '生成本课业务解释结论',
        options: null,
        evidence: `已明确区分已验证范围与待核实项，可写入值班手册与回信。`,
        counterexample: '',
        takeaway: '技术方案必须翻译为合作社、产品与测试都能复核的业务结论。',
      },
    ];
  }

  let activeIdx = 0;
  const completed = new Set();
  const revealed = new Set();
  const chosenOption = {};

  function emitEvidence() {
    ctx.onEvidence?.({
      widgetType: 'seven_step_card_flow',
      episode: ctx.episodeId,
      completedSteps: completed.size,
      totalSteps: cards.length,
    });
  }

  function render() {
    const cur = cards[activeIdx];
    const isRevealed = revealed.has(cur.id);
    const ceList = Array.isArray(pw?.counterexamples) ? pw.counterexamples : [];
    const recovery = pw?.recoveryGuide || null;

    container.innerHTML = `
      <div class="widget-toolbar">
        <div>
          <strong>${esc(pw?.title || `${ctx.episodeId} 预测 → 操作 → 观察 → 反例 → 解释 互动卡片流`)}</strong>
          <span class="badge badge-teal">${esc(verificationLabel)}</span>
          <span class="badge badge-blue">已完成 ${completed.size} / ${cards.length} 步</span>
        </div>
        <div class="control-group">
          <button class="btn btn-sm" data-act="prev" ${activeIdx === 0 ? 'disabled' : ''}>← 上一卡片</button>
          <button class="btn btn-sm btn-primary" data-act="next" ${activeIdx === cards.length - 1 ? 'disabled' : ''}>下一卡片 →</button>
          <button class="btn btn-sm" data-act="reset">↺ 重置</button>
        </div>
      </div>

      <div class="tag-row" style="margin-bottom:12px;">
        ${cards.map((c, idx) => `
          <button class="btn btn-sm ${idx === activeIdx ? 'btn-primary' : completed.has(c.id) ? 'btn-accent' : ''}" data-jump="${idx}">
            ${completed.has(c.id) ? '✓ ' : ''}${esc(c.stage)} · ${esc(c.title)}
          </button>
        `).join('')}
      </div>

      <div class="card" style="border-left:4px solid var(--primary);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <span class="badge badge-purple">${esc(cur.stage)}</span>
          <span style="font-size:12px;color:var(--text-subtle);">卡片 ${activeIdx + 1} / ${cards.length}</span>
        </div>
        <h3 style="margin:0 0 8px;">${esc(cur.title)}</h3>
        <p style="margin:0 0 12px;font-size:15px;">${esc(cur.prompt)}</p>

        ${cur.options ? `
          <div class="tag-row" style="margin-bottom:12px;">
            ${cur.options.map((opt, oIdx) => `
              <button class="btn ${chosenOption[cur.id] === oIdx ? 'btn-primary' : ''}" data-opt="${oIdx}">${esc(opt)}</button>
            `).join('')}
          </div>
        ` : ''}

        <div class="tag-row">
          <button class="btn btn-accent" data-act="reveal">${isRevealed ? '✓ 已展开观察与实证' : `▶ ${esc(cur.actionLabel)}`}</button>
        </div>

        ${isRevealed ? `
          <div style="margin-top:12px;padding:12px;border-radius:8px;background:var(--success-soft);border:1px solid #bbf7d0;">
            <div><strong>观察与证据：</strong>${esc(cur.evidence)}</div>
            ${cur.counterexample ? `<div style="margin-top:6px;color:var(--warn);"><strong>反例警示：</strong>${esc(cur.counterexample)}</div>` : ''}
            ${cur.takeaway ? `<div style="margin-top:6px;color:var(--text-muted);"><strong>业务结论：</strong>${esc(cur.takeaway)}</div>` : ''}
          </div>
        ` : ''}
      </div>

      ${ceList.length ? `
        <div class="card">
          <h4 class="card-title" style="margin-bottom:8px;">本课典型反例与恢复指引（来自 interactions.json）</h4>
          ${ceList.map((ce) => `
            <div style="padding:8px 10px;border:1px solid var(--border);border-radius:7px;margin-bottom:8px;background:var(--warn-soft);">
              <div><strong>⚠ ${esc(ce.title)}</strong></div>
              <div style="font-size:12.5px;">常见误区：${esc(ce.wrongAssumption)}</div>
              <div style="font-size:12.5px;">故障现象：${esc(ce.observedFailure)}</div>
              <div style="font-size:12.5px;">根因分析：${esc(ce.rootCause)}</div>
            </div>
          `).join('')}
          ${recovery ? `
            <div style="padding:8px 10px;border-radius:7px;background:var(--accent-soft);border:1px solid #99f6e4;font-size:12.5px;">
              <strong>恢复操作：</strong>${esc(recovery.resetAction)} ｜ <strong>恢复后验证：</strong>${esc(recovery.verificationAfterRecovery)}
            </div>
          ` : ''}
        </div>
      ` : ''}
    `;

    container.querySelector('[data-act="prev"]')?.addEventListener('click', () => {
      if (activeIdx > 0) { activeIdx -= 1; render(); }
    });
    container.querySelector('[data-act="next"]')?.addEventListener('click', () => {
      if (activeIdx < cards.length - 1) { activeIdx += 1; render(); }
    });
    container.querySelector('[data-act="reveal"]')?.addEventListener('click', () => {
      revealed.add(cur.id);
      completed.add(cur.id);
      render();
      emitEvidence();
    });
    container.querySelector('[data-act="reset"]')?.addEventListener('click', () => {
      activeIdx = 0;
      completed.clear();
      revealed.clear();
      for (const k of Object.keys(chosenOption)) delete chosenOption[k];
      render();
      emitEvidence();
    });
    container.querySelectorAll('[data-jump]').forEach((b) => {
      b.addEventListener('click', () => { activeIdx = Number(b.dataset.jump); render(); });
    });
    container.querySelectorAll('[data-opt]').forEach((b) => {
      b.addEventListener('click', () => {
        chosenOption[cur.id] = Number(b.dataset.opt);
        revealed.add(cur.id);
        completed.add(cur.id);
        render();
        emitEvidence();
      });
    });
  }

  render();
  emitEvidence();
  return {
    reset() {
      activeIdx = 0;
      completed.clear();
      revealed.clear();
      for (const k of Object.keys(chosenOption)) delete chosenOption[k];
      render();
      emitEvidence();
    },
  };
}

export function mountWidget(container, widgetType, ctx) {
  switch (widgetType) {
    case 'excel_version_diff': return mountExcelVersionDiff(container, ctx);
    case 'entity_field_classifier': return mountEntityFieldClassifier(container, ctx);
    case 'er_to_relation_mapper': return mountErToRelationMapper(container, ctx);
    case 'relational_algebra_stepper': return mountRelationalAlgebraStepper(container, ctx);
    case 'constraint_contrast_lab': return mountConstraintContrastLab(container, ctx);
    case 'normalization_workbench': return mountNormalizationWorkbench(container, ctx);
    case 'report_metric_comparator': return mountReportMetricComparator(container, ctx);
    case 'tsql_batch_scope_sim': return mountTsqlBatchScopeSim(container, ctx);
    case 'concurrency_dual_session': return mountConcurrencyDualSession(container, ctx);
    default: return mountSevenStepCardFlow(container, ctx);
  }
}
