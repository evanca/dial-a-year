// Puts the current TMDB notice (`NOTICE` in backend/sources/tmdb.js) into the
// committed data/<year>/movies.json files without calling TMDB: every source
// `license` that holds the old notice gets the new one. Because the artifacts
// change, the file's contentVersion and generatedAt and its row in index.json
// are updated too, as a rebuild would (backend/check.js requires them to match).
// Nothing else in either file changes. Offline: no network.
// Usage: node tools/refresh-notice.mjs [year ...]   (default: every year in data/)
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { contentVersionOf } from '../backend/schemas.js';
import { NOTICE } from '../backend/sources/tmdb.js';

export const OLD_NOTICE = 'This product uses the TMDB API but is not endorsed or certified by TMDB.';

const serialize = (value) => `${JSON.stringify(value, null, 2)}\n`;

// Replaces the old notice in every `license` field below `node`; returns the count.
function replaceNotice(node) {
  if (Array.isArray(node)) return node.reduce((n, item) => n + replaceNotice(item), 0);
  if (!node || typeof node !== 'object') return 0;
  let count = 0;
  for (const [key, value] of Object.entries(node)) {
    if (key === 'license' && value === OLD_NOTICE) {
      node[key] = NOTICE;
      count += 1;
    } else {
      count += replaceNotice(value);
    }
  }
  return count;
}

// The new movies.json and index.json texts for one year, or null when the year
// has nothing to replace. Throws when a file would not round-trip unchanged,
// so the rewrite can never alter anything but the notice and its versions.
export function refreshYear(moviesText, indexText, now) {
  const doc = JSON.parse(moviesText);
  const index = JSON.parse(indexText);
  if (serialize(doc) !== moviesText || serialize(index) !== indexText) {
    throw new Error('refresh-notice: a file is not in the data build format');
  }
  const replaced = replaceNotice(doc.artifacts);
  if (!replaced) return null;
  const row = index.topics.find((t) => t.topic === 'movies');
  if (!row) throw new Error('refresh-notice: index.json has no movies row');
  doc.contentVersion = contentVersionOf(doc.artifacts);
  doc.generatedAt = now;
  Object.assign(row, { contentVersion: doc.contentVersion, generatedAt: now });
  index.generatedAt = index.topics.map((t) => t.generatedAt).sort().at(-1);
  return { movies: serialize(doc), index: serialize(index), replaced };
}

function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const now = new Date().toISOString();
  const args = process.argv.slice(2);
  const years = args.length ? args : readdirSync(join(root, 'data')).filter((d) => /^\d{4}$/.test(d)).sort();
  for (const year of years) {
    const moviesFile = join(root, 'data', year, 'movies.json');
    const indexFile = join(root, 'data', year, 'index.json');
    if (!existsSync(moviesFile)) continue;
    const result = refreshYear(readFileSync(moviesFile, 'utf8'), readFileSync(indexFile, 'utf8'), now);
    if (!result) continue;
    writeFileSync(moviesFile, result.movies);
    writeFileSync(indexFile, result.index);
    console.log(`${year}: ${result.replaced} notice(s) replaced`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
