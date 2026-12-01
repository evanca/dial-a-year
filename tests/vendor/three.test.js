import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const jsm = join(root, 'vendor/three/examples/jsm');

function filesUnder(dir, ext) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith(ext))
    .map((e) => join(e.parentPath, e.name));
}

function importsOf(file) {
  const src = readFileSync(file, 'utf8');
  return [...src.matchAll(/(?:import|export)[^'"]*?from\s*['"]([^'"]+)['"]/g)].map((m) => m[1]);
}

const pages = ['app'].flatMap((d) => filesUnder(join(root, d), '.html'));

test('no page loads script from another origin', () => {
  for (const page of pages) {
    const html = readFileSync(page, 'utf8');
    const srcs = [...html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1]);
    const maps = [...html.matchAll(/<script\b[^>]*type\s*=\s*["']importmap["'][^>]*>([\s\S]*?)<\/script>/gi)]
      .flatMap((m) => Object.values(JSON.parse(m[1]).imports ?? {}));
    for (const url of [...srcs, ...maps]) {
      assert.doesNotMatch(url, /^(https?:)?\/\//i, `${relative(root, page)} loads ${url}`);
    }
  }
});

test('every three/addons import in the app pages has a vendored file', () => {
  const sources = [
    ...filesUnder(join(root, 'app'), '.js'),
    ...filesUnder(join(root, 'src/scene'), '.js'),
  ];
  const addons = sources.flatMap(importsOf).filter((s) => s.startsWith('three/addons/'));
  assert.ok(addons.length > 0, 'expected the app pages to import at least one addon');
  for (const spec of addons) {
    const file = join(jsm, spec.slice('three/addons/'.length));
    assert.ok(existsSync(file), `${spec} is not vendored`);
  }
});

test('vendored addons only import three or files that are also vendored', () => {
  for (const file of filesUnder(jsm, '.js')) {
    for (const spec of importsOf(file)) {
      if (spec === 'three') continue;
      assert.ok(spec.startsWith('.'), `${relative(root, file)} imports ${spec}`);
      assert.ok(existsSync(resolve(dirname(file), spec)), `${relative(root, file)} needs ${spec}`);
    }
  }
});
