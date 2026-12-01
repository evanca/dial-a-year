// The front of each topic's object: image, title,
// date and, on the hero, one line. Pure trees (see tree.js); at most 25
// words per front. `image` is a mirrored { src, alt } or null.
import { MYSTERY } from './copy.js';
import { coverParts } from './cover.js';
import {
  clampWords, countryName, displayTitle, factValue, initials, mysteryKind, personDate, personLine, receiptLine, shortDate, splitRecord,
} from './format.js';
import { noPhoto } from './no-photo.js';
import { caseGlyph, ufoScene } from './mystery-art.js';
import { starYear, todayPrice } from './reference.js';
import { sleeveArt, vhsHue } from './scatter.js';

export const KIND = {
  people: 'polaroid', music: 'sleeve', events: 'postcard', movies: 'vhs',
  prices: 'receipt', news: 'clipping', mystery: 'casefile',
};

// Events without a photo are telegrams; a reported UFO sighting is a
// sighting report; every other topic keeps its object.
export function kindOf(topic, image, artifact = null) {
  if (KIND[topic] === 'postcard' && !image) return 'telegram';
  if (topic === 'mystery' && mysteryKind(artifact) === 'ufo') return 'sighting';
  return KIND[topic];
}

const heading = (hero, className, ...text) => [hero ? 'h3' : 'p', { className, tabindex: hero ? '-1' : null }, ...text];
const date = (text, className = 'obj-date') => text && ['p', { className }, text];

// No trusted image: the no-photo print with `name`'s monogram (no-photo.js),
// never a black box. `name` also keeps the monogram if the image fails.
export function photo(image, className, hero, name = null) {
  if (!image) return noPhoto(className, name);
  return ['div', { className, 'data-initials': initials(name) || null },
    ['img', { src: image.src, alt: image.alt, decoding: 'async', loading: hero ? 'eager' : 'lazy' }]];
}

function polaroid(a, { hero, image }) {
  return [
    photo(image, 'polaroid-photo', hero, displayTitle(a)),
    heading(hero, 'polaroid-name', clampWords(displayTitle(a), 6)),
    date(personDate(a)),
    hero && personLine(a) && ['p', { className: 'obj-line' }, personLine(a)],
  ];
}

// With Spotify cover art the cover is the sleeve, whole and with
// nothing on it; the label and stickers move to a paper slip
// under it. The hero's cover links to Spotify; a collage cell is a button,
// so its cover is a plain picture.
// The label's title, artist and date are short lines of one note, not
// paragraphs: spans, so a reader's paragraph spacing (WCAG 1.4.12) does
// not open a gap between them, and a cell's button holds no `p`.
function sleeve(a, { hero }) {
  const { record, artist } = splitRecord(a);
  const type = factValue(a, 'Type');
  const label = ['div', { className: 'sleeve-label' },
    hero ? heading(hero, 'sleeve-title', clampWords(record, 10)) : ['span', { className: 'sleeve-title' }, clampWords(record, 10)],
    artist && ['span', { className: 'sleeve-artist' }, clampWords(artist, 8)]];
  const cover = coverParts(a, { eager: hero, link: hero });
  if (cover) {
    return [
      ['div', { className: 'sleeve-cover' }, ['div', { className: 'vinyl', 'aria-hidden': 'true' }], cover.art],
      ['div', { className: 'sleeve-slip' }, label,
        ['div', { className: 'sleeve-slip__meta' },
          shortDate(a.date) && ['span', { className: 'obj-date' }, shortDate(a.date)],
          hero && type && ['span', { className: 'sleeve-slip__type' }, type]]],
    ];
  }
  const art = sleeveArt(a.id);
  return [
    ['div', { className: 'vinyl', 'aria-hidden': 'true' }],
    ['div', { className: `sleeve-art art-${art.pattern}`, 'aria-hidden': 'true', vars: { '--ink': art.ink, '--ground': art.ground } }],
    label,
    date(shortDate(a.date), 'sticker obj-date'),
    hero && type && ['p', { className: 'sticker sticker-type' }, type],
  ];
}

