// S04 and S05 beats as cue sequences.
// Pure data, so order and timing are unit-tested. Times are ms from the
// start of each beat. Reduced motion changes how things move, never when
// lines and sounds fire. Spoken cues carry their text and hold as data.
import { VOICE_MS } from '../audio/voice-cues.js';
import { COPY, holdFor } from './copy.js';

export { GUARD_MS } from '../dare/timing.js';

// C05's buttons wait this long for the Operator when no voice plays.
export const QUESTION_MUTED_MS = 3200;
// ...and never longer than this, even if a voice line never reports its end.
export const QUESTION_MAX_MS = 9000;
const LINE_GAP = 600;

// A spoken line: Operator text in the air.
// With a `take` (src/audio/takes.js) the take's words show, held for
// their own length, and `data.voice` names the recording to play. The hold
// is never shorter than the recording, so the next line waits for it.
function spoken(id, at, extra = {}, take = null) {
  const text = take?.text ?? COPY[id];
  const data = { text, duration: Math.max(holdFor(text), VOICE_MS[take?.id] ?? 0), ...extra };
  if ('caption' in extra) data.caption = text;
  if (take) data.voice = take.id;
  return { at, id, essential: true, data };
}

// The same spoken cue with another take's words and recording.
export function withTake(cue, take) {
  const { text, duration, voice, ...extra } = cue.data;
  return spoken(cue.id, cue.at, extra, take);
}

// S04: from the `valid` reaction to C04. The S03 Operator line has
// already announced OP_VALID_01 through its own live region.
export const WARNING_CUES = Object.freeze([
  spoken('OP_VALID_01', 0, { announce: false }),
  { at: 2400, id: 'CALL_STILL' },
  // A short tension bed under the warning, out when the call starts.
  { at: 2400, id: 'music/decision_low_tension' },
  { at: 4200, id: 'CALL_WARNING_OPEN', essential: true },
]);

// "No, I'm scared.": the Operator's parting line, then the dial.
// Escape (BACK) is the same, without the line.
export const SCARED_CUES = Object.freeze([spoken('OP_ABORT_01', 0), { at: 0, id: 'CALL_TO_DIAL', essential: true }]);
export const BACK_CUES = Object.freeze([{ at: 0, id: 'CALL_TO_DIAL', essential: true }]);

// Call setup: 11.5 s from Call the Number to the Operator.
export const RING_TIMES = Object.freeze([4200, 6600, 9000]);
export const CONNECT_CUES = Object.freeze([
  { at: 0, id: 'CALL_CONNECTING', essential: true, data: { text: COPY.TXT_CONNECT_01 } },
  { at: 0, id: 'SFX_LINE_CONNECT_01' },
  { at: 800, id: 'CALL_LIFT', essential: true },
  { at: 800, id: 'SFX_RECEIVER_LIFT_01' },
  { at: 2600, id: 'SFX_DIAL_TONE_01', data: { cut: 1200 } },
  ...RING_TIMES.map((at, i) => ({
    at, id: 'SFX_RING_01', data: { caption: COPY.CAP_RING_02, duration: 1600, cut: i === 2 ? 500 : null },
  })),
  { at: 9500, id: 'SFX_PRE_SILENCE_01' },
  { at: 10000, id: 'CALL_CONNECTED', essential: true },
  { at: 11500, id: 'SFX_STATIC_ENTRY_01' },
  { at: 11500, id: 'CALL_ANSWERED', essential: true },
]);

// The question. Whichever comes first enables the buttons: the end
// of the voice line, QUESTION_MUTED_MS with no voice, or QUESTION_MAX_MS.
export const QUESTION_CUES = Object.freeze([
  { at: 0, id: 'SFX_PICKUP_CLICK_01' },
  // The open line: hiss and an unstable hum, looping.
  { at: 0, id: 'amb/phone_line_hiss' },
  { at: 0, id: 'amb/phone_line_distant_buzz' },
  { at: QUESTION_MUTED_MS, id: 'CALL_QUESTION_MUTED', essential: true },
  { at: QUESTION_MAX_MS, id: 'CALL_QUESTION_READY', essential: true },
]);

// Sorry, wrong number.
export const WRONG_CUES = Object.freeze([
  spoken('OP_WRONG_01', 0),
  { at: 2400, id: 'CALL_SLAM', essential: true },
  { at: 2600, id: 'SFX_DISCONNECT_01' },
  { at: 3000, id: 'CALL_WRONG_OPEN', essential: true },
]);

// The chosen branch moves on by itself once the chuckle has ended and the
// last caption has had its hold (scene.js); CALL_MOVE_ON is the latest it
// waits, for a chuckle that never reports its end. It is later than any
// caption's hold, so it never cuts a caption short.
export const MOVE_ON_MAX_MS = 4000;

// I am the chosen one!: three lines, each for its hold (at least the
// recording's length), 600 ms apart; the whisper's text on the TV 400 ms after; the
// chuckle 1400 ms into it; then on to the stretch once the TV line is read.
// `lines` are { id, take } (the scene picks the takes); a later call
// passes one, so it is shorter and not word for word the first. `whisper`
// is the whisper's take, or false for none.
export const CHOSEN_LINES = Object.freeze(['OP_CHOSEN_01', 'OP_CHOSEN_02', 'OP_CHOSEN_03']);
export function chosenCues({ lines = CHOSEN_LINES.map((id) => ({ id })), whisper = {} } = {}) {
  // The reversed caller motif carries the chosen path to the tunnel.
  const cues = [{ at: 0, id: 'music/caller_strange_waltz_reverse' }];
  let at = 0;
  for (const { id, take } of lines) {
    const cue = spoken(id, at, {}, take);
    cues.push(cue);
    at += cue.data.duration + LINE_GAP;
  }
  at += 400 - LINE_GAP;
  if (whisper) {
    // The whisper is text only, on the room's TV (no voice, no recording).
    // It holds for its reading time; the chuckle comes in under it.
    const text = whisper.take?.text ?? COPY.WHISPER_01;
    cues.push({ at, id: 'SFX_SECOND_VOICE_01' });
    cues.push({ at, id: 'WHISPER_01', essential: true, data: { text, duration: holdFor(text), line: whisper.take?.id ?? null } });
    at += 1400;
  }
  cues.push({ at, id: 'SFX_CHUCKLE_01', data: { caption: COPY.CAP_CHUCKLE_01, duration: 2000 } });
  cues.push({ at: at + MOVE_ON_MAX_MS, id: 'CALL_MOVE_ON', essential: true });
  return Object.freeze(cues);
}
export const CHOSEN_CUES = chosenCues();

// On from the chosen lines: the room stretches (2200 ms), then the tunnel. Reduced
// motion has no stretch, so it hands over after a short beat.
export const continueCues = (reduced) => Object.freeze([
  { at: 0, id: 'CALL_STRETCH', essential: true },
  { at: 0, id: 'sfx/phone_cord_tension' },
  { at: reduced ? 300 : 2200, id: 'CALL_HANDOFF', essential: true },
]);
