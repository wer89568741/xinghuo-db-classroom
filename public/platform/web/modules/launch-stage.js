/**
 * AG11 全平台公共课程启动页 · 动态电影舞台层 (launch-stage.js)
 * 维护者：ui-launch (AG11)
 * 原则：
 *   - 100% 配置驱动，严禁硬编码任何课程或课次文案/路径
 *   - 主视觉预加载完成前保持暖深底色过渡，杜绝首帧黑块/白闪
 *   - 克制动态光影（晨光斜射、轻微景深视差、局部微尘光斑、立绘轻呼吸）
 *   - 严格支持 low-perf 与 prefers-reduced-motion 降级
 *   - 角色立绘严格尊重 absent / excludeCharacters 配置且防裁头不变形
 */

const MOTE_PRESETS = [
  { top: '14%', left: '58%', size: 4, dur: '13s', delay: '0s', dx: '-18px', op: 0.48 },
  { top: '24%', left: '72%', size: 5, dur: '15s', delay: '-3s', dx: '-22px', op: 0.56 },
  { top: '36%', left: '64%', size: 3, dur: '11s', delay: '-6s', dx: '-14px', op: 0.42 },
  { top: '18%', left: '84%', size: 4, dur: '14s', delay: '-2s', dx: '-20px', op: 0.5 },
  { top: '44%', left: '78%', size: 5, dur: '16s', delay: '-8s', dx: '-16px', op: 0.45 },
  { top: '30%', left: '48%', size: 3, dur: '12s', delay: '-4s', dx: '-12px', op: 0.36 },
  { top: '52%', left: '68%', size: 4, dur: '14s', delay: '-9s', dx: '-20px', op: 0.44 },
  { top: '22%', left: '38%', size: 3, dur: '13s', delay: '-5s', dx: '-15px', op: 0.34 },
  { top: '40%', left: '88%', size: 4, dur: '15s', delay: '-1s', dx: '-18px', op: 0.46 },
];

function isLowPerfActive(explicitLowPerf) {
  if (typeof explicitLowPerf === 'boolean') return explicitLowPerf;
  const html = document.documentElement;
  if (html && (html.classList.contains('low-perf') || document.body?.classList.contains('low-perf'))) {
    return true;
  }
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  return false;
}

function normalizeCharacter(item, idx) {
  if (!item || typeof item !== 'object') return null;
  const src = item.portrait || item.image || item.src || item.avatar || '';
  if (!src) return null;
  return {
    id: String(item.id || item.key || `char-${idx}`).toLowerCase(),
    name: item.name || item.label || '',
    role: item.role || item.title || '',
    src,
    isHero: Boolean(item.isHero || item.featured || item.primary || item.isProtagonist),
    order: idx,
    absent: Boolean(item.absent || item.onDuty === false || item.hidden),
  };
}

function filterActiveCharacters(rawList, excludeList) {
  if (!Array.isArray(rawList) || rawList.length === 0) return [];
  const excluded = new Set(
    (Array.isArray(excludeList) ? excludeList : []).map((x) => String(x || '').trim().toLowerCase()).filter(Boolean)
  );
  const result = [];
  for (let i = 0; i < rawList.length; i += 1) {
    const c = normalizeCharacter(rawList[i], i);
    if (!c || c.absent) continue;
    if (excluded.has(c.id) || (c.name && excluded.has(c.name.toLowerCase()))) continue;
    result.push(c);
  }
  // 优先展示标记为 isHero/featured/primary 的主角立绘，其余保持原序
  result.sort((a, b) => {
    if (a.isHero !== b.isHero) return a.isHero ? -1 : 1;
    return a.order - b.order;
  });
  return result.slice(0, 2);
}

/**
 * 创建全屏动态电影舞台
 * @param {HTMLElement} stageHost - 承载背景层的容器（通常是 .ag-launch-screen）
 * @param {HTMLElement|null} rightHost - 右侧角色立绘与氛围意象容器（.ag-ls-right）
 * @param {object} initialConfig - { backdropUrl, accentColor, characters, excludeCharacters, sceneCue, lowPerf }
 */