function postcard(a, { hero, image }) {
  const words = displayTitle(a).replace(/\.$/, '');
  if (!image) {
    return [
      ['p', { className: 'telegram-head', 'aria-hidden': 'true' }, 'TELEGRAM'],
      date(shortDate(a.date), 'obj-date telegram-date'),
      heading(hero, 'telegram-body',
        ['span', { className: 'tape' }, `${clampWords(words, 18)} `, ['span', { 'aria-hidden': 'true' }, 'STOP']]),
    ];
  }
  return [
    photo(image, 'postcard-photo', hero),
    date(shortDate(a.date), 'obj-date postmark'),
    heading(hero, 'postcard-caption', clampWords(words, 20)),
  ];
}

// The year's horror pick leads the panel, stamped on its sleeve.
function vhs(a, { hero, image }) {
  return [
    a.horror && ['p', { className: 'horror-stamp' }, MYSTERY.horror],
    image
      ? photo(image, 'vhs-poster', hero)
      : ['div', { className: 'vhs-art', 'aria-hidden': 'true', vars: { '--hue': vhsHue(a.id) } },
        ['span', { className: 'vhs-moon' }], ['span', { className: 'vhs-hills' }]],
    heading(hero, 'vhs-title', clampWords(displayTitle(a), 8)),
    date(shortDate(a.date), 'sticker obj-date'),
    hero && a.country && ['p', { className: 'obj-line vhs-line' }, countryName(a.country)],
  ];
}

// `reference` is the file's partial reference year (reference.js): its
// year reads "2026*" here, and the panel's footnote explains it.
function receipt(a, { hero, reference }) {
  const { item, price, note } = receiptLine(a);
  const today = todayPrice(a);
  return [
    ['p', { className: 'receipt-shop', 'aria-hidden': 'true' }, 'CORNER STORE'],
    date(shortDate(a.date)),
    ['p', { className: 'receipt-row' },
      heading(hero, 'receipt-item', clampWords(item, 8)),
      price && ['span', { className: 'receipt-dots', 'aria-hidden': 'true' }],
      price && ['span', { className: 'receipt-price' }, price]],
    hero && (note || today) && ['p', { className: 'obj-line' }, starYear(note ?? `${today.value} in ${today.year} money`, reference)],
    hero && ['div', { className: 'receipt-barcode', 'aria-hidden': 'true' }],
  ];
}

function clipping(a, { hero, image }) {
  return [
    date(shortDate(a.date), 'obj-date clipping-date'),
    heading(hero, 'clipping-head', clampWords(displayTitle(a), 16)),
    image ? photo(image, 'clipping-photo', hero) : ['div', { className: 'clipping-cols', 'aria-hidden': 'true' }],
  ];
}

// Mystery & UFOs: a sighting report (a grainy photo frame over the
// "Reported sighting" stamp) or a case file (a manila folder stamped
// "Unexplained"). The stamp is read out, so the card is never a fact.
function casefile(a, { hero, image }) {
  const ufo = mysteryKind(a) === 'ufo';
  const where = hero && factValue(a, 'Where');
  return [
    ufo
      ? (image ? photo(image, 'sighting-photo', hero) : ['div', { className: 'sighting-photo' }, ufoScene()])
      : ['div', { className: 'casefile-tab', 'aria-hidden': 'true' }, caseGlyph()],
    ['p', { className: ufo ? 'mystery-stamp mystery-stamp--ufo' : 'mystery-stamp' }, ufo ? MYSTERY.ufo : MYSTERY.mystery],
    heading(hero, 'casefile-title', clampWords(displayTitle(a), 10)),
    date(shortDate(a.date)),
    where && ['p', { className: 'obj-line' }, clampWords(where, 8)],
  ];
}

const FRONTS = { polaroid, sleeve, postcard, vhs, receipt, clipping, casefile };

export function front(topic, artifact, { hero = false, image = null, reference = null } = {}) {
  return FRONTS[KIND[topic]](artifact, { hero, image, reference }).filter(Boolean);
}
