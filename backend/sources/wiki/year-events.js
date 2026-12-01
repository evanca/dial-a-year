// The dated lines of a Wikipedia year article ("1985") with what ranks them:
// each linked page's Wikidata item, its sitelinks and its dates. Shared by
// the events source (wikipedia.js) and the headlines source (headlines.js),
// so both rank the same lines the same way. The article failing throws;
// page info or Wikidata failing only leaves the lines unranked. A line on
// the reviewed REWORD list (headline/tone.js) is reworded here.
import { createHash } from 'node:crypto';
import { DataError } from '../../fetch/client.js';
import { reword } from '../headline/tone.js';
import { optional } from '../optional.js';
import { inYear } from '../quality.js';
import { norm, pageInfo, yearArticle } from './api.js';
import { itemDates } from './dates.js';
import { parseEvents } from './wikitext.js';

export const LINKS_PER_LINE = 4;

// The hash both sources put in their ids (wp-1985-…, hl-1985-…), so one
// Wikipedia line is recognisable in either topic.
export const lineHash = (text) => createHash('sha256').update(text).digest('hex').slice(0, 10);

// Bonuses that order a line's links, and the lines by their subject: a link
// Wikidata dates in the year beats any undated one, and an undated link that
// is not a place beats a place ("In Toulouse, France the first
// Concorde test flight is conducted" is about Concorde, not Toulouse).
const DATED = 1e7;
const NOT_PLACE = 1e5;
const YEAR_DATES = ['pointInTime', 'start', 'published', 'inception', 'launched', 'firstFlight', 'premiered', 'opened'];

// The line's subject: a linked item dated in this year, else the best-covered
// link that is not a place, else the best-covered place.
export function subjectOf(line, info, dates, year) {
  const linked = line.links.slice(0, LINKS_PER_LINE).map((t) => info.get(norm(t))).filter(Boolean);
  const scored = linked.map((page) => {
    const d = dates?.get(page.qid);
    const dated = Boolean(d) && YEAR_DATES.some((k) => inYear(d[k], year));
    const bonus = dated ? DATED : (d && !d.place ? NOT_PLACE : 0);
    return { page, d, dated, score: bonus + (d?.links ?? 0) };
  });
  const ranked = scored.sort((a, b) => b.score - a.score);
  return ranked.length ? { ...ranked[0], pages: ranked.map((s) => s.page) } : null;
}

// { page, lines, info, dates } for the year; `source` names the caller in logs.
export async function readYearEvents({ wikipedia, wikidata, log = () => {} }, year, ctx, source) {
  const page = await yearArticle(wikipedia, year, ctx);
  const lines = parseEvents(page.wikitext, year).filter((l) => l.date.startsWith(String(year))).map(reword);
  if (!lines.length) throw new DataError({ source: 'wikipedia', kind: 'empty' });
  const titles = lines.flatMap((l) => l.links.slice(0, LINKS_PER_LINE));
  const info = await optional(pageInfo(wikipedia, titles, ctx), new Map(), { log, source, ...ctx, what: 'page info' });
  const qids = [...info.values()].map((p) => p.qid).filter(Boolean);
  const dates = await optional(itemDates(wikidata, qids, ctx), null, { log, source, ...ctx, what: 'wikidata dates' });
  return { page, lines, info, dates };
}
