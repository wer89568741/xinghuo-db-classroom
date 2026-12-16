/**
 * AG10 全学期 24 课交互式 HTML/SVG/Canvas 视觉与知识讲解动画引擎
 * 归属：蜂群 F（art-director）
 * 零外部依赖 · 100% 离线可用 · 适配 1920x1080 / 1366x768 / 1024x768 无溢出
 * 公开接口：window.AG10Animation.mount(container, episodeId, options)
 */
(function (global) {
  'use strict';

  const STYLE_ID = 'ag10-anim-engine-styles';

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .ag10-anim-root {
        font-family: "Microsoft YaHei", "PingFang SC", "Segoe UI", system-ui, sans-serif;
        background: #0B1929;
        color: #F8FAFC;
        border-radius: 14px;
        border: 1px solid rgba(56, 189, 248, 0.22);
        overflow: hidden;
        display: flex;
        flex-direction: column;
        width: 100%;
        box-sizing: border-box;
        box-shadow: 0 14px 36px rgba(0, 0, 0, 0.35);
      }
      .ag10-anim-root * { box-sizing: border-box; }
      .ag10-anim-topbar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 12px 16px;
        background: linear-gradient(90deg, #10253E 0%, #163252 100%);
        border-bottom: 1px solid rgba(148, 163, 184, 0.2);
      }
      .ag10-anim-title-wrap { display: flex; align-items: center; gap: 10px; min-width: 0; }
      .ag10-anim-ep-badge {
        background: #285E9B;
        color: #FFFDF5;
        font-weight: 700;
        font-size: 13px;
        padding: 4px 10px;
        border-radius: 6px;
        letter-spacing: 0.5px;
        white-space: nowrap;
      }
      .ag10-anim-title {
        font-size: 16px;
        font-weight: 700;
        color: #FFFDF5;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .ag10-anim-subbadge {
        font-size: 12px;
        color: #93C5FD;
        background: rgba(59, 130, 246, 0.16);
        padding: 3px 8px;
        border-radius: 999px;
        white-space: nowrap;
      }
      .ag10-anim-tabs {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .ag10-anim-tab {
        appearance: none;
        border: 1px solid rgba(148, 163, 184, 0.28);
        background: rgba(15, 23, 42, 0.55);
        color: #CBD5E1;
        font-size: 13px;
        font-weight: 600;
        padding: 6px 12px;
        border-radius: 8px;
        cursor: pointer;
        transition: all 0.18s ease;
      }
      .ag10-anim-tab:hover { border-color: #38BDF8; color: #FFFFFF; }
      .ag10-anim-tab.active {
        background: #285E9B;
        border-color: #60A5FA;
        color: #FFFDF5;
        box-shadow: 0 0 0 2px rgba(96, 165, 250, 0.28);
      }
      .ag10-anim-controls {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .ag10-anim-btn {
        appearance: none;
        border: 1px solid rgba(148, 163, 184, 0.3);
        background: #1E293B;
        color: #F1F5F9;
        font-size: 13px;
        font-weight: 600;
        padding: 6px 11px;
        border-radius: 7px;
        cursor: pointer;
      }
      .ag10-anim-btn:hover { background: #334155; border-color: #93C5FD; }
      .ag10-anim-btn.primary { background: #0284C7; border-color: #38BDF8; }
      .ag10-anim-btn.primary:hover { background: #0369A1; }

      .ag10-anim-stage {
        position: relative;
        min-height: 460px;
        background: radial-gradient(circle at 20% 20%, #132A46 0%, #091524 100%);
        padding: 18px;
        display: flex;
        flex-direction: column;
        gap: 14px;
      }
      /* Cover scene */
      .ag10-cover-grid {
        display: grid;
        grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
        gap: 18px;
        align-items: stretch;
      }
      @media (max-width: 900px) {
        .ag10-cover-grid { grid-template-columns: 1fr; }
      }
      .ag10-cover-art-box {
        position: relative;
        border-radius: 12px;
        overflow: hidden;
        background: #0F172A;
        border: 1px solid rgba(148, 163, 184, 0.25);
        aspect-ratio: 16 / 9;
      }
      .ag10-cover-art-box img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }
      .ag10-cover-art-overlay {
        position: absolute;
        inset: 0;
        background: linear-gradient(180deg, rgba(9,21,36,0.12) 0%, rgba(9,21,36,0.08) 55%, rgba(9,21,36,0.82) 100%);
        pointer-events: none;
      }
      .ag10-cover-canvas-hud {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        pointer-events: none;
      }
      .ag10-cover-caption {
        position: absolute;
        left: 14px;
        right: 14px;
        bottom: 12px;
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: 10px;
      }
      .ag10-cover-story-title {
        font-size: 24px;
        font-weight: 800;
        color: #FFFDF5;
        text-shadow: 0 2px 10px rgba(0,0,0,0.7);
      }
      .ag10-cover-info {
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: 12px;
        background: rgba(15, 23, 42, 0.72);
        border: 1px solid rgba(148, 163, 184, 0.2);
        border-radius: 12px;
        padding: 16px;
      }
      .ag10-cover-meta-row {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .ag10-pill {
        font-size: 12px;
        font-weight: 600;
        padding: 4px 10px;
        border-radius: 999px;
        background: rgba(56, 189, 248, 0.14);
        border: 1px solid rgba(56, 189, 248, 0.35);
        color: #BAE6FD;
      }
      .ag10-pill.warn {
        background: rgba(245, 158, 11, 0.16);
        border-color: rgba(245, 158, 11, 0.45);
        color: #FDE68A;
      }
      .ag10-cover-desc {
        font-size: 15px;
        line-height: 1.65;
        color: #E2E8F0;
        margin: 0;
      }
      .ag10-role-strip {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .ag10-role-chip {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        padding: 4px 10px 4px 5px;
        border-radius: 999px;
        background: rgba(30, 41, 59, 0.9);
        border: 1px solid rgba(148, 163, 184, 0.28);
        font-size: 13px;
        color: #F1F5F9;
      }
      .ag10-role-chip img {
        width: 24px;
        height: 24px;
        border-radius: 50%;
        object-fit: cover;
        border: 1px solid rgba(255,255,255,0.35);
      }

      /* Incident & Knowledge Canvas Stage */
      .ag10-canvas-panel {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .ag10-scene-header {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .ag10-scene-h {
        font-size: 20px;
        font-weight: 800;
        color: #FFFDF5;
        margin: 0;
      }
      .ag10-alert-tag {
        font-family: Consolas, "Cascadia Code", monospace;
        font-size: 12px;
        font-weight: 700;
        padding: 4px 10px;
        border-radius: 6px;
        background: rgba(239, 68, 68, 0.18);
        border: 1px solid rgba(239, 68, 68, 0.55);
        color: #FCA5A5;
      }
      .ag10-alert-tag.ok {
        background: rgba(16, 185, 129, 0.18);
        border-color: rgba(16, 185, 129, 0.55);
        color: #6EE7B7;
      }
      .ag10-canvas-wrap {
        position: relative;
        width: 100%;
        height: 290px;
        border-radius: 12px;
        overflow: hidden;
        background: #071220;
        border: 1px solid rgba(56, 189, 248, 0.26);
      }
      .ag10-canvas-wrap canvas {
        width: 100%;
        height: 100%;
        display: block;
      }
      .ag10-metrics-row {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 10px;
      }
      @media (max-width: 720px) {
        .ag10-metrics-row { grid-template-columns: 1fr; }
      }
      .ag10-metric-card {
        background: rgba(15, 23, 42, 0.85);
        border: 1px solid rgba(148, 163, 184, 0.22);
        border-radius: 10px;
        padding: 10px 14px;
      }
      .ag10-metric-card.danger { border-left: 4px solid #EF4444; }
      .ag10-metric-card.warn { border-left: 4px solid #F59E0B; }
      .ag10-metric-card.ok { border-left: 4px solid #10B981; }
      .ag10-metric-card.neutral { border-left: 4px solid #38BDF8; }
      .ag10-metric-label { font-size: 12px; color: #94A3B8; margin-bottom: 4px; }
      .ag10-metric-val { font-size: 16px; font-weight: 700; color: #F8FAFC; }

      .ag10-steps-bar {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 10px;
      }
      @media (max-width: 780px) {
        .ag10-steps-bar { grid-template-columns: 1fr; }
      }
      .ag10-step-btn {
        text-align: left;
        background: rgba(15, 23, 42, 0.78);
        border: 1px solid rgba(148, 163, 184, 0.24);
        border-radius: 10px;
        padding: 10px 12px;
        color: #CBD5E1;
        cursor: pointer;
        font-size: 13px;
        line-height: 1.5;
        transition: all 0.16s ease;
      }
      .ag10-step-btn:hover { border-color: #38BDF8; color: #FFFFFF; }
      .ag10-step-btn.active {
        background: rgba(40, 94, 155, 0.35);
        border-color: #60A5FA;
        color: #FFFDF5;
      }
      .ag10-step-num {
        display: inline-block;
        font-size: 11px;
        font-weight: 700;
        padding: 2px 7px;
        border-radius: 4px;
        background: #285E9B;
        color: #FFFDF5;
        margin-bottom: 4px;
      }

      /* Delivery scene */
      .ag10-delivery-grid {
        display: grid;
        grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
        gap: 16px;
        align-items: stretch;
      }
      @media (max-width: 820px) {
        .ag10-delivery-grid { grid-template-columns: 1fr; }
      }
      .ag10-delivery-card {
        background: rgba(15, 23, 42, 0.8);
        border: 1px solid rgba(16, 185, 129, 0.38);
        border-radius: 12px;
        padding: 18px;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .ag10-foreshadow-card {
        background: linear-gradient(135deg, rgba(40, 94, 155, 0.28) 0%, rgba(15, 23, 42, 0.92) 100%);
        border: 1px solid rgba(255, 179, 91, 0.45);
        border-radius: 12px;
        padding: 18px;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: 14px;
      }
      .ag10-outcome-list {
        list-style: none;
        padding: 0;
        margin: 0;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .ag10-outcome-list li {
        font-size: 15px;
        line-height: 1.5;
        color: #E2E8F0;
        display: flex;
        align-items: flex-start;
        gap: 8px;
      }
      .ag10-check-icon { color: #10B981; font-weight: 800; }
      .ag10-status-footer {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 8px 16px;
        background: #071220;
        border-top: 1px solid rgba(148, 163, 184, 0.16);
        font-size: 12px;
        color: #94A3B8;
      }
    `;
    document.head.appendChild(style);
  }

  function resolvePath(relPath, basePrefix) {
    if (!relPath) return '';
    if (!basePrefix) return relPath;
    if (/^(https?:|data:|\/)/.test(relPath)) return relPath;
    return basePrefix + relPath;
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function drawGridBg(ctx, W, H, t) {
    ctx.fillStyle = '#071220';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
    ctx.lineWidth = 1;
    const step = 36;
    const ox = (t * 14) % step;
    for (let x = ox; x < W; x += step) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 0; y < H; y += step) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
  }

  function drawCoverHud(ctx, W, H, ep, t) {
    ctx.clearRect(0, 0, W, H);
    // Subtle corner scanner brackets & live data pulse bar (never blurs/zooms the art)
    ctx.strokeStyle = ep.accent || '#FFB35B';
    ctx.lineWidth = 2;
    const m = 14, len = 22;
    // Top-left
    ctx.beginPath(); ctx.moveTo(m, m + len); ctx.lineTo(m, m); ctx.lineTo(m + len, m); ctx.stroke();
    // Top-right
    ctx.beginPath(); ctx.moveTo(W - m - len, m); ctx.lineTo(W - m, m); ctx.lineTo(W - m, m + len); ctx.stroke();
    // Animated telemetry pulse strip at top-right
    const bars = 12;
    for (let i = 0; i < bars; i++) {
      const h = 4 + Math.abs(Math.sin(t * 2.4 + i * 0.55)) * 14;
      ctx.fillStyle = i % 3 === 0 ? (ep.accent || '#FFB35B') : 'rgba(56, 189, 248, 0.75)';
      ctx.fillRect(W - 26 - i * 7, 22 + (18 - h), 4, h);
    }
  }

  function drawIncidentCanvas(ctx, W, H, ep, t, stepIdx) {
    drawGridBg(ctx, W, H, t);
    const nodes = ep.incident.nodes || [];
    const n = nodes.length || 4;
    const padX = 52;
    const usableW = W - padX * 2;
    const boxW = Math.min(185, (usableW - (n - 1) * 28) / n);
    const boxH = 74;
    const cy = H * 0.48;

    // Animated connecting pipes & fault packets
    for (let i = 0; i < n - 1; i++) {
      const x1 = padX + i * ((usableW - boxW) / Math.max(1, n - 1)) + boxW;
      const x2 = padX + (i + 1) * ((usableW - boxW) / Math.max(1, n - 1));
      ctx.strokeStyle = i === n - 2 ? 'rgba(239, 68, 68, 0.7)' : 'rgba(56, 189, 248, 0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x1, cy); ctx.lineTo(x2, cy); ctx.stroke();

      // Moving data packet along pipe
      const p = (t * 0.65 + i * 0.25) % 1;
      const px = x1 + (x2 - x1) * p;
      ctx.fillStyle = i === n - 2 ? '#EF4444' : '#FFB35B';
      ctx.beginPath(); ctx.arc(px, cy, 5.5, 0, Math.PI * 2); ctx.fill();
    }

    // Draw nodes
    for (let i = 0; i < n; i++) {
      const x = padX + i * ((usableW - boxW) / Math.max(1, n - 1));
      const y = cy - boxH / 2;
      const isDanger = i === n - 1 || (ep.id === 'E08' && i === 1);
      const isHighlight = i === (stepIdx % n);
      const pulse = isDanger ? (0.5 + 0.5 * Math.sin(t * 5)) : 0;

      if (isDanger) {
        ctx.strokeStyle = `rgba(239, 68, 68, ${0.25 + pulse * 0.55})`;
        ctx.lineWidth = 6;
        drawRoundedRect(ctx, x - 4, y - 4, boxW + 8, boxH + 8, 13);
        ctx.stroke();
      }

      ctx.fillStyle = isDanger ? 'rgba(127, 29, 29, 0.85)' : (isHighlight ? 'rgba(40, 94, 155, 0.9)' : 'rgba(15, 23, 42, 0.92)');
      ctx.strokeStyle = isDanger ? '#EF4444' : (isHighlight ? '#FFB35B' : '#38BDF8');
      ctx.lineWidth = isHighlight ? 2.5 : 1.6;
      drawRoundedRect(ctx, x, y, boxW, boxH, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isDanger ? '#FCA5A5' : '#93C5FD';
      ctx.font = '700 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`NODE 0${i + 1}`, x + boxW / 2, y + 20);

      ctx.fillStyle = '#F8FAFC';
      ctx.font = '700 13px "Microsoft YaHei", sans-serif';
      const label = nodes[i] || '';
      if (label.length > 12) {
        ctx.fillText(label.slice(0, 12), x + boxW / 2, y + 42);
        ctx.fillText(label.slice(12, 24), x + boxW / 2, y + 60);
      } else {
        ctx.fillText(label, x + boxW / 2, y + 48);
      }
    }

    // Top status ticker
    ctx.fillStyle = 'rgba(239, 68, 68, 0.9)';
    ctx.font = '700 12px Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`● LIVE INCIDENT TRACE · ${ep.id} · ${ep.incident.alertCode}`, 18, 24);
  }

  function drawKnowledgeCanvas(ctx, W, H, ep, t, stepIdx) {
    drawGridBg(ctx, W, H, t);
    const v = ep.vizType;

    // Header label
    ctx.fillStyle = '#38BDF8';
    ctx.font = '700 12px Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`▶ KNOWLEDGE ENGINE · ${ep.id} · STEP ${stepIdx + 1}/3 · ${ep.knowledge.concept.slice(0, 42)}`, 18, 24);

    if (v === 'constraint_gate') {
      // Articulated mechanical gate (E09)
      const gateX = W * 0.52;
      const isBad = stepIdx === 0 || (stepIdx === 1 && Math.floor(t * 0.6) % 2 === 0);
      const valText = stepIdx === 2 ? 'Customer: C999 → 拒绝!' : (isBad ? 'Stock = -5 → CHECK 拦截!' : 'Stock = 8 → 合法放行 ✓');
      const gateAngle = isBad ? 0 : -Math.PI / 2.4;

      // Track
      ctx.strokeStyle = 'rgba(148,163,184,0.35)';
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(60, H * 0.55); ctx.lineTo(W - 60, H * 0.55); ctx.stroke();

      // Moving packet
      const p = (t * 0.55) % 1;
      const maxX = isBad ? gateX - 34 : W - 110;
      const px = 70 + p * (maxX - 70);
      ctx.fillStyle = isBad ? '#EF4444' : '#10B981';
      drawRoundedRect(ctx, px - 38, H * 0.55 - 22, 76, 44, 8);
      ctx.fill();
      ctx.fillStyle = '#FFF';
      ctx.font = '700 13px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(stepIdx === 2 ? 'C999' : (isBad ? '-5 箱' : '+8 箱'), px, H * 0.55 + 5);

      // Articulated gate pivot & swinging arm
      ctx.save();
      ctx.translate(gateX, H * 0.55 - 55);
      ctx.fillStyle = '#FFB35B';
      ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill();
      ctx.rotate(gateAngle);
      ctx.strokeStyle = isBad ? '#EF4444' : '#10B981';
      ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 110); ctx.stroke();
      ctx.restore();

      // Target DB vault
      ctx.fillStyle = 'rgba(40,94,155,0.85)';
      ctx.strokeStyle = '#60A5FA';
      ctx.lineWidth = 2;
      drawRoundedRect(ctx, W - 150, H * 0.55 - 45, 118, 90, 10);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#FFFDF5';
      ctx.font = '700 14px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Product 表', W - 91, H * 0.55 - 8);
      ctx.fillStyle = '#6EE7B7';
      ctx.fillText('Stock = 5', W - 91, H * 0.55 + 18);

      ctx.fillStyle = isBad ? '#FCA5A5' : '#6EE7B7';
      ctx.font = '700 15px "Microsoft YaHei", sans-serif';
      ctx.fillText(valText, W * 0.5, H - 24);
      return;
    }

    if (v === 'btree_index_race') {
      // E18: Full scan vs B+ tree 3-hop beam
      const topY = 78;
      ctx.fillStyle = '#FCA5A5';
      ctx.font = '700 13px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('全表扫描 O(N)：逐页扫描 1,200 页...', 30, topY - 12);
      const cols = 18;
      const scanPos = Math.floor((t * 7) % cols);
      for (let i = 0; i < cols; i++) {
        const bx = 30 + i * ((W - 60) / cols);
        ctx.fillStyle = i === scanPos ? '#EF4444' : (i < scanPos ? 'rgba(239,68,68,0.28)' : 'rgba(30,41,59,0.9)');
        ctx.strokeStyle = 'rgba(148,163,184,0.3)';
        ctx.fillRect(bx, topY, (W - 60) / cols - 4, 28);
        ctx.strokeRect(bx, topY, (W - 60) / cols - 4, 28);
      }

      // B+ Tree
      const root = { x: W * 0.5, y: 155 };
      const b1 = { x: W * 0.3, y: 205 }, b2 = { x: W * 0.7, y: 205 };
      const leaves = [W * 0.2, W * 0.4, W * 0.6, W * 0.8];
      const activeLeaf = 2;
      const hopPhase = Math.floor(t * 2) % 3;

      ctx.strokeStyle = 'rgba(56,189,248,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(root.x, root.y); ctx.lineTo(b1.x, b1.y); ctx.moveTo(root.x, root.y); ctx.lineTo(b2.x, b2.y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(b1.x, b1.y); ctx.lineTo(leaves[0], 252); ctx.moveTo(b1.x, b1.y); ctx.lineTo(leaves[1], 252); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(b2.x, b2.y); ctx.lineTo(leaves[2], 252); ctx.moveTo(b2.x, b2.y); ctx.lineTo(leaves[3], 252); ctx.stroke();

      // Highlighted 3-hop path
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(root.x, root.y);
      if (hopPhase >= 1) ctx.lineTo(b2.x, b2.y);
      if (hopPhase >= 2) ctx.lineTo(leaves[activeLeaf], 252);
      ctx.stroke();

      const drawNode = (x, y, txt, active) => {
        ctx.fillStyle = active ? '#059669' : '#1E293B';
        ctx.strokeStyle = active ? '#6EE7B7' : '#38BDF8';
        drawRoundedRect(ctx, x - 44, y - 14, 88, 28, 6);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#FFF';
        ctx.font = '700 12px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(txt, x, y + 4);
      };
      drawNode(root.x, root.y, 'Root', hopPhase >= 0);
      drawNode(b1.x, b1.y, 'Branch L', false);
      drawNode(b2.x, b2.y, 'Branch R', hopPhase >= 1);
      leaves.forEach((lx, idx) => drawNode(lx, 252, `Leaf ${idx + 1}`, idx === activeLeaf && hopPhase >= 2));

      ctx.fillStyle = '#6EE7B7';
      ctx.font = '700 13px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('B+ 树索引查找 O(log N)：3 跳直达目标数据页！', 30, 140);
      return;
    }

    if (v === 'concurrency_race') {
      // E23: T1 / T2 dual-session race & UPDLOCK barrier
      const locked = stepIdx >= 2;
      const lane1Y = 92, lane2Y = 185;
      const lockX = W * 0.56;

      [ { y: lane1Y, name: '会话 T1 (买家甲)', col: '#38BDF8' }, { y: lane2Y, name: '会话 T2 (买家乙)', col: '#FFB35B' } ].forEach((ln) => {
        ctx.fillStyle = ln.col;
        ctx.font = '700 13px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(ln.name, 26, ln.y - 16);
        ctx.strokeStyle = 'rgba(148,163,184,0.35)';
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(26, ln.y); ctx.lineTo(W - 150, ln.y); ctx.stroke();
      });

      const p = (t * 0.45) % 1;
      const t1X = 36 + p * (W - 210);
      const t2RawX = 36 + ((p + 0.08) % 1) * (W - 210);
      const t2X = (locked && t1X < W - 210) ? Math.min(t2RawX, lockX - 24) : t2RawX;

      if (locked) {
        ctx.strokeStyle = '#10B981';
        ctx.lineWidth = 5;
        ctx.setLineDash([6, 4]);
        ctx.beginPath(); ctx.moveTo(lockX, lane2Y - 30); ctx.lineTo(lockX, lane2Y + 30); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#6EE7B7';
        ctx.font = '700 12px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('UPDLOCK 阻塞等待', lockX, lane2Y - 36);
      }

      // Moving cursors
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath(); ctx.arc(t1X, lane1Y, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = locked ? '#F59E0B' : '#EF4444';
      ctx.beginPath(); ctx.arc(t2X, lane2Y, 11, 0, Math.PI * 2); ctx.fill();

      // Right box: Last Box + 4->5 Orders
      ctx.fillStyle = locked ? 'rgba(6, 78, 59, 0.85)' : 'rgba(127, 29, 29, 0.85)';
      ctx.strokeStyle = locked ? '#10B981' : '#EF4444';
      ctx.lineWidth = 2;
      drawRoundedRect(ctx, W - 135, 65, 118, 150, 10);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#FFF';
      ctx.font = '700 13px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('最后一箱库存', W - 76, 98);
      ctx.font = '800 18px Consolas, monospace';
      ctx.fillStyle = locked ? '#6EE7B7' : '#FCA5A5';
      ctx.fillText(locked ? '0 (零超卖)' : '-1 (超卖!)', W - 76, 132);
      ctx.font = '600 12px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#E2E8F0';
      ctx.fillText('基准: 5箱 / 4笔', W - 76, 168);
      ctx.fillText(stepIdx === 1 ? '幻读: 4笔→5笔' : 'ACID 守护', W - 76, 192);
      return;
    }

    if (v === 'backup_pit_recovery') {
      // E24: 4-table backup chain & STOPAT timeline
      const y = 132;
      const pts = [
        { x: W * 0.12, lbl: 'Full.bak', sub: 'NORECOVERY', col: '#3B82F6' },
        { x: W * 0.34, lbl: 'Diff.bak', sub: 'NORECOVERY', col: '#06B6D4' },
        { x: W * 0.56, lbl: 'Log1.trn', sub: 'NORECOVERY', col: '#10B981' },
        { x: W * 0.76, lbl: '误删事故点', sub: 'DELETE!', col: '#EF4444' },
        { x: W * 0.89, lbl: 'Log2 尾日志', sub: 'RECOVERY', col: '#F59E0B' }
      ];
      ctx.strokeStyle = 'rgba(148,163,184,0.4)';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(pts[0].x, y); ctx.lineTo(pts[4].x, y); ctx.stroke();

      // Animated recovery beam stopping strictly BEFORE delete point
      const stopX = pts[3].x - 26;
      const p = (t * 0.38) % 1;
      const curX = pts[0].x + p * (stopX - pts[0].x);
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(pts[0].x, y); ctx.lineTo(curX, y); ctx.stroke();

      pts.forEach((pt) => {
        ctx.fillStyle = pt.col;
        ctx.beginPath(); ctx.arc(pt.x, y, 12, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#FFFDF5';
        ctx.font = '700 13px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(pt.lbl, pt.x, y - 24);
        ctx.fillStyle = '#CBD5E1';
        ctx.font = '600 11px Consolas, monospace';
        ctx.fillText(pt.sub, pt.x, y + 32);
      });

      // STOPAT marker
      ctx.strokeStyle = '#FFB35B';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(stopX, y - 48); ctx.lineTo(stopX, y + 48); ctx.stroke();
      ctx.fillStyle = '#FFB35B';
      ctx.font = '700 12px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('▲ STOPAT 精准止损', stopX, y + 66);

      // 4-table badges
      const t4 = ['Product', 'Customer', 'Orders', 'OrderItem'];
      t4.forEach((name, i) => {
        const bx = W * 0.16 + i * (W * 0.18);
        ctx.fillStyle = 'rgba(40, 94, 155, 0.55)';
        ctx.strokeStyle = '#60A5FA';
        drawRoundedRect(ctx, bx, H - 52, 118, 30, 6);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#FFF';
        ctx.font = '700 12px Consolas, monospace';
        ctx.fillText(name, bx + 59, H - 33);
      });
      return;
    }

    if (v === 'join_denominator') {
      // E17: 3 coops 100 / 200 / 0 animated bar & denominator comparison
      const coops = ep.knowledge.demoData.coops;
      const isLeft = stepIdx >= 1;
      const isZeroAll = stepIdx === 2;
      const baseY = 215;
      coops.forEach((c, idx) => {
        const val = isZeroAll ? 0 : c.amt;
        const bx = 68 + idx * 145;
        const h = (val / 200) * 115;
        const dropped = !isLeft && val === 0;
        ctx.fillStyle = dropped ? 'rgba(239,68,68,0.2)' : (val === 0 ? '#F59E0B' : '#38BDF8');
        ctx.strokeStyle = dropped ? '#EF4444' : '#93C5FD';
        ctx.lineWidth = 2;
        const drawH = Math.max(14, h * (0.65 + 0.35 * Math.min(1, (t % 3) * 0.7)));
        drawRoundedRect(ctx, bx, baseY - drawH, 86, drawH, 6);
        ctx.fill(); ctx.stroke();

        ctx.fillStyle = '#FFF';
        ctx.font = '700 13px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(c.name, bx + 43, baseY + 22);
        ctx.fillStyle = dropped ? '#FCA5A5' : '#FDE68A';
        ctx.fillText(dropped ? '被吞掉!' : `${val} 元`, bx + 43, baseY - drawH - 10);
      });

      // Right calculation card
      const cx = W - 260;
      ctx.fillStyle = 'rgba(15,23,42,0.92)';
      ctx.strokeStyle = isZeroAll ? '#F59E0B' : (isLeft ? '#10B981' : '#EF4444');
      ctx.lineWidth = 2;
      drawRoundedRect(ctx, cx, 64, 236, 175, 10);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#FFFDF5';
      ctx.font = '700 14px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(isZeroAll ? '极端边界：三社全 0' : (isLeft ? 'LEFT JOIN + ON 过滤' : 'INNER / WHERE 陷阱'), cx + 16, 98);
      ctx.font = '700 16px Consolas, monospace';
      ctx.fillStyle = isZeroAll ? '#FDE68A' : (isLeft ? '#6EE7B7' : '#FCA5A5');
      ctx.fillText(isZeroAll ? '分母 = 0 (严禁替1!)' : (isLeft ? '(100+200+0)/3 = 100' : '(100+200)/2 = 150'), cx + 16, 142);
      ctx.font = '600 12px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#CBD5E1';
      ctx.fillText(isZeroAll ? '无符合条件记录 (0/0)' : (isLeft ? '山南合作社(C)完整保留' : '山南合作社(C)从报表消失'), cx + 16, 184);
      return;
    }

    // Universal rich multi-stage data-flow & articulated state visualizer for remaining specialized vizTypes
    const steps = ep.knowledge.steps || [];
    const stages = (ep.knowledge.demoData && (ep.knowledge.demoData.stages || ep.knowledge.demoData.tables7 || ep.knowledge.demoData.levels || ep.knowledge.demoData.entities || ep.knowledge.demoData.layers || ep.knowledge.demoData.ops || ep.knowledge.demoData.dbs)) || ep.incident.nodes;
    const count = Math.min(6, stages.length);
    const padX = 36;
    const gap = 16;
    const w = (W - padX * 2 - gap * (count - 1)) / count;
    const y = 98;
    const h = 88;
    const activeIdx = Math.floor(t * 1.1) % count;

    for (let i = 0; i < count; i++) {
      const x = padX + i * (w + gap);
      const isCur = i === activeIdx || i === stepIdx;
      ctx.fillStyle = isCur ? 'rgba(40, 94, 155, 0.9)' : 'rgba(15, 23, 42, 0.9)';
      ctx.strokeStyle = isCur ? '#FFB35B' : '#38BDF8';
      ctx.lineWidth = isCur ? 2.5 : 1.5;
      drawRoundedRect(ctx, x, y, w, h, 10);
      ctx.fill(); ctx.stroke();

      if (i < count - 1) {
        const ax1 = x + w, ax2 = x + w + gap;
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(ax1, y + h / 2); ctx.lineTo(ax2, y + h / 2); ctx.stroke();
        const dotX = ax1 + ((t * 40) % gap);
        ctx.fillStyle = '#FFB35B';
        ctx.beginPath(); ctx.arc(dotX, y + h / 2, 3.5, 0, Math.PI * 2); ctx.fill();
      }

      ctx.fillStyle = '#93C5FD';
      ctx.font = '700 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`STAGE ${i + 1}`, x + w / 2, y + 22);
      ctx.fillStyle = '#FFFDF5';
      ctx.font = '700 13px "Microsoft YaHei", sans-serif';
      const lbl = String(stages[i]);
      ctx.fillText(lbl.length > 11 ? lbl.slice(0, 11) : lbl, x + w / 2, y + 54);
    }

    // Active teaching caption bar
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.strokeStyle = 'rgba(255, 179, 91, 0.5)';
    ctx.lineWidth = 1.5;
    drawRoundedRect(ctx, 36, 212, W - 72, 54, 10);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#FDE68A';
    ctx.font = '700 14px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    const caption = steps[stepIdx] || ep.knowledge.concept;
    ctx.fillText(`● 当前演示要点：${caption.slice(0, 56)}`, 52, 244);
  }

  function mount(container, episodeId, options) {
    injectStyles();
    const data = global.AG10_ANIMATION_DATA;
    if (!data) throw new Error('AG10_ANIMATION_DATA 未加载，请先引入 scenes-data.js');

    const ep = data.episodes.find(e => e.id === episodeId) || data.episodes[0];
    const opts = Object.assign({ initialScene: 'cover', assetPrefix: '', autoplay: true }, options || {});
    let currentScene = opts.initialScene;
    let playing = opts.autoplay;
    let stepIdx = 0;
    let rafId = null;
    let startTs = performance.now();
    let elapsed = 0;
    let lastTs = startTs;

    container.innerHTML = '';
    const root = document.createElement('div');
    root.className = 'ag10-anim-root';
    root.setAttribute('data-episode', ep.id);

    const topbar = document.createElement('div');
    topbar.className = 'ag10-anim-topbar';
    topbar.innerHTML = `
      <div class="ag10-anim-title-wrap">
        <span class="ag10-anim-ep-badge">${ep.id} · ${ep.ticket}</span>
        <span class="ag10-anim-title">《${ep.storyTitle}》${ep.title}</span>
        <span class="ag10-anim-subbadge">${ep.room} · ${ep.stageName}</span>
      </div>
      <div class="ag10-anim-tabs" role="tablist">
        <button class="ag10-anim-tab" data-scene="cover">1. 专属封面</button>
        <button class="ag10-anim-tab" data-scene="incident">2. 业务事故</button>
        <button class="ag10-anim-tab" data-scene="knowledge">3. 知识动态演示</button>
        <button class="ag10-anim-tab" data-scene="delivery">4. 交付与伏笔</button>
      </div>
      <div class="ag10-anim-controls">
        <button class="ag10-anim-btn primary" data-act="toggle">⏸ 暂停</button>
        <button class="ag10-anim-btn" data-act="step">⏭ 单步</button>
        <button class="ag10-anim-btn" data-act="reset">↺ 重置</button>
      </div>
    `;

    const stage = document.createElement('div');
    stage.className = 'ag10-anim-stage';

    const footer = document.createElement('div');
    footer.className = 'ag10-anim-status-footer ag10-status-footer';
    footer.innerHTML = `
      <span>画风规范：正常比例现代都市国漫原画 + 实时 SVG/Canvas 数据动效（非静态缩放冒充）</span>
      <span data-role="clock">状态：播放中 · 第 1/3 步</span>
    `;

    root.appendChild(topbar);
    root.appendChild(stage);
    root.appendChild(footer);
    container.appendChild(root);

    let activeCanvas = null;

    function updateFooter() {
      const clock = footer.querySelector('[data-role="clock"]');
      if (clock) {
        clock.textContent = `状态：${playing ? '播放中' : '已暂停(F8可冻结)'} · 当前场景：${currentScene} · 第 ${stepIdx + 1}/3 步`;
      }
      const toggleBtn = topbar.querySelector('[data-act="toggle"]');
      if (toggleBtn) toggleBtn.textContent = playing ? '⏸ 暂停' : '▶ 播放';
    }

    function renderSceneDom() {
      topbar.querySelectorAll('.ag10-anim-tab').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.scene === currentScene);
      });
      activeCanvas = null;

      if (currentScene === 'cover') {
        const artSrc = resolvePath(ep.artwork, opts.assetPrefix);
        const fallbackSrc = resolvePath(ep.fallbackArt, opts.assetPrefix);
        const roleChips = ep.roles.map(rid => {
          const r = data.roles[rid];
          if (!r) return '';
          const av = resolvePath(r.avatar, opts.assetPrefix);
          return `<span class="ag10-role-chip"><img src="${av}" alt="${r.name}" onerror="this.style.display='none'"/><span>${r.name} · ${r.role}</span></span>`;
        }).join('');
        const e24Note = ep.luLeaveStrict
          ? `<span class="ag10-pill warn">☕ E24 休假约定：陆工空工位 + 深蓝保温杯 + 黄色便签（开场零出镜）</span>`
          : '';

        stage.innerHTML = `
          <div class="ag10-cover-grid">
            <div class="ag10-cover-art-box">
              <img src="${artSrc}" alt="${ep.id} ${ep.storyTitle}" onerror="if(this.dataset.fb!=='1'){this.dataset.fb='1';this.src='${fallbackSrc}';}"/>
              <div class="ag10-cover-art-overlay"></div>
              <canvas class="ag10-cover-canvas-hud" width="800" height="450"></canvas>
              <div class="ag10-cover-caption">
                <div>
                  <div style="font-size:12px;color:#FFB35B;font-weight:700;letter-spacing:1px;">${ep.id} · ${ep.ticket} · 湘农鲜达研发一组</div>
                  <div class="ag10-cover-story-title">《${ep.storyTitle}》</div>
                </div>
              </div>
            </div>
            <div class="ag10-cover-info">
              <div class="ag10-cover-meta-row">
                <span class="ag10-pill">${ep.stageName}</span>
                <span class="ag10-pill">建议场地：${ep.room}</span>
                <span class="ag10-pill">可视化引擎：${ep.vizType}</span>
                ${e24Note}
              </div>
              <p class="ag10-cover-desc"><strong>本课核心：</strong>${ep.subtitle}</p>
              <p class="ag10-cover-desc" style="color:#CBD5E1;font-size:14px;"><strong>当天事件：</strong>${ep.incident.summary}</p>
              <div>
                <div style="font-size:12px;color:#94A3B8;margin-bottom:8px;">本课出镜角色（严格锁定定稿外观）</div>
                <div class="ag10-role-strip">${roleChips}</div>
              </div>
            </div>
          </div>
        `;
        activeCanvas = stage.querySelector('canvas');
      } else if (currentScene === 'incident') {
        const metricsHtml = ep.incident.metrics.map(m => `
          <div class="ag10-metric-card ${m.status}">
            <div class="ag10-metric-label">${m.label}</div>
            <div class="ag10-metric-val">${m.value}</div>
          </div>
        `).join('');
        stage.innerHTML = `
          <div class="ag10-canvas-panel">
            <div class="ag10-scene-header">
              <h3 class="ag10-scene-h">⚠ 业务事故现场：${ep.incident.headline}</h3>
              <span class="ag10-alert-tag">${ep.incident.alertCode}</span>
            </div>
            <div class="ag10-canvas-wrap">
              <canvas width="960" height="290"></canvas>
            </div>
            <div class="ag10-metrics-row">${metricsHtml}</div>
          </div>
        `;
        activeCanvas = stage.querySelector('canvas');
      } else if (currentScene === 'knowledge') {
        const stepsHtml = ep.knowledge.steps.map((st, idx) => `
          <button class="ag10-step-btn ${idx === stepIdx ? 'active' : ''}" data-step="${idx}">
            <div class="ag10-step-num">STEP 0${idx + 1}</div>
            <div>${st}</div>
          </button>
        `).join('');
        stage.innerHTML = `
          <div class="ag10-canvas-panel">
            <div class="ag10-scene-header">
              <h3 class="ag10-scene-h">⚙ 知识动态演示：${ep.knowledge.title}</h3>
              <span class="ag10-alert-tag ok">${ep.vizType}</span>
            </div>
            <div class="ag10-canvas-wrap">
              <canvas width="960" height="290"></canvas>
            </div>
            <div class="ag10-steps-bar">${stepsHtml}</div>
          </div>
        `;
        activeCanvas = stage.querySelector('canvas');
        stage.querySelectorAll('.ag10-step-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            stepIdx = Number(btn.dataset.step) || 0;
            stage.querySelectorAll('.ag10-step-btn').forEach((b, i) => b.classList.toggle('active', i === stepIdx));
            updateFooter();
            drawOnce();
          });
        });
      } else if (currentScene === 'delivery') {
        const outcomesHtml = ep.delivery.outcomes.map(o => `<li><span class="ag10-check-icon">✓</span><span>${o}</span></li>`).join('');
        const e24CallHtml = ep.luLeaveStrict
          ? `<div style="padding:10px 12px;border-radius:8px;background:rgba(16,185,129,0.16);border:1px solid rgba(16,185,129,0.45);font-size:13px;color:#A7F3D0;">📞 终幕来电（纯通话条）：陆工休假电话接入——“四表恢复和最小权限都过关了，今天你们可以自己关灯锁门了。”</div>`
          : '';
        stage.innerHTML = `
          <div class="ag10-delivery-grid">
            <div class="ag10-delivery-card">
              <div style="display:flex;align-items:center;gap:12px;">
                <svg width="46" height="46" viewBox="0 0 48 48">
                  <circle cx="24" cy="24" r="20" fill="rgba(16,185,129,0.16)" stroke="#10B981" stroke-width="3"/>
                  <path d="M15 24.5 L21.5 31 L34 17.5" fill="none" stroke="#6EE7B7" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
                <div>
                  <div style="font-size:12px;color:#6EE7B7;font-weight:700;">DELIVERY ACCEPTED · ${ep.ticket}</div>
                  <div style="font-size:19px;font-weight:800;color:#FFFDF5;">${ep.delivery.badge}</div>
                </div>
              </div>
              <ul class="ag10-outcome-list">${outcomesHtml}</ul>
              ${e24CallHtml}
            </div>
            <div class="ag10-foreshadow-card">
              <div>
                <div style="font-size:12px;color:#FFB35B;font-weight:700;letter-spacing:1px;margin-bottom:8px;">NEXT EPISODE HOOK · 伏笔预告</div>
                <p style="font-size:16px;line-height:1.7;color:#FFFDF5;margin:0;">${ep.delivery.foreshadow}</p>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:center;border-top:1px solid rgba(255,255,255,0.12);padding-top:12px;font-size:13px;color:#CBD5E1;">
                <span>星火数科 · 湘农鲜达项目组</span>
                <span>${ep.id} / E24</span>
              </div>
            </div>
          </div>
        `;
      }
      updateFooter();
      drawOnce();
    }

    function drawOnce() {
      if (!activeCanvas) return;
      const ctx = activeCanvas.getContext('2d');
      if (!ctx) return;
      const W = activeCanvas.width;
      const H = activeCanvas.height;
      if (currentScene === 'cover') drawCoverHud(ctx, W, H, ep, elapsed);
      else if (currentScene === 'incident') drawIncidentCanvas(ctx, W, H, ep, elapsed, stepIdx);
      else if (currentScene === 'knowledge') drawKnowledgeCanvas(ctx, W, H, ep, elapsed, stepIdx);
    }

    function tick(now) {
      if (playing) {
        elapsed += (now - lastTs) / 1000;
        drawOnce();
      }
      lastTs = now;
      rafId = global.requestAnimationFrame(tick);
    }

    topbar.querySelectorAll('.ag10-anim-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        currentScene = btn.dataset.scene;
        renderSceneDom();
      });
    });

    topbar.querySelector('[data-act="toggle"]').addEventListener('click', () => {
      playing = !playing;
      lastTs = performance.now();
      updateFooter();
    });

    topbar.querySelector('[data-act="step"]').addEventListener('click', () => {
      stepIdx = (stepIdx + 1) % 3;
      if (currentScene === 'knowledge') {
        stage.querySelectorAll('.ag10-step-btn').forEach((b, i) => b.classList.toggle('active', i === stepIdx));
      }
      elapsed += 0.6;
      updateFooter();
      drawOnce();
    });

    topbar.querySelector('[data-act="reset"]').addEventListener('click', () => {
      elapsed = 0;
      stepIdx = 0;
      playing = true;
      lastTs = performance.now();
      renderSceneDom();
    });

    renderSceneDom();
    rafId = global.requestAnimationFrame(tick);

    return {
      setScene(sceneKey) { currentScene = sceneKey; renderSceneDom(); },
      play() { playing = true; lastTs = performance.now(); updateFooter(); },
      pause() { playing = false; updateFooter(); },
      togglePlay() { playing = !playing; lastTs = performance.now(); updateFooter(); },
      step() { stepIdx = (stepIdx + 1) % 3; elapsed += 0.6; renderSceneDom(); },
      reset() { elapsed = 0; stepIdx = 0; playing = true; renderSceneDom(); },
      getState() { return { episodeId: ep.id, scene: currentScene, playing, stepIdx }; },
      destroy() { if (rafId) global.cancelAnimationFrame(rafId); container.innerHTML = ''; }
    };
  }

  global.AG10Animation = {
    version: '1.0.0',
    mount,
    getEpisode(id) { return global.AG10_ANIMATION_DATA.episodes.find(e => e.id === id); },
    listEpisodes() { return global.AG10_ANIMATION_DATA.episodes.slice(); }
  };
})(window);
