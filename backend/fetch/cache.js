// Raw API responses on disk, one file per request, so a rebuild reads the
// same bytes instead of calling the API again (reproducible builds, polite
// to the APIs). The file name is a hash of the request; the request itself
// is not stored, so a key in a URL never lands on disk.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const DEFAULT_CACHE_DIR = join(import.meta.dirname, '..', '..', '.cache', 'http');

export const cacheKey = (method, url, body = '') =>
  createHash('sha256').update(`${method} ${url}\n${body}`).digest('hex');

export function createCache(dir) {
  const fileOf = (source, key) => join(dir, source, `${key}.json`);
  return {
    // { body, fetchedAt } or null when absent or unreadable.
    get(source, key) {
      try {
        const entry = JSON.parse(readFileSync(fileOf(source, key), 'utf8'));
        return typeof entry?.body === 'string' && typeof entry.fetchedAt === 'string' ? entry : null;
      } catch {
        return null;
      }
    },
    set(source, key, entry) {
      mkdirSync(join(dir, source), { recursive: true });
      const file = fileOf(source, key);
      writeFileSync(`${file}.tmp`, JSON.stringify(entry));
      renameSync(`${file}.tmp`, file);
    },
  };
}

// For tests: the same interface, in memory.
export function memoryCache() {
  const map = new Map();
  return {
    get: (source, key) => map.get(`${source}/${key}`) ?? null,
    set: (source, key, entry) => map.set(`${source}/${key}`, entry),
    size: () => map.size,
  };
}
