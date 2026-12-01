import { createYearBuffer } from './year.js';

// One dialling session at the phone: buffer, auto-submit pause and Operator
// reactions, with every input path (drag, number keys, typed field, Delete,
// Hang up) going through here. The view only renders what it is told.
//
// `mechanism` is the dial (see mechanism.js). `timers` defaults to the
// browser's; tests pass fake ones. `view` receives:
//   view.line(cue | null)    Operator/air line, or null for the resting line
//   view.status(cue | null)  plain status line, or null for the range hint
//   view.buffer(digits)      the four slots
//   view.result(result)      a judged entry (for reactions and S04)

export const AUTO_SUBMIT_MS = 700;
export const REACTION_MS = 2600;

export function createDialSession({
  mechanism,
  view,
  now = () => 0,
  timers = { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id) },
}) {
  const buffer = createYearBuffer();
  let submitTimer = null;
  let reaction = null; // { timer, clear } while a reaction is on screen
  let active = false;
  // A year kept after S04's "No, I'm scared.": shown, never re-judged by
  // itself, and cleared by the first new digit.
  let kept = false;

  buffer.subscribe((digits) => view.buffer(digits));

  function release() {
    if (!kept) return;
    kept = false;
    buffer.clear();
  }

  function stopSubmit() {
    if (submitTimer !== null) timers.clear(submitTimer);
    submitTimer = null;
  }

  // Ends the reaction on screen. A rejected year clears with it, so new
  // input never queues up behind the old year.
  function endReaction() {
    if (!reaction) return;
    timers.clear(reaction.timer);
    const { clear } = reaction;
    reaction = null;
    if (clear) buffer.clear();
    view.line(null);
    view.status(null);
  }

  function react(result) {
    stopSubmit();
    endReaction();
    view.line(result.cue);
    view.status(result.status);
    view.result(result);
    if (result.kind === 'valid') return; // stays until S04 takes over
    reaction = { clear: result.clear, timer: timers.set(endReaction, REACTION_MS) };
  }

  function submit(text) {
    react(buffer.submit(text));
  }

  function room() {
    return buffer.digits.length + mechanism.pending < 4;
  }

  return {
    get digits() {
      return buffer.digits;
    },

    // The mechanism finished returning with a digit.
    digit(d) {
      if (!active) return;
      endReaction();
      if (!buffer.push(d)) {
        view.status('TXT_INPUT_01');
        return;
      }
      if (buffer.full) submitTimer = timers.set(() => {
        submitTimer = null;
        submit();
      }, AUTO_SUBMIT_MS);
    },

    // May a drag start? Ends a reaction first, then needs a free slot.
    canDial() {
      endReaction();
      release();
      if (room()) return true;
      view.status('TXT_INPUT_01');
      return false;
    },

    key(d) {
      endReaction();
      release();
      if (!room()) {
        view.status('TXT_INPUT_01');
        return false;
      }
      return mechanism.dialDigit(d, now());
    },

    // Removes the newest digit: one still on its way if there is one,
    // otherwise the last digit in the buffer.
    backspace() {
      stopSubmit();
      endReaction();
      view.status(null);
      kept = false;
      if (!mechanism.dropLast()) buffer.backspace();
    },

    hangUp() {
      kept = false;
      stopSubmit();
      endReaction();
      mechanism.abort(now());
      buffer.clear();
      view.line(null);
      view.status(null);
    },

    // Enter: judge what is there, once no digit is still on its way.
    enter() {
      if (!buffer.digits || mechanism.pending) return false;
      kept = false;
      submit();
      return true;
    },

    // The typed field replaces whatever is dialled or still in flight.
    typed(text) {
      kept = false;
      stopSubmit();
      endReaction();
      mechanism.abort(now());
      const result = buffer.submit(text);
      if (result.kind === 'malformed') {
        view.status('TXT_INPUT_01');
        return result;
      }
      react(result);
      return result;
    },

    // Back from S04's "No, I'm scared.": the judged year stays on show.
    // The Operator's S03 line gives way to the resting one.
    keep() {
      stopSubmit();
      kept = buffer.full;
      view.line(null);
      view.status(null);
    },

    // The camera arrives at or leaves the dial. Leaving drops anything in
    // flight; arriving with a full, unjudged year resumes the pause.
    setActive(next) {
      if (next === active) return;
      active = next;
      if (!next) {
        stopSubmit();
        mechanism.abort(now());
        if (reaction) endReaction();
        else {
          view.line(null);
          view.status(null);
        }
      } else if (buffer.full && submitTimer === null && !kept) {
        submitTimer = timers.set(() => {
          submitTimer = null;
          submit();
        }, AUTO_SUBMIT_MS);
      }
    },
  };
}
