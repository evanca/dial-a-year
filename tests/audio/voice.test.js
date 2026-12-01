import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createAudioDirector } from '../../src/audio/director.js';
import { createVoice } from '../../src/audio/voice.js';
import { mp3Ms } from './mp3-ms.js';
import { VOICE_FILES, VOICE_MS, VOICE_POOLS, VOICE_TEXT, voiceUrl, WHISPER_TAKES } from '../../src/audio/voice-cues.js';
import { createSettingsStore } from '../../src/settings/store.js';
import { createFakeContext } from './fake-context.js';

const VOICE_DIR = join(import.meta.dirname, '../../public/assets/audio/voice');

function setup({ missing = [] } = {}) {
  const settings = createSettingsStore({ storage: null, matchMedia: null });
  settings.set({ muted: false });
  const contexts = [];
  const director = createAudioDirector({ settings, createContext: () => contexts.push(createFakeContext()) && contexts.at(-1) });
  const fetched = [];
  const fetch = async (url) => {
    fetched.push(url);
    const ok = !missing.some((id) => url === voiceUrl(id, 'v/'));
    return { ok, arrayBuffer: async () => ({ url }) };
  };
  const voice = createVoice({ director, root: 'v/', fetch });
  return { director, voice, fetched, contexts, settings };
}

test('every mapped voice file exists on disk, and every voice file on disk is mapped', () => {
  const mapped = Object.entries(VOICE_FILES).filter(([, file]) => file);
  for (const [id, file] of mapped) assert.ok(existsSync(join(VOICE_DIR, file)), `${id}: ${file}`);
  const onDisk = ['operator'].flatMap((dir) => readdirSync(join(VOICE_DIR, dir)).map((f) => `${dir}/${f}`));
  assert.deepEqual(onDisk.filter((f) => !mapped.some(([, file]) => file === f)), [], 'a recording no cue plays');
  // The whispers are text only (2026-11-23): their recordings are gone.
  assert.deepEqual(readdirSync(VOICE_DIR).sort(), ['operator']);
});

test('every pool names takes with a file and a caption, the text-only whispers aside; slots with no take are the silent ones', () => {
  for (const [slot, pool] of Object.entries(VOICE_POOLS)) {
    assert.ok(pool.length > 0, slot);
    for (const id of pool) {
      if (slot.startsWith('WHISPER_')) assert.ok(!(id in VOICE_FILES), `${slot}: ${id} has no file`);
      else assert.ok(VOICE_FILES[id], `${slot}: ${id} has a file`);
      assert.ok(VOICE_TEXT[id], `${slot}: ${id} has a caption`);
    }
  }
  // No slot is silent: OP_DIAL_01 and OP_CALL_01 have no take and keep
  // their ElevenLabs recordings.
  const silent = Object.keys(VOICE_FILES).filter((id) => !VOICE_FILES[id] && !VOICE_POOLS[id]);
  assert.deepEqual(silent, []);
  assert.match(VOICE_FILES.OP_DIAL_01, /elevenlabs_/);
  assert.match(VOICE_FILES.OP_CALL_01, /elevenlabs_/);
  assert.equal(WHISPER_TAKES.length, 8);
  for (const id of ['WHISPER_01', 'WHISPER_02', 'WHISPER_03', 'WHISPER_04']) {
    assert.deepEqual(VOICE_POOLS[id], WHISPER_TAKES);
    assert.ok(!(id in VOICE_FILES), `${id} is not a voice cue`);
  }
});

test('voice URLs escape spaces and commas but keep the folder', () => {
  assert.equal(voiceUrl('OP_LEAVE_02', '../v/'), "../v/operator/gemini_Go.%20I'll%20keep%20your%20number.mp3");
  assert.equal(voiceUrl('OP_DIAL_01', '../v/'), '../v/operator/elevenlabs_Dial%20a%20year%20of%20the%20past%2C%20if%20you%20dare.mp3');
  assert.equal(voiceUrl('OP_VALID_01', '../v/'), null, 'a slot whose recording was removed plays its takes');
  assert.throws(() => voiceUrl('NOPE', 'v/'), /no file/);
});

test('before a gesture a line is fetched but never played, and no context is made', async () => {
  const t = setup();
  t.voice.preload(['AIR_COWARD_02']);
  assert.equal(await t.voice.say('AIR_COWARD_02'), null);
  assert.equal(t.contexts.length, 0);
  assert.equal(t.fetched.length, 1, 'fetched once, not again on say');
});

test('after unlock a line plays on the voice bus, decoded once', async () => {
  const t = setup();
  t.director.unlock();
  const handle = await t.voice.say('AIR_COWARD_02');
  assert.equal(handle.playing, true);
  const [source] = t.contexts[0].sources;
  assert.equal(source.outputs[0], t.director.buses.voice);
  await t.voice.say('AIR_COWARD_02');
  assert.equal(t.contexts[0].decoded.length, 1);
  assert.equal(handle.playing, false, 'a new line cuts the last');
});

test('stop() cancels a line still decoding, and a missing file stays silent', async () => {
  const t = setup({ missing: ['OP_DIAL_01'] });
  t.director.unlock();
  const pending = t.voice.say('AIR_COWARD_02');
  t.voice.stop();
  assert.equal(await pending, null);
  assert.equal(await t.voice.say('OP_DIAL_01'), null);
  assert.equal(t.contexts[0].sources.length, 0);
});

test('VOICE_MS is the real length of every recording, to 50 ms', () => {
  for (const [id, file] of Object.entries(VOICE_FILES).filter(([, f]) => f)) {
    const real = mp3Ms(join(VOICE_DIR, file));
    assert.ok(Math.abs(VOICE_MS[id] - real) <= 50, `${id}: table ${VOICE_MS[id]}, file ${real}`);
  }
});
