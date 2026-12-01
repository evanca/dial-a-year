import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flashPlan, createFlashLimit, PEAK, REDUCED_PEAK } from '../../src/lightning/flash.js';

// Counts the flashes in a sampled envelope: its local peaks.
function countFlashes(plan, stepMs = 5) {
  const v = [];
  for (let t = plan.start - stepMs; t <= plan.end + stepMs; t += stepMs) v.push(plan.sample(t));
  let flashes = 0;
  for (let i = 1; i + 1 < v.length; i++) if (v[i] >= v[i - 1] && v[i] > v[i + 1]) flashes++;
  return flashes;
}

test('a single strike rises in 160 ms and decays by 860 ms, at 0.13 on the flash channel', () => {
  const plan = flashPlan('single', 1000);
  assert.equal(plan.peak, 1160);
  assert.equal(plan.end, 1860);
  assert.equal(plan.sample(1160), PEAK);
  assert.equal(plan.sample(999), 0);
  assert.equal(plan.sample(1861), 0);
  assert.ok(PEAK <= 0.15);
  assert.equal(countFlashes(plan), 1);
});

test('a double flicker has two peaks inside one second, so it stays under 3 per second', () => {
  const plan = flashPlan('double', 0);
  assert.deepEqual(plan.peaks, [110, 350]);
  assert.equal(countFlashes(plan), 2);
  assert.ok(plan.end - plan.start < 1100);
});

test('the reduced-motion glow is one slow swell, softer than a strike, with no flicker', () => {
  const plan = flashPlan('glow', 0);
  assert.equal(plan.level, REDUCED_PEAK);
  assert.ok(REDUCED_PEAK < PEAK);
  assert.equal(countFlashes(plan), 1);
  // Slow: it takes 600 ms to reach its peak, never a sharp edge.
  assert.ok(plan.sample(100) < 0.05);
  for (let t = 0; t < plan.end; t += 16) assert.ok(Math.abs(plan.sample(t + 16) - plan.sample(t)) < 0.02, `step at ${t}`);
});

test('an unknown flash kind throws', () => {
  assert.throws(() => flashPlan('strobe', 0), /unknown flash/);
});

test('the flash limit lets at most 3 peaks into any one second', () => {
  const allow = createFlashLimit();
  assert.equal(allow([0, 240]), true);
  assert.equal(allow([500]), true);
  // A fourth peak within the same second is refused, and not recorded.
  assert.equal(allow([900]), false);
  assert.equal(allow([999, 1100]), false);
  // A second after the first peak, the window has room again.
  assert.equal(allow([1001]), true);
  assert.equal(allow([1200, 1300]), false);
  assert.equal(allow([2600]), true);
});
