// The pin hand-off as one morph: a copy of the board paper
// (without its tack) and the panel's hero travel one path, from the pin's
// box and tilt to the hero's, and cross-fade over the middle of it
// (morph.js). The copy starts as the pin and the hero ends as itself, so
// nothing holds and nothing swaps. On the way in both live in the dialog
// (the top layer). On the way back the dialog is already closed (focus is on
// the pin at once), so a copy of the hero, the paper copy and a fading veil
// play the same morph backwards in layers over the board. Rects are read
// when each flight starts, so a resize while open still lands right.
import { EASE } from './panel-motion.js';
import { FADE, degrees, fadeFrames, pathFrames } from './morph.js';

// `ease` is the path's; the cross-fade is linear in time (morph.js FADE).
export const FLIGHT = { open: 600, back: 420, veil: 240, ease: 'cubic-bezier(0.45, 0, 0.2, 1)' };

// The paper's own box: the layout size, centred in its (rotated) bounds.
export function boxOf(node) {
  const r = node.getBoundingClientRect();
  const width = node.offsetWidth || r.width;
  const height = node.offsetHeight || r.height;
  return { left: r.left + (r.width - width) / 2, top: r.top + (r.height - height) / 2, width, height };
}

const poseOf = (node) => ({ box: boxOf(node), tilt: degrees(getComputedStyle(node).rotate) });

// An inert, id-free copy of `node` without the parts that must not fly.
function inertCopy(node, drop) {
  const copy = node.cloneNode(true);
  copy.removeAttribute('id');
  for (const n of copy.querySelectorAll(`[id], ${drop}`)) (n.matches(drop) ? n.remove() : n.removeAttribute('id'));
  copy.setAttribute('aria-hidden', 'true');
  copy.inert = true;
  return copy;
}

