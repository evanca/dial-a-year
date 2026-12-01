// Waits for something to be shown, with no timer: `when(fn)` runs fn at
// once if it is shown, else the next time `set(true)` is called. One wait
// at a time: a later `when` replaces one that has not run yet. `when`
// returns a cancel that drops its own wait if it has not run; `drop()`
// drops whatever is waiting. The dial panel (dial-ui.js) uses it so focus
// lands on the dial when the camera arrives, however long the move takes
// on a slow machine, and never after the player has gone elsewhere.
export function createShowSignal(shown = false) {
  let waiting = null;
  return {
    get shown() {
      return shown;
    },
    set(next) {
      shown = Boolean(next);
      if (!shown || !waiting) return;
      const fn = waiting;
      waiting = null;
      fn();
    },
    when(fn) {
      waiting = shown ? null : fn;
      if (shown) fn();
      return () => {
        if (waiting === fn) waiting = null;
      };
    },
    drop() {
      waiting = null;
    },
  };
}
