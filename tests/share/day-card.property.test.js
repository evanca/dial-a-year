// Property 9 of birthday-gift: Day_Card selection.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forAll } from './pbt.js';
import { artifacts, birthDate } from './gen.js';
import { dayDistance } from '../../src/share/date.js';
import { selectDayCardItems } from '../../src/share/day-card.js';

const TOPICS = ['music', 'movies', 'events'];

// An independent reference: filter, sort with a comparator written here.
function reference(birth, items) {
  const all = [];
  TOPICS.forEach((topic, t) => items[topic].forEach((artifact, i) => {
    if (typeof artifact.date !== 'string' || artifact.date.length !== 10) return;
    const [y, m, d] = artifact.date.split('-').map(Number);
    const [by, bm, bd] = birth.split('-').map(Number);
    const gap = Math.abs(Math.round((Date.UTC(y, m - 1, d) - Date.UTC(by, bm - 1, bd)) / 86400000));
    if (gap <= 14) all.push({ artifact, gap, t, i });
  }));
  all.sort((p, q) => (p.gap - q.gap)
    || (p.artifact.date.localeCompare(q.artifact.date))
    || (p.t - q.t) || (p.i - q.i));
  return all.slice(0, 3);
}

test('Feature: birthday-gift, Property 9: Day_Card selection: window, ordering, cap and exact-match flag', () => {
  forAll('day card selection', 300, (r) => {
    const birth = birthDate(r);
    return { birth, items: artifacts(r, birth) };
  }, ({ birth, items }) => {
    const got = selectDayCardItems(birth, items);
    const want = reference(birth, items);
    assert.ok(got.length <= 3);
    assert.deepEqual(got.map((x) => x.artifact), want.map((x) => x.artifact));
    assert.deepEqual(got.map((x) => x.topic), want.map((x) => TOPICS[x.t]));
    for (const item of got) {
      const distance = dayDistance(item.artifact.date, birth);
      assert.ok(distance <= 14);
      assert.equal(item.exact, distance === 0);
    }
    assert.deepEqual(selectDayCardItems(birth, items), got);
  });
});
