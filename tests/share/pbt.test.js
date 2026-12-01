// The property-test helper itself: seed handling, determinism, the
// case floor, the failure report, and the edge dates the generators promise.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SEED, MIN_CASES, forAll, rng, seed, shrinkList, shrinkString } from './pbt.js';
import { EDGE_DATES, REJECTED_DATES } from './gen.js';

test('an unset seed gives the default and a set seed is used', () => {
  assert.equal(seed({}), DEFAULT_SEED);
  assert.equal(seed({ PBT_SEED: '77' }), 77);
  assert.equal(seed({ PBT_SEED: '-5' }), -5);
});

test('a bad seed throws and names PBT_SEED', () => {
  for (const bad of ['abc', '1.5', '', '99999999999999999999']) {
    assert.throws(() => seed({ PBT_SEED: bad }), /PBT_SEED/);
  }
});

test('the same seed gives the same sequence', () => {
  const a = rng(5);
  const b = rng(5);
  assert.deepEqual([a.next(), a.int(1, 9), a.bool()], [b.next(), b.int(1, 9), b.bool()]);
  assert.notEqual(rng(5).next(), rng(6).next());
});

test('forAll below the case floor throws', () => {
  assert.throws(() => forAll('few', MIN_CASES - 1, (r) => r.next(), () => {}), /at least/);
});

test('forAll passes a true property', () => {
  forAll('ok', MIN_CASES, (r) => r.int(0, 9), (n) => assert.ok(n >= 0 && n <= 9));
});

test('a failing property reports seed, case and a shrunk input', () => {
  let message = '';
  try {
    forAll('has x', MIN_CASES, (r) => r.string('abx', 5, 20), (s) => !s.includes('x'), { seed: 11, shrink: shrinkString });
  } catch (error) {
    message = error.message;
  }
  assert.match(message, /^PBT_FAIL seed=11 case=\d+\/200 property="has x" input="x"/);
  assert.match(message, /first failing input:/);
  assert.match(message, /Reproduce: PBT_SEED=11 npm run test:share/);
});

test('a throwing property reports its cause', () => {
  assert.throws(
    () => forAll('boom', MIN_CASES, (r) => r.next(), () => { throw new Error('bad thing\nmore'); }, { seed: 3 }),
    /cause: bad thing\n/,
  );
});

test('shrinkList drops halves then single items', () => {
  assert.deepEqual(shrinkList([1, 2]), [[1], [2], [2], [1]]);
  assert.deepEqual(shrinkList([]), []);
});

test('EDGE_DATES holds the dates the spec requires', () => {
  for (const d of ['1940-01-01', '2025-12-31', '1944-02-29', '2000-02-29']) assert.ok(EDGE_DATES.includes(d), d);
  assert.deepEqual(REJECTED_DATES, ['1950-02-29', '1999-02-29']);
  for (const d of REJECTED_DATES) assert.ok(!EDGE_DATES.includes(d), d);
  for (let m = 1; m <= 12; m += 1) assert.ok(EDGE_DATES.some((d) => Number(d.slice(5, 7)) === m), `month ${m}`);
});
