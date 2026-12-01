// The call's beat order around the near-silence before the Operator answers.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { COPY } from '../../src/call/copy.js';
import { CONNECT_CUES, RING_TIMES } from '../../src/call/timing.js';
import { button } from '../share/fake-dom.js';
import { setup, toQuestion } from './harness.js';

afterEach(() => delete globalThis.document);

const index = (t, ...entry) => t.sound.log.findLastIndex((e) => entry.every((v, i) => e[i] === v));
const hushes = (t) => t.sound.log.filter(([k]) => k === 'nearSilence').map(([, on]) => on);

function call() {
  const t = setup();
  t.dial();
  t.loop.advance(4300);
  t.press(COPY.BTN_OUT_01);
  return { t, start: t.loop.now() };
}

test('the hush falls at 9500, once the third ring is cut, and before the Operator answers', () => {
  const third = CONNECT_CUES.filter(({ id }) => id === 'SFX_RING_01').at(-1);
  assert.equal(third.at + third.data.cut, 9500, 'the third ring ends as the hush starts');
  const { t, start } = call();
  t.loop.advance(9400);
  assert.deepEqual(hushes(t), [], 'not during the rings');
  t.loop.advance(200);
  const [, , at] = t.sound.log.find(([k]) => k === 'nearSilence');
  assert.ok(Math.abs(at - start - 9500) <= 16, `hush at ${at - start}`);
  t.loop.advance(2100);
  assert.equal(t.state, 'CALLER_PROMPT');
  const order = [
    index(t, 'effect', 'SFX_RING_01'),
    t.sound.log.findIndex(([k]) => k === 'nearSilence'),
    index(t, 'effect', 'SFX_STATIC_ENTRY_01'),
    index(t, 'voice', 'OP_CALL_01'),
  ];
  assert.ok(order.every((n) => n >= 0), JSON.stringify(order));
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'ring, hush, static, question');
  assert.ok(RING_TIMES.at(-1) < 9500);
});

test('the hush holds through the question and lifts when the line goes dead', () => {
  const t = toQuestion();
  assert.ok(!hushes(t).includes(false), 'held while the line listens');
  t.press(COPY.BTN_CALL_02);
  t.loop.advance(2900);
  assert.ok(!hushes(t).includes(false), 'held through the wrong-number line and slam');
  t.loop.advance(200);
  assert.equal(hushes(t).at(-1), false, 'back up with the wrong-number card at 3000');
});

test('Skip during the rings hushes the line at once', () => {
  const { t } = call();
  t.loop.advance(3000);
  button(t.doc.body, COPY.BTN_SKIP_01).click();
  assert.equal(t.state, 'CALLER_PROMPT');
  assert.deepEqual(hushes(t), [true]);
});

test('skipping the wrong number lifts the hush on the way back to the dial', () => {
  const t = toQuestion();
  t.escape();
  t.loop.advance(500);
  button(t.doc.body, COPY.BTN_SKIP_01).click();
  assert.equal(t.state, 'PHONE_READY');
  assert.equal(hushes(t).at(-1), false);
});

test('no hush in S04, and none when the player backs out before calling', () => {
  const t = setup();
  t.dial();
  t.loop.advance(4700);
  t.escape();
  t.loop.advance(10000);
  assert.ok(!hushes(t).includes(true));
});
