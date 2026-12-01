// Mix ducks: named, timed dips in a bus's
// level, such as the near-silence before the Operator answers. Each duck is
// { buses: { [bus]: dB below its level }, attack, release } (ms). While
// several hold a bus, the deepest wins; they never stack. A duck only ever
// lowers a bus, never past its own level, so it cannot undo mute: mute is
// the master at 0, which no duck touches. The director owns the gain nodes;
// this file is the bookkeeping and the ramp, so both are unit-tested.

export const DUCK_ATTACK_MS = 80;
export const DUCK_RELEASE_MS = 300;
// Shorter than this a gain step clicks, so no ramp is ever faster.
export const MIN_RAMP_MS = 20;

// The general dialogue rule for speech that is not on the director's voice
// bus (the call's media-element lines): room ambience and music step back.
// It matches the voice rule in mix.js (ambience to about 30%) and the music
// bed's duck (40%).
export const DIALOGUE_DUCK = Object.freeze({ buses: Object.freeze({ ambience: -10, music: -8 }) });

export const dbToGain = (db) => Math.min(1, 10 ** (Math.min(0, db) / 20));

export function createDuckSet() {
  const active = new Map(); // name -> { gains, attack, release }

  return {
    has: (name) => active.has(name),
    // Starts or replaces a duck. Returns its attack (ms).
    set(name, { buses, attack = DUCK_ATTACK_MS, release = DUCK_RELEASE_MS }) {
      const gains = Object.fromEntries(Object.entries(buses).map(([bus, db]) => [bus, dbToGain(db)]));
      active.set(name, { gains, attack, release });
      return attack;
    },
    // Ends a duck. Returns its release (ms), or null if it was not on.
    clear(name) {
      const duck = active.get(name);
      if (!duck) return null;
      active.delete(name);
      return duck.release;
    },
    // A bus's multiplier: the deepest active duck on it, else 1.
    level(bus) {
      let level = 1;
      for (const { gains } of active.values()) if (bus in gains) level = Math.min(level, gains[bus]);
      return level;
    },
  };
}

// A linear gain ramp from where the param is now, never shorter than
// MIN_RAMP_MS. A newer ramp takes over from the current value.
export function rampGain(param, to, ms, now) {
  param.cancelScheduledValues(now);
  param.setValueAtTime(param.value, now);
  param.linearRampToValueAtTime(to, now + Math.max(MIN_RAMP_MS, ms) / 1000);
}
