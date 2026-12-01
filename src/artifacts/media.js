// Mirrored images for the panel. tools/mirror-media.mjs
// copies cleared images to media/{year}/ with a manifest.json; the panel only
// ever loads from there, so the CSP stays img-src 'self'. A missing or broken
// manifest means "no images", never a failed panel. The manifest is
// fetched like the year files: a deadline, a byte cap (src/year-data/request.js).
import { ID } from '../year-data/fields.js';
import { fetchJson } from '../year-data/request.js';
import { tmdbPosterUrl } from '../year-data/trusted-url.js';

const FILE = /^[a-z0-9][a-z0-9-]{0,79}\.(?:jpg|png|webp)$/;
const MAX_ITEMS = 50 * 7;
// The image's file page (its source, author and licence terms): a Commons or
// English Wikipedia file page, nothing else.
const PAGE = /^https:\/\/(?:commons\.wikimedia\.org|en\.wikipedia\.org)\/wiki\/File(?::|%3A)[^\s"<>]{1,300}$/;
const EMPTY = Object.freeze({});

// Keeps only well-formed entries: an artifact id, a plain file name (no
// path), a short credit, the licence name and the file page. The licence decides where an
// image may go: the tunnel flies only public-domain and CC0 images
// (src/tunnel/), since a moving fragment cannot show the credit CC BY needs.
export function readManifest(doc, year) {
  if (!doc || doc.year !== Number(year) || typeof doc.items !== 'object' || doc.items === null) return EMPTY;
  const items = {};
  const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : null);
  for (const [id, entry] of Object.entries(doc.items).slice(0, MAX_ITEMS)) {
    if (!ID.test(id) || !entry || !FILE.test(entry.file ?? '')) continue;
    items[id] = { file: entry.file, credit: text(entry.credit, 200), license: text(entry.license, 80) };
    if (PAGE.test(entry.page ?? '')) items[id].page = entry.page;
  }
  return items;
}

// `imagesFor(year)` is the year's index.json `images` flag: false means the
// build mirrored no images, so there is no manifest to ask for (no expected
// 404); true or null (unknown) fetches it.
export function createMediaIndex({
  fetch = globalThis.fetch?.bind(globalThis),
  base = new URL('/media/', globalThis.location?.href ?? 'http://localhost/').href,
  imagesFor = () => null,
} = {}) {
  const cache = new Map();
  const loading = new Map(); // year → the request in flight, shared by every caller
  return function mediaFor(year, options = {}) {
    if (cache.has(year)) return Promise.resolve(cache.get(year));
    if (imagesFor(year) === false) return Promise.resolve(EMPTY);
    if (!loading.has(year)) loading.set(year, load(year, options).finally(() => loading.delete(year)));
    return loading.get(year);
  };

  async function load(year, { signal } = {}) {
    try {
      const doc = await fetchJson(new URL(`${year}/manifest.json`, base).href, { fetch, signal, retry: { attempts: 1 } });
      const items = readManifest(doc, year);
      cache.set(year, items);
      return items;
    } catch (err) {
      if (err.status === 404) cache.set(year, EMPTY);
      return EMPTY; // offline, aborted or too large: no images this time, try again next open
    }
  }
}

// `imagesFor` from the year-data layer (src/year-data/): the selected year's
// index flag, null for any other year or before the index arrives.
export const imagesFrom = (data) => (year) => (data.state?.year === Number(year) ? data.state.images ?? null : null);

// The mirrored image for one artifact, or null (the object then shows its
// generated art or a plain photo frame, with no words).
export function imageFor(artifact, items, year, base = '/media/') {
  const poster = artifact.category === 'movies' ? tmdbPosterUrl(artifact.media?.[0]?.url) : null;
  if (poster) return { src: poster, alt: artifact.media[0].alt || artifact.title, credit: 'Poster: its studio or rights holder, via TMDB' };
  const entry = items?.[artifact.id];
  if (!entry || !artifact.media?.length) return null;
  return {
    src: `${base}${year}/${entry.file}`, alt: artifact.media[0].alt || artifact.title, credit: entry.credit,
    ...(entry.license && { license: entry.license }),
    ...(entry.page && { page: entry.page }),
  };
}
