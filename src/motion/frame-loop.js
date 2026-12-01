// Render on demand. Nothing draws unless something changed or is moving, so
// an idle scene costs no GPU time. While the tab is hidden the loop stops and
// the motion clock stops with it: moves resume where they were, not at the end.
//
//   const loop = createFrameLoop({ render });
//   loop.add((now) => tween.update(now)); // returns true while moving
//   loop.request();                       // one frame after a still change

export function createFrameLoop({
  render,
  raf = globalThis.requestAnimationFrame?.bind(globalThis),
  caf = globalThis.cancelAnimationFrame?.bind(globalThis),
  doc = globalThis.document,
  clock = () => globalThis.performance.now(),
  onError = (error) => (globalThis.reportError ? globalThis.reportError(error) : console.error(error)),
} = {}) {
  const animators = new Set();
  let handle = 0;
  let pausedAt = doc?.hidden ? clock() : null;
  let pausedTotal = 0;
  let frames = 0;
  let disposed = false;

  // Milliseconds of visible time. Every animation reads time from here.
  function now() {
    return (pausedAt ?? clock()) - pausedTotal;
  }

  function tick() {
    handle = 0;
    const t = now();
    try {
      for (const animate of [...animators]) {
        let moving = false;
        try {
          moving = animate(t);
        } catch (error) {
          // A broken animator is dropped and reported; the scene keeps going.
          onError(error);
        }
        if (!moving) animators.delete(animate);
      }
      render(t);
      frames++;
    } catch (error) {
      onError(error);
    } finally {
      // Still moving (or added during this frame): keep going, even if a
      // frame threw, so one bad frame cannot freeze the scene.
      if (animators.size) request();
    }
  }

  function request() {
    if (!handle && pausedAt === null && !disposed) handle = raf(tick);
  }

  function onVisibility() {
    if (doc.hidden) {
      if (pausedAt === null) pausedAt = clock();
      if (handle) caf(handle);
      handle = 0;
    } else if (pausedAt !== null) {
      pausedTotal += clock() - pausedAt;
      pausedAt = null;
      request(); // one frame, in case the GPU dropped the last one
    }
  }

  doc?.addEventListener?.('visibilitychange', onVisibility);

  return {
    now,
    request,

    // Runs `animate(now)` every frame until it returns false.
    add(animate) {
      if (disposed) return () => {};
      animators.add(animate);
      request();
      return () => animators.delete(animate);
    },

    get idle() {
      return handle === 0 && animators.size === 0;
    },

    // Frames drawn so far; lets tests and profiling prove the idle claim.
    get frames() {
      return frames;
    },

    dispose() {
      disposed = true;
      doc?.removeEventListener?.('visibilitychange', onVisibility);
      if (handle) caf(handle);
      handle = 0;
      animators.clear();
    },
  };
}
