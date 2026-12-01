import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createTopicLoader } from '../../src/artifacts/loader.js';

const sample = JSON.parse(readFileSync(new URL('../../data/1985/movies.json', import.meta.url)));

function fakeFetch(routes) {
  const calls = [];
  const fetch = async (url, { signal } = {}) => {
    calls.push(String(url));
    if (signal?.aborted) throw new DOMException('aborted', 'AbortError');
    const route = routes[String(url)];
    if (route instanceof Error) throw route;
    if (route === undefined) return { ok: false, status: 404, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => structuredClone(route) };
  };
  return { fetch, calls };
}

const URL_1985 = 'https://d.test/data/1985/movies.json';

test('loads a topic file from data/{year}/{topic}.json', async () => {
  const { fetch, calls } = fakeFetch({ [URL_1985]: sample });
  const load = createTopicLoader({ fetch, base: 'https://d.test/data/' });
  const topic = await load(1985, 'movies');
  assert.equal(topic.artifacts.length, sample.artifacts.length);
  assert.deepEqual(calls, [URL_1985]);
});

test('a loaded topic is cached; a failed one is not', async () => {
  const { fetch, calls } = fakeFetch({ [URL_1985]: sample });
  const load = createTopicLoader({ fetch, base: 'https://d.test/data/' });
  await load(1985, 'movies');
  await load(1985, 'movies');
  await assert.rejects(load(1985, 'music'));
  await assert.rejects(load(1985, 'music'));
  assert.equal(calls.length, 3);
});

test('unknown topics and years outside the dial never fetch', async () => {
  const { fetch, calls } = fakeFetch({});
  const load = createTopicLoader({ fetch, base: 'https://d.test/data/' });
  await assert.rejects(load(1985, '../secrets'), (e) => e.kind === 'failed');
  await assert.rejects(load(1200, 'movies'), (e) => e.kind === 'failed');
  assert.deepEqual(calls, []);
});

test('a file for another year or topic, or without artifacts, is rejected', async () => {
  for (const bad of [{ ...sample, year: 1999 }, { ...sample, topic: 'music' }, { ...sample, artifacts: 'x' }, null]) {
    const { fetch } = fakeFetch({ [URL_1985]: bad });
    const load = createTopicLoader({ fetch, base: 'https://d.test/data/' });
    await assert.rejects(load(1985, 'movies'), (e) => e.kind === 'failed');
  }
});

test('a network error while offline is reported as offline', async () => {
  const { fetch } = fakeFetch({ [URL_1985]: new TypeError('Failed to fetch') });
  const offline = createTopicLoader({ fetch, base: 'https://d.test/data/', online: () => false });
  await assert.rejects(offline(1985, 'movies'), (e) => e.kind === 'offline');
  const online = createTopicLoader({ fetch, base: 'https://d.test/data/', online: () => true, retry: { attempts: 1 } });
  await assert.rejects(online(1985, 'movies'), (e) => e.kind === 'failed');
});

test('an aborted load rejects as aborted and is not cached', async () => {
  const { fetch, calls } = fakeFetch({ [URL_1985]: sample });
  const load = createTopicLoader({ fetch, base: 'https://d.test/data/' });
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(load(1985, 'movies', { signal: controller.signal }), (e) => e.kind === 'aborted');
  assert.equal(calls.length, 0, 'an already-aborted load never fetches');
  await load(1985, 'movies');
  assert.equal(calls.length, 1);
});

test('the index version goes on the URL, so a changed file is a new cache entry', async () => {
  const { fetch, calls } = fakeFetch({ [`${URL_1985}?v=5d42691394f8`]: sample });
  const load = createTopicLoader({ fetch, base: 'https://d.test/data/' });
  await load(1985, 'movies', { version: '5d42691394f8' });
  await assert.rejects(createTopicLoader({ fetch, base: 'https://d.test/data/' })(1985, 'movies', { version: '../x' }));
  assert.deepEqual(calls, [`${URL_1985}?v=5d42691394f8`, URL_1985]);
});
