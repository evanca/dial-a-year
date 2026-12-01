// The one sound-cue registry: every cue ID the game fires, the file
// that sounds it (relative to public/assets/audio/) and its place in the mix.
// Scene cue maps pick from here, so a cue is defined once. `file: null`
// marks a cue that is wired and fires on time but has no fitting file yet:
// it stays silent. `standIn: true` marks a cue sounded by another file
// until its own exists (STAND_INS).
//
// An entry is { bus, file, gain, loop?, fadeIn?, fadeOut?, duration?, rate?, duck? }:
//   bus       one of the director's layers (mix.js BUSES)
//   file      a path, a pool of paths (played in turn), or null
//   gain      the sound's own level on its bus, 0–1, kept low
//   fadeIn    ms to rise from silence (loops); fadeOut ms to leave (music)
//   duration  ms: a long file is faded out and stopped here
//   rate      playback rate on the director (0.5: an octave down, half speed)
//   duck      a mix duck (ducks.js): a loop holds it while it plays; a cue
//             with a duck and no file is that duck alone, never a file
import { BUSES, mixLevels } from './mix.js';
import { VOICE_FILES, VOICE_POOLS } from './voice-cues.js';

const fx = (bus, file, gain, extra = {}) => Object.freeze({ bus, file, gain, ...extra });
const foley = (file, gain, extra) => fx('foley', file, gain, extra);
const sting = (file, gain, extra) => fx('stingers', file, gain, extra);
const amb = (file, gain, extra) => fx('ambience', file, gain, { loop: true, ...extra });
// Music beds loop, rise over 3 s and leave over 2 s.
const music = (file, gain) => fx('music', `music/${file}`, gain, { loop: true, fadeIn: 3000, fadeOut: 2000 });
const clicks = [1, 2, 3, 4].map((n) => `sfx/freesound_dial-return-click-0${n}.ogg`);
const CONNECTION_CLICK = 'sfx/kenney_phone-connection-click.ogg';
const WHOOSH = 'horror/suno_supernatural-whoosh.ogg';
const LINE_HISS = 'horror/elevenlabs_phone-line-hiss.ogg';

// Stand-ins: cues whose real sound does not exist yet, sounded by a
// file already in the repo, reshaped with the cue's own options (`rate` is
// the director's playback rate). `standIn: true` and the `note` (what the
// real sound should be) mark each as still needing its own file; the
// owner judges them by ear. Kept apart from SFX so a real file replaces a
// line here without touching the rest.
const standIn = (entry, note) => Object.freeze({ ...entry, standIn: true, note });
const STAND_INS = {
  // S01 room tone: the window rain an octave down, a dark air wash under it.
  'amb/room_air_and_dust': standIn(
    amb('ambience/freesound_window-rain-loop.ogg', 0.25, { fadeIn: 1500, rate: 0.5 }),
    'target: a quiet enclosed room tone, seamless 30–60 s loop',
  ),
  // S01: 30 dB under the ambience bed.
  'sfx/phone_receiver_settle': standIn(
    foley('sfx/kenney_phone-receiver-hangup-soft.ogg', 0.03),
    'target: the Bakelite receiver shifting on its cradle',
  ),
  // S02 tension bed: the S04 tension cue, half speed and low on the ambience
  // bus. The room ambience ducks 4 dB under it; the bed is
  // on that bus too, so its gain is 4 dB up and it still sounds at 0.25.
  'amb/near_silent_tension': standIn(
    amb('music/suno_warning-tension.ogg', 0.4, {
      fadeIn: 1500, rate: 0.5, duck: Object.freeze({ buses: Object.freeze({ ambience: -4 }), attack: 1500, release: 1200 }),
    }),
    'target: a thin tonal bed building anticipation, seamless 20–40 s loop',
  ),
  // 2026: a heavy relay drop, the switch an octave down.
  SFX_HUM_CUT_01: standIn(
    sting('sfx/kenney_switch_001.ogg', 0.35, { rate: 0.5 }),
    'target: horror/current_year_hum_dropout, the room hum dying out',
  ),
  // Room items (src/reactions/items/): foley, under the room bed.
  'sfx/pumpkin_candle_flare': standIn(
    foley(WHOOSH, 0.15, { rate: 1.5, duration: 1500 }),
    'target: a candle inside the pumpkin sputtering and flaring, about 1.5 s',
  ),
  'sfx/lava_wax_sink': standIn(
    foley('ambience/elevenlabs_room-electrical-hum.ogg', 0.2, { rate: 0.5, duration: 2500 }),
    'target: a low, wet sinking groan from the lava lamp, about 2.5 s',
  ),
  'sfx/curtain_rustle': standIn(
    foley('sfx/kenney_paper-card-movement.ogg', 0.2, { rate: 0.6 }),
    'target: heavy curtain cloth brushed from behind, under 1 s',
  ),
  'sfx/candy_rattle': standIn(
    foley('horror/elevenlabs_phone-rattle.ogg', 0.12, { rate: 2, duration: 700 }),
    'target: wrapped sweets rattling in a bowl, then one rolling across wood, about 1.5 s',
  ),
};

