// Applies the photo-year rule to the committed data without a rebuild: drops
// event pictures whose file name names a year outside the fact's
// year, updates contentVersion and index.json, and removes the manifest items
// of artifacts left with no picture (other stale items are mirror-media's job).
// Prints one line per dropped picture, then the media files no longer used
// (as "unused media/<year>/<file>") for `git rm`. Offline: no network.
// Usage: node tools/fix-photo-years.mjs [year ...]   (default: every year in data/)
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { contentVersionOf } from '../backend/schemas.js';
import { PHOTO_YEAR_TOPICS, dropWrongYearPhotos, pruneManifest } from './photo-year-rules.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const now = new Date().toISOString();
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const write = (file, value) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

function fixYear(year) {
  const dir = join(root, 'data', year);
  const index = readJson(join(dir, 'index.json'));
  let changed = false;
  const bare = new Set(); // artifacts that lost their last picture here
  for (const row of index.topics.filter((r) => PHOTO_YEAR_TOPICS.includes(r.topic))) {
    const file = join(dir, row.file);
    const { doc, dropped } = dropWrongYearPhotos(readJson(file));
    if (!dropped.length) continue;
    doc.artifacts.filter((a) => !a.media && dropped.some((d) => d.id === a.id)).forEach((a) => bare.add(a.id));
    dropped.forEach((d) => console.log(`dropped ${year} ${row.topic} ${d.id} ${d.file}`));
    doc.contentVersion = contentVersionOf(doc.artifacts);
    doc.generatedAt = now;
    write(file, doc);
    Object.assign(row, { contentVersion: doc.contentVersion, generatedAt: now });
    changed = true;
  }
  if (changed) {
    index.generatedAt = index.topics.map((t) => t.generatedAt).sort().at(-1);
    write(join(dir, 'index.json'), index);
  }

  const manifestFile = join(root, 'media', year, 'manifest.json');
  if (!bare.size || !existsSync(manifestFile)) return;
  const { manifest, removed } = pruneManifest(readJson(manifestFile), (id) => !bare.has(id));
  if (!removed.length) return;
  write(manifestFile, manifest);
  removed.forEach((f) => console.log(`unused media/${year}/${f}`));
}

const years = process.argv.slice(2).length
  ? process.argv.slice(2)
  : readdirSync(join(root, 'data')).filter((d) => /^\d{4}$/.test(d)).sort();
years.forEach(fixYear);
