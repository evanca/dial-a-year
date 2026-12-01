// Versioned static assets. The build puts every served folder that
// holds the game's code, styles and fonts under one build-hash directory,
// /_v/<hash>/, whose hash covers every file in those folders. A changed file
// means a new hash and so a new URL for all of them, so the whole directory
// can be cached as immutable for a year. Inside it the folders keep their
// layout, so every relative reference (static and dynamic imports,
// new URL(…, import.meta.url), the year-data worker, CSS url() and @import)
// resolves as before; only the root page, its import map and the old-address
// page need rewriting (tools/site-root.mjs).
import { copyFileSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, relative, sep } from 'node:path';

export const VERSION_DIR = '_v';
export const IMMUTABLE = 'public, max-age=31536000, immutable';

// Only these move: other files in the hashed folders (font licences,
// three.js's LICENSE, art) also stay at their old address, because Credits
// links to some of them by absolute path.
export const CODE = /\.(js|mjs|css|woff2?)$/i;

// Files under `dir`, as sorted paths relative to it, `/`-separated.
export function filesIn(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => relative(dir, join(e.parentPath, e.name)).split(sep).join('/'))
    .sort();
}

// The build hash: 12 hex digits of SHA-256 over each file's path and bytes,
// plus `extra` (the bundler and its settings, tools/bundle.mjs).
export function assetHash(root, dirs, skip = () => false, extra = '') {
  const hash = createHash('sha256').update(extra);
  for (const dir of [...dirs].sort()) {
    for (const file of filesIn(join(root, dir))) {
      const path = `${dir}/${file}`;
      if (skip(path)) continue;
      hash.update(`${path}\0`).update(readFileSync(join(root, path))).update('\0');
    }
  }
  return hash.digest('hex').slice(0, 12);
}

// Copies the files of `from` that `keep(relativePath)` accepts into `to`.
export function copyFiles(from, to, keep) {
  for (const file of filesIn(from)) {
    if (!keep(file)) continue;
    mkdirSync(dirname(join(to, file)), { recursive: true });
    copyFileSync(join(from, file), join(to, file));
  }
}
