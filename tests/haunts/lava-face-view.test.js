import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildScene } from '../room/room-in-node.js';
import { TIERS } from '../../src/scene/quality.js';
import { poseFor, SHOTS, FOV } from '../../src/motion/index.js';

// The lava face plays only where the lamp is on screen: the room
// shot on a laptop shows it; the portrait phone shot (S01_desk_portrait)
// pans left and leaves it out, so the scheduler's view check never lets
// the haunt start there.
for (const [name, aspect, shown] of [['laptop', 1280 / 800, true], ['portrait phone', 390 / 844, false]]) {
  test(`lava face: ${shown ? 'plays' : 'skipped'} on a ${name}`, () => {
    const { haunts, camera } = buildScene(Object.values(TIERS)[0]);
    const [px, py, pz, tx, ty, tz] = poseFor(SHOTS[aspect < 1 ? 'S01_desk_portrait' : 'S01_desk'], aspect);
    camera.fov = FOV;
    camera.aspect = aspect;
    camera.position.set(px, py, pz);
    camera.lookAt(tx, ty, tz);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    assert.equal(haunts.inView('lava-face'), shown);
  });
}
