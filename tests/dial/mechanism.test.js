import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDialMechanism, holeAngle, DIGITS, HOLE_RING_RADIUS, STOP_ANGLE } from '../../src/dial/index.js';

const DEG = Math.PI / 180;

function pointAt(angle, radius = HOLE_RING_RADIUS) {
  return [Math.cos(angle) * radius, Math.sin(angle) * radius];
}

// A user drag: press on the hole, sweep clockwise by `sweep` in small steps,
// release, then let the wheel return. Returns what the dial reported.
function drag(dial, digit, sweep, { start = 0, steps = 40 } = {}) {
  const from = holeAngle(DIGITS.indexOf(digit));
  dial.press(...pointAt(from));
  for (let i = 1; i <= steps; i++) dial.move(...pointAt(from - (sweep * i) / steps));
  dial.release(start);
  let now = start;
  while (dial.update((now += 16)));
  return now;
}

function recorder() {
  const log = { digits: [], pulses: 0, stops: 0, locks: [] };
  const dial = createDialMechanism({
    onDigit: (d) => log.digits.push(d),
    onPulse: () => log.pulses++,
    onStop: () => log.stops++,
    onLock: (locked) => log.locks.push(locked),
  });
  return { dial, log };
}

test('each digit 0–9 dragged to the stop registers exactly once', () => {
  for (const digit of DIGITS) {
    const { dial, log } = recorder();
    const toStop = holeAngle(DIGITS.indexOf(digit)) - STOP_ANGLE;
    drag(dial, digit, toStop + 20 * DEG); // users overshoot; the stop holds
    assert.deepEqual(log.digits, [digit], `digit ${digit}`);
  }
});

test('a drag that stops short of the finger stop never counts', () => {
  const { dial, log } = recorder();
  const toStop = holeAngle(DIGITS.indexOf('5')) - STOP_ANGLE;

  drag(dial, '5', toStop - 25 * DEG);

  assert.deepEqual(log.digits, []);
  assert.equal(dial.phase, 'idle');
});

test('a counter-clockwise (reversed) drag never moves the wheel or counts', () => {
  const { dial, log } = recorder();
  drag(dial, '3', -90 * DEG);

  assert.deepEqual(log.digits, []);
  assert.equal(dial.rotation, 0);
});

test('a tiny accidental move on a hole does not count', () => {
  const { dial, log } = recorder();
  drag(dial, '0', 3 * DEG, { steps: 2 });

  assert.deepEqual(log.digits, []);
});

test('a press near a hole picks the nearest hole; the stop gap and the centre catch nothing', () => {
  const { dial } = recorder();
  const nearerTo2 = holeAngle(2) + 12 * DEG; // the next hole sits 30° on

  assert.equal(dial.holeAt(...pointAt(nearerTo2)), 2);
  assert.equal(dial.holeAt(...pointAt(STOP_ANGLE)), -1);
  assert.equal(dial.press(0, 0), false);
});

test('input is locked while the wheel returns, so one drag cannot count twice', () => {
  const { dial, log } = recorder();
  const toStop = holeAngle(DIGITS.indexOf('9')) - STOP_ANGLE;
  dial.press(...pointAt(holeAngle(8)));
  for (let i = 1; i <= 40; i++) dial.move(...pointAt(holeAngle(8) - (toStop * i) / 40));
  dial.release(0);
  dial.update(100);

  assert.equal(dial.locked, true);
  assert.equal(dial.press(...pointAt(holeAngle(0))), false);
  let now = 100;
  while (dial.update((now += 16)));
  assert.deepEqual(log.digits, ['9']);
  assert.deepEqual(log.locks, [true, false]);
});

test('the return takes longer for 0 than for 1, like a real governor', () => {
  const one = recorder();
  const zero = recorder();
  const end1 = drag(one.dial, '1', holeAngle(0) - STOP_ANGLE);
  const end0 = drag(zero.dial, '0', holeAngle(9) - STOP_ANGLE);

  assert.ok(end0 > end1 * 2.5, `0 took ${end0} ms, 1 took ${end1} ms`);
});

test('the return clicks once per pulse: 1 for digit 1, 10 for digit 0', () => {
  const one = recorder();
  const zero = recorder();
  drag(one.dial, '1', holeAngle(0) - STOP_ANGLE);
  drag(zero.dial, '0', holeAngle(9) - STOP_ANGLE);

  assert.equal(one.log.pulses, 1);
  assert.equal(zero.log.pulses, 10);
});

test('abort ends a drag and the digit in flight never counts', () => {
  const { dial, log } = recorder();
  const from = holeAngle(9);
  dial.press(...pointAt(from));
  for (let i = 1; i <= 40; i++) dial.move(...pointAt(from - (334 * DEG * i) / 40));
  dial.abort(0);
  let now = 0;
  while (dial.update((now += 16)));

  assert.deepEqual(log.digits, []);
  assert.equal(dial.rotation, 0);
  assert.equal(dial.pending, 0);
});

test('pending counts waiting keys, the digit in flight and a live drag', () => {
  const { dial } = recorder();
  dial.dialDigit('1', 0);
  dial.dialDigit('2', 0);
  assert.equal(dial.pending, 2);

  let now = 0;
  while (dial.update((now += 16)));
  dial.press(...pointAt(holeAngle(0)));
  assert.equal(dial.pending, 1);
});

test('a cancelled gesture returns the wheel without a digit', () => {
  const { dial, log } = recorder();
  const from = holeAngle(4);
  dial.press(...pointAt(from));
  for (let i = 1; i <= 40; i++) dial.move(...pointAt(from - (200 * DEG * i) / 40));
  dial.cancel(0);
  let now = 0;
  while (dial.update((now += 16)));

  assert.deepEqual(log.digits, []);
  assert.equal(dial.rotation, 0);
});

test('a pointer glitch that leaps across the dial is ignored', () => {
  const { dial } = recorder();
  const from = holeAngle(9);
  dial.press(...pointAt(from));
  dial.move(...pointAt(from - 170 * DEG));

  assert.equal(dial.rotation, 0);
});

test('number keys dial the same digits, in order, even when typed fast', () => {
  const { dial, log } = recorder();
  for (const key of '1985') dial.dialDigit(key, 0);
  let now = 0;
  while (dial.update((now += 16)));

  assert.deepEqual(log.digits, ['1', '9', '8', '5']);
  assert.equal(dial.phase, 'idle');
});

test('with reduced motion, number keys count at once without spinning the wheel', () => {
  const log = [];
  const dial = createDialMechanism({ preference: { reduced: true }, onDigit: (d) => log.push(d) });

  dial.dialDigit('0', 0);

  assert.deepEqual(log, ['0']);
  assert.equal(dial.rotation, 0);
});
