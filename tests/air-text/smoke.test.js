// The Yes dissolve's smoke: torn, stretched, curling strands, not
// round blobs, under the field's cap, and gone once they have thinned out.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createAirText } from '../../src/air-text/index.js';
import { SMOKE, particleAt, puff } from '../../src/air-text/particles.js';
import { WISP, wispMask } from '../../src/air-text/wisp.js';
import { createFakeDocument } from '../share/fake-dom.js';

let doc;
beforeEach(() => (doc = globalThis.document = createFakeDocument({ animations: true })));
afterEach(() => delete globalThis.document);

function seeded(seed = 7) {
  let s = seed;
  return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9) >>> 0) / 4294967296;
}

// Separate runs of ink across one row of a mask.
function runs(alpha, w, y, min = 0.15) {
  let count = 0;
  let inside = false;
  for (let x = 0; x < w; x++) {
    const on = alpha[y * w + x] > min;
    if (on && !inside) count++;
    inside = on;
  }
  return count;
}

test('a strand is torn into ribbons with gaps, the same for a seed and different across seeds', () => {
  const { width: w, height: h } = WISP;
  const a = wispMask(w, h, 17);
  assert.deepEqual(wispMask(w, h, 17), a, 'seeded: the same on every run');
  assert.notDeepEqual(wispMask(w, h, 48), a);
  const rows = Array.from({ length: h }, (_, y) => runs(a, w, y));
  const torn = rows.filter((n) => n >= 2).length;
  assert.ok(torn > h * 0.1, `ribbons side by side on many rows: ${torn}/${h}`);
  const inked = a.filter((v) => v > 0.15).length;
  assert.ok(inked < w * h * 0.35, `mostly air between the strands: ${inked}/${w * h}`);
  assert.ok(a.slice(0, w).every((v) => v < 0.05) && a.slice(-w).every((v) => v < 0.05), 'the ends thin to nothing');
});

// The strand's ink-weighted centre on each row that has ink.
function centres(alpha, w, h) {
  const list = [];
  for (let y = 0; y < h; y++) {
    let m = 0;
    let t = 0;
    for (let x = 0; x < w; x++) {
      m += alpha[y * w + x] * x;
      t += alpha[y * w + x];
    }
    if (t > 0.5) list.push(m / t);
  }
  return list;
}

test('a strand curls and sways as it rises, never one straight streak', () => {
  const { width: w, height: h } = WISP;
  for (let variant = 0; variant < WISP.variants; variant++) {
    const c = centres(wispMask(w, h, 17 + variant * 31), w, h);
    const sway = Math.max(...c) - Math.min(...c);
    assert.ok(sway > w * 0.12, `variant ${variant} wanders sideways: ${sway.toFixed(1)}px`);
    let turns = 0;
    for (let i = 8; i < c.length; i += 8) if ((c[i] - c[i - 4]) * (c[i - 4] - c[i - 8]) < 0) turns++;
    assert.ok(turns >= 2, `variant ${variant} turns back and forth: ${turns}`);
  }
});

test('a strand rises, stretches long and thin, and turns as it curls', () => {
  const p = puff({ x: 100, y: 400 }, 0, 1000, seeded(3));
  const early = particleAt(p, 100);
  const late = particleAt(p, 800);
  assert.ok(late.y < early.y, 'it rises');
  for (const s of [early, late]) {
    assert.equal(s.soft, true);
    assert.ok(s.height > s.width * 2, `stretched, not round: ${s.width}x${s.height}`);
    assert.ok(s.height < s.width * 3, `but its curls are not pulled into a streak: ${s.width}x${s.height}`);
  }
  assert.ok(late.height > early.height, 'it stretches as it goes');
  assert.notEqual(late.angle, early.angle, 'it curls');
  assert.equal(particleAt(p, 1001), null, 'it is gone once it has faded');
});

function canvasDocument() {
  const drawn = [];
  const ctx = {
    setTransform(...m) { this.m = m; }, clearRect() {}, fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
    drawImage(img, x, y, w, h) { drawn.push({ w, h, m: this.m }); },
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {},
  };
  const make = doc.createElement;
  doc.createElement = (tag) => Object.assign(make(tag), tag === 'canvas' ? { getContext: () => ctx } : {});
  return drawn;
}

test('Yes smoke: strands under the cap, a few cached sprites, all gone and freed after', () => {
  const drawn = canvasDocument();
  let t = 0;
  let next = null;
  const air = createAirText({ limit: 80, raf: (fn) => (next = fn), now: () => t, rand: seeded(11) });
  const ticket = doc.createElement('article');
  ticket.getBoundingClientRect = () => ({ left: 480, top: 600, width: 480, height: 210 });
  air.smoke(ticket, { duration: 700, puffs: 110, drift: 120 });
  assert.ok(air.field.count > 0 && air.field.count <= 80, `capped: ${air.field.count}`);

  const step = (ms) => {
    t += ms;
    const fn = next;
    next = null;
    fn?.();
  };
  for (let k = 0; k < 40; k++) step(50);
  assert.ok(drawn.length > 0, 'strands were drawn');
  assert.ok(drawn.every((d) => d.h > d.w * 2), 'every strand is stretched');
  assert.ok(drawn.some((d) => Math.abs(d.m[1]) > 0.01), 'strands are turned, not upright blobs');
  assert.ok(air.field.sprites <= SMOKE.length * WISP.variants, `sprites cached: ${air.field.sprites}`);

  for (let k = 0; k < 200 && next; k++) step(50);
  assert.equal(air.field.count, 0, 'every strand thinned out');
  assert.equal(air.field.running, false, 'the frame loop stops');
  air.dispose();
  assert.equal(air.field.sprites, 0, 'sprites are freed with the layer');
});

test('reduced motion: the smoke is a plain fade with no strands', () => {
  canvasDocument();
  const air = createAirText({ reduced: true, raf: () => {}, now: () => 0 });
  const ticket = doc.createElement('article');
  ticket.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 });
  air.smoke(ticket, { duration: 200, puffs: 110, drift: 120 });
  assert.equal(air.field.spawned, 0);
  assert.deepEqual(doc.running.at(-1).frames, [{ opacity: 1 }, { opacity: 0 }]);
  air.dispose();
});
