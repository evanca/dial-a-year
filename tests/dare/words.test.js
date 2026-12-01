// S02's floating words as the scene runs them, on its own cue timeline.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createAirText } from '../../src/air-text/index.js';
import { createExperience } from '../../src/experience/controller.js';
import { createTimeline } from '../../src/motion/timeline.js';
import { COPY, WORDS } from '../../src/dare/copy.js';
import { createDareScene } from '../../src/dare/scene.js';
import { GUARD_MS, TENSION_BED, WORDS_LEAD } from '../../src/dare/timing.js';
import { button, byId, createFakeDocument, spokenText } from '../share/fake-dom.js';

let doc;
beforeEach(() => (doc = globalThis.document = createFakeDocument()));
afterEach(() => delete globalThis.document);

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

function setup() {
  const experience = createExperience();
  for (const type of ['ENTER', 'DONE', 'DONE']) experience.send({ type });
  const loop = fakeLoop();
  const schedule = (fn, ms) => {
    const at = loop.now() + ms;
    let live = true;
    loop.add((t) => (live && t >= at ? (fn(), false) : live));
    return () => (live = false);
  };
  const air = createAirText({ schedule, now: loop.now });
  doc.body.append(air.layer);
  const log = [];
  const stage = Object.fromEntries(['wordsShown', 'dareShown', 'toDial', 'operatorLine', 'dialReady', 'leave'].map((k) => [k, () => log.push(k)]));
  const announced = [];
  const timeline = createTimeline();
  const scene = createDareScene({ experience, timeline, loop, stage, air, announce: (t) => announced.push(t) });
  return { experience, loop, air, scene, log, announced, timeline };
}
const said = (t) => spokenText(t.air.layer);

test('the words form in order on their beats, the machine moves on, and C02 opens 600 ms after Past?', () => {
  const t = setup();
  assert.equal(t.experience.state.name, 'WORDS_APPEARING');
  t.scene.start();
  assert.deepEqual(t.log, ['wordsShown']);
  assert.deepEqual(t.announced, [WORDS], 'announced once, whole');
  const heard = [];
  for (const at of [WORDS_LEAD - 20, WORDS_LEAD + 20, WORDS_LEAD + 500, WORDS_LEAD + 1720, WORDS_LEAD + 3420]) {
    t.loop.advance(at - t.loop.now());
    heard.push(said(t));
  }
  assert.deepEqual(heard, ['', 'Will', 'Will You', 'Will You Dare To', WORDS]);
  assert.equal(t.experience.state.name, 'WORDS_APPEARING', 'Past? is still settling');
  t.loop.advance(WORDS_LEAD + 4620 - t.loop.now());
  assert.equal(t.experience.state.name, 'DARE_PROMPT');
  assert.equal(t.scene.dialog, null);
  t.loop.advance(620);
  assert.equal(t.scene.dialog.node.open, true);
  assert.equal(t.scene.words.node.parent, t.air.layer, 'the words stay in the air above the dialog');
  assert.equal(t.air.layer.parent, t.scene.dialog.node, 'the air rides inside the modal while it is open');
});

test('after a Skip the words are all there at once and C02 follows 300 ms later', () => {
  const t = setup();
  t.experience.send({ type: 'SKIP' });
  t.scene.start({ skipped: true });
  assert.equal(said(t), WORDS);
  t.loop.advance(320);
  assert.ok(t.scene.dialog);
});

test('the tension bed rises as Past? settles, or at once after a Skip', () => {
  const fired = (skipped) => {
    const t = setup();
    if (skipped) t.experience.send({ type: 'SKIP' });
    const heard = [];
    for (const id of ['WORDS_SETTLED', TENSION_BED]) t.timeline.on(id, () => heard.push([id, t.loop.now()]));
    t.scene.start({ skipped });
    t.loop.advance(WORDS_LEAD + 5000);
    return heard;
  };
  const [settled, bed] = fired(false);
  assert.equal(settled[0], 'WORDS_SETTLED');
  assert.deepEqual(bed, [TENSION_BED, settled[1]]);
  assert.deepEqual(fired(true).map(([id]) => id), [TENSION_BED]);
});

test('No: the words become YOU. COWARD!, which names the dialog; Escape brings the words back', () => {
  const t = setup();
  t.experience.send({ type: 'SKIP' });
  t.scene.start({ skipped: true });
  t.loop.advance(320 + GUARD_MS);
  button(t.scene.dialog.node, COPY.BTN_DARE_02).click();
  t.loop.advance(1300);
  const node = t.scene.dialog.node;
  assert.equal(said(t), COPY.AIR_COWARD_01, 'the taunt alone, made of the words');
  assert.equal(byId(node, node.getAttribute('aria-labelledby')), byId(node, 'dare-taunt'));
  t.loop.advance(GUARD_MS);
  node.dispatch('cancel');
  assert.equal(said(t), WORDS);
});

test('Yes: the words leave with the ticket and the air layer goes home; nothing is left behind', () => {
  const t = setup();
  t.experience.send({ type: 'SKIP' });
  t.scene.start({ skipped: true });
  t.loop.advance(320 + GUARD_MS);
  button(t.scene.dialog.node, COPY.BTN_DARE_01).click();
  t.loop.advance(2200);
  assert.equal(t.scene.dialog, null);
  assert.equal(t.air.layer.parent, doc.body);
  assert.equal(t.air.lines.length, 0);
  assert.equal(said(t), '');
});

test('leaving the scene removes the words', () => {
  const t = setup();
  t.scene.start();
  t.loop.advance(WORDS_LEAD + 1000);
  t.scene.dispose();
  assert.equal(t.air.lines.length, 0);
});
