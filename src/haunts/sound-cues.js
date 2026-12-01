import { pickCues } from '../audio/cues.js';
import { EFFECTS } from './effects/index.js';

// The sound cues the haunting details fire, from the one registry.
// Foley and ambience only, under the room bed: never the stingers bus.
// Most have no file yet and stay silent.
export const HAUNT_CUE_IDS = Object.freeze([
  ...new Set(
    EFFECTS.flatMap((effect) => [false, true].flatMap((gentle) => [false, true].map((reduced) => effect.plan({ gentle, reduced }))))
      .filter(Boolean)
      .flatMap((plan) => plan.cues.map((cue) => cue.id)),
  ),
]);

export const HAUNT_CUES = pickCues(HAUNT_CUE_IDS);
