import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLightning, GAP_MS, RETRY_MS, THUNDER_DELAY_MS } from '../../src/lightning/lightning.js';

// A repeatable random source: cycles through the given values.
const sequence = (...values) => {
  let i = 0;
  return () => values[i++ % values.length];
};

// Ticks from `from` to `to` every `step` ms (the page polls every 200 ms)
// and records every event.
function run(lightning, from, to, step = 200) {
  const events = [];
  const offs = [lightning.on('flash', (f) => events.push(['flash', f])), lightning.on('thunder', (t) => events.push(['thunder', t]))];
  for (let t = from; t <= to; t += step) lightning.tick(t);
  offs.forEach((off) => off());
  return events;
}
const flashes = (events) => events.filter(([type]) => type === 'flash').map(([, f]) => f);

test('ambient flashes come every 25–60 s, at random', () => {
  const lightning = createLightning({ random: sequence(0.1, 0.9, 0.5, 0.0, 1.0, 0.7, 0.3) });
  const starts = flashes(run(lightning, 0, 600_000)).map((f) => f.start);
  assert.ok(starts.length >= 10, `only ${starts.length} flashes in 10 min`);
  assert.ok(starts[0] >= GAP_MS[0] && starts[0] <= GAP_MS[1] + 200);
  for (let i = 1; i < starts.length; i++) {
    const gap = starts[i] - starts[i - 1];
    assert.ok(gap >= GAP_MS[0] && gap <= GAP_MS[1] + 200, `gap ${gap}`);
  }
  // Not a metronome: the gaps differ.
  const gaps = new Set(starts.slice(1).map((s, i) => Math.round((s - starts[i]) / 1000)));
  assert.ok(gaps.size > 2);
});

test('the same random source gives the same storm', () => {
  const storm = () => flashes(run(createLightning({ random: sequence(0.3, 0.8, 0.2) }), 0, 300_000)).map((f) => [f.start, f.kind]);
  assert.deepEqual(storm(), storm());
});

test('never more than 3 flashes in any second, even with a double flicker and repeated triggers', () => {
  const lightning = createLightning({ random: () => 0.1 });
  const peaks = [];
  lightning.on('flash', (f) => peaks.push(...f.peaks));
  // Mash the on-demand trigger every 50 ms for 5 s.
  for (let t = 0; t < 5000; t += 50) lightning.trigger(t, { double: t % 100 === 0 });
  assert.ok(peaks.length > 3);
  peaks.sort((a, b) => a - b);
  for (let i = 0; i + 3 < peaks.length; i++) assert.ok(peaks[i + 3] - peaks[i] >= 1000, `4 peaks within ${peaks[i + 3] - peaks[i]} ms`);
});

test('a double flicker is chosen sometimes; standard flashes are violet-white strikes, not a glow', () => {
  const lightning = createLightning({ random: sequence(0.5, 0.1, 0.5, 0.9) });
  const kinds = flashes(run(lightning, 0, 400_000)).map((f) => f.kind);
  assert.ok(kinds.includes('double') && kinds.includes('single'), kinds.join());
  assert.ok(!kinds.includes('glow'));
});

test('Gentle intensity: no lightning at all, and no burst when Standard returns', () => {
  let mode = 'off';
  const lightning = createLightning({ random: () => 0.5, mode: () => mode });
  assert.equal(lightning.nextAt, null);
  assert.equal(flashes(run(lightning, 0, 300_000)).length, 0);
  assert.equal(lightning.trigger(300_000), null, 'even on demand');
  mode = 'standard';
  const back = run(lightning, 300_200, 300_200 + GAP_MS[0] - 400);
  assert.equal(flashes(back).length, 0, 'waits a full gap after Gentle ends');
  assert.ok(flashes(run(lightning, 300_200 + GAP_MS[0], 300_200 + GAP_MS[1] + 400)).length >= 1);
});

