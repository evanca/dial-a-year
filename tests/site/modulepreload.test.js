// The built page preloads its whole static module graph, so a slow network
// fetches every module in one round instead of one round per import level.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSite, inlineHashes } from '../../tools/build-site.mjs';
import { staticImports, resolveSpecifier } from '../../tools/module-graph.mjs';
import { importMap, moduleEntries } from '../../tools/preload-links.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const out = mkdtempSync(join(tmpdir(), 'site-mp-'));
test.after(() => rmSync(out, { recursive: true, force: true }));
await buildSite(out);
const html = readFileSync(join(out, 'index.html'), 'utf8');
const links = [...html.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map((m) => m[1].slice(1));

// The graph as V8 parses it (v8-imports.mjs), walked level by level.
function v8Graph() {
  const map = importMap(html);
  const deps = new Map();
  let frontier = moduleEntries(html);
  while (frontier.length) {
    const found = JSON.parse(execFileSync(process.execPath,
      ['--experimental-vm-modules', '--no-warnings', join(here, 'v8-imports.mjs'), out, ...frontier], { encoding: 'utf8' }));
    for (const [path, specs] of Object.entries(found)) deps.set(path, specs.map((s) => resolveSpecifier(s, path, map)));
    frontier = [...new Set(Object.values(Object.fromEntries(deps)).flat())].filter((p) => !deps.has(p));
  }
  return deps;
}
const graph = v8Graph();

test('the built page preloads exactly the static graph V8 finds from main.js', () => {
  // The startup code is bundled into a few files (tools/bundle.mjs).
  assert.ok(links.length >= 2 && links.length <= 12, `${links.length} modules`);
  assert.deepEqual([...links].sort(), [...graph.keys()].sort());
});

test('no module is preloaded twice, and every link is a deployed file', () => {
  assert.equal(new Set(links).size, links.length);
  for (const path of links) assert.ok(existsSync(join(out, path)), path);
});

test('links come in dependency order, after the import map, inside the head', () => {
  const at = new Map(links.map((p, i) => [p, i]));
  for (const [path, deps] of graph) {
    for (const dep of deps) assert.ok(at.get(dep) < at.get(path), `${dep} before ${path}`);
  }
  const head = html.slice(0, html.indexOf('</head>'));
  assert.ok(head.indexOf('<script type="importmap">') < head.indexOf('rel="modulepreload"'));
  assert.equal(head.match(/rel="modulepreload"/g).length, links.length);
});

test('code loaded later by dynamic import() is not preloaded', () => {
  const assets = `/_v/${readdirSync(join(out, '_v'))[0]}`;
  const later = new Set();
  for (const path of links) {
    for (const [, ref] of readFileSync(join(out, path), 'utf8').matchAll(/\bimport\("([^"]+)"\)/g)) {
      later.add(new URL(ref, new URL(path, 'https://site.invalid/')).pathname);
    }
  }
  // The 2D fallback, the tunnel's stage and the review mask.
  assert.ok(later.size >= 3, [...later].join(', '));
  for (const path of later) {
    assert.ok(existsSync(join(out, path)), path);
    assert.ok(!links.includes(path), path);
  }
  assert.ok(links.includes(`${assets}/src/scene/main.js`), 'the entry');
});

test('the preload links add no inline script, so the CSP hashes stay the same', () => {
  const without = html.replace(/ {2}<link rel="modulepreload" href="[^"]+">\n/g, '');
  assert.deepEqual(inlineHashes(html), inlineHashes(without));
  assert.equal(inlineHashes(html).length, 1, 'the import map only');
});

test('staticImports reads every static form and skips dynamic imports and comments', () => {
  const source = [
    "import a from './a.js';",
    'import {',
    '  b,',
    '  c,',
    "} from './b.js';",
    "import './side.js';",
    "export * from './c.js';",
    "export { d } from \"./d.js\";",
    "// import x from './comment.js';",
    "const later = () => import('./later.js');",
    "const s = 'not from \"./string.js\"';",
  ].join('\n');
  assert.deepEqual(staticImports(source), ['./a.js', './b.js', './side.js', './c.js', './d.js']);
});

test('resolveSpecifier follows the import map, exact and by prefix, then relative paths', () => {
  const map = { three: './vendor/three/build/three.module.js', 'three/addons/': './vendor/three/examples/jsm/' };
  assert.equal(resolveSpecifier('three', '/src/a/b.js', map), '/vendor/three/build/three.module.js');
  assert.equal(resolveSpecifier('three/addons/x/Y.js', '/src/a/b.js', map), '/vendor/three/examples/jsm/x/Y.js');
  assert.equal(resolveSpecifier('../c.js', '/src/a/b.js', map), '/src/c.js');
  assert.throws(() => resolveSpecifier('lodash', '/src/a.js', map), /not in the import map/);
});
