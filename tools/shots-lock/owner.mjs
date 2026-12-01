// Who holds the shots lock, and whether that hold is stale.
//
// The lock is a directory made with mkdir (atomic), holding owner.json:
// { pid, started, purpose, token }. Two older forms still turn up and are
// read safely: a directory from a bare `mkdir` (no PID known, perhaps with a
// hand-written `owner` text file), and a
// file from the first browser runner ("<label> <pid> <date>").
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

export const OWNER_FILE = 'owner.json';
export const LEGACY_OWNER_FILE = 'owner';

export function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // EPERM: the process exists but belongs to someone else.
    return error.code === 'EPERM';
  }
}

const validPid = (pid) => Number.isInteger(pid) && pid > 0;

// Parse the owner of an existing lock. Returns null when nothing is there.
export function readOwner(path) {
  let stat;
  try {
    stat = statSync(path);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
  const since = stat.mtimeMs;
  if (!stat.isDirectory()) return { form: 'file', ...legacyFile(path), since };
  try {
    const owner = JSON.parse(readFileSync(join(path, OWNER_FILE), 'utf8'));
    const started = Date.parse(owner.started);
    return {
      form: 'owner',
      pid: validPid(owner.pid) ? owner.pid : null,
      purpose: String(owner.purpose ?? ''),
      token: owner.token ?? null,
      since: Number.isFinite(started) ? started : since,
    };
  } catch {
    // A bare mkdir lock, or one whose owner file is still being written.
    // An older mkdir-style lock may hold a hand-written `owner` text file:
    // shown in status, but its PID is not trusted.
    return { form: 'bare', pid: null, purpose: legacyNote(path), token: null, since };
  }
}

function legacyNote(path) {
  try {
    return readFileSync(join(path, LEGACY_OWNER_FILE), 'utf8').trim().split('\n')[0].slice(0, 60);
  } catch {
    return '';
  }
}

// Only "<label> <pid> ..." is trusted, so a date like "Nov  4" is never
// read as PID 4.
function legacyFile(path) {
  let text = '';
  try {
    text = readFileSync(path, 'utf8').trim();
  } catch {}
  const match = /^(\S+)\s+(\d+)(?:\s|$)/.exec(text);
  return { pid: match ? Number(match[2]) : null, purpose: match ? match[1] : text.slice(0, 60), token: null };
}

// Stale when the owner's PID is dead, or, with no PID recorded, when the
// lock is older than maxAgeMs. A live PID is never stale, however old.
export function isStale(owner, { maxAgeMs, now = Date.now() }) {
  if (owner.pid !== null) return !alive(owner.pid);
  return now - owner.since > maxAgeMs;
}

export function describe(owner, now = Date.now()) {
  const minutes = Math.round((now - owner.since) / 60_000);
  const who = owner.pid !== null ? `PID ${owner.pid}` : 'an unknown owner (no PID recorded)';
  const what = owner.purpose ? ` "${owner.purpose}"` : '';
  const when = new Date(owner.since).toLocaleTimeString('en-GB');
  return `${who}${what} since ${when} (${minutes} min)`;
}
