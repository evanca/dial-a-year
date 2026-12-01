import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCueSound } from '../../src/audio/cue-sound.js';
import { cueLevel } from '../../src/audio/cues.js';
import { GAP_MS } from '../../src/board/arrival.js';
import { CREAK_GAP_MS, LAND_MS, PIN_CREAK, createPinSound } from '../../src/board/pin-sound.js';
import { setupBoard } from './setup.js';

// A pin sound on a hand clock, its timers queued for the test to run.
function rig({ reduced = false } = {}) {
  let t = 0;
  const played = [];
  const queued = [];
  const cleared = [];
  const sound = { play: (id) => played.push({ id, at: t }) };
  const creak = createPinSound({
    sound, reduced: () => reduced, now: () => t,
    later: (fn, ms) => queued.push({ fn, ms }), clear: (id) => cleared.push(id),
  });
  const run = () => queued.splice(0).forEach((q) => q.fn());
  return { creak, played, queued, cleared, run, at: (ms) => (t = ms) };
}

test('a staggered arrival creaks once per two drops, as each paper lands', () => {
  const r = rig();
  const creaks = [0, 1, 2, 3, 4, 5, 6].map((n) => r.creak.drop(n * GAP_MS));
  assert.deepEqual(creaks, [true, false, true, false, true, false, true]);
  assert.deepEqual(r.queued.map((q) => q.ms), [0, 2, 4, 6].map((n) => n * GAP_MS + LAND_MS));
  r.run();
  assert.deepEqual(r.played.map((p) => p.id), Array(4).fill(PIN_CREAK));
});

test('sparse drops still creak at most once per two', () => {
  const r = rig();
  const creaks = [0, 1000, 2000, 3000].map((ms) => (r.at(ms), r.creak.drop(0)));
  assert.deepEqual(creaks, [true, false, true, false]);
});

test('reduced motion: the sound still plays, unstaggered, and drops landing together make one creak', () => {
  const r = rig({ reduced: true });
  const creaks = [0, 0, 0, 0, 0, 0].map((d) => r.creak.drop(d));
  assert.deepEqual(creaks, [true, false, false, false, false, false]);
  assert.deepEqual(r.queued.map((q) => q.ms), [0], 'no landing delay, no stagger');
  r.at(CREAK_GAP_MS);
  assert.equal(r.creak.drop(0), true, 'a later drop creaks again');
});

test('dispose cancels creaks still waiting; no sound object means silence', () => {
  const r = rig();
  r.creak.drop(0);
  r.creak.dispose();
  assert.equal(r.cleared.length, 1);
  const silent = createPinSound({ now: () => 0, later: () => assert.fail('nothing to schedule') });
  assert.equal(silent.drop(0), false);
});

// The real cue sound (mute and intensity) under a mounted board.
function cueSound(values) {
  const made = [];
  const settings = {
    values,
    get soundOn() {
      return !values.muted && values.intensity !== 'muted';
    },
    subscribe: () => () => {},
  };
  const createAudio = (src) => {
    const audio = { src, volume: null, play: () => Promise.resolve(), pause() {} };
    made.push(audio);
    return audio;
  };
  return { made, sound: createCueSound({ settings, root: '/a/', createAudio }) };
}

test('the board creaks its pins through the cue sound, at the cue level for the intensity', async () => {
  const { made, sound } = cueSound({ muted: false, intensity: 'gentle' });
  const s = await setupBoard({ sound });
  await s.drain();
  s.win.runTimers();
  const drops = s.doc.running.filter((a) => a.options?.duration === 560).length;
  assert.ok(made.length >= 1, 'the pins creak');
  assert.ok(made.length <= Math.ceil(drops / 2), `at most one creak per two of ${drops} drops`);
  assert.ok(made.every((a) => a.src === '/a/sfx/kenney_pin-press.ogg'));
  assert.ok(made.every((a) => a.volume === cueLevel(PIN_CREAK, { intensity: 'gentle' })));
});

test('muted, or at Muted intensity, the board drops in silence; reduced motion still creaks', async () => {
  for (const values of [{ muted: true, intensity: 'standard' }, { muted: false, intensity: 'muted' }]) {
    const { made, sound } = cueSound(values);
    const s = await setupBoard({ sound });
    await s.drain();
    s.win.runTimers();
    assert.equal(made.length, 0);
  }
  const { made, sound } = cueSound({ muted: false, intensity: 'standard' });
  const s = await setupBoard({ sound, reduced: true });
  await s.drain();
  s.win.runTimers();
  assert.equal(made.length, 1, 'every drop lands at once: one creak');
});
