// Small pure pieces the pin faces share. Faces are
// trees ([tag, props, ...children], src/artifacts/tree.js), so every rule is
// unit-tested without a browser and text can never become markup.
import { initials } from '../artifacts/format.js';
import { imageFor } from '../artifacts/media.js';
import { noPhoto } from '../artifacts/no-photo.js';
import { referenceNote } from '../artifacts/reference.js';
import { heroIndex } from '../artifacts/stage.js';

export const hidden = (text) => ['span', { className: 'sr-only' }, text];
export const deco = (tag, className, text) => [tag, { className, 'aria-hidden': 'true' }, text];
export const date = (text, className = 'date') => text && ['p', { className }, text];
export const pill = (text, className = 'pill') => text && ['p', { className }, text];

// A photo box with a fixed aspect, so nothing shifts when the image lands.
// No trusted image: the no-photo print with `name`'s monogram (no-photo.js),
// never a black box. `name` also keeps the monogram if the image fails.
export function photo(image, className, name = null) {
  if (!image) return noPhoto(className, name);
  return ['div', { className, 'data-initials': initials(name) || null },
    ['img', { src: image.src, alt: image.alt, decoding: 'async', loading: 'eager' }]];
}

// A decorative photo in a pile: the image with no alt, or the plain print.
export function underPhoto(image, className) {
  if (!image) return noPhoto(className);
  return ['div', { className }, ['img', { src: image.src, alt: '', decoding: 'async', loading: 'eager' }]];
}

// A film's poster on a drawn case cover: the same TMDB image the panel's
// hero shows (imageFor), so the pin, the flight and the hero share one file.
// Decorative: the title is on the case. A failed load drops the image and
// the drawn cover stays (data-lost="art", no-photo.js); no image, no <img>.
export const posterArt = (image, className) => ['div', { className, 'aria-hidden': 'true', 'data-lost': 'art' },
  image && ['img', { src: image.src, alt: '', decoding: 'async', loading: 'eager' }]];

// The face shows the topic's hero, chosen by the panel's own rule (first
// artifact with a mirrored image, else the first), so opening a pin lands
// on the same thing. `others` are the next artifacts that have images, for
// the photos peeking out under the people pile. `reference` is the file's
// partial reference year (prices), or null.
export function heroOf(data, items, year) {
  const artifacts = data?.artifacts ?? [];
  const images = artifacts.map((a) => imageFor(a, items, year));
  const index = heroIndex(artifacts, (_, i) => images[i]);
  const others = images.filter((image, i) => image && i !== index);
  return { artifact: artifacts[index] ?? null, image: images[index] ?? null, others, artifacts, index, reference: referenceNote(data?.reference) };
}

// What peeks out under a decade pile: the next portraits that
// have images, then plain no-photo prints, one per other artifact, at most `max`.
export const peeks = ({ others, artifacts }, max = 2) =>
  [...others, ...Array(max).fill(null)].slice(0, Math.min(max, Math.max(0, artifacts.length - 1)));

// The phone form of the prices footnote ('*Jan–Sep avg') at the foot of a
// prices face. CSS shows it only where the footnote is hidden (board.css).
export const priceNote = (reference) => reference?.short && ['p', { className: 'price-note' }, reference.short];

// BLS item names. receiptName: 'A dozen eggs' → 'Eggs, dozen', 'A pound of
// white bread' → 'Bread, lb'. printerName, the dot-matrix short form:
// 'Eggs/dz', 'Gas/gal'. Anything else keeps its name.
const ITEM = /^an?\s+(dozen|pound|gallon)\s+(?:of\s+)?(.+)$/i;
const UNITS = { dozen: 'dozen', pound: 'lb', gallon: 'gal' };
const SHORT_UNITS = { dozen: 'dz', pound: 'lb', gallon: 'gal' };

function itemParts(item) {
  const m = ITEM.exec(String(item).trim());
  if (!m) return null;
  const thing = m[2].split(/\s+/).at(-1);
  return { thing: `${thing[0].toUpperCase()}${thing.slice(1)}`, unit: m[1].toLowerCase() };
}

export function receiptName(item) {
  const p = itemParts(item);
  return p ? `${p.thing}, ${UNITS[p.unit]}` : item;
}

export function printerName(item) {
  const p = itemParts(item);
  return p ? `${p.thing}/${SHORT_UNITS[p.unit]}` : item;
}

// Sentence case for pasted telegram tape: the data's own
// capitals stay, a lower-case first letter is raised.
export const sentence = (text) => (text ? `${text[0].toUpperCase()}${text.slice(1)}` : text);
