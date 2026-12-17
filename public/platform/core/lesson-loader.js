/**
 * AG14 通用单课清单加载器与模板渲染器（零学科硬编码、零角色姓名硬编码）
 * 负责加载符合 ag14.lesson.v1 契约的单课 manifest.json 与可选 lab-logic.js，
 * 执行基础安全与契约检查（禁硬倒计时、禁敏感字段、禁真实环境跳幕自动写库），
 * 并提供 {{hero.*}} / {{partner.*}} / {{meta.*}} 动态插值。
 */

const FORBIDDEN_SECRET_RE = /sk-[a-zA-Z0-9]{16,}/;
const FORBIDDEN_PII_KEYS = new Set([
  'studentId',
  'studentName',
  'studentNumber',
  'idCard',
  'realScore',
  'apiKey',
  'DASHSCOPE_API_KEY',
  'DEEPSEEK_API_KEY',
]);

export function assertManifestSafety(manifest) {
  const issues = [];
  if (!manifest || typeof manifest !== 'object') {
    return { valid: false, issues: ['manifest 必须是非空对象'] };
  }
  if (manifest.meta?.pacing?.hardCountdown === true) {
    issues.push('违反教学契约：严禁开启每幕硬性倒计时（hardCountdown 必须为 false）');
  }
  if (Array.isArray(manifest.acts)) {
    for (const act of manifest.acts) {
      if (act?.jumpInPatch?.allowAutoReplayInRealEnv === true) {
        issues.push(`违反安全契约：幕次 ${act.id || '?'} 严禁在真实环境跳幕自动补跑写操作`);
      }
    }
  }
  const walk = (val, p) => {
    if (val === null || val === undefined) return;
    if (typeof val === 'string') {
      if (FORBIDDEN_SECRET_RE.test(val)) issues.push(`检测到疑似明文密钥: ${p}`);
      return;
    }
    if (Array.isArray(val)) {
      val.forEach((item, idx) => walk(item, `${p}[${idx}]`));
      return;
    }
    if (typeof val === 'object') {
      for (const [k, v] of Object.entries(val)) {
        if (FORBIDDEN_PII_KEYS.has(k) && v !== null && v !== undefined && v !== '') {
          issues.push(`禁止存储敏感字段: ${p}.${k}`);
        }
        walk(v, `${p}.${k}`);
      }
    }
  };
  walk(manifest, 'manifest');
  return { valid: issues.length === 0, issues };
}

export function resolveHeroPair(manifest, preferredHeroId = null) {
  const heroes = Array.isArray(manifest?.cast?.heroes) ? manifest.cast.heroes : [];
  if (!heroes.length) {
    const fallback = { id: 'lead', name: '实习生', shortName: '实习生', seat: 'A', deskLabel: '工位 A', partnerId: '' };
    return { hero: fallback, partner: null };
  }
  const hero = heroes.find((h) => h.id === preferredHeroId) || heroes[0];
  const partner = heroes.find((h) => h.id === hero.partnerId)
    || heroes.find((h) => h.id !== hero.id)
    || null;
  return { hero, partner };
}

export function renderTemplateText(text, ctx = {}) {
  if (typeof text !== 'string' || !text.includes('{{')) return String(text ?? '');
  const hero = ctx.hero || {};
  const partner = ctx.partner || {};
  const meta = ctx.meta || {};
  const dict = {
    'hero.id': hero.id ?? '',
    'hero.name': hero.name ?? '',
    'hero.shortName': hero.shortName || hero.name || '',
    'hero.seat': hero.seat ?? '',
    'hero.deskLabel': hero.deskLabel ?? '',
    'partner.id': partner.id ?? '',
    'partner.name': partner.name ?? '',
    'partner.shortName': partner.shortName || partner.name || '',
    'partner.seat': partner.seat ?? '',
    'partner.deskLabel': partner.deskLabel ?? '',
    'meta.episodeId': meta.episodeId ?? '',
    'meta.title': meta.title ?? '',
    'meta.storyTitle': meta.storyTitle ?? '',
  };
  return text.replace(/\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g, (_, key) => (
    Object.prototype.hasOwnProperty.call(dict, key) ? String(dict[key]) : `{{${key}}}`
  ));
}

export function renderTemplateDeep(value, ctx = {}, depth = 0) {
  if (depth > 10 || value === null || value === undefined) return value;
  if (typeof value === 'string') return renderTemplateText(value, ctx);
  if (Array.isArray(value)) return value.map((item) => renderTemplateDeep(item, ctx, depth + 1));
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = renderTemplateDeep(v, ctx, depth + 1);
    }
    return out;
  }
  return value;
}

export async function loadLessonManifest({ courseId, episodeId, fetchImpl = typeof fetch !== 'undefined' ? fetch : null } = {}) {
  if (!fetchImpl) throw new Error('[lesson-loader] fetch is unavailable');
  const url = `/api/courses/${encodeURIComponent(courseId)}/episodes/${encodeURIComponent(episodeId)}/manifest`;
  const resp = await fetchImpl(url, { cache: 'no-store' });
  if (!resp.ok) {
    throw new Error(`[lesson-loader] manifest load failed (${resp.status}) for ${courseId}/${episodeId}`);
  }
  const payload = await resp.json();
  const manifest = payload?.manifest || payload;
  const safety = assertManifestSafety(manifest);
  if (!safety.valid) {
    throw new Error(`[lesson-loader] manifest safety check failed: ${safety.issues.join('; ')}`);
  }
  return {
    manifest,
    source: payload?.source || 'direct',
    logicModuleUrl: payload?.logicModuleUrl || null,
  };
}

export async function loadLessonLogicModule(logicModuleUrl, context = {}) {
  if (!logicModuleUrl) return null;
  try {
    const mod = await import(logicModuleUrl);
    if (typeof mod?.createLessonLabLogic === 'function') {
      return mod.createLessonLabLogic(context);
    }
    if (typeof mod?.default === 'function') {
      return mod.default(context);
    }
    return null;
  } catch (err) {
    console.warn(`[lesson-loader] optional lab-logic module unavailable (${logicModuleUrl}):`, err?.message || err);
    return null;
  }
}

export default {
  assertManifestSafety,
  resolveHeroPair,
  renderTemplateText,
  renderTemplateDeep,
  loadLessonManifest,
  loadLessonLogicModule,
};
