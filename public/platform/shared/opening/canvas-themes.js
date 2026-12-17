/**
 * AG14 共享开场 Canvas 2D 主题渲染引擎（零学科硬编码、零外部依赖、低配置流畅）
 * 支持 14 套差异化视觉语法与配色体系，全面覆盖各类课程语义主题词，首帧同步可绘，绝无黑块/闪白/雷同。
 */

const { sin, cos, min, max, PI } = Math;

export const OPENING_THEMES = Object.freeze({
  'dawn-onboarding': {
    id: 'dawn-onboarding',
    bg: '#0c182c',
    bg2: '#1a2d4d',
    accent: '#ffb24d',
    accent2: '#38bdf8',
    text: '#f8fafc',
    muted: '#cbd5e1',
  },
  'office-chaos-grid': {
    id: 'office-chaos-grid',
    bg: '#161722',
    bg2: '#272335',
    accent: '#f97316',
    accent2: '#34d399',
    text: '#f8fafc',
    muted: '#cbd5e1',
  },
  'blueprint-modeling': {
    id: 'blueprint-modeling',
    bg: '#061829',
    bg2: '#0d2e4c',
    accent: '#22d3ee',
    accent2: '#fb923c',
    text: '#f0f9ff',
    muted: '#bae6fd',
  },
  'warm-lab-forge': {
    id: 'warm-lab-forge',
    bg: '#19141f',
    bg2: '#2d2130',
    accent: '#fbbf24',
    accent2: '#fb7185',
    text: '#fffbeb',
    muted: '#e2e8f0',
  },
  'algebra-lens': {
    id: 'algebra-lens',
    bg: '#0f1430',
    bg2: '#1d2252',
    accent: '#2dd4bf',
    accent2: '#fbbf24',
    text: '#f8fafc',
    muted: '#cbd5e1',
  },
  'calculus-matrix': {
    id: 'calculus-matrix',
    bg: '#15112c',
    bg2: '#271e52',
    accent: '#a78bfa',
    accent2: '#38bdf8',
    text: '#f5f3ff',
    muted: '#ddd6fe',
  },
  'terminal-guard': {
    id: 'terminal-guard',
    bg: '#090f1d',
    bg2: '#13223b',
    accent: '#3b82f6',
    accent2: '#ef4444',
    text: '#f8fafc',
    muted: '#cbd5e1',
  },
  'daylight-alert': {
    id: 'daylight-alert',
    bg: '#081d29',
    bg2: '#133745',
    accent: '#34d399',
    accent2: '#f59e0b',
    text: '#f0fdf4',
    muted: '#cbd5e1',
  },
  'query-pipeline': {
    id: 'query-pipeline',
    bg: '#0d1633',
    bg2: '#1a2c5b',
    accent: '#60a5fa',
    accent2: '#34d399',
    text: '#eff6ff',
    muted: '#bfdbfe',
  },
  'perf-pulse': {
    id: 'perf-pulse',
    bg: '#061a22',
    bg2: '#0f3240',
    accent: '#06b6d4',
    accent2: '#eab308',
    text: '#f0fdfa',
    muted: '#a5f3fc',
  },
  'cursor-stepper': {
    id: 'cursor-stepper',
    bg: '#081e20',
    bg2: '#123839',
    accent: '#10b981',
    accent2: '#fbbf24',
    text: '#ecfdf5',
    muted: '#a7f3d0',
  },
  'precision-ledger': {
    id: 'precision-ledger',
    bg: '#17131d',
    bg2: '#2a2030',
    accent: '#f59e0b',
    accent2: '#f43f5e',
    text: '#fffbeb',
    muted: '#fde68a',
  },
  'crisis-watch': {
    id: 'crisis-watch',
    bg: '#160d20',
    bg2: '#2c1738',
    accent: '#fb7185',
    accent2: '#34d399',
    text: '#fdf2f8',
    muted: '#fbcfe8',
  },
  'dusk-handoff': {
    id: 'dusk-handoff',
    bg: '#1d141c',
    bg2: '#36232a',
    accent: '#fb923c',
    accent2: '#fcd34d',
    text: '#fff7ed',
    muted: '#fed7aa',
  },
  default: {
    id: 'default',
    bg: '#0b1628',
    bg2: '#172a46',
    accent: '#f59e0b',
    accent2: '#38bdf8',
    text: '#f8fafc',
    muted: '#cbd5e1',
  },
});

