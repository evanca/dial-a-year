// Skip and Escape for each call state: the
// one table the call scene and its cards read. Pure data, no side effects.
// Each target is the state the experience machine moves to on that event;
// tests/call/script.test.js checks them against the machine.

const BACK = { event: 'BACK', target: 'PHONE_READY' };
const TO_QUESTION = { event: 'SKIP', target: 'CALLER_PROMPT' };
const TO_DIAL = { event: 'SKIP', target: 'PHONE_READY' };
const TO_TUNNEL = { event: 'SKIP', target: 'TIME_TUNNEL' };
const DECLINE = { event: 'WRONG', target: 'WRONG_NUMBER' };

// skip: null where a card asks for a choice and is the only way on.
const MAP = {
  FINAL_WARNING: { skip: null, escape: BACK },
  CALL_CONNECTING: { skip: TO_QUESTION, escape: TO_QUESTION },
  CALLER_PROMPT: { skip: null, escape: DECLINE },
  WRONG_NUMBER: { skip: TO_DIAL, escape: TO_DIAL },
  CHOSEN_CONFIRMED: { skip: TO_TUNNEL, escape: TO_TUNNEL },
};

/** The states the call owns, in story order. */
export const CALL_STATES = Object.keys(MAP);

/**
 * What Skip sends in a state.
 * @param {string} state - Experience state name
 * @returns {{ event: string, target: string } | null} null where Skip is not
 *   offered: the card states, and any state outside the call
 */
export function getSkipTarget(state) {
  return MAP[state]?.skip ?? null;
}

/**
 * What Escape sends in a state. Every call state has one.
 * @param {string} state - Experience state name
 * @returns {{ event: string, target: string } | null} null for any state
 *   outside the call, where the call leaves Escape alone
 */
export function getEscapeTarget(state) {
  return MAP[state]?.escape ?? null;
}
