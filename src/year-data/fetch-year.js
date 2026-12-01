// Fetches one year progressively: index.json first, then each listed topic
// file on its own, reporting every result the moment it settles. Runs in the
// data worker (worker.js) or, where workers are missing, inline. Fetching,
// parsing and summarising all happen here, so the main thread only receives
// ready results.
//
// Events passed to `emit`:
//   { type: 'index', index }                      the year's topic list
//   { type: 'index-failed', kind, message }       no usable index
//   { type: 'topic', topic, data, card }          one topic is ready
//   { type: 'topic-failed', topic, kind, message }
import { createTopicLoader } from '../artifacts/loader.js';
import { fetchJson, requestError } from './request.js';
import { cardFor } from './topic-file.js';
import { readIndex } from './year-index.js';

// Two at a time: on a slow link the first pins fill in sooner than if six
// files shared the bandwidth, and a fast link is barely slower.
export const CONCURRENCY = 2;

export function createYearFetcher({ fetch = globalThis.fetch?.bind(globalThis), base, online, retry, random } = {}) {
  base ??= new URL('/data/', globalThis.location?.href ?? 'http://localhost/').href;
  // No cache here: the main thread keeps loaded years, the browser the files.
  const loadTopic = createTopicLoader({ fetch, base, online, retry, random, cache: null });
  const options = { fetch, online, retry, random };

  async function index(year, signal) {
    const url = new URL(`${year}/index.json`, base).href;
    // index.json is short-cached on the CDN; it names the current versions.
    const doc = await fetchJson(url, { ...options, signal, init: { cache: 'no-cache' } });
    const parsed = readIndex(doc, year);
    if (!parsed) throw requestError('failed', 'index does not match');
    return parsed;
  }

  // `skip` lists topics the caller already holds, so a cached topic is not
  // fetched again. Resolves when every topic has settled; rejects only when
  // aborted.
  return async function fetchYear(year, { signal, emit, skip = [] }) {
    let parsed;
    try {
      parsed = await index(year, signal);
    } catch (err) {
      if (err.kind === 'aborted') throw err;
      emit({ type: 'index-failed', kind: err.kind ?? 'failed', message: err.message });
      return;
    }
    emit({ type: 'index', index: parsed });
    const queue = parsed.topics.filter((t) => !skip.includes(t.topic));
    async function worker() {
      while (queue.length && !signal?.aborted) {
        const { topic, version } = queue.shift();
        try {
          const data = await loadTopic(year, topic, { signal, version });
          emit({ type: 'topic', topic, data, card: cardFor(data) });
        } catch (err) {
          if (err.kind === 'aborted') return;
          emit({ type: 'topic-failed', topic, kind: err.kind ?? 'failed', message: err.message });
        }
      }
    }
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    if (signal?.aborted) throw requestError('aborted', 'aborted');
  };
}
