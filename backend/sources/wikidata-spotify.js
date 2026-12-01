// The Wikidata fallback for Spotify ids, used when MusicBrainz links
// none: one SPARQL query per year for every music card, through the shared
// Wikidata client. It reads the card's release item (found by its
// MusicBrainz release-group id, P436) and the recordings that are part of
// it (P361 / P1433):
//  - "Spotify track ID" (P2207) on the release or on a recording gives the
//    card's `spotifyTrackId`;
//  - "Spotify album ID" (P2205) on the release is kept for the cover only.
// An id is stored only on a confident match: the same title and artist,
// released within a year of the card, and not a live, remix, edit, karaoke
// or cover version (unless the card is one too). Two recordings with no id
// in common are a tie and give none. No Spotify API is called.
import { optional } from './optional.js';
import { SPOTIFY_ID, normTitle, trackTitle } from './spotify-match.js';
import { qidOf, sparql } from './wiki/api.js';

const MBID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const VARIANT = /\b(live|remix(?:es)?|mix|demo|instrumental|karaoke|acoustic|a cappella|edit|rehearsal|cover(?: version)?|tribute)\b/gi;

export const spotifyQuery = (rgs) => `SELECT ?rg ?item ?src ?srcLabel ?track ?album ?date ?perfLabel ?typeLabel WHERE {
  VALUES ?rg { ${rgs.map((rg) => `"${rg}"`).join(' ')} }
  ?item wdt:P436 ?rg.
  { ?item wdt:P2207 ?track. BIND(?item AS ?src) }
  UNION { ?src wdt:P361|wdt:P1433 ?item; wdt:P2207 ?track. }
  UNION { ?item wdt:P2205 ?album. BIND(?item AS ?src) }
  OPTIONAL { ?src wdt:P577 ?date }
  OPTIONAL { ?src wdt:P175 ?perf }
  OPTIONAL { ?src wdt:P31 ?type }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". ?src rdfs:label ?srcLabel. ?perf rdfs:label ?perfLabel. ?type rdfs:label ?typeLabel. }
}`;

// The variant words in a text ("live", "remix", "cover version"...).
const variants = (text) => new Set([...String(text ?? '').matchAll(VARIANT)].map((m) => m[1].toLowerCase().replace(/ version$/, '')));
// Dashes and ellipses as plain text: MusicBrainz writes "a‐ha" (U+2010)
// and "Business…" where Wikidata writes "a-ha" and "Business...".
const plain = (s) => String(s ?? '').replace(/[\u2010-\u2015]/g, '-').replace(/\u2026/g, '...');
const titleKey = (s) => trackTitle(plain(s));
const artistKey = (s) => normTitle(plain(s)).replace(/^the /, '');
// A performer with no English label comes back as its bare item id.
const named = (label) => !/^Q\d+$/.test(label);

// Rows grouped per release group, then per source item:
// Map<rg, Map<src, { item, label, year, performers, types, tracks, albums }>>.
export function groupRows(rows) {
  const out = new Map();
  for (const row of rows) {
    if (!MBID.test(row.rg ?? '')) continue;
    const src = qidOf(row.src);
    if (!src) continue;
    const bySrc = out.get(row.rg) ?? new Map();
    const entry = bySrc.get(src) ?? {
      self: src === qidOf(row.item), label: row.srcLabel ?? '', years: new Set(), performers: new Set(), types: new Set(), tracks: new Set(), albums: new Set(),
    };
    const year = /^(\d{4})-/.exec(row.date ?? '')?.[1];
    if (year) entry.years.add(Number(year));
    if (row.perfLabel) entry.performers.add(row.perfLabel);
    if (row.typeLabel) entry.types.add(row.typeLabel);
    if (SPOTIFY_ID.test(row.track ?? '')) entry.tracks.add(row.track);
    if (SPOTIFY_ID.test(row.album ?? '')) entry.albums.add(row.album);
    bySrc.set(src, entry);
    out.set(row.rg, bySrc);
  }
  return out;
}

// Is this source item the card's own record? `card` is { title, artists,
// year }: the MusicBrainz title, credited artist names and release year.
function confident(entry, card) {
  if (titleKey(entry.label) !== titleKey(card.title)) return false;
  // A dated item must be within a year of the card. An undated one is the
  // card's own release or a recording on it (the query reads nothing else).
  if (entry.years.size && ![...entry.years].some((y) => Math.abs(y - card.year) <= 1)) return false;
  const artists = new Set(card.artists.map(artistKey));
  // The release item is the card's own (its P436 is the card's group); a
  // recording must name a credited artist.
  const performers = [...entry.performers].filter(named);
  if (performers.length ? !performers.some((p) => artists.has(artistKey(p))) : !entry.self) return false;
  const allowed = variants(card.title);
  const marks = variants([entry.label, ...entry.types].join(' | '));
  return [...marks].every((m) => allowed.has(m));
}

const smallest = (ids) => [...ids].sort()[0] ?? null;

// The track id on which every confident source agrees; several ids on one
// item (re-releases of one recording) give the smallest, so a rebuild is
// stable. Sources with no id in common are a tie: null.
function agreed(sources) {
  if (!sources.length) return null;
  const common = sources.slice(1).reduce((acc, s) => new Set([...acc].filter((id) => s.has(id))), new Set(sources[0]));
  return smallest(common);
}

// { trackId, albumId } for one card from its group's rows, either null.
export function matchWikidata(card, bySrc = new Map()) {
  const ok = [...bySrc.values()].filter((e) => confident(e, card));
  const trackId = agreed(ok.filter((e) => e.tracks.size).map((e) => e.tracks));
  const albumId = smallest(ok.filter((e) => e.self).flatMap((e) => [...e.albums]));
  return { trackId, albumId };
}

// Map<rg, { trackId, albumId }> for the year's cards; an empty map when
// Wikidata fails (the cards then keep only what MusicBrainz gave).
export async function wikidataSpotify(wikidata, cards, { log = () => {}, ...ctx }) {
  const rgs = cards.map((c) => c.rg).filter((rg) => MBID.test(rg));
  if (!wikidata || !rgs.length) return new Map();
  const request = sparql(wikidata, spotifyQuery(rgs), ctx).then(({ rows }) => {
    const grouped = groupRows(rows);
    return new Map(cards.map((c) => [c.rg, matchWikidata(c, grouped.get(c.rg))]));
  });
  return optional(request, new Map(), { log, source: 'wikidata', ...ctx, what: 'spotify ids' });
}
