import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scanForKeys } from '../../tools/key-scan.mjs';
import { buildSite, inlineHashes, inlineHandlers, contentSecurityPolicy, HOME, OLD_HOME } from '../../tools/build-site.mjs';

const out = mkdtempSync(join(tmpdir(), 'site-'));
test.after(() => rmSync(out, { recursive: true, force: true }));
await buildSite(out);
// The build-hash directory code, styles and fonts are served from.
const assets = `_v/${readdirSync(join(out, '_v'))[0]}`;
const headers = readFileSync(join(out, '_headers'), 'utf8');
const csp = headers.match(/Content-Security-Policy: (.*)/)[1];
const hash = (s) => `'sha256-${createHash('sha256').update(s).digest('base64')}'`;

test('only what the site serves is deployed', () => {
  assert.ok(existsSync(join(out, 'index.html')), 'the game at the root');
  assert.ok(existsSync(join(out, assets, 'app/main/style.css')), 'the game page files');
  assert.ok(existsSync(join(out, assets, 'vendor/three/build/three.module.js')));
  assert.ok(existsSync(join(out, assets, 'src/dial/year.js')));
  assert.ok(existsSync(join(out, 'public/assets/audio/voice/operator/gemini_Coward.mp3')), 'voice lines');
  assert.ok(existsSync(join(out, assets, 'public/assets/fonts/fonts.css')), 'fonts');
  assert.ok(existsSync(join(out, 'public/assets/fonts/rock-salt/LICENSE.txt')), 'font licences');
  assert.ok(existsSync(join(out, 'public/assets/credits/tmdb-logo.svg')), 'TMDB logo for Credits');
  assert.ok(existsSync(join(out, 'vendor/three/LICENSE')), 'three.js MIT notice Credits links to');
  for (const kept of ['tests', 'docs', 'tools', 'design', '.github', '.githooks', '.env.local', 'package.json', 'README.md']) {
    assert.ok(!existsSync(join(out, kept)), `${kept} must not be deployed`);
  }
});

