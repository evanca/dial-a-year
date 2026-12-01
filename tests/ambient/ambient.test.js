import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAmbient, staticFrameAt, MAX_STEP_MS, STATIC_HZ } from '../../src/ambient/ambient.js';
import { createFrameLoop } from '../../src/motion/index.js';

test('at full motion the idle clock follows frame time and everything moves', () => {
  const ambient = createAmbient({ staticFrames: 6 });
  const states = [];
  for (let now = 1000; now <= 6000; now += 33) states.push(ambient.update(now));
  const last = states.at(-1);
  assert.ok(Math.abs(last.time - 5) < 0.05, `time ${last.time}`);
  assert.equal(last.still, false);
  for (const key of ['lamp', 'candle', 'crt']) {
    assert.ok(new Set(states.map((s) => s[key].toFixed(4))).size > 10, `${key} does not flicker`);
  }
  assert.ok(new Set(states.map((s) => s.staticFrame)).size > 2, 'the static does not move');
});

test('a long gap between frames moves the clock only a step', () => {
  const ambient = createAmbient();
  ambient.update(0);
  assert.equal(ambient.update(60_000).time, MAX_STEP_MS / 1000);
});

test('reduced motion is one still frame that resumes where it stopped', () => {
  let mode = 'standard';
  const ambient = createAmbient({ mode: () => mode, staticFrames: 6 });
  for (let now = 0; now <= 2000; now += 33) ambient.update(now);
  const before = ambient.time;
  mode = 'reduced';
  const still = [];
  for (let now = 2033; now <= 12_000; now += 33) still.push(ambient.update(now));
  for (const s of still) {
    assert.equal(s.still, true);
    assert.equal(s.time, before);
    assert.equal(s.lamp, 1);
    assert.equal(s.candle, 1);
    assert.equal(s.crt, 1);
    assert.equal(s.staticFrame, still[0].staticFrame);
  }
  mode = 'standard';
  ambient.update(12_033);
  const next = ambient.update(12_066);
  // No jump over the 10 s it was still.
  assert.ok(next.time - before < 0.1, `jumped to ${next.time}`);
});

test('the idle clock stops while the tab is hidden', () => {
  let time = 0;
  const listeners = new Set();
  const doc = { hidden: false, addEventListener: (_, fn) => listeners.add(fn), removeEventListener: () => {} };
  const loop = createFrameLoop({ render: () => {}, raf: () => 1, caf: () => {}, doc, clock: () => time });
  const ambient = createAmbient();
  for (; time <= 1000; time += 25) ambient.update(loop.now());
  doc.hidden = true;
  listeners.forEach((fn) => fn());
  const atHide = ambient.update(loop.now()).time;
  for (; time <= 61_000; time += 25) ambient.update(loop.now());
  assert.equal(ambient.time, atHide);
  doc.hidden = false;
  listeners.forEach((fn) => fn());
  time += 25;
  assert.ok(ambient.update(loop.now()).time - atHide < 0.06);
});

test('the static frame is always one of the painted frames and changes about STATIC_HZ times a second', () => {
  let changes = 0;
  let prev = staticFrameAt(0, 6);
  for (let t = 0; t < 10; t += 0.005) {
    const f = staticFrameAt(t, 6);
    assert.ok(Number.isInteger(f) && f >= 0 && f < 6);
    if (f !== prev) changes++;
    prev = f;
  }
  assert.ok(changes <= STATIC_HZ * 10 && changes > STATIC_HZ * 5, `${changes} changes`);
  assert.equal(staticFrameAt(3.2, 1), 0);
});
