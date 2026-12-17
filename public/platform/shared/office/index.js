/**
 * AG14 全平台统一动态办公室与双主角过肩推镜总入口（public/platform/shared/office/index.js）
 * 严格遵循 LESSON_CONTRACT_V1.md §0、§2.4、§5.2：
 * - 零学科/角色姓名/课号硬编码，全部角色名称、席位、在岗状态与缺席原因均来自 manifest.cast 与 actSpec
 * - 双主角自由切换（如 A 桌/B 桌），另一人自动成为邻座，所有称呼、工位显示器、点击热区与过肩推镜目标一致切换
 * - 分层/逐帧动态办公室（含在岗/休假席位切换、打字/喝咖啡/起身走动/视线与情绪反馈）
 * - 连续过肩推镜进出电脑，提供 destroy() 清理全部动画帧、监听器与过渡资源
 */

import { createLivingOfficeEngine } from './living-engine.js';
import { createOfficeMoodController, normalizeMood } from './mood-controller.js';
import { createShoulderCamera } from './shoulder-camera.js';

const STYLE_LINK_ID = 'ag14-shared-office-css';

function esc(val) {
  return String(val == null ? '' : val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function ensureStylesheet() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_LINK_ID)) return;
  const link = document.createElement('link');
  link.id = STYLE_LINK_ID;
  link.rel = 'stylesheet';
  link.href = new URL('./office.css', import.meta.url).href;
  document.head.appendChild(link);
}

function pctRect(rect) {
  return `left:${(rect.x / 13.44).toFixed(3)}%;top:${(rect.y / 7.56).toFixed(3)}%;width:${(rect.w / 13.44).toFixed(3)}%;height:${(rect.h / 7.56).toFixed(3)}%;`;
}

function mapMoodToAction(mood) {
  const m = String(mood || '').toLowerCase();
  if (m === 'thinking' || m === 'confused' || m === 'curious') return 'think';
  if (m === 'coffee' || m === 'relaxed') return 'drink_coffee_desk';
  if (m === 'briefing' || m === 'reviewing' || m === 'reading') return 'work_read_doc';
  if (m === 'patrol' || m === 'inspecting') return 'patrol_trip';
  if (m === 'alert' || m === 'startled' || m === 'urgent') return 'startled_resume';
  if (m === 'chatting' || m === 'friendly' || m === 'encouraging') return 'look_neighbor';
  if (m === 'stretch') return 'stretch';
  return 'work_typing';
}

/**
 * 挂载统一动态办公室舞台
 * @param {HTMLElement} container
 * @param {object} ctx - { manifest, heroId?, bus?, assetBase?, sfx?, quiet?, paused?, getDesktopPreviewElement?, onEnterComputer?, onExitComputer?, onColleagueClick?, onSwitchHero? }
 */
