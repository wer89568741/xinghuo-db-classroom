/**
 * AG11 全平台轻量事件总线（原生 ESM，零外部依赖，零学科硬编码）
 * 支持作用域自动清理，供各视图模块与课堂运行壳解耦通信。
 */

export function createPlatformBus() {
  /** @type {Map<string, Set<Function>>} */
  const listeners = new Map();

  function on(event, handler) {
    if (typeof event !== 'string' || typeof handler !== 'function') {
      return () => {};
    }
    let set = listeners.get(event);
    if (!set) {
      set = new Set();
      listeners.set(event, set);
    }
    set.add(handler);
    return () => off(event, handler);
  }

  function once(event, handler) {
    if (typeof handler !== 'function') return () => {};
    const wrapper = (payload) => {
      off(event, wrapper);
      handler(payload);
    };
    return on(event, wrapper);
  }

  function off(event, handler) {
    const set = listeners.get(event);
    if (!set) return;
    set.delete(handler);
    if (set.size === 0) listeners.delete(event);
  }

  function emit(event, payload) {
    const set = listeners.get(event);
    if (!set || set.size === 0) return;
    // 复制快照避免回调内增删监听影响迭代
    for (const fn of Array.from(set)) {
      try {
        fn(payload);
      } catch (err) {
        if (typeof console !== 'undefined' && console.error) {
          console.error(`[platform-bus] listener error on "${event}":`, err);
        }
      }
    }
  }

  function createScope() {
    /** @type {Array<Function>} */
    const disposers = [];
    let disposed = false;

    return {
      on(event, handler) {
        if (disposed) return () => {};
        const unsub = on(event, handler);
        disposers.push(unsub);
        return unsub;
      },
      once(event, handler) {
        if (disposed) return () => {};
        const unsub = once(event, handler);
        disposers.push(unsub);
        return unsub;
      },
      emit(event, payload) {
        if (disposed) return;
        emit(event, payload);
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        while (disposers.length > 0) {
          const fn = disposers.pop();
          try {
            fn();
          } catch (_) {
            // 忽略清理异常
          }
        }
      },
    };
  }

  function clear() {
    listeners.clear();
  }

  return { on, once, off, emit, createScope, clear };
}

export const platformBus = createPlatformBus();
export default platformBus;
