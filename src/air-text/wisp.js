// The shape of one strand of smoke. A smoke puff is not a soft
// round blob, and not a straight streak either: it is a few filaments that
// rise from a narrow foot, then curl, hook and fork as the air swirls them
// (curl.js traces them through a curl-noise flow). The board's seeded fractal
// noise (src/board/erosion.js `fbm`) then tears them into ribbons over a faint
// veil, and the ends thin to nothing. Narrow where it rises from the burning
// edge (the bottom), wide and curled where it drifts off (the top).
// `wispMask` is pure; `wispSprite` paints it.
import { fbm } from '../board/erosion.js';
import { traceSmoke } from './curl.js';

export const WISP = Object.freeze({ width: 80, height: 176, variants: 4 });

const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Alpha 0…1 for each pixel of a `w`×`h` strand, row by row from the top.
export function wispMask(w = WISP.width, h = WISP.height, seed = 1) {
  const ink = traceSmoke(w, h, seed);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h; // 0 at the top (drifting off), 1 at the bottom (just born)
    const ends = Math.sin(Math.PI * v) ** 0.7;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!ink[i]) continue;
      const body = 1 - Math.exp(-ink[i] * 1.4);
      // Torn along the flow: the noise is finer across than along, so gaps
      // open between the ribbons; a faint veil keeps it smoke, not thread.
      const tear = smoothstep(0.38, 0.62, fbm((x / w) * 6, v * 3, seed + 3));
      out[i] = body * ends * (0.25 + 0.75 * tear);
    }
  }
  return out;
}

// The strand as a small canvas in one `#rrggbb` colour, for the field to stamp.
const masks = new Map();
export function wispSprite(colour, variant) {
  const { width: w, height: h } = WISP;
  if (!masks.has(variant)) masks.set(variant, wispMask(w, h, 17 + variant * 31));
  const alpha = masks.get(variant);
  const s = document.createElement('canvas');
  s.width = w;
  s.height = h;
  const g = s.getContext('2d');
  const img = g.createImageData(w, h);
  const [r, gr, b] = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16));
  for (let i = 0; i < alpha.length; i++) {
    img.data.set([r, gr, b, Math.round(alpha[i] * 255)], i * 4);
  }
  g.putImageData(img, 0, 0);
  return s;
}
