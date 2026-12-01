// The mystery pin's faces: a reported UFO sighting
// is a grainy night photo over a "Reported sighting" stamp; any other
// unexplained case is a case file stamped "Unexplained". The stamp is read
// out, so a card is always a report, never a fact. Every skin builds the
// same two trees with its own decorative label (aria-hidden), and
// objects-mystery.css gives each skin its material: a press photo and a
// manila file (faded), a slide and a true-story magazine page (kodachrome),
// an instant photo and an index card (instant), a camcorder still and a
// folder with a sticky note (mixtape), a printed report form and a printed
// web page (printout). Every face reads fully with no image. Pure trees; at
// most 15 visible words a face.
import { MYSTERY } from '../artifacts/copy.js';
import { clampWords, displayTitle, mysteryKind, shortDate } from '../artifacts/format.js';
import { caseGlyph, ufoScene } from '../artifacts/mystery-art.js';
import { date, deco, photo } from './face-parts.js';

// Each skin's decorative label on the two objects.
export const MYSTERY_DECOR = {
  faded: { ufo: 'PRESS PHOTO', mystery: 'CASE FILE' },
  kodachrome: { ufo: 'SLIDE 12', mystery: 'TRUE STORY' },
  instant: { ufo: 'NIGHT SHOT', mystery: 'UNSOLVED' },
  mixtape: { ufo: 'REC', mystery: 'KEEP OUT' },
  printout: { ufo: 'Sighting report', mystery: 'Case notes' },
};

function sighting(skin, { artifact, image }) {
  return ['div', { className: `paper sighting sighting--${skin}` },
    deco('p', 'sighting__label', MYSTERY_DECOR[skin].ufo),
    image ? photo(image, 'sighting__photo') : ['div', { className: 'sighting__photo', 'aria-hidden': 'true' }, ufoScene()],
    ['p', { className: 'mystery-stamp mystery-stamp--ufo' }, MYSTERY.ufo],
    ['p', { className: 'sighting__title clamp3' }, clampWords(displayTitle(artifact), 6)],
    date(shortDate(artifact.date))];
}

function casefile(skin, { artifact }) {
  return ['div', { className: `paper casefile casefile--${skin}` },
    deco('p', 'casefile__label', MYSTERY_DECOR[skin].mystery),
    ['div', { className: 'casefile__glyph', 'aria-hidden': 'true' }, caseGlyph()],
    ['p', { className: 'mystery-stamp' }, MYSTERY.mystery],
    ['p', { className: 'casefile__title clamp3' }, clampWords(displayTitle(artifact), 6)],
    date(shortDate(artifact.date))];
}

// The face for `skin`, by the hero's kind.
export const mysteryFace = (skin) => (ctx) => (mysteryKind(ctx.artifact) === 'ufo' ? sighting(skin, ctx) : casefile(skin, ctx));

// The horror pick's movies face: the skin's paper in a wrapper that holds
// the "Horror pick" stamp beside it, on the paper's left edge, so it never
// covers the paper's own header (DRIVE-IN, PICTURE HOUSE) and is not
// clipped by a paper's mask or rounded corners. Any other film: the paper.
export const withHorror = (artifact, paper) => (artifact?.horror
  ? ['div', { className: 'horror' }, ['p', { className: 'horror-stamp' }, MYSTERY.horror], paper]
  : paper);
