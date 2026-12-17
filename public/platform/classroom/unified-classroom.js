/**
 * AG14 全平台统一正式课堂运行壳（零学科硬编码、零课号分支、零角色姓名硬编码）
 *
 * 架构说明：
 * - 统一加载任意课程单课 manifest.json + 可选 lab-logic.js；
 * - 动态对接共享子模块：
 *   - /shared/opening/index.js（office-art）
 *   - /shared/office/index.js（office-art）
 *   - /shared/desktop/index.js（ui-desktop）
 *   - /shared/apps/index.js（ui-desktop）
 *   - /shared/ai-audio/index.js（office-art）
 *   - /plugins/<pluginId>/index.js（db-sql-engine / dummy-ext-test / 未来学科插件）
 * - 在同级共享模块尚在并行构建期间，内建完整符合契约的运行回退实现，确保任何时刻均可 100% 实机走课；
 * - 切课或退出时彻底销毁全部窗口、定时器、事件监听、音频与子模块（零残留）。
 */

import { platformBus } from '../core/platform-bus.js';
import { pluginRegistry } from '../core/plugin-registry.js';
import { loadLessonManifest, loadLessonLogicModule } from '../core/lesson-loader.js';
import { createLessonRuntime } from '../shared/engine/lesson-runtime.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtClock(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

async function tryImportOptional(url) {
  try {
    return await import(url);
  } catch {
    return null;
  }
}