test('reduced motion: every flash is the soft slow glow', () => {
  const lightning = createLightning({ random: sequence(0.2, 0.1), mode: () => 'reduced' });
  const all = flashes(run(lightning, 0, 300_000));
  assert.ok(all.length > 0);
  for (const f of all) {
    assert.equal(f.kind, 'glow');
    assert.ok(f.level < 0.13);
  }
  assert.equal(lightning.trigger(400_000, { double: true }).kind, 'glow', 'no double flicker on demand either');
});

test('pauses while the player must read: a due flash waits, then comes once it is quiet', () => {
  let reading = true;
  const lightning = createLightning({ random: () => 0.5, quiet: () => reading });
  const due = lightning.nextAt;
  assert.equal(flashes(run(lightning, 0, due + 120_000)).length, 0, 'nothing during a long dialog');
  reading = false;
  const closed = due + 120_200;
  const after = flashes(run(lightning, closed, closed + RETRY_MS[1] + 400));
  assert.equal(after.length, 1);
  assert.ok(after[0].start - closed >= 0 && after[0].start - closed <= RETRY_MS[1] + 200);
});

test('thunder follows each flash 0.5–2 s later', () => {
  const lightning = createLightning({ random: sequence(0.5, 0.9, 0.1, 0.3, 0.7) });
  const events = run(lightning, 0, 400_000, 10);
  const thunders = events.filter(([type]) => type === 'thunder').map(([, t]) => t);
  assert.equal(thunders.length, flashes(events).length);
  for (const { at, flash } of thunders) {
    const delay = at - flash.start;
    assert.ok(delay >= THUNDER_DELAY_MS[0] && delay <= THUNDER_DELAY_MS[1] + 10, `delay ${delay}`);
  }
});

test('no thunder while sound is off (Mute, Muted intensity), but the flash still shows', () => {
  let soundOn = false;
  const lightning = createLightning({ random: () => 0.5, sound: () => soundOn });
  const events = run(lightning, 0, 100_000, 10);
  assert.ok(flashes(events).length > 0);
  assert.equal(events.filter(([type]) => type === 'thunder').length, 0);
  // Muting after the flash also drops its pending rumble.
  soundOn = true;
  lightning.trigger(200_000);
  soundOn = false;
  assert.equal(run(lightning, 200_000, 203_000, 10).filter(([type]) => type === 'thunder').length, 0);
});

test('a dialog opening between flash and thunder drops the rumble', () => {
  let reading = false;
  const lightning = createLightning({ random: () => 0.5, quiet: () => reading });
  lightning.trigger(0);
  reading = true;
  assert.equal(run(lightning, 0, 3000, 10).filter(([type]) => type === 'thunder').length, 0);
});

test('the event API: flash events carry start, peak, end and level; sample() follows the flash; on() unsubscribes', () => {
  const lightning = createLightning({ random: () => 0.5 });
  const seen = [];
  const off = lightning.on('flash', (f) => seen.push(f));
  const plan = lightning.trigger(5000);
  assert.equal(seen.length, 1);
  assert.equal(seen[0], plan);
  assert.equal(plan.source, 'manual');
  assert.equal(plan.start, 5000);
  assert.ok(plan.peak > plan.start && plan.end > plan.peak);
  assert.equal(lightning.sample(plan.peak), plan.level);
  assert.equal(lightning.sample(4999), 0);
  assert.equal(lightning.current, plan);
  lightning.tick(plan.end + 1);
  assert.equal(lightning.current, null);
  assert.equal(lightning.sample(plan.peak), 0, 'nothing lit at rest');
  off();
  lightning.trigger(10_000);
  assert.equal(seen.length, 1);
  assert.throws(() => lightning.on('strobe', () => {}), /unknown event/);
});

test('a manual flash keeps the next ambient one at least 25 s away', () => {
  const lightning = createLightning({ random: () => 0 });
  // The first ambient flash is due at 25 s; a trigger at 20 s pushes it.
  lightning.trigger(20_000);
  assert.ok(lightning.nextAt >= 45_000);
  lightning.restart(100_000);
  assert.equal(lightning.nextAt, 125_000);
});
