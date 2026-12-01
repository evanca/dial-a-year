// Records in data/{year}/index.json whether media/{year}/manifest.json exists
// (`images`), so the client skips the manifest request for a year without
// images instead of logging an expected 404. tools/mirror-media.mjs calls this
// after each year; run it alone to bring the flags in line with media/.
// Usage: node tools/media-flag.mjs   (every year in data/)
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Returns true when the index changed.
export function recordImages(year, base = root) {
  const file = join(base, 'data', String(year), 'index.json');
  const index = JSON.parse(readFileSync(file, 'utf8'));
  const images = existsSync(join(base, 'media', String(year), 'manifest.json'));
  if (index.images === images) return false;
  writeFileSync(file, `${JSON.stringify({ ...index, images }, null, 2)}\n`);
  return true;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const years = readdirSync(join(root, 'data')).filter((d) => /^\d{4}$/.test(d)).sort();
  const changed = years.filter((year) => recordImages(year));
  console.log(`index.json images: ${changed.length} of ${years.length} years updated`);
}
