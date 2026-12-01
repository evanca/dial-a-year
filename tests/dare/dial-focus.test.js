import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDareStage } from '../../src/scene/dare-stage.js';
import { createShowSignal } from '../../src/scene/show-signal.js';
import { installDom } from '../board/fake-dom.js';

function dareStage() {
  const { doc } = installDom();
  const nodes = { 'dial-panel': doc.createElement('section') };
  doc.getElementById = (id) => nodes[id];
  const opener = doc.createElement('button');
  opener.focus();
  const panel = createShowSignal(false);
  let frames = 0;
  const stage = createDareStage({
    goTo() {},
    lights: { dialGlow: { intensity: 1 } },
    loop: { request() {}, now: () => 0, add: () => frames++ },
    preference: { reduced: true },
    onRestart() {},
    whenDialShown: panel.when,
  });
  return { doc, stage, panel, opener, dial: nodes['dial-panel'], frames: () => frames };
}

// DARE_DIAL_READY comes on the cue timeline, which knows nothing of a slow
// camera: focus must wait for the panel, with no deadline and no polling.
test('the dare focuses the dial panel when it shows, after a camera move slower than any deadline', () => {
  const { doc, stage, panel, opener, dial, frames } = dareStage();
  stage.toDial();
  stage.dialReady();
  assert.equal(doc.activeElement, opener, 'the camera is still moving');
  assert.equal(frames(), 0, 'nothing polls while it waits');
  panel.set(true);
  assert.equal(doc.activeElement, dial);
});

test('going back to the dare or leaving before the dial shows never pulls focus to it later', () => {
  for (const next of ['dareShown', 'wordsShown', 'leave']) {
    const { doc, stage, panel, dial } = dareStage();
    stage.dialReady();
    stage[next]();
    const before = doc.activeElement;
    panel.set(true);
    assert.notEqual(doc.activeElement, dial, next);
    assert.equal(doc.activeElement, before, next);
  }
});
