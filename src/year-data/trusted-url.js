// Which links from the year files may reach the page ("Safe
// third-party URLs"). The data build pulls from its sources
// (backend/sources/); a URL in a data file is kept only when it is https and
// its host is one of those sources. Anything else (javascript:, data:,
// http:, an unknown host) is dropped at load, before any renderer sees it.
// Images never load from these hosts: the panel shows only mirrored files
// from /media/ (src/artifacts/media.js). The outside images are Spotify
// cover art, checked by spotifyCoverUrl() below, and TMDB film
// posters, checked by tmdbPosterUrl(); the CSP's img-src is 'self' plus
// https://i.scdn.co and https://image.tmdb.org.
// A new source in the build adds its host here, with a test.

export const DATA_HOSTS = new Set([
  'en.wikipedia.org',
  'www.wikidata.org',
  'commons.wikimedia.org',
  'upload.wikimedia.org',
  'thumb.wikimedia.org',
  'musicbrainz.org',
  'www.themoviedb.org',
  'image.tmdb.org',
  'www.loc.gov',
  'chroniclingamerica.loc.gov',
  'data.bls.gov',
  'www.bls.gov',
  'github.com',
]);

export const MAX_URL_LENGTH = 2000;

// The one frame the page may load: Spotify's embed player, built here
// from a checked track id, never from a URL in the data. open.spotify.com is
// not a data host, so a data link to it is still dropped. The CSP allows
// frame-src for this origin only (tools/build-site.mjs).
export const SPOTIFY_EMBED_ORIGIN = 'https://open.spotify.com';
export const SPOTIFY_ID = /^[0-9A-Za-z]{22}$/;

// The embed URL for a 22-character base62 track (or album) id, or null.
export function spotifyEmbedUrl(id, kind = 'track') {
  return ['track', 'album'].includes(kind) && typeof id === 'string' && SPOTIFY_ID.test(id)
    ? `${SPOTIFY_EMBED_ORIGIN}/embed/${kind}/${id}` : null;
}

// Spotify cover art on music cards: the build stores oEmbed's
// thumbnail as https://i.scdn.co/image/<40 hex>; anything else is dropped.
// It is shown from Spotify's CDN as served, and links to the Spotify page
// built here from a checked id, never from a URL in the data.
export const SPOTIFY_COVER_ORIGIN = 'https://i.scdn.co';
export const SPOTIFY_COVER = /^https:\/\/i\.scdn\.co\/image\/[0-9a-f]{40}$/;

export const spotifyCoverUrl = (url) => (typeof url === 'string' && SPOTIFY_COVER.test(url) ? url : null);

// The open.spotify.com page for a track or album id, or null.
export function spotifyPageUrl(kind, id) {
  return ['track', 'album'].includes(kind) && typeof id === 'string' && SPOTIFY_ID.test(id) ? `${SPOTIFY_EMBED_ORIGIN}/${kind}/${id}` : null;
}

// Film posters on movie cards: shown from TMDB's image server as the data
// stores them (never mirrored), one size (w500), jpg or png; anything else
// is dropped. The CSP's img-src allows this origin for them.
export const TMDB_POSTER_ORIGIN = 'https://image.tmdb.org';
export const TMDB_POSTER = /^https:\/\/image\.tmdb\.org\/t\/p\/w500\/[A-Za-z0-9_-]{10,40}\.(?:jpg|png)$/;

export const tmdbPosterUrl = (url) => (typeof url === 'string' && TMDB_POSTER.test(url) ? url : null);

// The URL as given, or null when it may not be used.
export function trustedUrl(url) {
  if (typeof url !== 'string' || url.length > MAX_URL_LENGTH) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return null;
    return DATA_HOSTS.has(parsed.hostname) ? url : null;
  } catch {
    return null;
  }
}
