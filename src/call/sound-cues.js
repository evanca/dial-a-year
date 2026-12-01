// The S04/S05 effect and music cues, with their files (relative to the audio
// folder public/assets/audio/) read from the cue registry, src/audio/cues.js.
// Voice lines map in src/audio/voice-cues.js. `null` means the cue is wired
// but has no file yet: it stays silent and everything else runs on time.
import { cueFile, cueUrl } from '../audio/cues.js';
import { VOICE_FILES } from '../audio/voice-cues.js';

const IDS = [
  'SFX_HEARTBEAT_01', 'music/decision_low_tension', 'SFX_LINE_CONNECT_01', 'SFX_RECEIVER_LIFT_01', 'SFX_DIAL_TONE_01',
  'SFX_RING_01', 'SFX_PRE_SILENCE_01', 'SFX_STATIC_ENTRY_01', 'SFX_PICKUP_CLICK_01', 'amb/phone_line_hiss',
  'amb/phone_line_distant_buzz', 'SFX_DISCONNECT_01', 'SFX_SECOND_VOICE_01', 'SFX_CHUCKLE_01',
  'music/caller_strange_waltz_reverse', 'sfx/phone_cord_tension',
];

export const CALL_SFX_FILES = Object.freeze(Object.fromEntries(IDS.map((id) => [id, cueFile(id)])));

// The URL of a cue's file under `root` (the audio folder, ending in /), or
// null when it has none yet. Voice cues live under voice/.
export function callSoundUrl(id, root) {
  if (!(id in VOICE_FILES) && !(id in CALL_SFX_FILES)) throw new Error(`call: unknown sound cue "${id}"`);
  return cueUrl(id, root);
}
