// AG13 P0 · 网页版 SSMS 布局精修、可拖分隔线、列宽调整、长路径浮层与统一环境标识
// 全局命名空间：window.SSMSLayout24
;(function(g){
'use strict'

const STORAGE_KEY = 'xinghuo-e24-ssms-layout-v1'
const DEFAULTS = Object.freeze({
  version: 1,
  oeWidthPct: 24,
  resultsSplitPct: 52,
  codeScale: 1.0,
  resultsExpanded: false
})

const PATH_RE = /([A-Za-z]:\\|\\\\|\.(?:bak|trn|mdf|ldf|ndf|sql)\b)/i
const supportsPointer = typeof g.PointerEvent === 'function'

let activeRoot = null
let activeOpts = null
let cachedPrefs = null
let tooltipEl = null
let tooltipTarget = null
let resizeRaf = 0
let resizeBound = false

function clamp(v, min, max){
  const n = Number(v)
  if(!Number.isFinite(n)) return min
  return Math.min(max, Math.max(min, n))
}

function round1(v){
  return Math.round(v * 10) / 10
}

function round2(v){
  return Math.round(v * 100) / 100
}

function loadPrefs(){
  if(cachedPrefs) return { ...cachedPrefs }
  try{
    const raw = g.localStorage?.getItem(STORAGE_KEY)
    if(raw){
      const parsed = JSON.parse(raw)
      cachedPrefs = {
        version: 1,
        oeWidthPct: clamp(parsed.oeWidthPct ?? DEFAULTS.oeWidthPct, 14, 48),
        resultsSplitPct: clamp(parsed.resultsSplitPct ?? DEFAULTS.resultsSplitPct, 18, 84),
        codeScale: clamp(parsed.codeScale ?? DEFAULTS.codeScale, 0.8, 1.65),
        resultsExpanded: !!parsed.resultsExpanded
      }
      return { ...cachedPrefs }
    }
  }catch{}
  cachedPrefs = { ...DEFAULTS }
  return { ...cachedPrefs }
}

function savePrefs(next){
  cachedPrefs = {
    version: 1,
    oeWidthPct: round1(clamp(next.oeWidthPct ?? DEFAULTS.oeWidthPct, 14, 48)),
    resultsSplitPct: round1(clamp(next.resultsSplitPct ?? DEFAULTS.resultsSplitPct, 18, 84)),
    codeScale: round2(clamp(next.codeScale ?? DEFAULTS.codeScale, 0.8, 1.65)),
    resultsExpanded: !!next.resultsExpanded
  }
  try{
    g.localStorage?.setItem(STORAGE_KEY, JSON.stringify(cachedPrefs))
  }catch{}
  return { ...cachedPrefs }
}

function getBounds(root){
  const w = Math.max(320, root?.clientWidth || g.innerWidth || 1280)
  const h = Math.max(240, root?.clientHeight || g.innerHeight || 720)
  // 多分辨率自适应钳制（2560 / 1920 / 1366 / 1280 / 1024）
  let minOePx = 175
  let maxOePx = 460
  let maxOePct = 42
  if(w <= 1080){
    minOePx = 155
    maxOePx = Math.min(310, w * 0.32)
    maxOePct = 32
  }else if(w <= 1400){
    minOePx = 175
    maxOePx = Math.min(380, w * 0.36)
    maxOePct = 36
  }else if(w > 1960){
    // 2K / 2560 宽屏限制对象资源管理器最大像素宽度，避免浪费编辑与对比空间
    minOePx = 220
    maxOePx = 460
    maxOePct = 28
  }
  const oeMinPct = clamp((minOePx / w) * 100, 12, 26)
  const oeMaxPct = clamp(Math.min((maxOePx / w) * 100, maxOePct), oeMinPct + 4, 46)

  const stack = root?.querySelector('.query-stack')
  const sh = Math.max(200, stack?.clientHeight || (h - 140))
  const resMinPx = Math.min(120, sh * 0.24)
  const codeMinPx = Math.min(96, sh * 0.18)
  const resMinPct = clamp((resMinPx / sh) * 100, 18, 35)
  const resMaxPct = clamp(((sh - codeMinPx) / sh) * 100, Math.max(resMinPct + 10, 62), 84)

  return { w, h, sh, oeMinPct, oeMaxPct, resMinPct, resMaxPct, compact: w <= 1080 }
}

function clampPrefs(prefs, root){
  const b = getBounds(root)
  return {
    ...prefs,
    oeWidthPct: round1(clamp(prefs.oeWidthPct, b.oeMinPct, b.oeMaxPct)),
    resultsSplitPct: round1(clamp(prefs.resultsSplitPct, b.resMinPct, b.resMaxPct)),
    codeScale: round2(clamp(prefs.codeScale, 0.8, 1.65)),
    resultsExpanded: !!prefs.resultsExpanded,
    _compact: b.compact
  }
}

function syncStudioState(clamped){
  const sql = g.UI24?.S?.sql
  if(!sql) return
  sql.width = clamped.oeWidthPct
  sql.rows = clamped.resultsSplitPct
}

function applyLayout(root, prefs){
  if(!root) return null
  const clamped = clampPrefs(prefs, root)
  root.classList.add('ssms-polished')
  root.classList.toggle('ssms-compact', clamped._compact)
  root.style.setProperty('--oe', clamped.oeWidthPct + '%')
  root.style.setProperty('--split', clamped.resultsSplitPct + '%')
  root.style.setProperty('--ssms-code-scale', String(clamped.codeScale))

  const sqlPanel = g.UI24?.S?.sql?.panel
  const expanded = sqlPanel ? sqlPanel === 'results' : clamped.resultsExpanded
  root.classList.toggle('ssms-results-expanded', expanded)
  syncStudioState(clamped)

  const readout = root.querySelector('.ssms-font-readout')
  if(readout) readout.textContent = Math.round(clamped.codeScale * 100) + '%'

  const expBtn = root.querySelector('[data-ssms-act="toggle-results"]')
  if(expBtn){
    expBtn.textContent = expanded ? '恢复默认' : '放大查看'
    expBtn.classList.toggle('is-active', expanded)
    expBtn.setAttribute('aria-pressed', String(expanded))
  }
  return clamped
}

/* ---------- 统一环境标识与状态栏净化 ---------- */
function resolveEnvInfo(opts){
  const S = opts?.state || g.UI24?.S
  const R = opts?.runtime || g.UI24?.R
  const path = S?.path || 'C'
  const ready = typeof opts?.ready === 'boolean' ? opts.ready : !!R?.sqlReady
  const db = S?.sql?.db || 'master'
  const root = S?.meta?.root || ''
  const spaceSuffix = root ? ` · 当前空间：${root}` : ''
  const server = S?.meta?.server || ''
  const version = S?.meta?.version || ''

  if(path === 'C'){
    return {
      env: 'sim',
      badge: `教学模拟 · ${db}`,
      statusAuth: '教学模拟环境',
      footLeft: `本地演练实例 · 四表实验环境${spaceSuffix}`,
      db,
      root
    }
  }
  if(ready){
    const inst = server && server !== '离线课堂' ? server : '本机实例'
    const ver = version && version !== '教学模拟' ? `SQL Server ${version}` : 'SQL Server'
    return {
      env: 'live',
      badge: `真实数据库 · ${inst} · ${db}`,
      statusAuth: 'Windows 身份验证',
      footLeft: `${inst} · ${ver}${spaceSuffix}`,
      db,
      root
    }
  }
  return {
    env: 'pending',
    badge: `实连待核对 · ${db}`,
    statusAuth: '等待连接确认',
    footLeft: (server && server !== '离线课堂' ? `${server} · 未连接` : '本机 SQL Server · 待核对') + spaceSuffix,
    db,
    root
  }
}

function normalizeChrome(root, opts){
  const info = resolveEnvInfo(opts)
  root.dataset.env = info.env

  // 1) 顶部菜单栏唯一环境徽章
  const menu = root.querySelector('.ss-menu')
  if(menu){
    const legacy = menu.querySelector('.source')
    let badge = menu.querySelector('.ssms-env-badge')
    if(!badge){
      badge = document.createElement('span')
      badge.className = 'ssms-env-badge'
      if(legacy) legacy.replaceWith(badge)
      else menu.appendChild(badge)
    }else if(legacy){
      legacy.remove()
    }
    badge.dataset.env = info.env
    badge.textContent = info.badge
    badge.title = info.env === 'live'
      ? '已连接教师机本机 SQL Server 实例'
      : info.env === 'sim'
        ? '当前处于断网教学模拟环境，所有查询与恢复均为四表快照演练'
        : '本机 SQL Server 连接尚未确认，请点击刷新或切至教学模拟'
  }

  // 2) 状态栏右侧：彻底消除“master 离线”连写歧义
  const strip = root.querySelector('.status-strip')
  if(strip){
    const firstSpan = strip.querySelector('span:first-child')
    const spacer = strip.querySelector('.spacer')
    if(firstSpan && spacer){
      // 保留状态文本和耗时（如有）
      const rawTail = []
      let node = spacer.nextSibling
      while(node){
        const next = node.nextSibling
        if(node.nodeType === 3) rawTail.push(node.textContent || '')
        if(!node.classList?.contains('ssms-status-meta')) node.remove()
        node = next
      }
      const msMatch = rawTail.join(' ').match(/(\d+\s*ms)/i)
      let meta = strip.querySelector('.ssms-status-meta')
      if(!meta){
        meta = document.createElement('span')
        meta.className = 'ssms-status-meta'
        strip.appendChild(meta)
      }
      const parts = []
      if(msMatch) parts.push(`<span>${msMatch[1]}</span>`)
      parts.push(`<span class="ssms-status-db">数据库: ${escapeHtml(info.db)}</span>`)
      parts.push(`<span class="ssms-sep">|</span><span>${escapeHtml(info.statusAuth)}</span>`)
      meta.innerHTML = parts.join('')
    }
  }

  // 3) 底部状态条左侧：消除“离线课堂 教学模拟”重复堆砌
  const foot = root.querySelector('.ss-foot')
  if(foot){
    const leftSpan = foot.querySelector('span:first-child')
    if(leftSpan && !leftSpan.classList.contains('recovery-note')){
      leftSpan.textContent = info.footLeft
    }
  }

  // 4) 对象资源管理器根节点在模拟模式下更贴近真实 SSMS 命名
  if(info.env === 'sim'){
    const serverBtn = root.querySelector('.node[data-node="server"] .node-title')
    if(serverBtn){
      for(const n of serverBtn.childNodes){
        if(n.nodeType === 3 && n.textContent.includes('离线课堂')){
          n.textContent = 'LOCAL-SIM (SQL Server 教学演练)'
        }
      }
    }
  }

  // 5) 结果栏副标去重：不再重复“教学模拟”或“目标库：”前缀，只保留清晰的结果来源库名
  const miniSrc = root.querySelector('.res-tabs .mini-result-source')
  if(miniSrc){
    const raw = (miniSrc.textContent || '').trim()
    const cleaned = raw
      .replace(/^(教学模拟|SQL Server\s*·\s*教师机)\s+/, '')
      .replace(/^(?:目标库\s*[:：]\s*)+/, '')
      .trim()
    if(cleaned) miniSrc.textContent = `目标库：${cleaned}`
  }

  // 6) 标签栏溢出左右滚动导航（解决 7+ SQL 标签溢出无导航问题）
  const sqlTabs = root.querySelector('.sql-tabs')
  if(sqlTabs && !sqlTabs.parentElement?.classList.contains('ssms-tabs-wrap')){
    const wrap = document.createElement('div')
    wrap.className = 'ssms-tabs-wrap'
    sqlTabs.parentNode.insertBefore(wrap, sqlTabs)
    wrap.appendChild(sqlTabs)
    const prevBtn = document.createElement('button')
    prevBtn.type = 'button'
    prevBtn.className = 'ssms-tab-scroll-btn'
    prevBtn.dataset.ssmsAct = 'tab-prev'
    prevBtn.title = '向左滚动标签页'
    prevBtn.textContent = '‹'
    const nextBtn = document.createElement('button')
    nextBtn.type = 'button'
    nextBtn.className = 'ssms-tab-scroll-btn'
    nextBtn.dataset.ssmsAct = 'tab-next'
    nextBtn.title = '向右滚动标签页'
    nextBtn.textContent = '›'
    wrap.appendChild(prevBtn)
    wrap.appendChild(nextBtn)
  }
  const wrap = root.querySelector('.ssms-tabs-wrap')
  if(wrap && sqlTabs){
    const overflow = sqlTabs.scrollWidth > sqlTabs.clientWidth + 4
    wrap.querySelectorAll('.ssms-tab-scroll-btn').forEach(b => { b.hidden = !overflow })
  }
}

function escapeHtml(s){
  return String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]))
}

