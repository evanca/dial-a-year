import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FULL, REDUCED, frameAt, travelAt, tunnelCues } from '../../src/tunnel/sequence.js';
import { flyable, fragmentSpecs } from '../../src/tunnel/fragment-data.js';
import { TIERS, createWatchdog, pickTier } from '../../src/tunnel/quality.js';
import { readParams } from '../../app/tunnel/src/params.js';

test('the tunnel runs 8–15 s in both modes and ends click, black, done', () => {
  for (const s of [FULL, REDUCED]) {
    assert.ok(s.done >= 8000 && s.done <= 15000);
    assert.equal(s.black[0], s.click);
    assert.ok(s.done > s.click);
  }
});

test('each spoken line is cued once, and the click and done survive a skip', () => {
  for (const reduced of [false, true]) {
    const cues = tunnelCues({ reduced });
    for (const id of ['WHISPER_02', 'WHISPER_03', 'WHISPER_04']) assert.equal(cues.filter((c) => c.id === id).length, 1);
    assert.ok(cues.find((c) => c.id === 'TUNNEL_CLICK').essential);
    assert.ok(cues.find((c) => c.id === 'DONE').essential);
    // Every caption has finished before the black beat.
    for (const c of cues.filter((x) => x.data?.caption)) assert.ok(c.at + c.data.duration <= FULL.click);
  }
});

test('travel never runs backwards and the picture is black after the click', () => {
  let last = -1;
  for (let t = 0; t <= FULL.done; t += 50) {
    const d = travelAt(t);
    assert.ok(d >= last);
    last = d;
  }
  assert.equal(frameAt(FULL.click + 1).black, 1);
  assert.equal(frameAt(FULL.click - 1).black, 0);
});

test('only public-domain images may fly; credit-bound licences may not', () => {
  assert.ok(flyable('Public domain'));
  assert.ok(flyable('PD'));
  assert.ok(flyable('CC0 1.0'));
  assert.ok(!flyable('CC BY-SA 4.0'));
  assert.ok(!flyable(undefined));
});

test('a year with no data still gets a mixed set of abstract fragments', () => {
  const specs = fragmentSpecs({ year: 1950 });
  const kinds = new Set(specs.map((s) => s.kind));
  for (const k of ['photo', 'clipping', 'sleeve', 'film']) assert.ok(kinds.has(k));
  assert.ok(specs.every((s) => !s.src));
});

test('real photos fly only with a flyable licence', () => {
  const data = { events: [{ id: 'a', date: '1985-01-01' }, { id: 'b', date: '1985-02-01' }] };
  const items = { a: { file: 'a.jpg', license: 'Public domain' }, b: { file: 'b.jpg', license: 'CC BY 4.0' } };
  const photos = fragmentSpecs({ year: 1985, data, items }).filter((s) => s.kind === 'photo');
  assert.deepEqual(photos.map((p) => p.src), ['a.jpg']);
});

test('the watchdog steps down one tier on a slow window, never up', () => {
  const drops = [];
  const dog = createWatchdog(TIERS.high, { window: 3, onDrop: (t) => drops.push(t.name) });
  for (let i = 0; i < 3; i++) dog.frame(40);
  for (let i = 0; i < 3; i++) dog.frame(8);
  for (let i = 0; i < 3; i++) dog.frame(40);
  for (let i = 0; i < 3; i++) dog.frame(40);
  assert.deepEqual(drops, ['mid', 'low']);
  assert.equal(pickTier({ touch: true, width: 390 }), TIERS.low);
});

test('?tunnelTier= picks only a real tier, never an inherited key', () => {
  assert.equal(pickTier({ param: 'low', cores: 16 }), TIERS.low);
  for (const param of ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'ultra']) {
    assert.equal(pickTier({ param, cores: 16 }), TIERS.high);
  }
});

test('?t= freezes a frame and mutes; ?reduced overrides the OS setting', () => {
  const media = () => ({ matches: true });
  const p = readParams('?year=1950&t=4.5&reduced=0', media);
  assert.equal(p.year, 1950);
  assert.equal(p.freeze, 4500);
  assert.equal(p.muted, true);
  assert.equal(p.reduced, false);
  assert.equal(readParams('', media).reduced, true);
  assert.equal(readParams('?year=3000', media).year, 2025);
});

test('a frozen GPU gives up WebGL at once; two slow frames step down a tier', () => {
  const events = [];
  const dog = createWatchdog(TIERS.high, { onDrop: (t) => events.push(t.name), onGiveUp: () => events.push('fallback') });
  dog.frame(200);
  dog.frame(200);
  assert.deepEqual(events, ['mid']);
  dog.frame(5000);
  assert.deepEqual(events, ['mid', 'fallback']);
  dog.frame(5000);
  assert.equal(events.length, 2);
});
