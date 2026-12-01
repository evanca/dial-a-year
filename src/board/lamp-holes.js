// The room's lamp (a soft-light layer over the whole cork)
// must not lie over Spotify cover art: Spotify's Design Guidelines allow no
// overlay on artwork (assets/licenses.md "Spotify cover art"). The
// lamp keeps lighting everything else, the rest of the music card
// included; its mask has one hole at each cover's box. The holes follow
// the covers through layout changes, the pins' drop and the hover lift.

// The lamp's mask for holes [{ x, y, w, h }] in px from the lamp's corner:
// a full layer, and each hole XORed out of it (holes never overlap). With
// no hole, no mask.
export function lampMask(holes) {
  if (!holes.length) return null;
  const px = (n) => `${Math.round(n * 100) / 100}px`;
  const layers = ['linear-gradient(#000 0 0)', ...holes.map(() => 'linear-gradient(#000 0 0)')];
  return {
    'mask-image': layers.join(', '),
    'mask-repeat': layers.map(() => 'no-repeat').join(', '),
    'mask-size': ['100% 100%', ...holes.map((h) => `${px(h.w)} ${px(h.h)}`)].join(', '),
    'mask-position': ['0 0', ...holes.map((h) => `${px(h.x)} ${px(h.y)}`)].join(', '),
    'mask-composite': layers.map(() => 'exclude').join(', '),
  };
}

const PROPS = ['mask-image', 'mask-repeat', 'mask-size', 'mask-position', 'mask-composite'];
// How long a pin may move after a transition or animation starts (the drop
// and the hover lift are shorter): the holes are re-cut every frame meanwhile.
export const FOLLOW_MS = 1200;

export function createLampHoles({ cork, lamp, win = globalThis, now = () => win.performance?.now?.() ?? Date.now() }) {
  let frame = null;
  let until = 0;
  const measurable = () => typeof lamp?.getBoundingClientRect === 'function'
    && typeof lamp.style?.setProperty === 'function' && typeof lamp.style.removeProperty === 'function';

  function cut() {
    if (!measurable()) return;
    const base = lamp.getBoundingClientRect();
    const holes = [...cork.querySelectorAll('.spotify-art')]
      .map((art) => art.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height > 0)
      .map((r) => ({ x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height }));
    const mask = lampMask(holes);
    for (const prop of PROPS) {
      if (mask) lamp.style.setProperty(prop, mask[prop]);
      else lamp.style.removeProperty(prop);
    }
  }

  function tick() {
    frame = null;
    cut();
    if (now() < until) frame = win.requestAnimationFrame?.(tick) ?? null;
  }

  // Re-cut now, and every frame for `ms` while something moves.
  function follow(ms = 0) {
    until = Math.max(until, now() + ms);
    if (frame === null) frame = win.requestAnimationFrame ? win.requestAnimationFrame(tick) : (cut(), null);
  }

  const onMove = () => follow(FOLLOW_MS);
  const onSettle = () => follow(0);
  const onResize = () => follow(0);
  const observer = win.ResizeObserver ? new win.ResizeObserver(onResize) : null;
  observer?.observe(cork);
  win.addEventListener?.('resize', onResize);
  for (const type of ['transitionrun', 'animationstart']) cork?.addEventListener?.(type, onMove);
  for (const type of ['transitionend', 'transitioncancel', 'animationend']) cork?.addEventListener?.(type, onSettle);

  return {
    // After the pins changed (arrived, left or filled in).
    update: () => follow(FOLLOW_MS),
    cut,
    destroy() {
      observer?.disconnect();
      win.removeEventListener?.('resize', onResize);
      for (const type of ['transitionrun', 'animationstart']) cork?.removeEventListener?.(type, onMove);
      for (const type of ['transitionend', 'transitioncancel', 'animationend']) cork?.removeEventListener?.(type, onSettle);
      if (frame !== null) win.cancelAnimationFrame?.(frame);
    },
  };
}
