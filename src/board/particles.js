// Dust grains for Dial Another Year. Pure. Grains are
// born on the map pixels the erosion front has just passed, 1–3 px, in the
// paper's own colours with some ink and char; they fall under a little
// gravity, drift sideways on a slow wobble, and fade.
import { BINS } from './erosion.js';

export const LIMIT = { desktop: 1400, phone: 600, low: 0 };
const GRAVITY = 260; // px/s²
export const LIFE = [550, 1000]; // ms

// Grains to emit as the front moves from `t0` to `t1` over a paper of
// `area` px²: dense enough to read as dust, never more than `cap`.
export const grainsFor = (t0, t1, area, cap = 160) => Math.min(cap, Math.round(Math.max(0, t1 - t0) * area * 0.02));

// A pixel the front passed between t0 and t1, as local CSS px.
export function frontPixel(map, t0, t1, rand) {
  const lo = Math.max(0, Math.floor(t0 * BINS));
  const hi = Math.min(BINS - 1, Math.floor(t1 * BINS));
  for (let tries = 0; tries < 4; tries++) {
    const bin = map.bins[lo + Math.floor(rand() * (hi - lo + 1))];
    if (!bin?.length) continue;
    const i = bin[Math.floor(rand() * bin.length)];
    const c = i % map.cols;
    const r = (i - c) / map.cols;
    return { x: (c + rand()) * map.step, y: (r + rand()) * map.step };
  }
  return null;
}

export function spawn(at, palette, born, rand) {
  const life = LIFE[0] + rand() * (LIFE[1] - LIFE[0]);
  return {
    x: at.x, y: at.y, born, life,
    vx: (rand() - 0.5) * 50, vy: -12 - rand() * 28,
    wobble: rand() * Math.PI * 2, size: 1 + Math.round(rand() * 2),
    colour: palette[Math.floor(rand() * palette.length)],
  };
}

// Where a grain is at `now`, or null once it has faded.
export function grainAt(g, now) {
  const age = now - g.born;
  if (age < 0 || age >= g.life) return null;
  const s = age / 1000;
  const k = age / g.life;
  return {
    x: g.x + g.vx * s + Math.sin(g.wobble + s * 7) * 5 * k,
    y: g.y + g.vy * s + 0.5 * GRAVITY * s * s,
    alpha: (1 - k) * (k < 0.08 ? k / 0.08 : 1),
    size: g.size,
    colour: g.colour,
  };
}

// Each paper's dust: its own fill (twice as likely), a dull brown, ink, char.
const FILLS = [
  ['cassette', '#3b3238'], ['vhs', '#2a1c2c'], ['sleeve78', '#b88d55'], ['shiptag', '#c49a62'],
  ['ticket', '#d4bd8c'], ['telegram', '#e6d49c'], ['receipt', '#f1ebdd'],
  ['clipping', '#ddd3bd'], ['print', '#f2ecdc'], ['instant', '#ece4d2'], ['patch', '#e8a35c'],
  ['share', '#efe2c6'], ['tag', '#2a2230'], ['year', '#efe4c4'],
];
export function dustColour(classNames) {
  const list = String(classNames).split(/\s+/);
  return FILLS.find(([name]) => list.includes(name))?.[1] ?? '#e8dcc0';
}
export const paletteFor = (classNames) => [dustColour(classNames), dustColour(classNames), '#8a6a44', '#2b1f17', '#1e0d05'];
