import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAudioDirector } from '../../src/audio/director.js';
import { BASE_LEVELS } from '../../src/audio/mix.js';
import { createSettingsStore } from '../../src/settings/store.js';
import { createFakeContext, pathToOutput } from './fake-context.js';

function setup({ muted = false, intensity = 'standard' } = {}) {
  const settings = createSettingsStore({ storage: null, matchMedia: null });
  settings.set({ muted, intensity });
  const contexts = [];
  const director = createAudioDirector({
    settings,
    createContext: () => {
      const c = createFakeContext();
      contexts.push(c);
      return c;
    },
  });
  return { settings, director, contexts, get context() { return contexts[0]; } };
}

const buffer = { duration: 2 };
const busGain = (director, name) => director.buses[name].gain.value;

test('no AudioContext exists until a user gesture unlocks audio', () => {
  const t = setup();
  t.director.play({ bus: 'voice', buffer });
  assert.equal(t.contexts.length, 0);
  t.director.unlock();
  t.director.unlock();
  assert.equal(t.contexts.length, 1, 'one context, however many gestures');
  assert.equal(t.context.resumes, 1, 'a running context is left alone');
  // Mobile browsers suspend audio on interruptions; the next gesture resumes it.
  t.context.state = 'interrupted';
  t.director.unlock();
  assert.equal(t.context.resumes, 2);
});

test('state and unlock() tell whether the browser let audio start', async () => {
  const t = setup();
  const changes = [];
  t.director.onStateChange((state) => changes.push(state));
  assert.equal(t.director.state, 'none');
  assert.equal(await t.director.unlock(), true);
  assert.equal(t.director.state, 'running');
  assert.deepEqual(changes, ['running']);
  // A browser that keeps it blocked (iOS, Safari): resume() changes nothing.
  t.context.state = 'suspended';
  t.context.resume = () => Promise.resolve();
  assert.equal(await t.director.unlock(), false);
  t.context.resume = () => Promise.reject(new Error('not allowed'));
  assert.equal(await t.director.unlock(), false);
});

test('a sound played before unlock is dropped, not queued', () => {
  const t = setup();
  const handle = t.director.play({ bus: 'stingers', buffer });
  t.director.unlock();
  assert.equal(t.context.sources.length, 0);
  assert.equal(handle.playing, false);
});

test('every bus routes through its duck gain, the master and a limiter to the speakers', () => {
  const t = setup();
  t.director.unlock();
  for (const name of Object.keys(BASE_LEVELS)) {
    assert.deepEqual(pathToOutput(t.director.buses[name]), ['gain', 'gain', 'compressor', 'destination'], name);
    assert.equal(t.director.buses[name].outputs[0].outputs[0], t.director.master, name);
    assert.equal(busGain(t.director, name), BASE_LEVELS[name], name);
  }
});

test('gain changes glide instead of jumping', () => {
  const t = setup();
  t.director.unlock();
  t.director.play({ bus: 'voice', buffer });
  const calls = t.director.buses.music.gain.calls.filter(([kind]) => kind !== 'cancel');
  assert.ok(calls.length > 0);
  assert.ok(calls.every(([kind]) => kind === 'target'), JSON.stringify(calls));
});

test('a voice line pauses music and ducks ambience until it ends', () => {
  const t = setup();
  t.director.unlock();
  t.director.play({ bus: 'music', buffer, loop: true });
  t.director.play({ bus: 'voice', buffer });
  assert.equal(busGain(t.director, 'music'), 0);
  assert.ok(busGain(t.director, 'ambience') < BASE_LEVELS.ambience);
  t.context.sources[1].end();
  assert.equal(busGain(t.director, 'music'), BASE_LEVELS.music);
  assert.equal(busGain(t.director, 'ambience'), BASE_LEVELS.ambience);
});

test('two overlapping voice lines keep the duck until both end', () => {
  const t = setup();
  t.director.unlock();
  t.director.play({ bus: 'voice', buffer });
  t.director.play({ bus: 'voice', buffer });
  t.context.sources[0].end();
  assert.equal(busGain(t.director, 'music'), 0);
  t.context.sources[1].end();
  assert.equal(busGain(t.director, 'music'), BASE_LEVELS.music);
});

test('a history clip pauses voice, music and stingers', () => {
  const t = setup();
  t.director.unlock();
  t.director.play({ bus: 'historicalMedia', buffer });
  for (const bus of ['voice', 'music', 'stingers']) assert.equal(busGain(t.director, bus), 0, bus);
  t.context.sources[0].end();
  assert.equal(busGain(t.director, 'voice'), BASE_LEVELS.voice);
});