/* ---------- 工具栏与结果区快捷控件 ---------- */
function injectQuickControls(root, prefs){
  const tools = root.querySelector('.ss-tools')
  if(tools && !tools.querySelector('.ssms-quick-group')){
    const group = document.createElement('span')
    group.className = 'ssms-quick-group'
    group.innerHTML =
      `<button type="button" class="ssms-quick-btn" data-ssms-act="font-dec" title="缩小 SQL 编辑器与结果字号" aria-label="缩小 SQL 字号">A−</button>` +
      `<span class="ssms-font-readout" title="SQL 区域字号比例">${Math.round(prefs.codeScale * 100)}%</span>` +
      `<button type="button" class="ssms-quick-btn" data-ssms-act="font-inc" title="放大 SQL 编辑器与结果字号" aria-label="放大 SQL 字号">A＋</button>` +
      `<button type="button" class="ssms-quick-btn" data-ssms-act="reset-layout" title="一键恢复默认窗格比例、字号与列宽">重置布局</button>`
    tools.appendChild(group)
  }

  const resTabs = root.querySelector('.res-tabs')
  if(resTabs){
    // 结果集数量提示（四库对比等 5 张表场景一目了然）
    const setCount = root.querySelectorAll('.res-body .result-set').length
    let countEl = resTabs.querySelector('.ssms-set-count')
    if(setCount > 1){
      if(!countEl){
        countEl = document.createElement('span')
        countEl.className = 'ssms-set-count'
        const spacer = resTabs.querySelector('.spacer')
        if(spacer) resTabs.insertBefore(countEl, spacer)
        else resTabs.appendChild(countEl)
      }
      countEl.textContent = `共 ${setCount} 个结果表`
    }else if(countEl){
      countEl.remove()
    }

    // 统一“放大查看 / 恢复默认”按钮
    const nativePanelBtn = resTabs.querySelector('button[data-act="panel"][data-v="results"]')
    let expBtn = resTabs.querySelector('[data-ssms-act="toggle-results"]')
    if(!expBtn){
      expBtn = document.createElement('button')
      expBtn.type = 'button'
      expBtn.className = 'ssms-quick-btn ssms-res-expand-btn'
      expBtn.dataset.ssmsAct = 'toggle-results'
      expBtn.title = '一键放大结果区域或恢复默认分栏'
      if(nativePanelBtn){
        nativePanelBtn.hidden = true
        resTabs.insertBefore(expBtn, nativePanelBtn)
      }else{
        resTabs.appendChild(expBtn)
      }
    }
  }
}

