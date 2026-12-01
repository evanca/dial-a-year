// Every source the data build runs. Real sources share one API client each
// (backend/fetch/apis.js), so rate limits and the disk cache hold across
// them. The fake source fills only the topics no real source covers yet, and
// its artifacts stay marked `sample`. To add a real API, put its source in
// this folder and add one line to `real`.
import { createApis, jsonLog } from '../fetch/apis.js';
import { createBigMacSource } from './bigmac.js';
import { createBlsSource } from './bls.js';
import fake from './fake.js';
import { createHeadlinesSource } from './headlines.js';
import { readFileSync, existsSync } from 'node:fs';
import { createLocSource } from './loc.js';
import { createMusicBrainzSource } from './musicbrainz.js';
import { createMysterySource } from './mystery.js';
import { createTmdbSource } from './tmdb.js';
import { createWikidataSource } from './wikidata.js';
import { createWikipediaSource } from './wikipedia.js';

const LOC_INDEX = new URL('./loc-index.json', import.meta.url);
const locIndex = () => (existsSync(LOC_INDEX) ? JSON.parse(readFileSync(LOC_INDEX, 'utf8')) : null);

// The registered sources over the given API clients (tests pass fakes).
// `keys` replaces the .env.local readers: { tmdb: () => auth, bls: () => key }.
// `index` is the LoC bulk index; tests pass null to keep the live-API path.
export function createSources(apis = createApis(), log = jsonLog, keys = {}, index = locIndex()) {
  const real = [
    createWikipediaSource({ ...apis, log }),
    createWikidataSource({ ...apis, log }),
    createMusicBrainzSource({ ...apis, log }),
    createLocSource({ ...apis, log, index }),
    createHeadlinesSource({ ...apis, log }),
    createBlsSource({ ...apis, log, ...(keys.bls && { key: keys.bls }) }),
    createBigMacSource({ ...apis, log }),
    createTmdbSource({ ...apis, log, ...(keys.tmdb && { auth: keys.tmdb }) }),
    createMysterySource({ ...apis, log }),
  ];
  const covered = new Set(real.flatMap((s) => s.topics));
  return [...real, { ...fake, topics: fake.topics.filter((t) => !covered.has(t)) }];
}
