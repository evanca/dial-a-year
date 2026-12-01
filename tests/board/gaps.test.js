// The board never tells the player that data is missing:
// a topic with no data has no pin, a runtime failure is retried
// quietly and then leaves, and nothing anywhere in the DOM says why.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { file, ok, status } from '../year-data/fake-net.js';
import { gapsIn } from './gap-text.js';
import { setupBoard } from './setup.js';

const onBoard = (s) => s.board.shown.map((p) => p.topic);
const slotsInDom = (s) => s.doc.body.querySelectorAll('.pins .slot').length;

// An index for `year` that lists only `keep`; the rest are build-time gaps.
function indexOnly(year, keep, status = 'missing') {
  const index = file(year, 'index');
  const listed = index.topics.filter((t) => keep.includes(t.topic));
  const gone = index.topics.filter((t) => !keep.includes(t.topic)).map((t) => ({ topic: t.topic, status, reason: 'test' }));
  return ok({ ...index, topics: listed, unavailable: [...index.unavailable, ...gone] });
}

test('the old gap strings are gone from the copy', async () => {
  const copy = await import('../../src/artifacts/copy.js');
  assert.equal(copy.BOARD, undefined);
  assert.equal(copy.ARCHIVES, undefined);
  assert.equal(copy.QUALITY.partial, undefined);
  for (const key of ['failed', 'offline', 'retry', 'archive', 'photoLost', 'previewFailed']) assert.equal(copy.COPY[key], undefined, key);
});

test('a topic missing at build time has no pin and no gap text', async () => {
  const keep = ['music', 'movies', 'events', 'prices', 'people', 'mystery'];
  const s = await setupBoard({ year: 1969, override: (p) => (p === '1969/index.json' ? indexOnly(1969, keep) : undefined) });
  await s.drain();
  assert.ok(!onBoard(s).includes('news'));
  assert.equal(s.pin('news').li.parent, null, 'the news slot is not in the DOM');
  assert.equal(slotsInDom(s), 6);
  assert.deepEqual(gapsIn(s.doc), []);
});

test('a year with no reported mystery has no mystery pin and says nothing about it', async () => {
  for (const year of [1985, 1999]) {
    const s = await setupBoard({ year });
    await s.drain();
    assert.ok(!onBoard(s).includes('mystery'), String(year));
    assert.equal(s.pin('mystery').li.parent, null);
    assert.equal(s.net.paths().filter((p) => p.endsWith('mystery.json')).length, 0, 'never fetched');
    assert.deepEqual(gapsIn(s.doc), [], String(year));
    assert.doesNotMatch(s.doc.body.textContent, /mystery|UFO/i);
  }
});

test('1955: news the build marked failed has no pin, no Try again and no text', async () => {
  const s = await setupBoard({ year: 1955 });
  await s.drain();
  s.win.runTimers();
  await s.drain();
  assert.ok(!onBoard(s).includes('news'));
  assert.equal(s.net.paths().filter((p) => p === '1955/news.json').length, 0, 'a build-time gap is never fetched');
  assert.deepEqual(gapsIn(s.doc), []);
});

test('missing and failed topics together: fewer pins, laid out in the seats for their count', async () => {
  for (const [keep, count] of [[['music', 'movies', 'events', 'prices', 'people', 'mystery'], 6],
    [['music', 'events', 'prices', 'people', 'mystery'], 5], [['music', 'events', 'people', 'mystery'], 4]]) {
    const s = await setupBoard({ year: 1969, override: (p) => (p === '1969/index.json' ? indexOnly(1969, keep, count === 4 ? 'failed' : 'missing') : undefined) });
    await s.drain();
    assert.deepEqual(onBoard(s), keep);
    assert.equal(slotsInDom(s), count);
    assert.equal(s.doc.body.querySelector('.pins').dataset.count, String(count));
    const placed = s.board.shown.map((p) => [Number(p.li.style['--x']), Number(p.li.style['--y'])]);
    assert.equal(new Set(placed.map(String)).size, count, 'every pin has its own seat');
    assert.deepEqual(gapsIn(s.doc), []);
  }
});

test('a runtime failure is retried quietly, and the pin waits as a loading face', async () => {
  let fail = true;
  const s = await setupBoard({ override: (path) => (fail && path === '1985/events.json' ? status(404) : undefined) });
  await s.drain();
  const events = s.pin('events');
  assert.ok(onBoard(s).includes('events'), 'still up while a retry is to come');
  assert.equal(events.li.dataset.state, 'loading');
  assert.ok(events.article.classList.contains('is-loading'));
  assert.deepEqual(gapsIn(s.doc), []);
  fail = false;
  s.win.runTimers(); // the first quiet round
  await s.drain();
  assert.equal(events.li.dataset.state, 'ready');
  assert.equal(s.pin('events').li, events.li, 'the same pin fills in place');
  assert.equal(s.net.paths().filter((p) => p === '1985/events.json').length, 2);
});

test('a runtime failure that keeps failing leaves the board after the quiet rounds, with no message', async () => {
  const s = await setupBoard({ override: (path) => (path === '1985/events.json' ? status(404) : undefined) });
  await s.drain();
  for (let round = 0; round < 4; round++) {
    s.win.runTimers();
    await s.drain();
  }
  assert.equal(s.net.paths().filter((p) => p === '1985/events.json').length, 3, 'the first try and two quiet rounds');
  assert.ok(!onBoard(s).includes('events'));
  assert.equal(s.pin('events').li.parent, null);
  assert.equal(slotsInDom(s), 5, '1985 had six pins; events left');
  assert.deepEqual(gapsIn(s.doc), []);
});

test('focus inside a pin that leaves goes to the heading', async () => {
  const s = await setupBoard({ override: (path) => (path === '1985/events.json' ? status(404) : undefined) });
  await s.drain();
  s.pin('events').button.focus();
  for (let round = 0; round < 4; round++) {
    s.win.runTimers();
    await s.drain();
  }
  assert.equal(s.doc.activeElement, s.board.heading);
});

test('nothing loads: a usable board with the year card and no pins, no "unavailable" and no Try again', async () => {
  const s = await setupBoard({ override: (path) => (path === '1985/index.json' ? status(404) : undefined) });
  await s.drain();
  for (let round = 0; round < 4; round++) {
    s.win.runTimers();
    await s.drain();
  }
  assert.equal(s.net.paths().filter((p) => p === '1985/index.json').length, 3);
  assert.deepEqual(onBoard(s), []);
  assert.equal(s.doc.body.querySelector('.age').textContent, '');
  assert.equal(s.doc.body.querySelector('button.ink'), null);
  assert.ok(s.events.includes('LOADED'), 'a failed index is still a usable board');
  assert.equal(s.experience.state.name, 'YEAR_BOARD');
  assert.deepEqual(gapsIn(s.doc), []);
});
