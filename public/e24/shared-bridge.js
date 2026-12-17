// AG14 阶段二 · E24 共享组件桥接模块（原生 ESM）
// 真正复用 public/platform/shared/*（与 E01–E23 走同一套窗口管理器、图标、光影与音效实现）：
//   - ../platform/shared/desktop/window-manager.js
//   - ../platform/shared/desktop/icons.js
//   - ../platform/shared/office/mood-controller.js
//   - ../platform/shared/ai-audio/sfx-engine.js
//   - ../platform/shared/apps/shared-utils.js
// 在平台服务（/runtime/e24/）与独立启动器（启动第24课.cmd / server.mjs）下统一通过 /shared/* 与 /core/* 加载。

import { createDesktopManager } from '/shared/desktop/window-manager.js';
import {
  DesktopIcons as SharedDesktopIcons,
  icon as sharedIcon,
  sprite as sharedSprite,
  registerIcon as registerSharedIcon,
} from '/shared/desktop/icons.js';
import { createOfficeMoodController } from '/shared/office/mood-controller.js';
import { createSfxEngine } from '/shared/ai-audio/sfx-engine.js';
import { formatExecCategory, hasSensitiveData } from '/shared/apps/shared-utils.js';
import { platformBus } from '/core/platform-bus.js';

function ensureSharedDesktopCss() {
  if (typeof document === 'undefined') return;
  if (document.querySelector('link[data-ag14-e24-shared-css="desktop"]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = '/shared/desktop/desktop.css';
  link.dataset.ag14E24SharedCss = 'desktop';
  const e24DesktopCss = document.querySelector('link[href="desktop.css"]');
  if (e24DesktopCss && e24DesktopCss.parentNode) {
    // 置于 E24 本地 desktop.css 之前，保留共用基础层同时兼容 E24 精确投影布局
    e24DesktopCss.parentNode.insertBefore(link, e24DesktopCss);
  } else {
    document.head.appendChild(link);
  }
}

ensureSharedDesktopCss();

// 立即将 E24 全局图标精灵切换为共享 public/platform/shared/desktop/icons.js 实现
if (globalThis.DesktopIcons) {
  globalThis.DesktopIcons.icon = sharedIcon;
  globalThis.DesktopIcons.sprite = sharedSprite;
  globalThis.DesktopIcons.registerIcon = registerSharedIcon;
  globalThis.DesktopIcons.__sharedSource = '../platform/shared/desktop/icons.js';
} else {
  globalThis.DesktopIcons = {
    ...SharedDesktopIcons,
    __sharedSource: '../platform/shared/desktop/icons.js',
  };
}

globalThis.SharedE24Bridge = Object.freeze({
  ready: true,
  version: 'ag14.e24-shared.v1',
  sources: Object.freeze({
    windowManager: '../platform/shared/desktop/window-manager.js',
    desktopIcons: '../platform/shared/desktop/icons.js',
    moodController: '../platform/shared/office/mood-controller.js',
    sfxEngine: '../platform/shared/ai-audio/sfx-engine.js',
    sharedUtils: '../platform/shared/apps/shared-utils.js',
    platformBus: '../platform/core/platform-bus.js',
  }),
  createDesktopManager,
  sharedIcon,
  sharedSprite,
  registerSharedIcon,
  createOfficeMoodController,
  createSfxEngine,
  formatExecCategory,
  hasSensitiveData,
  platformBus,
});

if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
  window.dispatchEvent(new CustomEvent('e24:shared-ready', { detail: globalThis.SharedE24Bridge }));
}
