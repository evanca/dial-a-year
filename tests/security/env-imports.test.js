// API keys stay in the data build. This scans
// every .js, .mjs and .html file under src/ and app/ and fails on any
// mention of the key loader or the key file, so no client code can pull a
// key into the browser bundle.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = join(import.meta.dirname, '../..');
const SCANNED = ['src', 'app'];
const EXTENSIONS = /\.(m?js|html)$/;
const FORBIDDEN = [/backend\/env(\.js)?\b/, /\.env\.local\b/, /\bprocess\.env\b/];

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else if (EXTENSIONS.test(entry.name)) yield path;
  }
}

test('nothing under src/ or app/ reaches the env module or key file', () => {
  const hits = [];
  for (const dir of SCANNED) {
    for (const file of walk(join(ROOT, dir))) {
      readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
        if (FORBIDDEN.some((p) => p.test(line))) hits.push(`${relative(ROOT, file)}:${i + 1}`);
      });
    }
  }
  assert.deepEqual(hits, []);
});

test('the scan catches an import of the env module', () => {
  assert.ok(FORBIDDEN.some((p) => p.test("import { requireKey } from '../../backend/env.js';")));
});
