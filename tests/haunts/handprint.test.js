import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handprint } from '../../src/haunts/effects/handprint.js';
import { buildScene } from '../room/room-in-node.js';
import { TIERS } from '../../src/scene/quality.js';

const STANDARD = { gentle: false, reduced: false };
const handMesh = (room) => room.children.find((o) => o.material?.name === 'handprint');

// The atlas loads like a page image would: at once, or not at all.
function withImage(loads, run) {
  return async () => {
    const before = globalThis.Image;
    globalThis.Image = class {
      set src(_) {
        queueMicrotask(() => (loads ? this.onload() : this.onerror()));
      }
    };
    try {
      await run();
    } finally {
      globalThis.Image = before;
    }
  };
}

test('hidden at rest, shows while it plays, hides again', withImage(true, async () => {
  const { haunts, room } = buildScene(Object.values(TIERS)[0]);
  const binding = haunts.get('handprint');
  assert.equal(await binding.ready, true);
  const mesh = handMesh(room);
  assert.equal(mesh.visible, false, 'no draw call at rest');
  const plan = handprint.plan(STANDARD);
  binding.apply(handprint.pose(plan.peak, plan));
  assert.equal(mesh.visible, true);
  assert.deepEqual([mesh.material.uniforms.uFigure.value, mesh.material.uniforms.uPress.value], [1, 1]);
  binding.apply(handprint.pose(plan.duration, plan));
  assert.equal(mesh.visible, false, 'gone once the print has faded');
  binding.apply(handprint.pose(plan.peak, plan));
  binding.rest();
  assert.equal(mesh.visible, false);
}));

test('if the picture fails to load, nothing shows', withImage(false, async () => {
  const { haunts, room } = buildScene(Object.values(TIERS)[0]);
  const binding = haunts.get('handprint');
  assert.equal(await binding.ready, false);
  const plan = handprint.plan(STANDARD);
  binding.apply(handprint.pose(plan.peak, plan));
  assert.equal(handMesh(room).visible, false);
}));

test('the window reaction shows only the print, no hand, no figure', withImage(true, async () => {
  const { haunts, room } = buildScene(Object.values(TIERS)[0]);
  await haunts.get('handprint').ready;
  const mesh = handMesh(room);
  haunts.get('handprint').apply({ print: 0.85 });
  const u = mesh.material.uniforms;
  assert.equal(mesh.visible, true);
  assert.deepEqual([u.uPrint.value, u.uPress.value, u.uFigure.value, u.uGlow.value], [0.85, 0, 0, 0]);
}));

test('the picture covers the window glass, outside it, under the rain', async () => {
  const { room } = buildScene(Object.values(TIERS)[0]);
  const { WINDOW } = await import('../../src/scene/room/window.js');
  const { WALL_Z } = await import('../../src/scene/room/shell.js');
  const { HANDPRINT_TIPS } = await import('../../src/scene/haunts/art-hands.js');
  const mesh = handMesh(room);
  assert.ok(mesh.position.z < WALL_Z, 'behind the glass, so the rain runs over it');
  assert.ok(mesh.renderOrder < 0, 'drawn before the glass');
  const { width, height } = mesh.geometry.parameters;
  assert.deepEqual([width, height], [WINDOW.right - WINDOW.left, WINDOW.top - WINDOW.bottom]);
  assert.equal(HANDPRINT_TIPS.length, 5);
  for (const [u, v] of HANDPRINT_TIPS) assert.ok(u > 0 && u < 1 && v > 0 && v < 1);
});

// The scheduler's view check, with the room's shot picked as the game picks
// it (camera-rig.js shotFor). Square-ish screens (aspect 1.0 to 1.25) use the
// laptop shot, which cuts the window off there, so the haunt must stay off.
async function inViewAt(aspect) {
  const { haunts, THREE } = buildScene(Object.values(TIERS)[0]);
  const { poseFor, SHOTS, FOV } = await import('../../src/motion/index.js');
  const { shotFor } = await import('../../src/scene/camera-rig.js');
  const { sphereInside } = await import('../../src/haunts/view.js');
  const [px, py, pz, tx, ty, tz] = poseFor(SHOTS[shotFor('room', aspect)], aspect);
  const camera = new THREE.PerspectiveCamera(FOV, aspect, 0.1, 100);
  camera.position.set(px, py, pz);
  camera.lookAt(tx, ty, tz);
  camera.updateMatrixWorld(true);
  const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const { center, radius } = haunts.get('handprint').anchor;
  return sphereInside(frustum.planes, center, radius);
}

for (const [name, aspect] of [['laptop 1280 × 800', 1280 / 800], ['phone 390 × 844', 390 / 844]]) {
  test(`the haunt counts as in view on a ${name}`, async () => {
    assert.equal(await inViewAt(aspect), true);
  });
}

test('the haunt stays off where the window is cut off (aspect 1.0 to 1.25)', async () => {
  for (const aspect of [1, 1.1, 1.25]) assert.equal(await inViewAt(aspect), false, `aspect ${aspect}`);
});
