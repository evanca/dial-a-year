// Slow material flicker for the idle room: a sum of a few sine waves,
// none faster than 3 Hz (WCAG 2.3.1), with a small total swing. The value
// multiplies an emissive intensity, so 1 is "as built".
//
//   const lamp = createFlicker(LAMP_FLICKER);
//   material.emissiveIntensity = base * lamp.sample(seconds);

export const MAX_FLICKER_HZ = 3;
// The largest swing any preset may have, as a fraction of its base.
export const MAX_FLICKER_SWING = 0.1;

const TAU = Math.PI * 2;

// Each part is [hz, amplitude, phase in turns]. Frequencies are not
// multiples of each other, so the pattern does not visibly repeat.
// The hanging lamp: a slight, slow breathing of the filament (≤ 2.5%).
export const LAMP_FLICKER = Object.freeze([[0.13, 0.012, 0.1], [0.71, 0.008, 0.6], [2.3, 0.005, 0.3]]);
// Candles in the pumpkins: livelier but still small (≤ 8%).
export const CANDLE_FLICKER = Object.freeze([[0.37, 0.03, 0.2], [1.31, 0.03, 0.75], [2.7, 0.02, 0.45]]);
// The CRT's glow under its moving static (≤ 4%).
export const CRT_FLICKER = Object.freeze([[0.9, 0.02, 0.5], [2.9, 0.02, 0.15]]);

export function createFlicker(parts) {
  for (const [hz, amplitude] of parts) {
    if (!(hz > 0 && hz <= MAX_FLICKER_HZ)) throw new Error(`Flicker at ${hz} Hz is over ${MAX_FLICKER_HZ} Hz`);
    if (!(amplitude >= 0)) throw new Error(`Bad flicker amplitude ${amplitude}`);
  }
  const swing = parts.reduce((sum, [, amplitude]) => sum + amplitude, 0);
  if (swing > MAX_FLICKER_SWING) throw new Error(`Flicker swing ${swing} is over ${MAX_FLICKER_SWING}`);
  return {
    swing,
    // `seconds` of idle time; 1 ± swing.
    sample(seconds) {
      let v = 1;
      for (const [hz, amplitude, phase] of parts) v += amplitude * Math.sin(TAU * (hz * seconds + phase));
      return v;
    },
  };
}