const SFX = {
  // S01 room
  'amb/room_low_electrical_hum': amb('ambience/elevenlabs_room-electrical-hum.ogg', 0.4, { fadeIn: 2000 }),
  'amb/window_rain_distant': amb('ambience/freesound_window-rain-loop.ogg', 0.35, { fadeIn: 2000 }),
  'music/entrance_dread': music('suno_entering-the-room.ogg', 0.3),
  'sfx/lamp_low_flicker': foley('sfx/elevenlabs_lamp-electrical-crackle.ogg', 0.3),
  'amb/old_house_wood_creaks': foley('sfx/kenney_creak1.ogg', 0.25),
  'sfx/note_pin_creak': foley('sfx/kenney_pin-press.ogg', 0.2),

  // S02 dare
  'horror/smoke_dialog_dissolve': sting(WHOOSH, 0.4, { duration: 3000 }),
  'horror/mock_laugh': sting('horror/elevenlabs_mocking-laugh.ogg', 0.5),

  // S03 dial and the year reactions (src/reactions/phone.js)
  'sfx/dial_rotate_drag': foley('sfx/freesound_dial-rotate-drag.ogg', 0.3),
  'sfx/dial_release_spring': foley('sfx/freesound_dial-release-spring.ogg', 0.35),
  'sfx/dial_return_click': foley(clicks, 0.3),
  'sfx/dial_return_stop': foley('sfx/freesound_dial-return-stop.ogg', 0.45),
  SFX_SCREECH_01: sting('horror/elevenlabs_receiver-screech.ogg', 0.35),
  SFX_BOOM_01: sting('horror/suno_low-horror-impact.ogg', 0.4, { duration: 3000 }),
  SFX_CLICK_01: foley(CONNECTION_CLICK, 0.4),
  SFX_THUNDER_01: sting('horror/elevenlabs_thunder-burst.ogg', 0.4),
  // Ambient lightning's thunder (src/lightning/): the same burst, far off,
  // on the ambience bed (0.5 × 0.3, about 7 dB under the reaction's).
  'amb/storm_distant_rumble': fx('ambience', 'horror/elevenlabs_thunder-burst.ogg', 0.3),
  SFX_TICK_01: foley(clicks[3], 0.4),
  SFX_HISS_01: sting(LINE_HISS, 0.35),
  SFX_RATTLE_01: sting('horror/elevenlabs_phone-rattle.ogg', 0.4),
  SFX_PAPER_TEAR_01: foley('sfx/elevenlabs_paper-tear.ogg', 0.4),
  SFX_PAPER_LAND_01: foley('sfx/kenney_paper-land-on-desk.ogg', 0.4),
  SFX_SLAM_01: foley('sfx/kenney_phone-receiver-hangup-hard.ogg', 0.5),
  SFX_LIGHT_OFF_01: foley('sfx/kenney_switch_001.ogg', 0.3),

  // S04–S05 call
  SFX_HEARTBEAT_01: sting('horror/elevenlabs_warning-heartbeat.ogg', 0.45, { loop: true }),
  'music/decision_low_tension': music('suno_warning-tension.ogg', 0.35),
  SFX_LINE_CONNECT_01: foley(CONNECTION_CLICK, 0.4),
  SFX_RECEIVER_LIFT_01: foley('sfx/kenney_phone-receiver-lift.ogg', 0.5),
  SFX_DIAL_TONE_01: foley('sfx/elevenlabs_phone-dial-tone.ogg', 0.3),
  // The 6 s ringback holds one ring per cue; rings are 2.4 s apart.
  SFX_RING_01: foley('sfx/elevenlabs_phone-ringback.ogg', 0.4, { duration: 2000 }),
  // The near-silence before the Operator answers
  // (`horror/answer_pre_silence`): a mix duck by design, never a file.
  // Room ambience to −30 dB over 300 ms, held through the question,
  // back over 1500 ms. src/call/sound.js nearSilence().
  SFX_PRE_SILENCE_01: fx('ambience', null, 0, {
    duck: Object.freeze({ buses: Object.freeze({ ambience: -30 }), attack: 300, release: 1500 }),
  }),
  SFX_STATIC_ENTRY_01: sting(LINE_HISS, 0.35),
  SFX_PICKUP_CLICK_01: foley(CONNECTION_CLICK, 0.4),
  'amb/phone_line_hiss': amb('ambience/elevenlabs_phone-line-hiss-loop.ogg', 0.25),
  'amb/phone_line_distant_buzz': amb('ambience/elevenlabs_phone-line-distant-buzz.ogg', 0.2),
  SFX_DISCONNECT_01: foley(CONNECTION_CLICK, 0.35),
  SFX_SECOND_VOICE_01: sting(WHOOSH, 0.3, { duration: 2500 }),
  SFX_CHUCKLE_01: sting('horror/elevenlabs_operator-chuckle.ogg', 0.5),
  'music/caller_strange_waltz_reverse': music('suno_reversed-caller-motif.ogg', 0.35),
  'sfx/phone_cord_tension': foley('sfx/elevenlabs_phone-cord-tension.ogg', 0.35),

  // S06 tunnel: played by the tunnel, listed so its file has one home.
  'music/time_tunnel_retro_cosmic': music('suno_retro-cosmic-tunnel.ogg', 0.5),

  // S07 corkboard and the artifact panel
  'music/year_board_ambient': music('suno_corkboard-ambient.mp3', 0.3),
  'sfx/paper_card_lift': foley('sfx/kenney_paper-card-movement.ogg', 0.35),
  'sfx/paper_card_close': foley('sfx/kenney_paper-card-movement.ogg', 0.3),
  'sfx/paper_page_flip': foley(['sfx/kenney_paper-page-flip.ogg', 'sfx/freesound_paper-page-turn.ogg'], 0.35),

  // S09 exit
  SFX_HANGUP_01: foley('sfx/kenney_phone-receiver-hangup-soft.ogg', 0.45),
  SFX_RING_FINAL_01: foley('sfx/elevenlabs_phone-final-ring.ogg', 0.35),

  // Haunting details in the room (src/haunts/): foley and ambience
  // only, under the room bed, never the stingers bus.
  // The crawling hand's fingertips on the wood, one per step. No file yet.
  'sfx/desk_nail_tick': foley(null, 0.08),
  // SFX_HISS_01's file, faint, on the ambience bus.
  'sfx/crt_static_swell': fx('ambience', LINE_HISS, 0.15),
  'sfx/glass_finger_squeak': foley(null, 0.1),
  'sfx/lava_lamp_gloop': foley(null, 0.15),
  // Room idle: a click that sounds too close. Foley, not a stinger.
  'horror/phone_ominous_click': foley(null, 0.2),

  // Room items: the others reuse the haunts' and S01's cues above.
  'sfx/book_slide': foley('sfx/kenney_bookplace1.ogg', 0.25),
};

