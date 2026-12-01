// Decides, once per page load, whether the 3D room or the 2D fallback runs.
// The page opens on the
// loading line in plain HTML; `root.dataset.boot` tells its CSS what took
// over: `room` when the room is ready, `fallback` when the 2D path starts.
//
// - `begin()`: the room may start building; false once the fallback has
//   taken over (the deadline passed while modules or fonts were loading).
// - `ready()`: the room is up. Hands over from the loading line and stops
//   the deadline; false if the fallback already took over.
// - `fallback(reason)`: no WebGL, a failed start or a missed deadline. Calls
//   `onFallback(reason)` once; refused once the room is ready.
// After `deadlineMs` with no room, the fallback takes over by itself.

export const ROOM_DEADLINE_MS = 10_000;

const defaultTimers = { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id) };

export function createBootGate({ root, onFallback = () => {}, deadlineMs = ROOM_DEADLINE_MS, timers = defaultTimers }) {
  let mode = 'loading'; // loading → building → room, or → fallback
  let timer = timers.set(() => fallback('late'), deadlineMs);

  function settle(next) {
    mode = next;
    if (timer !== null) timers.clear(timer);
    timer = null;
    root.dataset.boot = next;
  }

  function fallback(reason) {
    if (mode === 'room' || mode === 'fallback') return false;
    settle('fallback');
    onFallback(reason);
    return true;
  }

  return {
    get mode() {
      return mode;
    },
    begin() {
      if (mode !== 'loading') return mode === 'building';
      mode = 'building';
      return true;
    },
    ready() {
      if (mode === 'fallback') return false;
      if (mode !== 'room') settle('room');
      return true;
    },
    fallback,
  };
}

// Runs the room's start behind the gate: straight to the fallback without
// WebGL, never after the fallback took over, and into the fallback if the
// start throws. `build` may be async. Resolves true once the room is ready.
export async function bootRoom({ gate, webgl, build }) {
  if (!gate.begin()) return false;
  if (!webgl()) {
    gate.fallback('no-webgl');
    return false;
  }
  try {
    await build();
  } catch (error) {
    gate.fallback('error');
    throw error;
  }
  return gate.ready();
}
