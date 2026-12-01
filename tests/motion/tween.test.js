import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTween } from '../../src/motion/index.js';

const FRAME = 16;

test('reaches the target exactly at the end of the move and then stops', () => {
  const tween = createTween([0]);
  tween.to([10], { now: 0, duration: 1000 });

  assert.equal(tween.update(999), true);
  assert.equal(tween.update(1000), false);
  assert.deepEqual([...tween.value], [10]);
});

test('a new target mid-move starts from the current value, not the old start', () => {
  const tween = createTween([0]);
  tween.to([10], { now: 0, duration: 1000 });
  tween.update(500);
  const before = tween.value[0];

  tween.to([0], { now: 500, duration: 1000 });
  tween.update(500);

  assert.ok(before > 4 && before < 6, `halfway value was ${before}`);
  assert.equal(tween.value[0], before);
});

test('a new target mid-move keeps the current speed instead of stopping dead', () => {
  const tween = createTween([0]);
  tween.to([10], { now: 0, duration: 1000 });
  const speedBefore = tween.speedAt(500);

  tween.to([20], { now: 500, duration: 1000 });

  assert.ok(Math.abs(tween.speedAt(500) - speedBefore) < 1e-6, 'speed changed at the retarget');
});

test('two new targets in the same tick still keep the speed (user click plus resize)', () => {
  const tween = createTween([0]);
  tween.to([10], { now: 0, duration: 1000 });
  const speedBefore = tween.speedAt(500);

  tween.to([20], { now: 500, duration: 1000 });
  tween.retarget([21], { now: 500 });

  assert.ok(speedBefore > 0.01);
  assert.ok(Math.abs(tween.speedAt(500) - speedBefore) < 1e-6, `speed fell to ${tween.speedAt(500)[0]}`);
});

test('rapid toggling between two targets never jumps between frames (recorded trajectory)', () => {
  // Five-year-old laptop at 60 fps, a user clicking room/dial every 40–400 ms.
  const tween = createTween([0, 0]);
  const targets = [[0, 0], [10, 4]];
  const distance = Math.hypot(10, 4);
  const duration = 1400;
  // Peak speed of one full move is 1.875 · distance / duration; allow carried speed on top.
  const maxStep = 3 * (distance / duration) * FRAME;
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  let next = 1;
  let nextClick = 0;
  let previous = [...tween.value];
  let largest = 0;
  for (let now = 0; now < 6000; now += FRAME) {
    if (now >= nextClick) {
      tween.to(targets[next], { now, duration });
      next = 1 - next;
      nextClick = now + 40 + random() * 360;
    }
    tween.update(now);
    const step = Math.hypot(tween.value[0] - previous[0], tween.value[1] - previous[1]);
    largest = Math.max(largest, step);
    previous = [...tween.value];
  }

  assert.ok(largest <= maxStep, `largest frame step ${largest.toFixed(3)} > ${maxStep.toFixed(3)}`);
});

test('retarget (a resize mid-move) changes the end point without a jump or a later finish', () => {
  const tween = createTween([0]);
  tween.to([10], { now: 0, duration: 1000 });
  tween.update(500);
  const before = tween.value[0];

  tween.retarget([12], { now: 500 });
  tween.update(500);
  assert.equal(tween.value[0], before);
  assert.equal(tween.update(1000), false);
  assert.equal(tween.value[0], 12);
});

test('a zero-length move is a cut', () => {
  const tween = createTween([0]);
  tween.to([5], { now: 0, duration: 0 });

  assert.equal(tween.moving, false);
  assert.deepEqual([...tween.value], [5]);
});

test('rejects a target of the wrong size', () => {
  const tween = createTween([0, 0, 0]);
  assert.throws(() => tween.to([1, 2], { now: 0, duration: 100 }), /wrong length/);
});
