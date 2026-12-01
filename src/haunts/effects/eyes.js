import { EASE } from '../../motion/easing.js';
import { envelope } from '../envelope.js';

// 8. The eyes in the wall. The wall under the
// corkboard, between the phone and the lava lamp, goes dark, and a pair of
// heavy-lidded eyes opens in it. They look away at first, then drift down
// to the phone, the right eye a beat behind the left. A slow blink. Then
// they snap to the player, wide, the pupils shrinking, and stare. A small
// twitch, and they close and sink back into the wall. One plane, no light,
// no sound.
//
// Gentle: the same, at 60%. Reduced motion: no blink, no drift, no snap and
// no twitch; the eyes fade in already open, looking at the player, hold and
// fade out with the dark.

// The dark gathers, holds, and falls once the eyes have closed.
const GATHER = 700;
const DARK_HOLD = 3700;
const DARK_FALL = 600;
const DURATION = GATHER + DARK_HOLD + DARK_FALL;
// The eyes themselves (lids, skin) show a little after the dark starts.
const SHOW = [300, 900];
const HIDE = [4500, 5000];
// The lids: 0 shut, HEAVY half open (the lids hang over the iris), 1 open,
// WIDE as open as they get (the left one still droops, bind-eyes.js).
const HEAVY = 0.62;
const WIDE = 1;
const OPEN = [500, 1300];
const BLINK = [2200, 2480, 2580, 2940];
const SNAP = 3050;
const SNAP_MS = 90;
const CLOSE = [4200, 4520];
// Where they look: 0 away (toward the window), 1 the phone, 2 the player.
// The drift to the phone is slow; the snap is not. The right eye lags.
const DRIFT = [1300, 2150];
const LAG = 220;
const SNAP_LAG = 70;
// The pupils shrink as they snap: 1 at rest, 0.7 at the stare.
const PINPOINT = 0.7;
// The twitch before they go: a few sharp jerks of gaze and lids, [ms, x, y].
const TWITCH = Object.freeze([
  [3880, 0.24, -0.1],
  [3940, -0.18, 0.06],
  [4010, 0.12, 0.1],
  [4090, -0.08, -0.05],
  [4150, 0, 0],
]);
// Reduced motion: a plain fade of the whole pair.
const FADE = 600;
const STILL_HOLD = 1400;

const clamp01 = (x) => Math.min(1, Math.max(0, x));
// 0 → 1 between two moments, eased.
const ramp = (t, [from, to], ease = EASE.inOut) => ease(clamp01((t - from) / (to - from)));

// The twitch's jerk at `t`: gaze offsets and a dip of the lids.
function twitchAt(t) {
  let at = null;
  for (const step of TWITCH) if (t >= step[0]) at = step;
  if (!at || t >= CLOSE[0]) return { x: 0, y: 0, lid: 0 };
  // Each jerk lands at once; the lids flinch and recover over 40 ms.
  const lid = at[1] === 0 ? 0 : 0.3 * (1 - clamp01((t - at[0]) / 40));
  return { x: at[1], y: at[2], lid };
}

// How open the lids are `t` ms in: 0 shut … HEAVY … 1 open … WIDE.
export function lids(t) {
  if (t < BLINK[0]) return HEAVY * ramp(t, OPEN);
  if (t < BLINK[2]) return HEAVY * (1 - ramp(t, [BLINK[0], BLINK[1]]));
  if (t < SNAP) return HEAVY * ramp(t, [BLINK[2], BLINK[3]]);
  if (t < CLOSE[0]) return HEAVY + (WIDE - HEAVY) * ramp(t, [SNAP, SNAP + 120], EASE.out) - twitchAt(t).lid;
  return WIDE * (1 - ramp(t, CLOSE, EASE.in));
}

// Where one eye looks `t` ms in (0 away, 1 the phone, 2 the player), the
// drift `delay` ms and the snap `snapDelay` ms behind the lead eye.
function gaze(t, delay, snapDelay) {
  if (t < SNAP + snapDelay) return ramp(t - delay, DRIFT);
  return 1 + ramp(t, [SNAP + snapDelay, SNAP + snapDelay + SNAP_MS], EASE.out);
}

export const eyes = {
  id: 'eyes',
  trigger: 'idle',
  states: ['PHONE_READY'],
  tiers: ['high', 'low'],
  plan({ gentle, reduced }) {
    const strength = gentle ? 0.6 : 1;
    if (reduced) return { variant: 'still', duration: FADE * 2 + STILL_HOLD, peak: FADE + STILL_HOLD / 2, strength, cues: [] };
    // Peak: snapped to the player, wide open, the pupils pinpoint.
    return { variant: 'stare', duration: DURATION, peak: 3400, strength, cues: [] };
  },
  // opacity: the eyes and their lids; open: the lids (0 shut … 1 open …
  // WIDE); dark: the shadow they sit in; look / lag: where the left / right
  // eye looks (0 away, 1 the phone, 2 the player); jx, jy: the twitch's
  // jerk; pupil: 1, smaller once they snap. Opacity, open and dark are 0
  // at both ends.
  pose(t, plan, level = 1) {
    const k = plan.strength * level;
    if (plan.variant === 'still') {
      const fade = envelope(t, FADE, STILL_HOLD, FADE);
      return { opacity: fade * k, open: 1, dark: fade * k, look: 2, lag: 2, jx: 0, jy: 0, pupil: 1 };
    }
    const shown = t < HIDE[0] ? ramp(t, SHOW) : 1 - ramp(t, HIDE);
    const twitch = twitchAt(t);
    return {
      opacity: shown * k,
      open: lids(t),
      dark: envelope(t, GATHER, DARK_HOLD, DARK_FALL) * k,
      look: gaze(t, 0, 0),
      lag: gaze(t, LAG, SNAP_LAG),
      jx: twitch.x,
      jy: twitch.y,
      pupil: 1 - (1 - PINPOINT) * ramp(t, [SNAP, SNAP + 160], EASE.out),
    };
  },
};