test('stop() ends a sound once; a second stop or a late onended changes nothing', () => {
  const t = setup();
  t.director.unlock();
  const voice = t.director.play({ bus: 'voice', buffer });
  voice.stop();
  voice.stop();
  t.context.sources[0].end();
  assert.equal(voice.playing, false);
  assert.equal(busGain(t.director, 'music'), BASE_LEVELS.music);
  const other = t.director.play({ bus: 'voice', buffer });
  assert.equal(other.playing, true);
  assert.equal(busGain(t.director, 'music'), 0, 'the stale end did not undo the new duck');
});

test('mute and Muted intensity silence the master; unmuting restores the level', () => {
  const t = setup();
  t.director.unlock();
  assert.equal(t.director.master.gain.value, 1);
  t.settings.set({ muted: true });
  assert.equal(t.director.master.gain.value, 0);
  t.settings.set({ muted: false, intensity: 'muted' });
  assert.equal(t.director.master.gain.value, 0);
  t.settings.set({ intensity: 'standard' });
  assert.equal(t.director.master.gain.value, 1);
});

test('Gentle lowers the stinger bus live', () => {
  const t = setup();
  t.director.unlock();
  t.settings.set({ intensity: 'gentle' });
  assert.ok(busGain(t.director, 'stingers') < BASE_LEVELS.stingers);
});

test('setVolume scales the master and never goes above 1', () => {
  const t = setup();
  t.director.unlock();
  t.director.setVolume(0.5);
  assert.equal(t.director.master.gain.value, 0.5);
  t.director.setVolume(4);
  assert.equal(t.director.master.gain.value, 1);
});

test('with sound off a loop runs silently, and Unmute brings it in without a replay', () => {
  const t = setup({ muted: true });
  t.director.unlock();
  const rain = t.director.play({ bus: 'ambience', buffer, loop: true });
  assert.equal(rain.playing, true);
  assert.equal(t.director.master.gain.value, 0);
  t.settings.set({ muted: false });
  assert.equal(t.director.master.gain.value, 1);
  assert.equal(t.context.sources.length, 1);
});

test('onUnlock runs once audio exists, and at once if it already does', () => {
  const t = setup();
  const calls = [];
  t.director.onUnlock(() => calls.push('early'));
  const off = t.director.onUnlock(() => calls.push('removed'));
  off();
  assert.deepEqual(calls, []);
  t.director.unlock();
  t.director.unlock();
  t.director.onUnlock(() => calls.push('late'));
  assert.deepEqual(calls, ['early', 'late']);
});

test('an unknown bus is a programming error', () => {
  const t = setup();
  t.director.unlock();
  assert.throws(() => t.director.play({ bus: 'radio', buffer }), /unknown bus/);
});

test('dispose stops sounds, closes the context and stops following settings', () => {
  const t = setup();
  t.director.unlock();
  t.director.play({ bus: 'ambience', buffer, loop: true });
  t.director.dispose();
  assert.notEqual(t.context.sources[0].stopped, null);
  assert.equal(t.context.closed, true);
  assert.doesNotThrow(() => t.settings.set({ muted: true }));
});

test('a sound with its own level rises from silence and fades later, never a jump', () => {
  const t = setup();
  t.director.unlock();
  const handle = t.director.play({ bus: 'ambience', buffer, loop: true, gain: 0.4, fadeIn: 1500 });
  const level = t.context.sources[0].outputs[0];
  assert.equal(level.outputs[0], t.director.buses.ambience);
  assert.deepEqual(level.gain.calls[0], ['set', 0, 0]);
  assert.deepEqual(level.gain.calls.at(-1), ['target', 0.4, 0, 0.5]);
  handle.fade(0, 300);
  assert.deepEqual(level.gain.calls.at(-1), ['target', 0, 0, 0.1]);
  // A plain sound still feeds its bus directly.
  t.director.play({ bus: 'voice', buffer });
  assert.equal(t.context.sources[1].outputs[0], t.director.buses.voice);
});

test('a rate plays the buffer slower or faster; the default leaves it alone', () => {
  const t = setup();
  t.director.unlock();
  t.director.play({ bus: 'ambience', buffer, loop: true, gain: 0.25, rate: 0.5 });
  t.director.play({ bus: 'foley', buffer });
  assert.equal(t.context.sources[0].playbackRate.value, 0.5);
  assert.equal(t.context.sources[1].playbackRate.value, 1);
  assert.deepEqual(t.context.sources[1].playbackRate.calls, []);
});
