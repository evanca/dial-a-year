// The decade skins' loading shells: each
// object keeps its size with its fields blank, photo and art areas show the
// developing sweep (`fill`), and text areas show the teaser. Pure trees.
import { DECOR } from './copy.js';
import { deco } from './face-parts.js';

export const DECADE_OBJECTS = {
  kodachrome: { music: 'lp', news: 'frontpage', movies: 'drivein', events: 'pcback', prices: 'coupon', people: 'k-print', mystery: 'casefile' },
  mixtape: { music: 'jewel', news: 'clipping', movies: 'clamshell', events: 'fax', prices: 'dotmatrix', people: 'dprint', mystery: 'casefile' },
  printout: { music: 'cdr', news: 'webprint', movies: 'dvd', events: 'webprint', prices: 'order', people: 'inkjet', mystery: 'casefile' },
};

const blank = () => ['p', { className: 'blank', 'aria-hidden': 'true' }];
const teaser = (text, extra = '') => ['p', { className: `teaser${extra}` }, text];
const fill = (className) => ['div', { className: `${className} fill`, 'aria-hidden': 'true' }];

export const DECADE_SHELLS = {
  lp: (t) => [deco('span', 'lp__disc', ''), deco('span', 'lp__art', ''), ['div', { className: 'lp__label' }, teaser(t, ' clamp3')]],
  drivein: (t) => [deco('p', 'drivein__head', DECOR.driveIn), ['div', { className: 'drivein__body' }, teaser(t, ' clamp3')], deco('p', 'drivein__admit', DECOR.admitCar)],
  pcback: (t) => [teaser(t, ' pcback__caption clamp4'), deco('div', 'pcback__right', '')],
  coupon: (t) => [deco('p', 'coupon__head', DECOR.coupon), teaser(t, ' coupon__teaser clamp3'), blank()],
  'k-print': (t) => [fill('k-print__photo'), ['div', { className: 'k-print__label' }, teaser(t, ' clamp2')]],
  frontpage: (t) => [deco('span', 'frontpage__mast', ''), teaser(t), blank(), blank()],
  jewel: (t) => [['div', { className: 'jewel__insert' }, fill('jewel__art'), ['div', { className: 'jewel__strip' }, teaser(t, ' clamp2')]]],
  clamshell: (t) => [fill('clamshell__cover'), ['p', { className: 'clamshell__label teaser clamp3' }, t], deco('p', 'clamshell__rewind', DECOR.beKind)],
  fax: (t) => [teaser(t, ' clamp4'), blank(), blank()],
  dotmatrix: (t) => [teaser(t), blank(), blank()],
  dprint: (t) => [fill('dprint__photo'), ['div', { className: 'dprint__strip' }, teaser(t, ' clamp2')]],
  cdr: (t) => [['div', { className: 'cdr__disc' }, teaser(t, ' clamp3')]],
  dvd: (t) => [teaser(t, ' dvd__teaser clamp3')],
  webprint: (t) => [teaser(t, ' clamp3'), blank(), blank()],
  order: (t) => [deco('p', 'order__head', DECOR.order), teaser(t, ' clamp3'), blank(), blank()],
  inkjet: (t) => [fill('inkjet__photo'), teaser(t, ' clamp2')],
};
