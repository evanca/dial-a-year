// US prices from the Bureau of Labor Statistics: what $1
// of the year is worth in the reference year by the CPI-U (US city average,
// all items), and a few everyday items' BLS average prices where BLS has
// them (most from 1980 on). Every figure is an average of BLS's monthly
// values, in US dollars, labelled with its series: all 12 months of the
// year, and the reference's months (bls-reference.js). One POST per decade
// (see blockOf), shared by every year in it, plus one for the reference
// year (cached once); every POST asks for all seven series. BLS v1 needs no
// key; with BLS_API_KEY in .env.local it uses v2.
import { DataError } from '../fetch/client.js';
import { optionalKey } from '../env.js';
import { clip } from './quality.js';
import { REFERENCE, checkReference, periodsOf, referenceField, referenceLabel } from './bls-reference.js';

export const CPI = 'CUUR0000SA0';
// Average price series, US city average (data.bls.gov/timeseries/<id>).
export const ITEMS = [
  { series: 'APU0000708111', slug: 'eggs', name: 'A dozen eggs', what: 'a dozen grade A large eggs' },
  { series: 'APU0000702111', slug: 'bread', name: 'A pound of white bread', what: 'a pound of white bread' },
  { series: 'APU0000709112', slug: 'milk', name: 'A gallon of milk', what: 'a gallon of whole milk' },
  { series: 'APU000074714', slug: 'gas', name: 'A gallon of gas', what: 'a gallon of unleaded regular gasoline' },
  { series: 'APU0000717311', slug: 'coffee', name: 'A pound of coffee', what: 'a pound of ground coffee' },
  { series: 'APU0000711211', slug: 'bananas', name: 'A pound of bananas', what: 'a pound of bananas' },
];
const V1 = 'https://api.bls.gov/publicAPI/v1/timeseries/data/';
const V2 = 'https://api.bls.gov/publicAPI/v2/timeseries/data/';
const LICENSE = 'Public domain (U.S. government work)';