const STAGE_THEME_FALLBACK = Object.freeze({
  stage1: 'dawn-onboarding',
  stage2: 'algebra-lens',
  stage3: 'terminal-guard',
  stage4: 'office-chaos-grid',
  stage5: 'query-pipeline',
  stage6: 'dusk-handoff',
});

export function resolveOpeningTheme(themeInput, fallbackHints = {}) {
  if (themeInput && typeof themeInput === 'object') {
    return { ...OPENING_THEMES.default, ...themeInput };
  }
  const key = String(themeInput || '').trim().toLowerCase();
  if (OPENING_THEMES[key]) return OPENING_THEMES[key];

  // 语义主题全量映射，杜绝大量课次落入同一 default 配色
  if (key.includes('dusk') || key.includes('handoff') || key.includes('evening')) return OPENING_THEMES['dusk-handoff'];
  if (key.includes('crisis') || key.includes('night') || key.includes('storm') || key.includes('live-night')) return OPENING_THEMES['crisis-watch'];
  if (key.includes('ledger') || key.includes('precision') || key.includes('finance')) return OPENING_THEMES['precision-ledger'];
  if (key.includes('cursor') || key.includes('stepper')) return OPENING_THEMES['cursor-stepper'];
  if (key.includes('tuning') || key.includes('perf') || key.includes('pulse') || key.includes('index')) return OPENING_THEMES['perf-pulse'];
  if (key.includes('query') || key.includes('pipeline') || key.includes('join')) return OPENING_THEMES['query-pipeline'];
  if (key.includes('calculus') || key.includes('logic') || key.includes('matrix')) return OPENING_THEMES['calculus-matrix'];
  if (key.includes('algebra') || key.includes('lens') || key.includes('set')) return OPENING_THEMES['algebra-lens'];
  if (key.includes('blueprint') || key.includes('model') || key.includes('er')) return OPENING_THEMES['blueprint-modeling'];
  if (key.includes('chaos') || key.includes('grid') || key.includes('debate') || key.includes('amber-office')) return OPENING_THEMES['office-chaos-grid'];
  if (key.includes('warm-lab') || key.includes('amber-lab') || key.includes('forge')) return OPENING_THEMES['warm-lab-forge'];
  if (key.includes('slate') || key.includes('guard') || key.includes('debug') || key.includes('workbench') || key.includes('term')) return OPENING_THEMES['terminal-guard'];
  if (key.includes('daylight') || key.includes('office-day') || key.includes('alert')) return OPENING_THEMES['daylight-alert'];
  if (key.includes('dawn') || key.includes('morning') || key.includes('onboard')) return OPENING_THEMES['dawn-onboarding'];

  const stageKey = String(fallbackHints.stageId || '').trim().toLowerCase();
  if (STAGE_THEME_FALLBACK[stageKey]) return OPENING_THEMES[STAGE_THEME_FALLBACK[stageKey]];
  return OPENING_THEMES.default;
}

function drawDustMotes(ctx, w, h, t, color, count) {
  ctx.save();
  for (let i = 1; i <= count; i++) {
    const seed = i * 17.31;
    const x = ((w * (0.5 + 0.5 * cos(seed)) + t * (6 + (i % 5) * 3)) % (w + 40)) - 20;
    const y = h - (((i * 97 + t * (8 + (i % 4) * 3)) % (h + 40)) - 20);
    ctx.globalAlpha = 0.18 + 0.16 * sin(t * 1.1 + seed);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, 1.3 + (i % 3) * 0.75, 0, PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawDawn(ctx, w, h, t, pal) {
  ctx.save();
  for (let i = 0; i < 4; i++) {
    const x0 = w * (0.1 + i * 0.24) + sin(t * 0.3 + i) * 16;
    const g = ctx.createLinearGradient(x0, 0, x0 + w * 0.14, h);
    g.addColorStop(0, pal.accent + '28');
    g.addColorStop(1, pal.accent + '00');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    ctx.lineTo(x0 + w * 0.085, 0);
    ctx.lineTo(x0 + w * 0.21, h);
    ctx.lineTo(x0 + w * 0.055, h);
    ctx.closePath();
    ctx.fill();
  }
  const horizon = h * 0.74;
  for (let j = 0; j < 22; j++) {
    const rx = ((j * 137 + t * 20) % (w + 80)) - 40;
    const ry = horizon + (j % 6) * (h * 0.032);
    ctx.globalAlpha = 0.16 + 0.12 * sin(t * 2.0 + j);
    ctx.fillStyle = pal.accent;
    ctx.fillRect(rx, ry, 26 + (j % 4) * 14, 2);
  }
  ctx.restore();
  drawDustMotes(ctx, w, h, t, '#fff7c4', 20);
}

function drawChaosGrid(ctx, w, h, t, pal) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.065)';
  ctx.lineWidth = 1;
  const step = 46;
  const ox = (t * 12) % step;
  for (let x = -step; x < w + step; x += step) {
    ctx.beginPath(); ctx.moveTo(x + ox, 0); ctx.lineTo(x + ox, h); ctx.stroke();
  }
  for (let y = 0; y < h; y += step) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
  }
  for (let i = 0; i < 3; i++) {
    const dx = sin(t * 0.65 + i * 2.1) * 14;
    const dy = cos(t * 0.55 + i * 1.7) * 9;
    const bx = w * (0.52 + i * 0.055) + dx;
    const by = h * (0.14 + i * 0.08) + dy;
    ctx.fillStyle = i === 2 ? pal.accent + '22' : 'rgba(255,255,255,0.04)';
    ctx.strokeStyle = i === 2 ? pal.accent + '78' : 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1.6;
    ctx.fillRect(bx, by, w * 0.32, h * 0.26);
    ctx.strokeRect(bx, by, w * 0.32, h * 0.26);
  }
  ctx.restore();
}

