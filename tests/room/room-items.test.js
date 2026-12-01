import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildScene, countDrawCalls, sceneModule } from './room-in-node.js';
import { TIERS } from '../../src/scene/quality.js';
import { SHOTS, FOV, poseFor } from '../../src/motion/index.js';
import { ITEM_IDS } from '../../src/reactions/items/catalog.js';
import { ITEM_CHANNELS } from '../../src/reactions/items/channels.js';
import { ITEM_REACTIONS, variantsOf, variantDuration } from '../../src/reactions/items/reactions.js';
import { pickItem } from '../../src/reactions/items/pick.js';
import { NOTE_END } from '../../src/reactions/note-fall.js';

// The room items bound to the real room, built in Node: picking from
// the room view, the draw-call budget, reduced motion, and the room left as
// it was found.

const { createItemChannels } = await sceneModule('room/react/channels.js');
const { createHitBoxes } = await sceneModule('room/react/boxes.js');

function setup(tier, { aspect = 16 / 10 } = {}) {
  const built = buildScene(tier);
  const { room, lights, camera, haunts } = built;
  const [px, py, pz, tx, ty, tz] = poseFor(SHOTS.S01_desk, aspect, FOV);
  camera.fov = FOV;
  camera.aspect = aspect;
  camera.position.set(px, py, pz);
  camera.lookAt(tx, ty, tz);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  let shadows = 0;
  const channels = createItemChannels({ room, lights, camera, haunts, restLevels: { lamp: lights.lamp.intensity, fill: lights.ambient.intensity }, onShadow: () => shadows++, random: () => 0.5 });
  return { ...built, channels, boxes: createHitBoxes(room), shadows: () => shadows };
}

// Plays a variant's tracks onto the channels, frame by frame, and back to rest.
function run(channels, variant, { each = () => {}, step = 16 } = {}) {
  const duration = variantDuration(variant);
  for (let t = 0; t <= duration + step; t += step) {
    for (const [name, track] of Object.entries(variant.tracks)) channels[name].set(track.sample(t));
    each(t);
  }
  for (const [name, rest] of Object.entries(ITEM_CHANNELS)) channels[name].set(rest);
}

// Everything an item reaction may move, as plain numbers.
function snapshot({ room, lights }) {
  const ghost = room.getObjectByName('shelf-ghost');
  const books = room.getObjectByName('shelf-books');
  const candy = room.getObjectByName('candy');
  const { note } = room.userData;
  return {
    note: [...note.position.toArray(), ...note.rotation.toArray().slice(0, 3)],
    ghost: ghost.rotation.y,
    lamp: lights.lamp.position.toArray(),
    books: [...books.instanceMatrix.array],
    candy: [...candy.instanceMatrix.array],
    twitch: room.userData.items.twitch.value,
    sink: room.userData.items.drift.sink.value,
  };
}

// Everything an item reaction may light or tint.
function lighting({ room, lights }) {
  return {
    glow: room.userData.glow.map((g) => g.base),
    lamp: lights.lamp.intensity,
    fill: lights.ambient.intensity,
    bleed: room.userData.note.userData.bleed.value,
    frozen: room.userData.items.drift.frozen.value,
    ghost: room.getObjectByName('shelf-ghost').children.map((mesh) => mesh.material.color.getHex()),
    candy: room.getObjectByName('candy').material.color.getHex(),
  };
}

