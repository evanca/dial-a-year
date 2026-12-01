import { pickCues } from '../../audio/cues.js';
import { ITEM_REACTIONS, variantsOf } from './reactions.js';

// The sound cues the room items fire, from the one registry. Foley
// and ambience only, like the haunts: never the stingers bus.
export const ITEM_CUE_IDS = Object.freeze([
  ...new Set(Object.values(ITEM_REACTIONS).flatMap((r) => variantsOf(r).flatMap(([, v]) => (v.cues ?? []).map((c) => c.id)))),
]);

export const ITEM_CUES = pickCues(ITEM_CUE_IDS);
