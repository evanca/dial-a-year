import * as THREE from 'three';
import { NOTE_POSITION } from './room/corkboard.js';
import { LAMP } from './room/lamp.js';

// Light plan: one warm amber key from the
// hanging lamp (the only light with soft shadows on every tier), a cool
// violet fill through the rainy window, and small practicals. Shadows stay
// warm or violet, never black.
//
// Returned by name so reactions can drive them (src/reactions/phone.js):
//   lamp       amber key over the desk
//   moon       violet window fill (the `window` reaction channel)
//   dialGlow   small warm light on the dial; the practicals follow it
//   rim        crimson edge behind the phone, faint at rest
//   noteLight  the pool of light on the warning note
//   flash      lightning through the window, dark at rest
//   levels     the lava lamp's, CRT's and pumpkins' own levels
//   practicalHold  share of rest the dare keeps in the practicals (0 at rest)
export function addLights(scene, room, tier) {
  const ambient = new THREE.HemisphereLight(0x5a54b8, 0x4a2410, 0.75);
  scene.add(ambient);

  const lamp = new THREE.SpotLight(0xffb066, 24, 16, 1.05, 0.7, 1.6);
  lamp.position.copy(LAMP);
  lamp.target.position.set(LAMP.x - 0.2, 0, LAMP.z + 0.6);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(tier.shadowMapSize, tier.shadowMapSize);
  lamp.shadow.bias = -0.0005;
  lamp.shadow.normalBias = 0.02;
  lamp.shadow.radius = 4;
  Object.assign(lamp.shadow.camera, { near: 0.5, far: 12 });
  scene.add(lamp, lamp.target);

  // The bulb also lights the wall and ceiling around it, without shadows.
  const spill = new THREE.PointLight(0xff9a50, 30, 14, 1.3);
  spill.position.copy(LAMP).add(new THREE.Vector3(0, 0.35, 0));
  scene.add(spill);

  const moon = new THREE.DirectionalLight(0x6a64e0, 2.4);
  moon.position.set(-11, 8, -12);
  moon.target.position.set(-1, 0, 0.5);
  moon.castShadow = tier.windowShadow;
  // Soft window light: a smaller map is enough.
  moon.shadow.mapSize.set(tier.shadowMapSize / 2, tier.shadowMapSize / 2);
  Object.assign(moon.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 45 });
  moon.shadow.bias = -0.0004;
  moon.shadow.normalBias = 0.02;
  moon.shadow.radius = 3;
  scene.add(moon, moon.target);

  // Warm side light on the phone from the upper left, as in the phone
  // reference: it models the body (lit left, shaded right) instead of
  // flattening it from the front.
  const dialGlow = new THREE.SpotLight(0xff9840, 9, 9, 0.42, 0.7, 2);
  dialGlow.position.set(-2.6, 3.0, 2.6);
  dialGlow.target.position.set(0, 0.7, 0.4);
  scene.add(dialGlow, dialGlow.target);

  const rim = new THREE.SpotLight(0xa0120c, 6, 9, 0.55, 0.7, 2);
  rim.position.set(-1.4, 1.6, -2.6);
  rim.target.position.set(0.2, 0.9, 0.3);
  scene.add(rim, rim.target);

  const noteLight = new THREE.SpotLight(0xffb070, 22, 9, 0.5, 0.9, 2);
  noteLight.position.set(NOTE_POSITION.x - 0.8, NOTE_POSITION.y + 2.6, NOTE_POSITION.z + 3);
  noteLight.target.position.copy(NOTE_POSITION);
  scene.add(noteLight, noteLight.target);

  // No shadow map: a flash lasts a few frames and must stay cheap.
  const flash = new THREE.DirectionalLight(0xd8d0ff, 0);
  flash.position.copy(moon.position);
  flash.target.position.copy(moon.target.position);
  scene.add(flash, flash.target);

  // Practicals light their own neighbourhood (≈ 0.6 m) on high tier only;
  // on low tier their emissive glow carries them. They follow `dialGlow`
  // and their own lights-out level (`levels`).
  const practicals = [];
  if (tier.practicalLights) {
    for (const { position, color, light: channel } of room.userData.practicals) {
      const light = new THREE.PointLight(color, 6, 4, 2);
      light.position.copy(position);
      scene.add(light);
      practicals.push({ light, base: light.intensity, channel });
    }
  }

  // Each practical's own level (0–1), set by the lava, crt and pumpkins
  // reaction channels (src/reactions/phone.js): lights-out turns them off
  // one by one. Glow entries and practicals name theirs as `light`/`channel`.
  const levels = { lava: 1, crt: 1, pumpkins: 1 };

  return { ambient, lamp, spill, moon, dialGlow, rim, noteLight, flash, practicals, levels, practicalHold: 0 };
}

// Keeps everything that glows in step with the light it belongs to, so the
// lamp's bulb dims with the lamp and the practicals with `dialGlow` (plus
// `practicalHold`, which the dare raises as it dims that light).
// Call before each render; cheap (a few multiplications). `flicker` holds
// the idle room's emissive multipliers by name (src/ambient/): a glow entry
// tagged `flicker: 'candle'` is multiplied by flicker.candle. Lights never
// flicker, only the emissive materials.
export function createGlowSync(lights, room) {
  const base = { lamp: lights.lamp.intensity, dialGlow: lights.dialGlow.intensity };
  const spillBase = lights.spill.intensity;
  return (flicker = {}) => {
    const level = {
      lamp: lights.lamp.intensity / base.lamp,
      dialGlow: lights.dialGlow.intensity / base.dialGlow + lights.practicalHold,
    };
    lights.spill.intensity = spillBase * level.lamp;
    for (const g of room.userData.glow) g.material.emissiveIntensity = g.base * level[g.channel] * (flicker[g.flicker] ?? 1);
    for (const p of lights.practicals) p.light.intensity = p.base * level.dialGlow;

    // Then each practical's own level, so lights-out (and any idle flicker,
    // which only multiplies) leaves an object that is off at 0.
    for (const g of room.userData.glow) if (g.light) g.material.emissiveIntensity *= lights.levels[g.light];
    for (const p of lights.practicals) if (p.channel) p.light.intensity *= lights.levels[p.channel];
  };
}
