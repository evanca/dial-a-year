// S01's ambience and one-shots: the shared cue player (src/audio/
// cue-player.js) with S01's cues. Loops keep running into S02–S05;
// quiet() takes them down for the title card.
import { createCuePlayer } from '../audio/cue-player.js';
import { ENTRANCE_SOUNDS } from './sound-cues.js';

export function createEntranceSound({ director, root, fetch = globalThis.fetch, cues = ENTRANCE_SOUNDS }) {
  return createCuePlayer({ director, root, fetch, cues });
}
