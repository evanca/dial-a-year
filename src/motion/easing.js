// Easing presets. Each maps t in [0, 1] to progress in [0, 1].
// Presets that start with zero speed (`dolly`, `inOut`) keep a retargeted
// tween free of speed jumps; see tween.js.

export const EASE = Object.freeze({
  linear: (t) => t,
  // Slow camera dolly: gentle start, long settle (smootherstep).
  dolly: (t) => t * t * t * (t * (t * 6 - 15) + 10),
  inOut: (t) => 0.5 - Math.cos(Math.PI * t) / 2,
  // Settles quickly, for small UI and object reactions.
  out: (t) => 1 - (1 - t) ** 3,
  // Builds up slowly, for dread beats such as the room stretching inward.
  in: (t) => t ** 3,
});

export function easingFor(name) {
  const ease = EASE[name];
  if (!ease) throw new Error(`Unknown easing "${name}"`);
  return ease;
}
