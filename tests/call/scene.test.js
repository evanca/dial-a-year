import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { COPY } from '../../src/call/copy.js';
import { VOICE_TEXT as T } from '../../src/audio/voice-cues.js';
import { QUESTION_MUTED_MS, RING_TIMES } from '../../src/call/timing.js';
import { button, byId } from '../share/fake-dom.js';
import { TV_SR } from '../../src/call/lines.js';
import { setup, toQuestion } from './harness.js';

afterEach(() => delete globalThis.document);

const voices = (t) => t.sound.log.filter(([k]) => k === 'voice').map(([, id]) => id);
const title = (t) => byId(t.scene.card.node, t.scene.card.node.getAttribute('aria-labelledby')).textContent;

test('S04: the valid year speaks OP_VALID_01 in the air, stills the room at 2400 and opens C04 at 4200', () => {
  const t = setup();
  t.dial();
  assert.equal(t.state, 'FINAL_WARNING');
  t.loop.advance(20);
  assert.deepEqual(t.air, [T.OP_VALID_02]);
  assert.deepEqual(voices(t), ['OP_VALID_02']);
  assert.deepEqual(t.announced, [], 'the S03 Operator line already announced it');
  t.loop.advance(2400);
  assert.ok(Math.abs(t.at('still') - 2400) <= 16);
  assert.deepEqual(t.sound.log.find(([k, id]) => k === 'effect' && id === 'SFX_HEARTBEAT_01'), ['effect', 'SFX_HEARTBEAT_01', 'loop']);
  assert.equal(t.scene.card, null);
  t.loop.advance(1800);
  assert.equal(t.scene.card.node.dataset.card, 'warning');
  assert.equal(title(t), COPY.TXT_OUT_02);
  assert.equal(t.doc.activeElement, button(t.doc.body, COPY.BTN_OUT_01));
});

test('No, I\'m scared.: the Operator\'s parting line, back to the dial with the year kept', () => {
  const t = setup();
  t.dial();
  t.loop.advance(4300);
  t.press(COPY.BTN_OUT_02);
  assert.equal(t.state, 'PHONE_READY');
  t.loop.advance(20);
  assert.equal(t.scene.card, null);
  assert.equal(t.air.at(-1), T.OP_ABORT_02);
  assert.equal(t.announced.at(-1), T.OP_ABORT_02);
  assert.deepEqual(t.calls('toDial'), [{ keep: true }]);
});

test('Escape on C04, or before it opens, goes back without the Operator line', () => {
  for (const wait of [4700, 1000]) {
    const t = setup();
    t.dial();
    t.loop.advance(wait);
    t.escape();
    t.loop.advance(500);
    assert.equal(t.state, 'PHONE_READY', `after ${wait} ms`);
    assert.ok(!t.air.includes(T.OP_ABORT_02));
    assert.deepEqual(t.calls('toDial'), [{ keep: true }]);
    t.loop.advance(5000);
    assert.equal(t.scene.card, null, 'C04 never opens after Back');
  }
});

test('Call setup runs 11.5 s: status, tremble, lift, three rings, then the question', () => {
  const t = setup();
  t.dial();
  t.loop.advance(4300);
  t.press(COPY.BTN_OUT_01);
  assert.equal(t.state, 'CALL_CONNECTING');
  const start = t.loop.now();
  t.loop.advance(20);
  assert.deepEqual(t.calls('status'), [COPY.TXT_CONNECT_01]);
  assert.equal(t.announced.at(-1), COPY.TXT_CONNECT_01);
  assert.equal(t.doc.activeElement, button(t.doc.body, COPY.BTN_SKIP_01), 'focus waits on Skip');
  t.loop.advance(11400);
  assert.deepEqual(t.calls('react'), ['tremble', 'call', 'ring', 'ring', 'ring']);
  const rings = t.stage.log.filter(([, k, a]) => k === 'react' && a === 'ring').map(([at]) => at - start);
  rings.forEach((at, i) => assert.ok(Math.abs(at - RING_TIMES[i]) <= 32, `ring ${i} at ${at}`));
  assert.deepEqual(t.captionsShown, [COPY.CAP_RING_02, COPY.CAP_RING_02, COPY.CAP_RING_02]);
  assert.deepEqual(t.calls('status').at(-1), null, 'status gone at 10 000');
  assert.equal(t.state, 'CALL_CONNECTING');
  t.loop.advance(200);
  assert.equal(t.state, 'CALLER_PROMPT');
});

