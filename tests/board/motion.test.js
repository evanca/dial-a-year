import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DROP, GAP_MS, createArrival } from '../../src/board/arrival.js';
import { shouldOpen } from '../../src/board/handoff.js';
import { setupBoard } from './setup.js';

const node = () => {
  const calls = [];
  return { calls, animate: (frames, options) => (calls.push({ frames, options }), {}) };
};

test('pin drops start at least 70 ms apart, in the order states arrive', () => {
  let t = 0;
  const arrival = createArrival({ now: () => t });
  const delays = [1, 2, 3].map(() => arrival.drop(node()));
  assert.deepEqual(delays, [0, GAP_MS, 2 * GAP_MS]);
  t = 1000;
  assert.equal(arrival.drop(node()), 0, 'a late arrival drops at once');
  const n = node();
  createArrival({ now: () => 0 }).drop(n);
  assert.deepEqual(n.calls[0].frames, DROP);
  assert.equal(n.calls[0].options.duration, 560);
});

test('reduced motion: 150 ms fades, no stagger, no develop; the board fades in faster', () => {
  const arrival = createArrival({ now: () => 0, reduced: () => true });
  const nodes = [node(), node(), node()];
  assert.deepEqual(nodes.map((n) => arrival.drop(n)), [0, 0, 0]);
  assert.ok(nodes.every((n) => n.calls[0].options.duration === 150 && !n.calls[0].frames.some((f) => f.translate)));
  const board = node();
  arrival.boardIn(board);
  assert.equal(board.calls[0].options.duration, 150);
  const face = { ...node(), querySelectorAll: () => [node()] };
  arrival.develop(face);
  assert.equal(face.calls.length, 0);
  const full = node();
  createArrival({ now: () => 0 }).boardIn(full);
  assert.equal(full.calls[0].options.duration, 600);
});

test('a board under reduced motion is marked so the CSS drops lift, lamp dip and sweep', async () => {
  const s = await setupBoard({ reduced: true });
  assert.equal(s.board.root.dataset.motion, 'reduced');
  const drops = s.doc.running.filter((a) => a.options?.duration === 560);
  assert.equal(drops.length, 0);
  const full = await setupBoard();
  assert.equal(full.board.root.dataset.motion, 'full');
  assert.ok(full.doc.running.some((a) => a.options?.duration === 560));
});

test('the selection guard: links and buttons never open; selected text inside or a 6 px drag does not', () => {
  const plain = { closest: () => null };
  const onLink = { closest: () => ({}) };
  assert.ok(shouldOpen({ target: plain }));
  assert.ok(!shouldOpen({ target: onLink }));
  assert.ok(!shouldOpen({ target: plain, selection: 'Back to', selectionInside: true }));
  assert.ok(shouldOpen({ target: plain, selection: 'Back to', selectionInside: false }), 'a selection elsewhere does not block');
  assert.ok(shouldOpen({ target: plain, moved: 5.9 }));
  assert.ok(!shouldOpen({ target: plain, moved: 6 }));
});
