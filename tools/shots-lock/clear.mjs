// Empty and remove a stale lock directory. Only known small files are
// removed: owner.json, a legacy `owner` text file, and other plain files
// under SMALL_FILE_BYTES. Subdirectories, symlinks and large files are never
// touched (nothing is recursed into, nothing outside the lock is removed):
// if any are there, nothing is removed and the error names them.
import { lstatSync, readdirSync, rmdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { LEGACY_OWNER_FILE, OWNER_FILE } from './owner.mjs';

export const SMALL_FILE_BYTES = 4096;

const KNOWN = new Set([OWNER_FILE, LEGACY_OWNER_FILE]);

function removable(path, name) {
  const stat = lstatSync(join(path, name));
  if (!stat.isFile()) return false;
  return KNOWN.has(name) || stat.size < SMALL_FILE_BYTES;
}

export function clearLockDir(path) {
  const names = readdirSync(path);
  const unexpected = names.filter((name) => !removable(path, name));
  if (unexpected.length) {
    throw new Error(
      `${path} is stale but holds unexpected entries: ${unexpected.join(', ')}. `
      + 'Nothing was removed. Check nothing uses them, move them out of the lock '
      + 'directory by hand, then rerun: the stale lock is then taken over.',
    );
  }
  for (const name of names) unlinkSync(join(path, name));
  rmdirSync(path);
}
