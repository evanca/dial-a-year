// Which recording speaks each voice cue (by copy ID): the voice half of
// the cue registry, src/audio/cues.js, which reads it. The only place voice
// file names live. Paths are relative to public/assets/audio/voice/.
//
// A *slot* is the cue a scene fires (OP_VALID_01, WHISPER_01...). A slot
// with a pool in VOICE_POOLS plays one of its *takes* instead, picked by
// src/audio/takes.js so a later call hears another line; the take's
// caption is in VOICE_TEXT, so the words shown are the words spoken. The
// owner removed the slots' ElevenLabs recordings (2026-11-17), so a slot's
// own file is null and a slot with a pool always plays a take. OP_DIAL_01
// and OP_CALL_01 have no take, so they keep their ElevenLabs recordings
// (ELEVENLABS below). Takes: Gemini TTS (assets/licenses.md).
// The whispers are text only: the owner removed their voice (2026-11-23).
// Their lines rotate through the same memory and show on the room's TV
// (S05) and in the tunnel (S06), never spoken.

// A take: its id, its caption (as the scene shows it) and its file, named
// after the line with `?` `!`, commas and the last period dropped, as the
// owner saved them.
const take = (folder, text, caption = text) => ({
  file: `${folder}/gemini_${text.replace(/[?!,]/g, '').replace(/\.$/, '')}.mp3`,
  text: caption,
});
const op = (text) => take('operator', text, text.toUpperCase());

const TAKES = {
  AIR_COWARD_02: op('Coward.'),
  OP_DIGITS_02: op('Four digits. Count them again.'),
  OP_DIGITS_03: op('A year has four numbers. Try again.'),
  OP_OLD_02: op('Too far back. The line ends there.'),
  OP_OLD_03: op('Nothing answers from that deep.'),
  OP_CURRENT_02: op("That year isn't finished. Wait."),
  OP_CURRENT_03: op('Not yet. It is still alive.'),
  OP_FUTURE_02: op("That year hasn't happened. Don't rush it."),
  OP_FUTURE_03: op("The future doesn't pick up."),
  OP_VALID_02: op('Careful. The past is not empty.'),
  OP_VALID_03: op("Foolish. You'll be heard."),
  OP_VALID_04: op('Dial it. Then live with it.'),
  OP_VALID_05: op("You can't un-dial a year."),
  OP_ABORT_02: op('Run, then. The past will wait.'),
  OP_ABORT_03: op('Wise. But I saw you reach for it.'),
  OP_REPEAT_02: op('Back again. How brave of you.'),
  OP_REPEAT_03: op('You again. I am busy.'),
  OP_REPEAT_04: op('Again? The line is not a toy.'),
  OP_REPEAT_05: op('Still here. Of course you are.'),
  OP_REPEAT_06: op("I've lost count of your calls."),
  OP_WRONG_02: op('Wrong number? No such thing.'),
  OP_WRONG_03: op('You chose. Now you pay for it.'),
  OP_WRONG_04: op('Nobody dials by accident.'),
  // The chosen lines, in the order a first call hears them: "Again" last,
  // so it never answers a first call.
  OP_CHOSEN_05: op('Hold on. It is coming.'),
  OP_CHOSEN_06: op('Your year is picking up.'),
  OP_CHOSEN_07: op('Do not trust what you see.'),
  OP_CHOSEN_08: op('Quiet now. Listen.'),
  OP_CHOSEN_09: op('The line remembers you.'),
  OP_CHOSEN_04: op('The chosen one. Again.'),
  OP_STAY_02: op('Stay. There is more to see.'),
  OP_STAY_03: op('Look closer. It is all still here.'),
  OP_REDIAL_02: op('Another one? You are hungry.'),
  OP_REDIAL_03: op('One year was not enough.'),
  OP_LEAVE_02: op("Go. I'll keep your number."),
  OP_LEAVE_03: op('Leave, then. We are not done.'),
};

// The whispers, one pool for S05's TV and the S06 tunnel: text only, no
// file. The first answers the Operator, so S05's first call shows it.
const WHISPERS = {
  WHISPER_05: 'He is lying. Mostly.',
  WHISPER_06: 'It heard you dial.',
  WHISPER_07: 'Keep the line open.',
  WHISPER_08: 'The year remembers your name.',
  WHISPER_09: 'Say nothing. Just listen.',
  WHISPER_10: "Don't look behind you.",
  WHISPER_11: 'Closer. Come closer.',
  WHISPER_12: 'You were not the first.',
};

const ids = (prefix) => Object.keys(TAKES).filter((id) => id.startsWith(prefix));
export const WHISPER_TAKES = Object.freeze(Object.keys(WHISPERS));
export const CHOSEN_TAKES = Object.freeze(ids('OP_CHOSEN_'));

