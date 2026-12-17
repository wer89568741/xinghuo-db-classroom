/**
 * AG14 共享“此电脑 / 文件资源管理器”与“虚拟回收站”（原生 ESM，零硬编码）
 * - 模拟模式明确标注虚拟路径（manifest.desktop.vfs），绝不伪装成真实物理磁盘已写入。
 * - 真实模式仅展示后端许可范围内已核实的文件、路径、修改时间与字节大小，并施加只读保护。
 * - 回收站仅处理 deletableInRecycleBin === true 的虚拟练习文件，严禁触碰任何受保护或真实文件。
 * - 完整实现 destroy()，切课零残留。
 */

import { icon } from './icons.js';

const READONLY_MSG = '受保护或已核实的课堂文件已进入只读保护，不能在此删除、重命名或移动。';

const STATUS_LABELS = {
  ok: '正常',
  missing: '文件缺失',
  moved: '文件已移走',
  permission_denied: '权限不足',
  history_incomplete: '历史不完整',
  virtual: '虚拟路径',
};

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function nowStamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function normPath(p) {
  return String(p || '').trim().replaceAll('\\', '/').replace(/\/+$/g, '') || '/';
}

function normWinPath(p) {
  return String(p || '').trim().replaceAll('/', '\\').replace(/\\+$/g, '');
}

function samePath(a, b) {
  return normPath(a).toLowerCase() === normPath(b).toLowerCase();
}