test('the CSP allows the inline import map by exact hash, and nothing else inline', () => {
  const html = readFileSync(join(out, 'index.html'), 'utf8');
  const importMap = html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1];
  assert.equal(csp.match(/'sha256-/g).length, 1, 'one hash: the import map');
  assert.ok(csp.includes(hash(importMap)), 'import map hash');
  for (const loose of ["'unsafe-inline'", "'unsafe-eval'", "'unsafe-hashes'"]) assert.ok(!csp.includes(loose), loose);
  assert.match(csp, /script-src 'self' /);
  assert.match(csp, /frame-ancestors 'none'/);
});

test('the CSP names two outside origins, the Spotify player frame and Spotify cover art; styles and fonts come from the site', () => {
  const directives = csp.split('; ');
  const outside = directives.filter((d) => /https?:/.test(d));
  assert.deepEqual(outside, ["img-src 'self' data: blob: https://i.scdn.co https://image.tmdb.org", 'frame-src https://open.spotify.com'], csp);
  assert.ok(!/googleapis|gstatic|spotify\.com\/|\*/.test(csp), csp);
  assert.match(csp, /style-src 'self';/);
  assert.match(csp, /font-src 'self';/);
  // Everything else stays on the site.
  for (const d of ['default-src', 'script-src', 'connect-src', 'media-src', 'worker-src']) {
    assert.ok(!/https?:/.test(directives.find((x) => x.startsWith(`${d} `))), d);
  }
  assert.match(csp, /object-src 'none'/);
});

test('the page has no inline event handlers; the module-load fallback is an external script', () => {
  const html = readFileSync(join(out, 'index.html'), 'utf8');
  assert.deepEqual(inlineHandlers(html), []);
  const dir = `\\./${assets}/src/scene/`;
  assert.match(html, new RegExp(`<script type="module" id="main-module" src="${dir}main.js"></script>\\s*(<!--[^>]*-->\\s*)?<script src="${dir}load-fallback.js"></script>`));
  assert.ok(existsSync(join(out, assets, 'src/scene/load-fallback.js')));
  // The build refuses any handler, since the CSP would block it.
  assert.deepEqual(inlineHandlers('<img src="a.png" onerror="alert(1)">'), ['<img src="a.png" onerror=']);
  assert.deepEqual(inlineHandlers('<p aria-label="Rain on the window, one note">x</p>'), []);
});

test('editing an inline script changes its hash, so a stale policy cannot pass', () => {
  const [before] = inlineHashes('<script type="importmap">{"imports":{}}</script>');
  const [after] = inlineHashes('<script type="importmap">{"imports":{"a":"./a.js"}}</script>');
  assert.notEqual(before, after);
  assert.deepEqual(inlineHashes('<script type="module" src="main.js"></script>'), []);
  assert.ok(contentSecurityPolicy([before]).includes(`script-src 'self' ${before};`));
});

test('year data and mirrored images are deployed with a cache policy, and workers are self-only', () => {
  assert.ok(existsSync(join(out, 'data/1985/index.json')));
  assert.ok(existsSync(join(out, 'media/1985/manifest.json')));
  assert.ok(existsSync(join(out, assets, 'src/year-data/worker.js')));
  assert.match(headers, /\/data\/\*\n {2}Cache-Control: public, max-age=300/);
  // media/{year}/manifest.json changes with a re-mirror: no long cache.
  assert.match(headers, /\/media\/\*\n {2}Cache-Control: public, max-age=300,/);
  assert.match(headers, /\/public\/assets\/audio\/\*\n {2}Cache-Control: public, max-age=86400, stale-while-revalidate=86400/);
  assert.equal(headers.match(/Cache-Control/g).length, 4, 'one rule per path, so values are never joined');
  assert.match(csp, /worker-src 'self'/);
});

test('the security headers are all set', () => {
  for (const h of ['Strict-Transport-Security', 'X-Content-Type-Options: nosniff', 'Referrer-Policy', 'Permissions-Policy']) {
    assert.ok(headers.includes(h), h);
  }
});

test('the built site has nothing shaped like a key, so the build\'s key scan passes', () => {
  assert.deepEqual(scanForKeys(out), []);
});

test('the game is served at the bare address, with no redirect in the way', () => {
  assert.equal(HOME, '/');
  assert.ok(!existsSync(join(out, '_redirects')), 'no host redirect: / is the game itself');
});

test('the favicon and the touch icon are linked and deployed', () => {
  const html = readFileSync(join(out, 'index.html'), 'utf8');
  assert.match(html, /<link rel="icon" href="\/public\/assets\/icons\/icon\.svg"/);
  assert.match(html, /<link rel="apple-touch-icon" href="\/public\/assets\/icons\/apple-touch-icon\.png"/);
  assert.ok(existsSync(join(out, 'public/assets/icons/apple-touch-icon.png')));
});

test('every file the root page links exists in the build, import map included', () => {
  const html = readFileSync(join(out, 'index.html'), 'utf8');
  const refs = [...html.matchAll(/\b(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
  const map = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
  // One joined stylesheet, the bundled scripts and their preload links.
  assert.ok(refs.length >= 5, 'the page links its styles and scripts');
  for (const ref of [...refs, map.three, map['three/addons/']]) {
    // The canonical link is the one public address.
    if (ref === 'https://rewindthe.pages.dev/') continue;
    // The favicon links are site-absolute (the icons are not hashed assets).
    assert.match(ref, /^(\.\/|\/public\/assets\/icons\/)/, `${ref} resolves from /`);
    assert.ok(existsSync(join(out, ref)), `${ref} is deployed`);
  }
  assert.ok(!/\.\.\//.test(html), 'no link climbs out of the root');
});

test('the page has a real title and a description from the spec', () => {
  const html = readFileSync(join(out, 'index.html'), 'utf8');
  assert.equal(html.match(/<title>([^<]*)<\/title>/)[1], 'Dial a Year');
  const description = html.match(/<meta name="description" content="([^"]+)">/)[1];
  assert.match(description, /^Call the past\. Hear what history remembers\./, 'TXT_ENTRY_03');
  assert.match(html, /<meta property="og:title" content="Dial a Year">/);
  assert.match(html, /<meta property="og:description" content="[^"]+">/);
  assert.match(html, /<meta property="og:image" content="https:\/\/rewindthe\.pages\.dev\/public\/assets\/icons\/og-image\.jpg">/);
});

test('the old address sends links on to / with their query and hash, by an external script', () => {
  assert.equal(OLD_HOME, '/app/main/');
  const stub = readFileSync(join(out, OLD_HOME, 'index.html'), 'utf8');
  assert.deepEqual(inlineHashes(stub), [], 'no inline script');
  assert.deepEqual(inlineHandlers(stub), []);
  const src = stub.match(/<script src="([^"]+)"><\/script>/)[1];
  assert.equal(src, `/${assets}/src/scene/to-root.js`);
  // Run the deployed script against an old share link.
  const script = readFileSync(join(out, src), 'utf8');
  let went = null;
  const location = { search: '?year=1985&view=dial', hash: '#x', replace: (to) => (went = to) };
  new Function('location', script)(location);
  assert.equal(went, '/?year=1985&view=dial#x');
});

test('the CSP directives are exactly today\'s, with the root page\'s import map as the one hash', () => {
  const html = readFileSync(join(out, 'index.html'), 'utf8');
  const importMap = html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1];
  assert.equal(csp, [
    "default-src 'self'",
    `script-src 'self' ${hash(importMap)}`,
    "style-src 'self'",
    "font-src 'self'",
    "img-src 'self' data: blob: https://i.scdn.co https://image.tmdb.org",
    "media-src 'self' blob:",
    "connect-src 'self'",
    "worker-src 'self'",
    'frame-src https://open.spotify.com',
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; '));
});

test('a 404.html exists, so unknown addresses are a real 404 and not index.html with 200', () => {
  const page = readFileSync(join(out, '404.html'), 'utf8');
  assert.match(page, /Not found/);
  assert.equal(inlineHashes(page).length, 0, 'no inline script');
  assert.doesNotMatch(page, /<style|<script/i);
});

test('the site is hidden from search engines', () => {
  assert.equal(readFileSync(join(out, 'robots.txt'), 'utf8'), 'User-agent: *\nDisallow: /\n');
  assert.match(headers, /^\/\*\n(?:  .*\n)*  X-Robots-Tag: noindex, nofollow$/m);
  const meta = '<meta name="robots" content="noindex, nofollow">';
  for (const page of ['index.html', '404.html']) {
    assert.ok(readFileSync(join(out, page), 'utf8').includes(meta), `${page} has the robots meta`);
  }
});

test('the page has a social preview: canonical, og:url, a served 1200x630 JPEG, twitter card', () => {
  const page = readFileSync(join(out, 'index.html'), 'utf8');
  const site = 'https://rewindthe.pages.dev/';
  assert.ok(page.includes(`<link rel="canonical" href="${site}">`));
  assert.ok(page.includes(`<meta property="og:url" content="${site}">`));
  assert.match(page, /<meta property="og:image:alt" content="[^"]+">/);
  assert.ok(page.includes('<meta name="twitter:card" content="summary_large_image">'));
  const image = `${site}public/assets/icons/og-image.jpg`;
  assert.ok(page.includes(`<meta property="og:image" content="${image}">`));
  const jpg = readFileSync(join(out, 'public/assets/icons/og-image.jpg'));
  assert.equal(jpg.readUInt16BE(0), 0xffd8, 'is a JPEG');
  assert.ok(jpg.length < 200_000, 'small file');
  assert.ok(page.includes('<meta name="robots" content="noindex, nofollow">'), 'noindex kept');
});

// The window picture (src/scene/textures/window.js): its URL is built from
// import.meta.url, which the bundle turns into the module's own address
// under the build-hash directory (tools/bundle.mjs). Resolve the source's
// own relative path from there, and the built site must hold the file.
test('the window picture resolves to a file in the built site', () => {
  const module = 'src/scene/textures/window.js';
  const source = readFileSync(new URL(`../../${module}`, import.meta.url), 'utf8');
  const relative = source.match(/new URL\('([^']*mansion\.webp)', import\.meta\.url\)/)[1];
  const served = new URL(relative, `https://site.invalid/${assets}/${module}`).pathname.slice(1);
  assert.equal(served, `${assets}/app/main/room/mansion.webp`);
  const webp = readFileSync(join(out, served));
  assert.equal(webp.toString('latin1', 8, 12), 'WEBP', 'is a WebP');
  assert.ok(webp.length < 150_000, 'small file');
  const bundled = readdirSync(join(out, assets), { recursive: true }).filter((f) => f.endsWith('.js'))
    .some((f) => readFileSync(join(out, assets, f), 'utf8').includes(relative));
  assert.ok(bundled, 'the built code still asks for that path');
});
