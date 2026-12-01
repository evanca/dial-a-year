import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCallStage } from '../../src/scene/call-stage.js';
import { createShowSignal } from '../../src/scene/show-signal.js';
import { installDom } from '../board/fake-dom.js';

function callStage() {
  const { doc } = installDom();
  const nodes = { 'dial-panel': doc.createElement('section') };
  doc.getElementById = (id) => nodes[id];
  const opener = doc.createElement('button');
  opener.focus();
  const panel = createShowSignal(false);
  const moves = [];
  const stage = createCallStage({
    goTo: (view) => moves.push(view),
    reactions: { REACTIONS: {}, play() {} },
    session: { keep() {}, hangUp() {} },
    status: doc.createElement('p'),
    whenDialShown: panel.when,
  });
  return { doc, stage, panel, opener, dial: nodes['dial-panel'], moves };
}

// Back to the dial after a call: in software WebGL the camera can take far
// longer than any deadline, and focus must still land on the dial.
test('the call focuses the dial panel when it shows, after a camera move slower than any deadline', () => {
  const { doc, stage, panel, opener, dial, moves } = callStage();
  stage.toDial({ keep: false });
  assert.deepEqual(moves, ['dial']);
  assert.equal(doc.activeElement, opener, 'the camera is still moving');
  panel.set(true); // the camera arrives, minutes later on a slow machine
  assert.equal(doc.activeElement, dial);
});

test('a call that moves the camera on before the dial shows never pulls focus to it later', () => {
  for (const next of [(s) => s.still(), (s) => s.toReceiver({ skip: true }), (s) => s.handOff(1985)]) {
    const { doc, stage, panel, opener } = callStage();
    stage.toDial({ keep: true });
    next(stage);
    panel.set(true);
    assert.equal(doc.activeElement, opener);
  }
});
