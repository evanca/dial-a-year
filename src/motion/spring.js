// A damped spring on a list of numbers, for physical motion with no fixed
// length: the dial returning to rest, a receiver settling, a card lifting.
// Retargeting keeps the current speed, so it never jumps.
//
// `stiffness` and `damping` are per second²/second. A damping ratio of 1
// (damping = 2·√stiffness) settles fastest with no overshoot.

const STEP_MS = 4;
const MAX_FRAME_MS = 100;

export function createSpring(initial, { stiffness = 170, damping = 26, restDelta = 1e-4, restSpeed = 1e-4 } = {}) {
  const value = Float64Array.from(initial);
  const target = Float64Array.from(initial);
  const speed = new Float64Array(value.length); // units per second
  let last = null;
  let moving = false;

  function settled() {
    for (let i = 0; i < value.length; i++) {
      if (Math.abs(target[i] - value[i]) > restDelta || Math.abs(speed[i]) > restSpeed) return false;
    }
    return true;
  }

  return {
    value,
    speed,

    get moving() {
      return moving;
    },

    to(next, { now, kick } = {}) {
      target.set(next);
      if (kick) for (let i = 0; i < speed.length; i++) speed[i] += kick[i];
      if (!moving) last = now ?? null;
      moving = !settled();
    },

    set(next) {
      value.set(next);
      target.set(next);
      speed.fill(0);
      moving = false;
    },

    // Advances to `now` in small fixed steps (stable at any frame rate).
    // A long gap, such as a hidden tab, is capped instead of exploding.
    update(now) {
      if (!moving) return false;
      if (last === null) last = now;
      let remaining = Math.min(now - last, MAX_FRAME_MS);
      last = now;
      while (remaining > 0) {
        const dt = Math.min(STEP_MS, remaining) / 1000;
        remaining -= STEP_MS;
        for (let i = 0; i < value.length; i++) {
          const force = stiffness * (target[i] - value[i]) - damping * speed[i];
          speed[i] += force * dt;
          value[i] += speed[i] * dt;
        }
      }
      if (settled()) {
        value.set(target);
        speed.fill(0);
        moving = false;
      }
      return moving;
    },
  };
}
