// Birthday links: `/?year=YYYY&for=Name&bday=1`. `bday=1` turns a
// shared year into a birthday: the invitation, the Operator line and a card
// on the board change, nothing else. `for=` is an optional name, kept only
// when it is a plain name: 1–20 characters of letters, spaces, hyphens and
// apostrophes. Anything else drops the name (never the birthday), so the
// copy falls back to its nameless line. The year still follows the dial's
// rules: a bad year is a bad link, birthday or not. The name is only ever
// read from the URL and drawn as text; nothing here stores or logs it.
import { yearFromSearch } from './link.js';
import { birthDateFromHash } from './date.js';
import { messageById } from './messages.js';

export const NAME_MAX = 20;
const NAME = /^[\p{L}\p{M}' \-’]+$/u;

// The cleaned name, or null. Runs of spaces close up and the ends are
// trimmed before the check; the length counts characters, not code units.
export function cleanName(value) {
  if (typeof value !== 'string') return null;
  const name = value.replace(/\s+/g, ' ').trim();
  if (!name || [...name].length > NAME_MAX || !NAME.test(name)) return null;
  if (!/[\p{L}]/u.test(name)) return null;
  return name;
}

// { year, name, message } for a birthday link, or null for any other URL (no
// `bday=1`, or a year the dial would not accept). `message` is the text of
// the fixed-list line `msg=` names, or null for a missing, bad or old
// id: the link then plays as a plain birthday, with no error shown.
export function birthdayFromSearch(search) {
  const params = new URLSearchParams(search);
  if (params.get('bday') !== '1') return null;
  const year = yearFromSearch(search);
  if (year === null) return null;
  return { year, name: cleanName(params.get('for')), message: messageById(params.get('msg')) };
}

// The birthday for `year` on this page, or null: the board and the tunnel
// ask with their own year, so another year never wears the card.
export function birthdayFor(year, search = globalThis.location?.search ?? '') {
  const birthday = birthdayFromSearch(search);
  return birthday && birthday.year === year ? birthday : null;
}

// The link a player sends for a birthday: the site root, the year, the
// cleaned name when there is one, the message id when it is on the list, and
// `bday=1` (`/?year=1990&for=Anna&msg=3&bday=1`).
export function birthdayLink(href, year, name = null, messageId = null) {
  const url = new URL('/', href);
  url.searchParams.set('year', String(year));
  const clean = cleanName(name);
  if (clean) url.searchParams.set('for', clean);
  if (messageById(messageId)) url.searchParams.set('msg', String(messageId));
  url.searchParams.set('bday', '1');
  return url.href;
}

// year, name, message as birthdayFromSearch gives them, plus the validated
// birthDate from the URL fragment for the same year, or null. A bad
// `born` never changes how the rest of the link reads.
export function giftFromSearch(search, hash = '') {
  const birthday = birthdayFromSearch(search);
  if (!birthday) return null;
  return { ...birthday, birthDate: birthDateFromHash(hash, birthday.year) };
}

// The link the Gift_Flow copies: the site root, the year taken from the
// already-validated birthDate, the cleaned name and known message id when
// given, and `bday=1`. The birth date goes in the fragment (`#born=`), so the
// host never sees the month and day (it still sees the year). The date rule
// itself lives in date.js.
export function giftLink(href, birthDate, name = null, messageId = null) {
  const year = Number(birthDate.slice(0, 4));
  const url = new URL('/', href);
  url.searchParams.set('year', String(year));
  const clean = cleanName(name);
  if (clean) url.searchParams.set('for', clean);
  if (messageById(messageId)) url.searchParams.set('msg', String(messageId));
  url.searchParams.set('bday', '1');
  url.hash = `born=${birthDate}`;
  return url.href;
}
