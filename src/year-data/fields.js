// Field checks for the year files ("API data validation"), the same
// limits as backend/schema/topic.schema.json. Each returns the value when it
// is valid and null when it is not, so the caller can drop a bad optional
// field or refuse an entry whose required field is bad.
import { trustedUrl } from './trusted-url.js';

export const LIMITS = Object.freeze({ text: 400, summary: 2000, facts: 12, media: 6, sources: 10, stamp: 40, audioSeconds: 600 });

export const ID = /^[a-z0-9][a-z0-9-]{0,79}$/;
const DATE = /^\d{4}(-\d{2}(-\d{2})?)?$/;
const COUNTRY = /^[A-Z]{2}$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export const isRecord = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
export const text = (v, max = LIMITS.text) => (typeof v === 'string' && v.length >= 1 && v.length <= max ? v : null);
export const matching = (v, pattern) => (typeof v === 'string' && pattern.test(v) ? v : null);
export const date = (v) => matching(v, DATE);
export const country = (v) => matching(v, COUNTRY);
export const stamp = (v) => text(v, LIMITS.stamp);

// The first `max` entries that pass `check`; extra entries are not even read.
export const list = (v, max, check) => (Array.isArray(v) ? v.slice(0, max).map(check).filter(Boolean) : []);

// Copies the keys whose value is not null, so a valid entry comes out equal
// to the one that went in.
export function pick(entries) {
  const out = {};
  for (const [key, value] of entries) if (value !== null && value !== undefined) out[key] = value;
  return out;
}

// A source keeps its text when its URL is not trusted; only the link goes.
export function source(v) {
  if (!isRecord(v) || !text(v.title)) return null;
  return pick([
    ['title', v.title], ['url', trustedUrl(v.url)], ['publisher', text(v.publisher)],
    ['retrievedAt', stamp(v.retrievedAt)], ['rights', text(v.rights)], ['license', text(v.license)],
  ]);
}

export function fact(v) {
  return isRecord(v) && text(v.label) && text(v.value) ? { label: v.label, value: v.value } : null;
}

export function media(v) {
  if (!isRecord(v) || !text(v.alt) || !text(v.rights)) return null;
  return pick([['url', trustedUrl(v.url)], ['alt', v.alt], ['rights', v.rights], ['source', source(v.source)]]);
}

export function audio(v) {
  const url = isRecord(v) ? trustedUrl(v.url) : null;
  if (!url || !text(v.rights)) return null;
  const seconds = Number.isFinite(v.durationSeconds) && v.durationSeconds >= 0 && v.durationSeconds <= LIMITS.audioSeconds ? v.durationSeconds : null;
  return pick([['url', url], ['rights', v.rights], ['durationSeconds', seconds]]);
}

export function reference(v) {
  if (!isRecord(v) || !Number.isInteger(v.year) || v.year < 1940 || v.year > 2100) return null;
  if (!matching(v.through, MONTH) || !Number.isInteger(v.months) || v.months < 1 || v.months > 12) return null;
  const src = source(v.source);
  return src ? { year: v.year, through: v.through, months: v.months, source: src } : null;
}
