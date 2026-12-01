// Newspaper front pages from the Library of Congress's Chronicling America
// (loc.gov JSON API). Digitized pages stop at 1963, so later years ask
// nothing and give nothing, and a year with no digitized front pages gives
// nothing too: a coverage gap, so the topic is `missing`, not `failed`. One
// request per year; picks spread over months and newspapers. Headlines are
// not read from the OCR (too noisy to quote truthfully): each card names the
// paper, place and date and links the page. The scans are not embedded:
// pages under 95 years old may hold copyrighted third-party material
// (LoC's own rights note), so each source records that note instead.
import { clip, inYear } from './quality.js';

export const LAST_YEAR = 1963;
export const PICK = 8;
const PAGES = 60;
const API = 'https://www.loc.gov/collections/chronicling-america/';
const PAGE_URL = '^https?://www\\.loc\\.gov/resource/sn\\d+/\\d{4}-\\d{2}-\\d{2}/ed-\\d+/\\?sp=\\d+$';
// Rights notes from loc.gov's Chronicling America "Rights and Access" page
// and its issue pages, as checked on 2026-11-01.
export const RIGHTS_OLD = 'Public domain: published in the United States more than 95 years ago (Library of Congress).';
export const RIGHTS_RECENT = 'Believed public domain by the Library of Congress, but may contain copyrighted third-party material; reuse needs an independent rights check.';
export const rightsFor = (year, now = new Date()) => (now.getUTCFullYear() - year > 95 ? RIGHTS_OLD : RIGHTS_RECENT);

const list = (maxLength) => ({ type: 'array', maxItems: 20, items: { type: 'string', maxLength } });
export const searchSchema = {
  type: 'object',
  required: ['results'],
  properties: {
    results: {
      type: 'array',
      maxItems: 200,
      items: {
        type: 'object',
        required: ['id', 'date'],
        properties: {
          id: { type: 'string', maxLength: 500 },
          date: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
          title: { type: 'string', maxLength: 1000 },
          partof_title: list(1000),
          location_city: list(200),
          location_state: list(200),
          access_restricted: { type: 'boolean' },
        },
      },
    },
  },
};

export const searchUrl = (year) => `${API}?${new URLSearchParams({
  dl: 'page', front_pages_only: 'true', start_date: `${year}-01-01`, end_date: `${year}-12-31`,
  fo: 'json', c: String(PAGES), at: 'results',
})}`;

const titleCase = (s) => s.replace(/(^|[\s(-])([a-z])/g, (_, a, b) => a + b.toUpperCase());
// "evening star. [volume] (washington, d.c.) 1854-1972" -> "Evening Star"
const paperOf = (r) => titleCase(String(r.partof_title?.[0] ?? '')
  .replace(/\s*\(.*$/, '').replace(/\s+\d{4}-.*$/, '').replace(/\s*\[[^\]]*\]/g, '').trim().replace(/[.,;:]$/, ''));
const placeOf = (r) => [r.location_city?.[0], r.location_state?.[0]].filter(Boolean).map(titleCase).join(', ');
const longDate = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' });

// At most one page per newspaper, spread over the months of the year.
export function pick(results, n = PICK) {
  const papers = new Set();
  const byMonth = new Map();
  for (const r of results) {
    const paper = paperOf(r);
    if (!paper || papers.has(paper)) continue;
    papers.add(paper);
    const month = r.date.slice(5, 7);
    if (!byMonth.has(month)) byMonth.set(month, []);
    byMonth.get(month).push(r);
  }
  const months = [...byMonth.keys()].sort();
  const out = [];
  for (let round = 0; out.length < n && months.some((m) => byMonth.get(m)[round]); round += 1) {
    for (const m of months) if (out.length < n && byMonth.get(m)[round]) out.push(byMonth.get(m)[round]);
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

function artifact(r, year, fetchedAt) {
  const paper = paperOf(r);
  const place = placeOf(r);
  const url = r.id.replace(/^http:/, 'https:');
  const issue = url.match(/\/resource\/(sn\d+)\/(\d{4}-\d{2}-\d{2})\/ed-(\d+)\//);
  const when = longDate(r.date);
  return {
    id: `loc-${issue[1]}-${issue[2]}-${issue[3]}`,
    category: 'news',
    title: clip(`${paper}, ${when}`, 140),
    summary: clip(`Front page of ${paper}${place ? ` (${place})` : ''} for ${when}, digitized for Chronicling America.`, 2000),
    quality: 'single-source',
    date: r.date,
    country: 'US',
    facts: [
      { label: 'Newspaper', value: clip(paper, 400) },
      ...(place ? [{ label: 'Place', value: clip(place, 400) }] : []),
      { label: 'Page', value: 'Front page' },
    ],
    externalUrl: url,
    sources: [{
      title: clip(r.title || `${paper}, ${when}`, 400),
      url,
      publisher: 'Library of Congress, Chronicling America',
      rights: rightsFor(year),
      retrievedAt: fetchedAt,
    }],
  };
}

// The loc.gov API answers with a Cloudflare bot check from some networks.
// `tools/loc-index.mjs` then builds `loc-index.json` from the Library's static
// bulk files; a source given that index asks the API nothing. A year the index
// does not list has no digitized front page: nothing, so no pin.
// pick() takes a paper's first issue it sees, so the order is a fixed shuffle
// (a hash of the issue), not the index's lccn order, which would pick January.
const hash = (s) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
export function resultsFromIndex(index, year) {
  return (index.issues[year] ?? []).slice().sort((a, b) => hash(a[0] + a[1]) - hash(b[0] + b[1])).map(([lccn, date, ed]) => {
    const p = index.papers[lccn];
    return {
      id: `https://www.loc.gov/resource/${lccn}/${date}/ed-${ed}/?sp=1`,
      date,
      title: `${p.title}, ${date}`,
      partof_title: [p.title],
      location_city: p.city ? [p.city] : [],
      location_state: p.state ? [p.state] : [],
    };
  });
}

export function createLocSource({ loc, log = () => {}, index = null }) {
  return {
    id: 'loc',
    topics: ['news'],
    // The build never runs a source outside its coverage, skipped or not.
    covers: (year) => year <= LAST_YEAR,
    async fetchYear(year, { signal } = {}) {
      if (year > LAST_YEAR) return [];
      const { data, fetchedAt } = index
        ? { data: { results: resultsFromIndex(index, year) }, fetchedAt: `${index.builtAt}T00:00:00.000Z` }
        : await loc.request({ url: searchUrl(year), schema: searchSchema, year, topic: 'news', signal });
      const pages = data.results.filter((r) => {
        if (r.access_restricted || !new RegExp(PAGE_URL).test(r.id)) return false;
        if (inYear(r.date, year)) return true;
        log({ source: 'loc', year, topic: 'news', kind: 'wrong-year', detail: r.date });
        return false;
      });
      const picks = pick(pages);
      if (!picks.length) log({ source: 'loc', year, topic: 'news', kind: 'empty' });
      return picks.map((r) => artifact(r, year, fetchedAt));
    },
  };
}
