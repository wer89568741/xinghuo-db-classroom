/**
 * 星火数科 · 湘农鲜达（AG09）全学期 24 课课程预览器主控制器
 * 零外部依赖原生 ES Module，完全适配 standards/course-schema.json 与 COMMON_IDS.json。
 */

import { BASELINE_LESSONS, STAGES, TICKETS, WIDGET_EPISODES, GENERATED_ARTWORKS, getBaselineLesson, getRoleInfo } from './semester-data.js';
import { WIDGET_CATALOG, resolveWidgetType, mountWidget, mountSevenStepCardFlow } from './widgets.js';

function esc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const state = {
  tab: 'overview', // overview | opening | story | comms | widget | ops
  viewMode: 'teacher', // student | teacher
  hero: 'chen', // chen | tang
  quietMode: false, // F7
  paused: false, // F8
  projectorMode: false,

  coursesIndex: [],
  standards: null,
  selectedId: 'E02',
  courseBundle: null,
  visitedEpisodes: new Set(),

  // Overview filters
  filterStage: 'all',
  filterTicket: 'all',
  filterRoom: 'all',
  filterLoad: 'all',
  filterQuery: '',
  showCardArtworks: true,

  // Opening state
  openingPage: 1,

  // Story & Dialogue state
  activeActIdx: 0,
  dialogueCursor: 0,
  activeTriggerReply: null,
  hintLevel: 1,

  // Mail & IM state
  activeMailIdx: 0,
  activeChannelId: null,
  deliveredImIds: new Set(),
  pendingQueueCount: 0,
  replyDraft: '',
  checkedReplyItems: new Set(),

  // Widget state
  widgetOverrideType: null,
  lastEvidence: null,
  activeWidgetInstance: null,

  // Ops / Timeline / Acceptance state
  timelineMode: 'normal', // normal | behind | offline
  checkedCriteria: new Set(),
  activeDocKey: 'handbook',
};

const elRoot = document.getElementById('app-root');
const elModalRoot = document.getElementById('modal-root');
const elToastStack = document.getElementById('toast-stack');
const elQuickSelect = document.getElementById('quick-lesson-select');

function showToast(msg, kind = 'info') {
  const div = document.createElement('div');
  div.className = `toast ${kind}`;
  div.textContent = msg;
  elToastStack.appendChild(div);
  setTimeout(() => {
    div.remove();
  }, 3600);
}

function updateTopbarUi() {
  document.getElementById('btn-view-student').classList.toggle('active', state.viewMode === 'student');
  document.getElementById('btn-view-teacher').classList.toggle('active', state.viewMode === 'teacher');
  document.getElementById('btn-hero-chen').classList.toggle('active', state.hero === 'chen');
  document.getElementById('btn-hero-tang').classList.toggle('active', state.hero === 'tang');

  const btnQuiet = document.getElementById('btn-quiet');
  btnQuiet.classList.toggle('active-warn', state.quietMode);
  btnQuiet.textContent = state.quietMode ? '🔇 安静中 (F7)' : '🔇 F7 安静';

  const btnPause = document.getElementById('btn-pause');
  btnPause.classList.toggle('active-danger', state.paused);
  document.getElementById('pause-overlay').classList.toggle('hidden', !state.paused);

  const btnProj = document.getElementById('btn-projector');
  btnProj.classList.toggle('active-info', state.projectorMode);
  document.body.classList.toggle('projector-mode', state.projectorMode);

  const isoBar = document.getElementById('isolation-bar');
  const isoText = document.getElementById('isolation-text');
  isoBar.className = `isolation-bar ${state.viewMode}`;
  if (state.viewMode === 'student') {
    isoText.textContent = '【学生视图 · 严格隔离】已隐藏教师走课单（teacher-runbook.md）、教师提示阶梯、参考答案与 AI 内部边界配置';
  } else {
    isoText.textContent = '【教师控场视图】已开启 F7安静 / F8暂停 / 跳课前情 / 提问触发器 / 教师走课单与验收勾选核查';
  }

  const loadedCount = state.coursesIndex.filter((c) => c.loaded).length;
  document.getElementById('badge-loaded-count').textContent = `实盘课程包：${loadedCount} / 24 课`;
  document.getElementById('badge-queue-count').textContent = `待播队列：${state.pendingQueueCount}`;

  document.querySelectorAll('#main-tabs .tab-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === state.tab);
  });

  if (elQuickSelect.value !== state.selectedId) {
    elQuickSelect.value = state.selectedId;
  }
}

function dropExpiredQueue(reasonLabel) {
  const dropped = state.pendingQueueCount + (state.activeTriggerReply ? 1 : 0);
  state.pendingQueueCount = 0;
  state.activeTriggerReply = null;
  if (dropped > 0) {
    showToast(`【过期消息丢弃】因${reasonLabel}，已丢弃 ${dropped} 条待播/旧轮次消息（符合 expirePolicy）。`, 'warn');
  } else {
    showToast(`【队列清理】${reasonLabel}：当前无滞留过期消息。`, 'info');
  }
  updateTopbarUi();
}

function getCurrentMeta() {
  const base = getBaselineLesson(state.selectedId);
  const disk = state.courseBundle?.data?.lesson || null;
  const idxInfo = state.coursesIndex.find((c) => c.id === state.selectedId) || null;
  return {
    id: state.selectedId,
    base,
    disk,
    idxInfo,
    loaded: Boolean(state.courseBundle?.loaded),
    title: disk?.title || base.title,
    storyTitle: disk?.storyTitle || base.subject,
    room: disk?.room || base.room,
    tickets: disk?.tickets || base.tickets,
    stageId: disk?.stageId || base.stage,
    knowledgeList: Array.isArray(disk?.knowledgePoints) ? disk.knowledgePoints : [base.knowledge],
    roles: Array.isArray(disk?.roles) ? disk.roles : base.cast,
  };
}

function getEffectiveHeroText(obj, defaultField = 'text') {
  if (!obj) return '';
  if (obj.heroVariant && obj.heroVariant[state.hero]) {
    return obj.heroVariant[state.hero];
  }
  return obj[defaultField] || '';
}

function cleanupWidget() {
  if (state.activeWidgetInstance?.destroy) {
    try {
      state.activeWidgetInstance.destroy();
    } catch {
      // ignore cleanup error
    }
  }
  state.activeWidgetInstance = null;
}

/* ============================================================================
 * 数据加载（API 优先，自动兼容离线与未落盘课次）
 * ============================================================================ */
async function fetchInitialData() {
  try {
    const [coursesRes, stdRes] = await Promise.all([
      fetch('/api/courses').then((r) => r.json()),
      fetch('/api/standards').then((r) => r.json()).catch(() => null),
    ]);
    state.coursesIndex = Array.isArray(coursesRes?.courses) ? coursesRes.courses : [];
    state.standards = stdRes;
  } catch (err) {
    showToast(`无法连接 /api/courses，已启用内置 24 课基线模式：${err.message}`, 'warn');
    state.coursesIndex = BASELINE_LESSONS.map((l) => ({
      id: l.id, no: l.no, exists: false, loaded: false, jsonCount: 0, expectedJsonCount: 10, availableJson: [], availableDocs: [],
    }));
  }

  populateQuickSelect();
  const firstLoaded = state.coursesIndex.find((c) => c.loaded);
  state.selectedId = firstLoaded ? firstLoaded.id : 'E02';
  await loadCourse(state.selectedId, { silentSkipCheck: true });
}

function populateQuickSelect() {
  elQuickSelect.innerHTML = BASELINE_LESSONS.map((b) => {
    const info = state.coursesIndex.find((c) => c.id === b.id);
    const mark = info?.loaded ? '● ' : '○ ';
    return `<option value="${b.id}">${mark}${b.id} ${esc(b.title)} (${b.room})</option>`;
  }).join('');
  elQuickSelect.value = state.selectedId;
}

async function loadCourse(episodeId, opts = {}) {
  const id = String(episodeId || 'E02').toUpperCase();
  const switched = id !== state.selectedId;
  if (switched) {
    dropExpiredQueue(`切换课次 ${state.selectedId} → ${id}`);
  }
  cleanupWidget();

  state.selectedId = id;
  state.openingPage = 1;
  state.activeActIdx = 0;
  state.dialogueCursor = 0;
  state.activeMailIdx = 0;
  state.activeChannelId = null;
  state.deliveredImIds = new Set();
  state.checkedReplyItems = new Set();
  state.checkedCriteria = new Set();
  state.widgetOverrideType = null;
  state.lastEvidence = null;
  state.activeDocKey = 'handbook';

  try {
    const res = await fetch(`/api/course/${id}`);
    state.courseBundle = await res.json();
  } catch {
    state.courseBundle = { ok: false, id, exists: false, loaded: false, data: {}, docs: {}, subdirs: {} };
  }

  // Compute pending queue from im.json if present
  const imMsgs = state.courseBundle?.data?.im?.messages || [];
  state.pendingQueueCount = imMsgs.length;
  state.replyDraft = buildDefaultReplyDraft();

  const meta = getCurrentMeta();
  const prereqs = meta.disk?.prerequisites?.episodes || [];
  const hasMissingPrereq = prereqs.some((p) => !state.visitedEpisodes.has(p));
  state.visitedEpisodes.add(id);

  updateTopbarUi();
  render();

  if (!opts.silentSkipCheck && switched && (hasMissingPrereq || meta.base.no > 1)) {
    openSkipEntryModal();
  }
}

function buildDefaultReplyDraft() {
  const mailData = state.courseBundle?.data?.mail;
  if (mailData?.replyTemplate?.requiredSections?.length) {
    return mailData.replyTemplate.requiredSections.map((s) => `【${s}】\n`).join('\n');
  }
  const base = getBaselineLesson(state.selectedId);
  return `【本课核验结论】\n针对“${base.subject}”，已按 ${base.id} 任务核对关键数据与边界。\n\n【证据与回查结果】\n${base.proof}\n\n【待确认与风险说明】\n${base.deliverable}`;
}

/* ============================================================================
 * 弹窗：跳课前情补充 & 邮件附件预览
 * ============================================================================ */
