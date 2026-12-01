// The artifact panel's open, close, abort and rapid-toggle behaviour,
// on the fake DOM. The loader is a stub the test answers by hand.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from '../board/fake-dom.js';
import { mountArtifactPanel, QUIET } from '../../src/artifacts/panel.js';

const { doc, win } = installDom();
globalThis.getComputedStyle = () => ({ opacity: '1', rotate: 'none', getPropertyValue: () => '' });
globalThis.addEventListener = (...a) => win.addEventListener(...a);
globalThis.removeEventListener = (...a) => win.removeEventListener(...a);
globalThis.innerWidth = 1440;
globalThis.innerHeight = 900;
// Retries wait on a timer the test fires by hand.
const timers = [];
globalThis.setTimeout = (fn, ms) => (timers.push({ fn, ms }), timers.length);

const art = (id) => ({ id, category: 'movies', title: `Film ${id}`, summary: 's', quality: 'verified', date: '1985-01', facts: [], sources: [] });
const DATA = { artifacts: [art('tmdb-1'), art('tmdb-2')], generatedAt: '2026-11-04T00:00:00Z' };

function setup(extra = {}) {
  const calls = [];
  const loader = (year, topic, { signal }) => new Promise((resolve, reject) => {
    const call = { year, topic, signal, resolve: () => resolve(DATA), reject: (kind) => reject(Object.assign(new Error(kind), { kind })) };
    signal.addEventListener('abort', () => call.reject('aborted'));
    calls.push(call);
  });
  const store = { values: { muted: false }, soundOn: true, set() {}, subscribe: () => () => {} };
  const played = [];
  const parent = doc.createElement('div');
  const panel = mountArtifactPanel({
    store, loader, media: async () => ({}), preference: { reduced: false }, parent, sound: { play: (id) => played.push(id) }, ...extra,
  });
  return { panel, calls, played, parent };
}
const flush = () => new Promise((r) => setImmediate(r));
const heading = (p) => p.dialog.querySelector('h2');

beforeEach(() => {
  doc.running.length = 0;
  timers.length = 0;
});

test('open shows the modal, the heading, placeholders and focus on the heading', () => {
  const { panel, calls, played } = setup();
  const opener = doc.createElement('button');
  panel.open({ year: 1985, topic: 'movies', opener });
  assert.equal(panel.dialog.open, true);
  assert.equal(panel.isOpen, true);
  assert.match(heading(panel).textContent, /1985/);
  assert.equal(panel.dialog.dataset.topic, 'movies');
  assert.equal(panel.dialog.dataset.layout, 'desk');
  assert.ok(panel.dialog.querySelector('.is-placeholder'));
  assert.equal(doc.activeElement, heading(panel));
  assert.deepEqual(played, ['sfx/paper_card_lift']);
  assert.equal(calls.length, 1);
});

test('an unknown topic throws and opens nothing', () => {
  const { panel } = setup();
  assert.throws(() => panel.open({ year: 1985, topic: 'nope' }), /unknown topic/);
  assert.equal(panel.dialog.open, false);
});

test('a loaded topic replaces the placeholders', async () => {
  const { panel, calls } = setup();
  panel.open({ year: 1985, topic: 'movies' });
  calls[0].resolve();
  await flush();
  assert.equal(panel.dialog.querySelector('.is-placeholder'), null);
  assert.ok(panel.dialog.querySelector('.obj-hero'));
});

test('a newer open aborts the older load, and the old answer shows nothing', async () => {
  const { panel, calls } = setup();
  panel.open({ year: 1985, topic: 'movies' });
  panel.open({ year: 1986, topic: 'movies' });
  assert.equal(calls[0].signal.aborted, true);
  assert.equal(calls[1].signal.aborted, false);
  calls[0].resolve(); // too late
  await flush();
  assert.ok(panel.dialog.querySelector('.is-placeholder'));
  calls[1].resolve();
  await flush();
  assert.equal(panel.dialog.querySelector('.is-placeholder'), null);
  assert.match(heading(panel).textContent, /1986/);
});

test('close aborts the load, fades out, then closes and returns focus to the opener', () => {
  const { panel, calls, played } = setup();
  const opener = doc.createElement('button');
  let closedWith = null;
  panel.open({ year: 1985, topic: 'movies', opener, onClose: (landed) => (closedWith = landed) });
  panel.close();
  assert.equal(calls[0].signal.aborted, true);
  assert.equal(panel.isOpen, false);
  assert.equal(panel.dialog.open, true); // still fading
  assert.ok(played.includes('sfx/paper_card_close'));
  doc.running.at(-1).finish();
  assert.equal(panel.dialog.open, false);
  assert.equal(doc.activeElement, opener);
  assert.ok(closedWith instanceof Promise);
});

test('the Close button, and Escape (cancel), close the panel; Escape is not left to the browser', () => {
  const { panel } = setup();
  panel.open({ year: 1985, topic: 'movies' });
  panel.dialog.querySelectorAll('button').find((b) => b.textContent === 'Close').click();
  assert.equal(panel.isOpen, false);
  panel.open({ year: 1985, topic: 'movies' });
  const cancel = panel.dialog.dispatch('cancel');
  assert.equal(cancel.defaultPrevented, true);
  assert.equal(panel.isOpen, false);
});

test('close with nothing open does nothing, and a second close during the fade is ignored', () => {
  const { panel, played } = setup();
  panel.close();
  assert.deepEqual(played, []);
  panel.open({ year: 1985, topic: 'movies' });
  panel.close();
  panel.close();
  assert.equal(played.filter((p) => p === 'sfx/paper_card_close').length, 1);
});

