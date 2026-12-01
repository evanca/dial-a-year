// The pin-to-panel morph on the fake DOM (the morph): the copy and the
// hero get one path and the cross-fade, a hero drawn again mid-flight takes
// over the same frame, landing removes the copy, and closing plays the morph
// backwards from the current frame over the board.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from '../board/fake-dom.js';
import { boxOf, flyIn, FLIGHT } from '../../src/artifacts/flight.js';
import { fadeFrames, pathFrames } from '../../src/artifacts/morph.js';

const { doc } = installDom();
globalThis.getComputedStyle = (node) => ({ rotate: node.classList?.contains('obj-hero') ? '2deg' : '-3deg', font: '16px serif', color: 'black', getPropertyValue: (name) => (name === '--hero-aspect' ? '0.95' : '') });

// One MutationObserver the test fires by hand.
let observed = null;
globalThis.MutationObserver = class {
  constructor(fn) { this.fn = fn; }
  observe() { observed = this; }
  disconnect() { if (observed === this) observed = null; }
};

const PIN_BOX = { left: 0, top: 0, width: 150, height: 150 };
const HERO_BOX = { left: 300, top: 100, width: 300, height: 400 };

function heroNode(rect = HERO_BOX) {
  const hero = doc.createElement('article');
  hero.className = 'obj obj-hero';
  hero.rect = rect;
  hero.offsetWidth = rect.width;
  hero.offsetHeight = rect.height;
  const flip = doc.createElement('button');
  flip.className = 'obj-flip';
  hero.append(flip);
  return hero;
}

function scene() {
  const dialog = doc.createElement('dialog');
  const stage = doc.createElement('div');
  stage.className = 'stage-hero';
  stage.append(heroNode());
  dialog.append(stage);
  doc.body.append(dialog);
  const from = doc.createElement('article');
  from.rect = PIN_BOX;
  from.offsetWidth = 150;
  from.offsetHeight = 150;
  const tack = doc.createElement('span');
  tack.className = 'tack';
  from.append(tack);
  from.setAttribute('id', 'pin');
  const part = doc.createElement('div');
  return { dialog, stage, from, part };
}

const on = (selector) => doc.running.filter((a) => a.node.matches(selector));
const pin = { box: PIN_BOX, tilt: -3 };
const hero = { box: HERO_BOX, tilt: 2 };

beforeEach(() => {
  doc.running.length = 0;
  observed = null;
});

test('boxOf uses the layout size, centred in the rotated bounds', () => {
  const node = { getBoundingClientRect: () => ({ left: 10, top: 20, width: 120, height: 120 }), offsetWidth: 100, offsetHeight: 80 };
  assert.deepEqual(boxOf(node), { left: 20, top: 40, width: 100, height: 80 });
  const bare = { getBoundingClientRect: () => ({ left: 1, top: 2, width: 30, height: 40 }) };
  assert.deepEqual(boxOf(bare), { left: 1, top: 2, width: 30, height: 40 });
});

test('flyIn: an inert copy without id or tack, and the copy and hero on one path with the cross-fade', () => {
  const { dialog, from, part } = scene();
  flyIn({ dialog, from, parts: [part] });
  assert.equal(dialog.dataset.flight, 'in');
  const copy = dialog.querySelector('.board-flight .flight-copy');
  assert.equal(copy.getAttribute('aria-hidden'), 'true');
  assert.equal(copy.getAttribute('id'), null);
  assert.equal(copy.querySelector('.tack'), null);
  assert.equal(copy.inert, true);
  const [copyPath, copyFade] = on('.flight-copy');
  const [heroPath, heroFade] = on('.obj-hero');
  assert.deepEqual(copyPath.frames, pathFrames('copy', pin, hero));
  assert.deepEqual(heroPath.frames, pathFrames('hero', pin, hero));
  assert.deepEqual(copyFade.frames, fadeFrames('copy'));
  assert.deepEqual(heroFade.frames, fadeFrames('hero'));
  for (const a of [copyPath, copyFade, heroPath, heroFade]) assert.equal(a.options.duration, FLIGHT.open);
  assert.equal(copyPath.options.easing, FLIGHT.ease);
  assert.equal(heroPath.options.easing, FLIGHT.ease);
  assert.ok(dialog.querySelector('.obj-hero').classList.contains('is-flown'), 'the hero skips its own pin drop');
  assert.equal(on('.obj-flip')[0].frames[0].opacity, 0, 'Details waits out the flight');
  assert.equal(doc.running.find((a) => a.node === part).options.duration, FLIGHT.veil);
  assert.equal(doc.running.find((a) => a.options.pseudoElement === '::backdrop')?.options.duration, FLIGHT.veil);
});

