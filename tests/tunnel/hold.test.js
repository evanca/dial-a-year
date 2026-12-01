// The tunnel waits for data: where the collapse would
// start, a year still loading holds the vortex's cruise until its topics
// settle, never more than 6 s, then collapses and hands off. Skip Travel
// ends it at once, hold or not; the still tunnels hold the same way.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from '../board/fake-dom.js';
import { createFallback } from '../../src/tunnel/fallback.js';
import { createHold } from '../../src/tunnel/hold.js';
import { createPlayer } from '../../src/tunnel/player.js';
import { topicsSettled } from '../../src/tunnel/prepare.js';
import { runTunnel } from '../../src/tunnel/run.js';
import { FULL, frameAt, HOLD_AT, HOLD_MAX, SKIP_BLACK } from '../../src/tunnel/sequence.js';
import { fakeClock } from './fake-clock.js';

// Data that settles `after` ms into the tunnel (Infinity: never).
const settlesAt = (clock, after) => () => clock.loop.now() >= after;

function playerRun({ after = 0, reduced = false } = {}) {
  const clock = fakeClock();
  const log = { cues: [], frames: [], done: [], doneAt: null, cuts: [] };
  const player = createPlayer({
    draw: (t, held) => log.frames.push({ now: clock.loop.now(), t, held }),
    black: () => {},
    sound: { play: () => {}, cut: (o) => log.cuts.push([clock.loop.now(), o]) },
    captions: { show: () => {}, clear: () => {} },
    reduced, ready: settlesAt(clock, after),
    onCue: (cue) => log.cues.push([clock.loop.now(), cue.id]),
    loop: clock.loop, timers: clock.timers,
    onDone: (result) => {
      log.done.push(result);
      log.doneAt = clock.loop.now();
    },
  });
  player.play();
  return { clock, log, player };
}

const cueAt = (log, id) => log.cues.find(([, c]) => c === id)?.[0];
const near = (actual, expected, label) => assert.ok(Math.abs(actual - expected) <= 32, `${label}: ${actual} vs ${expected}`);

test('the hold maps real time to scene time: none when ready, until ready, or to the cap', () => {
  const ready = createHold({ ready: () => true });
  for (const ms of [0, HOLD_AT, HOLD_AT + 3000]) assert.deepEqual(ready.at(ms), { t: ms, held: 0 });

  let settled = false;
  const late = createHold({ ready: () => settled });
  assert.deepEqual(late.at(HOLD_AT - 100), { t: HOLD_AT - 100, held: 0 });
  assert.deepEqual(late.at(HOLD_AT + 1500), { t: HOLD_AT - 1, held: 1500 }, 'stands just before the beat');
  assert.equal(late.holding, true);
  settled = true;
  assert.deepEqual(late.at(HOLD_AT + 2000), { t: HOLD_AT, held: 2000 });
  assert.deepEqual(late.at(HOLD_AT + 2500), { t: HOLD_AT + 500, held: 2000 });
  assert.equal(late.holding, false);

  const never = createHold({ ready: () => false });
  never.at(HOLD_AT);
  assert.equal(never.at(HOLD_AT + HOLD_MAX - 1).t, HOLD_AT - 1);
  assert.deepEqual(never.at(HOLD_AT + HOLD_MAX + 100), { t: HOLD_AT + 100, held: HOLD_MAX });
});

test('data ready by the collapse: no hold, the hand-off at 11.4 s as before', () => {
  const { clock, log } = playerRun({ after: 5000 });
  clock.advance(FULL.done + 1000);
  near(log.doneAt, FULL.done, 'DONE');
  near(cueAt(log, 'TUNNEL_FINAL_COLLAPSE'), FULL.collapse[0], 'collapse');
  assert.ok(log.frames.every((f) => f.held === 0));
});

test('data late: the cruise holds until it settles, then the collapse, click and hand-off follow', () => {
  const settle = HOLD_AT + 2500;
  const { clock, log, player } = playerRun({ after: settle });
  clock.advance(HOLD_AT + 1000);
  assert.equal(player.holding, true);
  assert.equal(cueAt(log, 'TUNNEL_FINAL_COLLAPSE'), undefined, 'no collapse while holding');
  assert.equal(log.cuts.length, 0, 'music and whispers carry on');
  clock.advance(FULL.done + 3000);
  near(cueAt(log, 'TUNNEL_FINAL_COLLAPSE'), settle, 'collapse once the data settles');
  near(cueAt(log, 'TUNNEL_CLICK'), settle + FULL.click - HOLD_AT, 'click');
  near(log.doneAt, settle + FULL.done - HOLD_AT, 'DONE');
  assert.deepEqual(log.done, [{ skipped: false }]);
});

test('data that never arrives: the hold stops at the 6 s cap, then on to the board', () => {
  const { clock, log } = playerRun({ after: Infinity });
  clock.advance(FULL.done + HOLD_MAX + 1000);
  near(cueAt(log, 'TUNNEL_FINAL_COLLAPSE'), HOLD_AT + HOLD_MAX, 'collapse at the cap');
  near(log.doneAt, FULL.done + HOLD_MAX, 'DONE');
  assert.deepEqual(log.done, [{ skipped: false }]);
});

