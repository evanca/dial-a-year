// The prices reference on screen: the footnote text comes from the
// file's stored as-of month, and the year on a card reads "2026*".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { referenceNote, starYear, todayPrice } from '../../src/artifacts/reference.js';

const ref = (through, months) => ({ year: 2026, through, months, source: { title: 'BLS', url: 'https://data.bls.gov/' } });

test('the footnote names the months averaged, from the stored as-of month', () => {
  assert.deepEqual(referenceNote(ref('2026-09', 9)), {
    year: 2026, footnote: '* 2026 = average of Jan–Sep 2026, the months published so far (BLS)', short: '*Jan–Sep avg',
  });
  assert.equal(referenceNote(ref('2026-03', 3)).footnote, '* 2026 = average of Jan–Mar 2026, the months published so far (BLS)');
  assert.equal(referenceNote(ref('2026-01', 1)).short, '*Jan avg', 'the phone form on the prices face');
  assert.equal(referenceNote(ref('2026-01', 1)).footnote, '* 2026 = average of Jan 2026, the months published so far (BLS)');
});

test('no footnote for a full year, a missing reference or one that disagrees with itself', () => {
  assert.equal(referenceNote(ref('2026-12', 12)), null);
  assert.equal(referenceNote(undefined), null);
  assert.equal(referenceNote(ref('2026-09', 8)), null);
  assert.equal(referenceNote({ ...ref('2025-09', 9) }), null);
  assert.equal(referenceNote(ref('2026-9', 9)), null);
});

test('every built prices file with BLS cards carries the footnote the screen shows', () => {
  const years = readdirSync('data').filter((d) => /^\d{4}$/.test(d));
  const files = years.map((y) => `data/${y}/prices.json`).filter(existsSync);
  const notes = new Set();
  for (const f of files) {
    const doc = JSON.parse(readFileSync(f, 'utf8'));
    if (!doc.artifacts.some((a) => a.id.startsWith('bls-'))) continue;
    notes.add(referenceNote(doc.reference)?.footnote);
  }
  assert.deepEqual([...notes], ['* 2026 = average of Jan–Sep 2026, the months published so far (BLS)']);
});

test('starYear marks "in 2026" once, and leaves other numbers alone', () => {
  const note = referenceNote(ref('2026-09', 9));
  assert.equal(starYear('$1 in 1985 = $3.09 in 2026', note), '$1 in 1985 = $3.09 in 2026*');
  assert.equal(starYear(starYear('$3.09 in 2026', note), note), '$3.09 in 2026*');
  assert.equal(starYear('$2026.00 in 2026 money', note), '$2026.00 in 2026* money');
  assert.equal(starYear('$3.09 in 2026', null), '$3.09 in 2026');
});

test('todayPrice reads the reference-year value from its fact, whatever the year', () => {
  assert.deepEqual(todayPrice({ facts: [{ label: 'In 2026 dollars (CPI)', value: '$2.48' }] }), { year: '2026', value: '$2.48' });
  assert.equal(todayPrice({ facts: [{ label: '1985 average', value: '$0.80' }] }), null);
  assert.equal(todayPrice({}), null);
});
