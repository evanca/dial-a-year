import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBatcher } from '../../src/year-data/batch.js';
import { manualFrames } from './fake-net.js';

test('a batch that throws is reported, and later pushes still deliver', () => {
  const frames = manualFrames();
  const applied = [];
  const errors = [];
  let broken = true;
  const batcher = createBatcher({
    schedule: frames.schedule,
    perTick: 1,
    onError: (err) => errors.push(err.message),
    apply(batch) {
      if (broken) {
        broken = false;
        throw new Error('listener broke');
      }
      applied.push(...batch);
    },
  });
  batcher.push('a');
  batcher.push('b');
  frames.frame();
  frames.frame();
  assert.deepEqual(errors, ['listener broke']);
  assert.deepEqual(applied, ['b'], 'the queue carried on after the throw');
  assert.equal(frames.waiting, false);
  batcher.push('c');
  assert.equal(frames.waiting, true, 'a new push schedules a new frame');
  frames.frame();
  assert.deepEqual(applied, ['b', 'c']);
});

test('at most perTick items per frame, in order', () => {
  const frames = manualFrames();
  const seen = [];
  const batcher = createBatcher({ schedule: frames.schedule, perTick: 2, apply: (b) => seen.push(b) });
  for (const x of [1, 2, 3, 4, 5]) batcher.push(x);
  frames.frame();
  frames.frame();
  frames.frame();
  assert.deepEqual(seen, [[1, 2], [3, 4], [5]]);
});
