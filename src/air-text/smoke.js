// A thing in the room going up in smoke (S02: the dare ticket on
// `Yes, I dare.`). It is eaten from its upper
// edge down by a soft moving mask while curls of smoke rise off the edge as
// it passes, with a few embers and falling ash; it blurs and lifts a little
// as it goes. The smoke keeps rising after the thing is gone, on the air
// layer's own canvas. Reduced motion (`puffs: 0`): a plain fade, no particles.
import { EASE, play } from './anim.js';
import { boxOf } from './line.js';
import { SHIMMER, ash, puff, spark } from './particles.js';

// A gradient three times the thing's height: opaque below, clear above.
// Sliding it from bottom to top moves the soft edge down the thing.
const MASK = 'linear-gradient(to bottom, transparent 0%, transparent 36%, #000 52%, #000 100%)';

function edgeSmoke(box, { duration, puffs, drift }, { rand, now }) {
  const t = now();
  const list = [];
  for (let k = 0; k < puffs; k++) {
    // Born where the edge is passing: the top first, the bottom last.
    const v = rand();
    const at = { x: box.left + rand() * box.width, y: box.top + v * box.height };
    list.push(puff(at, t + v * duration * 0.75, duration * (1.4 + rand() * 1.0), rand, drift));
  }
  for (let k = 0; k < Math.round(puffs * 0.7); k++) {
    const v = rand();
    const at = { x: box.left + rand() * box.width, y: box.top + v * box.height };
    const born = t + v * duration * 0.75;
    list.push(rand() < 0.45
      ? ash(at, born, rand)
      : spark(at, born, 500 + rand() * 700, [SHIMMER[2], '#c8553a', '#f4ead6'], rand, 50));
  }
  return list;
}

export function smokeOut(target, motion, { field, rand = Math.random, now, bag, done = () => {} } = {}) {
  const { duration, puffs } = motion;
  const box = puffs && field ? boxOf(target) : null;
  const moves = [];
  let fade;
  if (box) {
    field.add(edgeSmoke(box, motion, { rand, now }));
    for (const key of ['maskImage', 'webkitMaskImage']) target.style[key] = MASK;
    for (const key of ['maskSize', 'webkitMaskSize']) target.style[key] = '100% 300%';
    // `translate`/`scale`, not `transform`, so the thing keeps its own tilt.
    fade = play(target, [
      // 78% → 4%: the soft edge from just above the top to just past the bottom.
      { maskPosition: '0 78%', webkitMaskPosition: '0 78%', filter: 'blur(0px)', translate: '0 0', scale: '1' },
      { maskPosition: '0 4%', webkitMaskPosition: '0 4%', filter: 'blur(4px)', translate: '0 -8px', scale: '1.01' },
    ], { duration, easing: EASE.inOut }, bag);
  } else {
    fade = play(target, [{ opacity: 1 }, { opacity: 0 }], { duration, easing: EASE.in }, bag);
  }
  moves.push(fade);
  if (fade) fade.onfinish = done;
  else done();
  return moves;
}
