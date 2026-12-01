import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createReactionPlayer, createTimeline } from '../../src/motion/index.js';
import {
  CHANNELS, REACTIONS, reactionForYear, createFlashGate, FUTURE_FLASH, FUTURE_GLOW, FUTURE_STRIKE_MS,
} from '../../src/reactions/phone.js';
import { FRAME_RISE_LIMIT, frameRise } from '../../src/reactions/brightness.js';
import { PEAK as AMBIENT_PEAK } from '../../src/lightning/flash.js';

const VARIANTS = { standard: {}, reduced: { reduced: true }, gentle: { gentle: true } };
const YEARS = ['too-short', 'too-old', 'current', 'future', 'valid'];

// Plays one reaction frame by frame (8 ms) and records every channel, the
// modelled frame rise and the cues with their times.
function play(reaction, { reduced = false, gentle = false } = {}, { until = 3500, replays = [] } = {}) {
  const values = { ...CHANNELS };
  const channels = Object.fromEntries(Object.entries(CHANNELS).map(([name, rest]) => [name, { rest, set: (v) => (values[name] = v) }]));
  const timeline = createTimeline();
  const cues = [];
  const player = createReactionPlayer({ channels, timeline, preference: { reduced }, intensity: () => (gentle ? 'gentle' : 'normal') });
  let now = 0;
  timeline.on('*', (e) => cues.push({ id: e.id, at: now }));
  const gate = createFlashGate();
  gate(reaction, 0);
  player.play(reaction, { now: 0 });
  const frames = [];
  for (; now <= until; now += 8) {
    if (replays.includes(now) && gate(reaction, now)) player.play(reaction, { now });
    player.update(now);
    frames.push({ now, ...values, rise: frameRise(values) });
  }
  return { frames, cues };
}

const peakOf = (frames, key) => Math.max(...frames.map((f) => f[key]));

// A flash: the modelled frame brightness rising by more than a quarter of
// the limit and falling back, as WCAG 2.3.1 counts a pair of opposing
// changes. Returns the times of each rise's top.
function flashTimes(frames, step = FRAME_RISE_LIMIT / 4) {
  const tops = [];
  let low = frames[0].rise;
  let high = -Infinity;
  let rising = true;
  let top = 0;
  for (const f of frames) {
    if (rising) {
      if (f.rise > high) [high, top] = [f.rise, f.now];
      if (high - low >= step && f.rise <= high - step) {
        tops.push(top);
        rising = false;
        low = f.rise;
      }
      low = Math.min(low, f.rise);
    } else {
      low = Math.min(low, f.rise);
      if (f.rise >= low + step) [rising, high, top] = [true, f.rise, f.now];
    }
  }
  return tops;
}

test('the model matches what was measured in Chrome, and the old flash fails it', () => {
  // Never under a measurement, and close to it: an upper bound. The
  // ambient strike (0.13; the phone's +8.9%, over the laptop's +8.3%) and
  // the glow (0.08, laptop), window-heavy flash.
  for (const [level, ...measured] of [[0.13, 0.089, 0.083], [0.08, 0.052]]) {
    const rise = frameRise({ lightning: level });
    assert.ok(measured.every((m) => rise >= m) && rise - Math.max(...measured) < 0.006, `${level}: ${rise}`);
  }
  assert.equal(frameRise(CHANNELS), 0);
  // The flash this fix replaced: 1.0 standard, 0.3 reduced motion and Gentle.
  assert.ok(frameRise({ lightning: 1 }) > FRAME_RISE_LIMIT && frameRise({ lightning: 0.3 }) > FRAME_RISE_LIMIT);
});

for (const [variant, options] of Object.entries(VARIANTS)) {
  for (const kind of YEARS) {
    test(`${kind} (${variant}) keeps every frame within 10% of the room at rest`, () => {
      const { frames } = play(reactionForYear(kind), options);
      const peak = peakOf(frames, 'rise');
      assert.ok(peak <= FRAME_RISE_LIMIT, `${kind} ${variant}: frame-mean rise ${(peak * 100).toFixed(1)}%`);
    });
  }
}

test('year reactions only ever dim the lamp, dial glow, note light, window and practicals', () => {
  // These have no weight in frameRise; this keeps it an upper bound.
  const dimming = ['lamp', 'dialGlow', 'noteLight', 'window', 'lava', 'crt', 'pumpkins'];
  for (const [variant, options] of Object.entries(VARIANTS)) {
    for (const kind of YEARS) {
      const { frames } = play(reactionForYear(kind), options);
      for (const name of dimming) assert.ok(peakOf(frames, name) <= CHANNELS[name], `${kind} ${variant} raises ${name}`);
    }
  }
});

