// Skin "instant" (1980s): a cassette, a VHS box, an
// instant photo, a pile of instant photos and a thermal till receipt.
// Pure trees; at most 15 visible words a face.
import {
  clampWords, displayTitle, factValue, personDate, receiptLine, shortDate, splitRecord,
} from '../artifacts/format.js';
import { coverParts } from '../artifacts/cover.js';
import { starYear } from '../artifacts/reference.js';
import { vhsHue } from '../artifacts/scatter.js';
import { DECOR } from './copy.js';
import { date, deco, photo, pill, priceNote, receiptName } from './face-parts.js';
import { telegram } from './faces-shared.js';

// With Spotify cover art the cover is the label's picture, on its
// left, and the white logo sits on the shell under it (objects.css).
export function cassette({ artifact }) {
  const { record, artist } = splitRecord(artifact);
  const cover = coverParts(artifact, { eager: true });
  return ['div', { className: 'paper cassette' },
    ['div', { className: 'cassette__label' },
      cover?.art,
      ['p', { className: 'cassette__title clamp2' }, clampWords(record, 8)],
      artist && ['p', { className: 'cassette__artist' }, clampWords(artist, 5)],
      ['span', { className: 'cassette__window', 'aria-hidden': 'true' }]],
    pill(shortDate(artifact.date))];
}

export function vhs({ artifact, image }) {
  return ['div', { className: 'paper vhs' },
    image
      ? photo(image, 'vhs__art vhs__poster')
      : ['div', { className: 'vhs__art', 'aria-hidden': 'true', vars: { '--hue': vhsHue(artifact.id) } }, ['span', { className: 'vhs__moon' }]],
    ['p', { className: 'vhs__title' }, clampWords(displayTitle(artifact), 7)],
    pill(shortDate(artifact.date))];
}

// Events: an instant photo, or the telegram when no photo can be trusted.
export function snapshot(ctx) {
  if (!ctx.image) return telegram(ctx);
  const { artifact, image } = ctx;
  return ['div', { className: 'paper instant' },
    photo(image, 'instant__photo'),
    ['p', { className: 'instant__caption clamp2' }, clampWords(displayTitle(artifact).replace(/\.$/, ''), 12)],
    date(shortDate(artifact.date))];
}

const under = (image) => ['div', { className: 'stack__under instant', 'aria-hidden': 'true' },
  ['div', { className: 'instant__photo' }, ['img', { src: image.src, alt: '', decoding: 'async', loading: 'eager' }]]];

// People: the hero on top, the next two portraits peeking out under it.
export function pile({ artifact, image, others }) {
  return ['div', { className: 'stack' },
    others.slice(0, 2).map(under),
    ['div', { className: 'paper instant' },
      photo(image, 'instant__photo', displayTitle(artifact)),
      ['p', { className: 'instant__name' }, clampWords(displayTitle(artifact), 4)],
      date(personDate(artifact))]];
}

// Prices: the CPI line, then up to three items with dotted leaders.
export function receipt({ artifact, artifacts, index, reference }) {
  const rows = artifacts.filter((_, i) => i !== index).map(receiptLine).filter((r) => r.price).slice(0, 3);
  const area = factValue(artifact, 'Area');
  return ['div', { className: 'paper receipt' },
    deco('p', 'receipt__shop', DECOR.shop),
    ['p', { className: 'receipt__big' }, starYear(clampWords(displayTitle(artifact), 8), reference)],
    rows.map((r) => ['p', { className: 'receipt__row' },
      ['span', {}, receiptName(r.item)], ['span', { className: 'receipt__dots', 'aria-hidden': 'true' }],
      ['span', { className: 'receipt__price' }, r.price]]),
    area && ['p', {}, area],
    priceNote(reference)];
}
