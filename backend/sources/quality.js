// Quality from a date cross-check: two independent sources that agree give `verified` and the more
// exact of the two dates; a mismatch gives `partial` and keeps the primary
// source's own date, so a card is never less exact than the source it
// cites first; one source alone gives `single-source`, or
// `partial` when its date lacks a day.
// Dates are ISO prefixes: YYYY, YYYY-MM or YYYY-MM-DD.
export function crossCheck(primary, other) {
  if (!other) return { quality: primary.length === 10 ? 'single-source' : 'partial', date: primary };
  const common = Math.min(primary.length, other.length);
  if (primary.slice(0, common) === other.slice(0, common)) {
    return { quality: 'verified', date: other.length > primary.length ? other : primary };
  }
  return { quality: 'partial', date: primary };
}

// A Wikidata time value at its stated precision (9 year, 10 month, 11 day).
export function wikidataDate(value, precision) {
  const m = /^\+?(\d{4})-(\d{2})-(\d{2})T/.exec(value ?? '');
  if (!m) return null;
  const p = Number(precision);
  if (p >= 11) return `${m[1]}-${m[2]}-${m[3]}`;
  if (p === 10) return `${m[1]}-${m[2]}`;
  return p === 9 || Number.isNaN(p) ? m[1] : null;
}

export const inYear = (date, year) => typeof date === 'string' && date.startsWith(String(year));

// Text cut to `max` characters at a word boundary.
export function clip(text, max) {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(' ') > max / 2 ? cut.lastIndexOf(' ') : cut.length)}…`;
}
