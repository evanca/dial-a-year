// Skin "faded" (1940s–50s): a 78 in its kraft sleeve, a
// cinema ticket, a deckle-edged print and a kraft shipping tag. Events are
// the shared telegram. Pure trees; at most 15 visible words a face.
import { clampWords, displayTitle, factValue, personDate, shortDate, splitRecord } from '../artifacts/format.js';
import { coverParts } from '../artifacts/cover.js';
import { starYear } from '../artifacts/reference.js';
import { DECOR } from './copy.js';
import { date, deco, photo, priceNote } from './face-parts.js';

// With Spotify cover art the cover is pasted where the die-cut hole
// was, the logo beside it (objects-paper.css).
export function sleeve78({ artifact }) {
  const { record, artist } = splitRecord(artifact);
  const when = shortDate(artifact.date);
  const cover = coverParts(artifact, { eager: true });
  return ['div', { className: 'paper sleeve78' },
    cover ? cover.art : ['span', { className: 'sleeve78__hole', 'aria-hidden': 'true' }],
    ['div', { className: 'sleeve78__strip' },
      ['p', { className: 'sleeve78__title clamp2' }, clampWords(record, 8)],
      (artist || when) && ['p', { className: 'sleeve78__artist' },
        artist ? clampWords(artist, 4) : '', artist && when ? ' · ' : '', when && ['span', { className: 'date' }, when]]]];
}

export function ticket({ artifact }) {
  return ['div', { className: 'paper ticket' },
    ['div', { className: 'ticket__body' },
      deco('p', 'ticket__house', DECOR.house),
      ['p', { className: 'ticket__title' }, clampWords(displayTitle(artifact), 6)],
      date(shortDate(artifact.date))],
    deco('p', 'ticket__stub', DECOR.admit)];
}

const under = (image) => ['div', { className: 'stack__under print', 'aria-hidden': 'true' },
  ['div', { className: 'print__photo' }, ['img', { src: image.src, alt: '', decoding: 'async', loading: 'eager' }]]];

// People: one print, the next one peeking out under it.
export function prints({ artifact, image, others }) {
  return ['div', { className: 'stack' },
    others.slice(0, 1).map(under),
    ['div', { className: 'paper print' },
      photo(image, 'print__photo', displayTitle(artifact)),
      ['p', { className: 'print__name' }, clampWords(displayTitle(artifact), 4)],
      date(personDate(artifact))]];
}

// Prices: '$1 in 1950 = $13.80 in 2026*' typed on two lines.
export function shiptag({ artifact, reference }) {
  const [then, now] = displayTitle(artifact).split(/\s*=\s*/);
  const area = factValue(artifact, 'Area');
  return ['div', { className: 'paper shiptag' },
    ['p', { className: 'shiptag__big' }, clampWords(then, 5)],
    now && ['p', { className: 'shiptag__big' }, `= ${starYear(clampWords(now, 4), reference)}`],
    area && ['p', { className: 'shiptag__small' }, area],
    priceNote(reference)];
}
