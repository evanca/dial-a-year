import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, STORAGE_KEY, createSettingsStore } from '../../src/settings/store.js';

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
}

function fakeMedia(matches) {
  const listeners = new Set();
  const media = {
    matches,
    addEventListener: (_, fn) => listeners.add(fn),
    removeEventListener: (_, fn) => listeners.delete(fn),
    flip(value) {
      media.matches = value;
      listeners.forEach((fn) => fn());
    },
  };
  return media;
}

test('reduced motion follows the OS until the player overrides it', () => {
  const media = fakeMedia(false);
  const store = createSettingsStore({ storage: fakeStorage(), matchMedia: () => media });
  assert.equal(store.motion.reduced, false);
  media.flip(true);
  assert.equal(store.motion.reduced, true);

  store.set({ reducedMotion: false });
  assert.equal(store.motion.reduced, false);
  media.flip(false);
  media.flip(true);
  assert.equal(store.motion.reduced, false, 'the override wins over the OS');

  store.set({ reducedMotion: null });
  assert.equal(store.motion.reduced, true, 'back to following the OS');
});

test('choices are saved and read back on the next visit', () => {
  const storage = fakeStorage();
  const first = createSettingsStore({ storage, matchMedia: () => fakeMedia(false) });
  first.set({ muted: false, captions: false, reducedMotion: true, intensity: 'gentle' });

  const next = createSettingsStore({ storage, matchMedia: () => fakeMedia(false) });
  assert.deepEqual(next.values, { muted: false, captions: false, reducedMotion: true, intensity: 'gentle' });
  assert.equal(next.motion.reduced, true);
});

test('nothing but the settings key is stored, and only the four settings', () => {
  const storage = fakeStorage();
  createSettingsStore({ storage, matchMedia: () => fakeMedia(false) }).set({ captions: false });
  assert.deepEqual([...storage.map.keys()], [STORAGE_KEY]);
  assert.deepEqual(Object.keys(JSON.parse(storage.map.get(STORAGE_KEY))).sort(), Object.keys(DEFAULTS).sort());
});

test('a first visit uses the defaults: muted, captions on, motion from the OS, standard', () => {
  const store = createSettingsStore({ storage: fakeStorage(), matchMedia: () => fakeMedia(false) });
  assert.deepEqual(store.values, DEFAULTS);
  assert.equal(store.soundOn, false);
});

test('a broken or tampered save falls back to defaults, field by field', () => {
  for (const raw of ['not json', 'null', '[1]', 'x'.repeat(5000)]) {
    const store = createSettingsStore({ storage: fakeStorage({ [STORAGE_KEY]: raw }), matchMedia: () => fakeMedia(false) });
    assert.deepEqual(store.values, DEFAULTS, raw.slice(0, 10));
  }
  const saved = JSON.stringify({ muted: 'no', captions: false, intensity: 'loud', extra: '<script>' });
  const store = createSettingsStore({ storage: fakeStorage({ [STORAGE_KEY]: saved }), matchMedia: () => fakeMedia(false) });
  assert.deepEqual(store.values, { ...DEFAULTS, captions: false });
});

test('storage that throws (private mode, full quota) still keeps choices for the visit', () => {
  const storage = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('quota'); } };
  const store = createSettingsStore({ storage, matchMedia: () => fakeMedia(false) });
  store.set({ muted: false });
  assert.equal(store.soundOn, true);
});

test('Muted intensity silences sound even when not muted', () => {
  const store = createSettingsStore({ storage: fakeStorage(), matchMedia: () => fakeMedia(false) });
  store.set({ muted: false });
  assert.equal(store.soundOn, true);
  store.set({ intensity: 'muted' });
  assert.equal(store.soundOn, false);
});

test('listeners hear each real change once; a no-op change is silent', () => {
  const store = createSettingsStore({ storage: fakeStorage(), matchMedia: () => fakeMedia(false) });
  const heard = [];
  store.subscribe((v) => heard.push(v.intensity));
  store.set({ intensity: 'gentle' });
  store.set({ intensity: 'gentle' });
  assert.deepEqual(heard, ['gentle']);
});

test('an invalid value is refused and changes nothing', () => {
  const store = createSettingsStore({ storage: fakeStorage(), matchMedia: () => fakeMedia(false) });
  assert.throws(() => store.set({ captions: true, intensity: 'loud' }), /invalid intensity/);
  assert.throws(() => store.set({ volume: 3 }), /invalid volume/);
  assert.deepEqual(store.values, DEFAULTS);
});
