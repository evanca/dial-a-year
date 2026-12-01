import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildScene, sceneModule } from './room-in-node.js';
import { TIERS } from '../../src/scene/quality.js';

// The shape in the TV's static (the creature) must read on every tier. On the
// high tier the TV's practical light used to stand in front of the glossy
// screen, and its highlight sat on the shape's head and washed it out.

function screenOf(room) {
  let screen;
  room.traverse((o) => {
    if (!screen && o.isMesh && o.material?.name === 'crt-screen') screen = o;
  });
  return screen;
}

test("TV shape: the TV's own light sits behind every point of its screen, so the glass cannot mirror it", () => {
  const { room, lights, THREE } = buildScene(TIERS.high);
  room.updateMatrixWorld(true);
  const crt = lights.practicals.find((p) => p.channel === 'crt');
  assert.ok(crt, 'the high tier lights the CRT');
  const screen = screenOf(room);
  const { position, normal } = screen.geometry.attributes;
  const normalMatrix = new THREE.Matrix3().getNormalMatrix(screen.matrixWorld);
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  let facing = 0;
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i).applyMatrix4(screen.matrixWorld);
    n.fromBufferAttribute(normal, i).applyMatrix3(normalMatrix).normalize();
    if (n.dot(crt.light.position.clone().sub(p)) > 0) facing++;
  }
  assert.equal(facing, 0, `${facing} of ${position.count} screen points face the TV's own light`);
});

for (const tier of [TIERS.high, TIERS.low]) {
  test(`TV shape: the mask darkens the screen's whole outgoing light (${tier.name} tier)`, () => {
    const { room, THREE } = buildScene(tier);
    const shader = { uniforms: {}, fragmentShader: THREE.ShaderChunk.meshphysical_frag };
    screenOf(room).material.onBeforeCompile(shader);
    const { fragmentShader: frag, uniforms } = shader;
    assert.ok(uniforms.hauntMask && uniforms.hauntStrength, 'the mask uniforms are bound');
    const mask = frag.indexOf('(1.0 - 0.97 * solid * formed)');
    assert.ok(mask > 0, 'the mask line is in the shader');
    // After the lit terms (diffuse, specular) join the static, and before
    // the colour is written.
    assert.ok(mask > frag.indexOf('vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;'));
    assert.ok(mask < frag.indexOf('#include <opaque_fragment>'));
    assert.equal(frag.match(/#include <opaque_fragment>/g).length, 1, 'the colour is written once');
    assert.equal(frag.match(/hauntStrength \*/g).length, 1, 'the mask applies once');
  });
}

// The creature plays only while the TV is on screen. The camera stays
// where the room puts it: on a laptop the TV is in the room shot; on a
// portrait phone the room shot frames the window and the TV is out, so the
// scheduler (which asks inView) never picks it there.
test('TV creature: in view in the laptop room shot, out of view in the phone room shot', async () => {
  const { shotFor } = await sceneModule('camera-rig.js');
  const { SHOTS, poseFor, FOV } = await import('../../src/motion/shots.js');
  const { haunts, camera } = buildScene(TIERS.high);
  const frame = (width, height) => {
    const aspect = width / height;
    const [px, py, pz, tx, ty, tz] = poseFor(SHOTS[shotFor('room', aspect)], aspect, FOV);
    Object.assign(camera, { aspect, fov: FOV });
    camera.position.set(px, py, pz);
    camera.lookAt(tx, ty, tz);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    return haunts.inView('tv-silhouette');
  };
  assert.equal(frame(1280, 800), true, 'laptop');
  assert.equal(frame(390, 844), false, 'phone');
});
