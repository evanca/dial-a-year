// Domain generators for the share property tests. Each takes the one
// seeded generator `r` from pbt.js, so a seed replays the same inputs. The file
// name does not end in `.test.js`, so no test glob runs it.
import { MESSAGES } from '../../src/share/messages.js';

// Month lengths written here on purpose: a second implementation next to date.js.
const LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const leap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const days = (y, m) => (m === 2 && leap(y) ? 29 : LENGTHS[m - 1]);
const pad = (n, width = 2) => String(n).padStart(width, '0');
const iso = (y, m, d) => `${pad(y, 4)}-${pad(m)}-${pad(d)}`;

// 29 February 1950 and 1999 are not real dates: kept apart, for rejection tests.
export const REJECTED_DATES = ['1950-02-29', '1999-02-29'];

const LAST_DAYS = [];
for (let m = 1; m <= 12; m += 1) LAST_DAYS.push(iso(1999, m, days(1999, m)), iso(2000, m, days(2000, m)));

export const EDGE_DATES = ['1940-01-01', '2025-12-31', '1944-02-29', '2000-02-29', ...LAST_DAYS];

// A real date from 1940 to 2025: an edge date a quarter of the time.
export function birthDate(r) {
  if (r.next() < 0.25) return r.pick(EDGE_DATES);
  const y = r.int(1940, 2025);
  const m = r.int(1, 12);
  return iso(y, m, r.int(1, days(y, m)));
}

const NAMES = ['Anna', 'Zoë', "D'Arcy", 'José', 'Mary-Jo', 'Åsa', 'Li', "O'Neil Smith", 'Renée'];
const LETTERS = 'abcdefghijklmnopqrstuvwxyzéöñ';

// A name cleanName accepts.
export function name(r) {
  if (r.bool()) return r.pick(NAMES);
  const first = r.pick([...LETTERS.toUpperCase()]);
  return first + r.string(LETTERS, 0, 12);
}

// A message id on the list.
export function messageId(r) {
  return r.pick(MESSAGES).id;
}

// { birthDate, name | null, messageId | null }
export function giftParts(r) {
  return {
    birthDate: birthDate(r),
    name: r.bool() ? name(r) : null,
    messageId: r.bool() ? messageId(r) : null,
  };
}

const NASTY = ['é', '\u0000', '\n', '\t', '٣', '\u202e', '%zz', '😀'];

// A Gift_Link corrupted in one way: a digit of born (in the fragment)
// changed, born dropped, repeated, padded, replaced with odd characters, or
// its year changed.
export function corruptLink(r, link) {
  const url = new URL(link);
  const frag = new URLSearchParams(url.hash.slice(1));
  const born = frag.get('born');
  const way = r.int(0, 5);
  if (way === 0 && born) {
    const at = r.pick([0, 1, 2, 3, 5, 6, 8, 9]);
    const digit = String((Number(born[at]) + r.int(1, 9)) % 10);
    frag.set('born', born.slice(0, at) + digit + born.slice(at + 1));
  } else if (way === 1) {
    frag.delete('born');
  } else if (way === 2 && born) {
    frag.append('born', r.bool() ? born : birthDate(r));
  } else if (way === 3 && born) {
    frag.set('born', r.bool() ? ` ${born}` : `${born}${r.pick([' ', 'x', '0', '\n'])}`);
  } else if (way === 4) {
    frag.set('born', r.string(NASTY.join(''), 1, 10));
  } else if (born) {
    const y = Number(born.slice(0, 4));
    frag.set('born', `${pad(y === 2025 ? 1940 : y + 1, 4)}${born.slice(4)}`);
  }
  url.hash = frag.toString();
  return url.href;
}

const KEYS = ['year', 'for', 'msg', 'bday', 'born', 'view', 'x'];
const VALUES = ['1990', '1990-05-17', '1', 'Anna', '2000-02-29', '', '%', '%E0%A4%A', '0', '99999', 'a'.repeat(300)];

// A query string: random keys and values, repeats, Unicode, bad percent-encoding.
export function queryString(r) {
  const count = r.int(0, 8);
  const parts = [];
  for (let i = 0; i < count; i += 1) {
    const key = r.pick(KEYS);
    let value = r.pick(VALUES);
    if (r.next() < 0.2) value = r.string(NASTY.join('') + 'ab%=&?', 0, 40);
    parts.push(`${key}=${value}`);
  }
  if (r.next() < 0.1) parts.push(r.string('ab%=&?#é😀', 200, 2000));
  return `?${parts.join('&')}`;
}

function shift(date, offset) {
  const t = Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) + offset * 86400000;
  return new Date(t).toISOString().slice(0, 10);
}

// { music, movies, events }: up to 50 each, full dates, bare years, year-month
// and missing dates, some inside the 14-day window around birthDate.
export function artifacts(r, birth) {
  const out = {};
  for (const topic of ['music', 'movies', 'events']) {
    const list = [];
    const count = r.int(0, 50);
    for (let i = 0; i < count; i += 1) {
      const kind = r.int(0, 9);
      let date;
      if (kind <= 3) date = shift(birth, r.int(-20, 20));
      else if (kind <= 5) date = shift(birth, r.int(-2, 2));
      else if (kind === 6) date = birth.slice(0, 4);
      else if (kind === 7) date = birth.slice(0, 7);
      else if (kind === 8) date = undefined;
      else date = iso(r.int(1940, 2025), r.int(1, 12), 1);
      list.push({ id: `${topic}-${i}`, title: `${topic} ${i}`, date });
    }
    out[topic] = list;
  }
  return out;
}
