// The board's DOM: the wall, the wood
// frame and cork, the room's own things (the note, the thread, the share
// envelope, the handset) and the year card and pin list. Built with DOM
// calls only; the pins are filled in by pin-list.js.
import { mount } from '../artifacts/tree.js';
import { el } from '../ui/dom.js';
import { BOARD_COPY, DECOR } from './copy.js';

const HANDSET = [
  ['handset-cord', 'M30 42 c-4 8 -12 8 -12 0 c0 -8 -8 -8 -10 0 c-2 8 -10 8 -10 0 c0 -6 -6 -10 -14 -4'],
  ['handset', 'M44 22 C72 4 100 4 128 22 L122 31 C98 20 74 20 50 31Z'],
  ['handset', 'M18 34 C16 20 32 14 48 18 L56 32 C50 46 22 50 18 34Z'],
  ['handset', 'M154 34 C156 20 140 14 124 18 L116 32 C122 46 150 50 154 34Z'],
  ['handset-shade', 'M24 40 C32 46 48 44 54 34 L56 32 C50 46 24 50 20 38Z'],
  ['handset-shade', 'M148 40 C140 46 124 44 118 34 L116 32 C122 46 148 50 152 38Z'],
];

const svg = (className, viewBox, ...paths) => mount(['svg:svg', { className, viewBox, 'aria-hidden': 'true', preserveAspectRatio: className === 'thread' ? 'none' : null }, ...paths]);

export function buildScene({ year, skin }) {
  const h1 = el('h1', { id: 'board-title', tabIndex: -1 }, String(year), el('span', { className: 'sr-only', text: BOARD_COPY.boardSuffix }));
  const age = el('p', { className: 'age' });
  // The label wraps the heading for skins whose year card has one (the
  // mixtape floppy); the other skins leave it unstyled.
  const yearCard = el('div', { className: 'slot slot--year' },
    el('span', { className: 'tack tack--violet', 'aria-hidden': 'true' }),
    el('div', { className: 'year' }, el('div', { className: 'year__label' }, h1, age)));
  const pins = el('ul', { className: 'pins', 'aria-label': BOARD_COPY.pins(year) });

  const share = el('button', { type: 'button', className: 'share', 'aria-haspopup': 'dialog' },
    el('span', { className: 'share__text', text: BOARD_COPY.share }),
    el('span', { className: 'share__seal', 'aria-hidden': 'true' }));
  const shareSlot = el('div', { className: 'slot slot--share' }, share);
  const phone = el('button', { type: 'button', className: 'room-btn', 'aria-haspopup': 'dialog', 'aria-label': BOARD_COPY.hangUp },
    svg('handset-art', '0 0 168 64', ...HANDSET.map(([className, d]) => ['svg:path', { className, d }])),
    el('span', { className: 'room-btn__tip', 'aria-hidden': 'true', text: BOARD_COPY.hangUp }));

  const note = el('p', { className: 'dont', 'aria-hidden': 'true' }, DECOR.note[0], el('br'), DECOR.note[1]);
  const cork = el('div', { className: 'cork' },
    svg('thread', '0 0 100 100', ['svg:path', { 'vector-effect': 'non-scaling-stroke', d: 'M21 7 C 40 30, 70 40, 86 101' }]),
    note,
    el('header', { className: 'board-head' }, yearCard),
    pins, shareSlot, phone,
    el('div', { className: 'lamp', 'aria-hidden': 'true' }));
  const board = el('main', { className: 'board', 'aria-labelledby': h1.id }, cork);
  board.dataset.skin = skin;
  const operator = el('p', { className: 'operator', 'aria-live': 'polite' });
  const root = el('div', { className: 'yb board-scene' }, el('div', { className: 'wall', 'aria-hidden': 'true' }), board, operator);
  return { root, board, cork, h1, age, yearCard, pins, share, shareSlot, phone, operator };
}
