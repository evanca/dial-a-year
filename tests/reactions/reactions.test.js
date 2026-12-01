import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createReactionPlayer, createTimeline, BLEND_MS } from '../../src/motion/index.js';
import {
  CHANNELS, REACTIONS, reactionForYear, createFlashGate, FLASH_GAP_MS, FUTURE_FLASH, FUTURE_GLOW,
} from '../../src/reactions/phone.js';

function setup({ reduced = false, gentle = false } = {}) {
  const values = {};
  const channels = Object.fromEntries(
    Object.entries(CHANNELS).map(([name, rest]) => [name, { rest, set: (v) => (values[name] = v) }]),
  );
  const timeline = createTimeline();
  const cues = [];
  timeline.on('*', (e) => cues.push(e.id));
  const player = createReactionPlayer({
    channels,
    timeline,
    preference: { reduced },
    intensity: () => (gentle ? 'gentle' : 'normal'),
  });
  // Plays from `start`, sampling every frame, and records each channel's path.
  function run(reaction, { start = 0, until = 4000 } = {}) {
    player.play(reaction, { now: start });
    const paths = Object.fromEntries(Object.keys(CHANNELS).map((n) => [n, []]));
    for (let now = start; now <= until; now += 16) {
      player.update(now);
      for (const n of Object.keys(CHANNELS)) paths[n].push(values[n]);
    }
    return paths;
  }
  return { player, values, cues, run };
}

const flashesPerSecond = (path) => {
  // Rising crossings of half the path's own peak, counted in any 1 s window
  // (62 frames).
  const half = Math.max(...path) / 2;
  if (!(half > 0)) return 0;
  const rises = [];
  path.forEach((v, i) => i && path[i - 1] < half && v >= half && rises.push(i));
  return Math.max(0, ...rises.map((i) => rises.filter((j) => j >= i && j < i + 62).length));
};

test('every S03 outcome has its own reaction', () => {
  assert.equal(reactionForYear('too-short').id, 'too-short');
  assert.equal(reactionForYear('too-old').id, 'too-old');
  assert.equal(reactionForYear('current').id, 'current');
  assert.equal(reactionForYear('future').id, 'future');
  assert.equal(reactionForYear('valid').id, 'valid');
});

test('before 1940 the room turns crimson, then comes back exactly to rest', () => {
  const { run, values } = setup();
  const paths = run(REACTIONS.tooOld);

  assert.ok(Math.max(...paths.crimson) > 0.3);
  assert.equal(values.crimson, 0);
  assert.equal(values.rim, 1);
});

test('the call: tremble settles, the lift floats, Skip lifts at once, rings glow and fall back, stretch is silent', () => {
  const tremble = setup().run(REACTIONS.tremble, { until: 1000 });
  assert.ok(Math.max(...tremble.receiverShake) > 0);
  assert.ok(Math.abs(tremble.receiverShake.at(-1)) < 1e-6);
  const ring = setup().run(REACTIONS.ring, { until: 600 });
  assert.ok(Math.abs(Math.max(...ring.dialGlow) - 1.15) < 0.01);
  assert.equal(ring.dialGlow.at(-1), 1);
  const { run, values } = setup();
  run(REACTIONS.call, { until: 800 });
  run(REACTIONS.liftNow, { start: 800, until: 1200 });
  assert.equal(values.receiverLift, 1);
  for (const options of [{}, { reduced: true }]) {
    const { run: play, cues } = setup(options);
    play(REACTIONS.stretch);
    assert.deepEqual(cues, [], 'S05 plays WHISPER_01 itself; WHISPER_02 is the tunnel\'s');
  }
  const reduced = setup({ reduced: true }).run(REACTIONS.tremble, { until: 600 });
  assert.ok(reduced.receiverShake.every((v) => v === 0), 'no tremble with reduced motion');
});

test('a valid year leaves the note on the desk and the phone still', () => {
  const { run, values, cues } = setup();
  run(REACTIONS.valid);

  assert.equal(values.noteFall, 1);
  assert.equal(values.phoneTilt, 0);
  assert.equal(values.receiverShake, 0);
  assert.deepEqual(cues, ['OP_VALID_01', 'SFX_RATTLE_01', 'SFX_PAPER_TEAR_01', 'SFX_PAPER_LAND_01']);
});

