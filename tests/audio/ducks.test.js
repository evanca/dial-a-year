import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAudioDirector } from '../../src/audio/director.js';
import { DUCK_ATTACK_MS, DUCK_RELEASE_MS, MIN_RAMP_MS, createDuckSet, dbToGain } from '../../src/audio/ducks.js';
import { createSettingsStore } from '../../src/settings/store.js';
import { createFakeContext } from './fake-context.js';

function setup({ muted = false, intensity = 'standard' } = {}) {
  const settings = createSettingsStore({ storage: null, matchMedia: null });
  settings.set({ muted, intensity });
  let context = null;
  const director = createAudioDirector({ settings, createContext: () => (context = createFakeContext()) });
  director.unlock();
  return { settings, director, context };
}

// The duck gain after a bus, and its last ramp: [level, at (s)].
const duckGain = (director, bus) => director.buses[bus].outputs[0].gain;
const lastRamp = (param) => param.calls.filter(([kind]) => kind === 'ramp').at(-1)?.slice(1);
const near = (a, b) => Math.abs(a - b) < 1e-9;

const SILENCE = { buses: { ambience: -30 }, attack: 300, release: 1500 };

test('dB depths become gains, never above 1', () => {
  assert.ok(near(dbToGain(-20), 0.1));
  assert.ok(near(dbToGain(-4), 0.630957344480193));
  assert.equal(dbToGain(0), 1);
  assert.equal(dbToGain(6), 1, 'a duck cannot raise a bus');
});

test('a duck ramps its bus down to its depth over its attack, from where it is now', () => {
  const t = setup();
  t.context.currentTime = 5;
  t.director.duck('silence', SILENCE);
  const gain = duckGain(t.director, 'ambience');
  const [level, at] = lastRamp(gain);
  assert.ok(near(level, dbToGain(-30)));
  assert.ok(near(at, 5.3), 'attack 300 ms');
  // The ramp starts from the current value, so it never jumps.
  assert.deepEqual(gain.calls.at(-2), ['set', 1, 5]);
  assert.ok(near(t.director.ducked('ambience'), dbToGain(-30)));
  // Other buses are untouched.
  assert.equal(lastRamp(duckGain(t.director, 'music')), undefined);
  assert.equal(duckGain(t.director, 'voice').value, 1);
});

test('released, the bus recovers to its full level over the release', () => {
  const t = setup();
  t.director.duck('silence', SILENCE);
  t.context.currentTime = 12;
  t.director.unduck('silence');
  const gain = duckGain(t.director, 'ambience');
  assert.deepEqual(lastRamp(gain), [1, 13.5]);
  assert.equal(t.director.ducked('ambience'), 1);
  // A release time may be given at the end, and a second unduck is a no-op.
  t.director.duck('silence', SILENCE);
  t.director.unduck('silence', 400);
  assert.deepEqual(lastRamp(gain), [1, 12.4]);
  const calls = gain.calls.length;
  t.director.unduck('silence');
  assert.equal(gain.calls.length, calls);
});

test('default times are short but never a click', () => {
  const t = setup();
  t.director.duck('talk', { buses: { music: -8 } });
  assert.ok(near(lastRamp(duckGain(t.director, 'music'))[1], DUCK_ATTACK_MS / 1000));
  t.director.duck('snap', { buses: { foley: -8 }, attack: 0 });
  assert.ok(near(lastRamp(duckGain(t.director, 'foley'))[1], MIN_RAMP_MS / 1000));
  t.director.unduck('talk');
  assert.ok(near(lastRamp(duckGain(t.director, 'music'))[1], DUCK_RELEASE_MS / 1000));
  assert.ok(DUCK_ATTACK_MS >= MIN_RAMP_MS && DUCK_RELEASE_MS <= 500);
});

test('overlapping ducks: the deepest wins and they never stack', () => {
  const t = setup();
  const gain = duckGain(t.director, 'ambience');
  t.director.duck('talk', { buses: { ambience: -10 }, release: 300 });
  t.director.duck('silence', SILENCE);
  assert.ok(near(gain.value, dbToGain(-30)), 'not -40 dB');
  // A shallower duck under a deeper one changes nothing.
  const calls = gain.calls.length;
  t.director.duck('tension', { buses: { ambience: -4 } });
  assert.equal(gain.calls.length, calls);
  // The deep one ends: back up to the next deepest, over its own release.
  t.context.currentTime = 2;
  t.director.unduck('silence');
  assert.ok(near(lastRamp(gain)[0], dbToGain(-10)));
  assert.ok(near(lastRamp(gain)[1], 3.5));
  t.director.unduck('talk');
  assert.ok(near(gain.value, dbToGain(-4)));
  t.director.unduck('tension');
  assert.equal(gain.value, 1);
});

test('a duck asked for before unlock holds from the first sound', () => {
  const settings = createSettingsStore({ storage: null, matchMedia: null });
  let context = null;
  const director = createAudioDirector({ settings, createContext: () => (context = createFakeContext()) });
  director.duck('tension', { buses: { ambience: -4 } });
  director.unlock();
  assert.ok(near(duckGain(director, 'ambience').value, dbToGain(-4)));
  assert.equal(context.gains.length > 0, true);
});

for (const [label, options] of [['Mute', { muted: true }], ['Muted intensity', { intensity: 'muted' }]]) {
  test(`${label}: a duck and its release never raise the master off 0`, () => {
    const t = setup(options);
    t.director.duck('silence', SILENCE);
    t.director.unduck('silence');
    t.director.duck('talk', { buses: { ambience: -10, music: -8 } });
    t.director.unduck('talk');
    assert.equal(t.director.master.gain.value, 0);
    assert.ok(t.director.master.gain.calls.every(([kind, v]) => kind === 'cancel' || v === 0), JSON.stringify(t.director.master.gain.calls));
    // Every duck gain stays at or below 1.
    for (const bus of Object.keys(t.director.buses)) assert.ok(duckGain(t.director, bus).value <= 1);
  });
}

test('the duck set: depth per bus, release of what ended', () => {
  const set = createDuckSet();
  assert.equal(set.set('a', { buses: { ambience: -20 }, attack: 50 }), 50);
  assert.ok(near(set.level('ambience'), 0.1));
  assert.equal(set.level('music'), 1);
  assert.equal(set.clear('a'), DUCK_RELEASE_MS);
  assert.equal(set.clear('a'), null);
  assert.equal(set.has('a'), false);
});
