// The four-digit year buffer and the one validation path that dialling,
// number keys and the typed field all share (S03 table).

// Playable years. Do not derive these from the clock: moving
// them needs new content and an updated script.
export const FIRST_YEAR = 1940;
export const LAST_YEAR = 2025;
export const CURRENT_YEAR = 2026;

const RANGE_HINT = 'TXT_RANGE_01';

// Outcome of a submitted entry: what happened, the Operator/air cue to play,
// the plain status-line cue, and whether the buffer clears after the reaction.
export function judgeYear(text) {
  if (!/^\d*$/.test(text) || text.length > 4) {
    return { kind: 'malformed', cue: null, status: 'TXT_INPUT_01', clear: false };
  }
  if (text.length < 4) return { kind: 'too-short', cue: 'OP_DIGITS_01', status: RANGE_HINT, clear: false };
  const year = Number(text);
  if (year < FIRST_YEAR) return { kind: 'too-old', year, cue: 'OP_OLD_01', status: RANGE_HINT, clear: true };
  if (year === CURRENT_YEAR) return { kind: 'current', year, cue: 'OP_CURRENT_01', status: RANGE_HINT, clear: true };
  if (year > LAST_YEAR) return { kind: 'future', year, cue: 'OP_FUTURE_01', status: RANGE_HINT, clear: true };
  return { kind: 'valid', year, cue: 'OP_VALID_01', status: null, clear: false };
}

export function createYearBuffer() {
  let digits = '';
  const listeners = new Set();

  function changed() {
    for (const listener of listeners) listener(digits);
  }

  return {
    get digits() {
      return digits;
    },

    get full() {
      return digits.length === 4;
    },

    // Adds one digit. A fifth digit or a non-digit is refused, not dropped
    // silently: the caller shows `Enter four digits.`
    push(digit) {
      if (!/^\d$/.test(digit) || digits.length >= 4) return false;
      digits += digit;
      changed();
      return true;
    },

    backspace() {
      if (!digits) return false;
      digits = digits.slice(0, -1);
      changed();
      return true;
    },

    clear() {
      if (!digits) return;
      digits = '';
      changed();
    },

    // Replaces the buffer with a typed entry, then judges it.
    submit(text = digits) {
      const result = judgeYear(text);
      if (result.kind !== 'malformed' && text !== digits) {
        digits = text;
        changed();
      }
      return result;
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
