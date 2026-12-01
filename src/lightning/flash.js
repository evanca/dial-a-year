import { keys } from '../motion/tracks.js';

// One ambient lightning flash as data: its envelope on the room's flash
// channel (0 dark … 1 the channel's full strength; channel.js) and the
// moments that matter to anyone who listens.
//
// Standard: a single strike (160 ms `out` up, 700 ms `in` decay, as the
// future-year reaction) or a double
// flicker (two peaks 240 ms apart). Distant, so it peaks at 0.13 on the
// channel: on the desktop room view (window in frame) that is a
// frame-mean luminance rise of 7.7%, and more than doubles the window
// region (window-look.js), under the 10% limit
// (phone, window cropped: less). Reduced
// motion: one slow glow at 8%, 600 ms `inOut` up and 900 ms down, never a
// flicker.

export const PEAK = 0.13;
export const REDUCED_PEAK = 0.08;

const single = (p) => keys([[0, 0], [160, p, 'out'], [860, 0, 'in']]);
const double = (p) => keys([[0, 0], [110, p, 'out'], [240, p * 0.3, 'in'], [350, p * 0.7, 'out'], [1050, 0, 'in']]);
const glow = (p) => keys([[0, 0], [600, p, 'inOut'], [1500, 0, 'inOut']]);

// The times of each peak, from the start: what the flash limit counts.
const PEAKS = { single: [160], double: [110, 350], glow: [600] };

// kind: 'single' | 'double' | 'glow'. Returns a frozen plan:
//   start, end   ms on the caller's clock
//   peak         time of the brightest moment
//   peaks        every peak's time (a double flicker has two)
//   level        the brightest value on the flash channel
//   sample(now)  the flash channel at `now`, 0 outside the flash
export function flashPlan(kind, start) {
  const level = kind === 'glow' ? REDUCED_PEAK : PEAK;
  const track = { single, double, glow }[kind]?.(level);
  if (!track) throw new Error(`lightning: unknown flash "${kind}"`);
  const peaks = PEAKS[kind].map((t) => start + t);
  return Object.freeze({
    kind,
    start,
    end: start + track.duration,
    peak: peaks[0],
    peaks: Object.freeze(peaks),
    level,
    sample: (now) => (now < start || now > start + track.duration ? 0 : track.sample(now - start)),
  });
}

// WCAG 2.3.1: never more than 3 flashes in any one second. allow(peaks)
// says whether a flash with these peak times keeps every 1 s window at 3
// or fewer, counting the flashes already let through, and records it if so.
export function createFlashLimit({ max = 3, windowMs = 1000 } = {}) {
  let past = [];
  return (peaks) => {
    const all = [...past, ...peaks].sort((a, b) => a - b);
    for (let i = 0; i + max < all.length; i++) if (all[i + max] - all[i] < windowMs) return false;
    const latest = all[all.length - 1];
    past = all.filter((t) => latest - t < windowMs);
    return true;
  };
}
