// Unsolved mystery & UFOs: the year's reported UFO sightings and
// unexplained cases, each told as reported, never as fact. Two kinds:
// - `ufo`: rows of Wikipedia's lists of reported UFO sightings
//   (mystery/ufo-lists.js), and articles in its UFO categories;
// - `mystery`: articles in its unexplained-phenomena, unidentified-sounds,
//   internet-mystery, globster, anomalous-weather, cryptid, ghost-ship,
//   unexplained-disappearance, poltergeist and paranormal-claim categories,
//   and in the pirate-television, SETI and winged-cryptid categories when their lead says what makes them a case
// (mystery/categories.js).
// An article is dated by Wikidata (point in time, start, discovery or
// inception), else by the one year its lead's first sentence names
// (`partial`). A multi-year case counts in each year of its Wikidata
// start-to-end span or its lead's span. Every card passes the
// headline tone rule (headline/tone.js, fitForMystery): no deaths, violence or named killers, and no subject on
// the reviewed deny-list. Only famous cases (`fame`, at least MIN_FAME),
// most famous first; at most PICK a year, at most CAP of one kind while the
// other has more. A year with none is an honest gap (`missing`).
// The lists, categories, leads and dates are the same requests every year,
// so after the first year they come from the cache. Wikipedia or Wikidata
// failing fails the source; picture rights failing only drops pictures.
import { optional } from './optional.js';
import { clip, crossCheck } from './quality.js';
import { fitForMystery } from './headline/tone.js';
import { CATEGORIES, aboutSighting, articleDate, itemFacts, mysteryQuery } from './mystery/categories.js';
import { sentences } from './mystery/text.js';
import { parseUfoList, UFO_LISTS } from './mystery/ufo-lists.js';
import { articleUrl, freeImages, itemUrl, norm, pageInfo, sparql } from './wiki/api.js';
import { categoryMembers } from './wiki/category.js';
import { listPage } from './wiki/list-page.js';
import { mediaFor } from './wiki/media.js';
import { pickPhotoPage } from './wiki/photo-year.js';
import { cleanLead } from './wiki/wikitext.js';

export const PICK = 6;
export const CAP = 4;
const KIND_LABEL = { ufo: 'Reported sighting', mystery: 'Unexplained' };
const WP = { publisher: 'Wikipedia', license: 'CC BY-SA 4.0' };

const idOf = (kind, key) => `${kind}-${key.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)}`;
const wikiSource = (title, retrievedAt) => ({ title: clip(`${title} – Wikipedia`, 400), url: articleUrl(title), ...WP, ...(retrievedAt && { retrievedAt }) });

// Everything the year's cards are drawn from; the same for every year.
export async function gather(wikipedia, wikidata, categories, ctx) {
  const rows = [];
  for (const title of UFO_LISTS) {
    const list = await listPage(wikipedia, title, ctx);
    rows.push(...parseUfoList(list.wikitext).map((r) => ({ ...r, list })));
  }
  const kindOf = new Map();
  const cueOf = new Map();
  const entries = Object.entries(categories)
    .flatMap(([kind, list]) => list.map((e) => ({ kind, ...(typeof e === 'string' ? { name: e } : e) })))
    .sort((a, b) => Boolean(a.cue) - Boolean(b.cue));
  for (const { kind, name, cue } of entries) {
    for (const title of await categoryMembers(wikipedia, name, ctx)) {
      if (kindOf.has(norm(title))) continue;
      kindOf.set(norm(title), kind);
      if (cue) cueOf.set(norm(title), cue);
    }
  }
  const titles = [...new Set([...kindOf.keys(), ...rows.filter((r) => r.link).map((r) => norm(r.link))])];
  const pages = await pageInfo(wikipedia, titles, ctx, { extracts: true, length: true });
  const qids = [...new Set([...pages.values()].map((p) => p.qid).filter(Boolean))];
  const { rows: wd, fetchedAt } = qids.length ? await sparql(wikidata, mysteryQuery(qids), ctx) : { rows: [], fetchedAt: null };
  return { rows, kindOf, cueOf, pages, facts: itemFacts(wd), fetchedAt };
}

// Whether a card may be shown: the whole description or lead is checked,
// not just the part the card shows.
const fit = (title, whole, links) => fitForMystery({ text: `${title}. ${whole}`, links });

