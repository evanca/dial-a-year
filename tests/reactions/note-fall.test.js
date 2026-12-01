import { test } from 'node:test';
import assert from 'node:assert/strict';
import { notePose, NOTE_START, NOTE_END } from '../../src/reactions/note-fall.js';

// The sheet as drawn in the app: 1.15 × 0.86, lower corners curled up
// to 0.12 toward the viewer (local +z).
const W = 1.15 / 2;
const H = 0.86 / 2;
const POINTS = [
  [-W, H, 0], [W, H, 0], [-W, -H, 0.12], [W, -H, 0.12], [0, -H, 0.05], [0, H, 0], [-W, 0, 0.02], [W, 0, 0.02],
];
const DESK_TOP = 0;
// How far the wall reaches out at (x, y), from src/scene/room/
// corkboard.js: cork 4.4 × 3.2 centred at (2.2, 4.4) with its face at -3.32
// (the note hangs at -3.31), a 0.16 frame around it whose bars reach -3.26,
// and bare wall at -3.4 elsewhere.
function wallFront(x, y) {
  const inside = (x0, x1, y0, y1) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
  if (inside(-0.16, 4.56, 2.64, 6.16) && !inside(0, 4.4, 2.8, 6.0)) return -3.26;
  if (inside(0, 4.4, 2.8, 6.0)) return -3.32;
  return -3.4;
}

// Three.js Euler order XYZ: v' = Rx · Ry · Rz · v.
function rotate([x, y, z], { rx, ry, rz }) {
  [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
  [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
  [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
  return [x, y, z];
}

function worldPoints(pose) {
  return POINTS.map((p) => {
    const [x, y, z] = rotate(p, pose);
    return [x + pose.x, y + pose.y, z + pose.z];
  });
}

test('starts exactly where the note is pinned and ends lying flat on the desk', () => {
  assert.deepEqual(notePose(0), NOTE_START);
  const end = notePose(1);
  for (const key of Object.keys(NOTE_END)) assert.ok(Math.abs(end[key] - NOTE_END[key]) < 1e-9, key);
});

test('no part of the sheet ever passes through the desk or the wall', () => {
  for (let i = 0; i <= 1000; i++) {
    const points = worldPoints(notePose(i / 1000));
    const lowest = Math.min(...points.map((p) => p[1]));
    assert.ok(lowest >= DESK_TOP - 1e-6, `below the desk at p=${i / 1000}: ${lowest.toFixed(4)}`);
    for (const [x, y, z] of points) {
      assert.ok(z > wallFront(x, y), `inside the wall at p=${i / 1000}: (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(3)})`);
    }
  }
});

test('lands curl-up, resting on the desk rather than floating above it', () => {
  const lowest = Math.min(...worldPoints(notePose(1)).map((p) => p[1]));
  assert.ok(lowest < 0.01, `floats ${lowest.toFixed(4)} above the desk`);
});

test('the fall is continuous: no frame jumps at 60 fps', () => {
  const frames = Math.round(1.7 * 60);
  let previous = notePose(0);
  for (let i = 1; i <= frames; i++) {
    const pose = notePose(i / frames);
    const step = Math.hypot(pose.x - previous.x, pose.y - previous.y, pose.z - previous.z);
    assert.ok(step < 0.15, `jumped ${step.toFixed(3)} at frame ${i}`);
    previous = pose;
  }
});

test('the note never snaps its rotation between frames at 60 fps', () => {
  const frames = Math.round(1.7 * 60);
  let previous = notePose(0);
  for (let i = 1; i <= frames; i++) {
    const pose = notePose(i / frames);
    for (const axis of ['rx', 'ry', 'rz']) {
      const step = Math.abs(pose[axis] - previous[axis]);
      assert.ok(step < 0.06, `${axis} snapped ${step.toFixed(3)} rad at frame ${i}`);
    }
    previous = pose;
  }
});

test('it sways while falling and settles still', () => {
  const sway = [0.3, 0.45, 0.6].map((p) => notePose(p).ry);
  assert.ok(sway.some((ry) => Math.abs(ry) > 0.1), 'no sway');
  assert.ok(Math.abs(notePose(0.999).ry) < 0.01);
});
