// Pure rules for tools/fix-photo-years.mjs: drop committed pictures whose
// stored file name dates them outside the fact's year.
// The data stores no Commons date, so only the file name is read.
// No I/O here, so every rule is unit-tested.
import { photoVerdict } from '../backend/sources/wiki/photo-year.js';

// Topics whose pictures show the year's own fact. People are left alone: a
// portrait of someone who died that year is rightly from earlier in their life.
// The mystery topic was built after the rule, live, with Commons dates.
export const PHOTO_YEAR_TOPICS = ['events'];

// File names whose year is a name, not a date (checked by hand).
export const KEEP = new Set([
  'File:1984_first_edition_cover.jpg', // Nineteen Eighty-Four, published 1949
]);

const fileOf = (media) => {
  const title = media?.source?.title ?? '';
  try {
    return decodeURIComponent(title);
  } catch {
    return title;
  }
};

// The topic file without out-of-year pictures, and what was dropped.
export function dropWrongYearPhotos(doc) {
  const dropped = [];
  if (!PHOTO_YEAR_TOPICS.includes(doc.topic)) return { doc, dropped };
  const artifacts = doc.artifacts.map((artifact) => {
    if (!artifact.media?.length) return artifact;
    const keep = artifact.media.filter((m) => {
      const out = !KEEP.has(fileOf(m)) && photoVerdict(doc.year, { file: fileOf(m) }) === 'out';
      if (out) dropped.push({ id: artifact.id, file: fileOf(m) });
      return !out;
    });
    if (keep.length === artifact.media.length) return artifact;
    if (!keep.length) {
      const { media, ...rest } = artifact;
      return rest;
    }
    // Keep the key order the build writes: media sits before externalUrl.
    return Object.fromEntries(Object.entries(artifact).map(([k, v]) => [k, k === 'media' ? keep : v]));
  });
  return { doc: { ...doc, artifacts }, dropped };
}

// The manifest with only the items `keep(id)` accepts, and the files of the rest.
export function pruneManifest(manifest, keep) {
  const removed = [];
  const items = {};
  for (const [id, item] of Object.entries(manifest.items ?? {})) {
    if (keep(id)) items[id] = item;
    else removed.push(item.file);
  }
  return { manifest: { ...manifest, items }, removed };
}
