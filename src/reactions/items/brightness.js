import { ITEM_CHANNELS } from './channels.js';
import { FRAME_RISE_LIMIT } from '../brightness.js';

// How much brighter than rest the room items' reactions can make the frame,
// as an upper bound on the frame-mean luminance rise, in the model of
// ../brightness.js and against its limit (10%).
// Desktop room view, where every item is in frame.
//
// Only three channels add light; every other one dims, moves or tints, so
// it counts as 0.
//   pumpkinGlow  the desk jack-o'-lantern is one of the room's brightest
//                lights, and bloom spreads it. Measured in Chrome (high tier,
//                1280 × 800): glow 1.35 with the wider grin, +7.7% of the
//                frame's mean relative luminance. The grin's carved area is
//                about GRIN_AREA larger, so the rise is modelled as
//                weight × (glow × (1 + GRIN_AREA × grin) − 1): 7.5% per unit
//                fits the measurement; 0.1 keeps a margin.
//   tvGlow       the TV screen. Measured: glow 1.56, +0.2% (0.6% per unit);
//                doubled.
//   handprint    the fogged print of the handprint haunt's hand on the
//                glass. Measured in Chrome (high tier, 1280 × 800):
//                the print at full strength, with the figure still fading,
//                +1.1%; 1.2% per unit keeps a margin.
//
// tvShape (the TV haunt's creature) darkens inside the shape and
// brightens the static around it, which on balance adds no light: measured
// in Chrome (flashes.mjs method, low tier, 1024 × 640) at the reaction's
// shape peak, glow 1.9 with the shape at 1.15, the frame rose +1.0%,
// under tvGlow's own bound for that glow (1.1%). So it counts as 0.
export { FRAME_RISE_LIMIT };

export const ITEM_WEIGHTS = Object.freeze({
  pumpkinGlow: 0.1,
  tvGlow: 0.012,
  handprint: 0.012,
});
export const GRIN_AREA = 0.5;

const at = (values, name) => values[name] ?? ITEM_CHANNELS[name];

// values: channel → value (missing channels are at rest). Only rises count.
export function itemFrameRise(values) {
  // The scene shows the wider grin from 0.5 on (room/react/bind-glow.js).
  const grin = at(values, 'pumpkinGrin') >= 0.5 ? 1 : 0;
  const pumpkin = at(values, 'pumpkinGlow') * (1 + GRIN_AREA * grin);
  return ITEM_WEIGHTS.pumpkinGlow * Math.max(0, pumpkin - 1)
    + ITEM_WEIGHTS.tvGlow * Math.max(0, at(values, 'tvGlow') - 1)
    + ITEM_WEIGHTS.handprint * Math.max(0, at(values, 'handprint'));
}
