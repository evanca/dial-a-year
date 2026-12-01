import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCuePlayer } from '../../src/audio/cue-player.js';
import { pickCues } from '../../src/audio/cues.js';

// A director that records what it is asked to play.
function fakeDirector() {
  const played = [];
  return {
    played,
    unlocked: true,
    onUnlock() {},
    decode: async (bytes) => ({ from: bytes }),
    play(options) {
      played.push(options);
      return { playing: true, stop() {}, fade() {} };
    },
  };
}

const fetch = async (url) => ({ ok: true, arrayBuffer: async () => url });

test('a stand-in plays its file with its rate; other cues at the normal rate', async () => {
  const director = fakeDirector();
  const cues = pickCues(['SFX_HUM_CUT_01', 'SFX_CLICK_01', 'amb/room_air_and_dust']);
  const player = createCuePlayer({ director, root: '/a/', cues, fetch });
  await player.play('SFX_HUM_CUT_01');
  await player.play('SFX_CLICK_01');
  await player.play('amb/room_air_and_dust');
  const [hum, click, air] = director.played;
  assert.equal(hum.buffer.from, '/a/sfx/kenney_switch_001.ogg');
  assert.equal(hum.rate, 0.5);
  assert.equal(click.rate, 1);
  assert.equal(air.buffer.from, '/a/ambience/freesound_window-rain-loop.ogg');
  assert.deepEqual([air.loop, air.rate, air.fadeIn], [true, 0.5, 1500]);
});
