import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CUES, cueLevel } from '../../src/audio/cues.js';
import { createCueSound } from '../../src/audio/cue-sound.js';
import { createMusicBed } from '../../src/audio/music-bed.js';
import { createCallSound } from '../../src/call/sound.js';
import { createExitSound } from '../../src/exit/sound.js';
import { createSettingsStore } from '../../src/settings/store.js';

// Mute applies everywhere: the director's master (tests/audio/director.test.js)
// and every media-element player. Each is checked twice: nothing starts while
// muted, and muting stops what is already playing.
function rig() {
  const settings = createSettingsStore({ storage: null, matchMedia: null });
  settings.set({ muted: false });
  const made = [];
  const createAudio = (src) => {
    const audio = { src, paused: false, loop: false, volume: 1, play: () => Promise.resolve(), pause() { this.paused = true; } };
    made.push(audio);
    return audio;
  };
  const timers = { setTimeout: () => {} };
  const players = {
    panel: createCueSound({ settings, root: '/a/', createAudio }),
    exit: createExitSound({ settings, root: '/a/', createAudio }),
    call: createCallSound({ settings, root: '/a/', createAudio, timers }),
    music: createMusicBed({ settings, root: '/a/', createAudio, timers }),
  };
  const playAll = () => {
    players.panel.play('sfx/paper_card_lift');
    players.exit.play('OP_LEAVE_02');
    players.exit.play('SFX_RING_FINAL_01');
    players.call.voice('OP_REPEAT_02');
    players.call.effect('SFX_HEARTBEAT_01', { loop: true });
    players.call.effect('music/caller_strange_waltz_reverse');
    players.music.play('music/year_board_ambient');
  };
  return { settings, made, playAll };
}

test('muting stops every media-element player at once', () => {
  const r = rig();
  r.playAll();
  assert.equal(r.made.length, 7);
  r.settings.set({ muted: true });
  for (const audio of r.made) assert.equal(audio.paused, true, audio.src);
});

test('while muted, or at Muted intensity, no player starts anything', () => {
  for (const values of [{ muted: true }, { muted: false, intensity: 'muted' }]) {
    const r = rig();
    r.settings.set(values);
    assert.equal(r.settings.soundOn, false);
    r.playAll();
    assert.equal(r.made.length, 0, JSON.stringify(values));
  }
});

test('every cue\'s level is 0 with sound off', () => {
  for (const id of Object.keys(CUES)) assert.equal(cueLevel(id, { soundOn: false }), 0, id);
});