/* ---------- 垂直/水平可拖分隔线（双指针与鼠标支持 + 键盘微调 + 双击复位） ---------- */
function bindSashes(root){
  const sashes = root.querySelectorAll('[data-sash="cols"], [data-sash="rows"]')
  sashes.forEach(sash => {
    if(sash.dataset.ssmsBound === '1') return
    sash.dataset.ssmsBound = '1'
    const kind = sash.dataset.sash
    sash.tabIndex = 0
    sash.setAttribute('role', 'separator')
    sash.setAttribute('aria-orientation', kind === 'cols' ? 'vertical' : 'horizontal')
    sash.title = kind === 'cols'
      ? '拖动调整对象资源管理器宽度（双击恢复默认）'
      : '拖动调整结果区高度（双击恢复默认）'

    const startDrag = (ev) => {
      if(ev.button !== undefined && ev.button !== 0) return
      ev.preventDefault()
      ev.stopPropagation()

      const container = sash.parentElement
      if(!container) return
      const rect = container.getBoundingClientRect()
      const isPointer = ev.type === 'pointerdown'
      sash.classList.add('dragging')
      document.body.classList.add(kind === 'cols' ? 'ssms-resizing-cols' : 'ssms-resizing-rows')

      if(isPointer && sash.setPointerCapture){
        try{ sash.setPointerCapture(ev.pointerId) }catch{}
      }

      const onMove = (moveEv) => {
        const cur = loadPrefs()
        const b = getBounds(root)
        if(kind === 'cols'){
          const pct = ((moveEv.clientX - rect.left) / Math.max(1, rect.width)) * 100
          cur.oeWidthPct = clamp(pct, b.oeMinPct, b.oeMaxPct)
        }else{
          const pct = ((rect.bottom - moveEv.clientY) / Math.max(1, rect.height)) * 100
          cur.resultsSplitPct = clamp(pct, b.resMinPct, b.resMaxPct)
        }
        applyLayout(root, cur)
        cachedPrefs = { ...cur }
      }

      const onEnd = () => {
        sash.classList.remove('dragging')
        document.body.classList.remove('ssms-resizing-cols', 'ssms-resizing-rows')
        if(isPointer){
          g.removeEventListener('pointermove', onMove)
          g.removeEventListener('pointerup', onEnd)
          g.removeEventListener('pointercancel', onEnd)
        }else{
          g.removeEventListener('mousemove', onMove)
          g.removeEventListener('mouseup', onEnd)
        }
        savePrefs(loadPrefs())
        g.UI24?.defer?.()
      }

      if(isPointer){
        g.addEventListener('pointermove', onMove)
        g.addEventListener('pointerup', onEnd)
        g.addEventListener('pointercancel', onEnd)
      }else{
        g.addEventListener('mousemove', onMove)
        g.addEventListener('mouseup', onEnd)
      }
    }

    if(supportsPointer){
      sash.addEventListener('pointerdown', startDrag)
    }else{
      sash.addEventListener('mousedown', startDrag)
    }

    sash.addEventListener('dblclick', (ev) => {
      ev.preventDefault()
      ev.stopPropagation()
      const cur = loadPrefs()
      if(kind === 'cols') cur.oeWidthPct = DEFAULTS.oeWidthPct
      else cur.resultsSplitPct = DEFAULTS.resultsSplitPct
      const saved = savePrefs(cur)
      applyLayout(root, saved)
      g.UI24?.defer?.()
    })

    sash.addEventListener('keydown', (ev) => {
      const step = ev.shiftKey ? 5 : 2
      const cur = loadPrefs()
      let changed = false
      if(kind === 'cols'){
        if(ev.key === 'ArrowLeft'){ cur.oeWidthPct -= step; changed = true }
        else if(ev.key === 'ArrowRight'){ cur.oeWidthPct += step; changed = true }
        else if(ev.key === 'Home' || ev.key === 'Enter'){ cur.oeWidthPct = DEFAULTS.oeWidthPct; changed = true }
      }else{
        if(ev.key === 'ArrowUp'){ cur.resultsSplitPct += step; changed = true }
        else if(ev.key === 'ArrowDown'){ cur.resultsSplitPct -= step; changed = true }
        else if(ev.key === 'Home' || ev.key === 'Enter'){ cur.resultsSplitPct = DEFAULTS.resultsSplitPct; changed = true }
      }
      if(changed){
        ev.preventDefault()
        const applied = applyLayout(root, cur)
        if(applied) savePrefs(applied)
      }
    })
  })
}

