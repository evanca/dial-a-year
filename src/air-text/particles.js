// The air text's particles. Pure: each kind is spawned once and asked
// where it is at a time, the same shape as the board's dust grains
// (src/board/particles.js), whose falling grains the smoke reuses as ash.
//   mote   a speck drawn in from the air to a point on a forming glyph
//   spark  a speck pushed out from a settled glyph, slowing as it fades
//   puff   a torn strand of smoke that rises, stretches, curls and thins out
// Every kind returns null once it has faded, so the field can drop it.
import { fbm } from '../board/erosion.js';
import { grainAt, spawn } from '../board/particles.js';
import { WISP } from './wisp.js';

export const LIMIT = { desktop: 900, phone: 420 };
// Warm ivory with lamp amber and window violet; smoke is ash grey.
export const SHIMMER = ['#f4ead6', '#f4ead6', '#e8b06a', '#a58bd6'];
export const TAUNT = ['#f4ead6', '#d9694a', '#a3271c'];
export const SMOKE = ['#8c8490', '#9a9086', '#77707e'];

const inOut = (t) => 0.5 - Math.cos(Math.PI * t) / 2;
const out = (t) => 1 - (1 - t) ** 3;
// Fades in over the first `a` of its life and out over the rest.
const swell = (k, a) => (k < a ? k / a : 1 - (k - a) / (1 - a));
const age = (p, now) => {
  const a = now - p.born;
  return a < 0 || a >= p.life ? null : a / p.life;
};
const pick = (list, rand) => list[Math.floor(rand() * list.length)];

// A mote from `from` to `to`, on a slight curve, arriving as it fades.
// `trail` draws a short streak behind it (being pulled in, not drifting off).
export function mote(from, to, born, life, palette, rand, trail = true) {
  return {
    kind: 'mote', born, life, trail, x0: from.x, y0: from.y, x1: to.x, y1: to.y,
    bend: (rand() - 0.5) * 40, size: 1.5 + rand() * 1.3, colour: pick(palette, rand),
  };
}

export function spark(at, born, life, palette, rand, speed = 40) {
  const angle = rand() * Math.PI * 2;
  const v = speed * (0.4 + rand() * 0.6);
  return {
    kind: 'spark', born, life, x0: at.x, y0: at.y,
    vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 8, size: 1.2 + rand() * 1.4,
    twinkle: rand() * 6, colour: pick(palette, rand),
  };
}

// A strand of smoke (wisp.js shapes it as curling, forking filaments): it
// rises, widens, sways on seeded noise and twists as it goes, so no two
// curl alike. It keeps near the sprite's own shape (`stretch` about 2.2,
// the sprite's aspect), so its curls are never pulled out into streaks.
export function puff(at, born, life, rand, rise = 110) {
  return {
    kind: 'puff', born, life, x0: at.x, y0: at.y,
    rise: rise * (0.6 + rand() * 0.7), drift: (rand() - 0.5) * 60, seed: Math.floor(rand() * 1000),
    tilt: (rand() - 0.5) * 0.7, flip: rand() < 0.5, stretch: 2.05 + rand() * 0.35, variant: Math.floor(rand() * WISP.variants),
    twist: (rand() < 0.5 ? -1 : 1) * (0.35 + rand() * 0.5), sway: 10 + rand() * 16, phase: rand() * Math.PI * 2,
    w0: 30 + rand() * 14, w1: 70 + rand() * 50, alpha: 0.34 + rand() * 0.22, colour: pick(SMOKE, rand),
  };
}

function wispAt(p, k) {
  const e = out(k);
  const wander = (o) => fbm(p.seed * 0.37 + o, k * 1.8, 7) - 0.5;
  const width = p.w0 + (p.w1 - p.w0) * e;
  const height = width * p.stretch * (1 + 0.2 * e);
  return {
    // Advected sideways by the noise, swaying as it climbs.
    x: p.x0 + p.drift * e + wander(0) * 80 * k + Math.sin(p.phase + k * 5) * p.sway * k,
    // Its foot stays near the edge it came off; the strand trails up from there.
    y: p.y0 - p.rise * e - height * 0.4,
    alpha: swell(k, 0.15) * p.alpha,
    width, height, flip: p.flip,
    angle: p.tilt + p.drift * 0.004 * e + p.twist * e + wander(13) * 1.2 * k,
    variant: p.variant, colour: p.colour, soft: true,
  };
}

// Where a particle is at `now`: { x, y, alpha, size, colour }, or for smoke
// { x, y, alpha, width, height, angle, variant, colour, soft }, or null.
export function particleAt(p, now) {
  if (p.kind === 'grain') return grainOf(p, now);
  const k = age(p, now);
  if (k === null) return null;
  if (p.kind === 'mote') {
    // A short streak behind the head, so the pull reads even in a still.
    const at = (e) => {
      const curve = Math.sin(Math.PI * e) * p.bend;
      return [p.x0 + (p.x1 - p.x0) * e + curve * 0.3, p.y0 + (p.y1 - p.y0) * e - curve];
    };
    const [x, y] = at(inOut(k));
    if (!p.trail) return { x, y, alpha: swell(k, 0.35), size: p.size, colour: p.colour };
    const [tx, ty] = at(inOut(Math.max(0, k - 0.035)));
    return { x, y, tx, ty, alpha: swell(k, 0.35), size: p.size, colour: p.colour };
  }
  if (p.kind === 'spark') {
    const s = (p.life / 1000) * out(k);
    const flicker = 0.75 + 0.25 * Math.sin(p.twinkle + k * 18);
    return { x: p.x0 + p.vx * s, y: p.y0 + p.vy * s, alpha: swell(k, 0.15) * flicker, size: p.size, colour: p.colour };
  }
  return wispAt(p, k);
}

// Ash: the board's falling dust grain, tagged so the field can draw it.
export const ash = (at, born, rand) => ({ ...spawn(at, ['#3a302c', '#8a7a6a', '#c9a27a'], born, rand), kind: 'grain' });
const grainOf = (p, now) => grainAt(p, now);
