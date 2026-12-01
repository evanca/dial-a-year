import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { COPY } from '../../src/call/copy.js';
import { button } from '../share/fake-dom.js';
import { setup, toQuestion } from './harness.js';

afterEach(() => delete globalThis.document);

const TIMES = 20;
const again = (fn) => Array.from({ length: TIMES }, fn);

test('20 clicks on one card button in one tick make one choice', () => {
  const t = toQuestion();
  t.loop.advance(20000);
  const yes = button(t.doc.body, COPY.BTN_CALL_01);
  again(() => yes.click());
  assert.equal(t.state, 'CHOSEN_CONFIRMED');
  t.loop.advance(60000);
  assert.deepEqual(t.calls('handOff'), [1985], 'one hand-off when the lines end');
  assert.equal(t.experience.state.year, 1985);
});

// The first Escape closes the card (wrong number). The rest, in the same
// moment, are the same press: they must not skip the wrong-number lines.
test('20 Escapes on the question make one change: wrong number, no hand-off', () => {
  const t = toQuestion();
  again(() => t.escape());
  assert.equal(t.state, 'WRONG_NUMBER');
  assert.deepEqual(t.calls('toDial'), []);
  assert.deepEqual(t.calls('handOff'), []);
});

test('20 Skips in the chosen lines hand off to the tunnel once', () => {
  const t = toQuestion();
  t.press(COPY.BTN_CALL_01);
  t.loop.advance(3000);
  again(() => t.scene.skip());
  assert.equal(t.state, 'TIME_TUNNEL');
  t.loop.advance(60000);
  assert.deepEqual(t.calls('handOff'), [1985]);
  assert.equal(t.state, 'TIME_TUNNEL');
});

test('20 Escapes in the chosen lines hand off once', () => {
  const t = toQuestion();
  t.press(COPY.BTN_CALL_01);
  t.loop.advance(3000);
  again(() => t.escape());
  t.loop.advance(60000);
  assert.deepEqual(t.calls('handOff'), [1985]);
});

test('20 Escapes in call setup move one step, not twenty', () => {
  const t = setup();
  t.dial();
  t.loop.advance(4300);
  t.press(COPY.BTN_OUT_01);
  t.loop.advance(1000);
  again(() => t.escape());
  assert.equal(t.state, 'CALLER_PROMPT');
});
