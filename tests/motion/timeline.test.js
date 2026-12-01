import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTimeline } from '../../src/motion/index.js';

function record(timeline) {
  const fired = [];
  timeline.on('*', (event) => fired.push(event.skipped ? `${event.id}(skipped)` : event.id));
  return fired;
}

test('fires cues in time order, ties in list order, regardless of input order', () => {
  const timeline = createTimeline();
  const fired = record(timeline);
  timeline.play(
    [
      { at: 900, id: 'OP_VALID_01' },
      { at: 0, id: 'TXT_NOTE_01' },
      { at: 400, id: 'WHISPER_01' },
      { at: 400, id: 'TXT_AIR_01' },
    ],
    { now: 1000 },
  );

  timeline.update(1000);
  assert.deepEqual(fired, ['TXT_NOTE_01']);
  timeline.update(1400);
  assert.deepEqual(fired, ['TXT_NOTE_01', 'WHISPER_01', 'TXT_AIR_01']);
});

test('a late frame fires every skipped cue, still in order', async () => {
  const timeline = createTimeline();
  const fired = record(timeline);
  const done = timeline.play(
    [
      { at: 0, id: 'A_01' },
      { at: 100, id: 'B_01' },
      { at: 200, id: 'C_01' },
    ],
    { now: 0 },
  );

  assert.equal(timeline.update(5000), false);
  assert.deepEqual(fired, ['A_01', 'B_01', 'C_01']);
  assert.equal(await done, 'done');
});

test('visual and audio listeners on one cue both get it in the same update', () => {
  const timeline = createTimeline();
  const visual = [];
  const audio = [];
  timeline.on('OP_DIGITS_01', () => visual.push('tick'));
  timeline.on('OP_DIGITS_01', () => audio.push('line'));
  timeline.play([{ at: 50, id: 'OP_DIGITS_01' }], { now: 0 });

  timeline.update(49);
  assert.deepEqual([visual, audio], [[], []]);
  timeline.update(50);
  assert.deepEqual([visual, audio], [['tick'], ['line']]);
});

test('skip fires only the essential cues that were left, then stops', async () => {
  const timeline = createTimeline();
  const fired = record(timeline);
  const done = timeline.play(
    [
      { at: 0, id: 'START_01' },
      { at: 3000, id: 'FLYBY_01' },
      { at: 8000, id: 'ARRIVE_01', essential: true },
    ],
    { now: 0 },
  );
  timeline.update(10);

  timeline.finish();
  timeline.update(20000);

  assert.deepEqual(fired, ['START_01', 'ARRIVE_01(skipped)']);
  assert.equal(await done, 'finished');
});

test('playing a new sequence cancels the old one; its cues never fire', async () => {
  const timeline = createTimeline();
  const fired = record(timeline);
  const first = timeline.play([{ at: 500, id: 'OLD_01' }], { now: 0 });
  timeline.play([{ at: 500, id: 'NEW_01' }], { now: 100 });

  timeline.update(10000);

  assert.equal(await first, 'cancelled');
  assert.deepEqual(fired, ['NEW_01']);
});

test('a listener that starts a new sequence stops the old one mid-update', () => {
  const timeline = createTimeline();
  const fired = record(timeline);
  timeline.on('REDIAL_01', () => timeline.play([{ at: 0, id: 'FRESH_01' }], { now: 0 }));
  timeline.play(
    [
      { at: 0, id: 'REDIAL_01' },
      { at: 0, id: 'STALE_01' },
    ],
    { now: 0 },
  );

  timeline.update(0);
  timeline.update(0);

  assert.deepEqual(fired, ['REDIAL_01', 'FRESH_01']);
});

test('rejects cue IDs missing from the dialogue bible', () => {
  const timeline = createTimeline({ knownIds: new Set(['OP_VALID_01']) });
  assert.throws(() => timeline.play([{ at: 0, id: 'OP_VALDI_01' }], { now: 0 }), /Unknown cue "OP_VALDI_01"/);
});

test('a bad new sequence is refused without stopping the one already playing', () => {
  const timeline = createTimeline({ knownIds: new Set(['OP_CALL_01']) });
  const fired = record(timeline);
  timeline.play([{ at: 100, id: 'OP_CALL_01' }], { now: 0 });

  assert.throws(() => timeline.play([{ at: Infinity, id: 'OP_CALL_01' }], { now: 0 }), /finite/);
  timeline.update(100);

  assert.deepEqual(fired, ['OP_CALL_01']);
});
