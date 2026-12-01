import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAmbientDriver } from '../../src/ambient/driver.js';

// Manual timers and a hideable document.
function fakePage({ hidden = false } = {}) {
  const intervals = new Map();
  let next = 1;
  const listeners = new Set();
  const doc = {
    hidden,
    addEventListener: (_, fn) => listeners.add(fn),
    removeEventListener: (_, fn) => listeners.delete(fn),
  };
  return {
    doc,
    timers: {
      setInterval: (fn, ms) => (intervals.set(next, { fn, ms }), next++),
      clearInterval: (id) => intervals.delete(id),
    },
    intervals,
    // Fires every live interval `n` times.
    tick(n = 1) {
      for (let i = 0; i < n; i++) for (const { fn } of [...intervals.values()]) fn();
    },
    setHidden(value) {
      doc.hidden = value;
      for (const fn of listeners) fn();
    },
  };
}

test('asks for frames at the tier rate while running', () => {
  const page = fakePage();
  let requests = 0;
  const driver = createAmbientDriver({ fps: 30, request: () => requests++, running: () => true, ...page });
  assert.equal(page.intervals.size, 1);
  assert.ok(Math.abs([...page.intervals.values()][0].ms - 1000 / 30) < 1e-9);
  page.tick(30);
  assert.equal(requests, 30);
  assert.equal(driver.takeRequest(), true);
  assert.equal(driver.takeRequest(), false);
});

test('pauses while the tab is hidden: no timer, no frames', () => {
  const page = fakePage({ hidden: true });
  let requests = 0;
  const driver = createAmbientDriver({ fps: 20, request: () => requests++, running: () => true, ...page });
  assert.equal(driver.ticking, false);
  page.tick(10);
  assert.equal(requests, 0);
  page.setHidden(false);
  assert.equal(driver.ticking, true);
  page.tick(5);
  assert.equal(requests, 5);
  page.setHidden(true);
  assert.equal(driver.ticking, false);
  assert.equal(page.intervals.size, 0);
  page.tick(10);
  assert.equal(requests, 5);
  driver.dispose();
});

test('asks for nothing under reduced motion, after one frame to settle', () => {
  const page = fakePage();
  let requests = 0;
  let running = true;
  createAmbientDriver({ fps: 30, request: () => requests++, running: () => running, ...page });
  page.tick(3);
  running = false;
  page.tick(100);
  assert.equal(requests, 4);
  running = true;
  page.tick(2);
  assert.equal(requests, 6);
});

test('a bad rate is refused', () => {
  assert.throws(() => createAmbientDriver({ fps: 0, request() {}, running: () => true, ...fakePage() }));
});
