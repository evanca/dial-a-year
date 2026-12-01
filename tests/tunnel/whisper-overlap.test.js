// The tunnel's whispers are text only (2026-11-23): every place shows its
// line, and none of them sounds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPlayer } from '../../src/tunnel/player.js';
import { FULL, TUNNEL_WHISPERS } from '../../src/tunnel/sequence.js';
import { fakeClock } from './fake-clock.js';

function run() {
  const clock = fakeClock();
  const played = [];
  const shown = [];
  const sound = { play: (id) => played.push(id), cut() {} };
  const player = createPlayer({
    draw() {}, black() {}, sound, reduced: false, loop: clock.loop, timers: clock.timers, onDone() {},
    captions: { show: (id, text) => shown.push([id, text]), clear() {} },
  });
  player.play();
  clock.advance(FULL.done + 500);
  return { played, shown };
}

test('every whisper place shows its line as text, at its place', () => {
  const { shown } = run();
  assert.deepEqual(shown.map(([id]) => id), TUNNEL_WHISPERS);
  for (const [, text] of shown) assert.ok(text, 'each place has its words');
});

test('no whisper place plays a sound', () => {
  const { played } = run();
  assert.deepEqual(played.filter((id) => id.startsWith('WHISPER_')), []);
  assert.ok(played.includes('TUNNEL_CLICK'), 'the other cues still sound');
});
