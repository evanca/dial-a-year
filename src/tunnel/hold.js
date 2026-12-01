// The tunnel's hold for data: turns real time since the
// start into scene time. Until HOLD_AT the two are the same. There, if
// `ready()` says the year's topics are still loading, scene time stands
// just before the beat (so the collapse's cues have not fired) until they
// settle or HOLD_MAX has passed, whichever comes first; then it runs on,
// `held` ms behind. Asked once a frame and by the player's interval, so a
// hold ends on time even with no frames.
import { HOLD_AT, HOLD_MAX } from './sequence.js';

export function createHold({ ready = () => true, at = HOLD_AT, max = HOLD_MAX } = {}) {
  let phase = 'before'; // → 'holding' → 'after'
  let held = 0;

  return {
    // { t, held } for `elapsed` ms of real time since the start.
    at(elapsed) {
      if (phase === 'before' && elapsed >= at) phase = ready() ? 'after' : 'holding';
      if (phase === 'holding') {
        held = Math.min(elapsed - at, max);
        if (held < max && !ready()) return { t: at - 1, held };
        phase = 'after';
      }
      return { t: elapsed - held, held };
    },
    get holding() {
      return phase === 'holding';
    },
    get held() {
      return held;
    },
  };
}
