import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FOV, poseFor, SHOTS } from '../../src/motion/index.js';
import { shotFor } from '../../src/scene/camera-rig.js';

const NOTE = [3.3, 4.75, -3.31];

// Where a world point lands on screen, as fractions of width and height
// (0..1, top-left origin), for a camera at `pose` looking down -axis.
function project([px, py, pz, tx, ty, tz], [x, y, z], aspect) {
  const f = [tx - px, ty - py, tz - pz];
  const len = Math.hypot(...f);
  const fwd = f.map((v) => v / len);
  const right = [-fwd[2], 0, fwd[0]].map((v, _, a) => v / Math.hypot(a[0], a[2]));
  const up = [right[1] * fwd[2] - right[2] * fwd[1], right[2] * fwd[0] - right[0] * fwd[2], right[0] * fwd[1] - right[1] * fwd[0]];
  const d = [x - px, y - py, z - pz];
  const depth = d[0] * fwd[0] + d[1] * fwd[1] + d[2] * fwd[2];
  const tan = Math.tan((FOV * Math.PI) / 360);
  const sx = (d[0] * right[0] + d[1] * right[1] + d[2] * right[2]) / (depth * tan * aspect);
  const sy = (d[0] * up[0] + d[1] * up[1] + d[2] * up[2]) / (depth * tan);
  return [(sx + 1) / 2, (1 - sy) / 2];
}

test('the dare uses its own portrait shot on tall screens and S02_words elsewhere', () => {
  assert.equal(shotFor('dare', 390 / 844), 'S02_words_portrait');
  assert.equal(shotFor('dare', 1440 / 900), 'S02_words');
  assert.equal(shotFor('room', 390 / 844), 'S01_desk_portrait', 'the room keeps the window in frame');
  assert.equal(shotFor('room', 1440 / 900), 'S01_desk');
  assert.equal(shotFor('dial', 390 / 844), 'S03_dial');
});

test('on a 390x844 phone the note stays in frame, in the upper half above the ticket', () => {
  const aspect = 390 / 844;
  const [u, v] = project(poseFor(SHOTS.S02_words_portrait, aspect), NOTE, aspect);
  assert.ok(u > 0.05 && u < 0.95, `note x on screen: ${u.toFixed(2)}`);
  assert.ok(v > 0.25 && v < 0.5, `note y on screen: ${v.toFixed(2)}`);
  const [uOld] = project(poseFor(SHOTS.S01_desk, aspect), NOTE, aspect);
  assert.ok(uOld > 1, 'the room shot alone leaves the note out of frame');
});