export function mountOfficeStage(container, ctx = {}) {
  if (!container) {
    throw new Error('mountOfficeStage requires a valid container element');
  }
  ensureStylesheet();

  const manifest = ctx.manifest || {};
  const cast = manifest.cast || { heroes: [], npcs: [] };
  const heroes = Array.isArray(cast.heroes) ? cast.heroes : [];
  const npcs = Array.isArray(cast.npcs) ? cast.npcs : [];
  const bus = ctx.bus || null;
  const assetBase = ctx.assetBase || new URL('../../assets/', import.meta.url).href;

  const state = {
    heroId: ctx.heroId || heroes[0]?.id || '',
    actSpec: ctx.actSpec || manifest.acts?.[0] || null,
    mood: 'normal',
    quiet: Boolean(ctx.quiet),
    paused: Boolean(ctx.paused),
    selectedColleagueId: null,
    openLeaveNoteNpcId: null,
    enteredDesktopOnce: false,
    inDesktop: false,
    destroyed: false,
  };

  const unsubs = [];

  // 1. 构建 DOM 结构
  const root = document.createElement('div');
  root.className = 'ag14-office-root';
  root.dataset.officeMood = 'normal';
  root.dataset.testid = 'office-stage';

  const world = document.createElement('div');
  world.className = 'ag14-office-world';
  // 首帧直接衬底真实洁净办公室背景图，避免 Canvas 解码前的灰块闪烁
  const bgPreviewUrl = new URL('office/scene/bg-clean.jpg', assetBase).href;
  world.style.backgroundImage = `url("${bgPreviewUrl}")`;
  world.style.backgroundSize = 'cover';
  world.style.backgroundPosition = 'center';

  const canvas = document.createElement('canvas');
  canvas.className = 'ag14-office-canvas';
  canvas.width = 1344;
  canvas.height = 756;
  canvas.setAttribute('aria-hidden', 'true');

  const hotspots = document.createElement('div');
  hotspots.className = 'ag14-office-hotspots';

  const cameraOverlay = document.createElement('div');
  cameraOverlay.className = 'ag14-camera-overlay';
  cameraOverlay.hidden = true;
  cameraOverlay.dataset.testid = 'camera-overlay';

  const cameraSlot = document.createElement('div');
  cameraSlot.style.cssText = 'position:absolute;inset:0;';

  const cameraSkipBtn = document.createElement('button');
  cameraSkipBtn.type = 'button';
  cameraSkipBtn.className = 'ag14-camera-skip';
  cameraSkipBtn.textContent = '跳过推镜';
  cameraSkipBtn.dataset.testid = 'camera-skip';

  cameraOverlay.append(cameraSlot, cameraSkipBtn);
  world.append(canvas, hotspots);
  root.append(world, cameraOverlay);
  container.replaceChildren(root);

  // 2. 初始化三大核心子引擎
  const shoulderCamera = createShoulderCamera({ assetBase });

  let stageCfg = null;
  let moodCtrl = null;
  const hotspotButtons = new Map(); // roleId -> button element

  function resolveHeroPair() {
    const hero = heroes.find((h) => h.id === state.heroId) || heroes[0] || null;
    const partner =
      (hero?.partnerId && heroes.find((h) => h.id === hero.partnerId)) ||
      heroes.find((h) => h.id !== hero?.id) ||
      null;
    return { hero, partner };
  }

  function slotForRole(roleObj) {
    if (!roleObj) return '';
    if (stageCfg?.slots?.[roleObj.id]) return roleObj.id;
    if (roleObj.seat && stageCfg?.frontHeroSlots?.[roleObj.seat]) return stageCfg.frontHeroSlots[roleObj.seat];
    return roleObj.id;
  }

  function buildPresenceMap() {
    const map = {};
    const { hero, partner } = resolveHeroPair();
    if (stageCfg?.slotOrder) {
      for (const s of stageCfg.slotOrder) map[s] = false;
    }
    if (hero) map[slotForRole(hero)] = true;
    if (partner) map[slotForRole(partner)] = true;
    for (const npc of npcs) {
      const slot = slotForRole(npc);
      if (!slot) continue;
      // 严格以 manifest.cast.npcs.presentInOffice 与 phoneOnly 控制实体在岗状态
      map[slot] = npc.presentInOffice !== false && !npc.phoneOnly;
    }
    return map;
  }

  function updateHotspotBounds(hitBoxes) {
    if (state.destroyed || !Array.isArray(hitBoxes)) return;
    for (const box of hitBoxes) {
      const btn = hotspotButtons.get(box.id);
      if (!btn) continue;
      const x = Math.max(0, box.x);
      const y = Math.max(0, box.y);
      const w = Math.min(box.w, 1344 - x);
      const h = Math.min(box.h, 756 - y);
      btn.style.left = `${(x / 13.44).toFixed(3)}%`;
      btn.style.top = `${(y / 7.56).toFixed(3)}%`;
      btn.style.width = `${(w / 13.44).toFixed(3)}%`;
      btn.style.height = `${(h / 7.56).toFixed(3)}%`;
    }
  }

  const living = createLivingOfficeEngine(canvas, {
    assetBase,
    onBoundsUpdate: updateHotspotBounds,
  });

  function renderHotspots() {
    if (state.destroyed) return;
    const { hero, partner } = resolveHeroPair();
    const heroSlot = slotForRole(hero);
    hotspotButtons.clear();

    const parts = [];

    // A. 可交谈在岗同事热区（邻座 + 在岗且有工位的 NPC）
    const talkables = [];
    if (partner) {
      talkables.push({
        id: partner.id,
        slot: slotForRole(partner),
        name: partner.name,
        title: partner.deskLabel || partner.seat || '邻座',
      });
    }
    for (const npc of npcs) {
      if (npc.presentInOffice === false || npc.phoneOnly) continue;
      const slot = slotForRole(npc);
      if (stageCfg?.slots?.[slot]) {
        talkables.push({ id: npc.id, slot, name: npc.name, title: npc.title || '' });
      }
    }

    for (const t of talkables) {
      const sc = stageCfg?.slots?.[t.slot];
      const ha = sc?.headAnchor || { x: 640, y: 360 };
      const scr = stageCfg?.screens?.[t.slot];
      const left = scr && sc?.seat === 'B' ? scr.x + scr.w + 2 : ha.x - 58;
      const right = scr && sc?.seat === 'A' ? scr.x - 2 : ha.x + 58;
      const rect = { x: left, y: ha.y - 24, w: Math.max(60, right - left), h: 145 };
      const selected = state.selectedColleagueId === t.id ? 'is-selected' : '';
      parts.push(
        `<button type="button" class="ag14-chat-target ${selected}" data-office-act="talk" data-role-id="${esc(t.id)}" data-slot-id="${esc(t.slot)}" data-testid="colleague-${esc(t.id)}" style="${pctRect(rect)}" aria-label="与${esc(t.name)}交谈">
          <span><small>${esc(t.title)}</small> ${esc(t.name)}</span>
        </button>`
      );
    }

    // B. 缺席 NPC 的空工位便签（按 manifest.cast.npcs.presentInOffice 驱动，绝不渲染缺席角色立绘）
    for (const npc of npcs) {
      if (npc.presentInOffice !== false) continue;
      const slot = slotForRole(npc);
      const notePos = stageCfg?.slots?.[slot]?.leaveNotePos;
      if (notePos && npc.absenceReason) {
        parts.push(
          `<button type="button" class="ag14-leave-note-btn" data-office-act="leave-note" data-role-id="${esc(npc.id)}" data-testid="leave-note-${esc(npc.id)}" style="left:${notePos.leftPct}%;top:${notePos.topPct}%">
            ${esc(npc.name)} · 查看留条
          </button>`
        );
      }
    }

    // C. 远程/来访联系人胶囊（仅在 stageCfg 就绪后区分无固定工位来访人，杜绝首帧误渲染在岗同事）
    const visitors = stageCfg
      ? npcs.filter((npc) => {
          if (npc.phoneOnly) {
            return state.actSpec?.location === 'phone';
          }
          if (npc.presentInOffice === false) return false;
          const slot = slotForRole(npc);
          return !stageCfg.slots?.[slot];
        })
      : [];
    if (visitors.length) {
      parts.push(
        `<div class="ag14-visitor-bar">${visitors
          .map(
            (v) =>
              `<button type="button" class="ag14-visitor-btn" data-office-act="talk" data-role-id="${esc(v.id)}" data-testid="visitor-${esc(v.id)}">
                ${v.avatar ? `<img src="${esc(v.avatar)}" alt="">` : ''}
                <span>联系 ${esc(v.name)}</span>
              </button>`
          )
          .join('')}</div>`
      );
    }

    // D. 主角工位显示器点击入口（严格随双主角切换位置！）
    const monRect =
      (stageCfg?.screens && stageCfg.screens[heroSlot]) ||
      (hero?.deskCameraAnchor
        ? {
            x: hero.deskCameraAnchor.x * 1344 - 56,
            y: hero.deskCameraAnchor.y * 756 - 36,
            w: 112,
            h: 72,
          }
        : { x: 468, y: 399, w: 113, h: 73 });

    parts.push(
      `<button type="button" class="ag14-monitor-target" data-office-act="enter-pc" data-testid="computer" data-hero-id="${esc(hero?.id || '')}" data-seat="${esc(hero?.seat || '')}" style="${pctRect(monRect)}" aria-label="进入${esc(hero?.name || '主角')}的办公电脑">
        <span class="ag14-monitor-cta"><i></i>${state.enteredDesktopOnce ? '回到电脑' : '点亮显示器'}</span>
      </button>`
    );

    // E. 缺席留条详情卡片
    if (state.openLeaveNoteNpcId) {
      const npc = npcs.find((n) => n.id === state.openLeaveNoteNpcId);
      if (npc) {
        parts.push(
          `<article class="ag14-paper-note" data-testid="leave-note-card">
            <button type="button" class="ag14-paper-note-close" data-office-act="close-note" aria-label="关闭便签">×</button>
            <strong>${esc(npc.name)} · 工位留条</strong>
            <p>${esc(npc.absenceReason || '暂不在工位')}</p>
          </article>`
        );
      }
    }

    // F. 底部极简工位 HUD
    const otherHero = partner;
    parts.push(
      `<div class="ag14-office-hud" data-testid="office-hud">
        <b>${esc(hero?.name || '')}</b>
        <span>${esc(hero?.deskLabel || (hero?.seat ? `${hero.seat} 工位` : ''))}${partner ? ` · 邻座：${esc(partner.name)}` : ''}</span>
        ${otherHero ? `<button type="button" class="ag14-office-hud-btn" data-office-act="switch-hero" data-target-hero="${esc(otherHero.id)}" data-testid="switch-hero-btn">切换为${esc(otherHero.name)}</button>` : ''}
        <button type="button" class="ag14-office-hud-btn is-primary" data-office-act="enter-pc" data-testid="hud-enter-pc">进入电脑</button>
      </div>`
    );

    hotspots.innerHTML = parts.join('');
    hotspots.querySelectorAll('.ag14-chat-target[data-slot-id]').forEach((btn) => {
      hotspotButtons.set(btn.dataset.slotId, btn);
    });
  }

  function syncHeroAndCamera() {
    const { hero } = resolveHeroPair();
    const heroSlot = slotForRole(hero);
    living.setHeroSlot(heroSlot);
    living.setPresence(buildPresenceMap());
    moodCtrl?.setActiveScreen(heroSlot);
    renderHotspots();
    if (hero) {
      shoulderCamera.preload(hero.seat || heroSlot || hero.id).catch(() => {});
    }
  }

  function applyActActivities(actSpec) {
    if (!actSpec) return;
    if (actSpec.mood) {
      state.mood = normalizeMood(actSpec.mood);
      moodCtrl?.applyMood(state.mood);
      living.setMood(state.mood);
    }
    const activities = Array.isArray(actSpec.characterActivities) ? actSpec.characterActivities : [];
    for (const item of activities) {
      if (!item?.roleId) continue;
      const action = mapMoodToAction(item.activity || item.mood);
      living.triggerBehavior(item.roleId, action);
      if (item.label || item.note) {
        moodCtrl?.setRolePosture(item.roleId, item.label || item.note);
      }
    }
  }

  // 立即并行预热当前主角的过肩推镜底片（无需等待办公室全部精灵加载完成）
  const initialHero = resolveHeroPair().hero;
  if (initialHero) {
    shoulderCamera.preload(initialHero.seat || initialHero.id).catch(() => {});
  }

  // 启动 Living 引擎并初始化氛围控制器
  living.init(buildPresenceMap(), slotForRole(initialHero)).then(({ cfg }) => {
    if (state.destroyed) return;
    stageCfg = cfg;
    const headAnchors = {};
    if (cfg?.slots) {
      for (const [sid, sc] of Object.entries(cfg.slots)) {
        headAnchors[sid] = sc.headAnchor;
      }
    }
    moodCtrl = createOfficeMoodController({
      rootEl: root,
      worldEl: world,
      screenRects: cfg?.screens || {},
      headAnchors,
      sfx: ctx.sfx || null,
    });
    moodCtrl.setQuiet(state.quiet);
    syncHeroAndCamera();
    if (state.actSpec) applyActActivities(state.actSpec);
    living.setQuiet(state.quiet);
    living.setPaused(state.paused);
  });

  // 首帧立即渲染热区与 HUD（零等待）
  renderHotspots();

  // ==================== 对外标准契约方法 ====================
  function setHero(heroId) {
    if (state.destroyed || !heroId) return;
    if (!heroes.some((h) => h.id === heroId)) return;
    if (state.heroId === heroId) return;
    state.heroId = heroId;
    state.selectedColleagueId = null;
    syncHeroAndCamera();
  }

  function setAct(actSpec) {
    if (state.destroyed) return;
    state.actSpec = actSpec || null;
    state.openLeaveNoteNpcId = null;
    renderHotspots();
    applyActActivities(actSpec);
  }

  function setCharacterMood(roleId, mood, label) {
    if (state.destroyed || !roleId) return;
    if (roleId === 'stage' || roleId === 'room') {
      state.mood = normalizeMood(mood);
      moodCtrl?.applyMood(state.mood);
      living.setMood(state.mood);
      return;
    }
    living.triggerBehavior(roleId, mapMoodToAction(mood));
    if (typeof label === 'string') {
      moodCtrl?.setRolePosture(roleId, label);
    }
  }

  function enterComputer(opts = {}) {
    if (state.destroyed || state.paused || shoulderCamera.isActive()) {
      return Promise.resolve();
    }
    const { hero } = resolveHeroPair();
    const heroSlot = slotForRole(hero);
    const route = opts.route || (state.enteredDesktopOnce ? 'daily' : 'first');
    const desktopEl = opts.desktopElement || ctx.getDesktopPreviewElement?.() || null;

    return new Promise((resolve) => {
      cameraOverlay.hidden = false;
      cameraSlot.replaceChildren();
      bus?.emit?.('office:camera-start', { direction: 'enter', heroId: hero?.id, seat: hero?.seat, route });

      const previewMeta = {
        brandName: manifest?.meta?.company || '星火数科',
        storyTitle: manifest?.meta?.storyTitle || manifest?.meta?.title || '',
        icons: Array.isArray(manifest?.desktop?.icons) ? manifest.desktop.icons : [],
      };
      shoulderCamera.play(cameraSlot, {
        heroOrSeat: hero?.seat || heroSlot || hero?.id,
        route,
        desktop: desktopEl,
        previewMeta,
        livingCanvas: living.isReady() ? canvas : null,
        paused: state.paused,
        onDone: () => {
          if (state.destroyed) {
            resolve();
            return;
          }
          cameraOverlay.hidden = true;
          cameraSlot.replaceChildren();
          state.enteredDesktopOnce = true;
          state.inDesktop = true;
          living.setPaused(true);
          renderHotspots();
          ctx.onEnterComputer?.({ heroId: hero?.id, seat: hero?.seat });
          bus?.emit?.('office:entered-computer', { heroId: hero?.id, seat: hero?.seat });
          resolve();
        },
      });
    });
  }

  function exitComputer(opts = {}) {
    if (state.destroyed || state.paused || shoulderCamera.isActive()) {
      return Promise.resolve();
    }
    const { hero } = resolveHeroPair();
    const heroSlot = slotForRole(hero);
    const desktopEl = opts.desktopElement || ctx.getDesktopPreviewElement?.() || null;

    return new Promise((resolve) => {
      living.setPaused(false);
      living.renderFrame();
      cameraOverlay.hidden = false;
      cameraSlot.replaceChildren();
      bus?.emit?.('office:camera-start', { direction: 'exit', heroId: hero?.id, seat: hero?.seat, route: 'exit' });

      const previewMeta = {
        brandName: manifest?.meta?.company || '星火数科',
        storyTitle: manifest?.meta?.storyTitle || manifest?.meta?.title || '',
        icons: Array.isArray(manifest?.desktop?.icons) ? manifest.desktop.icons : [],
      };
      shoulderCamera.play(cameraSlot, {
        heroOrSeat: hero?.seat || heroSlot || hero?.id,
        route: 'exit',
        desktop: desktopEl,
        previewMeta,
        livingCanvas: living.isReady() ? canvas : null,
        paused: state.paused,
        onDone: () => {
          if (state.destroyed) {
            resolve();
            return;
          }
          cameraOverlay.hidden = true;
          cameraSlot.replaceChildren();
          state.inDesktop = false;
          living.setPaused(state.paused);
          renderHotspots();
          ctx.onExitComputer?.({ heroId: hero?.id, seat: hero?.seat });
          bus?.emit?.('office:exited-computer', { heroId: hero?.id, seat: hero?.seat });
          resolve();
        },
      });
    });
  }

  function pause() {
    if (state.destroyed) return;
    state.paused = true;
    living.setPaused(true);
    shoulderCamera.setPaused(true);
  }

  function resume() {
    if (state.destroyed) return;
    state.paused = false;
    if (!state.inDesktop) living.setPaused(false);
    shoulderCamera.setPaused(false);
  }

  function setQuiet(flag) {
    if (state.destroyed) return;
    state.quiet = Boolean(flag);
    living.setQuiet(state.quiet);
    moodCtrl?.setQuiet(state.quiet);
  }

  function handleHotspotClick(e) {
    const btn = e.target.closest('[data-office-act]');
    if (!btn || state.paused) return;
    const act = btn.dataset.officeAct;
    if (act === 'enter-pc') {
      enterComputer();
    } else if (act === 'talk') {
      const roleId = btn.dataset.roleId;
      state.openLeaveNoteNpcId = null;
      state.selectedColleagueId = roleId;
      living.clickColleague(btn.dataset.slotId || roleId);
      renderHotspots();
      ctx.onColleagueClick?.(roleId);
      bus?.emit?.('office:colleague-click', { roleId });
    } else if (act === 'leave-note') {
      const roleId = btn.dataset.roleId;
      state.openLeaveNoteNpcId = state.openLeaveNoteNpcId === roleId ? null : roleId;
      renderHotspots();
    } else if (act === 'close-note') {
      state.openLeaveNoteNpcId = null;
      renderHotspots();
    } else if (act === 'switch-hero') {
      const nextHeroId = btn.dataset.targetHero;
      if (nextHeroId) {
        setHero(nextHeroId);
        const { hero, partner } = resolveHeroPair();
        ctx.onSwitchHero?.(nextHeroId, { hero, partner });
        bus?.emit?.('lesson:hero-changed', { heroId: nextHeroId, hero, partner });
      }
    }
  }

  function handleCameraSkip() {
    shoulderCamera.skip();
  }

  hotspots.addEventListener('click', handleHotspotClick);
  cameraSkipBtn.addEventListener('click', handleCameraSkip);

  if (bus && typeof bus.on === 'function') {
    const u1 = bus.on('lesson:hero-changed', (p) => {
      if (p?.heroId) setHero(p.heroId);
    });
    const u2 = bus.on('lesson:act-changed', (p) => {
      if (p?.actSpec) setAct(p.actSpec);
    });
    const u3 = bus.on('teacher:quiet-changed', (p) => {
      if (typeof p?.quietMode === 'boolean') setQuiet(p.quietMode);
    });
    const u4 = bus.on('teacher:pause-changed', (p) => {
      if (typeof p?.paused === 'boolean') (p.paused ? pause() : resume());
    });
    for (const u of [u1, u2, u3, u4]) {
      if (typeof u === 'function') unsubs.push(u);
    }
  }

  function getState() {
    const { hero, partner } = resolveHeroPair();
    return {
      heroId: hero?.id || '',
      heroSeat: hero?.seat || '',
      partnerId: partner?.id || '',
      mood: state.mood,
      quiet: state.quiet,
      paused: state.paused,
      inDesktop: state.inDesktop,
      livingReady: living.isReady(),
      presence: buildPresenceMap(),
    };
  }

  function destroy() {
    if (state.destroyed) return;
    state.destroyed = true;
    hotspots.removeEventListener('click', handleHotspotClick);
    cameraSkipBtn.removeEventListener('click', handleCameraSkip);
    while (unsubs.length) {
      const fn = unsubs.pop();
      try { fn(); } catch {}
    }
    shoulderCamera.destroy();
    living.destroy();
    moodCtrl?.destroy();
    hotspotButtons.clear();
    container.replaceChildren();
  }

  return {
    setHero,
    setAct,
    setCharacterMood,
    enterComputer,
    exitComputer,
    pause,
    resume,
    setQuiet,
    triggerBehavior: (roleId, actionName) => living.triggerBehavior(roleId, actionName),
    getState,
    getCameraTelemetry: () => shoulderCamera.getTelemetry(),
    seekCamera: (ms) => shoulderCamera.seek(ms),
    destroy,
  };
}

export { createLivingOfficeEngine } from './living-engine.js';
export { createOfficeMoodController } from './mood-controller.js';
export { createShoulderCamera } from './shoulder-camera.js';
