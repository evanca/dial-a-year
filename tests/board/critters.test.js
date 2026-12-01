// Spooky board effects: the caps, the cooldown, and the paths where
// nothing may show (reduced motion, low power, a hidden tab).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CRITTERS, createCritters, spiderFrames } from '../../src/board/critters.js';
import { installDom } from './fake-dom.js';

function setup({ reduced = false, low = false, hidden = false } = {}) {
  installDom();
  const root = document.createElement('div');
  const cork = document.createElement('div');
  const state = { reduced, low, hidden };
  const timers = [];
  const listeners = new Map();
  const win = {
    document: {
      get visibilityState() { return state.hidden ? 'hidden' : 'visible'; },
      addEventListener: (type, fn) => listeners.set(type, fn),
      removeEventListener: (type) => listeners.delete(type),
    },
  };
  const later = (fn, ms) => (timers.push({ fn, ms, live: true }), timers.length - 1);
  const clear = (id) => { if (timers[id]) timers[id].live = false; };
  const critters = createCritters({
    root, cork, win, rand: () => 0.5, reduced: () => state.reduced, low: () => state.low, later, clear,
  });
  // Run the next waiting timer.
  const fire = () => { const t = timers.find((x) => x.live); t.live = false; t.fn(); return t; };
  const waiting = () => timers.filter((t) => t.live);
  const onscreen = () => root.querySelectorAll('.critter').length + cork.querySelectorAll('.critter').length;
  // The critter's animation ends.
  const finish = () => document.running.at(-1).finish();
  return { critters, finish, state, fire, waiting, onscreen, listeners, timers };
}

test('the first one waits a random while, and shows one critter at a time', () => {
  const t = setup();
  assert.equal(t.waiting()[0].ms, 35000);
  assert.equal(t.onscreen(), 0);
  t.fire();
  assert.equal(t.critters.visible, 1);
  assert.equal(t.onscreen(), 1);
  assert.ok(t.onscreen() <= CRITTERS.maxVisible);
});

test('after one ends there is a cooldown wait, never an instant second', () => {
  const t = setup();
  t.fire(); // shown
  t.finish();
  assert.equal(t.onscreen(), 0);
  const next = t.waiting()[0];
  assert.ok(next.ms >= CRITTERS.gapMs[0] && next.ms <= CRITTERS.gapMs[1]);
});

test('a board visit shows at most maxPerVisit critters, then stops planning', () => {
  const t = setup();
  for (let i = 0; i < CRITTERS.maxPerVisit; i++) {
    t.fire();
    assert.ok(t.onscreen() <= 1);
    t.finish();
  }
  assert.equal(t.waiting().length, 0);
  assert.equal(t.onscreen(), 0);
});

test('reduced motion, low power: nothing is planned and nothing shows', () => {
  for (const opts of [{ reduced: true }, { low: true }, { hidden: true }]) {
    const t = setup(opts);
    assert.equal(t.waiting().length, 0);
    assert.equal(t.onscreen(), 0);
  }
});

test('reduced motion turned on mid-way removes the critter and cancels the timer', () => {
  const t = setup();
  t.fire();
  assert.equal(t.onscreen(), 1);
  t.state.reduced = true;
  t.critters.sync();
  assert.equal(t.onscreen(), 0);
  assert.equal(t.waiting().length, 0);
  t.state.reduced = false;
  t.critters.sync();
  assert.equal(t.waiting().length, 1);
});

test('a hidden tab pauses; showing it again waits again', () => {
  const t = setup();
  t.fire();
  t.state.hidden = true;
  t.listeners.get('visibilitychange')();
  assert.equal(t.onscreen(), 0);
  assert.equal(t.waiting().length, 0);
  t.state.hidden = false;
  t.listeners.get('visibilitychange')();
  assert.equal(t.waiting().length, 1);
  assert.equal(t.onscreen(), 0);
});

test('every critter is hidden from assistive tech and destroy leaves nothing behind', () => {
  const t = setup();
  t.fire();
  assert.equal(t.onscreen(), 1);
  assert.equal(document.running.at(-1).node.getAttribute('aria-hidden'), 'true');
  t.critters.destroy();
  assert.equal(t.onscreen(), 0);
  assert.equal(t.waiting().length, 0);
  assert.equal(t.listeners.size, 0);
});

test('the CSS: no clicks, transforms only, hidden under reduced motion', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../../src/board/motion.css', import.meta.url), 'utf8');
  assert.match(css, /\.critter \{ position: absolute; pointer-events: none; \}/);
  assert.match(css, /\[data-motion="reduced"\][\s\S]*\.critter \{ display: none; \}/);
});

test('the spider\'s frames: transform only, in order, never above the thread top or below the drop', () => {
  const frames = spiderFrames({ drop: 100, hold: 4000 });
  assert.ok(frames.every((f) => Object.keys(f).every((k) => ['transform', 'offset', 'easing'].includes(k))));
  const offsets = frames.map((f) => f.offset);
  assert.deepEqual(offsets, [...offsets].sort((a, b) => a - b));
  assert.equal(offsets.at(-1), 1);
  const ys = frames.map((f) => Number(/translateY\((-?\d+)px\)/.exec(f.transform)[1]) + CRITTERS.threadPx + CRITTERS.bodyPx);
  assert.equal(Math.min(...ys), 0);
  assert.equal(Math.max(...ys), 100);
  assert.ok(new Set(ys).size > 3, 'uneven: it stops part-way');
});

test('the spider hangs low enough to see yet above the year card\'s pin (105 px on a phone)', () => {
  assert.ok(CRITTERS.dropPx[1] < 100 && CRITTERS.dropPx[0] >= 80);
});

test('the spider has eight legs and wiggles only while shown; the wiggles go with it', () => {
  const t = setup();
  t.fire();
  const spider = document.running.at(-1).node;
  assert.equal(spider.querySelectorAll('.critter__femur').length, 8);
  assert.equal(spider.querySelectorAll('.critter__tibia').length, 8);
  assert.ok(document.running.length >= 4, 'two leg groups and a sway, then the lowering');
  t.finish();
  assert.equal(t.onscreen(), 0);
});
