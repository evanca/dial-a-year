import { flashPlan, createFlashLimit } from './flash.js';

// Distant ambient lightning through the window: now and then, every
// 25–60 s, the window flashes for a beat and lights the room; quiet thunder
// follows 0.5–2 s later. Pure and deterministic: no timers, no DOM, no
// Three.js. The caller passes its clock to tick(now) a few times a second,
// and the random source is injected, so tests replay any sequence.
//
// Options (all read live):
//   mode()   'standard' | 'reduced' | 'off'. Gentle intensity is off
//            (off in Gentle mode); reduced motion is a slow 30% glow.
//   quiet()  true while the player must read or act (a dialog, an Operator
//            line or caption, a held dial, a reaction, a hidden tab). A
//            flash due then waits RETRY_MS; thunder due then is dropped.
//   sound()  false while sound is off (Mute, Muted intensity): no thunder.
//
// Events, by on(type, fn) (returns an unsubscribe):
//   'flash'    the plan (see flash.js): start, peak, peaks, end, level,
//              sample(now), plus `source` ('ambient' or 'manual')
//   'thunder'  { at, flash }: play the rumble now

export const GAP_MS = Object.freeze([25000, 60000]);
export const RETRY_MS = Object.freeze([6000, 12000]);
export const THUNDER_DELAY_MS = Object.freeze([500, 2000]);
export const DOUBLE_CHANCE = 0.35;

export function createLightning({ random = Math.random, mode = () => 'standard', quiet = () => false, sound = () => true, now: start = 0 } = {}) {
  const between = ([lo, hi]) => lo + (hi - lo) * random();
  const listeners = { flash: new Set(), thunder: new Set() };
  const limit = createFlashLimit();
  let nextAt = start + between(GAP_MS);
  let current = null;
  let thunder = null; // { at, flash }
  let off = false;

  const emit = (type, value) => listeners[type].forEach((fn) => fn(value));

  function kindFor(m, wantDouble) {
    if (m === 'reduced') return 'glow';
    return wantDouble ? 'double' : 'single';
  }

  function strike(now, source, wantDouble) {
    const m = mode();
    if (m === 'off') return null;
    const plan = { ...flashPlan(kindFor(m, wantDouble), now), source };
    if (!limit(plan.peaks)) return null;
    current = Object.freeze(plan);
    thunder = sound() ? { at: now + between(THUNDER_DELAY_MS), flash: current } : null;
    emit('flash', current);
    return current;
  }

  return {
    get nextAt() {
      return mode() === 'off' ? null : nextAt;
    },
    get current() {
      return current;
    },

    // Advance to `now`: starts a due flash, sounds due thunder. Returns the
    // flash that started, or null.
    tick(now) {
      if (thunder && now >= thunder.at) {
        const due = thunder;
        thunder = null;
        if (!quiet() && sound() && mode() !== 'off') emit('thunder', { at: now, flash: due.flash });
      }
      if (current && now > current.end) current = null;
      if (mode() === 'off') {
        off = true;
        return null;
      }
      // Back from Gentle: a full wait, so nothing bursts out at once.
      if (off) {
        off = false;
        nextAt = now + between(GAP_MS);
        return null;
      }
      if (now < nextAt) return null;
      if (quiet()) {
        nextAt = now + between(RETRY_MS);
        return null;
      }
      nextAt = now + between(GAP_MS);
      return strike(now, 'ambient', random() < DOUBLE_CHANCE);
    },

    // A flash now, for tests, screenshots and story beats. Still obeys the
    // mode and the 3-per-second limit (null when refused). It does not move
    // the ambient schedule, except that the next ambient flash keeps its
    // distance from this one.
    trigger(now, { double = false } = {}) {
      const plan = strike(now, 'manual', double);
      if (plan) nextAt = Math.max(nextAt, now + GAP_MS[0]);
      return plan;
    },

    // The flash channel at `now` (0 at rest): multiply anything the
    // lightning lights by this, so it adds nothing between flashes.
    sample(now) {
      return current ? current.sample(now) : 0;
    },

    // Start the wait again from `now` (the room came back into view).
    restart(now) {
      nextAt = now + between(GAP_MS);
    },

    on(type, fn) {
      if (!listeners[type]) throw new Error(`lightning: unknown event "${type}"`);
      listeners[type].add(fn);
      return () => listeners[type].delete(fn);
    },
  };
}
