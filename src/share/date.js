// Birth dates for gift links. Pure: no `Date` object for validity, no
// locale and no time zone anywhere, so every answer is the same in every zone.
// The one rule for "is this a birth date" lives here.

import { FIRST_YEAR, LAST_YEAR } from '../dial/year.js';

// Birth years are the years the dial plays: the one range lives in dial/year.js.
export const BIRTH_MIN_YEAR = FIRST_YEAR;
export const BIRTH_MAX_YEAR = LAST_YEAR;

const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

// True iff year-month-day is a real Gregorian date. 29 February in a
// non-leap year is not real and is never moved to another day (D5).
export function isRealDate(year, month, day) {
  if (![year, month, day].every(Number.isInteger)) return false;
  if (month < 1 || month > 12 || day < 1) return false;
  const length = month === 2 && isLeapYear(year) ? 29 : MONTH_DAYS[month - 1];
  return day <= length;
}

function epochDay(date) {
  const [y, m, d] = date.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}

// Whole days between two 'YYYY-MM-DD' strings, never negative.
export function dayDistance(a, b) {
  return Math.abs(epochDay(a) - epochDay(b));
}

// The born= value in the URL fragment (`#born=YYYY-MM-DD`) for this `year`,
// or null: missing, repeated, not exactly YYYY-MM-DD, not a real date, or from
// another year than `year`. The fragment is never sent to the host, so the host sees the year but not the month and day.
export function birthDateFromHash(hash, year) {
  const params = new URLSearchParams(String(hash).replace(/^#/, ''));
  if (params.getAll('born').length !== 1) return null;
  const raw = params.get('born');
  if (typeof raw !== 'string' || raw.length !== 10) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!m) return null;
  const [, y, mo, d] = m.map(Number);
  if (!isRealDate(y, mo, d)) return null;
  if (y !== year) return null;
  return raw;
}

// The form's one check: the date when it is real and from 1940 to 2025, else
// the error id: TXT_ENTRY_07 empty, TXT_ENTRY_08 bad input or not on the
// calendar, TXT_ENTRY_09 a real date outside the range.
export function checkBirthDate(value, { badInput = false } = {}) {
  if (badInput) return 'TXT_ENTRY_08';
  if (typeof value !== 'string' || value === '') return 'TXT_ENTRY_07';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return 'TXT_ENTRY_08';
  const [, y, mo, d] = m.map(Number);
  if (!isRealDate(y, mo, d)) return 'TXT_ENTRY_08';
  if (y < BIRTH_MIN_YEAR || y > BIRTH_MAX_YEAR) return 'TXT_ENTRY_09';
  return value;
}
