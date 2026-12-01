// The 2D path through the experience when the room cannot open:
// the S01 title
// card, then the typed year (year-form.js), then the S07 board, which never
// needed the room. Nothing here is 3D, so the scenes between are walked
// through on the machine (no intro, no dare, no call, no tunnel), and the
// machine stays the one judge of what comes next.
//
// - ENTRY: the title card. Either choice sets the sound setting (Continue
//   Muted creates no audio), the card fades (TITLE_OUT) and the year panel
//   takes over, focus in its field.
// - PHONE_READY: the year panel; a shared year kept by Explore is its prefill.
// - A valid year: OP_VALID_01 holds for VALID_HOLD_MS, then the board.
// - SHARED_ENTRY: `enterShared()` (the invitation's Enter {year}) goes
//   straight to the board, as in the game.
// Mounting the board, the share dialogs and the exit is the page's job.
import { titleCard } from '../entrance/title-card.js';
import { createGiftOpener } from '../entrance/gift.js';
import { TITLE_OUT } from '../entrance/timing.js';

export const VALID_HOLD_MS = 1800;

// The event that leaves each state on the way to the phone, and to the board.
const TO_PHONE = {
  ENTRY: 'ENTER', SHARED_ENTRY: 'EXPLORE', ROOM_ENTERING: 'SKIP', ROOM_REVEAL: 'SKIP', WORDS_APPEARING: 'SKIP',
  DARE_PROMPT: 'YES', COWARD_RESPONSE: 'YES',
};
const TO_BOARD = {
  SHARED_ENTRY: 'ENTER_YEAR', FINAL_WARNING: 'CALL', CALL_CONNECTING: 'SKIP', CALLER_PROMPT: 'CHOSEN',
  CHOSEN_CONFIRMED: 'SKIP', TIME_TUNNEL: 'SKIP',
};
// The states the year panel is up in: the phone, and the valid year's hold.
const PANEL = new Set(['PHONE_READY', 'FINAL_WARNING']);

// Sends the events in `steps` until the machine reaches `target`. False if
// a state has no step there or the machine refuses one.
export function advance(experience, steps, target) {
  while (experience.state.name !== target) {
    const type = steps[experience.state.name];
    if (!type || !experience.send({ type })) return false;
  }
  return true;
}

const defaultTimers = { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id) };

export function createFallbackFlow({ experience, settings, preference, form, parent = document.body, timers = defaultTimers, mountGift, reportGift }) {
  let card = null;
  let hold = null;
  parent.append(form.node);
  const onGift = createGiftOpener({ reduced: () => preference.reduced, focusBack: () => card?.gift.focus(), mount: mountGift, report: reportGift });

  function choose(muted) {
    settings.set({ muted });
    const { node } = card;
    const ms = preference.reduced ? TITLE_OUT.reduced : TITLE_OUT.full;
    node.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: ms, fill: 'forwards' });
    timers.set(() => {
      node.remove();
      if (card?.node === node) card = null;
      advance(experience, TO_PHONE, 'PHONE_READY');
    }, ms);
  }

  function showTitle() {
    card?.node.remove();
    card = titleCard({ onChoose: choose, onGift, reduced: preference.reduced });
    parent.append(card.node);
    card.enter.focus();
  }

  function onYear(year) {
    if (!experience.send({ type: 'YEAR_JUDGED', result: { kind: 'valid', year } })) return;
    timers.clear(hold);
    hold = timers.set(() => {
      hold = null;
      advance(experience, TO_BOARD, 'YEAR_BOARD_LOADING');
    }, VALID_HOLD_MS);
  }

  preference.subscribe?.((reduced) => card?.setReduced(reduced));
  experience.subscribe((next, previous) => {
    if (next.name === previous.name) return;
    if (next.name === 'ENTRY') showTitle();
    if (PANEL.has(next.name) && !PANEL.has(previous.name)) form.show({ prefill: next.year ?? '' });
    if (!PANEL.has(next.name) && PANEL.has(previous.name)) form.hide();
  });

  return {
    onYear,
    // The page opens: the title card at ENTRY; a shared link's invitation
    // and a bad link's landing are the page's dialogs.
    start() {
      if (experience.state.name === 'ENTRY') showTitle();
    },
    // A bad link's landing closed: back to the card's first choice.
    focusTitle: () => card?.enter.focus(),
    enterShared: () => advance(experience, TO_BOARD, 'YEAR_BOARD_LOADING'),
    // Explore the Room First: to the 2D phone, the shared year in the field.
    explore: () => advance(experience, TO_PHONE, 'PHONE_READY'),
    // After the room lost WebGL (src/boot/handover.js), with no title card:
    // a chosen year's board, or the year panel (also when the year did not
    // survive the reload).
    resume(place) {
      if (place.to === 'board' && advance(experience, TO_BOARD, 'YEAR_BOARD_LOADING')) return;
      advance(experience, TO_PHONE, 'PHONE_READY');
    },
    get titleCard() {
      return card;
    },
  };
}
