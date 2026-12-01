// Birth dates: concrete examples for date.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { birthDateFromHash, checkBirthDate, dayDistance, isLeapYear, isRealDate } from '../../src/share/date.js';

test('unreal dates are rejected', () => {
  assert.equal(isRealDate(2023, 2, 30), false);
  assert.equal(isRealDate(1985, 13, 1), false);
  assert.equal(isRealDate(1985, 0, 10), false);
  assert.equal(isRealDate(1985, 4, 31), false);
});

test('29 February: leap years pass, others are rejected without remapping', () => {
  assert.equal(isRealDate(1944, 2, 29), true);
  assert.equal(isRealDate(2000, 2, 29), true);
  assert.equal(isRealDate(1950, 2, 29), false);
  assert.equal(isRealDate(1999, 2, 29), false);
  assert.equal(isRealDate(1900, 2, 29), false);
  assert.equal(isLeapYear(1900), false);
  assert.equal(birthDateFromHash('#born=1950-02-29', 1950), null);
  assert.equal(birthDateFromHash('#born=1944-02-29', 1944), '1944-02-29');
});

test('born values of the wrong shape read as null', () => {
  for (const born of ['', '%201985-05-17', '1985-05-17%20', '1985-05-17x', '85-05-17', '1985-5-17', '1985/05/17', '19850517']) {
    assert.equal(birthDateFromHash(`#born=${born}`, 1985), null, born);
  }
  assert.equal(birthDateFromHash('#born=1985-05-17&born=1985-05-17', 1985), null);
  assert.equal(birthDateFromHash('#year=1985', 1985), null);
});

test('a year mismatch returns null, a match returns the date', () => {
  assert.equal(birthDateFromHash('#born=1985-05-17', 1986), null);
  assert.equal(birthDateFromHash('#born=1985-05-17', 1985), '1985-05-17');
});

test('dayDistance counts whole days', () => {
  assert.equal(dayDistance('1990-05-17', '1990-05-17'), 0);
  assert.equal(dayDistance('1990-05-17', '1990-05-20'), 3);
  assert.equal(dayDistance('1990-05-20', '1990-05-17'), 3);
  assert.equal(dayDistance('1999-12-31', '2000-03-01'), 61);
});

test('checkBirthDate gives the right error id', () => {
  assert.equal(checkBirthDate(''), 'TXT_ENTRY_07');
  assert.equal(checkBirthDate(undefined), 'TXT_ENTRY_07');
  assert.equal(checkBirthDate('', { badInput: true }), 'TXT_ENTRY_08');
  assert.equal(checkBirthDate('2023-02-30'), 'TXT_ENTRY_08');
  assert.equal(checkBirthDate('1950-02-29'), 'TXT_ENTRY_08');
  assert.equal(checkBirthDate('1939-12-31'), 'TXT_ENTRY_09');
  assert.equal(checkBirthDate('2026-01-01'), 'TXT_ENTRY_09');
  assert.equal(checkBirthDate('1940-01-01'), '1940-01-01');
  assert.equal(checkBirthDate('2025-12-31'), '2025-12-31');
  assert.equal(checkBirthDate('1944-02-29'), '1944-02-29');
});
