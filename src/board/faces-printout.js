// Skin "printout" (2000s–2020s): a burned CD-R in a
// window sleeve, a DVD case, a printed web page, a printed order summary,
// an inkjet print and a printed news-site article (the mystery pin is
// faces-mystery.js). Every face reads fully with no image. Pure trees; at
// most 15 visible words a face.
import {
  clampWords, displayTitle, factValue, personDate, receiptLine, shortDate, splitRecord,
} from '../artifacts/format.js';
import { coverParts } from '../artifacts/cover.js';
import { starYear } from '../artifacts/reference.js';
import { DECOR } from './copy.js';
import { date, deco, peeks, photo, posterArt, receiptName, priceNote, sentence, underPhoto } from './face-parts.js';

// The print footer's URL: the artifact's first source, as a browser prints
// it ('en.wikipedia.org/wiki/2010'), or null.
export function printUrl(artifact) {
  const url = artifact.sources?.find((s) => /^https:\/\//.test(s?.url ?? ''))?.url;
  if (!url) return null;
  const bare = url.replace(/^https:\/\//, '').replace(/\/$/, '');
  try {
    return decodeURI(bare);
  } catch {
    return bare;
  }
}

const footer = (artifact) => {
  const url = printUrl(artifact);
  return url && deco('p', 'webprint__url', url);
};

// With Spotify cover art the cover is printed on the sleeve's
// upper left, the logo beside it; the disc slides down under it, written
// on below the cover's edge (objects-printout.css).
export function cdr({ artifact }) {
  const { record, artist } = splitRecord(artifact);
  const cover = coverParts(artifact, { eager: true });
  return ['div', { className: 'paper cdr' },
    cover && cover.art,
    ['div', { className: 'cdr__disc' },
      ['p', { className: 'cdr__title clamp2' }, clampWords(record, 7)],
      artist && ['p', { className: 'cdr__artist' }, clampWords(artist, 4)]],
    date(shortDate(artifact.date), 'date cdr__date')];
}

// Movies: a DVD keep case, the film's poster on its front above the band
// when there is one, else the drawn moon (objects-printout.css).
export function dvd({ artifact, image }) {
  return ['div', { className: 'paper dvd' },
    image && posterArt(image, 'dvd__poster'),
    ['p', { className: 'dvd__title clamp3' }, clampWords(displayTitle(artifact), 8)],
    date(shortDate(artifact.date))];
}

// Events: a printed web page, the source in its print footer.
export function webprint({ artifact }) {
  return ['div', { className: 'paper webprint' },
    date(shortDate(artifact.date)),
    ['p', { className: 'webprint__title clamp3' }, sentence(clampWords(displayTitle(artifact).replace(/\.$/, ''), 12))],
    deco('span', 'webprint__lines', ''),
    footer(artifact)];
}

// Prices: an online order summary, printed: the CPI line, two items. On
// phone the second item makes room for the footnote's short form, so the
// face stays at 15 words (objects-printout.css).
export function order({ artifact, artifacts, index, reference }) {
  const rows = artifacts.filter((_, i) => i !== index).map(receiptLine).filter((r) => r.price).slice(0, 2);
  const area = factValue(artifact, 'Area');
  return ['div', { className: 'paper order' },
    deco('p', 'order__head', DECOR.order),
    ['p', { className: 'order__big' }, starYear(clampWords(displayTitle(artifact), 8), reference)],
    rows.map((r, i) => ['p', { className: i ? 'order__row order__row--wide' : 'order__row' },
      ['span', {}, receiptName(r.item)], ['span', { className: 'order__price' }, r.price]]),
    area && ['p', { className: 'order__small' }, area],
    priceNote(reference)];
}

// People: an inkjet print, the name printed under it; two more peek out.
export function inkjets(ctx) {
  const { artifact, image } = ctx;
  return ['div', { className: 'stack' },
    peeks(ctx).map((img) => ['div', { className: 'stack__under inkjet', 'aria-hidden': 'true' }, underPhoto(img, 'inkjet__photo')]),
    ['div', { className: 'paper inkjet' },
      photo(image, 'inkjet__photo', displayTitle(artifact)),
      ['p', { className: 'inkjet__name' }, clampWords(displayTitle(artifact), 4)],
      date(personDate(artifact))]];
}

// News: a printed news-site article.
export function article({ artifact }) {
  return ['div', { className: 'paper webprint webprint--news' },
    ['p', { className: 'webprint__title clamp3' }, clampWords(displayTitle(artifact), 12)],
    date(shortDate(artifact.date)),
    deco('span', 'webprint__lines', ''),
    footer(artifact)];
}
