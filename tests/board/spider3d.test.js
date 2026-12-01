// The 3D spider: its parts, its caps, and that it lets go of every
// GPU thing it made. Real three.js geometry, no WebGL (Node has none).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../vendor/three/build/three.module.js';
import { SPIDER_3D, buildSpider, createSpiderHost } from '../../src/board/spider3d.js';
import { createCritters } from '../../src/board/critters.js';
import { installDom } from './fake-dom.js';

// A canvas whose 2D context accepts every drawing call.
const fakeDoc = () => ({
  createElement: () => ({
    width: 0, height: 0,
    getContext: () => new Proxy({}, { get: (_, k) => (k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true }),
  }),
});

function countDisposals(spider) {
  const seen = new Set();
  spider.group.traverse((o) => { if (o.geometry) seen.add(o.geometry); if (o.material) seen.add(o.material); if (o.material?.map) seen.add(o.material.map); });
  [spider.shade.geometry, spider.shade.material, spider.shade.material.map].filter(Boolean).forEach((t) => seen.add(t));
  let disposed = 0;
  for (const thing of seen) thing.addEventListener('dispose', () => disposed++);
  return { total: seen.size, disposed: () => disposed };
}

test('the spider has a pattern-textured abdomen, a smaller head and eight legs of three segments', () => {
  const spider = buildSpider(THREE, { doc: fakeDoc() });
  assert.equal(spider.legs.length, SPIDER_3D.legs);
  assert.ok(spider.legs.every((l) => l.joints.length === SPIDER_3D.segments));
  const [abdomen, head] = spider.group.children;
  assert.ok(abdomen.material.map, 'a canvas pattern on the abdomen');
  assert.ok(head.scale.y < abdomen.scale.y);
  spider.dispose();
});

test('the legs hang and crawl, and curl in when it climbs', () => {
  const spider = buildSpider(THREE, { doc: fakeDoc() });
  const angles = () => spider.legs.map((l) => l.joints.map((j) => j.rotation.z));
  spider.update(0, 0);
  const hanging = angles();
  spider.update(2.1, 0);
  assert.notDeepEqual(angles(), hanging, 'a slow crawl while it hangs');
  spider.update(2.1, 1);
  const curled = angles();
  assert.ok(curled.every((leg) => leg[1] < -1.5), 'knees drawn in');
  assert.ok(curled[0][0] > hanging[0][0], 'upper legs lifted');
  const turned = spider.group.rotation.y;
  spider.update(9, 0);
  assert.notEqual(spider.group.rotation.y, turned, 'it turns on the thread');
  spider.dispose();
});

test('dispose releases every geometry, material and texture it made', () => {
  const spider = buildSpider(THREE, { doc: fakeDoc() });
  const watch = countDisposals(spider);
  assert.ok(watch.total >= 6);
  spider.dispose();
  assert.equal(watch.disposed(), watch.total);
});

function host({ fail = false } = {}) {
  installDom();
  const frames = [];
  const renderer = {
    domElement: document.createElement('canvas'), draws: 0, disposed: false, lost: false, ratio: null, size: null,
    setPixelRatio(r) { this.ratio = r; }, setSize(w, h) { this.size = [w, h]; }, setClearColor() {},
    render() { this.draws++; }, dispose() { this.disposed = true; }, forceContextLoss() { this.lost = true; },
  };
  const h = createSpiderHost({
    THREE, win: { devicePixelRatio: 3, document: fakeDoc() }, doc: fakeDoc(),
    raf: (fn) => frames.push(fn), cancel: () => frames.splice(0),
    makeRenderer: () => { if (fail) throw new Error('no WebGL'); return renderer; },
  });
  const parent = document.createElement('div');
  return { h, renderer, parent, frames };
}

test('caps: pixel ratio at most 1.5, a tiny canvas, at most 30 frames a second', () => {
  const t = host();
  const rig = t.h.show({ parent: t.parent });
  assert.equal(t.renderer.ratio, SPIDER_3D.maxPixelRatio);
  assert.deepEqual(t.renderer.size, [SPIDER_3D.size, SPIDER_3D.size]);
  assert.ok(SPIDER_3D.size <= 160 && SPIDER_3D.fps <= 30);
  assert.equal(t.renderer.domElement.getAttribute('aria-hidden'), 'true');
  // Frames 10 ms apart: only every fifth is drawn (42 ms gap at 24 fps).
  for (let ms = 0; ms <= 100; ms += 10) t.frames.at(-1)(ms);
  assert.ok(t.renderer.draws >= 2 && t.renderer.draws <= 3, `drew ${t.renderer.draws}`);
  rig.stop();
});

test('the loop runs only while it is shown: stop() cancels it and frees the canvas', () => {
  const t = host();
  const rig = t.h.show({ parent: t.parent });
  assert.equal(t.frames.length, 1);
  assert.equal(t.parent.querySelectorAll('canvas').length, 1);
  rig.stop();
  assert.equal(t.frames.length, 0, 'no frame left waiting');
  assert.equal(t.parent.querySelectorAll('canvas').length, 0);
});

test('while the spider is above the top of the screen nothing is drawn', () => {
  const t = host();
  t.parent.getBoundingClientRect = () => ({ left: 0, top: -400, width: 120, height: 300, bottom: -100 });
  const rig = t.h.show({ parent: t.parent });
  for (let ms = 0; ms <= 400; ms += 50) t.frames.at(-1)(ms);
  assert.equal(t.renderer.draws, 0);
  rig.stop();
});

test('a slow machine draws less often: 12 fps past 12 ms a frame, 6 fps past 40 ms', () => {
  const t = host();
  let clock = 0;
  t.renderer.render = function render() { this.draws++; clock += this.cost; };
  t.renderer.cost = 20; // ms a frame takes
  const slow = createSpiderHost({
    THREE, win: { devicePixelRatio: 1, document: fakeDoc() }, doc: fakeDoc(), raf: (fn) => t.frames.push(fn),
    cancel: () => t.frames.splice(0), makeRenderer: () => t.renderer, now: () => clock,
  });
  const rig = slow.show({ parent: t.parent });
  for (let ms = 0; ms <= 1000; ms += 10) t.frames.at(-1)(ms);
  assert.ok(t.renderer.draws <= 13, `drew ${t.renderer.draws} in a second at 20 ms a frame`);
  const before = t.renderer.draws;
  t.renderer.cost = 60;
  for (let ms = 1010; ms <= 3000; ms += 10) t.frames.at(-1)(ms);
  assert.ok(t.renderer.draws - before <= 14, `then ${t.renderer.draws - before} in two seconds at 60 ms a frame`);
  rig.stop();
});

test('the loop starts after the shaders compile, and not at all if the spider left first', async () => {
  const t = host();
  let done;
  t.renderer.compileAsync = () => new Promise((resolve) => (done = resolve));
  const rig = t.h.show({ parent: t.parent });
  assert.equal(t.frames.length, 0, 'no frame while compiling');
  done();
  await new Promise((r) => setImmediate(r));
  assert.equal(t.frames.length, 1);
  rig.stop();
  const late = host();
  late.renderer.compileAsync = () => new Promise((resolve) => (done = resolve));
  late.h.show({ parent: late.parent }).stop();
  done();
  await new Promise((r) => setImmediate(r));
  assert.equal(late.frames.length, 0, 'a spider that left never starts a loop');
});

test('one renderer is shared by every spider, and it goes with the board', () => {
  const t = host();
  t.h.show({ parent: t.parent }).stop();
  t.h.show({ parent: t.parent }).stop();
  assert.equal(t.renderer.disposed, false);
  t.h.dispose();
  assert.ok(t.renderer.disposed && t.renderer.lost);
});

test('no WebGL: show() returns null, so the flat spider stays', () => {
  const t = host({ fail: true });
  assert.equal(t.h.show({ parent: t.parent }), null);
  assert.equal(t.h.available, false);
});

// The board side: when the 3D spider may show, and the fallback.
function board({ reduced = false, weak = false, show = () => ({ stop() { this.stopped = true; } }), loadGl = null } = {}) {
  installDom();
  const root = document.createElement('div');
  const timers = [];
  const calls = { load: 0, show: 0, disposed: 0 };
  const hostFake = { show: (o) => { calls.show++; return show(o); }, dispose: () => calls.disposed++ };
  const c = createCritters({
    root, cork: document.createElement('div'), win: { document: { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} } },
    rand: () => 0.9, // always a spider
    reduced: () => reduced, weak: () => weak,
    loadGl: loadGl ?? (() => (calls.load++, Promise.resolve(() => hostFake))),
    later: (fn) => (timers.push({ fn, live: true }), timers.length - 1), clear: (i) => { if (timers[i]) timers[i].live = false; },
  });
  const fire = () => timers.find((t) => t.live).fn();
  return { c, root, calls, fire, timers };
}
const ready = () => new Promise((r) => setImmediate(r));

