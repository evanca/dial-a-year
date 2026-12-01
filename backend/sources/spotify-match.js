// Spotify track ids for music cards, from MusicBrainz URL relations
// only: no Spotify API call. An id is kept only on a confident match:
//  1. a recording titled like the release group (a single's A-side, or an
//     album's title track; a plain "(album version)" note is ignored), not a
//     live, remix, edit or demo take, that MusicBrainz
//     links to an open.spotify.com track; or
//  2. a release of the group with exactly one track whose release-level
//     link is an open.spotify.com track.
// Two different recordings that tie for the title give no id. The client
// checks the id again (src/year-data/trusted-url.js) before building a URL.

// A Spotify base62 id: 22 letters and digits.
export const SPOTIFY_ID = /^[0-9A-Za-z]{22}$/;

const pathOf = (kind) => new RegExp(`^\\/(?:intl-[a-z]{2}(?:-[a-z]{2})?\\/)?${kind}\\/([0-9A-Za-z]{22})\\/?$`, 'i');
const TRACK_PATH = pathOf('track');
const ALBUM_PATH = pathOf('album');
const VARIANT = /\b(live|remix|mix|demo|instrumental|karaoke|acoustic|a cappella|edit|rehearsal)\b/i;

function idOf(url, path) {
  if (typeof url !== 'string' || !URL.canParse(url)) return null;
  const u = new URL(url);
  if (u.protocol !== 'https:' || u.hostname !== 'open.spotify.com') return null;
  const id = path.exec(u.pathname)?.[1];
  return id && SPOTIFY_ID.test(id) ? id : null;
}

// The track id in an open.spotify.com track link, or null.
export const trackIdOf = (url) => idOf(url, TRACK_PATH);
// The album id in an open.spotify.com album link, or null.
export const albumIdOf = (url) => idOf(url, ALBUM_PATH);

// Titles compared without case, curly quotes, ellipsis characters or extra spaces.
export const normTitle = (s) => String(s ?? '').normalize('NFKC').toLowerCase()
  .replace(/[‘’ʼ`]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();

// A track title without a plain version note ("(full length version)",
// "(album version)"); a live, remix or demo note keeps the title different.
const VERSION_NOTE = /\s*\(([^()]*\bversion)\)$/;
export function trackTitle(s) {
  const title = normTitle(s);
  const note = VERSION_NOTE.exec(title);
  return note && !VARIANT.test(note[1]) ? title.slice(0, note.index) : title;
}

const linkedIds =(relations = []) => relations.map((r) => trackIdOf(r?.url?.resource)).filter(Boolean);

// The id seen most often; a tie goes to the smallest, so a rebuild is stable.
function mostCommon(counts) {
  return [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]?.[0] ?? null;
}

function byRecording(group, releases) {
  const want = normTitle(group.title);
  const seen = new Map(); // recording id -> { on: release count, ids: Map<id, count> }
  for (const release of releases) {
    for (const medium of release.media ?? []) {
      for (const track of medium.tracks ?? []) {
        const rec = track.recording;
        if (!rec?.id || trackTitle(track.title ?? rec.title) !== want || VARIANT.test(rec.disambiguation ?? '')) continue;
        const entry = seen.get(rec.id) ?? { on: 0, ids: new Map() };
        entry.on += 1;
        for (const id of linkedIds(rec.relations)) entry.ids.set(id, (entry.ids.get(id) ?? 0) + 1);
        seen.set(rec.id, entry);
      }
    }
  }
  const linked = [...seen.values()].filter((e) => e.ids.size).sort((a, b) => b.on - a.on);
  if (!linked.length || (linked.length > 1 && linked[0].on === linked[1].on)) return null;
  return mostCommon(linked[0].ids);
}

function bySingleTrackRelease(releases) {
  const ids = new Map();
  for (const release of releases) {
    const tracks = (release.media ?? []).reduce((n, m) => n + (m['track-count'] ?? m.tracks?.length ?? 0), 0);
    if (tracks !== 1) continue;
    for (const id of linkedIds(release.relations)) ids.set(id, (ids.get(id) ?? 0) + 1);
  }
  return ids.size === 1 ? [...ids.keys()][0] : null;
}

// `group` is { title }; `releases` is a MusicBrainz release browse with
// recordings, url-rels and recording-level-rels. Returns an id or null.
export function matchTrack(group, releases = []) {
  return byRecording(group, releases) ?? bySingleTrackRelease(releases);
}
