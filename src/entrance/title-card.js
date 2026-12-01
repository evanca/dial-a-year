// The S01 title card: a page torn from the
// PAST 4 exchange's telephone directory, lying in the dark. Text goes in
// through textContent only (src/ui/dom.js).
//
// Each line of copy appears once. The running head (`EXCHANGE PAST 4`, the
// guide words) is print on the page, decorative and aria-hidden; the eyebrow
// is a rubber stamp across it. Enter the Room is described by the helper
// line under it. The content note and the sound credit are the page's fine print.
//
// After the first press the three buttons are aria-disabled, so a second press
// does nothing, and the pressed one keeps focus while the card fades. The gift
// button is no choice: it calls onGift() and changes nothing on the card.
// `reduced` sets data-motion, which picks the CSS fade-in and the grain.
import { el } from '../ui/dom.js';
import { CONTENT_NOTE } from '../settings/panel.js';
import { COPY } from './copy.js';

const GUIDE_WORDS = ['Exchange PAST 4', 'Dial – Doors'];

export function titleCard({ onChoose, onGift = () => {}, reduced = false }) {
  const enter = el('button', {
    type: 'button', className: 'en-enter', text: COPY.BTN_ENTRY_01, 'aria-describedby': 'en-title-helper',
  });
  const muted = el('button', { type: 'button', className: 'en-muted', text: COPY.BTN_ENTRY_02 });
  const gift = el('button', { type: 'button', className: 'en-gift', text: COPY.BTN_ENTRY_03 });
  const head = el('div', { className: 'en-head', 'aria-hidden': 'true' },
    ...GUIDE_WORDS.map((text) => el('span', { text })));
  const page = el('div', { className: 'en-page' },
    head,
    el('p', { className: 'en-stamp', text: COPY.TXT_ENTRY_01 }),
    el('h2', { className: 'en-name', id: 'en-title-name', text: COPY.TXT_ENTRY_02 }),
    el('p', { className: 'en-tagline', text: COPY.TXT_ENTRY_03 }),
    el('div', { className: 'en-actions' },
      enter,
      el('p', { className: 'en-helper', id: 'en-title-helper', text: COPY.TXT_ENTRY_04 }),
      muted,
      gift),
    el('p', { className: 'en-note', text: CONTENT_NOTE }));
  const node = el('section', { className: 'en-title', 'aria-labelledby': 'en-title-name' },
    el('div', { className: 'en-object' }, page));
  setMotion(node, reduced);

  let chosen = false;
  const press = (mute) => () => {
    if (chosen) return;
    chosen = true;
    for (const b of [enter, muted, gift]) b.setAttribute('aria-disabled', 'true');
    node.dataset.leaving = 'true';
    onChoose(mute);
  };
  enter.addEventListener('click', press(false));
  muted.addEventListener('click', press(true));
  gift.addEventListener('click', () => {
    if (!chosen) onGift();
  });
  return { node, enter, muted, gift, setReduced: (value) => setMotion(node, value) };
}

function setMotion(node, reduced) {
  node.dataset.motion = reduced ? 'reduced' : 'full';
}
