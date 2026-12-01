import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildScene, sceneModule } from '../room/room-in-node.js';
import { TIERS } from '../../src/scene/quality.js';
import { effectById } from '../../src/haunts/effects/index.js';
import { lids } from '../../src/haunts/effects/eyes.js';
import { previewFrame } from '../../src/haunts/preview.js';
const { bindEyes } = await sceneModule('haunts/bind-eyes.js');
const { BOARD } = await sceneModule('room/corkboard.js');
const { createHauntBindings } = await sceneModule('haunts/bindings.js');

// The eyes in the wall.
const eyes = effectById('eyes');
const STANDARD = { gentle: false, reduced: false };
const GENTLE = { gentle: true, reduced: false };
const REDUCED = { gentle: false, reduced: true };
function samples(settings) {
  const plan = eyes.plan(settings);
  const out = [];
  for (let t = 0; t <= plan.duration; t += 20) out.push({ t, ...eyes.pose(t, plan) });
  return out;
}

test('eyes: open heavy, one slow blink, snap wide at the peak, then close; silent; at rest at both ends', () => {
  const plan = eyes.plan(STANDARD);
  assert.equal(plan.duration, 5000);
  assert.deepEqual(plan.cues, []);
  for (const t of [0, plan.duration]) {
    const pose = eyes.pose(t, plan);
    assert.deepEqual([pose.opacity, pose.open, pose.dark], [0, 0, 0]);
  }
  const peak = eyes.pose(plan.peak, plan);
  assert.equal(peak.open, 1, 'wide open at the peak');
  assert.equal(peak.opacity, 1);
  assert.deepEqual([peak.look, peak.lag], [2, 2], 'both on the player at the peak');
  assert.ok(peak.pupil < 1, 'the pupils have shrunk');
  // Heavy lids before the snap: never more than about two thirds open.
  const before = samples(STANDARD).filter((p) => p.t < 3000);
  assert.ok(Math.max(...before.map((p) => p.open)) < 0.7);
  // Shut twice after first opening: the blink, then the end.
  const open = samples(STANDARD).map((p) => p.open);
  const shuts = open.filter((v, i) => i > 0 && v === 0 && open[i - 1] > 0).length;
  assert.equal(shuts, 2);
  // The blink is slow: the lids take 280 ms down and 360 ms up.
  assert.ok(lids(2340) > 0.1 && lids(2340) < 0.5, 'half shut mid-way down');
  assert.ok(lids(2760) > 0.1 && lids(2760) < 0.5, 'half open mid-way up');
});

test('eyes: they drift away → phone with the right eye lagging, then snap to the player in under 200 ms', () => {
  const drift = samples(STANDARD).filter((p) => p.t > 1400 && p.t < 2300);
  assert.ok(drift.every((p) => p.lag <= p.look), 'the right eye never leads');
  assert.ok(drift.some((p) => p.look - p.lag > 0.15), 'and visibly trails');
  const plan = eyes.plan(STANDARD);
  assert.equal(eyes.pose(3000, plan).look, 1, 'on the phone before the snap');
  const snapped = eyes.pose(3240, plan);
  assert.deepEqual([snapped.look, snapped.lag], [2, 2], 'on the player 190 ms later');
});

test('eyes: a twitch of gaze and lids just before they close, and none before', () => {
  const jerks = samples(STANDARD).filter((p) => p.jx !== 0 || p.jy !== 0);
  assert.ok(jerks.length > 0);
  assert.ok(jerks.every((p) => p.t >= 3800 && p.t < 4200), 'only in the twitch');
});

