// Reads one year's index.json: which topic files exist and which topics are missing or failed.
// The data comes from the build, but it is still checked: only known topics,
// only the file name the build writes, short reasons. Returns null when the
// file is not this year's index.
import { TOPICS } from '../artifacts/copy.js';

const GAP = new Set(['missing', 'failed']);
const VERSION = /^[a-z0-9]{1,40}$/;
const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : null);

export function readIndex(doc, year) {
  if (!doc || doc.year !== Number(year) || !Array.isArray(doc.topics)) return null;
  const seen = new Set();
  const topics = [];
  for (const row of doc.topics) {
    if (!TOPICS.includes(row?.topic) || seen.has(row.topic) || row.file !== `${row.topic}.json`) continue;
    seen.add(row.topic);
    topics.push({
      topic: row.topic,
      version: VERSION.test(row.contentVersion ?? '') ? row.contentVersion : null,
      generatedAt: text(row.generatedAt, 40),
      count: Number.isInteger(row.count) ? row.count : null,
    });
  }
  const unavailable = [];
  for (const row of Array.isArray(doc.unavailable) ? doc.unavailable : []) {
    if (!TOPICS.includes(row?.topic) || seen.has(row.topic) || !GAP.has(row.status)) continue;
    seen.add(row.topic);
    unavailable.push({ topic: row.topic, status: row.status, reason: text(row.reason, 120) });
  }
  // A topic the index does not mention at all is honestly missing.
  for (const topic of TOPICS) if (!seen.has(topic)) unavailable.push({ topic, status: 'missing', reason: null });
  // `theme` ("1980s") picks the board's skin.
  // `images` says whether media/{year}/manifest.json exists; null when unknown.
  const images = typeof doc.images === 'boolean' ? doc.images : null;
  return { year: Number(year), theme: text(doc.theme, 12), generatedAt: text(doc.generatedAt, 40), images, topics, unavailable };
}
