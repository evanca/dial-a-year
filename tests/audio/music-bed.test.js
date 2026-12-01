import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cueLevel } from '../../src/audio/cues.js';
import { createMusicBed } from '../../src/audio/music-bed.js';
import { BOARD_MUSIC, followBoardMusic } from '../../src/board/music.js';
import { createCallSound } from '../../src/call/sound.js';
import { createSettingsStore } from '../../src/settings/store.js';

// Media elements that record their volume steps; timers that queue, so a
// test steps through a fade.
function rig({ muted = false } = {}) {
  const settings = createSettingsStore({ storage: null, matchMedia: null });
  settings.set({ muted });
  const made = [];
  const createAudio = (src) => {
    const audio = {
      src, paused: false, loop: false, volume: 1, steps: [],
      play: () => Promise.resolve(),
      pause() {
        this.paused = true;
      },
    };
    let volume = 1;
    Object.defineProperty(audio, 'volume', {
      get: () => volume,
      set: (v) => audio.steps.push((volume = v)),
    });
    made.push(audio);
    return audio;
  };
  const queue = [];
  const timers = { setTimeout: (fn) => queue.push(fn) };
  const run = () => {
    while (queue.length) queue.shift()();
  };
  return { settings, made, createAudio, timers, run };
}

const TENSION = 'music/decision_low_tension';

test('a music bed loops and rises from silence to the music layer\'s level, in steps', () => {
  const r = rig();
  const bed = createMusicBed({ settings: r.settings, root: '/a/', createAudio: r.createAudio, timers: r.timers });
  const audio = bed.play(TENSION);
  assert.equal(audio.src, '/a/music/suno_warning-tension.ogg');
  assert.equal(audio.loop, true);
  assert.equal(audio.volume, 0, 'it starts silent');
  r.run();
  assert.ok(Math.abs(audio.volume - cueLevel(TENSION)) < 1e-9);
  assert.ok(audio.steps.length > 10, 'a glide, not a jump');
  assert.equal(bed.play(TENSION), audio, 'asking again keeps the bed playing');
});

test('stop: the bed glides out over its fade and then stops', () => {
  const r = rig();
  const bed = createMusicBed({ settings: r.settings, root: '/a/', createAudio: r.createAudio, timers: r.timers });
  const audio = bed.play(TENSION);
  r.run();
  bed.stop();
  assert.equal(audio.paused, false, 'still fading');
  r.run();
  assert.equal(audio.volume, 0);
  assert.equal(audio.paused, true);
  assert.equal(bed.playing, null);
});

test('a new bed takes over: the old one fades out as the new one fades in', () => {
  const r = rig();
  const bed = createMusicBed({ settings: r.settings, root: '/a/', createAudio: r.createAudio, timers: r.timers });
  const first = bed.play(TENSION);
  const second = bed.play('music/caller_strange_waltz_reverse');
  r.run();
  assert.equal(first.paused, true);
  assert.equal(second.paused, false);
  assert.equal(bed.playing, 'music/caller_strange_waltz_reverse');
});

test('mute stops the bed at once; unmute brings the wanted bed back, faded in; muted, nothing starts', () => {
  const r = rig();
  const bed = createMusicBed({ settings: r.settings, root: '/a/', createAudio: r.createAudio, timers: r.timers });
  const audio = bed.play(TENSION);
  r.run();
  r.settings.set({ muted: true });
  assert.equal(audio.paused, true);
  assert.equal(bed.play(TENSION), null);
  r.settings.set({ muted: false });
  assert.equal(r.made.length, 2);
  assert.equal(r.made[1].volume, 0);
  assert.throws(() => bed.play('SFX_RING_01'), /not a music cue/);
});

test('the corkboard bed plays with the board, lowers while an artifact is open, and stops when the board is left', () => {
  const r = rig();
  const bed = createMusicBed({ settings: r.settings, root: '/a/', createAudio: r.createAudio, timers: r.timers });
  const listeners = [];
  let state = { name: 'TIME_TUNNEL' };
  const go = (name) => {
    const previous = state;
    state = { name };
    listeners.forEach((fn) => fn(state, previous));
  };
  followBoardMusic({ experience: { subscribe: (fn) => listeners.push(fn) }, music: bed });
  go('YEAR_BOARD_LOADING');
  go('YEAR_BOARD');
  r.run();
  const [audio] = r.made;
  assert.match(audio.src, /suno_corkboard-ambient\.mp3$/);
  const full = audio.volume;
  assert.ok(Math.abs(full - cueLevel(BOARD_MUSIC)) < 1e-9);
  go('ARTIFACT_OPEN');
  r.run();
  assert.ok(audio.volume < full / 2, 'reading: the bed steps back');
  go('YEAR_BOARD');
  r.run();
  assert.ok(Math.abs(audio.volume - full) < 1e-9);
  go('EXIT_PROMPT');
  assert.equal(audio.paused, false, 'the exit dialog is still the board');
  go('ENTRY');
  r.run();
  assert.equal(audio.paused, true);
  assert.equal(r.made.length, 1, 'one bed for the whole board');
});

test('the call\'s music beds: the warning bed fades with the effects; the chosen motif stops at the tunnel', () => {
  const r = rig();
  const sound = createCallSound({ settings: r.settings, root: '/a/', createAudio: r.createAudio, timers: r.timers });
  const warning = sound.effect(TENSION);
  assert.equal(warning.loop, true);
  sound.stopEffects();
  r.run();
  assert.equal(warning.paused, true);
  const motif = sound.effect('music/caller_strange_waltz_reverse');
  const hiss = sound.effect('amb/phone_line_hiss');
  assert.equal(hiss.loop, true, 'the line hiss loops from the registry');
  sound.stop(); // TIME_TUNNEL
  r.run();
  assert.ok(motif.paused && hiss.paused);
});
