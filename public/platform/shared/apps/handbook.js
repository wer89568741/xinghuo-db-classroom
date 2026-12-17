/**
 * AG14 共享办公应用：值班手册 / 业务规范（Handbook）
 * - 完全由 manifest.apps.handbook 驱动，零硬编码。
 * - 支持：多章节导航、关键词检索、检查清单（自动同步证据完成态 + 支持勾选）、
 *   交互式时间线/检查点（支持任意课次的步骤顺序推演或流程核对）、个人值班手记。
 */

import {
  esc,
  resolveCast,
  interpolate,
  renderSimpleMarkdown,
} from './shared-utils.js';

export function createHandbook(ctx = {}) {
  const {
    manifest = {},
    bus = null,
    getHeroId = () => manifest?.cast?.heroes?.[0]?.id || '',
    getEvidenceMap = () => ({}),
  } = ctx;

  const ac = new AbortController();
  let destroyed = false;
  let bodyEl = null;

  const hbCfg = manifest?.apps?.handbook || {};
  const sections = Array.isArray(hbCfg.sections) && hbCfg.sections.length
    ? hbCfg.sections
    : [{ id: 'overview', title: '本课值班规范', content: '请结合课堂任务邮件与实验工具完成本课核心操作与交接。' }];

  const state = {
    activeSectionId: sections[0].id,
    search: '',
    manualChecks: {},       // checkId -> boolean
    activeTimelineIdx: {},  // sectionId -> number
    notes: '',
  };

  function getCast() {
    return resolveCast(manifest, getHeroId());
  }

  function renderTimeline(sec, cast) {
    const timeline = Array.isArray(sec.timeline) ? sec.timeline : (Array.isArray(sec.checkpoints) ? sec.checkpoints : null);
    if (!timeline || !timeline.length) return '';
    const idx = Math.max(0, Math.min(timeline.length - 1, state.activeTimelineIdx[sec.id] || 0));
    const cur = timeline[idx];
    return `
      <div class="book-card">
        <h3>交互式检查点与时间线</h3>
        <div class="book-timeline">
          ${timeline.map((node, i) => `
            <button type="button" class="book-tl-node ${i === idx ? 'active' : ''}" data-hb-act="tl" data-hb-sec="${esc(sec.id)}" data-hb-val="${i}">
              ${esc(node.time ? `${node.time} · ` : `${i + 1}. `)}${esc(interpolate(node.label || node.title || `节点 ${i + 1}`, cast))}
            </button>
          `).join('')}
        </div>
        <div class="biz-note">
          <strong>${esc(interpolate(cur.title || cur.label || '', cast))}</strong>
          <div>${renderSimpleMarkdown(interpolate(cur.detail || cur.description || cur.content || '', cast))}</div>
        </div>
      </div>
    `;
  }

  function render() {
    if (destroyed || !bodyEl) return;
    const cast = getCast();
    const evMap = getEvidenceMap() || {};
    const q = state.search.trim().toLowerCase();

    const filtered = sections.filter((s) => {
      if (!q) return true;
      const t = interpolate(s.title, cast).toLowerCase();
      const c = interpolate(s.content || '', cast).toLowerCase();
      return t.includes(q) || c.includes(q);
    });

    const activeSec = sections.find((s) => s.id === state.activeSectionId) || filtered[0] || sections[0];
    const checklist = Array.isArray(activeSec?.checklist) ? activeSec.checklist : [];

    bodyEl.innerHTML = `
      <div class="book">
        <aside>
          <div class="book-brand">
            <b>${esc(interpolate(hbCfg.title || '值班手册与业务规范', cast))}</b>
            <small>${esc(manifest?.meta?.title || '课程操作规范')}</small>
          </div>
          <div class="find">
            <input type="search" data-hb-search value="${esc(state.search)}" placeholder="检索规范与检查项" aria-label="检索手册">
          </div>
          <nav>
            ${filtered.map((s) => {
              const items = Array.isArray(s.checklist) ? s.checklist : [];
              const done = items.filter((it) => Boolean(state.manualChecks[it.id] || (it.stepId && evMap[it.stepId]))).length;
              const badge = s.badge || (items.length ? `${done}/${items.length}` : '');
              return `
                <button type="button" class="book-tab ${s.id === activeSec?.id ? 'active' : ''}" data-hb-act="section" data-hb-val="${esc(s.id)}">
                  <span>${esc(interpolate(s.title, cast))}</span>
                  ${badge ? `<small>${esc(badge)}</small>` : ''}
                </button>
              `;
            }).join('')}
            <button type="button" class="book-tab ${state.activeSectionId === '__notes__' ? 'active' : ''}" data-hb-act="section" data-hb-val="__notes__">
              <span>值班手记与卡点</span>
              <small>本地</small>
            </button>
          </nav>
        </aside>
        <div class="book-body">
          ${state.activeSectionId === '__notes__' ? `
            <div class="book-card">
              <h3>值班手记与排查记录</h3>
              <p style="color:var(--mute);margin-top:0">记录本课操作中遇到的报错码、业务边界与交接提醒（仅保存在本机当前会话）。</p>
              <textarea rows="8" style="width:100%;padding:.65em;border:1px solid #bcccd6;border-radius:.48em;" data-hb-notes placeholder="在此记录排查要点与换手注意事项…">${esc(state.notes)}</textarea>
            </div>
          ` : `
            <div class="book-card">
              <h3>${esc(interpolate(activeSec.title, cast))}</h3>
              <div>${renderSimpleMarkdown(interpolate(activeSec.content || '', cast))}</div>
              ${Array.isArray(activeSec.actions) && activeSec.actions.length ? `
                <div style="display:flex;flex-wrap:wrap;gap:.45em;margin-top:.75em;">
                  ${activeSec.actions.map((a) => `<button type="button" class="attachment" data-hb-act="open-app" data-hb-val="${esc(a.appId || '')}">${esc(a.label || '打开工具')}</button>`).join('')}
                </div>
              ` : ''}
            </div>
            ${checklist.length ? `
              <div class="book-card">
                <h3>本节核查清单</h3>
                <div class="book-checklist">
                  ${checklist.map((item) => {
                    const autoDone = Boolean(item.stepId && evMap[item.stepId]);
                    const checked = autoDone || Boolean(state.manualChecks[item.id]);
                    return `
                      <label class="book-check-item ${checked ? 'done' : ''}">
                        <input type="checkbox" data-hb-check="${esc(item.id)}" ${checked ? 'checked' : ''}>
                        <span>${esc(interpolate(item.label, cast))}${autoDone ? ' <small style="color:var(--pine);font-weight:700;">（已由操作证据自动核验）</small>' : ''}</span>
                      </label>
                    `;
                  }).join('')}
                </div>
              </div>
            ` : ''}
            ${renderTimeline(activeSec, cast)}
          `}
        </div>
      </div>
    `;
  }

  function mount(el) {
    bodyEl = el;
    render();

    el.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-hb-act]');
      if (!btn) return;
      const act = btn.dataset.hbAct;
      const val = btn.dataset.hbVal || '';
      if (act === 'section') {
        state.activeSectionId = val;
        render();
      } else if (act === 'tl') {
        state.activeTimelineIdx[btn.dataset.hbSec] = Number(val) || 0;
        render();
      } else if (act === 'open-app' && val) {
        bus?.emit?.('desktop:open-app', { appId: val });
      }
    }, { signal: ac.signal });

    el.addEventListener('change', (e) => {
      if (e.target.matches('[data-hb-check]')) {
        state.manualChecks[e.target.dataset.hbCheck] = Boolean(e.target.checked);
        render();
      }
    }, { signal: ac.signal });

    el.addEventListener('input', (e) => {
      if (e.target.matches('[data-hb-search]')) {
        state.search = e.target.value;
        render();
      } else if (e.target.matches('[data-hb-notes]')) {
        state.notes = e.target.value;
      }
    }, { signal: ac.signal });
  }

  function getDescriptor() {
    return {
      id: 'handbook',
      aliases: ['files'],
      label: '值班手册',
      title: () => interpolate(hbCfg.title || '值班手册', getCast()),
      icon: 'files',
      order: 5,
      max: false,
      x: 13,
      y: 8,
      w: 76,
      h: 80,
      mount,
      onShow: (params) => {
        if (params?.sectionId) state.activeSectionId = params.sectionId;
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
    refreshTemplates: render,
    getNotes: () => state.notes,
    getState: () => JSON.parse(JSON.stringify(state)),
    restoreState: (snap) => {
      if (!snap) return;
      Object.assign(state, snap);
      render();
    },
    destroy,
  };
}

export default createHandbook;
