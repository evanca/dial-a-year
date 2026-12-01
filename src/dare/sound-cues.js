// S02's sound cues, picked from the cue
// registry (src/audio/cues.js). The tension bed, the smoke dissolve and the
// mocking laugh ride the dare's timelines (timing.js) under their own IDs;
// the bed is a stand-in until its own file exists.
import { pickCues } from '../audio/cues.js';

export const DARE_SOUNDS = pickCues(['horror/smoke_dialog_dissolve', 'amb/near_silent_tension', 'horror/mock_laugh']);
