// Birthday links: `?year=YYYY&for=Name&bday=1` read back, the name
// cleaned, and the link the share dialog builds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NAME_MAX, birthdayFor, birthdayFromSearch, birthdayLink, cleanName } from '../../src/share/birthday.js';
import { urlWithYear } from '../../src/share/link.js';

test('a birthday link gives its year and the name', () => {
  assert.deepEqual(birthdayFromSearch('?year=1990&for=Anna&bday=1'), { year: 1990, name: 'Anna', message: null });
  assert.deepEqual(birthdayFromSearch('?bday=1&year=1985&for=Mary-Jo+O%27Neil'), { year: 1985, name: "Mary-Jo O'Neil", message: null });
  assert.deepEqual(birthdayFromSearch('?year=1972&for=Zo%C3%AB&bday=1'), { year: 1972, name: 'Zoë', message: null });
});

test('no name, or no usable name, keeps the birthday without one', () => {
  assert.deepEqual(birthdayFromSearch('?year=1990&bday=1'), { year: 1990, name: null, message: null }, 'missing');
  assert.deepEqual(birthdayFromSearch('?year=1990&for=&bday=1'), { year: 1990, name: null, message: null }, 'empty');
  assert.deepEqual(birthdayFromSearch('?year=1990&for=%20%20&bday=1'), { year: 1990, name: null, message: null }, 'spaces');
});

test('too long: over 20 characters drops the name', () => {
  const long = 'A'.repeat(NAME_MAX + 1);
  assert.equal(NAME_MAX, 20);
  assert.equal(cleanName('A'.repeat(NAME_MAX)), 'A'.repeat(NAME_MAX));
  assert.equal(cleanName(long), null);
  assert.deepEqual(birthdayFromSearch(`?year=1990&for=${long}&bday=1`), { year: 1990, name: null, message: null });
  // Characters, not code units: 20 accented letters still fit.
  assert.equal(cleanName('é'.repeat(NAME_MAX)), 'é'.repeat(NAME_MAX));
});

test('bad characters drop the name: markup, digits, symbols, emoji, control characters', () => {
  for (const bad of ['<b>Anna</b>', 'Anna<script>', 'Anna2', 'Anna!', 'Anna & Bo', 'Anna_Bo', 'Anna 🎂', 'An\u0000na', 'javascript:alert(1)', "'-'", '--']) {
    assert.equal(cleanName(bad), null, bad);
  }
  assert.deepEqual(birthdayFromSearch('?year=1990&for=%3Cimg%20src%3Dx%3E&bday=1'), { year: 1990, name: null, message: null });
});

test('spaces close up and the ends are trimmed', () => {
  assert.equal(cleanName('  Anna   Maria '), 'Anna Maria');
  assert.equal(cleanName('D’Arcy'), 'D’Arcy');
});

test('not a birthday: no bday=1, or a year the dial would not accept', () => {
  assert.equal(birthdayFromSearch('?year=1990&for=Anna'), null, 'no bday');
  assert.equal(birthdayFromSearch('?year=1990&for=Anna&bday=yes'), null, 'bday not 1');
  for (const year of ['1200', 'abc', '2026', '1939', '']) {
    assert.equal(birthdayFromSearch(`?year=${year}&for=Anna&bday=1`), null, `year ${year}`);
  }
  assert.equal(birthdayFromSearch('?for=Anna&bday=1'), null, 'no year');
});

test('birthdayFor answers only for its own year', () => {
  const search = '?year=1985&for=Anna&bday=1';
  assert.deepEqual(birthdayFor(1985, search), { year: 1985, name: 'Anna', message: null });
  assert.equal(birthdayFor(1999, search), null);
  assert.equal(birthdayFor(1985, '?year=1985'), null);
});

test('birthdayLink: the site root, the year, the cleaned name and bday=1', () => {
  const page = 'https://d.test/app/main/?view=dial#x';
  assert.equal(birthdayLink(page, 1990, 'Anna'), 'https://d.test/?year=1990&for=Anna&bday=1');
  assert.equal(birthdayLink(page, 1990, '  Anna  Maria '), 'https://d.test/?year=1990&for=Anna+Maria&bday=1');
  assert.equal(birthdayLink(page, 1990, ''), 'https://d.test/?year=1990&bday=1');
  assert.equal(birthdayLink(page, 1990, 'Anna2'), 'https://d.test/?year=1990&bday=1', 'a bad name is left out');
  // Round trip: the link reads back as the same birthday.
  assert.deepEqual(birthdayFromSearch(new URL(birthdayLink(page, 1972, "O'Hara")).search), { year: 1972, name: "O'Hara", message: null });
});

test('the birthday params stay with their year and leave with it', () => {
  const href = 'https://d.test/?year=1985&for=Anna&bday=1&view=dial';
  assert.equal(urlWithYear(href, 1985), href, 'the board keeps them');
  assert.equal(urlWithYear(href, null), 'https://d.test/?view=dial', 'leaving the year drops them');
  assert.equal(urlWithYear(href, 1999), 'https://d.test/?year=1999&view=dial', 'another year drops them');
  assert.equal(urlWithYear('https://d.test/?year=1200&for=Anna&bday=1', null), 'https://d.test/', 'a bad link drops them');
});
