import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildScene, sceneModule } from './room-in-node.js';
import { TIERS } from '../../src/scene/quality.js';
import { SHOTS, FOV, poseFor } from '../../src/motion/index.js';

// The candy bowl on the desk is heaped full: no sweet pokes through the
// bowl, and from the room view, on a laptop or a phone held upright, every
// look into the bowl lands on a sweet, never on its floor or inner wall.

const { BOWL, SWEET, PROFILE, bowlRadius, heapSweets } = await sceneModule('room/props/desk-set.js');

test('the heap fills the bowl from the floor to a mound over the rim', () => {
  const heap = heapSweets();
  assert.equal(heap.length, BOWL.inBowl);
  const bottom = Math.min(...heap.map((s) => s.y));
  const top = Math.max(...heap.map((s) => s.y));
  assert.ok(bottom < 0.1, `lowest sweet at ${bottom}`);
  assert.ok(top > BOWL.height, `highest sweet at ${top}, rim at ${BOWL.height}`);
  assert.ok(heap.every((s) => s.shade > 0 && s.shade <= 1));
  assert.deepEqual(heapSweets(), heap, 'the same heap on every load');
});

for (const tier of Object.values(TIERS)) {
  test(`${tier.name}: no sweet in the bowl pokes through its wall or floor`, () => {
    const { room, THREE } = buildScene(tier);
    const candy = room.getObjectByName('candy');
    const m = new THREE.Matrix4();
    const end = new THREE.Vector3();
    for (let i = 0; i < BOWL.inBowl; i++) {
      candy.getMatrixAt(i, m);
      // The capsule is two balls joined along its x axis; the bowl's inside
      // is convex, so both balls inside means the whole sweet is.
      for (const side of [-1, 1]) {
        end.set((side * SWEET.length) / 2, 0, 0).applyMatrix4(m);
        const from = Math.hypot(end.x - BOWL.x, end.z - BOWL.z);
        assert.ok(end.y - SWEET.radius > -0.005, `sweet ${i} below the floor: ${end.y}`);
        for (let dy = -SWEET.radius; dy <= SWEET.radius; dy += SWEET.radius / 4) {
          const out = from + Math.sqrt(Math.max(0, SWEET.radius ** 2 - dy * dy));
          assert.ok(out <= bowlRadius(end.y + dy) + 0.005, `sweet ${i} through the wall at y ${end.y + dy}: ${out}`);
        }
      }
    }
  });
}

for (const [name, aspect, tier] of [['laptop', 1280 / 800, TIERS.high], ['phone', 390 / 844, TIERS.low]]) {
  test(`${name}: from the room view, every look into the bowl meets a sweet`, () => {
    const { room, camera, THREE } = buildScene(tier);
    const [px, py, pz] = poseFor(SHOTS.S01_desk, aspect, FOV);
    camera.position.set(px, py, pz);
    room.updateMatrixWorld(true);
    const candy = room.getObjectByName('candy');
    const bowl = new THREE.Mesh(
      new THREE.LatheGeometry(PROFILE.map(([r, y]) => new THREE.Vector2(r, y)), 24),
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
    );
    bowl.position.set(BOWL.x, 0, BOWL.z);
    bowl.updateMatrixWorld(true);
    const ray = new THREE.Raycaster();
    const point = new THREE.Vector3();
    let looks = 0;
    let bare = 0;
    // A grid of points across the bowl's mouth, inside the lip.
    for (let gx = -0.68; gx <= 0.68; gx += 0.04) {
      for (let gz = -0.68; gz <= 0.68; gz += 0.04) {
        if (Math.hypot(gx, gz) > 0.68) continue;
        point.set(BOWL.x + gx, BOWL.height, BOWL.z + gz);
        ray.set(camera.position, point.clone().sub(camera.position).normalize());
        const [first] = ray.intersectObjects([bowl, candy], false);
        looks++;
        if (!first || first.object === bowl) bare++;
      }
    }
    assert.ok(looks > 800);
    assert.equal(bare, 0, `${bare} of ${looks} looks into the bowl see its bare inside`);
  });
}
