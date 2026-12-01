// Albums and singles first released in the year, with MusicBrainz as the
// record. MusicBrainz has no popularity signal, so Wikidata picks the
// candidates (items with a MusicBrainz release-group id, ranked by
// sitelinks) and its publication date cross-checks MusicBrainz's. If
// Wikidata is down, a plain MusicBrainz date search stands in. MusicBrainz
// failing fails the topic. Each card then gets its Spotify fields (a track
// or album id, a cover) from MusicBrainz, Wikidata and ListenBrainz, with no
// Spotify key (spotify-ids.js).
import { DataError } from '../fetch/client.js';
import { PROFANE, isReleaseDenied } from './headline/tone.js';
import { optional } from './optional.js';
import { clip, crossCheck, inYear, wikidataDate } from './quality.js';
import { spotifyFields } from './spotify-ids.js';
import { qidOf, sparql } from './wiki/api.js';

export const PICK = 12;
const CANDIDATES = 40;
const API = 'https://musicbrainz.org/ws/2/release-group';
const MBID = '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

const text = (maxLength) => ({ type: 'string', maxLength });
export const searchSchema = {
  type: 'object',
  required: ['release-groups'],
  properties: {
    'release-groups': {
      type: 'array',
      maxItems: 100,
      items: {
        type: 'object',
        required: ['id', 'title'],
        properties: {
          id: { type: 'string', pattern: MBID },
          title: text(1000),
          'first-release-date': { type: 'string', pattern: '^(\\d{4}(-\\d{2}(-\\d{2})?)?)?$' },
          'primary-type': text(100),
          'artist-credit': {
            type: 'array',
            maxItems: 50,
            items: { type: 'object', required: ['name'], properties: { name: text(1000), joinphrase: text(100) } },
          },
        },
      },
    },
  },
};

// rangeSafe lets the query service read the date range from its index;
// without it a busy year (1940s deaths) scans every date and times out.
export const albumsQuery = (year) => `SELECT ?item ?rg ?links ?date ?prec WHERE {
  ?item wdt:P577 ?d. hint:Prior hint:rangeSafe true.
  FILTER(?d >= "${year}-01-01T00:00:00Z"^^xsd:dateTime && ?d < "${year + 1}-01-01T00:00:00Z"^^xsd:dateTime)
  VALUES ?type { wd:Q482994 wd:Q134556 }
  ?item wdt:P31 ?type; wdt:P436 ?rg; wikibase:sitelinks ?links;
        p:P577/psv:P577 [ wikibase:timeValue ?date; wikibase:timePrecision ?prec ].
  FILTER(?date >= "${year}-01-01T00:00:00Z"^^xsd:dateTime && ?date < "${year + 1}-01-01T00:00:00Z"^^xsd:dateTime)
} ORDER BY DESC(?links) LIMIT 80`;

// Ranked candidates [{ rg, qid, date }] from Wikidata, one per release group
// and one per item: an item linking two release groups (the
// "Waka Waka" song item names its single and an album) gives only its first.
async function candidates(wikidata, year, ctx) {
  const { rows } = await sparql(wikidata, albumsQuery(year), ctx);
  const seen = new Map();
  const items = new Set();
  for (const row of rows) {
    const qid = qidOf(row.item);
    if (!new RegExp(MBID).test(row.rg ?? '') || seen.has(row.rg) || (qid && items.has(qid))) continue;
    if (qid) items.add(qid);
    seen.set(row.rg, { rg: row.rg, qid, date: wikidataDate(row.date, row.prec) });
  }
  return [...seen.values()].slice(0, CANDIDATES);
}

// One card per lead artist, and no remix release (two Beatles,
// Led Zeppelin, Pink Floyd, Bowie, Modern Talking, Dire Straits and Lady
// Gaga cards; a Britney Spears remix single), nor a reviewed release
// (headline/tone.js RELEASE_DENY). Groups come best first.
const REMIX = /\bremix(?:es)?\b/i;
// A bandleader's own groups count as the leader (1955's Miles
// Davis and The Miles Davis Quartet): "The", a band word after the name and
// "& His Combo" come off, so "Chuck Berry & His Combo" is Chuck Berry.
const BAND = /\s+(?:(?:&|and)\s+(?:his|her|their)\s+.+|(?:trio|quartet|quintet|sextet|septet|octet|orchestra|big band|combo|band|all[- ]stars))$/i;
export const leadArtist = (name) => String(name ?? '').toLowerCase().trim()
  .replace(/^the\s+/, '').replace(BAND, '').trim();