for (const tier of Object.values(TIERS)) {
  test(`${tier.name}: from the room view, a click on each item picks it, and the phone is never taken`, () => {
    const { camera, phone, boxes, THREE } = setup(tier);
    const ray = new THREE.Ray();
    const target = new THREE.Vector3();
    for (const item of boxes()) {
      const { min, max } = item.boxes[0];
      target.set((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
      ray.set(camera.position, target.clone().sub(camera.position).normalize());
      assert.equal(pickItem(ray, boxes()), item.id, item.id);
    }
    // Aimed at the phone, the phone is nearer than every box behind it.
    const raycaster = new THREE.Raycaster();
    new THREE.Box3().setFromObject(phone).getCenter(target);
    raycaster.set(camera.position, target.clone().sub(camera.position).normalize());
    const before = raycaster.intersectObject(phone, true)[0]?.distance;
    assert.ok(before < Infinity, 'the ray hits the phone');
    assert.equal(pickItem(raycaster.ray, boxes(), { before }), null);
    assert.deepEqual(boxes().map((item) => item.id).sort(), [...ITEM_IDS].sort());
  });

  test(`${tier.name}: every reaction adds at most one draw call and no shadow caster, on any frame`, () => {
    const scene = setup(tier);
    const rest = countDrawCalls(scene.scene);
    for (const reaction of Object.values(ITEM_REACTIONS)) {
      for (const [name, variant] of variantsOf(reaction)) {
        run(scene.channels, variant, {
          step: 50,
          each: (t) => {
            const now = countDrawCalls(scene.scene);
            assert.ok(now.main - rest.main <= 1, `${reaction.id} ${name} at ${t} ms: +${now.main - rest.main}`);
            assert.equal(now.casters, rest.casters, `${reaction.id} ${name} at ${t} ms adds a shadow caster`);
          },
        });
        assert.deepEqual(countDrawCalls(scene.scene), rest, `${reaction.id} ${name} leaves a draw call behind`);
      }
    }
  });

  test(`${tier.name}: each reaction leaves the room as it found it (the rolled sweet aside)`, () => {
    const scene = setup(tier);
    const before = snapshot(scene);
    const light = lighting(scene);
    for (const reaction of Object.values(ITEM_REACTIONS)) {
      if (reaction.id === 'candy') continue;
      for (const [name, variant] of variantsOf(reaction)) {
        run(scene.channels, variant);
        assert.deepEqual(snapshot(scene), before, `${reaction.id} ${name}`);
        assert.deepEqual(lighting(scene), light, `${reaction.id} ${name}`);
      }
    }
  });

  test(`${tier.name}: reduced motion moves nothing, on any frame; it only changes light`, () => {
    const scene = setup(tier);
    const before = snapshot(scene);
    for (const reaction of Object.values(ITEM_REACTIONS)) {
      let lit = false;
      const light = lighting(scene);
      run(scene.channels, reaction.reduced, {
        each: () => {
          assert.deepEqual(snapshot(scene), before, `${reaction.id} moved`);
          lit ||= JSON.stringify(lighting(scene)) !== JSON.stringify(light) || scene.room.userData.items.drift.frozen.value !== 0;
        },
      });
      // The window's and the TV's calm light changes are the haunts' decals.
      if (!['window', 'tv'].includes(reaction.id)) assert.ok(lit, `${reaction.id}: no light change`);
    }
  });
}

test('the lamp and the note redraw the shadow maps while they move; the rest never do', () => {
  const scene = setup(TIERS.high);
  for (const reaction of Object.values(ITEM_REACTIONS)) {
    const start = scene.shadows();
    run(scene.channels, reaction);
    const asked = scene.shadows() > start;
    assert.equal(asked, ['lamp', 'note'].includes(reaction.id), reaction.id);
  }
});

test('the candy bowl: one sweet rolls off onto the desk and stays; an interrupted roll goes back', () => {
  const scene = setup(TIERS.high);
  const candy = scene.room.getObjectByName('candy');
  const { THREE } = scene;
  const before = [...candy.instanceMatrix.array];
  run(scene.channels, ITEM_REACTIONS.candy);
  const after = [...candy.instanceMatrix.array];
  const changed = [];
  for (let i = 0; i < candy.count; i++) {
    if (before.slice(i * 16, i * 16 + 16).some((v, k) => Math.abs(v - after[i * 16 + k]) > 1e-6)) changed.push(i);
  }
  assert.equal(changed.length, 1, `sweets moved: ${changed}`);
  const m = new THREE.Matrix4().fromArray(after, changed[0] * 16);
  const at = new THREE.Vector3().setFromMatrixPosition(m);
  assert.ok(Math.abs(at.y - 0.06) < 1e-6, `lies on the desk: y ${at.y}`);
  assert.ok(Math.hypot(at.x - 2.5, at.z + 0.5) > 1, 'outside the bowl');

  // Eased back to rest half-way, the next sweet returns to the bowl.
  const mid = [...candy.instanceMatrix.array];
  for (let t = 0; t <= 900; t += 16) scene.channels.candyRoll.set(ITEM_REACTIONS.candy.tracks.candyRoll.sample(t));
  for (let v = 0.45; v > 0; v -= 0.05) scene.channels.candyRoll.set(v);
  scene.channels.candyRoll.set(0);
  assert.deepEqual([...candy.instanceMatrix.array], mid);
});

test('a note that has fallen onto the desk does not shiver; its ink still bleeds', () => {
  const scene = setup(TIERS.high);
  const { note } = scene.room.userData;
  note.position.set(NOTE_END.x, NOTE_END.y, NOTE_END.z);
  note.rotation.set(NOTE_END.rx, NOTE_END.ry, NOTE_END.rz);
  const pose = [...note.position.toArray(), ...note.rotation.toArray().slice(0, 3)];
  let bled = 0;
  run(scene.channels, ITEM_REACTIONS.note, {
    each: () => {
      assert.deepEqual([...note.position.toArray(), ...note.rotation.toArray().slice(0, 3)], pose);
      bled = Math.max(bled, note.userData.bleed.value);
    },
  });
  assert.equal(bled, 1);
});

test('the ghost looks away toward the window, then snaps back to face the camera where it stood', () => {
  const scene = setup(TIERS.high);
  const ghost = scene.room.getObjectByName('shelf-ghost');
  const start = ghost.rotation.y;
  let away = start;
  run(scene.channels, ITEM_REACTIONS.ghost, { each: () => (away = Math.min(away, ghost.rotation.y)) });
  assert.ok(start - away > 0.7, `looked away ${start - away} rad`);
  assert.equal(ghost.rotation.y, start);
});
