// Web Animations helpers for the dare. Where `animate` is missing (tests,
// old browsers) every move is instant and its `done` runs at once.
export function play(target, frames, options) {
  if (typeof target.animate !== 'function') return null;
  return target.animate(frames, { fill: 'forwards', ...options });
}

export function after(animation, done) {
  if (!done) return;
  if (animation) animation.onfinish = done;
  else done();
}

export const fade = (target, from, to, options) => play(target, [{ opacity: from }, { opacity: to }], options);
