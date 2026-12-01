// S02's tension bed ducks the room ambience 4 dB while it plays,
// through the cue player's `duck`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAudioDirector } from '../../src/audio/director.js';
import { createCuePlayer } from '../../src/audio/cue-player.js';
import { CUES, cueLevel } from '../../src/audio/cues.js';
import { dbToGain } from '../../src/audio/ducks.js';
import { DARE_SOUNDS } from '../../src/dare/sound-cues.js';
import { TENSION_BED, TENSION_OUT_MS } from '../../src/dare/timing.js';
import { createSettingsStore } from '../../src/settings/store.js';
import { createFakeContext } from './fake-context.js';

const fetch = async (url) => ({ ok: true, arrayBuffer: async () => url });
const near = (a, b) => Math.abs(a - b) < 1e-9;

function setup({ muted = false, unlock = true } = {}) {
  const settings = createSettingsStore({ storage: null, matchMedia: null });
  settings.set({ muted });
  let context = null;
  const director = createAudioDirector({ settings, createContext: () => (context = createFakeContext()) });
  if (unlock) director.unlock();
  const timers = { setTimeout: (fn) => fn() };
  const player = createCuePlayer({ director, root: '/a/', cues: DARE_SOUNDS, fetch, timers });
  const ramps = () => director.buses.ambience.outputs[0].gain.calls.filter(([k]) => k === 'ramp').map(([, v, at]) => [v, at]);
  return { settings, director, player, ramps, get context() { return context; } };
}

test('the tension bed ducks room ambience 4 dB, crossfading over its 1500 ms rise', async () => {
  const t = setup();
  await t.player.play(TENSION_BED);
  const [[level, at]] = t.ramps();
  assert.ok(near(level, dbToGain(-4)));
  assert.equal(at, 1.5);
  // Only the ambience bus dips; music, foley and voice keep their level.
  for (const bus of ['music', 'foley', 'voice', 'stingers']) assert.equal(t.director.ducked(bus), 1, bus);
});

test('the bed itself still sounds at 0.25: its gain makes up for the duck', () => {
  const cue = CUES[TENSION_BED];
  assert.ok(Math.abs(cue.gain * dbToGain(cue.duck.buses.ambience) - 0.25) < 0.005);
  assert.ok(cue.gain <= 0.5, 'non-voice cues stay low');
  assert.ok(cueLevel(TENSION_BED) < 0.25, 'and well under full scale');
});

test('on Yes the room comes back as the bed leaves, over 1200 ms', async () => {
  const t = setup();
  await t.player.play(TENSION_BED);
  t.context.currentTime = 10;
  t.player.end(TENSION_BED, TENSION_OUT_MS);
  assert.deepEqual(t.ramps().at(-1), [1, 11.2]);
  assert.equal(t.director.ducked('ambience'), 1);
});

test('the title card lets the duck go with the loops, even for a bed that never decoded', async () => {
  const t = setup({ unlock: false });
  await t.player.play(TENSION_BED);
  assert.ok(near(t.director.ducked('ambience'), dbToGain(-4)), 'held before unlock');
  t.player.quiet(2000);
  assert.equal(t.director.ducked('ambience'), 1);
});

test('muted, the duck holds the room down and the master stays at 0', async () => {
  const t = setup({ muted: true });
  await t.player.play(TENSION_BED);
  t.player.end(TENSION_BED, TENSION_OUT_MS);
  assert.equal(t.director.master.gain.value, 0);
  assert.ok(t.director.master.gain.calls.every(([kind, v]) => kind === 'cancel' || v === 0));
});

test('a skip to the dare holds the duck once, however often the bed is asked for', async () => {
  const t = setup();
  t.player.bed(300);
  await t.player.play(TENSION_BED);
  assert.equal(t.ramps().length, 1);
});
