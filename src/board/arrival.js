// Arrival motion: the board fades in from black, each
// paper pin-drops the first time its slot gets a state (at least 70 ms
// apart, in the order states arrive), and a photo that was loading
// develops in place. Reduced motion: 150 ms fades, no stagger, no develop.
// Everything runs on Web Animations, so nothing here needs a timer.
import { EASE } from '../artifacts/panel-motion.js';

export const GAP_MS = 70;
const OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';

export const DROP = [
  { opacity: 0, translate: '0 -46px', scale: '1.06' },
  { opacity: 1, translate: '0 5px', scale: '1', offset: 0.55 },
  { translate: '0 -2px', offset: 0.78 },
  { opacity: 1, translate: '0 0', scale: '1' },
];
const FADE_IN = [{ opacity: 0 }, { opacity: 1 }];

const run = (node, frames, options) => (typeof node?.animate === 'function' ? node.animate(frames, options) : null);

export function createArrival({ now = () => globalThis.performance.now(), reduced = () => false } = {}) {
  let last = -Infinity;
  return {
    // The whole board, from black.
    boardIn(node) {
      return run(node, FADE_IN, { duration: reduced() ? 150 : 600, easing: EASE.out, fill: 'backwards' });
    },
    // One paper landing on its tack. Returns the delay it got.
    drop(node) {
      if (reduced()) {
        run(node, FADE_IN, { duration: 150, easing: 'linear', fill: 'backwards' });
        return 0;
      }
      const t = now();
      const delay = Math.max(0, last + GAP_MS - t);
      last = t + delay;
      run(node, DROP, { duration: 560, delay, easing: OUT, fill: 'backwards' });
      return delay;
    },
    // Loading → ready: photos develop, text fades in. Reduced: a cut.
    develop(face) {
      if (reduced() || !face?.querySelectorAll) return;
      for (const box of face.querySelectorAll('img')) {
        // One keyframe at 0: it ends on the skin's own grade from the CSS.
        run(box, [{ filter: 'brightness(0.2) saturate(0)', offset: 0 }], { duration: 900, easing: EASE.inOut });
      }
      run(face, FADE_IN, { duration: 240, easing: EASE.out });
    },
  };
}
