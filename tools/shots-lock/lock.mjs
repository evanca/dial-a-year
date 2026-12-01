// The shared browser lock: one headless Chrome at a time on this machine,
// across every worker (screenshots, browser tests, hand-run jobs).
//
// Taking it is one atomic mkdir; the directory holds owner.json with the
// owner's PID, start time and purpose. A lock is taken over only when it is
// stale (see owner.mjs): never from a live PID. Release removes it only for
// its owner. tools/shots-lock/cli.mjs has the shell commands.
import { mkdirSync, rmdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { clearLockDir } from './clear.mjs';
import { OWNER_FILE, describe, isStale, readOwner } from './owner.mjs';

export const LOCK_PATH = process.env.SHOTS_LOCK_PATH || '/tmp/dial-a-year-shots.lock';
export const MAX_AGE_MS = 45 * 60_000;
// Set for children of `shots-lock run`, so a nested screenshot.mjs runs
// under its parent's hold instead of waiting for it.
export const OWNER_ENV = 'SHOTS_LOCK_OWNER';

const GUARD_STALE_MS = 60_000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// One attempt. Returns the owner token, or null when someone holds it.
export function tryAcquire(path, { pid = process.pid, purpose = '' } = {}) {
  try {
    mkdirSync(path);
  } catch (error) {
    if (error.code === 'EEXIST') return null;
    throw error;
  }
  const token = randomUUID();
  const owner = { pid, started: new Date().toISOString(), purpose, token };
  writeFileSync(join(path, OWNER_FILE), `${JSON.stringify(owner)}\n`, { flag: 'wx' });
  return token;
}

// Remove the lock, but only if it is still `owner`'s.
function removeIfStill(path, owner) {
  const now = readOwner(path);
  if (!now || now.form !== owner.form || now.pid !== owner.pid || now.since !== owner.since) return;
  if (now.form === 'file') return unlinkSync(path);
  clearLockDir(path);
}

// Take over a stale lock. A second mkdir guards the check-and-remove, so two
// waiters can never both remove: the loser would delete the winner's lock.
function takeOver(path, owner, maxAgeMs) {
  const guard = `${path}.takeover`;
  try {
    mkdirSync(guard);
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    // A guard left by a waiter that died mid-takeover.
    try {
      if (Date.now() - statSync(guard).mtimeMs > GUARD_STALE_MS) rmdirSync(guard);
    } catch {}
    return false;
  }
  try {
    if (isStale(owner, { maxAgeMs })) removeIfStill(path, owner);
  } finally {
    rmdirSync(guard);
  }
  return true;
}

// Release the lock if `pid` (and `token`, when given) own it. True if freed.
export function release(path = LOCK_PATH, { pid = process.pid, token = null } = {}) {
  const owner = readOwner(path);
  if (!owner || owner.form !== 'owner' || owner.pid !== pid) return false;
  if (token !== null && owner.token !== token) return false;
  unlinkSync(join(path, OWNER_FILE));
  rmdirSync(path);
  return true;
}

export function status(path = LOCK_PATH, { maxAgeMs = MAX_AGE_MS } = {}) {
  const owner = readOwner(path);
  if (!owner) return { held: false, text: `${path} is free` };
  const stale = isStale(owner, { maxAgeMs });
  return { held: true, stale, owner, text: `${path} held by ${describe(owner)}${stale ? ', stale' : ''}` };
}

// Tokens of the holds taken in this process: a second acquire here waits.
const ownHolds = new Set();

// Our parent (a shell that ran `acquire --pid $$`, or `shots-lock run`)
// holds it. A shell may exec its last command, which then has the shell's
// PID but none of this process's holds.
function heldByParent(owner, env) {
  if (owner.form !== 'owner' || owner.pid === null) return false;
  if (owner.pid === process.pid) return !ownHolds.has(owner.token);
  return owner.pid === process.ppid || owner.pid === Number(env[OWNER_ENV]);
}

// Wait for the lock and take it. Resolves to a release function, which
// returns true if it freed the lock. Rejects after timeoutMs.
export async function acquireLock({
  path = LOCK_PATH, purpose = '', pid = process.pid, timeoutMs = Infinity,
  pollMs = 2000, maxAgeMs = MAX_AGE_MS, log = () => {}, env = process.env,
} = {}) {
  const started = Date.now();
  let told = null;
  for (;;) {
    const token = tryAcquire(path, { pid, purpose });
    if (token) {
      ownHolds.add(token);
      return () => {
        ownHolds.delete(token);
        return release(path, { pid, token });
      };
    }
    const owner = readOwner(path);
    if (!owner) continue;
    if (heldByParent(owner, env)) {
      log(`${path}: running under the parent's hold, ${describe(owner)}`);
      return () => false;
    }
    if (isStale(owner, { maxAgeMs })) {
      log(`${path}: taking over a stale lock, ${describe(owner)}`);
      if (!takeOver(path, owner, maxAgeMs)) await sleep(Math.min(pollMs, 200));
      continue;
    }
    const holder = `${owner.pid}/${owner.since}`;
    if (told !== holder) {
      log(`${path}: waiting, held by ${describe(owner)}`);
      told = holder;
    }
    if (Date.now() - started >= timeoutMs) throw new Error(`${path} still held by ${describe(owner)}`);
    await sleep(Math.min(pollMs, Math.max(0, timeoutMs - (Date.now() - started))));
  }
}
