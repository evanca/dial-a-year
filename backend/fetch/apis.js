// One client per API, shared by every source that uses it, so a rate limit
// holds across sources. Limits follow each API's published policy; all use
// the same User-Agent naming the project and repo (MusicBrainz and Wikimedia
// both require one).
import { createCache, DEFAULT_CACHE_DIR } from './cache.js';
import { createClient } from './client.js';

export const USER_AGENT = 'DialAYear/0.1 (+https://github.com/evanca/dial-a-year; data build)';

// Requests per second, burst and per-request deadline.
export const LIMITS = {
  // Wikipedia: one a second, well inside Wikimedia's API etiquette.
  wikipedia: { perSecond: 1, burst: 1, timeoutMs: 20_000 },
  // Wikidata Query Service: one query at a time, server stops a query at 60 s.
  wikidata: { perSecond: 1, burst: 1, timeoutMs: 65_000 },
  // MusicBrainz: at most 1 request per second.
  musicbrainz: { perSecond: 1, burst: 1, timeoutMs: 20_000 },
  // loc.gov JSON API: 20 per minute, over it an hour's block that each new
  // request restarts. 6 per minute stays well inside (a year needs one).
  loc: { perSecond: 0.1, burst: 1, timeoutMs: 30_000 },
  // BLS v1 without a key: 25 queries a day, so the build makes few and caches.
  bls: { perSecond: 0.5, burst: 1, timeoutMs: 30_000 },
  // The Economist's Big Mac CSV on GitHub: one download per build.
  bigmac: { perSecond: 1, burst: 1, timeoutMs: 30_000 },
  // TMDB allows about 40 requests a second; 4 stays far inside it.
  tmdb: { perSecond: 4, burst: 2, timeoutMs: 20_000 },
  // Spotify's public oEmbed (cover art): no key, no published limit;
  // 2 a second, one call per music card with an id.
  spotify: { perSecond: 2, burst: 1, timeoutMs: 20_000 },
  // ListenBrainz labs (Spotify track ids by name, no key): no published
  // limit for labs; the ListenBrainz API asks for at most one call a second.
  listenbrainz: { perSecond: 1, burst: 1, timeoutMs: 20_000 },
};

// Structured log: one JSON line per failed attempt, on stderr.
export const jsonLog = (entry) => console.error(JSON.stringify({ event: 'fetch', ...entry }));

export function createApis({
  fetch = globalThis.fetch, cache = createCache(DEFAULT_CACHE_DIR), log = jsonLog, ...rest
} = {}) {
  const make = (source) => createClient({ source, userAgent: USER_AGENT, fetch, cache, log, ...LIMITS[source], ...rest });
  return Object.fromEntries(Object.keys(LIMITS).map((source) => [source, make(source)]));
}
