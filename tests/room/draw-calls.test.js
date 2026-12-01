import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildScene, countDrawCalls } from './room-in-node.js';
import { TIERS } from '../../src/scene/quality.js';
import { EFFECTS } from '../../src/haunts/effects/index.js';
import { previewFrame } from '../../src/haunts/preview.js';
import { PEAK } from '../../src/lightning/flash.js';

// Draw-call budget of the room per tier against what the haunts
// and the ambient lightning add on top of the measured room.
// The browser counts (tools/perf-report.mjs) are the
// room at rest; Node counts what each effect adds, so a new effect that
// draws more cannot land without a new measurement.
const BUDGET = {
  high: { still: 120, shadows: 200 },
  mid: { still: 100, shadows: 170 },
  low: { still: 80, shadows: 120 },
};
// Measured draw calls at rest, and on the frame that redraws
// the shadow maps, in headless Chrome at each tier's viewport.
const MEASURED = {
  high: { still: 89, shadows: 176 },
  mid: { still: 76, shadows: 163 },
  low: { still: 76, shadows: 119 },
};
// What each haunt may add to the scene pass: its own plane, never a shadow.
// The crawling hand is transparent DoubleSide → 2 WebGL passes → 2 draw calls.
// All other haunts add 1. The Node simulation now matches the browser.
const PER_EFFECT = { default: 1, 'crawling-hand': 2 };
// The room's own meshes before frustum culling, when it was measured (the
// low tier's landscape-phone view culls none: 74 + 2 post passes = 76).
// More means a new mesh: measure again and update MEASURED.
const ROOM_MESHES = 74;

const SETTINGS = { intensity: 'standard', reduced: false };

for (const tier of Object.values(TIERS)) {
  const { scene, haunts, flashLight } = buildScene(tier);
  const rest = countDrawCalls(scene);

  for (const { id } of EFFECTS) {
    const perEffect = PER_EFFECT[id] ?? PER_EFFECT.default;
    test(`${tier.name}: the ${id} haunt adds at most ${perEffect} draw call${perEffect > 1 ? 's' : ''} and no shadow caster`, () => {
      haunts.restAll();
      haunts.get(id).apply(previewFrame(id, null, SETTINGS).pose);
      const now = countDrawCalls(scene);
      haunts.restAll();
      assert.ok(now.main - rest.main <= perEffect, `${id}: +${now.main - rest.main} in the scene pass`);
      assert.ok(now.shadow <= rest.shadow, `${id}: +${now.shadow - rest.shadow} in the shadow maps`);
      assert.deepEqual(countDrawCalls(scene), rest, `${id} leaves the room as it found it`);
    });
  }

  test(`${tier.name}: a lightning flash adds no draw call and no shadow map`, () => {
    flashLight.set('ambient', PEAK);
    const lit = countDrawCalls(scene);
    flashLight.set('ambient', 1);
    const full = countDrawCalls(scene);
    flashLight.set('ambient', 0);
    assert.deepEqual(lit, rest);
    assert.deepEqual(full, rest);
  });

  test(`${tier.name}: the room has no more meshes than were measured`, () => {
    assert.ok(rest.main <= ROOM_MESHES, `${rest.main} meshes in the scene pass, measured with ${ROOM_MESHES}`);
  });

  test(`${tier.name}: the measured room plus any one haunt stays within the draw-call budget`, () => {
    const { still, shadows } = MEASURED[tier.name];
    // Scene pass: worst case is the crawling hand (2 draw calls: transparent DoubleSide).
    const worstScene = Math.max(...Object.values(PER_EFFECT));
    // Shadow pass: no haunt is a shadow caster, so the worst addition is 1 (the shadow loop
    // redraws the shadow maps; each haunt's own mesh adds no shadow draw calls).
    const worstShadow = PER_EFFECT.default;
    assert.ok(still + worstScene <= BUDGET[tier.name].still, `still frame ${still} + ${worstScene}`);
    assert.ok(shadows + worstShadow <= BUDGET[tier.name].shadows, `shadow frame ${shadows} + ${worstShadow}`);
  });
}