function drawBlueprint(ctx, w, h, t, pal) {
  ctx.save();
  ctx.strokeStyle = pal.accent + '1c';
  ctx.lineWidth = 1;
  const g = 38;
  for (let x = 0; x < w; x += g) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
  }
  for (let y = 0; y < h; y += g) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
  }
  const pts = [
    [w * 0.14, h * 0.24], [w * 0.42, h * 0.16],
    [w * 0.7, h * 0.24], [w * 0.84, h * 0.62], [w * 0.56, h * 0.78],
  ];
  ctx.strokeStyle = pal.accent + '60';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  pts.forEach(([px, py], idx) => {
    const ox = px + sin(t * 0.45 + idx) * 7;
    const oy = py + cos(t * 0.45 + idx) * 7;
    if (idx === 0) ctx.moveTo(ox, oy);
    else ctx.lineTo(ox, oy);
  });
  ctx.stroke();
  pts.forEach(([px, py], idx) => {
    const ox = px + sin(t * 0.45 + idx) * 7;
    const oy = py + cos(t * 0.45 + idx) * 7;
    ctx.fillStyle = idx % 2 === 0 ? pal.accent + '88' : pal.accent2 + '88';
    ctx.beginPath(); ctx.arc(ox, oy, 5.5, 0, PI * 2); ctx.fill();
  });
  ctx.restore();
}

function drawWarmLab(ctx, w, h, t, pal) {
  ctx.save();
  for (let i = 0; i < 3; i++) {
    const r = min(w, h) * (0.24 + i * 0.14);
    const cx = w * (0.22 + i * 0.28) + sin(t * 0.35 + i) * 14;
    const cy = h * (0.3 + (i % 2) * 0.26);
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
    g.addColorStop(0, (i === 1 ? pal.accent2 : pal.accent) + '26');
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.strokeStyle = pal.accent + '28';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 6; i++) {
    const y = h * (0.16 + i * 0.13);
    ctx.beginPath();
    ctx.moveTo(w * 0.06, y);
    ctx.lineTo(w * 0.94, y);
    ctx.stroke();
  }
  ctx.restore();
  drawDustMotes(ctx, w, h, t, pal.accent, 18);
}

function drawAlgebraLens(ctx, w, h, t, pal) {
  ctx.save();
  const r = min(w, h) * 0.26;
  const y = h * 0.5;
  const x1 = w * 0.42 + sin(t * 0.4) * 12;
  const x2 = w * 0.58 - sin(t * 0.4) * 12;
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = pal.accent + '58';
  ctx.beginPath(); ctx.arc(x1, y, r, 0, PI * 2); ctx.stroke();
  ctx.strokeStyle = pal.accent2 + '58';
  ctx.beginPath(); ctx.arc(x2, y, r, 0, PI * 2); ctx.stroke();
  const scanY = ((t * 52) % (h + 120)) - 60;
  const sg = ctx.createLinearGradient(0, scanY - 36, 0, scanY + 36);
  sg.addColorStop(0, pal.accent + '00');
  sg.addColorStop(0.5, pal.accent + '28');
  sg.addColorStop(1, pal.accent + '00');
  ctx.fillStyle = sg;
  ctx.fillRect(0, scanY - 36, w, 72);
  ctx.restore();
}

