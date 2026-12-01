import { el } from '../ui/dom.js';
import { COPY } from '../exit/copy.js';
import { lightsOutNow } from '../exit/lights.js';
import { EASE } from '../share/motion.js';

const LIFT_MS = { full: 400, reduced: 150 };

// What the app page does around C09-EXIT (the `stage` of
// src/exit/scene.js). `board()` is the mounted S07 board, if any: its papers
// turn to dust on Dial Another Year. Where S01 runs, `showTitle` puts its
// title card up on its own black, and Leave ends there. Without it (review
// links), Leave ends on a small title card whose button lights the room
// again and returns to the phone. The black sits under the utility cluster,
// so Mute and Settings stay in reach throughout.
// `whenDialShown(fn)` runs fn once the dial panel is on screen (the page's
// dial wait, dial-wait.js): Redial focuses the dial when the camera has
// arrived, however slow the move, with no deadline to miss. While the board
// crumbles it is still mounted, and a mounted board hides the dial panel
// (src/board/board.css), which then cannot take focus; so Redial's focus
// waits for the dust to finish as well as for the camera.
export function createExitStage({
  reactions, goTo, session, exitButton, caption, clock, preference, onRestart, showTitle = null, board = () => null,
  whenDialShown = (fn) => fn(),
}) {
  const panel = document.getElementById('dial-panel');
  const viewToggle = document.getElementById('view-toggle');
  let veil = null;
  let lineUntil = 0;
  let dusting = null; // settles once the crumbling board has unmounted

  const focusDial = () => whenDialShown(() => panel.focus());
  function dust() {
    const live = board();
    if (!live) return;
    const done = Promise.resolve(live.dissolve()).catch(() => {}).then(() => {
      if (dusting === done) dusting = null;
    });
    dusting = done;
  }

  const fade = (node, from, to, duration) => node.animate?.([{ opacity: from }, { opacity: to }], {
    duration, easing: EASE.inOut, fill: 'forwards',
  });

  function titleCard() {
    const enter = el('button', { type: 'button', className: 'ex-enter', text: COPY.BTN_ENTRY_01 });
    const card = el('section', { className: 'ex-title-card', 'aria-labelledby': 'ex-title-card-title' },
      el('h1', { id: 'ex-title-card-title', text: COPY.TXT_ENTRY_02 }), enter);
    enter.addEventListener('click', () => {
      reactions.reset();
      goTo('room');
      const old = veil;
      veil = null;
      const lift = fade(old, 1, 0, preference.reduced ? LIFT_MS.reduced : LIFT_MS.full);
      if (lift) lift.onfinish = () => old.remove();
      else old.remove();
      onRestart();
      viewToggle.focus();
    });
    return { card, enter };
  }

  const stage = {
    line(text, ms) {
      caption.show(text);
      lineUntil = clock.now() + ms;
      clock.add((t) => {
        if (t < lineUntil) return true;
        caption.hide();
        return false;
      });
    },
    focusOpener: () => (exitButton.hidden ? viewToggle : exitButton).focus(),
    dust,
    toDial() {
      session.hangUp();
      goTo('dial');
    },
    dialReady() {
      if (dusting) dusting.then(focusDial);
      else focusDial();
    },
    // The black veil goes up at once, still clear, and holds focus, so focus
    // never drops to <body> while the room goes dark.
    holdFocus() {
      if (veil) return veil.focus();
      veil = el('div', { className: 'ex-black', tabIndex: -1 });
      veil.style.opacity = '0';
      document.body.append(veil);
      veil.focus();
    },
    hangUp: () => reactions.settle(),
    lightsOut: () => reactions.play(reactions.REACTIONS.lightsOut),
    lightsOutNow: (ms) => reactions.play(lightsOutNow(ms)),
    fade(ms) {
      if (!veil) stage.holdFocus();
      fade(veil, 0, 1, ms);
      veil.style.opacity = '1';
    },
    entrance() {
      session.hangUp();
      caption.hide();
      if (showTitle) {
        reactions.reset();
        showTitle();
        veil?.remove();
        veil = null;
        return;
      }
      const { card, enter } = titleCard();
      veil.append(card);
      enter.focus();
    },
  };
  return stage;
}
