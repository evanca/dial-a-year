// The boot gate (src/boot/gate.js): the loading line hands over to the room
// on its ready signal, the 2D fallback starts when WebGL is missing (the
// check injected), when the start throws, or when the room misses the 10 s
// deadline, and the two never both take the page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bootRoom, createBootGate, ROOM_DEADLINE_MS } from '../../src/boot/gate.js';
import { fakeTimers } from '../fallback/timers.js';

function setup() {
  const timers = fakeTimers();
  const root = { dataset: {} };
  const fallbacks = [];
  const gate = createBootGate({ root, timers, onFallback: (reason) => fallbacks.push(reason) });
  return { timers, root, fallbacks, gate };
}

test('the page waits on the loading line until a signal; the deadline is the spec 10 s', () => {
  const { root, gate, timers, fallbacks } = setup();
  assert.equal(ROOM_DEADLINE_MS, 10_000);
  assert.equal(root.dataset.boot, undefined, 'no data-boot: the loading line shows');
  assert.equal(gate.mode, 'loading');
  timers.advance(ROOM_DEADLINE_MS - 1);
  assert.deepEqual(fallbacks, []);
  assert.equal(root.dataset.boot, undefined);
});

test('the ready signal hands over to the room and stops the deadline', async () => {
  const { root, gate, timers, fallbacks } = setup();
  const built = [];
  const ready = await bootRoom({ gate, webgl: () => true, build: () => built.push('room') });
  assert.equal(ready, true);
  assert.deepEqual(built, ['room']);
  assert.equal(root.dataset.boot, 'room', 'boot.css hides the loading line');
  assert.equal(timers.count, 0, 'the deadline is cleared');
  timers.advance(60_000);
  assert.deepEqual(fallbacks, []);
  assert.equal(gate.fallback('error'), false, 'the room, once up, keeps the page');
});

test('the room is not ready until its build has finished', async () => {
  const { root, gate } = setup();
  let finish;
  const run = bootRoom({ gate, webgl: () => true, build: () => new Promise((resolve) => (finish = resolve)) });
  await Promise.resolve();
  assert.equal(root.dataset.boot, undefined, 'still loading while the room builds');
  finish();
  assert.equal(await run, true);
  assert.equal(root.dataset.boot, 'room');
});

test('without WebGL the fallback starts at once and the room is never built', async () => {
  const { root, gate, fallbacks, timers } = setup();
  const built = [];
  const ready = await bootRoom({ gate, webgl: () => false, build: () => built.push('room') });
  assert.equal(ready, false);
  assert.deepEqual(built, []);
  assert.deepEqual(fallbacks, ['no-webgl']);
  assert.equal(root.dataset.boot, 'fallback');
  timers.advance(ROOM_DEADLINE_MS);
  assert.deepEqual(fallbacks, ['no-webgl'], 'started once');
});

test('a start that throws hands the page to the fallback', async () => {
  const { root, gate, fallbacks } = setup();
  await assert.rejects(bootRoom({ gate, webgl: () => true, build: () => { throw new Error('no context'); } }), /no context/);
  assert.deepEqual(fallbacks, ['error']);
  assert.equal(root.dataset.boot, 'fallback');
});

test('no room after 10 s: the fallback takes over, and a late room stands down', async () => {
  const { root, gate, fallbacks, timers } = setup();
  timers.advance(ROOM_DEADLINE_MS);
  assert.deepEqual(fallbacks, ['late']);
  assert.equal(root.dataset.boot, 'fallback');
  const built = [];
  const ready = await bootRoom({ gate, webgl: () => true, build: () => built.push('room') });
  assert.equal(ready, false);
  assert.deepEqual(built, [], 'main.js arriving late builds nothing');
  assert.equal(gate.ready(), false);
  assert.equal(root.dataset.boot, 'fallback');
});

test('a fallback asked for twice starts once', () => {
  const { gate, fallbacks } = setup();
  assert.equal(gate.fallback('error'), true);
  assert.equal(gate.fallback('no-webgl'), false);
  assert.deepEqual(fallbacks, ['error']);
});
