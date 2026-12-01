import { envelope } from '../envelope.js';

// 3. The creature in the TV (redrawn after the owner's
// reference). A dark, faceless creature crawls up into the CRT static from
// the bottom of the screen, presses one clawed hand flat on the inside of
// the glass, turns its head a little toward the player, then the hand
// slides down and fades and the creature drops out with a burst of static
// and a glitch line. The static keeps running behind it; inside the shape
// it only darkens. Reduced motion holds a still of the pressed hand.

const DURATION = 4000;
const PEAK = 2300;
// SFX_HISS_01's file, on the ambience bus under the room bed (src/audio/cues.js).
const SWELL = 'sfx/crt_static_swell';

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const ramp = (t, a, b) => clamp01((t - a) / (b - a));
const smooth = (x) => x * x * (3 - 2 * x);
const easeOut = (x) => 1 - (1 - x) ** 3;
const easeIn = (x) => x * x * x;

// The pose the still and the TV reaction show: risen, the hand
// pressed flat, the head turned halfway.
export const PRESSED = Object.freeze({ rise: 1, sway: 0, hand: 1, press: 1, slide: 0, turn: 0.5, burst: 0, glitch: 0, line: 0.45 });

// The motion at `t` ms: all 0–1 except sway (−1–1); line is the glitch
// line's height on the screen, 0 at the bottom.
export function motion(t) {
  const crawl = ramp(t, 250, 1500);
  const drop = easeIn(ramp(t, 3350, 3620));
  return {
    // Up from below the screen's bottom edge, then down and out again.
    rise: easeOut(crawl) * (1 - drop),
    // A shoulder-to-shoulder heave while it crawls, still once it is up.
    sway: Math.sin(crawl * Math.PI * 3) * (1 - crawl),
    // The hand comes to the glass and spreads flat (press), then slides
    // down the glass and fades.
    hand: smooth(ramp(t, 1350, 1600)) * (1 - smooth(ramp(t, 2900, 3400))),
    press: smooth(ramp(t, 1350, 1700)),
    slide: smooth(ramp(t, 2650, 3350)),
    // A small turn toward the player at the peak, and back.
    turn: smooth(ramp(t, 1850, PEAK)) * (1 - smooth(ramp(t, 2850, 3300))),
    // One swell of static and one glitch line as it drops away.
    burst: Math.sin(Math.PI * ramp(t, 3330, 3650)),
    glitch: t >= 3360 && t < 3600 ? 1 : 0,
    line: 0.62 - 0.4 * ramp(t, 3360, 3600),
  };
}

export const tvSilhouette = {
  id: 'tv-silhouette',
  trigger: 'idle',
  // The ringback of S05 too, when no caption is on screen.
  states: ['PHONE_READY', 'CALL_CONNECTING'],
  tiers: ['high', 'low'],
  plan({ gentle, reduced }) {
    return {
      duration: DURATION,
      peak: PEAK,
      variant: reduced ? 'still' : 'full',
      // Gentle: half strength, and only in the idle room.
      strength: gentle ? 0.5 : 1,
      states: gentle ? ['PHONE_READY'] : undefined,
      cues: [{ at: 0, id: SWELL }],
    };
  },
  // mask: how dark the creature is in the static, 0–1; the rest is motion.
  pose(t, plan, level = 1) {
    if (plan.variant === 'still') {
      return { ...PRESSED, mask: envelope(t, 600, DURATION - 1200, 600) * plan.strength * level };
    }
    const m = motion(t);
    // It forms out of the static as it climbs and is gone once it drops.
    const formed = smooth(ramp(t, 200, 1100)) * (1 - smooth(ramp(t, 3450, 3700)));
    return { ...m, mask: formed * plan.strength * level, burst: m.burst * plan.strength * level };
  },
};
