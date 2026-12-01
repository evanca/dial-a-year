// The scheduler's numbers and state lists.

export const RULES = Object.freeze({
  // Nothing in the first 20 s of a visit.
  warmupMs: 20_000,
  // An idle effect starts only after 8 s with no input.
  idleMs: 8_000,
  // After an effect ends, nothing for 45 s.
  cooldownMs: 45_000,
  // Effects per visit (each one at most once): Standard and Muted, Gentle.
  perVisit: 3,
  perVisitGentle: 1,
  // An interrupt fades the running effect out over this long.
  fadeMs: 300,
  reducedFadeMs: 120,
});

// States with a dialog the player must read. Effects never start in them,
// and closing one is the shelf ghost's cue.
export const DIALOG_STATES = Object.freeze([
  'DARE_PROMPT', 'COWARD_RESPONSE', 'FINAL_WARNING', 'CALLER_PROMPT', 'WRONG_NUMBER', 'YEAR_REJECTION', 'EXIT_PROMPT',
]);

// The room at the phone, S03–S05. A visit starts when PHONE_READY is
// entered and ends when the flow leaves these states (the title card, the
// tunnel, the board), so S01, S06 and S07 never see an effect.
export const ROOM_STATES = Object.freeze([
  'PHONE_READY', 'DIAL_RETURNING', 'YEAR_REJECTION', 'FINAL_WARNING', 'CALL_CONNECTING', 'CALLER_PROMPT',
  'WRONG_NUMBER', 'CHOSEN_CONFIRMED', 'EXIT_PROMPT',
]);
