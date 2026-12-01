// Spotify track ids by name, with no key: ListenBrainz labs'
// `spotify-id-from-metadata` (labs.api.listenbrainz.org, MetaBrainz) maps
// an artist and a track name to the Spotify tracks of that artist with that
// name. It is fuzzy and lists every copy it knows, live takes and other
// versions included, so an id is kept only when Spotify's own title for it
// (oEmbed) is the card's song (spotify-title.js): the first such id in
// ListenBrainz's order, among the first few. One call per card that has no
// track id yet, through the shared fetch core (`listenbrainz` client: 1 a
// second, Retry-After honoured, cached). A failure only leaves the card
// without an id; it never fails the topic.
import { optional } from './optional.js';
import { oembedFor } from './spotify-cover.js';
import { SPOTIFY_ID } from './spotify-match.js';
import { sameTitle, songOf, titleKey } from './spotify-title.js';

export const LABS = 'https://labs.api.listenbrainz.org/spotify-id-from-metadata/json';
// oEmbed checks per card: ListenBrainz's first ids are the likeliest.
export const CHECKS = 5;

export const labsSchema = {
  type: 'array',
  maxItems: 10,
  items: {
    type: 'object',
    properties: {
      spotify_track_ids: { type: 'array', maxItems: 1000, items: { type: 'string', maxLength: 100 } },
    },
  },
};

export const labsUrl = ({ artist, release, track }) => `${LABS}?${new URLSearchParams({
  artist_name: artist, release_name: release, track_name: track,
})}`;

// The song to look up for a card ({ title, artists, kind }), or null: a
// single's A-side, an album's title track. A self-titled album ("Slipknot"
// by Slipknot) names no song.
export function lookupOf(card) {
  const artist = card.artists?.[0];
  const track = songOf(card.title);
  if (!artist || !titleKey(track)) return null;
  if (card.kind !== 'Single' && titleKey(track) === titleKey(artist)) return null;
  return { artist, release: card.title, track };
}

// The credited name, then its leading name when it adds a band or guests
// ("Glenn Miller and His Orchestra", "Hank Williams with His Drifting
// Cowboys", "Shakira feat. Freshlyground"): ListenBrainz knows the plain one.
export const artistNames = (artist) => {
  const lead = artist.split(/\s+(?:and|with|feat\.?|featuring|&|\+)\s+|,\s*/i)[0].trim();
  return lead && lead !== artist ? [artist, lead] : [artist];
};

async function idsFor(listenbrainz, lookup, { log, ...ctx }) {
  return optional(
    listenbrainz.request({ url: labsUrl(lookup), schema: labsSchema, ...ctx })
      .then(({ data }) => [...new Set(data.flatMap((r) => r.spotify_track_ids ?? []))].filter((id) => SPOTIFY_ID.test(id))),
    [], { log, source: 'listenbrainz', ...ctx, what: 'spotify ids' },
  );
}

// The Spotify track id for one card, or null.
export async function listenBrainzTrack({ listenbrainz, spotify }, card, { log = () => {}, ...ctx }) {
  const lookup = lookupOf(card);
  if (!listenbrainz || !spotify || !lookup) return null;
  let asked = false;
  for (const artist of artistNames(lookup.artist)) {
    const ids = await idsFor(listenbrainz, { ...lookup, artist }, { log, ...ctx });
    asked ||= ids.length > 0;
    for (const id of ids.slice(0, CHECKS)) {
      const embed = await oembedFor(spotify, { kind: 'track', id }, { log, ...ctx });
      if (embed && sameTitle(lookup.track, embed.title)) return id;
    }
  }
  if (asked) log({ source: 'listenbrainz', ...ctx, kind: 'no-match', detail: card.rg });
  return null;
}