function ensureClassroomCssLoaded() {
  if (typeof document === 'undefined') return;
  if (document.querySelector('link[data-ag14-classroom-css]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = '/classroom/classroom.css';
  link.dataset.ag14ClassroomCss = '1';
  document.head.appendChild(link);
}

/**
 * 挂载统一正式课堂
 * @param {HTMLElement} container
 * @param {object} ctx
 */
export function mountUnifiedClassroom(container, ctx = {}) {
  ensureClassroomCssLoaded();

  const {
    course = {},
    episode = {},
    mode = 'official',
    startMode = 'opening',
    initialSnapshot = null,
    initialStage = 1,
    quiet = false,
    paused = false,
    prefs = {},
    shortcutManager = null,
    onStateChange = () => {},
    onRequestEscConsole = () => {},
    onRequestToggleQuiet = () => {},
    onRequestTogglePause = () => {},
    onExitToLaunch = () => {},
  } = ctx;

  let destroyed = false;
  let runtime = null;
  let pluginMod = null;
  let sharedModules = { opening: null, office: null, desktop: null, apps: null, aiAudio: null };
  let activeSubMounts = { opening: null, office: null, desktop: null, apps: null, aiAudio: null, labTool: null };
  let aiEnabled = true;
  let lastAiReply = null;

  // 内建桌面窗口管理器状态（仅当共享 desktop 模块尚未落盘时接管）
  let zTop = 10;
  const openWindows = new Map();
  let focusedWinId = null;

  container.innerHTML = `
    <div class="ag14-classroom" data-ag14-classroom data-course-id="${esc(course.id || '')}" data-episode-id="${esc(episode.id || '')}">
      <div class="ag14-topbar" data-ag14-topbar>
        <div class="ag14-topbar-left">
          <span class="ag14-pill"><strong>${esc(episode.id || '')}</strong> · ${esc(episode.storyTitle || episode.title || '正在加载课程…')}</span>
        </div>
        <div class="ag14-topbar-right">
          <button type="button" class="ag-btn ag-btn-secondary ag-btn-sm" data-cl-act="open-console">教师控制台 (Esc)</button>
        </div>
      </div>
      <div class="ag14-stage-viewport" data-ag14-viewport>
        <div class="ag14-opening">
          <div class="ag14-opening-content">
            <div class="ag-badge ag-badge-amber">${esc(episode.openingBadge || episode.id || '加载中')}</div>
            <h1 class="ag14-opening-title">${esc(episode.storyTitle || episode.title || '正在进入课堂')}</h1>
            <p class="ag14-opening-sub">${esc(episode.topic || episode.subtitle || '')}</p>
          </div>
        </div>
      </div>
    </div>
  `;

  const rootEl = container.querySelector('[data-ag14-classroom]');
  const topbarEl = container.querySelector('[data-ag14-topbar]');
  const viewportEl = container.querySelector('[data-ag14-viewport]');

  function cleanupSubMounts() {
    for (const key of ['opening', 'office', 'desktop', 'apps', 'labTool']) {
      try {
        activeSubMounts[key]?.destroy?.();
      } catch {
        // ignore
      }
      activeSubMounts[key] = null;
    }
    openWindows.clear();
    focusedWinId = null;
  }

  function findRole(roleId) {
    const m = runtime?.manifest;
    if (!m) return { id: roleId, name: roleId, title: '' };
    const hero = (m.cast?.heroes || []).find((h) => h.id === roleId);
    if (hero) return hero;
    const npc = (m.cast?.npcs || []).find((n) => n.id === roleId);
    if (npc) return npc;
    return { id: roleId, name: roleId === 'system' ? '系统提示' : roleId, title: '' };
  }

  function renderTopbar() {
    if (!runtime || destroyed) return;
    const st = runtime.getState();
    const m = runtime.manifest;
    const act = runtime.getCurrentAct();
    const five = runtime.getFiveStepStatus();
    const isReal = st.runMode === 'real';
    const envLabel = isReal ? '真实环境（已选）' : (m.realSql?.sandboxLabel || '教学模拟');
    const halfLabel = act?.half === 2 ? '下半节(45分)' : '上半节(45分)';

    const fullActTitle = act ? runtime.renderText(act.title) : '';
    topbarEl.innerHTML = `
      <div class="ag14-topbar-left">
        <span class="ag14-pill ag14-pill-ep" title="${esc(m.meta.episodeId)} · ${esc(m.meta.storyTitle)}"><strong>${esc(m.meta.episodeId)}</strong> · ${esc(m.meta.storyTitle)}</span>
        <span class="ag14-pill ag14-pill-act" title="${esc(halfLabel)} · 第 ${st.actIndex + 1}/${m.acts.length} 幕：${esc(fullActTitle)}">第 ${st.actIndex + 1}/${m.acts.length} 幕<span class="ag14-act-long">：${esc(fullActTitle)}</span></span>
        <span class="ag14-pill ${isReal ? 'is-real' : 'is-sandbox'}" data-env-badge>${esc(envLabel)}</span>
      </div>
      <div class="ag14-topbar-center">
        <span class="ag14-pill" data-hero-badge><span class="ag14-hero-prefix">主角：</span>${esc(st.hero.name)}（${esc(st.hero.seat)}）${st.partner ? `<span class="ag14-partner-suffix"> · 邻座：${esc(st.partner.name)}</span>` : ''}</span>
        <span class="ag14-pill" data-five-badge><span class="ag14-five-prefix">闭环 </span>${five.completedCount}/${five.total}</span>
        <span class="ag14-pill" data-cl-clock>${fmtClock(st.elapsedSeconds)}<span class="ag14-clock-total"> / 90:00</span></span>
      </div>
      <div class="ag14-topbar-right">
        ${st.phase === 'desktop'
          ? '<button type="button" class="ag-btn ag-btn-ghost ag-btn-sm ag14-topbar-btn" data-cl-act="to-office">办公室</button>'
          : st.phase === 'office'
            ? '<button type="button" class="ag-btn ag-btn-primary ag-btn-sm ag14-topbar-btn" data-cl-act="enter-computer">进电脑</button>'
            : ''}
        <button type="button" class="ag-btn ag-btn-ghost ag-btn-sm ag14-topbar-btn" data-cl-act="toggle-quiet" title="F7 安静模式">${st.quiet ? '🔇 F7' : '🔊 F7'}</button>
        <button type="button" class="ag-btn ag-btn-ghost ag-btn-sm ag14-topbar-btn" data-cl-act="toggle-pause" title="F8 暂停定格">${st.paused ? '▶ F8' : '⏸ F8'}</button>
        <button type="button" class="ag-btn ag-btn-secondary ag-btn-sm ag14-topbar-btn" data-cl-act="open-console">菜单(Esc)</button>
      </div>
    `;
  }

  function renderPhase() {
    if (!runtime || destroyed) return;
    cleanupSubMounts();
    renderTopbar();

    const st = runtime.getState();
    viewportEl.innerHTML = '';

    if (st.jumpInNotice) {
      const banner = document.createElement('div');
      banner.className = 'ag14-jump-banner';
      banner.dataset.jumpNotice = '1';
      banner.innerHTML = `
        <span>⚡ 跳幕提示：${esc(st.jumpInNotice)}</span>
        <button type="button" class="ag-btn ag-btn-ghost ag-btn-sm" data-dismiss-jump>知道了</button>
      `;
      banner.querySelector('[data-dismiss-jump]')?.addEventListener('click', () => {
        runtime.getState().jumpInNotice = null;
        banner.remove();
      });
      viewportEl.appendChild(banner);
    }

    const stageHost = document.createElement('div');
    stageHost.style.cssText = 'position:relative;width:100%;height:100%;flex:1;min-height:0;';
    viewportEl.style.display = 'flex';
    viewportEl.style.flexDirection = 'column';
    viewportEl.appendChild(stageHost);

    if (st.phase === 'opening') {
      mountOpeningPhase(stageHost);
    } else if (st.phase === 'office') {
      mountOfficePhase(stageHost);
    } else {
      mountDesktopPhase(stageHost);
    }
  }

  function mountOpeningPhase(host) {
    const m = runtime.manifest;
    const st = runtime.getState();

    // 优先对接 office-art 的共享两页开场组件
    if (typeof sharedModules.opening?.mountOpening === 'function') {
      activeSubMounts.opening = sharedModules.opening.mountOpening(host, {
        manifest: m,
        heroId: st.heroId,
        quiet: st.quiet,
        paused: st.paused,
        bus: platformBus,
        onPageChange: (page) => {
          runtime.setOpeningPage(page);
          renderTopbar();
        },
        onComplete: () => {
          runtime.setPhase('office');
          renderPhase();
        },
        onSkip: () => {
          runtime.setPhase('office');
          renderPhase();
        },
      });
      return;
    }

    // 内建两页投影级动态开场回退（首帧即刻可投影）
    const p1 = m.opening?.page1 || {};
    const p2 = m.opening?.page2 || {};
    const bgStyle = p1.heroImage
      ? `background-image:linear-gradient(115deg,rgba(10,20,36,0.9) 0%,rgba(16,33,56,0.78) 55%,rgba(10,20,36,0.92) 100%),url('${esc(p1.heroImage)}');`
      : '';

    if (st.openingPage === 1) {
      host.innerHTML = `
        <section class="ag14-opening" data-opening-page="1" style="${bgStyle}">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="ag-badge ag-badge-amber">${esc(p1.badge || m.meta.episodeId)} · 开场 1 / 2</span>
            <button type="button" class="ag-btn ag-btn-ghost ag-btn-sm" data-op-act="skip">跳过开场 → 进入办公室</button>
          </div>
          <div class="ag14-opening-content">
            <h1 class="ag14-opening-title">${esc(p1.title || m.meta.storyTitle)}</h1>
            <p class="ag14-opening-sub">${esc(p1.subtitle || m.meta.title)}</p>
            <p class="ag14-opening-tagline">${esc(runtime.renderText(p1.tagline || m.meta.subtitle))}</p>
            <div style="display:flex;gap:12px;flex-wrap:wrap;">
              <button type="button" class="ag-btn ag-btn-primary ag-btn-lg" data-op-act="page2">下一页：三条可观察学习目标 →</button>
              <button type="button" class="ag-btn ag-btn-secondary" data-op-act="skip">直接进入办公室</button>
            </div>
          </div>
          <div style="font-size:13px;color:#9eb0cc;display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;">
            <span>90 分钟弹性节奏（45+45 分钟，无硬倒计时）· 真实 SQL 适用性：${esc(m.realSql?.applicability || '')}</span>
            <span>F7 安静 · F8 暂停 · Esc 教师菜单</span>
          </div>
        </section>
      `;
    } else {
      const objs = Array.isArray(p2.objectives) ? p2.objectives : [];
      host.innerHTML = `
        <section class="ag14-opening" data-opening-page="2" style="${bgStyle}">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="ag-badge ag-badge-teal">${esc(p2.heading || '本课三条可观察学习目标')} · 开场 2 / 2</span>
            <button type="button" class="ag-btn ag-btn-ghost ag-btn-sm" data-op-act="page1">← 返回课题封面</button>
          </div>
          <div class="ag14-opening-content">
            <h2 class="ag14-opening-title" style="font-size:clamp(22px,2.8vw,34px);">${esc(p2.heading || '学完本课你能亲手完成')}</h2>
            <div class="ag14-objectives-grid">
              ${objs.map((o, idx) => `
                <article class="ag14-objective-card">
                  <h3>目标 ${idx + 1} ${Array.isArray(o.knowledgePoints) && o.knowledgePoints.length ? `· ${esc(o.knowledgePoints.join('/'))}` : ''}</h3>
                  <p>${esc(runtime.renderText(o.text))}</p>
                  <div class="ag14-objective-ev">可观察证据：${esc(o.observableEvidence || '')}</div>
                </article>
              `).join('')}
            </div>
            <div style="display:flex;gap:12px;flex-wrap:wrap;">
              <button type="button" class="ag-btn ag-btn-primary ag-btn-lg" data-op-act="enter-office">进入办公室上班 →</button>
              <button type="button" class="ag-btn ag-btn-ghost" data-op-act="page1">← 上一页</button>
            </div>
          </div>
          <div style="font-size:13px;color:#9eb0cc;">
            <span>工单：${esc((m.meta.tickets || []).join(' / ') || '无')} · 知识点：${esc((m.meta.knowledgePoints || []).join(', ') || '见讲稿')}</span>
          </div>
        </section>
      `;
    }

    host.querySelector('[data-op-act="page2"]')?.addEventListener('click', () => {
      runtime.setOpeningPage(2);
      renderPhase();
    });
    host.querySelector('[data-op-act="page1"]')?.addEventListener('click', () => {
      runtime.setOpeningPage(1);
      renderPhase();
    });
    host.querySelectorAll('[data-op-act="skip"], [data-op-act="enter-office"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        runtime.setPhase('office');
        renderPhase();
      });
    });
  }

  async function askCharacterAi(roleId, question) {
    const q = String(question || '').trim();
    if (!q) return;
    const m = runtime.manifest;
    const role = findRole(roleId);

    // 优先使用 office-art 的统一 AI/语音桥接
    if (typeof activeSubMounts.aiAudio?.askCharacter === 'function') {
      return activeSubMounts.aiAudio.askCharacter({ roleId, question: q });
    }

    // 用户关闭 AI 后严格零联网请求
    if (!aiEnabled) {
      const local = matchLocalFallback(m, roleId, q);
      return { answer: local, source: 'local-offline-ai-disabled', roleId, roleName: role.name };
    }

    try {
      const resp = await fetch('/api/platform/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId: m.meta.courseId,
          episodeId: m.meta.episodeId,
          roleId,
          roleName: role.name,
          question: q,
          episodeSummary: m.aiAudio?.characterContext?.episodeSummary || m.meta.subtitle,
          aiEnabled: true,
        }),
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data?.answer) return data;
      }
    } catch {
      // 自动回退本地
    }

    return {
      answer: matchLocalFallback(m, roleId, q),
      source: 'local-fallback',
      roleId,
      roleName: role.name,
    };
  }

  function matchLocalFallback(manifest, roleId, question) {
    const list = Array.isArray(manifest.aiAudio?.localFallbackQA) ? manifest.aiAudio.localFallbackQA : [];
    for (const item of list) {
      const kws = Array.isArray(item.keywords) ? item.keywords : [];
      if (kws.some((kw) => question.includes(kw))) {
        return runtime.renderText(item.answer);
      }
    }
    const role = findRole(roleId);
    return `${role.name}（本地离线回复）：关于“${question}”，建议先对照本课《值班手册》中的核验清单，在实验台动手验证并保留正反例证据后再得出结论。`;
  }

  function mountOfficePhase(host) {
    const m = runtime.manifest;
    const st = runtime.getState();
    const act = runtime.getCurrentAct();

    // 优先对接 office-art 的共享动态办公室 + 过肩推镜模块
    if (typeof sharedModules.office?.mountOfficeStage === 'function') {
      activeSubMounts.office = sharedModules.office.mountOfficeStage(host, {
        manifest: m,
        runtime,
        heroId: st.heroId,
        actSpec: act,
        act,
        quiet: st.quiet,
        paused: st.paused,
        bus: platformBus,
        onSwitchHero: (hid) => {
          runtime.setHero(hid);
          renderTopbar();
        },
        onHeroChange: (hid) => {
          runtime.setHero(hid);
          renderTopbar();
        },
        onEnterComputer: () => {
          runtime.setPhase('desktop');
          renderPhase();
        },
        onExitComputer: () => {
          runtime.setPhase('office');
          renderPhase();
        },
      });
      return;
    }

    // 内建动态办公室回退（双主角/邻座、仅展示在岗角色、对话、AI 提问、推镜进电脑）
    const heroes = Array.isArray(m.cast?.heroes) ? m.cast.heroes : [];
    const presentNpcs = (m.cast?.npcs || []).filter((n) => n.presentInOffice !== false);
    const absentNpcs = (m.cast?.npcs || []).filter((n) => n.presentInOffice === false);
    const dialogues = Array.isArray(act?.dialogue) ? act.dialogue : [];
    const firstLine = dialogues[0]
      ? `${findRole(dialogues[0].speakerRoleId).name}：${runtime.renderText(dialogues[0].text)}`
      : runtime.renderText(act?.summary || '请点击进入工位电脑完成本课核心任务。');

    const askTargets = [...presentNpcs, ...(st.partner ? [st.partner] : [])];
    const defaultAskRole = askTargets[0]?.id || st.heroId;

    host.innerHTML = `
      <section class="ag14-office" data-office-stage>
        <div class="ag14-office-scene" data-office-scene>
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
              <div>
                <div class="ag-badge ag-badge-amber">办公室场景 · 第 ${st.actIndex + 1} 幕</div>
                <h2 style="margin:8px 0 4px;font-size:24px;">${esc(runtime.renderText(act?.title || m.meta.storyTitle))}</h2>
                <p style="margin:0;color:#cbd5e1;font-size:14px;">${esc(runtime.renderText(act?.summary || ''))}</p>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                ${heroes.map((h) => `
                  <button type="button" class="ag-btn ${h.id === st.heroId ? 'ag-btn-primary' : 'ag-btn-secondary'} ag-btn-sm" data-switch-hero="${esc(h.id)}">
                    扮演 ${esc(h.name)}（${esc(h.seat)}）
                  </button>
                `).join('')}
                <button type="button" class="ag-btn ag-btn-primary" data-enter-pc>💻 进入 ${esc(st.hero.name)} 的工位电脑 →</button>
              </div>
            </div>

            <div class="ag14-office-roster">
              ${heroes.map((h) => {
                const isHero = h.id === st.heroId;
                return `
                  <div class="ag14-char-card ${isHero ? 'is-hero' : ''}" data-char-id="${esc(h.id)}">
                    ${h.avatar ? `<img class="ag14-char-avatar" src="${esc(h.avatar)}" alt="${esc(h.name)}" onerror="this.style.display='none'">` : ''}
                    <div>
                      <div style="font-weight:700;">${esc(h.name)} <span class="ag-badge ${isHero ? 'ag-badge-amber' : 'ag-badge-muted'}">${isHero ? '当前主角' : '邻座搭档'}</span></div>
                      <div style="font-size:12px;color:#94a3b8;">${esc(h.deskLabel || h.seat)}</div>
                    </div>
                  </div>
                `;
              }).join('')}
              ${presentNpcs.map((n) => `
                <div class="ag14-char-card" data-char-id="${esc(n.id)}">
                  ${n.avatar ? `<img class="ag14-char-avatar" src="${esc(n.avatar)}" alt="${esc(n.name)}" onerror="this.style.display='none'">` : ''}
                  <div>
                    <div style="font-weight:700;">${esc(n.name)} <span class="ag-badge ag-badge-teal">在岗</span></div>
                    <div style="font-size:12px;color:#94a3b8;">${esc(n.title || '')}</div>
                  </div>
                </div>
              `).join('')}
            </div>

            ${absentNpcs.length ? `
              <div style="margin-top:12px;font-size:12px;color:#fbbf24;">
                ${absentNpcs.map((n) => `📌 说明：${esc(n.name)}不在办公室（${esc(n.absenceReason || (n.phoneOnly ? '仅电话联系' : '不在岗'))}）。`).join(' ')}
              </div>
            ` : ''}
          </div>

          <div class="ag14-card" style="margin-top:16px;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
              <strong>🧭 本课五步教学闭环进度</strong>
              <span style="font-size:12px;color:#94a3b8;">F7 安静模式下仍可正常操作与向角色提问</span>
            </div>
            <div class="ag14-step-strip">
              ${runtime.getFiveStepStatus().items.map((it) => `
                <span class="ag14-step-chip ${it.done ? 'is-done' : ''}">${it.done ? '✅' : '○'} ${esc(it.label)}</span>
              `).join('')}
            </div>
          </div>
        </div>

        <div class="ag14-office-bottom">
          <div class="ag14-dialogue-box">
            <div style="font-size:12px;color:#f5a64a;margin-bottom:6px;">当前剧情对白 · ${st.quiet ? '静音字幕模式 (F7)' : '离线字幕/语音就绪'}</div>
            <div style="font-size:15px;line-height:1.65;">${esc(firstLine)}</div>
            <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="ag-btn ag-btn-primary ag-btn-sm" data-enter-pc>坐回工位打开电脑 →</button>
              ${st.actIndex < m.acts.length - 1 ? '<button type="button" class="ag-btn ag-btn-secondary ag-btn-sm" data-next-act>推进至下一幕</button>' : ''}
            </div>
          </div>

          <div class="ag14-ai-box" data-ai-panel>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <strong style="font-size:13px;">💬 向同事提问（支持一般提问与角色身份提问）</strong>
              <label style="font-size:12px;display:flex;align-items:center;gap:4px;cursor:pointer;">
                <input type="checkbox" data-ai-toggle ${aiEnabled ? 'checked' : ''}> 启用在线优先
              </label>
            </div>
            <div style="display:flex;gap:6px;">
              <select data-ai-role style="padding:4px 6px;border-radius:6px;background:#0d1c30;color:#fff;border:1px solid rgba(255,255,255,0.2);">
                ${askTargets.map((r) => `<option value="${esc(r.id)}" ${r.id === defaultAskRole ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}
              </select>
              <input type="text" data-ai-input placeholder="输入课堂问题，按回车或点击提问…" style="flex:1;padding:6px 10px;border-radius:6px;background:#0d1c30;color:#fff;border:1px solid rgba(255,255,255,0.2);">
              <button type="button" class="ag-btn ag-btn-secondary ag-btn-sm" data-ai-send>提问</button>
            </div>
            <div data-ai-reply style="font-size:12px;color:#cbd5e1;min-height:20px;">
              ${lastAiReply ? `<strong>[${esc(lastAiReply.source === 'deepseek-online' ? '在线 AI' : '本地离线')}]</strong> ${esc(lastAiReply.answer)}` : '提示：关闭在线开关后绝不发起联网请求；离线自动回退本地专业问答。'}
            </div>
          </div>
        </div>
      </section>
    `;

    host.querySelectorAll('[data-switch-hero]').forEach((btn) => {
      btn.addEventListener('click', () => {
        runtime.setHero(btn.dataset.switchHero);
        renderPhase();
      });
    });

    const enterPc = () => {
      if (runtime.getState().paused) return;
      const scene = host.querySelector('[data-office-scene]');
      scene?.classList.add('is-zooming-in');
      runtime.lifecycle.setTimeout(() => {
        runtime.setPhase('desktop');
        renderPhase();
      }, 240);
    };
    host.querySelectorAll('[data-enter-pc]').forEach((btn) => btn.addEventListener('click', enterPc));

    host.querySelector('[data-next-act]')?.addEventListener('click', () => {
      runtime.jumpToAct(st.actIndex + 1, { isJumpIn: false });
      renderPhase();
    });

    host.querySelector('[data-ai-toggle]')?.addEventListener('change', (e) => {
      aiEnabled = Boolean(e.target.checked);
    });

    const sendAsk = async () => {
      const roleId = host.querySelector('[data-ai-role]')?.value || defaultAskRole;
      const inputEl = host.querySelector('[data-ai-input]');
      const replyEl = host.querySelector('[data-ai-reply]');
      const q = inputEl?.value?.trim();
      if (!q || !replyEl) return;
      replyEl.textContent = '正在获取同事回复…';
      const res = await askCharacterAi(roleId, q);
      lastAiReply = res;
      if (!destroyed && replyEl.isConnected) {
        const srcTag = res?.source === 'deepseek-online' ? '在线 AI' : '本地离线';
        replyEl.innerHTML = `<strong>[${esc(srcTag)}]</strong> ${esc(res?.answer || '')}`;
      }
      if (inputEl) inputEl.value = '';
    };
    host.querySelector('[data-ai-send]')?.addEventListener('click', sendAsk);
    host.querySelector('[data-ai-input]')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') sendAsk();
    });
  }

  function mountLabPanelInside(bodyEl) {
    const m = runtime.manifest;
    const stNow = runtime.getState();
    const pred = m.fiveStepLoop?.prediction;
    const predDone = pred?.evidenceKey ? stNow.evidence[pred.evidenceKey] : null;
    bodyEl.innerHTML = `
      <div class="ag14-lab-shell" data-lab-shell>
        ${pred ? `
          <div class="ag14-lab-card" data-prediction-card>
            <div class="ag14-lab-card-title">
              <span>① 先做预测</span>
              ${predDone ? '<span class="ag14-lab-badge is-done">已完成</span>' : ''}
            </div>
            <div class="ag14-lab-card-desc">${esc(runtime.renderText(pred.prompt))}</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              ${(pred.choices || []).map((c) => `
                <button type="button" class="ag14-lab-choice-btn ${predDone?.payload?.choiceId === c.id ? 'is-selected' : ''}" data-pred-choice="${esc(c.id)}">
                  ${esc(runtime.renderText(c.label))}
                </button>
              `).join('')}
            </div>
            <div class="ag14-lab-feedback" data-pred-feedback>${predDone ? esc(predDone.payload?.feedback || '') : ''}</div>
          </div>
        ` : ''}
        <div class="ag14-lab-card">
          <div class="ag14-lab-card-title">
            <span>②③ 核心操作与可复现错误修复 · 工具：<code>${esc(m.lab?.primaryToolId || '')}</code></span>
            <span class="ag14-lab-badge">${esc(m.realSql?.sandboxLabel || '沙盒实算')}</span>
          </div>
          <div class="ag14-lab-card-desc">
            <strong>核心任务：</strong>${esc(runtime.renderText(m.fiveStepLoop?.coreAction?.prompt || ''))}<br>
            <strong>错误复现与修复：</strong>${esc(runtime.renderText(m.fiveStepLoop?.reproducibleErrorAndFix?.errorPrompt || ''))}
          </div>
          <div data-plugin-tool-host></div>
        </div>
      </div>
    `;

    bodyEl.querySelectorAll('[data-pred-choice]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = runtime.recordPrediction(btn.dataset.predChoice);
        bodyEl.querySelectorAll('[data-pred-choice]').forEach((b) => {
          b.classList.toggle('is-selected', b.dataset.predChoice === btn.dataset.predChoice);
        });
        const fb = bodyEl.querySelector('[data-pred-feedback]');
        if (fb) fb.textContent = res.feedback || res.message || '';
        renderTopbar();
      });
    });

    const toolHost = bodyEl.querySelector('[data-plugin-tool-host]');
    if (pluginMod && typeof pluginMod.mountTool === 'function') {
      try {
        const handleResult = (payload) => {
          const actName = payload?.action || 'plugin_compute';
          const evaluated = runtime.applyLabResult(m.lab.primaryToolId, actName, payload);
          renderTopbar();
          return evaluated;
        };
        const executeRemoteSql = async ({ episodeId, sql, db, paused: isPaused }) => {
          const resp = await fetch('/api/platform/db/execute', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              episodeId: episodeId || m.meta.episodeId,
              runMode: runtime.getState().runMode,
              sql,
              database: db,
              paused: Boolean(isPaused || runtime.getState().paused),
            }),
          });
          if (!resp.ok) {
            return {
              ok: false,
              executionCategory: 'teaching-simulation',
              executionLabel: '真实执行器不可用（请切回教学模拟）',
              errors: [{ code: `HTTP_${resp.status}`, message: '受控真实数据库服务不可达，请由教师确认切换至教学模拟模式。' }],
            };
          }
          return resp.json();
        };
        const inst = pluginMod.mountTool(toolHost, m.lab.primaryToolId, {
          manifest: m,
          episodeId: m.meta.episodeId,
          heroId: stNow.heroId,
          runtime,
          bus: platformBus,
          config: m.lab?.config || {},
          labLogic: ctx._labLogic || null,
          initialState: stNow.labState,
          paused: stNow.paused,
          runMode: stNow.runMode,
          executeRemoteSql,
          onResult: handleResult,
          onComputeResult: handleResult,
        });
        activeSubMounts.labTool = inst;
        return () => inst?.destroy?.();
      } catch (err) {
        console.warn('[unified-classroom] plugin mountTool fallback:', err?.message || err);
      }
    }

    toolHost.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:8px;">
        <label style="font-size:12px;color:#94a3b8;">自定义动作名与 JSON 输入参数（改变输入实时调用本课 <code>lab-logic.js</code> 重算）：</label>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <input type="text" data-lab-action value="execute" style="width:180px;padding:6px 8px;border-radius:6px;background:#0a1524;color:#fff;border:1px solid rgba(255,255,255,0.2);">
          <button type="button" class="ag-btn ag-btn-primary ag-btn-sm" data-lab-run>执行动态计算</button>
        </div>
        <textarea data-lab-input rows="4" style="width:100%;box-sizing:border-box;padding:8px;border-radius:6px;background:#0a1524;color:#e2e8f0;font-family:Consolas,monospace;font-size:13px;border:1px solid rgba(255,255,255,0.2);">{}</textarea>
        <pre data-lab-output style="margin:0;padding:10px;border-radius:6px;background:#07101c;color:#93c5fd;font-size:12px;max-height:180px;overflow:auto;">等待运行…</pre>
      </div>
    `;
    toolHost.querySelector('[data-lab-run]')?.addEventListener('click', async () => {
      const actName = toolHost.querySelector('[data-lab-action]')?.value?.trim() || 'execute';
      const rawJson = toolHost.querySelector('[data-lab-input]')?.value || '{}';
      const outEl = toolHost.querySelector('[data-lab-output]');
      try {
        const parsed = JSON.parse(rawJson);
        const res = await runtime.runLabAction(actName, parsed);
        if (outEl) outEl.textContent = JSON.stringify(res, null, 2);
        renderTopbar();
      } catch (err) {
        if (outEl) outEl.textContent = `输入 JSON 解析错误：${err.message}`;
      }
    });
    return null;
  }

  function mountDesktopPhase(host) {
    const m = runtime.manifest;
    const st = runtime.getState();

    // 优先对接 ui-desktop 的共享 Win11 桌面 + 办公应用套件 + 学科插件实验台窗口
    if (typeof sharedModules.desktop?.mountDesktop === 'function') {
      let deskRef = null;
      const sharedApps = typeof sharedModules.apps?.createSharedApps === 'function'
        ? sharedModules.apps.createSharedApps({
            manifest: m,
            runtime,
            heroId: st.heroId,
            actId: runtime.getCurrentAct()?.id,
            actIndex: st.actIndex + 1,
            runMode: st.runMode === 'real' ? 'sqlserver-live' : (m.lab?.executionCategory || 'sandbox-compute'),
            quiet: st.quiet,
            paused: st.paused,
            bus: platformBus,
            aiAudio: activeSubMounts.aiAudio,
            initialEvidence: st.evidence,
            getEvidenceMap: () => runtime.getState().evidence,
            getOperationLog: () => runtime.getState().operationLog,
            onEvidence: (key, entry) => {
              runtime.getState().evidence[key] = entry;
              renderTopbar();
            },
          })
        : null;
      activeSubMounts.apps = sharedApps;

      // 构造本课核心互动实验台窗口（使用 primaryToolId 作为规范 ID 覆盖自动注册，彻底避免桌面/任务栏重复双图标）
      const primaryToolId = m.lab?.primaryToolId || 'lab';
      const labIconMeta = (m.desktop?.icons || []).find(
        (i) => i.appId === primaryToolId || i.appId === 'lab' || i.id === primaryToolId
      );
      const labAppDescriptor = {
        id: primaryToolId,
        aliases: primaryToolId === 'lab' ? ['ssms', 'workbench'] : ['lab', 'ssms', 'workbench'],
        order: 5,
        label: labIconMeta?.label || '核心实验台',
        title: `⚡ ${m.meta.title} · 互动实验台`,
        icon: labIconMeta?.icon || (primaryToolId.includes('ssms') ? 'ssms' : primaryToolId.includes('er') ? 'er' : 'terminal'),
        pin: true,
        desktop: true,
        max: false,
        mount(bodyEl) {
          return mountLabPanelInside(bodyEl);
        },
      };

      const extraApps = [
        ...(sharedApps ? sharedApps.listAppDescriptors() : []),
        labAppDescriptor,
      ];

      deskRef = sharedModules.desktop.mountDesktop(host, {
        manifest: m,
        runtime,
        heroId: st.heroId,
        currentActId: runtime.getCurrentAct()?.id,
        currentActIndex: st.actIndex + 1,
        runMode: st.runMode === 'real' ? 'sqlserver-live' : (m.lab?.executionCategory || 'sandbox-compute'),
        envBadge: {
          mode: st.runMode === 'real' ? 'sqlserver-live' : (m.lab?.executionCategory || 'sandbox-compute'),
          label: st.runMode === 'real' ? '真实环境（已选）' : (m.realSql?.sandboxLabel || '沙盒实算'),
        },
        bus: platformBus,
        quiet: st.quiet,
        paused: st.paused,
        includeBuiltInExplorer: !sharedApps,
        extraApps,
        onBackToOffice: () => {
          runtime.setPhase('office');
          renderPhase();
        },
        onWindowState: ({ focusedId, openIds }) => {
          shortcutManager?.popEscLayer?.('ag14-shared-desktop-win');
          if (focusedId && Array.isArray(openIds) && openIds.length > 0) {
            shortcutManager?.pushEscLayer?.({
              id: 'ag14-shared-desktop-win',
              priority: 5,
              onDismiss: () => {
                deskRef?.closeWindow?.(focusedId);
              },
            });
          }
        },
      });
      activeSubMounts.desktop = deskRef;
      // 进入桌面自动打开本课核心实验台（使用 primaryToolId）
      deskRef.openWindow(primaryToolId);
      return;
    }

    // 内建完整 Win11 虚拟办公桌面 + 窗口管理 + 全套办公/实验应用回退
    const icons = Array.isArray(m.desktop?.icons) ? m.desktop.icons : [];
    host.innerHTML = `
      <div class="ag14-desktop-root" data-work-desktop>
        <div class="ag14-desktop-canvas" data-desktop-canvas>
          <div class="ag14-desktop-icons">
            ${icons.map((ic) => `
              <button type="button" class="ag14-icon-btn" data-open-app="${esc(ic.appId)}" title="${esc(ic.label)}">
                <span class="ag14-icon-glyph">${esc(ic.icon || '📄')}</span>
                <span>${esc(ic.label)}</span>
              </button>
            `).join('')}
            <button type="button" class="ag14-icon-btn" data-open-app="recycle-bin" title="回收站">
              <span class="ag14-icon-glyph">🗑️</span>
              <span>回收站</span>
            </button>
          </div>
          <div data-window-layer style="position:absolute;inset:0;pointer-events:none;z-index:10;"></div>
        </div>
        <div class="ag14-taskbar" data-taskbar>
          <div style="display:flex;align-items:center;gap:8px;">
            <button type="button" class="ag14-task-btn" data-open-app="lab">⚡ 核心实验台</button>
            <button type="button" class="ag14-task-btn" data-open-app="handoff-desk">✅ 交接验收</button>
          </div>
          <div class="ag14-taskbar-apps" data-taskbar-apps></div>
          <div style="display:flex;align-items:center;gap:8px;font-size:12px;color:#cbd5e1;">
            <span>${esc(m.desktop?.vfs?.virtualDriveLabel || '模拟盘 (V:)')}</span>
          </div>
        </div>
      </div>
    `;

    const winLayer = host.querySelector('[data-window-layer]');
    const taskbarApps = host.querySelector('[data-taskbar-apps]');

    function syncTaskbar() {
      if (!taskbarApps || destroyed) return;
      taskbarApps.innerHTML = Array.from(openWindows.values()).map((w) => `
        <button type="button" class="ag14-task-btn ${w.id === focusedWinId && !w.minimized ? 'is-active' : ''}" data-task-win="${esc(w.id)}">
          ${esc(w.title)}
        </button>
      `).join('');
      taskbarApps.querySelectorAll('[data-task-win]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.taskWin;
          const w = openWindows.get(id);
          if (!w) return;
          if (w.minimized || focusedWinId !== id) {
            focusWin(id);
          } else {
            minimizeWin(id);
          }
        });
      });
    }

    function focusWin(id) {
      const w = openWindows.get(id);
      if (!w) return;
      zTop += 1;
      w.minimized = false;
      w.el.classList.remove('is-minimized');
      w.el.style.zIndex = String(zTop);
      for (const other of openWindows.values()) {
        other.el.classList.toggle('is-focused', other.id === id);
      }
      focusedWinId = id;
      syncTaskbar();
    }

    function minimizeWin(id) {
      const w = openWindows.get(id);
      if (!w) return;
      w.minimized = true;
      w.el.classList.add('is-minimized');
      if (focusedWinId === id) focusedWinId = null;
      syncTaskbar();
    }

    function closeWin(id) {
      const w = openWindows.get(id);
      if (!w) return;
      try {
        w.onDestroy?.();
      } catch {
        // ignore
      }
      w.el.remove();
      openWindows.delete(id);
      shortcutManager?.popEscLayer?.(`ag14-win-${id}`);
      if (focusedWinId === id) focusedWinId = null;
      syncTaskbar();
    }

    function openAppWindow(appId) {
      if (openWindows.has(appId)) {
        focusWin(appId);
        return;
      }

      const metaMap = {
        lab: { title: `⚡ 核心互动实验台 · ${m.meta.title}`, w: 780, h: 520, x: 118, y: 18 },
        mail: { title: '✉️ 星火邮箱 (SparkMail)', w: 620, h: 460, x: 160, y: 36 },
        chat: { title: '💬 工作群聊 (WorkChat)', w: 500, h: 460, x: 240, y: 48 },
        handbook: { title: `📘 ${m.apps?.handbook?.title || '值班手册'}`, w: 560, h: 460, x: 190, y: 42 },
        'business-viewer': { title: `📋 ${m.apps?.businessViewer?.title || '业务单据台'}`, w: 640, h: 460, x: 150, y: 32 },
        'handoff-desk': { title: `✅ ${m.apps?.handoffDesk?.title || '任务交接与证据验收台'}`, w: 680, h: 500, x: 140, y: 26 },
        'file-explorer': { title: '🖥️ 此电脑 · 资源管理器', w: 600, h: 420, x: 175, y: 52 },
        'recycle-bin': { title: '🗑️ 回收站（虚拟练习文件）', w: 520, h: 380, x: 210, y: 68 },
      };
      const cfg = metaMap[appId] || { title: appId, w: 600, h: 440, x: 140, y: 40 };
      const canvasRect = host.querySelector('[data-desktop-canvas]')?.getBoundingClientRect();
      const maxW = Math.max(360, (canvasRect?.width || 1000) - 24);
      const maxH = Math.max(260, (canvasRect?.height || 620) - 24);
      const width = Math.min(cfg.w, maxW);
      const height = Math.min(cfg.h, maxH);
      const left = Math.min(cfg.x + openWindows.size * 18, Math.max(10, maxW - width));
      const top = Math.min(cfg.y + openWindows.size * 14, Math.max(8, maxH - height));

      const winEl = document.createElement('section');
      winEl.className = 'ag14-win';
      winEl.dataset.appWindow = appId;
      winEl.style.cssText = `left:${left}px;top:${top}px;width:${width}px;height:${height}px;pointer-events:auto;`;
      winEl.innerHTML = `
        <header class="ag14-win-titlebar">
          <div class="ag14-win-title">${esc(cfg.title)}</div>
          <div class="ag14-win-controls">
            <button type="button" class="ag14-win-ctrl" data-wact="min" title="最小化">─</button>
            <button type="button" class="ag14-win-ctrl" data-wact="max" title="最大化/还原">□</button>
            <button type="button" class="ag14-win-ctrl is-close" data-wact="close" title="关闭">✕</button>
          </div>
        </header>
        <div class="ag14-win-body" data-win-body></div>
        <div class="ag14-win-resize" data-win-resize title="拖动调整窗口大小"></div>
      `;

      winLayer.appendChild(winEl);
      const bodyEl = winEl.querySelector('[data-win-body]');
      const titlebar = winEl.querySelector('.ag14-win-titlebar');
      const resizeHandle = winEl.querySelector('[data-win-resize]');

      const winRec = { id: appId, title: cfg.title, el: winEl, minimized: false, onDestroy: null };
      openWindows.set(appId, winRec);

      // 窗口拖动
      titlebar.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button')) return;
        focusWin(appId);
        if (winEl.classList.contains('is-maximized')) return;
        const startX = e.clientX;
        const startY = e.clientY;
        const startL = winEl.offsetLeft;
        const startT = winEl.offsetTop;
        const onMove = (ev) => {
          winEl.style.left = `${Math.max(0, startL + ev.clientX - startX)}px`;
          winEl.style.top = `${Math.max(0, startT + ev.clientY - startY)}px`;
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
      // 双击标题栏最大化/还原（严禁重复独立全屏按钮）
      titlebar.addEventListener('dblclick', (e) => {
        if (e.target.closest('button')) return;
        winEl.classList.toggle('is-maximized');
      });
      // 缩放
      resizeHandle.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        focusWin(appId);
        const startX = e.clientX;
        const startY = e.clientY;
        const startW = winEl.offsetWidth;
        const startH = winEl.offsetHeight;
        const onMove = (ev) => {
          winEl.style.width = `${Math.max(340, startW + ev.clientX - startX)}px`;
          winEl.style.height = `${Math.max(240, startH + ev.clientY - startY)}px`;
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });

      winEl.addEventListener('pointerdown', () => focusWin(appId));
      winEl.querySelector('[data-wact="min"]')?.addEventListener('click', () => minimizeWin(appId));
      winEl.querySelector('[data-wact="max"]')?.addEventListener('click', () => winEl.classList.toggle('is-maximized'));
      winEl.querySelector('[data-wact="close"]')?.addEventListener('click', () => closeWin(appId));

      // Esc 优先关闭顶层窗口（按 AG14 §四.3）
      shortcutManager?.pushEscLayer?.({
        id: `ag14-win-${appId}`,
        priority: 5,
        onDismiss: () => closeWin(appId),
      });

      winRec.onDestroy = renderAppBody(appId, bodyEl);
      focusWin(appId);
    }

    function renderAppBody(appId, bodyEl) {
      const stNow = runtime.getState();

      if (appId === 'lab') {
        const pred = m.fiveStepLoop?.prediction;
        const predDone = pred?.evidenceKey ? stNow.evidence[pred.evidenceKey] : null;
        bodyEl.innerHTML = `
          ${pred ? `
            <div class="ag14-card" data-prediction-card>
              <div style="font-weight:700;margin-bottom:6px;">① 先做预测 ${predDone ? '<span class="ag-badge ag-badge-teal">已完成</span>' : ''}</div>
              <div style="margin-bottom:8px;">${esc(runtime.renderText(pred.prompt))}</div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                ${(pred.choices || []).map((c) => `
                  <button type="button" class="ag-btn ${predDone?.payload?.choiceId === c.id ? 'ag-btn-primary' : 'ag-btn-secondary'} ag-btn-sm" data-pred-choice="${esc(c.id)}">
                    ${esc(runtime.renderText(c.label))}
                  </button>
                `).join('')}
              </div>
              <div data-pred-feedback style="margin-top:8px;font-size:13px;color:#fde68a;">
                ${predDone ? esc(predDone.payload?.feedback || '') : ''}
              </div>
            </div>
          ` : ''}
          <div class="ag14-card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:6px;">
              <strong>②③ 核心操作与可复现错误修复 · 工具：${esc(m.lab?.primaryToolId || '')}</strong>
              <span class="ag14-pill is-sandbox">${esc(m.realSql?.sandboxLabel || '沙盒实算')}</span>
            </div>
            <div style="font-size:13px;color:#cbd5e1;margin-bottom:8px;">
              核心任务：${esc(runtime.renderText(m.fiveStepLoop?.coreAction?.prompt || ''))}<br>
              错误复现与修复：${esc(runtime.renderText(m.fiveStepLoop?.reproducibleErrorAndFix?.errorPrompt || ''))}
            </div>
            <div data-plugin-tool-host></div>
          </div>
        `;

        bodyEl.querySelectorAll('[data-pred-choice]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const res = runtime.recordPrediction(btn.dataset.predChoice);
            const fb = bodyEl.querySelector('[data-pred-feedback]');
            if (fb) fb.textContent = res.feedback || res.message || '';
            renderTopbar();
          });
        });

        const toolHost = bodyEl.querySelector('[data-plugin-tool-host]');
        // 若学科插件提供 mountTool，直接挂载真实插件组件！
        if (pluginMod && typeof pluginMod.mountTool === 'function') {
          try {
            const inst = pluginMod.mountTool(toolHost, m.lab.primaryToolId, {
              manifest: m,
              runtime,
              labLogic: ctx._labLogic || null,
              initialState: stNow.labState,
              paused: stNow.paused,
              runMode: stNow.runMode,
              onComputeResult: (result) => {
                runtime.applyLabResult(m.lab.primaryToolId, 'plugin_compute', result);
                renderTopbar();
              },
            });
            activeSubMounts.labTool = inst;
            return () => inst?.destroy?.();
          } catch (err) {
            console.warn('[unified-classroom] plugin mountTool fallback:', err?.message || err);
          }
        }

        // 通用声明式动态 lab-logic.js 运行面板回退（真正调用单课 lab-logic.compute，绝不写死成功！）
        toolHost.innerHTML = `
          <div style="display:flex;flex-direction:column;gap:8px;">
            <label style="font-size:12px;color:#94a3b8;">自定义动作名与 JSON 输入参数（改变输入实时调用本课 <code>lab-logic.js</code> 重算）：</label>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <input type="text" data-lab-action value="execute" style="width:180px;padding:6px 8px;border-radius:6px;background:#0a1524;color:#fff;border:1px solid rgba(255,255,255,0.2);">
              <button type="button" class="ag-btn ag-btn-primary ag-btn-sm" data-lab-run>执行动态计算</button>
            </div>
            <textarea data-lab-input rows="4" style="width:100%;box-sizing:border-box;padding:8px;border-radius:6px;background:#0a1524;color:#e2e8f0;font-family:Consolas,monospace;font-size:13px;border:1px solid rgba(255,255,255,0.2);">{}</textarea>
            <pre data-lab-output style="margin:0;padding:10px;border-radius:6px;background:#07101c;color:#93c5fd;font-size:12px;max-height:180px;overflow:auto;">等待运行…</pre>
          </div>
        `;
        toolHost.querySelector('[data-lab-run]')?.addEventListener('click', async () => {
          const actName = toolHost.querySelector('[data-lab-action]')?.value?.trim() || 'execute';
          const rawJson = toolHost.querySelector('[data-lab-input]')?.value || '{}';
          const outEl = toolHost.querySelector('[data-lab-output]');
          try {
            const parsed = JSON.parse(rawJson);
            const res = await runtime.runLabAction(actName, parsed);
            if (outEl) outEl.textContent = JSON.stringify(res, null, 2);
            renderTopbar();
          } catch (err) {
            if (outEl) outEl.textContent = `输入 JSON 解析错误：${err.message}`;
          }
        });
        return null;
      }

      if (appId === 'mail') {
        const inbox = Array.isArray(m.apps?.mail?.inbox) ? m.apps.mail.inbox : [];
        bodyEl.innerHTML = inbox.length
          ? inbox.map((mail) => {
              const sender = findRole(mail.fromRoleId);
              const rep = stNow.mailReplies[mail.id];
              return `
                <article class="ag14-card" data-mail-id="${esc(mail.id)}">
                  <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
                    <strong>${esc(runtime.renderText(mail.subject))}</strong>
                    <span style="font-size:12px;color:#94a3b8;">${esc(sender.name)} · ${esc(mail.timestamp || '')}</span>
                  </div>
                  <p style="margin:6px 0 10px;color:#e2e8f0;">${esc(runtime.renderText(mail.body))}</p>
                  ${Array.isArray(mail.replyOptions) && mail.replyOptions.length ? `
                    <div style="display:flex;flex-direction:column;gap:6px;">
                      ${mail.replyOptions.map((opt) => `
                        <button type="button" class="ag-btn ${rep?.optionId === opt.id ? 'ag-btn-primary' : 'ag-btn-secondary'} ag-btn-sm" style="text-align:left;" data-mail-reply="${esc(mail.id)}" data-opt-id="${esc(opt.id)}">
                          ${esc(runtime.renderText(opt.label))}
                        </button>
                      `).join('')}
                    </div>
                  ` : ''}
                  <div data-mail-fb="${esc(mail.id)}" style="margin-top:8px;font-size:13px;color:${rep?.isCorrect ? '#86efac' : '#fde68a'};">
                    ${rep ? `${rep.isCorrect ? '✅' : '⚠️'} ${esc(rep.feedback)}` : ''}
                  </div>
                </article>
              `;
            }).join('')
          : '<p>收件箱暂无邮件。</p>';

        bodyEl.querySelectorAll('[data-mail-reply]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const res = runtime.replyMail(btn.dataset.mailReply, btn.dataset.optId);
            const fb = bodyEl.querySelector(`[data-mail-fb="${CSS.escape(btn.dataset.mailReply)}"]`);
            if (fb) {
              fb.style.color = res.isCorrect ? '#86efac' : '#fca5a5';
              fb.textContent = `${res.isCorrect ? '✅' : '⚠️'} ${res.feedback || res.message || ''}`;
            }
            renderTopbar();
          });
        });
        return null;
      }

      if (appId === 'chat') {
        const renderChatList = () => {
          const logs = runtime.getState().chatLog;
          bodyEl.innerHTML = logs.length
            ? logs.map((msg) => {
                const sender = findRole(msg.senderRoleId);
                return `
                  <div class="ag14-card" style="margin-bottom:8px;">
                    <div style="font-size:12px;color:#93c5fd;margin-bottom:4px;">${esc(sender.name)}</div>
                    <div>${esc(msg.text)}</div>
                  </div>
                `;
              }).join('')
            : '<p>群聊暂无消息。</p>';
        };
        renderChatList();
        const unsub = runtime.busScope.on('app:chat-send', renderChatList);
        return () => unsub();
      }

      if (appId === 'handbook') {
        const sections = Array.isArray(m.apps?.handbook?.sections) ? m.apps.handbook.sections : [];
        bodyEl.innerHTML = sections.map((sec) => `
          <div class="ag14-card">
            <h4 style="margin:0 0 6px;color:#f5a64a;">${esc(runtime.renderText(sec.title))}</h4>
            <p style="margin:0 0 8px;white-space:pre-wrap;">${esc(runtime.renderText(sec.content))}</p>
            ${Array.isArray(sec.checklist) ? sec.checklist.map((ck) => `
              <label style="display:flex;align-items:center;gap:6px;margin:4px 0;cursor:pointer;">
                <input type="checkbox" data-hb-chk="${esc(ck.id)}" ${stNow.completedHandbookChecks.has(ck.id) ? 'checked' : ''}>
                <span>${esc(runtime.renderText(ck.label))}</span>
              </label>
            `).join('') : ''}
          </div>
        `).join('');
        bodyEl.querySelectorAll('[data-hb-chk]').forEach((cb) => {
          cb.addEventListener('change', () => runtime.toggleHandbookCheck(cb.dataset.hbChk));
        });
        return null;
      }

      if (appId === 'business-viewer') {
        const items = Array.isArray(m.apps?.businessViewer?.items) ? m.apps.businessViewer.items : [];
        bodyEl.innerHTML = items.map((item) => {
          let inner = '';
          if (item.kind === 'table' && item.data?.columns) {
            inner = `
              <table class="ag14-data-table" style="width:100%;border-collapse:collapse;font-size:13px;">
                <thead><tr>${item.data.columns.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>
                <tbody>${(item.data.rows || []).map((row) => `<tr>${row.map((v) => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody>
              </table>
            `;
          } else {
            inner = `<pre style="margin:0;white-space:pre-wrap;font-size:13px;color:#dbeafe;">${esc(typeof item.data === 'string' ? item.data : JSON.stringify(item.data, null, 2))}</pre>`;
          }
          return `
            <div class="ag14-card">
              <div style="font-weight:700;margin-bottom:6px;">${esc(runtime.renderText(item.label))}</div>
              ${inner}
              ${item.notes ? `<div style="margin-top:6px;font-size:12px;color:#fbbf24;">${esc(runtime.renderText(item.notes))}</div>` : ''}
            </div>
          `;
        }).join('');
        return null;
      }

      if (appId === 'handoff-desk') {
        const renderHandoff = () => {
          const five = runtime.getFiveStepStatus();
          const impactSpec = m.fiveStepLoop?.businessImpact;
          const delivSpec = m.fiveStepLoop?.deliverable;
          const impactEv = impactSpec?.evidenceKey ? runtime.getState().evidence[impactSpec.evidenceKey] : null;
          bodyEl.innerHTML = `
            <div class="ag14-card">
              <strong>五步教学闭环验收清单（${five.completedCount}/${five.total}）</strong>
              <ul style="margin:8px 0 0;padding-left:18px;">
                ${five.items.map((it) => `<li style="margin:4px 0;color:${it.done ? '#86efac' : '#cbd5e1'};">${it.done ? '✅' : '⬜'} ${esc(it.label)} <code>(${esc(it.key)})</code></li>`).join('')}
              </ul>
            </div>
            ${impactSpec ? `
              <div class="ag14-card">
                <strong>④ 用操作结果解释业务影响</strong>
                <p style="margin:6px 0;font-size:13px;">${esc(runtime.renderText(impactSpec.prompt))}</p>
                <textarea data-impact-text rows="3" style="width:100%;box-sizing:border-box;padding:8px;border-radius:6px;background:#0a1524;color:#fff;border:1px solid rgba(255,255,255,0.2);" placeholder="结合沙盒或查询结果写出业务影响说明…">${esc(impactEv?.payload?.explanation || '')}</textarea>
                <div style="margin-top:8px;display:flex;gap:8px;align-items:center;">
                  <button type="button" class="ag-btn ag-btn-secondary ag-btn-sm" data-save-impact>提交业务影响解释</button>
                  <span data-impact-fb style="font-size:12px;color:#86efac;"></span>
                </div>
              </div>
            ` : ''}
            <div class="ag14-card">
              <strong>⑤ 最终工作交付：${esc(runtime.renderText(delivSpec?.title || '本课交接单'))}</strong>
              <div style="margin-top:8px;display:flex;gap:10px;flex-wrap:wrap;">
                <button type="button" class="ag-btn ag-btn-primary ag-btn-sm" data-submit-deliv>提交验收并签收</button>
                <button type="button" class="ag-btn ag-btn-secondary ag-btn-sm" data-export-handoff>导出交接单 JSON</button>
              </div>
              <div data-deliv-fb style="margin-top:8px;font-size:13px;color:#fde68a;"></div>
            </div>
          `;

          bodyEl.querySelector('[data-save-impact]')?.addEventListener('click', () => {
            const val = bodyEl.querySelector('[data-impact-text]')?.value || '';
            const res = runtime.recordBusinessImpact(val);
            const fb = bodyEl.querySelector('[data-impact-fb]');
            if (fb) fb.textContent = res.feedback || res.message || '';
            renderTopbar();
            if (res.ok) renderHandoff();
          });

          bodyEl.querySelector('[data-submit-deliv]')?.addEventListener('click', () => {
            const res = runtime.submitDeliverable();
            const fb = bodyEl.querySelector('[data-deliv-fb]');
            if (fb) {
              fb.style.color = res.ok ? '#86efac' : '#fca5a5';
              fb.textContent = res.message || '';
            }
            renderTopbar();
          });

          bodyEl.querySelector('[data-export-handoff]')?.addEventListener('click', () => {
            const payload = runtime.exportHandoff();
            const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${m.meta.episodeId}-handoff-${Date.now()}.json`;
            a.click();
            URL.revokeObjectURL(url);
          });
        };
        renderHandoff();
        const unsub = runtime.busScope.on('lesson:evidence-updated', renderHandoff);
        return () => unsub();
      }

      if (appId === 'file-explorer') {
        const renderFiles = () => {
          const vfs = runtime.getState().vfs;
          bodyEl.innerHTML = `
            <div class="ag14-lab-banner">当前位置：<strong>${esc(vfs.driveLabel)}</strong>（教学模拟虚拟文件系统，不触碰教师机物理磁盘）</div>
            <table class="ag14-data-table" style="width:100%;border-collapse:collapse;font-size:13px;">
              <thead><tr><th>文件名</th><th>路径</th><th>大小</th><th>操作</th></tr></thead>
              <tbody>
                ${vfs.files.map((f) => `
                  <tr>
                    <td>${esc(f.name)}</td>
                    <td><code>${esc(f.path)}</code></td>
                    <td>${esc(f.sizeLabel || '-')}</td>
                    <td>
                      <button type="button" class="ag-btn ag-btn-ghost ag-btn-sm" data-view-file="${esc(f.id)}">查看</button>
                      ${f.deletableInRecycleBin ? `<button type="button" class="ag-btn ag-btn-ghost ag-btn-sm" data-del-file="${esc(f.id)}">移入回收站</button>` : '<span style="font-size:11px;color:#94a3b8;">只读</span>'}
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
            <pre data-file-preview style="margin-top:10px;padding:10px;border-radius:8px;background:#07101c;color:#cbd5e1;font-size:12px;display:none;"></pre>
          `;
          bodyEl.querySelectorAll('[data-view-file]').forEach((btn) => {
            btn.addEventListener('click', () => {
              const f = runtime.getState().vfs.files.find((x) => x.id === btn.dataset.viewFile);
              const pre = bodyEl.querySelector('[data-file-preview]');
              if (pre && f) {
                pre.style.display = 'block';
                pre.textContent = f.content || '(空虚拟文件)';
              }
            });
          });
          bodyEl.querySelectorAll('[data-del-file]').forEach((btn) => {
            btn.addEventListener('click', () => {
              runtime.deleteVirtualFile(btn.dataset.delFile);
              renderFiles();
            });
          });
        };
        renderFiles();
        const unsub = runtime.busScope.on('desktop:vfs-changed', renderFiles);
        return () => unsub();
      }

      if (appId === 'recycle-bin') {
        const renderBin = () => {
          const bin = runtime.getState().vfs.recycleBin;
          bodyEl.innerHTML = bin.length
            ? bin.map((f) => `
                <div class="ag14-card" style="display:flex;justify-content:space-between;align-items:center;">
                  <div><strong>${esc(f.name)}</strong> <span style="font-size:12px;color:#94a3b8;">${esc(f.path)}</span></div>
                  <button type="button" class="ag-btn ag-btn-secondary ag-btn-sm" data-restore-file="${esc(f.id)}">还原</button>
                </div>
              `).join('')
            : '<p style="color:#94a3b8;">回收站为空（仅处理本课许可的虚拟练习文件）。</p>';
          bodyEl.querySelectorAll('[data-restore-file]').forEach((btn) => {
            btn.addEventListener('click', () => {
              runtime.restoreVirtualFile(btn.dataset.restoreFile);
              renderBin();
            });
          });
        };
        renderBin();
        const unsub = runtime.busScope.on('desktop:vfs-changed', renderBin);
        return () => unsub();
      }

      bodyEl.innerHTML = `<p>应用 ${esc(appId)} 已就绪。</p>`;
      return null;
    }

    host.querySelectorAll('[data-open-app]').forEach((btn) => {
      btn.addEventListener('click', () => openAppWindow(btn.dataset.openApp));
    });

    // 进入桌面自动打开本课核心实验台，减少教师首步点击成本
    openAppWindow('lab');
  }

  // 顶部栏事件委托
  topbarEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cl-act]');
    if (!btn || !runtime) return;
    const act = btn.dataset.clAct;
    if (act === 'open-console') onRequestEscConsole();
    else if (act === 'toggle-quiet') onRequestToggleQuiet();
    else if (act === 'toggle-pause') onRequestTogglePause();
    else if (act === 'to-office') {
      runtime.setPhase('office');
      renderPhase();
    } else if (act === 'enter-computer') {
      runtime.setPhase('desktop');
      renderPhase();
    }
  });

  // 异步启动加载（manifest + 可选 lab-logic + 共享模块与学科插件）
  (async () => {
    try {
      const loaded = await loadLessonManifest({
        courseId: course.id,
        episodeId: episode.id,
      });
      if (destroyed) return;

      const labLogic = await loadLessonLogicModule(loaded.logicModuleUrl, {
        manifest: loaded.manifest,
        runMode: prefs.runMode || 'simulation',
      });
      if (destroyed) {
        labLogic?.destroy?.();
        return;
      }
      ctx._labLogic = labLogic;

      // 并行探测可选共享模块与对应学科插件（不存在时优雅回退内建实现，零报错）
      const pluginId = loaded.manifest.lab?.pluginId;
      const [openingMod, officeMod, desktopMod, appsMod, aiAudioMod, loadedPlugin] = await Promise.all([
        tryImportOptional('/shared/opening/index.js'),
        tryImportOptional('/shared/office/index.js'),
        tryImportOptional('/shared/desktop/index.js'),
        tryImportOptional('/shared/apps/index.js'),
        tryImportOptional('/shared/ai-audio/index.js'),
        pluginId ? (pluginRegistry.ensurePluginLoaded(pluginId).then((p) => p || tryImportOptional(`/plugins/${encodeURIComponent(pluginId)}/index.js`).then((m) => m?.default || m?.DATABASE_PLUGIN || m?.DUMMY_EXT_PLUGIN || m))) : Promise.resolve(null),
      ]);
      if (destroyed) {
        labLogic?.destroy?.();
        return;
      }

      sharedModules = {
        opening: openingMod,
        office: officeMod,
        desktop: desktopMod,
        apps: appsMod,
        aiAudio: aiAudioMod,
      };
      pluginMod = loadedPlugin || null;

      runtime = createLessonRuntime({
        manifest: loaded.manifest,
        labLogic,
        bus: platformBus,
        mode,
        runMode: prefs.runMode || 'simulation',
        initialSnapshot,
        initialStage,
        startMode,
        quiet,
        paused,
        onStateChange,
      });

      if (typeof sharedModules.aiAudio?.createAiAudioBridge === 'function') {
        activeSubMounts.aiAudio = sharedModules.aiAudio.createAiAudioBridge({
          manifest: loaded.manifest,
          runtime,
          bus: platformBus,
          quiet,
          paused,
        });
      }

      runtime.busScope.on('lesson:tick', ({ elapsedSeconds }) => {
        const el = topbarEl.querySelector('[data-cl-clock]');
        if (el) el.innerHTML = `${fmtClock(elapsedSeconds)}<span class="ag14-clock-total"> / 90:00</span>`;
      });

      // 只读验收探针（严禁暴露作弊写状态方法）
      window.__AG14_CLASSROOM__ = {
        getSnapshot: () => runtime?.getSnapshot?.() || null,
        getLifecycleCounts: () => runtime?.lifecycle?.getActiveCounts?.() || null,
        getPluginId: () => loaded.manifest.lab?.pluginId || null,
        exportHandoff: () => runtime?.exportHandoff?.() || null,
      };

      renderPhase();
      onStateChange(runtime.getSnapshot());
    } catch (err) {
      if (destroyed) return;
      viewportEl.innerHTML = `
        <div class="ag14-opening">
          <div class="ag14-opening-content">
            <div class="ag-badge ag-badge-amber">课堂加载异常</div>
            <h2 class="ag14-opening-title" style="font-size:28px;">无法加载本课运行清单</h2>
            <p class="ag14-opening-tagline">${esc(err?.message || String(err))}</p>
            <button type="button" class="ag-btn ag-btn-primary" data-err-exit>返回课程启动页</button>
          </div>
        </div>
      `;
      viewportEl.querySelector('[data-err-exit]')?.addEventListener('click', () => onExitToLaunch());
    }
  })();

  return {
    type: 'unified-classroom',
    getSnapshot: () => runtime?.getSnapshot?.() || initialSnapshot || { phase: 'opening', step: 1, seconds: 0 },
    exportHandoff: () => runtime?.exportHandoff?.() || null,
    setPause(nextPaused) {
      runtime?.setPaused?.(nextPaused);
      activeSubMounts.opening?.setPaused?.(nextPaused);
      if (nextPaused) activeSubMounts.opening?.pause?.();
      else activeSubMounts.opening?.resume?.();
      if (nextPaused) activeSubMounts.office?.pause?.();
      else activeSubMounts.office?.resume?.();
      activeSubMounts.desktop?.setPaused?.(nextPaused);
      activeSubMounts.aiAudio?.setPaused?.(nextPaused);
      activeSubMounts.labTool?.setPaused?.(nextPaused);
      renderTopbar();
    },
    setQuiet(nextQuiet) {
      runtime?.setQuiet?.(nextQuiet);
      activeSubMounts.opening?.setQuiet?.(nextQuiet);
      activeSubMounts.office?.setQuiet?.(nextQuiet);
      activeSubMounts.desktop?.setQuiet?.(nextQuiet);
      activeSubMounts.aiAudio?.setQuiet?.(nextQuiet);
      renderTopbar();
    },
    jumpStage(step) {
      if (!runtime) return;
      runtime.jumpToAct(Math.max(0, Number(step || 1) - 1), { isJumpIn: true });
      renderPhase();
    },
    switchHero(heroId) {
      if (!runtime) return;
      runtime.setHero(heroId);
      activeSubMounts.office?.setHero?.(heroId);
      renderPhase();
    },
    setRunMode(nextMode) {
      runtime?.setRunMode?.(nextMode);
      renderTopbar();
    },
    restartStory(opts = {}) {
      if (!runtime) return;
      runtime.restart({ resetLab: Boolean(opts.resetLab) });
      renderPhase();
    },
    applyPrefs() {},
    focusContent() {
      rootEl?.focus?.();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      shortcutManager?.popEscLayer?.('ag14-shared-desktop-win');
      for (const id of Array.from(openWindows.keys())) {
        shortcutManager?.popEscLayer?.(`ag14-win-${id}`);
      }
      cleanupSubMounts();
      try {
        activeSubMounts.aiAudio?.destroy?.();
      } catch {
        // ignore
      }
      activeSubMounts.aiAudio = null;
      runtime?.destroy?.('classroom-unmount');
      runtime = null;
      if (window.__AG14_CLASSROOM__) {
        delete window.__AG14_CLASSROOM__;
      }
      container.innerHTML = '';
    },
  };
}

export default mountUnifiedClassroom;
