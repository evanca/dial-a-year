// Which file sounds each S09 cue, relative to the audio folder
// public/assets/audio/, read from the cue registry (src/audio/cues.js).
// `null` means the cue is wired but has no file yet: it stays silent
// and everything else runs on time.
import { cueFile, cueUrl } from '../audio/cues.js';
import { VOICE_POOLS } from '../audio/voice-cues.js';

// The three lines are slots: each plays one of its takes.
export const EXIT_LINES = Object.freeze(['OP_STAY_01', 'OP_REDIAL_01', 'OP_LEAVE_01']);
const IDS = [...EXIT_LINES, ...EXIT_LINES.flatMap((id) => VOICE_POOLS[id] ?? []), 'SFX_HANGUP_01', 'SFX_DISCONNECT_01', 'SFX_RING_FINAL_01'];

export const EXIT_SOUND_FILES = Object.freeze(Object.fromEntries(IDS.map((id) => [id, cueFile(id)])));

// The URL of a cue's file under `root` (a folder URL ending in /), each path
// segment escaped, since the names hold spaces. Null when there is no file.
export function exitSoundUrl(id, root) {
  if (!(id in EXIT_SOUND_FILES)) throw new Error(`exit: unknown sound cue "${id}"`);
  return cueUrl(id, root);
}
