// The Day_Card: "Around the day you were born", pinned on a Gift_Link's
// board once the dated topics have settled. Plain text: no button, no
// tabindex, no per-frame animation. src/share/day-card.js picks the items.
import { displayTitle, shortDate } from '../artifacts/format.js';
import { el } from '../ui/dom.js';
import { BOARD_COPY } from './copy.js';

const item = ({ artifact, exact }) => el('li', { className: 'day-card__item' },
  el('span', { className: 'day-card__title', text: displayTitle(artifact) }),
  el('span', { className: 'day-card__date', text: shortDate(artifact.date) }),
  ...(exact ? [el('span', { className: 'day-card__exact', text: BOARD_COPY.dayCardExact })] : []));

export function dayCardNode(items) {
  return el('div', { className: 'slot slot--day-card' },
    el('span', { className: 'tack tack--red', 'aria-hidden': 'true' }),
    el('div', { className: 'day-card paper' },
      el('h3', { className: 'day-card__head', text: BOARD_COPY.dayCardHeading }),
      el('ul', { className: 'day-card__list' }, ...items.map(item))));
}
