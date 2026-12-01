// The Day_Card on the Recipient_Board: its DOM, and the one-way latch
// that decides it once the index is in and music, movies and events settled.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BOARD_COPY } from '../../src/board/copy.js';
import { dayCardNode } from '../../src/board/day-card.js';
import { selectDayCardItems } from '../../src/share/day-card.js';
import { file, status } from '../year-data/fake-net.js';
import { installDom } from './fake-dom.js';
import { setupBoard } from './setup.js';

const BORN = '1985-03-07'; // a music item of 1985 sits exactly on it
const BIRTHDAY = { year: 1985, name: null };
const card = (s) => s.doc.body.querySelector('.slot--day-card');
const rows = (node) => node.querySelectorAll('.day-card__item').map((li) => li.textContent);
const itemsOf = (year, born) => selectDayCardItems(born, Object.fromEntries(
  ['music', 'movies', 'events'].map((t) => [t, file(year, t).artifacts])));
const failEvents = (path) => (path === '1985/events.json' ? status(404) : undefined);

async function quietRounds(s) {
  for (let round = 0; round < 4; round++) {
    s.win.runTimers();
    await s.drain();
  }
}

test('the card: heading, nearest first, exact label only on an exact match, nothing to focus', () => {
  installDom();
  const items = itemsOf(1985, BORN);
  assert.ok(items.length > 0 && items[0].exact, 'the fixture has an exact match');
  const node = dayCardNode(items);
  assert.ok(node.classList.contains('slot--day-card'));
  assert.equal(node.querySelector('h3').textContent, BOARD_COPY.dayCardHeading);
  assert.equal(node.querySelector('.day-card').classList.contains('paper'), true);
  const li = node.querySelectorAll('.day-card__item');
  assert.equal(li.length, items.length);
  li.forEach((row, i) => {
    assert.ok(row.textContent.includes(items[i].artifact.title.replace(/^Sample [a-z ]+:\s*/i, '').replace(/[“”"]/g, '')));
    assert.equal(row.querySelectorAll('.day-card__exact').length, items[i].exact ? 1 : 0);
  });
  assert.equal(node.querySelectorAll('.day-card__exact').length, items.filter((i) => i.exact).length);
  assert.equal(node.querySelector('button, a, input, [tabindex]'), null, 'nothing to focus');
});

test('a title with markup stays text', () => {
  installDom();
  const node = dayCardNode([{ artifact: { title: '<b>Bold</b> & <img src=x>', date: BORN }, exact: false }]);
  assert.equal(node.querySelector('.day-card__title').textContent, '<b>Bold</b> & <img src=x>');
  assert.equal(node.querySelector('b'), null);
  assert.equal(node.querySelector('img'), null);
});

test('the card shows only after the topics settle, next to the cake card', async () => {
  const s = await setupBoard({ year: 1985, birthday: BIRTHDAY, birthDate: BORN });
  assert.equal(card(s), null, 'nothing before the data is in');
  await s.drain();
  const node = card(s);
  assert.ok(node, 'the card is pinned');
  assert.ok(s.doc.body.querySelector('.slot--bday'), 'the cake card shows too');
  assert.equal(node.parentElement, s.doc.body.querySelector('.slot--bday').parentElement, 'beside the year card');
  assert.deepEqual(rows(node), dayCardNode(itemsOf(1985, BORN)).querySelectorAll('.day-card__item').map((li) => li.textContent));
  assert.ok(s.doc.running.some((a) => a.node === node), 'dropped on arrival');
});

test('one topic missing: the card builds from the rest', async () => {
  const noEvents = (path) => {
    if (path !== '1985/index.json') return undefined;
    const index = file(1985, 'index');
    return { ok: true, status: 200, json: async () => ({ ...index, topics: index.topics.filter((t) => t.topic !== 'events'),
      unavailable: [...(index.unavailable ?? []), { topic: 'events', status: 'missing', reason: 'test' }] }) };
  };
  const s = await setupBoard({ year: 1985, birthDate: BORN, override: noEvents });
  await s.drain();
  const node = card(s);
  assert.ok(node);
  const expected = selectDayCardItems(BORN, { music: file(1985, 'music').artifacts, movies: file(1985, 'movies').artifacts, events: [] });
  assert.equal(node.querySelectorAll('.day-card__item').length, expected.length);
});

test('one topic failed: the card waits for the quiet retries, then builds without it', async () => {
  const s = await setupBoard({ year: 1985, birthDate: BORN, override: failEvents });
  await s.drain();
  assert.equal(card(s), null, 'a retry is still to come');
  await quietRounds(s);
  const node = card(s);
  assert.ok(node);
  const expected = selectDayCardItems(BORN, { music: file(1985, 'music').artifacts, movies: file(1985, 'movies').artifacts, events: [] });
  assert.equal(node.querySelectorAll('.day-card__item').length, expected.length);
});

test('a topic that recovers late through online() never changes the items', async () => {
  let fail = true;
  const s = await setupBoard({ year: 1985, birthDate: BORN, override: (p) => (fail ? failEvents(p) : undefined) });
  await s.drain();
  await quietRounds(s);
  const node = card(s);
  const before = rows(node);
  fail = false;
  s.win.dispatch('online');
  await quietRounds(s);
  assert.equal(s.pin('events').li.dataset.state, 'ready', 'the events pin came back');
  assert.equal(card(s), node, 'the same card');
  assert.deepEqual(rows(card(s)), before);
});

test('no item inside the window: no card at all', async () => {
  const s = await setupBoard({ year: 1985, birthDate: '1985-12-31', override: (p) => (/^1985\/(music|movies|events)\.json$/.test(p)
    ? { ok: true, status: 200, json: async () => ({ ...file(1985, p.split('/')[1].replace('.json', '')), artifacts: [] }) } : undefined) });
  await s.drain();
  assert.equal(card(s), null);
});

test('a plain birthday link and a plain year link show no Day_Card', async () => {
  for (const birthday of [BIRTHDAY, null]) {
    const s = await setupBoard({ year: 1985, birthday });
    await s.drain();
    assert.equal(card(s), null);
  }
});

test('a throw while building leaves the board running and is reported once', async () => {
  const reported = [];
  const original = globalThis.reportError;
  globalThis.reportError = (e) => reported.push(e);
  try {
    const s = await setupBoard({ year: 1985, birthDate: BORN, birthday: BIRTHDAY });
    const create = s.doc.createElement.bind(s.doc);
    s.doc.createElement = (tag) => {
      if (tag === 'h3') throw new Error('boom'); // only the Day_Card builds an <h3>
      return create(tag);
    };
    await s.drain();
    await s.drain();
    assert.equal(card(s), null);
    assert.equal(reported.length, 1, 'once, and never retried');
    assert.ok(s.board.shown.length > 0, 'the pins are up');
    assert.ok(s.doc.body.querySelector('.slot--bday'));
  } finally {
    globalThis.reportError = original;
  }
});

test('no timer or frame loop of its own, and dispose removes the node', async () => {
  const plain = await setupBoard({ year: 1985 });
  await plain.drain();
  const s = await setupBoard({ year: 1985, birthDate: BORN });
  await s.drain();
  assert.equal(s.win.timers.length, plain.win.timers.length, 'the same timers with and without the card');
  const source = readFileSync(new URL('../../src/board/day-card.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /setTimeout|setInterval|requestAnimationFrame/);
  assert.ok(card(s));
  s.board.dispose();
  assert.equal(card(s), null);
});