// A voice slot with no file of its own (voice-cues.js) is null here too.
const VOICE = Object.fromEntries(Object.entries(VOICE_FILES).map(([id, file]) => [id, fx('voice', file && `voice/${file}`, 1)]));

export const CUES = Object.freeze({ ...SFX, ...STAND_INS, ...VOICE });

function cue(id) {
  const entry = CUES[id];
  if (!entry) throw new Error(`audio: unknown sound cue "${id}"`);
  return entry;
}

// Every file a cue can play (a pool gives several).
export const cueFiles = (id) => [cue(id).file].flat().filter(Boolean);

// The file for the `n`th play of a cue (pools go round), or null.
export function cueFile(id, n = 0) {
  const files = cueFiles(id);
  return files.length ? files[n % files.length] : null;
}

// Its URL under `root` (a folder URL ending in /), each segment escaped,
// since the names hold spaces and commas. Null when the cue has no file.
export function cueUrl(id, root, n = 0) {
  const file = cueFile(id, n);
  return file ? root + file.split('/').map(encodeURIComponent).join('/') : null;
}

// The scene maps: the entries for `ids`, in that order.
export const pickCues = (ids) => Object.freeze(Object.fromEntries(ids.map((id) => [id, cue(id)])));

// The cues still waiting for a file (a duck alone never has one, and a
// voice slot with a pool always plays one of its takes).
export const missingCues = () => Object.keys(CUES).filter((id) => !cueFile(id) && !CUES[id].duck && !VOICE_POOLS[id]);

// The cues sounded by a stand-in, still waiting for their own file.
export const standInCues = () => Object.keys(CUES).filter((id) => CUES[id].standIn);

// The level a media element plays a cue at: the player's volume (0 with
// sound off), its layer's gain (Gentle lowers stingers) and its own gain.
// The director mixes Web Audio cues itself; this is for <audio> players.
export function cueLevel(id, { soundOn = true, intensity = 'standard', volume = 1 } = {}) {
  const { bus, gain } = cue(id);
  if (!BUSES.includes(bus)) throw new Error(`audio: cue "${id}" on unknown bus "${bus}"`);
  const levels = mixLevels({ active: new Set(), volume, soundOn, intensity });
  return levels.master * levels.buses[bus] * gain;
}