function prettyBytes(n) {
  if (!Number.isFinite(n)) return '';
  if (n < 1024) return `${n.toLocaleString('zh-CN')} 字节`;
  if (n < 1048576) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1048576).toFixed(2)} MB`;
}

function textBytes(str) {
  try {
    return new TextEncoder().encode(String(str || '')).length;
  } catch {
    return String(str || '').length;
  }
}

function iconForFile(file) {
  if (file.dir) return file.kind || 'folder';
  if (file.icon) return file.icon;
  const ext = String(file.ext || file.name?.split('.').pop() || '').toLowerCase();
  if (ext === 'sql') return 'script';
  if (ext === 'json') return 'json';
  if (['bak', 'trn'].includes(ext)) return 'media';
  return 'note';
}

function typeLabelForFile(file) {
  if (file.dir) return '文件夹';
  if (file.fileType || file.type) return file.fileType || file.type;
  const ext = String(file.ext || file.name?.split('.').pop() || '').toLowerCase();
  if (ext === 'sql') return 'SQL 脚本';
  if (ext === 'json') return 'JSON 数据文档';
  if (ext === 'bak') return '数据库备份';
  if (ext === 'trn') return '事务日志备份';
  if (ext === 'md') return '说明文档';
  if (ext === 'csv' || ext === 'xlsx') return '业务表格';
  return '文本文档';
}

export function createFileExplorer(options = {}) {
  const {
    vfs = null,
    runMode = 'teaching-simulation',
    listVerifiedFiles = null,
    onOpenFile = null,
    onToast = null,
    onChange = null,
    bus = null,
  } = options;

  let currentRunMode = runMode;
  let destroyed = false;
  let realFilesCache = [];
  let realMountsCache = [];
  let realLoadError = '';
  let loadingReal = false;
  let refreshTimer = null;

  const virtualDriveLabel = vfs?.virtualDriveLabel || '模拟工作区 (V:) · 虚拟路径';
  const configuredFolders = Array.isArray(vfs?.folders) ? vfs.folders : [];
  const configuredFiles = Array.isArray(vfs?.files) ? vfs.files : [];

  const state = {
    views: {
      'file-explorer': { path: 'home', back: [], forward: [], sel: [], anchor: '', sort: 'name', descending: false, search: '', addressEdit: false, error: '' },
      'recycle-bin': { path: 'bin', back: [], forward: [], sel: [], anchor: '', sort: 'name', descending: false, search: '', addressEdit: false, error: '' },
    },
    files: configuredFiles.map((f, idx) => ({
      id: f.id || `vf-${idx + 1}`,
      name: f.name || `文件-${idx + 1}.txt`,
      path: normPath(f.path || '/workspace'),
      ext: f.ext || (f.name?.includes('.') ? f.name.split('.').pop() : 'txt'),
      bytes: Number.isFinite(f.bytes) ? f.bytes : (f.content ? textBytes(f.content) : null),
      sizeLabel: f.sizeLabel || '',
      modifiedAt: f.modifiedAt || nowStamp(),
      content: f.content || '',
      contentRef: f.contentRef || '',
      openWith: f.openWith || '',
      deletableInRecycleBin: Boolean(f.deletableInRecycleBin),
      isVirtual: f.isVirtual !== false,
      fileType: f.fileType || '',
    })),
    bin: {},
    popup: null,
    menu: null,
  };

  if (!state.files.some((f) => f.deletableInRecycleBin)) {
    state.files.push({
      id: 'vf-practice-note',
      name: '课堂练习草稿.txt',
      path: '/practice',
      ext: 'txt',
      bytes: textBytes('虚拟练习文件：可在回收站模拟删除与还原，不触碰任何本机文件。'),
      modifiedAt: nowStamp(),
      content: '虚拟练习文件：可在回收站模拟删除与还原，不触碰任何本机文件。',
      openWith: '',
      deletableInRecycleBin: true,
      isVirtual: true,
      fileType: '虚拟练习文档',
    });
  }

  const mountedContainers = new Map();
  let overlayHost = null;
  const ac = new AbortController();

  function isRealMode() {
    const m = String(currentRunMode || '').toLowerCase();
    return m === 'real' || m === 'live' || m.endsWith('-live');
  }

  function isBinFull() {
    return Object.keys(state.bin).length > 0;
  }

  function emitChange() {
    onChange?.();
    renderAll();
  }

  function getFileFolderRawPath(file) {
    const p = normPath(file.path || '/workspace');
    if (p.endsWith('/' + file.name)) {
      return normPath(p.slice(0, -(file.name.length + 1)));
    }
    return p;
  }

  function buildVirtualFolders() {
    const folderMap = new Map();
    const addFolder = (rawPath, labelText) => {
      const p = normPath(rawPath);
      if (p === '/' || p === 'home' || p === 'bin') return;
      const key = p.toLowerCase();
      if (!folderMap.has(key)) {
        const seg = p.split('/').filter(Boolean).at(-1) || p;
        folderMap.set(key, {
          id: `vdir:${p}`,
          rawPath: p,
          name: labelText || seg,
          dir: true,
          kind: 'folder',
          parent: 'home',
          isVirtual: true,
          type: '虚拟文件夹',
        });
      }
    };

    for (const f of configuredFolders) {
      addFolder(f.path || f.id, f.label || f.name);
    }
    for (const file of state.files) {
      const parentDir = getFileFolderRawPath(file);
      addFolder(parentDir, parentDir === '/practice' ? '虚拟练习文件' : '');
    }
    return Array.from(folderMap.values());
  }

  function getRealMounts() {
    if (!isRealMode()) return [];
    return realMountsCache.map((m, idx) => ({
      id: `rmount:${normWinPath(m.path || m.id || String(idx))}`,
      rawPath: normWinPath(m.path || ''),
      name: m.label || normWinPath(m.path || `许可目录 ${idx + 1}`),
      dir: true,
      kind: 'drive',
      parent: 'home',
      isVirtual: false,
      mount: m,
      type: '后端许可只读目录',
    }));
  }

  function locationOf(pathId) {
    if (pathId === 'home') return { id: 'home', name: '此电脑', kind: 'pc', parent: null };
    if (pathId === 'bin') return { id: 'bin', name: '回收站', kind: isBinFull() ? 'bin-full' : 'bin', parent: null };
    const vFolder = buildVirtualFolders().find((d) => samePath(d.id, pathId) || samePath(d.rawPath, pathId));
    if (vFolder) return vFolder;
    const rMount = getRealMounts().find((m) => samePath(m.id, pathId) || samePath(m.rawPath, pathId));
    if (rMount) return rMount;
    return null;
  }

  function displayPath(pathId) {
    if (pathId === 'home') return isRealMode() ? '此电脑（真实核实模式）' : `此电脑（${virtualDriveLabel}）`;
    if (pathId === 'bin') return '回收站（仅虚拟练习文件）';
    const loc = locationOf(pathId);
    if (!loc) return '此电脑';
    if (loc.isVirtual) return `虚拟路径 · ${virtualDriveLabel}\\${loc.name}`;
    return loc.rawPath || loc.name;
  }

  function entriesAt(pathId) {
    if (pathId === 'home') {
      return [...buildVirtualFolders(), ...getRealMounts()];
    }
    if (pathId === 'bin') {
      return state.files
        .filter((f) => Boolean(state.bin[f.id]))
        .map((f) => ({
          ...f,
          kind: iconForFile(f),
          type: typeLabelForFile(f),
          deletedAt: state.bin[f.id].deletedAt,
          fromLabel: state.bin[f.id].fromLabel || '虚拟练习文件',
          practice: true,
        }));
    }
    const loc = locationOf(pathId);
    if (!loc) return [];
    if (loc.isVirtual) {
      return state.files
        .filter((f) => !state.bin[f.id] && samePath(`vdir:${getFileFolderRawPath(f)}`, loc.id))
        .map((f) => ({
          ...f,
          kind: iconForFile(f),
          type: typeLabelForFile(f),
          practice: Boolean(f.deletableInRecycleBin),
          displayFullPath: `虚拟路径 · ${virtualDriveLabel}\\${loc.name}\\${f.name}`,
        }));
    }
    return realFilesCache
      .filter((rf) => !rf.mountPath || samePath(rf.mountPath, loc.rawPath) || normWinPath(rf.file || '').toLowerCase().startsWith(normWinPath(loc.rawPath).toLowerCase()))
      .map((rf, idx) => ({
        id: rf.id || `rfile:${rf.file || idx}`,
        name: rf.name || normWinPath(rf.file || '').split('\\').at(-1) || `file-${idx}`,
        file: rf.file || '',
        bytes: Number.isFinite(rf.bytes) ? rf.bytes : null,
        modifiedAt: rf.modified || rf.modifiedAt || '',
        status: rf.status || (rf.error ? 'missing' : 'ok'),
        error: rf.error || '',
        kind: iconForFile(rf),
        type: typeLabelForFile(rf),
        isVirtual: false,
        practice: false,
        deletableInRecycleBin: false,
        chainVerified: Boolean(rf.chainVerified),
        displayFullPath: rf.file || `${loc.rawPath}\\${rf.name || ''}`,
      }));
  }

  function sortedRows(view) {
    const q = view.search.trim().toLowerCase();
    const list = entriesAt(view.path).filter((x) => !q || String(x.name || '').toLowerCase().includes(q));
    if (view.path === 'home') return list;
    const valOf = (x, key) => {
      if (key === 'bytes') return Number.isFinite(x.bytes) ? x.bytes : -1;
      if (key === 'modified') return x.modifiedAt || '';
      if (key === 'deleted') return x.deletedAt || '';
      if (key === 'type') return x.type || '';
      if (key === 'attributes') return x.practice ? '虚拟练习' : (x.isVirtual ? '虚拟只读' : '实机只读');
      return x.name || '';
    };
    const cmp = (a, b) => (
      typeof a === 'number' && typeof b === 'number'
        ? a - b
        : String(a).localeCompare(String(b), 'zh-CN', { numeric: true })
    );
    return list.sort((a, b) => (
      Number(Boolean(b.dir)) - Number(Boolean(a.dir))
      || (view.descending ? -1 : 1) * (cmp(valOf(a, view.sort), valOf(b, view.sort)) || cmp(a.name, b.name))
    ));
  }

  function viewOf(winId) {
    const key = winId === 'recycle-bin' || winId === 'bin' ? 'recycle-bin' : 'file-explorer';
    const v = state.views[key];
    if (!locationOf(v.path)) {
      v.path = key === 'recycle-bin' ? 'bin' : 'home';
      v.sel = [];
    }
    return v;
  }

  async function refreshRealFiles({ silent = false } = {}) {
    if (!isRealMode() || typeof listVerifiedFiles !== 'function' || destroyed) return;
    loadingReal = true;
    if (!silent) realLoadError = '';
    renderAll();
    try {
      const res = await listVerifiedFiles();
      if (destroyed) return;
      realMountsCache = Array.isArray(res?.mounts) ? res.mounts : [];
      realFilesCache = Array.isArray(res?.files || res?.disk) ? (res.files || res.disk) : [];
      if (res?.error) realLoadError = String(res.error);
    } catch (err) {
      if (!destroyed) realLoadError = err?.message || '未能读取后端许可文件清单。';
    } finally {
      loadingReal = false;
      if (!destroyed) renderAll();
    }
  }

  function toolBtn(act, glyph, label, val = '', disabled = false, showText = false, tip = '') {
    return `<button type="button" class="fs-tool" data-fs-act="${act}" data-fs-val="${esc(val)}" aria-label="${esc(label)}" title="${esc(tip || label)}" ${disabled ? 'disabled' : ''}>${icon(glyph)}${showText ? ` ${esc(label)}` : ''}</button>`;
  }

  function statusBadge(x) {
    if (x.dir) return '';
    if (x.isVirtual) {
      return x.practice
        ? '<span class="fs-badge fs-badge-sim" title="虚拟练习文件，可在回收站模拟删除/还原">虚拟练习</span>'
        : '<span class="fs-badge fs-badge-sim" title="虚拟课堂文件（只读）">虚拟路径</span>';
    }
    const st = x.status || 'ok';
    if (st === 'ok') {
      return x.chainVerified
        ? '<span class="fs-badge fs-badge-ok" title="已通过后端校验">已验链</span>'
        : '<span class="fs-badge fs-badge-ok" title="后端已核实">已核实</span>';
    }
    const cls = st === 'history_incomplete' ? 'fs-badge-warn' : 'fs-badge-err';
    return `<span class="fs-badge ${cls}" title="${esc(x.error || STATUS_LABELS[st] || st)}">${esc(STATUS_LABELS[st] || st)}</span>`;
  }

  function attrText(x) {
    if (x.practice) return '虚拟练习（可删）';
    if (x.dir) return x.isVirtual ? '虚拟目录 · 只读' : '后端许可目录 · 只读';
    return x.isVirtual ? '虚拟路径 · 只读' : '实机核实 · 只读保护';
  }

  function renderHome(v) {
    const list = sortedRows(v);
    const vDirs = list.filter((x) => x.isVirtual);
    const rDirs = list.filter((x) => !x.isVirtual);
    const groups = [
      { label: `虚拟工作区目录（${virtualDriveLabel}）`, items: vDirs, empty: '当前课次未配置额外虚拟目录。' },
      {
        label: isRealMode() ? '后端许可实机目录（只读浏览）' : '本地磁盘目录（当前为模拟模式）',
        items: rDirs,
        empty: isRealMode()
          ? (loadingReal ? '正在向后端核实许可目录…' : (realLoadError || '后端暂未返回许可目录。'))
          : '当前处于模拟模式，不扫描本机真实磁盘；所有文件均显示为虚拟路径。',
      },
    ];

    return groups.map((g) => `
      <h3 class="fs-group">⌄　${esc(g.label)} (${g.items.length})</h3>
      <div class="fs-tiles">
        ${g.items.map((x) => `
          <div tabindex="0" role="button" data-entry="${esc(x.id)}" aria-selected="${v.sel.includes(x.id)}">
            ${icon(x.kind)}
            <div>
              <div>${esc(x.name)}</div>
              <small>${x.isVirtual ? '虚拟路径 · 教学模拟' : esc(x.rawPath || '已核实许可目录')}</small>
            </div>
          </div>
        `).join('')}
        ${g.items.length ? '' : `<p class="fs-empty">${esc(g.empty)}</p>`}
      </div>
    `).join('');
  }

  function renderDetails(v) {
    const isBin = v.path === 'bin';
    const cols = isBin
      ? [['name', '名称'], ['from', '原位置'], ['deleted', '删除日期'], ['bytes', '大小']]
      : [['name', '名称'], ['modified', '修改日期'], ['type', '类型'], ['bytes', '大小'], ['attributes', '属性']];
    const list = sortedRows(v);
    return `
      <table class="fs-table">
        <thead>
          <tr>
            ${cols.map(([key, lbl]) => `
              <th class="col-${key}" aria-sort="${v.sort === key ? (v.descending ? 'descending' : 'ascending') : 'none'}">
                <button type="button" data-fs-act="sort" data-fs-val="${key}">${esc(lbl)}${v.sort === key ? (v.descending ? ' ﹀' : ' ︿') : ''}</button>
              </th>
            `).join('')}
          </tr>
        </thead>
        <tbody>
          ${list.map((x) => {
            const sizeTxt = x.sizeLabel || (Number.isFinite(x.bytes) ? prettyBytes(x.bytes) : (x.error ? '不可用' : '—'));
            const rowCls = x.status && x.status !== 'ok' && !x.isVirtual ? 'fs-row-err' : '';
            return `
              <tr class="${rowCls}" tabindex="0" data-entry="${esc(x.id)}" aria-selected="${v.sel.includes(x.id)}" title="${esc(x.displayFullPath || x.name)}">
                <td><span>${icon(x.kind)}<span class="fs-name-text">${esc(x.name)}</span>${statusBadge(x)}</span></td>
                ${isBin
                  ? `<td>${esc(x.fromLabel)}</td><td>${esc(x.deletedAt)}</td>`
                  : `<td>${esc(x.modifiedAt || '—')}</td><td>${esc(x.type || '')}</td>`}
                <td ${Number.isFinite(x.bytes) ? `data-bytes="${x.bytes}"` : ''}>${esc(sizeTxt)}</td>
                ${isBin ? '' : `<td class="col-attributes">${esc(attrText(x))}</td>`}
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
      ${list.length ? '' : `<p class="fs-empty">${v.search ? '没有符合条件的项目。' : (isBin ? '回收站为空（仅收纳允许模拟删除的虚拟练习文件）。' : '此文件夹为空。')}</p>`}
    `;
  }

  function renderWindowHtml(winId) {
    const isBinWin = winId === 'recycle-bin' || winId === 'bin';
    const v = viewOf(winId);
    const dir = locationOf(v.path) || locationOf('home');
    const list = sortedRows(v);
    const sel = list.filter((x) => v.sel.includes(x.id));
    const canDelete = !isBinWin && sel.length > 0 && sel.every((x) => x.practice);
    const vFolders = buildVirtualFolders();
    const rMounts = getRealMounts();

    const alerts = [];
    if (v.error) alerts.push({ level: 'error', text: v.error });
    if (realLoadError && isRealMode()) alerts.push({ level: 'error', text: realLoadError });
    if (!isBinWin && !isRealMode()) {
      alerts.push({ level: 'info', text: `当前为模拟模式：所有目录与文件均标注为“${virtualDriveLabel}”，不修改本机磁盘。` });
    }

    const navHtml = `
      <nav class="fs-nav">
        <button type="button" data-fs-act="go" data-fs-val="home" class="${v.path === 'home' ? 'on' : ''}">${icon('pc')}<span>此电脑</span></button>
        <hr>
        ${vFolders.map((d) => `<button type="button" data-fs-act="go" data-fs-val="${esc(d.id)}" class="${samePath(v.path, d.id) ? 'on' : ''}">${icon('folder')}<span>${esc(d.name)}</span></button>`).join('')}
        ${rMounts.length ? `<hr>${rMounts.map((m) => `<button type="button" data-fs-act="go" data-fs-val="${esc(m.id)}" class="${samePath(v.path, m.id) ? 'on' : ''}">${icon('drive')}<span>${esc(m.name)}</span></button>`).join('')}` : ''}
        <hr>
        <button type="button" data-fs-act="go" data-fs-val="bin" class="${v.path === 'bin' ? 'on' : ''}">${icon(isBinFull() ? 'bin-full' : 'bin')}<span>回收站</span></button>
      </nav>
    `;

    const addrHtml = v.addressEdit
      ? `<input class="fs-address-edit" data-fs-addr-input value="${esc(displayPath(v.path))}" aria-label="地址">`
      : `<div class="fs-crumbs">
          <button type="button" data-fs-act="go" data-fs-val="home">${icon('pc')} 此电脑</button>
          ${v.path !== 'home' ? `<span>›</span><button type="button" data-fs-act="go" data-fs-val="${esc(v.path)}">${esc(dir.name)}</button>` : ''}
          <button type="button" class="crumb-fill" data-fs-act="addr-edit" title="查看/复制路径 (Ctrl+L)" aria-label="编辑地址"></button>
        </div>`;

    const cmdHtml = isBinWin
      ? `${toolBtn('recover', 'restore', '还原所选项目', '', !sel.length, true)}${toolBtn('empty', 'trash', '清空回收站', '', !isBinFull(), true)}`
      : `${toolBtn('delete', 'trash', '删除', '', !sel.length, true, canDelete ? '移至虚拟回收站' : READONLY_MSG)}`;

    return `
      <div class="fs" data-fs-win="${esc(winId)}">
        <div class="fs-location">
          ${toolBtn('back', 'back', '返回', '', !v.back.length)}
          ${toolBtn('forward', 'forward', '前进', '', !v.forward.length)}
          ${toolBtn('up', 'up', '上一级', '', !dir.parent)}
          ${toolBtn('refresh', 'refresh', '刷新 (F5)')}
          <div class="fs-address" title="${esc(displayPath(v.path))}">${addrHtml}</div>
          <label class="fs-search">${icon('search')}<input type="search" data-fs-search value="${esc(v.search)}" placeholder="在 ${esc(dir.name)} 中搜索" aria-label="搜索当前文件夹"></label>
        </div>
        <div class="fs-command">
          ${cmdHtml}
          ${toolBtn('props', 'info', '属性', '', sel.length !== 1, true)}
          <span class="spacer"></span>
          <span class="fs-layout">${icon('list')} ${v.path === 'home' ? '平铺' : '详细信息'}</span>
        </div>
        <div class="fs-panels">
          ${navHtml}
          <section class="fs-content">
            ${alerts.length ? `<div class="fs-alerts">${alerts.map((a) => `<div class="fs-error fs-alert-${a.level}" role="alert">${esc(a.text)}</div>`).join('')}</div>` : ''}
            <div class="fs-items">${v.path === 'home' ? renderHome(v) : renderDetails(v)}</div>
          </section>
        </div>
        <footer class="fs-status">
          <span>${list.length} 个项目</span>
          <span class="fs-count">${sel.length ? `已选择 ${sel.length} 个项目` : ''}</span>
          <span class="spacer"></span>
          <span class="fs-path-hint" title="${esc(displayPath(v.path))}">${esc(displayPath(v.path))}</span>
          <span>${loadingReal ? '正在核实…' : (isBinWin ? '仅虚拟练习文件' : (isRealMode() ? '实机只读保护' : '虚拟路径'))}</span>
        </footer>
      </div>
    `;
  }

  function renderOverlay() {
    if (!overlayHost) return;
    if (state.popup) {
      const { kind, item: x } = state.popup;
      const isProps = kind === 'properties';
      const isEmpty = kind === 'empty';
      const titleTxt = isProps ? `${x.name} 属性` : (isEmpty ? '清空虚拟回收站' : '删除虚拟练习文件');
      const row = (k, val) => `<dt>${esc(k)}</dt><dd>${esc(val)}</dd>`;
      const bodyHtml = isProps
        ? `<div class="fs-properties"><b>常规</b><section>
            <h3>${icon(x.kind || 'note')}<span>${esc(x.name)}</span>${statusBadge(x)}</h3>
            <dl>
              ${row('文件名称', x.name)}
              ${row('文件类型', x.type || typeLabelForFile(x))}
              ${row('所在位置', x.displayFullPath || x.file || displayPath(viewOf(state.popup.winId).path))}
              ${row('文件大小', x.sizeLabel || (Number.isFinite(x.bytes) ? prettyBytes(x.bytes) : '—'))}
              ${x.modifiedAt ? row('修改日期', x.modifiedAt) : ''}
              ${x.deletedAt ? row('原位置', x.fromLabel || '虚拟练习文件') + row('删除日期', x.deletedAt) : ''}
              ${row('属性与保护', attrText(x))}
              ${x.content ? row('文件内容', x.content.slice(0, 320)) : ''}
            </dl>
            ${x.practice ? '' : `<p class="fs-readonly-note">${esc(READONLY_MSG)}</p>`}
          </section></div>`
        : `<p>${isEmpty ? '确定永久移除回收站中的所有虚拟练习文件吗？' : '确定将选中的虚拟练习文件移至回收站吗？'}<br>仅作用于当前课堂的虚拟练习文件，绝不会更改电脑上的实际文件。</p>`;

      overlayHost.innerHTML = `
        <div class="fs-shade" data-fs-overlay>
          <section class="fs-popup" role="dialog" aria-modal="true" aria-label="${esc(titleTxt)}">
            <header>${icon(isProps ? (x.kind || 'note') : 'bin')} <span>${esc(titleTxt)}</span><span class="spacer"></span>${toolBtn('popup-cancel', 'close', '关闭')}</header>
            ${bodyHtml}
            <footer>
              <button type="button" data-fs-act="popup-ok">确定</button>
              ${isProps ? '' : '<button type="button" data-fs-act="popup-cancel">取消</button>'}
            </footer>
          </section>
        </div>
      `;
      return;
    }

    if (state.menu) {
      const { winId, x, y } = state.menu;
      const isBinWin = winId === 'recycle-bin' || winId === 'bin';
      const v = viewOf(winId);
      const sel = sortedRows(v).filter((item) => v.sel.includes(item.id));
      const canDelete = !isBinWin && sel.length > 0 && sel.every((item) => item.practice);
      const itemsHtml = !sel.length
        ? `<button type="button" data-fs-act="refresh" data-fs-win-target="${esc(winId)}">刷新</button>${isBinWin ? `<button type="button" data-fs-act="empty" data-fs-win-target="${esc(winId)}" ${isBinFull() ? '' : 'disabled'}>清空回收站</button>` : ''}`
        : (isBinWin
            ? `<button type="button" data-fs-act="recover" data-fs-win-target="${esc(winId)}">还原所选项目</button><hr><button type="button" data-fs-act="props" data-fs-win-target="${esc(winId)}" ${sel.length === 1 ? '' : 'disabled'}>属性</button>`
            : `<button type="button" data-fs-act="open" data-fs-win-target="${esc(winId)}" ${sel.length === 1 ? '' : 'disabled'}>打开</button>
               ${canDelete
                 ? `<button type="button" data-fs-act="delete" data-fs-win-target="${esc(winId)}">删除（移至虚拟回收站）</button>`
                 : `<hr><button type="button" disabled title="${esc(READONLY_MSG)}">重命名（只读保护）</button>
                    <button type="button" disabled title="${esc(READONLY_MSG)}">删除（只读保护）</button>`}
               <hr><button type="button" data-fs-act="props" data-fs-win-target="${esc(winId)}" ${sel.length === 1 ? '' : 'disabled'}>属性</button>`);
      overlayHost.innerHTML = `<div class="fs-menu" role="menu" style="left:${Math.max(6, Math.min(window.innerWidth - 230, x))}px;top:${Math.max(6, Math.min(window.innerHeight - 210, y))}px">${itemsHtml}</div>`;
      return;
    }

    overlayHost.innerHTML = '';
  }

  function renderOne(winId, el) {
    if (!el || destroyed) return;
    el.innerHTML = renderWindowHtml(winId);
    const addrInput = el.querySelector('[data-fs-addr-input]');
    if (addrInput) {
      addrInput.focus();
      addrInput.select();
    }
  }

  function renderAll() {
    if (destroyed) return;
    for (const [winId, el] of mountedContainers.entries()) {
      if (el.isConnected) renderOne(winId, el);
    }
    renderOverlay();
  }

  function navigate(winId, targetPath, mode = '') {
    const v = viewOf(winId);
    v.addressEdit = false;
    v.error = '';
    const loc = locationOf(targetPath);
    if (!loc) {
      v.error = '找不到该位置。此电脑仅显示当前课次已配置的虚拟目录或后端许可目录。';
      renderAll();
      return;
    }
    if (loc.id === 'bin' && winId !== 'recycle-bin') {
      bus?.emit?.('desktop:open-app', { appId: 'recycle-bin' });
      return;
    }
    if (loc.id !== 'bin' && winId === 'recycle-bin') {
      state.views['file-explorer'].path = loc.id;
      bus?.emit?.('desktop:open-app', { appId: 'file-explorer' });
      renderAll();
      return;
    }
    if (loc.id !== v.path) {
      if (mode === 'back') v.forward.push(v.path);
      else {
        v.back.push(v.path);
        if (!mode) v.forward = [];
      }
      v.path = loc.id;
      v.sel = [];
      v.anchor = '';
      v.search = '';
    }
    state.menu = null;
    renderAll();
  }

  function openEntry(winId, entry) {
    if (!entry) return;
    if (entry.dir) {
      navigate(winId, entry.id);
      return;
    }
    if (typeof onOpenFile === 'function') {
      const handled = onOpenFile(entry);
      if (handled) return;
    }
    if (entry.openWith && bus) {
      bus.emit('desktop:open-app', { appId: entry.openWith, params: { file: entry } });
      return;
    }
    state.popup = { winId, kind: 'properties', item: entry };
    renderOverlay();
  }

  function handleAction(winId, act, val) {
    const v = viewOf(winId);
    const list = sortedRows(v);
    const sel = list.filter((x) => v.sel.includes(x.id));
    state.menu = null;

    if (act === 'go') return navigate(winId, val);
    if (act === 'back' && v.back.length) return navigate(winId, v.back.pop(), 'back');
    if (act === 'forward' && v.forward.length) return navigate(winId, v.forward.pop(), 'forward');
    if (act === 'up') {
      const cur = locationOf(v.path);
      if (cur?.parent) navigate(winId, cur.parent);
      return;
    }
    if (act === 'refresh') {
      v.error = '';
      if (isRealMode()) refreshRealFiles({ silent: false });
      else renderAll();
      return;
    }
    if (act === 'addr-edit') {
      v.addressEdit = true;
      renderAll();
      return;
    }
    if (act === 'sort') {
      v.descending = v.sort === val ? !v.descending : false;
      v.sort = val;
      renderAll();
      return;
    }
    if (act === 'open' && sel.length === 1) {
      openEntry(winId, sel[0]);
      return;
    }
    if (act === 'props' && sel.length === 1) {
      state.popup = { winId, kind: 'properties', item: sel[0] };
      renderOverlay();
      return;
    }
    if (act === 'delete') {
      if (!sel.length) return;
      if (!sel.every((x) => x.practice && x.deletableInRecycleBin)) {
        onToast?.(READONLY_MSG);
        return;
      }
      state.popup = { winId, kind: 'delete', ids: sel.map((x) => x.id) };
      renderOverlay();
      return;
    }
    if (act === 'recover' && v.path === 'bin') {
      for (const item of sel) {
        if (item.practice) delete state.bin[item.id];
      }
      v.sel = [];
      emitChange();
      return;
    }
    if (act === 'empty' && v.path === 'bin' && isBinFull()) {
      state.popup = { winId, kind: 'empty' };
      renderOverlay();
      return;
    }
    if (act === 'popup-cancel') {
      state.popup = null;
      renderOverlay();
      return;
    }
    if (act === 'popup-ok' && state.popup) {
      const pop = state.popup;
      state.popup = null;
      if (pop.kind === 'delete') {
        const curDir = locationOf(viewOf(pop.winId).path);
        for (const f of state.files) {
          if (pop.ids.includes(f.id) && f.deletableInRecycleBin) {
            state.bin[f.id] = { deletedAt: nowStamp(), fromLabel: curDir?.name || '虚拟练习文件' };
          }
        }
        viewOf(pop.winId).sel = [];
        emitChange();
      } else if (pop.kind === 'empty') {
        state.files = state.files.filter((f) => !(state.bin[f.id] && f.deletableInRecycleBin));
        state.bin = {};
        viewOf('recycle-bin').sel = [];
        emitChange();
      } else {
        renderOverlay();
      }
    }
  }

  function ensureOverlayHost(rootEl) {
    if (overlayHost && overlayHost.isConnected) return;
    const hostParent = rootEl.closest('.ag-work-desktop, .work-desktop') || document.body;
    overlayHost = document.createElement('div');
    overlayHost.className = 'ag-fs-overlay-host';
    hostParent.appendChild(overlayHost);

    overlayHost.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-fs-act]');
      if (!btn || btn.disabled) return;
      const act = btn.dataset.fsAct;
      const winId = btn.dataset.fsWinTarget || state.popup?.winId || state.menu?.winId || 'file-explorer';
      handleAction(winId, act, btn.dataset.fsVal || '');
    }, { signal: ac.signal });
  }

  function mountWindow(winId, bodyEl) {
    mountedContainers.set(winId, bodyEl);
    ensureOverlayHost(bodyEl);
    renderOne(winId, bodyEl);

    if (isRealMode() && winId === 'file-explorer' && !realMountsCache.length && !loadingReal) {
      refreshRealFiles({ silent: true });
    }

    bodyEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-fs-act]');
      if (btn && !btn.disabled) {
        handleAction(winId, btn.dataset.fsAct, btn.dataset.fsVal || '');
        return;
      }
      const entryEl = e.target.closest('[data-entry]');
      const v = viewOf(winId);
      if (entryEl) {
        const entryId = entryEl.dataset.entry;
        const ids = sortedRows(v).map((x) => x.id);
        if (e.shiftKey && v.anchor && ids.includes(v.anchor)) {
          const a = ids.indexOf(v.anchor);
          const b = ids.indexOf(entryId);
          v.sel = ids.slice(Math.min(a, b), Math.max(a, b) + 1);
        } else if (e.ctrlKey || e.metaKey) {
          v.anchor = entryId;
          v.sel = v.sel.includes(entryId) ? v.sel.filter((k) => k !== entryId) : [...v.sel, entryId];
        } else {
          v.anchor = entryId;
          v.sel = [entryId];
        }
        renderOne(winId, bodyEl);
      } else if (e.target.closest('.fs-items')) {
        v.sel = [];
        renderOne(winId, bodyEl);
      }
    }, { signal: ac.signal });

    bodyEl.addEventListener('dblclick', (e) => {
      const entryEl = e.target.closest('[data-entry]');
      if (!entryEl) return;
      const v = viewOf(winId);
      const item = entriesAt(v.path).find((x) => x.id === entryEl.dataset.entry);
      if (item) openEntry(winId, item);
    }, { signal: ac.signal });

    bodyEl.addEventListener('contextmenu', (e) => {
      if (!e.target.closest('.fs-items')) return;
      e.preventDefault();
      const v = viewOf(winId);
      const entryEl = e.target.closest('[data-entry]');
      if (entryEl) {
        const entryId = entryEl.dataset.entry;
        if (!v.sel.includes(entryId)) {
          v.sel = [entryId];
          v.anchor = entryId;
          renderOne(winId, bodyEl);
        }
      } else {
        v.sel = [];
        renderOne(winId, bodyEl);
      }
      state.menu = { winId, x: e.clientX, y: e.clientY };
      renderOverlay();
    }, { signal: ac.signal });

    bodyEl.addEventListener('input', (e) => {
      const inp = e.target.closest('[data-fs-search]');
      if (!inp) return;
      const v = viewOf(winId);
      v.search = inp.value;
      const itemsEl = bodyEl.querySelector('.fs-items');
      if (itemsEl) itemsEl.innerHTML = v.path === 'home' ? renderHome(v) : renderDetails(v);
    }, { signal: ac.signal });

    bodyEl.addEventListener('keydown', (e) => {
      const v = viewOf(winId);
      if (e.target.matches('[data-fs-addr-input]')) {
        if (e.key === 'Escape' || e.key === 'Enter') {
          e.preventDefault();
          v.addressEdit = false;
          renderOne(winId, bodyEl);
        }
        return;
      }
      if ((e.ctrlKey && e.key.toLowerCase() === 'l') || e.key === 'F4') {
        e.preventDefault();
        v.addressEdit = true;
        renderOne(winId, bodyEl);
      } else if (e.key === 'F5') {
        e.preventDefault();
        handleAction(winId, 'refresh', '');
      } else if (e.key === 'Delete') {
        e.preventDefault();
        handleAction(winId, 'delete', '');
      } else if (e.key === 'Backspace' && !e.target.matches('input,textarea')) {
        e.preventDefault();
        handleAction(winId, 'back', '');
      }
    }, { signal: ac.signal });
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('pointerdown', (e) => {
      if (state.menu && !e.target.closest('.fs-menu')) {
        state.menu = null;
        renderOverlay();
      }
    }, { signal: ac.signal });
  }

  function handleEscape() {
    if (state.popup) {
      state.popup = null;
      renderOverlay();
      return true;
    }
    if (state.menu) {
      state.menu = null;
      renderOverlay();
      return true;
    }
    return false;
  }

  function openFileByPath(filePath) {
    const target = state.files.find((f) => (
      !state.bin[f.id]
      && (samePath(f.path, filePath) || samePath(`${f.path}/${f.name}`, filePath) || f.id === filePath || f.name === filePath)
    ));
    if (target) {
      openEntry('file-explorer', { ...target, kind: iconForFile(target), type: typeLabelForFile(target) });
      return true;
    }
    return false;
  }

  function addVirtualFile(fileSpec) {
    if (!fileSpec?.name) return;
    const id = fileSpec.id || `vf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const existingIdx = state.files.findIndex((f) => f.id === id);
    const entry = {
      id,
      name: fileSpec.name,
      path: normPath(fileSpec.path || '/workspace'),
      ext: fileSpec.ext || (fileSpec.name.includes('.') ? fileSpec.name.split('.').pop() : 'txt'),
      bytes: Number.isFinite(fileSpec.bytes) ? fileSpec.bytes : textBytes(fileSpec.content || ''),
      sizeLabel: fileSpec.sizeLabel || '',
      modifiedAt: fileSpec.modifiedAt || nowStamp(),
      content: fileSpec.content || '',
      openWith: fileSpec.openWith || '',
      deletableInRecycleBin: Boolean(fileSpec.deletableInRecycleBin),
      isVirtual: true,
      fileType: fileSpec.fileType || '',
    };
    if (existingIdx >= 0) state.files[existingIdx] = entry;
    else state.files.push(entry);
    emitChange();
  }

  function setRunMode(mode) {
    currentRunMode = mode;
    if (isRealMode()) refreshRealFiles({ silent: true });
    else renderAll();
  }

  function getDescriptors() {
    return [
      {
        id: 'file-explorer',
        aliases: ['pc'],
        label: '此电脑',
        title: () => locationOf(viewOf('file-explorer').path)?.name || '此电脑',
        icon: (small) => icon(small ? 'folder' : 'pc'),
        order: 1,
        max: false,
        x: 10,
        y: 6,
        w: 76,
        h: 78,
        pin: true,
        desktop: true,
        mount: (bodyEl) => mountWindow('file-explorer', bodyEl),
        onShow: () => {
          if (isRealMode()) refreshRealFiles({ silent: true });
        },
        handleEscape,
      },
      {
        id: 'recycle-bin',
        aliases: ['bin'],
        label: '回收站',
        title: '回收站',
        icon: () => icon(isBinFull() ? 'bin-full' : 'bin'),
        order: 99,
        max: false,
        x: 16,
        y: 10,
        w: 70,
        h: 72,
        pin: false,
        desktop: true,
        mount: (bodyEl) => mountWindow('recycle-bin', bodyEl),
        handleEscape,
      },
    ];
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    clearTimeout(refreshTimer);
    ac.abort();
    mountedContainers.clear();
    if (overlayHost) {
      overlayHost.remove();
      overlayHost = null;
    }
  }

  return {
    getDescriptors,
    openFileByPath,
    addVirtualFile,
    setRunMode,
    refreshRealFiles,
    handleEscape,
    isBinFull,
    getState: () => ({ files: state.files, bin: { ...state.bin } }),
    restoreState: (snap) => {
      if (snap?.bin) state.bin = { ...snap.bin };
      renderAll();
    },
    destroy,
  };
}

export default createFileExplorer;
