// Watches the room's canvas for a lost WebGL context ("Protect
// against WebGL context loss"). Phones drop the context of a tab in the
// background; the browser may give it back later.
//
// - `webglcontextlost`: preventDefault, so the browser may restore it, and
//   wait. The wait runs only while the page is visible: a hidden tab gets
//   its context back when it is shown again, not before.
// - `webglcontextrestored` within `restoreMs`: the wait is cancelled and
//   `onRestored()` redraws the room.
// - No restore within `restoreMs` of the page being visible: `onGiveUp()`
//   runs once, and the watch ends (the 2D fallback takes over).
// The spec gives no timeout; 3 s is long enough for a driver reset.

export const RESTORE_WAIT_MS = 3000;

const defaultTimers = { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id) };

export function watchContextLoss({
  canvas,
  doc = globalThis.document,
  timers = defaultTimers,
  restoreMs = RESTORE_WAIT_MS,
  onRestored = () => {},
  onGiveUp = () => {},
}) {
  let lost = false;
  let done = false;
  let timer = null;

  function stopWaiting() {
    if (timer !== null) timers.clear(timer);
    timer = null;
  }

  function wait() {
    if (!lost || done || timer !== null || doc?.visibilityState === 'hidden') return;
    timer = timers.set(giveUp, restoreMs);
  }

  function giveUp() {
    timer = null;
    dispose();
    onGiveUp();
  }

  function onLost(event) {
    event.preventDefault();
    lost = true;
    wait();
  }

  function onBack() {
    if (!lost || done) return;
    lost = false;
    stopWaiting();
    onRestored();
  }

  // A hidden page pauses the wait; shown again, it starts afresh.
  function onVisibility() {
    if (doc.visibilityState === 'hidden') stopWaiting();
    else wait();
  }

  function dispose() {
    done = true;
    stopWaiting();
    canvas.removeEventListener('webglcontextlost', onLost);
    canvas.removeEventListener('webglcontextrestored', onBack);
    doc?.removeEventListener?.('visibilitychange', onVisibility);
  }

  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onBack);
  doc?.addEventListener?.('visibilitychange', onVisibility);
  return { dispose };
}
