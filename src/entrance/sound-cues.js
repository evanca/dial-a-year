// S01's sound cues, keyed by the cue
// IDs. Files, buses and levels live in the cue registry, src/audio/cues.js;
// a cue with no file is wired on the timeline and silent.
import { pickCues } from '../audio/cues.js';

// The room's music bed (`music/entrance_dread`): room and dare,
// then it fades out once the phone takes over, when S03's dial is ready.
export const ENTRANCE_MUSIC = 'music/entrance_dread';
export const MUSIC_ENDS_AT = 'PHONE_READY';

export const ENTRANCE_SOUNDS = pickCues([
  'amb/room_low_electrical_hum',
  'amb/window_rain_distant',
  'amb/room_air_and_dust',
  ENTRANCE_MUSIC,
  'sfx/lamp_low_flicker',
  'amb/old_house_wood_creaks',
  'sfx/phone_receiver_settle',
  'sfx/note_pin_creak',
]);
