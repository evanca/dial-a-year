import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildScene } from './room-in-node.js';
import { TIERS } from '../../src/scene/quality.js';
import { previewFrame } from '../../src/haunts/preview.js';
import { FOV, SHOTS, poseFor } from '../../src/motion/shots.js';
import { sphereInside } from '../../src/haunts/view.js';
import { shotFor } from '../../src/scene/camera-rig.js';

// The cord twitch moves the phone's own cord: the coil on the desk
// slides, both ends stay put, and rest() puts back every vertex.
const { phone, haunts, THREE } = buildScene(TIERS.high);
const position = phone.userData.cord.geometry.attributes.position;
const perRing = phone.userData.cord.geometry.parameters.radialSegments + 1;
const rings = position.count / perRing;
const ringShift = (before, i) => {
  let most = 0;
  for (let v = i * perRing * 3; v < (i + 1) * perRing * 3; v++) most = Math.max(most, Math.abs(position.array[v] - before[v]));
  return most;
};

test('cord twitch: the loop moves at the peak, the receiver and base ends do not', () => {
  const before = position.array.slice();
  haunts.get('cord-twitch').apply(previewFrame('cord-twitch', null, {}).pose);
  const shifts = Array.from({ length: rings }, (_, i) => ringShift(before, i));
  assert.ok(Math.max(...shifts) > 0.08, `the loop slides (${Math.max(...shifts).toFixed(3)})`);
  assert.ok(shifts[0] < 1e-6, 'the receiver end stays');
  assert.ok(shifts[rings - 1] < 1e-6, 'the base end stays');
  // Never below the desk top (y 0): the hop only lifts.
  let low = Infinity;
  for (let v = 1; v < position.array.length; v += 3) low = Math.min(low, position.array[v]);
  let lowBefore = Infinity;
  for (let v = 1; v < before.length; v += 3) lowBefore = Math.min(lowBefore, before[v]);
  assert.ok(low >= lowBefore - 1e-6);
  haunts.restAll();
  assert.deepEqual(position.array, before, 'rest puts every vertex back');
});

test('cord twitch: a rest without a twitch, and a twitch after a rest, both hold', () => {
  const before = position.array.slice();
  haunts.restAll();
  assert.deepEqual(position.array, before);
  haunts.get('cord-twitch').apply(previewFrame('cord-twitch', 400, {}).pose);
  haunts.get('cord-twitch').apply(previewFrame('cord-twitch', 1400, {}).pose);
  haunts.restAll();
  assert.deepEqual(position.array, before);
});

// The rig's own shot for a view and aspect, as bindings.js checks it.
function inView(view, aspect) {
  const camera = new THREE.PerspectiveCamera(FOV, aspect, 0.1, 100);
  const [px, py, pz, tx, ty, tz] = poseFor(SHOTS[shotFor(view, aspect)], aspect);
  camera.position.set(px, py, pz);
  camera.lookAt(tx, ty, tz);
  camera.updateMatrixWorld();
  const frustum = new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  );
  const { center, radius } = haunts.get('cord-twitch').anchor;
  return sphereInside(frustum.planes, center, radius);
}

test('cord twitch: in frame in the room view on laptops and phones, not in the dial view', () => {
  for (const aspect of [1440 / 900, 1280 / 800, 820 / 1180, 390 / 844, 360 / 740]) {
    assert.equal(inView('room', aspect), true, `room at ${aspect.toFixed(2)}`);
  }
  for (const aspect of [1280 / 800, 390 / 844]) assert.equal(inView('dial', aspect), false, `dial at ${aspect.toFixed(2)}`);
});
