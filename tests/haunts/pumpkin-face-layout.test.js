import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FACE_TEX, FACE_GLOW } from '../../src/scene/room/props/pumpkin-face-layout.js';

// Pins the face texture layout constants (src/scene/room/props/pumpkin.js)
// that src/scene/haunts/bind-pumpkin.js uses to position the lean shader.
// If faceTexture() is ever resized or its gradient moved, these will fail.

test('FACE_TEX matches the paint() call dimensions', () => {
  assert.equal(FACE_TEX.w, 512);
  assert.equal(FACE_TEX.h, 256);
});

test('FACE_GLOW matches the radial gradient in faceTexture()', () => {
  // paint(512, 256, ...) → w/2 = 256, h*0.55 = 140.8, inner 4, outer 70.
  assert.equal(FACE_GLOW.x, 256);
  assert.ok(Math.abs(FACE_GLOW.y - 140.8) < 1e-9, `expected 140.8, got ${FACE_GLOW.y}`);
  assert.equal(FACE_GLOW.inner, 4);
  assert.equal(FACE_GLOW.outer, 70);
});
