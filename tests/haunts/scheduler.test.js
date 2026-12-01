import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHauntScheduler } from '../../src/haunts/scheduler.js';
import { EFFECTS } from '../../src/haunts/effects/index.js';
import { RULES } from '../../src/haunts/rules.js';

// A scheduler on a hand-turned clock, with the real effects.
function setup({ random = () => 0, effects = EFFECTS } = {}) {
  let now = 0;
  const cues = [];
  const scheduler = createHauntScheduler({ effects, clock: () => now, random, onCue: (id) => cues.push(id) });
  const ctx = { state: 'PHONE_READY', reading: false, intensity: 'standard', reduced: false, tier: 'high', inView: () => true };
  return {
    scheduler,
    ctx,
    cues,
    at: (ms) => (now = ms),
    get now() {
      return now;
    },
    // Advance in 100 ms steps, calling update; returns every frame seen.
    run(ms, context = ctx) {
      const frames = [];
      for (const end = now + ms; now < end; ) {
        now += 100;
        const frame = scheduler.update(context);
        if (frame) frames.push(frame);
      }
      return frames;
    },
  };
}

// Run until an effect starts; returns its start time and id.
function untilStart(s, limit = 200_000, context = s.ctx) {
  const begin = s.now;
  while (s.now - begin < limit) {
    s.at(s.now + 100);
    const frame = s.scheduler.update(context);
    if (frame) return { at: s.now, id: frame.id };
  }
  return null;
}

test('nothing starts in the first 20 s of a visit, or without a visit', () => {
  const s = setup();
  assert.equal(s.run(60_000).length, 0, 'no visit, no effect');
  s.scheduler.beginVisit();
  const start = s.now;
  const first = untilStart(s);
  assert.ok(first);
  assert.ok(first.at - start >= RULES.warmupMs, `started ${first.at - start} ms in`);
});

test('an idle effect needs 8 s with no input', () => {
  const s = setup();
  s.scheduler.beginVisit();
  s.run(19_000);
  // Input every 5 s keeps the room from ever going idle.
  for (let i = 0; i < 20; i++) {
    s.scheduler.input(s.ctx);
    assert.equal(s.run(5_000).length, 0);
  }
  s.scheduler.input(s.ctx);
  const inputAt = s.now;
  const first = untilStart(s);
  assert.equal(first.at - inputAt, RULES.idleMs);
});

test('one effect at a time, then a 45 s cooldown after it ends', () => {
  const s = setup();
  s.scheduler.beginVisit();
  const first = untilStart(s);
  const frames = [];
  let endedAt = null;
  while (endedAt === null) {
    s.at(s.now + 100);
    const frame = s.scheduler.update(s.ctx);
    frames.push(frame);
    if (frame?.done) endedAt = s.now;
  }
  assert.ok(frames.every((f) => f.id === first.id), 'nothing else started while it ran');
  const second = untilStart(s);
  assert.notEqual(second.id, first.id);
  assert.ok(second.at - endedAt >= RULES.cooldownMs, `next one ${second.at - endedAt} ms after`);
});

test('signals respect one-at-a-time: no ghost while another effect runs', () => {
  const s = setup();
  s.scheduler.beginVisit();
  untilStart(s);
  assert.equal(s.scheduler.signal('dialog-close', s.ctx), null);
});

test('each effect at most once per visit, at most 3 per visit', () => {
  const s = setup({ random: () => 0.999 });
  s.scheduler.beginVisit();
  const seen = [];
  for (let i = 0; i < 10; i++) {
    const started = untilStart(s, 400_000);
    if (!started) break;
    seen.push(started.id);
    // Long enough for the longest effect (the crawling hand, 15.4 s) to end.
    s.run(16_000);
  }
  assert.equal(seen.length, RULES.perVisit);
  assert.equal(new Set(seen).size, seen.length);
  // A new visit makes every effect fresh again.
  s.scheduler.endVisit();
  s.scheduler.beginVisit();
  assert.ok(untilStart(s));
});

test('Gentle allows one effect per visit', () => {
  const s = setup();
  const gentle = { ...s.ctx, intensity: 'gentle' };
  s.scheduler.beginVisit();
  assert.ok(untilStart(s, 200_000, gentle));
  s.run(10_000, gentle);
  assert.equal(untilStart(s, 400_000, gentle), null);
});

test('nothing starts in a dialog state, while reading, or outside the room states', () => {
  for (const state of ['DARE_PROMPT', 'FINAL_WARNING', 'YEAR_REJECTION', 'CALLER_PROMPT', 'WRONG_NUMBER', 'EXIT_PROMPT', 'ENTRY', 'TIME_TUNNEL', 'YEAR_BOARD']) {
    const s = setup();
    s.scheduler.beginVisit();
    assert.equal(untilStart(s, 200_000, { ...s.ctx, state }), null, state);
  }
  const s = setup();
  s.scheduler.beginVisit();
  assert.equal(untilStart(s, 200_000, { ...s.ctx, reading: true }), null, 'a caption or dialog is up');
});

