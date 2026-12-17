/**
 * AG14 共享桌面内联 SVG 图标精灵（原生 ESM，零外部依赖，支持 file:// 离线运行）
 * 零学科/零课号/零角色硬编码；业务应用和学科插件可复用或注册自定义图标。
 */

const GRADIENTS = [
  ['blue', '#6edaff', '#0752cb', false],
  ['deep', '#0876df', '#143db6', false],
  ['sky', '#70edfc', '#067ddd', false],
  ['silver', '#f3faff', '#8eabc1', false],
  ['paper', '#ffffff', '#d6ebff', false],
  ['gold', '#ffe571', '#ffac18', false],
  ['amber', '#ffb900', '#e56b04', false],
  ['sql', '#ffc83c', '#c77c08', true],
  ['chat', '#8c99ff', '#353ac0', false],
  ['mint', '#49d4c2', '#05776f', false],
  ['orange', '#ffbc41', '#f25915', false],
  ['teal', '#38d3b3', '#0b6b5a', false],
  ['indigo', '#7896ff', '#2c419f', false],
];

const COLOR_PATHS = {
  pc: '<rect x="22" y="35" width="20" height="17" fill="url(#agdk-silver)"/><path fill="#647f99" d="M11 52h42v4H11z"/><path fill="#c4d7e7" d="M12 52l10-4h20l10 4Z"/><rect x="2" y="7" width="60" height="38" rx="3" fill="#daeafa"/><rect x="3" y="8" width="58" height="34" rx="2" fill="#274059"/><rect x="6" y="11" width="52" height="28" fill="url(#agdk-sky)"/><path d="M6 37Q22 11 39 17T58 13V39H6Z" fill="#075bd1"/><path d="M6 39Q32 31 44 22T58 19V39" fill="url(#agdk-blue)"/><path stroke="#5c7185" d="M29 43h6"/>',
  folder: '<path fill="url(#agdk-amber)" d="M2 14q0-5 5-5h15l6 5h29q5 0 5 5v31q0 5-5 5H7q-5 0-5-5Z"/><path fill="#fff9d8" d="M6 19H58v22H6z"/><path fill="url(#agdk-gold)" d="M2 24h23c6 0 6-6 12-6h21q4 0 4 4v28q0 5-5 5H7q-5 0-5-5Z"/><rect x="14" y="39" width="36" height="11" rx="3" fill="#d98c09"/><rect x="14" y="38" width="36" height="10" rx="3" fill="url(#agdk-blue)"/><path d="M22 43h20" stroke="#123992" stroke-width="2"/>',
  bin: '<path fill="url(#agdk-paper)" opacity=".96" stroke="#91aec6" d="M8 12Q32 16 56 12L50 54Q48 61 32 61T14 54Z"/><path d="M14 19l5 34M50 19l-5 34" stroke="#b6d2e4" stroke-width="3"/><ellipse cx="32" cy="12" rx="24" ry="7" fill="#f0fbff"/><ellipse cx="32" cy="12" rx="21" ry="4.5" fill="#94afc2"/><g fill="#118cd0"><path id="agdk-recycle" d="M21 31l7-10q4-4 7 0l4 6 3-2-2 9-8-3 3-2-4-6-6 11z"/><use href="#agdk-recycle" transform="rotate(120 32 36)"/><use href="#agdk-recycle" transform="rotate(240 32 36)"/></g>',
  'bin-full': '<use href="#agdesk-bin"/><path d="M11 12L16 3l18 5 4-7 13 4-3 10H19z" fill="#fecc58"/><path d="M20 4l7-4 8 5 6 2 4 8H25z" fill="#fff"/>',
  drive: '<path fill="url(#agdk-silver)" d="M3 37l8-20q1-3 5-3h32q4 0 5 3l8 20v12H3Z"/><rect x="3" y="35" width="58" height="16" rx="4" fill="#64778c"/><rect x="7" y="39" width="50" height="7" rx="2" fill="#29394c"/><circle cx="49" cy="42.5" r="2" fill="#66ffd3"/><path stroke="#fff" stroke-width="2" d="M14 19h36"/>',
  ssms: '<ellipse cx="24" cy="14" rx="20" ry="9" fill="#ffc74c"/><path fill="url(#agdk-sql)" d="M4 14c2 12 38 12 40 0v32c0 13-40 13-40 0Z"/><path d="M5 25c2 11 36 11 38 0M5 36c2 11 36 11 38 0" fill="none" stroke="#fff2ad" stroke-width="2"/><ellipse cx="24" cy="13" rx="17" ry="6" fill="#fff0b5"/><path d="M35 32l5-3 4 3 11-10 6 2v29l-6 2-11-10-4 3-5-3Z" fill="#512e8d" stroke="white" stroke-width="1.3"/><path fill="#a58cee" d="M38 34v9l5-5zm10 4 7 8V31Z"/>',
  mail: '<rect x="10" y="8" width="47" height="45" rx="5" fill="url(#agdk-deep)"/><path d="M11 16h45v14H11z" fill="#48cfff"/><rect x="15" y="12" width="37" height="33" rx="3" fill="url(#agdk-paper)"/><path d="M21 18h24m-24 6h16" stroke="#99b8da" stroke-width="2.5"/><path d="M3 22l29 16 29-16v28q0 6-6 6H9q-6 0-6-6Z" fill="url(#agdk-sky)"/><path d="M4 54l27-19 29 19q-1 2-6 2H9Z" fill="url(#agdk-deep)"/>',
  im: '<path d="M26 12Q26 5 35 5h18q9 0 9 9v20q0 7-6 7v8L41 41H26Z" fill="#a8d5ff"/><path d="M3 25q0-10 10-10h28q10 0 10 10v17q0 9-10 9H23L10 61V51q-7-1-7-10Z" fill="url(#agdk-chat)"/><g fill="#fff"><circle cx="15" cy="33" r="3"/><circle cx="27" cy="33" r="3"/><circle cx="39" cy="33" r="3"/></g>',
  files: '<rect x="9" y="5" width="46" height="55" rx="6" fill="#064942"/><rect x="12" y="8" width="41" height="49" rx="3" fill="#f7ffff"/><rect x="9" y="5" width="42" height="48" rx="4" fill="url(#agdk-mint)"/><path d="M16 5v48" stroke="#167268" stroke-width="3"/><path fill="#fff" d="M22 16h22v12H22z"/><path d="M30 41h10v18l-5-4-5 4" fill="url(#agdk-gold)"/>',
  handbook: '<use href="#agdesk-files"/>',
  shop: '<rect x="9" y="23" width="46" height="33" rx="5" fill="url(#agdk-orange)"/><path d="M11 9h42l9 17H2z" fill="#fff8df"/><path d="M11 9h9l-5 17H2zm17 0h8l2 17H26zm16 0h9l9 17H49z" fill="#f65c28"/><path d="M17 34h14v12H17zm20 0h10v22H37z" fill="#fff6bf"/>',
  business: '<rect x="7" y="9" width="50" height="46" rx="6" fill="url(#agdk-orange)"/><rect x="12" y="15" width="40" height="34" rx="3" fill="#fffdf6"/><path d="M17 23h30M17 31h18M17 39h24" stroke="#d8641c" stroke-width="3" stroke-linecap="round"/><circle cx="45" cy="36" r="8" fill="url(#agdk-teal)"/><path d="M41.5 36l2.4 2.5 4.8-5" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
  handoff: '<rect x="8" y="8" width="48" height="48" rx="7" fill="url(#agdk-indigo)"/><rect x="14" y="14" width="36" height="36" rx="4" fill="#f8fbff"/><path d="M21 24h22M21 33h14" stroke="#516bc9" stroke-width="3" stroke-linecap="round"/><circle cx="44" cy="43" r="10" fill="url(#agdk-teal)" stroke="#fff" stroke-width="2"/><path d="M39.5 43l3 3 6-6" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>',
  lab: '<rect x="7" y="9" width="50" height="46" rx="6" fill="url(#agdk-deep)"/><rect x="11" y="13" width="42" height="38" rx="3" fill="#0d233a"/><path d="M18 25l8 7-8 7M30 39h15" fill="none" stroke="#6edaff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>',
  er: '<rect x="6" y="12" width="20" height="16" rx="3" fill="url(#agdk-blue)"/><rect x="38" y="12" width="20" height="16" rx="3" fill="url(#agdk-teal)"/><polygon points="32,36 44,46 32,56 20,46" fill="url(#agdk-amber)"/><path d="M26 20h12M16 28v18h4M48 28v18h-4" fill="none" stroke="#2c4a6b" stroke-width="2.5"/>',
  chat: '<use href="#agdesk-im"/>',
  book: '<use href="#agdesk-files"/>',
  document: '<use href="#agdesk-business"/>',
  'table-diff': '<use href="#agdesk-business"/>',
  trash: '<use href="#agdesk-bin"/>',
  sql: '<use href="#agdesk-ssms"/>',
  database: '<use href="#agdesk-ssms"/>',
  terminal: '<use href="#agdesk-lab"/>',
  circuit: '<use href="#agdesk-lab"/>',
  start: '<path fill="url(#agdk-blue)" d="M5 5h25v25H5zm29 0h25v25H34zM5 34h25v25H5zm29 0h25v25H34z"/>',
  note: '<path d="M12 3h26l14 14v44H12z" stroke="#8aa4bb" fill="url(#agdk-paper)"/><path fill="#97b4cc" d="M38 3v14h14"/><path d="M19 26h26m-26 7h26m-26 7h19" stroke="#53769c" stroke-width="3"/>',
  script: '<use href="#agdesk-note"/><rect x="5" y="37" width="51" height="22" rx="4" fill="#1969bb"/><text x="31" y="53" text-anchor="middle" fill="white" font-size="18" font-family="Segoe UI, sans-serif" font-weight="700">SQL</text>',
  json: '<use href="#agdesk-note"/><rect x="5" y="37" width="51" height="22" rx="4" fill="#0d7a64"/><text x="31" y="53" text-anchor="middle" fill="white" font-size="15" font-family="Segoe UI, sans-serif" font-weight="700">JSON</text>',
  media: '<use href="#agdesk-note"/><path d="M25 37h35v17c0 11-35 11-35 0Z" fill="url(#agdk-sql)"/><ellipse cx="42.5" cy="37" rx="17.5" ry="7" fill="#ffd459" stroke="#d7870c"/>',
  brand: '<polygon points="32,4 40,22 60,24 45,38 49,58 32,48 15,58 19,38 4,24 24,22" fill="url(#agdk-gold)" stroke="#fff" stroke-width="2"/>',
};