test('lightning is one flash, never more than 3 per second, in every variant', () => {
  for (const options of [{}, { reduced: true }, { gentle: true }]) {
    const paths = setup(options).run(REACTIONS.future);
    assert.ok(flashesPerSecond(paths.lightning) <= 1, JSON.stringify(options));
  }
});

test('gentle intensity and reduced motion have no camera shake and no flash, only a slow glow', () => {
  for (const options of [{ reduced: true }, { gentle: true }]) {
    for (const reaction of Object.values(REACTIONS)) {
      const paths = setup(options).run(reaction);
      assert.ok(paths.shakeX.every((v) => v === 0) && paths.shakeY.every((v) => v === 0), `${reaction.id} shakes`);
      assert.ok(Math.max(...paths.lightning) <= FUTURE_GLOW + 1e-9, `${reaction.id} flashes`);
      // A glow takes at least 400 ms to rise, never a strike.
      const rise = paths.lightning.findIndex((v) => v >= Math.max(...paths.lightning) - 1e-9);
      assert.ok(Math.max(...paths.lightning) === 0 || rise * 16 >= 400, `${reaction.id} rises in ${rise * 16} ms`);
    }
  }
});

test('camera shake stays light: under 2 cm of scene movement', () => {
  for (const reaction of Object.values(REACTIONS)) {
    const paths = setup().run(reaction);
    const peak = Math.max(...paths.shakeX.map(Math.abs), ...paths.shakeY.map(Math.abs));
    assert.ok(peak <= 0.02, `${reaction.id} shakes ${peak}`);
  }
});

test('reduced motion: the note still ends on the desk, without the flutter', () => {
  const { run, values } = setup({ reduced: true });
  const paths = run(REACTIONS.valid);

  assert.equal(values.noteFall, 1);
  assert.ok(paths.noteFall.every((v) => v === 0 || v === 1), 'animated in reduced motion');
});

test('a redial mid-reaction blends from where the lights are, never jumping', () => {
  const largestStep = (interrupt) => {
    const { player, values } = setup();
    player.play(REACTIONS.tooOld, { now: 0 });
    let previous;
    let largest = 0;
    for (let now = 0; now <= 3000; now += 16) {
      if (interrupt && now === 400) player.play(REACTIONS.current, { now }); // rim at its crimson peak
      if (interrupt && now === 896) player.rest(undefined, { now });
      player.update(now);
      if (previous !== undefined) largest = Math.max(largest, Math.abs(values.rim - previous));
      previous = values.rim;
    }
    return { largest, rim: values.rim };
  };
  const clean = largestStep(false);
  const interrupted = largestStep(true);

  // Interrupting the 3.6× crimson peak must be no harsher than the reaction's
  // own fastest frame; a jump straight to rest would be a 2.6 step.
  assert.ok(interrupted.largest <= clean.largest + 1e-9, `rim stepped ${interrupted.largest.toFixed(3)} vs ${clean.largest.toFixed(3)}`);
  assert.equal(interrupted.rim, 1);
});

test('retriggering lightning mid-flash never makes it brighter than one flash', () => {
  const { player, values } = setup();
  let peak = 0;
  player.play(REACTIONS.future, { now: 0 });
  for (let now = 0; now <= 3000; now += 16) {
    if (now === 160 || now === 256) player.play(REACTIONS.future, { now });
    player.update(now);
    peak = Math.max(peak, values.lightning);
  }

  assert.ok(peak <= FUTURE_FLASH + 1e-9, `lightning peaked at ${peak.toFixed(3)}`);
});

test('the same reaction replayed mid-way blends rim without a jump', () => {
  const largestStep = (replay) => {
    const { player, values } = setup();
    player.play(REACTIONS.tooOld, { now: 0 });
    let previous;
    let largest = 0;
    for (let now = 0; now <= 3000; now += 16) {
      if (replay && now === 1200) player.play(REACTIONS.tooOld, { now }); // rim on its way down
      player.update(now);
      if (previous !== undefined) largest = Math.max(largest, Math.abs(values.rim - previous));
      previous = values.rim;
    }
    return largest;
  };

  assert.ok(largestStep(true) <= largestStep(false) + 1e-9);
});

test('a slam with the receiver already on the cradle never lifts it', () => {
  const { run } = setup();
  const paths = run(REACTIONS.slam);

  assert.ok(paths.receiverLift.every((v) => v === 0), `lifted to ${Math.max(...paths.receiverLift)}`);
});

