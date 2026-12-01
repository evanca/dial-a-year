// C09-EXIT: "Leaving so soon?"
// as a telephone message slip torn off the pad, in the paper-card language of
// the share dialogs, on their shell (veil, lamp, fade, keys kept from the
// room). DOM calls only; the year goes in as text.
//
// `year` null is the phone variant (Keep Dialing, Leave the Room); a year is
// the board variant (Stay in {year}, Dial Another Year, Leave the Room).
// The first choice wins: onChoice(kind) runs at once with 'STAY', 'REDIAL',
// 'LEAVE' or 'BACK' (Escape), every button turns aria-disabled, and
// onClosed(kind) runs once the dialog has faded out and been removed.
import { el } from '../ui/dom.js';
import { onEscape, openShell } from '../share/shell.js';
import { COPY, DECOR } from './copy.js';

const ID = 'exit-prompt';
const hidden = { 'aria-hidden': 'true' };

function stayButton(year) {
  if (year === null) return el('button', { type: 'button', className: 'ex-btn ex-btn--primary', text: COPY.BTN_EXIT_04 });
  return el('button', { type: 'button', className: 'ex-btn ex-btn--primary' },
    COPY.BTN_EXIT_01_LEAD, ' ', el('span', { className: 'ex-year', text: String(year) }));
}

export function mountExitDialog({ year = null, onChoice, onClosed, parent = document.body, preference }) {
  const stay = stayButton(year);
  const redial = year === null ? null : el('button', { type: 'button', className: 'ex-btn', text: COPY.BTN_EXIT_02 });
  const leave = el('button', { type: 'button', className: 'ex-btn', text: COPY.BTN_EXIT_03 });
  const buttons = [stay, redial, leave].filter(Boolean);
  const slip = el('article', { className: 'ex-slip sd-moves' },
    el('span', { className: 'ex-tape', ...hidden }),
    el('p', { className: 'ex-head', ...hidden }, el('span', { text: DECOR.slip })),
    el('h2', { id: `${ID}-title`, text: COPY.TXT_EXIT_01 }),
    el('p', { id: `${ID}-desc`, className: 'ex-body', text: COPY.TXT_EXIT_02 }),
    el('div', { className: 'ex-actions' }, ...buttons));
  const { node, reduced, finish } = openShell({ id: ID, kind: 'exit', object: [slip], parent, preference });
  node.dataset.variant = year === null ? 'phone' : 'board';

  let chosen = null;
  const choose = (kind) => () => {
    if (chosen) return;
    chosen = kind;
    for (const b of buttons) b.setAttribute('aria-disabled', 'true');
    onChoice?.(kind);
    finish(() => onClosed?.(kind))();
  };
  stay.addEventListener('click', choose('STAY'));
  redial?.addEventListener('click', choose('REDIAL'));
  leave.addEventListener('click', choose('LEAVE'));
  onEscape(node, choose('BACK'));
  // Enter on the safe default keeps the player where they were.
  stay.focus();
  return { node, reduced, buttons, get chosen() { return chosen; } };
}
