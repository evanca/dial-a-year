// S04's stillness duck on the page's director: room
// ambience 6 dB down over 1200 ms, back over 1200 ms, under the hush and the
// dialogue duck by the deepest-wins rule.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DIALOGUE_DUCK, dbToGain } from '../../src/audio/ducks.js';
import { createCallSound, STILL_DUCK } from '../../src/call/sound.js';
import { duckRig, near } from '../audio/duck-rig.js';

function setup(options) {
  const rig = duckRig(options);
  const sound = createCallSound({ settings: rig.settings, root: '/a/', mix: rig.director, createAudio: rig.createAudio, timers: { setTimeout: (fn) => fn() } });
  return { ...rig, sound };
}

test('the stillness: room ambience 6 dB down over 1200 ms, nothing else', () => {
  assert.deepEqual(STILL_DUCK.buses, { ambience: -6 });
  const t = setup();
  t.context.currentTime = 10;
  t.sound.still(true);
  const [level, at] = t.ramps('ambience').at(-1);
  assert.ok(near(level, dbToGain(-6)), `level ${level}`);
  assert.ok(Math.abs(level - 0.501) < 0.001, 'about half');
  assert.ok(near(at, 11.2), `ramp ends at ${at}`);
  for (const bus of ['music', 'voice', 'foley', 'stingers', 'historicalMedia']) assert.equal(t.director.ducked(bus), 1, bus);
});

test('backing out: the room ambience comes back up over 1200 ms', () => {
  const t = setup();
  t.sound.still(true);
  t.context.currentTime = 15;
  t.sound.still(false);
  assert.deepEqual(t.ramps('ambience').at(-1), [1, 16.2]);
  assert.equal(t.director.ducked('ambience'), 1);
});

test('the hush takes over from the stillness with no rise between, and lifts to the bed level', () => {
  const t = setup();
  t.sound.still(true);
  t.context.currentTime = 20;
  t.sound.nearSilence(true);
  const after = t.ramps('ambience').slice(1);
  assert.equal(after.length, 1, 'one ramp, straight down to the hush');
  assert.ok(near(after[0][0], dbToGain(-30)));
  t.context.currentTime = 30;
  t.sound.nearSilence(false);
  assert.deepEqual(t.ramps('ambience').at(-1), [1, 31.5], 'the wrong number brings the bed back, not −6 dB');
});

test('a line under the stillness: the deepest wins, and the room settles back to −6 dB', () => {
  const t = setup();
  t.sound.still(true);
  t.sound.voice('OP_VALID_02');
  assert.ok(near(t.director.ducked('ambience'), dbToGain(DIALOGUE_DUCK.buses.ambience)), 'the dialogue duck is deeper');
  t.made.at(-1).emit('ended');
  assert.ok(near(t.director.ducked('ambience'), dbToGain(-6)), 'not stacked, not lifted past the stillness');
  // The stillness set again (a repeat) does not dig deeper.
  t.sound.still(true);
  assert.ok(near(t.director.ducked('ambience'), dbToGain(-6)));
});

test('the end of the call lifts the stillness', () => {
  for (const end of ['stop', 'dispose']) {
    const t = setup();
    t.sound.still(true);
    t.sound[end]();
    assert.equal(t.director.ducked('ambience'), 1, end);
  }
});

test('muted: the stillness still holds, so Unmute finds the room still, and the master stays at 0', () => {
  const t = setup({ muted: true });
  t.sound.still(true);
  assert.ok(near(t.director.ducked('ambience'), dbToGain(-6)));
  t.sound.still(false);
  assert.equal(t.director.master.gain.value, 0);
  assert.ok(t.director.master.gain.calls.every(([kind, v]) => kind === 'cancel' || v === 0));
});
