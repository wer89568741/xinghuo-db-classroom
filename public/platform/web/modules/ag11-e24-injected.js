/**
 * AG11 ↔ AG06 E24 精细版运行期无侵入注入脚本
 * 由 AG11 server/serve.mjs 动态注入到 /runtime/e24/index.html 尾部，
 * 零修改 public/e24/ 源码，实现：
 * 1) 隐藏旧版顶部杂乱控制栏与原生暂停遮罩，消除双套菜单与旧 ABC 路径字样；
 * 2) 预演固定模拟，正式授课由教师决定是否连接本机实例。
 * 3) window capture 级键盘劫持（先于 E24 document capture），实现 Esc 内部弹层优先消费 + 无弹层时通知宿主打开 Esc 控制台，以及 Alt+M / F7 / F8 单源防重控场；
 * 4) 双向 postMessage 契约（ag11:e24:*）实现开场启动、快照恢复、跳幕、切主角、静音、定格暂停与安全退出清理。
 */
;(function (g) {
  'use strict';

  const params = new URLSearchParams(location.search);
  const inAg11 = params.get('ag11') === '1' || (window.parent && window.parent !== window);
  if (!inAg11) return;
  if (g.__AG11_E24_INJECTED__) return;
  g.__AG11_E24_INJECTED__ = true;

  const ORIGIN = location.origin;
  const $ = (sel) => document.querySelector(sel);

  // 1. 注入无侵入样式：隐藏 E24 旧版顶部工具条、顶部触发边缘及旧版暂停遮罩
  const style = document.createElement('style');
  style.id = 'ag11-e24-bridge-style';
  style.textContent = `
    #controls, #edge, #freeze { display: none !important; visibility: hidden !important; pointer-events: none !important; }
    .control-menu:has(.esc-quickbar) .run-fields,
    .control-menu:has(.esc-quickbar) .key-map,
    .control-menu:has(.esc-quickbar) .env-strip,
    .control-menu:has(.esc-quickbar) p:has(+.run-fields),
    .control-menu:has(.esc-quickbar) .shortline:has(#recent),
    .control-menu:has(.esc-quickbar) .esc-quickbar [data-act=quiet],
    .control-menu:has(.esc-quickbar) .esc-quickbar [data-act=pause] {display:none!important}
    body.ag11-low-perf *, body.ag11-low-perf *::before, body.ag11-low-perf *::after {
      transition-duration: 0.01ms !important;
      animation-duration: 0.01ms !important;
    }
  `;
  (document.head || document.documentElement).appendChild(style);

  function post(type, payload = {}) {
    try {
      window.parent.postMessage({ type, source: 'ag11-e24-iframe', ...payload }, ORIGIN);
    } catch {
      // 忽略跨源异常
    }
  }

  function getUI() {
    return g.UI24 || null;
  }

  const rehearsal = params.get('mode') === 'rehearsal';
  function ready() {
    const U = getUI();
    if(!U?.S?.sid || U.R.starting || U.R.busy) return false;
    post('ag11:e24:ready', { snapshot:buildSnapshot() });
    return true;
  }

  // The cover's teacher button is also an entry to the shared controls.
  document.addEventListener('click',event=>{
    if(rehearsal && event.target.closest('[data-act="env-panel"],[data-act="env-view-existing"],[data-act="env-create-space"],[data-act="new-run"],[data-act="recent"]')){
      event.preventDefault();event.stopImmediatePropagation();return;
    }
    if(event.target.closest('[data-act="menu"]')){
      event.preventDefault();event.stopImmediatePropagation();
      post('ag11:e24:esc-menu');
    }
  },true);

  function hasInternalOverlay() {
    const U = getUI();
    const R = U?.R || {};
    const S = U?.S || {};
    const layer = $('#layer');
    const popover = $('#popover');
    const crossing = $('#crossing');

    if (R.transition || (crossing && !crossing.hidden)) return { open: true, kind: 'transition' };
    if (R.envChoice || R.dialog || R.filePopup) return { open: true, kind: 'dialog' };
    if (R.popup || R.fsMenu) return { open: true, kind: 'popover' };
    if (R.startMenu) return { open: true, kind: 'startMenu' };
    if (R.talk || R.note) return { open: true, kind: 'talk' };
    if (typeof S.phone === 'number' && S.phone >= 0) return { open: true, kind: 'phone' };
    if (R.menu) return { open: true, kind: 'lesson-tools' };
    const isDomVisible = (el) => {
      if (!el) return false;
      if (el.children.length > 0) return true;
      const disp = el.style?.display;
      if (disp && disp !== 'none') return true;
      if (el.getAttribute('aria-hidden') === 'false') return true;
      return false;
    };
    if (isDomVisible(layer)) return { open: true, kind: 'layer-dom', el: layer };
    if (isDomVisible(popover)) return { open: true, kind: 'popover-dom', el: popover };
    return { open: false, kind: 'none' };
  }

  function buildSnapshot() {
    const U = getUI();
    const S = U?.S || {};
    const R = U?.R || {};
    const disk = Array.isArray(S.meta?.disk) ? S.meta.disk : [];
    const currentRunFiles = disk.filter((f) => f && f.isCurrentRun !== false).length;
    return {
      sid: S.sid,
      experimentId: S.experimentId || S.sid || '',
      experimentName: S.experimentName || '',
      spaceId: S.spaceId || S.meta?.root || '',
      filesCount: currentRunFiles,
      runMode: S.path === 'C' ? 'simulation' : 'real',
      root: S.meta?.root,
      isFixture: !!S.meta?.mockFixture,
      connected: !!R.sqlReady,
      readOnly: S.viewMode === 'view_existing' || !!R.envStatus?.activeSpace?.isProtectedLegacy,
      hasAI: !!R.hasAI,
      busy: !!(R.busy || S.pending),
      phase: S.phase || 'cover',
      step: Number(S.step || 1),
      hero: S.hero || 'chen',
      seconds: Number(S.seconds || 0),
      quiet: !!(R.quiet || S.quiet),
      paused: !!R.paused,
      volume: typeof S.volume === 'number' ? S.volume : 0.7,
      voice: S.voice || 'cached',
      font: typeof S.font === 'number' ? S.font : 1,
      hasOverlay: hasInternalOverlay().open,
    };
  }

  let lastSig = '';
  g.addEventListener('lesson-restored', () => emitState(true));
  function emitState(force = false) {
    const snap = buildSnapshot();
    const sig = JSON.stringify(snap);
    if (force || sig !== lastSig) {
      lastSig = sig;
      post('ag11:e24:state', { snapshot: snap });
    }
  }

  // 2. 精确同步宿主 F8 暂停（不弹 E24 自带 #freeze，保留全部暂停语义）
  function applyPause(wantPaused) {
    const U = getUI();
    if (!U || !U.R) return;
    const target = !!wantPaused;
    if (!!U.R.paused === target) {
      emitState(true);
      return;
    }
    // Use the lesson's pause control so the event queue, film and sound stay in sync.
    document.querySelector('#resume')?.click();
    emitState(true);
  }

  // 3. 精确同步宿主 F7 安静模式
  function applyQuiet(wantQuiet) {
    const U = getUI();
    if (!U || !U.R || !U.S) return;
    const target = !!wantQuiet;
    if (!!U.R.quiet!==target) U.quiet();
    emitState(true);
  }

  // 4. 快捷键捕获（window capture 必先于 E24 document capture）
  window.addEventListener(
    'keydown',
    (e) => {
      const k = e.key;
      const lower = k.toLowerCase();

      // F8：交由宿主统一状态机控制
      if (k === 'F8') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat) post('ag11:e24:key', { key: 'F8' });
        return;
      }

      // F7：交由宿主统一状态机控制
      if (k === 'F7') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat) post('ag11:e24:key', { key: 'F7' });
        return;
      }

      // Alt+M：交由宿主开关游戏式 Esc 教师控制台（禁止打开 E24 旧菜单）
      if (e.altKey && lower === 'm') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat) post('ag11:e24:toggle-menu');
        return;
      }

      // Escape：分层消费
      if (k === 'Escape') {
        const U = getUI();
        // F8 暂停状态下按 Esc：直接通知宿主打开/关闭 Esc 控制台（不解除暂停）
        if (U?.R?.paused) {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (!e.repeat) post('ag11:e24:esc-menu');
          return;
        }
        const ov = hasInternalOverlay();
        if (ov.open) {
          if (ov.kind === 'legacy-menu') {
            // 若不知何故打开了 E24 旧菜单，直接关闭并呼出 AG11 控制台
            e.preventDefault();
            e.stopImmediatePropagation();
            if (U?.R) {
              U.R.menu = null;
              U.render?.();
            }
            if (!e.repeat) post('ag11:e24:esc-menu');
            return;
          }
          if ((ov.kind === 'layer-dom' || ov.kind === 'popover-dom') && ov.el) {
            // 关闭由 DOM 直接展开的内部遮罩层，消费本次 Esc，不呼出宿主控制台
            e.preventDefault();
            e.stopImmediatePropagation();
            ov.el.style.display = 'none';
            ov.el.setAttribute('aria-hidden', 'true');
            ov.el.classList.add('hidden');
            ov.el.replaceChildren();
            setTimeout(() => emitState(true), 40);
            return;
          }
          // 存在内部弹层 / SSMS 对话框 / 右键菜单 / 过肩转场：放行给 E24 原生 Esc 消费
          setTimeout(() => emitState(true), 60);
          return;
        }
        // 无任何内部弹层：拦截 E24 原生 back()，交由宿主打开游戏式 Esc 控制台
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat) post('ag11:e24:esc-menu');
      }
    },
    true
  );

  // 5. 接收宿主命令（ag11:e24:*）
  window.addEventListener('message', (event) => {
    if (event.origin !== ORIGIN || event.source !== window.parent || event.data?.source !== 'ag11-host') return;
    const msg = event.data;
    if (!msg || typeof msg.type !== 'string' || !msg.type.startsWith('ag11:e24:')) return;
    const U = getUI();

    switch (msg.type) {
      case 'ag11:e24:ping': {
        ready();
        break;
      }
      case 'ag11:e24:environment': {
        if(!U || (rehearsal && msg.target!=='tools') || U.R.paused || U.R.busy || U.S.pending || g.Studio24.busy()) break;
        if(msg.target==='tools'){
          U.R.menu=true;U.R.keyPanel=false;U.render();
          return;
        }
        if(msg.target==='simulation') {
          if(U.S.path!=='C') U.newRun('C',U.S.hero,'',true);
        } else if(msg.target==='real'){
          if(U.S.path==='C') U.newRun('B',U.S.hero,'',true);
          const check = setInterval(()=>{
            if(U.R.busy || U.R.starting)return;
            clearInterval(check);
            if(U.S.path!=='C')U.openEnvPanel();
            emitState(true);
          },150);
          setTimeout(()=>clearInterval(check),30000);
        }
        emitState(true);
        break;
      }
      case 'ag11:e24:start-from-opening': {
        // app.js already created the selected session. Do not start a second connection.
        if(!U)break;
        U.S.hero=msg.hero==='tang'?'tang':'chen';
        U.save?.();
        emitState(true);
        break;
      }
      case 'ag11:e24:resume-snapshot': {
        if (!U || !U.S) break;
        const snap = msg.snapshot || {};
        const wasPaused = !!U.R?.paused;
        if (wasPaused) applyPause(false);
        if(snap.sid && snap.sid!==U.S.sid){
          U.toast?.('原课堂数据未恢复，已保留在本轮开场。',5000);
          emitState(true);
          break;
        }
        if(snap.sid===U.S.sid && (U.S.path==='C' || (U.S.phase===snap.phase && U.S.step===snap.step))){
          emitState(true);
          break;
        }
        if (snap.hero === 'chen' || snap.hero === 'tang') U.S.hero = snap.hero;
        if (typeof snap.seconds === 'number' && snap.seconds >= 0) U.S.seconds = snap.seconds;
        if (typeof snap.quiet === 'boolean') {
          U.S.quiet = snap.quiet;
          if (U.R) U.R.quiet = snap.quiet;
        }
        if (typeof snap.step === 'number' && snap.step >= 1 && snap.step <= 9) {
          if (snap.phase === 'cover' || snap.phase === 'goals') {
            U.S.step = snap.step;
            U.setPhase?.(snap.phase);
          } else {
            U.goStep?.(snap.step, true);
            if (snap.phase === 'office' && U.S.phase !== 'office') {
              U.setPhase?.('office');
            }
          }
        } else if (snap.phase) {
          U.setPhase?.(snap.phase);
        }
        setTimeout(() => emitState(true), 80);
        break;
      }
      case 'ag11:e24:set-pause': {
        applyPause(!!msg.paused);
        break;
      }
      case 'ag11:e24:set-quiet': {
        applyQuiet(!!msg.quiet);
        break;
      }
      case 'ag11:e24:jump-act': {
        if (!U) break;
        if (g.ClassSaves && !['cover','goals'].includes(msg.phase)) {
          g.ClassSaves.chapter(Number(msg.step)).catch(err => U.toast(err.message));
          break;
        }
        const wasPaused = !!U.R?.paused;
        if (wasPaused) applyPause(false);
        if (U.R) {
          U.R.menu = null;
          U.R.dialog = null;
          U.R.popup = null;
          U.R.fsMenu = null;
          U.R.filePopup = null;
        }
        if (msg.phase === 'cover' || msg.phase === 'goals') {
          U.setPhase?.(msg.phase);
        } else {
          const step = Math.max(1, Math.min(9, Number(msg.step || 1)));
          U.goStep?.(step, true);
          if (msg.phase === 'office' && step === 1) {
            U.setPhase?.('office');
          }
        }
        if (wasPaused) applyPause(true);
        setTimeout(() => emitState(true), 80);
        break;
      }
      case 'ag11:e24:switch-hero': {
        if (!U || !U.S) break;
        const hero = msg.hero === 'tang' ? 'tang' : 'chen';
        U.S.hero = hero;
        if (!U.R?.paused) {
          try { U.render?.(); } catch {}
        }
        emitState(true);
        break;
      }
      case 'ag11:e24:set-settings': {
        if (!U || !U.S) break;
        if (typeof msg.volume === 'number') {
          U.S.volume = Math.max(0, Math.min(1, msg.volume));
          if (U.R?.audio) U.R.audio.volume = U.S.volume;
        }
        if (typeof msg.voice === 'string') {
          U.S.voice = msg.voice;
        }
        if (typeof msg.font === 'number') {
          U.S.font = Math.max(0.95, Math.min(1.5, msg.font));
          document.documentElement.style.setProperty('--zoom', String(U.S.font));
        }
        if (typeof msg.lowPerf === 'boolean') {
          document.body.classList.toggle('ag11-low-perf', msg.lowPerf);
        }
        break;
      }
      case 'ag11:e24:restart-story': {
        if (!U) break;
        if (U.R?.paused) applyPause(false);
        if (U.R) {
          U.R.menu = null;
          U.R.dialog = null;
          U.R.popup = null;
          U.R.fsMenu = null;
          U.R.filePopup = null;
        }
        const hero = U.S?.hero || 'chen';
        if (msg.resetLab && U.S.path !== 'C') break;
        if (msg.resetLab) {
          if (typeof U.restartExperiment === 'function') {
            U.restartExperiment({ mode: 'simulation' });
          } else {
            U.newRun?.('C', hero, '', false);
          }
          U.setPhase?.('cover');
        } else if (typeof U.restartStoryOnly === 'function') {
          U.restartStoryOnly();
        } else {
          if (U.S) {
            U.S.step = 1;
            U.S.seen = {};
            U.S.phone = -1;
          }
          U.setPhase?.('cover');
        }
        setTimeout(() => emitState(true), 80);
        break;
      }
      case 'ag11:e24:restart-story-only': {
        if (!U) break;
        if (U.R?.paused) applyPause(false);
        if (U.R) {
          U.R.menu = null;
          U.R.dialog = null;
          U.R.popup = null;
          U.R.fsMenu = null;
          U.R.filePopup = null;
        }
        if (typeof U.restartStoryOnly === 'function') {
          U.restartStoryOnly();
        } else {
          if (U.S) {
            U.S.step = 1;
            U.S.seen = {};
            U.S.phone = -1;
          }
          U.setPhase?.('cover');
        }
        setTimeout(() => emitState(true), 80);
        break;
      }
      case 'ag11:e24:restart-experiment': {
        if (!U || U.R?.paused || U.R?.busy || U.S?.pending || g.Studio24?.busy?.()) break;
        if (U.R) {
          U.R.menu = null;
          U.R.dialog = null;
          U.R.popup = null;
          U.R.fsMenu = null;
          U.R.filePopup = null;
        }
        const targetMode = rehearsal ? 'simulation' : (msg.mode || (U.S?.path === 'C' ? 'simulation' : 'real'));
        if (typeof U.restartExperiment === 'function') {
          U.restartExperiment({
            experimentId: msg.experimentId,
            name: msg.name,
            mode: targetMode,
            keepStep: msg.keepStep !== false,
          });
        } else {
          const hero = U.S?.hero || 'chen';
          U.newRun?.(targetMode === 'real' ? 'B' : 'C', hero, msg.name || '', false);
        }
        setTimeout(() => emitState(true), 120);
        break;
      }
      case 'ag11:e24:restart-whole-lesson': {
        if (!U || U.R?.paused || U.R?.busy || U.S?.pending || g.Studio24?.busy?.()) break;
        if (U.R) {
          U.R.menu = null;
          U.R.dialog = null;
          U.R.popup = null;
          U.R.fsMenu = null;
          U.R.filePopup = null;
        }
        const targetMode = rehearsal ? 'simulation' : (msg.mode || (U.S?.path === 'C' ? 'simulation' : 'real'));
        if (typeof U.restartWholeLesson === 'function') {
          U.restartWholeLesson({
            experimentId: msg.experimentId,
            name: msg.name,
            mode: targetMode,
          });
        } else {
          const hero = U.S?.hero || 'chen';
          U.newRun?.(targetMode === 'real' ? 'B' : 'C', hero, msg.name || '', false);
          if (U.S) U.S.seconds = 0;
          U.setPhase?.('cover');
        }
        setTimeout(() => emitState(true), 120);
        break;
      }
      case 'ag11:e24:load-experiment': {
        if (!U || U.R?.paused || U.R?.busy || U.S?.pending || g.Studio24?.busy?.()) break;
        if (U.R) {
          U.R.menu = null;
          U.R.dialog = null;
          U.R.popup = null;
          U.R.fsMenu = null;
          U.R.filePopup = null;
        }
        const targetMode = rehearsal ? 'simulation' : (msg.mode || 'simulation');
        if (typeof U.loadExperiment === 'function') {
          U.loadExperiment(msg.experimentId, {
            mode: targetMode,
            snapshot: msg.snapshot,
            name: msg.name,
            spaceId: msg.spaceId,
          });
        }
        setTimeout(() => emitState(true), 120);
        break;
      }
      case 'ag11:e24:switch-env-mode': {
        if (!U || rehearsal || U.R?.paused || U.R?.busy || U.S?.pending || g.Studio24?.busy?.()) break;
        const targetMode = msg.mode === 'real' ? 'real' : 'simulation';
        if (typeof U.switchEnvMode === 'function') {
          U.switchEnvMode(targetMode, {
            experimentId: msg.experimentId,
            name: msg.name,
          });
        } else {
          U.newRun?.(targetMode === 'real' ? 'B' : 'C', U.S?.hero || 'chen', msg.name || '', true);
        }
        setTimeout(() => emitState(true), 120);
        break;
      }
      case 'ag11:e24:save-now': {
        if (U) {
          try { U.save?.(); } catch {}
          emitState(true);
        }
        break;
      }
      case 'ag11:e24:exit-cleanup': {
        if (U) {
          try { U.interrupt?.(false); } catch {}
          try { U.silence?.(); } catch {}
          try { g.Cinema24?.cancel?.(); } catch {}
        }
        post('ag11:e24:exited', { snapshot: buildSnapshot() });
        break;
      }
      default:
        break;
    }
  });

  // 6. 初始化就绪握手与周期状态同步
  function bootstrap() {
    if(!ready()){
      const wait = setInterval(()=>{if(ready())clearInterval(wait)},150);
    }
    setInterval(()=>emitState(false),600);
  }

  if (document.readyState === 'complete') {
    setTimeout(bootstrap, 30);
  } else {
    window.addEventListener('load', () => setTimeout(bootstrap, 30), { once: true });
  }
})(globalThis);
