import { createCuePlayer } from '../audio/cue-player.js';
import { pickCues } from '../audio/cues.js';
import { createVoice } from '../audio/voice.js';
import { VOICE_POOLS } from '../audio/voice-cues.js';

// The room's own sounds on the page's audio director: the dial's drag and
// spring release, its ratchet click per pulse (four takes in turn) and its
// stop at the finger stop, the year reactions'
// cues (src/reactions/phone.js) and the dial's Operator lines. Files and
// levels come from the cue registry (src/audio/cues.js); a cue with no file
// is silent. Nothing sounds before the director is unlocked by a gesture,
// and mute takes the director's master to 0.
// Reaction cues the call plays itself (the receiver lift) are not here.
export const ROOM_CUES = pickCues([
  'sfx/dial_rotate_drag', 'sfx/dial_release_spring', 'sfx/dial_return_click', 'sfx/dial_return_stop',
  'SFX_SCREECH_01', 'SFX_BOOM_01', 'SFX_HUM_CUT_01', 'SFX_CLICK_01', 'SFX_THUNDER_01', 'SFX_TICK_01', 'SFX_HISS_01',
  'SFX_RATTLE_01', 'SFX_PAPER_TEAR_01', 'SFX_PAPER_LAND_01', 'SFX_SLAM_01', 'SFX_LIGHT_OFF_01',
]);
// The dial's rejection lines (src/dial/year.js): every take of each slot;
// OP_VALID_01 is the call's.
export const DIAL_VOICES = Object.freeze(['OP_DIGITS_01', 'OP_OLD_01', 'OP_CURRENT_01', 'OP_FUTURE_01'].flatMap((id) => VOICE_POOLS[id] ?? [id]));

export function createRatchetSound({ director, root, fetch = globalThis.fetch }) {
  const cues = createCuePlayer({ director, root, cues: ROOM_CUES, fetch });
  const voice = createVoice({ director, root: `${root}voice/`, fetch });
  cues.preload();
  voice.preload(DIAL_VOICES);
  return {
    // A finger takes a hole and drags the wheel; it lets go.
    grab: () => cues.play('sfx/dial_rotate_drag'),
    release: () => cues.play('sfx/dial_release_spring'),
    pulse: () => cues.play('sfx/dial_return_click'),
    stop: () => cues.play('sfx/dial_return_stop'),
    // A reaction cue; IDs this player does not know are left to others.
    cue(id) {
      if (cues.has(id)) cues.play(id);
    },
    // A dial line, one at a time: a new one cuts the last.
    line(id) {
      if (DIAL_VOICES.includes(id)) voice.say(id);
    },
  };
}
