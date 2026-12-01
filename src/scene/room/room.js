import * as THREE from 'three';
import { buildShell, buildDesk, WALL_Z, WALL_THICKNESS } from './shell.js';
import { buildWindow } from './window.js';
import { buildCurtains } from './curtains.js';
import { buildCorkboard } from './corkboard.js';
import { buildShelves } from './shelves.js';
import { buildLamp } from './lamp.js';
import { buildDust } from './dust.js';
import { buildPumpkin } from './props/pumpkin.js';
import { buildLavaLamp } from './props/lava-lamp.js';
import { buildCrt } from './props/crt.js';
import { buildDeskSet } from './props/desk-set.js';
import { driftWax } from './lava-drift.js';
import { mergeStatic } from '../geometry.js';
import { magazineTexture } from '../textures/props.js';

export { WALL_Z };

// The 90s Halloween bedroom.
// Parts that never move are merged into one mesh per material, so the
// whole room costs a few dozen draw calls.
//
// userData for the scene:
//   sky, note   parts reactions move or light
//   skyReady    resolves once the window's picture is drawn (window.js)
//   glow        emissive materials and the light channel each follows:
//               the hanging lamp follows `lamp`; the electric and candle
//               practicals (CRT, lava lamp, pumpkins) follow `dialGlow`
//               (the dare keeps part of them lit, lights.js) and, at rest, the idle flicker it is tagged with
//               (`flicker`: lamp, candle or crt; src/ambient/flicker.js)
//   practicals  where the practical lights sit, for tiers that light them
//   ambient     the idle room: `time`, the idle-clock uniform the rain,
//               dust and lava shaders read, and `crt`, the screen material
//               whose static moves
//   items       handles for the room item reactions, below
export function buildRoom(m, tier) {
  const room = new THREE.Group();
  const wallFront = WALL_Z + WALL_THICKNESS / 2;
  const glow = [];
  const practicals = [];
  const follow = (channel, list, flicker) => list.forEach((g) => glow.push({ ...g, channel, flicker }));
  const time = { value: 0 };

  const stormWindow = buildWindow(m, WALL_Z, { time, rain: tier.rain });
  const corkboard = buildCorkboard(m, wallFront);
  room.add(stormWindow, corkboard);
  room.userData.sky = stormWindow.userData.sky;
  room.userData.skyReady = stormWindow.userData.skyReady;
  room.userData.glass = stormWindow.userData.glass;
  room.userData.note = corkboard.userData.note;

  const lamp = buildLamp(m, tier);
  follow('lamp', lamp.userData.glow, 'lamp');

  const pumpkin = buildPumpkin(0.62);
  pumpkin.position.set(-5.2, 0.78 + 0.48, -1.3);
  follow('dialGlow', pumpkin.userData.glow, 'candle');
  practicals.push({ position: new THREE.Vector3(-5.0, 1.4, -0.6), color: 0xec5109, light: 'pumpkins' });

  const lava = buildLavaLamp();
  lava.position.set(3.1, 0, -2.75);
  follow('dialGlow', lava.userData.glow);
  driftWax(lava, time);
  practicals.push({ position: new THREE.Vector3(3.1, 1.3, -2.2), color: 0xeb38d3, light: 'lava' });

  const crt = buildCrt(m);
  crt.position.set(5.4, 0, -2.4);
  crt.rotation.y = -0.3;
  follow('dialGlow', crt.userData.glow, 'crt');
  crt.updateMatrixWorld();
  const { position: crtLight, color: crtColor } = crt.userData.light;
  practicals.push({ position: crt.localToWorld(crtLight.clone()), color: crtColor, light: 'crt' });

  const shelves = buildShelves(m, wallFront, tier);
  follow('dialGlow', shelves.userData.glow, 'candle');

  // A grinning-pumpkin poster on the wall right of the board.
  const poster = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 2.0),
    new THREE.MeshStandardMaterial({ map: magazineTexture(), roughness: 0.8 }),
  );
  poster.position.set(5.9, 4.6, wallFront + 0.01);
  poster.rotation.z = -0.03;

  // Only what stands on the desk near the phone casts shadows: every caster
  // is drawn again into each shadow map whenever the dial turns.
  const casters = new THREE.Group();
  casters.add(pumpkin, lava, crt, buildDeskSet(tier));
  const backdrop = new THREE.Group();
  const curtains = buildCurtains(m, WALL_Z);
  backdrop.add(poster, lamp, shelves, curtains);
  room.add(mergeStatic(casters, { castShadow: true }));
  room.add(mergeStatic(backdrop, { castShadow: false }));
  room.add(mergeStatic(buildDesk(m), { castShadow: false }));
  room.add(mergeStatic(buildShell(), { castShadow: false }));
  room.add(buildDust(tier.dust, time));

  room.userData.glow = glow;
  room.userData.practicals = practicals;
  room.userData.ambient = { time, crt: crt.userData.glow[0].material };
  // What the room item reactions (room/react/) drive that the merge
  // leaves no other way to reach: the desk pumpkin's, lava lamp's, TV's and
  // shelf candle's glowing materials, the wax drift and the curtain twitch.
  room.userData.items = {
    pumpkin: pumpkin.userData.glow.map((g) => g.material),
    lava: lava.userData.glow.map((g) => g.material),
    drift: lava.userData.glow[0].material.userData.drift,
    tv: crt.userData.glow.map((g) => g.material),
    shelfCandle: shelves.userData.glow.map((g) => g.material),
    twitch: curtains.userData.twitch,
  };
  return room;
}
