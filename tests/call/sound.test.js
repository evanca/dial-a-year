import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { CALL_SFX_FILES, callSoundUrl } from '../../src/call/sound-cues.js';
import { createCallSound } from '../../src/call/sound.js';
import { VOICE_POOLS } from '../../src/audio/voice-cues.js';
import { createSettingsStore } from '../../src/settings/store.js';

const AUDIO = join(import.meta.dirname, '../../public/assets/audio/');
// The call's voice slots; each plays a take, but OP_CALL_01 keeps its
// ElevenLabs recording.
// WHISPER_01 is not one: the whisper is text on the TV, with no voice.
const CALL_SLOTS = ['OP_VALID_01', 'OP_CALL_01', 'OP_REPEAT_01', 'OP_WRONG_01', 'OP_CHOSEN_01', 'OP_CHOSEN_02', 'OP_CHOSEN_03', 'OP_ABORT_01'];
const CALL_VOICES = [...new Set(CALL_SLOTS.flatMap((id) => VOICE_POOLS[id] ?? []))];

function fakeAudio() {
  const made = [];
  return {
    made,
    createAudio(src) {
      const listeners = {};
      const audio = {
        src, paused: false, loop: false,
        play: () => Promise.resolve(),
        pause() {
          this.paused = true;
        },
        addEventListener: (type, fn) => (listeners[type] = fn),
        emit: (type) => listeners[type]?.(),
      };
      made.push(audio);
      return audio;
    },
  };
}

function setup({ muted = false } = {}) {
  const settings = createSettingsStore({ storage: null, matchMedia: null });
  settings.set({ muted });
  const audio = fakeAudio();
  const timers = { setTimeout: (fn) => fn() };
  const sound = createCallSound({ settings, root: '/a/', createAudio: audio.createAudio, timers });
  return { settings, audio, sound };
}

test('every call voice take has its recording on disk; the slots have none of their own', () => {
  assert.equal(CALL_VOICES.length, 20);
  assert.throws(() => callSoundUrl('WHISPER_01', ''), /unknown sound cue/, 'the whisper has no voice');
  for (const id of CALL_SLOTS.filter((id) => id !== 'OP_CALL_01')) assert.equal(callSoundUrl(id, ''), null, id);
  assert.ok(existsSync(join(AUDIO, decodeURIComponent(callSoundUrl('OP_CALL_01', '')))), 'OP_CALL_01');
  for (const id of CALL_VOICES) {
    const url = callSoundUrl(id, '');
    assert.ok(existsSync(join(AUDIO, decodeURIComponent(url))), `${id}: ${url}`);
  }
});

test('effects with no file yet are wired but silent', () => {
  const { sound, audio } = setup();
  for (const id of Object.keys(CALL_SFX_FILES)) {
    assert.equal(callSoundUrl(id, '/a/'), CALL_SFX_FILES[id] ? callSoundUrl(id, '/a/') : null);
    assert.equal(sound.effect(id), CALL_SFX_FILES[id] ? audio.made.at(-1) : null);
  }
  assert.throws(() => callSoundUrl('SFX_NOPE', '/a/'), /unknown sound cue/);
});

test('muted, nothing plays and no line is spoken', () => {
  const { sound, audio } = setup({ muted: true });
  assert.equal(sound.voice('OP_REPEAT_02'), null);
  assert.equal(audio.made.length, 0);
  assert.equal(sound.speaking, false);
});

test('a voice line reports its end; muting cuts it and ends it at once', async () => {
  const { sound, audio, settings } = setup();
  const line = sound.voice('OP_REPEAT_02');
  assert.match(audio.made[0].src, /^\/a\/voice\/operator\/gemini_Back%20again/);
  assert.equal(sound.speaking, true);
  settings.set({ muted: true });
  assert.equal(audio.made[0].paused, true);
  assert.equal(sound.speaking, false);
  await line.ended;
});

test('a new line cuts the last; the line ends when its audio does', async () => {
  const { sound, audio } = setup();
  const first = sound.voice('OP_CHOSEN_05');
  const second = sound.voice('OP_CHOSEN_06');
  assert.equal(audio.made[0].paused, true);
  await first.ended;
  audio.made[1].emit('ended');
  await second.ended;
  assert.equal(sound.speaking, false);
});

// The chosen branch moves on when the chuckle ends, so its end must come
// however it stops: played out, failed, or cut by mute.
test('the chuckle reports its end, a failure or a mute; muted, it never plays', async () => {
  for (const stop of ['ended', 'error', 'mute']) {
    const { sound, audio, settings } = setup();
    const chuckle = sound.sting('SFX_CHUCKLE_01');
    assert.ok(chuckle, stop);
    let done = false;
    chuckle.ended.then(() => (done = true));
    await Promise.resolve();
    assert.equal(done, false, `still playing before ${stop}`);
    if (stop === 'mute') settings.set({ muted: true });
    else audio.made[0].emit(stop);
    await chuckle.ended;
  }
  assert.equal(setup({ muted: true }).sound.sting('SFX_CHUCKLE_01'), null);
});
