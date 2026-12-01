import { easingFor } from './easing.js';

// An animated list of numbers (a camera pose, a colour, one scalar).
// `to()` always starts from the value and speed it has right now, so a new
// target mid-move never jumps and never stops dead: the old speed bleeds out
// over the new move while the eased path carries it to the target.

const SLOPE_STEP = 1e-4;

// Shape of the leftover speed over a move: starts at slope 1, ends at rest.
function carry(t) {
  return t * (1 - t) * (1 - t);
}

function carrySlope(t) {
  return 1 - 4 * t + 3 * t * t;
}

// Slope of an easing curve at t, measured inside [0, 1].
function easeSlope(ease, t) {
  const a = Math.max(0, t - SLOPE_STEP);
  const b = Math.min(1, t + SLOPE_STEP);
  return (ease(b) - ease(a)) / (b - a);
}

export function createTween(initial) {
  const value = Float64Array.from(initial);
  let move = null;

  function progress(now) {
    return Math.min(1, Math.max(0, (now - move.start) / move.duration));
  }

  function sample(now, out) {
    const t = progress(now);
    const k = move.ease(t);
    const c = carry(t) * move.duration;
    for (let i = 0; i < out.length; i++) {
      out[i] = move.from[i] + (move.to[i] - move.from[i]) * k + move.speed[i] * c;
    }
    return t;
  }

  // Exact speed at `now` (units per ms), even at the very start of a move.
  function speedAt(now) {
    const speed = new Float64Array(value.length);
    if (!move) return speed;
    const t = progress(now);
    if (t >= 1) return speed;
    const k = easeSlope(move.ease, t) / move.duration;
    const c = carrySlope(t);
    for (let i = 0; i < speed.length; i++) {
      speed[i] = (move.to[i] - move.from[i]) * k + move.speed[i] * c;
    }
    return speed;
  }

  // Jumps to `target` and stops (cuts, reduced motion).
  function set(target) {
    value.set(target);
    move = null;
  }

  function start(target, now, duration, ease) {
    if (target.length !== value.length) throw new Error('Tween target has the wrong length');
    if (!(duration > 0)) return set(target);
    const speed = speedAt(now);
    if (move) sample(now, value);
    move = { from: Float64Array.from(value), to: Float64Array.from(target), speed, start: now, duration, ease };
  }

  return {
    value,
    set,

    get moving() {
      return move !== null;
    },

    // Units per millisecond at `now`.
    speedAt,

    // Starts a move to `target` from the current value and speed.
    to(target, { now, duration, ease = 'dolly' }) {
      start(target, now, duration, typeof ease === 'function' ? ease : easingFor(ease));
    },

    // Moves the end point (the screen resized mid-move) but keeps the
    // original end time, from the current value and speed: no jump.
    retarget(target, { now }) {
      if (!move) return set(target);
      const end = move.start + move.duration;
      if (end - now <= 0) return set(target);
      start(target, now, end - now, move.ease);
    },

    stop() {
      move = null;
    },

    // Advances to `now`. Returns true while still moving.
    update(now) {
      if (!move) return false;
      if (sample(now, value) >= 1) {
        value.set(move.to);
        move = null;
      }
      return move !== null;
    },
  };
}
