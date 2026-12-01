// The call's media-element sound ducks the room on the page's director: the
// dialogue rule while a line speaks, and the near-silence before the answer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAudioDirector } from '../../src/audio/director.js';
import { CUES, cueLevel } from '../../src/audio/cues.js';
import { DIALOGUE_DUCK, dbToGain } from '../../src/audio/ducks.js';
import { createCallSound } from '../../src/call/sound.js';
import { createSettingsStore } from '../../src/settings/store.js';
import { createFakeContext } from '../audio/fake-context.js';

const near = (a, b) => Math.abs(a - b) < 1e-9;

function setup({ muted = false } = {}) {
  const settings = createSettingsStore({ storage: null, matchMedia: null });
  settings.set({ muted });
  let context = null;
  const director = createAudioDirector({ settings, createContext: () => (context = createFakeContext()) });
  director.unlock();
  const made = [];
  const createAudio = (src) => {
    const listeners = {};
    const audio = {
      src, paused: false, loop: false, volume: 1,
      play: () => Promise.resolve(),
      pause() {
        this.paused = true;
      },
      addEventListener: (type, fn) => (listeners[type] = fn),
      emit: (type) => listeners[type]?.(),
    };
    made.push(audio);
    return audio;
  };
  const sound = createCallSound({ settings, root: '/a/', mix: director, createAudio, timers: { setTimeout: (fn) => fn() } });
  const ramps = (bus) => director.buses[bus].outputs[0].gain.calls.filter(([k]) => k === 'ramp').map(([, v, at]) => [v, at]);
  return { settings, director, sound, made, ramps, get context() { return context; } };
}

test('a line ducks room ambience and music while it speaks, then the room recovers', async () => {
  const t = setup();
  const line = t.sound.voice('OP_CHOSEN_05');
  assert.ok(near(t.director.ducked('ambience'), dbToGain(DIALOGUE_DUCK.buses.ambience)));
  assert.ok(near(t.director.ducked('music'), dbToGain(DIALOGUE_DUCK.buses.music)));
  assert.equal(t.director.ducked('voice'), 1);
  t.made[0].emit('ended');
  await line.ended;
  assert.equal(t.director.ducked('ambience'), 1);
  assert.equal(t.director.ducked('music'), 1);
});

test('the call\'s own music bed steps back under a line and comes back after', () => {
  const t = setup();
  const bed = t.sound.effect('music/caller_strange_waltz_reverse');
  const full = cueLevel('music/caller_strange_waltz_reverse');
  assert.ok(near(bed.volume, full));
  t.sound.voice('OP_CHOSEN_05');
  assert.ok(near(bed.volume, full * 0.4));
  t.made.at(-1).emit('ended');
  assert.ok(near(bed.volume, full));
});

test('back-to-back lines hold the duck through the cut, never bumping the room up', () => {
  const t = setup();
  t.sound.voice('OP_CHOSEN_05');
  t.sound.voice('OP_CHOSEN_06');
  assert.equal(t.ramps('ambience').length, 1, 'one ramp down, none up between lines');
  t.sound.stopLine();
  assert.deepEqual(t.ramps('ambience').at(-1)[0], 1);
});

test('the near-silence: room ambience to −30 dB over 300 ms, back over 1500 ms', () => {
  const t = setup();
  t.context.currentTime = 20;
  t.sound.nearSilence(true);
  const [level, at] = t.ramps('ambience').at(-1);
  assert.ok(near(level, dbToGain(-30)));
  assert.ok(near(at, 20.3));
  assert.deepEqual(CUES.SFX_PRE_SILENCE_01.duck.buses, { ambience: -30 });
  t.context.currentTime = 30;
  t.sound.nearSilence(false);
  assert.deepEqual(t.ramps('ambience').at(-1), [1, 31.5]);
});

test('under the near-silence a line never raises the room: the deepest duck wins', () => {
  const t = setup();
  t.sound.nearSilence(true);
  t.sound.voice('OP_REPEAT_02');
  assert.ok(near(t.director.ducked('ambience'), dbToGain(-30)));
  t.made.at(-1).emit('ended');
  assert.ok(near(t.director.ducked('ambience'), dbToGain(-30)), 'still hushed after the line');
  // Music was ducked by the line alone, so it recovers.
  assert.equal(t.director.ducked('music'), 1);
});

test('the end of the call lifts the hush', () => {
  for (const end of ['stop', 'dispose']) {
    const t = setup();
    t.sound.nearSilence(true);
    t.sound[end]();
    assert.equal(t.director.ducked('ambience'), 1, end);
  }
});

test('muted: no line plays or ducks, the hush still holds, and the master stays at 0', () => {
  const t = setup({ muted: true });
  assert.equal(t.sound.voice('OP_REPEAT_02'), null);
  assert.equal(t.director.ducked('music'), 1);
  t.sound.nearSilence(true);
  t.sound.nearSilence(false);
  assert.equal(t.director.master.gain.value, 0);
  assert.ok(t.director.master.gain.calls.every(([kind, v]) => kind === 'cancel' || v === 0));
});

test('muting mid-line lets the dialogue duck go', () => {
  const t = setup();
  t.sound.voice('OP_REPEAT_02');
  t.settings.set({ muted: true });
  assert.equal(t.director.ducked('ambience'), 1);
  assert.equal(t.director.master.gain.value, 0);
});
