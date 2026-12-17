/**
 * AG14 共享 Windows 11 桌面与窗口管理器统一入口（原生 ESM，零硬编码）
 * 对齐 LESSON_CONTRACT_V1.md §5.2：
 *   export function mountDesktop(container, ctx)
 * 返回：
 *   { openWindow, closeWindow, focusWindow, minimizeWindow, toggleMaximize,
 *     getWindows, setQuiet, setPaused, setEnvBadge, openFile, destroy, ... }
 */

import { DesktopIcons, icon, sprite, registerIcon } from './icons.js';
import { createDesktopManager } from './window-manager.js';
import { createFileExplorer } from './explorer.js';

let stylesLoaded = false;

export function ensureDesktopStyles() {
  if (stylesLoaded || typeof document === 'undefined') return;
  stylesLoaded = true;
  const baseUrl = new URL('./', import.meta.url);
  for (const file of ['desktop.css', 'explorer.css']) {
    const href = new URL(file, baseUrl).href;
    if (!document.querySelector(`link[data-ag14-style="${file}"]`)) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      link.dataset.ag14Style = file;
      document.head.appendChild(link);
    }
  }
}

function escHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function resolveActiveHero(manifest, runtime, heroId) {
  const stHero = runtime?.getState?.()?.hero;
  if (stHero) return stHero;
  const heroes = manifest?.cast?.heroes;
  if (!Array.isArray(heroes) || !heroes.length) return null;
  return heroes.find((h) => h.id === heroId) || heroes[0];
}

function applyManifestIconMeta(appSpec, manifestIcons) {
  if (!Array.isArray(manifestIcons) || !manifestIcons.length) return appSpec;
  const match = manifestIcons.find((ic) => (
    ic.appId === appSpec.id
    || ic.id === appSpec.id
    || (Array.isArray(appSpec.aliases) && appSpec.aliases.includes(ic.appId))
  ));
  if (!match) return appSpec;
  return {
    ...appSpec,
    label: match.label || appSpec.label,
    icon: match.icon || appSpec.icon,
    visibleFromAct: match.visibleFromAct ?? appSpec.visibleFromAct,
  };
}

/**
 * 为尚未挂载独立 UI 的学科工具提供通用动态沙盒交互面板（直接调用 runtime.runLabAction）
 */
