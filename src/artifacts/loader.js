// Loads one topic file (data/{year}/{topic}.json) for the panel and for the
// year worker. Each request has a deadline and retries transient failures
// (src/year-data/request.js). Loaded topics are cached unless `cache` is
// null; failures are not, so a quiet retry really retries. Errors carry a
// `kind` ('offline', 'timeout', 'failed' or 'aborted') that decides whether
// a retry can help; the player never sees it.
// `version` (the index's contentVersion) makes the URL change whenever the
// file does, so the HTTP cache never serves an old topic under a new index.
import { judgeYear } from '../dial/year.js';
import { fetchJson, requestError } from '../year-data/request.js';
import { readTopicFile } from '../year-data/read-topic.js';
import { TOPICS } from './copy.js';

export { MAX_ARTIFACTS } from '../year-data/read-topic.js';

const VERSION = /^[a-z0-9]{1,40}$/;

export function createTopicLoader({
  fetch = globalThis.fetch?.bind(globalThis),
  base = new URL('/data/', globalThis.location?.href ?? 'http://localhost/').href,
  online = () => globalThis.navigator?.onLine !== false,
  retry,
  random,
  cache = new Map(),
} = {}) {
  return async function load(year, topic, { signal, version } = {}) {
    if (!TOPICS.includes(topic)) throw requestError('failed', `unknown topic ${topic}`);
    if (judgeYear(String(year)).kind !== 'valid') throw requestError('failed', `year ${year} is out of range`);
    const key = `${year}/${topic}`;
    if (cache?.has(key)) return cache.get(key);

    const url = new URL(`${key}.json`, base);
    if (typeof version === 'string' && VERSION.test(version)) url.searchParams.set('v', version);
    // Checked and cleaned as untrusted input (read-topic.js).
    const data = readTopicFile(await fetchJson(url.href, { fetch, signal, online, retry, random }), year, topic);
    if (!data) throw requestError('failed', 'topic file does not match');
    cache?.set(key, data);
    return data;
  };
}
