import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createExitStage } from '../../src/scene/exit-stage.js';
import { createShowSignal } from '../../src/scene/show-signal.js';
import { installDom } from '../board/fake-dom.js';

test('a show signal runs a wait at once when shown, else on the next show, once', () => {
  const signal = createShowSignal(false);
  const runs = [];
  signal.when(() => runs.push('a'));
  signal.set(false);
  assert.deepEqual(runs, []);
  signal.set(true);
  signal.set(true);
  assert.deepEqual(runs, ['a'], 'once');
  signal.when(() => runs.push('b'));
  assert.deepEqual(runs, ['a', 'b'], 'already shown: at once');
  signal.set(false);
  signal.when(() => runs.push('c'));
  signal.when(() => runs.push('d'));
  signal.set(true);
  assert.deepEqual(runs, ['a', 'b', 'd'], 'a later wait replaces one not yet run');
});

// Dial Another Year: the dialog closes long before the camera reaches the
// dial, so focus goes back to Exit first; it must still move to the dial
// when the panel shows, however long the move takes, with no clock running.
test('Redial focuses the dial panel when it shows, even after a camera move slower than any deadline', () => {
  const { doc } = installDom();
  const nodes = { 'dial-panel': doc.createElement('section'), 'view-toggle': doc.createElement('button') };
  doc.getElementById = (id) => nodes[id];
  const exitButton = doc.createElement('button');
  const panel = createShowSignal(false);
  let frames = 0;
  const stage = createExitStage({ exitButton, clock: { now: () => 0, add: () => frames++ }, whenDialShown: panel.when });

  stage.focusOpener(); // the dialog has faded out; the camera is still moving
  stage.dialReady(); // EXIT_DIAL_READY
  assert.equal(doc.activeElement, exitButton);
  assert.equal(frames, 0, 'nothing polls while it waits');
  panel.set(true); // the camera arrives, minutes later on a slow machine
  assert.equal(doc.activeElement, nodes['dial-panel']);
});

// On a slow machine the late frame that fires EXIT_DIAL_READY fires the dust
// with it, and the camera can arrive while the crumbling board is still
// mounted. A mounted board hides the dial panel (display: none), so a focus
// then is lost, and nothing would try again: focus stayed on Exit for good.
test('Redial focuses the dial only once the crumbling board has unmounted', async () => {
  const { doc } = installDom();
  const dialPanel = doc.createElement('section');
  const nodes = { 'dial-panel': dialPanel, 'view-toggle': doc.createElement('button') };
  doc.getElementById = (id) => nodes[id];
  let mounted = true;
  // As in a browser: an element that is not rendered does not take focus.
  dialPanel.focus = () => {
    if (!mounted) doc.activeElement = dialPanel;
  };
  let unmount;
  const board = { dissolve: () => new Promise((resolve) => (unmount = () => {
    mounted = false;
    resolve();
  })) };
  const exitButton = doc.createElement('button');
  const shown = createShowSignal(false);
  const stage = createExitStage({
    exitButton, board: () => (mounted ? board : null), clock: { now: () => 0, add() {} }, whenDialShown: shown.when,
  });

  stage.focusOpener(); // the dialog has faded out
  stage.dust(); // EXIT_DUST, EXIT_REDIAL and EXIT_DIAL_READY in one late frame
  stage.dialReady();
  shown.set(true); // the camera arrives before the dust is done
  await Promise.resolve();
  assert.equal(doc.activeElement, exitButton, 'the board still hides the dial');
  unmount();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(doc.activeElement, dialPanel);
});

test('Redial with no board to crumble focuses the dial at once', () => {
  const { doc } = installDom();
  const nodes = { 'dial-panel': doc.createElement('section'), 'view-toggle': doc.createElement('button') };
  doc.getElementById = (id) => nodes[id];
  const stage = createExitStage({ exitButton: doc.createElement('button'), clock: { now: () => 0, add() {} } });
  stage.dust();
  stage.dialReady();
  assert.equal(doc.activeElement, nodes['dial-panel']);
});
