/**
 * AG14 共享办公应用：业务系统 / 纸单与单据对比台（BusinessViewer）
 * - 完全由 manifest.apps.businessViewer 驱动，并响应 lab:compute-result 实时刷新业务快照。
 * - 支持：冲突纸单对比（slip/diff）、业务数据表（table）、库存/订单/ERP单据（storefront/document）、
 *   证据固定与一键导出（联动 HandoffDesk 与 lesson:evidence-updated）。
 */

import {
  esc,
  resolveCast,
  interpolate,
  formatExecCategory,
  nowTimeLabel,
  downloadTextFile,
} from './shared-utils.js';

const KIND_LABELS = {
  slip: '原始纸单',
  diff: '冲突与算术对照',
  table: '业务数据表',
  document: '业务单据',
  storefront: '业务系统快照',
};

export function createBusinessViewer(ctx = {}) {
  const {
    manifest = {},
    bus = null,
    getHeroId = () => manifest?.cast?.heroes?.[0]?.id || '',
    onRecordEvidence = null,
    onToast = null,
  } = ctx;

  const ac = new AbortController();
  let destroyed = false;
  let bodyEl = null;

  const bvCfg = manifest?.apps?.businessViewer || {};
  const baseItems = Array.isArray(bvCfg.items) && bvCfg.items.length
    ? bvCfg.items
    : [{ id: 'default-doc', label: '当前业务摘要', kind: 'document', data: { 说明: '请从实验工具运行操作以同步最新业务快照。' } }];

  const state = {
    selectedId: baseItems[0].id,
    dynamicItems: [],   // 来自 lab:compute-result 的实时快照单据
    pinnedIds: {},      // itemId -> { pinnedAt, summary }
  };

  function getCast() {
    return resolveCast(manifest, getHeroId());
  }

  function allItems() {
    return [...state.dynamicItems, ...baseItems];
  }

  function renderStructuredData(data, cast) {
    if (data == null) return '<div class="blank">暂无单据内容。</div>';
    if (typeof data === 'string') {
      return `<p style="white-space:pre-line;line-height:1.7">${esc(interpolate(data, cast))}</p>`;
    }
    // 表格格式：{ columns: [...], rows: [[...]] } 或 对象数组
    if (Array.isArray(data)) {
      if (!data.length) return '<div class="blank">空列表</div>';
      if (typeof data[0] === 'object' && data[0] !== null) {
        const cols = Object.keys(data[0]);
        return `
          <table class="biz-data-table">
            <thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>
            <tbody>
              ${data.map((row) => `<tr>${cols.map((c) => `<td>${esc(interpolate(row[c] ?? '', cast))}</td>`).join('')}</tr>`).join('')}
            </tbody>
          </table>
        `;
      }
      return `<ul class="ag-md-list">${data.map((x) => `<li>${esc(interpolate(x, cast))}</li>`).join('')}</ul>`;
    }
    if (Array.isArray(data.columns) && Array.isArray(data.rows)) {
      return `
        <table class="biz-data-table">
          <thead><tr>${data.columns.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>
          <tbody>
            ${data.rows.map((r) => `<tr>${r.map((cell) => `<td>${esc(interpolate(cell ?? '', cast))}</td>`).join('')}</tr>`).join('')}
          </tbody>
        </table>
      `;
    }
    // 并排纸单格式：{ slips: [...] }
    if (Array.isArray(data.slips)) {
      return `
        <div class="biz-slip-grid">
          ${data.slips.map((sl) => `
            <div class="biz-slip-card ${sl.conflict ? 'conflict' : ''}">
              <h4 style="margin:0 0 .5em">${esc(interpolate(sl.title || sl.name || '单据', cast))}</h4>
              ${renderStructuredData(sl.fields || sl.rows || sl.content || sl, cast)}
            </div>
          `).join('')}
        </div>
      `;
    }
    // 通用键值对象（含嵌套数组展示）
    const entries = Object.entries(data);
    return `
      <table class="biz-kv-table">
        <tbody>
          ${entries.map(([k, v]) => {
            let valHtml = '';
            if (Array.isArray(v)) {
              valHtml = renderStructuredData(v, cast);
            } else if (v && typeof v === 'object') {
              valHtml = renderStructuredData(v, cast);
            } else {
              valHtml = esc(interpolate(String(v ?? ''), cast));
            }
            return `<tr><th style="width:14em">${esc(k)}</th><td>${valHtml}</td></tr>`;
          }).join('')}
        </tbody>
      </table>
    `;
  }

  function render() {
    if (destroyed || !bodyEl) return;
    const cast = getCast();
    const items = allItems();
    const active = items.find((i) => i.id === state.selectedId) || items[0];
    if (active) state.selectedId = active.id;
    const pinned = active ? Boolean(state.pinnedIds[active.id]) : false;
    const execBadge = formatExecCategory(active?.executionCategory || manifest?.lab?.executionCategory);

    bodyEl.innerHTML = `
      <div class="biz-app">
        <aside>
          <div style="padding:.25em .4em .5em;border-bottom:1px solid #d5e0e8;margin-bottom:.25em;">
            <b style="display:block;font-size:.95em;">${esc(interpolate(bvCfg.title || '业务单据与对比台', cast))}</b>
            <small style="color:var(--mute);font-size:.8em;">共 ${items.length} 份业务单据</small>
          </div>
          ${items.map((item) => `
            <button type="button" class="biz-item-btn ${item.id === active?.id ? 'active' : ''}" data-biz-act="select" data-biz-val="${esc(item.id)}">
              <span class="biz-kind-tag">${esc(KIND_LABELS[item.kind] || item.kind || '单据')}${state.pinnedIds[item.id] ? ' · 已留证' : ''}</span>
              <strong style="font-size:.9em;">${esc(interpolate(item.label, cast))}</strong>
            </button>
          `).join('')}
        </aside>
        <section class="biz-main">
          ${active ? `
            <div class="biz-header">
              <h3>${esc(interpolate(active.label, cast))}</h3>
              <span class="ag-exec-badge ${execBadge.cls}">${esc(execBadge.label)}</span>
              <span class="spacer"></span>
              <button type="button" class="${pinned ? '' : 'green'}" style="${pinned ? 'padding:.38em .8em;border:1px solid #8fcbb1;background:#eaf7f1;color:#0c6345;border-radius:.45em;font-weight:700;' : ''}" data-biz-act="pin" data-biz-val="${esc(active.id)}">
                ${pinned ? '✓ 已固定为核查证据' : '固定为核查证据'}
              </button>
              <button type="button" style="padding:.38em .8em;border:1px solid #bcccd6;background:#fff;border-radius:.45em;font-weight:600;" data-biz-act="export" data-biz-val="${esc(active.id)}">
                导出单据证据
              </button>
            </div>
            ${renderStructuredData(active.data, cast)}
            ${active.notes ? `<div class="biz-note">${esc(interpolate(active.notes, cast))}</div>` : ''}
          ` : '<div class="blank">暂无可查看的业务单据。</div>'}
        </section>
      </div>
    `;
  }

  function handleAction(act, val) {
    const cast = getCast();
    const items = allItems();
    const item = items.find((i) => i.id === val);
    if (act === 'select' && item) {
      state.selectedId = item.id;
      render();
      return;
    }
    if (act === 'pin' && item) {
      const label = interpolate(item.label, cast);
      state.pinnedIds[item.id] = { pinnedAt: nowTimeLabel(), summary: label };
      const evKey = item.evidenceKey || `business_doc_${item.id}`;
      const entry = {
        key: evKey,
        stepKind: 'business-evidence',
        passed: true,
        label,
        detail: item.notes ? interpolate(item.notes, cast) : '已从业务单据台固定核查证据。',
        executionCategory: item.executionCategory || manifest?.lab?.executionCategory || 'sandbox-compute',
        recordedAt: nowTimeLabel(),
      };
      onRecordEvidence?.(evKey, entry);
      bus?.emit?.('lesson:evidence-updated', { evidenceKey: evKey, entry, summary: label });
      onToast?.(`已固定单据证据：「${label}」`);
      render();
      return;
    }
    if (act === 'export' && item) {
      const label = interpolate(item.label, cast);
      const payload = {
        exportedAt: nowTimeLabel(),
        episodeId: manifest?.meta?.episodeId || 'lesson',
        documentId: item.id,
        label,
        executionCategory: item.executionCategory || manifest?.lab?.executionCategory || 'sandbox-compute',
        data: item.data,
        notes: item.notes || '',
      };
      downloadTextFile(`业务证据_${item.id}.json`, JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
      onToast?.(`已导出业务单据证据：${label}`);
    }
  }

  function notifyLabResult(result) {
    if (!result || destroyed) return;
    const snap = result.outputs?.businessSnapshot || result.outputs?.storefront || result.outputs?.summaryTable;
    if (!snap) return;
    const id = `live-snap-${result.action || 'latest'}`;
    const item = {
      id,
      label: result.outputs?.snapshotTitle || `实时业务快照（${nowTimeLabel()}）`,
      kind: 'storefront',
      executionCategory: result.executionCategory || 'sandbox-compute',
      data: snap,
      notes: result.businessMessage || '由最近一次实验计算动态生成，随输入实时重算。',
    };
    const idx = state.dynamicItems.findIndex((x) => x.id === id);
    if (idx >= 0) state.dynamicItems[idx] = item;
    else state.dynamicItems.unshift(item);
    state.selectedId = id;
    render();
  }

  function mount(el) {
    bodyEl = el;
    render();
    el.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-biz-act]');
      if (!btn) return;
      handleAction(btn.dataset.bizAct, btn.dataset.bizVal || '');
    }, { signal: ac.signal });
  }

  function getDescriptor() {
    return {
      id: 'business-viewer',
      aliases: ['shop'],
      label: '业务单据台',
      title: () => interpolate(bvCfg.title || '业务单据与对比台', getCast()),
      icon: 'business',
      order: 6,
      max: false,
      x: 15,
      y: 9,
      w: 74,
      h: 78,
      mount,
      onShow: (params) => {
        if (params?.itemId) state.selectedId = params.itemId;
        render();
      },
      destroy,
    };
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    ac.abort();
    bodyEl = null;
  }

  return {
    getDescriptor,
    notifyLabResult,
    refreshTemplates: render,
    getState: () => JSON.parse(JSON.stringify(state)),
    restoreState: (snap) => {
      if (!snap) return;
      Object.assign(state, snap);
      render();
    },
    destroy,
  };
}

export default createBusinessViewer;
