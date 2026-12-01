import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDialWait } from '../../src/scene/dial-wait.js';
import { createShowSignal } from '../../src/scene/show-signal.js';

test('a cancelled show-signal wait never runs, and only cancels its own wait', () => {
  const signal = createShowSignal(false);
  const runs = [];
  const cancelA = signal.when(() => runs.push('a'));
  cancelA();
  signal.set(true);
  assert.deepEqual(runs, [], 'cancelled before the show');

  signal.set(false);
  const cancelB = signal.when(() => runs.push('b'));
  signal.when(() => runs.push('c')); // replaces b
  cancelB(); // stale: must not drop c
  signal.set(true);
  assert.deepEqual(runs, ['c']);

  signal.set(false);
  signal.when(() => runs.push('d'));
  signal.drop();
  signal.set(true);
  assert.deepEqual(runs, ['c'], 'dropped');
});

// The page's dial wait: the camera's target is the dial or it is not.
function page() {
  const panel = createShowSignal(false);
  const camera = { view: 'dial' };
  const wait = createDialWait({ whenShown: panel.when, dropWait: panel.drop, headed: () => camera.view === 'dial' });
  // The page calls moved() on every camera move (main.js).
  const go = (view) => {
    camera.view = view;
    wait.moved();
  };
  return { panel, wait, go };
}

test('the dial wait runs once the camera shows the dial, however late', () => {
  const { panel, wait } = page();
  const runs = [];
  wait.when(() => runs.push('focus'));
  assert.deepEqual(runs, []);
  panel.set(true);
  assert.deepEqual(runs, ['focus']);
});

test('the player leaving before the dial shows drops the wait for good', () => {
  const { panel, wait, go } = page();
  const runs = [];
  wait.when(() => runs.push('focus'));
  go('room'); // Back to the room mid-move
  go('dial'); // and later to the dial on their own
  panel.set(true);
  assert.deepEqual(runs, []);
});

test('a wait asked while the camera is headed elsewhere never runs', () => {
  const { panel, wait, go } = page();
  const runs = [];
  go('room');
  wait.when(() => runs.push('focus'));
  go('dial');
  panel.set(true);
  assert.deepEqual(runs, []);
});
