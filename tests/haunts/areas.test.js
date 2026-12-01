import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { areaAt, MIN_AREA_PX } from '../../src/haunts/areas.js';
import { EFFECTS } from '../../src/haunts/effects/index.js';
import { createHauntScheduler } from '../../src/haunts/scheduler.js';
import { RULES } from '../../src/haunts/rules.js';
import { VIEWPORTS } from './areas-fixtures.js';

const named = Object.entries(VIEWPORTS);

test('every haunt has a site at both sizes', () => {
  for (const [name, { sites }] of named) {
    assert.deepEqual([...new Set(sites.map((s) => s.id))].sort(), EFFECTS.map((e) => e.id).sort(), name);
  }
});

test('every point belongs to exactly one haunt, and each site holds its own centre', () => {
  for (const [name, { w, h, sites }] of named) {
    for (let y = 0; y < h; y += 10) {
      for (let x = 0; x < w; x += 10) assert.ok(sites.some((s) => s.id === areaAt(sites, x, y)), `${name} ${x},${y}`);
    }
    for (const s of sites) assert.equal(areaAt(sites, s.x, s.y), s.id, `${name} ${s.id}`);
  }
});

test('every area that is on screen holds a tappable 44 px disc around its site', () => {
  for (const [name, { w, h, sites }] of named) {
    for (const s of sites.filter((o) => o.inView)) {
      // The phone's desk pumpkin sits on the left edge: only its visible part counts.
      for (let a = 0; a < 360; a += 15) {
        const x = s.x + (MIN_AREA_PX / 2) * Math.cos((a * Math.PI) / 180);
        const y = s.y + (MIN_AREA_PX / 2) * Math.sin((a * Math.PI) / 180);
        if (x < 0 || y < 0 || x > w || y > h) continue;
        assert.equal(areaAt(sites, x, y), s.id, `${name} ${s.id} at ${a} deg`);
      }
    }
  }
});

test('the phone has one area: the whole telephone, which plays the cord twitch', () => {
  for (const [name, { sites }] of named) {
    assert.equal(sites.filter((s) => s.id === 'cord-twitch').length, 1, name);
    const phone = sites.find((s) => s.id === 'cord-twitch');
    assert.equal(areaAt(sites, phone.x, phone.y), 'cord-twitch');
  }
});

// Screen positions of the big desk pumpkin's face (left side) and the middle of
// the window, read off the ?areas=1 shots.
const DESK_PUMPKIN = { laptop: [151, 525], phone: [8, 533] };
const WINDOW = { laptop: [277, 330], phone: [117, 380] };

test('both pumpkins are the pumpkin flame: the desk one is not the window\'s', () => {
  for (const [name, { sites }] of named) {
    assert.equal(areaAt(sites, ...DESK_PUMPKIN[name]), 'pumpkin-flame', `${name} desk pumpkin`);
    assert.equal(sites.filter((s) => s.id === 'pumpkin-flame').length, 2, `${name} two pumpkin sites`);
  }
});

test('the handprint area still covers the window', () => {
  for (const [name, { sites }] of named) assert.equal(areaAt(sites, ...WINDOW[name]), 'handprint', name);
});

test('a hover on an area out of view does nothing', () => {
  const view = (id) => VIEWPORTS.phone.sites.find((s) => s.id === id).inView;
  const out = VIEWPORTS.phone.sites.filter((s) => !s.inView).map((s) => s.id);
  assert.ok(out.length > 0);
  let now = 0;
  const scheduler = createHauntScheduler({ effects: EFFECTS, clock: () => now });
  const ctx = { state: 'PHONE_READY', reading: false, intensity: 'standard', reduced: false, tier: 'high', inView: view };
  scheduler.beginVisit();
  now = RULES.warmupMs;
  for (const id of out) {
    const s = VIEWPORTS.phone.sites.find((o) => o.id === id);
    assert.equal(areaAt(VIEWPORTS.phone.sites, s.x, s.y), id);
    assert.equal(scheduler.hover(areaAt(VIEWPORTS.phone.sites, s.x, s.y), ctx), null, id);
  }
  assert.equal(scheduler.running, null);
  assert.equal(scheduler.hover('shelf-ghost', ctx), 'shelf-ghost', 'an area in view plays');
});

test('hover and tap listen on the canvas, so the HUD, dialogs and the phone click keep their events', () => {
  const setup = readFileSync(new URL('../../src/scene/haunts/setup.js', import.meta.url), 'utf8');
  assert.match(setup, /canvas\.addEventListener\('pointermove'/);
  assert.doesNotMatch(setup, /window\.addEventListener\('pointermove'/);
  const input = readFileSync(new URL('../../src/scene/input.js', import.meta.url), 'utf8');
  assert.match(input, /target === 'phone'\) go\('dial'\)[\s\S]*?items\.activate[\s\S]*?onEmptyTap/, 'phone and item taps are handled before the haunt tap');
});
