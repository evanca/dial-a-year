// Page steps for the render budget run (tools/perf-report.mjs): open the room
// at a tier's viewport and pixel ratio, put it in a state, and read the
// next drawn frame from window.__gpu (?perf) with the JS heap.
const LOAD_TIMEOUT_MS = 420_000;

// Times every requestAnimationFrame callback, the page's render included.
// In software WebGL this is CPU time in SwiftShader, not a device measure.
const RAF_TIMER = `(() => {
  const raf = window.requestAnimationFrame.bind(window);
  window.__rafMs = [];
  window.requestAnimationFrame = (cb) => raf((t) => {
    const start = performance.now();
    cb(t);
    window.__rafMs.push(performance.now() - start);
  });
})();`;

export function createPerfSession(page, origin) {
  const { send, evaluate, waitFor } = page;
  let timerAdded = false;

  async function open(path, viewport, ready) {
    if (!timerAdded) {
      await send('Page.addScriptToEvaluateOnNewDocument', { source: RAF_TIMER });
      timerAdded = true;
    }
    await send('Page.navigate', { url: 'about:blank' });
    await send('Storage.clearDataForOrigin', { origin, storageTypes: 'all' });
    await send('Network.setBlockedURLs', { urls: ['*fonts.googleapis.com*', '*fonts.gstatic.com*'] });
    await send('Emulation.setDeviceMetricsOverride', { ...viewport, mobile: false });
    await send('Page.bringToFront');
    await send('Emulation.setFocusEmulationEnabled', { enabled: true });
    const { errorText } = await send('Page.navigate', { url: `${origin}${path}` });
    if (errorText) throw new Error(`Could not load ${path}: ${errorText}`);
    await waitFor(ready, { timeout: LOAD_TIMEOUT_MS, what: `page ready (${ready})` });
  }

  const heapMB = async () => {
    await send('HeapProfiler.collectGarbage').catch(() => {});
    const { usedSize } = await send('Runtime.getHeapUsage');
    return +(usedSize / 1024 / 1024).toFixed(1);
  };

  // The frame drawn after `enter`, with the median rAF time over the next few.
  async function measure(enter) {
    const ok = await evaluate(enter);
    if (ok === false) throw new Error(`state did not apply: ${enter}`);
    const from = await evaluate(`(window.__rafMs.length = 0, window.__gpu?.frame ?? 0)`);
    await waitFor(`(window.__gpu?.frame ?? 0) >= ${from + 3}`, { timeout: 120_000, what: 'three drawn frames' });
    const gpu = await evaluate(`window.__gpu`);
    const times = (await evaluate(`window.__rafMs.slice()`)).sort((a, b) => a - b);
    const frameMs = times.length ? +times[Math.floor(times.length / 2)].toFixed(1) : null;
    return { ...gpu, frameMs, heapMB: await heapMB() };
  }

  return { open, measure, heapMB, evaluate, waitFor, send };
}
