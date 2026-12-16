/**
 * AG08-R2 Offline Build Script.
 * Outputs:
 *   - dist/shoulder/host.js  (IIFE drop-in replacement for public/e24/shoulder/host.js)
 *   - dist/shoulder/{chen,tang}-{ots-plate,pov-plate,pov-hand,shoulder-fg}.png (zero-mint plates)
 *   - dist/demo.html         (clickable candidate demo reusing real public/e24 frontend + real windows)
 */
import { build } from 'vite'
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const repo = path.resolve(root, '../../..')
const distShoulder = path.join(root, 'dist', 'shoulder')
const srcAssets = path.join(root, 'src', 'assets')

mkdirSync(distShoulder, { recursive: true })

// 1. Copy zero-mint R2 RGBA plates into dist/shoulder/
for (const hero of ['chen', 'tang']) {
  for (const kind of ['ots-plate', 'pov-plate', 'pov-hand', 'shoulder-fg']) {
    const name = `${hero}-${kind}.png`
    copyFileSync(path.join(srcAssets, name), path.join(distShoulder, name))
  }
}

// 2. Build offline IIFE bundle dist/shoulder/host.js
await build({
  root,
  base: './',
  configFile: false,
  publicDir: false,
  cacheDir: path.join(root, '.cache'),
  build: {
    outDir: distShoulder,
    emptyOutDir: false,
    target: 'es2022',
    minify: false,
    rollupOptions: {
      input: path.join(root, 'src', 'host-r2.js'),
      output: {
        format: 'iife',
        entryFileNames: 'host.js',
      },
    },
  },
})

// 3. Build standalone clickable Candidate Demo Page (dist/demo.html)
//    Directly reuses REAL public/e24/ stylesheets, scripts, AG07 living canvas, and Win11 + SSMS windows,
//    loading our drop-in R2 candidate (or v1 baseline via ?mode=before) without modifying public/e24/!
const e24Index = readFileSync(path.join(repo, 'public', 'e24', 'index.html'), 'utf8')
const relE24 = '../../../../public/e24/'

