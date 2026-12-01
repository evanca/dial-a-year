// Calls to the Wikimedia APIs shared by the Wikipedia and Wikidata sources.
// Every response is checked against the schema here before use.
import { DataError } from '../../fetch/client.js';

const WP = 'https://en.wikipedia.org/w/api.php';
const SPARQL = 'https://query.wikidata.org/sparql';
export const articleUrl = (title) => `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replaceAll(' ', '_'))}`;
export const itemUrl = (qid) => `https://www.wikidata.org/wiki/${qid}`;
export const norm = (title) => {
  const t = String(title).replaceAll('_', ' ').trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
};

const str = (maxLength) => ({ type: 'string', maxLength });
const fromTo = { type: 'array', maxItems: 500, items: { type: 'object', required: ['from', 'to'], properties: { from: str(500), to: str(500) } } };
const pagesOf = (page) => ({
  type: 'object',
  required: ['query'],
  properties: {
    query: {
      type: 'object',
      required: ['pages'],
      properties: { pages: { type: 'array', maxItems: 500, items: page }, redirects: fromTo, normalized: fromTo },
    },
  },
});

export const yearPageSchema = pagesOf({
  type: 'object',
  required: ['title'],
  properties: {
    title: str(500),
    revisions: {
      type: 'array', minItems: 1, maxItems: 1,
      items: { type: 'object', required: ['slots'], properties: { slots: { type: 'object', required: ['main'], properties: { main: { type: 'object', required: ['content'], properties: { content: str(2_000_000) } } } } } },
    },
  },
});

export const pageInfoSchema = pagesOf({
  type: 'object',
  required: ['title'],
  properties: {
    title: str(500),
    extract: str(20_000),
    length: { type: 'integer', minimum: 0 },
    pageimage: str(500),
    pageprops: { type: 'object', properties: { wikibase_item: { type: 'string', pattern: '^Q\\d+$' } } },
    thumbnail: { type: 'object', required: ['source'], properties: { source: { type: 'string', format: 'uri', maxLength: 2000 } } },
  },
});

// An Artist credit can be long HTML (1993); it is stripped and clipped later.
const metaValue = { type: 'object', properties: { value: str(50_000) } };
// A file with no metadata has `extmetadata: []` (PHP's empty array; 1960,
// 2009), so the field may be an object or an empty array.
export const imageInfoSchema = pagesOf({
  type: 'object',
  required: ['title'],
  properties: {
    title: str(500),
    imagerepository: str(50),
    imageinfo: {
      type: 'array', maxItems: 1,
      items: { type: 'object', properties: { extmetadata: { maxItems: 0, properties: { LicenseShortName: metaValue, NonFree: metaValue, Artist: metaValue, DateTimeOriginal: metaValue } } } },
    },
  },
});

export const sparqlSchema = {
  type: 'object',
  required: ['results'],
  properties: {
    results: {
      type: 'object',
      required: ['bindings'],
      properties: { bindings: { type: 'array', maxItems: 5000, items: { type: 'object' } } },
    },
  },
};

const query = (params) => `${WP}?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', ...params })}`;
const chunks = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

// Maps a requested title to the page title the API answered with.
function resolver(q) {
  const map = new Map();
  for (const { from, to } of [...(q.normalized ?? []), ...(q.redirects ?? [])]) map.set(from, to);
  return (title) => {
    let t = title;
    for (let i = 0; i < 3 && map.has(t); i += 1) t = map.get(t);
    return t;
  };
}

// The wikitext of the year article, e.g. "1985". Wrong page or none: DataError.
export async function yearArticle(wikipedia, year, ctx) {
  const { data, fetchedAt } = await wikipedia.request({
    url: query({ prop: 'revisions', rvprop: 'content', rvslots: 'main', titles: String(year), redirects: '1' }),
    schema: yearPageSchema, year, ...ctx,
  });
  const page = data.query.pages[0];
  if (!page || page.missing || !page.revisions) throw new DataError({ source: 'wikipedia', kind: 'empty' });
  if (page.title !== String(year)) throw new DataError({ source: 'wikipedia', kind: 'wrong-year' });
  return { wikitext: page.revisions[0].slots.main.content, url: articleUrl(page.title), fetchedAt };
}

