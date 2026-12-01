// Cover art for music cards, without a Spotify key: Spotify's public
// oEmbed endpoint answers a track or album page with a `thumbnail_url`. One
// call per id, at build time, through the shared fetch core (rate limit,
// Retry-After, cache), so the browser still reads only static files and
// never calls oEmbed. The image is not mirrored: the card stores Spotify's
// CDN address and the browser shows it from there, unmodified, linked to
// the Spotify page (assets/licenses.md, "Spotify cover art").
import { optional } from './optional.js';
import { SPOTIFY_ID } from './spotify-match.js';

export const OEMBED = 'https://open.spotify.com/oembed';
export const PAGE = 'https://open.spotify.com';

// oEmbed names one of Spotify's image CDN hosts; the same image id is served
// by i.scdn.co, the one host the CSP allows, so a rebuild does not churn
// when Spotify rotates its CDN name.
const IMAGE_HOSTS = new Set(['i.scdn.co', 'image-cdn-fa.spotifycdn.com', 'image-cdn-ak.spotifycdn.com']);
const IMAGE_PATH = /^\/image\/([0-9a-f]{40})$/;
export const COVER_URL = /^https:\/\/i\.scdn\.co\/image\/[0-9a-f]{40}$/;

export const oembedSchema = {
  type: 'object',
  properties: {
    // A string or null (oEmbed allows none); coverUrlOf checks it.
    thumbnail_url: { maxLength: 2000 },
    title: { type: 'string', maxLength: 2000 },
  },
};

// The Spotify page for a track or album id: what the cover links to.
export const spotifyPage = (kind, id) => `${PAGE}/${kind}/${id}`;

export const oembedUrl = (kind, id) => `${OEMBED}?${new URLSearchParams({ url: spotifyPage(kind, id) })}`;

// The cover address as stored (https://i.scdn.co/image/<40 hex>), or null
// for anything else: another host, http, a query, credentials, a path.
export function coverUrlOf(url) {
  if (typeof url !== 'string' || !URL.canParse(url)) return null;
  const u = new URL(url);
  if (u.protocol !== 'https:' || u.username || u.password || u.search || u.hash || u.port) return null;
  if (!IMAGE_HOSTS.has(u.hostname)) return null;
  const hex = IMAGE_PATH.exec(u.pathname)?.[1];
  return hex ? `https://i.scdn.co/image/${hex}` : null;
}

// oEmbed's answer for one track or album id: { title, cover } (either may
// be null), or null when the call fails. The title lets the build check that
// an id names the card's own song or album (spotify-title.js). A failed call
// or a bad thumbnail only leaves fields out; it never fails the topic.
export async function oembedFor(spotify, { kind, id }, { log = () => {}, ...ctx }) {
  if (!spotify || !SPOTIFY_ID.test(id ?? '') || !['track', 'album'].includes(kind)) return null;
  const request = spotify.request({ url: oembedUrl(kind, id), schema: oembedSchema, ...ctx }).then(({ data }) => {
    const cover = coverUrlOf(data.thumbnail_url);
    if (!cover && data.thumbnail_url) log({ source: 'spotify', ...ctx, kind: 'bad-cover', detail: `${kind} ${id}` });
    return { title: typeof data.title === 'string' ? data.title : null, cover };
  });
  return optional(request, null, { log, source: 'spotify', ...ctx, what: 'cover' });
}

// The cover for one track or album id, or null.
export const coverFor = async (spotify, ref, ctx) => (await oembedFor(spotify, ref, ctx))?.cover ?? null;
