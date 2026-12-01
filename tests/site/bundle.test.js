// The build bundles the page's startup code and styles
// (tools/bundle.mjs), so a cold load fetches a few files instead of ~360.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildSite } from '../../tools/build-site.mjs';
import { STYLES, bundleStyles } from '../../tools/bundle.mjs';
import { assetHash } from '../../tools/hashed-assets.mjs';
import { startupFiles, startupSize } from '../../tools/startup-size.mjs';

const out = mkdtempSync(join(tmpdir(), 'site-bundle-'));
test.after(() => rmSync(out, { recursive: true, force: true }));
await buildSite(out);
const html = readFileSync(join(out, 'index.html'), 'utf8');

test('a cold load fetches its code and styles in at most 15 requests', () => {
  const { requests, bytes } = startupSize(out);
  // Before bundling: 362 requests, 597 KB (Brotli). After: 11 requests, 288 KB.
  assert.ok(requests <= 15, `${requests} requests: ${startupFiles(out).join(', ')}`);
  assert.ok(bytes < 400 * 1024, `${Math.round(bytes / 1024)} KB`);
});

test('the page links one stylesheet, the joined one', () => {
  const sheets = [...html.matchAll(/rel="stylesheet" href="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(sheets.length, 1);
  assert.match(sheets[0], new RegExp(`^\\./_v/[0-9a-f]{12}/${STYLES}$`));
});

test('bundleStyles joins the sheets in page order and rewrites url() for the new folder', () => {
  const dir = mkdtempSync(join(tmpdir(), 'styles-'));
  try {
    mkdirSync(join(dir, 'v/a/b'), { recursive: true });
    mkdirSync(join(dir, 'v/c'), { recursive: true });
    writeFileSync(join(dir, 'v/a/b/one.css'), '.one{background:url("grain.png")}');
    writeFileSync(join(dir, 'v/c/two.css'), ".two{mask:url('../a/ink.svg')}.three{background:url(data:image/png;base64,AA)}");
    const page = '<head>\n  <link rel="stylesheet" href="./v/a/b/one.css">\n  <link rel="stylesheet" href="./v/c/two.css">\n</head>';
    const result = bundleStyles(dir, 'v', page);
    assert.equal(result, `<head>\n  <link rel="stylesheet" href="./v/${STYLES}">\n</head>`);
    const css = readFileSync(join(dir, 'v', STYLES), 'utf8');
    assert.ok(css.indexOf('.one') < css.indexOf('.two'), css);
    assert.match(css, /url\(a\/b\/grain\.png\)/);
    assert.match(css, /url\(a\/ink\.svg\)/);
    assert.match(css, /url\(data:image\/png;base64,AA\)/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a new bundler or new bundle settings make a new build hash', () => {
  const root = mkdtempSync(join(tmpdir(), 'hash-'));
  try {
    mkdirSync(join(root, 'src'));
    writeFileSync(join(root, 'src/a.js'), 'export {};');
    assert.notEqual(assetHash(root, ['src'], undefined, 'esbuild 1'), assetHash(root, ['src'], undefined, 'esbuild 2'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