// The return caller by call number: call 2, call 3, call 4 on.
export const REPEAT_POOLS = Object.freeze([['OP_REPEAT_02'], ['OP_REPEAT_03', 'OP_REPEAT_04'], ['OP_REPEAT_05', 'OP_REPEAT_06']]);
export const repeatPool = (call) => REPEAT_POOLS[Math.min(Math.max(call, 2), 4) - 2];

// The takes each slot may play.
export const VOICE_POOLS = Object.freeze({
  AIR_COWARD_01: ['AIR_COWARD_02'],
  ...Object.fromEntries(['DIGITS', 'OLD', 'CURRENT', 'FUTURE', 'VALID', 'ABORT', 'WRONG', 'STAY', 'REDIAL', 'LEAVE']
    .map((name) => [`OP_${name}_01`, ids(`OP_${name}_`)])),
  OP_REPEAT_01: REPEAT_POOLS.flat(),
  ...Object.fromEntries(['OP_CHOSEN_01', 'OP_CHOSEN_02', 'OP_CHOSEN_03'].map((id) => [id, CHOSEN_TAKES])),
  ...Object.fromEntries(['WHISPER_01', 'WHISPER_02', 'WHISPER_03', 'WHISPER_04'].map((id) => [id, WHISPER_TAKES])),
});

// The two slots with no take keep their ElevenLabs recordings.
const ELEVENLABS = {
  OP_DIAL_01: 'operator/elevenlabs_Dial a year of the past, if you dare.mp3',
  OP_CALL_01: 'operator/elevenlabs_Who is this Only the chosen one can call the past.mp3',
};

// A slot's file is null (removed, see above) unless it is in ELEVENLABS; a
// take's is its recording.
const SLOTS = [
  'AIR_COWARD_01', 'OP_DIAL_01', 'OP_DIGITS_01', 'OP_OLD_01', 'OP_CURRENT_01', 'OP_FUTURE_01', 'OP_ABORT_01',
  'OP_VALID_01', 'OP_CALL_01', 'OP_REPEAT_01', 'OP_WRONG_01', 'OP_CHOSEN_01', 'OP_CHOSEN_02', 'OP_CHOSEN_03',
  'OP_STAY_01', 'OP_REDIAL_01', 'OP_LEAVE_01',
];
export const VOICE_FILES = Object.freeze({
  ...Object.fromEntries(SLOTS.map((id) => [id, ELEVENLABS[id] ?? null])),
  ...Object.fromEntries(Object.entries(TAKES).map(([id, { file }]) => [id, file])),
});
// Each take's words: the Operator's as spoken, the whispers' as shown.
export const VOICE_TEXT = Object.freeze({
  ...Object.fromEntries(Object.entries(TAKES).map(([id, { text }]) => [id, text])),
  ...WHISPERS,
});

// How long each recording plays, in ms (counted from its MP3 frames; a test
// checks this against the files). A scene that says lines in a row starts
// the next one after this, not after the caption's hold, which is shorter
// for some takes.
export const VOICE_MS = Object.freeze({
  OP_DIAL_01: 3291, OP_CALL_01: 4415, AIR_COWARD_02: 1680, OP_DIGITS_02: 4968, OP_DIGITS_03: 5952,
  OP_OLD_02: 6000, OP_OLD_03: 4920, OP_CURRENT_02: 5976, OP_CURRENT_03: 5664, OP_FUTURE_02: 6000,
  OP_FUTURE_03: 4632, OP_VALID_02: 5952, OP_VALID_03: 4560, OP_VALID_04: 4704, OP_VALID_05: 5040,
  OP_ABORT_02: 5976, OP_ABORT_03: 5976, OP_REPEAT_02: 5976, OP_REPEAT_03: 4440, OP_REPEAT_04: 5976,
  OP_REPEAT_05: 5640, OP_REPEAT_06: 4896, OP_WRONG_02: 5640, OP_WRONG_03: 5304, OP_WRONG_04: 5376,
  OP_CHOSEN_05: 4320, OP_CHOSEN_06: 4536, OP_CHOSEN_07: 4128, OP_CHOSEN_08: 4080, OP_CHOSEN_09: 3720,
  OP_CHOSEN_04: 4656, OP_STAY_02: 5424, OP_STAY_03: 6000, OP_REDIAL_02: 5976, OP_REDIAL_03: 5664,
  OP_LEAVE_02: 4320, OP_LEAVE_03: 5376,
});

// The URL of a cue's file under `root` (a folder URL ending in /), with each
// path segment escaped, since the names hold spaces and commas. Null for a
// slot with no file.
export function voiceUrl(id, root) {
  if (!(id in VOICE_FILES)) throw new Error(`voice: no file for cue "${id}"`);
  const file = VOICE_FILES[id];
  return file ? root + file.split('/').map(encodeURIComponent).join('/') : null;
}