// Rewrite asset/CSS/JS references to point to real read-only public/e24/,
// EXCEPT shoulder/host.js which switches cleanly between AG08-R2 candidate (default) and v1 before (?mode=before)!
let demoHtml = e24Index
  .replace('<title>陆工休假的一天 · 第 24 课　备份恢复与安全管理</title>',
    '<title>AG08-R2 候选演示 · 星火数科第 24 课双主角过肩镜头精修</title>\n<base href="' + relE24 + '">')
  .replace(
    '<script src="shoulder/host.js"></script>',
    `<script>
;(function(){
  const params = new URLSearchParams(location.search)
  const isBefore = params.get('mode') === 'before'
  const demoDir = new URL('.', location.href)
  const e24Dir = new URL('${relE24}', demoDir)
  window.__AG08_R2_DEMO__ = { mode: isBefore ? 'before' : 'after', demoDir: demoDir.href, e24Dir: e24Dir.href }
  if (!isBefore) {
    window.__SHOULDER24_ASSETS__ = {
      shoulder: new URL('shoulder/', demoDir).href,
      e24Assets: new URL('assets/', e24Dir).href,
    }
  }
  const src = isBefore ? new URL('shoulder/host.js', e24Dir).href : new URL('shoulder/host.js', demoDir).href
  document.write('<script src="' + src + '"><\\/script>')
})()
</script>`,
  )
  .replace(
    '</body>',
    `<script>
;(function(){
  // Lightweight floating R2 Reviewer Dock (toggleable, hidden automatically in ?clean=1 recording mode)
  const params = new URLSearchParams(location.search)
  if (params.get('clean') === '1') return
  const mode = window.__AG08_R2_DEMO__?.mode || 'after'
  const bar = document.createElement('div')
  bar.id = 'r2-dock'
  bar.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:9999;display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:7px 10px;border-radius:10px;background:rgba(12,24,42,.88);backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,.22);color:#f1f5f9;font:12.5px/1.2 "Microsoft YaHei UI",sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.35);'
  const btnCss = 'padding:4px 9px;border-radius:6px;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.08);color:#fff;cursor:pointer;font-size:12px;'
  bar.innerHTML =
    '<strong style="color:' + (mode === 'after' ? '#4ade80' : '#fbbf24') + ';margin-right:4px;">' +
    (mode === 'after' ? '● AG08-R2 精修版' : '● 原版 v1 对照') + '</strong>' +
    '<button data-r2="toggle-mode" style="' + btnCss + '">' + (mode === 'after' ? '切到原版 v1 对照' : '切回 AG08-R2 精修') + '</button>' +
    '<button data-r2="hero-chen" style="' + btnCss + '">陈一航(A桌)</button>' +
    '<button data-r2="hero-tang" style="' + btnCss + '">唐悦(B桌)</button>' +
    '<button data-r2="go-office" style="' + btnCss + '">去办公室</button>' +
    '<button data-r2="play-first" style="' + btnCss + '">首次进入(3s)</button>' +
    '<button data-r2="play-quick" style="' + btnCss + '">快速再进(0.7s)</button>' +
    '<button data-r2="play-exit" style="' + btnCss + '">退出返回(1s)</button>' +
    '<select data-r2="preset" style="' + btnCss + 'background:#172a45;">' +
      '<option value="empty">桌面状态：空桌面</option>' +
      '<option value="ssms-normal">桌面状态：SSMS 非最大化</option>' +
      '<option value="ssms-moved">桌面状态：SSMS 已缩放移动</option>' +
      '<option value="ssms-result">桌面状态：SSMS 最大化+查询结果</option>' +
    '</select>' +
    '<button data-r2="hide" style="' + btnCss + 'opacity:.7;">隐藏条</button>'
  document.body.append(bar)

  function applyDesktopPreset(kind) {
    const S = UI24.S
    S.desk.opened = []
    S.desk.stack = []
    S.desk.hidden = []
    S.desk.bounds = {}
    if (kind === 'empty') return
    S.desk.opened = ['ssms']
    S.desk.stack = ['ssms']
    S.sql.draft = "SELECT ProductID, ProductName, UnitPrice, StockQty\\nFROM dbo.Product\\nORDER BY ProductID;"
    if (kind === 'ssms-normal') {
      S.desk.bounds.ssms = { max: false, x: 7, y: 6, w: 72, h: 74 }
    } else if (kind === 'ssms-moved') {
      S.desk.bounds.ssms = { max: false, x: 24, y: 14, w: 62, h: 66 }
    } else if (kind === 'ssms-result') {
      S.desk.bounds.ssms = { max: true }
      S.sql.result = {
        ok: true,
        rows: [
          { ProductID: 'P001', ProductName: '湘江脐橙(5kg)', UnitPrice: 68.0, StockQty: 120 },
          { ProductID: 'P002', ProductName: '茶油礼盒(2L)', UnitPrice: 168.0, StockQty: 45 },
          { ProductID: 'P003', ProductName: '宁乡花猪肉(2kg)', UnitPrice: 98.0, StockQty: 80 },
        ],
        cols: ['ProductID', 'ProductName', 'UnitPrice', 'StockQty'],
        summary: '已返回 3 行（模拟课堂查询结果）',
      }
    }
  }

  function gotoOffice(hero) {
    Cinema24.cancel()
    if (hero) UI24.S.hero = hero
    UI24.R.talk = null
    UI24.R.note = false
    UI24.setPhase('office')
  }

  // Auto-jump to office in candidate demo for instant inspection (unless ?start=cover)
  if (params.get('start') !== 'cover') {
    window.addEventListener('load', () => {
      const h = params.get('hero') === 'tang' ? 'tang' : 'chen'
      setTimeout(() => gotoOffice(h), 120)
    })
  }

  bar.addEventListener('click', (e) => {
    const b = e.target.closest('[data-r2]')
    if (!b) return
    const act = b.dataset.r2
    if (act === 'toggle-mode') {
      const u = new URL(location.href)
      u.searchParams.set('mode', mode === 'after' ? 'before' : 'after')
      location.href = u.href
    } else if (act === 'hero-chen') gotoOffice('chen')
    else if (act === 'hero-tang') gotoOffice('tang')
    else if (act === 'go-office') gotoOffice()
    else if (act === 'play-first') {
      applyDesktopPreset(bar.querySelector('[data-r2=preset]').value)
      UI24.S.seen.camera = false
      gotoOffice()
      setTimeout(() => Cinema24.cross('desk'), 60)
    } else if (act === 'play-quick') {
      applyDesktopPreset(bar.querySelector('[data-r2=preset]').value)
      UI24.S.seen.camera = true
      gotoOffice()
      setTimeout(() => Cinema24.cross('desk'), 60)
    } else if (act === 'play-exit') {
      if (UI24.S.phase !== 'desk') {
        applyDesktopPreset(bar.querySelector('[data-r2=preset]').value)
        UI24.setPhase('desk')
      }
      setTimeout(() => Cinema24.cross('office'), 60)
    } else if (act === 'hide') {
      bar.style.display = 'none'
    }
  })
})()
</script>
</body>`,
  )

writeFileSync(path.join(root, 'dist', 'demo.html'), demoHtml, 'utf8')
console.log('[AG08-R2 BUILD] Built dist/shoulder/host.js, 8 zero-mint plates, and dist/demo.html!')
