import { envelope } from '../envelope.js';

// 6. The lava lamp makes a face. The wax gathers into a
// screaming face (sprite frames 3 to 5), holds the scream, then melts back
// with drips (frames 6 and 7) into the calm lamp. The movement is the
// effect, so reduced motion skips it.

const GATHER = 1800;
const HOLD = 800;
const PART = 2000;
const GLOOP = 'sfx/lava_lamp_gloop';
// The stage the scene draws (lava-drift.js): 0 calm, 1…5 the frames,
// 6 calm again. The scream is stage 3.
const SCREAM = 3;
const CALM = 6;

export const lavaFace = {
  id: 'lava-face',
  trigger: 'idle',
  states: ['PHONE_READY'],
  tiers: ['high', 'low'],
  plan({ gentle, reduced }) {
    if (reduced) return null;
    // Gentle: a fainter face, the calm wax still showing through.
    return { duration: GATHER + HOLD + PART, peak: GATHER + HOLD / 2, strength: gentle ? 0.6 : 1, cues: [{ at: GATHER, id: GLOOP }] };
  },
  // face: 0 calm … 1 the face formed. stage: where in the frames.
  // strength: how far the face shows, faded by the scheduler's level.
  pose(t, plan, level = 1) {
    const strength = plan.strength * level;
    return { face: envelope(t, GATHER, HOLD, PART) * strength, stage: stageAt(t), strength };
  },
};

function stageAt(t) {
  if (t <= 0) return 0;
  if (t < GATHER) return (SCREAM * t) / GATHER;
  if (t < GATHER + HOLD) return SCREAM;
  return Math.min(CALM, SCREAM + ((CALM - SCREAM) * (t - GATHER - HOLD)) / PART);
}
