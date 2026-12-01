import { EASE } from '../../motion/easing.js';
import { envelope } from '../envelope.js';

// 11. The pumpkin flame leans toward the player. The candle inside
// the jack-o'-lanterns bends, slowly and against any draught, toward the
// camera: the light in the carved face slides to the side that faces the
// player, the flame's tongue tilts and shortens in the mouth as it points
// out at them, and the far side of the face sinks to embers. It holds,
// trembling, then snaps back upright, recoils a little past it and gutters
// before its light slowly comes back. Both pumpkins (the desk's and the
// shelf's) do it, so the phone framing, which shows only the shelf one,
// sees it too.
//
// Light: the face's glow is moved, not raised. No new light, no mesh, no
// sound file; it lives in the pumpkins' own shader, and the desk pumpkin's
// existing practical light follows the flame (src/scene/haunts/bind-pumpkin.js).
// The light comes back over 900 ms after the snap, never as a flash.
//
// Gentle: a smaller, slower lean that eases back with no snap.
// Reduced motion: a calm glow drift only — the flame does not lean or tilt.

// [from, to] ms of each beat.
const LEAN = [400, 1800];
const SNAP = [3000, 3220];
const RECOIL = [3220, 3480];
const SETTLE = [3480, 4100];
// The light comes back slower than the flame snaps: over 900 ms, so the
// face never brightens suddenly (a glow takes at least
// 400 ms to rise). Until it does, the face sits dim, like a guttering wick.
const RELIGHT = [3000, 3900];
const DURATION = 4300;
// The flame trembles while it leans: a small slow sway (radians of tilt).
const SWAY = { size: 0.07, hz: 1.4 };
// How far past upright the snap throws it (as a lean).
const RECOIL_SIZE = -0.22;
// Gentle: 60% lean, 1.4× slower in, eased back over a second.
const GENTLE = { lean: [600, 2500], hold: 3500, back: [3500, 4600], duration: 4800, size: 0.6 };
// Reduced motion: the glow drifts, the flame does not lean or tilt.
const CALM = { rise: 1000, hold: 1200, fall: 1000, size: 0.4 };

// 0 → 1 between two moments, eased.
const ramp = (t, [from, to], ease = EASE.inOut) => ease(Math.min(1, Math.max(0, (t - from) / (to - from))));

// The flame's lean `t` ms in: 0 upright, 1 fully toward the player, below
// 0 away.
export function lean(t) {
  if (t < SNAP[0]) return ramp(t, LEAN);
  if (t < RECOIL[0]) return 1 - (1 - RECOIL_SIZE) * ramp(t, SNAP, EASE.out);
  if (t < SETTLE[0]) return RECOIL_SIZE;
  return RECOIL_SIZE * (1 - ramp(t, SETTLE));
}

// How far the face's light has gone over to the lean: 0 rest … 1.
export function glow(t) {
  return t < RELIGHT[0] ? ramp(t, LEAN) : 1 - ramp(t, RELIGHT);
}

// The tremble only while it leans, fading in with the lean.
const sway = (t, k) => SWAY.size * k * Math.sin((2 * Math.PI * SWAY.hz * t) / 1000);

export const pumpkinFlame = {
  id: 'pumpkin-flame',
  trigger: 'idle',
  states: ['PHONE_READY'],
  tiers: ['high', 'low'],
  plan({ gentle, reduced }) {
    if (reduced) return { variant: 'calm', duration: CALM.rise + CALM.hold + CALM.fall, peak: CALM.rise + CALM.hold / 2, cues: [] };
    if (gentle) return { variant: 'gentle', duration: GENTLE.duration, peak: GENTLE.hold - 300, cues: [] };
    // Peak: fully leaned, mid-tremble, before the snap.
    return { variant: 'lean', duration: DURATION, peak: 2300, cues: [] };
  },
  // lean: the flame's tilt toward the player (0 rest, 1 full, < 0 away);
  // sway: extra tilt in radians; glow: how far the face's light has gone
  // over to the lean (0 rest … 1), never more than the lean on the way in.
  // All 0 at rest.
  pose(t, plan, level = 1) {
    if (plan.variant === 'calm') {
      const k = CALM.size * envelope(t, CALM.rise, CALM.hold, CALM.fall) * level;
      return { lean: 0, sway: 0, glow: k };
    }
    if (plan.variant === 'gentle') {
      const k = (t < GENTLE.hold ? ramp(t, GENTLE.lean) : 1 - ramp(t, GENTLE.back)) * level;
      return { lean: GENTLE.size * k, sway: 0, glow: GENTLE.size * k };
    }
    const held = t < SNAP[0] ? ramp(t, LEAN) : 0;
    return { lean: lean(t) * level, sway: sway(t, held) * level, glow: glow(t) * level };
  },
};
