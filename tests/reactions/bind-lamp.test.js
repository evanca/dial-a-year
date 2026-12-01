// Unit tests for the rest strengths of the lamp and the fill. main.js
// takes them once, right after addLights, before setupDare blacks the room
// (IN_BLACK), and hands them to bindLamp and bindPolaroid. Neither binding
// reads the lights for its rest, so a dip the other one has on the lamp can
// never be saved as rest.
//
// room-in-node.js registers the THREE → vendor hook for this whole file.
import { buildScene } from '../room/room-in-node.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TIERS } from '../../src/scene/quality.js';
import { pathToFileURL } from 'node:url';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const src = (path) => import(pathToFileURL(resolve(ROOT, path)).href);
const near = (a, b) => Math.abs(a - b) < 1e-9;

const tier = Object.values(TIERS)[0];

test('bindLamp: levels scale the rest strengths given, even when the lights are black at bind time', async () => {
  const { lights, restLevels } = buildScene(tier);
  const { bindLamp } = await src('src/scene/room/react/bind-lamp.js');
  assert.ok(restLevels.lamp > 0 && restLevels.fill > 0, 'rest strengths are on');

  // What setupDare does before the binds run.
  lights.lamp.intensity = 0;
  lights.ambient.intensity = 0;
  const { lampLevel, roomShade } = bindLamp(lights, restLevels);

  lampLevel(0.5);
  roomShade(0.5);
  assert.ok(near(lights.lamp.intensity, restLevels.lamp * 0.5));
  assert.ok(near(lights.ambient.intensity, restLevels.fill * 0.5));
  lampLevel(1);
  roomShade(1);
  assert.ok(near(lights.lamp.intensity, restLevels.lamp), 'lamp back at rest');
  assert.ok(near(lights.ambient.intensity, restLevels.fill), 'fill back at rest');
});

test('first lamp click while the polaroid has the lamp dipped: the lamp still returns to rest', async () => {
  const { room, lights, restLevels } = buildScene(tier);
  const { bindLamp } = await src('src/scene/room/react/bind-lamp.js');
  const { bindPolaroid } = await src('src/scene/haunts/bind-desk.js');
  const lampBinding = bindLamp(lights, restLevels);
  const polaroid = bindPolaroid(room, lights, restLevels);

  // The polaroid haunt dips the lamp, and the room's items stay clickable.
  polaroid.apply({ swapped: true, lamp: 0.9 });
  assert.ok(near(lights.lamp.intensity, restLevels.lamp * 0.9), 'the lamp is dipped');

  // The visit's first lamp click lands now. The click fades the polaroid at
  // once, while the lamp reaction keeps running (2.6 s) and ends after it.
  lampBinding.lampLevel(0.5);
  polaroid.rest();
  lampBinding.lampLevel(1);
  assert.ok(near(lights.lamp.intensity, restLevels.lamp),
    `lamp at rest: got ${lights.lamp.intensity}, want ${restLevels.lamp}`);
});

test('bindPolaroid: apply dips the lamp from rest and rest() restores it', async () => {
  const { room, lights, restLevels } = buildScene(tier);
  const { bindPolaroid } = await src('src/scene/haunts/bind-desk.js');
  lights.lamp.intensity = 0;
  const binding = bindPolaroid(room, lights, restLevels);

  binding.apply({ swapped: true, lamp: 0.5 });
  assert.ok(near(lights.lamp.intensity, restLevels.lamp * 0.5));
  binding.rest();
  assert.ok(near(lights.lamp.intensity, restLevels.lamp));
});
