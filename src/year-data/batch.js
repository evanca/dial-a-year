// Applies queued results in small batches, one batch per frame, never
// mid-frame and never all at once. `schedule(tick)` runs `tick()` at the
// start of each frame until it returns false; with the scene's frame loop
// that is `(tick) => loop.add(() => tick())`, so a batch lands just before
// a render. `apply(items)` gets at most `perTick` items.

export function rafSchedule(tick, raf = globalThis.requestAnimationFrame?.bind(globalThis)) {
  let handle = 0;
  let stopped = false;
  const step = () => {
    handle = 0;
    if (!stopped && tick()) handle = raf(step);
  };
  handle = raf(step);
  return () => {
    stopped = true;
    if (handle) globalThis.cancelAnimationFrame?.(handle);
  };
}

const report = (err) => (globalThis.reportError ? globalThis.reportError(err) : console.error(err));

export function createBatcher({ apply, schedule = rafSchedule, perTick = 2, onError = report }) {
  let queue = [];
  let scheduled = false;
  let cancel = null;

  // A batch that throws is reported, and the queue carries on: one bad
  // update can never leave later results stuck behind it.
  function tick() {
    const batch = queue.slice(0, perTick);
    queue = queue.slice(perTick);
    try {
      if (batch.length) apply(batch);
    } catch (err) {
      onError(err);
    } finally {
      if (!queue.length) {
        scheduled = false;
        cancel = null;
      }
    }
    return queue.length > 0;
  }

  return {
    push(item) {
      queue.push(item);
      if (scheduled) return;
      scheduled = true;
      const stop = schedule(tick);
      if (scheduled) cancel = stop;
    },
    get pending() {
      return queue.length;
    },
    // Drops everything queued (a new year was chosen).
    clear() {
      queue = [];
    },
    dispose() {
      queue = [];
      cancel?.();
      cancel = null;
      scheduled = false;
    },
  };
}
