// The call's control outside its cards: the Skip chip, top left, shown during the automatic stretches (call
// setup, the wrong-number line, the chosen lines and the room stretch). It
// is not modal, so the utility cluster stays in reach. DOM calls and
// textContent only; the scene decides when it shows and what a press does.
import { el } from '../ui/dom.js';
import { COPY } from './copy.js';

export function mountCallControls({ onSkip, parent = document.body }) {
  const skip = el('button', { type: 'button', className: 'cl-skip', hidden: true, text: COPY.BTN_SKIP_01 });
  skip.addEventListener('click', () => onSkip());
  parent.append(skip);

  return {
    skip,
    // `focus` moves focus to the chip, for stretches with no other control.
    showSkip({ focus = false } = {}) {
      skip.hidden = false;
      if (focus) skip.focus();
    },
    hideSkip() {
      skip.hidden = true;
    },
    // Focus back on the chip while it shows (a closing card hands focus
    // back to what had it before it opened). False when it is hidden.
    focus() {
      if (skip.hidden) return false;
      skip.focus();
      return true;
    },
    dispose() {
      skip.remove();
    },
  };
}
