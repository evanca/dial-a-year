// Code, styles and fonts are served from the build-hash directory
// /_v/<hash>/ and cached as immutable for a year. A crawler follows every
// reference from the built pages through the module graph and the
// stylesheets and checks each lands on a deployed file under that directory.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SHORT_CACHE, buildSite } from '../../tools/build-site.mjs';
import { CODE, IMMUTABLE, assetHash, filesIn } from '../../tools/hashed-assets.mjs';
import { resolveSpecifier, staticImports } from '../../tools/module-graph.mjs';
import { importMap } from '../../tools/preload-links.mjs';

const SITE = 'https://site.invalid/';
const out = mkdtempSync(join(tmpdir(), 'site-ha-'));
test.after(() => rmSync(out, { recursive: true, force: true }));
await buildSite(out);
const hashes = readdirSync(join(out, '_v'));
const assets = `/_v/${hashes[0]}/`;
const html = readFileSync(join(out, 'index.html'), 'utf8');
const map = importMap(html);
const read = (path) => readFileSync(join(out, path), 'utf8');
const exists = (path) => existsSync(join(out, decodeURIComponent(path)));
const local = (ref) => !/^([a-z][a-z0-9+.-]*:|#|\/\/)/i.test(ref);
const at = (ref, base) => new URL(ref, new URL(base, SITE)).pathname;

// References a module makes beyond its static imports: import('…') and
// new URL('…', import.meta.url) (the year-data worker, art folders). In a
// bundle (tools/bundle.mjs) import.meta.url is the source module's address:
// new URL('…', new URL("/_v/<hash>/src/x.js", location.href).href).
function laterRefs(source, path) {
  const dynamic = [...source.matchAll(/\bimport\(\s*(['"])([^'"]+)\1\s*\)/g)].map((m) => m[2]);
  const urls = [
    ...[...source.matchAll(/new URL\(\s*(['"])([^'"]+)\1\s*,\s*import\.meta\.url\s*\)/g)].map((m) => at(m[2], path)),
    ...[...source.matchAll(/new URL\(\s*"([^"]+)"\s*,\s*new URL\(\s*"([^"]+)"\s*,\s*location\.href\s*\)\.href\s*\)/g)]
      .map((m) => at(m[1], m[2])),
  ];
  return { dynamic, urls };
}

function cssRefs(css) {
  return [...css.matchAll(/@import\s+(?:url\()?\s*["']?([^"')\s;]+)|url\(\s*["']?([^"')]+)/g)]
    .map((m) => m[1] ?? m[2]).filter((ref) => !ref.startsWith('data:'));
}

// Every file reachable from the built pages: path → who referenced it.
function crawl() {
  const found = new Map();
  const missing = [];
  const queue = [];
  const add = (path, from) => {
    if (found.has(path)) return;
    found.set(path, from);
    if (!exists(path)) missing.push(`${path} (from ${from})`);
    else queue.push(path);
  };
  for (const page of ['/index.html', '/app/main/index.html']) {
    const source = read(page);
    for (const [, ref] of source.matchAll(/<(?:link|script)\b[^>]*\b(?:src|href)="([^"]+)"/g)) {
      if (local(ref) && ref !== '/') add(at(ref, page), page);
    }
  }
  for (const [spec, target] of Object.entries(map)) if (!spec.endsWith('/')) add(at(target, '/'), 'import map');
  while (queue.length) {
    const path = queue.shift();
    if (statSync(join(out, decodeURIComponent(path))).isDirectory()) continue;
    if (/\.(js|mjs)$/.test(path)) {
      const source = read(path);
      const { dynamic, urls } = laterRefs(source, path);
      for (const spec of [...staticImports(source), ...dynamic]) add(resolveSpecifier(spec, path, map), path);
      for (const ref of urls) add(ref, path);
    } else if (path.endsWith('.css')) {
      for (const ref of cssRefs(read(path))) add(at(ref, path), path);
    }
  }
  return { found, missing };
}
const { found, missing } = crawl();
const reached = [...found.keys()];

test('one build-hash directory holds the code, named by the files it holds', () => {
  assert.equal(hashes.length, 1);
  assert.match(hashes[0], /^[0-9a-f]{12}$/);
});

test('every reference from the built pages, modules and stylesheets resolves to a deployed file', () => {
  assert.deepEqual(missing, []);
  // The code is bundled, so a few files reach everything.
  assert.ok(reached.length > 20, `${reached.length} files reached`);
  for (const path of [
    `${assets}src/year-data/worker.js`, // new Worker(new URL('./worker.js', import.meta.url))
    `${assets}app/main/share/`, // new URL(…/share/, import.meta.url)
    `${assets}app/main/exit/`, // new URL('../exit/', import.meta.url)
    `${assets}app/main/title/grain.png`, // CSS url(), from the joined styles
    `${assets}src/scene/to-root.js`, // the old-address page
  ]) assert.ok(found.has(path), `${path} not reached`);
  // import(): the 2D fallback, the tunnel's stage and the review mask, as chunks.
  for (const name of ['fallback-entry', 'stage', 'review-mask']) {
    assert.ok(reached.some((p) => p.startsWith(`${assets}chunks/${name}-`)), `${name} chunk not reached`);
  }
  assert.equal(reached.filter((p) => p.endsWith('.woff2')).length, 8, 'every font face, from fonts.css');
});

test('every JS, CSS and font file the pages use is under the build-hash directory, and none is left outside it', () => {
  for (const path of reached.filter((p) => CODE.test(p))) assert.ok(path.startsWith(assets), path);
  const outside = filesIn(out).filter((f) => CODE.test(f) && !f.startsWith('_v/'));
  assert.deepEqual(outside, []);
});

test('the import map points into the build-hash directory and the CSP still allows it by hash', () => {
  for (const target of Object.values(map)) assert.ok(target.startsWith(`.${assets}`), target);
  const inline = html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1];
  const csp = read('/_headers').match(/Content-Security-Policy: (.*)/)[1];
  const hash = `'sha256-${createHash('sha256').update(inline).digest('base64')}'`;
  assert.match(csp, new RegExp(`script-src 'self' ${hash.replace(/[+/]/g, '\\$&')};`));
});

// Cloudflare Pages' _headers: a rule applies when its pattern (with `*` as
// a splat) matches the path; values of matching rules are joined.
function cacheControl(path) {
  const values = [];
  let rule = null;
  for (const line of read('/_headers').split('\n')) {
    if (!line.startsWith(' ')) {
      const pattern = line.trim();
      rule = pattern && new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`);
    } else if (rule?.test(path) && line.trim().startsWith('Cache-Control:')) {
      values.push(line.trim().slice('Cache-Control:'.length).trim());
    }
  }
  return values.length ? values.join(', ') : undefined;
}

test('hashed assets are immutable for a year; pages, data, media and audio keep their short cache', () => {
  for (const path of reached.filter((p) => p.startsWith(assets))) assert.equal(cacheControl(path), IMMUTABLE, path);
  for (const page of ['/', '/index.html', '/app/main/', '/app/main/index.html']) {
    assert.equal(cacheControl(page), undefined, `${page}: the host default, revalidated each visit`);
  }
  assert.equal(cacheControl('/data/1985/index.json'), SHORT_CACHE);
  assert.equal(cacheControl('/media/1985/manifest.json'), SHORT_CACHE);
  assert.equal(cacheControl('/public/assets/audio/sfx/kenney_switch_001.ogg'), 'public, max-age=86400, stale-while-revalidate=86400');
  assert.equal(cacheControl('/public/assets/credits/tmdb-logo.svg'), undefined);
  assert.ok(exists('/data/1985/index.json') && exists('/media/1985/manifest.json'), 'data and media keep their names');
});

test('files Credits links to by absolute path stay at their old address', () => {
  for (const path of ['/vendor/three/LICENSE', '/public/assets/fonts/rock-salt/LICENSE.txt', '/public/assets/credits/tmdb-logo.svg']) {
    assert.ok(exists(path), path);
  }
});

test('the build hash changes with any file\'s bytes or name, and only then', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hash-'));
  try {
    mkdirSync(join(dir, 'a/b'), { recursive: true });
    writeFileSync(join(dir, 'a/b/x.js'), 'export const x = 1;\n');
    writeFileSync(join(dir, 'a/y.css'), 'p { color: red }\n');
    const first = assetHash(dir, ['a']);
    assert.equal(assetHash(dir, ['a']), first, 'same files, same hash');
    writeFileSync(join(dir, 'a/b/x.js'), 'export const x = 2;\n');
    const edited = assetHash(dir, ['a']);
    assert.notEqual(edited, first);
    writeFileSync(join(dir, 'a/b/z.js'), 'export const x = 2;\n');
    assert.notEqual(assetHash(dir, ['a']), edited, 'a new file');
    assert.equal(assetHash(dir, ['a'], (p) => p === 'a/b/z.js'), edited, 'skipped files do not count');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
