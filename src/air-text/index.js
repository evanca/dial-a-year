// Air text: words that form in the room's air, as real DOM text with
// a canvas shimmer, for the S02 challenge and any Operator or air line
// (`YOU FOOL. THERE MIGHT BE NO WAY BACK.` and the rest). The air
// text is the only on-screen copy of a line: callers show no caption with it.
//
//   const air = createAirText({ parent, reduced: () => preference.reduced });
//   const line = air.show('YOU FOOL. THERE MIGHT BE NO WAY BACK.', { hold: 2600 });
//   await line.settled;  // every word formed
//   await line.gone;     // with `hold`: it has vanished and been removed
//
// show(text, opts) options:
//   id, className   on the line's <p> (place it with CSS; .air-line--top is a default)
//   manual          reveal words only by line.reveal(i) (a scene's own cues)
//   instant         every word at once in its place (a Skip)
//   groups, gap, pause   word rhythm (plan.js revealPlan)
//   hold            ms to stay once settled, then vanish (auto mode only)
//   announce        called once with the whole line, for the polite live region
//   reduced         overrides the instance's reduced motion for this line
//   palette         speck colours (particles.js SHIMMER, TAUNT)
// Each line's glyphs are aria-hidden; its mirror holds the revealed words.
import { el } from '../ui/dom.js';
import { createField } from './field.js';
import { createLine } from './handle.js';
import { LIMIT } from './particles.js';
import { smokeOut } from './smoke.js';

const later = (fn, ms) => {
  const id = globalThis.setTimeout(fn, ms);
  return () => globalThis.clearTimeout(id);
};
const phone = () => (globalThis.innerWidth ?? 1440) < 700;

export function createAirText({
  parent = document.body, reduced = false, limit, rand = Math.random,
  raf = globalThis.requestAnimationFrame?.bind(globalThis), now = () => globalThis.performance.now(),
  schedule = later,
} = {}) {
  const isReduced = () => Boolean(typeof reduced === 'function' ? reduced() : reduced);
  const layer = el('div', { className: 'air-layer' });
  parent.append(layer);
  const field = createField({ parent: layer, limit: limit ?? (phone() ? LIMIT.phone : LIMIT.desktop), raf, now });
  const lines = new Set();
  const env = { layer, field, rand, now, schedule, lines, isReduced };
  env.smoke = (target, motion, done) => smokeOut(target, isReduced() ? { ...motion, puffs: 0 } : motion, { field, rand, now, done });

  return {
    layer,
    field,
    get lines() {
      return [...lines];
    },
    show: (text, opts = {}) => createLine(text, opts, env),
    // A new line made out of `from`'s glyphs (S02: YOU. COWARD!).
    regroup: (from, text, opts = {}) => from.regroupInto(text, opts),
    // Smoke rising off any element; `motion` { duration, puffs, drift }.
    smoke: (target, motion, done) => env.smoke(target, motion, done),
    // Every line and particle gone at once (leaving a scene).
    clear() {
      for (const line of [...lines]) line.remove();
      field.clear();
    },
    dispose() {
      this.clear();
      field.dispose();
      layer.remove();
    },
  };
}

// One shared air layer on the page body, for scenes that need no more.
let shared = null;
export function showAirLine(text, opts = {}) {
  shared ??= createAirText({ reduced: () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches });
  return shared.show(text, opts);
}
export const sharedAirText = () => shared;
export { REVEAL, revealPlan, rearrangePlan } from './plan.js';
