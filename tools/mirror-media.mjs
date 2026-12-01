// Copies the cleared images the data references to media/{year}/ and writes
// media/{year}/manifest.json. The panel only loads
// images from there, so the site's CSP stays img-src 'self'. Cached: an
// image whose source URL has not changed is not downloaded again. Files for
// artifacts that no longer have a cleared image are removed. Each year's
// data/{year}/index.json then records `images` (tools/media-flag.mjs).
// Usage: node tools/mirror-media.mjs [year ...]   (default: every year in data/)
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { recordImages } from './media-flag.mjs';
import { DOWNLOAD_TIMEOUT_MS, planFor, readCapped, sniff } from './media-rules.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const USER_AGENT = 'DialAYear/1.0 (https://github.com/evanca/dial-a-year; build-time image mirror)';
const PAUSE_MS = 1000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// One image at a time, each with a deadline and a byte cap.
// Rate-limited (429): wait as asked (or 5 s, 10 s, 20 s) and try again.
async function download(url, tries = 4) {
  const response = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT }, redirect: 'follow', signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
  });
  if (response.status === 429 && tries > 1) {
    const wait = Number(response.headers.get('retry-after')) * 1000 || 5000 * 2 ** (4 - tries);
    await sleep(Math.min(wait, 30_000));
    return download(url, tries - 1);
  }
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const bytes = await readCapped(response);
  const ext = sniff(bytes);
  if (!ext) throw new Error('not a JPEG, PNG or WebP');
  return { bytes, ext };
}

function readJson(file, fallback) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

async function mirrorYear(year) {
  const dataDir = join(root, 'data', String(year));
  const outDir = join(root, 'media', String(year));
  const manifestFile = join(outDir, 'manifest.json');
  const old = readJson(manifestFile, { items: {} }).items ?? {};
  const items = {};
  let fetched = 0;
  let failed = 0;

  const topics = readdirSync(dataDir).filter((f) => f.endsWith('.json') && f !== 'index.json').sort();
  for (const file of topics) {
    for (const entry of planFor(readJson(join(dataDir, file), {}))) {
      const cached = old[entry.id];
      if (cached?.from === entry.from && existsSync(join(outDir, cached.file))) {
        items[entry.id] = cached;
        continue;
      }
      let result = null;
      for (const url of entry.urls) {
        try {
          result = await download(url);
          break;
        } catch (err) {
          console.warn(`${year} ${entry.id}: ${url}: ${err.message}`);
        } finally {
          await sleep(PAUSE_MS);
        }
      }
      if (!result) {
        failed += 1;
        continue;
      }
      mkdirSync(outDir, { recursive: true });
      const name = `${entry.id}.${result.ext}`;
      writeFileSync(join(outDir, name), result.bytes);
      items[entry.id] = { file: name, from: entry.from, credit: entry.credit, license: entry.license, page: entry.page };
      fetched += 1;
    }
  }

  if (!Object.keys(items).length) {
    if (existsSync(outDir)) rmSync(outDir, { recursive: true });
    console.log(`media/${year}: no cleared images`);
    return failed;
  }
  const keep = new Set([...Object.values(items).map((i) => i.file), 'manifest.json']);
  for (const file of readdirSync(outDir)) if (!keep.has(file)) rmSync(join(outDir, file));
  const sorted = Object.fromEntries(Object.entries(items).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(manifestFile, `${JSON.stringify({ year: Number(year), items: sorted }, null, 2)}\n`);
  console.log(`media/${year}: ${Object.keys(items).length} images (${fetched} downloaded, ${failed} failed)`);
  return failed;
}

const years = process.argv.slice(2).length
  ? process.argv.slice(2)
  : readdirSync(join(root, 'data')).filter((d) => /^\d{4}$/.test(d)).sort();
let failures = 0;
for (const year of years) {
  failures += await mirrorYear(year);
  recordImages(year, root); // index.json `images`: whether the manifest exists
}
process.exit(failures ? 1 : 0);
