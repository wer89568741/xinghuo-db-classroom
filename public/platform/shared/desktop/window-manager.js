/**
 * AG14 共享 Windows 11 虚拟电脑桌面与窗口管理器（原生 ESM，零硬编码）
 * - 零学科/零课号/零角色姓名/零路径硬编码，全部由 ctx / manifest 驱动。
 * - 完整窗口管理：四边四角缩放、拖动、点击置顶层级、双击标题栏最大化/还原、
 *   最小化到任务栏、关闭、任务栏切换；严格不放重复独立全屏按钮。
 * - 支持 DOM 挂载型应用（mount(bodyEl, api)）与 HTML 视图型应用（view() + attach(bodyEl)），
 *   同时适配统一课堂外壳（E01–E24）与 E24 迁移复用。
 * - 完整实现 destroy()：卸载全部 DOM、事件监听、定时器与总线订阅，确保切课零残留。
 */

import { icon, sprite } from './icons.js';
import { platformBus } from '../../core/platform-bus.js';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function formatClock(clockFn) {
  if (typeof clockFn === 'function') return clockFn();
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}<br>${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())}`;
}

export function createDesktopManager(container, ctx = {}) {
  if (!container) throw new Error('[ui-desktop] mountDesktop requires a valid container element.');

  const bus = ctx.bus || platformBus;
  const busScope = typeof bus.createScope === 'function' ? bus.createScope() : null;
  const ac = new AbortController();

  const apps = new Map();       // canonicalId -> appSpec
  const aliasMap = new Map();   // alias -> canonicalId
  const windowNodes = new Map(); // canonicalId -> { frameEl, bodyEl, mounted, unmount }

  let destroyed = false;
  let rootEl = null;
  let desktopAreaEl = null;
  let shortcutsEl = null;
  let windowsLayerEl = null;
  let launchHostEl = null;
  let toastHostEl = null;
  let taskbarEl = null;
  let clockTimer = null;
  let toastTimer = null;
  let dragState = null;

  const state = {
    companyName: ctx.companyName || ctx.manifest?.meta?.companyName || '星火数科',
    brandSubtitle: ctx.brandSubtitle || ctx.manifest?.meta?.subtitle || '',
    brandLogo: ctx.brandLogo || '',
    wallpaper: ctx.wallpaper || ctx.manifest?.desktop?.wallpaper || '',
    officeLabel: ctx.officeLabel || '办公室',
    user: ctx.user || null, // { id, name, title, avatar }
    currentActId: ctx.currentActId || ctx.manifest?.acts?.[0]?.id || '',
    currentActIndex: Number(ctx.currentActIndex || 1),
    opened: [],     // canonicalIds of opened windows (including minimized)
    stack: [],      // canonicalIds of visible windows ordered bottom -> top
    hidden: [],     // minimized by Show Desktop
    bounds: {},     // id -> { x, y, w, h, max }
    selectedShortcut: '',
    startMenu: false,
    quiet: Boolean(ctx.quiet),
    paused: Boolean(ctx.paused),
    muted: Boolean(ctx.muted),
    envBadge: normalizeEnvBadge(ctx.envBadge || ctx.envInfo),
    toast: null,
    pulsing: new Map(), // id -> 'normal' | 'urgent'
    trayActions: Array.isArray(ctx.trayActions) ? [...ctx.trayActions] : [], // [{ id, label, tone?, onClick }]
  };

  function normalizeEnvBadge(info) {
    if (!info) {
      return { label: '教学模拟', tone: 'sim', title: '当前处于离线教学模拟环境' };
    }
    if (typeof info === 'string') {
      const tone = info.includes('实测') ? 'live' : info.includes('沙盒') ? 'sandbox' : 'sim';
      return { label: info, tone, title: info };
    }
    const mode = String(info.mode || info.executionCategory || '').toLowerCase();
    const isLive = mode === 'real' || mode === 'live' || mode.endsWith('-live');
    const tone = info.tone
      || (isLive ? 'live'
        : mode === 'sandbox-compute' ? 'sandbox'
        : mode === 'offline' || mode === 'error' ? 'offline'
        : 'sim');
    const label = info.label || (
      tone === 'live' ? '真实环境实测'
      : tone === 'sandbox' ? '沙盒实算'
      : tone === 'offline' ? '未连真实环境'
      : '教学模拟'
    );
    return { label, tone, title: info.title || info.detail || label };
  }

  function resolveId(idOrAlias) {
    if (!idOrAlias) return '';
    const raw = String(idOrAlias);
    if (apps.has(raw)) return raw;
    if (aliasMap.has(raw)) return aliasMap.get(raw);
    return raw;
  }

  const APP_ICON_FALLBACKS = {
    check: 'handoff',
    clipboard: 'handoff',
    shield: 'handoff',
    table: 'business',
    chart: 'business',
    'book-open': 'files',
    code: 'lab',
    cpu: 'lab',
  };

  function resolveIconHtml(app, small = false) {
    if (!app) return icon('note');
    if (typeof app.icon === 'function') return app.icon(small);
    if (typeof app.icon === 'string' && app.icon.trim().startsWith('<')) return app.icon;
    const rawKey = String(app.icon || app.id || 'note');
    const mapped = APP_ICON_FALLBACKS[rawKey] || rawKey;
    return icon(mapped);
  }

  function resolveTitle(app) {
    if (!app) return '';
    return typeof app.title === 'function' ? app.title() : (app.title || app.label || app.id);
  }

  function resolveBadge(app) {
    if (state.quiet || !app) return 0;
    const n = typeof app.badge === 'function' ? Number(app.badge()) : Number(app.badgeCount || 0);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  function getFocusedId() {
    return state.stack.length ? state.stack[state.stack.length - 1] : null;
  }

  function emitWindowState() {
    if (destroyed) return;
    const payload = {
      openIds: [...state.stack],
      openedIds: [...state.opened],
      focusedId: getFocusedId(),
    };
    bus.emit('desktop:window-state', payload);
    ctx.onWindowState?.(payload);
  }

  function hasApp(idOrAlias) {
    const resolved = resolveId(idOrAlias);
    return apps.has(resolved);
  }

  function registerApp(appSpec) {
    if (!appSpec || !appSpec.id) return;
    const canonical = String(appSpec.id);
    // 若该 ID 已被其他应用作为别名声明（例如 'lab' 已覆盖 primaryToolId），先移除旧别名防止重复图标
    if (aliasMap.has(canonical) && aliasMap.get(canonical) !== canonical) {
      const existingOwner = aliasMap.get(canonical);
      if (apps.has(existingOwner)) return;
    }
    const normalized = {
      order: 50,
      max: false,
      pin: true,
      desktop: true,
      ...appSpec,
      id: canonical,
      label: appSpec.label || appSpec.title || canonical,
    };
    apps.set(canonical, normalized);
    if (Array.isArray(normalized.aliases)) {
      for (const al of normalized.aliases) {
        if (al) aliasMap.set(String(al), canonical);
      }
    }
    if (rootEl) {
      renderChrome();
    }
  }

  function unregisterApp(idOrAlias) {
    const id = resolveId(idOrAlias);
    if (!apps.has(id)) return;
    closeWindow(id);
    const app = apps.get(id);
    if (Array.isArray(app?.aliases)) {
      for (const al of app.aliases) aliasMap.delete(String(al));
    }
    apps.delete(id);
    if (rootEl) renderChrome();
  }

  function listApps() {
    return Array.from(apps.values()).sort((a, b) => (a.order ?? 50) - (b.order ?? 50));
  }

  function isAppVisibleInAct(app) {
    if (app.desktop === false) return false;
    if (!app.visibleFromAct) return true;
    const acts = ctx.manifest?.acts;
    if (!Array.isArray(acts) || !acts.length) return true;
    const reqIdx = acts.findIndex((a) => a.id === app.visibleFromAct);
    if (reqIdx === -1) return true;
    const curIdx = acts.findIndex((a) => a.id === state.currentActId);
    const effectiveCur = curIdx >= 0 ? curIdx : Math.max(0, state.currentActIndex - 1);
    return effectiveCur >= reqIdx;
  }

  function ensureFrame(id, params) {
    const app = apps.get(id);
    if (!app || !windowsLayerEl) return null;

    let entry = windowNodes.get(id);
    if (!entry || !entry.frameEl.isConnected) {
      const b = state.bounds[id] || {};
      const isMax = b.max ?? Boolean(app.max);
      const frameEl = document.createElement('section');
      frameEl.className = `frame frame-${id.replace(/[^a-z0-9_-]/gi, '-')} ${app.compact ? 'frame-compact' : ''} ${isMax ? 'max' : ''}`;
      frameEl.dataset.window = id;
      frameEl.setAttribute('role', 'region');
      frameEl.setAttribute('aria-label', resolveTitle(app));

      const titleBar = document.createElement('div');
      titleBar.className = 'frame-title';
      titleBar.innerHTML = `
        <span class="frame-title-icon">${resolveIconHtml(app, true)}</span>
        <strong>${esc(resolveTitle(app))}</strong>
        <span class="spacer"></span>
        <button type="button" data-desk-act="minimize" data-desk-val="${esc(id)}" title="最小化" aria-label="最小化">${icon('min')}</button>
        <button type="button" data-desk-act="maximize" data-desk-val="${esc(id)}" title="${isMax ? '向下还原' : '最大化'}" aria-label="${isMax ? '向下还原' : '最大化'}">${icon(isMax ? 'unmax' : 'max')}</button>
        <button type="button" class="close" data-desk-act="close" data-desk-val="${esc(id)}" title="关闭窗口" aria-label="关闭窗口">${icon('close')}</button>
      `;

      const bodyEl = document.createElement('div');
      bodyEl.className = 'frame-body';
      bodyEl.dataset.scroll = `frame-${id}`;

      frameEl.appendChild(titleBar);
      frameEl.appendChild(bodyEl);

      for (const edge of ['n', 'e', 's', 'w', 'ne', 'nw', 'se', 'sw']) {
        const grip = document.createElement('i');
        grip.dataset.edge = edge;
        grip.setAttribute('aria-hidden', 'true');
        frameEl.appendChild(grip);
      }

      windowsLayerEl.appendChild(frameEl);
      entry = { frameEl, bodyEl, mounted: false, unmount: null };
      windowNodes.set(id, entry);

      // 挂载内容（支持 mount/render DOM 型与 view HTML 字符串型）
      if (typeof app.mount === 'function') {
        const ret = app.mount(bodyEl, {
          windowId: id,
          bus,
          openApp: (target, p) => openWindow(target, p),
          notify: (t) => notify(t),
          refreshChrome: () => renderChrome(),
        });
        entry.mounted = true;
        if (typeof ret === 'function') entry.unmount = ret;
        else if (ret && typeof ret.destroy === 'function') entry.unmount = () => ret.destroy();
      } else if (typeof app.view === 'function') {
        bodyEl.innerHTML = app.view(params);
        entry.mounted = true;
        app.attach?.(bodyEl);
      }
    } else if (typeof app.view === 'function' && typeof app.mount !== 'function') {
      entry.bodyEl.innerHTML = app.view(params);
      app.attach?.(entry.bodyEl);
    }

    syncFrameGeometry(id, entry.frameEl);
    return entry;
  }

  function syncFrameGeometry(id, frameEl) {
    const app = apps.get(id);
    if (!app || !frameEl) return;
    const b = state.bounds[id] || {};
    const isMax = b.max ?? Boolean(app.max);
    frameEl.classList.toggle('max', isMax);

    if (isMax) {
      frameEl.style.left = '';
      frameEl.style.top = '';
      frameEl.style.width = '';
      frameEl.style.height = '';
    } else {
      const x = Number.isFinite(b.x) ? b.x : (Number.isFinite(app.x) ? app.x : 7 + (state.stack.indexOf(id) % 5) * 3);
      const y = Number.isFinite(b.y) ? b.y : (Number.isFinite(app.y) ? app.y : 5 + (state.stack.indexOf(id) % 4) * 3);
      frameEl.style.left = `${x}%`;
      frameEl.style.top = `${y}%`;
      frameEl.style.width = Number.isFinite(b.w) ? `${b.w}%` : (Number.isFinite(app.w) ? `${app.w}%` : '');
      frameEl.style.height = Number.isFinite(b.h) ? `${b.h}%` : (Number.isFinite(app.h) ? `${app.h}%` : '');
    }

    // 更新标题文字和最大化/还原按钮图标（绝不放独立全屏按钮）
    const titleStrong = frameEl.querySelector('.frame-title strong');
    if (titleStrong) titleStrong.textContent = resolveTitle(app);
    const titleIcon = frameEl.querySelector('.frame-title .frame-title-icon');
    if (titleIcon) titleIcon.innerHTML = resolveIconHtml(app, true);
    const maxBtn = frameEl.querySelector('[data-desk-act="maximize"]');
    if (maxBtn) {
      maxBtn.innerHTML = icon(isMax ? 'unmax' : 'max');
      maxBtn.title = isMax ? '向下还原' : '最大化';
      maxBtn.setAttribute('aria-label', maxBtn.title);
    }
    for (const grip of frameEl.querySelectorAll(':scope > [data-edge]')) {
      grip.hidden = isMax;
    }
  }

  function syncStackVisibility() {
    const focused = getFocusedId();
    for (const [id, entry] of windowNodes.entries()) {
      const idx = state.stack.indexOf(id);
      const visible = idx !== -1;
      entry.frameEl.hidden = !visible;
      if (visible) {
        entry.frameEl.style.zIndex = String(idx + 3);
        entry.frameEl.classList.toggle('front', id === focused);
      } else {
        entry.frameEl.classList.remove('front');
      }
    }
  }

  function clampFramePosition(frameEl, pxX, pxY) {
    if (!desktopAreaEl || !frameEl) return;
    const id = frameEl.dataset.window;
    const areaW = desktopAreaEl.clientWidth || 1;
    const areaH = desktopAreaEl.clientHeight || 1;
    const maxLeft = Math.max(0, areaW - frameEl.offsetWidth);
    const maxTop = Math.max(0, areaH - frameEl.offsetHeight);
    const clampedX = Math.max(0, Math.min(pxX, maxLeft));
    const clampedY = Math.max(0, Math.min(pxY, maxTop));
    const b = (state.bounds[id] ||= { max: false });
    b.max = false;
    b.x = (clampedX * 100) / areaW;
    b.y = (clampedY * 100) / areaH;
    frameEl.style.left = `${b.x}%`;
    frameEl.style.top = `${b.y}%`;
  }

  function fitAllNonMaxFrames() {
    if (!windowsLayerEl) return;
    for (const entry of windowNodes.values()) {
      if (!entry.frameEl.hidden && !entry.frameEl.classList.contains('max')) {
        clampFramePosition(entry.frameEl, entry.frameEl.offsetLeft, entry.frameEl.offsetTop);
      }
    }
  }

  function openWindow(appSpecOrId, params = {}) {
    if (destroyed || state.paused) return null;
    if (appSpecOrId && typeof appSpecOrId === 'object' && appSpecOrId.id) {
      if (!apps.has(appSpecOrId.id)) registerApp(appSpecOrId);
      return openWindow(appSpecOrId.id, params);
    }
    const id = resolveId(appSpecOrId);
    const app = apps.get(id);
    if (!app) return null;

    const toggleIfFocused = Boolean(params?.toggle) && getFocusedId() === id;
    state.startMenu = false;
    state.selectedShortcut = '';
    state.hidden = [];
    state.pulsing.delete(id);

    if (!state.opened.includes(id)) state.opened.push(id);
    state.stack = state.stack.filter((k) => k !== id);

    if (!toggleIfFocused) {
      state.stack.push(id);
      ensureFrame(id, params);
      app.onShow?.(params);
    }

    syncStackVisibility();
    renderChrome();
    emitWindowState();
    return id;
  }

  function focusWindow(idOrAlias) {
    if (destroyed || state.paused) return;
    const id = resolveId(idOrAlias);
    if (!apps.has(id)) return;
    if (!state.opened.includes(id)) {
      openWindow(id);
      return;
    }
    state.stack = state.stack.filter((k) => k !== id);
    state.stack.push(id);
    ensureFrame(id);
    state.pulsing.delete(id);
    syncStackVisibility();
    apps.get(id)?.onFocus?.();
    renderChrome();
    emitWindowState();
  }

  function minimizeWindow(idOrAlias) {
    if (destroyed || state.paused) return;
    const id = resolveId(idOrAlias);
    state.stack = state.stack.filter((k) => k !== id);
    syncStackVisibility();
    renderChrome();
    emitWindowState();
  }

  function closeWindow(idOrAlias) {
    if (destroyed) return;
    const id = resolveId(idOrAlias);
    state.stack = state.stack.filter((k) => k !== id);
    state.opened = state.opened.filter((k) => k !== id);
    state.hidden = state.hidden.filter((k) => k !== id);
    const entry = windowNodes.get(id);
    if (entry) {
      try { entry.unmount?.(); } catch {}
      entry.frameEl.remove();
      windowNodes.delete(id);
    }
    apps.get(id)?.onClose?.();
    syncStackVisibility();
    renderChrome();
    emitWindowState();
  }

  function toggleMaximize(idOrAlias) {
    if (destroyed || state.paused) return;
    const id = resolveId(idOrAlias);
    const app = apps.get(id);
    if (!app) return;
    const b = (state.bounds[id] ||= {});
    b.max = !(b.max ?? Boolean(app.max));
    const entry = windowNodes.get(id);
    if (entry) {
      syncFrameGeometry(id, entry.frameEl);
      if (!b.max) fitAllNonMaxFrames();
    }
    app.onResize?.({ maximized: b.max });
    emitWindowState();
  }

  function showDesktop() {
    if (destroyed || state.paused) return;
    state.startMenu = false;
    if (state.stack.length) {
      state.hidden = [...state.stack];
      state.stack = [];
    } else {
      state.stack = state.hidden.filter((id) => state.opened.includes(id));
      state.hidden = [];
    }
    syncStackVisibility();
    renderChrome();
    emitWindowState();
  }

  function openFile(filePathOrObj) {
    if (destroyed) return false;
    const file = typeof filePathOrObj === 'string'
      ? { path: filePathOrObj, name: filePathOrObj.split(/[\\/]/).at(-1) || filePathOrObj }
      : filePathOrObj;
    if (!file) return false;

    if (file.openWith && apps.has(resolveId(file.openWith))) {
      openWindow(file.openWith, { file });
      bus.emit('desktop:file-opened', { file });
      return true;
    }

    const ext = String(file.ext || file.name?.split('.').pop() || '').toLowerCase();
    for (const app of listApps()) {
      if (Array.isArray(app.accepts) && app.accepts.includes(ext) && typeof app.openFile === 'function') {
        openWindow(app.id, { file });
        app.openFile(file);
        bus.emit('desktop:file-opened', { file });
        return true;
      }
    }

    bus.emit('desktop:file-opened', { file });
    return false;
  }

  function notify(toastSpec) {
    if (destroyed || state.paused || state.quiet || !toastSpec) return;
    clearTimeout(toastTimer);
    state.toast = typeof toastSpec === 'string'
      ? { title: '系统提示', text: toastSpec, appId: '' }
      : { title: toastSpec.title || '新通知', text: toastSpec.text || '', appId: toastSpec.appId || '', params: toastSpec.params || {} };
    renderToast();
    toastTimer = setTimeout(() => {
      state.toast = null;
      renderToast();
    }, Number(toastSpec.durationMs || 5800));
  }

  function pulseApp(idOrAlias, opts = {}) {
    if (destroyed || state.paused || state.quiet) return;
    const id = resolveId(idOrAlias);
    if (!apps.has(id) || getFocusedId() === id) return;
    state.pulsing.set(id, opts.urgent ? 'urgent' : 'normal');
    renderTaskbar();
  }

  function renderShortcuts() {
    if (!shortcutsEl) return;
    const visibleApps = listApps().filter(isAppVisibleInAct);
    shortcutsEl.innerHTML = visibleApps.map((app) => {
      const b = resolveBadge(app);
      const selCls = state.selectedShortcut === app.id ? 'selected' : '';
      return `<button type="button" data-desk-act="shortcut" data-desk-val="${esc(app.id)}" class="${selCls}" title="双击打开 ${esc(app.label)}" aria-label="${esc(app.label)}">
        ${resolveIconHtml(app, false)}
        <span>${esc(app.label)}</span>
        ${b ? `<span class="badge-dot">${b}</span>` : ''}
      </button>`;
    }).join('');
  }

  function renderStartMenu() {
    if (!launchHostEl) return;
    if (!state.startMenu) {
      launchHostEl.innerHTML = '';
      return;
    }
    const allApps = listApps().filter((a) => isAppVisibleInAct(a) || a.pin !== false);
    const u = state.user || { name: '当前实习生', title: '工作台', avatar: '' };
    const avatarHtml = u.avatar
      ? `<img class="launch-avatar" src="${esc(u.avatar)}" alt="${esc(u.name)}">`
      : `<span class="launch-avatar">${esc((u.name || '我').slice(0, 1))}</span>`;

    launchHostEl.innerHTML = `
      <section class="launch-panel" role="dialog" aria-label="开始菜单">
        <header><span>已固定应用</span><small style="color:var(--mute);font-weight:500;">${esc(state.companyName)}</small></header>
        <div>
          ${allApps.map((app) => `<button type="button" data-desk-act="open" data-desk-val="${esc(app.id)}">${resolveIconHtml(app, false)}<span>${esc(app.label)}</span></button>`).join('')}
        </div>
        <footer>
          ${avatarHtml}
          <span><strong>${esc(u.name)}</strong>${u.title ? ` <small style="color:var(--mute)">${esc(u.title)}</small>` : ''}</span>
          <span class="spacer"></span>
          <button type="button" data-desk-act="open-menu">授课菜单 (Esc)</button>
          <button type="button" data-desk-act="back-office">回到${esc(state.officeLabel)}</button>
        </footer>
      </section>
    `;
  }

  function renderToast() {
    if (!toastHostEl) return;
    if (!state.toast || state.quiet || state.paused) {
      toastHostEl.innerHTML = '';
      return;
    }
    toastHostEl.innerHTML = `
      <button type="button" class="desk-toast" data-desk-act="toast-click" aria-live="polite">
        <b>${esc(state.toast.title)}</b>
        <span>${esc(state.toast.text)}</span>
      </button>
    `;
  }

  function renderTaskbar() {
    if (!taskbarEl) return;
    const focused = getFocusedId();
    const pins = listApps().filter((a) => a.pin !== false || state.opened.includes(a.id));
    const brandIcon = state.brandLogo
      ? `<img src="${esc(state.brandLogo)}" alt="">`
      : icon('brand');

    const envCls = state.envBadge.tone === 'sim' ? 'sim'
      : state.envBadge.tone === 'sandbox' ? 'sandbox'
      : state.envBadge.tone === 'offline' ? 'offline'
      : '';

    taskbarEl.innerHTML = `
      <div class="desk-home">
        <button type="button" class="home" data-desk-act="back-office" title="返回${esc(state.officeLabel)}">${brandIcon}<span>${esc(state.officeLabel)}</span></button>
        <span class="desk-env-pill ${envCls}" title="${esc(state.envBadge.title)}">${esc(state.envBadge.label)}</span>
      </div>
      <div class="pinned">
        <button type="button" class="start" data-desk-act="start-menu" title="开始" aria-label="开始">${icon('start')}</button>
        ${pins.map((app) => {
          const isOpen = state.opened.includes(app.id);
          const isFront = focused === app.id;
          const b = resolveBadge(app);
          const pMode = state.pulsing.get(app.id);
          const pulseCls = pMode === 'urgent' ? 'im-pulse-urgent' : pMode === 'normal' ? 'im-pulse' : '';
          return `<button type="button" data-desk-act="pin" data-desk-val="${esc(app.id)}" class="${isOpen ? 'running' : ''} ${isFront ? 'front' : ''} ${pulseCls}" title="${esc(app.label)}" aria-label="${esc(app.label)}">
            ${resolveIconHtml(app, true)}
            ${b ? `<span class="badge-dot">${b}</span>` : ''}
          </button>`;
        }).join('')}
      </div>
      <div class="desk-tray">
        ${state.trayActions.map((ta) => `<button type="button" data-desk-act="tray-custom" data-desk-val="${esc(ta.id)}" class="${ta.tone === 'primary' || ta.tone === 'green' ? 'green' : ''}" title="${esc(ta.title || ta.label)}">${esc(ta.label)}</button>`).join('')}
        ${state.paused ? '<span class="tray-pill paused" title="F8 已暂停">Ⅱ 已暂停</span>' : ''}
        ${state.quiet ? '<span class="tray-pill" title="F7 安静模式：仍可操作与主动提问">安静 F7</span>' : ''}
        <button type="button" data-desk-act="toggle-mute" title="${state.muted ? '取消静音' : '静音'}" aria-label="${state.muted ? '取消静音' : '静音'}">${icon(state.muted ? 'mute' : 'sound')}</button>
        <time class="desk-clock">${formatClock(ctx.clockFn)}</time>
        <button type="button" class="show-desk" data-desk-act="show-desk" title="显示桌面" aria-label="显示桌面"><i></i></button>
      </div>
    `;
  }

  function renderChrome() {
    if (destroyed || !rootEl) return;
    renderShortcuts();
    renderStartMenu();
    renderToast();
    renderTaskbar();
    for (const [id, entry] of windowNodes.entries()) {
      const app = apps.get(id);
      if (app) {
        const titleStrong = entry.frameEl.querySelector('.frame-title strong');
        if (titleStrong) titleStrong.textContent = resolveTitle(app);
      }
    }
  }

  function handleEscape() {
    if (state.startMenu) {
      state.startMenu = false;
      renderStartMenu();
      return true;
    }
    const focused = getFocusedId();
    if (focused) {
      const app = apps.get(focused);
      if (typeof app?.handleEscape === 'function' && app.handleEscape()) {
        return true;
      }
    }
    return false;
  }

  function buildShell() {
    container.innerHTML = '';
    rootEl = document.createElement('div');
    rootEl.className = 'ag-work-desktop work-desktop';

    const isWallpaperUrl = typeof state.wallpaper === 'string' && /^(?:\/|\.\.?\/|https?:|data:|assets\/|[^/\s]+\.(?:png|jpe?g|webp|svg|gif))$/i.test(state.wallpaper.trim());
    const wallpaperStyle = isWallpaperUrl
      ? `--ag-desk-wallpaper: url("${esc(state.wallpaper.trim())}");`
      : '';
    const wallpaperTheme = !isWallpaperUrl && state.wallpaper ? esc(state.wallpaper) : 'default';
    const brandIcon = state.brandLogo
      ? `<img src="${esc(state.brandLogo)}" alt="">`
      : icon('brand');

    rootEl.innerHTML = `
      ${sprite()}
      <div class="desktop-area" data-wallpaper-theme="${wallpaperTheme}" style="${wallpaperStyle}">
        <div class="wall-brand">${brandIcon}<span>${esc(state.companyName)}</span></div>
        ${state.brandSubtitle ? `<div class="wall-sub">${esc(state.brandSubtitle)}</div>` : ''}
        <div class="shortcuts"></div>
        <div class="ag-windows-layer"></div>
        <div class="ag-launch-host"></div>
        <div class="ag-toast-host"></div>
      </div>
      <div class="taskbar"></div>
    `;

    container.appendChild(rootEl);
    desktopAreaEl = rootEl.querySelector('.desktop-area');
    shortcutsEl = rootEl.querySelector('.shortcuts');
    windowsLayerEl = rootEl.querySelector('.ag-windows-layer');
    launchHostEl = rootEl.querySelector('.ag-launch-host');
    toastHostEl = rootEl.querySelector('.ag-toast-host');
    taskbarEl = rootEl.querySelector('.taskbar');

    bindEvents();
    renderChrome();

    clockTimer = setInterval(() => {
      if (destroyed || state.paused || !taskbarEl) return;
      const clockEl = taskbarEl.querySelector('.desk-clock');
      if (clockEl) clockEl.innerHTML = formatClock(ctx.clockFn);
    }, 10000);
  }

  function bindEvents() {
    rootEl.addEventListener('click', (e) => {
      if (state.paused) return;
      const btn = e.target.closest('[data-desk-act]');
      if (!btn || btn.disabled) return;
      const act = btn.dataset.deskAct;
      const val = btn.dataset.deskVal || '';

      if (act === 'shortcut') {
        if (e.detail === 0 || e.detail > 1) {
          openWindow(val);
        } else {
          state.selectedShortcut = val;
          renderShortcuts();
        }
        return;
      }
      if (act === 'pin') {
        openWindow(val, { toggle: true });
        return;
      }
      if (act === 'open') {
        openWindow(val);
        return;
      }
      if (act === 'minimize') {
        minimizeWindow(val);
        return;
      }
      if (act === 'maximize') {
        toggleMaximize(val);
        return;
      }
      if (act === 'close') {
        closeWindow(val);
        return;
      }
      if (act === 'start-menu') {
        state.startMenu = !state.startMenu;
        renderStartMenu();
        return;
      }
      if (act === 'show-desk') {
        showDesktop();
        return;
      }
      if (act === 'back-office') {
        state.startMenu = false;
        renderStartMenu();
        bus.emit('desktop:back-to-office', {});
        ctx.onReturnOffice?.();
        ctx.onBackToOffice?.();
        return;
      }
      if (act === 'open-menu') {
        state.startMenu = false;
        renderStartMenu();
        bus.emit('teacher:esc-menu', { open: true });
        ctx.onOpenMenu?.();
        return;
      }
      if (act === 'toggle-mute') {
        state.muted = !state.muted;
        renderTaskbar();
        bus.emit('desktop:toggle-mute', { muted: state.muted });
        ctx.onToggleMute?.(state.muted);
        return;
      }
      if (act === 'toast-click' && state.toast) {
        const t = state.toast;
        state.toast = null;
        renderToast();
        if (t.appId) openWindow(t.appId, t.params || {});
        return;
      }
      if (act === 'tray-custom') {
        const ta = state.trayActions.find((item) => item.id === val);
        if (ta) {
          ta.onClick?.();
          bus.emit('desktop:tray-action', { id: ta.id });
        }
      }
    }, { signal: ac.signal });

    rootEl.addEventListener('dblclick', (e) => {
      if (state.paused) return;
      const titleEl = e.target.closest('.frame-title');
      if (titleEl && !e.target.closest('button')) {
        const frameEl = titleEl.closest('[data-window]');
        if (frameEl) toggleMaximize(frameEl.dataset.window);
      }
    }, { signal: ac.signal });

    rootEl.addEventListener('pointerdown', (e) => {
      if (state.paused) return;
      if (state.startMenu && !e.target.closest('.launch-panel, .start')) {
        state.startMenu = false;
        renderStartMenu();
      }
      if (state.selectedShortcut && !e.target.closest('.shortcuts')) {
        state.selectedShortcut = '';
        renderShortcuts();
      }

      const frameEl = e.target.closest('[data-window]');
      if (!frameEl) return;
      const id = frameEl.dataset.window;
      if (getFocusedId() !== id) {
        focusWindow(id);
      }

      if (e.button !== 0) return;

      const grip = e.target.closest('[data-edge]');
      if (grip && !frameEl.classList.contains('max')) {
        const r = frameEl.getBoundingClientRect();
        const a = desktopAreaEl.getBoundingClientRect();
        const css = getComputedStyle(frameEl);
        e.preventDefault();
        try { grip.setPointerCapture(e.pointerId); } catch {}
        dragState = {
          kind: 'resize',
          frameEl,
          id,
          edge: grip.dataset.edge,
          pointerId: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          l: r.left - a.left,
          t: r.top - a.top,
          r: r.right - a.left,
          b: r.bottom - a.top,
          areaW: a.width || 1,
          areaH: a.height || 1,
          minW: Math.min(r.width, parseFloat(css.minWidth) || 360),
          minH: Math.min(r.height, parseFloat(css.minHeight) || 260),
        };
        return;
      }

      const titleEl = e.target.closest('.frame-title');
      if (titleEl && !e.target.closest('button') && !frameEl.classList.contains('max')) {
        const r = frameEl.getBoundingClientRect();
        const a = desktopAreaEl.getBoundingClientRect();
        e.preventDefault();
        dragState = {
          kind: 'move',
          frameEl,
          id,
          pointerId: e.pointerId,
          offsetX: e.clientX - (r.left - a.left),
          offsetY: e.clientY - (r.top - a.top),
        };
      }
    }, { signal: ac.signal });

    document.addEventListener('pointermove', (e) => {
      if (!dragState || state.paused) return;
      if (dragState.pointerId !== e.pointerId || !dragState.frameEl.isConnected) return;

      if (dragState.kind === 'move') {
        clampFramePosition(dragState.frameEl, e.clientX - dragState.offsetX, e.clientY - dragState.offsetY);
      } else if (dragState.kind === 'resize') {
        let { l, t, r, b, edge, areaW, areaH, minW, minH, frameEl, id } = dragState;
        const dx = e.clientX - dragState.startX;
        const dy = e.clientY - dragState.startY;
        if (edge.includes('w')) l = Math.max(0, Math.min(l + dx, r - minW));
        if (edge.includes('e')) r = Math.min(areaW, Math.max(r + dx, l + minW));
        if (edge.includes('n')) t = Math.max(0, Math.min(t + dy, b - minH));
        if (edge.includes('s')) b = Math.min(areaH, Math.max(b + dy, t + minH));
        const rect = {
          x: (100 * l) / areaW,
          y: (100 * t) / areaH,
          w: (100 * (r - l)) / areaW,
          h: (100 * (b - t)) / areaH,
          max: false,
        };
        state.bounds[id] = rect;
        Object.assign(frameEl.style, {
          left: `${rect.x}%`,
          top: `${rect.y}%`,
          width: `${rect.w}%`,
          height: `${rect.h}%`,
        });
      }
    }, { signal: ac.signal });

    const endDrag = () => {
      if (!dragState) return;
      const finished = dragState;
      dragState = null;
      emitWindowState();
      if (finished.kind === 'resize') {
        apps.get(finished.id)?.onResize?.({ maximized: false, bounds: state.bounds[finished.id] });
      }
    };

    document.addEventListener('pointerup', endDrag, { signal: ac.signal });
    document.addEventListener('pointercancel', endDrag, { signal: ac.signal });
    window.addEventListener('resize', () => {
      if (!destroyed && !state.paused) fitAllNonMaxFrames();
    }, { signal: ac.signal });

    // 平台事件总线联动
    if (busScope) {
      busScope.on('desktop:open-app', (payload) => {
        if (payload?.appId) openWindow(payload.appId, payload.params || {});
      });
      busScope.on('teacher:quiet-changed', (payload) => {
        setQuiet(Boolean(payload?.quietMode));
      });
      busScope.on('teacher:pause-changed', (payload) => {
        setPaused(Boolean(payload?.paused));
      });
      busScope.on('lesson:hero-changed', (payload) => {
        if (payload?.hero) {
          state.user = {
            id: payload.hero.id,
            name: payload.hero.name,
            title: payload.hero.deskLabel || payload.hero.title || '',
            avatar: payload.hero.avatar || '',
          };
          renderStartMenu();
        }
      });
      busScope.on('lesson:act-changed', (payload) => {
        if (payload?.actId) state.currentActId = payload.actId;
        if (Number.isFinite(payload?.actIndex)) state.currentActIndex = payload.actIndex + 1;
        renderChrome();
      });
    }

    if (ctx.shortcutManager?.pushEscLayer) {
      ctx.shortcutManager.pushEscLayer({
        id: 'ag14-desktop-internal',
        priority: 20,
        onDismiss: () => {
          if (handleEscape()) return;
          const topId = getFocusedId();
          if (topId) closeWindow(topId);
        },
        shouldConsume: () => state.startMenu || Boolean(getFocusedId()),
      });
    }
  }

  function setQuiet(b) {
    state.quiet = Boolean(b);
    if (state.quiet) {
      state.toast = null;
      state.pulsing.clear();
    }
    renderChrome();
  }

  function setPaused(b) {
    state.paused = Boolean(b);
    if (state.paused) dragState = null;
    renderTaskbar();
  }

  function setMuted(b) {
    state.muted = Boolean(b);
    renderTaskbar();
  }

  function setEnvBadge(info) {
    state.envBadge = normalizeEnvBadge(info);
    renderTaskbar();
  }

  function setTrayActions(actions) {
    state.trayActions = Array.isArray(actions) ? [...actions] : [];
    renderTaskbar();
  }

  function getWindows() {
    return state.opened.map((id) => {
      const app = apps.get(id);
      const b = state.bounds[id] || {};
      return {
        id,
        title: resolveTitle(app),
        visible: state.stack.includes(id),
        focused: getFocusedId() === id,
        maximized: b.max ?? Boolean(app?.max),
      };
    });
  }

  function getState() {
    return {
      opened: [...state.opened],
      stack: [...state.stack],
      bounds: JSON.parse(JSON.stringify(state.bounds)),
      quiet: state.quiet,
      paused: state.paused,
      muted: state.muted,
    };
  }

  function restoreState(snap) {
    if (!snap || destroyed) return;
    if (snap.bounds && typeof snap.bounds === 'object') {
      state.bounds = JSON.parse(JSON.stringify(snap.bounds));
    }
    if (Array.isArray(snap.opened)) {
      for (const id of snap.opened) {
        if (apps.has(resolveId(id))) openWindow(id);
      }
    }
    if (Array.isArray(snap.stack)) {
      state.stack = snap.stack.map(resolveId).filter((id) => apps.has(id));
      syncStackVisibility();
      renderChrome();
      emitWindowState();
    }
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    dragState = null;
    clearInterval(clockTimer);
    clearTimeout(toastTimer);
    clockTimer = null;
    toastTimer = null;
    ac.abort();
    busScope?.dispose?.();
    try { ctx.shortcutManager?.popEscLayer?.('ag14-desktop-internal'); } catch {}

    for (const [id, entry] of windowNodes.entries()) {
      try { entry.unmount?.(); } catch {}
      try { apps.get(id)?.destroy?.(); } catch {}
      entry.frameEl.remove();
    }
    windowNodes.clear();

    for (const app of apps.values()) {
      try { app.destroy?.(); } catch {}
    }
    apps.clear();
    aliasMap.clear();
    state.pulsing.clear();

    if (rootEl) {
      rootEl.remove();
      rootEl = null;
    }
    container.innerHTML = '';
  }

  buildShell();

  // 注册初始传入的应用清单（兼容数组或 createSharedApps() 实例）
  if (Array.isArray(ctx.apps)) {
    for (const appSpec of ctx.apps) registerApp(appSpec);
  } else if (ctx.apps && typeof ctx.apps.listAppDescriptors === 'function') {
    for (const appSpec of ctx.apps.listAppDescriptors()) registerApp(appSpec);
  }

  return {
    openWindow,
    closeWindow,
    focusWindow,
    minimizeWindow,
    toggleMaximize,
    showDesktop,
    getWindows,
    setQuiet,
    setPaused,
    setMuted,
    setEnvBadge,
    setTrayActions,
    openFile,
    hasApp,
    registerApp,
    unregisterApp,
    notify,
    pulseApp,
    handleEscape,
    render: renderChrome,
    getState,
    restoreState,
    destroy,
  };
}

export default createDesktopManager;
