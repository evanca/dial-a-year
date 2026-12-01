import { EASE } from '../../motion/easing.js';
import { envelope } from '../envelope.js';

// 5. The hand on the window (rebuilt from the owner's
// picture). A tall hooded figure looms up behind the glass and its large,
// pale, bony hand comes out of the dark and presses flat on the pane,
// fingers spread, a cold glow at the fingertips, breath fogging round it and
// drips running down. The fingers drag a little down the glass (the squeak),
// then the hand slides away, the figure fades, and a fogged print is left
// that fades too. Rain keeps running over it all.
//
// Gentle: the same, at 60%. Reduced motion: the figure and the pressed hand
// held still, fading in, holding and fading out; no drag, no slide.

// Moments, in ms: [from, to] for each part of the pose.
const FIGURE_IN = [0, 1800];
const FIGURE_OUT = [4800, 6400];
const PRESS = [400, 2000];
const GLOW = [900, 2200];
const DRIP = [1800, 4800];
const DRAG = [2600, 3800];
const AWAY = [4600, 5800];
const PRINT_IN = [4400, 5000];
const PRINT_OUT = [5800, 8200];
const DURATION = PRINT_OUT[1];
// Reduced motion.
const FADE = 800;
const STILL_HOLD = 2600;
const STILL_OUT = 1200;
const SQUEAK = 'sfx/glass_finger_squeak';

const ramp = (t, [from, to]) => EASE.inOut(Math.min(1, Math.max(0, (t - from) / (to - from))));

export const handprint = {
  id: 'handprint',
  trigger: 'idle',
  states: ['PHONE_READY'],
  tiers: ['high', 'low'],
  plan({ gentle, reduced }) {
    const strength = gentle ? 0.6 : 1;
    if (reduced) {
      return { variant: 'still', duration: FADE + STILL_HOLD + STILL_OUT, peak: FADE + STILL_HOLD / 2, strength, cues: [{ at: FADE, id: SQUEAK }] };
    }
    // Peak: the figure close, the hand pressed flat and glowing, the fingers
    // starting to drag.
    return { variant: 'press', duration: DURATION, peak: 3000, strength, cues: [{ at: DRAG[0], id: SQUEAK }] };
  },
  // The binding's pose (scene/haunts/bind-handprint.js), each 0 … 1, and
  // `opacity`: how much of it shows, 0 at rest.
  pose(t, plan, level = 1) {
    const k = plan.strength * level;
    if (plan.variant === 'still') {
      const gain = envelope(t, FADE, STILL_HOLD, STILL_OUT) * k;
      return { opacity: gain, gain, figure: 1, press: 1, drag: 0, away: 0, print: 0, glow: 1, drip: 0.6 };
    }
    const press = ramp(t, PRESS);
    const away = ramp(t, AWAY);
    const print = ramp(t, PRINT_IN) * (1 - ramp(t, PRINT_OUT));
    const figure = ramp(t, FIGURE_IN) * (1 - ramp(t, FIGURE_OUT));
    return {
      opacity: Math.max(figure, press * (1 - away), print) * k,
      gain: k,
      figure,
      press,
      drag: ramp(t, DRAG),
      away,
      print,
      glow: ramp(t, GLOW),
      drip: ramp(t, DRIP),
    };
  },
};
