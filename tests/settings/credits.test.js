// The ElevenLabs free-plan credit (assets/licenses.md): `elevenlabs.io` shows
// once, in the Credits section of Settings, which every scene can open.
// No other screen names ElevenLabs (owner decision 2026-11-19).
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { mountSettings } from '../../src/settings/panel.js';
import { LAVA_FACE_ART, SPOTIFY_COVERS, SPOTIFY_NOTE, WINDOW_HAUNT_ART } from '../../src/settings/credits-text.js';
import { createSettingsStore } from '../../src/settings/store.js';
import { titleCard } from '../../src/entrance/title-card.js';
import { createFakeDocument, find, spokenText } from '../share/fake-dom.js';

let doc;
beforeEach(() => (doc = globalThis.document = createFakeDocument()));
afterEach(() => delete globalThis.document);

test('the title card does not name ElevenLabs', () => {
  const { node } = titleCard({ onChoose: () => {} });
  assert.ok(!/elevenlabs/i.test(spokenText(node)));
});

test('the Settings dialog holds the Credits section, with elevenlabs.io', () => {
  const store = createSettingsStore({ storage: null, matchMedia: null });
  const { dialog, dispose } = mountSettings({ store, parent: doc.body });
  const section = find(dialog, (n) => n.id === 'settings-credits');
  assert.ok(section, 'Credits section');
  assert.equal(section.textContent.split('elevenlabs.io').length, 2, 'once');
  dispose();
});

test('the Credits section says when Spotify loads', () => {
  const store = createSettingsStore({ storage: null, matchMedia: null });
  const { dialog, dispose } = mountSettings({ store, parent: doc.body });
  const section = find(dialog, (n) => n.id === 'settings-credits');
  assert.ok(section.textContent.includes(SPOTIFY_NOTE));
  assert.match(SPOTIFY_NOTE, /when you open a year’s music; Spotify may then set its own cookies/);
  // Spotify cover art: credited, shown from Spotify, linked to it.
  assert.ok(section.textContent.includes(SPOTIFY_COVERS));
  dispose();
});

test('the window haunt\'s art is credited once, in Credits, and logged (#316)', () => {
  const store = createSettingsStore({ storage: null, matchMedia: null });
  const { dialog, dispose } = mountSettings({ store, parent: doc.body });
  const section = find(dialog, (n) => n.id === 'settings-credits');
  assert.equal(section.textContent.split(WINDOW_HAUNT_ART).length, 2, 'once');
  dispose();
  assert.ok(readFileSync(new URL('../../assets/licenses.md', import.meta.url), 'utf8').includes(WINDOW_HAUNT_ART));
});

test('the lava face\'s art is credited once, in Credits, and logged (#317)', () => {
  const store = createSettingsStore({ storage: null, matchMedia: null });
  const { dialog, dispose } = mountSettings({ store, parent: doc.body });
  const section = find(dialog, (n) => n.id === 'settings-credits');
  assert.equal(section.textContent.split(LAVA_FACE_ART).length, 2, 'once');
  dispose();
  assert.ok(readFileSync(new URL('../../assets/licenses.md', import.meta.url), 'utf8').includes(LAVA_FACE_ART));
});

test('assets/licenses.md says where the credits live', () => {
  const md = readFileSync(new URL('../../assets/licenses.md', import.meta.url), 'utf8');
  assert.ok(md.includes('src/settings/credits-text.js'), 'points to the Credits section');
  assert.ok(!md.includes('No such screen exists yet'));
});

test('assets/licenses.md has a row for every shipped audio file, font family and the build tools', () => {
  const md = readFileSync(new URL('../../assets/licenses.md', import.meta.url), 'utf8');
  const audio = new URL('../../public/assets/audio/', import.meta.url);
  const files = readdirSync(audio, { recursive: true, withFileTypes: true }).filter((f) => f.isFile());
  assert.ok(files.length > 100, 'found the audio files');
  for (const f of files) assert.ok(md.includes(f.name), `${f.name} is not in assets/licenses.md`);
  for (const family of ['IM Fell English SC', 'Rock Salt', 'Special Elite', 'Atkinson Hyperlegible', 'Cormorant Garamond', 'Cormorant Infant', 'Courier Prime']) {
    assert.ok(md.includes(`| ${family} |`), family);
  }
  for (const name of ['three.js r170', 'esbuild', 'axe-core']) assert.ok(md.includes(name), name);
});
