import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createAirText, showAirLine, sharedAirText } from '../../src/air-text/index.js';
import { WORDS } from '../../src/dare/copy.js';
import { WORDS_GROUPS } from '../../src/dare/timing.js';
import { createFakeDocument, find, spokenText, walk } from '../share/fake-dom.js';

let doc;
beforeEach(() => (doc = globalThis.document = createFakeDocument({ animations: true })));
afterEach(() => delete globalThis.document);

// setTimeout the test steps by hand.
function fakeClock() {
  let t = 0;
  let jobs = [];
  return {
    now: () => t,
    schedule(fn, ms) {
      const job = { fn, at: t + ms };
      jobs.push(job);
      return () => (jobs = jobs.filter((j) => j !== job));
    },
    advance(ms) {
      const end = t + ms;
      for (;;) {
        const next = jobs.filter((j) => j.at <= end).sort((a, b) => a.at - b.at)[0];
        if (!next) break;
        jobs = jobs.filter((j) => j !== next);
        t = next.at;
        next.fn();
      }
      t = end;
    },
    get pending() {
      return jobs.length;
    },
  };
}

const glyphBox = (line) => find(line.node, (n) => n.className === 'air-glyphs');
const animated = (node) => doc.running.filter((a) => a.node === node);

test('a line is real text: the glyphs are aria-hidden and a mirror says only the revealed words, in order', () => {
  const air = createAirText({ reduced: true });
  const line = air.show(WORDS, { manual: true, groups: WORDS_GROUPS });
  assert.equal(line.node.parent, air.layer);
  assert.equal(glyphBox(line).getAttribute('aria-hidden'), 'true');
  assert.equal(spokenText(line.node), '', 'nothing said before a word forms');
  line.reveal(0);
  line.reveal(1);
  assert.equal(spokenText(line.node), 'Will You');
  line.reveal(2);
  assert.equal(line.mirrorText, 'Will You Dare');
  line.revealAll();
  assert.equal(spokenText(line.node), WORDS);
  assert.equal(line.glyphs.map((g) => g.textContent).join(''), WORDS.replace(/\s/g, ''));
});

test('auto mode forms each word on its beat, then settles', async () => {
  const clock = fakeClock();
  const air = createAirText({ reduced: true, schedule: clock.schedule, now: clock.now });
  const line = air.show(WORDS, { groups: WORDS_GROUPS });
  const seen = [];
  for (const at of [0, 479, 480, 960, 1699, 1700, 2180, 2660, 3400]) {
    clock.advance(at - clock.now());
    seen.push([at, line.shown.length]);
  }
  assert.deepEqual(seen, [[0, 1], [479, 1], [480, 2], [960, 3], [1699, 3], [1700, 4], [2180, 5], [2660, 6], [3400, 7]]);
  let settled = false;
  line.settled.then(() => (settled = true));
  clock.advance(399);
  await Promise.resolve();
  assert.equal(settled, false);
  clock.advance(1);
  await Promise.resolve();
  assert.equal(settled, true, 'settled once the last word has formed');
});

test('showAirLine: an Operator line forms, holds, thins away and cleans up after itself', async () => {
  const clock = fakeClock();
  const air = createAirText({ schedule: clock.schedule, now: clock.now });
  const said = [];
  const line = air.show('YOU FOOL. THERE MIGHT BE NO WAY BACK.', { hold: 2600, announce: (t) => said.push(t) });
  assert.deepEqual(said, ['YOU FOOL. THERE MIGHT BE NO WAY BACK.'], 'announced once, whole');
  clock.advance(line.plan.settled + 2599);
  assert.equal(line.removed, false);
  clock.advance(1);
  // Vanishing: every animation it started ends, then it is gone.
  for (const a of [...doc.running]) a.finish();
  await line.gone;
  assert.equal(line.node.isConnected, false);
  assert.equal(air.lines.length, 0);
  assert.equal(clock.pending, 0, 'no timers left');

  const shared = showAirLine('THE PAST WELCOMES YOUR CURIOSITY.', { instant: true });
  assert.equal(shared.node.parent, sharedAirText().layer);
  assert.equal(spokenText(shared.node), 'THE PAST WELCOMES YOUR CURIOSITY.');
  sharedAirText().dispose();
});

