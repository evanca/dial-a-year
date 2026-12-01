// How a word forms in the air and how a line leaves it.
// Full motion: specks are drawn in from the dark round the word and settle
// onto its glyphs while each glyph condenses out of a blur, one after the
// other; once the word has formed, a few sparks are let go and it starts to
// hang in the air with a slow, uneven drift. A line leaves by thinning into
// specks that rise away. Reduced motion: opacity only, no particles.
import { EASE, play } from './anim.js';
import { boxOf, centre, inside } from './line.js';
import { SHIMMER, mote, spark } from './particles.js';

const MOTES_PER_GLYPH = 20;
const SPARKS_PER_WORD = 16;

export function formWord(w, { form, reduced, field, rand, now, palette = SHIMMER, bag }) {
  if (!form) return;
  if (reduced) {
    play(w.node, [{ opacity: 0 }, { opacity: 1 }], { duration: form, easing: EASE.inOut, fill: 'backwards' }, bag);
    return;
  }
  const n = w.glyphs.length;
  const each = form * 0.7;
  w.glyphs.forEach((g, i) => {
    play(g, [
      { opacity: 0, filter: 'blur(9px)', transform: 'translateY(0.18em) scale(1.35)' },
      { opacity: 0.55, filter: 'blur(3px)', transform: 'translateY(0.05em) scale(1.08)', offset: 0.55 },
      { opacity: 1, filter: 'blur(0px)', transform: 'none' },
    ], { duration: each, delay: (form - each) * (n > 1 ? i / (n - 1) : 0), easing: EASE.out, fill: 'backwards' }, bag);
  });
  gather(w, { form, field, rand, now, palette });
}

// Specks drawn in from an ellipse round the word, landing on its glyphs
// just before each glyph is solid; then sparks pushed out as it settles.
export function gather(w, { form, field, rand, now, palette, scale = 1 }) {
  const box = field && boxOf(w.node);
  if (!box) return;
  const t = now();
  const c = centre(box);
  const rx = box.width * 0.9 + 40 * scale;
  const ry = box.height * 1.4 + 30 * scale;
  const list = [];
  w.glyphs.forEach((g, i) => {
    const r = boxOf(g) ?? box;
    const lead = form * 0.3 * (w.glyphs.length > 1 ? i / (w.glyphs.length - 1) : 0);
    for (let k = 0; k < MOTES_PER_GLYPH * scale; k++) {
      const a = rand() * Math.PI * 2;
      const from = { x: c.x + Math.cos(a) * rx * (0.6 + rand() * 0.6), y: c.y + Math.sin(a) * ry * (0.6 + rand() * 0.6) };
      list.push(mote(from, inside(r, rand), t + lead * rand(), form * (0.45 + rand() * 0.25), palette, rand));
    }
  });
  for (let k = 0; k < SPARKS_PER_WORD * scale; k++) {
    list.push(spark(inside(box, rand), t + form * (0.7 + rand() * 0.2), 900 + rand() * 900, palette, rand, 30 + 30 * scale));
  }
  field.add(list);
}

// Hanging in the air: each word drifts on its own slow, uneven path.
export function linger(w, i, { reduced, bag }) {
  if (reduced) return;
  const y = 2 + (i % 3);
  const x = i % 2 ? 1.5 : -1.5;
  play(w.node, [
    { transform: 'translate(0, 0)' },
    { transform: `translate(${x}px, ${-y}px)`, offset: 0.4 },
    { transform: `translate(${-x / 2}px, ${y / 2}px)`, offset: 0.75 },
    { transform: 'translate(0, 0)' },
  ], { duration: 5200 + i * 430, iterations: Infinity, easing: EASE.inOut, fill: 'none' }, bag);
}

// The whole line thins into rising specks (full) or fades (reduced).
export function vanish(line, { duration, reduced, field, rand, now, palette = SHIMMER, bag }) {
  const moves = [];
  if (!reduced && field) {
    const t = now();
    const list = [];
    for (const g of line.glyphs) {
      const r = boxOf(g);
      if (!r) continue;
      for (let k = 0; k < 5; k++) {
        const from = inside(r, rand);
        list.push(mote(from, { x: from.x + (rand() - 0.5) * 50, y: from.y - 50 - rand() * 70 }, t + rand() * duration * 0.5, duration * (0.7 + rand() * 0.6), palette, rand, false));
      }
    }
    field.add(list);
    line.glyphs.forEach((g, i) => moves.push(play(g, [
      { filter: 'blur(0px)', transform: 'none' },
      { filter: 'blur(6px)', transform: `translateY(-0.3em) scale(1.12)`, opacity: 0 },
    ], { duration: duration * 0.8, delay: duration * 0.2 * ((i * 7) % 11) / 10, easing: EASE.in }, bag)));
  }
  moves.push(play(line.node, [{ opacity: opacityOf(line.node) }, { opacity: 0 }], { duration, easing: EASE.in }, bag));
  return moves;
}

// The opacity on screen now, so a fade starts where the last one left off.
export function opacityOf(node) {
  const v = globalThis.getComputedStyle?.(node).opacity ?? node.style.opacity;
  return v === undefined || v === '' ? 1 : Number(v);
}
