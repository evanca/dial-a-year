import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EASE, layoutFor, timingFor, TIMING } from '../../src/artifacts/panel-motion.js';

test('layout: phone up to 600 px wide, landscape on short screens, desk otherwise', () => {
  assert.equal(layoutFor(390, 844), 'phone');
  assert.equal(layoutFor(360, 740), 'phone');
  assert.equal(layoutFor(320, 480), 'phone', '200% zoom at 320 px still gets the phone layout');
  assert.equal(layoutFor(844, 390), 'landscape');
  assert.equal(layoutFor(1280, 800), 'desk');
  assert.equal(layoutFor(820, 1180), 'desk');
});

test('open and close are fades; reduced motion uses the short timings', () => {
  assert.deepEqual(timingFor(false), TIMING.motion);
  assert.deepEqual(timingFor(true), TIMING.reduced);
  assert.equal(TIMING.motion.open.duration, 240);
  assert.equal(TIMING.motion.close.duration, 160);
  assert.equal(TIMING.reduced.open.duration, 150);
  assert.equal(TIMING.reduced.close.duration, 120);
});

test('every timing names a CSS easing', () => {
  for (const kind of Object.values(TIMING)) for (const move of Object.values(kind)) assert.ok(EASE[move.ease], move.ease);
});