function openSkipEntryModal() {
  const meta = getCurrentMeta();
  const skip = meta.disk?.skipEntry;
  const prereq = meta.disk?.prerequisites;
  const events = state.courseBundle?.data?.events?.events || [];

  elModalRoot.innerHTML = `
    <div class="modal-backdrop" id="modal-bg">
      <div class="modal-card">
        <div class="card-header">
          <h3 class="card-title">⏭ 教师跳课前情补充 · ${esc(meta.id)} ${esc(meta.title)}</h3>
          <button class="btn btn-sm" id="modal-close">✕ 关闭</button>
        </div>
        <div style="margin-bottom:10px;">
          <span class="badge badge-green">支持任意课次独立进入</span>
          <span class="badge badge-blue">前置课次：${esc(prereq?.episodes?.length ? prereq.episodes.join('、') : '无硬性前置')}</span>
        </div>
        <div class="card" style="background:var(--primary-soft);border-color:#bfdbfe;">
          <strong>前情提要（可直接口述给班级）：</strong>
          <p style="margin:6px 0 0;">${esc(skip?.recapSummary || meta.base.story)}</p>
          ${prereq?.skipEntryNotice ? `<div style="margin-top:6px;font-size:12.5px;color:var(--text-muted);">说明：${esc(prereq.skipEntryNotice)}</div>` : ''}
        </div>
        ${skip?.injectedArtifacts?.length ? `
          <div style="margin-bottom:10px;">
            <strong>系统自动注入的起始工件/数据快照：</strong>
            <ul style="margin:6px 0 0;padding-left:20px;">
              ${skip.injectedArtifacts.map((a) => `<li>${esc(a)}</li>`).join('')}
            </ul>
          </div>
        ` : ''}
        ${events.length ? `
          <div style="margin-top:10px;">
            <strong>事件跳课兼容策略（来自 events.json）：</strong>
            ${events.map((e) => `
              <div style="padding:8px 10px;border:1px solid var(--border);border-radius:7px;margin-top:6px;font-size:12.5px;">
                <div><strong>${esc(e.eventId)} · ${esc(e.title)}</strong></div>
                <div>跳课注入背景：${esc(e.skipModeFallback?.injectedContext || '')}</div>
                ${e.skipModeFallback?.suppressJokesOrCallbacks?.length ? `<div style="color:var(--warn);">跳过前课时自动屏蔽未发生梗：${esc(e.skipModeFallback.suppressJokesOrCallbacks.join('；'))}</div>` : ''}
              </div>
            `).join('')}
          </div>
        ` : ''}
        <div style="margin-top:14px;display:flex;justify-content:flex-end;gap:8px;">
          <button class="btn btn-primary" id="modal-ok">✓ 确认前情并进入本课</button>
        </div>
      </div>
    </div>
  `;
  const close = () => { elModalRoot.innerHTML = ''; };
  document.getElementById('modal-close').addEventListener('click', close);
  document.getElementById('modal-ok').addEventListener('click', close);
  document.getElementById('modal-bg').addEventListener('click', (ev) => {
    if (ev.target.id === 'modal-bg') close();
  });
}