function drawCalculusMatrix(ctx, w, h, t, pal) {
  ctx.save();
  const cx = w * 0.62;
  const cy = h * 0.5;
  for (let k = 1; k <= 4; k++) {
    const rad = k * min(w, h) * 0.11;
    ctx.strokeStyle = k % 2 === 0 ? pal.accent + '38' : pal.accent2 + '32';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(cx, cy, rad, t * 0.15 * k, t * 0.15 * k + PI * 1.6);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  ctx.beginPath();
  ctx.moveTo(w * 0.1, cy); ctx.lineTo(w * 0.9, cy);
  ctx.moveTo(cx, h * 0.1); ctx.lineTo(cx, h * 0.9);
  ctx.stroke();
  ctx.restore();
  drawDustMotes(ctx, w, h, t, pal.accent, 16);
}

function drawTerminalGuard(ctx, w, h, t, pal) {
  ctx.save();
  ctx.fillStyle = 'rgba(59,130,246,0.05)';
  for (let y = 0; y < h; y += 6) ctx.fillRect(0, y, w, 2);
  const cx = w * 0.72;
  const cy = h * 0.48;
  for (let k = 0; k < 3; k++) {
    const rad = 64 + k * 46 + ((t * 24) % 46);
    ctx.globalAlpha = max(0.06, min(0.36, 1 - rad / 260));
    ctx.strokeStyle = k === 0 ? pal.accent2 : pal.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let s = 0; s < 6; s++) {
      const a = (PI / 3) * s + t * 0.14;
      const px = cx + cos(a) * rad;
      const py = cy + sin(a) * rad;
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();
}

function drawDaylightAlert(ctx, w, h, t, pal) {
  ctx.save();
  for (let i = 0; i < 3; i++) {
    const r = 70 + i * 58 + ((t * 20) % 58);
    ctx.globalAlpha = max(0.04, 0.28 - r / 380);
    ctx.strokeStyle = i === 0 ? pal.accent2 : pal.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w * 0.72, h * 0.46, r, 0, PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = pal.accent + '20';
  for (let x = w * 0.08; x < w * 0.92; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 90, h);
    ctx.stroke();
  }
  ctx.restore();
  drawDustMotes(ctx, w, h, t, '#d1fae5', 18);
}

function drawQueryPipeline(ctx, w, h, t, pal) {
  ctx.save();
  for (let lane = 0; lane < 3; lane++) {
    const y = h * (0.24 + lane * 0.26);
    ctx.strokeStyle = (lane === 1 ? pal.accent2 : pal.accent) + '3a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(w * 0.35, y + (lane - 1) * 32, w * 0.65, h * 0.5, w, h * 0.5);
    ctx.stroke();
    const u = ((t * 0.22 + lane * 0.31) % 1);
    const px = w * u;
    const py = y + (h * 0.5 - y) * u;
    ctx.fillStyle = lane === 1 ? pal.accent2 : pal.accent;
    ctx.beginPath();
    ctx.arc(px, py, 4.2, 0, PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPerfPulse(ctx, w, h, t, pal) {
  ctx.save();
  ctx.strokeStyle = pal.accent + '44';
  ctx.lineWidth = 2;
  for (let lane = 0; lane < 3; lane++) {
    const baseY = h * (0.28 + lane * 0.22);
    ctx.beginPath();
    for (let x = 0; x <= w; x += 24) {
      const y = baseY + sin(x * 0.012 + t * 1.4 + lane * 1.5) * (14 + lane * 4);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
  drawDustMotes(ctx, w, h, t, pal.accent2, 16);
}

function drawCursorStepper(ctx, w, h, t, pal) {
  ctx.save();
  const rows = 7;
  const activeRow = Math.floor(t * 1.1) % rows;
  for (let i = 0; i < rows; i++) {
    const y = h * (0.16 + i * 0.105);
    const isCur = i === activeRow;
    ctx.fillStyle = isCur ? pal.accent + '28' : 'rgba(255,255,255,0.03)';
    ctx.strokeStyle = isCur ? pal.accent + '78' : 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1.2;
    ctx.fillRect(w * 0.08, y, w * 0.84, h * 0.068);
    ctx.strokeRect(w * 0.08, y, w * 0.84, h * 0.068);
  }
  ctx.restore();
}

function drawPrecisionLedger(ctx, w, h, t, pal) {
  ctx.save();
  const baseY = h * 0.78;
  ctx.strokeStyle = pal.accent + '50';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(w * 0.08, baseY);
  ctx.lineTo(w * 0.92, baseY);
  ctx.stroke();
  const step = 28;
  const offset = (t * 16) % step;
  for (let x = w * 0.08 + offset; x < w * 0.92; x += step) {
    const idx = Math.round(x / step);
    const tickH = idx % 5 === 0 ? 20 : 9;
    ctx.strokeStyle = idx % 5 === 0 ? pal.accent + '85' : 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.moveTo(x, baseY);
    ctx.lineTo(x, baseY - tickH);
    ctx.stroke();
  }
  ctx.restore();
  drawDustMotes(ctx, w, h, t, pal.accent, 14);
}

function drawCrisisWatch(ctx, w, h, t, pal) {
  ctx.save();
  for (let i = 0; i < 2; i++) {
    const y = h * (0.32 + i * 0.36);
    const g = ctx.createLinearGradient(0, y, w, y);
    g.addColorStop(0, 'transparent');
    g.addColorStop(0.5, (i === 0 ? pal.accent : pal.accent2) + '50');
    g.addColorStop(1, 'transparent');
    ctx.strokeStyle = g;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
    const px = ((t * (70 + i * 24) + i * 320) % (w + 60)) - 30;
    ctx.fillStyle = i === 0 ? pal.accent : pal.accent2;
    ctx.beginPath();
    ctx.arc(px, y, 4.8, 0, PI * 2);
    ctx.fill();
  }
  ctx.restore();
  drawDustMotes(ctx, w, h, t, '#fde68a', 18);
}

function drawDuskHandoff(ctx, w, h, t, pal) {
  ctx.save();
  const sun = ctx.createRadialGradient(w * 0.82, h * 0.2, 20, w * 0.82, h * 0.2, max(w, h) * 0.65);
  sun.addColorStop(0, pal.accent2 + '34');
  sun.addColorStop(0.45, pal.accent + '18');
  sun.addColorStop(1, 'transparent');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 3; i++) {
    const x0 = w * (0.48 + i * 0.16) + sin(t * 0.22 + i) * 12;
    const g = ctx.createLinearGradient(x0, 0, x0 - w * 0.2, h);
    g.addColorStop(0, pal.accent + '22');
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    ctx.lineTo(x0 + w * 0.08, 0);
    ctx.lineTo(x0 - w * 0.16, h);
    ctx.lineTo(x0 - w * 0.26, h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  drawDustMotes(ctx, w, h, t, '#fed7aa', 22);
}

/**
 * 同步绘制一帧主题背景，保证首帧立即可投影（无黑块、无闪白）
 */
export function drawThemeBackdrop(ctx, w, h, themeId, t, { quiet = false, fallbackHints = {} } = {}) {
  const pal = resolveOpeningTheme(themeId, fallbackHints);
  const mt = quiet ? 0 : t;

  const bgGrad = ctx.createLinearGradient(0, 0, w * 0.85, h);
  bgGrad.addColorStop(0, pal.bg);
  bgGrad.addColorStop(1, pal.bg2);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  const cx = w * (0.28 + 0.035 * sin(mt * 0.35));
  const cy = h * (0.26 + 0.025 * cos(mt * 0.28));
  const glow = ctx.createRadialGradient(cx, cy, 10, cx, cy, max(w, h) * 0.62);
  glow.addColorStop(0, pal.accent + '2c');
  glow.addColorStop(1, pal.accent + '00');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  switch (pal.id) {
    case 'office-chaos-grid': drawChaosGrid(ctx, w, h, mt, pal); break;
    case 'blueprint-modeling': drawBlueprint(ctx, w, h, mt, pal); break;
    case 'warm-lab-forge': drawWarmLab(ctx, w, h, mt, pal); break;
    case 'algebra-lens': drawAlgebraLens(ctx, w, h, mt, pal); break;
    case 'calculus-matrix': drawCalculusMatrix(ctx, w, h, mt, pal); break;
    case 'terminal-guard': drawTerminalGuard(ctx, w, h, mt, pal); break;
    case 'daylight-alert': drawDaylightAlert(ctx, w, h, mt, pal); break;
    case 'query-pipeline': drawQueryPipeline(ctx, w, h, mt, pal); break;
    case 'perf-pulse': drawPerfPulse(ctx, w, h, mt, pal); break;
    case 'cursor-stepper': drawCursorStepper(ctx, w, h, mt, pal); break;
    case 'precision-ledger': drawPrecisionLedger(ctx, w, h, mt, pal); break;
    case 'crisis-watch': drawCrisisWatch(ctx, w, h, mt, pal); break;
    case 'dusk-handoff': drawDuskHandoff(ctx, w, h, mt, pal); break;
    default: drawDawn(ctx, w, h, mt, pal); break;
  }
}
