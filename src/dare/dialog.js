// C02, the dare, and the coward branch on the same paper.
// The object is a trunk-call ticket from the
// exchange, on the share dialogs' shell (src/share/shell.js: a native modal
// <dialog>, veil, keys kept from the room). DOM calls and textContent only.
// The dialog only draws and reports choices; the scene (scene.js) decides
// what each choice does and when each beat runs.
//
// onChoice(kind): 'YES' | 'NO' (the dare), 'FINE' | 'LEAVE' (the coward
// branch), 'BACK' (Escape in the coward branch). Escape on the dare is 'NO'.
// A choice locks both buttons until the scene re-arms them, and the buttons
// ignore presses for GUARD_MS after they appear.
//
// `lend` lists page controls (the utility cluster) that move into the
// dialog while it is open, so a modal dare never makes Mute or Settings
// inert; they go back where they were when it closes. `air` is the page's
// air layer and `words` the seven-word line on it (air.js), when shown.
//
// Each line once on screen: while the words are in the air they are
// the question, so the ticket's title is hidden and only names the dialog.
import { el } from '../ui/dom.js';
import { openShell, stampIn } from '../share/shell.js';
import { COPY, DECOR } from './copy.js';
import { after, fade, play } from './animate.js';
import { dareAir } from './air.js';
import { crossFade } from './ghost.js';
import { CSS_EASE, GUARD_MS, motionFor } from './timing.js';

const ID = 'dare';
const LABELS = {
  dare: [COPY.BTN_DARE_01, COPY.BTN_DARE_02],
  coward: [COPY.BTN_COWARD_01, COPY.BTN_COWARD_02],
};
const hidden = { 'aria-hidden': 'true' };
// The dare's text while the words regroup: stepped back, never gone.
const DIMMED = 0.5;

function ticket() {
  const title = el('h2', { id: `${ID}-title`, className: 'dr-title', text: COPY.TXT_DARE_01 });
  const body = el('p', { id: `${ID}-desc`, className: 'dr-body', text: COPY.TXT_DARE_02 });
  // The exit slip's paper buttons (exit/exit.css): the inked tab and the plain one.
  const primary = el('button', { type: 'button', className: 'ex-btn ex-btn--primary' });
  const secondary = el('button', { type: 'button', className: 'ex-btn' });
  const stamp = el('span', { className: 'dr-stamp', hidden: true, ...hidden, text: DECOR.stamp });
  const content = el('div', { className: 'dr-content' }, title, body, el('div', { className: 'dr-actions' }, primary, secondary));
  const card = el('article', { className: 'dr-ticket' },
    el('p', { className: 'dr-head', ...hidden }, el('span', { text: DECOR.head }), el('span', { text: DECOR.exchange })),
    content, stamp);
  return { card, content, title, body, primary, secondary, stamp };
}

export function mountDare({ onChoice, parent = document.body, reduced = false, now = () => globalThis.performance.now(), lend = [], air = null, words = null }) {
  const m = motionFor(reduced);
  const { card, content, title, body, primary, secondary, stamp } = ticket();
  const sky = dareAir({ air, words, reduced, motion: m });
  const homes = lend.filter(Boolean).map((node) => ({ node, parent: node.parentNode }));

  let node = null;
  let mode = 'closed';
  let locked = true;
  let readyAt = Infinity;
  let contentMove = null;

  function setMode(next) {
    mode = next;
    if (node) node.dataset.mode = next;
  }
  function lock(on) {
    locked = on;
    for (const b of [primary, secondary]) b.setAttribute('aria-disabled', String(on));
  }
  function arm(labels) {
    [primary.textContent, secondary.textContent] = labels;
    lock(false);
    readyAt = now() + GUARD_MS;
    primary.focus();
  }
  function choose(kind) {
    if (locked || now() < readyAt) return;
    lock(true);
    onChoice(kind);
  }
  function escape(e) {
    e.preventDefault();
    if (mode === 'dare') choose('NO');
    else if (mode === 'coward') choose('BACK');
  }
  function showContent(from, to, duration) {
    contentMove?.cancel();
    contentMove = fade(content, from, to, { duration });
  }
  // The title shows only when no words in the air already ask the question.
  function showTitle() {
    title.hidden = sky.asking;
    node.setAttribute('aria-labelledby', title.id);
  }

  primary.addEventListener('click', () => choose(mode === 'coward' ? 'FINE' : 'YES'));
  secondary.addEventListener('click', () => choose(mode === 'coward' ? 'LEAVE' : 'NO'));
  [primary.textContent, secondary.textContent] = LABELS.dare;
  lock(true);

  return {
    get node() {
      return node;
    },
    get mode() {
      return mode;
    },

    open() {
      ({ node } = openShell({ id: ID, kind: 'dare', object: [card], parent, preference: { reduced } }));
      node.tabIndex = -1;
      sky.attach(node);
      for (const { node: lent } of homes) node.append(lent);
      // Escape is taken at keydown: Chrome stops letting `cancel` be
      // prevented after one Escape without a click, and would close the
      // dialog on the next. The shell already keeps keys from the room.
      node.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') escape(e);
      });
      node.addEventListener('cancel', escape);
      if (m.open.rise) play(card, [{ transform: `translateY(${m.open.rise}px)` }, { transform: 'none' }], { duration: m.open.duration, easing: CSS_EASE.out, fill: 'none' });
      showTitle();
      setMode('dare');
      arm(LABELS.dare);
    },

    // 0 ms of the coward branch: the text steps back (it stays, so the
    // ticket is never blank), focus waits on the dialog, and the words in
    // the air regroup into YOU. COWARD! (air.js).
    beginCoward() {
      setMode('regroup');
      lock(true);
      node.focus();
      showContent(1, DIMMED, m.textOut);
      sky.coward(`${ID}-taunt`);
    },

    // 1200 ms: the ticket comes back stamped, with its two ways on. The old
    // face fades out over the new one (ghost.js); the body keeps its height.
    showCowardChoices() {
      if (body.offsetHeight) body.style.minHeight = `${body.offsetHeight}px`;
      crossFade({ card, content, body, buttons: [primary, secondary], from: DIMMED, duration: m.choicesIn });
      setMode('coward');
      title.hidden = true;
      body.textContent = COPY.TXT_COWARD_02;
      stamp.hidden = false;
      stampIn(stamp, reduced);
      node.setAttribute('aria-labelledby', sky.taunt.node.id);
      showContent(0, 1, m.choicesIn);
      arm(LABELS.coward);
    },

    // Escape in the coward branch: the taunt fades, the words and the dare return.
    backToDare() {
      sky.back();
      setMode('dare');
      showTitle();
      stamp.hidden = true;
      body.style.minHeight = '';
      body.textContent = COPY.TXT_DARE_02;
      arm(LABELS.dare);
    },

    // Yes or Fine: the ticket goes up in smoke; the words and taunt thin away.
    dissolve(done) {
      setMode('leaving');
      lock(true);
      sky.smoke(card, () => this.close(done));
    },

    // Leave the Room: dialog, words and taunt fade out together.
    fadeOut(done) {
      setMode('leaving');
      lock(true);
      sky.fadeOut(m.leave.out);
      after(fade(node, 1, 0, { duration: m.leave.out, easing: CSS_EASE.inOut }), () => this.close(done));
    },

    close(done) {
      if (mode === 'closed') return done?.();
      sky.detach();
      for (const { node: lent, parent: home } of homes) home?.append(lent);
      if (node?.open) node.close();
      node?.remove();
      setMode('closed');
      done?.();
    },
  };
}