async function openAttachmentModal(att) {
  let fileContent = null;
  let resolvedPath = null;
  if (att.relativePath) {
    const cleanRel = att.relativePath.replace(/^\.\//, '');
    const candidate = cleanRel.startsWith('courses/') ? cleanRel : `courses/${state.selectedId}/${cleanRel}`;
    resolvedPath = candidate;
    try {
      const resp = await fetch(`/api/file?path=${encodeURIComponent(candidate)}`);
      if (resp.ok) {
        fileContent = await resp.text();
      }
    } catch {
      fileContent = null;
    }
  }

  elModalRoot.innerHTML = `
    <div class="modal-backdrop" id="modal-bg">
      <div class="modal-card">
        <div class="card-header">
          <h3 class="card-title">📎 附件预览 · ${esc(att.name)}</h3>
          <button class="btn btn-sm" id="modal-close">✕ 关闭</button>
        </div>
        <div class="tag-row" style="margin-bottom:10px;">
          <span class="badge badge-blue">类型：${esc(att.fileType || 'document')}</span>
          ${resolvedPath ? `<span class="badge badge-gray">相对路径：${esc(resolvedPath)}</span>` : ''}
        </div>
        <p style="margin:0 0 10px;"><strong>附件摘要：</strong>${esc(att.summary || '无摘要说明')}</p>
        ${fileContent !== null
          ? `<pre class="md-preview">${esc(fileContent)}</pre>`
          : `<div style="padding:10px;border-radius:7px;background:var(--warn-soft);border:1px solid #fde68a;font-size:13px;">当前仅展示附件摘要说明（若课程包已落盘该相对路径文件，系统会自动读取正文）。</div>`}
      </div>
    </div>
  `;
  const close = () => { elModalRoot.innerHTML = ''; };
  document.getElementById('modal-close').addEventListener('click', close);
  document.getElementById('modal-bg').addEventListener('click', (ev) => {
    if (ev.target.id === 'modal-bg') close();
  });
}

function getAllGeneratedArtworks() {
  const byEp = { ...GENERATED_ARTWORKS };
  const manifestList = state.standards?.manifests?.artGenerated || [];
  for (const item of manifestList) {
    if (!item?.name || !/\.(png|jpe?g|webp)$/i.test(item.name)) continue;
    const m = item.name.match(/^(e\d{2})_/i);
    if (!m) continue;
    const ep = m[1].toUpperCase();
    const url = `/${item.path.replace(/^\/+/, '')}`;
    if (byEp[ep]) {
      byEp[ep] = { ...byEp[ep], url, size: item.size };
    } else {
      const b = getBaselineLesson(ep);
      byEp[ep] = { episode: ep, filename: item.name, url, size: item.size, title: `${ep} · ${b.subject}`, caption: b.title };
    }
  }
  return Object.values(byEp).sort((a, b) => a.episode.localeCompare(b.episode));
}

function getArtworkForEpisode(episodeId) {
  const ep = String(episodeId || '').toUpperCase();
  return getAllGeneratedArtworks().find((a) => a.episode === ep) || null;
}

function openArtworkLightbox(art) {
  elModalRoot.innerHTML = `
    <div class="modal-backdrop" id="modal-bg">
      <div class="modal-card" style="max-width:1080px;">
        <div class="card-header">
          <h3 class="card-title">🎨 ${esc(art.title)}</h3>
          <button class="btn btn-sm" id="modal-close">✕ 关闭</button>
        </div>
        <img src="${esc(art.url)}" alt="${esc(art.title)}" style="width:100%;border-radius:8px;display:block;border:1px solid var(--border);" />
        <div style="margin-top:10px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;font-size:13px;color:var(--text-muted);">
          <span>${esc(art.caption || '')} · <code>${esc(art.url)}</code></span>
          <div class="control-group">
            <button class="btn btn-sm btn-primary" id="lb-goto-ep">▶ 进入 ${esc(art.episode)} 两页开场</button>
            <button class="btn btn-sm" id="lb-back-gallery">← 返回原画画廊</button>
          </div>
        </div>
      </div>
    </div>
  `;
  const close = () => { elModalRoot.innerHTML = ''; };
  document.getElementById('modal-close').addEventListener('click', close);
  document.getElementById('modal-bg').addEventListener('click', (ev) => { if (ev.target.id === 'modal-bg') close(); });
  document.getElementById('lb-back-gallery').addEventListener('click', openArtGalleryModal);
  document.getElementById('lb-goto-ep').addEventListener('click', async () => {
    close();
    state.tab = 'opening';
    await loadCourse(art.episode);
  });
}

function openArtGalleryModal() {
  const arts = getAllGeneratedArtworks();
  elModalRoot.innerHTML = `
    <div class="modal-backdrop" id="modal-bg">
      <div class="modal-card" style="max-width:1060px;">
        <div class="card-header">
          <div>
            <h3 class="card-title">🎨 湘农鲜达 · 全学期专属 16:9 原画画廊（共 ${arts.length} 张）</h3>
            <div style="font-size:12px;color:var(--text-muted);">直接加载自 <code>art/generated/*.png</code>，点击任意原画可大图验收或一键跳转对应课次两页开场。</div>
          </div>
          <button class="btn btn-sm" id="modal-close">✕ 关闭</button>
        </div>
        <div class="art-gallery-grid">
          ${arts.map((art, idx) => `
            <div class="art-gallery-card">
              <img src="${esc(art.url)}" alt="${esc(art.title)}" loading="lazy" data-art-zoom="${idx}" />
              <div class="art-gallery-meta">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                  <strong>${esc(art.title)}</strong>
                  <span class="badge badge-blue">${esc(art.episode)}</span>
                </div>
                <div style="font-size:12px;color:var(--text-muted);">${esc(art.caption || '')}</div>
                <div class="tag-row" style="margin-top:4px;">
                  <button class="btn btn-sm" data-art-zoom="${idx}">🔍 大图验收</button>
                  <button class="btn btn-sm btn-primary" data-art-open="${esc(art.episode)}">▶ 进入开场</button>
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    </div>
  `;
  const close = () => { elModalRoot.innerHTML = ''; };
  document.getElementById('modal-close').addEventListener('click', close);
  document.getElementById('modal-bg').addEventListener('click', (ev) => { if (ev.target.id === 'modal-bg') close(); });
  elModalRoot.querySelectorAll('[data-art-zoom]').forEach((el) => {
    el.addEventListener('click', () => openArtworkLightbox(arts[Number(el.dataset.artZoom)]));
  });
  elModalRoot.querySelectorAll('[data-art-open]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      close();
      state.tab = 'opening';
      await loadCourse(btn.dataset.artOpen);
    });
  });
}

/* ============================================================================
 * 视图 1：全学期 24 课总览面板
 * ============================================================================ */
function renderOverview() {
  const loadedCount = state.coursesIndex.filter((c) => c.loaded).length;
  const classroomCount = BASELINE_LESSONS.filter((l) => l.room === '教室').length;
  const labCount = BASELINE_LESSONS.filter((l) => l.room === '机房').length;
  const schemaReady = Boolean(state.standards?.courseSchema && state.standards?.commonIds);
  const allArtworks = getAllGeneratedArtworks();

  const filtered = BASELINE_LESSONS.filter((b) => {
    const info = state.coursesIndex.find((c) => c.id === b.id);
    if (state.filterStage !== 'all' && b.stage !== state.filterStage) return false;
    if (state.filterTicket !== 'all' && !b.tickets.includes(state.filterTicket)) return false;
    if (state.filterRoom !== 'all' && b.room !== state.filterRoom) return false;
    if (state.filterLoad === 'loaded' && !info?.loaded) return false;
    if (state.filterLoad === 'baseline' && info?.loaded) return false;
    if (state.filterLoad === 'artwork' && !getArtworkForEpisode(b.id)) return false;
    if (state.filterQuery.trim()) {
      const q = state.filterQuery.trim().toLowerCase();
      const hay = `${b.id} ${b.title} ${b.subject} ${b.knowledge} ${b.tickets.join(' ')} ${b.story}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  elRoot.innerHTML = `
    <div class="stats-strip">
      <div class="stat-box"><div class="stat-val">${loadedCount} / 24</div><div class="stat-label">已落盘实盘课程包 (courses/E##)</div></div>
      <div class="stat-box"><div class="stat-val">48 学时</div><div class="stat-label">24 课（${classroomCount} 教室 + ${labCount} 机房）</div></div>
      <div class="stat-box"><div class="stat-val">175 个</div><div class="stat-label">知识点精确覆盖（K001–K175）</div></div>
      <div class="stat-box" style="cursor:pointer;" id="stat-open-gallery"><div class="stat-val" style="color:var(--accent);">${allArtworks.length} 张 16:9</div><div class="stat-label">专属国漫原画（点击打开画廊）</div></div>
      <div class="stat-box"><div class="stat-val" style="color:${schemaReady ? 'var(--success)' : 'var(--warn)'};">${schemaReady ? '已对齐' : '基线'}</div><div class="stat-label">COMMON_IDS &amp; Schema v1.0</div></div>
    </div>

    <div class="card">
      <div class="filter-bar">
        <select id="f-stage">
          <option value="all">全部 6 阶段</option>
          ${STAGES.map((s) => `<option value="${s.id}" ${state.filterStage === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
        </select>
        <select id="f-ticket">
          <option value="all">全部 10 工单</option>
          ${TICKETS.map((t) => `<option value="${t.id}" ${state.filterTicket === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}
        </select>
        <select id="f-room">
          <option value="all">全部场地（教室+机房）</option>
          <option value="教室" ${state.filterRoom === '教室' ? 'selected' : ''}>教室（8 课）</option>
          <option value="机房" ${state.filterRoom === '机房' ? 'selected' : ''}>机房（16 课）</option>
        </select>
        <select id="f-load">
          <option value="all">全部状态</option>
          <option value="loaded" ${state.filterLoad === 'loaded' ? 'selected' : ''}>仅看已落盘实盘包</option>
          <option value="artwork" ${state.filterLoad === 'artwork' ? 'selected' : ''}>仅看含专属原画 (${allArtworks.length}课)</option>
          <option value="baseline" ${state.filterLoad === 'baseline' ? 'selected' : ''}>仅看未落盘基线</option>
        </select>
        <input id="f-query" type="search" placeholder="搜索课次 / 课题 / K号 / 剧情关键词…" value="${esc(state.filterQuery)}" style="min-width:200px;flex:1;" />
        <button id="f-toggle-art" class="btn btn-sm ${state.showCardArtworks ? 'btn-accent' : ''}" type="button">${state.showCardArtworks ? '🖼 隐藏卡片原画' : '🖼 显示卡片原画'}</button>
        <button id="f-open-gallery" class="btn btn-sm btn-primary" type="button">🎨 原画画廊 (${allArtworks.length})</button>
        <button id="f-reset" class="btn btn-sm" type="button">清空筛选</button>
      </div>

      <div style="font-size:12.5px;color:var(--text-muted);margin-bottom:10px;">
        当前筛选命中 <strong>${filtered.length}</strong> / 24 课。点击任意课程卡片即可加载并进入两页动态开场（或直接点“特色互动”直达交互实验台）。
      </div>

      <div class="course-grid">
        ${filtered.map((b) => {
          const info = state.coursesIndex.find((c) => c.id === b.id);
          const loaded = Boolean(info?.loaded);
          const hasSpecialWidget = WIDGET_EPISODES.has(b.id);
          const art = getArtworkForEpisode(b.id);
          const kText = info?.lesson?.knowledgePoints?.length
            ? `${info.lesson.knowledgePoints[0]}…(${info.lesson.knowledgePoints.length}个K号)`
            : b.knowledge;
          return `
            <div class="course-card ${loaded ? 'loaded' : 'baseline-only'} ${state.selectedId === b.id ? 'selected' : ''}" data-open-course="${b.id}">
              ${state.showCardArtworks && art ? `
                <div class="course-art-thumb">
                  <img src="${esc(art.url)}" alt="${esc(art.title)}" loading="lazy" onerror="this.parentElement.style.display='none'" />
                  <span class="course-art-pill">🎨 专属 16:9 原画</span>
                </div>
              ` : ''}
              <div class="course-card-top">
                <div>
                  <span class="course-id">${b.id}</span>
                  <span style="font-weight:700;margin-left:6px;">${esc(info?.lesson?.title || b.title)}</span>
                </div>
                <span class="badge ${loaded ? 'badge-green' : 'badge-gray'}">${loaded ? `实盘 ${info.jsonCount}/${info.expectedJsonCount}` : '基线预览'}</span>
              </div>
              <div class="course-subject">“${esc(info?.lesson?.storyTitle || b.subject)}”</div>
              <p class="course-desc">${esc(b.goal)}</p>
              <div class="tag-row">
                <span class="badge badge-blue">${esc(b.tickets.join(' / '))}</span>
                <span class="badge ${b.room === '机房' ? 'badge-teal' : 'badge-purple'}">${esc(b.room)} · ${esc(b.format)}</span>
                <span class="badge badge-gray">${esc(kText)}</span>
                ${hasSpecialWidget ? '<span class="badge badge-amber">★ 专用互动</span>' : ''}
                ${art ? '<span class="badge badge-teal">🎨 专属原画</span>' : ''}
                ${info?.coordinationStatus ? `<span class="badge badge-gray">${esc(info.coordinationStatus)}</span>` : ''}
              </div>
              <div class="tag-row" style="margin-top:auto;padding-top:6px;border-top:1px solid var(--border);">
                <button class="btn btn-sm btn-primary" data-goto="${b.id}|opening" type="button">两页开场</button>
                <button class="btn btn-sm" data-goto="${b.id}|story" type="button">剧情对话</button>
                <button class="btn btn-sm btn-accent" data-goto="${b.id}|widget" type="button">特色互动</button>
                <button class="btn btn-sm" data-goto="${b.id}|ops" type="button">90分走课</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;

  document.getElementById('stat-open-gallery').addEventListener('click', openArtGalleryModal);
  document.getElementById('f-open-gallery').addEventListener('click', openArtGalleryModal);
  document.getElementById('f-toggle-art').addEventListener('click', () => { state.showCardArtworks = !state.showCardArtworks; renderOverview(); });
  document.getElementById('f-stage').addEventListener('change', (e) => { state.filterStage = e.target.value; renderOverview(); });
  document.getElementById('f-ticket').addEventListener('change', (e) => { state.filterTicket = e.target.value; renderOverview(); });
  document.getElementById('f-room').addEventListener('change', (e) => { state.filterRoom = e.target.value; renderOverview(); });
  document.getElementById('f-load').addEventListener('change', (e) => { state.filterLoad = e.target.value; renderOverview(); });
  document.getElementById('f-query').addEventListener('input', (e) => { state.filterQuery = e.target.value; renderOverview(); });
  document.getElementById('f-reset').addEventListener('click', () => {
    state.filterStage = 'all'; state.filterTicket = 'all'; state.filterRoom = 'all'; state.filterLoad = 'all'; state.filterQuery = '';
    renderOverview();
  });

  elRoot.querySelectorAll('[data-goto]').forEach((btn) => {
    btn.addEventListener('click', async (ev) => {
      ev.stopPropagation();
      const [id, tab] = btn.dataset.goto.split('|');
      state.tab = tab;
      await loadCourse(id);
    });
  });

  elRoot.querySelectorAll('[data-open-course]').forEach((card) => {
    card.addEventListener('click', async () => {
      state.tab = 'opening';
      await loadCourse(card.dataset.openCourse);
    });
  });
}

/* ============================================================================
 * 视图 2：两页动态开场播放器（支持键盘 ← / → 翻页）
 * ============================================================================ */
function renderOpening() {
  const meta = getCurrentMeta();
  const story = state.courseBundle?.data?.story;
  const objectives = state.courseBundle?.data?.objectives;

  const p1 = story?.opening?.page1 || {
    title: meta.storyTitle,
    episodeBadge: `${meta.id} · ${meta.tickets.join('/')} · ${meta.room}`,
    sceneSummary: meta.base.story,
    hookQuestion: meta.base.prediction || meta.base.recap,
    speakers: meta.roles,
    animationBeats: ['镜头推入星火数科研发一组工位', `展示本课任务：${meta.base.task}`, '定格悬念问题，等待教师提问全班'],
  };

  const objBullets = story?.opening?.page2?.objectiveBullets
    || (objectives?.objectives || []).map((o) => `${o.title}：${o.measurableAction}`)
    || [meta.base.goal, `实操验证：${meta.base.action}`, `证据交付：${meta.base.deliverable}`];

  const p2 = story?.opening?.page2 || {
    title: `${meta.id} 可检验学习目标`,
    coreBusinessProblem: meta.base.task,
    objectiveBullets: objBullets,
    keyKPoints: meta.knowledgeList,
    previewArtifacts: [meta.base.deliverable],
    readyCta: '进入本课剧情与实验工作台',
  };

  const isP1 = state.openingPage === 1;
  const heroRole = getRoleInfo(state.hero);
  const epArt = getArtworkForEpisode(meta.id);

  elRoot.innerHTML = `
    <div class="widget-toolbar">
      <div>
        <strong>两页动态开场播放器</strong>
        <span class="badge ${meta.loaded ? 'badge-green' : 'badge-gray'}">${meta.loaded ? '数据源：courses/' + meta.id + '/story.json' : '数据源：全学期基线'}</span>
        <span class="badge badge-blue">当前视角：${esc(heroRole.name)}（${esc(heroRole.seat)}座）</span>
        ${epArt ? '<span class="badge badge-teal">🎨 已装载专属 16:9 原画</span>' : '<span class="badge badge-gray">优雅降级：标准舞台封面</span>'}
        <span class="badge badge-gray">快捷键：← / → 翻页</span>
      </div>
      <div class="control-group">
        <button class="btn btn-sm ${isP1 ? 'btn-primary' : ''}" data-op="1">第 1 页 · 情境封面引入</button>
        <button class="btn btn-sm ${!isP1 ? 'btn-primary' : ''}" data-op="2">第 2 页 · 可检验学习目标</button>
      </div>
    </div>

    <div class="opening-stage ${isP1 ? 'page-1' : 'page-2'}">
      ${isP1 ? `
        <div class="${epArt ? 'opening-hero-grid' : ''}">
          <div>
            <span class="opening-badge">🎬 ${esc(p1.episodeBadge || meta.id)}</span>
            <h1 class="opening-h1">${esc(p1.title)}</h1>
            <div style="font-size:16px;color:#cbd5e1;max-width:860px;line-height:1.7;">${esc(p1.sceneSummary)}</div>
            <div class="opening-hook">❓ 开场悬念：${esc(p1.hookQuestion)}</div>
            ${p1.animationBeats?.length ? `
              <div style="margin-top:14px;">
                <div style="font-size:12px;color:#94a3b8;margin-bottom:6px;">开场镜头节奏：</div>
                <div class="tag-row">
                  ${p1.animationBeats.map((beat, idx) => `<span class="badge" style="background:rgba(255,255,255,0.12);color:#f8fafc;border-color:rgba(255,255,255,0.2);">${idx + 1}. ${esc(beat)}</span>`).join('')}
                </div>
              </div>
            ` : ''}
          </div>
          ${epArt ? `
            <div class="opening-art-frame" id="opening-art-zoom" title="点击放大查看全尺寸 16:9 原画">
              <img src="${esc(epArt.url)}" alt="${esc(epArt.title)}" onerror="this.parentElement.style.display='none'" />
              <div class="opening-art-caption">
                <span>🎨 ${esc(epArt.title)}</span>
                <span>点击放大 🔍</span>
              </div>
            </div>
          ` : ''}
        </div>
        <div class="opening-footer">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span style="font-size:12px;color:#94a3b8;">出场角色：</span>
            ${(p1.speakers || meta.roles).map((rid) => {
              const r = getRoleInfo(rid);
              return `<span class="badge" style="background:${r.color};color:#fff;">${esc(r.name)}（${esc(r.title)}）</span>`;
            }).join('')}
          </div>
          <button class="btn btn-primary" data-op="2">下一页：查看学习目标 →</button>
        </div>
      ` : `
        <div>
          <span class="opening-badge">🎯 第 2 页 · 本课学习目标与 K 号</span>
          <h1 class="opening-h1">${esc(p2.title)}</h1>
          <div class="opening-hook" style="border-left-color:#38bdf8;background:rgba(56,189,248,0.14);">
            📋 核心业务问题：${esc(p2.coreBusinessProblem)}
          </div>
          <ul class="opening-bullets">
            ${(p2.objectiveBullets || objBullets).map((b, idx) => `<li><strong>目标 ${idx + 1}：</strong>${esc(b)}</li>`).join('')}
          </ul>
          <div class="tag-row" style="margin-top:12px;">
            <span style="font-size:12px;color:#94a3b8;">覆盖知识点：</span>
            ${(p2.keyKPoints || meta.knowledgeList).map((k) => `<span class="badge" style="background:rgba(255,255,255,0.14);color:#e2e8f0;">${esc(k)}</span>`).join('')}
          </div>
        </div>
        <div class="opening-footer">
          <button class="btn" data-op="1">← 返回封面情境</button>
          <div class="control-group">
            <button class="btn btn-accent" id="btn-opening-to-story">▶ 进入剧情与对白工作台</button>
            <button class="btn btn-primary" id="btn-opening-to-widget">🧪 直达本课特色互动</button>
          </div>
        </div>
      `}
    </div>
  `;

  elRoot.querySelectorAll('[data-op]').forEach((b) => {
    b.addEventListener('click', () => { state.openingPage = Number(b.dataset.op); renderOpening(); });
  });
  document.getElementById('opening-art-zoom')?.addEventListener('click', () => {
    if (epArt) openArtworkLightbox(epArt);
  });
  document.getElementById('btn-opening-to-story')?.addEventListener('click', () => {
    state.tab = 'story'; updateTopbarUi(); render();
  });
  document.getElementById('btn-opening-to-widget')?.addEventListener('click', () => {
    state.tab = 'widget'; updateTopbarUi(); render();
  });
}

/* ============================================================================
 * 视图 3：剧情与角色对话工作台（双主角视角 / 分幕 / 不强迫犯错分支 / 提问触发器）
 * ============================================================================ */
function renderStory() {
  const meta = getCurrentMeta();
  const story = state.courseBundle?.data?.story;
  const dialogue = state.courseBundle?.data?.dialogue;

  const acts = story?.acts?.length ? story.acts : [
    {
      actId: 'ACT1', title: '第 1 幕 · 业务急件与悬念提出', sceneType: 'office_chibi', sevenStepStage: 'business_problem',
      summary: meta.base.story, cast: meta.roles,
      plotBeats: [{ beatId: 'B1', action: meta.base.task, teacherStopHere: true, classQuestion: meta.base.prediction }],
      branches: [{
        branchId: 'BR_PROACTIVE', label: '学生提前识破边界风险', condition: '课堂讨论时学生主动指出问题',
        isStudentProactiveCatch: true, outcomeSummary: '导师肯定班级敏锐度，直接转入证据复核与反例对照，绝不强迫学生走弯路。',
      }],
    },
    {
      actId: 'ACT2', title: '第 2 幕 · 实操验证与反例核查', sceneType: 'virtual_pc', sevenStepStage: 'operation',
      summary: meta.base.action, cast: meta.roles,
      plotBeats: [{ beatId: 'B2', action: meta.base.proof, teacherStopHere: true, classQuestion: meta.base.recap }],
      branches: [],
    },
  ];

  const curAct = acts[Math.min(state.activeActIdx, acts.length - 1)];
  const allDialogues = dialogue?.fixedDialogues?.length ? dialogue.fixedDialogues : [
    { id: 'D1', actId: acts[0].actId, speaker: meta.roles[0] || 'zhou', emotion: '焦急', text: `【${meta.id}】${meta.base.subject} ${meta.base.task}` },
    { id: 'D2', actId: acts[0].actId, speaker: state.hero, emotion: '思考', text: `我先按“${meta.base.prediction}”做一次预测，再动手核对证据。` },
    { id: 'D3', actId: acts[acts.length - 1].actId, speaker: 'lu', emotion: '稳重', text: `记住验证铁律：${meta.base.proof}` },
  ];

  const actDialogues = allDialogues.filter((d) => d.actId === curAct.actId);
  const displayDialogues = actDialogues.length ? actDialogues : allDialogues;
  const triggers = dialogue?.teacherPromptTriggers || [
    {
      triggerId: 'TR_DEFAULT_LU', label: '请陆工点拨思路', targetRole: 'lu',
      promptTemplate: `针对“${meta.base.subject}”，请先不要给完整答案，引导全班检查数据证据。`,
      offlineFallbackText: `先别急着下结论，回查一下：${meta.base.recap}`,
    },
    {
      triggerId: 'TR_DEFAULT_SU', label: '请苏瑾提边界反例', targetRole: 'su',
      promptTemplate: '构造一条边界反例，验证当前方案是否真正可靠。',
      offlineFallbackText: `正常样例过了不算完，试一下最容易翻车的边界情况，再核对结果集！`,
    },
  ];

  const heroRule = story?.heroPerspectiveRules
    ? (state.hero === 'chen' ? story.heroPerspectiveRules.chenSelected : story.heroPerspectiveRules.tangSelected)
    : { player: state.hero, deskNeighbor: state.hero === 'chen' ? 'tang' : 'chen', toneNote: '双主角视角可随时互换，犯错归属与核心事实保持固定一致。' };

  elRoot.innerHTML = `
    <div class="widget-toolbar">
      <div>
        <strong>剧情与角色对话工作台 · ${esc(meta.id)}</strong>
        <span class="badge badge-blue">主角视角：${esc(getRoleInfo(state.hero).name)}（邻座：${esc(getRoleInfo(heroRule.deskNeighbor).name)}）</span>
        <span class="badge badge-green">犯错归属固定（不随选角篡改）</span>
        ${state.quietMode ? '<span class="badge badge-amber">🔇 F7 安静模式：已静音语音播报</span>' : ''}
      </div>
      <div class="control-group">
        <button class="btn btn-sm" id="btn-dlg-prev">← 上一句</button>
        <button class="btn btn-sm btn-primary" id="btn-dlg-next">下一句 →</button>
        <button class="btn btn-sm" id="btn-dlg-reset">↺ 重置本幕</button>
      </div>
    </div>

    <div class="grid-sidebar">
      <div>
        <div class="card">
          <h4 class="card-title" style="margin-bottom:8px;">分幕推进（共 ${acts.length} 幕）</h4>
          ${acts.map((a, idx) => `
            <div class="act-item ${idx === state.activeActIdx ? 'active' : ''}" data-act-idx="${idx}">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                <strong>${esc(a.actId)} · ${esc(a.title)}</strong>
              </div>
              <div class="tag-row" style="margin-top:5px;">
                <span class="badge badge-teal">${esc(a.sevenStepStage || 'story')}</span>
                <span class="badge badge-gray">${esc(a.sceneType || 'office')}</span>
              </div>
            </div>
          `).join('')}
        </div>

        <div class="card">
          <h4 class="card-title" style="margin-bottom:6px;">双主角视角说明</h4>
          <div style="font-size:12.5px;color:var(--text-muted);">${esc(heroRule.toneNote || '')}</div>
        </div>
      </div>

      <div>
        <div class="card">
          <div class="card-header">
            <h4 class="card-title">${esc(curAct.actId)} · ${esc(curAct.title)}</h4>
            <div class="tag-row">
              ${(curAct.cast || []).map((rid) => {
                const r = getRoleInfo(rid);
                return `<span class="badge" style="background:${r.color};color:#fff;">${esc(r.name)}</span>`;
              }).join('')}
            </div>
          </div>
          <p style="margin:0 0 10px;">${esc(curAct.summary || '')}</p>

          ${(curAct.plotBeats || []).map((b) => `
            <div style="padding:8px 10px;border-radius:7px;background:var(--surface-alt);border:1px solid var(--border);margin-bottom:6px;font-size:13px;">
              <strong>[${esc(b.beatId)}]</strong> ${esc(b.action)}
              ${b.teacherStopHere ? `<div style="margin-top:4px;color:var(--warn);font-weight:600;">✋ 教师停顿提问位：${esc(b.classQuestion || '此处暂停由全班讨论')}</div>` : ''}
            </div>
          `).join('')}

          ${(curAct.branches || []).map((br) => `
            <div class="branch-box ${br.isStudentProactiveCatch ? 'proactive' : ''}">
              <div>
                <strong>${br.isStudentProactiveCatch ? '🌟 不强迫犯错分支（学生提前识破）：' : '↳ 剧情分支：'}${esc(br.label)}</strong>
              </div>
              <div style="font-size:12.5px;color:var(--text-muted);margin-top:3px;">触发条件：${esc(br.condition)}</div>
              <div style="font-size:13px;margin-top:3px;">承接结果：${esc(br.outcomeSummary)}</div>
            </div>
          `).join('')}
        </div>

        <div class="card">
          <div class="card-header">
            <h4 class="card-title">固定对白播放器（${Math.min(state.dialogueCursor + 1, displayDialogues.length)} / ${displayDialogues.length}）</h4>
            <span class="badge badge-gray">仅在非安静模式展示语音口语稿</span>
          </div>
          ${displayDialogues.map((d, idx) => {
            const r = getRoleInfo(d.speaker);
            const text = getEffectiveHeroText(d, 'text');
            const isActive = idx === state.dialogueCursor;
            return `
              <div class="dialogue-line ${isActive ? 'active-line' : ''}" data-dlg-idx="${idx}" style="cursor:pointer;">
                <div class="avatar" style="background:${r.color};">${esc(r.badge)}</div>
                <div style="flex:1;">
                  <div class="dialogue-meta">
                    <strong>${esc(r.name)}</strong>
                    <span class="badge badge-gray">${esc(r.title)}</span>
                    ${d.emotion ? `<span class="badge badge-purple">${esc(d.emotion)}</span>` : ''}
                    ${d.pauseAfter ? '<span class="badge badge-amber">⏸ 句末停顿</span>' : ''}
                  </div>
                  <div>${esc(text)}</div>
                  ${d.spokenText && !state.quietMode ? `<div class="spoken-note">🔊 百炼口语稿（离线仅字幕/已有音轨）：${esc(d.spokenText)}</div>` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <div class="card">
          <div class="card-header">
            <h4 class="card-title">教师主动提问触发演示（离线保底 + 三级提示阶梯）</h4>
            <div class="control-group">
              <span style="font-size:12px;color:var(--text-muted);">提示级别：</span>
              ${[1, 2, 3].map((lv) => `<button class="btn btn-sm ${state.hintLevel === lv ? 'btn-primary' : ''}" data-hint-lv="${lv}">Lv${lv}</button>`).join('')}
            </div>
          </div>
          <div class="tag-row" style="margin-bottom:10px;">
            ${triggers.map((t, idx) => {
              const r = getRoleInfo(t.targetRole);
              return `<button class="btn btn-sm" data-trigger-idx="${idx}">💬 ${esc(t.label)}（${esc(r.name)}）</button>`;
            }).join('')}
          </div>
          ${state.activeTriggerReply ? `
            <div style="padding:12px;border-radius:8px;background:var(--accent-soft);border:1px solid #99f6e4;">
              <div><strong>${esc(getRoleInfo(state.activeTriggerReply.targetRole).name)} 响应（Lv${state.hintLevel} · 离线保底模式）：</strong></div>
              <div style="margin-top:6px;">${esc(state.activeTriggerReply.replyText)}</div>
              <div style="margin-top:6px;font-size:12px;color:var(--text-muted);">触发提示词模板：${esc(state.activeTriggerReply.promptTemplate)}</div>
            </div>
          ` : '<div style="font-size:12.5px;color:var(--text-muted);">点击上方任意触发按钮，模拟课堂教师点名导师/测试/产品角色即时回应（不依赖外网，过期可一键丢弃）。</div>'}
        </div>

        ${state.viewMode === 'teacher' && dialogue?.aiRoleBoundaries?.length ? `
          <div class="card" style="border-left:4px solid #d97706;">
            <div class="card-header">
              <h4 class="card-title">🔒 教师专用 · AI 角色知识视野与边界禁区</h4>
              <span class="badge badge-amber">学生视图已自动隐藏</span>
            </div>
            ${dialogue.aiRoleBoundaries.map((b) => `
              <div style="padding:8px 10px;border:1px solid var(--border);border-radius:7px;margin-bottom:8px;font-size:12.5px;">
                <strong>${esc(getRoleInfo(b.roleId).name)}</strong> — 关注焦点：${esc(b.allowedFocus)}
                <div>✅ 本课已知：${esc((b.knowsInThisEpisode || []).join('；'))}</div>
                <div>🚫 尚未发生/不可剧透：${esc((b.doesNotKnowYet || []).join('；'))}</div>
                <div style="color:var(--danger);">⛔ 严禁越界：${esc((b.forbiddenActions || []).join('；'))}</div>
                <div style="color:var(--primary);">🪜 三级提示阶梯：${(b.hintLadder || []).map((h, i) => `[L${i + 1}] ${esc(h)}`).join(' → ')}</div>
              </div>
            `).join('')}
          </div>
        ` : ''}
      </div>
    </div>
  `;

  elRoot.querySelectorAll('[data-act-idx]').forEach((el) => {
    el.addEventListener('click', () => {
      state.activeActIdx = Number(el.dataset.actIdx);
      state.dialogueCursor = 0;
      renderStory();
    });
  });
  elRoot.querySelectorAll('[data-dlg-idx]').forEach((el) => {
    el.addEventListener('click', () => { state.dialogueCursor = Number(el.dataset.dlgIdx); renderStory(); });
  });
  document.getElementById('btn-dlg-prev')?.addEventListener('click', () => {
    if (state.dialogueCursor > 0) { state.dialogueCursor -= 1; renderStory(); }
  });
  document.getElementById('btn-dlg-next')?.addEventListener('click', () => {
    if (state.dialogueCursor < displayDialogues.length - 1) { state.dialogueCursor += 1; renderStory(); }
  });
  document.getElementById('btn-dlg-reset')?.addEventListener('click', () => {
    state.dialogueCursor = 0;
    dropExpiredQueue('重置本幕对白');
    renderStory();
  });
  elRoot.querySelectorAll('[data-hint-lv]').forEach((b) => {
    b.addEventListener('click', () => { state.hintLevel = Number(b.dataset.hintLv); renderStory(); });
  });
  elRoot.querySelectorAll('[data-trigger-idx]').forEach((b) => {
    b.addEventListener('click', () => {
      const tr = triggers[Number(b.dataset.triggerIdx)];
      const boundary = (dialogue?.aiRoleBoundaries || []).find((x) => x.roleId === tr.targetRole);
      const ladderHint = boundary?.hintLadder?.[state.hintLevel - 1];
      state.activeTriggerReply = {
        ...tr,
        replyText: ladderHint ? `${tr.offlineFallbackText}（Lv${state.hintLevel} 追问：${ladderHint}）` : tr.offlineFallbackText,
      };
      renderStory();
    });
  });
}

/* ============================================================================
 * 视图 4：星火邮箱 & 星火 IM 交互面板
 * ============================================================================ */
function renderComms() {
  const meta = getCurrentMeta();
  const mailData = state.courseBundle?.data?.mail;
  const imData = state.courseBundle?.data?.im;

  const inbox = mailData?.inbox?.length ? mailData.inbox : [
    {
      mailId: `MAIL_${meta.id}_01`, from: meta.roles[0] || 'zhou', to: ['陈一航', '唐悦'],
      subject: `【急件】${meta.base.subject}`, timestamp: '09:05', priority: 'urgent',
      body: `各位同事：\n\n${meta.base.task}\n\n请核对证据后回复本邮件：${meta.base.deliverable}`,
      attachments: [{ id: 'ATT_01', name: `${meta.id}_业务背景摘要.txt`, fileType: 'text', summary: meta.base.proof }],
    },
  ];
  const curMail = inbox[Math.min(state.activeMailIdx, inbox.length - 1)];
  const replyTpl = mailData?.replyTemplate || {
    to: ['周明', '许岚'],
    subjectTemplate: `Re: ${curMail.subject}`,
    requiredSections: ['核验结论', '回查证据', '待确认风险'],
    acceptanceChecks: ['写清可证明的事实与数据依据', '单列未验证或需业务方确认项'],
  };
  const openItems = mailData?.openItemsTracking || [
    { itemId: 'OI_01', description: meta.base.deliverable, owner: '实习生小组', status: '待确认', nextStep: '完成本课实操并提交回信' },
  ];

  const channels = imData?.channels?.length ? imData.channels : [
    { channelId: 'CH_PROJ', type: 'project_group', name: '湘农鲜达研发一组群', members: ['xu', 'lu', 'su', 'chen', 'tang'] },
    { channelId: 'CH_DM', type: 'dm', name: '邻座私聊', members: ['chen', 'tang'] },
  ];
  if (!state.activeChannelId || !channels.some((c) => c.channelId === state.activeChannelId)) {
    state.activeChannelId = channels[0].channelId;
  }
  const allImMsgs = imData?.messages?.length ? imData.messages : [
    {
      msgId: 'IM_01', channelId: channels[0].channelId, sender: 'zhou', order: 1,
      triggerCondition: '开场读完邮件后', text: `刚把“${meta.base.subject}”发邮箱了，大家先看一眼！`,
      interruptible: true, expirePolicy: { dropOnLessonSwitch: true, dropOnRerun: true, dropOnReset: true },
    },
    {
      msgId: 'IM_02', channelId: channels[1]?.channelId || channels[0].channelId, sender: state.hero === 'chen' ? 'tang' : 'chen', order: 2,
      triggerCondition: '实操对比阶段', text: `别急着发回信，先按“${meta.base.proof}”再查一遍！`,
      interruptible: true, expirePolicy: { dropOnLessonSwitch: true, dropOnRerun: true, dropOnReset: true },
    },
  ];
  const chanMsgs = allImMsgs.filter((m) => m.channelId === state.activeChannelId);
  const visibleChanMsgs = chanMsgs.filter((m) => state.deliveredImIds.has(m.msgId));
  const undeliveredCount = allImMsgs.filter((m) => !state.deliveredImIds.has(m.msgId)).length;
  state.pendingQueueCount = undeliveredCount;

  const missingSections = (replyTpl.requiredSections || []).filter((sec) => !state.replyDraft.includes(sec));

  elRoot.innerHTML = `
    <div class="grid-2">
      <!-- 星火邮箱 -->
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">📧 星火邮箱 · ${esc(meta.id)}</h3>
          <span class="badge ${mailData ? 'badge-green' : 'badge-gray'}">${mailData ? 'mail.json 实盘' : '基线样例'}</span>
        </div>

        <div class="tag-row" style="margin-bottom:10px;">
          ${inbox.map((m, idx) => `
            <button class="btn btn-sm ${idx === state.activeMailIdx ? 'btn-primary' : ''}" data-mail-idx="${idx}">
              ${m.priority === 'urgent' ? '🔴 ' : ''}${esc(m.subject)}
            </button>
          `).join('')}
        </div>

        <div style="font-size:12.5px;color:var(--text-muted);margin-bottom:8px;">
          <strong>发件人：</strong>${esc(getRoleInfo(curMail.from).name)} ｜
          <strong>收件人：</strong>${esc((curMail.to || []).join('、'))} ｜
          <strong>时间：</strong>${esc(curMail.timestamp || '')}
          ${curMail.triggerCondition ? `｜ <strong>触发：</strong>${esc(curMail.triggerCondition)}` : ''}
        </div>
        <div class="mail-body">${esc(curMail.body)}</div>

        ${(curMail.attachments || []).length ? `
          <div style="margin-top:10px;">
            <strong style="font-size:12.5px;">邮件附件（点击打开预览）：</strong>
            <div>
              ${curMail.attachments.map((att, aIdx) => `
                <button class="attach-chip" data-att-idx="${aIdx}" type="button">📎 ${esc(att.name)} <span class="badge badge-gray">${esc(att.fileType || 'file')}</span></button>
              `).join('')}
            </div>
          </div>
        ` : ''}

        <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border);">
          <h4 class="card-title" style="margin-bottom:6px;">✍ 试写验收回信（主题：${esc(replyTpl.subjectTemplate)}）</h4>
          <textarea id="mail-reply-draft" rows="6" style="width:100%;padding:8px 10px;border:1px solid var(--border-strong);border-radius:7px;">${esc(state.replyDraft)}</textarea>
          <div style="margin-top:8px;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;">
            <span class="badge ${missingSections.length === 0 ? 'badge-green' : 'badge-amber'}">
              ${missingSections.length === 0 ? '✅ 必备栏目齐全' : `尚缺栏目关键词：${esc(missingSections.join('、'))}`}
            </span>
            <button class="btn btn-sm btn-primary" id="btn-validate-reply" type="button">✓ 校验回信草稿</button>
          </div>
          <div style="margin-top:8px;">
            <strong style="font-size:12.5px;">回信验收自检项：</strong>
            ${(replyTpl.acceptanceChecks || []).map((chk, cIdx) => `
              <label style="display:flex;align-items:center;gap:6px;margin-top:4px;font-size:12.5px;cursor:pointer;">
                <input type="checkbox" data-rchk="${cIdx}" ${state.checkedReplyItems.has(cIdx) ? 'checked' : ''} />
                <span>${esc(chk)}</span>
              </label>
            `).join('')}
          </div>
        </div>

        <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--border);">
          <strong style="font-size:12.5px;">未完成与待核实事项跟踪（openItemsTracking）：</strong>
          <table class="data-table">
            <thead><tr><th>事项</th><th>责任方</th><th>状态</th><th>下一步</th></tr></thead>
            <tbody>
              ${openItems.map((oi) => `<tr><td>${esc(oi.description)}</td><td>${esc(oi.owner)}</td><td><span class="badge badge-amber">${esc(oi.status)}</span></td><td>${esc(oi.nextStep)}</td></tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <!-- 星火 IM -->
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">💬 星火 IM · 群聊与私聊触发器</h3>
          <span class="badge ${imData ? 'badge-green' : 'badge-gray'}">${imData ? 'im.json 实盘' : '基线样例'}</span>
        </div>

        <div class="tag-row" style="margin-bottom:10px;">
          ${channels.map((ch) => `
            <button class="btn btn-sm ${ch.channelId === state.activeChannelId ? 'btn-primary' : ''}" data-ch="${esc(ch.channelId)}">
              ${ch.type === 'dm' ? '👤' : '👥'} ${esc(ch.name)}
            </button>
          `).join('')}
        </div>

        <div class="widget-toolbar" style="margin-bottom:10px;">
          <span style="font-size:12.5px;">
            本频道已触发 <strong>${visibleChanMsgs.length} / ${chanMsgs.length}</strong> 条
            ${state.quietMode ? ' · <strong style="color:var(--warn);">🔇 F7安静中（仅静默文字）</strong>' : ''}
          </span>
          <div class="control-group">
            <button class="btn btn-sm btn-accent" id="btn-im-next" type="button">▶ 按触发条件推送下一条</button>
            <button class="btn btn-sm" id="btn-im-all" type="button">全部推送</button>
            <button class="btn btn-sm btn-danger" id="btn-im-drop" type="button">🗑 模拟重跑丢弃过期 IM</button>
          </div>
        </div>

        <div class="im-feed">
          ${visibleChanMsgs.length === 0
            ? '<div style="color:var(--text-muted);text-align:center;margin:auto;">当前频道尚未触发突发消息。点击“按触发条件推送下一条”演示课堂实时 IM！</div>'
            : visibleChanMsgs.map((m) => {
              const r = getRoleInfo(m.sender);
              return `
                <div class="im-bubble">
                  <div class="avatar avatar-sm" style="background:${r.color};">${esc(r.badge)}</div>
                  <div class="im-bubble-content">
                    <div style="font-size:12px;color:var(--text-muted);margin-bottom:3px;">
                      <strong>${esc(r.name)}</strong> · 触发：${esc(m.triggerCondition)}
                      ${m.interruptible ? '<span class="badge badge-teal" style="margin-left:4px;">可打断</span>' : ''}
                    </div>
                    <div>${esc(getEffectiveHeroText(m, 'text'))}</div>
                  </div>
                </div>
              `;
            }).join('')}
        </div>

        <div style="margin-top:12px;">
          <strong style="font-size:12.5px;">本频道待触发消息清单（点击任意一条按条件触发）：</strong>
          <div style="margin-top:6px;display:flex;flex-direction:column;gap:6px;">
            ${chanMsgs.map((m) => {
              const sent = state.deliveredImIds.has(m.msgId);
              return `
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 10px;border:1px solid var(--border);border-radius:7px;font-size:12.5px;">
                  <span>#${m.order} [${esc(getRoleInfo(m.sender).name)}] 触发条件：<strong>${esc(m.triggerCondition)}</strong></span>
                  <button class="btn btn-sm ${sent ? '' : 'btn-primary'}" data-fire-im="${esc(m.msgId)}" ${sent ? 'disabled' : ''}>${sent ? '已送达' : '触发'}</button>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    </div>
  `;

  elRoot.querySelectorAll('[data-mail-idx]').forEach((b) => {
    b.addEventListener('click', () => { state.activeMailIdx = Number(b.dataset.mailIdx); renderComms(); });
  });
  elRoot.querySelectorAll('[data-att-idx]').forEach((b) => {
    b.addEventListener('click', () => {
      const att = (curMail.attachments || [])[Number(b.dataset.attIdx)];
      if (att) openAttachmentModal(att);
    });
  });
  document.getElementById('mail-reply-draft')?.addEventListener('input', (e) => {
    state.replyDraft = e.target.value;
  });
  document.getElementById('btn-validate-reply')?.addEventListener('click', () => {
    const miss = (replyTpl.requiredSections || []).filter((sec) => !state.replyDraft.includes(sec));
    const totalChk = (replyTpl.acceptanceChecks || []).length;
    if (miss.length === 0 && state.checkedReplyItems.size >= totalChk) {
      showToast('✅ 回信验收通过：必备栏目与全部自检项均已核对！', 'success');
    } else {
      showToast(`⚠ 尚有缺项：缺栏目 ${miss.length} 个，已勾自检 ${state.checkedReplyItems.size}/${totalChk} 项。`, 'warn');
    }
    renderComms();
  });
  elRoot.querySelectorAll('[data-rchk]').forEach((cb) => {
    cb.addEventListener('change', () => {
      const i = Number(cb.dataset.rchk);
      if (cb.checked) state.checkedReplyItems.add(i);
      else state.checkedReplyItems.delete(i);
    });
  });

  elRoot.querySelectorAll('[data-ch]').forEach((b) => {
    b.addEventListener('click', () => { state.activeChannelId = b.dataset.ch; renderComms(); });
  });
  elRoot.querySelectorAll('[data-fire-im]').forEach((b) => {
    b.addEventListener('click', () => {
      state.deliveredImIds.add(b.dataset.fireIm);
      updateTopbarUi();
      renderComms();
    });
  });
  document.getElementById('btn-im-next')?.addEventListener('click', () => {
    const next = chanMsgs.find((m) => !state.deliveredImIds.has(m.msgId));
    if (next) {
      state.deliveredImIds.add(next.msgId);
      if (!state.quietMode) showToast(`💬 新消息 [${getRoleInfo(next.sender).name}]：${getEffectiveHeroText(next, 'text').slice(0, 36)}`, 'info');
      renderComms();
      updateTopbarUi();
    } else {
      showToast('当前频道消息已全部推送完毕。', 'info');
    }
  });
  document.getElementById('btn-im-all')?.addEventListener('click', () => {
    chanMsgs.forEach((m) => state.deliveredImIds.add(m.msgId));
    renderComms();
    updateTopbarUi();
  });
  document.getElementById('btn-im-drop')?.addEventListener('click', () => {
    const remaining = allImMsgs.filter((m) => !state.deliveredImIds.has(m.msgId)).length;
    state.deliveredImIds.clear();
    state.pendingQueueCount = remaining;
    dropExpiredQueue('模拟实验重跑/重置（dropOnRerun & dropOnReset）');
    renderComms();
  });
}

/* ============================================================================
 * 视图 5：课内特色交互实验台（9 大专用组件 + 通用 interactions.json 卡片流）
 * ============================================================================ */
function renderWidgetView() {
  cleanupWidget();
  const meta = getCurrentMeta();
  const interactionsData = state.courseBundle?.data?.interactions || null;
  const nativeType = resolveWidgetType(meta.id, interactionsData);
  const activeType = state.widgetOverrideType || nativeType;

  elRoot.innerHTML = `
    <div class="card">
      <div class="card-header">
        <div>
          <h3 class="card-title">🧪 课内特色交互实验台 · ${esc(meta.id)} ${esc(meta.title)}</h3>
          <div style="font-size:12.5px;color:var(--text-muted);margin-top:2px;">
            组件类型：<code>${esc(activeType)}</code> ｜
            数据来源：${interactionsData ? `courses/${meta.id}/interactions.json` : '全学期内置可交互实验引擎'}
          </div>
        </div>
        <div class="control-group">
          <select id="widget-showcase-select" style="padding:5px 8px;border:1px solid var(--border-strong);border-radius:6px;">
            <option value="__native__" ${!state.widgetOverrideType ? 'selected' : ''}>本课默认互动 (${esc(nativeType)})</option>
            <option value="seven_step_card_flow" ${state.widgetOverrideType === 'seven_step_card_flow' ? 'selected' : ''}>通用七步卡片流 (seven_step_card_flow)</option>
            ${WIDGET_CATALOG.map((w) => `<option value="${w.widgetType}" ${state.widgetOverrideType === w.widgetType ? 'selected' : ''}>${esc(w.title)}</option>`).join('')}
          </select>
          <button class="btn btn-sm btn-warn" id="btn-reset-widget" type="button">↺ 重做本实验（复位数据）</button>
        </div>
      </div>

      <div id="widget-mount-point"></div>
    </div>

    <div class="card" style="background:var(--surface-alt);">
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <strong>📊 实时实证快照（供教师验收与复盘记录）</strong>
        <span class="badge badge-teal">零假按钮 · 实时计算</span>
      </div>
      <pre id="evidence-payload-box" class="code-block" style="margin-top:8px;max-height:140px;">${esc(JSON.stringify(state.lastEvidence || { status: '操作上方组件后自动采集实证快照' }, null, 2))}</pre>
    </div>
  `;

  const mountEl = document.getElementById('widget-mount-point');
  const evidenceBox = document.getElementById('evidence-payload-box');
  const ctx = {
    episodeId: meta.id,
    baseline: meta.base,
    interactions: interactionsData,
    onEvidence(payload) {
      state.lastEvidence = { episode: meta.id, timestamp: new Date().toLocaleTimeString(), ...payload };
      if (evidenceBox) evidenceBox.textContent = JSON.stringify(state.lastEvidence, null, 2);
    },
  };

  if (activeType === 'seven_step_card_flow') {
    state.activeWidgetInstance = mountSevenStepCardFlow(mountEl, ctx);
  } else {
    state.activeWidgetInstance = mountWidget(mountEl, activeType, ctx);
  }

  document.getElementById('widget-showcase-select').addEventListener('change', (e) => {
    state.widgetOverrideType = e.target.value === '__native__' ? null : e.target.value;
    renderWidgetView();
  });
  document.getElementById('btn-reset-widget').addEventListener('click', () => {
    state.activeWidgetInstance?.reset?.();
    dropExpiredQueue('教师点击重做本实验');
  });
}

/* ============================================================================
 * 视图 6：值班手册 / 90分钟走课节奏 / 验收状态面板
 * ============================================================================ */
function renderOps() {
  const meta = getCurrentMeta();
  const timeline = state.courseBundle?.data?.timeline;
  const acceptance = state.courseBundle?.data?.acceptance;
  const docs = state.courseBundle?.docs || {};

  const sections = timeline?.sections?.length ? timeline.sections : [
    {
      sectionNo: 1, title: '第一节（45分钟）：情境引入、预测与核心验证', durationMinutes: 45,
      segments: [
        { id: 'S1_1', title: '两页开场与业务急件', startMin: 0, endMin: 8, durationMinutes: 8, teachingStep: 'opening', classroomAction: meta.base.story, teacherPausePoint: true },
        { id: 'S1_2', title: '全班预测与问题拆解', startMin: 8, endMin: 18, durationMinutes: 10, teachingStep: 'prediction', classroomAction: meta.base.prediction, teacherPausePoint: true },
        { id: 'S1_3', title: '核心实操与结果观察', startMin: 18, endMin: 45, durationMinutes: 27, teachingStep: 'operation', classroomAction: meta.base.action, teacherPausePoint: false },
      ],
    },
    {
      sectionNo: 2, title: '第二节（45分钟）：反例对照、复盘与验收交付', durationMinutes: 45,
      segments: [
        { id: 'S2_1', title: '典型反例与根因剖析', startMin: 45, endMin: 63, durationMinutes: 18, teachingStep: 'counterexample', classroomAction: meta.base.recap, teacherPausePoint: true },
        { id: 'S2_2', title: '独立迁移与回信验收', startMin: 63, endMin: 82, durationMinutes: 19, teachingStep: 'business_explanation', classroomAction: meta.base.deliverable, teacherPausePoint: false },
        { id: 'S2_3', title: '值班手册归档与课堂缓冲', startMin: 82, endMin: 90, durationMinutes: 8, teachingStep: 'buffer', classroomAction: '梳理未验证项与下课衔接', teacherPausePoint: false },
      ],
    },
  ];

  const allSegs = sections.flatMap((s) => s.segments || []);
  const totalMins = allSegs.reduce((acc, s) => acc + Number(s.durationMinutes || 0), 0);
  const behindPlan = timeline?.behindSchedulePlan || {
    triggerCondition: '第一节实操超时超过 8 分钟',
    cuttableSegments: [allSegs[allSegs.length - 1]?.id || 'S2_3'],
    minimumCorePath: '保留开场悬念、核心边界反例与主验收证据核对，其余扩展讨论改为课后作业。',
    timeSavedMinutes: 10,
  };
  const offlinePlan = timeline?.offlineFallback || {
    disabledCapabilities: ['在线 AI 临场点评', '云端百炼实时语音合成'],
    localSubstitutes: ['纯字幕固定对白', '本地离线预览器交互实验台', '教师走课单预设三级提示'],
    continuitySteps: '关闭外网开关后，直接采用本地预览器与机房本地数据库脚本完成全部 90 分钟教学。',
  };

  const criteria = acceptance?.criteria?.length ? acceptance.criteria : [
    { id: 'ACC_01', category: 'db_result', description: meta.base.proof, verificationLabel: '教学模拟', mustPass: true, checkMethod: '核对核心结果集与边界行为' },
    { id: 'ACC_02', category: 'business_evidence', description: meta.base.goal, verificationLabel: '教学模拟', mustPass: true, checkMethod: '课堂复述并对应业务影响' },
    { id: 'ACC_03', category: 'handover_artifact', description: meta.base.deliverable, verificationLabel: '静态语法核对', mustPass: true, checkMethod: '核查回信/手册交付完整性' },
  ];

  const segColors = ['#2563eb', '#0f766e', '#7c3aed', '#d97706', '#059669', '#dc2626', '#4f46e5', '#0284c7'];
  const cutSet = new Set(behindPlan.cuttableSegments || []);

  // Build available doc tabs respecting strict Student vs Teacher view isolation!
  const docTabs = [
    { key: 'handbook', label: '📘 值班手册 (handbook.md)', teacherOnly: false },
    { key: 'teachingPlan', label: '📑 90分教案 (teaching-plan.md)', teacherOnly: false },
    { key: 'animationStoryboard', label: '🎬 动画分镜 (animation-storyboard.md)', teacherOnly: false },
    { key: 'teacherRunbook', label: '🔒 教师走课单 (teacher-runbook.md)', teacherOnly: true },
  ];
  const visibleDocTabs = state.viewMode === 'student' ? docTabs.filter((d) => !d.teacherOnly) : docTabs;
  if (state.viewMode === 'student' && state.activeDocKey === 'teacherRunbook') {
    state.activeDocKey = 'handbook';
  }
  const activeDoc = docs[state.activeDocKey];

  elRoot.innerHTML = `
    <div class="card">
      <div class="card-header">
        <div>
          <h3 class="card-title">⏱ 90 分钟走课节奏（45 + 45）· ${esc(meta.id)}</h3>
          <span class="badge ${totalMins === 90 ? 'badge-green' : 'badge-red'}">总时长：${totalMins} 分钟</span>
          <span class="badge badge-blue">缓冲：${timeline?.bufferMinutes ?? 8} 分钟</span>
        </div>
        <div class="control-group">
          <button class="btn btn-sm ${state.timelineMode === 'normal' ? 'btn-primary' : ''}" data-tmode="normal">常规 90 分钟方案</button>
          <button class="btn btn-sm ${state.timelineMode === 'behind' ? 'btn-warn' : ''}" data-tmode="behind">⚡ 进度落后精简方案 (-${behindPlan.timeSavedMinutes}分)</button>
          <button class="btn btn-sm ${state.timelineMode === 'offline' ? 'btn-accent' : ''}" data-tmode="offline">📴 断网备用方案</button>
        </div>
      </div>

      ${state.timelineMode === 'behind' ? `
        <div style="padding:10px 12px;border-radius:8px;background:var(--warn-soft);border:1px solid #fde68a;margin-bottom:10px;font-size:13px;">
          <strong>⚡ 精简方案触发条件：</strong>${esc(behindPlan.triggerCondition)}<br/>
          <strong>可裁剪环节（下方斜纹标注）：</strong>${esc((behindPlan.cuttableSegments || []).join('、'))}（预计节省 ${behindPlan.timeSavedMinutes} 分钟）<br/>
          <strong>最小核心闭环：</strong>${esc(behindPlan.minimumCorePath)}
        </div>
      ` : state.timelineMode === 'offline' ? `
        <div style="padding:10px 12px;border-radius:8px;background:var(--accent-soft);border:1px solid #99f6e4;margin-bottom:10px;font-size:13px;">
          <strong>📴 断网降级停用项：</strong>${esc((offlinePlan.disabledCapabilities || []).join('、'))}<br/>
          <strong>本地替代能力：</strong>${esc((offlinePlan.localSubstitutes || []).join('、'))}<br/>
          <strong>授课接续步骤：</strong>${esc(offlinePlan.continuitySteps)}
        </div>
      ` : ''}

      <div class="timeline-bar">
        ${allSegs.map((seg, idx) => {
          const pct = ((Number(seg.durationMinutes || 0) / Math.max(totalMins, 1)) * 100).toFixed(2);
          const isCut = state.timelineMode === 'behind' && cutSet.has(seg.id);
          return `<div class="timeline-seg-bar ${isCut ? 'cuttable' : ''}" style="width:${pct}%;background:${segColors[idx % segColors.length]};" title="${esc(seg.title)} (${seg.durationMinutes}分)">
            ${seg.durationMinutes >= 7 ? `${esc(seg.durationMinutes)}m` : ''}
          </div>`;
        }).join('')}
      </div>

      <div class="grid-2">
        ${sections.map((sec) => `
          <div class="card" style="background:var(--surface-alt);margin-bottom:0;">
            <h4 class="card-title" style="margin-bottom:8px;">第 ${sec.sectionNo} 节 · ${esc(sec.title)}（${sec.durationMinutes} 分钟）</h4>
            ${(sec.segments || []).map((seg) => {
              const isCut = state.timelineMode === 'behind' && cutSet.has(seg.id);
              return `
                <div style="padding:8px 10px;border-radius:7px;background:#fff;border:1px solid ${isCut ? '#f59e0b' : 'var(--border)'};margin-bottom:7px;opacity:${isCut ? 0.65 : 1};">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                    <strong>${seg.startMin}–${seg.endMin}分 · ${esc(seg.title)}</strong>
                    <span class="badge badge-gray">${seg.durationMinutes} 分钟</span>
                  </div>
                  <div style="font-size:12.5px;color:var(--text-muted);margin-top:4px;">${esc(seg.classroomAction)}</div>
                  <div class="tag-row" style="margin-top:5px;">
                    <span class="badge badge-teal">${esc(seg.teachingStep)}</span>
                    ${seg.teacherPausePoint ? '<span class="badge badge-amber">✋ 教师停顿位</span>' : ''}
                    ${isCut ? '<span class="badge badge-red">进度落后时可裁剪</span>' : ''}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `).join('')}
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">✅ 任务验收清单与隔离核查</h3>
          <span class="badge badge-blue">已勾选 ${state.checkedCriteria.size} / ${criteria.length}</span>
        </div>

        ${criteria.map((c) => {
          const checked = state.checkedCriteria.has(c.id);
          return `
            <label style="display:flex;align-items:flex-start;gap:8px;padding:9px 10px;border:1px solid ${checked ? 'var(--success)' : 'var(--border)'};border-radius:8px;margin-bottom:8px;background:${checked ? 'var(--success-soft)' : '#fff'};cursor:pointer;">
              <input type="checkbox" data-acc-id="${esc(c.id)}" ${checked ? 'checked' : ''} style="margin-top:3px;" />
              <div style="flex:1;">
                <div><strong>${esc(c.id)}</strong> · ${esc(c.description)}</div>
                <div class="tag-row" style="margin-top:5px;">
                  <span class="badge badge-teal">${esc(c.verificationLabel)}</span>
                  ${c.mustPass ? '<span class="badge badge-red">必过项</span>' : ''}
                  <span class="badge badge-gray">${esc(c.checkMethod)}</span>
                </div>
              </div>
            </label>
          `;
        }).join('')}

        ${acceptance?.isolationBoundary ? `
          <div style="margin-top:10px;padding:10px;border-radius:8px;background:var(--surface-alt);border:1px solid var(--border);font-size:12.5px;">
            <strong>🛡 师生资料隔离边界（acceptance.json）：</strong>
            <div>学生包白名单：${esc((acceptance.isolationBoundary.studentPackageWhitelist || []).join('、'))}</div>
            ${state.viewMode === 'teacher' ? `<div>教师专用文件：${esc((acceptance.isolationBoundary.teacherOnlyFiles || []).join('、'))}</div>` : ''}
            <div>隐私与安全自检：${acceptance.privacyAndSafetyChecks?.syntheticDataOnly ? '✅ 仅合成数据' : ''} · ${acceptance.privacyAndSafetyChecks?.noSecretsOrStudentPii ? '✅ 零隐私密钥' : ''}</div>
          </div>
        ` : ''}
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">📚 值班手册与课程文档阅读器</h3>
          <span class="badge ${state.viewMode === 'student' ? 'badge-green' : 'badge-amber'}">${state.viewMode === 'student' ? '学生隔离模式' : '教师全文档模式'}</span>
        </div>

        <div class="tag-row" style="margin-bottom:10px;">
          ${visibleDocTabs.map((t) => `
            <button class="btn btn-sm ${state.activeDocKey === t.key ? 'btn-primary' : ''}" data-doc-key="${t.key}">${t.label}</button>
          `).join('')}
        </div>

        ${activeDoc
          ? `<div style="font-size:12px;color:var(--text-muted);margin-bottom:6px;">文件：<code>${esc(activeDoc.path)}</code>（${activeDoc.size} 字节）</div><div class="md-preview">${esc(activeDoc.content)}</div>`
          : `<div class="md-preview">当前课次（${esc(meta.id)}）尚未落盘该 Markdown 文档，以下显示全学期基线值班要点：\n\n• 课题：${esc(meta.title)}\n• 业务场景：${esc(meta.base.subject)}\n• 任务要求：${esc(meta.base.task)}\n• 验收证据：${esc(meta.base.proof)}\n• 交付物：${esc(meta.base.deliverable)}</div>`}

        ${(state.courseBundle?.subdirs?.student || []).length ? `
          <div style="margin-top:10px;">
            <strong style="font-size:12.5px;">学生包独立文件（student/，点击查看）：</strong>
            <div class="tag-row" style="margin-top:4px;">
              ${state.courseBundle.subdirs.student.map((f) => `<button class="btn btn-sm" data-open-rel="${esc(f.path)}">📄 ${esc(f.name)}</button>`).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    </div>
  `;

  elRoot.querySelectorAll('[data-tmode]').forEach((b) => {
    b.addEventListener('click', () => { state.timelineMode = b.dataset.tmode; renderOps(); });
  });
  elRoot.querySelectorAll('[data-acc-id]').forEach((cb) => {
    cb.addEventListener('change', () => {
      const id = cb.dataset.accId;
      if (cb.checked) state.checkedCriteria.add(id);
      else state.checkedCriteria.delete(id);
      renderOps();
    });
  });
  elRoot.querySelectorAll('[data-doc-key]').forEach((b) => {
    b.addEventListener('click', () => { state.activeDocKey = b.dataset.docKey; renderOps(); });
  });
  elRoot.querySelectorAll('[data-open-rel]').forEach((b) => {
    b.addEventListener('click', () => {
      openAttachmentModal({ name: b.textContent.replace('📄 ', ''), fileType: 'markdown', relativePath: b.dataset.openRel, summary: '学生包独立只读资料（不含教师参考解）' });
    });
  });
}

/* ============================================================================
 * 主渲染调度与全局事件绑定
 * ============================================================================ */
function render() {
  if (state.tab !== 'widget') cleanupWidget();
  updateTopbarUi();
  switch (state.tab) {
    case 'overview': renderOverview(); break;
    case 'opening': renderOpening(); break;
    case 'story': renderStory(); break;
    case 'comms': renderComms(); break;
    case 'widget': renderWidgetView(); break;
    case 'ops': renderOps(); break;
    default: renderOverview();
  }
}

// Topbar & navigation bindings
document.getElementById('btn-view-student').addEventListener('click', () => {
  state.viewMode = 'student';
  showToast('已切换至【学生视图】：教师走课单、提示阶梯与 AI 边界已隐藏。', 'success');
  render();
});
document.getElementById('btn-view-teacher').addEventListener('click', () => {
  state.viewMode = 'teacher';
  showToast('已切换至【教师控场视图】：全部控场与验收面板已解锁。', 'info');
  render();
});
document.getElementById('btn-hero-chen').addEventListener('click', () => {
  state.hero = 'chen';
  showToast('已切换主角视角：陈一航（Seat A），犯错归属保持固定。', 'info');
  render();
});
document.getElementById('btn-hero-tang').addEventListener('click', () => {
  state.hero = 'tang';
  showToast('已切换主角视角：唐悦（Seat B），犯错归属保持固定。', 'info');
  render();
});
document.getElementById('btn-quiet').addEventListener('click', () => {
  state.quietMode = !state.quietMode;
  showToast(state.quietMode ? '🔇 F7 安静模式开启：已静音语音播报与 IM 弹窗提醒。' : '🔊 已退出 F7 安静模式。', 'warn');
  render();
});
document.getElementById('btn-pause').addEventListener('click', () => {
  state.paused = !state.paused;
  updateTopbarUi();
});
document.getElementById('btn-resume-pause').addEventListener('click', () => {
  state.paused = false;
  updateTopbarUi();
});
document.getElementById('btn-skip-recap').addEventListener('click', openSkipEntryModal);
document.getElementById('btn-drop-expired').addEventListener('click', () => {
  dropExpiredQueue('教师主动清理过期队列');
  render();
});
document.getElementById('btn-art-gallery').addEventListener('click', openArtGalleryModal);
document.getElementById('btn-projector').addEventListener('click', () => {
  state.projectorMode = !state.projectorMode;
  updateTopbarUi();
});
document.getElementById('btn-refresh-courses').addEventListener('click', async () => {
  await fetchInitialData();
  showToast('已重新扫描 courses/E01..E24 实盘课程包！', 'success');
});

document.querySelectorAll('#main-tabs .tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.tab = btn.dataset.tab;
    render();
  });
});

elQuickSelect.addEventListener('change', async (e) => {
  await loadCourse(e.target.value);
});

// Keyboard shortcuts: ArrowLeft / ArrowRight on Opening, F7 Quiet, F8 Pause
window.addEventListener('keydown', (ev) => {
  const tag = ev.target?.tagName;
  const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

  if (ev.key === 'F7') {
    ev.preventDefault();
    state.quietMode = !state.quietMode;
    showToast(state.quietMode ? '🔇 F7 安静模式开启' : '🔊 退出安静模式', 'warn');
    render();
    return;
  }
  if (ev.key === 'F8') {
    ev.preventDefault();
    state.paused = !state.paused;
    updateTopbarUi();
    return;
  }
  if (!typing && state.tab === 'opening') {
    if (ev.key === 'ArrowRight' && state.openingPage === 1) {
      state.openingPage = 2;
      renderOpening();
    } else if (ev.key === 'ArrowLeft' && state.openingPage === 2) {
      state.openingPage = 1;
      renderOpening();
    }
  }
});

// Boot
fetchInitialData();
