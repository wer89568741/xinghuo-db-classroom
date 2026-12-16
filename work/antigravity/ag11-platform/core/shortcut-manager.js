/**
 * AG11 全平台统一快捷键与暂停状态机（原生 ESM，零学科硬编码）
 * 规则：
 *   - Esc：优先消费最顶层内部弹层/菜单/下拉栈；无内部弹层时在课堂内开关 Esc 教师菜单。
 *   - Alt+M：直接开关 Esc 教师菜单（无视内部弹层消费栈，方便教室快捷控场）。
 *   - F7：安静模式（静音 + 禁止主动打扰，保留操作能力），与 F8 相互独立。
 *   - F8：完全暂停（冻结剧情/动画/交互，不自动弹菜单，不改变 F7；记录外部异步任务不假装撤销）。
 */

import { platformBus } from './platform-bus.js';

export function createShortcutManager({ bus = platformBus, targetWindow = typeof window !== 'undefined' ? window : null, minIntervalMs = 120 } = {}) {
  const state = {
    classroomActive: false,
    menuOpen: false,
    quietMode: false,
    frozen: false,
  };

  /** @type {Array<{ id: string, priority: number, onDismiss: Function }>} */
  const escLayers = [];
  /** @type {Map<string, { id: string, label: string, startedAt: number }>} */
  const pendingTasks = new Map();
  /** @type {Set<Function>} */
  const subscribers = new Set();
  /** @type {Map<string, number>} */
  const lastTriggerAt = new Map();

  let attached = false;

  function canFire(actionKey) {
    const now = Date.now();
    const prev = lastTriggerAt.get(actionKey) || 0;
    if (now - prev < minIntervalMs) return false;
    lastTriggerAt.set(actionKey, now);
    return true;
  }

  function snapshot() {
    return {
      ...state,
      escLayerCount: escLayers.length,
      pendingTasks: Array.from(pendingTasks.values()),
    };
  }

  function notify(eventName, detail = {}) {
    const snap = snapshot();
    for (const fn of Array.from(subscribers)) {
      try {
        fn(snap, eventName, detail);
      } catch (err) {
        if (typeof console !== 'undefined' && console.error) {
          console.error('[shortcut-manager] subscriber error:', err);
        }
      }
    }
    bus.emit('shortcut:state', { state: snap, eventName, detail });
    if (eventName) {
      bus.emit(eventName, { state: snap, ...detail });
    }
  }

  function pushEscLayer(layer) {
    if (!layer || !layer.id || typeof layer.onDismiss !== 'function') {
      return () => {};
    }
    // 避免同 ID 重复入栈
    popEscLayer(layer.id);
    const entry = {
      id: String(layer.id),
      priority: Number.isFinite(layer.priority) ? layer.priority : 0,
      onDismiss: layer.onDismiss,
    };
    escLayers.push(entry);
    escLayers.sort((a, b) => a.priority - b.priority);
    return () => popEscLayer(entry.id);
  }

  function popEscLayer(id) {
    const idx = escLayers.findIndex((item) => item.id === id);
    if (idx >= 0) {
      escLayers.splice(idx, 1);
      return true;
    }
    return false;
  }

  function triggerEsc({ bypassThrottle = false } = {}) {
    if (!bypassThrottle && !canFire('esc')) {
      return { handledBy: 'throttled' };
    }
    // 1. 若教师菜单已打开，优先关闭教师菜单
    if (state.menuOpen) {
      state.menuOpen = false;
      notify('shortcut:esc-menu', { open: false, source: 'esc' });
      return { handledBy: 'menu-close' };
    }
    // 2. 消费最顶层内部弹窗/右键菜单/下拉层
    if (escLayers.length > 0) {
      const top = escLayers.pop();
      try {
        top.onDismiss();
      } catch (err) {
        if (typeof console !== 'undefined' && console.error) {
          console.error(`[shortcut-manager] esc layer "${top.id}" error:`, err);
        }
      }
      notify('shortcut:layer-dismissed', { layerId: top.id });
      return { handledBy: 'layer', layerId: top.id };
    }
    // 3. 课堂内无内部弹层 -> 打开 Esc 教师菜单
    if (state.classroomActive) {
      state.menuOpen = true;
      notify('shortcut:esc-menu', { open: true, source: 'esc' });
      return { handledBy: 'menu-open' };
    }
    return { handledBy: 'none' };
  }

  function triggerMenuToggle({ bypassThrottle = false, source = 'alt-m' } = {}) {
    if (!state.classroomActive) return { handledBy: 'ignored-not-in-classroom' };
    if (!bypassThrottle && !canFire('menu')) return { handledBy: 'throttled' };
    state.menuOpen = !state.menuOpen;
    notify('shortcut:esc-menu', { open: state.menuOpen, source });
    return { handledBy: state.menuOpen ? 'menu-open' : 'menu-close' };
  }

  function setMenuOpen(open, source = 'api') {
    const next = Boolean(open);
    if (state.menuOpen === next) return;
    state.menuOpen = next;
    notify('shortcut:esc-menu', { open: state.menuOpen, source });
  }

  function toggleQuiet(force, { bypassThrottle = false, source = 'f7' } = {}) {
    if (!bypassThrottle && force === undefined && !canFire('f7')) {
      return state.quietMode;
    }
    const next = typeof force === 'boolean' ? force : !state.quietMode;
    state.quietMode = next;
    notify('shortcut:quiet', { quietMode: state.quietMode, source });
    return state.quietMode;
  }

  function toggleFreeze(force, { bypassThrottle = false, source = 'f8' } = {}) {
    if (!bypassThrottle && force === undefined && !canFire('f8')) {
      return state.frozen;
    }
    const next = typeof force === 'boolean' ? force : !state.frozen;
    state.frozen = next;
    // F8 绝不自动弹出菜单，绝不改变 F7 安静模式状态
    notify('shortcut:freeze', { frozen: state.frozen, source });
    return state.frozen;
  }

  function setClassroomActive(active) {
    const next = Boolean(active);
    state.classroomActive = next;
    if (!next) {
      state.menuOpen = false;
      state.frozen = false;
      pendingTasks.clear();
    }
    notify('shortcut:classroom', { classroomActive: next });
  }

  function registerPendingTask(id, label = '外部异步任务进行中') {
    if (!id) return;
    pendingTasks.set(String(id), { id: String(id), label, startedAt: Date.now() });
    notify('shortcut:pending-tasks', { pendingTasks: Array.from(pendingTasks.values()) });
  }

  function resolvePendingTask(id) {
    if (!pendingTasks.has(String(id))) return;
    pendingTasks.delete(String(id));
    notify('shortcut:pending-tasks', { pendingTasks: Array.from(pendingTasks.values()) });
  }

  function getPendingTasks() {
    return Array.from(pendingTasks.values());
  }

  function handleKeyDown(e) {
    if (!e || e.defaultPrevented) return;
    if (e.repeat) {
      if (e.key === 'Escape' || e.key === 'F7' || e.key === 'F8' || (e.altKey && (e.key === 'm' || e.key === 'M'))) {
        e.preventDefault();
      }
      return;
    }

    if (e.key === 'Escape') {
      const res = triggerEsc();
      if (res.handledBy !== 'none') {
        e.preventDefault();
        e.stopPropagation();
      }
      return;
    }

    if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'm' || e.key === 'M')) {
      if (state.classroomActive) {
        e.preventDefault();
        e.stopPropagation();
        triggerMenuToggle({ source: 'alt-m' });
      }
      return;
    }

    if (e.key === 'F7' && !e.ctrlKey && !e.altKey && !e.metaKey) {
      e.preventDefault();
      e.stopPropagation();
      toggleQuiet(undefined, { source: 'f7' });
      return;
    }

    if (e.key === 'F8' && !e.ctrlKey && !e.altKey && !e.metaKey) {
      if (state.classroomActive) {
        e.preventDefault();
        e.stopPropagation();
        toggleFreeze(undefined, { source: 'f8' });
      }
    }
  }

  function attach() {
    if (attached || !targetWindow || typeof targetWindow.addEventListener !== 'function') return;
    targetWindow.addEventListener('keydown', handleKeyDown, true);
    attached = true;
  }

  function detach() {
    if (!attached || !targetWindow || typeof targetWindow.removeEventListener !== 'function') return;
    targetWindow.removeEventListener('keydown', handleKeyDown, true);
    attached = false;
  }

  function subscribe(fn) {
    if (typeof fn !== 'function') return () => {};
    subscribers.add(fn);
    return () => subscribers.delete(fn);
  }

  return {
    attach,
    detach,
    getState: snapshot,
    pushEscLayer,
    popEscLayer,
    triggerEsc,
    triggerMenuToggle,
    setMenuOpen,
    toggleQuiet,
    toggleFreeze,
    setClassroomActive,
    registerPendingTask,
    resolvePendingTask,
    getPendingTasks,
    subscribe,
  };
}

export const shortcutManager = createShortcutManager();
export default shortcutManager;
