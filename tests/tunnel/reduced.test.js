import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from '../board/fake-dom.js';
import { createFallback } from '../../src/tunnel/fallback.js';
import { runTunnel } from '../../src/tunnel/run.js';
import { FULL, REDUCED } from '../../src/tunnel/sequence.js';
import { buildView } from '../../src/tunnel/view.js';
import { fakeClock } from './fake-clock.js';

// Reduced motion: the room plate cross-fades to the
// still year card, and nothing spins, zooms or flies, whether the OS asks
// for it or the in-game Reduce Motion toggle does, even mid-flight.

const SIZE = { width: 1440, height: 900 };
const fakePaint = () => ({ canvas: document.createElement('canvas'), aspect: 1.3 });
const specs = Array.from({ length: 8 }, (_, i) => ({ kind: 'clipping', src: `s${i}` }));
const stillTunnel = (o) => createFallback({ ...o, paint: fakePaint, size: () => SIZE });

function fakeStage(log) {
  return () => {
    log.built++;
    return { render: () => log.rendered++, black: () => {}, setTier: () => {}, resize: () => {}, dispose: () => log.disposed++ };
  };
}

function fakeMotion(reduced) {
  const listeners = new Set();
  return {
    reduced,
    subscribe: (fn) => (listeners.add(fn), () => listeners.delete(fn)),
    set(value) {
      this.reduced = value;
      for (const fn of listeners) fn(value);
    },
  };
}

function tunnel({ reduced = false, motion = null } = {}) {
  const { doc } = installDom();
  const clock = fakeClock();
  const log = { built: 0, rendered: 0, disposed: 0, done: [] };
  const run = runTunnel({
    year: 1985, reduced, motion, parent: doc.body,
    settings: { soundOn: true, values: { captions: false }, subscribe: () => () => {} },
    prep: Promise.resolve({ specs, images: new Map() }),
    makeSound: () => ({ unlock() {}, silence() {}, play() {}, cut() {}, dispose() {} }),
    loadStage: async () => fakeStage(log),
    makeFallback: stillTunnel,
    loop: clock.loop, timers: clock.timers,
    win: { innerWidth: SIZE.width, navigator: {}, matchMedia: () => ({ matches: false }), addEventListener() {}, removeEventListener() {} },
    onDone: (r) => log.done.push(r),
    warn: () => {},
  });
  return { run, clock, log };
}

const still = (node) => ({ left: node.style.left, top: node.style.top, width: node.style.width, rotate: node.style.rotate, transform: node.style.transform });

test('reduced motion never builds the WebGL vortex; full motion does', async () => {
  const dom = { canvas: { hidden: false }, root: {}, hidePlate() {} };
  const log = { built: 0, rendered: 0, disposed: 0 };
  const loadStage = async () => fakeStage(log);
  const makeFallback = () => ({ draw() {}, black() {} });
  const options = { dom, year: 1985, tier: { name: 'high' }, plate: {}, assets: { specs, images: new Map() }, loadStage, makeFallback };
  const calm = await buildView({ ...options, reduced: true });
  assert.equal(calm.gl, false);
  assert.equal(log.built, 0);
  const full = await buildView({ ...options, reduced: false });
  assert.equal(full.gl, true);
  assert.equal(log.built, 1);
});

test('the still tunnel changes by opacity only: papers pinned, no spin, no zoom, the year always readable', () => {
  const { doc } = installDom();
  const fb = stillTunnel({ host: doc.body, year: 1985, specs, images: new Map() });
  const year = fb.root.querySelector('.tn-fallback__year');
  const papers = fb.root.querySelectorAll('.tn-fallback__paper');
  assert.equal(year.textContent, '1985');
  assert.ok(papers.length > 0);
  const pinned = papers.map(still);
  const yearStill = { ...still(year), font: year.style.fontSize };
  let last = -1;
  for (let t = 0; t < REDUCED.done; t += 25) {
    fb.draw(t);
    const layer = Number(fb.root.style.opacity);
    assert.deepEqual(papers.map(still), pinned, `papers moved at ${t} ms`);
    assert.deepEqual({ ...still(year), font: year.style.fontSize }, yearStill, `the year moved at ${t} ms`);
    assert.equal(fb.root.style.transform, undefined, `the layer transformed at ${t} ms`);
    for (const p of papers) assert.ok(Number(p.style.opacity) >= 0 && Number(p.style.opacity) <= 1);
    if (t < REDUCED.click) {
      // The plate gives way to the card gently, and the card never dims again.
      assert.ok(layer >= last, `the year card dimmed at ${t} ms`);
      last = layer;
      if (t >= REDUCED.dissolve[1]) assert.equal(layer, 1, `the year is not fully shown at ${t} ms`);
    } else {
      assert.equal(layer, 0, `not black at ${t} ms`);
    }
  }
  assert.ok(REDUCED.done <= FULL.done, 'reduced motion is never longer than full motion');
});

test('with reduced motion the game runs the still tunnel, says the year and keeps Skip Travel', async () => {
  const { run, clock, log } = tunnel({ reduced: true });
  await run.ready;
  assert.equal(log.built, 0, 'no vortex stage');
  assert.equal(run.view.gl, false);
  assert.equal(run.root.querySelector('.tn-live').textContent, 'Travelling to 1985.');
  assert.ok(run.root.querySelector('.tn-fallback__year'));
  const skip = run.root.querySelector('.tn-skip');
  assert.equal(skip.textContent, 'Skip Travel');
  assert.equal(skip.hidden, false);
  clock.advance(REDUCED.done + 100);
  assert.deepEqual(log.done, [{ skipped: false }]);
});

test('the live preference counts at the start too (OS setting or the in-game toggle)', async () => {
  const { run, log } = tunnel({ motion: fakeMotion(true) });
  await run.ready;
  assert.equal(log.built, 0);
  assert.equal(run.view.gl, false);
  run.remove();
});

test('turning Reduce Motion on mid-flight cuts the vortex to the still tunnel on the same clock', async () => {
  const motion = fakeMotion(false);
  const { run, clock, log } = tunnel({ motion });
  await run.ready;
  assert.equal(run.view.gl, true);
  clock.advance(5000);
  const drawn = log.rendered;
  motion.set(true);
  assert.equal(run.view.gl, false);
  assert.equal(log.disposed, 1, 'the vortex stage is released');
  assert.equal(run.root.querySelector('.tn-fallback').style.opacity, '1', 'the year shows at once');
  clock.advance(1000);
  assert.equal(log.rendered, drawn, 'the vortex draws no more frames');
  clock.advance(FULL.done);
  assert.deepEqual(log.done, [{ skipped: false }]);
});
