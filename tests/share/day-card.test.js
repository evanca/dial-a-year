// Day_Card selection: worked examples and edge cases.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_ITEMS, WINDOW_DAYS, selectDayCardItems } from '../../src/share/day-card.js';

const a = (id, date) => ({ id, date });
const ids = (list) => list.map((x) => x.artifact.id);

test('constants', () => {
  assert.equal(WINDOW_DAYS, 14);
  assert.equal(MAX_ITEMS, 3);
});

test('worked example: nearest first, one exact match', () => {
  const got = selectDayCardItems('1985-05-12', {
    music: [a('m1', '1985-05-20')],
    movies: [a('f1', '1985-05-12')],
    events: [a('e1', '1985-05-10')],
  });
  assert.deepEqual(ids(got), ['f1', 'e1', 'm1']);
  assert.deepEqual(got.map((x) => x.exact), [true, false, false]);
  assert.deepEqual(got.map((x) => x.topic), ['movies', 'events', 'music']);
});

test('a missing or undefined topic is fine', () => {
  const got = selectDayCardItems('1985-05-12', { music: [a('m', '1985-05-13')], movies: undefined });
  assert.deepEqual(ids(got), ['m']);
  assert.deepEqual(selectDayCardItems('1985-05-12', {}), []);
});

test('nothing inside the window gives an empty list', () => {
  assert.deepEqual(selectDayCardItems('1985-05-12', { music: [a('m', '1985-06-01'), a('n', '1985-04-20')] }), []);
});

test('the window ends at 14 days, both sides', () => {
  const got = selectDayCardItems('1985-05-15', { music: [a('in1', '1985-05-01'), a('in2', '1985-05-29'), a('out', '1985-04-30')] });
  assert.deepEqual(ids(got), ['in1', 'in2']);
});

test('bare years, year-months, missing dates and other topics never qualify', () => {
  const got = selectDayCardItems('1985-05-12', {
    music: [a('y', '1985'), a('ym', '1985-05'), { id: 'none' }, null],
    movies: [a('ok', '1985-05-12')],
    books: [a('b', '1985-05-12')],
  });
  assert.deepEqual(ids(got), ['ok']);
});

test('ties break by distance, earlier date, topic, file order', () => {
  // distance 2: 05-10 (earlier) before 05-14; same date: music, movies, events; same topic: file order.
  const got = selectDayCardItems('1985-05-12', {
    music: [a('m-late', '1985-05-14')],
    movies: [a('f', '1985-05-10')],
    events: [a('e', '1985-05-10')],
  });
  assert.deepEqual(ids(got), ['f', 'e', 'm-late']);
  const same = selectDayCardItems('1985-05-12', {
    music: [a('m1', '1985-05-11'), a('m2', '1985-05-11')],
    movies: [a('f1', '1985-05-11')],
    events: [a('e1', '1985-05-11')],
  });
  assert.deepEqual(ids(same), ['m1', 'm2', 'f1']);
});

test('at most 3 items, no per-topic quota', () => {
  const got = selectDayCardItems('1985-05-12', { music: ['1', '2', '3', '4'].map((n) => a(`m${n}`, '1985-05-12')) });
  assert.equal(got.length, 3);
});

test('150 artifacts finish within 10 ms', () => {
  const list = (t) => Array.from({ length: 50 }, (_, i) => a(`${t}${i}`, `1985-05-${String(1 + (i % 28)).padStart(2, '0')}`));
  const input = { music: list('m'), movies: list('f'), events: list('e') };
  selectDayCardItems('1985-05-12', input); // warm up
  const start = process.hrtime.bigint();
  selectDayCardItems('1985-05-12', input);
  assert.ok(Number(process.hrtime.bigint() - start) / 1e6 < 10);
});
