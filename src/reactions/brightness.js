import { CHANNELS } from './phone.js';

// How much brighter than the room at rest a reaction can make the frame: a
// numeric upper bound on the frame-mean luminance rise, so tests check every
// moment of every year reaction against the 10% limit,
// not just the frames someone screenshotted.
// The room view on a laptop and on a portrait phone (window in frame on
// both), each with the flash src/scene/flash-light.js fits to its screen.
//
// Only channels that add light have a weight; each is the rise per unit
// change from rest:
//   lightning  measured in Chrome (mean linear luminance of the laptop
//              1280×800 screenshot, the mansion picture behind the glass)
//              with the window-heavy flash of src/lightning/window-look.js
//              as src/scene/flash-light.js fits it to the screen: the
//              ambient strike, 0.13 → laptop +8.3% (0.64 per unit),
//              390×844 phone +8.9% (0.685 per unit); the glow, 0.08 →
//              laptop +5.2% (0.65 per unit; the phone's glow is not
//              measured). 0.69 per unit is over both screens.
//   rim, crimson  the before-1940 crimson light. Not measured yet (headless
//              Chrome times out on this host): estimated from the lights'
//              intensity, colour and falloff against the flash, then
//              doubled. The estimate is under 1% for the whole reaction.
//   chill      its colours are no brighter than the ones it replaces: 0.
// Dimming channels (lamp, dialGlow, noteLight, window, practicals) count
// as 0: the year reactions only lower them (tested), and leaving the
// darkening out keeps the sum an upper bound.
export const FRAME_RISE_LIMIT = 0.1;

export const FRAME_WEIGHTS = Object.freeze({
  lightning: 0.69,
  rim: 0.004,
  crimson: 0.014,
  chill: 0,
});

// values: channel → value (missing channels are at rest).
export function frameRise(values) {
  let rise = 0;
  for (const [name, weight] of Object.entries(FRAME_WEIGHTS)) {
    rise += weight * ((values[name] ?? CHANNELS[name]) - CHANNELS[name]);
  }
  return rise;
}