test('in the S05 ringback only the TV silhouette may start, and not in Gentle', () => {
  const s = setup();
  s.scheduler.beginVisit();
  assert.equal(untilStart(s, 200_000, { ...s.ctx, state: 'CALL_CONNECTING' }).id, 'tv-silhouette');
  const g = setup();
  g.scheduler.beginVisit();
  assert.equal(untilStart(g, 200_000, { ...g.ctx, state: 'CALL_CONNECTING', intensity: 'gentle' }), null);
});

test('an idle effect starts only if it is in view', () => {
  const s = setup();
  s.scheduler.beginVisit();
  assert.equal(untilStart(s, 200_000, { ...s.ctx, inView: () => false }), null);
  const handOnly = { ...s.ctx, inView: (id) => id === 'handprint' };
  assert.equal(untilStart(s, 200_000, handOnly).id, 'handprint');
});

test('the polaroid runs on the high tier only', () => {
  const s = setup();
  const low = { ...s.ctx, tier: 'low', inView: (id) => id === 'polaroid' };
  s.scheduler.beginVisit();
  assert.equal(untilStart(s, 200_000, low), null);
  assert.equal(untilStart(s, 200_000, { ...low, tier: 'high' }).id, 'polaroid');
});

test('the cord twitch runs on the high tier only', () => {
  const s = setup();
  const low = { ...s.ctx, tier: 'low', inView: (id) => id === 'cord-twitch' };
  s.scheduler.beginVisit();
  assert.equal(untilStart(s, 200_000, low), null);
  assert.equal(untilStart(s, 200_000, { ...low, tier: 'high' }).id, 'cord-twitch');
});

test('input interrupts: the effect fades out over 300 ms (120 ms reduced) and counts as used', () => {
  for (const [reduced, ms] of [[false, RULES.fadeMs], [true, RULES.reducedFadeMs]]) {
    const s = setup();
    const ctx = { ...s.ctx, reduced, inView: (id) => id === 'handprint' };
    s.scheduler.beginVisit();
    untilStart(s, 200_000, ctx);
    s.run(1000, ctx);
    s.scheduler.input(ctx);
    const from = s.now;
    let last;
    const levels = [];
    do {
      s.at(s.now + 10);
      last = s.scheduler.update(ctx);
      levels.push(last.level);
    } while (!last.done);
    assert.equal(s.now - from, ms);
    assert.ok(levels.every((v, i) => i === 0 || v <= levels[i - 1]), 'the level only falls');
    assert.equal(last.level, 0);
    assert.equal(s.scheduler.running, null);
    assert.deepEqual(s.scheduler.used, ['handprint']);
  }
});

test('a caption appearing fades the running effect, and a state change interrupts it', () => {
  const s = setup();
  s.scheduler.beginVisit();
  untilStart(s);
  const frame = s.scheduler.update({ ...s.ctx, reading: true });
  s.at(s.now + RULES.fadeMs);
  assert.ok(frame.level <= 1);
  assert.equal(s.scheduler.update(s.ctx).done, true);

  const t = setup();
  t.scheduler.beginVisit();
  untilStart(t);
  t.scheduler.interrupt(t.ctx);
  t.at(t.now + RULES.fadeMs);
  assert.equal(t.scheduler.update(t.ctx).done, true);
});

test('cues fire on time while the effect runs, never during a fade', () => {
  const s = setup();
  const ctx = { ...s.ctx, inView: (id) => id === 'lava-face' };
  s.scheduler.beginVisit();
  untilStart(s, 200_000, ctx);
  s.run(1000, ctx);
  assert.deepEqual(s.cues, []);
  s.run(1000, ctx);
  assert.deepEqual(s.cues, ['sfx/lava_lamp_gloop']);

  const quiet = setup();
  const qctx = { ...quiet.ctx, inView: (id) => id === 'lava-face' };
  quiet.scheduler.beginVisit();
  untilStart(quiet, 200_000, qctx);
  quiet.scheduler.input(qctx);
  quiet.run(3000, qctx);
  assert.deepEqual(quiet.cues, []);
});

