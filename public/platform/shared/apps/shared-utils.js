/**
 * AG14 共享办公应用基础工具（原生 ESM，零学科/零角色/零课号硬编码）
 */

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

export function nowTimeLabel() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function nowIsoStamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/**
 * 隐私与安全红线守卫：严禁把明文 API Key、凭据、真实学生学号/身份证/手机号写入交接单、邮件、群聊或发给模型
 */
const SENSITIVE_RE = /[\p{Cc}\p{Cf}]|sk-[a-z0-9_-]{12,}|(?:\d[ -]?){11}|api[_-]?key|bearer\s+[a-z0-9._-]{8,}|password\s*=|server\s*=|私钥|密钥|令牌|真实订单|身份证|学号/iu;

export function hasSensitiveData(text) {
  return SENSITIVE_RE.test(String(text || '').replace(/[\r\n]/g, ' '));
}

/**
 * 诚实执行类别标注（对齐 LESSON_CONTRACT_V1 §0.3）
 */
export function formatExecCategory(cat, liveLabel = '真实环境实测') {
  const key = String(cat || '').toLowerCase();
  if (key === 'real' || key === 'live' || key.endsWith('-live')) {
    return { key: key || 'live', label: liveLabel || '真实环境实测', cls: 'exec-live' };
  }
  if (key === 'sandbox-compute' || key === 'sandbox') {
    return { key: 'sandbox-compute', label: '沙盒实算', cls: 'exec-sandbox' };
  }
  return { key: 'teaching-simulation', label: '教学模拟', cls: 'exec-sim' };
}

/**
 * 从 manifest.cast 动态解析双主角与全部同事（绝不硬编码任何姓名）
 */
export function resolveCast(manifest, heroId) {
  const heroes = Array.isArray(manifest?.cast?.heroes) ? manifest.cast.heroes : [];
  const npcs = Array.isArray(manifest?.cast?.npcs) ? manifest.cast.npcs : [];

  const hero = heroes.find((h) => h.id === heroId) || heroes[0] || {
    id: 'hero',
    name: '实习生',
    shortName: '实习生',
    seat: 'A',
    deskLabel: '工位 A',
    partnerId: '',
    avatar: '',
  };

  const partner = heroes.find((h) => h.id === hero.partnerId)
    || heroes.find((h) => h.id !== hero.id)
    || {
      id: 'partner',
      name: '邻座同事',
      shortName: '邻座',
      seat: 'B',
      deskLabel: '工位 B',
      avatar: '',
    };

  const rolesById = new Map();
  for (const h of heroes) {
    rolesById.set(h.id, {
      id: h.id,
      name: h.name,
      shortName: h.shortName || h.name,
      title: h.deskLabel || h.title || '实习生',
      seat: h.seat || '',
      avatar: h.avatar || '',
      portrait: h.portrait || '',
      isHero: h.id === hero.id,
      isPartner: h.id === partner.id,
    });
  }
  for (const n of npcs) {
    rolesById.set(n.id, {
      id: n.id,
      name: n.name,
      shortName: n.shortName || n.name,
      title: n.title || '同事',
      avatar: n.avatar || '',
      portrait: n.portrait || '',
      presentInOffice: n.presentInOffice !== false,
      phoneOnly: Boolean(n.phoneOnly),
    });
  }

  function getRole(roleId) {
    if (!roleId) return { id: 'system', name: '系统通知', shortName: '系统', title: '平台消息', avatar: '' };
    if (roleId === 'hero') return rolesById.get(hero.id) || hero;
    if (roleId === 'partner') return rolesById.get(partner.id) || partner;
    return rolesById.get(roleId) || { id: roleId, name: roleId, shortName: roleId, title: '同事', avatar: '' };
  }

  function renderAvatar(roleId, extraClass = '') {
    if (roleId === 'group') {
      return `<span class="ag-avatar ag-avatar-group ${extraClass}">群</span>`;
    }
    const r = getRole(roleId);
    if (r.avatar) {
      return `<img class="ag-avatar ${extraClass}" src="${esc(r.avatar)}" alt="${esc(r.name)}">`;
    }
    return `<span class="ag-avatar ${extraClass}">${esc((r.shortName || r.name || '?').slice(0, 1))}</span>`;
  }

  return { hero, partner, rolesById, getRole, renderAvatar };
}

/**
 * 占位符实时替换：{{hero.name}} / {{hero.shortName}} / {{hero.seat}} / {{partner.name}} / {{partner.shortName}} / {{partner.seat}}
 */
export function interpolate(text, cast) {
  if (text == null) return '';
  const str = String(text);
  if (!cast || !str.includes('{{')) return str;
  const h = cast.hero || {};
  const p = cast.partner || {};
  const map = {
    'hero.name': h.name || '',
    'hero.shortName': h.shortName || h.name || '',
    'hero.seat': h.seat || '',
    'hero.deskLabel': h.deskLabel || '',
    'partner.name': p.name || '',
    'partner.shortName': p.shortName || p.name || '',
    'partner.seat': p.seat || '',
    'partner.deskLabel': p.deskLabel || '',
  };
  return str.replace(/\{\{\s*(hero|partner)\.(name|shortName|seat|deskLabel)\s*\}\}/g, (_, who, prop) => {
    const key = `${who}.${prop}`;
    return Object.hasOwn(map, key) ? map[key] : '';
  });
}

/**
 * 简单安全的 Markdown 片段渲染（段落、列表、加粗、行内代码、代码块），零 innerHTML 注入风险
 */
