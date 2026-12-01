// When the call scene puts S04's stillness duck on and lifts it.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { COPY } from '../../src/call/copy.js';
import { WARNING_CUES } from '../../src/call/timing.js';
import { button } from '../share/fake-dom.js';
import { setup } from './harness.js';

afterEach(() => delete globalThis.document);

const stills = (t) => t.sound.log.filter(([k]) => k === 'still').map(([, on, at]) => [on, at]);
const last = (t, kind) => t.sound.log.findLastIndex(([k]) => k === kind);

function warning() {
  const t = setup();
  t.dial();
  return t;
}

test('the stillness falls at 2400 ms, with the room going still', () => {
  assert.equal(WARNING_CUES.find(({ id }) => id === 'CALL_STILL').at, 2400);
  const t = warning();
  t.loop.advance(2380);
  assert.deepEqual(stills(t), [], 'not before the room goes still');
  t.loop.advance(40);
  const [[on, at]] = stills(t);
  assert.equal(on, true);
  assert.ok(Math.abs(at - 2400) <= 16, `at ${at}`);
  assert.equal(at, t.at('still'), 'with the picture');
});

test('"No, I\'m scared." lifts it on the way back to the dial', () => {
  const t = warning();
  t.loop.advance(4300);
  t.press(COPY.BTN_OUT_02);
  assert.equal(t.state, 'PHONE_READY');
  assert.equal(stills(t).at(-1)[0], false);
});

test('Escape before 2400 ms backs out with no stillness at all', () => {
  const t = warning();
  t.loop.advance(1000);
  t.escape();
  t.loop.advance(5000);
  assert.equal(t.state, 'PHONE_READY');
  assert.ok(!stills(t).some(([on]) => on), JSON.stringify(stills(t)));
});

test('the stillness holds through the rings, until the hush takes over', () => {
  const t = warning();
  t.loop.advance(4300);
  t.press(COPY.BTN_OUT_01);
  t.loop.advance(9400);
  assert.deepEqual(stills(t).map(([on]) => on), [true], 'held while the phone rings');
  t.loop.advance(200);
  assert.ok(last(t, 'nearSilence') > 0);
});

test('Skip during the rings goes straight to the hush', () => {
  const t = warning();
  t.loop.advance(4300);
  t.press(COPY.BTN_OUT_01);
  t.loop.advance(3000);
  button(t.doc.body, COPY.BTN_SKIP_01).click();
  assert.equal(t.state, 'CALLER_PROMPT');
  assert.ok(t.sound.log.some(([k, on]) => k === 'nearSilence' && on), 'the hush, which replaces the stillness');
});

test('muted, the stillness is still set on time', () => {
  const t = warning();
  assert.equal(t.settings.soundOn, false);
  t.loop.advance(2420);
  assert.equal(stills(t).length, 1);
});
