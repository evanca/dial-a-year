// The loading face: the object's own shell, fields
// blank, the teaser. A topic with no data has no face at all: the board
// leaves its pin off. Pure trees.
import { PINS } from '../artifacts/copy.js';
import { BOARD_COPY, DECOR } from './copy.js';
import { deco, hidden } from './face-parts.js';
import { DECADE_OBJECTS, DECADE_SHELLS } from './faces-shells.js';

// The object each topic is drawn as, per skin.
export const OBJECTS = {
  instant: { music: 'cassette', news: 'clipping', movies: 'vhs', events: 'instant', prices: 'receipt', people: 'instant', mystery: 'casefile' },
  faded: { music: 'sleeve78', news: 'clipping', movies: 'ticket', events: 'telegram', prices: 'shiptag', people: 'print', mystery: 'casefile' },
  ...DECADE_OBJECTS,
};

const blank = () => ['p', { className: 'blank', 'aria-hidden': 'true' }];
const teaser = (text, extra = '') => ['p', { className: `teaser${extra}` }, text];

// Each shell keeps the object's size, so the ready face lands with no shift.
const SHELLS = {
  cassette: (t) => [['div', { className: 'cassette__label' }, teaser(t, ' clamp2'), deco('span', 'cassette__window', '')]],
  vhs: (t) => [['div', { className: 'vhs__art fill', 'aria-hidden': 'true' }], teaser(t, ' vhs__teaser clamp3')],
  instant: (t) => [['div', { className: 'instant__photo fill', 'aria-hidden': 'true' }], teaser(t, ' clamp2')],
  print: (t) => [['div', { className: 'print__photo fill', 'aria-hidden': 'true' }], teaser(t, ' clamp2')],
  receipt: (t) => [deco('p', 'receipt__shop', DECOR.shop), teaser(t), blank(), blank()],
  clipping: (t) => [teaser(t), blank(), blank()],
  telegram: (t) => [deco('p', 'telegram__head', DECOR.telegram), teaser(t), blank(), blank()],
  sleeve78: (t) => [deco('span', 'sleeve78__hole', ''), ['div', { className: 'sleeve78__strip' }, teaser(t, ' clamp2')]],
  ticket: (t) => [['div', { className: 'ticket__body' }, deco('p', 'ticket__house', DECOR.house), teaser(t, ' clamp3')], deco('p', 'ticket__stub', DECOR.admit)],
  shiptag: (t) => [teaser(t, ' clamp3'), blank()],
  // The mystery pin loads as a case file; a sighting lands at the same size.
  casefile: (t) => [['div', { className: 'casefile__glyph fill', 'aria-hidden': 'true' }], teaser(t, ' casefile__title clamp3')],
  ...DECADE_SHELLS,
};

export function loadingFace(topic, skin) {
  const object = OBJECTS[skin][topic];
  return ['div', { className: `paper ${object}` }, ...SHELLS[object](PINS[topic].sub), hidden(` ${BOARD_COPY.stillArriving}`)];
}