export function onePerArtist(groups) {
  const artists = new Set();
  return groups.filter((g) => {
    const name = g['artist-credit']?.[0]?.name;
    if (REMIX.test(g.title) || PROFANE.test(g.title) || isReleaseDenied(g.title, name?.toLowerCase())) return false;
    const lead = leadArtist(name);
    if (!lead) return true;
    if (artists.has(lead)) return false;
    artists.add(lead);
    return true;
  });
}

const search = (musicbrainz, query, ctx) => musicbrainz.request({
  url: `${API}?${new URLSearchParams({ query, limit: String(CANDIDATES), fmt: 'json' })}`,
  schema: searchSchema, ...ctx,
});

const artistOf = (credit = []) => credit.map((c) => `${c.name}${c.joinphrase ?? ''}`).join('').trim();

function artifact(group, wd, fetchedAt) {
  const released = group['first-release-date'];
  const { quality, date } = crossCheck(released, wd?.date ?? null);
  const artist = artistOf(group['artist-credit']);
  const kind = group['primary-type'] ?? 'Release';
  const url = `https://musicbrainz.org/release-group/${group.id}`;
  const sources = [{ title: clip(`${group.title} – MusicBrainz`, 400), url, publisher: 'MusicBrainz', license: 'CC0 1.0', retrievedAt: fetchedAt }];
  if (wd?.date && wd.qid) sources.push({ title: `Wikidata ${wd.qid}`, url: `https://www.wikidata.org/wiki/${wd.qid}`, publisher: 'Wikidata', license: 'CC0 1.0' });
  const facts = [{ label: 'Released', value: date }, { label: 'Type', value: clip(kind, 400) }];
  if (artist) facts.unshift({ label: 'Artist', value: clip(artist, 400) });
  return {
    id: `mb-${group.id}`,
    category: 'music',
    title: clip(artist ? `${group.title} — ${artist}` : group.title, 140),
    summary: clip(`${kind}${artist ? ` by ${artist}` : ''}, first released ${date}.`, 2000),
    quality,
    date,
    facts,
    externalUrl: url,
    sources,
  };
}

export function createMusicBrainzSource({ musicbrainz, wikidata, spotify, listenbrainz, log = () => {} }) {
  return {
    id: 'musicbrainz',
    topics: ['music'],
    async fetchYear(year, { signal } = {}) {
      const ctx = { year, topic: 'music', signal };
      const picks = await optional(candidates(wikidata, year, ctx), [], { log, source: 'musicbrainz', ...ctx, what: 'wikidata candidates' });
      const query = picks.length
        ? picks.map((c) => `rgid:${c.rg}`).join(' OR ')
        : `firstreleasedate:[${year}-01-01 TO ${year}-12-31] AND primarytype:(album OR single)`;
      const { data, fetchedAt } = await search(musicbrainz, query, ctx);
      const byRg = new Map(picks.map((c, i) => [c.rg, { ...c, rank: i }]));
      const groups = data['release-groups'].filter((g) => {
        if (inYear(g['first-release-date'], year)) return true;
        log({ source: 'musicbrainz', year, topic: 'music', kind: 'wrong-year', detail: g.id });
        return false;
      });
      if (!groups.length) throw new DataError({ source: 'musicbrainz', kind: 'empty' });
      const picked = onePerArtist(groups
        .sort((a, b) => (byRg.get(a.id)?.rank ?? Infinity) - (byRg.get(b.id)?.rank ?? Infinity)))
        .slice(0, PICK);
      const spotifyOf = await spotifyFields(picked, { musicbrainz, wikidata, spotify, listenbrainz, log, ...ctx });
      return picked.map((g, i) => ({ ...artifact(g, byRg.get(g.id), fetchedAt), ...spotifyOf[i] }));
    },
  };
}
