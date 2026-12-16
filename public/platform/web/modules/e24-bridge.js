// Official and rehearsal frames share controls but use separate classroom records.
const E24_RUNTIME_URL = '/runtime/e24/index.html';
export function mountE24Bridge(container, options = {}) {
  const {
    mode = 'official', // 'official' | 'rehearsal'
    startMode = 'opening', // 'opening' | 'resume' | 'jump'
    initialSnapshot = null,
    initialStep = 1,
    initialHero = 'chen',
    quiet = false,
    paused = false,
    settings = {},
    onReady = () => {},
    onStateChange = () => {},
    onEscMenu = () => {},
    onToggleMenu = () => {},
    onToggleQuiet = () => {},
    onTogglePause = () => {},
  } = options;

  const origin = window.location.origin;
  const real = mode === 'official' && options.runMode === 'real';
  const query = new URLSearchParams({ ag11: '1', mode, practice: real ? 'real' : 'simulation' });
  const expId = options.experimentId || (startMode === 'resume' ? initialSnapshot?.experimentId || initialSnapshot?.sid : '');
  if (expId) query.set('exp', expId);
  if (options.experimentName) query.set('expName', options.experimentName);
  if (startMode === 'resume' && (initialSnapshot?.sid || expId)) {
    query.set('resume', initialSnapshot?.sid || expId);
  }
  let destroyed = false;
  let ready = false;
  let pendingQueue = [];
  let latestSnapshot = {
    phase: initialSnapshot?.phase || 'cover',
    step: Number(initialSnapshot?.step || initialStep || 1),
    hero: initialSnapshot?.hero || initialHero || 'chen',
    seconds: Number(initialSnapshot?.seconds || 0),
    quiet: !!quiet,
    paused: !!paused,
  };

  container.innerHTML = '';

  const wrapper = document.createElement('div');
  wrapper.className = 'ag11-e24-stage';
  wrapper.style.cssText = 'position:relative;width:100%;height:100%;background:var(--bg-deep,#0c1524);overflow:hidden;';

  const veil = document.createElement('div');
  veil.className = 'ag11-e24-veil';
  veil.style.cssText = [
    'position:absolute;inset:0;z-index:2;display:flex;flex-direction:column;align-items:center;justify-content:center;',
    'gap:14px;background:radial-gradient(ellipse at 50% 42%,rgba(28,45,74,0.92),rgba(10,18,32,0.98));',
    'color:var(--text-primary,#f4f6fb);transition:opacity 240ms ease;',
  ].join('');
  veil.innerHTML = `
    <div style="font-size:15px;letter-spacing:0.16em;color:var(--accent-gold,#f2b866);text-transform:uppercase;">星火数科 · 互动课堂加载中</div>
    <div style="font-size:22px;font-weight:600;">第 24 课《陆工休假的一天》</div>
    <div style="font-size:13px;color:var(--text-muted,#9eb0cc);">${real?'正在连接本机 SQL Server…':'正在加载教学模拟…'}</div>
  `;

  const iframe = document.createElement('iframe');
  iframe.className = 'ag11-e24-frame';
  iframe.title = '第 24 课互动课堂舞台';
  iframe.src = E24_RUNTIME_URL + "?" + query;
  iframe.allow = 'autoplay; fullscreen';
  iframe.style.cssText = 'width:100%;height:100%;border:0;display:block;background:#0c1524;';

  wrapper.appendChild(iframe);
  wrapper.appendChild(veil);
  container.appendChild(wrapper);

  function rawPost(msg) {
    if (destroyed || !iframe.contentWindow) return;
    try {
      iframe.contentWindow.postMessage(msg, origin);
    } catch {
      // 忽略已卸载 iframe
    }
  }

  function send(type, payload = {}) {
    const msg = { type, source: 'ag11-host', ...payload };
    if (!ready && type !== 'ag11:e24:ping') {
      pendingQueue.push(msg);
      return;
    }
    rawPost(msg);
  }

  function flushQueue() {
    while (pendingQueue.length > 0) {
      const next = pendingQueue.shift();
      rawPost(next);
    }
  }

  function hideVeil() {
    veil.style.opacity = '0';
    veil.style.pointerEvents = 'none';
    setTimeout(() => {
      if (veil.parentNode) veil.remove();
    }, 260);
  }

  function handleMessage(event) {
    if (destroyed) return;
    if (event.origin !== origin) return;
    if (event.source !== iframe.contentWindow) return;
    const msg = event.data;
    if (!msg || typeof msg.type !== 'string' || !msg.type.startsWith('ag11:e24:')) return;

    switch (msg.type) {
      case 'ag11:e24:ready': {
        if (!ready) {
          ready = true;
          hideVeil();
          // 同步基础设置
          send('ag11:e24:set-settings', {
            volume: typeof settings.voiceVolume === 'number' ? settings.voiceVolume : 0.75,
            voice: settings.voiceMode || 'cached',
            font: typeof settings.uiScale === 'number' ? settings.uiScale : 1,
            lowPerf: !!settings.lowPerf,
          });
          // 根据启动方式进入对应状态
          if (startMode === 'resume' && initialSnapshot) {
            send('ag11:e24:resume-snapshot', { snapshot: initialSnapshot });
          } else if (startMode === 'jump') {
            send('ag11:e24:start-from-opening', { hero: initialHero, rehearsal: mode === 'rehearsal' });
            send('ag11:e24:jump-act', { step: initialStep });
          } else {
            send('ag11:e24:start-from-opening', { hero: initialHero, rehearsal: mode === 'rehearsal' });
          }
          if (quiet) send('ag11:e24:set-quiet', { quiet: true });
          if (paused) send('ag11:e24:set-pause', { paused: true });
          flushQueue();
        }
        if (msg.snapshot) {
          latestSnapshot = { ...latestSnapshot, ...msg.snapshot };
        }
        onReady(latestSnapshot);
        break;
      }
      case 'ag11:e24:state': {
        if (msg.snapshot) {
          latestSnapshot = { ...latestSnapshot, ...msg.snapshot };
          onStateChange(latestSnapshot);
        }
        break;
      }
      case 'ag11:e24:esc-menu': {
        onEscMenu();
        break;
      }
      case 'ag11:e24:toggle-menu': {
        onToggleMenu();
        break;
      }
      case 'ag11:e24:key': {
        if (msg.key === 'F7') onToggleQuiet();
        else if (msg.key === 'F8') onTogglePause();
        break;
      }
      default:
        break;
    }
  }

  window.addEventListener('message', handleMessage);

  iframe.addEventListener('load', () => {
    if (destroyed) return;
    rawPost({ type: 'ag11:e24:ping', source: 'ag11-host' });
    // 兜底：若注入脚本延迟响应，再补发一次 ping
    setTimeout(() => {
      if (!destroyed && !ready) {
        rawPost({ type: 'ag11:e24:ping', source: 'ag11-host' });
      }
    }, 350);
  });

  return {
    requestEnvironment: target => send('ag11:e24:environment', {target}),
    getIframe: () => iframe,
    isReady: () => ready,
    getSnapshot: () => ({ ...latestSnapshot }),
    startFromOpening(opts = {}) {
      send('ag11:e24:start-from-opening', {
        hero: opts.hero || latestSnapshot.hero || 'chen',
        rehearsal: mode === 'rehearsal',
      });
    },
    resumeSnapshot(snapshot) {
      send('ag11:e24:resume-snapshot', { snapshot });
    },
    setPause(nextPaused) {
      latestSnapshot.paused = !!nextPaused;
      send('ag11:e24:set-pause', { paused: !!nextPaused });
    },
    setQuiet(nextQuiet) {
      latestSnapshot.quiet = !!nextQuiet;
      send('ag11:e24:set-quiet', { quiet: !!nextQuiet });
    },
    jumpAct({ step, phase } = {}) {
      send('ag11:e24:jump-act', { step, phase });
    },
    switchHero(hero) {
      send('ag11:e24:switch-hero', { hero });
    },
    setSettings(nextSettings) {
      send('ag11:e24:set-settings', nextSettings);
    },
    restartStory({ resetLab = false } = {}) {
      if (resetLab) {
        send('ag11:e24:restart-experiment', { mode: 'simulation' });
      } else {
        send('ag11:e24:restart-story-only', {});
      }
    },
    restartStoryOnly() {
      send('ag11:e24:restart-story-only', {});
    },
    restartExperiment(opts = {}) {
      send('ag11:e24:restart-experiment', opts);
    },
    restartWholeLesson(opts = {}) {
      send('ag11:e24:restart-whole-lesson', opts);
    },
    loadExperiment(opts = {}) {
      send('ag11:e24:load-experiment', opts);
    },
    switchEnvMode(targetMode, opts = {}) {
      send('ag11:e24:switch-env-mode', { mode: targetMode, ...opts });
    },
    saveNow() {
      send('ag11:e24:save-now', {});
    },
    focusFrame() {
      if (destroyed) return;
      try {
        iframe.focus({ preventScroll: true });
        iframe.contentWindow?.focus?.();
      } catch {
        // 忽略聚焦异常
      }
    },
    destroy() {
      if (destroyed) return;
      rawPost({ type: 'ag11:e24:exit-cleanup', source: 'ag11-host' });
      destroyed = true;
      window.removeEventListener('message', handleMessage);
      pendingQueue = [];
      container.innerHTML = '';
    },
  };
}
