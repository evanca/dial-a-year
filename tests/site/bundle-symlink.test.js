// esbuild reports real paths, so a build folder reached through a
// symlink (macOS /tmp and /var/folders) must still give each bundled module
// its own site address for import.meta.url, not a path that climbs out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildSite } from '../../tools/build-site.mjs';
import { filesIn } from '../../tools/hashed-assets.mjs';

test('a build under a symlinked folder keeps import.meta.url on site addresses', async () => {
  const real = mkdtempSync(join(tmpdir(), 'site-link-'));
  // Like macOS /tmp: the symlink is a parent of the build folder.
  symlinkSync(real, join(real, 'link'));
  try {
    const out = join(real, 'link', 'site');
    await buildSite(out);
    const js = filesIn(join(real, 'site', '_v')).filter((f) => f.endsWith('.js'));
    const self = js.flatMap((f) =>
      [...readFileSync(join(real, 'site', '_v', f), 'utf8').matchAll(/new URL\("([^"]+)", location\.href\)/g)].map((m) => m[1]));
    assert.ok(self.length > 0, 'bundles carry their source address');
    assert.deepEqual(self.filter((p) => !p.startsWith('/_v/')), []);
  } finally {
    rmSync(real, { recursive: true, force: true });
  }
});
