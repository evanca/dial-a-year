// Builds the deployable site into dist/: only the folders the game serves,
// the game page at the root (tools/site-root.mjs), a redirect page at its
// old address, and Cloudflare Pages' _headers. Code, styles and fonts go
// under a build-hash directory and are cached for a year
// (tools/hashed-assets.mjs). The CSP allows inline
// scripts only by hash, computed here from the copied HTML, so an edit to an
// import map can never silently break the page. Inline event handlers are
// not allowed at all; the page loads nothing from outside the site except
// the Spotify player frame, after a click (frame-src), and Spotify
// cover art on music cards (img-src https://i.scdn.co). Run from the
// command line, it then fails if an API key is in the output (key-scan.mjs).
// Usage: node tools/build-site.mjs [outDir]
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SPOTIFY_COVER_ORIGIN, SPOTIFY_EMBED_ORIGIN, TMDB_POSTER_ORIGIN } from '../src/year-data/trusted-url.js';
import { HOME, OLD_HOME, PAGE_DIR, oldHomePage, rootPage } from './site-root.mjs';
import { withModulePreload } from './preload-links.mjs';
import { CODE, IMMUTABLE, VERSION_DIR, assetHash, copyFiles } from './hashed-assets.mjs';
import { BUNDLER, bundleCode, bundleEntries, bundleStyles } from './bundle.mjs';
import { assertNoKeys } from './key-scan.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Everything the site serves. Tests, docs, tools and design files stay out.
// data/ and media/ are the year files and mirrored images;
// public/assets/credits/ holds the TMDB logo the Credits section shows.
export const SERVED = ['src', 'vendor', PAGE_DIR, 'data', 'media', 'public/assets/audio', 'public/assets/fonts', 'public/assets/credits', 'public/assets/icons'];
// The folders with the game's code, styles and fonts: served from
// /_v/<hash>/ and cached for a year (tools/hashed-assets.mjs). Year data,
// images, audio and the TMDB logo keep their address and short cache.
export const HASHED = ['src', 'vendor', PAGE_DIR, 'public/assets/fonts'];
const SOURCE_PAGE = `${PAGE_DIR}/index.html`;
export { HOME, OLD_HOME };

const sha256 = (text) => `'sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}'`;

