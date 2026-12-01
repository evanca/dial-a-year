// Quiet retries for the board. When a topic file (or the
// index) fails at runtime, the board asks the year data to try again, at
// most `rounds` times, the n-th after n × waitMs, with no message and no
// button. While a round is still to come, `retrying` is true and the pins
// stay as loading faces; after the last one, failed pins leave the board.
// Offline there is nothing to wait for, so the pins leave at once; when the
// `online` event comes, one more round runs and anything that loads returns.
import { TOPICS } from '../artifacts/copy.js';

export const QUIET_RETRY = Object.freeze({ rounds: 2, waitMs: 2000 });

const failing = (state) => TOPICS.some((t) => state?.topics[t]?.state === 'failed' && state.topics[t].kind);

export function createQuietRetry({ retry, later, isOnline = () => true, rounds = QUIET_RETRY.rounds, waitMs = QUIET_RETRY.waitMs }) {
  let done = 0; // rounds already run
  let waiting = false;
  let alive = true;
  let last = null;

  function schedule() {
    waiting = true;
    later(() => {
      waiting = false;
      if (!alive) return;
      done++;
      retry();
    }, waitMs * (done + 1));
  }

  return {
    // Call with every new state, before drawing it.
    update(state) {
      last = state;
      if (alive && !waiting && done < rounds && isOnline() && failing(state)) schedule();
    },
    get retrying() {
      return waiting;
    },
    // Back online: one more round for whatever is still failing.
    online() {
      if (!alive || waiting || !failing(last)) return;
      done = Math.min(done, rounds - 1);
      schedule();
    },
    dispose() {
      alive = false;
    },
  };
}