/* ---------- 结果表格列宽拖拽与长路径悬浮浮层 ---------- */
function ensureTooltip(){
  if(tooltipEl && document.body.contains(tooltipEl)) return tooltipEl
  tooltipEl = document.createElement('div')
  tooltipEl.className = 'ssms-cell-tooltip'
  tooltipEl.setAttribute('role', 'tooltip')
  tooltipEl.hidden = true
  document.body.appendChild(tooltipEl)
  return tooltipEl
}

function isSsmsInteractive(cell){
  if(!cell || !cell.isConnected) return false
  if(document.querySelector('#layer .win-shade, #layer .modal-shade')) return false
  const win = cell.closest('[data-window]')
  if(win && !win.classList.contains('front')) return false
  return true
}

function showTooltip(cell, text, isPath){
  if(!isSsmsInteractive(cell)){
    hideTooltip()
    return
  }
  const tip = ensureTooltip()
  tooltipTarget = cell
  tip.hidden = false
  tip.textContent = text
  tip.classList.toggle('is-path', !!isPath)
  tip.classList.add('visible')

  const rect = cell.getBoundingClientRect()
  const vw = g.innerWidth || 1280
  const vh = g.innerHeight || 720
  tip.style.left = '0px'
  tip.style.top = '0px'
  const tw = tip.offsetWidth || 240
  const th = tip.offsetHeight || 40

  let left = rect.left
  if(left + tw > vw - 12) left = Math.max(12, vw - tw - 12)
  let top = rect.bottom + 6
  if(top + th > vh - 12) top = Math.max(12, rect.top - th - 6)

  tip.style.left = Math.round(left) + 'px'
  tip.style.top = Math.round(top) + 'px'
}

