/**
 * AG10 24课电影感两页动态开场播放器 (window.AG10Openings)
 * 100% 离线零外部依赖 · 单时钟驱动 Canvas 2D + DOM 镜头节拍
 * 严格区分 F7 安静模式与 F8 完全暂停定格 · E24 严守陆工缺席规范
 */
(function (global) {
  'use strict';

  const { sin, cos, min, max, PI } = Math;

  function clamp(v, lo, hi) {
    return max(lo, min(hi, v));
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ==================== 离线可选轻提示音（纯 Web Audio API，静音/F7 关闭） ====================
  let audioCtx = null;
  function playTone(freq, dur, quiet) {
    if (quiet || typeof window === 'undefined') return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') return; // 不强行突破浏览器自动播放策略
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.03, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + dur);
    } catch (_) {
      // 离线静默降级
    }
  }

  // ==================== 8 种差异化电影感 Canvas 2D 镜头语法 ====================
  function drawBackdrop(ctx, w, h, episode, theme, t, page, quiet) {
    const pal = (theme && theme.palette) || {
      bg: '#0b1424', bg2: '#162844', accent: '#ffb24d', accent2: '#38bdf8'
    };
    const mt = quiet ? 0 : t; // 安静模式下冻结环境动态，保留构图

    // 基础电影感渐变背景
    const bgGrad = ctx.createLinearGradient(0, 0, w * 0.8, h);
    bgGrad.addColorStop(0, pal.bg);
    bgGrad.addColorStop(1, pal.bg2);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // 柔和镜头景深光晕
    const cx = w * (0.28 + 0.04 * sin(mt * 0.35));
    const cy = h * (0.25 + 0.03 * cos(mt * 0.28));
    const glow = ctx.createRadialGradient(cx, cy, 10, cx, cy, max(w, h) * 0.62);
    glow.addColorStop(0, pal.accent + '28');
    glow.addColorStop(1, pal.accent + '00');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    if (episode.id === 'E24') {
      drawE24EmptyDeskDawn(ctx, w, h, mt, page, pal);
      return;
    }

    switch (episode.themeId) {
      case 'dawn-onboarding':
        drawDawnOnboarding(ctx, w, h, mt, pal);
        break;
      case 'office-chaos-grid':
        drawOfficeChaosGrid(ctx, w, h, mt, pal);
        break;
      case 'blueprint-modeling':
        drawBlueprintModeling(ctx, w, h, mt, pal);
        break;
      case 'algebra-lens':
        drawAlgebraLens(ctx, w, h, mt, pal);
        break;
      case 'terminal-guard':
        drawTerminalGuard(ctx, w, h, mt, pal);
        break;
      case 'perf-pulse':
        drawPerfPulse(ctx, w, h, mt, pal);
        break;
      case 'precision-ledger':
        drawPrecisionLedger(ctx, w, h, mt, pal);
        break;
      case 'crisis-watch':
        drawCrisisWatchE23(ctx, w, h, mt, pal);
        break;
      default:
        drawDawnOnboarding(ctx, w, h, mt, pal);
    }
  }

  function drawDustMotes(ctx, w, h, t, color, count) {
    ctx.save();
    for (let i = 1; i <= count; i++) {
      const seed = i * 17.31;
      const x = ((w * (0.5 + 0.5 * cos(seed)) + t * (6 + (i % 5) * 3)) % (w + 40)) - 20;
      const y = h - (((i * 97 + t * (9 + (i % 4) * 3)) % (h + 40)) - 20);
      ctx.globalAlpha = 0.22 + 0.2 * sin(t * 1.1 + seed);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, 1.4 + (i % 3) * 0.8, 0, PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 1. 晨光入职 · 湘江晨光与玻璃光束
  function drawDawnOnboarding(ctx, w, h, t, pal) {
    ctx.save();
    // 晨光斜射光束
    for (let i = 0; i < 4; i++) {
      const x0 = w * (0.12 + i * 0.24) + sin(t * 0.3 + i) * 18;
      const g = ctx.createLinearGradient(x0, 0, x0 + w * 0.14, h);
      g.addColorStop(0, pal.accent + '22');
      g.addColorStop(1, pal.accent + '00');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x0, 0);
      ctx.lineTo(x0 + w * 0.09, 0);
      ctx.lineTo(x0 + w * 0.22, h);
      ctx.lineTo(x0 + w * 0.06, h);
      ctx.closePath();
      ctx.fill();
    }
    // 湘江水波光带
    const horizon = h * 0.72;
    for (let j = 0; j < 26; j++) {
      const rx = ((j * 137 + t * 22) % (w + 80)) - 40;
      const ry = horizon + (j % 7) * (h * 0.032);
      ctx.globalAlpha = 0.16 + 0.14 * sin(t * 2.2 + j);
      ctx.fillStyle = pal.accent;
      ctx.fillRect(rx, ry, 28 + (j % 4) * 16, 2);
    }
    ctx.restore();
    drawDustMotes(ctx, w, h, t, '#fff7c4', 24);
  }

  // 2. 台账碰撞 · 多窗格错位滑移与红框冲突
  function drawOfficeChaosGrid(ctx, w, h, t, pal) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 1;
    const step = 48;
    const ox = (t * 14) % step;
    for (let x = -step; x < w + step; x += step) {
      ctx.beginPath(); ctx.moveTo(x + ox, 0); ctx.lineTo(x + ox, h); ctx.stroke();
    }
    for (let y = 0; y < h; y += step) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    // 三张错位浮动台账轮廓
    for (let i = 0; i < 3; i++) {
      const dx = sin(t * 0.7 + i * 2.1) * 16;
      const dy = cos(t * 0.6 + i * 1.7) * 10;
      const bx = w * (0.52 + i * 0.06) + dx;
      const by = h * (0.14 + i * 0.08) + dy;
      ctx.fillStyle = i === 2 ? pal.accent + '18' : 'rgba(255,255,255,0.04)';
      ctx.strokeStyle = i === 2 ? pal.accent + '66' : 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 1.5;
      ctx.fillRect(bx, by, w * 0.34, h * 0.28);
      ctx.strokeRect(bx, by, w * 0.34, h * 0.28);
    }
    ctx.restore();
  }

  // 3. 蓝图建模 · 激光拓扑网格与 ER 节点连线
  function drawBlueprintModeling(ctx, w, h, t, pal) {
    ctx.save();
    ctx.strokeStyle = pal.accent + '18';
    ctx.lineWidth = 1;
    const g = 40;
    for (let x = 0; x < w; x += g) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 0; y < h; y += g) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    const pts = [
      [w * 0.16, h * 0.24], [w * 0.42, h * 0.18],
      [w * 0.72, h * 0.26], [w * 0.84, h * 0.64], [w * 0.56, h * 0.78]
    ];
    ctx.strokeStyle = pal.accent + '55';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    pts.forEach(([px, py], idx) => {
      const ox = px + sin(t * 0.5 + idx) * 8;
      const oy = py + cos(t * 0.5 + idx) * 8;
      if (idx === 0) ctx.moveTo(ox, oy);
      else ctx.lineTo(ox, oy);
    });
    ctx.stroke();
    pts.forEach(([px, py], idx) => {
      const ox = px + sin(t * 0.5 + idx) * 8;
      const oy = py + cos(t * 0.5 + idx) * 8;
      ctx.fillStyle = idx % 2 === 0 ? pal.accent + '66' : pal.accent2 + '66';
      ctx.beginPath(); ctx.arc(ox, oy, 5, 0, PI * 2); ctx.fill();
    });
    ctx.restore();
  }

  // 4. 集合透镜 · 关系扫描雷达与 Venn 光环
  function drawAlgebraLens(ctx, w, h, t, pal) {
    ctx.save();
    const r = min(w, h) * 0.28;
    const y = h * 0.52;
    const x1 = w * 0.42 + sin(t * 0.4) * 14;
    const x2 = w * 0.58 - sin(t * 0.4) * 14;
    ctx.lineWidth = 2;
    ctx.strokeStyle = pal.accent + '45';
    ctx.beginPath(); ctx.arc(x1, y, r, 0, PI * 2); ctx.stroke();
    ctx.strokeStyle = pal.accent2 + '45';
    ctx.beginPath(); ctx.arc(x2, y, r, 0, PI * 2); ctx.stroke();
    // 扫描光带
    const scanY = ((t * 58) % (h + 120)) - 60;
    const sg = ctx.createLinearGradient(0, scanY - 40, 0, scanY + 40);
    sg.addColorStop(0, pal.accent + '00');
    sg.addColorStop(0.5, pal.accent + '22');
    sg.addColorStop(1, pal.accent + '00');
    ctx.fillStyle = sg;
    ctx.fillRect(0, scanY - 40, w, 80);
    ctx.restore();
  }

  // 5. 机房防线 · 双屏扫描线与约束护盾脉冲
  function drawTerminalGuard(ctx, w, h, t, pal) {
    ctx.save();
    // 细扫描线
    ctx.fillStyle = 'rgba(59,130,246,0.05)';
    for (let y = 0; y < h; y += 6) {
      ctx.fillRect(0, y, w, 2);
    }
    // 六边形约束护盾脉冲
    const cx = w * 0.74;
    const cy = h * 0.5;
    for (let k = 0; k < 3; k++) {
      const rad = 70 + k * 46 + ((t * 28) % 46);
      ctx.globalAlpha = clamp(1 - rad / 260, 0.05, 0.35);
      ctx.strokeStyle = k === 0 ? pal.accent2 : pal.accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let s = 0; s < 6; s++) {
        const a = (PI / 3) * s - PI / 6;
        const px = cx + cos(a) * rad;
        const py = cy + sin(a) * rad;
        if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
  }

  // 6. 性能脉搏 · 索引寻址光束与环形脉动
  function drawPerfPulse(ctx, w, h, t, pal) {
    ctx.save();
    const cx = w * 0.76;
    const cy = h * 0.48;
    const r = min(w, h) * 0.22;
    ctx.strokeStyle = pal.accent + '35';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, r, t * 1.4, t * 1.4 + PI * 1.35);
    ctx.stroke();
    ctx.strokeStyle = pal.accent2 + '45';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.72, -t * 1.1, -t * 1.1 + PI * 1.1);
    ctx.stroke();
    // 水平流光脉冲
    for (let i = 0; i < 6; i++) {
      const ly = h * (0.18 + i * 0.13);
      const lx = ((t * (90 + i * 18) + i * 180) % (w + 200)) - 200;
      const g = ctx.createLinearGradient(lx, ly, lx + 180, ly);
      g.addColorStop(0, pal.accent + '00');
      g.addColorStop(1, pal.accent + '44');
      ctx.fillStyle = g;
      ctx.fillRect(lx, ly, 180, 2);
    }
    ctx.restore();
  }

  // 7. 精算刻度 · 游标卡尺与精度刻度线
  function drawPrecisionLedger(ctx, w, h, t, pal) {
    ctx.save();
    const baseY = h * 0.84;
    ctx.strokeStyle = pal.accent + '35';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, baseY); ctx.lineTo(w, baseY); ctx.stroke();
    const offset = (t * 24) % 24;
    for (let x = -24; x < w + 24; x += 24) {
      const major = Math.round((x + 24) / 24) % 5 === 0;
      ctx.beginPath();
      ctx.moveTo(x - offset, baseY);
      ctx.lineTo(x - offset, baseY - (major ? 22 : 10));
      ctx.stroke();
    }
    // 精度误差指示红线
    const markerX = w * (0.64 + 0.08 * sin(t * 0.8));
    ctx.strokeStyle = pal.accent2 + '55';
    ctx.beginPath(); ctx.moveTo(markerX, h * 0.1); ctx.lineTo(markerX, baseY); ctx.stroke();
    ctx.restore();
  }

  // 8A. 并发风暴（E23）· 双轨会话撞击时间线
  function drawCrisisWatchE23(ctx, w, h, t, pal) {
    ctx.save();
    const midY = h * 0.5;
    const hitX = w * 0.68;
    // 双会话轨道汇聚
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = pal.accent + '55';
    ctx.beginPath(); ctx.moveTo(0, midY - 90); ctx.lineTo(hitX, midY); ctx.stroke();
    ctx.strokeStyle = pal.accent2 + '55';
    ctx.beginPath(); ctx.moveTo(0, midY + 90); ctx.lineTo(hitX, midY); ctx.stroke();
    // 高速脉冲包
    const p = (t * 0.55) % 1;
    ctx.fillStyle = pal.accent;
    ctx.beginPath(); ctx.arc(hitX * p, (midY - 90) + 90 * p, 6, 0, PI * 2); ctx.fill();
    ctx.fillStyle = pal.accent2;
    ctx.beginPath(); ctx.arc(hitX * p, (midY + 90) - 90 * p, 6, 0, PI * 2); ctx.fill();
    // 碰撞光圈
    const ringR = 24 + ((t * 50) % 70);
    ctx.globalAlpha = clamp(1 - ringR / 94, 0.05, 0.5);
    ctx.strokeStyle = pal.accent;
    ctx.beginPath(); ctx.arc(hitX, midY, ringR, 0, PI * 2); ctx.stroke();
    ctx.restore();
  }

  // 8B. E24 专属：湘江清晨 + 空工位 + 磕痕保温杯 + 黄色便签（严禁出现陆工本人/头像/立绘/对白！）
  function drawE24EmptyDeskDawn(ctx, w, h, t, page, pal) {
    ctx.save();
    // 晨光温暖底色覆盖
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#0f213a');
    g.addColorStop(0.55, '#19314d');
    g.addColorStop(1, '#2d241b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // 窗户斜射金色晨光
    const sunX = w * 0.82;
    const sunGlow = ctx.createRadialGradient(sunX, h * 0.14, 12, sunX, h * 0.14, max(w, h) * 0.58);
    sunGlow.addColorStop(0, 'rgba(255, 212, 130, 0.36)');
    sunGlow.addColorStop(1, 'rgba(255, 212, 130, 0)');
    ctx.fillStyle = sunGlow;
    ctx.fillRect(0, 0, w, h);

    // 缓慢镜头推近系数（纯静物空工位剪影）
    const zoom = 1 + 0.04 * clamp(t / 10, 0, 1);
    ctx.translate(w * 0.72, h * 0.62);
    ctx.scale(zoom, zoom);

    // 办公桌面轮廓
    ctx.fillStyle = 'rgba(241, 245, 249, 0.09)';
    ctx.fillRect(-w * 0.28, 36, w * 0.56, 16);

    // 空转椅剪影（无人！）
    ctx.strokeStyle = 'rgba(255, 237, 194, 0.25)';
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-78, -90, 96, 112, 18);
    ctx.fill();
    ctx.stroke();

    // 有磕痕的深蓝保温杯 + 柔和热气
    ctx.fillStyle = 'rgba(30, 64, 115, 0.85)';
    ctx.strokeStyle = 'rgba(148, 197, 255, 0.45)';
    ctx.beginPath();
    ctx.roundRect(72, -14, 30, 50, 6);
    ctx.fill();
    ctx.stroke();
    // 磕痕高光
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(78, 12); ctx.lineTo(86, 17); ctx.stroke();
    // 热气轻缕
    for (let s = 0; s < 3; s++) {
      ctx.strokeStyle = 'rgba(255, 248, 220, 0.24)';
      ctx.beginPath();
      const sx = 80 + s * 7;
      ctx.moveTo(sx, -18);
      ctx.quadraticCurveTo(sx + sin(t * 2 + s) * 8, -36, sx - sin(t * 2 + s) * 6, -54);
      ctx.stroke();
    }

    // 微颤黄色便签贴纸轮廓
    const lift = 3 * sin(t * 2.4);
    ctx.fillStyle = 'rgba(253, 224, 71, 0.24)';
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)';
    ctx.beginPath();
    ctx.moveTo(-148, -46);
    ctx.lineTo(-92, -46);
    ctx.lineTo(-94, 6 - lift);
    ctx.lineTo(-148, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
    drawDustMotes(ctx, w, h, t, '#fff4c2', 28);
  }

  // ==================== 动态事件载荷渲染器（每课专属） ====================
  function renderWidgetHTML(w) {
    if (!w) return '';
    let body = '';
    if (w.type === 'paper-slip') {
      body = `
        <div class="ag10-op-w-split">
          <div class="ag10-op-w-box"><h4>${esc(w.left.label)}</h4>${w.left.lines.map(l => `<p>${esc(l)}</p>`).join('')}</div>
          <div class="ag10-op-w-box"><h4>${esc(w.right.label)}</h4>${w.right.lines.map(l => `<p>${esc(l)}</p>`).join('')}</div>
        </div>
        <div class="ag10-op-w-alert">${esc(w.alert)}</div>`;
    } else if (w.type === 'excel-diff') {
      body = w.versions.map((v, i) => `
        <div class="ag10-op-w-row ${i === 2 ? 'is-alert' : ''}">
          <span class="ag10-op-w-mono">${esc(v.ver)}</span>
          <span>${esc(v.colA)} · ${esc(v.colB)}</span>
          <strong>${esc(v.status)}</strong>
        </div>`).join('');
    } else if (w.type === 'price-freeze') {
      body = w.items.map((it, i) => `
        <div class="ag10-op-w-row ${i === 1 ? 'is-alert' : i === 0 ? 'is-ok' : ''}">
          <span>${esc(it.label)}</span><strong class="ag10-op-w-mono">${esc(it.value)}</strong>
        </div>`).join('');
    } else if (w.type === 'er-sketch') {
      body = w.nodes.map((n, i) => `
        <div class="ag10-op-w-row ${i === 3 ? 'is-ok' : ''}">
          <span>实体 / 关联 ${i + 1}</span><strong class="ag10-op-w-mono">${esc(n)}</strong>
        </div>`).join('');
    } else if (w.type === 'drawer-note') {
      body = w.rows.map(r => `
        <div class="ag10-op-w-row ${r.tag.includes('严禁') ? 'is-alert' : ''}">
          <span class="ag10-op-w-mono">${esc(r.id)}</span><span>${esc(r.text)}</span><strong>${esc(r.tag)}</strong>
        </div>`).join('');
    } else if (w.type === 'missing-row') {
      body = w.rows.map(r => `
        <div class="ag10-op-w-row ${r.state === 'missing' ? 'is-alert' : 'is-ok'}">
          <span class="ag10-op-w-mono">${esc(r.id)}</span><span>${esc(r.name)}</span><strong>${esc(r.paid)}</strong>
        </div>`).join('');
    } else if (w.type === 'rule-duel') {
      body = `
        <div class="ag10-op-w-row is-alert"><span>${esc(w.ruleA.name)}</span><strong class="ag10-op-w-mono">${esc(w.ruleA.after)}</strong></div>
        <div class="ag10-op-w-row is-ok"><span>${esc(w.ruleB.name)}</span><strong class="ag10-op-w-mono">${esc(w.ruleB.after)}</strong></div>`;
    } else if (w.type === 'dual-ssms') {
      body = `
        <div class="ag10-op-w-split">
          <div class="ag10-op-w-box"><h4>窗口 A · ${esc(w.winA.host)}</h4><p class="ag10-op-w-mono">DB: ${esc(w.winA.db)}</p><p>${esc(w.winA.result)}</p></div>
          <div class="ag10-op-w-box"><h4>窗口 B · ${esc(w.winB.host)}</h4><p class="ag10-op-w-mono">DB: ${esc(w.winB.db)}</p><p>${esc(w.winB.result)}</p></div>
        </div>`;
    } else if (w.type === 'constraint-gate') {
      body = w.tests.map(t => `
        <div class="ag10-op-w-row ${t.verdict.startsWith('BLOCKED') ? 'is-alert' : 'is-ok'}">
          <span class="ag10-op-w-mono">${esc(t.input)}</span><strong>${esc(t.verdict)}</strong>
        </div>`).join('');
    } else if (w.type === 'script-swap') {
      body = w.steps.map(s => `
        <div class="ag10-op-w-row ${s.state === 'alter' ? 'is-ok' : ''}">
          <strong class="ag10-op-w-mono">${esc(s.step)}</strong><span>${esc(s.text)}</span>
        </div>`).join('');
    } else if (w.type === 'phone-echo') {
      body = w.entries.map(e => `
        <div class="ag10-op-w-row is-alert">
          <span class="ag10-op-w-mono">${esc(e.row)}</span><span>${esc(e.phone)}</span><strong>${esc(e.flag)}</strong>
        </div>`).join('');
    } else if (w.type === 'price-disaster') {
      body = w.items.map(it => `
        <div class="ag10-op-w-row ${it.target ? 'is-ok' : 'is-alert'}">
          <span>${esc(it.id)} ${esc(it.name)}</span>
          <span class="ag10-op-w-mono">${esc(it.before)} → <strong>${esc(it.after)}</strong></span>
        </div>`).join('');
    } else if (w.type === 'split-debate') {
      body = w.stages.map(s => `
        <div class="ag10-op-w-row ${s.status === 'target' ? 'is-ok' : ''}">
          <strong class="ag10-op-w-mono">${esc(s.nf)}</strong><span>${esc(s.desc)}</span>
        </div>`).join('');
    } else if (w.type === 'join-reconstruct') {
      body = w.checks.map(c => `
        <div class="ag10-op-w-row ${c.ok ? 'is-ok' : 'is-alert'}">
          <span>${esc(c.name)}</span><strong>${esc(c.result)}</strong>
        </div>`).join('');
    } else if (w.type === 'dual-email') {
      body = `
        <div class="ag10-op-w-row"><span>${esc(w.mailA.to)}</span><strong class="ag10-op-w-mono">${esc(w.mailA.formula)}</strong></div>
        <div class="ag10-op-w-row is-ok"><span>${esc(w.mailB.to)}</span><strong class="ag10-op-w-mono">${esc(w.mailB.formula)}</strong></div>
        <div class="ag10-op-w-alert">${esc(w.note)}</div>`;
    } else if (w.type === 'report-preview') {
      body = w.metrics.map((m, i) => `
        <div class="ag10-op-w-row ${i === 2 ? 'is-alert' : ''}">
          <span>${esc(m.k)}</span><strong>${esc(m.v)}</strong>
        </div>`).join('');
    } else if (w.type === 'coop-missing-report') {
      body = w.coops.map(c => `
        <div class="ag10-op-w-row ${c.id === 'COOP_C' ? 'is-alert' : 'is-ok'}">
          <span>${esc(c.id)} ${esc(c.name)}</span>
          <span class="ag10-op-w-mono">有效 ${esc(c.valid)} · 取消 ${esc(c.cancel)}</span>
        </div>`).join('');
    } else if (w.type === 'spinner-mask') {
      body = `
        <div class="ag10-op-w-row is-alert"><span>优化前</span><span class="ag10-op-w-mono">${esc(w.before)}</span></div>
        <div class="ag10-op-w-row is-ok"><span>优化后</span><span class="ag10-op-w-mono">${esc(w.after)}</span></div>`;
    } else if (w.type === 'cursor-walk') {
      body = w.rows.map(r => `
        <div class="ag10-op-w-row">
          <span>${esc(r.ptr)} ${esc(r.coop)}</span>
          <span class="ag10-op-w-mono">${esc(r.amt)} (${esc(r.refund)}) → <strong>${esc(r.net)}</strong></span>
        </div>`).join('');
    } else if (w.type === 'penny-gap') {
      body = w.cases.map(c => `
        <div class="ag10-op-w-row is-alert">
          <span class="ag10-op-w-mono">${esc(c.expr)}</span>
          <span>${esc(c.wrong)}</span>
        </div>
        <div class="ag10-op-w-row is-ok">
          <span>修正口径</span><strong>${esc(c.right)}</strong>
        </div>`).join('');
    } else if (w.type === 'go-boundary') {
      body = w.traps.map(tr => `
        <div class="ag10-op-w-row is-alert">
          <strong class="ag10-op-w-mono">${esc(tr.code)}</strong><span>${esc(tr.err)}</span>
        </div>`).join('');
    } else if (w.type === 'double-deduct') {
      body = w.items.map(it => `
        <div class="ag10-op-w-row is-alert">
          <span>${esc(it.sku)} (初 ${it.init})</span>
          <span class="ag10-op-w-mono">${esc(it.buggy)} → ${esc(it.fixed)}</span>
        </div>`).join('');
    } else if (w.type === 'race-last-box') {
      body = `
        <div class="ag10-op-w-row is-alert"><span class="ag10-op-w-mono">${esc(w.sessionA)}</span></div>
        <div class="ag10-op-w-row is-alert"><span class="ag10-op-w-mono">${esc(w.sessionB)}</span></div>
        <div class="ag10-op-w-row is-ok"><span>${esc(w.fix)}</span></div>`;
    } else if (w.type === 'empty-desk-note') {
      body = `
        <div class="ag10-op-sticky-note">
          <strong>${esc(w.noteTitle)}</strong>
          ${w.noteLines.map(l => `<p>${esc(l)}</p>`).join('')}
        </div>
        <div class="ag10-op-props-row">
          ${(w.props || []).map(p => `<span class="ag10-op-prop-tag">◆ ${esc(p)}</span>`).join('')}
        </div>`;
    }

    return `
      <div class="ag10-op-widget" data-widget-type="${esc(w.type)}">
        <div class="ag10-op-widget-hd">
          <span class="ag10-op-widget-title">${esc(w.title)}</span>
          <span class="ag10-op-widget-badge">${esc(w.badge)}</span>
        </div>
        <div class="ag10-op-widget-body">${body}</div>
      </div>`;
  }

  // ==================== 播放器核心状态机 ====================
  let cachedData = null;
  let active = null;

  async function resolveData(options) {
    if (options && options.data) {
      cachedData = options.data;
      return cachedData;
    }
    if (cachedData) return cachedData;
    if (global.AG10_OPENINGS_DATA) {
      cachedData = global.AG10_OPENINGS_DATA;
      return cachedData;
    }
    const candidates = [
      options && options.dataUrl,
      './openings-data.json',
      '../openings/openings-data.json',
      '/openings/openings-data.json'
    ].filter(Boolean);

    for (const url of candidates) {
      try {
        const res = await fetch(url);
        if (res.ok) {
          cachedData = await res.json();
          return cachedData;
        }
      } catch (_) {
        // try next candidate
      }
    }
    throw new Error('AG10Openings: 无法加载 openings-data.json，请检查离线数据路径或引入 openings-data.js');
  }

  function normalizeEpisodeId(id) {
    if (typeof id === 'number') return 'E' + String(id).padStart(2, '0');
    const m = String(id || 'E01').toUpperCase().match(/(\d+)/);
    return m ? 'E' + m[1].padStart(2, '0') : 'E01';
  }

  function destroyActive() {
    if (!active) return;
    if (active.rafId) cancelAnimationFrame(active.rafId);
    if (active.onResize) window.removeEventListener('resize', active.onResize);
    if (active.onKeyDown) window.removeEventListener('keydown', active.onKeyDown);
    if (active.onVisibility) document.removeEventListener('visibilitychange', active.onVisibility);
    if (active.container) {
      active.container.innerHTML = '';
    }
    active = null;
  }

  function getDuration(inst) {
    const p = inst.page === 1 ? inst.episode.page1 : inst.episode.page2;
    return (p && p.durationSec) || (inst.page === 1 ? 10 : 6.5);
  }

  function getStateObj(inst) {
    if (!inst) {
      return {
        mounted: false, episodeId: null, page: 1, time: 0, duration: 0,
        paused: false, quiet: false, holding: false, themeId: null
      };
    }
    const dur = getDuration(inst);
    return {
      mounted: true,
      episodeId: inst.episode.id,
      page: inst.page,
      time: Number(inst.time.toFixed(3)),
      duration: dur,
      paused: inst.paused,
      quiet: inst.quiet,
      holding: inst.time >= dur,
      themeId: inst.episode.themeId
    };
  }

  function emitChange(inst) {
    if (!inst) return;
    const detail = getStateObj(inst);
    if (inst.container) {
      inst.container.dispatchEvent(new CustomEvent('ag10opening:change', { detail, bubbles: true }));
      inst.container.dispatchEvent(new CustomEvent('openingchange', { detail, bubbles: true }));
    }
    if (inst.options && inst.options.onStateChange) {
      try { inst.options.onStateChange(detail); } catch (_) {}
    }
  }

  function renderStageDOM(inst) {
    const ep = inst.episode;
    const p1 = ep.page1;
    const p2 = ep.page2;
    const isP1 = inst.page === 1;

    if (isP1) {
      const charsHtml = (p1.characters || []).map(c => `
        <div class="ag10-op-char-chip" data-char-id="${esc(c.id)}">
          <strong>${esc(c.name)}</strong>
          <span>${esc(c.role)} · ${esc(c.status)}</span>
        </div>`).join('');

      const beatsHtml = (p1.beats || []).map((b, i) => `
        <div class="ag10-op-beat" data-beat-index="${i}">
          <div class="ag10-op-beat-label">${esc(b.label)}</div>
          <div class="ag10-op-beat-cam">${esc(b.camera)}</div>
        </div>`).join('');

      inst.stageEl.innerHTML = `
        <div class="ag10-op-p1-grid" data-page="1">
          <div class="ag10-op-p1-copy">
            <div class="ag10-op-eyebrow">
              <span>${esc(p1.badge)}</span>
              <span class="ag10-op-location">· ${esc(p1.locationTime)}</span>
            </div>
            <h1 class="ag10-op-title">${esc(p1.title)}</h1>
            <h2 class="ag10-op-subtitle">${esc(p1.subtitle)}</h2>
            <p class="ag10-op-summary">${esc(p1.sceneSummary)}</p>
            <div class="ag10-op-hook">
              <span class="ag10-op-hook-label">今日悬念</span>${esc(p1.hookQuestion)}
            </div>
            <div class="ag10-op-chars">${charsHtml}</div>
          </div>
          <div class="ag10-op-p1-visual">
            ${renderWidgetHTML(p1.widget)}
            <div class="ag10-op-beats">${beatsHtml}</div>
          </div>
        </div>`;
    } else {
      const objsHtml = (p2.objectives || []).slice(0, 3).map((obj, idx) => `
        <li class="ag10-op-obj-card" data-obj-index="${idx}">
          <div class="ag10-op-obj-head">
            <span class="ag10-op-obj-num">${idx + 1}</span>
            <h3 class="ag10-op-obj-title">${esc(obj.title)}</h3>
          </div>
          <p class="ag10-op-obj-detail">${esc(obj.detail)}</p>
          <div class="ag10-op-k-tags">
            ${(obj.kPoints || []).map(k => `<span class="ag10-op-k-tag">${esc(k)}</span>`).join('')}
          </div>
        </li>`).join('');

      const skillsHtml = (p2.skills || []).map(s => `<span class="ag10-op-skill-chip">${esc(s)}</span>`).join('');

      inst.stageEl.innerHTML = `
        <div class="ag10-op-p2-wrap" data-page="2">
          <div class="ag10-op-p2-top">
            <div class="ag10-op-eyebrow">${esc(p2.badge)} · ${esc(ep.id)} ${esc(ep.courseTitle)}</div>
            <h1 class="ag10-op-p2-headline">${esc(p2.headline)}</h1>
            <div class="ag10-op-task-banner"><strong>今日业务任务</strong>${esc(p2.businessTask)}</div>
          </div>
          <ol class="ag10-op-obj-list">${objsHtml}</ol>
          <div class="ag10-op-p2-bottom">
            <div class="ag10-op-meta-box">
              <span class="ag10-op-meta-label">核心技术能力</span>
              <div class="ag10-op-skills-row">${skillsHtml}</div>
            </div>
            <div class="ag10-op-meta-box">
              <span class="ag10-op-meta-label">最终提交的工作成果</span>
              <div>${esc(p2.deliverable)}</div>
            </div>
          </div>
        </div>`;
    }

    syncTimelineDOM(inst);
    syncControlsDOM(inst);
  }

  function syncTimelineDOM(inst) {
    const dur = getDuration(inst);
    const pct = clamp((inst.time / dur) * 100, 0, 100);
    if (inst.progressEl) {
      inst.progressEl.style.width = pct.toFixed(2) + '%';
    }
    if (inst.page === 1) {
      const beats = inst.episode.page1.beats || [];
      let activeIdx = 0;
      for (let i = 0; i < beats.length; i++) {
        if (inst.time >= beats[i].at) activeIdx = i;
      }
      inst.stageEl.querySelectorAll('.ag10-op-beat').forEach((el, idx) => {
        el.classList.toggle('is-active', idx === activeIdx);
      });
    } else {
      const revealAt = [0.15, 0.85, 1.55];
      inst.stageEl.querySelectorAll('.ag10-op-obj-card').forEach((el, idx) => {
        const show = inst.quiet || inst.time >= (revealAt[idx] || 0);
        el.classList.toggle('is-revealed', show);
      });
    }
  }

  function syncControlsDOM(inst) {
    const root = inst.rootEl;
    if (!root) return;
    root.dataset.paused = String(inst.paused);
    root.dataset.quiet = String(inst.quiet);
    root.dataset.page = String(inst.page);

    if (inst.counterEl) {
      inst.counterEl.textContent = inst.page + ' / 2';
    }
    if (inst.badgeEl) {
      if (inst.paused) {
        inst.badgeEl.hidden = false;
        inst.badgeEl.dataset.kind = 'paused';
        inst.badgeEl.textContent = 'Ⅱ 已暂停 · 按 F8 继续';
      } else if (inst.quiet) {
        inst.badgeEl.hidden = false;
        inst.badgeEl.dataset.kind = 'quiet';
        inst.badgeEl.textContent = '安静模式 · F7';
      } else {
        inst.badgeEl.hidden = true;
      }
    }

    const btn = cmd => root.querySelector('[data-op-cmd="' + cmd + '"]');
    const bPrev = btn('prev');
    const bNext = btn('next');
    const bPause = btn('pause');
    const bQuiet = btn('quiet');
    const bReplay = btn('replay');
    const bSkip = btn('skip');

    if (bPrev) bPrev.disabled = inst.paused || inst.page === 1;
    if (bNext) {
      bNext.disabled = inst.paused;
      bNext.textContent = inst.page === 1
        ? (inst.episode.page1.ctaLabel || '查看今日任务') + ' ›'
        : (inst.episode.page2.ctaLabel || '进入本课课堂') + ' ›';
    }
    if (bPause) {
      bPause.setAttribute('aria-pressed', String(inst.paused));
      bPause.textContent = inst.paused ? '▶ 继续 (F8)' : 'Ⅱ 暂停 (F8)';
    }
    if (bQuiet) {
      bQuiet.disabled = inst.paused;
      bQuiet.setAttribute('aria-pressed', String(inst.quiet));
      bQuiet.textContent = inst.quiet ? '🔇 安静中 (F7)' : '🔊 安静 (F7)';
    }
    if (bReplay) bReplay.disabled = inst.paused;
    if (bSkip) bSkip.disabled = inst.paused;
  }

  function resizeCanvas(inst) {
    if (!inst || !inst.canvasEl || !inst.rootEl) return;
    const rect = inst.rootEl.getBoundingClientRect();
    const dpr = min(2, window.devicePixelRatio || 1);
    const w = max(320, Math.round(rect.width));
    const h = max(240, Math.round(rect.height));
    if (inst.canvasEl.width !== Math.round(w * dpr) || inst.canvasEl.height !== Math.round(h * dpr)) {
      inst.canvasEl.width = Math.round(w * dpr);
      inst.canvasEl.height = Math.round(h * dpr);
    }
    inst.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    inst.cssW = w;
    inst.cssH = h;
    drawBackdrop(inst.ctx, w, h, inst.episode, inst.theme, inst.time, inst.page, inst.quiet);
  }

  function tick(inst, now) {
    if (!active || active !== inst) return;
    const dt = clamp((now - inst.lastFrame) / 1000, 0, 0.12);
    inst.lastFrame = now;

    if (!inst.paused && !document.hidden) {
      const dur = getDuration(inst);
      const prevHolding = inst.time >= dur;
      if (inst.playing) {
        inst.time += dt;
      }
      if (!prevHolding && inst.time >= dur) {
        syncControlsDOM(inst);
        emitChange(inst);
      }
      syncTimelineDOM(inst);
      drawBackdrop(inst.ctx, inst.cssW, inst.cssH, inst.episode, inst.theme, inst.time, inst.page, inst.quiet);
    }
    inst.rafId = requestAnimationFrame(ts => tick(inst, ts));
  }

  function buildDOM(inst) {
    const ep = inst.episode;
    const theme = inst.theme;
    const pal = (theme && theme.palette) || {};
    const showControls = inst.options.showControls !== false;

    inst.container.innerHTML = `
      <section class="ag10-op-root" data-episode="${esc(ep.id)}" data-theme="${esc(ep.themeId)}" data-page="${inst.page}" data-paused="false" data-quiet="${String(inst.quiet)}" aria-label="${esc(ep.id)} ${esc(ep.page1.title)} 两页开场">
        <canvas class="ag10-op-canvas" aria-hidden="true"></canvas>
        <div class="ag10-op-vignette" aria-hidden="true"></div>
        <div class="ag10-op-shell">
          <header class="ag10-op-header">
            <div class="ag10-op-brand">
              <span class="ag10-op-spark-mark">火</span>
              <span>星火数科</span>
              <span class="ag10-op-brand-sub">· 数据库原理与应用 · ${esc(ep.id)}</span>
            </div>
            <div class="ag10-op-header-right">
              <span class="ag10-op-pill ag10-op-pill-accent">${esc(theme ? theme.name : ep.themeId)}</span>
              <span class="ag10-op-pill">${esc(ep.format)} · ${esc(ep.ticket)}</span>
              <button type="button" class="ag10-op-state-badge" data-op-badge hidden></button>
            </div>
          </header>

          <main class="ag10-op-stage"></main>

          <footer class="ag10-op-footer" ${showControls ? '' : 'hidden'}>
            <div class="ag10-op-progress-track"><div class="ag10-op-progress-fill"></div></div>
            <div class="ag10-op-controls">
              <div class="ag10-op-btn-group">
                <button type="button" class="ag10-op-btn" data-op-cmd="pause" aria-pressed="false">Ⅱ 暂停 (F8)</button>
                <button type="button" class="ag10-op-btn" data-op-cmd="quiet" aria-pressed="${String(inst.quiet)}">🔊 安静 (F7)</button>
                <button type="button" class="ag10-op-btn" data-op-cmd="replay">↺ 重播</button>
                <button type="button" class="ag10-op-btn" data-op-cmd="skip">⏭ 跳过开场</button>
              </div>
              <div class="ag10-op-shortcuts">
                <span class="ag10-op-shortcut-hint">F8 暂停定格 · F7 安静 · ←/→ 翻页</span>
                <span class="ag10-op-page-counter">1 / 2</span>
              </div>
              <div class="ag10-op-btn-group">
                <button type="button" class="ag10-op-btn" data-op-cmd="prev">‹ 上一页</button>
                <button type="button" class="ag10-op-btn ag10-op-btn-primary" data-op-cmd="next">查看今日任务 ›</button>
              </div>
            </div>
          </footer>
        </div>
      </section>`;

    inst.rootEl = inst.container.querySelector('.ag10-op-root');
    if (pal.bg) inst.rootEl.style.setProperty('--op-bg', pal.bg);
    if (pal.bg2) inst.rootEl.style.setProperty('--op-bg2', pal.bg2);
    if (pal.accent) inst.rootEl.style.setProperty('--op-accent', pal.accent);
    if (pal.accent2) inst.rootEl.style.setProperty('--op-accent2', pal.accent2);

    inst.canvasEl = inst.rootEl.querySelector('.ag10-op-canvas');
    inst.ctx = inst.canvasEl.getContext('2d');
    inst.stageEl = inst.rootEl.querySelector('.ag10-op-stage');
    inst.progressEl = inst.rootEl.querySelector('.ag10-op-progress-fill');
    inst.counterEl = inst.rootEl.querySelector('.ag10-op-page-counter');
    inst.badgeEl = inst.rootEl.querySelector('[data-op-badge]');

    inst.rootEl.addEventListener('click', e => {
      const btn = e.target.closest('[data-op-cmd]');
      if (btn) {
        const cmd = btn.dataset.opCmd;
        if (cmd === 'pause') {
          if (inst.paused) API.resume(); else API.pause();
        } else if (cmd === 'quiet') {
          API.setQuiet(!inst.quiet);
        } else if (cmd === 'replay') {
          API.replay();
        } else if (cmd === 'skip') {
          API.skip();
        } else if (cmd === 'prev') {
          API.prevPage();
        } else if (cmd === 'next') {
          API.nextPage();
        }
        return;
      }
      if (e.target.closest('[data-op-badge]')) {
        if (inst.paused) API.resume();
        else if (inst.quiet) API.setQuiet(false);
      }
    });
  }

  // ==================== 公共 API (window.AG10Openings) ====================
  const API = {
    version: '1.0.0',

    setData(dataObj) {
      cachedData = dataObj;
      return cachedData;
    },

    async loadData(url) {
      return resolveData({ dataUrl: url });
    },

    getEpisode(episodeId) {
      const data = cachedData || global.AG10_OPENINGS_DATA;
      if (!data || !data.episodes) return null;
      const norm = normalizeEpisodeId(episodeId);
      return data.episodes.find(e => e.id === norm) || null;
    },

    listEpisodes() {
      const data = cachedData || global.AG10_OPENINGS_DATA;
      if (!data || !data.episodes) return [];
      return data.episodes.map(e => ({
        id: e.id,
        session: e.session,
        week: e.week,
        format: e.format,
        ticket: e.ticket,
        courseTitle: e.courseTitle,
        storyTitle: e.page1.title,
        themeId: e.themeId
      }));
    },

    getState() {
      return getStateObj(active);
    },

    async mount(container, episodeId, options) {
      const opts = options || {};
      const el = typeof container === 'string' ? document.querySelector(container) : container;
      if (!el) throw new Error('AG10Openings.mount: 找不到目标容器元素');

      destroyActive();

      const data = await resolveData(opts);
      const norm = normalizeEpisodeId(episodeId);
      const episode = data.episodes.find(e => e.id === norm) || data.episodes[0];
      const theme = (data.themes && data.themes[episode.themeId]) || null;

      const prefersReduced = typeof window !== 'undefined' &&
        window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      const inst = {
        container: el,
        episode,
        theme,
        options: opts,
        page: opts.initialPage === 2 ? 2 : 1,
        time: 0,
        paused: false,
        playing: opts.autoPlay !== false,
        quiet: typeof opts.quiet === 'boolean' ? opts.quiet : Boolean(prefersReduced),
        lastFrame: performance.now(),
        rafId: 0,
        cssW: 1280,
        cssH: 720
      };

      active = inst;
      buildDOM(inst);
      renderStageDOM(inst);
      resizeCanvas(inst);

      inst.onResize = () => resizeCanvas(inst);
      inst.onVisibility = () => { inst.lastFrame = performance.now(); };
      window.addEventListener('resize', inst.onResize);
      document.addEventListener('visibilitychange', inst.onVisibility);

      if (opts.bindKeyboard !== false) {
        inst.onKeyDown = e => {
          if (!active || active !== inst) return;
          if (e.ctrlKey || e.metaKey || e.altKey) return;
          const tag = e.target && e.target.tagName;
          if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
          if (e.key === 'F8') {
            e.preventDefault();
            if (!e.repeat) { if (inst.paused) API.resume(); else API.pause(); }
          } else if (e.key === 'F7') {
            e.preventDefault();
            if (!e.repeat) API.setQuiet(!inst.quiet);
          } else if (e.key === 'ArrowRight' || e.key === 'PageDown') {
            e.preventDefault();
            if (!e.repeat) API.nextPage();
          } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
            e.preventDefault();
            if (!e.repeat) API.prevPage();
          } else if ((e.key === 'r' || e.key === 'R') && !e.repeat) {
            API.replay();
          } else if ((e.key === 's' || e.key === 'S' || e.key === 'End') && !e.repeat) {
            API.skip();
          }
        };
        window.addEventListener('keydown', inst.onKeyDown);
      }

      inst.rafId = requestAnimationFrame(ts => tick(inst, ts));
      emitChange(inst);
      return getStateObj(inst);
    },

    play() {
      if (!active) return getStateObj(null);
      active.paused = false;
      active.playing = true;
      active.lastFrame = performance.now();
      syncControlsDOM(active);
      emitChange(active);
      return getStateObj(active);
    },

    pause() {
      if (!active) return getStateObj(null);
      active.paused = true;
      syncControlsDOM(active);
      emitChange(active);
      return getStateObj(active);
    },

    resume() {
      if (!active) return getStateObj(null);
      active.paused = false;
      active.playing = true;
      active.lastFrame = performance.now();
      syncControlsDOM(active);
      emitChange(active);
      return getStateObj(active);
    },

    setQuiet(flag) {
      if (!active) return getStateObj(null);
      if (active.paused) return getStateObj(active);
      active.quiet = Boolean(flag);
      if (active.quiet) {
        active.time = max(active.time, getDuration(active));
      }
      syncTimelineDOM(active);
      syncControlsDOM(active);
      drawBackdrop(active.ctx, active.cssW, active.cssH, active.episode, active.theme, active.time, active.page, active.quiet);
      emitChange(active);
      return getStateObj(active);
    },

    nextPage() {
      if (!active || active.paused) return getStateObj(active);
      if (active.page === 1) {
        active.page = 2;
        active.time = active.quiet ? getDuration(active) : 0;
        active.lastFrame = performance.now();
        playTone(587.3, 0.12, active.quiet);
        renderStageDOM(active);
        drawBackdrop(active.ctx, active.cssW, active.cssH, active.episode, active.theme, active.time, active.page, active.quiet);
        emitChange(active);
      } else {
        const inst = active;
        const detail = getStateObj(inst);
        if (inst.container) {
          inst.container.dispatchEvent(new CustomEvent('ag10opening:complete', { detail, bubbles: true }));
          inst.container.dispatchEvent(new CustomEvent('openingend', { detail, bubbles: true }));
        }
        if (inst.options && inst.options.onComplete) {
          try { inst.options.onComplete(detail); } catch (_) {}
        }
      }
      return getStateObj(active);
    },

    prevPage() {
      if (!active || active.paused) return getStateObj(active);
      if (active.page === 2) {
        active.page = 1;
        active.time = getDuration(active);
        active.lastFrame = performance.now();
        playTone(440, 0.1, active.quiet);
        renderStageDOM(active);
        drawBackdrop(active.ctx, active.cssW, active.cssH, active.episode, active.theme, active.time, active.page, active.quiet);
        emitChange(active);
      }
      return getStateObj(active);
    },

    replay() {
      if (!active || active.paused) return getStateObj(active);
      active.time = 0;
      active.playing = true;
      active.lastFrame = performance.now();
      syncTimelineDOM(active);
      syncControlsDOM(active);
      drawBackdrop(active.ctx, active.cssW, active.cssH, active.episode, active.theme, active.time, active.page, active.quiet);
      emitChange(active);
      return getStateObj(active);
    },

    skip() {
      if (!active || active.paused) return getStateObj(active);
      const inst = active;
      const dur = getDuration(inst);
      inst.time = dur;
      syncTimelineDOM(inst);
      syncControlsDOM(inst);
      drawBackdrop(inst.ctx, inst.cssW, inst.cssH, inst.episode, inst.theme, inst.time, inst.page, inst.quiet);
      const detail = Object.assign(getStateObj(inst), { skipped: true });
      if (inst.container) {
        inst.container.dispatchEvent(new CustomEvent('ag10opening:skip', { detail, bubbles: true }));
      }
      if (inst.options && inst.options.onSkip) {
        try { inst.options.onSkip(detail); } catch (_) {}
      }
      if (active && active === inst) {
        emitChange(active);
      }
      return detail;
    },

    destroy() {
      destroyActive();
    }
  };

  global.AG10Openings = API;
})(typeof globalThis !== 'undefined' ? globalThis : window);
