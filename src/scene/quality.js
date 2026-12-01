// Render quality tiers. Every GPU cost the room has is capped here, so a weak
// phone gets a smaller frame, not a frozen one.
//
//   high  laptops and desktops: two shadow maps, bloom, practical lights
//   mid   in between: both shadow maps (1024) and practical lights, but no
//         bloom, three-quarter textures, one rain layer
//   low   phones, tablets and weak machines: one small shadow map, no bloom,
//         practicals glow without lighting the room, half-size textures
//
// The idle room is capped here too: dust motes, idle frames per
// second, CRT static frames and the rain shader (`full` runs two layers of
// running drops, `simple` one).
//
// ?quality=high|mid|low overrides the guess (review shots, bug reports).

export const TIERS = Object.freeze({
  high: Object.freeze({
    name: 'high',
    // Which haunt list runs (each effect's `tiers`): mid shares low's.
    hauntTier: 'high',
    // 2x would double the post-processing targets (~180 MB at 1280×800).
    maxPixelRatio: 1.75,
    // render budget; a window too big for it gets a lower pixel ratio
    // (render-budget.js).
    renderTargetMB: 150,
    textureScale: 1,
    anisotropy: 8,
    shadowMapSize: 2048,
    windowShadow: true,
    bloom: true,
    practicalLights: true,
    dust: 600,
    ambientFps: 30,
    staticFrames: 6,
    rain: 'full',
    candies: 18,
    books: 34,
    fringe: 72,
  }),
  mid: Object.freeze({
    name: 'mid',
    hauntTier: 'low',
    maxPixelRatio: 1.5,
    renderTargetMB: 80,
    textureScale: 0.75,
    anisotropy: 4,
    shadowMapSize: 1024,
    windowShadow: true,
    bloom: false,
    practicalLights: true,
    dust: 400,
    ambientFps: 24,
    staticFrames: 4,
    rain: 'simple',
    candies: 12,
    books: 26,
    fringe: 54,
  }),
  low: Object.freeze({
    name: 'low',
    hauntTier: 'low',
    maxPixelRatio: 1.5,
    renderTargetMB: 40,
    textureScale: 0.5,
    anisotropy: 2,
    shadowMapSize: 1024,
    windowShadow: false,
    bloom: false,
    practicalLights: false,
    dust: 200,
    ambientFps: 20,
    staticFrames: 3,
    rain: 'simple',
    candies: 8,
    books: 18,
    fringe: 36,
  }),
});

// A guess from what the browser tells us. Touch-first small screens, few
// cores or little memory mean a phone-class GPU.
//
// - 4 cores or fewer, memory of 4 GB or less, or a touch screen under 900 px
//   on the short side pick low.
// - A measured frame gap (`frameMs`, see probeFrameGap) over 28 ms picks low,
//   also when memory is known.
// - Safari and Firefox have no navigator.deviceMemory (`memory` is null).
//   There, 5 or 6 cores, or a screen of more than 9 million device pixels
//   (the pixel ratio cap cannot save a GPU that has to fill that many), pick
//   mid; anything else picks high.
// A probe that failed or was not run (`frameMs` null) adds nothing. The probe
// only ever lowers the tier.
export const SLOW_FRAME_MS = 28;
export const MAX_SCREEN_PIXELS = 9e6;

export function pickTier({
  search = '',
  touch = false,
  cores = 8,
  memory = null,
  shortSide = 1080,
  longSide = 1920,
  pixelRatio = 1,
  frameMs = null,
} = {}) {
  const forced = new URLSearchParams(search).get('quality');
  if (forced && TIERS[forced]) return TIERS[forced];
  const memoryKnown = Number.isFinite(memory) && memory > 0;
  let weak = (touch && shortSide < 900) || cores <= 4 || (memoryKnown && memory <= 4);
  if (Number.isFinite(frameMs) && frameMs > SLOW_FRAME_MS) weak = true;
  if (weak) return TIERS.low;
  const middling = !memoryKnown
    && (cores <= 6 || shortSide * longSide * pixelRatio * pixelRatio > MAX_SCREEN_PIXELS);
  return middling ? TIERS.mid : TIERS.high;
}

// Median gap between `count` animation frames, in ms, or null when the probe
// cannot say (no rAF, a hidden tab, fewer than 5 usable gaps). It runs on
// frames the page draws anyway, before the room is built, and costs no frame
// of its own. A gap over 250 ms is a paused tab, not a slow frame.
export function medianGap(times, pause = 250) {
  const gaps = [];
  for (let i = 1; i < times.length; i++) {
    const g = times[i] - times[i - 1];
    if (g > 0 && g <= pause) gaps.push(g);
  }
  if (gaps.length < 5) return null;
  gaps.sort((a, b) => a - b);
  return gaps[gaps.length >> 1];
}

// Starts the probe; the returned function gives the result so far (null until
// enough frames came, and always null when rAF is missing).
export function probeFrameGap(count = 10, raf = globalThis.requestAnimationFrame) {
  const times = [];
  let result = null;
  if (typeof raf !== 'function') return () => null;
  const tick = (now) => {
    times.push(now);
    if (times.length < count) raf(tick);
    else result = medianGap(times);
  };
  raf(tick);
  return () => result;
}

export function tierFromBrowser({ frameMs = null } = {}) {
  const shortSide = Math.min(screen.width, screen.height);
  const longSide = Math.max(screen.width, screen.height);
  return pickTier({
    search: location.search,
    touch: matchMedia('(pointer: coarse)').matches,
    cores: navigator.hardwareConcurrency || 8,
    memory: navigator.deviceMemory ?? null,
    shortSide,
    longSide,
    pixelRatio: window.devicePixelRatio || 1,
    frameMs,
  });
}

// Lowers the pixel ratio when frames run slow, one step at a time and never
// below 1. Frames only render while something moves, so it watches the
// gaps between consecutive frames of a move and ignores idle time.
export function createAdaptiveResolution({ max, onChange, budgetMs = 34, sample = 24, min = 1 }) {
  let ratio = max;
  let last = null;
  const gaps = [];
  return {
    get ratio() {
      return ratio;
    },
    // `budget` and `pause` override the defaults for this frame (idle frames pass their own).
    frame(now, budget = budgetMs, pause = 250) {
      const gap = last === null ? null : now - last;
      last = now;
      // A gap longer than `pause` (250 ms) is an idle pause, not a slow frame.
      if (gap === null || gap > pause) return;
      gaps.push(gap);
      if (gaps.length < sample) return;
      const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
      gaps.length = 0;
      if (mean <= budget || ratio <= min) return;
      ratio = Math.max(min, Math.round(ratio * 0.75 * 100) / 100);
      onChange(ratio);
    },
  };
}