function hideTooltip(){
  tooltipTarget = null
  if(tooltipEl){
    tooltipEl.classList.remove('visible')
    tooltipEl.hidden = true
    tooltipEl.textContent = ''
  }
}

function ensureColGroup(table){
  let cg = table.querySelector('colgroup')
  const ths = [...table.querySelectorAll('thead th')]
  if(!ths.length) return null
  if(!cg){
    cg = document.createElement('colgroup')
    const widths = ths.map((th, idx) => {
      const measured = Math.ceil(th.getBoundingClientRect().width)
      if(idx === 0) return Math.max(36, Math.min(54, measured || 40))
      return Math.max(72, measured || 110)
    })
    widths.forEach(w => {
      const col = document.createElement('col')
      col.style.width = w + 'px'
      cg.appendChild(col)
    })
    table.insertBefore(cg, table.firstChild)
    table.style.tableLayout = 'fixed'
    table.style.width = widths.reduce((a, b) => a + b, 0) + 'px'
  }
  return cg
}

function updateTableTotalWidth(table, cg){
  const cols = [...cg.querySelectorAll('col')]
  const total = cols.reduce((sum, col) => sum + (parseFloat(col.style.width) || 96), 0)
  table.style.width = Math.ceil(total) + 'px'
}

function measureNaturalColWidth(table, colIdx){
  let maxLen = 6
  const th = table.querySelectorAll('thead th')[colIdx]
  if(th) maxLen = Math.max(maxLen, (th.textContent || '').trim().length)
  table.querySelectorAll('tbody tr').forEach(tr => {
    const cell = tr.children[colIdx]
    if(cell) maxLen = Math.max(maxLen, (cell.textContent || '').trim().length)
  })
  return Math.round(clamp(maxLen * 9.5 + 34, 72, 680))
}

