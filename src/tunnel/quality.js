// Quality tiers and the frame-time watchdog. The tunnel
// runs on the clock, so a slow device drops frames, never time; the watchdog
// only lowers cost so the frames it does draw stay smooth.

export const TIERS = Object.freeze({
  high: { name: 'high', scale: 1.5, octaves: 5, fragments: 24 },
  mid: { name: 'mid', scale: 1, octaves: 4, fragments: 16 },
  low: { name: 'low', scale: 0.6, octaves: 3, fragments: 10 },
});
const ORDER = ['high', 'mid', 'low'];

// `param` is the ?tunnelTier= query value: only an own tier name counts, so
// "constructor" or "__proto__" cannot pick an inherited object.
export function pickTier({ param, width = 1440, touch = false, cores = 8 } = {}) {
  if (typeof param === 'string' && Object.hasOwn(TIERS, param)) return TIERS[param];
  if (touch && width < 700) return TIERS.low;
  if (cores <= 4) return TIERS.mid;
  return TIERS.high;
}

// Feed it frame times (ms). Over a 45-frame window averaging above 24 ms
// (under ~42 fps), it steps down one tier; once per window, never up.
// Two frames in a row over `stall` ms (a GPU that cannot keep up at all)
// step down at once; at the low tier they give up WebGL (`onGiveUp`), and
// the page switches to the still DOM tunnel for the rest of the run. One
// frame over `freeze` ms gives up at once, whatever the tier.
export function createWatchdog(tier, { budget = 24, window = 45, stall = 150, freeze = 1000, onDrop = () => {}, onGiveUp = () => {} } = {}) {
  let current = tier;
  let sum = 0;
  let n = 0;
  let slow = 0;
  let gaveUp = false;
  const step = (avg, stalled) => {
    sum = 0;
    n = 0;
    slow = 0;
    const next = ORDER[ORDER.indexOf(current.name) + 1];
    if (next) {
      current = TIERS[next];
      onDrop(current, avg);
    } else if (stalled && !gaveUp) {
      gaveUp = true;
      onGiveUp(avg);
    }
  };
  return {
    get tier() {
      return current;
    },
    frame(ms) {
      if (gaveUp) return;
      // One frame over a second: no tier will save it.
      if (ms > freeze) {
        gaveUp = true;
        return onGiveUp(ms);
      }
      slow = ms > stall ? slow + 1 : 0;
      if (slow >= 2) return step(ms, true);
      sum += Math.min(ms, 200);
      if (++n < window) return;
      const avg = sum / n;
      if (avg > budget) step(avg, false);
      else {
        sum = 0;
        n = 0;
      }
    },
  };
}