test('a normal device loads three and shows the 3D spider; its canvas and loop go when it leaves', async () => {
  const rig = { stop() { this.stopped = true; } };
  const t = board({ show: () => rig });
  await ready();
  assert.equal(t.calls.load, 1);
  t.fire();
  assert.equal(t.calls.show, 1);
  assert.equal(t.root.querySelector('.critter__spider'), null, 'no flat spider under it');
  t.c.destroy();
  assert.equal(rig.stopped, true);
  assert.equal(t.calls.disposed, 1);
});

test('low quality tier: three is never loaded and the flat spider shows', async () => {
  const t = board({ weak: true });
  await ready();
  t.fire();
  assert.equal(t.calls.load, 0);
  assert.equal(t.calls.show, 0);
  assert.ok(t.root.querySelector('.critter__spider'));
});

test('reduced motion: three is never loaded and nothing shows', async () => {
  const t = board({ reduced: true });
  await ready();
  assert.equal(t.calls.load, 0);
  assert.equal(t.timers.filter((x) => x.live).length, 0);
  assert.equal(t.root.querySelectorAll('.critter').length, 0);
});

test('WebGL unavailable, or the library fails to load: the flat spider shows', async () => {
  const noGl = board({ show: () => null });
  await ready();
  noGl.fire();
  assert.equal(noGl.calls.show, 1);
  assert.ok(noGl.root.querySelector('.critter__spider'));
  const noLib = board({ loadGl: () => Promise.reject(new Error('offline')) });
  await ready();
  noLib.fire();
  assert.ok(noLib.root.querySelector('.critter__spider'));
});