function enhanceGrids(root){
  const tables = root.querySelectorAll('.res-body .result-set table.grid')
  tables.forEach(table => {
    const ths = [...table.querySelectorAll('thead th')]
    const priceCols = new Set()
    ths.forEach((th, idx) => {
      const label = (th.textContent || '').trim()
      if(label === 'Price' || label === '原库售价') priceCols.add(idx)
    })

    // 标记长路径、长文本单元格及 06 事故 1 元异常售价警示
    table.querySelectorAll('tbody tr').forEach(tr => {
      const cells = [...tr.children]
      cells.forEach((cell, idx) => {
        if(cell.tagName !== 'TD') return
        const text = (cell.textContent || '').trim()
        if(!text) return
        if(priceCols.has(idx) && /^1(?:\.00?)?$/.test(text)){
          cell.classList.add('ssms-price-alert')
          cell.title = '异常售价（1.00 元）'
        }
        const isPath = PATH_RE.test(text)
        if(isPath) cell.classList.add('ssms-path-cell')
        if(isPath || text.length >= 24){
          cell.classList.add('ssms-long-cell')
          cell.dataset.fullText = text
        }
      })
    })

    // 为每一列头挂载可拖动列宽手柄
    ths.forEach((th, colIdx) => {
      if(colIdx === 0) return // 行号列不拖
      if(th.querySelector('.ssms-col-resizer')) return
      const handle = document.createElement('span')
      handle.className = 'ssms-col-resizer'
      handle.dataset.colIdx = String(colIdx)
      handle.title = '拖动调整列宽（双击自适应）'

      const startColResize = (ev) => {
        if(ev.button !== undefined && ev.button !== 0) return
        ev.preventDefault()
        ev.stopPropagation()
        hideTooltip()

        const cg = ensureColGroup(table)
        if(!cg) return
        const col = cg.children[colIdx]
        if(!col) return

        const startX = ev.clientX
        const startW = parseFloat(col.style.width) || th.getBoundingClientRect().width || 110
        const isPointer = ev.type === 'pointerdown'
        handle.classList.add('dragging')
        document.body.classList.add('ssms-resizing-cols')

        const onMove = (moveEv) => {
          const nextW = Math.round(clamp(startW + (moveEv.clientX - startX), 56, 900))
          col.style.width = nextW + 'px'
          updateTableTotalWidth(table, cg)
        }
        const onEnd = () => {
          handle.classList.remove('dragging')
          document.body.classList.remove('ssms-resizing-cols')
          if(isPointer){
            g.removeEventListener('pointermove', onMove)
            g.removeEventListener('pointerup', onEnd)
            g.removeEventListener('pointercancel', onEnd)
          }else{
            g.removeEventListener('mousemove', onMove)
            g.removeEventListener('mouseup', onEnd)
          }
        }

        if(isPointer){
          g.addEventListener('pointermove', onMove)
          g.addEventListener('pointerup', onEnd)
          g.addEventListener('pointercancel', onEnd)
        }else{
          g.addEventListener('mousemove', onMove)
          g.addEventListener('mouseup', onEnd)
        }
      }

      if(supportsPointer) handle.addEventListener('pointerdown', startColResize)
      else handle.addEventListener('mousedown', startColResize)

      handle.addEventListener('dblclick', (ev) => {
        ev.preventDefault()
        ev.stopPropagation()
        const cg = ensureColGroup(table)
        const col = cg?.children[colIdx]
        if(!col) return
        col.style.width = measureNaturalColWidth(table, colIdx) + 'px'
        updateTableTotalWidth(table, cg)
      })

      th.appendChild(handle)
    })
  })
}

