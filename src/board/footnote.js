// The prices footnote: one small line at the bottom of the screen
// that explains "2026*". It shows while the prices pin is on screen and its
// file has a partial reference year (src/artifacts/reference.js).
import { el } from '../ui/dom.js';

export function createFootnote({ parent, target, win = globalThis }) {
  const node = el('p', { className: 'footnote', hidden: true });
  parent.append(node);
  let text = '';
  // Without an observer (tests, old browsers) the pin counts as on screen.
  let onScreen = typeof win.IntersectionObserver !== 'function';
  const sync = () => (node.hidden = !(text && onScreen));
  const observer = onScreen ? null : new win.IntersectionObserver((entries) => {
    onScreen = entries.at(-1).isIntersecting;
    sync();
  });
  observer?.observe(target);
  return {
    node,
    // `note` is referenceNote(file.reference), or null for no footnote.
    set(note) {
      text = note?.footnote ?? '';
      node.textContent = text;
      sync();
    },
    dispose: () => observer?.disconnect(),
  };
}
