// The handover after a lost context (src/boot/handover.js and the room's
// context-loss-entry.js): the room stops, the page loads again with the
// player's place in sessionStorage and `/?year=` kept, and the fallback
// resumes there (src/fallback/flow.js `resume`) with no title card.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { RESTORE_WAIT_MS } from '../../src/boot/context-loss.js';
import { HANDOVER_KEY, resumePlace, saveHandover, takeHandover } from '../../src/boot/handover.js';
import { createExperience } from '../../src/experience/controller.js';
import { createFallbackFlow } from '../../src/fallback/flow.js';
import { yearForm } from '../../src/fallback/year-form.js';
import { watchRoomContext } from '../../src/scene/context-loss-entry.js';
import { LINES } from '../../src/scene/lines.js';
import { createFakeDocument, find } from '../share/fake-dom.js';
import { fakeTimers } from '../fallback/timers.js';

function fakeStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    get size() {
      return map.size;
    },
  };
}

const at = (name, patch = {}) => ({ name, year: null, returnTo: null, ...patch });

test('a year from the call on resumes on its board', () => {
  for (const name of ['CALL_CONNECTING', 'CHOSEN_CONFIRMED', 'TIME_TUNNEL', 'YEAR_BOARD', 'ARTIFACT_OPEN', 'SHARE_PROMPT']) {
    assert.deepEqual(resumePlace(at(name, { year: 1985 })), { to: 'board', year: 1985 }, name);
  }
  assert.deepEqual(resumePlace(at('EXIT_PROMPT', { year: 1985, returnTo: 'YEAR_BOARD' })), { to: 'board', year: 1985 });
});

test('with no year chosen, the year panel; a shared invitation stays an invitation', () => {
  for (const name of ['ENTRY', 'DARE_PROMPT', 'PHONE_READY', 'YEAR_REJECTION']) {
    assert.deepEqual(resumePlace(at(name)), { to: 'panel', year: null }, name);
  }
  // Backed out of the final warning: the year was never called.
  assert.deepEqual(resumePlace(at('PHONE_READY', { year: 1985 })), { to: 'panel', year: null });
  assert.deepEqual(resumePlace(at('FINAL_WARNING', { year: 1985 })), { to: 'panel', year: null });
  assert.deepEqual(resumePlace(at('EXIT_PROMPT', { returnTo: 'PHONE_READY' })), { to: 'panel', year: null });
  assert.deepEqual(resumePlace(at('SHARED_ENTRY', { year: 1985 })), { to: 'invite', year: 1985 });
});

test('the note is read once, and a broken or missing one is ignored', () => {
  const storage = fakeStorage();
  assert.equal(takeHandover(storage), null);
  saveHandover(storage, { to: 'board', year: 1985 });
  assert.deepEqual(takeHandover(storage), { to: 'board', year: 1985 });
  assert.equal(takeHandover(storage), null, 'a later reload tries the room again');
  storage.setItem(HANDOVER_KEY, '{nope');
  assert.equal(takeHandover(storage), null);
  storage.setItem(HANDOVER_KEY, JSON.stringify({ to: 'tunnel' }));
  assert.equal(takeHandover(storage), null);
  const refused = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  assert.equal(saveHandover(refused, { to: 'panel', year: null }), false);
  assert.equal(takeHandover(refused), null);
  assert.equal(takeHandover(null), null);
});

// The room's side with a fake canvas, loop, renderer and page address.
function room({ href = 'https://dial.test/?quality=low', state }) {
  const canvas = new EventTarget();
  const timers = fakeTimers();
  const storage = fakeStorage();
  const log = [];
  const location = { href, replace: (url) => log.push(['replace', url]) };
  watchRoomContext({
    canvas, timers, storage, location, doc: null, state,
    loop: { dispose: () => log.push(['loop disposed']) },
    renderer: { dispose: () => log.push(['renderer disposed']) },
    onRestored: () => log.push(['redraw']),
  });
  const lose = () => canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
  const restore = () => canvas.dispatchEvent(new Event('webglcontextrestored'));
  return { timers, storage, log, lose, restore };
}

test('room: restored in time, the room redraws and the page stays', () => {
  const r = room({ state: () => at('YEAR_BOARD', { year: 1985 }) });
  r.lose();
  r.timers.advance(RESTORE_WAIT_MS - 1);
  r.restore();
  r.timers.advance(60_000);
  assert.deepEqual(r.log, [['redraw']]);
  assert.equal(r.storage.size, 0);
});

test('room: no restore stops the loop and loads /?year= with the board kept, once', () => {
  const r = room({ state: () => at('TIME_TUNNEL', { year: 1985 }) });
  r.lose();
  r.timers.advance(RESTORE_WAIT_MS);
  r.lose();
  r.timers.advance(RESTORE_WAIT_MS * 2);
  assert.deepEqual(r.log, [['loop disposed'], ['renderer disposed'], ['replace', 'https://dial.test/?quality=low&year=1985']]);
  assert.deepEqual(takeHandover(r.storage), { to: 'board', year: 1985 });
});

test('room: no year chosen drops a stale ?year= and resumes on the panel', () => {
  const r = room({ href: 'https://dial.test/?year=1985', state: () => at('PHONE_READY') });
  r.lose();
  r.timers.advance(RESTORE_WAIT_MS);
  assert.deepEqual(r.log.at(-1), ['replace', 'https://dial.test/']);
  assert.deepEqual(takeHandover(r.storage), { to: 'panel', year: null });
});

// The fallback's side on the real machine, as fallback-entry.js runs it.
let doc;
beforeEach(() => (doc = globalThis.document = createFakeDocument()));
afterEach(() => delete globalThis.document);

function fallback(yearParam) {
  const timers = fakeTimers();
  const experience = createExperience({ yearParam });
  const settings = { values: { muted: true }, set(patch) { Object.assign(this.values, patch); } };
  let flow = null;
  const form = yearForm({ lines: LINES, timers, onYear: (y) => flow.onYear(y) });
  flow = createFallbackFlow({ experience, settings, preference: { reduced: false, subscribe() {} }, form, parent: doc.body, timers });
  return { experience, flow, form };
}

const card = () => find(doc.body, (n) => n.className === 'en-title');

test('fallback: a kept year goes straight to its board, no title card', () => {
  const f = fallback('1985');
  f.flow.resume({ to: 'board', year: 1985 });
  assert.equal(f.experience.state.name, 'YEAR_BOARD_LOADING');
  assert.equal(f.experience.state.year, 1985);
  assert.equal(card(), undefined);
});

test('fallback: no year opens the typed-year panel, focus in its field', () => {
  const f = fallback(null);
  f.flow.resume({ to: 'panel', year: null });
  assert.equal(f.experience.state.name, 'PHONE_READY');
  assert.equal(f.form.node.hidden, false);
  assert.equal(doc.activeElement, f.form.input);
  assert.equal(card(), undefined);
});

test('fallback: a board whose year was lost on the way opens the panel instead', () => {
  const f = fallback(null);
  f.flow.resume({ to: 'board', year: 1985 });
  assert.equal(f.experience.state.name, 'PHONE_READY');
});
