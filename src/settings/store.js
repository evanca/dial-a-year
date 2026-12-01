// The player's settings: mute, captions, a
// reduced-motion override and Standard/Gentle/Muted intensity. Saved in
// localStorage under one key; nothing else is stored. Reduced motion follows
// the OS until the player picks a side.
import { createMotionPreference } from '../motion/reduced-motion.js';

export const STORAGE_KEY = 'dial-a-year.settings';
export const INTENSITIES = ['standard', 'gentle', 'muted'];

// Sound is opt-in: the entrance (or the Unmute button) turns it on.
export const DEFAULTS = Object.freeze({ muted: true, captions: true, reducedMotion: null, intensity: 'standard' });

const VALID = {
  muted: (v) => typeof v === 'boolean',
  captions: (v) => typeof v === 'boolean',
  reducedMotion: (v) => v === null || typeof v === 'boolean',
  intensity: (v) => INTENSITIES.includes(v),
};

// Saved values are untrusted: anything unknown, malformed or oversized is
// dropped and its default used instead.
function load(storage) {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (!raw || raw.length > 1000) return {};
    const saved = JSON.parse(raw);
    if (!saved || typeof saved !== 'object') return {};
    return Object.fromEntries(Object.keys(VALID).filter((k) => VALID[k](saved[k])).map((k) => [k, saved[k]]));
  } catch {
    return {};
  }
}

export function createSettingsStore({ storage = globalThis.localStorage, matchMedia = globalThis.matchMedia } = {}) {
  let values = Object.freeze({ ...DEFAULTS, ...load(storage) });
  const motion = createMotionPreference({ matchMedia, override: values.reducedMotion });
  const listeners = new Set();

  function save() {
    try {
      storage?.setItem(STORAGE_KEY, JSON.stringify(values));
    } catch {
      // Private mode or a full quota: the choice still holds for this visit.
    }
  }

  return {
    get values() {
      return values;
    },
    // Sound plays only when not muted and intensity is not Muted.
    get soundOn() {
      return !values.muted && values.intensity !== 'muted';
    },
    // The live reduced-motion answer (OS or override) for motion code.
    motion,
    set(patch) {
      const next = { ...values };
      for (const [key, value] of Object.entries(patch)) {
        if (!VALID[key]?.(value)) throw new Error(`settings: invalid ${key}: ${JSON.stringify(value)}`);
        next[key] = value;
      }
      if (Object.keys(next).every((k) => next[k] === values[k])) return;
      values = Object.freeze(next);
      motion.setOverride(values.reducedMotion);
      save();
      for (const listener of listeners) listener(values);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispose() {
      motion.dispose();
      listeners.clear();
    },
  };
}
