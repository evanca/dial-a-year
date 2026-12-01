// The S01 controls as DOM, text through textContent only (src/ui/dom.js).
// The title card is its own module (title-card.js).
//
// skipChip: Skip Intro, a paper tab top left (entrance.css).
import { el } from '../ui/dom.js';
import { COPY } from './copy.js';

export function skipChip({ onSkip }) {
  const node = el('button', { type: 'button', className: 'en-skip', text: COPY.BTN_GLOBAL_04 });
  node.addEventListener('click', () => onSkip());
  return node;
}

// A fade by Web Animations; instant where `animate` is missing (tests).
export function fade(node, from, to, duration, done) {
  const run = node.animate?.([{ opacity: from }, { opacity: to }], { duration, easing: 'ease-in-out', fill: 'forwards' });
  if (!done) return;
  if (run) run.onfinish = done;
  else done();
}
