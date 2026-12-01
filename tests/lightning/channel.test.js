import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFlashChannel } from '../../src/lightning/channel.js';
import { flashPlan } from '../../src/lightning/flash.js';
import { REACTIONS, FUTURE_FLASH } from '../../src/reactions/phone.js';

test('the shared flash channel takes the brighter source, never the sum', () => {
  const seen = [];
  const channel = createFlashChannel((level) => seen.push(level));
  channel.set('reaction', 0.4);
  channel.set('ambient', 0.13);
  assert.equal(channel.level, 0.4);
  channel.set('reaction', 0.05);
  assert.equal(channel.level, 0.13);
  channel.set('ambient', 0);
  assert.equal(channel.level, 0.05);
  channel.set('reaction', 0);
  assert.equal(channel.level, 0);
  assert.deepEqual(seen, [0.4, 0.4, 0.13, 0.05, 0]);
});

test('an ambient flash during the future strike never lifts the strike', () => {
  // Every pairing of the strike with an ambient flash, frame by frame.
  const strike = REACTIONS.future.tracks.lightning;
  for (const kind of ['single', 'double', 'glow']) {
    for (let offset = -1200; offset <= 1200; offset += 40) {
      const ambient = flashPlan(kind, offset);
      const channel = createFlashChannel();
      let peak = 0;
      for (let now = 0; now <= 2000; now += 8) {
        channel.set('reaction', strike.sample(now));
        channel.set('ambient', ambient.sample(now));
        peak = Math.max(peak, channel.level);
        assert.ok(channel.level <= Math.max(strike.sample(now), ambient.sample(now)) + 1e-12);
      }
      assert.ok(peak <= FUTURE_FLASH + 1e-9, `${kind} at ${offset}: ${peak}`);
    }
  }
});

test('the channel never goes below dark', () => {
  const channel = createFlashChannel();
  channel.set('reaction', -0.2);
  assert.equal(channel.level, 0);
});
