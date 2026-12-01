// The call's paper cards: C04 "Are you certain?", C05 the Operator's question, and the
// wrong-number card after the line goes dead. Each is a trunk-call card from
// the same exchange as the S02 ticket, on the share dialogs' shell (native
// modal <dialog>, veil, keys kept from the room). DOM calls and textContent
// only. The card only draws and reports; the scene decides what happens.
//
// kind 'warning'  CALL | SCARED, Escape BACK
// kind 'question' CHOSEN | WRONG, Escape WRONG; buttons stay aria-disabled
//                 until enable(), and focus waits on the title meanwhile
// kind 'wrong'    DONE, Escape SKIP
// The first choice wins and locks every button. Buttons ignore presses for
// GUARD_MS after the card appears, and a held Enter never presses them.
// `lend` lists page controls (the utility cluster) that ride inside the
// card while it is open, so Mute and Settings are never made inert.
import { el } from '../ui/dom.js';
import { openShell } from '../share/shell.js';
import { COPY, DECOR } from './copy.js';
import { GUARD_MS } from './timing.js';
import { getEscapeTarget } from './script.js';

const ID = 'call';
const hidden = { 'aria-hidden': 'true' };

// Escape on each card is the call state's Escape (src/call/script.js).
const escapeIn = (state) => getEscapeTarget(state).event;
const KINDS = {
  warning: { eyebrow: COPY.TXT_OUT_01, buttons: [['CALL', COPY.BTN_OUT_01], ['SCARED', COPY.BTN_OUT_02]], escape: escapeIn('FINAL_WARNING') },
  question: { eyebrow: COPY.TXT_CALL_01, buttons: [['CHOSEN', COPY.BTN_CALL_01], ['WRONG', COPY.BTN_CALL_02]], escape: escapeIn('CALLER_PROMPT') },
  wrong: { eyebrow: null, buttons: [['DONE', COPY.BTN_WRONG_01]], escape: escapeIn('WRONG_NUMBER') },
};

function card(kind, { year, title }) {
  const spec = KINDS[kind];
  // The printed form name and exchange head the card only where no real
  // eyebrow does (the wrong-number card).
  const head = spec.eyebrow
    ? el('p', { className: 'cl-head' }, el('span', { className: 'cl-eyebrow', text: spec.eyebrow }))
    : el('p', { className: 'cl-head', ...hidden }, el('span', { text: DECOR.form }), el('span', { className: 'cl-exchange', text: DECOR.exchange }));
  const parts = [head];
  if (kind === 'warning') parts.push(el('p', { className: 'cl-year', text: String(year) }));
  let heading = null;
  if (kind !== 'wrong') {
    heading = el('h2', { id: `${ID}-title`, className: 'cl-title', tabIndex: -1, text: kind === 'warning' ? COPY.TXT_OUT_02 : title });
    parts.push(heading);
  }
  const bodyText = { warning: COPY.TXT_OUT_03, wrong: COPY.TXT_WRONG_01 }[kind];
  if (bodyText) parts.push(el('p', { id: `${ID}-desc`, className: 'cl-body', text: bodyText }));
  const buttons = spec.buttons.map(([choice, label], i) => {
    const b = el('button', { type: 'button', className: i === 0 ? 'ex-btn ex-btn--primary' : 'ex-btn', text: label });
    b.dataset.choice = choice;
    return b;
  });
  if (kind === 'wrong') parts.push(el('p', { className: 'cl-stamp', ...hidden, text: DECOR.stamp }));
  parts.push(el('div', { className: 'cl-actions' }, ...buttons));
  const article = el('article', { className: `cl-card cl-card--${kind} sd-moves` }, ...parts);
  return { article, heading, buttons };
}

export function mountCallCard({ kind, year = null, title = COPY.OP_CALL_01, onChoice, parent = document.body, reduced = false, now = () => globalThis.performance.now(), lend = [] }) {
  const spec = KINDS[kind];
  if (!spec) throw new Error(`call: unknown card "${kind}"`);
  const { article, heading, buttons } = card(kind, { year, title });
  const { node, finish } = openShell({ id: ID, kind: 'call', object: [article], parent, preference: { reduced } });
  node.dataset.card = kind;
  if (kind === 'wrong') node.setAttribute('aria-labelledby', `${ID}-desc`);
  if (kind === 'wrong' || kind === 'question') node.removeAttribute('aria-describedby');
  const homes = lend.filter(Boolean).map((lent) => ({ lent, home: lent.parentNode }));
  for (const { lent } of homes) node.append(lent);

  const readyAt = now() + GUARD_MS;
  let enabled = kind !== 'question';
  let chosen = null;

  const lock = (on) => buttons.forEach((b) => b.setAttribute('aria-disabled', String(on)));
  const giveBack = () => homes.forEach(({ lent, home }) => home?.append(lent));

  function choose(choice) {
    if (chosen || now() < readyAt) return;
    if (choice !== spec.escape && !enabled) return;
    chosen = choice;
    lock(true);
    onChoice(choice);
  }

  for (const b of buttons) b.addEventListener('click', () => choose(b.dataset.choice));
  // Escape is taken at keydown (Chrome stops letting `cancel` be prevented
  // after one Escape without a click). A held Enter repeats keydown; a
  // repeat never presses a button, so the Enter that judged the year cannot.
  node.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      choose(spec.escape);
    } else if (e.key === 'Enter' && e.repeat) e.preventDefault();
  });
  node.addEventListener('cancel', (e) => {
    e.preventDefault();
    choose(spec.escape);
  });

  lock(!enabled);
  (enabled ? buttons[0] : heading).focus();

  return {
    node,
    buttons,
    get chosen() {
      return chosen;
    },
    get enabled() {
      return enabled;
    },
    // The question's buttons once the Operator has finished asking.
    enable() {
      if (enabled || chosen) return;
      enabled = true;
      lock(false);
      buttons[0].focus();
    },
    // Fades out, then removes the card and runs done. The lent controls go
    // home at once, so they never fade with it.
    close(done) {
      giveBack();
      finish(done)();
    },
  };
}
