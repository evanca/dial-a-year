import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The scene scan runs every frame, so only ?perf may build it.
const src = readFileSync(new URL('../../src/scene/main.js', import.meta.url), 'utf8');

test('createGpuStats is built only with ?perf, and frames guard it', () => {
  assert.match(src, /params\.has\('perf'\)\s*\?\s*createGpuStats\(/);
  assert.match(src, /gpu\?\.begin\(\)/);
  assert.match(src, /gpu\?\.end\(\)/);
  assert.doesNotMatch(src, /(^|[^?])gpu\.(begin|end)\(\)/m);
});