const MONO_PATHS = {
  back: 'M19 12H5m7-7-7 7 7 7',
  forward: 'M5 12h14m-7-7 7 7-7 7',
  up: 'M12 19V5m-7 7 7-7 7 7',
  refresh: 'M19 10a7.5 7.5 0 1 0 0 5M19 4v6h-6',
  search: 'M16 16l5 5M3 10a7 7 0 1 1 14 0 7 7 0 0 1-14 0',
  trash: 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7',
  info: 'M12 11v5m0-9v.7M3 12a9 9 0 1 1 18 0 9 9 0 0 1-18 0',
  check: 'M5 12l5 5 9-11',
  list: 'M9 6h11M9 12h11M9 18h11M4 6h1m-1 6h1m-1 6h1',
  restore: 'M4 5v6h6M4 11C6 2 19 1 20 12c0 8-9 10-14 6',
  sort: 'M8 4v16m-4-4 4 4 4-4M16 20V4m-4 4 4-4 4 4',
  close: 'M5 5l14 14M5 19 19 5',
  min: 'M4 12h16',
  max: 'M4 4h16v16H4Z',
  unmax: 'M4 8h12v12H4ZM8 8V4h12v12h-4',
  sound: 'M3 9h4l6-5v16l-6-5H3ZM16 8q4 4 0 8m3-11q7 7 0 14',
  mute: 'M3 9h4l6-5v16l-6-5H3ZM16 9l6 6m-6 0 6-6',
  pause: 'M7 5h3v14H7zM14 5h3v14h-3z',
  quiet: 'M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0M3 3l18 18',
  export: 'M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2',
  file: 'M6 2h8l4 4v16H6zM14 2v4h4',
  send: 'M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z',
  alert: 'M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0ZM12 9v4m0 4h.01',
};

