import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createExperience } from '../../src/experience/controller.js';
import { createTimeline } from '../../src/motion/timeline.js';
import { createCaptions } from '../../src/audio/captions.js';
import { createSettingsStore } from '../../src/settings/store.js';
import { COPY } from '../../src/dare/copy.js';
import { createDareScene } from '../../src/dare/scene.js';
import { GUARD_MS, LAUGH_MS, OPEN_DELAY } from '../../src/dare/timing.js';
import { button, byId, createFakeDocument, spokenText } from '../share/fake-dom.js';

let doc;
beforeEach(() => (doc = globalThis.document = createFakeDocument()));
afterEach(() => delete globalThis.document);

// A frame loop the test steps by hand.
function fakeLoop() {
  let t = 0;
  const animators = new Set();
  return {
    now: () => t,
    add: (fn) => animators.add(fn),
    advance(ms) {
      const end = t + ms;
      while (t < end) {
        t = Math.min(end, t + 16);
        for (const fn of [...animators]) if (!fn(t)) animators.delete(fn);
      }
    },
  };
}

function setup({ captionsOn = true } = {}) {
  const experience = createExperience();
  experience.send({ type: 'ENTER' });
  experience.send({ type: 'SKIP' });
  const loop = fakeLoop();
  const timeline = createTimeline();
  const log = [];
  const stage = Object.fromEntries(['dareShown', 'toDial', 'operatorLine', 'dialReady', 'leave'].map((k) => [k, () => log.push([loop.now(), k])]));
  const said = [];
  const voice = { say: (id) => said.push(id), stop: () => said.push('stop') };
  const announced = [];
  const settings = createSettingsStore({ storage: null, matchMedia: null });
  settings.set({ captions: captionsOn });
  const shown = [];
  const captions = createCaptions({ timeline, settings, now: loop.now, view: { show: (text) => shown.push(text), hide() {} } });
  const scene = createDareScene({ experience, timeline, loop, stage, voice, announce: (t) => announced.push(t) });
  return { experience, loop, timeline, scene, log, said, announced, shown, captions };
}

const press = (t, name) => {
  t.loop.advance(GUARD_MS);
  button(t.scene.dialog.node, name).click();
};
const at = (t, step) => t.log.find(([, k]) => k === step)?.[0];

test('C02 opens 600 ms after the words settle, 300 ms after a skip', () => {
  const t = setup();
  t.scene.start();
  t.loop.advance(OPEN_DELAY.settled - 20);
  assert.equal(t.scene.dialog, null);
  t.loop.advance(40);
  assert.equal(t.scene.dialog.node.open, true);

  const s = setup();
  s.scene.start({ skipped: true });
  s.loop.advance(OPEN_DELAY.skipped + 20);
  assert.ok(s.scene.dialog);
});

test('Yes leads to S03: machine at PHONE_READY, camera, Operator line with caption, then the dial', () => {
  const t = setup();
  t.scene.start({ skipped: true });
  t.loop.advance(400);
  press(t, COPY.BTN_DARE_01);
  assert.equal(t.experience.state.name, 'PHONE_READY');
  const pressedAt = t.loop.now();
  t.loop.advance(2200);
  assert.equal(t.scene.dialog, null, 'the dialog dissolved');
  assert.ok(at(t, 'toDial') - pressedAt >= 300);
  assert.ok(at(t, 'operatorLine') - pressedAt >= 900);
  assert.ok(at(t, 'dialReady') - pressedAt >= 2100);
  assert.deepEqual(t.said, ['OP_DIAL_01']);
  assert.deepEqual(t.announced, [COPY.OP_DIAL_01]);
  assert.deepEqual(t.shown, [COPY.OP_DIAL_01]);
});

test('No plays the coward line once: in the air, not again as a caption, announced once', () => {
  const t = setup();
  t.scene.start({ skipped: true });
  t.loop.advance(400);
  press(t, COPY.BTN_DARE_02);
  assert.equal(t.experience.state.name, 'COWARD_RESPONSE');
  t.loop.advance(1300);
  assert.deepEqual(t.said, ['AIR_COWARD_02']);
  assert.deepEqual(t.shown, [COPY.CAP_LAUGH_01], 'YOU. COWARD! is already on screen as air text; only the laugh is captioned');
  assert.equal(spokenText(byId(t.scene.dialog.node, 'dare-taunt')), COPY.AIR_COWARD_01);
  assert.deepEqual(t.announced, [COPY.AIR_COWARD_01]);
  assert.equal(t.scene.dialog.mode, 'coward');
  assert.equal(doc.activeElement, button(t.scene.dialog.node, COPY.BTN_COWARD_01));
});