/* ---------- 事件委托（工具栏快捷按钮 + 长单元格悬浮提示） ---------- */
function bindRootDelegation(root){
  if(root.dataset.ssmsDelegated === '1') return
  root.dataset.ssmsDelegated = '1'

  root.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-ssms-act]')
    if(!btn || !root.contains(btn)) return
    ev.preventDefault()
    ev.stopPropagation()
    const act = btn.dataset.ssmsAct
    if(act === 'font-inc') adjustCodeFont(0.1, root)
    else if(act === 'font-dec') adjustCodeFont(-0.1, root)
    else if(act === 'reset-layout') reset(root)
    else if(act === 'toggle-results') toggleExpandResults(root)
    else if(act === 'tab-prev' || act === 'tab-next'){
      const sqlTabs = root.querySelector('.sql-tabs')
      if(sqlTabs) sqlTabs.scrollBy({ left: act === 'tab-prev' ? -180 : 180, behavior: 'smooth' })
    }
  })

  root.addEventListener('pointerover', (ev) => {
    const td = ev.target.closest('td.ssms-long-cell')
    if(!td || !root.contains(td)) return
    const text = td.dataset.fullText || (td.textContent || '').trim()
    if(!text) return
    const clipped = td.scrollWidth > td.clientWidth + 1
    if(clipped || td.classList.contains('ssms-path-cell')){
      showTooltip(td, text, td.classList.contains('ssms-path-cell'))
    }
  })

  root.addEventListener('pointerout', (ev) => {
    if(!tooltipTarget) return
    const td = ev.target.closest('td.ssms-long-cell')
    if(td && td === tooltipTarget && !td.contains(ev.relatedTarget)){
      hideTooltip()
    }
  })

  const resBody = root.querySelector('.res-body')
  if(resBody) resBody.addEventListener('scroll', hideTooltip, { passive: true })
}

function bindGlobalResize(){
  if(resizeBound) return
  resizeBound = true
  g.addEventListener('resize', () => {
    hideTooltip()
    if(!activeRoot || !document.body.contains(activeRoot)) return
    cancelAnimationFrame(resizeRaf)
    resizeRaf = requestAnimationFrame(() => {
      if(!activeRoot || !document.body.contains(activeRoot)) return
      applyLayout(activeRoot, loadPrefs())
      hideTooltip()
    })
  })
  // 防止长路径浮层在点击、按键、滚动、失焦、切窗或 DOM 重绘后粘滞在屏幕上
  document.addEventListener('pointerdown', hideTooltip, true)
  document.addEventListener('mousedown', hideTooltip, true)
  document.addEventListener('keydown', hideTooltip, true)
  document.addEventListener('scroll', hideTooltip, true)
  g.addEventListener('blur', hideTooltip)
  document.addEventListener('pointermove', (ev) => {
    if(!tooltipTarget) return
    if(!isSsmsInteractive(tooltipTarget)){
      hideTooltip()
      return
    }
    const hovered = ev.target?.closest?.('td.ssms-long-cell')
    if(hovered !== tooltipTarget) hideTooltip()
  }, { passive: true })
}