const customSymbols = new Map();

function buildGradient(name, a, b, horizontal) {
  return `<linearGradient id="agdk-${name}" x2="${horizontal ? '100%' : '25%'}" y2="${horizontal ? '0%' : '100%'}"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
}

export function registerIcon(name, svgInner, { mono = false } = {}) {
  if (!name || !svgInner) return;
  customSymbols.set(String(name), { svgInner: String(svgInner), mono: Boolean(mono) });
}

export function sprite() {
  const grads = GRADIENTS.map((g) => buildGradient(...g)).join('');
  const builtIn = Object.entries(COLOR_PATHS)
    .map(([name, path]) => `<symbol id="agdesk-${name}" viewBox="0 0 64 64">${path}</symbol>`)
    .join('');
  const custom = Array.from(customSymbols.entries())
    .filter(([, def]) => !def.mono)
    .map(([name, def]) => `<symbol id="agdesk-${name}" viewBox="0 0 64 64">${def.svgInner}</symbol>`)
    .join('');
  return `<svg class="ag-desk-symbols desk-symbols" width="0" height="0" aria-hidden="true"><defs>${grads}${builtIn}${custom}</defs></svg>`;
}

export function icon(name, extraClass = '') {
  const key = String(name || 'note');
  const cls = extraClass ? ` ${extraClass}` : '';
  const custom = customSymbols.get(key);
  if (custom) {
    if (custom.mono) {
      return `<svg class="d-line${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${custom.svgInner}</svg>`;
    }
    return `<svg class="d-icon${cls}" viewBox="0 0 64 64" aria-hidden="true"><use href="#agdesk-${key}"/></svg>`;
  }
  if (Object.hasOwn(MONO_PATHS, key)) {
    return `<svg class="d-line${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${MONO_PATHS[key]}"/></svg>`;
  }
  const symbolKey = Object.hasOwn(COLOR_PATHS, key) ? key : 'note';
  return `<svg class="d-icon${cls}" viewBox="0 0 64 64" aria-hidden="true"><use href="#agdesk-${symbolKey}"/></svg>`;
}

export const DesktopIcons = { sprite, icon, registerIcon };
export default DesktopIcons;
