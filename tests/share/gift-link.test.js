// Gift links: old links read as before, and a bad `born` costs only the date.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { birthdayFromSearch, birthdayLink, giftFromSearch, giftLink } from '../../src/share/birthday.js';
import { yearFromSearch } from '../../src/share/link.js';

test('a birthday link without born reads as before, with no birth date', () => {
  assert.deepEqual(birthdayFromSearch('?year=1990&for=Anna&bday=1'), { year: 1990, name: 'Anna', message: null });
  assert.deepEqual(giftFromSearch('?year=1990&for=Anna&bday=1'), { year: 1990, name: 'Anna', message: null, birthDate: null });
});

test('a plain year link is not a gift', () => {
  assert.equal(yearFromSearch('?year=1990'), 1990);
  assert.equal(giftFromSearch('?year=1990'), null);
  assert.equal(birthdayFromSearch('?year=1990'), null);
});

test('an old reader gets the same year, name and message from a Gift_Link', () => {
  const link = giftLink('https://dial.test/x', '1990-05-17', 'Anna', 3);
  const { search, hash } = new URL(link);
  assert.deepEqual(birthdayFromSearch(search), { year: 1990, name: 'Anna', message: birthdayFromSearch(search).message });
  assert.equal(typeof birthdayFromSearch(search).message, 'string');
  assert.deepEqual(giftFromSearch(search, hash), { ...birthdayFromSearch(search), birthDate: '1990-05-17' });
});

test('giftLink builds the documented shape', () => {
  assert.equal(giftLink('https://dial.test/a?b=1', '1990-05-17', 'Anna', 3), 'https://dial.test/?year=1990&for=Anna&msg=3&bday=1#born=1990-05-17');
  assert.equal(giftLink('https://dial.test/', '1944-02-29'), 'https://dial.test/?year=1944&bday=1#born=1944-02-29');
});

test('birthdayLink is unchanged and has no born', () => {
  assert.equal(birthdayLink('https://dial.test/', 1990, 'Anna', 3), 'https://dial.test/?year=1990&for=Anna&msg=3&bday=1');
  assert.ok(!birthdayLink('https://dial.test/', 1990).includes('born'));
});

test('a bad year gives null without reading born', () => {
  assert.equal(giftFromSearch('?year=abc&bday=1', '#born=1990-05-17'), null);
  assert.equal(giftFromSearch('?bday=1', '#born=1990-05-17'), null);
});

test('born is read from the fragment only: a born in the query is ignored', () => {
  assert.equal(giftFromSearch('?year=1990&born=1990-05-17&for=Anna&bday=1').birthDate, null);
  assert.equal(giftFromSearch('?year=1990&born=1990-05-17&for=Anna&bday=1', '').birthDate, null);
  assert.equal(giftFromSearch('?year=1990&for=Anna&bday=1', '#born=1990-05-17').birthDate, '1990-05-17');
});

test('the Gift_Link never carries born in the query, so the host sees the year but not the month and day', () => {
  const url = new URL(giftLink('https://dial.test/', '1990-05-17', 'Anna', 3));
  assert.equal(url.searchParams.has('born'), false);
  assert.ok(!url.search.includes('1990-05-17'));
  assert.equal(url.hash, '#born=1990-05-17');
});

test('a bad born leaves for, msg and bday intact', () => {
  const gift = giftFromSearch('?year=1990&for=Anna&msg=3&bday=1', '#born=1990-02-30');
  assert.equal(gift.birthDate, null);
  assert.equal(gift.year, 1990);
  assert.equal(gift.name, 'Anna');
  assert.equal(typeof gift.message, 'string');
});
