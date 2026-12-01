// The global error hook (src/boot/error-hook.js): only a same-origin real
// Error while the gate is `loading` opens the 2D fallback; everything else
// is logged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installErrorHook, KEEP } from '../../src/boot/error-hook.js';
import { createBootGate } from '../../src/boot/gate.js';
import { fakeTimers } from '../fallback/timers.js';

const ORIGIN = 'https://dial.test';

function setup() {
  const target = new EventTarget();
  const fallbacks = [];
  const logs = [];
  const gate = createBootGate({
    root: { dataset: {} }, timers: fakeTimers(), onFallback: (r) => fallbacks.push(r),
  });
  const remove = installErrorHook({ target, gate, origin: ORIGIN, log: (line) => logs.push(line) });
  const fire = (type, props) => target.dispatchEvent(Object.assign(new Event(type), props));
  return { target, gate, fallbacks, logs, remove, fire };
}

const ours = (message = 'boom') => ({ error: new TypeError(message), filename: `${ORIGIN}/src/main.js` });

test('a same-origin Error while loading opens the fallback', () => {
  const { fallbacks, fire, logs } = setup();
  fire('error', ours());
  assert.deepEqual(fallbacks, ['error']);
  assert.match(logs[0], /Uncaught error \(loading\): TypeError: boom/);
});

test('a cross-origin "Script error." with no Error is ignored', () => {
  const { fallbacks, fire, logs } = setup();
  fire('error', { message: 'Script error.', filename: '' });
  fire('error', { message: 'x', error: new Error('x'), filename: 'chrome-extension://abc/content.js' });
  assert.deepEqual(fallbacks, []);
  assert.equal(logs.length, 2);
});

test('a same-origin event without a real Error is ignored', () => {
  const { fallbacks, fire } = setup();
  fire('error', { message: 'plain', error: 'a string', filename: `${ORIGIN}/src/main.js` });
  assert.deepEqual(fallbacks, []);
});

test('an unhandled rejection only logs, even while loading', () => {
  const { fallbacks, fire, logs } = setup();
  fire('unhandledrejection', { reason: new DOMException('play() blocked', 'NotAllowedError') });
  assert.deepEqual(fallbacks, []);
  assert.equal(logs.length, 1);
});

test('in the building state, and once the room is up, an error only logs', () => {
  const { gate, fallbacks, fire, logs } = setup();
  gate.begin();
  fire('error', ours());
  assert.deepEqual(fallbacks, []);
  assert.equal(gate.mode, 'building');
  gate.ready();
  fire('error', ours());
  assert.deepEqual(fallbacks, []);
  assert.equal(gate.mode, 'room');
  assert.equal(logs.length, 2);
});

test('the kept list is capped, messages are cut, and remove stops the hook', () => {
  const { target, gate, fire, remove } = setup();
  gate.begin();
  for (let i = 0; i < KEEP + 5; i++) fire('error', { message: 'x'.repeat(500) });
  assert.equal(target.__errors.length, KEEP);
  assert.equal(target.__errors[0].message.length, 200);
  remove();
  fire('error', { message: 'again' });
  assert.equal(target.__errors.length, KEEP);
});
