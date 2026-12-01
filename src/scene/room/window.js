import * as THREE from 'three';
import { skyTexture, rainTexture } from '../textures/window.js';
import { mergeStatic } from '../geometry.js';
import { rainGlassMaterial } from './rain-glass.js';

export const WINDOW = { left: -6.2, right: -2.8, bottom: 2.0, top: 7.0 };

// The sky plane, `depth` behind the wall, in room units. Its canvas
// (textures/window.js SKY_SIZE) has the same 5:7 shape, and the picture on
// it spans x -7.38..-2.98, y 1.27..7.88: past what both room shots see
// through the glass (S01_desk on a laptop, S01_desk_portrait on a phone;
// tests/room/window-sky.test.js), so the mansion and its lit window
// show on both. Close behind the wall, so the two angles see nearly the
// same part of the picture.
export const SKY = { x: -5.18, y: 4.575, width: 5.4, height: 7.56, depth: 1.25 };

// Rainy window: the haunted mansion far behind, rain on the glass, a grid
// of wooden glazing bars (their shadow falls on the desk) and a deep sill.
// `time` is the idle-clock uniform, `rain` the tier's detail. The sky's
// picture loads after the build: `userData.skyReady` resolves true once it
// is drawn (false if it failed), so the page can draw one more frame.
export function buildWindow(m, wallZ, { time = { value: 0 }, rain = 'full' } = {}) {
  const group = new THREE.Group();
  const { left, right, bottom, top } = WINDOW;
  const cx = (left + right) / 2;
  const cy = (bottom + top) / 2;
  const w = right - left;
  const h = top - bottom;

  const { texture, ready } = skyTexture();
  const sky = new THREE.Mesh(
    new THREE.PlaneGeometry(SKY.width, SKY.height),
    new THREE.MeshBasicMaterial({ map: texture, fog: false }),
  );
  sky.position.set(SKY.x, SKY.y, wallZ - SKY.depth);
  group.add(sky);
  group.userData.sky = sky;
  group.userData.skyReady = ready;

  // Rain runs down the glass on the idle clock (rain-glass.js).
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    rainGlassMaterial({ map: rainTexture(), time, width: w, height: h, detail: rain }),
  );
  glass.position.set(cx, cy, wallZ);
  group.add(glass);
  group.userData.glass = glass;

  const frame = new THREE.Group();
  const t = 0.16;
  const bars = [
    [w + t * 2, t, cx, top + t / 2, 0.26],
    [w + t * 2, t, cx, bottom - t / 2, 0.26],
    [t, h, left - t / 2, cy, 0.26],
    [t, h, right + t / 2, cy, 0.26],
    [0.08, h, cx - w / 6, cy, 0.12],
    [0.08, h, cx + w / 6, cy, 0.12],
    [w, 0.08, cx, bottom + h / 3, 0.12],
    [w, 0.08, cx, bottom + (2 * h) / 3, 0.12],
  ];
  for (const [bw, bh, x, y, d] of bars) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, d), m.darkWood);
    bar.position.set(x, y, wallZ + 0.02);
    frame.add(bar);
  }
  const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 0.14, 0.6), m.darkWood);
  sill.position.set(cx, bottom - 0.2, wallZ + 0.25);
  frame.add(sill);
  // One mesh: its shadow is drawn into the window light's map every update.
  group.add(mergeStatic(frame));
  return group;
}
