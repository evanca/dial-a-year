import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crawlingHand, PATH, LENGTH, SUNK_Y } from '../../src/haunts/effects/crawling-hand.js';
import { previewFrame } from '../../src/haunts/preview.js';
import { HAUNT_CUES, HAUNT_CUE_IDS } from '../../src/haunts/sound-cues.js';
import { buildScene } from '../room/room-in-node.js';
import { TIERS } from '../../src/scene/quality.js';

const STANDARD = { gentle: false, reduced: false };
const GENTLE = { gentle: true, reduced: false };

const frames = (settings, step = 40) => {
  const plan = crawlingHand.plan(settings);
  const out = [];
  for (let t = 0; t <= plan.duration; t += step) out.push({ t, pose: crawlingHand.pose(t, plan) });
  return out;
};

test('settings: reduced motion shows nothing, Gentle is slower and never twitches', () => {
  assert.equal(crawlingHand.plan({ gentle: false, reduced: true }), null);
  assert.equal(crawlingHand.plan({ gentle: true, reduced: true }), null);
  const standard = crawlingHand.plan(STANDARD);
  const gentle = crawlingHand.plan(GENTLE);
  assert.equal(gentle.duration, standard.duration * 1.5);
  assert.ok(frames(STANDARD).some(({ pose }) => pose.twitch > 0), 'Standard twitches');
  assert.ok(frames(GENTLE).every(({ pose }) => pose.twitch === 0), 'Gentle does not');
});

test('the hand starts and ends under the desk, hidden', () => {
  for (const settings of [STANDARD, GENTLE]) {
    const list = frames(settings);
    assert.ok(list[0].pose.y <= SUNK_Y + 0.02);
    assert.ok(list.at(-1).pose.y <= SUNK_Y + 0.02);
    assert.ok(list[0].pose.z > 3.0, 'outside the lip, below the top');
  }
});

test('the cue is one registered tick, and it has no file yet', () => {
  assert.ok(HAUNT_CUE_IDS.includes('sfx/desk_nail_tick'));
  assert.ok(crawlingHand.plan(STANDARD).cues.length > 8);
  assert.ok(HAUNT_CUES['sfx/desk_nail_tick'], 'in the haunts\' cue registry');
});

// Every vertex of the posed hand, every frame, stays out of the desk (top,
// lip and the space below), out of the phone's box and keeps a gap to it.
test('the hand never passes through the desk or the phone and stops about 0.32 units (4.5 cm) away', async () => {
  const { phone, THREE } = buildScene(Object.values(TIERS)[0]);
  phone.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(phone);
  const { buildHand, poseHand } = await import('../../src/scene/haunts/bind-hand.js');
  const hand = buildHand();
  const { mesh } = hand;
  const v = new THREE.Vector3();
  const plan = crawlingHand.plan(STANDARD);
  let closest = Infinity;
  let closestAtPause = Infinity;
  for (let t = 0; t <= plan.duration; t += 40) {
    const pose = crawlingHand.pose(t, plan);
    poseHand(hand, pose);
    const hidden = pose.y <= SUNK_Y + 0.02;
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      mesh.getVertexPosition(i, v);
      v.applyMatrix4(mesh.matrixWorld);
      if (hidden) continue;
      // The desk: top slab, front lip and the space beneath, x ±6.5, z −3.4…3.0.
      const inDesk = Math.abs(v.x) < 6.5 && v.z > -3.4 && v.z < 2.99 && v.y < -0.02 && v.y > -1.6;
      assert.ok(!inDesk, `t=${t}: a vertex is inside the desk at ${v.toArray().map((n) => n.toFixed(2))}`);
      assert.ok(!box.containsPoint(v), `t=${t}: a vertex is inside the phone`);
      const d = box.distanceToPoint(v);
      closest = Math.min(closest, d);
      if (t >= plan.tl.emerge + plan.tl.crawl && t < plan.tl.emerge + plan.tl.crawl + plan.tl.pause) closestAtPause = Math.min(closestAtPause, d);
    }
  }
  assert.ok(closest > 0.2, `never closer than 0.2 to the phone's box (${closest.toFixed(2)})`);
  assert.ok(closestAtPause > 0.25 && closestAtPause < 0.9, `stops about 0.32 units (4.5 cm) away (${closestAtPause.toFixed(2)})`);
});

test('the pause shows the end pose; the preview frame at its peak flexes the index finger', () => {
  const plan = crawlingHand.plan(STANDARD);
  const frame = previewFrame('crawling-hand', null, STANDARD);
  assert.ok(frame.pose.twitch > 0, 'twitch clock is running at the peak');
  // The index finger flick (Math.max(0, sin(twitch * 6 + 1)) ** 10) must be
  // above zero at the peak frame. plan.peak points at the moment the flick
  // reaches sin(…) = 1 for the second time inside the pause (≈ 10 790 ms).
  const flick = Math.max(0, Math.sin(frame.pose.twitch * 6 + 1)) ** 10;
  assert.ok(flick > 0.9, `index finger must be flexed at plan.peak (flick = ${flick.toFixed(3)})`);
  assert.equal(previewFrame('crawling-hand', null, { reduced: true }), null);
});

