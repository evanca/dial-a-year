import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rayBoxDistance, pickItem } from '../../src/reactions/items/pick.js';

// Picking a room item by its hit boxes.

const ray = (origin, direction) => {
  const length = Math.hypot(...direction);
  const [x, y, z] = direction.map((d) => d / length);
  return { origin: { x: origin[0], y: origin[1], z: origin[2] }, direction: { x, y, z } };
};
const box = (min, max) => ({ min, max });
const unit = box([-1, -1, -1], [1, 1, 1]);

test('a ray enters a box at the near face; misses and boxes behind give Infinity', () => {
  assert.equal(rayBoxDistance(ray([0, 0, 10], [0, 0, -1]), unit), 9);
  assert.equal(rayBoxDistance(ray([0, 0, 0], [0, 0, -1]), unit), 0, 'starting inside');
  assert.equal(rayBoxDistance(ray([0, 5, 10], [0, 0, -1]), unit), Infinity, 'passes above');
  assert.equal(rayBoxDistance(ray([0, 0, 10], [0, 0, 1]), unit), Infinity, 'box behind');
  assert.ok(Math.abs(rayBoxDistance(ray([10, 0, 10], [-1, 0, -1]), unit) - Math.SQRT2 * 9) < 1e-9, 'at an angle');
  assert.equal(rayBoxDistance(ray([2, 0, 10], [0, 0, -1]), unit), Infinity, 'parallel, outside');
});

const ITEMS = [
  { id: 'near', boxes: [box([-1, -1, 2], [1, 1, 3])] },
  { id: 'far', boxes: [box([-1, -1, -3], [1, 1, -2])] },
  { id: 'side', boxes: [box([4, -1, -1], [6, 1, 1]), box([-1, 4, -1], [1, 6, 1])] },
];

test('the nearest item along the ray wins', () => {
  assert.equal(pickItem(ray([0, 0, 10], [0, 0, -1]), ITEMS), 'near');
  assert.equal(pickItem(ray([0, 0, -10], [0, 0, 1]), ITEMS), 'far');
});

test('any of an item\'s boxes picks it; nothing under the pointer picks nothing', () => {
  assert.equal(pickItem(ray([5, 0, 10], [0, 0, -1]), ITEMS), 'side');
  assert.equal(pickItem(ray([0, 5, 10], [0, 0, -1]), ITEMS), 'side');
  assert.equal(pickItem(ray([20, 20, 10], [0, 0, -1]), ITEMS), null);
});

test('something nearer than every item (the phone) wins: `before` cuts the ray short', () => {
  const r = ray([0, 0, 10], [0, 0, -1]);
  assert.equal(pickItem(r, ITEMS, { before: 7.5 }), 'near', 'the near box starts at 7');
  assert.equal(pickItem(r, ITEMS, { before: 6 }), null, 'the phone is nearer');
  assert.equal(pickItem(r, ITEMS.slice(1), { before: 9 }), null, 'only the far box, behind the phone');
});
