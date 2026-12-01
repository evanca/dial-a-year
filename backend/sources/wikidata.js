// People who died in the year, from Wikidata, ranked by how widely they are
// covered (sitelinks). Wikipedia's first sentence ("… – March 28, 1985)")
// cross-checks the death date and gives a short summary and a free picture.
// Wikidata failing fails the topic; Wikipedia failing only lowers quality.
import { DataError } from '../fetch/client.js';
import { PEOPLE_DENY, isDenied } from './headline/tone.js';
import { optional } from './optional.js';
import { clip, crossCheck, inYear, wikidataDate } from './quality.js';
import { articleUrl, freeImages, itemUrl, norm, pageInfo, qidOf, sparql } from './wiki/api.js';
import { mediaFor } from './wiki/media.js';
import { cleanLead, deathDateOf } from './wiki/wikitext.js';

export const PICK = 12;
const MIN_SITELINKS = 40;

// rangeSafe lets the query service read the date range from its index;
// without it a busy year (1940s deaths) scans every date and times out.
// The death date is the best-ranked statement only: when Wikidata holds two
// dates, its preferred one wins (Dian Fossey's preferred 26 Dec,
// which her Wikipedia lead gives too, over a second 27 Dec).
export const deathsQuery = (year) => `SELECT ?p ?name ?desc ?death ?prec ?birth ?title ?links ?cc WHERE {
  ?p wdt:P570 ?d. hint:Prior hint:rangeSafe true.
  FILTER(?d >= "${year}-01-01T00:00:00Z"^^xsd:dateTime && ?d < "${year + 1}-01-01T00:00:00Z"^^xsd:dateTime)
  ?p wdt:P31 wd:Q5; wikibase:sitelinks ?links.
  FILTER(?links >= ${MIN_SITELINKS})
  ?p p:P570 ?st. ?st a wikibase:BestRank; psv:P570 [ wikibase:timeValue ?death; wikibase:timePrecision ?prec ].
  ?article schema:about ?p; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?title.
  ?p rdfs:label ?name. FILTER(LANG(?name) = "en")
  OPTIONAL { ?p schema:description ?desc. FILTER(LANG(?desc) = "en") }
  OPTIONAL { ?p wdt:P569 ?birth }
  OPTIONAL { ?p wdt:P27/wdt:P297 ?cc }
} ORDER BY DESC(?links) LIMIT 80`;


// One person per item; rows dying outside the year are logged and dropped.
export function people(rows, year, log = () => {}) {
  const byQid = new Map();
  for (const row of rows) {
    const qid = qidOf(row.p);
    // A reviewed unfit subject (headline/tone.js DENY, PEOPLE_DENY) is no card.
    if (!qid || !row.name || !row.title || isDenied(row.title) || PEOPLE_DENY.has(row.title)) continue;
    const death = wikidataDate(row.death, row.prec);
    if (!inYear(death, year)) {
      if (death) log({ source: 'wikidata', year, topic: 'people', kind: 'wrong-year', detail: qid });
      continue;
    }
    if (!byQid.has(qid)) {
      byQid.set(qid, {
        qid, name: row.name, desc: row.desc, title: row.title, links: Number(row.links) || 0,
        death, birth: wikidataDate(row.birth, 9), cc: /^[A-Z]{2}$/.test(row.cc ?? '') ? row.cc : undefined,
      });
    }
  }
  return [...byQid.values()].sort((a, b) => b.links - a.links).slice(0, PICK);
}

function artifact(person, page, images, fetchedAt) {
  const lead = cleanLead(page?.extract);
  const wpDeath = deathDateOf(lead);
  const { quality, date } = crossCheck(person.death, wpDeath);
  const sources = [{ title: `Wikidata ${person.qid}`, url: itemUrl(person.qid), publisher: 'Wikidata', license: 'CC0 1.0', retrievedAt: fetchedAt }];
  if (page) sources.push({ title: clip(`${page.title} – Wikipedia`, 400), url: articleUrl(page.title), publisher: 'Wikipedia', license: 'CC BY-SA 4.0' });
  const facts = [{ label: 'Died', value: date }];
  if (person.birth) facts.push({ label: 'Born', value: person.birth });
  if (person.desc) facts.push({ label: 'Known as', value: clip(person.desc, 400) });
  const media = mediaFor(page, images);
  return {
    id: `wd-${person.qid.toLowerCase()}`,
    category: 'people',
    title: clip(person.name, 140),
    summary: clip(lead || person.desc || person.name, 2000),
    quality,
    date,
    ...(person.cc && { country: person.cc }),
    facts,
    ...(media && { media }),
    externalUrl: articleUrl(person.title),
    sources,
  };
}

export function createWikidataSource({ wikipedia, wikidata, log = () => {} }) {
  return {
    id: 'wikidata',
    topics: ['people'],
    async fetchYear(year, { signal } = {}) {
      const ctx = { year, topic: 'people', signal };
      const { rows, fetchedAt } = await sparql(wikidata, deathsQuery(year), ctx);
      const chosen = people(rows, year, log);
      if (!chosen.length) throw new DataError({ source: 'wikidata', kind: 'empty' });
      const info = await optional(pageInfo(wikipedia, chosen.map((p) => p.title), ctx, { extracts: true }), new Map(), { log, source: 'wikidata', ...ctx, what: 'summaries' });
      const files = [...info.values()].map((p) => p.image).filter(Boolean);
      const images = await optional(freeImages(wikipedia, files, ctx), new Map(), { log, source: 'wikidata', ...ctx, what: 'image rights' });
      return chosen.map((p) => artifact(p, info.get(norm(p.title)), images, fetchedAt));
    },
  };
}
