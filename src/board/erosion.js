// The erosion map for one paper. Pure. Every map pixel
// holds the moment (0…1 of the paper's crumble) at which it goes: mostly
// how far it is from the paper's edge, broken up by seeded fractal noise,
// with a slight lean toward the side the dust comes from. Thresholding the
// map at a rising `t` eats the paper from its edges inward along a ragged
// front, and opens holes inside it just behind that front. No two seeds
// crumble alike.

// A small seeded hash and value noise, so maps are the same on every run.
function hash(x, y, seed) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
const smooth = (t) => t * t * (3 - 2 * t);
function valueNoise(x, y, seed) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const u = smooth(x - xi);
  const v = smooth(y - yi);
  const a = hash(xi, yi, seed);
  const b = hash(xi + 1, yi, seed);
  const c = hash(xi, yi + 1, seed);
  const d = hash(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
// Fractal noise in 0…1: four octaves, the last ones fine enough to crumble.
export function fbm(x, y, seed) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let o = 0; o < 4; o++) {
    sum += amp * valueNoise(x, y, seed + o * 101);
    norm += amp;
    x *= 2.03;
    y *= 2.03;
    amp *= 0.5;
  }
  return sum / norm;
}

export const BINS = 48;
const EDGE = 0.5;
const NOISE = 0.55;
const LEAN = 0.16;

// `w`×`h` CSS px, sampled every `step` px. `lean` is a unit vector pointing
// where the dust comes from: that side goes a little earlier.
export function erosionMap(w, h, { seed = 1, step = 2, lean = { x: -0.7, y: -0.7 }, scale = 28 } = {}) {
  const cols = Math.max(2, Math.ceil(w / step));
  const rows = Math.max(2, Math.ceil(h / step));
  const values = new Float32Array(cols * rows);
  const half = Math.min(w, h) / 2;
  let min = Infinity;
  let max = -Infinity;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = (c + 0.5) * step;
      const y = (r + 0.5) * step;
      const edge = Math.min(x, y, w - x, h - y) / half; // 0 at the edge, 1 at the middle
      const along = ((x / w - 0.5) * lean.x + (y / h - 0.5) * lean.y) * -1; // low on the leaning side
      const v = EDGE * Math.sqrt(Math.max(0, edge)) + NOISE * fbm(x / scale, y / scale, seed) + LEAN * along;
      values[r * cols + c] = v;
      if (v < min) min = v;
      if (v > max) max = v;
    }
  }
  const span = max - min || 1;
  // Pixels by when they go, so the dust can start where the front just passed.
  const bins = Array.from({ length: BINS }, () => []);
  for (let i = 0; i < values.length; i++) {
    values[i] = Math.min(1, Math.max(0, (values[i] - min) / span));
    bins[Math.min(BINS - 1, Math.floor(values[i] * BINS))].push(i);
  }
  return { cols, rows, step, values, bins };
}

// Share of the map gone at `t`: rises from 0 to 1, never jumps.
export function goneAt(map, t) {
  let gone = 0;
  for (const v of map.values) if (v < t) gone++;
  return gone / map.values.length;
}

// The papers start one after another from the far corner toward the
// handset: `centers` are page points; returns a start delay (ms) for each.
export function staggerFrom(centers, corner, spread) {
  const d = centers.map((p) => Math.hypot(p.x - corner.x, p.y - corner.y));
  const far = Math.max(...d, 1);
  return d.map((x) => Math.round((x / far) * spread));
}