test('the shelf ghost answers a closing dialog, out of view, and holds its turn when interrupted', () => {
  const s = setup();
  s.scheduler.beginVisit();
  assert.equal(s.scheduler.signal('dialog-close', s.ctx), null, 'not in the first 20 s');
  const offscreen = { ...s.ctx, inView: () => false };
  s.run(RULES.warmupMs, offscreen);
  assert.equal(s.scheduler.signal('dialog-close', offscreen), 'shelf-ghost');
  s.run(400, offscreen);
  s.scheduler.input(offscreen);
  const held = s.scheduler.update(offscreen);
  s.run(1000, offscreen);
  assert.ok(held.pose.angle > 0);
  assert.equal(held.level, 1, 'a lasting effect does not fade');
  assert.equal(s.scheduler.running, null);
  assert.equal(s.scheduler.signal('dialog-close', offscreen), null, 'once per visit');
});

test('any other signal waits out the idle time; a closing dialog does not', () => {
  // A stand-in effect on a scene event of its own, with the shelf ghost's data.
  const ghost = EFFECTS.find((e) => e.id === 'shelf-ghost');
  const storm = { ...ghost, id: 'storm', trigger: 'storm' };
  const s = setup({ effects: [storm] });
  const ctx = s.ctx;
  s.scheduler.beginVisit();
  s.run(RULES.warmupMs, ctx);
  s.scheduler.input(ctx);
  s.run(RULES.idleMs - 100, ctx);
  assert.equal(s.scheduler.signal('storm', ctx), null, 'input 7.9 s ago');
  s.run(100, ctx);
  assert.equal(s.scheduler.signal('storm', ctx), 'storm');

  const d = setup();
  const offscreen = { ...d.ctx, inView: () => false };
  d.scheduler.beginVisit();
  d.run(RULES.warmupMs, offscreen);
  d.scheduler.input(offscreen);
  assert.equal(d.scheduler.signal('dialog-close', offscreen), 'shelf-ghost');
});

test('the random source picks among the eligible effects', () => {
  const ids = new Set();
  for (const r of [0, 0.2, 0.3, 0.4, 0.5, 0.65, 0.75, 0.85, 0.9, 0.999]) {
    const s = setup({ random: () => r });
    s.scheduler.beginVisit();
    ids.add(untilStart(s).id);
  }
  assert.deepEqual([...ids].sort(), ['cord-twitch', 'crawling-hand', 'eyes', 'handprint', 'lava-face', 'polaroid', 'pumpkin-flame', 'tv-silhouette']);
});

// Hover: the same rules as any start, in view only, no idle wait.
test('hover starts an effect under the same rules as the scheduled start', () => {
  const s = setup();
  assert.equal(s.scheduler.hover('eyes', s.ctx), null, 'no visit');
  s.scheduler.beginVisit();
  s.at(5_000);
  assert.equal(s.scheduler.hover('eyes', s.ctx), null, 'warm-up');
  s.at(RULES.warmupMs);
  assert.equal(s.scheduler.hover('nope', s.ctx), null, 'unknown id');
  assert.equal(s.scheduler.hover('eyes', { ...s.ctx, inView: () => false }), null, 'out of view does nothing');
  assert.equal(s.scheduler.hover('eyes', { ...s.ctx, reading: true }), null, 'a dialog is up');
  assert.equal(s.scheduler.hover('eyes', { ...s.ctx, tier: 'none' }), null, 'tier skips it');
  assert.deepEqual(s.scheduler.used, [], 'a refused hover spends no turn');
  assert.equal(s.scheduler.hover('eyes', s.ctx), 'eyes');
  assert.equal(s.scheduler.running, 'eyes');
  assert.equal(s.scheduler.hover('cord-twitch', s.ctx), null, 'one at a time');
});

test('hover respects the cooldown, the cap and used effects', () => {
  const s = setup();
  s.scheduler.beginVisit();
  s.at(RULES.warmupMs);
  assert.equal(s.scheduler.hover('eyes', s.ctx), 'eyes');
  s.run(60_000); // plays out; cooldown starts when it ends
  const ended = s.now;
  s.at(ended - 1);
  assert.equal(s.scheduler.running, null);
  assert.equal(s.scheduler.hover('cord-twitch', s.ctx), null, 'cooling down');
  s.at(ended + RULES.cooldownMs + 60_000);
  assert.equal(s.scheduler.hover('eyes', s.ctx), null, 'each effect once per visit');
  assert.equal(s.scheduler.hover('cord-twitch', s.ctx), 'cord-twitch');
});

test('hover in Gentle is capped at one per visit', () => {
  const s = setup();
  const gentle = { ...s.ctx, intensity: 'gentle' };
  s.scheduler.beginVisit();
  s.at(RULES.warmupMs);
  assert.ok(s.scheduler.hover('eyes', gentle) ?? s.scheduler.hover('cord-twitch', gentle));
  s.run(60_000, gentle);
  s.at(s.now + RULES.cooldownMs + 1000);
  assert.equal(s.scheduler.hover('pumpkin-flame', gentle), null);
});
