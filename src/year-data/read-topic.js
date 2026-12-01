// Reads one topic file (data/{year}/{topic}.json) as untrusted input:
// the build validates against backend/schema/topic.schema.json, and the
// client checks again because the text comes from third-party sources.
// Returns a clean copy (only known fields, each within the schema's limits,
// links on the trusted hosts only) or null when the file is not usable.
// A valid file comes out deep-equal to the one that went in.
import { TOPICS } from '../artifacts/copy.js';
import {
  ID, LIMITS, audio, country, date, fact, isRecord, list, matching, media, pick, reference, source, stamp, text,
} from './fields.js';
import { SPOTIFY_ID, spotifyCoverUrl, trustedUrl } from './trusted-url.js';

// The schema's cap; it also bounds the panel's DOM (one object each).
export const MAX_ARTIFACTS = 50;

const QUALITIES = new Set(['verified', 'single-source', 'partial', 'sample']);
const CONTENT_VERSION = /^[0-9a-f]{12}$/;
const MYSTERY_KINDS = new Set(['mystery', 'ufo']);

export function readArtifact(v) {
  if (!isRecord(v) || !matching(v.id, ID) || !TOPICS.includes(v.category) || !QUALITIES.has(v.quality)) return null;
  if (!text(v.title) || !text(v.summary, LIMITS.summary)) return null;
  return pick([
    ['id', v.id], ['category', v.category],
    // The movies pin's horror lead and the mystery pin's look.
    ['horror', v.category === 'movies' && v.horror === true ? true : null],
    ['kind', v.category === 'mystery' && MYSTERY_KINDS.has(v.kind) ? v.kind : null],
    ['title', v.title], ['summary', v.summary], ['quality', v.quality],
    ['date', date(v.date)], ['country', country(v.country)],
    ['facts', Array.isArray(v.facts) ? list(v.facts, LIMITS.facts, fact) : null],
    ['media', Array.isArray(v.media) ? list(v.media, LIMITS.media, media) : null],
    ['externalUrl', trustedUrl(v.externalUrl)],
    ['spotifyTrackId', v.category === 'music' ? matching(v.spotifyTrackId, SPOTIFY_ID) : null],
    // Cover art from Spotify's CDN and, with no track id, the album it
    // links to.
    ['spotifyAlbumId', v.category === 'music' ? matching(v.spotifyAlbumId, SPOTIFY_ID) : null],
    ['coverUrl', v.category === 'music' ? spotifyCoverUrl(v.coverUrl) : null],
    ['audio', v.audio === undefined ? null : audio(v.audio)],
    ['sources', Array.isArray(v.sources) ? list(v.sources, LIMITS.sources, source) : null],
  ]);
}

export function readTopicFile(data, year, topic) {
  if (!isRecord(data) || data.year !== Number(year) || data.topic !== topic || !TOPICS.includes(topic)) return null;
  if (!Array.isArray(data.artifacts) || data.artifacts.length > MAX_ARTIFACTS) return null;
  const artifacts = data.artifacts.map(readArtifact).filter(Boolean);
  if (data.artifacts.length && !artifacts.length) return null;
  return pick([
    ['schemaVersion', data.schemaVersion === 1 ? 1 : null],
    ['year', data.year], ['topic', data.topic],
    ['contentVersion', matching(data.contentVersion, CONTENT_VERSION)],
    ['generatedAt', stamp(data.generatedAt)],
    ['reference', data.reference === undefined ? null : reference(data.reference)],
    ['artifacts', artifacts],
  ]);
}
