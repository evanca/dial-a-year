// One MusicBrainz request per music card: the release group's releases with
// their recordings and URL relations, read by spotify-match.js for a
// Spotify track id and for the album links on the group's
// releases. It goes through the shared MusicBrainz client, so the
// 1-per-second limit and the User-Agent hold. A failure only leaves the
// card without an id; it never fails the topic.
import { optional } from './optional.js';
import { albumIdOf, matchTrack } from './spotify-match.js';

const API = 'https://musicbrainz.org/ws/2/release';
// One page; recordings repeat across a group's releases, so 50 is plenty.
export const RELEASES = 50;

const text = (maxLength) => ({ type: 'string', maxLength });
const relations = {
  type: 'array',
  maxItems: 500,
  items: { type: 'object', properties: { type: text(200), url: { type: 'object', properties: { resource: text(2000) } } } },
};
export const releasesSchema = {
  type: 'object',
  required: ['releases'],
  properties: {
    releases: {
      type: 'array',
      maxItems: 100,
      items: {
        type: 'object',
        properties: {
          id: text(36),
          relations,
          media: {
            type: 'array',
            maxItems: 100,
            items: {
              type: 'object',
              properties: {
                'track-count': { type: 'integer', minimum: 0, maximum: 1000 },
                tracks: {
                  type: 'array',
                  maxItems: 1000,
                  items: {
                    type: 'object',
                    properties: {
                      title: text(1000),
                      recording: {
                        type: 'object',
                        properties: { id: text(36), title: text(1000), disambiguation: text(1000), relations },
                      },
                    },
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

export const releasesUrl = (rg) => `${API}?${new URLSearchParams({
  'release-group': rg, inc: 'recordings url-rels recording-level-rels', limit: String(RELEASES), fmt: 'json',
})}`;

// The Spotify album ids MusicBrainz links to the group's own releases
// (release-level `open.spotify.com/album/` links), most-linked first, a tie
// in id order so a rebuild is stable. They are only candidates: the build
// keeps one only when oEmbed's title is the card's (spotify-ids.js).
export function albumCandidates(releases = []) {
  const counts = new Map();
  for (const release of releases) {
    for (const id of new Set((release.relations ?? []).map((r) => albumIdOf(r?.url?.resource)).filter(Boolean))) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  return [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([id]) => id);
}

// The Spotify links for one release group ({ id, title }): { trackId,
// albumIds }, with no id when the call fails.
export async function spotifyLinksFor(musicbrainz, group, { log = () => {}, ...ctx }) {
  const request = musicbrainz.request({ url: releasesUrl(group.id), schema: releasesSchema, ...ctx })
    .then(({ data }) => ({ trackId: matchTrack(group, data.releases), albumIds: albumCandidates(data.releases) }));
  return optional(request, { trackId: null, albumIds: [] }, { log, source: 'musicbrainz', ...ctx, what: 'spotify links' });
}