test('eyes: Gentle is the same at 60%; reduced motion holds still, looking at the player', () => {
  const gentle = samples(GENTLE);
  assert.ok(Math.abs(Math.max(...gentle.map((p) => p.opacity)) - 0.6) < 1e-9);
  assert.deepEqual(gentle.map((p) => p.open), samples(STANDARD).map((p) => p.open));
  const still = samples(REDUCED);
  assert.ok(still.every((p) => p.open === 1 && p.look === 2 && p.lag === 2 && p.jx === 0 && p.jy === 0 && p.pupil === 1), 'nothing moves');
  assert.equal(Math.max(...still.map((p) => p.opacity)), 1);
  assert.equal(still[0].opacity, 0);
  assert.equal(still.at(-1).opacity, 0);
});

test('eyes: an interrupt fades the eyes and their shadow out', () => {
  const plan = eyes.plan(STANDARD);
  const pose = eyes.pose(plan.peak, plan, 0);
  assert.equal(pose.opacity, 0);
  assert.equal(pose.dark, 0);
});

test('eyes: weak devices get the shader without veins or fibres', () => {
  const { THREE } = buildScene(TIERS.low);
  const full = new THREE.Group();
  bindEyes(full);
  assert.equal(full.getObjectByName('haunt-eyes').material.defines.CHEAP, undefined);
  const cheap = new THREE.Group();
  bindEyes(cheap, { cheap: true });
  assert.equal(cheap.getObjectByName('haunt-eyes').material.defines.CHEAP, '');
});

test('eyes: the scene wiring picks the cheap shader on the low haunt tier (low, mid) only, and reduced motion shows the still', () => {
  for (const tier of Object.values(TIERS)) {
    const { room, phone, lights, camera, restLevels } = buildScene(tier);
    room.remove(room.getObjectByName('haunt-eyes'));
    const haunts = createHauntBindings({ room, phone, lights, camera, canvas: { clientWidth: 1280 }, restLevels, tier });
    const plane = room.getObjectByName('haunt-eyes');
    assert.equal('CHEAP' in plane.material.defines, tier.hauntTier === 'low', tier.name);
    const still = previewFrame('eyes', null, { reduced: true });
    assert.equal(still.plan.variant, 'still');
    haunts.get('eyes').apply(still.pose);
    const { uOpen, uPupil, uGlow } = plane.material.uniforms;
    assert.deepEqual([uOpen.value, uPupil.value, uGlow.value, plane.visible], [1, 1, 1, true], `${tier.name}: open, still, shown`);
  }
});

for (const tier of Object.values(TIERS)) {
  test(`${tier.name}: the eyes sit on the wall under the corkboard; they look at the phone, then the player; plays allocate nothing`, () => {
    const { room, haunts, phone, camera } = buildScene(tier);
    const plane = room.getObjectByName('haunt-eyes');
    assert.ok(plane.position.y + 0.7 < BOARD.cy - BOARD.h / 2, 'under the board');
    assert.ok(plane.position.x > BOARD.cx - BOARD.w / 2 && plane.position.x < BOARD.cx, 'under its left half');
    assert.equal(plane.visible, false, 'hidden at rest');
    assert.equal(plane.castShadow, false);
    camera.position.set(0, 3, 9);
    camera.updateMatrixWorld();
    const binding = haunts.get('eyes');
    const gaze = plane.material.uniforms.uGaze.value;
    binding.apply(eyes.pose(3000, eyes.plan(STANDARD)));
    const toPhone = phone.getWorldPosition(phone.position.clone()).sub(plane.position);
    assert.ok(Math.sign(gaze.x) === Math.sign(toPhone.x) && gaze.y < 0, 'down toward the phone');
    binding.apply(eyes.pose(3400, eyes.plan(STANDARD)));
    assert.ok(Math.abs(gaze.x) < 0.2 && gaze.y > 0, 'at the camera: nearly straight out, a little up');
    binding.rest();
    const { geometry, material } = plane;
    const children = room.children.length;
    for (let i = 0; i < 25; i++) {
      binding.apply(previewFrame('eyes', i * 200, {}).pose);
      binding.rest();
    }
    assert.equal(room.children.length, children);
    assert.equal(plane.geometry, geometry);
    assert.equal(plane.material, material);
    assert.equal(plane.visible, false);
  });
}
