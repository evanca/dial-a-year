// One air line regrouping into another (S02: the seven words →
// YOU. COWARD!). Every glyph of the old line
// jolts, then flies on its own arc to its place in the new line (plan.js
// `rearrangePlan`), scaling up as it goes; glyphs with no letter to become
// thin out mid-flight. The new letters condense in the last 200 ms as the
// old ones arrive, and the new line settles with one small overshoot, then
// breathes. No flash: nothing brightens the screen.
// Reduced motion: the old line fades out, the new one fades in; no flight.
import { EASE, play, whenDone } from './anim.js';
import { boxOf, centre } from './line.js';
import { TAUNT, mote, spark } from './particles.js';
import { rearrangePlan } from './plan.js';

export const REGROUP = Object.freeze({
  full: { duration: 600, settle: 200, overshoot: 1.02, breathe: 3000 },
  reduced: { out: 200, in: 300 },
});

export function regroup(source, target, { motion = REGROUP.full, reduced, field, rand, now, palette = TAUNT, bag, done = () => {} }) {
  const flights = [];
  const hideSource = () => {
    source.node.hidden = true;
    done();
  };
  const sb = reduced ? [] : source.glyphs.map(boxOf);
  const tb = reduced ? [] : target.glyphs.map(boxOf);
  if (reduced || !sb.every(Boolean) || !tb.every(Boolean)) {
    const out = reduced ? REGROUP.reduced.out : motion.duration;
    const inn = reduced ? REGROUP.reduced.in : motion.duration;
    flights.push(play(source.node, [{ opacity: 1 }, { opacity: 0 }], { duration: out, easing: EASE.inOut }, bag));
    play(target.node, [{ opacity: 0 }, { opacity: 1 }], { duration: inn, easing: EASE.inOut, fill: 'backwards' }, bag);
    if (!reduced) breathe(target, motion, bag);
    whenDone(flights, hideSource);
    return flights;
  }

  const { duration, settle, overshoot } = motion;
  const { moves } = rearrangePlan(source.text, target.text);
  const t = now();
  const specks = [];
  for (const m of moves) {
    const g = source.glyphs[m.from];
    const a = centre(sb[m.from]);
    const b = centre(tb[m.to]);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const s = tb[m.to].height / sb[m.from].height;
    // The arc bends off the straight path by up to a fifth of its length.
    const bend = (rand() - 0.5) * 0.4;
    const mx = dx * 0.55 - dy * bend;
    const my = dy * 0.55 + dx * bend;
    const spin = (rand() - 0.5) * 30;
    const jolt = `translate(${((rand() - 0.5) * 10).toFixed(1)}px, ${((rand() - 0.5) * 8).toFixed(1)}px) rotate(${(spin / 3).toFixed(1)}deg)`;
    const become = m.role === 'become';
    flights.push(play(g, [
      { transform: 'none', opacity: 1, filter: 'blur(0px)' },
      { transform: jolt, opacity: 1, offset: 0.1 },
      { transform: `translate(${mx.toFixed(1)}px, ${my.toFixed(1)}px) scale(${(1 + (s - 1) * 0.55).toFixed(3)}) rotate(${spin.toFixed(1)}deg)`, opacity: become ? 1 : 0.5, filter: become ? 'blur(0px)' : 'blur(3px)', offset: 0.55 },
      { transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${s.toFixed(3)})`, opacity: become ? 0.9 : 0, filter: become ? 'blur(1px)' : 'blur(6px)', offset: become ? 0.67 : 0.75 },
      { transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${s.toFixed(3)})`, opacity: 0, filter: 'blur(2px)' },
    ], { duration, easing: EASE.inOut }, bag));
    // A trail of specks follows each glyph.
    for (let k = 0; k < 3; k++) specks.push(mote(a, { x: b.x + (rand() - 0.5) * 20, y: b.y + (rand() - 0.5) * 20 }, t + k * 50, duration * (0.8 + rand() * 0.3), palette, rand));
  }
  // As the letters land, a few embers are knocked off them.
  for (const r of tb) {
    for (let k = 0; k < 4; k++) specks.push(spark(centre(r), t + duration - 120 + rand() * 120, 700 + rand() * 700, palette, rand, 55));
  }
  field?.add(specks);

  target.glyphs.forEach((g) => play(g, [
    { opacity: 0, filter: 'blur(5px)' },
    { opacity: 1, filter: 'blur(0px)' },
  ], { duration: 200, delay: duration - 200, easing: EASE.out, fill: 'backwards' }, bag));
  play(target.node, [{ transform: 'none' }, { transform: `scale(${overshoot})`, offset: 0.5 }, { transform: 'none' }], { duration: settle, delay: duration, easing: EASE.inOut, fill: 'none' }, bag);
  breathe(target, motion, bag);
  whenDone(flights, hideSource);
  return flights;
}

// Slowly breathing in the air: opacity 1 ↔ 0.85.
function breathe(target, { duration, settle = 0, breathe: cycle }, bag) {
  if (!cycle) return;
  play(target.node, [{ opacity: 1 }, { opacity: 0.85 }, { opacity: 1 }], { duration: cycle, delay: duration + settle, iterations: Infinity, easing: EASE.inOut, fill: 'none' }, bag);
}
