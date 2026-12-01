// The WebGL check (src/boot/webgl.js): the room needs WebGL 2; the probe
// context is released; ?nowebgl forces the fallback.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hasWebGL } from '../../src/boot/webgl.js';

const canvasWith = (context) => {
  const asked = [];
  return { asked, createCanvas: () => ({ getContext: (type) => (asked.push(type), context) }) };
};

test('a WebGL 2 context means the room can open, and the probe is released', () => {
  let lost = 0;
  const { asked, createCanvas } = canvasWith({ getExtension: (name) => (name === 'WEBGL_lose_context' ? { loseContext: () => lost++ } : null) });
  assert.equal(hasWebGL({ createCanvas }), true);
  assert.deepEqual(asked, ['webgl2']);
  assert.equal(lost, 1);
});

test('no context, or a canvas that throws, means no WebGL', () => {
  assert.equal(hasWebGL({ createCanvas: canvasWith(null).createCanvas }), false);
  assert.equal(hasWebGL({ createCanvas: () => { throw new Error('blocked'); } }), false);
});

test('?nowebgl forces the fallback without touching a canvas', () => {
  const { asked, createCanvas } = canvasWith({ getExtension: () => null });
  assert.equal(hasWebGL({ params: new URLSearchParams('nowebgl'), createCanvas }), false);
  assert.deepEqual(asked, []);
});
