import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createExperience } from '../../src/experience/controller.js';
import { createPlayer } from '../../src/tunnel/player.js';
import { FULL, SKIP_BLACK } from '../../src/tunnel/sequence.js';
import { fakeClock } from './fake-clock.js';

function tunnelRun({ reduced = false } = {}) {
  const clock = fakeClock();
  const experience = createExperience({ yearParam: '1985' });
  experience.send({ type: 'ENTER_YEAR' });
  const log = { sound: [], cuts: [], black: 0, cleared: 0, done: [] };
  const player = createPlayer({
    draw: () => {},
    black: () => log.black++,
    sound: { play: (id) => log.sound.push(id), cut: (o) => log.cuts.push(o) },
    captions: { show: () => {}, clear: () => log.cleared++ },
    reduced,
    loop: clock.loop,
    timers: clock.timers,
    onDone: (result) => {
      log.done.push(result);
      experience.send({ type: result.skipped ? 'SKIP' : 'DONE' });
    },
  });
  return { clock, experience, log, player };
}

test('the tunnel plays through to the board on its own, once', () => {
  const { clock, experience, log, player } = tunnelRun();
  assert.equal(experience.state.name, 'TIME_TUNNEL');
  player.play();
  clock.advance(FULL.done + 2000);
  assert.deepEqual(log.done, [{ skipped: false }]);
  assert.equal(experience.state.name, 'YEAR_BOARD_LOADING');
  assert.equal(log.sound.filter((id) => id === 'TUNNEL_CLICK').length, 1);
  assert.ok(log.sound.includes('TUNNEL_MUSIC'));
});

test('Skip Travel at every beat lands on the board once, with the click, black and no sound left', () => {
  const beats = [0, 300, 450, 1450, 1850, 2300, 2500, 3000, 5100, 7200, 9400, 10600];
  for (const reduced of [false, true]) {
    for (const at of beats) {
      const { clock, experience, log, player } = tunnelRun({ reduced });
      player.play();
      clock.advance(at);
      assert.equal(player.skip(), true, `skip at ${at}`);
      assert.equal(player.skip(), false, 'a second press does nothing');
      assert.ok(log.cuts.length >= 1, `everything cut at ${at}`);
      assert.ok(log.black >= 1 && log.cleared >= 1);
      clock.advance(SKIP_BLACK - 20);
      assert.equal(experience.state.name, 'TIME_TUNNEL', 'the black beat holds first');
      clock.advance(FULL.done + 2000);
      assert.deepEqual(log.done, [{ skipped: true }], `one hand-off after a skip at ${at}`);
      assert.equal(experience.state.name, 'YEAR_BOARD_LOADING');
      // Nothing decorative plays after the skip.
      const afterSkip = log.sound.slice(log.sound.lastIndexOf('TUNNEL_CLICK') + 1);
      assert.deepEqual(afterSkip, [], `no sound after a skip at ${at}`);
    }
  }
});

test('the hand-off fires on time even if frames stop coming', () => {
  const { clock, experience, log, player } = tunnelRun();
  player.play();
  clock.loop.add = () => {};
  clock.advance(1000);
  // Frames stop: only the interval still runs.
  clock.loop.dispose();
  clock.advance(FULL.done);
  assert.equal(log.done.length, 1);
  assert.equal(experience.state.name, 'YEAR_BOARD_LOADING');
  assert.equal(player.skip(), false, 'no skip after the hand-off');
});

test('20 Skips in one tick make one hand-off and leave no timer running', () => {
  const clock = fakeClock();
  let live = 0;
  const timers = {
    setTimeout: (fn, ms) => (live++, clock.timers.setTimeout(() => (live--, fn()), ms)),
    clearTimeout: (id) => clock.timers.clearTimeout(id),
    setInterval: (fn, ms) => clock.timers.setInterval(fn, ms),
    clearInterval: (id) => clock.timers.clearInterval(id),
  };
  const experience = createExperience({ yearParam: '1985' });
  experience.send({ type: 'ENTER_YEAR' });
  const done = [];
  const player = createPlayer({
    draw: () => {},
    black: () => {},
    sound: { play: () => {}, cut: () => {} },
    captions: { show: () => {}, clear: () => {} },
    reduced: false,
    loop: clock.loop,
    timers,
    onDone: (result) => {
      done.push(result);
      experience.send({ type: result.skipped ? 'SKIP' : 'DONE' });
    },
  });
  player.play();
  clock.advance(1500);
  const results = Array.from({ length: 20 }, () => player.skip());
  assert.deepEqual(results, [true, ...Array(19).fill(false)]);
  clock.advance(FULL.done + 5000);
  assert.deepEqual(done, [{ skipped: true }]);
  assert.equal(experience.state.name, 'YEAR_BOARD_LOADING');
  assert.equal(live, 0, 'no timeout left pending');
});

test('Skip pressed again and again after the hand-off does nothing', () => {
  const { clock, log, player } = tunnelRun();
  player.play();
  clock.advance(FULL.done + 2000);
  for (let i = 0; i < 20; i++) assert.equal(player.skip(), false);
  clock.advance(5000);
  assert.deepEqual(log.done, [{ skipped: false }]);
});
