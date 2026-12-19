/* HYPERMES lightweight performance diagnostics. No UI, network, or persistence. */
(function (global) {
  'use strict';
  if (global.HGPerformance) return;

  const MAX_SAMPLES = 180;
  const samples = Object.create(null);
  const longTasks = [];
  const frameGaps = [];
  let lastFrame = 0;
  let frameHandle = 0;
  let running = false;

  function push(list, value) {
    list.push(value);
    if (list.length > MAX_SAMPLES) list.shift();
  }
  function percentile(values, fraction) {
    if (!values.length) return 0;
    const sorted = values.slice().sort((a, b) => a - b);
    return sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * fraction))];
  }
  function record(name, duration, detail) {
    if (!Number.isFinite(duration) || duration < 0) return;
    const key = String(name || 'unknown');
    const list = samples[key] || (samples[key] = []);
    push(list, { duration: Math.round(duration * 100) / 100, at: Date.now(), detail: detail || null });
  }
  function frameTick(now) {
    if (!running || document.visibilityState === 'hidden') {
      lastFrame = 0;
      frameHandle = requestAnimationFrame(frameTick);
      return;
    }
    if (lastFrame) {
      const gap = now - lastFrame;
      if (gap > 32) push(frameGaps, { gap: Math.round(gap * 100) / 100, at: Date.now() });
    }
    lastFrame = now;
    frameHandle = requestAnimationFrame(frameTick);
  }
  function startFrames() {
    if (running) return;
    running = true;
    lastFrame = 0;
    frameHandle = requestAnimationFrame(frameTick);
  }
  function stopFrames() {
    running = false;
    if (frameHandle) cancelAnimationFrame(frameHandle);
    frameHandle = 0;
    lastFrame = 0;
  }
  function report() {
    const timings = {};
    for (const [name, list] of Object.entries(samples)) {
      const values = list.map(x => x.duration);
      timings[name] = {
        count: values.length,
        lastMs: values.at(-1) || 0,
        averageMs: values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length * 100) / 100 : 0,
        p95Ms: Math.round(percentile(values, 0.95) * 100) / 100,
        maxMs: Math.round(Math.max(0, ...values) * 100) / 100,
        recent: list.slice(-8)
      };
    }
    return {
      capturedAt: new Date().toISOString(),
      page: global.location ? global.location.pathname : '',
      visibility: document.visibilityState,
      timings,
      longTasks: { count: longTasks.length, recent: longTasks.slice(-10) },
      frameGaps: { count: frameGaps.length, recent: frameGaps.slice(-10) },
      memory: global.performance && global.performance.memory ? {
        supported: true,
        usedJSHeapSize: Number(global.performance.memory.usedJSHeapSize) || 0,
        totalJSHeapSize: Number(global.performance.memory.totalJSHeapSize) || 0,
        jsHeapSizeLimit: Number(global.performance.memory.jsHeapSizeLimit) || 0
      } : { supported: false }
    };
  }
  function reset() {
    for (const key of Object.keys(samples)) delete samples[key];
    longTasks.length = 0;
    frameGaps.length = 0;
  }

  global.HGPerformance = { record, report, reset, startFrames, stopFrames };

  if (typeof PerformanceObserver !== 'undefined') {
    try {
      const observer = new PerformanceObserver(list => {
        for (const entry of list.getEntries()) {
          push(longTasks, { duration: Math.round(entry.duration * 100) / 100, startTime: Math.round(entry.startTime * 100) / 100, at: Date.now() });
        }
      });
      observer.observe({ type: 'longtask', buffered: true });
    } catch (_) { /* Long Task API is not supported in every browser. */ }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') startFrames();
    else { lastFrame = 0; }
  });
  if (document.visibilityState !== 'hidden') startFrames();
})(window);