// The year's candidates: list rows first, then category articles not
// already listed (an article and a row about it are one card, by the
// article's title after redirects). A row the tone rule drops leaves room
// for the other list's row on the same sighting.
export function candidates(year, { rows, kindOf, cueOf = new Map(), pages, facts, fetchedAt }) {
  const out = [];
  const seen = new Set();
  for (const row of rows) {
    if (!row.date.startsWith(String(year))) continue;
    const page = row.link ? pages.get(norm(row.link)) : null;
    const key = norm(page?.title ?? row.link ?? row.name);
    // A row whose name links a person or a book is not a sighting's own page.
    if (seen.has(key) || facts.get(page?.qid)?.person || !fit(row.name, row.text, page ? [page.title] : [])) continue;
    seen.add(key);
    const sources = [wikiSource(row.list.title, row.list.fetchedAt)];
    if (page) sources.push(wikiSource(page.title));
    out.push({
      kind: 'ufo', key, title: row.name, date: row.date, text: sentences(row.text), whole: row.text,
      links: page ? [page.title] : [], place: row.place, page,
      fame: page ? fame(facts.get(page.qid), page) : 0, sources, externalUrl: articleUrl(page?.title ?? row.list.title),
    });
  }
  for (const [title, kind] of kindOf) {
    const page = pages.get(title);
    const fact = page?.qid && facts.get(page.qid);
    if (!page?.extract || !fact || fact.skip || seen.has(norm(page.title)) || !fit(page.title, page.extract, [page.title])) continue;
    if (kind === 'ufo' && !aboutSighting(page.extract)) continue;
    if (cueOf.has(title) && !cueOf.get(title).test(page.extract)) continue;
    const date = articleDate(fact, page.extract, year);
    if (!date) continue;
    seen.add(norm(page.title));
    const sources = [wikiSource(page.title, page.fetchedAt)];
    if (fact.date) sources.push({ title: `Wikidata ${page.qid}`, url: itemUrl(page.qid), publisher: 'Wikidata', license: 'CC0 1.0', retrievedAt: fetchedAt });
    out.push({
      kind, key: page.title, title: page.title, date, text: sentences(cleanLead(page.extract)), whole: page.extract,
      links: [page.title], place: '', page, fame: fame(fact, page), sources, externalUrl: articleUrl(page.title),
    });
  }
  return out;
}

// How famous a case is (the board shows cases people know):
// its Wikidata sitelinks (the languages that wrote it up) plus one for
// every LENGTH_STEP bytes of its English article. A list row with no
// article of its own has none.
export const LENGTH_STEP = 5000;
export const fame = (fact, page) => (fact?.links ?? 0) + Math.floor((page?.length ?? 0) / LENGTH_STEP);
// The least fame a card needs: a year with nothing this well known has no
// pin, rather than an obscure one.
export const MIN_FAME = 6;

// The most famous cards, at most CAP of one kind unless the other runs
// short, most famous first: the first is the pin's hero.
export function pickMysteries(list) {
  const ranked = list.filter((c) => c.fame >= MIN_FAME)
    .sort((a, b) => b.fame - a.fame || a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
  const chosen = [];
  for (const capped of [true, false]) {
    for (const c of ranked) {
      if (chosen.length >= PICK || chosen.includes(c)) continue;
      if (capped && chosen.filter((x) => x.kind === c.kind).length >= CAP) continue;
      chosen.push(c);
    }
  }
  return chosen.sort((a, b) => b.fame - a.fame || a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}

function artifact(c, images, year) {
  const { quality, date } = crossCheck(c.date, null);
  const facts = [{ label: 'Reported', value: date }, { label: 'What', value: KIND_LABEL[c.kind] }];
  if (c.place) facts.push({ label: 'Where', value: clip(c.place, 400) });
  const media = c.page ? mediaFor(pickPhotoPage([c.page], images, year), images) : undefined;
  return {
    id: idOf(c.kind, c.key),
    category: 'mystery',
    kind: c.kind,
    title: clip(c.title, 140),
    summary: clip(c.text, 2000),
    quality,
    date,
    facts,
    ...(media && { media }),
    externalUrl: c.externalUrl,
    sources: c.sources,
  };
}

// `categories` replaces CATEGORIES (the recorded test fixture reads three).
export function createMysterySource({ wikipedia, wikidata, log = () => {}, categories = CATEGORIES }) {
  return {
    id: 'mystery',
    topics: ['mystery'],
    async fetchYear(year, { signal } = {}) {
      const ctx = { year, topic: 'mystery', signal };
      const chosen = pickMysteries(candidates(year, await gather(wikipedia, wikidata, categories, ctx)));
      if (!chosen.length) {
        log({ source: 'mystery', year, topic: 'mystery', kind: 'empty' });
        return [];
      }
      const files = chosen.map((c) => c.page?.image).filter(Boolean);
      const images = files.length
        ? await optional(freeImages(wikipedia, files, ctx), new Map(), { log, source: 'mystery', ...ctx, what: 'image rights' })
        : new Map();
      return chosen.map((c) => artifact(c, images, year));
    },
  };
}
