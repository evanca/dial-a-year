import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createReactionPlayer } from '../../src/motion/index.js';
import { CHANNELS, REACTIONS } from '../../src/reactions/phone.js';
import { windowLook, STRIKE_SKY_MIN, LEVEL_CURVE } from '../../src/lightning/window-look.js';
import { flashPlan } from '../../src/lightning/flash.js';

// Plays a reaction frame by frame (8 ms) onto plain values and returns the
// player and every frame's window and flash channels.
function play(reaction, { reduced = false, gentle = false, until = 3500 } = {}) {
  const values = { ...CHANNELS };
  const channels = Object.fromEntries(Object.entries(CHANNELS).map(([name, rest]) => [name, { rest, set: (v) => (values[name] = v) }]));
  const player = createReactionPlayer({ channels, preference: { reduced }, intensity: () => (gentle ? 'gentle' : 'normal') });
  player.play(reaction, { now: 0 });
  const frames = [];
  for (let now = 0; now <= until; now += 8) {
    player.update(now);
    frames.push({ now, window: values.window, lightning: values.lightning });
  }
  return { player, values, frames };
}

test('at rest the sky and glass are at their own colours', () => {
  assert.equal(windowLook(CHANNELS.window, CHANNELS.lightning), 1);
});

for (const reduced of [false, true]) {
  test(`lights-out leaves the visible window at 15%, and S01's reset brings it back${reduced ? ' (reduced motion)' : ''}`, () => {
    const { player, values, frames } = play(REACTIONS.lightsOut, { reduced });
    // The sky and glass follow the window channel down to its 15% (through
    // the tone-mapping curve), and never below.
    assert.equal(values.window, 0.15);
    const end = windowLook(values.window, values.lightning);
    assert.equal(end, 0.15 ** LEVEL_CURVE);
    assert.ok(end <= 1 / 3, `window look ${end.toFixed(2)} at the end`);
    assert.ok(frames.every((f) => windowLook(f.window, f.lightning) >= end - 1e-9));
    // The next S01 resets the room (exit-stage.js `entrance`, the title
    // card's button): the window is at full again.
    player.reset();
    assert.equal(windowLook(values.window, values.lightning), 1);
  });
}

test('the future strike flares the sky to at least STRIKE_SKY_MIN over rest, sag and all', () => {
  const { frames } = play(REACTIONS.future);
  const peak = frames.reduce((a, f) => (f.lightning > a.lightning ? f : a));
  assert.ok(peak.window < 1, 'the window is still sagged at the peak');
  const sky = windowLook(peak.window, peak.lightning);
  assert.ok(sky - 1 >= STRIKE_SKY_MIN, `sky ${sky.toFixed(2)}× rest at the peak`);
  // And as much again over the sagged window just before it: a flare.
  const before = frames.filter((f) => f.now < peak.now && f.lightning === 0).at(-1);
  assert.ok(sky - windowLook(before.window, 0) >= STRIKE_SKY_MIN, `sky ${sky.toFixed(2)}`);
});

test('reduced motion and Gentle: the sky glows, gentler than the strike', () => {
  const strike = Math.max(...play(REACTIONS.future).frames.map((f) => windowLook(f.window, f.lightning)));
  for (const options of [{ reduced: true }, { gentle: true }]) {
    const skies = play(REACTIONS.future, options).frames.map((f) => windowLook(f.window, f.lightning));
    const top = Math.max(...skies);
    assert.ok(top > 1 && top < strike, `glow ${top.toFixed(2)}`);
  }
});

test('ambient lightning brightens the sky from rest and leaves it at rest', () => {
  for (const kind of ['single', 'double', 'glow']) {
    const plan = flashPlan(kind, 0);
    assert.ok(windowLook(1, plan.level) > 1, kind);
    assert.equal(windowLook(1, plan.sample(plan.end + 1)), 1, kind);
  }
});
