// The birthday card: on a birthday
// link's board, a small card with a black-candle cake and MANY UNHAPPY
// RETURNS, pinned in the gap under the year card. It is not a pin: no
// title, no panel, nothing to focus. One DOM for every skin; the skins
// draw it (birthday.css). The cake is static SVG, the words are text.
import { mount } from '../artifacts/tree.js';
import { el } from '../ui/dom.js';
import { BOARD_COPY } from './copy.js';

const rect = (className, x, y, width, height, rx = 0) => ['svg:rect', { className, x, y, width, height, rx }];
// Icing drips: [x, length] along a tier's top edge.
const drips = (y, list) => list.map(([x, h]) => rect('bday-icing', x, y, 4, h, 2));
const FLAME = 'M0 -11C4 -6 4 -1 0 1C-4 -1 -4 -6 0 -11Z';
// Each flame flickers out of step with the others (--flicker, birthday.css).
const candle = (x, i) => [
  rect('bday-candle', x - 2.5, 16, 5, 18, 1),
  ['svg:path', { className: 'bday-wick', d: `M${x} 16V12` }],
  ['svg:path', { className: 'bday-flame', d: FLAME, transform: `translate(${x} 11)`, vars: { '--flicker': `${-0.8 * i}s` } }],
];

function cake() {
  return mount(['svg:svg', { className: 'bday-cake', viewBox: '0 0 120 96', 'aria-hidden': 'true' },
    ['svg:ellipse', { className: 'bday-plate', cx: 60, cy: 88, rx: 54, ry: 6 }],
    rect('bday-tier', 14, 56, 92, 30, 3),
    rect('bday-tier', 30, 34, 60, 24, 3),
    rect('bday-icing', 14, 55, 92, 5, 2),
    ...drips(57, [[20, 10], [34, 6], [47, 12], [63, 7], [78, 11], [94, 6]]),
    rect('bday-icing', 30, 33, 60, 4, 2),
    ...drips(35, [[36, 8], [50, 5], [64, 9], [80, 6]]),
    ...[45, 60, 75].flatMap(candle)]);
}

// The card is a .paper, so Dial Another Year turns it to dust with the rest.
export function birthdayCard() {
  return el('div', { className: 'slot slot--bday' },
    el('span', { className: 'tack tack--red', 'aria-hidden': 'true' }),
    el('div', { className: 'bday paper' },
      el('div', { className: 'bday__art' }, cake()),
      el('p', { className: 'bday__text', text: BOARD_COPY.birthdayCard })));
}
