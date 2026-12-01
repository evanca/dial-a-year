// Skin "kodachrome" (1960s–70s): an LP with its record
// slid out, a drive-in ticket, a postcard's message side, a clipped coupon,
// an Instamatic print on a typed label and a folded afternoon front page
// (the mystery pin is faces-mystery.js). Every face reads fully with no
// image. Pure trees; at most 15 visible words a face.
import { clampWords, displayTitle, factValue, personDate, shortDate, splitRecord } from '../artifacts/format.js';
import { coverParts } from '../artifacts/cover.js';
import { starYear } from '../artifacts/reference.js';
import { DECOR } from './copy.js';
import { date, deco, peeks, photo, pill, priceNote, sentence, underPhoto } from './face-parts.js';

// With Spotify cover art the cover sits on the sleeve's lower left,
// clear of the label, the white logo beside it (objects-kodachrome.css).
export function lp({ artifact }) {
  const { record, artist } = splitRecord(artifact);
  const cover = coverParts(artifact, { eager: true });
  return ['div', { className: 'paper lp' },
    deco('span', 'lp__disc', ''),
    deco('span', 'lp__art', ''),
    cover && cover.art,
    ['div', { className: 'lp__label' },
      ['p', { className: 'lp__title clamp2' }, clampWords(record, 8)],
      artist && ['p', { className: 'lp__artist' }, clampWords(artist, 4)]],
    pill(shortDate(artifact.date), 'k-sticker')];
}

export function drivein({ artifact }) {
  return ['div', { className: 'paper drivein' },
    deco('p', 'drivein__head', DECOR.driveIn),
    ['div', { className: 'drivein__body' },
      ['p', { className: 'drivein__title clamp3' }, clampWords(displayTitle(artifact), 9)],
      date(shortDate(artifact.date))],
    deco('p', 'drivein__admit', DECOR.admitCar)];
}

// Events: the message side of a picture postcard, stamped and franked.
export function postcard({ artifact }) {
  return ['div', { className: 'paper pcback' },
    date(shortDate(artifact.date)),
    ['p', { className: 'pcback__caption clamp4' }, sentence(clampWords(displayTitle(artifact).replace(/\.$/, ''), 12))],
    ['div', { className: 'pcback__right', 'aria-hidden': 'true' },
      ['span', { className: 'pcback__stamp' }], ['span', { className: 'pcback__frank' }]]];
}

// Prices: '$1 in 1969 = $9.06 in 2026*' on two lines of a clipped coupon.
export function coupon({ artifact, reference }) {
  const [then, now] = displayTitle(artifact).split(/\s*=\s*/);
  const area = factValue(artifact, 'Area');
  return ['div', { className: 'paper coupon' },
    deco('p', 'coupon__head', DECOR.coupon),
    ['p', { className: 'coupon__big' }, clampWords(then, 5)],
    now && ['p', { className: 'coupon__big' }, `= ${starYear(clampWords(now, 4), reference)}`],
    area && ['p', { className: 'coupon__small' }, area],
    priceNote(reference)];
}

// People: the hero print, two more peeking out under it.
export function prints(ctx) {
  const { artifact, image } = ctx;
  return ['div', { className: 'stack' },
    peeks(ctx).map((img) => ['div', { className: 'stack__under k-print', 'aria-hidden': 'true' }, underPhoto(img, 'k-print__photo')]),
    ['div', { className: 'paper k-print' },
      photo(image, 'k-print__photo', displayTitle(artifact)),
      ['div', { className: 'k-print__label' },
        ['p', { className: 'k-print__name' }, clampWords(displayTitle(artifact), 4)],
        date(personDate(artifact))]]];
}

// News: a folded afternoon front page under a crimson masthead band.
export function frontpage({ artifact }) {
  return ['div', { className: 'paper frontpage' },
    deco('span', 'frontpage__mast', ''),
    date(shortDate(artifact.date), 'date frontpage__date'),
    ['p', { className: 'frontpage__head clamp4' }, clampWords(displayTitle(artifact), 12)],
    deco('span', 'frontpage__cols', '')];
}