function mountGenericLabRunner(bodyEl, toolId, { manifest, runtime, notify }) {
  const ac = new AbortController();
  const loop = manifest?.fiveStepLoop || {};
  const core = loop.coreAction || {};
  const errFix = loop.reproducibleErrorAndFix || {};
  const defaultInput = core.sampleValidInput || {};
  const defaultAction = defaultInput.action || 'compute';

  let lastResult = runtime?.getState?.()?.lastLabResult || null;

  function render() {
    const outJson = lastResult ? JSON.stringify(lastResult, null, 2) : '点击下方按钮执行动态沙盒计算或修改参数输入。';
    const badge = lastResult?.executionLabel || manifest?.realSql?.sandboxLabel || '沙盒实算';
    bodyEl.innerHTML = `
      <div style="height:100%;display:grid;grid-template-rows:auto minmax(0,1fr);background:#fbfcfd;color:#132f46;">
        <div style="padding:.8em 1.1em;background:#f0f6fb;border-bottom:1px solid #d5e1ea;display:flex;align-items:center;gap:.6em;flex-wrap:wrap;">
          <strong>${escHtml(manifest?.meta?.title || toolId)}</strong>
          <span class="desk-env-pill sandbox">${escHtml(badge)}</span>
          <span class="spacer"></span>
          <button type="button" class="green" data-lab-btn="valid">运行正例操作</button>
          ${errFix.errorInput ? '<button type="button" style="padding:.38em .8em;border:1px solid #e2a29b;background:#fff5f4;color:#9e2219;border-radius:.45em;font-weight:600;" data-lab-btn="error">复现反例错误</button>' : ''}
          ${errFix.fixedInput ? '<button type="button" style="padding:.38em .8em;border:1px solid #9dd4bc;background:#eaf7f1;color:#0c6345;border-radius:.45em;font-weight:600;" data-lab-btn="fix">运行修正方案</button>' : ''}
        </div>
        <div style="padding:1em 1.15em;overflow:auto;display:grid;gap:.8em;align-content:start;">
          ${core.prompt ? `<div style="padding:.65em .85em;background:#f4f9fd;border:1px solid #cfe0f0;border-radius:.5em;font-size:.92em;">${escHtml(core.prompt)}</div>` : ''}
          <label style="display:grid;gap:.3em;">
            <span style="font-size:.86em;font-weight:700;color:#364e62;">动态参数输入 (JSON，修改任意值将实时重算)</span>
            <textarea rows="5" data-lab-input style="width:100%;padding:.55em;border:1px solid #bcccd6;border-radius:.45em;font-family:var(--mono);font-size:.88em;">${escHtml(JSON.stringify(defaultInput, null, 2))}</textarea>
          </label>
          <div>
            <button type="button" class="green" data-lab-btn="custom">按当前输入实时计算</button>
          </div>
          <div>
            <div style="font-size:.86em;font-weight:700;margin-bottom:.35em;">实时计算结果与状态反馈</div>
            <pre data-lab-output style="margin:0;padding:.75em;border-radius:.5em;background:#0f2136;color:#e6f1ff;overflow:auto;max-height:22em;font-family:var(--mono);font-size:.84em;line-height:1.5;">${escHtml(outJson)}</pre>
          </div>
        </div>
      </div>
    `;
  }

  async function runWith(inputObj) {
    if (!runtime || typeof runtime.runLabAction !== 'function') {
      notify?.({ title: '提示', text: '当前独立预览未注入运行引擎。' });
      return;
    }
    const action = inputObj?.action || defaultAction;
    lastResult = await runtime.runLabAction(action, inputObj, { toolId });
    render();
  }

  render();

  bodyEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-lab-btn]');
    if (!btn) return;
    const mode = btn.dataset.labBtn;
    if (mode === 'valid') {
      runWith(core.sampleValidInput || {});
    } else if (mode === 'error') {
      runWith(errFix.errorInput || {});
    } else if (mode === 'fix') {
      runWith(errFix.fixedInput || {});
    } else if (mode === 'custom') {
      const ta = bodyEl.querySelector('[data-lab-input]');
      try {
        const parsed = JSON.parse(ta?.value || '{}');
        runWith(parsed);
      } catch (err) {
        notify?.({ title: '输入格式提示', text: `JSON 解析失败：${err.message}` });
      }
    }
  }, { signal: ac.signal });

  return () => ac.abort();
}

function buildPluginToolDescriptor(toolId, { isPrimary, manifest, runtime, plugin, bus, desk }) {
  const icons = Array.isArray(manifest?.desktop?.icons) ? manifest.desktop.icons : [];
  const iconMeta = icons.find((ic) => ic.appId === toolId || ic.id === toolId);
  const defaultLabel = iconMeta?.label || (isPrimary ? (manifest?.meta?.title || '核心实验台') : toolId);
  const iconName = iconMeta?.icon || (toolId.includes('ssms') ? 'ssms' : toolId.includes('er') ? 'er' : 'lab');

  return {
    id: toolId,
    aliases: isPrimary ? ['lab'] : [],
    label: defaultLabel,
    title: defaultLabel,
    icon: iconName,
    order: isPrimary ? 2 : 8,
    max: false,
    x: 6,
    y: 4,
    w: 84,
    h: 84,
    pin: true,
    desktop: true,
    visibleFromAct: iconMeta?.visibleFromAct,
    mount: (bodyEl, api) => {
      const pluginObj = plugin?.DATABASE_PLUGIN || plugin?.default || plugin;
      if (pluginObj && typeof pluginObj.mountTool === 'function') {
        const mounted = pluginObj.mountTool(bodyEl, toolId, {
          manifest,
          runtime,
          bus,
          openApp: api.openApp,
          notify: api.notify,
        });
        if (mounted) return mounted;
      }
      return mountGenericLabRunner(bodyEl, toolId, { manifest, runtime, notify: api.notify });
    },
  };
}

/**
 * 统一挂载虚拟电脑桌面（自动注入样式、复用或初始化此电脑与回收站、注册共享应用与学科工具）
 */