test('a hero drawn again mid-flight (the topic loaded) takes over at the same frame', () => {
  const { dialog, stage, from } = scene();
  flyIn({ dialog, from });
  for (const a of doc.running) Object.assign(a, { currentTime: 210, playbackRate: 1 });
  const loaded = heroNode({ left: 320, top: 90, width: 280, height: 420 });
  stage.replaceChildren(loaded);
  observed.fn();
  const [path, fade] = on('.obj-hero').filter((a) => a.node === loaded);
  assert.equal(path.currentTime, 210);
  assert.equal(fade.currentTime, 210);
  assert.deepEqual(path.frames, pathFrames('hero', pin, { box: loaded.rect, tilt: 2 }));
  const copyPath = on('.flight-copy').at(-2);
  assert.equal(copyPath.currentTime, 210, 'the copy is re-aimed at the new hero on its frame');
  assert.deepEqual(copyPath.frames[1], pathFrames('copy', pin, { box: loaded.rect, tilt: 2 })[1]);
  assert.ok(loaded.classList.contains('is-flown'));
});

test('landing removes the copy and clears the flag; the hero stays as itself', () => {
  const { dialog, from } = scene();
  flyIn({ dialog, from });
  on('.flight-copy')[0].finish();
  assert.equal(dialog.querySelector('.board-flight'), null);
  assert.equal(dialog.dataset.flight, undefined);
  assert.equal(observed, null, 'no longer watching for a new hero');
  assert.ok(dialog.querySelector('.obj-hero.is-flown'));
});

test('cancel removes the copy and the flag', () => {
  const { dialog, from } = scene();
  const flight = flyIn({ dialog, from });
  flight.cancel();
  assert.equal(dialog.querySelector('.board-flight'), null);
  assert.equal(dialog.dataset.flight, undefined);
});

test('close after landing: the hero and a copy play the morph backwards over the board from the end', async () => {
  const { dialog, from } = scene();
  const flight = flyIn({ dialog, from });
  on('.flight-copy')[0].finish();
  doc.running.length = 0;
  const fly = flight.back();
  assert.equal(dialog.querySelector('.board-flight'), null);
  assert.equal(doc.body.querySelector('.panel-flight'), null, 'nothing flies until the pin is ready');
  const landed = fly();
  assert.ok(doc.body.querySelector('.board-flight .board-flight__veil'), 'the veil over the board');
  const ghost = doc.body.querySelector('.panel-flight .obj-hero');
  assert.ok(ghost, 'the hero flies home too');
  assert.equal(ghost.getAttribute('aria-hidden'), 'true');
  assert.equal(ghost.querySelector('.obj-flip'), null, 'without its Details button');
  assert.equal(doc.body.querySelector('.panel-flight').style['--hero-aspect'], '0.95', 'a placeholder keeps its height outside the panel');
  const back = doc.body.querySelector('.is-back .flight-copy');
  const [copyPath] = doc.running.filter((a) => a.node === back);
  const [ghostPath] = doc.running.filter((a) => a.node === ghost);
  for (const a of [copyPath, ghostPath]) {
    assert.equal(a.currentTime, FLIGHT.open, 'from the landed frame');
    assert.equal(a.playbackRate, -FLIGHT.open / FLIGHT.back, 'backwards, in the close time');
  }
  assert.deepEqual(copyPath.frames, pathFrames('copy', pin, hero), 'the same path');
  let done = false;
  landed.then(() => (done = true));
  await new Promise((r) => setImmediate(r));
  assert.equal(done, false);
  copyPath.finish();
  await landed;
  assert.equal(doc.body.querySelector('.is-back'), null);
  assert.equal(doc.body.querySelector('.panel-flight'), null);
});

test('close mid-flight reverses from the current frame, not from the end', async () => {
  const { dialog, from } = scene();
  const flight = flyIn({ dialog, from });
  for (const a of doc.running) Object.assign(a, { currentTime: 240, playbackRate: 1, playState: 'paused', pause() { this.paused = true; } });
  doc.running.length = 0;
  doc.record = ((record) => (node, frames, options) => Object.assign(record(node, frames, options), { pause() { this.paused = true; } }))(doc.record);
  const landed = flight.back()();
  const morph = doc.running.filter((a) => a.options.duration === FLIGHT.open);
  assert.ok(morph.length >= 4);
  for (const a of morph) {
    assert.equal(a.currentTime, 240);
    assert.equal(a.playbackRate, -FLIGHT.open / FLIGHT.back);
    assert.equal(a.paused, true, 'a paused flight stays paused (a stepped clock)');
  }
  morph[0].oncancel();
  await landed;
  assert.equal(doc.body.querySelector('.is-back'), null);
});