test('a second valid year leaves the fallen note on the desk', () => {
  const { player, values } = setup();
  player.play(REACTIONS.valid, { now: 0 });
  for (let now = 0; now <= 3000; now += 16) player.update(now);

  let lowest = 1;
  player.play(REACTIONS.valid, { now: 3000 });
  for (let now = 3000; now <= 6000; now += 16) {
    player.update(now);
    lowest = Math.min(lowest, values.noteFall);
  }

  assert.equal(lowest, 1);
});

// Runs the player frame by frame, noting when each cue fired.
function timedCues({ player, cues }, from, until, onFrame = () => {}) {
  const fired = [];
  for (let now = from; now <= until; now += 16) {
    onFrame(now);
    const before = cues.length;
    player.update(now);
    for (const id of cues.slice(before)) fired.push([id, now]);
  }
  return fired;
}

test('settling mid-fall plays the landing sound when the note lands, not before', () => {
  const rig = setup();
  rig.player.play(REACTIONS.valid, { now: 0 });
  const fired = timedCues(rig, 0, 4000, (now) => {
    if (now === 800) rig.player.rest(['phoneTilt', 'receiverShake'], { now });
  });

  const landings = fired.filter(([id]) => id === 'SFX_PAPER_LAND_01');
  assert.equal(landings.length, 1);
  assert.ok(landings[0][1] >= 2100 && landings[0][1] < 2100 + 16, `landed at ${landings[0][1]} ms`);
  assert.equal(rig.values.noteFall, 1);
});

test('a second valid year mid-fall never lifts the note and it lands once', () => {
  const rig = setup();
  rig.player.play(REACTIONS.valid, { now: 0 });
  let previous = 0;
  let rose = 0;
  const fired = timedCues(rig, 0, 5000, (now) => {
    if (now === 1200) rig.player.play(REACTIONS.valid, { now });
    if (now > 0) rose = Math.max(rose, previous - rig.values.noteFall);
    previous = rig.values.noteFall ?? 0;
  });

  assert.equal(rose, 0, 'the note climbed back up');
  assert.equal(rig.values.noteFall, 1);
  assert.deepEqual(fired.filter(([id]) => id.startsWith('SFX_PAPER')).map(([id]) => id), ['SFX_PAPER_TEAR_01', 'SFX_PAPER_LAND_01']);
});

test('a quick second valid year, before the note tears, plays no early landing', () => {
  for (const options of [{}, { reduced: true }]) {
    const rig = setup(options);
    rig.player.play(REACTIONS.valid, { now: 0 });
    let landedAt;
    const fired = timedCues(rig, 0, 5000, (now) => {
      if (now === 208) rig.player.play(REACTIONS.valid, { now });
      // Runs before this frame's update, so the value is the previous frame's.
      if (landedAt === undefined && rig.values.noteFall === 1) landedAt = now - 16;
    });

    const landings = fired.filter(([id]) => id === 'SFX_PAPER_LAND_01').map(([, at]) => at);
    assert.deepEqual(landings, [landedAt], JSON.stringify(options));
  }
});

test('settling mid-slam still clunks, once, when the receiver reaches the cradle', () => {
  const rig = setup();
  rig.player.play(REACTIONS.call, { now: 0 });
  timedCues(rig, 0, 2000);
  rig.player.play(REACTIONS.slam, { now: 2000 });
  const fired = timedCues(rig, 2000, 3500, (now) => {
    if (now === 2096) rig.player.rest(undefined, { now });
  });

  const slams = fired.filter(([id]) => id === 'SFX_SLAM_01');
  assert.equal(slams.length, 1);
  assert.ok(slams[0][1] >= 2096 + BLEND_MS - 16 && slams[0][1] <= 2096 + BLEND_MS + 16, `clunked at ${slams[0][1]} ms`);
});

test('rest after an interrupted call lowers the receiver smoothly to the cradle', () => {
  const { player, values } = setup();
  player.play(REACTIONS.call, { now: 0 });
  for (let now = 0; now <= 800; now += 16) player.update(now);
  const midway = values.receiverLift;

  player.rest(['receiverLift', 'receiverShake'], { now: 800 });
  player.update(800);
  assert.ok(Math.abs(values.receiverLift - midway) < 0.05, 'jumped at the interrupt');
  player.update(800 + BLEND_MS);
  assert.equal(values.receiverLift, 0);
});