test('each year reaction caps its flash level', () => {
  const caps = { 'too-short': 0, 'too-old': 0, current: 0, valid: 0, future: FUTURE_FLASH };
  for (const [variant, options] of Object.entries(VARIANTS)) {
    for (const kind of YEARS) {
      const cap = variant === 'standard' || kind !== 'future' ? caps[kind] : FUTURE_GLOW;
      const level = peakOf(play(reactionForYear(kind), options).frames, 'lightning');
      assert.ok(level <= cap + 1e-9, `${kind} ${variant}: flash ${level}`);
    }
  }
  // Reduced motion and Gentle stay under the ambient lightning's own strike.
  assert.ok(FUTURE_GLOW < AMBIENT_PEAK);
});

test('no reaction flashes more than 3 times in any second, even resubmitted every 96 ms', () => {
  const replays = Array.from({ length: 40 }, (_, i) => i * 96);
  for (const [variant, options] of Object.entries(VARIANTS)) {
    for (const reaction of Object.values(REACTIONS)) {
      const tops = flashTimes(play(reaction, options, { until: 4000, replays }).frames);
      for (const t of tops) {
        const inSecond = tops.filter((u) => u >= t && u < t + 1000).length;
        assert.ok(inSecond <= 3, `${reaction.id} ${variant}: ${inSecond} flashes from ${t} ms`);
      }
      assert.ok(tops.length <= 1 || reaction.id === 'future', `${reaction.id} ${variant}: ${tops.length} flashes`);
    }
  }
});

test('the future strike is still dramatic: a dark beat first, a colour shift, a shake and thunder', () => {
  const { frames, cues } = play(REACTIONS.future);
  const at = (ms) => frames.find((f) => f.now >= ms);
  const strike = at(FUTURE_STRIKE_MS);
  const peak = frames.reduce((a, f) => (f.lightning > a.lightning ? f : a));

  // The room sags darker before the window flares, and is still dark at
  // the strike's peak.
  assert.equal(strike.lightning, 0);
  assert.ok(strike.lamp <= 0.5 && strike.dialGlow <= 0.5 && strike.window <= 0.6, 'dip');
  assert.ok(peakOf(frames.filter((f) => f.now < FUTURE_STRIKE_MS), 'lightning') === 0);
  assert.ok(peak.lamp <= 0.5 && peak.window <= 0.6);
  // Never weaker than the distant ambient lightning.
  assert.ok(peak.lightning >= AMBIENT_PEAK);
  // Cold blue at the strike.
  assert.ok(peakOf(frames, 'chill') === 1);
  // Phone shudder and camera shake, under 2 cm, starting with the strike.
  const shake = Math.max(...frames.map((f) => Math.hypot(f.shakeX, f.shakeY)));
  assert.ok(shake > 0.005 && shake <= 0.02, `shake ${shake}`);
  assert.ok(frames.filter((f) => f.now < FUTURE_STRIKE_MS).every((f) => f.shakeX === 0 && f.phoneTilt === 0));
  assert.ok(peakOf(frames, 'phoneTilt') > 0);
  // Thunder cracks with the strike.
  assert.deepEqual(cues.map((c) => c.id), ['SFX_THUNDER_01']);
  assert.ok(Math.abs(cues[0].at - FUTURE_STRIKE_MS) <= 8);
  // And everything is back at rest.
  for (const [name, rest] of Object.entries(CHANNELS)) assert.equal(frames.at(-1)[name], rest, name);
});

test('reduced motion and Gentle keep the thunder and the colour shift, with no dip', () => {
  for (const options of [VARIANTS.reduced, VARIANTS.gentle]) {
    const { frames, cues } = play(REACTIONS.future, options);
    assert.deepEqual(cues.map((c) => c.id), ['SFX_THUNDER_01']);
    assert.ok(peakOf(frames, 'chill') > 0.5);
    assert.ok(frames.every((f) => f.lamp === 1 && f.dialGlow === 1), 'no sag');
  }
  const gentle = play(REACTIONS.future, VARIANTS.gentle).frames;
  const reduced = play(REACTIONS.future, VARIANTS.reduced).frames;
  assert.ok(peakOf(gentle, 'phoneTilt') > 0 && peakOf(gentle, 'phoneTilt') <= 0.3 * Math.PI / 180 + 1e-9, 'half shudder');
  assert.ok(reduced.every((f) => f.phoneTilt === 0), 'no shudder');
});
