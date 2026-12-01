// Asks the render-on-demand frame loop for idle-room frames at a capped
// rate (the quality tier's `ambientFps`), instead of every display frame.
// Stops its timer while the tab is hidden and asks for nothing while
// `running()` is false (reduced motion, room covered). When running turns
// off it asks for one last frame, so the room settles on its still state.
//
// takeRequest() tells the renderer whether the frame it is drawing was
// asked for here, so idle frames can stay out of the adaptive-resolution
// sampling and the ?trace camera log.

export function createAmbientDriver({ fps, request, running, doc = globalThis.document, timers = globalThis }) {
  if (!(fps > 0)) throw new Error(`Bad ambient fps ${fps}`);
  let id = null;
  let was = false;
  let pending = false;

  function tick() {
    const on = Boolean(running());
    if (on || was) {
      pending = true;
      request();
    }
    was = on;
  }
  function start() {
    if (id === null) id = timers.setInterval(tick, 1000 / fps);
  }
  function stop() {
    if (id !== null) timers.clearInterval(id);
    id = null;
  }
  function sync() {
    if (doc?.hidden) stop();
    else start();
  }
  doc?.addEventListener?.('visibilitychange', sync);
  sync();

  return {
    get ticking() {
      return id !== null;
    },
    takeRequest() {
      const p = pending;
      pending = false;
      return p;
    },
    dispose() {
      stop();
      doc?.removeEventListener?.('visibilitychange', sync);
    },
  };
}
