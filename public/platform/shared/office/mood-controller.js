/**
 * AG14 办公室四阶段氛围与光影联动控制器（零硬编码角色姓名/课号）
 * 严格保持 pointer-events: none，不遮挡任何同事或显示器点击。
 */

const VALID_MOODS = new Set(['normal', 'focused', 'incident', 'recovered', 'dusk']);

const MOOD_BADGE_MAP = Object.freeze({
  normal: '',
  focused: '专注工作中',
  incident: '异常处置中 · 保留现场核查',
  recovered: '已验证恢复 · 核对交付证据',
  dusk: '交班收尾 · 整理归档材料',
});

export function normalizeMood(mood) {
  const key = String(mood || 'normal').trim().toLowerCase();
  if (key === 'calm' || key === 'default') return 'normal';
  if (key === 'tense' || key === 'alert' || key === 'crisis') return 'incident';
  if (key === 'relief' || key === 'verified') return 'recovered';
  if (key === 'evening' || key === 'handoff') return 'dusk';
  return VALID_MOODS.has(key) ? key : 'normal';
}

function toPct(rect) {
  return `left:${(rect.x / 13.44).toFixed(3)}%;top:${(rect.y / 7.56).toFixed(3)}%;width:${(rect.w / 13.44).toFixed(3)}%;height:${(rect.h / 7.56).toFixed(3)}%;`;
}

export function createOfficeMoodController({ rootEl, worldEl, screenRects = {}, headAnchors = {}, sfx = null }) {
  let currentMood = 'normal';
  let quiet = false;
  let customBadge = '';
  let postureNotes = new Map(); // roleId -> text
  let activeScreenKey = '';
  let destroyed = false;

  const layer = document.createElement('div');
  layer.className = 'ag14-mood-layer';
  layer.setAttribute('aria-hidden', 'true');
  layer.dataset.mood = 'normal';
  worldEl.appendChild(layer);

  function render() {
    if (destroyed) return;
    if (rootEl?.dataset) rootEl.dataset.officeMood = currentMood;
    layer.dataset.mood = currentMood;
    layer.classList.toggle('is-quiet', quiet);

    const screenRect = screenRects[activeScreenKey];
    const badge = customBadge || MOOD_BADGE_MAP[currentMood] || '';
    const pills = [];
    for (const [roleId, text] of postureNotes.entries()) {
      if (!text) continue;
      const h = headAnchors[roleId];
      if (!h) continue;
      const left = (h.x / 13.44).toFixed(2);
      const top = Math.max(8, (h.y - 26) / 7.56).toFixed(2);
      pills.push(`<div class="ag14-posture-pill" data-actor="${roleId}" style="left:${left}%;top:${top}%">${text}</div>`);
    }

    layer.innerHTML =
      `<div class="ag14-mood-light"></div>` +
      (screenRect ? `<div class="ag14-screen-echo" style="${toPct(screenRect)}"></div>` : '') +
      (badge ? `<div class="ag14-mood-badge">${badge}</div>` : '') +
      pills.join('');
  }

  function applyMood(mood, opts = {}) {
    if (destroyed) return currentMood;
    currentMood = normalizeMood(mood);
    if (typeof opts.badge === 'string') customBadge = opts.badge;
    if (opts.activeScreenKey) activeScreenKey = opts.activeScreenKey;
    if (opts.postures && typeof opts.postures === 'object') {
      postureNotes = new Map(Object.entries(opts.postures));
    }
    render();
    if (sfx && typeof sfx.setAmbient === 'function') {
      const amb = currentMood === 'incident' ? 'tense' : currentMood === 'dusk' ? 'dusk' : 'normal';
      sfx.setAmbient(amb);
    }
    return currentMood;
  }

  function setRolePosture(roleId, text) {
    if (destroyed || !roleId) return;
    if (text) postureNotes.set(roleId, String(text));
    else postureNotes.delete(roleId);
    render();
  }

  function setActiveScreen(screenKey) {
    if (destroyed) return;
    activeScreenKey = screenKey || '';
    render();
  }

  function setQuiet(flag) {
    if (destroyed) return;
    quiet = Boolean(flag);
    render();
  }

  function getMood() {
    return currentMood;
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    postureNotes.clear();
    layer.remove();
  }

  render();

  return {
    applyMood,
    setRolePosture,
    setActiveScreen,
    setQuiet,
    getMood,
    destroy,
  };
}
