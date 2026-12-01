import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHauntParam, previewFrame } from '../../src/haunts/preview.js';
import { createHauntScheduler } from '../../src/haunts/scheduler.js';
import { EFFECTS } from '../../src/haunts/effects/index.js';
import { sphereInside, screenWidth, MIN_PHOTO_PX } from '../../src/haunts/view.js';

test('?haunt=<id> names one effect; &hauntAt picks the moment; anything else is ignored', () => {
  assert.deepEqual(parseHauntParam('?haunt=handprint'), { id: 'handprint', at: null });
  assert.deepEqual(parseHauntParam('?quality=low&haunt=handprint&hauntAt=1200'), { id: 'handprint', at: 1200 });
  assert.deepEqual(parseHauntParam('?haunt=handprint&hauntAt=-5'), { id: 'handprint', at: null });
  assert.deepEqual(parseHauntParam('?haunt=pumpkin-flame&hauntAt=160'), { id: 'pumpkin-flame', at: 160 });
  assert.equal(parseHauntParam('?haunt=<img>'), null);
  assert.equal(parseHauntParam(''), null);
});

test('a preview frame holds the effect at its peak or a moment, under the settings', () => {
  const peak = previewFrame('handprint', null, { intensity: 'standard' });
  assert.equal(peak.pose.opacity, 1);
  assert.equal(previewFrame('handprint', null, { intensity: 'gentle' }).pose.opacity, 0.6);
  assert.equal(previewFrame('handprint', 0, {}).pose.opacity, 0);
  assert.equal(previewFrame('handprint', 99_999, {}).t, 8200, 'clamped to the effect');
  assert.equal(previewFrame('lava-face', null, { reduced: true }), null, 'skipped under reduced motion');
  assert.equal(previewFrame('nope', null, {}), null);
});

test('force() plays one named effect past the rules, silently if asked', () => {
  let now = 0;
  const cues = [];
  const s = createHauntScheduler({ effects: EFFECTS, clock: () => now, onCue: (id) => cues.push(id) });
  const ctx = { state: 'ENTRY', reading: false, intensity: 'standard', reduced: false, tier: 'low', inView: () => false };
  assert.equal(s.force('polaroid', ctx), 'polaroid', 'no visit, wrong state, wrong tier, out of view');
  now = 200;
  assert.equal(s.update(ctx).id, 'polaroid');
  assert.deepEqual(cues, ['horror/phone_ominous_click']);
  assert.equal(s.force('lava-face', { ...ctx, reduced: true }), null, 'its own settings still skip it');
  s.force('tv-silhouette', ctx, { silent: true });
  now = 400;
  s.update(ctx);
  assert.deepEqual(cues, ['horror/phone_ominous_click']);
});

// A unit cube frustum: |x|, |y|, |z| ≤ 1.
const BOX = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
  .map(([x, y, z]) => ({ normal: { x, y, z }, constant: 1 }));

test('the frustum check wants the whole effect inside the frame', () => {
  assert.equal(sphereInside(BOX, { x: 0, y: 0, z: 0 }, 0.5), true);
  assert.equal(sphereInside(BOX, { x: 0.8, y: 0, z: 0 }, 0.5), false, 'cut by the edge, as a portrait crop');
  assert.equal(sphereInside(BOX, { x: 3, y: 0, z: 0 }, 0.1), false);
  assert.equal(screenWidth({ x: -0.1 }, { x: 0.1 }, 600), 60);
  assert.equal(MIN_PHOTO_PX, 60);
});
