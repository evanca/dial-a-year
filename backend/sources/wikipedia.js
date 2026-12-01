// Events of the year from the Wikipedia year article ("1985"), each dated
// line one candidate. Wikidata ranks them (pop culture by fame first, then
// an event item dated in that year, then by how widely the linked article
// is covered; see `pick`) and cross-checks the date. A picture dated outside the year is dropped (photo-year.js).
// Wikipedia failing fails the topic; Wikidata or the image calls
// failing only lowers quality or drops pictures.
import { fitForEvents } from './headline/tone.js';
import { optional } from './optional.js';
import { clip, crossCheck, inYear } from './quality.js';
import { clipAtClause } from './text-cut.js';
import { articleUrl, freeImages, itemUrl } from './wiki/api.js';
import { CULTURE, isDry, isRecord, isWar } from './wiki/line-kinds.js';
import { mediaFor } from './wiki/media.js';
import { pickPhotoPage } from './wiki/photo-year.js';
import { lineHash, readYearEvents, subjectOf } from './wiki/year-events.js';
import { MONTHS } from './wiki/wikitext.js';

export const PICK = 12;
const PER_MONTH = 2;

const idOf = (year, text) => `wp-${year}-${lineHash(text)}`;

// The subject's own date in the year, from Wikidata, or null.
const subjectDate = (subject, year) => [subject?.d?.pointInTime, subject?.d?.start].find((x) => inYear(x, year)) ?? null;
const DAY = new RegExp(`\\b(${MONTHS.join('|')}) (\\d{1,2})\\b`, 'g');
// 1 when the line's text names a day other than its own date: its date and
// its story disagree ("First (test) Instagram posts …; the
// service launches publicly on October 6", dated 16 July).
export const namesOtherDay = (line) => ([...line.text.matchAll(DAY)].some(([, month, day]) =>
  `${String(MONTHS.indexOf(month) + 1).padStart(2, '0')}-${day.padStart(2, '0')}` !== line.date.slice(5)) ? 1 : 0);

// The pin's mix (wiki/line-kinds.js): up to
// CULTURE_FIRST pop-culture lines lead, ranked by fame alone (their
// subject's Wikidata sitelinks, dated or not; an undated place, such as the
// city a sports award goes to, has none); at most WAR_MAX war or
// combat line; and a dry admin or treaty line only fills what is left,
// unless its subject is among the most widely covered (FAMOUS sitelinks,
// the euro).
export const CULTURE_FIRST = 6;
export const WAR_MAX = 1;
export const FAMOUS = 200;
const links = (c) => c.subject?.d?.links ?? 0;
const fame = (c) => (c.subject?.d?.place && !c.subject.dated ? 0 : links(c));
export const dryOf = (c) => (isDry(c.line) && links(c) < FAMOUS ? 1 : 0);

// The lines the events topic shows, in date order. Headlines (headlines.js)
// call this too, to leave these lines to events. A line with a death toll,
// killing or abuse, or linking a reviewed unfit subject, is left out
// (headline/tone.js fitForEvents), and so is a single or an album, which is
// the music pin's. One line per subject Wikidata dates in the year
// (never two Austria lines, two ARPANET lines, two Instagram lines); of
// those, one whose text names another day comes last, then the page's order
// decides (Rosa Parks on 1 Dec before the Montgomery Improvement
// Association on 5 Dec, Instagram's 6 Oct launch before its July test
// posts). Pop culture leads, then the rest by subject (dated first), dry
// lines last.
export function pick(lines, year, info, dates) {
  const ranked = lines
    .map((line, order) => ({ line, order, subject: subjectOf(line, info, dates, year) }))
    .filter((c) => fitForEvents(c.line) && !isRecord(c.line))
    .sort((a, b) => dryOf(a) - dryOf(b) || (b.subject?.score ?? 0) - (a.subject?.score ?? 0)
      || namesOtherDay(a.line) - namesOtherDay(b.line) || a.order - b.order);
  const culture = ranked.filter((c) => CULTURE.test(c.line.text))
    .sort((a, b) => fame(b) - fame(a) || namesOtherDay(a.line) - namesOtherDay(b.line) || a.order - b.order);
  const perMonth = new Map();
  const subjects = new Set();
  const chosen = new Set();
  let wars = 0;
  const take = (list, limit) => {
    for (const c of list) {
      if (chosen.size >= limit) return;
      const month = c.line.date.slice(0, 7);
      if (chosen.has(c) || (perMonth.get(month) ?? 0) >= PER_MONTH) continue;
      if (c.subject?.dated && subjects.has(c.subject.page.title)) continue;
      const war = isWar(c.line);
      if (war && wars >= WAR_MAX) continue;
      perMonth.set(month, (perMonth.get(month) ?? 0) + 1);
      if (c.subject?.dated) subjects.add(c.subject.page.title);
      if (war) wars += 1;
      chosen.add(c);
    }
  };
  take(culture, CULTURE_FIRST);
  take(ranked, PICK);
  return [...chosen].sort((a, b) => a.line.date.localeCompare(b.line.date) || a.order - b.order);
}

function artifact(year, page, { line, subject }, images) {
  const wdDate = subjectDate(subject, year);
  const { quality, date } = crossCheck(line.date, wdDate);
  const sources = [{ title: `${year} – Wikipedia`, url: page.url, publisher: 'Wikipedia', license: 'CC BY-SA 4.0', retrievedAt: page.fetchedAt }];
  if (wdDate) sources.push({ title: `Wikidata ${subject.page.qid}`, url: itemUrl(subject.page.qid), publisher: 'Wikidata', license: 'CC0 1.0' });
  const facts = [{ label: 'Date', value: date }];
  if (subject) facts.push({ label: 'About', value: clip(subject.page.title, 400) });
  const media = mediaFor(pickPhotoPage(subject?.pages ?? [], images, year), images);
  return {
    id: idOf(year, line.text),
    category: 'events',
    title: clipAtClause(line.text, 140),
    summary: clip(line.text, 2000),
    quality,
    date,
    facts,
    ...(media && { media }),
    externalUrl: subject ? articleUrl(subject.page.title) : page.url,
    sources,
  };
}

export function createWikipediaSource({ wikipedia, wikidata, log = () => {} }) {
  return {
    id: 'wikipedia',
    topics: ['events'],
    async fetchYear(year, { signal } = {}) {
      const ctx = { year, topic: 'events', signal };
      const { page, lines, info, dates } = await readYearEvents({ wikipedia, wikidata, log }, year, ctx, 'wikipedia');
      const chosen = pick(lines, year, info, dates);
      // Every linked page's picture: one dated in the year beats the subject's undated one.
      const files = chosen.flatMap((c) => c.subject?.pages.map((p) => p.image) ?? []).filter(Boolean);
      const images = await optional(freeImages(wikipedia, files, ctx), new Map(), { log, source: 'wikipedia', ...ctx, what: 'image rights' });
      return chosen.map((c) => artifact(year, page, c, images));
    },
  };
}