test('the vortex keeps cruising through the hold: travel and spin go on, nothing collapses', () => {
  const { clock, log } = playerRun({ after: Infinity });
  clock.advance(HOLD_AT + HOLD_MAX - 100);
  const holding = log.frames.filter((f) => f.held > 0);
  assert.ok(holding.length > 100);
  let last = frameAt(holding[0].t, holding[0].held);
  for (const { t, held } of holding.slice(1)) {
    const f = frameAt(t, held);
    assert.equal(f.collapse, 0);
    assert.ok(f.travel > last.travel && f.spin > last.spin, `moving at held ${held}`);
    last = f;
  }
  // No jump as the clock goes on: one frame's cruise either side.
  const before = frameAt(HOLD_AT - 1, 0);
  const after = frameAt(HOLD_AT - 1, 16);
  assert.ok(after.travel - before.travel < 0.1);
});

test('Skip Travel during the hold ends the tunnel at once', () => {
  const { clock, log, player } = playerRun({ after: Infinity });
  clock.advance(HOLD_AT + 2000);
  assert.equal(player.holding, true);
  const at = clock.loop.now();
  assert.equal(player.skip(), true);
  clock.advance(SKIP_BLACK + 100);
  near(log.doneAt, at + SKIP_BLACK, 'DONE after the black beat');
  assert.deepEqual(log.done, [{ skipped: true }]);
  assert.equal(cueAt(log, 'TUNNEL_FINAL_COLLAPSE'), undefined);
});

test('the reduced-motion clock holds the same way', () => {
  const { clock, log } = playerRun({ after: HOLD_AT + 3000, reduced: true });
  clock.advance(FULL.done + 4000);
  near(cueAt(log, 'TUNNEL_CLICK'), HOLD_AT + 3000 + FULL.click - HOLD_AT, 'click');
  near(log.doneAt, FULL.done + 3000, 'DONE');
});

test('topicsSettled reads the year-data state: settled once indexed and nothing loads', () => {
  const data = { state: null };
  const settled = topicsSettled(data, 1985);
  assert.equal(settled(), false);
  data.state = { year: 1985, indexed: false, status: 'loading' };
  assert.equal(settled(), false);
  data.state = { year: 1985, indexed: true, status: 'loading' };
  assert.equal(settled(), false);
  for (const status of ['ready', 'partial', 'missing', 'failed']) {
    data.state = { year: 1985, indexed: true, status };
    assert.equal(settled(), true, status);
  }
  data.state = { year: 1972, indexed: true, status: 'ready' };
  assert.equal(settled(), false, 'another year');
});

// The game's tunnel, on the still views: reduced motion and the DOM fallback.
const SIZE = { width: 1440, height: 900 };
const specs = Array.from({ length: 8 }, (_, i) => ({ kind: 'clipping', src: `s${i}` }));
const stillTunnel = (o) => createFallback({ ...o, paint: () => ({ canvas: document.createElement('canvas'), aspect: 1.3 }), size: () => SIZE });

function gameTunnel({ reduced = false, nogl = false, after }) {
  const { doc } = installDom();
  const clock = fakeClock();
  const log = { done: [], doneAt: null };
  const run = runTunnel({
    year: 1985, reduced, nogl, parent: doc.body,
    settings: { soundOn: true, values: { captions: false }, subscribe: () => () => {} },
    prep: Promise.resolve({ specs, images: new Map() }),
    settled: settlesAt(clock, after),
    makeSound: () => ({ unlock() {}, silence() {}, play() {}, cut() {}, dispose() {} }),
    loadStage: async () => { throw new Error('no stage in this test'); },
    makeFallback: stillTunnel,
    loop: clock.loop, timers: clock.timers,
    win: { innerWidth: SIZE.width, navigator: {}, matchMedia: () => ({ matches: false }), addEventListener() {}, removeEventListener() {} },
    onDone: (r) => {
      log.done.push(r);
      log.doneAt = clock.loop.now();
    },
    warn: () => {},
  });
  return { run, clock, log };
}

for (const [name, options] of [['reduced motion', { reduced: true }], ['the DOM fallback', { nogl: true }]]) {
  test(`${name}: the still tunnel holds for late data, marks it, and Skip Travel still ends it`, async () => {
    const late = gameTunnel({ ...options, after: HOLD_AT + 2000 });
    await late.run.ready;
    assert.equal(late.run.view.gl, false);
    const start = late.clock.loop.now();
    late.clock.advance(HOLD_AT + 1000);
    assert.equal(late.run.root.dataset.hold, 'holding');
    late.clock.advance(FULL.done + 2000);
    assert.equal(late.run.root.dataset.hold, 'released');
    near(late.log.doneAt - start, FULL.done + 2000, 'DONE after the hold');

    const skipped = gameTunnel({ ...options, after: Infinity });
    await skipped.run.ready;
    skipped.clock.advance(HOLD_AT + 1000);
    assert.equal(skipped.run.root.dataset.hold, 'holding');
    skipped.run.root.querySelector('.tn-skip').click();
    skipped.clock.advance(SKIP_BLACK + 50);
    assert.deepEqual(skipped.log.done, [{ skipped: true }]);
  });
}
