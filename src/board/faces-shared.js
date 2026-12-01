// Faces both skins use: the newspaper clipping
// for headlines, and the telegram, which is the faded skin's events object
// and every skin's text-only events form when there is no trusted photo.
// Pure trees.
import { clampWords, displayTitle, shortDate } from '../artifacts/format.js';
import { DECOR } from './copy.js';
import { date, deco, sentence } from './face-parts.js';

export function clipping({ artifact }) {
  return ['div', { className: 'paper clipping' },
    date(shortDate(artifact.date), 'date clipping__date'),
    ['p', { className: 'clipping__head clamp3' }, clampWords(displayTitle(artifact), 14)],
    ['div', { className: 'clipping__cols', 'aria-hidden': 'true' }]];
}

export function telegram({ artifact }) {
  const words = displayTitle(artifact).replace(/\.$/, '');
  return ['div', { className: 'paper telegram' },
    deco('p', 'telegram__head', DECOR.telegram),
    date(shortDate(artifact.date)),
    ['p', { className: 'telegram__body clamp4' }, ['span', { className: 'strip-tape' }, sentence(clampWords(words, 12))]]];
}
