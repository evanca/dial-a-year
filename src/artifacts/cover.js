// Spotify cover art on music cards. The build stores the cover's
// address on Spotify's CDN (oEmbed's thumbnail, never mirrored); here it is
// checked again (https://i.scdn.co/image/<40 hex>, trusted-url.js) and shown
// as Spotify serves it, following Spotify's Design Guidelines
// (assets/licenses.md, "Spotify cover art"): whole and square, never
// cropped, filtered or covered; corners rounded 4px; and the cover links to the track's (or album's)
// Spotify page. A card with no checked cover keeps its drawn art. Pure
// trees: the title only reaches an attribute, never markup.
import { spotifyCoverUrl, spotifyPageUrl } from '../year-data/trusted-url.js';
import { COPY } from './copy.js';

// { src, href } for a music artifact with a checked cover and a page to
// link it to (its album's, else its track's), or null.
export function coverOf(artifact) {
  if (artifact?.category !== 'music') return null;
  const src = spotifyCoverUrl(artifact.coverUrl);
  // An album id is stored only when the cover is that album's; then the
  // cover links to the album, else to the track.
  const href = spotifyPageUrl('album', artifact.spotifyAlbumId) ?? spotifyPageUrl('track', artifact.spotifyTrackId);
  return src && href ? { src, href } : null;
}

// The cover, placed by each object's own design: `art`, linked to its
// Spotify page. No Spotify logo here: it belongs to the embedded player only
// (owner decision, 2026-11-19). Null without a cover. `link: false` is for
// an object that is itself a button (a collage cell): no link may sit in
// it, and choosing it shows the linked cover on the hero.
export function coverParts(artifact, { eager = false, link = true } = {}) {
  const cover = coverOf(artifact);
  if (!cover) return null;
  const img = ['img', {
    src: cover.src, alt: '', width: '300', height: '300', decoding: 'async',
    loading: eager ? 'eager' : 'lazy', referrerpolicy: 'no-referrer',
  }];
  return {
    art: link
      ? ['a', {
        className: 'spotify-art', href: cover.href, target: '_blank', rel: 'noopener noreferrer',
        'aria-label': COPY.coverLink(artifact.title),
      }, img]
      : ['span', { className: 'spotify-art' }, img],
  };
}