test('Skip during call setup goes straight to the question, receiver to its floating rest', () => {
  const t = setup();
  t.dial();
  t.loop.advance(4300);
  t.press(COPY.BTN_OUT_01);
  t.loop.advance(3000);
  button(t.doc.body, COPY.BTN_SKIP_01).click();
  assert.equal(t.state, 'CALLER_PROMPT');
  assert.equal(t.scene.card.node.dataset.card, 'question');
  assert.ok(t.calls('react').includes('liftNow'));
  assert.deepEqual(t.calls('toReceiver').at(-1), { skip: true });
  t.loop.advance(9000);
  assert.equal(t.calls('react').filter((r) => r === 'ring').length, 0, 'no ring after Skip');
});

test('Escape during call setup skips once; a held key never skips two beats', () => {
  const t = setup();
  t.dial();
  t.loop.advance(4300);
  t.press(COPY.BTN_OUT_01);
  t.loop.advance(1000);
  t.escape({ repeat: true });
  assert.equal(t.state, 'CALL_CONNECTING', 'a repeat is not a press');
  t.escape();
  assert.equal(t.state, 'CALLER_PROMPT');
  t.escape();
  assert.equal(t.state, 'CALLER_PROMPT', 'the input guard holds the question');
});

test('C05: the question is the card title, not in the air and not announced; buttons wait for the line', () => {
  const t = setup({ soundOn: true });
  t.dial();
  t.loop.advance(4300);
  t.press(COPY.BTN_OUT_01);
  t.loop.advance(11600);
  assert.equal(t.state, 'CALLER_PROMPT');
  assert.equal(title(t), COPY.OP_CALL_01);
  assert.ok(!t.air.includes(COPY.OP_CALL_01));
  assert.ok(!t.announced.includes(COPY.OP_CALL_01));
  assert.ok(!t.captionsShown.includes(COPY.OP_CALL_01));
  const card = t.scene.card;
  assert.equal(card.enabled, false);
  assert.equal(t.doc.activeElement?.tagName, 'H2', 'focus on the question while it is asked');
  t.loop.advance(QUESTION_MUTED_MS + 500);
  assert.equal(card.enabled, false, 'still speaking');
  button(t.doc.body, COPY.BTN_CALL_01).click();
  assert.equal(t.state, 'CALLER_PROMPT', 'a disabled button does nothing');
  t.sound.end('OP_CALL_01');
  return Promise.resolve().then(() => {
    assert.equal(card.enabled, true);
    assert.equal(t.doc.activeElement, button(t.doc.body, COPY.BTN_CALL_01));
  });
});

test('Muted, C05 buttons enable at 3200 ms', () => {
  const t = setup();
  t.dial();
  t.loop.advance(4300);
  t.press(COPY.BTN_OUT_01);
  t.loop.advance(11600);
  t.loop.advance(QUESTION_MUTED_MS - 300);
  assert.equal(t.scene.card.enabled, false);
  t.loop.advance(400);
  assert.equal(t.scene.card.enabled, true);
});

test('Wrong number: the Operator line, the slam, then the card; Try calling again clears the year', () => {
  const t = toQuestion();
  t.press(COPY.BTN_CALL_02);
  assert.equal(t.state, 'WRONG_NUMBER');
  const start = t.loop.now();
  t.loop.advance(20);
  assert.equal(t.air.at(-1), T.OP_WRONG_02);
  assert.equal(t.announced.at(-1), T.OP_WRONG_02);
  t.loop.advance(3000);
  assert.ok(Math.abs(t.stage.log.find(([, k, a]) => k === 'react' && a === 'slam')[0] - start - 2400) <= 16);
  assert.equal(t.scene.card.node.dataset.card, 'wrong');
  assert.equal(title(t), COPY.TXT_WRONG_01);
  assert.equal(t.doc.activeElement, button(t.doc.body, COPY.BTN_WRONG_01));
  t.press(COPY.BTN_WRONG_01);
  assert.equal(t.state, 'PHONE_READY');
  assert.equal(t.experience.state.year, null);
  assert.deepEqual(t.calls('toDial'), [{ keep: false }]);
});

test('Escape on C05 is the wrong number; Escape on its card returns to the dial', () => {
  const t = toQuestion();
  t.escape();
  assert.equal(t.state, 'WRONG_NUMBER');
  t.loop.advance(3500);
  t.escape();
  assert.equal(t.state, 'PHONE_READY');
  assert.deepEqual(t.calls('toDial'), [{ keep: false }]);
});

