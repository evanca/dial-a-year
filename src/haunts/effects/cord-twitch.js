import { EASE } from '../../motion/easing.js';
import { envelope } from '../envelope.js';

// 8. The phone cord twitches. The coiled cord on the desk jerks
// once, then once more, as if someone pulled it from under the desk: the
// loop on the desk snaps a little to the left and hops, the hanging coil
// follows a beat later, and both spring back. The cord itself moves; no
// new object, no light, no sound file.
//
// Each tug is a sharp pull, then a damped spring back past rest and home.
// The receiver end and the end in the base stay put (the scene weights the
// pull along the cord, src/scene/haunts/bind-cord.js).
//
// Gentle: one softer tug. Reduced motion: no snap and no hop; the loop
// slides a little and slides back, slowly.

// A tug: the pull reaches its full size in RISE ms, is held taut for HOLD
// ms, then let go. The loop on the desk drags on the wood, so it springs
// back with one small overshoot; the hanging coil swings on a little longer.
const RISE = 70;
const HOLD = 50;
const DESK_SPRING = { decay: 90, ring: 300 };
const HANG_SPRING = { decay: 150, ring: 260 };
// The hop: the loop leaves the desk and lands again within HOP ms.
const HOP = 200;
// The hanging coil answers this much later than the loop on the desk.
export const LAG = 60;
// [start ms, size] of each tug.
const TUGS = [[0, 1], [560, 0.55]];
const GENTLE_TUGS = [[0, 0.6]];
// The last ms of each variant ease whatever is left of the ring to rest.
const SETTLE = 200;
const DURATION = 1400;
const GENTLE_DURATION = 900;
// Reduced motion: a slow slide at a third of the size.
const SLIDE = [700, 400, 900];
const SLIDE_SIZE = 0.35;

function tug(t, { decay, ring }) {
  if (t < 0) return 0;
  if (t < RISE) return EASE.out(t / RISE);
  if (t < RISE + HOLD) return 1;
  const k = t - RISE - HOLD;
  return Math.exp(-k / decay) * Math.cos((2 * Math.PI * k) / ring);
}

const hop = (t) => (t >= 0 && t < HOP ? Math.sin((Math.PI * t) / HOP) : 0);

function settle(t, duration) {
  const k = (duration - t) / SETTLE;
  if (k >= 1) return 1;
  return k <= 0 ? 0 : EASE.inOut(k);
}

function tugsAt(t, tugs, duration) {
  const s = settle(t, duration);
  let pull = 0;
  let late = 0;
  let up = 0;
  for (const [at, size] of tugs) {
    pull += size * tug(t - at, DESK_SPRING);
    late += size * tug(t - at - LAG, HANG_SPRING);
    up += size * hop(t - at);
  }
  return { pull: pull * s, late: late * s, hop: up * s };
}

export const cordTwitch = {
  id: 'cord-twitch',
  trigger: 'idle',
  states: ['PHONE_READY'],
  tiers: ['high'],
  plan({ gentle, reduced }) {
    // No sound cue (no new file); Muted shows the same. The peak is the end
    // of the first hold: the loop pulled, up off the desk, the coil after it.
    if (reduced) return { variant: 'slide', duration: SLIDE[0] + SLIDE[1] + SLIDE[2], peak: SLIDE[0] + SLIDE[1] / 2, cues: [] };
    if (gentle) return { variant: 'tug', tugs: GENTLE_TUGS, duration: GENTLE_DURATION, peak: RISE + HOLD, cues: [] };
    return { variant: 'tug', tugs: TUGS, duration: DURATION, peak: RISE + HOLD, cues: [] };
  },
  // pull: the loop on the desk, as a share of its full sideways pull (it
  // swings past rest, below 0, as it springs back); late: the same for the
  // bottom of the hanging coil, LAG ms behind; hop: the loop's lift, 0–1.
  pose(t, plan, level = 1) {
    if (plan.variant === 'slide') {
      const pull = SLIDE_SIZE * envelope(t, ...SLIDE) * level;
      return { pull, late: pull, hop: 0 };
    }
    const { pull, late, hop: up } = tugsAt(t, plan.tugs, plan.duration);
    return { pull: pull * level, late: late * level, hop: up * level };
  },
};
