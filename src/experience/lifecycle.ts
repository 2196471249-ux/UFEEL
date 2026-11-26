type Lifecycle = {
  listeners: AbortController;
  frames: Set<number>;
  timeouts: Set<number>;
  intervals: Set<number>;
};

let active: Lifecycle | undefined;

export function beginLifecycle() {
  const lifecycle: Lifecycle = {
    listeners: new AbortController(),
    frames: new Set(),
    timeouts: new Set(),
    intervals: new Set(),
  };
  active = lifecycle;
  return () => {
    if (active !== lifecycle) return;
    active = undefined;
    lifecycle.listeners.abort();
    for (const id of lifecycle.frames) window.cancelAnimationFrame(id);
    for (const id of lifecycle.timeouts) window.clearTimeout(id);
    for (const id of lifecycle.intervals) window.clearInterval(id);
  };
}

export function listenToWindow<K extends keyof WindowEventMap>(
  type: K,
  listener: (event: WindowEventMap[K]) => void,
  options?: boolean | AddEventListenerOptions,
) {
  if (!active) return;
  const flags = typeof options === 'boolean' ? { capture: options } : options;
  window.addEventListener(type, listener, { ...flags, signal: active.listeners.signal });
}

export function requestFrame(callback: FrameRequestCallback) {
  const lifecycle = active;
  if (!lifecycle) return 0;
  const id = window.requestAnimationFrame(timestamp => {
    lifecycle.frames.delete(id);
    if (active === lifecycle) callback(timestamp);
  });
  lifecycle.frames.add(id);
  return id;
}

export function cancelFrame(id: number) {
  window.cancelAnimationFrame(id);
  active?.frames.delete(id);
}

export function scheduleTimeout(callback: () => void, delay?: number) {
  const lifecycle = active;
  if (!lifecycle) return 0;
  const id = window.setTimeout(() => {
    lifecycle.timeouts.delete(id);
    if (active === lifecycle) callback();
  }, delay);
  lifecycle.timeouts.add(id);
  return id;
}

export function cancelTimeout(id: number) {
  window.clearTimeout(id);
  active?.timeouts.delete(id);
}

export function scheduleInterval(callback: () => void, delay?: number) {
  if (!active) return 0;
  const id = window.setInterval(callback, delay);
  active.intervals.add(id);
  return id;
}