test('Chosen: three Operator lines in order, the whisper once on the TV with no voice, the chuckle; Skip keeps focus, no Continue button', () => {
  const t = toQuestion();
  t.press(COPY.BTN_CALL_01);
  assert.equal(t.state, 'CHOSEN_CONFIRMED');
  t.loop.advance(20000);
  assert.deepEqual(t.air.slice(-3), [T.OP_CHOSEN_05, T.OP_CHOSEN_06, T.OP_CHOSEN_07]);
  assert.deepEqual(voices(t).slice(-3), ['OP_CHOSEN_05', 'OP_CHOSEN_06', 'OP_CHOSEN_07']);
  assert.ok(!voices(t).some((id) => id.startsWith('WHISPER_')), 'no whisper is ever spoken');
  assert.deepEqual(t.tvShown, [T.WHISPER_05]);
  assert.deepEqual(t.captionsShown.slice(-1), [COPY.CAP_CHUCKLE_01]);
  assert.ok(!t.captionsShown.some((c) => c.includes(T.WHISPER_05)), 'the whisper is on the TV, not a caption');
  assert.equal(t.announced.filter((a) => a === `${TV_SR} ${T.WHISPER_05}`).length, 1);
  assert.ok(!t.air.includes(T.WHISPER_05), 'the whisper is on the TV, never in the air');
  assert.equal(button(t.doc.body, 'Continue the call'), undefined, 'no Continue button');
  assert.equal(t.doc.activeElement, button(t.doc.body, COPY.BTN_SKIP_01));
});

test('Skip or Escape in the chosen lines goes to the tunnel at once, handing off once', () => {
  for (const how of ['skip', 'escape']) {
    const t = toQuestion();
    t.press(COPY.BTN_CALL_01);
    t.loop.advance(3000);
    if (how === 'skip') button(t.doc.body, COPY.BTN_SKIP_01).click();
    else t.escape();
    assert.equal(t.state, 'TIME_TUNNEL');
    t.loop.advance(15000);
    assert.deepEqual(t.calls('handOff'), [1985]);
    assert.deepEqual(t.tvShown, [], 'the skipped lines never play');
  }
});

test('one Skip per state entry: a double Skip in the chosen lines stops at the tunnel', () => {
  const t = toQuestion();
  t.press(COPY.BTN_CALL_01);
  t.loop.advance(3000);
  t.scene.skip();
  t.scene.skip();
  assert.equal(t.state, 'TIME_TUNNEL', 'the second Skip is not the tunnel\'s');
  assert.deepEqual(t.calls('handOff'), [1985]);
});

test('Skip does nothing where a card is the way on', () => {
  const t = setup();
  t.dial();
  t.loop.advance(1000);
  t.scene.skip();
  assert.equal(t.state, 'FINAL_WARNING');
});

test('captions off: no ring or chuckle captions; the whisper shows on the TV whatever the sound', () => {
  const quiet = toQuestion({ captions: false, soundOn: true });
  quiet.sound.end('OP_CALL_01');
  return Promise.resolve().then(() => {
    quiet.press(COPY.BTN_CALL_01);
    quiet.loop.advance(20000);
    assert.deepEqual(quiet.captionsShown, []);
    assert.deepEqual(quiet.tvShown, [T.WHISPER_05]);
    assert.equal(quiet.announced.filter((a) => a === `${TV_SR} ${T.WHISPER_05}`).length, 1, 'announced once');

    const muted = toQuestion({ captions: false, soundOn: false });
    muted.press(COPY.BTN_CALL_01);
    muted.loop.advance(20000);
    assert.deepEqual(muted.captionsShown, []);
    assert.deepEqual(muted.tvShown, [T.WHISPER_05]);
  });
});

test('every spoken line shows once: Operator lines only in the air, never as captions', () => {
  const t = toQuestion();
  t.press(COPY.BTN_CALL_01);
  t.loop.advance(14000);
  for (const text of t.air) assert.ok(!t.captionsShown.some((c) => c.includes(text)), text);
  assert.equal(new Set(t.air).size, t.air.length, 'no line twice in the air');
});

test('a second call in the session is answered by the return caller (OP_REPEAT_01, its call-2 take)', () => {
  const t = toQuestion();
  t.press(COPY.BTN_CALL_02);
  t.loop.advance(3100);
  t.press(COPY.BTN_WRONG_01);
  t.dial(1972);
  t.loop.advance(4300);
  t.press(COPY.BTN_OUT_01);
  t.loop.advance(11600);
  assert.equal(title(t), T.OP_REPEAT_02);
  assert.equal(voices(t).at(-1), 'OP_REPEAT_02');
});

test('a closing card hands focus back to the beat\'s control, never to <body>', () => {
  const t = setup();
  t.dial();
  t.loop.advance(4300);
  t.press(COPY.BTN_OUT_01);
  assert.equal(t.doc.activeElement, button(t.doc.body, COPY.BTN_SKIP_01));
  const toChosen = toQuestion();
  toChosen.press(COPY.BTN_CALL_01);
  assert.equal(toChosen.doc.activeElement, button(toChosen.doc.body, COPY.BTN_SKIP_01));
});

test('dispose stops the call and removes its controls and keys', () => {
  const t = setup();
  t.dial();
  t.loop.advance(4300);
  t.scene.dispose();
  assert.equal(button(t.doc.body, COPY.BTN_SKIP_01), undefined);
  assert.equal(t.scene.card, null);
});