test('captions off: the line and the laugh still play, with no caption', () => {
  const t = setup({ captionsOn: false });
  const laughs = [];
  t.timeline.on('horror/mock_laugh', (cue) => laughs.push(cue.id));
  t.scene.start({ skipped: true });
  t.loop.advance(400);
  press(t, COPY.BTN_DARE_02);
  t.loop.advance(1300);
  assert.deepEqual(t.said, ['AIR_COWARD_02']);
  assert.deepEqual(laughs, ['horror/mock_laugh'], 'the laugh still plays');
  assert.deepEqual(t.shown, []);
  assert.equal(t.captions.current, null);
});

// The laugh's cue carries its caption on the same timeline.
test('captions on: CAP_LAUGH_01 shows while the mocking laugh plays, then hides', () => {
  const t = setup();
  const laughs = [];
  t.timeline.on('horror/mock_laugh', () => laughs.push(t.loop.now()));
  t.scene.start({ skipped: true });
  t.loop.advance(400);
  press(t, COPY.BTN_DARE_02);
  t.loop.add((time) => t.captions.update(time) || true);
  t.loop.advance(880);
  assert.deepEqual(t.shown, [], 'nothing before the laugh');
  t.loop.advance(40);
  assert.equal(laughs.length, 1, 'the laugh has started');
  assert.deepEqual(t.shown, [COPY.CAP_LAUGH_01]);
  assert.equal(t.captions.current.until - laughs[0], LAUGH_MS, 'held for exactly the laugh');
  t.loop.advance(LAUGH_MS - 80);
  assert.equal(t.captions.current?.text, COPY.CAP_LAUGH_01, 'still up while the laugh plays');
  t.loop.advance(100);
  assert.equal(t.captions.current, null, 'gone when the laugh ends');
});

test('Fine! I\'ll do it. goes to S03 exactly like Yes', () => {
  const t = setup();
  t.scene.start({ skipped: true });
  t.loop.advance(400);
  press(t, COPY.BTN_DARE_02);
  t.loop.advance(1300);
  press(t, COPY.BTN_COWARD_01);
  assert.equal(t.experience.state.name, 'PHONE_READY');
  t.loop.advance(2200);
  assert.ok(at(t, 'dialReady'));
  assert.deepEqual(t.said, ['AIR_COWARD_02', 'OP_DIAL_01']);
});

test('Leave the Room returns to S01 once the dialog has faded', () => {
  const t = setup();
  t.scene.start({ skipped: true });
  t.loop.advance(400);
  press(t, COPY.BTN_DARE_02);
  t.loop.advance(1300);
  press(t, COPY.BTN_COWARD_02);
  assert.equal(t.experience.state.name, 'ENTRY');
  assert.equal(t.scene.dialog, null);
  assert.ok(at(t, 'leave'));
  assert.equal(t.said.at(-1), 'stop');
});

test('Escape in the coward branch returns to the dare, which can then be taken', () => {
  const t = setup();
  t.scene.start({ skipped: true });
  t.loop.advance(400);
  press(t, COPY.BTN_DARE_02);
  t.loop.advance(1300 + GUARD_MS);
  t.scene.dialog.node.dispatch('cancel');
  assert.equal(t.experience.state.name, 'DARE_PROMPT');
  assert.equal(t.scene.dialog.mode, 'dare');
  press(t, COPY.BTN_DARE_01);
  assert.equal(t.experience.state.name, 'PHONE_READY');
});

test('after going back, the coward branch runs again and Leave still works', () => {
  const t = setup();
  t.scene.start({ skipped: true });
  t.loop.advance(400);
  press(t, COPY.BTN_DARE_02);
  t.loop.advance(1300 + GUARD_MS);
  t.scene.dialog.node.dispatch('keydown', { key: 'Escape' });
  press(t, COPY.BTN_DARE_02);
  t.loop.advance(1300);
  assert.equal(t.scene.dialog.mode, 'coward');
  press(t, COPY.BTN_COWARD_02);
  assert.equal(t.experience.state.name, 'ENTRY');
  assert.ok(at(t, 'leave'));
});

test('the dare does not open when the machine is not at DARE_PROMPT', () => {
  const t = setup();
  t.experience.send({ type: 'YES' });
  t.scene.start({ skipped: true });
  t.loop.advance(400);
  assert.equal(t.scene.dialog, null);
});
