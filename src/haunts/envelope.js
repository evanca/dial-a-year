import { EASE } from '../motion/easing.js';

// The shape most haunts share: 0 → 1 over `rise` ms, held for `hold`, back
// to 0 over `fall`, eased in and out. A rise of 0 starts already at 1.
export function envelope(t, rise, hold, fall) {
  if (t < 0) return 0;
  if (t < rise) return EASE.inOut(t / rise);
  if (t < rise + hold) return 1;
  const k = (t - rise - hold) / fall;
  return k >= 1 ? 0 : EASE.inOut(1 - k);
}

// The settings an effect's plan is chosen from. Muted intensity silences
// sound only, so its visuals are the Standard ones.
export function hauntSettings({ intensity = 'standard', reduced = false } = {}) {
  return { gentle: intensity === 'gentle', reduced: Boolean(reduced) };
}
