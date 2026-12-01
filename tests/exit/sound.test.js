import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createExitSound } from '../../src/exit/sound.js';
import { leaveCues, skipCues } from '../../src/exit/timing.js';
import { EXIT_LIGHTS, lightsOutNow } from '../../src/exit/lights.js';

function fakeSettings(soundOn) {
  const listeners = new Set();
  return {
    soundOn,
    subscribe: (fn) => (listeners.add(fn), () => listeners.delete(fn)),
    set(next) {
      this.soundOn = next;
      listeners.forEach((fn) => fn());
    },
  };
}

function fakeAudio() {
  const made = [];
  const createAudio = (src) => {
    const audio = { src, paused: false, play: () => Promise.resolve(), pause() { this.paused = true; } };
    made.push(audio);
    return audio;
  };
  return { made, createAudio };
}

test('plays a recorded line with sound on, one at a time', () => {
  const settings = fakeSettings(true);
  const { made, createAudio } = fakeAudio();
  const sound = createExitSound({ settings, root: '/audio/', createAudio });
  sound.play('OP_LEAVE_02');
  sound.play('OP_STAY_02');
  assert.equal(made.length, 2);
  assert.match(made[0].src, /^\/audio\/voice\/operator\/gemini_Go\.%20I'll%20keep/);
  assert.equal(made[0].paused, true, 'a new line cuts the last');
});

test('silent while muted; muting stops the line and the effects playing', () => {
  const settings = fakeSettings(false);
  const { made, createAudio } = fakeAudio();
  const sound = createExitSound({ settings, root: '/audio/', createAudio });
  assert.equal(sound.play('OP_STAY_02'), null);
  assert.equal(sound.play('SFX_RING_FINAL_01'), null);
  settings.set(true);
  sound.play('OP_STAY_02');
  sound.play('SFX_RING_FINAL_01');
  settings.set(false);
  assert.equal(made.length, 2);
  assert.ok(made.every((a) => a.paused));
});

test('a hang-up click overlaps the Operator line instead of cutting it, at the foley level', () => {
  const settings = fakeSettings(true);
  const { made, createAudio } = fakeAudio();
  const sound = createExitSound({ settings, root: '/audio/', createAudio });
  sound.play('OP_LEAVE_02');
  sound.play('SFX_HANGUP_01');
  sound.play('SFX_DISCONNECT_01');
  assert.equal(made.length, 3);
  assert.equal(made[0].paused, false, 'the line plays on');
  assert.equal(made[0].volume, 1);
  assert.ok(made[1].volume > 0 && made[1].volume < 0.5, 'a quiet click');
});

test('Leave fades at 4000 ms and leaves after the fade; reduced motion only shortens the fade', () => {
  const at = (cues, id) => cues.find((c) => c.id === id).at;
  const full = leaveCues(false);
  const reduced = leaveCues(true);
  assert.equal(at(full, 'EXIT_FADE'), 4000);
  assert.equal(at(full, 'EXIT_LEAVE'), 4800);
  assert.equal(at(reduced, 'EXIT_LEAVE'), 4400);
  for (const id of ['OP_LEAVE_01', 'SFX_HANGUP_01', 'EXIT_LIGHTS', 'SFX_RING_FINAL_01']) assert.equal(at(full, id), at(reduced, id), id);
  // A skip reaches the entrance well within 1300 ms of the key.
  assert.ok(at(skipCues(false), 'EXIT_LEAVE') <= 1300);
});

test('skipping puts out the same lights as lights-out, from where they are', () => {
  assert.deepEqual(EXIT_LIGHTS, ['lava', 'crt', 'pumpkins', 'lamp', 'dialGlow', 'noteLight', 'rim', 'window']);
  const reaction = lightsOutNow(300);
  for (const name of EXIT_LIGHTS) {
    const track = reaction.tracks[name].from(0.7);
    assert.equal(track.sample(0), 0.7);
    // Every glow goes dark; the window keeps its 15%.
    assert.equal(track.sample(300), name === 'window' ? 0.15 : 0, name);
  }
  assert.deepEqual(Object.keys(reaction.reduced.tracks), EXIT_LIGHTS);
});
