// Properties 1, 4, 5, 6 and 7 of birthday-gift: the link logic.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forAll } from './pbt.js';
import { birthDate, corruptLink, giftParts, queryString } from './gen.js';
import { birthdayFromSearch, giftFromSearch, giftLink } from '../../src/share/birthday.js';
import { birthDateFromHash, isRealDate } from '../../src/share/date.js';
import { urlWithYear } from '../../src/share/link.js';
import { messageById } from '../../src/share/messages.js';

const HREF = 'https://dial.test/';
const yearOf = (d) => Number(d.slice(0, 4));
const searchAndHash = (href) => [new URL(href).search, new URL(href).hash];
const bornIn = (url) => new URLSearchParams(url.hash.slice(1)).getAll('born');

test('Feature: birthday-gift, Property 1: Birth_Date round trip through a Gift_Link', () => {
  forAll('round trip', 300, giftParts, ({ birthDate: date, name, messageId }) => {
    const got = giftFromSearch(...searchAndHash(giftLink(HREF, date, name, messageId)));
    assert.deepEqual(got, {
      year: yearOf(date),
      birthDate: date,
      name: name === null ? null : name.replace(/\s+/g, ' ').trim(),
      message: messageId === null ? null : messageById(messageId),
    });
  });
});

test('Feature: birthday-gift, Property 4: A year mismatch between born= and year= always drops only the Birth_Date', () => {
  forAll('year mismatch', 300, (r) => {
    const parts = giftParts(r);
    let year = r.int(1940, 2025);
    if (year === yearOf(parts.birthDate)) year = year === 2025 ? 1940 : year + 1;
    return { ...parts, year };
  }, ({ birthDate: date, name, messageId, year }) => {
    const url = new URL(giftLink(HREF, date, name, messageId));
    url.searchParams.set('year', String(year));
    const got = giftFromSearch(url.search, url.hash);
    assert.equal(got.birthDate, null);
    const { birthDate: _drop, ...rest } = got;
    assert.deepEqual(rest, birthdayFromSearch(url.search));
  });
});

test('Feature: birthday-gift, Property 5: A tampered or malformed Birth_Date never changes how the rest of the link reads', () => {
  forAll('tampered born', 400, (r) => {
    const { birthDate: date, name, messageId } = giftParts(r);
    return corruptLink(r, giftLink(HREF, date, name, messageId));
  }, (link) => {
    const url = new URL(link);
    const born = bornIn(url);
    const got = giftFromSearch(url.search, url.hash);
    const { birthDate: kept, ...rest } = got;
    assert.deepEqual(rest, birthdayFromSearch(url.search));
    // Only an untouched single born that still fits the year may survive.
    if (kept !== null) {
      assert.equal(born.length, 1);
      assert.equal(kept, born[0]);
      assert.equal(yearOf(kept), got.year);
    }
  });
});

test('Feature: birthday-gift, Property 6: Decoding never throws, for any query string', () => {
  forAll('never throws', 400, (r) => (r.bool() ? queryString(r) : corruptLink(r, giftLink(HREF, birthDate(r), 'Anna', 3)) + r.string('%&=é😀', 0, 6)), (input) => {
    const link = input.startsWith('http') ? new URL(input) : null;
    const search = link ? link.search : input;
    const hash = link ? link.hash : `#${input.slice(1)}`; // a query-shaped string is fuzzed as a fragment too
    const gift = giftFromSearch(search, hash);
    birthdayFromSearch(search);
    birthDateFromHash(hash, 1990);
    urlWithYear(`${HREF}${search}${hash}`, 1990);
    urlWithYear(`${HREF}${search}${hash}`, null);
    if (gift?.birthDate) {
      const [y, m, d] = gift.birthDate.split('-').map(Number);
      assert.ok(isRealDate(y, m, d));
      assert.equal(y, gift.year);
    }
  });
});

test('Feature: birthday-gift, Property 7: Dropping or changing the year drops the Birth_Date with the rest of the birthday params', () => {
  const KEYS = ['for', 'msg', 'bday', 'born']; // born lives in the fragment, the rest in the query
  forAll('urlWithYear', 400, (r) => {
    const url = new URL(HREF);
    if (r.bool()) url.searchParams.set('year', String(r.pick([1990, 1991, 2000])));
    for (const key of KEYS) if (r.bool()) (key === 'born' ? (url.hash = 'born=1990-05-17') : url.searchParams.set(key, '1'));
    url.searchParams.set('view', 'x');
    return { href: url.href, year: r.pick([null, 1990, 1991, 2000, 1985]) };
  }, ({ href, year }) => {
    const before = new URL(href);
    const after = new URL(urlWithYear(href, year));
    const present = (u) => KEYS.filter((k) => (k === 'born' ? new URLSearchParams(u.hash.slice(1)).has(k) : u.searchParams.has(k)));
    const same = year !== null && before.searchParams.get('year') === String(year);
    assert.deepEqual(present(after), same ? present(before) : []);
    assert.equal(after.searchParams.get('view'), 'x');
  });
});