export function renderSimpleMarkdown(rawText) {
  const lines = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let inList = false;
  let inCode = false;
  let codeBuf = [];

  const flushList = () => {
    if (inList) {
      out.push('</ul>');
      inList = false;
    }
  };

  const inlineFmt = (line) => esc(line)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('```')) {
      flushList();
      if (inCode) {
        out.push(`<pre class="ag-md-code"><code>${esc(codeBuf.join('\n'))}</code></pre>`);
        codeBuf = [];
        inCode = false;
      } else {
        inCode = true;
      }
      continue;
    }
    if (inCode) {
      codeBuf.push(line);
      continue;
    }
    if (!trimmed) {
      flushList();
      continue;
    }
    if (/^[-*•]\s+/.test(trimmed) || /^\d+\.\s+/.test(trimmed)) {
      if (!inList) {
        out.push('<ul class="ag-md-list">');
        inList = true;
      }
      out.push(`<li>${inlineFmt(trimmed.replace(/^([-*•]|\d+\.)\s+/, ''))}</li>`);
      continue;
    }
    flushList();
    if (trimmed.startsWith('### ')) {
      out.push(`<h4>${inlineFmt(trimmed.slice(4))}</h4>`);
    } else if (trimmed.startsWith('## ')) {
      out.push(`<h3>${inlineFmt(trimmed.slice(3))}</h3>`);
    } else {
      out.push(`<p>${inlineFmt(trimmed)}</p>`);
    }
  }
  flushList();
  if (inCode && codeBuf.length) {
    out.push(`<pre class="ag-md-code"><code>${esc(codeBuf.join('\n'))}</code></pre>`);
  }
  return out.join('');
}

/**
 * 浏览器 UTF-8 BOM 安全导出文件
 */
export function downloadTextFile(filename, text, mime = 'text/plain;charset=utf-8') {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return false;
  const content = mime.includes('json') ? String(text) : '\ufeff' + String(text).replace(/\r?\n/g, '\r\n');
  const blob = new Blob([content], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return true;
}

/**
 * 严格判定单条证据是否真正达成（AG14-R2 铁律）：
 * - 缺失、失败、错例、未通过、或仅由跳幕自动占位（autoPatchedOnJumpIn）一律不计为已达成。
 */
export function isVerifiedEvidenceEntry(ev) {
  if (!ev || typeof ev !== 'object') return false;
  if (ev.passed === false || ev.ok === false || ev.verified === false) return false;
  if (ev.autoPatchedOnJumpIn === true) return false;
  const p = ev.payload;
  if (p && typeof p === 'object') {
    if (p.autoPatchedOnJumpIn === true) return false;
    if (p.passed === false || p.ok === false || p.isCorrect === false || p.verified === false) return false;
  }
  return true;
}

/**
 * 从真实证据记录中提取人类可读的实际操作数据摘要（禁止退回无意义模板占位）
 */
export function summarizeEvidenceEntry(ev) {
  if (!ev || typeof ev !== 'object') return '';
  if (ev.autoPatchedOnJumpIn || ev.payload?.autoPatchedOnJumpIn) {
    return '跳幕模拟占位（尚无本轮真实操作记录，不能直接用于正式交接）';
  }
  const p = (ev.payload && typeof ev.payload === 'object') ? ev.payload : ev;
  const parts = [];
  if (p.label && typeof p.label === 'string') parts.push(p.label);
  if (p.explanation && typeof p.explanation === 'string') parts.push(p.explanation);
  if (p.summaryNote && typeof p.summaryNote === 'string') parts.push(p.summaryNote);
  if (p.detail && typeof p.detail === 'string' && !parts.includes(p.detail)) parts.push(p.detail);
  if (p.summary && typeof p.summary === 'string' && !parts.includes(p.summary)) parts.push(p.summary);
  if (p.businessMessage && typeof p.businessMessage === 'string' && !parts.includes(p.businessMessage)) parts.push(p.businessMessage);
  if (p.errorCode || p.expectedErrorCode) parts.push(`错误码 ${p.errorCode || p.expectedErrorCode}`);
  if (Number.isFinite(p.matchedRubricCount) && Number.isFinite(p.totalRubricCount)) {
    parts.push(`覆盖要点 ${p.matchedRubricCount}/${p.totalRubricCount}`);
  }
  if (Array.isArray(p.rows) && p.rows.length) {
    parts.push(`结果行(${p.rows.length}): ${JSON.stringify(p.rows.slice(0, 4))}`);
  } else if (Array.isArray(p.resultRows) && p.resultRows.length) {
    parts.push(`结果行(${p.resultRows.length}): ${JSON.stringify(p.resultRows.slice(0, 4))}`);
  }
  if (!parts.length) {
    // 提取真实键值快照（排除元字段）
    const skip = new Set(['key', 'recordedAt', 'executionCategory', 'executionLabel', 'passed', 'ok', 'verified', 'stepKind', 'partial']);
    const compact = {};
    for (const [k, v] of Object.entries(p)) {
      if (skip.has(k) || v === undefined || v === null || v === '') continue;
      compact[k] = v;
    }
    const raw = Object.keys(compact).length ? JSON.stringify(compact) : '';
    if (raw && raw !== '{}') {
      parts.push(raw.length > 220 ? `${raw.slice(0, 217)}…` : raw);
    }
  }
  return parts.join(' ｜ ') || '已核实本轮操作证据';
}
