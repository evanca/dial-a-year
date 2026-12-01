// One JSON request with a deadline and retry (tech-quality areas 6 and 9).
// Network errors, timeouts, 5xx and 429 retry with exponential backoff and
// jitter; a 429 or 503 Retry-After is honoured up to `maxWaitMs`. Other 4xx,
// a body that is not JSON or is over `maxBytes` (body.js), offline and abort
// fail at once. Errors carry a
// `kind` the UI shows: 'aborted', 'timeout', 'offline' or 'failed'.
//
// Timers are read from globalThis at call time, so tests drive them with
// node:test mock timers.

import { MAX_BODY_BYTES, readJsonCapped } from './body.js';

export const RETRY = Object.freeze({ attempts: 3, timeoutMs: 8000, baseMs: 400, capMs: 4000, maxWaitMs: 10_000, maxBytes: MAX_BODY_BYTES });

export function requestError(kind, message, extra = {}) {
  return Object.assign(new Error(message), { kind }, extra);
}

const isAbort = (err) => err?.name === 'AbortError' || err?.kind === 'aborted';

// Resolves after `ms`, or rejects as aborted the moment `signal` aborts.
export function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(requestError('aborted', 'aborted'));
    const onAbort = () => {
      globalThis.clearTimeout(timer);
      reject(requestError('aborted', 'aborted'));
    };
    const timer = globalThis.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

// One attempt: the caller's signal and a deadline, whichever comes first.
async function attempt(fetch, url, { signal, timeoutMs, maxBytes, init }) {
  const deadline = new AbortController();
  let timedOut = false;
  const onAbort = () => deadline.abort();
  if (signal?.aborted) throw requestError('aborted', 'aborted');
  signal?.addEventListener('abort', onAbort, { once: true });
  const timer = globalThis.setTimeout(() => {
    timedOut = true;
    deadline.abort();
  }, timeoutMs);
  try {
    const response = await fetch(url, { ...init, signal: deadline.signal });
    if (!response.ok) return { response };
    try {
      return { response, body: await readJsonCapped(response, maxBytes) };
    } catch (err) {
      if (err?.tooLarge) throw requestError('failed', 'too large', { retry: false });
      if (timedOut) throw requestError('timeout', `no answer in ${timeoutMs} ms`);
      if (signal?.aborted || isAbort(err)) throw requestError('aborted', 'aborted');
      throw requestError('failed', 'not JSON', { retry: false });
    }
  } catch (err) {
    if (err?.kind) throw err;
    if (timedOut) throw requestError('timeout', `no answer in ${timeoutMs} ms`);
    if (signal?.aborted || isAbort(err)) throw requestError('aborted', 'aborted');
    throw requestError('failed', String(err?.message ?? err));
  } finally {
    globalThis.clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

function retryAfterMs(response) {
  const value = response.headers?.get?.('retry-after');
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const at = Date.parse(value);
  return Number.isNaN(at) ? null : Math.max(0, at - Date.now());
}

export function backoffMs(n, { baseMs, capMs }, random = Math.random) {
  const ceiling = Math.min(capMs, baseMs * 2 ** n);
  return Math.round(ceiling / 2 + (random() * ceiling) / 2);
}

export async function fetchJson(url, {
  fetch = globalThis.fetch?.bind(globalThis),
  signal,
  online = () => globalThis.navigator?.onLine !== false,
  random = Math.random,
  retry = {},
  init = {},
} = {}) {
  const policy = { ...RETRY, ...retry };
  for (let n = 0; ; n++) {
    let delay;
    try {
      const { response, body } = await attempt(fetch, url, { signal, timeoutMs: policy.timeoutMs, maxBytes: policy.maxBytes, init });
      if (response.ok) return body;
      const status = response.status;
      const retryable = status === 429 || status >= 500;
      const error = requestError('failed', `HTTP ${status}`, { status });
      if (!retryable || n + 1 >= policy.attempts) throw error;
      const asked = status === 429 || status === 503 ? retryAfterMs(response) : null;
      if (asked !== null && asked > policy.maxWaitMs) throw error;
      delay = asked ?? backoffMs(n, policy, random);
    } catch (err) {
      if (err.kind === 'aborted' || err.status !== undefined || err.retry === false) throw err;
      if (!online()) throw requestError('offline', err.message);
      if (n + 1 >= policy.attempts) throw err;
      delay = backoffMs(n, policy, random);
    }
    await wait(delay, signal);
  }
}