export function createLaunchStage(stageHost, rightHost, initialConfig = {}) {
  let destroyed = false;
  let lowPerf = isLowPerfActive(initialConfig.lowPerf);
  let rafId = 0;
  let targetX = 0;
  let targetY = 0;
  let currentX = 0;
  let currentY = 0;
  let currentBackdropUrl = '';

  const stageEl = document.createElement('div');
  stageEl.className = 'ag-ls-stage';
  stageEl.setAttribute('aria-hidden', 'true');

  const fallbackEl = document.createElement('div');
  fallbackEl.className = 'ag-ls-fallback-art';

  const backdropWrap = document.createElement('div');
  backdropWrap.className = 'ag-ls-backdrop-wrap';

  const backdropImg = document.createElement('img');
  backdropImg.className = 'ag-ls-backdrop-img';
  backdropImg.alt = '';
  backdropImg.decoding = 'async';
  backdropImg.fetchPriority = 'high';
  backdropWrap.appendChild(backdropImg);

  const scrimLeft = document.createElement('div');
  scrimLeft.className = 'ag-ls-scrim-left';

  const scrimBottom = document.createElement('div');
  scrimBottom.className = 'ag-ls-scrim-bottom';

  const sunbeams = document.createElement('div');
  sunbeams.className = 'ag-ls-sunbeams';
  sunbeams.innerHTML = '<div class="ag-ls-beam ag-ls-beam-1"></div><div class="ag-ls-beam ag-ls-beam-2"></div>';

  const warmWash = document.createElement('div');
  warmWash.className = 'ag-ls-warm-wash';

  const motesEl = document.createElement('div');
  motesEl.className = 'ag-ls-motes';
  for (const m of MOTE_PRESETS) {
    const dot = document.createElement('span');
    dot.className = 'ag-ls-mote';
    dot.style.top = m.top;
    dot.style.left = m.left;
    dot.style.width = `${m.size}px`;
    dot.style.height = `${m.size}px`;
    dot.style.setProperty('--mote-dur', m.dur);
    dot.style.setProperty('--mote-delay', m.delay);
    dot.style.setProperty('--mote-dx', m.dx);
    dot.style.setProperty('--mote-op', String(m.op));
    motesEl.appendChild(dot);
  }

  stageEl.append(fallbackEl, backdropWrap, scrimLeft, scrimBottom, sunbeams, warmWash, motesEl);
  stageHost.prepend(stageEl);

  function loadBackdrop(url) {
    const nextUrl = typeof url === 'string' ? url.trim() : '';
    if (!nextUrl) {
      currentBackdropUrl = '';
      backdropImg.classList.remove('is-loaded');
      stageEl.classList.remove('has-backdrop');
      backdropImg.removeAttribute('src');
      return;
    }
    if (nextUrl === currentBackdropUrl && backdropImg.classList.contains('is-loaded')) {
      return;
    }
    currentBackdropUrl = nextUrl;
    backdropImg.classList.remove('is-loaded');

    const loader = new Image();
    loader.decoding = 'async';
    loader.onload = () => {
      if (destroyed || currentBackdropUrl !== nextUrl) return;
      backdropImg.src = nextUrl;
      backdropImg.classList.toggle('no-motion', lowPerf);
      // 下一帧触发透明度过渡，避免首帧闪烁
      requestAnimationFrame(() => {
        if (destroyed || currentBackdropUrl !== nextUrl) return;
        backdropImg.classList.add('is-loaded');
        stageEl.classList.add('has-backdrop');
      });
    };
    loader.onerror = () => {
      if (destroyed || currentBackdropUrl !== nextUrl) return;
      backdropImg.classList.remove('is-loaded');
      stageEl.classList.remove('has-backdrop');
    };
    loader.src = nextUrl;
  }

  function renderRightShowcase(cfg) {
    if (!rightHost) return;
    rightHost.innerHTML = '';

    // 1. 可选场景氛围/交接意象卡（纯配置驱动）
    const cue = cfg.sceneCue;
    if (cue && (typeof cue === 'string' || cue.text)) {
      const cueCard = document.createElement('div');
      cueCard.className = 'ag-ls-scene-cue ag-anim-fade-up';
      const cueLabel = typeof cue === 'object' && cue.label ? cue.label : '';
      const cueText = typeof cue === 'string' ? cue : cue.text;
      if (cueLabel) {
        const labelEl = document.createElement('div');
        labelEl.className = 'ag-ls-scene-cue-label';
        labelEl.textContent = cueLabel;
        cueCard.appendChild(labelEl);
      }
      const textEl = document.createElement('p');
      textEl.className = 'ag-ls-scene-cue-text';
      textEl.textContent = cueText;
      cueCard.appendChild(textEl);
      rightHost.appendChild(cueCard);
    }

    // 2. 在岗角色立绘（过滤缺席角色，严禁裁头/变形）
    const cast = filterActiveCharacters(cfg.characters, cfg.excludeCharacters);
    if (cast.length === 0) return;

    const castRow = document.createElement('div');
    castRow.className = 'ag-ls-cast';
    castRow.setAttribute('aria-label', '本课在岗角色');

    cast.forEach((char, index) => {
      const card = document.createElement('div');
      card.className = `ag-ls-portrait-card ${index > 0 ? 'is-secondary' : 'is-primary'}`;
      if (!lowPerf) {
        card.classList.add('is-breathing');
        card.style.setProperty('--breath-dur', index === 0 ? '6.8s' : '7.6s');
        card.style.setProperty('--breath-delay', index === 0 ? '0s' : '-2.4s');
      }
      card.dataset.characterId = char.id;

      const img = document.createElement('img');
      img.className = 'ag-ls-portrait-img';
      img.alt = char.name || '';
      img.decoding = 'async';
      img.onload = () => {
        if (!destroyed) img.classList.add('is-loaded');
      };
      img.onerror = () => {
        if (!destroyed) card.remove();
      };
      img.src = char.src;
      card.appendChild(img);

      if (char.name || char.role) {
        const overlay = document.createElement('div');
        overlay.className = 'ag-ls-portrait-overlay';
        if (char.name) {
          const nameEl = document.createElement('span');
          nameEl.className = 'ag-ls-portrait-name';
          nameEl.textContent = char.name;
          overlay.appendChild(nameEl);
        }
        if (char.role) {
          const roleEl = document.createElement('span');
          roleEl.className = 'ag-ls-portrait-role';
          roleEl.textContent = char.role;
          overlay.appendChild(roleEl);
        }
        card.appendChild(overlay);
      }

      castRow.appendChild(card);
    });

    rightHost.appendChild(castRow);
  }

  // 轻微景深视差（鼠标移动时最大偏移 ±9px，低配模式自动关闭）
  function tickParallax() {
    if (destroyed || lowPerf) {
      rafId = 0;
      return;
    }
    currentX += (targetX - currentX) * 0.08;
    currentY += (targetY - currentY) * 0.08;
    stageEl.style.setProperty('--px', `${currentX.toFixed(2)}px`);
    stageEl.style.setProperty('--py', `${currentY.toFixed(2)}px`);
    if (rightHost) {
      rightHost.style.setProperty('--px', `${currentX.toFixed(2)}px`);
      rightHost.style.setProperty('--py', `${currentY.toFixed(2)}px`);
    }
    if (Math.abs(targetX - currentX) > 0.05 || Math.abs(targetY - currentY) > 0.05) {
      rafId = requestAnimationFrame(tickParallax);
    } else {
      rafId = 0;
    }
  }

  function handlePointerMove(e) {
    if (destroyed || lowPerf) return;
    const rect = stageHost.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    targetX = Math.max(-9, Math.min(9, -nx * 16));
    targetY = Math.max(-6, Math.min(6, -ny * 10));
    if (!rafId) {
      rafId = requestAnimationFrame(tickParallax);
    }
  }

  function handlePointerLeave() {
    if (destroyed || lowPerf) return;
    targetX = 0;
    targetY = 0;
    if (!rafId) {
      rafId = requestAnimationFrame(tickParallax);
    }
  }

  stageHost.addEventListener('pointermove', handlePointerMove, { passive: true });
  stageHost.addEventListener('pointerleave', handlePointerLeave, { passive: true });

  // 监听 html.low-perf 类变化，确保系统设置即时生效
  let classObserver = null;
  if (typeof MutationObserver !== 'undefined') {
    classObserver = new MutationObserver(() => {
      setLowPerf(isLowPerfActive());
    });
    classObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  }

  function setLowPerf(enabled) {
    lowPerf = Boolean(enabled);
    backdropImg.classList.toggle('no-motion', lowPerf);
    if (lowPerf) {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      targetX = 0;
      targetY = 0;
      currentX = 0;
      currentY = 0;
      stageEl.style.setProperty('--px', '0px');
      stageEl.style.setProperty('--py', '0px');
      if (rightHost) {
        rightHost.style.setProperty('--px', '0px');
        rightHost.style.setProperty('--py', '0px');
        rightHost.querySelectorAll('.ag-ls-portrait-card').forEach((el) => {
          el.classList.remove('is-breathing');
        });
      }
    } else if (rightHost) {
      rightHost.querySelectorAll('.ag-ls-portrait-card').forEach((el) => {
        el.classList.add('is-breathing');
      });
    }
  }

  function update(cfg = {}) {
    if (destroyed) return;
    if (typeof cfg.lowPerf === 'boolean') {
      setLowPerf(cfg.lowPerf);
    }
    if (cfg.accentColor) {
      stageEl.style.setProperty('--stage-accent', cfg.accentColor);
    }
    loadBackdrop(cfg.backdropUrl);
    renderRightShowcase(cfg);
  }

  function destroy() {
    destroyed = true;
    if (rafId) cancelAnimationFrame(rafId);
    stageHost.removeEventListener('pointermove', handlePointerMove);
    stageHost.removeEventListener('pointerleave', handlePointerLeave);
    if (classObserver) classObserver.disconnect();
    stageEl.remove();
  }

  update(initialConfig);

  return {
    update,
    setLowPerf,
    destroy,
  };
}

export default createLaunchStage;
