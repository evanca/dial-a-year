// The one way a source talks to an API. Every request is rate limited per
// API, has a deadline, retries transient failures with capped exponential
// backoff and jitter (honouring 429 / Retry-After), is parsed (JSON unless a
// source passes its own parser, e.g. CSV), checked against a response schema
// before use, and is cached on disk. Failures end as a
// FetchError whose `reason` is safe to publish: it never holds a URL, a key
// or upstream text. Each failed attempt is one structured log entry.
import { validate } from '../validate.js';
import { abortableSleep, createBucket } from './bucket.js';
import { cacheKey } from './cache.js';

export class FetchError extends Error {
  constructor({ source, kind, attempts, status }) {
    const reason = `${source}: ${kind}${status ? ` ${status}` : ''} after ${attempts} attempt${attempts === 1 ? '' : 's'}`;
    super(reason);
    Object.assign(this, { name: 'FetchError', source, kind, attempts, status, reason });
  }
}

// A response that parsed and passed its schema but cannot be used: empty, or
// about another year. Same safe `reason` as FetchError.
export class DataError extends Error {
  constructor({ source, kind }) {
    super(`${source}: ${kind}`);
    Object.assign(this, { name: 'DataError', source, kind, reason: this.message });
  }
}

const RETRYABLE = new Set(['network', 'timeout', 'rate-limited', 'server']);

// A bot-check page (loc.gov answers 403 with a CAPTCHA under load). Not
// retried: a request during the block restarts its countdown.
const CHALLENGE = /captcha|just a moment|challenges\.cloudflare\.com/i;

// Retry-After is seconds or an HTTP date; null when absent or unreadable.
export function parseRetryAfter(value, nowMs = Date.now()) {
  if (value == null || value === '') return null;
  if (/^\d+$/.test(value.trim())) return Number(value) * 1000;
  const at = Date.parse(value);
  return Number.isNaN(at) ? null : Math.max(0, at - nowMs);
}

// Where a request went, for logs: host and path only, never the query.
const where = (url) => {
  const u = new URL(url);
  return `${u.host}${u.pathname}`;
};

export function createClient({
  source, perSecond, burst = 1, userAgent, fetch, cache, log = () => {},
  timeoutMs = 20_000, maxAttempts = 4, baseDelayMs = 500, maxDelayMs = 30_000,
  maxRetryAfterMs = 120_000, maxBytes = 8 * 1024 * 1024,
  sleep = abortableSleep, random = Math.random, now = () => new Date(), bucket,
}) {
  if (!userAgent) throw new Error(`fetch: ${source} needs a User-Agent`);
  const limiter = bucket ?? createBucket({ perSecond, burst, sleep });
  const inflight = new Map();
  const stats = { network: 0, cached: 0 };

  // One attempt: a parsed, checked body, or { kind, status, retryAfterMs }.
  async function attempt({ url, method, body, headers, schema, parse }, signal) {
    await limiter.take(signal);
    const deadline = AbortSignal.timeout(timeoutMs);
    const both = signal ? AbortSignal.any([signal, deadline]) : deadline;
    let res;
    let text;
    try {
      stats.network += 1;
      res = await fetch(url, {
        method, body, signal: both,
        headers: { 'User-Agent': userAgent, Accept: 'application/json', ...headers },
      });
      text = await res.text();
    } catch {
      if (signal?.aborted) throw signal.reason;
      return { kind: deadline.aborted ? 'timeout' : 'network' };
    }
    if (res.status === 429 || (res.status === 503 && res.headers.get('retry-after'))) {
      return { kind: 'rate-limited', status: res.status, retryAfterMs: parseRetryAfter(res.headers.get('retry-after'), now().getTime()) };
    }
    if (res.status === 403 && CHALLENGE.test(text)) return { kind: 'blocked', status: res.status };
    if (res.status >= 500) return { kind: 'server', status: res.status };
    if (!res.ok) return { kind: 'http', status: res.status };
    if (text.length > maxBytes) return { kind: 'too-large' };
    let data;
    try {
      data = parse(text);
    } catch {
      return { kind: 'malformed' };
    }
    const errors = validate(schema, data);
    if (errors.length) return { kind: 'shape', detail: `${errors[0].path} ${errors[0].message}` };
    return { ok: true, data, text };
  }

  async function load(req, key) {
    const { year, topic, signal } = req;
    for (let n = 1; ; n += 1) {
      const result = await attempt(req, signal);
      if (result.ok) {
        const fetchedAt = now().toISOString();
        cache?.set(source, key, { body: result.text, fetchedAt });
        return { data: result.data, fetchedAt };
      }
      const { kind, status, retryAfterMs, detail } = result;
      log({ source, year, topic, kind, attempt: n, status, at: where(req.url), detail });
      const last = n >= maxAttempts || !RETRYABLE.has(kind) || retryAfterMs > maxRetryAfterMs;
      if (last) throw new FetchError({ source, kind, attempts: n, status });
      const backoff = Math.min(maxDelayMs, baseDelayMs * 2 ** (n - 1));
      await sleep(retryAfterMs ?? backoff / 2 + random() * (backoff / 2), signal);
    }
  }

  // GET or POST one resource, parsed by `parse` (JSON by default) and checked
  // against `schema`: { data, fetchedAt }.
  async function request({ url, method = 'GET', body, headers, schema, parse = JSON.parse, year, topic, signal }) {
    const key = cacheKey(method, url, body);
    const hit = cache?.get(source, key);
    if (hit) {
      try {
        const data = parse(hit.body);
        if (!validate(schema, data).length) {
          stats.cached += 1;
          return { data, fetchedAt: hit.fetchedAt };
        }
      } catch { /* a bad cache entry is refetched */ }
      log({ source, year, topic, kind: 'cache-invalid', attempt: 0, at: where(url) });
    }
    // Two sources asking for the same thing at once share one request.
    if (!inflight.has(key)) {
      const pending = load({ url, method, body, headers, schema, parse, year, topic, signal }, key);
      inflight.set(key, pending);
      pending.then(() => inflight.delete(key), () => inflight.delete(key));
    }
    return inflight.get(key);
  }

  return { source, request, stats };
}
