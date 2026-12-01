import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COPY, holdFor } from '../../src/call/copy.js';
import { VOICE_MS, VOICE_TEXT } from '../../src/audio/voice-cues.js';
import { CHOSEN_CUES, CONNECT_CUES, chosenCues, continueCues, MOVE_ON_MAX_MS, WARNING_CUES, WRONG_CUES } from '../../src/call/timing.js';

const when = (cues, id) => cues.filter((c) => c.id === id).map((c) => c.at);

test('S04: the Operator at once, the room stills at 2400 under the tension bed, C04 at 4200', () => {
  assert.deepEqual(WARNING_CUES.map((c) => [c.at, c.id]), [
    [0, 'OP_VALID_01'], [2400, 'CALL_STILL'], [2400, 'music/decision_low_tension'], [4200, 'CALL_WARNING_OPEN'],
  ]);
  assert.equal(WARNING_CUES[0].data.duration, holdFor(COPY.OP_VALID_01));
});

test('call setup: lift at 800, rings at 4200, 6600 and 9000 (the third cut at 500 ms), answer at 11 500', () => {
  assert.deepEqual(when(CONNECT_CUES, 'CALL_LIFT'), [800]);
  assert.deepEqual(when(CONNECT_CUES, 'SFX_RING_01'), [4200, 6600, 9000]);
  assert.deepEqual(CONNECT_CUES.filter((c) => c.id === 'SFX_RING_01').map((c) => c.data.cut), [null, null, 500]);
  assert.deepEqual(when(CONNECT_CUES, 'CALL_CONNECTED'), [10000]);
  assert.deepEqual(when(CONNECT_CUES, 'CALL_ANSWERED'), [11500]);
  assert.equal(Math.max(...CONNECT_CUES.map((c) => c.at)), 11500);
});

test('wrong number: line, slam at 2400, card at 3000', () => {
  assert.deepEqual(WRONG_CUES.filter((c) => c.essential).map((c) => [c.at, c.id]), [[0, 'OP_WRONG_01'], [2400, 'CALL_SLAM'], [3000, 'CALL_WRONG_OPEN']]);
});

test('chosen: each line for its hold, 600 ms apart; whisper 400 ms after; chuckle +1400; the latest move-on after it', () => {
  const lines = ['OP_CHOSEN_01', 'OP_CHOSEN_02', 'OP_CHOSEN_03'].map((id) => CHOSEN_CUES.find((c) => c.id === id));
  for (let i = 1; i < lines.length; i += 1) assert.equal(lines[i].at, lines[i - 1].at + holdFor(COPY[lines[i - 1].id]) + 600);
  const whisper = when(CHOSEN_CUES, 'WHISPER_01')[0];
  assert.equal(whisper, lines[2].at + holdFor(COPY.OP_CHOSEN_03) + 400);
  assert.deepEqual(when(CHOSEN_CUES, 'SFX_CHUCKLE_01'), [whisper + 1400]);
  assert.deepEqual(when(CHOSEN_CUES, 'CALL_MOVE_ON'), [whisper + 1400 + MOVE_ON_MAX_MS]);
  assert.ok(!CHOSEN_CUES.some((c) => c.id === 'WHISPER_02'));
  assert.ok(!CHOSEN_CUES.some((c) => c.id === 'CALL_HANDOFF'), 'the hand-off waits for the stretch');
});

test('the move-on cap never cuts a caption short', () => {
  const chuckle = CHOSEN_CUES.find((c) => c.id === 'SFX_CHUCKLE_01');
  const whisper = CHOSEN_CUES.find((c) => c.id === 'WHISPER_01');
  const cap = when(CHOSEN_CUES, 'CALL_MOVE_ON')[0];
  assert.ok(cap >= chuckle.at + chuckle.data.duration);
  assert.ok(cap >= whisper.at + whisper.data.duration);
});

test('moving on hands off after the 2200 ms stretch; reduced motion has no stretch to wait for', () => {
  assert.deepEqual(when(continueCues(false), 'CALL_HANDOFF'), [2200]);
  assert.deepEqual(when(continueCues(true), 'CALL_HANDOFF'), [300]);
  assert.deepEqual(when(continueCues(false), 'sfx/phone_cord_tension'), [0], 'the cord stretches with the room');
});

test('each chosen line and the whisper play in full before the next starts, for every take', () => {
  const take = (id) => ({ id, text: VOICE_TEXT[id] });
  const ids = (prefix) => Object.keys(VOICE_MS).filter((id) => id.startsWith(prefix));
  for (const first of ids('OP_CHOSEN_')) {
    for (const whisper of ids('WHISPER_')) {
      const lines = ['OP_CHOSEN_01', 'OP_CHOSEN_02', 'OP_CHOSEN_03'].map((id, i) => ({ id, take: take(ids('OP_CHOSEN_')[(ids('OP_CHOSEN_').indexOf(first) + i) % 6]) }));
      const cues = chosenCues({ lines, whisper: { take: take(whisper) } });
      const spoken = cues.filter((c) => c.data?.voice);
      const next = [...spoken.slice(1).map((c) => c.at), cues.find((c) => c.id === 'SFX_CHUCKLE_01').at];
      spoken.forEach((c, i) => {
        assert.ok(c.at + VOICE_MS[c.data.voice] <= next[i], `${c.data.voice} ends ${c.at + VOICE_MS[c.data.voice]}, next at ${next[i]}`);
        assert.ok(c.data.duration >= VOICE_MS[c.data.voice], 'the caption holds as long as the line');
      });
    }
  }
});