// Hashes for inline <script> bodies.
export function inlineHashes(html) {
  const scripts = [...html.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  return scripts.map(sha256);
}

// on*="…" handler attributes. The CSP blocks them, so the build refuses them.
export function inlineHandlers(html) {
  return [...html.matchAll(/<[^>]*\son[a-z]+\s*=/gi)].map((m) => m[0]);
}

export function contentSecurityPolicy(scripts) {
  return [
    "default-src 'self'",
    `script-src ${["'self'", ...new Set(scripts)].join(' ')}`,
    "style-src 'self'",
    "font-src 'self'",
    // Spotify cover art on music cards and TMDB film posters, each
    // shown from its own CDN.
    `img-src 'self' data: blob: ${SPOTIFY_COVER_ORIGIN} ${TMDB_POSTER_ORIGIN}`,
    "media-src 'self' blob:",
    "connect-src 'self'",
    "worker-src 'self'",
    // The one outside origin: Spotify's embed player on music cards,
    // loaded only after a click. Nothing else may be framed.
    `frame-src ${SPOTIFY_EMBED_ORIGIN}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

export const NOT_FOUND_PAGE = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex, nofollow"><title>Not found</title></head><body><p>Not found.</p></body></html>\n';

export const ROBOTS_TXT = 'User-agent: *\nDisallow: /\n';

export const SHORT_CACHE = 'public, max-age=300, stale-while-revalidate=86400';

// Audio keeps its file names (the code loads fixed paths), so it gets a day
// of cache, not an immutable one. shortcut: a sound replaced in place under
// the same name can play stale for up to a day, plus one more play while it
// refreshes in the background; rename the file to show it at once.
export const AUDIO_CACHE = 'public, max-age=86400, stale-while-revalidate=86400';

export function headersFile(csp) {
  return [
    '/*',
    `  Content-Security-Policy: ${csp}`,
    '  Strict-Transport-Security: max-age=31536000; includeSubDomains',
    '  X-Content-Type-Options: nosniff',
    '  Referrer-Policy: strict-origin-when-cross-origin',
    '  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()',
    '  Cross-Origin-Opener-Policy: same-origin',
    // Hidden from search engines at launch;
    '  X-Robots-Tag: noindex, nofollow',
    // Year files: a short cache, then a cheap revalidation. The client asks
    // for topic files with ?v=<contentVersion>, so a rebuilt topic is a new
    // URL at once; index.json is always revalidated (fetch-year.js).
    // media/ gets the same short cache: each year's manifest.json changes
    // with a re-mirror, and Pages joins the values of two matching rules,
    // so images and manifest share one rule; images revalidate cheaply.
    '/data/*',
    `  Cache-Control: ${SHORT_CACHE}`,
    '/media/*',
    `  Cache-Control: ${SHORT_CACHE}`,
    '/public/assets/audio/*',
    `  Cache-Control: ${AUDIO_CACHE}`,
    // Code, styles and fonts: the path holds the build hash, so a file
    // under it never changes and browsers need not revalidate it.
    // index.html keeps the host's default, revalidated on every visit, so a
    // new build's hash is picked up at once.
    `/${VERSION_DIR}/*`,
    `  Cache-Control: ${IMMUTABLE}`,
    '',
  ].join('\n');
}

function htmlFiles(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.html'))
    .map((e) => join(e.parentPath, e.name));
}

export async function buildSite(out = join(root, 'dist')) {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const hash = assetHash(root, HASHED, (path) => path === SOURCE_PAGE, `${BUNDLER}\0${readFileSync(join(root, 'tools/bundle.mjs'))}`);
  const assets = `${VERSION_DIR}/${hash}`;
  for (const path of SERVED) {
    if (!HASHED.includes(path)) {
      cpSync(join(root, path), join(out, path), { recursive: true });
      continue;
    }
    copyFiles(join(root, path), join(out, assets, path), (file) => `${path}/${file}` !== SOURCE_PAGE);
    // Non-code files also stay at their old address, for absolute links.
    copyFiles(join(root, path), join(out, path), (file) => !CODE.test(file));
  }
  // The game at `/`, its files under /_v/<hash>/, its startup code and
  // styles bundled (tools/bundle.mjs) and its static module graph preloaded
  // (tools/preload-links.mjs); the old address keeps a page that sends links
  // on there.
  const source = readFileSync(join(root, SOURCE_PAGE), 'utf8');
  const page = rootPage(source, `./${assets}/`);
  await bundleCode(out, assets, bundleEntries(page, assets), page);
  writeFileSync(join(out, 'index.html'), withModulePreload(bundleStyles(out, assets, page), out));
  writeFileSync(join(out, SOURCE_PAGE), oldHomePage(`/${assets}/`));

  const hashes = [];
  for (const file of htmlFiles(out)) {
    const html = readFileSync(file, 'utf8');
    const handlers = inlineHandlers(html);
    if (handlers.length) throw new Error(`${file}: inline event handler ${handlers[0]}; use an external script`);
    hashes.push(...inlineHashes(html));
  }
  // Without a top-level 404.html, Cloudflare Pages answers every unknown
  // address with index.html and 200: a missing year file then looks
  // like a page and is cached as one. This makes it a real 404.
  writeFileSync(join(out, '404.html'), NOT_FOUND_PAGE);
  writeFileSync(join(out, 'robots.txt'), ROBOTS_TXT);
  writeFileSync(join(out, '_headers'), headersFile(contentSecurityPolicy(hashes)));
  return out;
}

// The command line build ends with the key scan (tools/key-scan.mjs): a key
// in the output deletes it and fails the build, so it cannot be deployed.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = await buildSite(process.argv[2] ? resolve(process.argv[2]) : undefined);
  try {
    assertNoKeys(out);
  } catch (err) {
    rmSync(out, { recursive: true, force: true });
    console.error(`${err.message}\nbuild-site: ${out} deleted; nothing to deploy`);
    process.exit(1);
  }
  console.log(`site built in ${out}; no API keys found`);
}
