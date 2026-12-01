// Properties 2, 3 and 8 of birthday-gift: the date rules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forAll, shrinkString } from './pbt.js';
import { EDGE_DATES, REJECTED_DATES, birthDate } from './gen.js';
import { birthDateFromHash, checkBirthDate, dayDistance, isRealDate } from '../../src/share/date.js';

const pad = (n, w = 2) => String(n).padStart(w, '0');

function invalidInput(r) {
  switch (r.int(0, 4)) {
    case 0: return { value: '', badInput: r.bool() };
    case 1: return { value: r.string('0123456789-/ ax.', 1, 14), badInput: false };
    case 2: { // right shape, not on the calendar
      const y = r.int(1940, 2025);
      const bad = r.pick([[0, 10], [13, 5], [r.pick([4, 6, 9, 11]), 31], [r.int(1, 12), 0], [2, r.int(30, 31)], [r.int(1, 12), r.int(32, 99)]]);
      return { value: `${pad(y, 4)}-${pad(bad[0])}-${pad(bad[1])}`, badInput: false };
    }
    case 3: return { value: r.pick(REJECTED_DATES), badInput: false };
    default: { // a real date outside the range
      const y = r.bool() ? r.int(1000, 1939) : r.int(2026, 2999);
      return { value: `${pad(y, 4)}-${pad(r.int(1, 12))}-${pad(r.int(1, 28))}`, badInput: false };
    }
  }
}

test('Feature: birthday-gift, Property 2: Invalid Birth_Date is always rejected, never silently fixed', () => {
  forAll('invalid birth date', 300, invalidInput, ({ value, badInput }) => {
    const checked = checkBirthDate(value, { badInput });
    assert.match(checked, /^TXT_ENTRY_0[789]$/);
    const year = Number(value.slice(0, 4));
    // Out-of-range but real dates are rejected by checkBirthDate only; the
    // link reader checks the calendar, so only calendar failures must be null.
    const read = birthDateFromHash(`#born=${encodeURIComponent(value)}`, year);
    if (checked !== 'TXT_ENTRY_09') assert.equal(read, null);
    for (const [m, d] of [[2, 28], [3, 1]]) assert.notEqual(read, `${pad(year, 4)}-${pad(m)}-${pad(d)}`, 'neighbouring date');
    if (read !== null) assert.equal(read, value);
  }, { shrink: (i) => shrinkString(i.value).map((value) => ({ ...i, value })) });
});

// A second routine, built on Date.UTC round-tripping, not on date.js.
function referenceReal(y, m, d) {
  const t = new Date(Date.UTC(2000, 0, 1));
  t.setUTCFullYear(y, m - 1, d);
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

test('Feature: birthday-gift, Property 3: The leap-year rule matches an independent calendar reference', () => {
  for (let y = 1940; y <= 2025; y += 1) {
    for (let m = 1; m <= 12; m += 1) {
      for (let d = 1; d <= 31; d += 1) assert.equal(isRealDate(y, m, d), referenceReal(y, m, d), `${y}-${m}-${d}`);
    }
  }
  for (const [y, expected] of [[1944, true], [2000, true], [1950, false], [1999, false]]) {
    assert.equal(isRealDate(y, 2, 29), expected);
    assert.equal(referenceReal(y, 2, 29), expected);
  }
  forAll('leap years', 300, (r) => ({ y: r.int(1940, 2025), m: r.int(0, 13), d: r.int(0, 32) }), ({ y, m, d }) => {
    assert.equal(isRealDate(y, m, d), m >= 1 && m <= 12 && d >= 1 && referenceReal(y, m, d));
  });
});

// Proleptic Gregorian day number, written out by hand.
function dayNumber(date) {
  const [y, m, d] = date.split('-').map(Number);
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400);
}

test('Feature: birthday-gift, Property 8: Day_Distance is a whole number of calendar days, independent of time zone', () => {
  const saved = process.env.TZ;
  try {
    forAll('day distance', 300, (r) => [birthDate(r), r.bool() ? birthDate(r) : r.pick(EDGE_DATES)], ([a, b]) => {
      const expected = Math.abs(dayNumber(a) - dayNumber(b));
      for (const tz of ['Pacific/Kiritimati', 'America/Los_Angeles']) {
        process.env.TZ = tz;
        const got = dayDistance(a, b);
        assert.ok(Number.isInteger(got) && got >= 0);
        assert.equal(got, expected, `${a} ${b} in ${tz}`);
      }
    });
  } finally {
    if (saved === undefined) delete process.env.TZ;
    else process.env.TZ = saved;
  }
});
