// The whole experience as one finite-state machine (scene graph,
// states and guards). Pure: no DOM, no Three.js, no timers, so every
// path is unit-tested. Scenes report what happened with events; the machine
// alone decides what comes next.
import { judgeYear } from '../dial/year.js';

export const STATES = [
  'ENTRY', 'ROOM_ENTERING', 'ROOM_REVEAL', 'WORDS_APPEARING', 'DARE_PROMPT', 'COWARD_RESPONSE',
  'PHONE_READY', 'DIAL_RETURNING', 'YEAR_REJECTION', 'FINAL_WARNING', 'CALL_CONNECTING',
  'CALLER_PROMPT', 'WRONG_NUMBER', 'CHOSEN_CONFIRMED', 'TIME_TUNNEL', 'YEAR_BOARD_LOADING',
  'YEAR_BOARD', 'ARTIFACT_OPEN', 'SHARE_PROMPT', 'EXIT_PROMPT', 'SHARED_ENTRY', 'RECOVERABLE_ERROR',
];

// A year arriving from a shared link counts only if dialling it would.
export function sharedYear(param) {
  if (typeof param !== 'string') return null;
  const result = judgeYear(param.trim());
  return result.kind === 'valid' ? result.year : null;
}

export function initialState({ yearParam } = {}) {
  const year = sharedYear(yearParam);
  return year === null ? at('ENTRY') : at('SHARED_ENTRY', { year, shared: true });
}

function at(name, ctx = {}) {
  return { name, year: null, rejection: null, artifact: null, shared: false, shortcut: false, returnTo: null, ...ctx };
}

// Each target is a state name or (state, event) => next state, or null to refuse.
const go = (name, patch) => (s) => ({ ...s, name, ...patch });
const toPhone = go('PHONE_READY', { rejection: null, shortcut: false });
const freshPhone = go('PHONE_READY', { year: null, rejection: null, artifact: null, shortcut: false });
const toEntry = () => at('ENTRY');
const toBoard = go('YEAR_BOARD', { artifact: null });
const exitFrom = (s) => ({ ...s, name: 'EXIT_PROMPT', returnTo: s.name });

function judged(s, e) {
  const kind = e.result?.kind;
  if (kind === 'valid') return { ...s, name: 'FINAL_WARNING', year: e.result.year, rejection: null };
  if (kind === 'too-short' || kind === 'too-old' || kind === 'current' || kind === 'future') {
    return { ...s, name: 'YEAR_REJECTION', rejection: kind };
  }
  return null; // malformed typing stays on the phone; the dial UI shows the hint
}

const TABLE = {
  ENTRY: { ENTER: go('ROOM_ENTERING') },
  ROOM_ENTERING: { DONE: go('ROOM_REVEAL'), SKIP: go('DARE_PROMPT') },
  ROOM_REVEAL: { DONE: go('WORDS_APPEARING'), SKIP: go('DARE_PROMPT') },
  WORDS_APPEARING: { DONE: go('DARE_PROMPT'), SKIP: go('DARE_PROMPT') },
  DARE_PROMPT: { YES: toPhone, NO: go('COWARD_RESPONSE') },
  // `Fine! I'll do it.` sends YES, straight to the dial like `Yes, I dare.`
  COWARD_RESPONSE: { YES: toPhone, RETRY: go('DARE_PROMPT'), BACK: go('DARE_PROMPT'), LEAVE: toEntry },
  PHONE_READY: { WHEEL_MOVING: go('DIAL_RETURNING'), YEAR_JUDGED: judged, EXIT: exitFrom },
  // Digits only count once the wheel is back at rest (a guard).
  DIAL_RETURNING: { WHEEL_RESTING: toPhone },
  YEAR_REJECTION: { DONE: toPhone, WHEEL_MOVING: go('DIAL_RETURNING', { rejection: null }) },
  FINAL_WARNING: { CALL: go('CALL_CONNECTING'), SCARED: toPhone, BACK: toPhone },
  CALL_CONNECTING: { ANSWERED: go('CALLER_PROMPT'), SKIP: go('CALLER_PROMPT') },
  CALLER_PROMPT: { CHOSEN: go('CHOSEN_CONFIRMED'), WRONG: go('WRONG_NUMBER') },
  WRONG_NUMBER: { DONE: freshPhone, SKIP: freshPhone },
  CHOSEN_CONFIRMED: { DONE: go('TIME_TUNNEL'), SKIP: go('TIME_TUNNEL') },
  TIME_TUNNEL: { DONE: go('YEAR_BOARD_LOADING'), SKIP: go('YEAR_BOARD_LOADING') },
  YEAR_BOARD_LOADING: { LOADED: toBoard, FAILED: go('RECOVERABLE_ERROR') },
  YEAR_BOARD: {
    OPEN: (s, e) => (e.artifact && e.exists ? { ...s, name: 'ARTIFACT_OPEN', artifact: e.artifact } : null),
    SHARE: go('SHARE_PROMPT'),
    EXIT: exitFrom,
    BACK: exitFrom,
  },
  ARTIFACT_OPEN: { CLOSE: toBoard, BACK: toBoard },
  SHARE_PROMPT: { CLOSE: go('YEAR_BOARD'), BACK: go('YEAR_BOARD') },
  EXIT_PROMPT: {
    STAY: (s) => ({ ...s, name: s.returnTo, returnTo: null }),
    BACK: (s) => ({ ...s, name: s.returnTo, returnTo: null }),
    REDIAL: (s) => ({ ...freshPhone(s), returnTo: null }),
    LEAVE: toEntry,
  },
  SHARED_ENTRY: {
    // The one shortcut into the tunnel that skips the call (a guard).
    ENTER_YEAR: go('TIME_TUNNEL', { shortcut: true }),
    // Explore keeps the shared year as the dial's prefill.
    EXPLORE: go('ROOM_ENTERING'),
  },
  RECOVERABLE_ERROR: { RETRY: go('YEAR_BOARD_LOADING'), BACK: freshPhone },
};

// The events a state accepts, for wiring Skip/Back buttons and for tests.
export function accepts(state, type) {
  return Boolean(TABLE[state.name]?.[type]);
}

// Returns the next state, or the same state object when the event is refused.
export function transition(state, event) {
  const rule = TABLE[state.name]?.[event?.type];
  if (!rule) return state;
  return rule(state, event) ?? state;
}
