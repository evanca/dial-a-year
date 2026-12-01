// Wikidata facts about many items in one query: how widely each is covered
// (sitelinks, a rough fame signal), whether it is a place (it has
// coordinates), and its dates, at their stated precision. Only an item's
// best-ranked statements count, so a preferred date beats a second,
// lower-ranked one.
import { wikidataDate } from '../quality.js';
import { qidOf, sparql } from './api.js';

// pointInTime and start are dates a card may show; the rest only say the
// item is the year's own story: published, inception, and a launch, first
// flight, first performance or official opening (Apollo 11 and
// the first Concorde flight are 1969 stories, not undated ones).
export const PROPS = {
  P585: 'pointInTime', P580: 'start', P577: 'published', P571: 'inception',
  P619: 'launched', P606: 'firstFlight', P1191: 'premiered', P1619: 'opened',
};

export const datesQuery = (values) => {
  const optional = Object.keys(PROPS).map((p) =>
    `OPTIONAL { ?item p:${p} ?${p}st. ?${p}st a wikibase:BestRank; psv:${p} [ wikibase:timeValue ?${p}; wikibase:timePrecision ?${p}prec ] }`).join('\n  ');
  return `SELECT * WHERE {
  VALUES ?item { ${values} }
  ?item wikibase:sitelinks ?links.
  BIND(EXISTS { ?item wdt:P625 [] } AS ?place)
  ${optional}
}`;
};

// Map qid -> { links, place, pointInTime, start, published, … }; dates are ISO prefixes.
export async function itemDates(wikidata, qids, ctx) {
  const out = new Map();
  const list = [...new Set(qids)].filter((q) => /^Q\d+$/.test(q));
  for (let i = 0; i < list.length; i += 200) {
    const values = list.slice(i, i + 200).map((q) => `wd:${q}`).join(' ');
    const { rows } = await sparql(wikidata, datesQuery(values), ctx);
    for (const row of rows) {
      const qid = qidOf(row.item);
      if (!qid) continue;
      const entry = out.get(qid) ?? { links: Number(row.links) || 0, place: row.place === 'true' };
      for (const [p, name] of Object.entries(PROPS)) {
        const date = wikidataDate(row[p], row[`${p}prec`]);
        if (date && !entry[name]) entry[name] = date;
      }
      out.set(qid, entry);
    }
  }
  return out;
}
