// S01 → S02: the entrance hands over to the real dare scene and air layer.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createAirText } from '../../src/air-text/index.js';
import { createTimeline } from '../../src/motion/timeline.js';
import { COPY as DARE } from '../../src/dare/copy.js';
import { createDareScene } from '../../src/dare/scene.js';
import { COPY } from '../../src/entrance/copy.js';
import { FULL_TIMES } from '../../src/entrance/timing.js';
import { button, createFakeDocument, spokenText } from '../share/fake-dom.js';
import { setup } from './setup.js';

let doc;
beforeEach(() => (doc = globalThis.document = createFakeDocument()));
afterEach(() => delete globalThis.document);

function withDare() {
  let dare = null;
  const t = setup({ then: (info) => dare.start(info) });
  const schedule = (fn, ms) => {
    const due = t.loop.now() + ms;
    let live = true;
    t.loop.add((now) => (live && now >= due ? (fn(), false) : live));
    return () => (live = false);
  };
  const air = createAirText({ schedule, now: t.loop.now });
  doc.body.append(air.layer);
  const stage = Object.fromEntries(['wordsShown', 'dareShown', 'toDial', 'operatorLine', 'dialReady', 'leave'].map((k) => [k, () => {}]));
  dare = createDareScene({ experience: t.experience, timeline: createTimeline(), loop: t.loop, stage, air });
  return { ...t, air, dare };
}

test('after the pass, S02 forms its words and then opens the dare', () => {
  const t = withDare();
  t.scene.showTitle();
  button(doc.body, COPY.BTN_ENTRY_01).click();
  t.loop.advance(FULL_TIMES.words + 20);
  assert.equal(t.experience.state.name, 'WORDS_APPEARING');
  assert.equal(t.dare.dialog, null, 'the words come first');
  t.loop.advance(15000);
  assert.equal(t.experience.state.name, 'DARE_PROMPT');
  assert.ok(t.dare.dialog?.node.open, 'C02 is open');
  assert.equal(spokenText(t.air.layer).split(DARE.TXT_AIR_03).length, 2, 'each word once');
});

test('Skip Intro at 3000 ms: the dare is open over the room within 800 ms', () => {
  const t = withDare();
  t.scene.showTitle();
  button(doc.body, COPY.BTN_ENTRY_01).click();
  t.loop.advance(3000);
  button(doc.body, COPY.BTN_GLOBAL_04).click();
  t.loop.advance(800);
  assert.equal(t.experience.state.name, 'DARE_PROMPT');
  assert.ok(t.dare.dialog?.node.open);
  assert.ok(button(t.dare.dialog.node, DARE.BTN_DARE_01));
});