test('the words regroup into YOU. COWARD!: the taunt is named, says itself once, and the words step back', () => {
  const air = createAirText();
  const words = air.show(WORDS, { id: 'dare-words', manual: true });
  words.revealAll();
  let landed = false;
  const taunt = words.regroupInto('YOU. COWARD!', { id: 'dare-taunt', className: 'dare-taunt', done: () => (landed = true) });
  assert.equal(taunt.node.id, 'dare-taunt');
  assert.ok(taunt.node.className.includes('dare-taunt'));
  assert.equal(spokenText(air.layer), 'YOU. COWARD!', 'the old words are hidden, so only the taunt is said');
  const flights = doc.running.filter((a) => a.node === words.node || words.glyphs.includes(a.node));
  flights.forEach((a) => a.finish());
  assert.equal(landed, true);
  assert.equal(words.node.hidden, true);

  taunt.fadeOut(300);
  animated(taunt.node).at(-1).finish();
  words.restore(300);
  assert.equal(words.node.hidden, false);
  assert.equal(spokenText(air.layer), WORDS);
});

test('reduced motion: words fade softly; no blur, no movement, no specks', () => {
  let frames = 0;
  const air = createAirText({ reduced: true, raf: () => frames++ });
  const line = air.show(WORDS, { manual: true });
  line.reveal(0);
  line.revealAll();
  const taunt = line.regroupInto('YOU. COWARD!');
  air.smoke(taunt.node, { duration: 700, puffs: 56, drift: 110 });
  for (const a of doc.running) {
    for (const f of a.frames) assert.deepEqual(Object.keys(f).filter((k) => k !== 'offset'), ['opacity'], 'opacity only');
  }
  assert.equal(air.field.spawned, 0);
  assert.equal(frames, 0, 'no particle frames');
});

test('full motion: glyphs condense out of a blur, and the specks stay under the cap', () => {
  let frames = 0;
  const ctx = { setTransform() {}, clearRect() {}, fillRect() {}, drawImage() {}, createRadialGradient: () => ({ addColorStop() {} }) };
  const make = doc.createElement;
  doc.createElement = (tag) => Object.assign(make(tag), tag === 'canvas' ? { getContext: () => ctx } : {});
  const air = createAirText({ limit: 50, raf: () => frames++, rand: () => 0.5 });
  const line = air.show(WORDS, { manual: true });
  for (const g of line.glyphs) g.getBoundingClientRect = () => ({ left: 10, top: 10, width: 20, height: 30 });
  for (const w of walk(line.node)) w.getBoundingClientRect ??= () => ({ left: 0, top: 0, width: 100, height: 30 });
  line.reveal(0);
  assert.ok(animated(line.glyphs[0]).some((a) => a.frames[0].filter?.includes('blur')));
  assert.ok(air.field.spawned > 0 && air.field.count <= 50, `capped: ${air.field.count}`);
  line.revealAll();
  assert.ok(air.field.count <= 50);
  assert.equal(frames, 1, 'one frame loop, however many words');
  const canvas = find(air.layer, (n) => n.tagName === 'CANVAS');
  assert.equal(canvas.getAttribute('aria-hidden'), 'true');
  air.dispose();
  assert.equal(air.field.count, 0);
  assert.equal(canvas.isConnected, false);
});

test('clean up: removing a line cancels its timers and animations; dispose takes the layer away', () => {
  const clock = fakeClock();
  const cancelled = [];
  const record = doc.record.bind(doc);
  doc.record = (node, frames, options) => Object.assign(record(node, frames, options), { cancel() { cancelled.push(this); } });
  const air = createAirText({ schedule: clock.schedule, now: clock.now });
  doc.body.append(air.layer);
  const line = air.show(WORDS, { groups: WORDS_GROUPS });
  clock.advance(1000);
  const started = doc.running.length;
  assert.ok(started > 0 && clock.pending > 0);
  air.clear();
  assert.equal(clock.pending, 0);
  assert.equal(cancelled.length, started, 'every animation it started is cancelled');
  assert.equal(line.node.isConnected, false);
  air.dispose();
  assert.equal(air.layer.isConnected, false);
});
