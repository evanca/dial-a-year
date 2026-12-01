// Spotify fields for the year's music cards, with no Spotify
// key. Each step degrades on its own: a failure leaves fields out, never
// fails the topic.
//  1. Track ids from MusicBrainz URL relations (musicbrainz-spotify.js),
//     then Wikidata (wikidata-spotify.js).
//  2. The card's own album: Wikidata's album id, then the album links
//     MusicBrainz has on the group's releases, kept only when oEmbed's title
//     is the card's (spotify-title.js). It gives the cover and, on an album
//     or EP card, the player (src/artifacts/listen.js).
//  3. Still no way to play: ListenBrainz labs by artist and song
//     (listenbrainz-spotify.js), each id checked by oEmbed's title.
//  4. oEmbed for the cover (spotify-cover.js).
import { spotifyLinksFor } from './musicbrainz-spotify.js';
import { listenBrainzTrack } from './listenbrainz-spotify.js';
import { coverFor, oembedFor } from './spotify-cover.js';
import { SPOTIFY_ID } from './spotify-match.js';
import { sameTitle } from './spotify-title.js';
import { wikidataSpotify } from './wikidata-spotify.js';

// The card types the player may play whole: the card is the album.
export const ALBUM_KINDS = new Set(['Album', 'EP']);
// Album ids checked per card.
export const ALBUM_CHECKS = 3;

// The card's identity for matching: { rg, title, artists, year, kind }.
export const cardOf = (group, year) => ({
  rg: group.id,
  title: group.title,
  artists: (group['artist-credit'] ?? []).map((c) => c.name).filter(Boolean),
  year: Number(/^(\d{4})/.exec(group['first-release-date'] ?? '')?.[1]) || year,
  kind: group['primary-type'] ?? null,
});

// The card's own album on Spotify, { id, cover }, or null: the first
// candidate whose oEmbed title is the card's and that has a cover.
async function ownAlbum(spotify, card, candidates, opts) {
  const ids = [...new Set(candidates.filter((id) => SPOTIFY_ID.test(id ?? '')))].slice(0, ALBUM_CHECKS);
  for (const id of ids) {
    const embed = await oembedFor(spotify, { kind: 'album', id }, opts);
    if (embed?.cover && sameTitle(card.title, embed.title)) return { id, cover: embed.cover };
    if (embed) opts.log({ source: 'spotify', year: opts.year, topic: opts.topic, kind: 'album-mismatch', detail: `${card.rg} ${id}` });
  }
  return null;
}

// One object per group, in order: {} or any of { spotifyTrackId,
// spotifyAlbumId, coverUrl }. The cover is the card's own album's when there
// is one: a track id often points at a compilation's copy of the song, whose
// art is the compilation's. Else it is the track's.
export async function spotifyFields(groups, { musicbrainz, wikidata, spotify, listenbrainz, log = () => {}, ...ctx }) {
  const opts = { log, ...ctx };
  // One MusicBrainz request each, queued by the client's 1-per-second bucket.
  const fromMb = await Promise.all(groups.map((g) => spotifyLinksFor(musicbrainz, g, opts)));
  const cards = groups.map((g) => cardOf(g, ctx.year));
  const fromWd = await wikidataSpotify(wikidata, cards, opts);
  return Promise.all(cards.map(async (card, i) => {
    const wd = fromWd.get(card.rg) ?? {};
    const album = await ownAlbum(spotify, card, [wd.albumId, ...fromMb[i].albumIds], opts);
    let trackId = fromMb[i].trackId ?? wd.trackId ?? null;
    if (!trackId && !(album && ALBUM_KINDS.has(card.kind))) {
      trackId = await listenBrainzTrack({ listenbrainz, spotify }, card, opts);
    }
    const coverUrl = album?.cover ?? (trackId ? await coverFor(spotify, { kind: 'track', id: trackId }, opts) : null);
    return {
      ...(trackId && { spotifyTrackId: trackId }),
      ...(album && { spotifyAlbumId: album.id }),
      ...(coverUrl && { coverUrl }),
    };
  }));
}
