// The pin creak under the arrival: one
// `sfx/note_pin_creak` per two drops at most, as the paper lands, so a
// cached year's 1.1 s of drops never turns into a rattle. Creaks are also at
// least CREAK_GAP_MS apart: under reduced motion every drop lands at once
// (no stagger), so they make a single creak, still played. `sound` is the
// board's cue sound (src/audio/cue-sound.js): it plays nothing with sound
// off (mute or Muted intensity) and sets the level from the intensity.
import { GAP_MS } from './arrival.js';

export const PIN_CREAK = 'sfx/note_pin_creak';
// The drop's first touch on the tack: 55 % into its 560 ms (arrival.js DROP).
export const LAND_MS = Math.round(560 * 0.55);
export const CREAK_GAP_MS = 2 * GAP_MS;

export function createPinSound({ sound, reduced = () => false, now, later, clear = () => {} }) {
  let since = 1; // the first drop creaks
  let lastAt = -Infinity;
  const timers = new Set();

  return {
    // One drop, `delay` ms from now (arrival.drop's answer). True if it creaks.
    drop(delay = 0) {
      since += 1;
      if (!sound || since < 2) return false;
      const wait = reduced() ? 0 : delay + LAND_MS;
      const at = now() + wait;
      if (at - lastAt < CREAK_GAP_MS) return false;
      since = 0;
      lastAt = at;
      const id = later(() => {
        timers.delete(id);
        sound.play(PIN_CREAK);
      }, wait);
      timers.add(id);
      return true;
    },
    dispose() {
      timers.forEach(clear);
      timers.clear();
    },
  };
}