test('rapid toggle: close then open before the fade ends keeps the panel open', () => {
  const { panel, calls } = setup();
  panel.open({ year: 1985, topic: 'movies' });
  panel.close();
  const fade = doc.running.at(-1);
  panel.open({ year: 1986, topic: 'movies' });
  assert.equal(panel.isOpen, true);
  fade.finish(); // the old close fade ends late: it must not close the reopened panel
  assert.equal(panel.dialog.open, true);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].signal.aborted, false);
});

test('rapid toggle: 20 open/close pairs leave one open modal and only the last load live', () => {
  const { panel, calls } = setup();
  for (let i = 0; i < 20; i++) {
    panel.open({ year: 1980 + i, topic: 'movies' });
    panel.close();
  }
  panel.open({ year: 2000, topic: 'movies' });
  assert.equal(panel.isOpen, true);
  assert.deepEqual(calls.filter((c) => !c.signal.aborted).map((c) => c.year), [2000]);
});

test('a failed load is retried quietly, then the panel closes', async () => {
  const { panel, calls } = setup();
  panel.open({ year: 1985, topic: 'movies' });
  for (let n = 1; n <= QUIET.tries; n++) {
    calls.at(-1).reject('network');
    await flush();
    assert.equal(timers.at(-1).ms, QUIET.waitMs * n);
    assert.ok(panel.dialog.querySelector('.is-placeholder'), 'placeholders stay while retrying');
    timers.pop().fn();
  }
  assert.equal(calls.length, QUIET.tries + 1);
  calls.at(-1).reject('network');
  await flush();
  assert.equal(panel.isOpen, false);
});

test('an offline failure closes the panel at once; a retry after close does not reload', async () => {
  const { panel, calls } = setup();
  panel.open({ year: 1985, topic: 'movies' });
  calls[0].reject('network');
  await flush();
  const retry = timers.pop();
  panel.close();
  retry.fn();
  assert.equal(calls.length, 1);
  panel.open({ year: 1985, topic: 'movies' });
  calls.at(-1).reject('offline');
  await flush();
  assert.equal(panel.isOpen, false);
});

test('Details flips the hero and plays the page-flip sound', async () => {
  const { panel, calls, played } = setup();
  panel.open({ year: 1985, topic: 'movies' });
  calls[0].resolve();
  await flush();
  panel.dialog.querySelector('.obj-flip').click();
  assert.ok(played.includes('sfx/paper_page_flip'));
  assert.ok(panel.dialog.querySelector('.obj-hero').classList.contains('is-flipped'));
});

test('keys inside the panel stop at the dialog; resize updates the layout while open', () => {
  const { panel } = setup();
  panel.open({ year: 1985, topic: 'movies' });
  assert.equal(panel.dialog.dispatch('keydown', {}).stopped, true);
  globalThis.innerWidth = 400;
  win.dispatch('resize');
  assert.equal(panel.dialog.dataset.layout, 'phone');
  globalThis.innerWidth = 1440;
});

test('dispose removes the dialog and the resize listener', () => {
  const { panel, parent } = setup();
  panel.open({ year: 1985, topic: 'movies' });
  panel.dispose();
  assert.equal(parent.children.length, 0);
  globalThis.innerWidth = 400;
  win.dispatch('resize');
  assert.equal(panel.dialog.dataset.layout, 'desk');
  globalThis.innerWidth = 1440;
});

test('opened from a pin: the paper flies in, and close flies it home at once, focus on the pin', async () => {
  const { panel, calls } = setup();
  const pin = doc.createElement('button');
  pin.rect = { left: 0, top: 0, width: 150, height: 150 };
  pin.cloneNode = () => doc.createElement('div');
  let landed = null;
  panel.open({ year: 1985, topic: 'movies', opener: pin, from: pin, onClose: (p) => (landed = p) });
  assert.equal(panel.dialog.dataset.flight, 'in');
  panel.close();
  assert.equal(panel.dialog.open, false); // no fade: the flight carries the close
  assert.equal(panel.isOpen, false);
  assert.equal(doc.activeElement, pin);
  assert.ok(landed instanceof Promise);
  assert.equal(calls[0].signal.aborted, true);
  // a new open is allowed straight away
  panel.open({ year: 1986, topic: 'movies' });
  assert.equal(panel.isOpen, true);
});

test('reduced motion skips the flight and uses the fade', () => {
  const { panel } = setup({ preference: { reduced: true } });
  const pin = doc.createElement('button');
  pin.rect = { left: 0, top: 0, width: 150, height: 150 };
  panel.open({ year: 1985, topic: 'movies', opener: pin, from: pin });
  assert.equal(panel.dialog.dataset.flight, undefined);
  assert.equal(panel.dialog.dataset.motion, 'reduced');
});

// The music player bar (listen.js) lives in the dialog, shows with a music
// topic and closes with the panel.
test('music: the player bar shows with one frame, and closing the panel removes it', async () => {
  const song = (id, track) => ({ ...art(id), category: 'music', title: `Song ${id} — Band`, facts: [{ label: 'Type', value: 'Single' }], spotifyTrackId: track });
  const music = { artifacts: [song('mb-1', '4nFNJmjfgBF7jwv2oBC45b'), song('mb-2', '3elV4E1GOKfF0MVRgdp6eU')], generatedAt: '2026-11-04T00:00:00Z' };
  const { panel } = setup({ loader: async () => music });
  const bar = panel.dialog.querySelector('.listen-bar');
  assert.ok(bar, 'the bar is part of the dialog');
  assert.equal(bar.hidden, true, 'hidden before a music topic loads');
  panel.open({ year: 1985, topic: 'music' });
  await flush();
  assert.equal(bar.hidden, false);
  assert.equal(panel.dialog.querySelectorAll('iframe').length, 1);
  panel.close();
  assert.equal(bar.hidden, true);
  assert.equal(panel.dialog.querySelectorAll('iframe').length, 0);
});
