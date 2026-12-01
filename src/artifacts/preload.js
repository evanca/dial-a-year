// Preloads the images the panel will show for a topic, into the browser HTTP
// cache, so the first open has no visible load. Uses the same source as the
// panel (imageFor for mirrored files and TMDB posters; coverOf for Spotify
// cover art on music cards), so nothing is missed and nothing phantom-fetched.
//
// Called once per topic per visit from board.js, once the board has settled:
// every pin has its data and none is still loading, so up to 20 requests per
// topic never compete with the pins' own data. Not called on hover.
//
// Save-Data / reduced-data: skipped when navigator.connection.saveData.
// Cancelled when the board unmounts: the signal is checked before each
// Image() creation; already-started loads cannot be cancelled (browser has
// no cancel API for Image()), but the cap and the signal check bound the work.
// TMDB poster and Spotify cover CSP: img-src already allows both CDN origins
// (tools/build-site.mjs); do not add new CSP entries here.
import { imageFor } from './media.js';
import { coverOf } from './cover.js';

// At most this many images are preloaded per topic call. Each artifact
// contributes at most one URL (either a Spotify cover or an imageFor result).
const MAX_PER_CALL = 20;

// `artifacts`: the topic's artifact array.
// `items`: the manifest result from createMediaIndex (artifact id → { file }).
// `year`: the board year (number or string).
// `base`: the media base path forwarded to imageFor (default '/media/').
// `signal`: an AbortSignal tied to the board's lifetime.
export function preloadTopicImages(artifacts, items, year, { base = '/media/', signal } = {}) {
  if (!Array.isArray(artifacts) || !items || typeof items !== 'object') return;
  if (globalThis.navigator?.connection?.saveData) return;
  if (signal?.aborted) return;

  // Image() is a browser API; guard so callers in test/SSR environments are safe.
  const Img = globalThis.Image;
  if (!Img) return;

  let count = 0;
  for (const artifact of artifacts) {
    if (count >= MAX_PER_CALL || signal?.aborted) break;

    // 1. Spotify cover art on music cards (category 'music'). referrerpolicy
    //    matches the <img> in cover.js ('no-referrer').
    const cover = coverOf(artifact);
    if (cover?.src) {
      const img = new Img();
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer';
      img.src = cover.src;
      count++;
      continue; // music cards show the cover, not a mirrored image; skip imageFor
    }

    // 2. Mirrored file from /media/ or TMDB poster (movies: imageFor returns
    //    the poster URL; others: returns the manifest path).
    const image = imageFor(artifact, items, year, base);
    if (image?.src) {
      const img = new Img();
      img.decoding = 'async';
      img.src = image.src;
      count++;
    }
  }
}
