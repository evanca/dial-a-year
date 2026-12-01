// Web Animations helpers for the air text. Where `animate` is missing
// (tests, old browsers) a move is instant: its end state is applied at once
// and `done` runs at once. Easings match src/motion/easing.js.
export const EASE = Object.freeze({
  out: 'cubic-bezier(0.33, 1, 0.68, 1)',
  in: 'cubic-bezier(0.32, 0, 0.67, 0)',
  inOut: 'cubic-bezier(0.37, 0, 0.63, 1)',
});

// Plays `frames` on `target` and keeps the result in `bag` (to cancel on
// cleanup). Without Web Animations, the last frame's opacity sticks.
export function play(target, frames, options, bag) {
  if (typeof target.animate !== 'function') {
    const end = frames.at(-1);
    if (options?.fill !== 'none' && end?.opacity !== undefined) target.style.opacity = String(end.opacity);
    return null;
  }
  const a = target.animate(frames, { fill: 'forwards', ...options });
  bag?.push(a);
  return a;
}

// Runs `done` when every animation given has finished (at once if none).
export function whenDone(list, done) {
  const live = list.filter(Boolean);
  if (!live.length) return done();
  let left = live.length;
  for (const a of live) {
    a.onfinish = () => {
      if (--left === 0) done();
    };
  }
}