export function mountDesktop(container, ctx = {}) {
  ensureDesktopStyles();

  const manifest = ctx.manifest || null;
  const runtime = ctx.runtime || null;
  const rtState = runtime?.getState?.() || null;
  const hero = resolveActiveHero(manifest, runtime, ctx.heroId);
  const desktopCfg = manifest?.desktop || {};
  const wallpaper = ctx.wallpaper || desktopCfg.wallpaper || '';

  const envBadge = ctx.envBadge || ctx.envInfo || (rtState
    ? {
        mode: rtState.runMode === 'real' ? 'live' : (manifest?.lab?.executionCategory || 'teaching-simulation'),
        label: rtState.runMode === 'real' ? '真实环境（已选）' : (manifest?.realSql?.sandboxLabel || '教学模拟'),
      }
    : null);

  const desk = createDesktopManager(container, {
    ...ctx,
    wallpaper,
    envBadge,
    currentActId: ctx.currentActId || runtime?.getCurrentAct?.()?.id || manifest?.acts?.[0]?.id || '',
    currentActIndex: ctx.currentActIndex || (rtState ? rtState.actIndex + 1 : 1),
    companyName: ctx.companyName || manifest?.meta?.companyName || '星火数科',
    brandSubtitle: ctx.brandSubtitle || (manifest?.meta?.storyTitle || ''),
    user: ctx.user || (hero ? {
      id: hero.id,
      name: hero.name,
      title: hero.deskLabel || hero.title || '',
      avatar: hero.avatar || '',
    } : null),
  });

  // 若传入的 ctx.apps 是 createSharedApps() 实例，反向绑定 desk 以联动通知、脉冲与红点
  const sharedAppsProvided = ctx.apps && typeof ctx.apps.listAppDescriptors === 'function';
  if (sharedAppsProvided && typeof ctx.apps.bindDesktop === 'function') {
    ctx.apps.bindDesktop(desk);
  }

  // 若共享应用已包含此电脑与回收站，直接复用其 explorer，避免重复挂载
  let ownExplorer = null;
  const explorer = sharedAppsProvided && ctx.apps.instances?.explorer
    ? ctx.apps.instances.explorer
    : null;

  if (!explorer && ctx.includeBuiltInExplorer !== false) {
    ownExplorer = createFileExplorer({
      vfs: ctx.vfs || desktopCfg.vfs || null,
      runMode: ctx.runMode || rtState?.runMode || 'teaching-simulation',
      listVerifiedFiles: ctx.listVerifiedFiles || null,
      bus: ctx.bus,
      onOpenFile: (file) => desk.openFile(file),
      onToast: (msg) => desk.notify({ title: '文件保护提示', text: msg }),
      onChange: () => desk.render(),
    });
    for (const desc of ownExplorer.getDescriptors()) {
      desk.registerApp(applyManifestIconMeta(desc, desktopCfg.icons));
    }
  }

  // 先注册外部传入的应用（如 unified-classroom 注入的 sharedApps 与 'lab' 实验台），再按需补齐未覆盖的学科工具
  if (Array.isArray(ctx.extraApps)) {
    for (const appSpec of ctx.extraApps) {
      desk.registerApp(applyManifestIconMeta(appSpec, desktopCfg.icons));
    }
  }

  // 自动注册本课声明但尚未被 extraApps / apps 覆盖的学科工具窗口（避免重复图标）
  const labCfg = manifest?.lab || null;
  if (labCfg?.primaryToolId) {
    const toolIds = [labCfg.primaryToolId, ...(Array.isArray(labCfg.secondaryToolIds) ? labCfg.secondaryToolIds : [])];
    const seenTools = new Set();
    for (const tid of toolIds) {
      if (!tid || seenTools.has(tid)) continue;
      seenTools.add(tid);
      if (desk.hasApp(tid)) continue;
      desk.registerApp(buildPluginToolDescriptor(tid, {
        isPrimary: tid === labCfg.primaryToolId,
        manifest,
        runtime,
        plugin: ctx.plugin || null,
        bus: ctx.bus,
        desk,
      }));
    }
  }

  const activeExplorer = explorer || ownExplorer;

  return {
    ...desk,
    explorer: activeExplorer,
    openFile(filePathOrObj) {
      if (typeof filePathOrObj === 'string' && activeExplorer?.openFileByPath(filePathOrObj)) {
        return true;
      }
      return desk.openFile(filePathOrObj);
    },
    setEnvBadge(info) {
      desk.setEnvBadge(info);
      if (activeExplorer && info && typeof info === 'object') {
        const mode = info.mode || info.runMode || '';
        if (mode) activeExplorer.setRunMode(mode);
      }
    },
    destroy() {
      try { ownExplorer?.destroy(); } catch {}
      desk.destroy();
    },
  };
}

export { DesktopIcons, icon, sprite, registerIcon, createDesktopManager, createFileExplorer };
export default { mountDesktop, createDesktopManager, createFileExplorer, DesktopIcons, ensureDesktopStyles };
