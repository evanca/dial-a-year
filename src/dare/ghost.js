// The ticket's old face for the coward switch: while the REFUSED
// version fades in, a still copy of the dare's text and buttons lies over it
// and fades out, so no frame of the switch shows an empty ticket. The copy
// is decoration (aria-hidden, no ids, no real buttons), and goes when its
// fade ends. DOM calls and textContent only.
import { el } from '../ui/dom.js';
import { after, fade } from './animate.js';

export function crossFade({ card, content, body, buttons, from, duration }) {
  const copy = el('div', { className: 'dr-content dr-ghost', 'aria-hidden': 'true' },
    el('p', { className: 'dr-body', text: body.textContent }),
    el('div', { className: 'dr-actions' }, ...buttons.map((b) => el('span', { className: b.className, text: b.textContent }))));
  // Laid over the content where it sits now, at the width it has now.
  Object.assign(copy.style, {
    top: `${content.offsetTop ?? 0}px`, left: `${content.offsetLeft ?? 0}px`, width: `${content.offsetWidth ?? 0}px`,
  });
  card.append(copy);
  after(fade(copy, from, 0, { duration }), () => copy.remove());
  return copy;
}