/* ---------- 公开控制方法 ---------- */
function adjustCodeFont(delta, rootEl){
  const root = rootEl || activeRoot || document.querySelector('.studio')
  const cur = loadPrefs()
  cur.codeScale = round2(clamp(cur.codeScale + Number(delta || 0), 0.8, 1.65))
  const saved = savePrefs(cur)
  if(root) applyLayout(root, saved)
  return saved
}

function toggleExpandResults(rootEl){
  const root = rootEl || activeRoot || document.querySelector('.studio')
  const cur = loadPrefs()
  const sql = g.UI24?.S?.sql
  if(sql){
    const nextExpanded = sql.panel !== 'results'
    sql.panel = nextExpanded ? 'results' : 'both'
    cur.resultsExpanded = nextExpanded
    savePrefs(cur)
    if(typeof activeOpts?.onToggleResults === 'function'){
      activeOpts.onToggleResults(nextExpanded)
    }else if(typeof g.UI24?.render === 'function'){
      g.UI24.render()
    }else if(root){
      applyLayout(root, cur)
    }
    return nextExpanded
  }
  cur.resultsExpanded = !cur.resultsExpanded
  const saved = savePrefs(cur)
  if(root) applyLayout(root, saved)
  return saved.resultsExpanded
}

function reset(rootEl){
  const root = rootEl || activeRoot || document.querySelector('.studio')
  const saved = savePrefs({ ...DEFAULTS })
  const sql = g.UI24?.S?.sql
  if(sql){
    sql.width = saved.oeWidthPct
    sql.rows = saved.resultsSplitPct
    sql.panel = 'both'
  }
  if(root){
    // 清除手动调整过的列宽
    root.querySelectorAll('.res-body .result-set table.grid').forEach(table => {
      table.querySelector('colgroup')?.remove()
      table.style.tableLayout = ''
      table.style.width = ''
    })
    applyLayout(root, saved)
  }
  hideTooltip()
  if(typeof activeOpts?.onReset === 'function') activeOpts.onReset(saved)
  else if(sql && typeof g.UI24?.render === 'function') g.UI24.render()
  g.UI24?.toast?.('SSMS 窗格比例、字号与列宽已恢复默认')
  return saved
}

function attach(rootEl, prefs){
  hideTooltip()
  const root = rootEl || document.querySelector('.studio')
  if(!root) return null
  activeRoot = root
  activeOpts = prefs && typeof prefs === 'object' ? prefs : null

  const stored = loadPrefs()
  const merged = { ...stored }
  if(prefs && typeof prefs === 'object'){
    if(prefs.oeWidthPct != null) merged.oeWidthPct = prefs.oeWidthPct
    if(prefs.resultsSplitPct != null) merged.resultsSplitPct = prefs.resultsSplitPct
    if(prefs.codeScale != null) merged.codeScale = prefs.codeScale
    if(typeof prefs.resultsExpanded === 'boolean') merged.resultsExpanded = prefs.resultsExpanded
  }

  normalizeChrome(root, activeOpts)
  injectQuickControls(root, merged)
  const applied = applyLayout(root, merged)
  bindSashes(root)
  enhanceGrids(root)
  bindRootDelegation(root)
  bindGlobalResize()

  return {
    prefs: applied,
    reset: () => reset(root),
    toggleExpandResults: () => toggleExpandResults(root),
    adjustCodeFont: (delta) => adjustCodeFont(delta, root)
  }
}

function detach(rootEl){
  const root = rootEl || activeRoot
  hideTooltip()
  if(root === activeRoot){
    activeRoot = null
    activeOpts = null
  }
}

g.SSMSLayout24 = {
  STORAGE_KEY,
  DEFAULTS,
  attach,
  detach,
  getPrefs: loadPrefs,
  setPrefs: (partial, rootEl) => {
    const next = savePrefs({ ...loadPrefs(), ...(partial || {}) })
    const root = rootEl || activeRoot
    if(root) applyLayout(root, next)
    return next
  },
  clampPrefs,
  adjustCodeFont,
  toggleExpandResults,
  reset,
  resolveEnvInfo
}
})(globalThis)