test('the slam brings a floating receiver down onto the cradle', () => {
  const { player, values } = setup();
  player.play(REACTIONS.call, { now: 0 });
  for (let now = 0; now <= 2000; now += 16) player.update(now);

  player.play(REACTIONS.slam, { now: 2000 });
  for (let now = 2000; now <= 4000; now += 16) player.update(now);

  assert.equal(values.receiverLift, 0);
});

// Exit order: lava lamp → CRT → pumpkins → hanging lamp → window.
const LIGHT_ORDER = ['lava', 'crt', 'pumpkins', 'lamp', 'window'];
// Everything that glows: each practical's own channel and the `dialGlow`
// they all follow, the hanging lamp and the desk lights it motivates.
const GLOWING = ['lava', 'crt', 'pumpkins', 'dialGlow', 'lamp', 'noteLight', 'rim'];

for (const reduced of [false, true]) {
  test(`the 90s room's lights go out one by one, 450 ms apart, and stay out${reduced ? ' (reduced motion)' : ''}`, () => {
    const { run, values } = setup({ reduced });
    const paths = run(REACTIONS.lightsOut);
    const doneAt = (name) => paths[name].findIndex((v) => v === values[name]);
    const order = LIGHT_ORDER.map(doneAt);

    assert.ok(order.every((frame, i) => i === 0 || frame > order[i - 1]), `order ${order}`);
    // 450 ms (≈ 28 frames of 16 ms) between lights.
    for (let i = 1; i < order.length; i++) assert.ok(Math.abs(order[i] - order[i - 1] - 450 / 16) <= 1, `gap ${i}`);
    for (const name of GLOWING) assert.equal(values[name], 0, name);
    // The window stays at 15%: never pitch black.
    assert.equal(values.window, 0.15);
    assert.ok(Math.min(...paths.window) >= 0.15 - 1e-9);
  });
}

test('lights-out is one light-off click per light, all done in about 2030 ms', () => {
  const { run, values, cues } = setup();
  const paths = run(REACTIONS.lightsOut);
  assert.equal(cues.filter((id) => id === 'SFX_LIGHT_OFF_01').length, LIGHT_ORDER.length);
  const settled = Math.max(...Object.keys(paths).map((n) => paths[n].findIndex((v, i) => paths[n].slice(i).every((w) => w === values[n]))));
  assert.ok(Math.abs(settled * 16 - 2030) <= 16, `settled at ${settled * 16} ms`);
});

test('the player stops asking for frames once everything has settled', () => {
  const { player } = setup();
  player.play(REACTIONS.tooShort, { now: 0 });
  let last = 0;
  for (let now = 0; now <= 3000; now += 16) if (player.update(now)) last = now;

  assert.ok(last < 400, `still moving at ${last} ms`);
});

test('a reaction that names an unknown channel is refused', () => {
  const { player } = setup();
  assert.throws(() => player.play({ id: 'bad', tracks: { ghost: { duration: 0, sample: () => 0 } } }, { now: 0 }), /unknown channel "ghost"/);
});

test('holding Enter on a future year cannot strobe the lightning', () => {
  // Resubmitting "2099" every 100 ms, as a held Enter key does.
  const { player, values } = setup();
  const gate = createFlashGate();
  const path = [];
  for (let now = 0; now <= 3000; now += 16) {
    if (now % 96 === 0 && gate(REACTIONS.future, now)) player.play(REACTIONS.future, { now });
    player.update(now);
    path.push(values.lightning);
  }
  // Once a flash starts fading it must reach dark before it brightens again.
  let fading = false;
  let restarts = 0;
  path.forEach((v, i) => {
    if (!i) return;
    if (v < path[i - 1] - 0.01) fading = true;
    else if (v > path[i - 1] + 0.01 && fading && path[i - 1] > 0.05) restarts++;
    if (v < 0.01) fading = false;
  });
  assert.equal(restarts, 0, 'the flash was restarted while still lit');
  assert.ok(flashesPerSecond(path) <= 1);
});

test('the flash gate only holds back reactions that flash', () => {
  const gate = createFlashGate();
  assert.ok(gate(REACTIONS.future, 0));
  assert.ok(!gate(REACTIONS.future, FLASH_GAP_MS - 1));
  assert.ok(gate(REACTIONS.tooOld, 10), 'a reaction without lightning is never held');
  assert.ok(gate(REACTIONS.future, FLASH_GAP_MS));
});