export const seriesSchema = {
  type: 'object',
  required: ['status'],
  properties: {
    status: { type: 'string', maxLength: 100 },
    Results: {
      type: 'object',
      required: ['series'],
      properties: {
        series: {
          type: 'array',
          maxItems: 50,
          items: {
            type: 'object',
            required: ['seriesID', 'data'],
            properties: {
              seriesID: { type: 'string', pattern: '^[A-Z0-9]{1,30}$' },
              data: {
                type: 'array',
                maxItems: 200,
                items: {
                  type: 'object',
                  required: ['year', 'period', 'value'],
                  properties: {
                    year: { type: 'string', pattern: '^\\d{4}$' },
                    period: { type: 'string', pattern: '^[A-Z]\\d{2}$' },
                    // '-' marks a month BLS did not collect.
                    value: { type: 'string', pattern: '^(-|\\d+(\\.\\d+)?)$' },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
};

// The last playable year (src/dial/year.js); the newest block ends here.
const LAST_YEAR = 2025;

// The years one request asks for: the year's decade, as v1 allows ten years
// a query. Every year of a decade shares one request (and one cache entry),
// so 1940-2025 costs 9 of v1's 25 daily queries, not 87.
export const blockOf = (year) => {
  const start = Math.floor(year / 10) * 10;
  return { start, end: Math.min(start + 9, LAST_YEAR) };
};

// The reference year's block: its decade while it is playable, else the
// year alone (2026 is past the dial, so the 2020s block stops at 2025).
const referenceBlock = (year) => (year > LAST_YEAR ? { start: year, end: year } : blockOf(year));

// One year of every series: Map seriesID -> average of the months in
// `periods` (all 12 by default). A series missing one of them is left out;
// later months of the year are ignored. Rows of the block's other years are
// skipped; rows outside the block are dropped and logged.
async function averages(bls, year, { key, log, ctx, block = blockOf(year), periods = periodsOf(12) }) {
  const body = { seriesid: [CPI, ...ITEMS.map((i) => i.series)], startyear: String(block.start), endyear: String(block.end) };
  if (key) body.registrationkey = key;
  const { data, fetchedAt } = await bls.request({
    url: key ? V2 : V1, method: 'POST', body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' }, schema: seriesSchema, ...ctx,
  });
  // BLS answers 200 with REQUEST_NOT_PROCESSED when its daily limit is hit.
  if (data.status !== 'REQUEST_SUCCEEDED') throw new DataError({ source: 'bls', kind: 'refused' });
  const out = new Map();
  for (const s of data.Results?.series ?? []) {
    const months = new Map();
    for (const row of s.data) {
      if (!/^M(0[1-9]|1[0-2])$/.test(row.period) || row.value === '-') continue;
      if (row.year !== String(year)) {
        const other = Number(row.year);
        if (other >= block.start && other <= block.end) continue;
        log({ source: 'bls', year: ctx.year, topic: ctx.topic, kind: 'wrong-year', detail: `${s.seriesID} ${row.year}` });
        continue;
      }
      months.set(row.period, Number(row.value));
    }
    if (periods.every((p) => months.has(p))) out.set(s.seriesID, periods.reduce((a, p) => a + months.get(p), 0) / periods.length);
  }
  return { values: out, fetchedAt };
}

const dollars = (n) => `$${n.toFixed(2)}`;
const sourceOf = (series, label, fetchedAt) => ({
  title: clip(`BLS ${series}: ${label}`, 400),
  url: `https://data.bls.gov/timeseries/${series}`,
  publisher: 'U.S. Bureau of Labor Statistics',
  license: LICENSE,
  retrievedAt: fetchedAt,
});

function cpiCard(year, ref, then, now, fetchedAt) {
  const worth = now / then;
  return {
    id: `bls-cpi-${year}`,
    category: 'prices',
    title: `$1 in ${year} = ${dollars(worth)} in ${ref}`,
    summary: `By the US consumer price index (CPI-U, US city average, all items), what cost $1 in ${year} cost ${dollars(worth)} in ${ref}. This is inflation equivalence in US dollars, not the price of any one thing.`,
    quality: 'single-source',
    date: String(year),
    country: 'US',
    facts: [
      { label: `CPI-U ${year} average`, value: then.toFixed(1) },
      { label: `CPI-U ${ref} average`, value: now.toFixed(1) },
      { label: 'Area', value: 'US city average' },
      { label: 'Series', value: CPI },
    ],
    sources: [sourceOf(CPI, 'CPI-U, US city average, all items, not seasonally adjusted', fetchedAt)],
  };
}

function itemCard(item, year, ref, price, { refPrice, then, now }, fetchedAt) {
  const facts = [{ label: `${year} average`, value: dollars(price) }];
  facts.push({ label: `In ${ref} dollars (CPI)`, value: dollars((price * now) / then) });
  if (refPrice != null) facts.push({ label: `${ref} average`, value: dollars(refPrice) });
  facts.push({ label: 'Area', value: 'US city average' }, { label: 'Series', value: item.series });
  return {
    id: `bls-${item.slug}-${year}`,
    category: 'prices',
    title: `${item.name}: ${dollars(price)}`,
    summary: clip(`The average US price of ${item.what} in ${year}, from BLS monthly price surveys${refPrice != null ? `; in ${ref} it was ${dollars(refPrice)}` : ''}.`, 2000),
    quality: 'single-source',
    date: String(year),
    country: 'US',
    facts,
    sources: [sourceOf(item.series, `average price, ${item.what}, US city average`, fetchedAt)],
  };
}

// The prices file's `reference` field (build.js writes a source's `fields`
// into its topic files): the setting, and the CPI series it averages.
const fieldsOf = (reference) => ({
  prices: {
    reference: referenceField(reference, {
      title: `BLS ${CPI}: CPI-U, US city average, all items, ${referenceLabel(reference)}`,
      url: `https://data.bls.gov/timeseries/${CPI}`,
      publisher: 'U.S. Bureau of Labor Statistics',
      license: LICENSE,
    }),
  },
});

// `key` reads BLS_API_KEY, or gives null to use v1. `reference` is
// { year, through } (bls-reference.js). If BLS has fewer of its months
// than `through`, the source fails: no reference is made up.
export function createBlsSource({
  bls, log = () => {}, reference = REFERENCE, key = () => optionalKey('BLS_API_KEY'),
}) {
  checkReference(reference);
  const referenceYear = reference.year;
  return {
    id: 'bls',
    topics: ['prices'],
    fields: fieldsOf(reference),
    async fetchYear(year, { signal } = {}) {
      const ctx = { year, topic: 'prices', signal };
      const k = key();
      const [cur, ref] = await Promise.all([
        averages(bls, year, { key: k, log, ctx }),
        averages(bls, referenceYear, { key: k, log, ctx, block: referenceBlock(referenceYear), periods: periodsOf(reference.through) }),
      ]);
      const then = cur.values.get(CPI);
      const now = ref.values.get(CPI);
      if (then == null) throw new DataError({ source: 'bls', kind: 'empty' });
      // BLS lacks a reference month the setting asks for: fail, never guess.
      if (now == null) throw new DataError({ source: 'bls', kind: 'reference-incomplete' });
      const items = ITEMS.filter((i) => cur.values.has(i.series)).map((i) => itemCard(
        i, year, referenceYear, cur.values.get(i.series), { refPrice: ref.values.get(i.series), then, now }, cur.fetchedAt,
      ));
      return [cpiCard(year, referenceYear, then, now, cur.fetchedAt), ...items];
    },
  };
}
