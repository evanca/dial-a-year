// The shell every S08 dialog shares:
// a native modal <dialog> covering the viewport, the dimmed room and the
// lamp drawn inside it, one object in the middle. Keys never reach the room.
// The dialog fades in; a close fades it out from wherever it is, then
// removes it and only then runs the handler, once.
import { el } from '../ui/dom.js';
import { EASE, timingFor } from './motion.js';

export function openShell({ id, kind, object, parent = document.body, preference }) {
  // The app's own setting when given, else the system's.
  const reduced = Boolean(preference?.reduced ?? globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  // tabIndex -1: the dialog scrolls, and Chrome would make a scroller a Tab
  // stop of its own, one with no visible focus. The arrow keys still
  // scroll it from the control that has focus.
  const node = el('dialog', {
    tabIndex: -1,
    className: `share-dialog share-dialog--${kind}`,
    'aria-labelledby': `${id}-title`,
    'aria-describedby': `${id}-desc`,
  },
  el('div', { className: 'sd-veil', 'aria-hidden': 'true' }),
  el('div', { className: `sd-obj sd-obj--${kind}` }, ...object));
  node.dataset.motion = reduced ? 'reduced' : 'full';
  node.addEventListener('keydown', (e) => e.stopPropagation());
  parent.append(node);

  let fade = null;
  let closing = false;
  function animate(target, { duration, ease }, done) {
    if (typeof node.animate !== 'function') return done?.();
    const from = globalThis.getComputedStyle?.(node).opacity ?? '1';
    fade?.cancel();
    fade = node.animate([{ opacity: from }, { opacity: String(target) }], { duration, easing: EASE[ease], fill: 'forwards' });
    if (done) fade.onfinish = done;
  }

  node.showModal();
  node.scrollTop = 0; // showModal focuses the seal while the card is still sliding in below; stay at the top
  animate(1, timingFor(reduced).open);

  // A handler that closes the dialog, then calls fn. Later calls are ignored.
  const finish = (fn) => () => {
    if (closing) return;
    closing = true;
    animate(0, timingFor(reduced).close, () => {
      node.close();
      node.remove();
      fn?.();
    });
  };
  return { node, reduced, finish };
}

// Escape runs the given close handler instead of the browser's own close.
export function onEscape(node, handler) {
  node.addEventListener('cancel', (e) => {
    e.preventDefault();
    handler();
  });
}

// The status stamp pops in each time its text changes (reduced: appears).
export function stampIn(target, reduced) {
  if (reduced || typeof target.animate !== 'function') return;
  target.animate(
    [{ opacity: 0, transform: 'scale(1.3)' }, { opacity: 1, transform: 'none' }],
    { duration: 260, easing: EASE.out },
  );
}
