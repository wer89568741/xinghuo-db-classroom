/**
 * AG14 平台级生命周期与资源释放守卫（零学科硬编码）
 * 统一托管定时器、动画帧、事件监听、音频与子模块销毁，保证切课零残留。
 */

export function createLifecycleGuard(scopeName = 'classroom') {
  let disposed = false;
  const timers = new Set();
  const intervals = new Set();
  const rafs = new Set();
  const disposers = new Set();
  const audioHandles = new Set();

  function assertAlive() {
    return !disposed;
  }

  function setTimeoutSafe(fn, delayMs) {
    if (disposed || typeof fn !== 'function') return null;
    const id = setTimeout(() => {
      timers.delete(id);
      if (!disposed) {
        try {
          fn();
        } catch (err) {
          console.error(`[lifecycle-guard:${scopeName}] timeout error:`, err);
        }
      }
    }, delayMs);
    timers.add(id);
    return id;
  }

  function clearTimeoutSafe(id) {
    if (id == null) return;
    timers.delete(id);
    clearTimeout(id);
  }

  function setIntervalSafe(fn, intervalMs) {
    if (disposed || typeof fn !== 'function') return null;
    const id = setInterval(() => {
      if (disposed) {
        clearInterval(id);
        intervals.delete(id);
        return;
      }
      try {
        fn();
      } catch (err) {
        console.error(`[lifecycle-guard:${scopeName}] interval error:`, err);
      }
    }, intervalMs);
    intervals.add(id);
    return id;
  }

  function clearIntervalSafe(id) {
    if (id == null) return;
    intervals.delete(id);
    clearInterval(id);
  }

  function requestAnimationFrameSafe(fn) {
    if (disposed || typeof fn !== 'function' || typeof requestAnimationFrame !== 'function') {
      return null;
    }
    const id = requestAnimationFrame((ts) => {
      rafs.delete(id);
      if (!disposed) {
        try {
          fn(ts);
        } catch (err) {
          console.error(`[lifecycle-guard:${scopeName}] raf error:`, err);
        }
      }
    });
    rafs.add(id);
    return id;
  }

  function listen(target, eventName, handler, options) {
    if (disposed || !target || typeof target.addEventListener !== 'function' || typeof handler !== 'function') {
      return () => {};
    }
    target.addEventListener(eventName, handler, options);
    const off = () => {
      try {
        target.removeEventListener(eventName, handler, options);
      } catch {
        // ignore
      }
      disposers.delete(off);
    };
    disposers.add(off);
    return off;
  }

  function trackAudio(audioEl) {
    if (!audioEl) return audioEl;
    audioHandles.add(audioEl);
    return audioEl;
  }

  function stopAllAudio() {
    for (const audioEl of Array.from(audioHandles)) {
      try {
        if (typeof audioEl.pause === 'function') audioEl.pause();
        if ('currentTime' in audioEl) audioEl.currentTime = 0;
        if (typeof audioEl.stop === 'function') audioEl.stop();
      } catch {
        // ignore
      }
    }
    audioHandles.clear();
  }

  function addDisposer(fn) {
    if (typeof fn !== 'function') return () => {};
    if (disposed) {
      try {
        fn();
      } catch {
        // ignore
      }
      return () => {};
    }
    disposers.add(fn);
    return () => disposers.delete(fn);
  }

  function getActiveCounts() {
    return {
      disposed,
      timers: timers.size,
      intervals: intervals.size,
      rafs: rafs.size,
      audio: audioHandles.size,
      disposers: disposers.size,
    };
  }

  function dispose(reason = 'unload') {
    if (disposed) return getActiveCounts();
    disposed = true;

    for (const id of timers) clearTimeout(id);
    timers.clear();

    for (const id of intervals) clearInterval(id);
    intervals.clear();

    if (typeof cancelAnimationFrame === 'function') {
      for (const id of rafs) cancelAnimationFrame(id);
    }
    rafs.clear();

    stopAllAudio();

    for (const fn of Array.from(disposers).reverse()) {
      try {
        fn(reason);
      } catch (err) {
        console.error(`[lifecycle-guard:${scopeName}] disposer error:`, err);
      }
    }
    disposers.clear();

    return getActiveCounts();
  }

  return {
    scopeName,
    isAlive: assertAlive,
    isDisposed: () => disposed,
    setTimeout: setTimeoutSafe,
    clearTimeout: clearTimeoutSafe,
    setInterval: setIntervalSafe,
    clearInterval: clearIntervalSafe,
    requestAnimationFrame: requestAnimationFrameSafe,
    listen,
    trackAudio,
    stopAllAudio,
    addDisposer,
    getActiveCounts,
    dispose,
  };
}

export default createLifecycleGuard;