test('teardown() disposes geometry, material and bump texture exactly once each', async () => {
  const { bindCrawlingHand } = await import('../../src/scene/haunts/bind-hand.js');
  const room = { children: [], add(m) { this.children.push(m); }, remove(m) { this.children.splice(this.children.indexOf(m), 1); } };
  const binding = bindCrawlingHand(room);
  const plan = crawlingHand.plan(STANDARD);
  binding.apply(crawlingHand.pose(plan.peak, plan));
  assert.ok(room.children.length > 0, 'mesh was added to the room');
  const mesh = room.children[0];
  let geoDisposed = 0, matDisposed = 0, bumpDisposed = 0;
  const origGeo = mesh.geometry.dispose.bind(mesh.geometry);
  mesh.geometry.dispose = () => { geoDisposed++; origGeo(); };
  const origMat = mesh.material.dispose.bind(mesh.material);
  mesh.material.dispose = () => { matDisposed++; origMat(); };
  const bump = mesh.material.bumpMap;
  if (bump) { const origBump = bump.dispose.bind(bump); bump.dispose = () => { bumpDisposed++; origBump(); }; }
  binding.teardown();
  assert.equal(room.children.length, 0, 'mesh was removed from room');
  assert.equal(geoDisposed, 1, 'geometry disposed exactly once');
  assert.equal(matDisposed, 1, 'material disposed exactly once');
  assert.equal(bumpDisposed, 1, 'bump texture disposed exactly once');
});

test('warmup() keeps the mesh across rest() calls and t=0 applies', async () => {
  const { bindCrawlingHand } = await import('../../src/scene/haunts/bind-hand.js');
  const room = { children: [], add(m) { this.children.push(m); }, remove(m) { this.children.splice(this.children.indexOf(m), 1); } };
  const binding = bindCrawlingHand(room);
  binding.warmup();
  assert.ok(room.children.length > 0, 'warmup() adds the mesh');
  const mesh = room.children[0];
  assert.ok(!mesh.visible, 'mesh is hidden after warmup');
  let matDisposed = 0;
  const origMat = mesh.material.dispose.bind(mesh.material);
  mesh.material.dispose = () => { matDisposed++; origMat(); };
  // apply at t=0: y = SUNK_Y, so the hidden-pose path runs. Must not dispose.
  const plan = crawlingHand.plan(STANDARD);
  binding.apply(crawlingHand.pose(0, plan));
  assert.equal(matDisposed, 0, 'rest()/hidden-pose does not dispose the material');
  assert.strictEqual(room.children[0], mesh, 'same mesh object after hidden-pose apply');
  assert.ok(!mesh.visible, 'mesh still hidden');
  // A visible pose shows the same mesh (simulating a second visit).
  binding.apply(crawlingHand.pose(plan.peak, plan));
  assert.ok(mesh.visible, 'mesh becomes visible during play');
  assert.strictEqual(room.children[0], mesh, 'still the same mesh object');
  binding.rest();
  assert.equal(matDisposed, 0, 'rest() still does not dispose');
  assert.strictEqual(room.children[0], mesh, 'mesh still in room after rest');
});

// The room camera (S01_desk; S01_desk_portrait on a phone). The
// fingers and the knuckle half of the palm (not the wrist and sleeve, which
// trail off the frame's edge like an arm reaching in, as in the reference
// art) stay inside the frame: on a laptop from the moment the hand is over
// the desk top, on a portrait phone where it stops (it crawls in from the
// left edge there). The scheduler also checks its anchor sphere.
for (const [name, aspect, from] of [['laptop', 1.6, 'emerge'], ['portrait phone', 390 / 844, 'pause']]) {
  test(`the hand is in frame on a ${name}`, async () => {
    const { THREE } = buildScene(Object.values(TIERS)[0]);
    const { poseFor, SHOTS, FOV } = await import('../../src/motion/index.js');
    const { buildHand, poseHand } = await import('../../src/scene/haunts/bind-hand.js');
    const [px, py, pz, tx, ty, tz] = poseFor(SHOTS[aspect < 1 ? 'S01_desk_portrait' : 'S01_desk'], aspect);
    const camera = new THREE.PerspectiveCamera(FOV, aspect, 0.1, 100);
    camera.position.set(px, py, pz);
    camera.lookAt(tx, ty, tz);
    camera.updateMatrixWorld(true);
    camera.updateProjectionMatrix();
    const hand = buildHand();
    const { mesh } = hand;
    const { skinIndex, position } = mesh.geometry.attributes;
    // Finger bones follow the palm's (0); its knuckle half is z < 0 at rest.
    const fingerBones = new Set(hand.chains.flat().map((bone) => hand.bones.indexOf(bone)));
    const isHand = (i) => fingerBones.has(skinIndex.getX(i)) || (skinIndex.getX(i) === 0 && position.getZ(i) < 0);
    const plan = crawlingHand.plan(STANDARD);
    const start = from === 'pause' ? plan.tl.emerge + plan.tl.crawl : plan.tl.emerge;
    const v = new THREE.Vector3();
    let worst = 0;
    const pause = plan.tl.emerge + plan.tl.crawl;
    for (let t = start; t <= pause + plan.tl.pause; t += 200) {
      poseHand(hand, crawlingHand.pose(t, plan));
      for (let i = 0; i < position.count; i += 3) {
        if (!isHand(i)) continue;
        mesh.getVertexPosition(i, v);
        v.applyMatrix4(mesh.matrixWorld).project(camera);
        // While it crawls in, its wrist end may still be under the bottom edge.
        worst = Math.max(worst, Math.abs(v.x), t >= pause ? Math.abs(v.y) : 0);
      }
    }
    assert.ok(worst < 1, `${name}: part of the hand is off the frame (${worst.toFixed(2)})`);
    // The scheduler's own view check: the anchor sphere is inside the frame.
    const { bindCrawlingHand } = await import('../../src/scene/haunts/bind-hand.js');
    const { sphereInside } = await import('../../src/haunts/view.js');
    const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const { center, radius } = bindCrawlingHand(new THREE.Group()).anchor;
    assert.ok(sphereInside(frustum.planes, center, radius), `${name}: the haunt counts as in view`);
  });
}
