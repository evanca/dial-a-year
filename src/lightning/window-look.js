// How bright the window looks: the sky behind the glass and the rain on it,
// as a multiplier on their colours (1 at rest). Both are unlit materials, so
// the scene sets them from two channels:
//   level  the `window` reaction channel (src/reactions/phone.js): the
//          future sag dims it, lights-out ends it at 15%
//   flash  the room's flash channel (channel.js): lightning, ambient or the
//          future strike
// The flash adds on top of the level instead of scaling with it, so the
// strike flares through the window even while the sag has dimmed it.
//
// LEVEL_CURVE: the tone mapper's toe darkens the dim sky faster than its
// colour multiplier, so the multiplier is level^0.6. Measured in Chrome
// (window region, desktop): a plain 0.15 multiplier left the window at 8%
// of rest, 0.15^0.75 at 12%; 0.15^0.6 ≈ 0.32 aims at 15%.
//
// Lightning is window only: the sky and glass
// carry most of the flare and the `flash` light into the room stays low
// (flash-light.js), so the window region reads as lightning while the
// frame-mean rise stays within 10% (src/reactions/brightness.js).

export const WINDOW_FLARE = 7;
export const LEVEL_CURVE = 0.6;

// At the future strike's peak the sky is at least this much above rest
// (0.7 = 70% brighter), sag included.
export const STRIKE_SKY_MIN = 0.7;

export function windowLook(level = 1, flash = 0) {
  return Math.max(0, level) ** LEVEL_CURVE + WINDOW_FLARE * Math.max(0, flash);
}