// Map of requested title -> { title, qid, extract, image, thumb } for pages that exist.
export async function pageInfo(wikipedia, titles, ctx, { extracts = false, length = false } = {}) {
  const out = new Map();
  const props = extracts
    ? { prop: `pageprops|pageimages|extracts${length ? '|info' : ''}`, exintro: '1', explaintext: '1', exsentences: '3', exlimit: '20' }
    : { prop: `pageprops|pageimages${length ? '|info' : ''}` };
  for (const group of chunks([...new Set(titles)], extracts ? 20 : 50)) {
    const { data, fetchedAt } = await wikipedia.request({
      url: query({ ...props, ppprop: 'wikibase_item', piprop: 'thumbnail|name', pithumbsize: '640', pilimit: '50', redirects: '1', titles: group.join('|') }),
      schema: pageInfoSchema, ...ctx,
    });
    const resolve = resolver(data.query);
    const byTitle = new Map(data.query.pages.filter((p) => !p.missing && !p.invalid).map((p) => [p.title, p]));
    for (const title of group) {
      const page = byTitle.get(resolve(title));
      if (!page) continue;
      out.set(norm(title), {
        title: page.title, qid: page.pageprops?.wikibase_item, extract: page.extract,
        image: page.pageimage, thumb: page.thumbnail?.source, ...(length && { length: page.length ?? 0 }), fetchedAt,
      });
    }
  }
  return out;
}

const stripHtml = (s) => String(s ?? '').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();

// Map of file name -> { license, artist, page, date } for freely licensed files
// only; `date` is the file's Commons date as text (DateTimeOriginal), or ''.
export async function freeImages(wikipedia, files, ctx) {
  const out = new Map();
  for (const group of chunks([...new Set(files)], 50)) {
    const { data } = await wikipedia.request({
      url: query({ prop: 'imageinfo', iiprop: 'extmetadata', iiextmetadatafilter: 'LicenseShortName|NonFree|Artist|DateTimeOriginal', redirects: '1', titles: group.map((f) => `File:${f}`).join('|') }),
      schema: imageInfoSchema, ...ctx,
    });
    const resolve = resolver(data.query);
    const byTitle = new Map(data.query.pages.map((p) => [p.title, p]));
    for (const file of group) {
      const page = byTitle.get(resolve(`File:${file}`)) ?? byTitle.get(norm(`File:${file}`));
      const meta = page?.imageinfo?.[0]?.extmetadata;
      const license = stripHtml(meta?.LicenseShortName?.value);
      if (!license || /^true$/i.test(meta?.NonFree?.value ?? '') || /fair use|non-free/i.test(license)) continue;
      const host = page.imagerepository === 'local' ? 'en.wikipedia.org' : 'commons.wikimedia.org';
      out.set(file, {
        license,
        artist: stripHtml(meta?.Artist?.value),
        date: stripHtml(meta?.DateTimeOriginal?.value).slice(0, 200),
        page: `https://${host}/wiki/${encodeURIComponent(page.title.replaceAll(' ', '_'))}`,
      });
    }
  }
  return out;
}

// SPARQL rows as plain { var: value } objects.
export async function sparql(wikidata, text, ctx) {
  const { data, fetchedAt } = await wikidata.request({
    url: SPARQL, method: 'POST', body: new URLSearchParams({ query: text, format: 'json' }).toString(),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/sparql-results+json' },
    schema: sparqlSchema, ...ctx,
  });
  const rows = data.results.bindings.map((b) => Object.fromEntries(
    Object.entries(b).filter(([, v]) => typeof v?.value === 'string').map(([k, v]) => [k, v.value.slice(0, 2000)]),
  ));
  return { rows, fetchedAt };
}

export const qidOf = (uri) => /\/entity\/(Q\d+)$/.exec(uri ?? '')?.[1] ?? null;