const place = (node, box) => Object.assign(node.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px` });

// The paper copy, wrapped so the board's skin CSS still applies (`.yb [data-skin]`).
// It lies in a placed spot, in flow as in its slot, so its own box is the
// pin's: a face whose margin reaches outside the paper (the coupon's head)
// keeps it outside. `settle()`, once the wrap is in the page, takes that
// margin off the spot, so the paper itself is on the pin.
function paperOf(from, box, extra = '') {
  const copy = inertCopy(from, '.tack');
  copy.classList.add('flight-copy');
  const spot = document.createElement('div');
  spot.className = 'flight-spot';
  place(spot, box);
  spot.append(copy);
  const skin = document.createElement('div');
  skin.dataset.skin = from.closest('[data-skin]')?.dataset.skin ?? '';
  skin.append(spot);
  const wrap = document.createElement('div');
  wrap.className = `yb board-flight${extra}`;
  wrap.append(skin);
  const settle = () => (spot.style.top = `${box.top - (copy.offsetTop || 0)}px`);
  return { wrap, copy, settle };
}

// The hero as it looks now, for the way back over the board, outside the
// board's `.yb` scope (its class names are not the panel's). It keeps the
// panel's text style and the hero aspect (a placeholder's height); its width
// is set, so the panel's sizing rules are not needed. The Details button
// stays behind.
function ghostOf(hero, box) {
  const ghost = inertCopy(hero, '.obj-flip');
  ghost.classList.add('is-flown');
  place(ghost, box);
  const layer = document.createElement('div');
  layer.className = 'panel-flight';
  const text = getComputedStyle(hero.parentElement ?? hero);
  Object.assign(layer.style, { font: text.font, color: text.color });
  layer.style.setProperty('--hero-aspect', text.getPropertyValue('--hero-aspect'));
  layer.append(ghost);
  return { layer, ghost };
}

const heroOf = (dialog) => dialog.querySelector('.stage-hero .obj-hero') ?? dialog.querySelector('.stage-hero');

// The animations of one morph: the copy and the hero on the same path, the
// cross-fade, and the hero's Details button, which waits out the flight.
// `at` puts the new set on an old set's frame: same time, rate and pause.
function morph({ copy, hero, pin, to, at = null }) {
  const timing = { duration: FLIGHT.open, fill: 'both' };
  const path = { ...timing, easing: FLIGHT.ease };
  const anims = [copy.animate(pathFrames('copy', pin, to), path), copy.animate(fadeFrames('copy'), timing)];
  if (hero) {
    anims.push(hero.animate(pathFrames('hero', pin, to), path), hero.animate(fadeFrames('hero'), timing));
    const flip = hero.querySelector('.obj-flip');
    if (flip) anims.push(flip.animate([{ opacity: 0 }, { opacity: 0, offset: FADE.copy[1] }, { opacity: 1 }], timing));
  }
  if (at) {
    for (const a of anims) {
      a.playbackRate = at.playbackRate;
      a.currentTime = at.currentTime;
      if (at.playState === 'paused') a.pause();
    }
  }
  return anims;
}

const frameOf = (a) => ({ currentTime: a.currentTime ?? 0, playbackRate: a.playbackRate ?? 1, playState: a.playState });

export function flyIn({ dialog, from, parts = [] }) {
  const pin = poseOf(from);
  const { wrap, copy, settle } = paperOf(from, pin.box);
  dialog.append(wrap);
  settle();
  dialog.dataset.flight = 'in';
  const fadeIn = { duration: FLIGHT.veil, easing: EASE.out, fill: 'backwards' };
  parts.forEach((p) => p.animate([{ opacity: 0 }, { opacity: 1 }], fadeIn));
  dialog.animate([{ opacity: 0 }, { opacity: 1 }], { ...fadeIn, pseudoElement: '::backdrop' });

  let hero = null;
  let to = pin;
  let anims = [];
  let landed = false;
  const observer = typeof MutationObserver === 'function' ? new MutationObserver(() => aim()) : null;

  // The hero is drawn again when its topic loads (placeholder → object),
  // often mid-flight: the morph moves onto the new one at the same frame.
  // It never pin-drops: it arrives by the flight (`is-flown`).
  function aim() {
    const next = heroOf(dialog);
    if (!next || next === hero) return;
    const old = anims;
    hero = next;
    hero.classList.add('is-flown');
    to = poseOf(hero);
    anims = morph({ copy, hero, pin, to, at: old[0] ? frameOf(old[0]) : null });
    old.forEach((a) => a.cancel());
    anims[0].onfinish = land;
  }

  function stop() {
    observer?.disconnect();
    anims.forEach((a) => a.cancel());
    wrap.remove();
    delete dialog.dataset.flight;
  }

  function land() {
    landed = true;
    stop();
  }

  aim();
  observer?.observe(dialog, { childList: true, subtree: true });

  return {
    // Takes the hero off the panel at the current frame (mid-flight: where
    // both layers are; landed: the hero as shown, which may be another
    // object by now), while the panel still shows. Returns `fly()`, which
    // plays the morph back to `from` as it is when called and resolves when
    // the copy has landed.
    back() {
      const shown = landed ? heroOf(dialog) : hero;
      const pose = landed && shown ? poseOf(shown) : to;
      const at = landed ? { currentTime: FLIGHT.open, playState: 'running' } : frameOf(anims[0]);
      const ghost = shown ? ghostOf(shown, pose.box) : null;
      stop();
      return () => flyBack(from, ghost, pose, at);
    },
    cancel: stop,
  };
}

function flyBack(from, ghost, to, at) {
  const pin = poseOf(from);
  const { wrap, copy, settle } = paperOf(from, pin.box, ' is-back');
  const shade = document.createElement('div');
  shade.className = 'yb board-flight';
  const veil = document.createElement('div');
  veil.className = 'board-flight__veil';
  shade.append(veil);
  const layers = [shade, ghost?.layer, wrap].filter(Boolean);
  document.body.append(...layers);
  settle();
  veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FLIGHT.veil, easing: EASE.inOut, fill: 'forwards' });
  const anims = morph({ copy, hero: ghost?.ghost, pin, to, at: { ...at, playbackRate: -FLIGHT.open / FLIGHT.back } });
  return new Promise((resolve) => {
    let done = false;
    const end = () => {
      if (done) return;
      done = true;
      anims.forEach((a) => a.cancel());
      layers.forEach((n) => n.remove());
      resolve();
    };
    anims[0].onfinish = end;
    anims[0].oncancel = end;
  });
}
