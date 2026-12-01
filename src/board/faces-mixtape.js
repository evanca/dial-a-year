// Skin "mixtape" (1990s): a CD jewel case, a video-rental
// clamshell, a fax, a dot-matrix printout, a disposable-camera print and a
// highlighted clipping (the mystery pin is faces-mystery.js). Every face
// reads fully with no image. Pure trees; at most 15 visible words a face.
import {
  clampWords, displayTitle, factValue, personDate, receiptLine, shortDate, splitRecord,
} from '../artifacts/format.js';
import { coverParts } from '../artifacts/cover.js';
import { starYear } from '../artifacts/reference.js';
import { DECOR } from './copy.js';
import { date, deco, peeks, photo, pill, posterArt, printerName, priceNote, sentence, underPhoto } from './face-parts.js';

// With Spotify cover art the cover is the insert's front, above
// the case's glare, the white logo beside it (objects-mixtape.css).
export function jewel({ artifact }) {
  const { record, artist } = splitRecord(artifact);
  const cover = coverParts(artifact, { eager: true });
  return ['div', { className: 'paper jewel' },
    ['div', { className: 'jewel__insert' },
      cover ? ['div', { className: 'jewel__front' }, cover.art] : deco('span', 'jewel__art', ''),
      ['div', { className: 'jewel__strip' },
        ['p', { className: 'jewel__title clamp2' }, clampWords(record, 8)],
        artist && ['p', { className: 'jewel__artist' }, clampWords(artist, 4)]]],
    pill(shortDate(artifact.date), 'm-sticker')];
}

// Movies: a rental clamshell, the film's poster under the sleeve when
// there is one, else the drawn cover (objects-mixtape.css).
export function clamshell({ artifact, image }) {
  const when = shortDate(artifact.date);
  return ['div', { className: 'paper clamshell' },
    posterArt(image, 'clamshell__cover'),
    ['p', { className: 'clamshell__label' },
      ['span', { className: 'clamshell__title clamp3' }, clampWords(displayTitle(artifact), 8)],
      when && ['span', { className: 'date' }, when]],
    deco('p', 'clamshell__rewind', DECOR.beKind)];
}

// Events: a fax, its transmit header over the message.
export function fax({ artifact }) {
  const when = shortDate(artifact.date);
  return ['div', { className: 'paper fax' },
    ['p', { className: 'fax__head' }, when && ['span', { className: 'date' }, when], deco('span', 'fax__page', DECOR.faxPage)],
    ['p', { className: 'fax__body clamp4' }, sentence(clampWords(displayTitle(artifact).replace(/\.$/, ''), 12))]];
}

// Prices: the CPI line, then two items in the printer's short forms.
export function dotmatrix({ artifact, artifacts, index, reference }) {
  const rows = artifacts.filter((_, i) => i !== index).map(receiptLine).filter((r) => r.price).slice(0, 2);
  const area = factValue(artifact, 'Area');
  return ['div', { className: 'paper dotmatrix' },
    ['p', { className: 'dotmatrix__big' }, starYear(clampWords(displayTitle(artifact), 8), reference)],
    rows.map((r) => ['p', { className: 'dotmatrix__row' },
      ['span', {}, printerName(r.item)], ['span', { className: 'dotmatrix__dots', 'aria-hidden': 'true' }],
      ['span', { className: 'dotmatrix__price' }, r.price]]),
    area && ['p', { className: 'dotmatrix__small' }, area],
    priceNote(reference)];
}

// The camera's burnt-in date: '1999-03-07' → "'99 3 7".
export function burnDate(value) {
  const m = /^\d{2}(\d{2})(?:-(\d{2}))?(?:-(\d{2}))?/.exec(String(value ?? ''));
  return m ? [`'${m[1]}`, m[2] && Number(m[2]), m[3] && Number(m[3])].filter(Boolean).join(' ') : null;
}

// People: a disposable-camera print, the name on taped paper; two more
// peek out under it.
export function dprints(ctx) {
  const { artifact, image } = ctx;
  const burnt = burnDate(artifact.date);
  return ['div', { className: 'stack' },
    peeks(ctx).map((img) => ['div', { className: 'stack__under dprint', 'aria-hidden': 'true' }, underPhoto(img, 'dprint__photo')]),
    ['div', { className: 'paper dprint' },
      photo(image, 'dprint__photo', displayTitle(artifact)),
      burnt && deco('span', 'dprint__stamp', burnt),
      ['div', { className: 'dprint__strip' },
        ['p', { className: 'dprint__name' }, clampWords(displayTitle(artifact), 4)],
        date(personDate(artifact))]]];
}

// News: the clipping, one highlighter stroke behind the headline.
export function marked({ artifact }) {
  return ['div', { className: 'paper clipping clipping--marked' },
    date(shortDate(artifact.date), 'date clipping__date'),
    ['p', { className: 'clipping__head clamp3' }, ['span', { className: 'clipping__mark' }, clampWords(displayTitle(artifact), 12)]],
    ['div', { className: 'clipping__cols', 'aria-hidden': 'true' }]];
}
