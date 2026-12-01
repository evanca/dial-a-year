// News for 1964–2025: short newspaper-style
// headlines from the dated lines of the Wikipedia year article ("1985"),
// with no front-page scans. Lines are ranked as events ranks them (an event
// item Wikidata dates in the year first, then by sitelinks); the lines the
// events topic shows (wikipedia.js `pick`) and their subjects are left to
// it, so the two pins never repeat each other. Lines unfit for a party game
// are dropped (headline/tone.js), and so is a single or an album, which is
// the music pin's (wiki/line-kinds.js; 1969's Abbey Road headline). Dry
// admin and treaty lines rank last, as on the events pin, so a line events
// leaves out for being minor does not come back here (1985's SAARC). At most one per month, MAX in all; a thin
// year allows a second per month to reach MIN. Each headline is a fixed-rule
// rewrite of its line (headline/rewrite.js), with the full line as summary,
// a dated byline, the Wikipedia link and the Wikidata cross-check.
// 1940–1963 news stays with the Library of Congress (loc.js).
import { clip, crossCheck, inYear } from './quality.js';
import { headline } from './headline/rewrite.js';
import { fitForParty } from './headline/tone.js';
import { articleUrl, itemUrl } from './wiki/api.js';
import { isRecord } from './wiki/line-kinds.js';
import { MONTHS } from './wiki/wikitext.js';
import { lineHash, readYearEvents, subjectOf } from './wiki/year-events.js';
import { dryOf, pick as pickEvents } from './wikipedia.js';

export const FIRST_YEAR = 1964;
export const MAX = 10;
export const MIN = 6;

// "1969-07-20" → "July 20, 1969"; "1969-07" → "July 1969".
export function dateline(date) {
  const [y, m, d] = date.split('-');
  if (!m) return y;
  return d ? `${MONTHS[m - 1]} ${Number(d)}, ${y}` : `${MONTHS[m - 1]} ${y}`;
}

function take(ranked, perMonthCap, chosen, limit) {
  const perMonth = new Map();
  for (const c of chosen) perMonth.set(c.line.date.slice(0, 7), (perMonth.get(c.line.date.slice(0, 7)) ?? 0) + 1);
  for (const c of ranked) {
    if (chosen.length >= limit) break;
    const month = c.line.date.slice(0, 7);
    if (chosen.includes(c) || (perMonth.get(month) ?? 0) >= perMonthCap) continue;
    perMonth.set(month, (perMonth.get(month) ?? 0) + 1);
    chosen.push(c);
  }
}

// The year's headlines, in date order: [{ line, order, subject, head }].
export function pickHeadlines(lines, year, info, dates) {
  const events = pickEvents(lines, year, info, dates);
  const usedLines = new Set(events.map((c) => c.line.text));
  const usedSubjects = new Set(events.map((c) => c.subject?.page.title).filter(Boolean));
  const heads = new Set();
  const ranked = lines
    .map((line, order) => ({ line, order, subject: subjectOf(line, info, dates, year), head: headline(line.text, line.links) }))
    .filter((c) => c.head && !usedLines.has(c.line.text) && !usedSubjects.has(c.subject?.page.title)
      && fitForParty(c.line) && !isRecord(c.line))
    .filter((c) => !heads.has(c.head) && heads.add(c.head))
    .sort((a, b) => dryOf(a) - dryOf(b) || (b.subject?.score ?? 0) - (a.subject?.score ?? 0) || a.order - b.order)
    // One headline per subject: the best-ranked line about it.
    .filter((c) => !c.subject || (!usedSubjects.has(c.subject.page.title) && usedSubjects.add(c.subject.page.title)));
  const chosen = [];
  take(ranked, 1, chosen, MAX);
  if (chosen.length < MIN) take(ranked, 2, chosen, MIN);
  return chosen.sort((a, b) => a.line.date.localeCompare(b.line.date) || a.order - b.order);
}

function artifact(year, page, { line, subject, head }) {
  const d = subject?.d;
  const wdDate = [d?.pointInTime, d?.start].find((x) => inYear(x, year)) ?? null;
  const { quality, date } = crossCheck(line.date, wdDate);
  const sources = [{ title: `${year} – Wikipedia`, url: page.url, publisher: 'Wikipedia', license: 'CC BY-SA 4.0', retrievedAt: page.fetchedAt }];
  if (wdDate) sources.push({ title: `Wikidata ${subject.page.qid}`, url: itemUrl(subject.page.qid), publisher: 'Wikidata', license: 'CC0 1.0' });
  const facts = [
    { label: 'Date', value: date },
    { label: 'Byline', value: `${dateline(date)} · Wikipedia, events of ${year}` },
  ];
  if (subject) facts.push({ label: 'About', value: clip(subject.page.title, 400) });
  return {
    id: `hl-${year}-${lineHash(line.text)}`,
    category: 'news',
    title: clip(head, 140),
    summary: clip(line.text, 2000),
    quality,
    date,
    facts,
    externalUrl: subject ? articleUrl(subject.page.title) : page.url,
    sources,
  };
}

export function createHeadlinesSource({ wikipedia, wikidata, log = () => {} }) {
  return {
    id: 'headlines',
    topics: ['news'],
    covers: (year) => year >= FIRST_YEAR,
    async fetchYear(year, { signal } = {}) {
      if (year < FIRST_YEAR) return [];
      const ctx = { year, topic: 'news', signal };
      const { page, lines, info, dates } = await readYearEvents({ wikipedia, wikidata, log }, year, ctx, 'headlines');
      const chosen = pickHeadlines(lines, year, info, dates);
      if (!chosen.length) log({ source: 'headlines', year, topic: 'news', kind: 'empty' });
      return chosen.map((c) => artifact(year, page, c));
    },
  };
}
