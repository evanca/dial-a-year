import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSpring, poseFor, SHOTS } from '../../src/motion/index.js';

test('a critically damped spring settles on the target without overshoot', () => {
  const spring = createSpring([0], { stiffness: 100, damping: 20 });
  spring.to([1], { now: 0 });
  let peak = 0;
  let now = 0;
  while (spring.update((now += 16))) peak = Math.max(peak, spring.value[0]);

  assert.equal(spring.value[0], 1);
  assert.ok(peak <= 1, `overshot to ${peak}`);
  assert.ok(now < 2000, `took ${now} ms to settle`);
});

test('a spring retargeted backwards mid-flight first carries on forwards (momentum, no jump)', () => {
  const spring = createSpring([0]);
  spring.to([1], { now: 0 });
  spring.update(100);
  const atRetarget = spring.value[0];

  spring.to([-1], { now: 100 });
  spring.update(116);

  assert.ok(spring.value[0] > atRetarget, 'reversed instantly, so speed was lost');
  assert.ok(spring.value[0] - atRetarget < 0.1, 'jumped');
});

test('a long pause (hidden tab) does not make the spring explode', () => {
  const spring = createSpring([0]);
  spring.to([1], { now: 0 });
  spring.update(60_000);

  assert.ok(Math.abs(spring.value[0]) < 2, `value ${spring.value[0]}`);
});

test('every scene S01–S09 that moves the camera has a named shot', () => {
  for (const scene of ['S01', 'S02', 'S03', 'S04', 'S05', 'S06', 'S07', 'S09']) {
    assert.ok(Object.keys(SHOTS).some((name) => name.startsWith(scene)), `no shot for ${scene}`);
  }
});

test('a tall phone screen backs the room camera off so the room still fits across', () => {
  const [, , phoneZ] = poseFor(SHOTS.S01_desk, 9 / 19.5);
  const [, , laptopZ] = poseFor(SHOTS.S01_desk, 16 / 10);

  assert.ok(phoneZ > laptopZ + 1, `phone ${phoneZ.toFixed(2)} vs laptop ${laptopZ.toFixed(2)}`);
});

test('once the screen is wide enough, extra width shows more room instead of moving the camera', () => {
  assert.deepEqual(poseFor(SHOTS.S01_desk, 16 / 9), poseFor(SHOTS.S01_desk, 21 / 9));
});

test('the dial close-up never pushes closer than its safe distance', () => {
  const [px, py, pz, tx, ty, tz] = poseFor(SHOTS.S03_dial, 21 / 9);
  assert.ok(Math.hypot(px - tx, py - ty, pz - tz) >= 1.9);
});

test('a zero-size canvas is refused instead of filling the camera with NaN', () => {
  assert.throws(() => poseFor(SHOTS.S01_desk, 0), /Bad aspect/);
  assert.throws(() => poseFor(SHOTS.S01_desk, NaN), /Bad aspect/);
});
