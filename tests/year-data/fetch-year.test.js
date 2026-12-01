import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createYearFetcher } from '../../src/year-data/fetch-year.js';
import { BASE, dataFetch, file, ok, settle, status } from './fake-net.js';

const noRetry = { attempts: 1 };

function collect() {
  const events = [];
  return { events, emit: (e) => events.push(e), types: () => events.map((e) => (e.topic ? `${e.type}:${e.topic}` : e.type)) };
}

test('the index comes first, then each topic is reported the moment it arrives', async () => {
  const net = dataFetch((path) => (path === '1985/music.json' || path === '1985/news.json' ? 'hold' : undefined));
  const fetchYear = createYearFetcher({ fetch: net.fetch, base: BASE, retry: noRetry });
  const { events, emit, types } = collect();
  const done = fetchYear(1985, { emit });
  await settle();
  assert.deepEqual(types(), ['index'], 'the first two files are held, so nothing else is in yet');
  net.release('1985/news.json', ok(file(1985, 'news')));
  await settle();
  assert.equal(types()[1], 'topic:news', 'news arrived first and is reported first');
  assert.ok(types().length > 2, 'its free slot carried on with the next topics');
  assert.ok(!types().includes('topic:music'), 'music is still held and never waited on');
  net.release('1985/music.json', ok(file(1985, 'music')));
  await done;
  assert.deepEqual(new Set(types()), new Set(['index', 'topic:news', 'topic:movies', 'topic:music', 'topic:events', 'topic:prices', 'topic:people']));
  const movies = events.find((e) => e.topic === 'movies');
  assert.equal(movies.card.count, 10);
  assert.match(movies.card.age, /^Gathered \d{1,2} [A-Z][a-z]{2} \d{4}$/);
});

test('topics load at most two at a time, each with its index version', async () => {
  const net = dataFetch((path) => (path.endsWith('index.json') ? undefined : 'hold'));
  const fetchYear = createYearFetcher({ fetch: net.fetch, base: BASE, retry: noRetry });
  const controller = new AbortController();
  const done = fetchYear(1985, { signal: controller.signal, emit() {} });
  await settle();
  const topicCalls = net.calls.filter((c) => !c.path.endsWith('index.json'));
  assert.equal(topicCalls.length, 2);
  // The first two topics of the committed 1985 index, whatever was rebuilt last.
  assert.deepEqual(topicCalls.map((c) => c.version), file(1985, 'index').topics.slice(0, 2).map((t) => t.contentVersion));
  controller.abort(); // the held files would otherwise wait out their deadlines
  await assert.rejects(done, (e) => e.kind === 'aborted');
});

test('one blocked topic file fails on its own; the rest of the year still arrives', async () => {
  const net = dataFetch((path) => (path === '1985/movies.json' ? status(404) : undefined));
  const fetchYear = createYearFetcher({ fetch: net.fetch, base: BASE, retry: noRetry });
  const { events, emit } = collect();
  await fetchYear(1985, { emit });
  const failed = events.filter((e) => e.type === 'topic-failed');
  assert.deepEqual(failed.map((e) => [e.topic, e.kind]), [['movies', 'failed']]);
  // 1985 has six pins (no reported mystery); one failed, five arrive.
  assert.equal(events.filter((e) => e.type === 'topic').length, 5);
});

test('a topic file for the wrong year is refused as failed', async () => {
  const net = dataFetch((path) => (path === '1985/people.json' ? ok({ year: 1999, topic: 'people', artifacts: [] }) : undefined));
  const fetchYear = createYearFetcher({ fetch: net.fetch, base: BASE, retry: noRetry });
  const { events, emit } = collect();
  await fetchYear(1985, { emit });
  assert.equal(events.find((e) => e.topic === 'people').type, 'topic-failed');
});

test('a missing or broken index is one index-failed event, and no topic is fetched', async () => {
  for (const answer of [status(404), ok({ year: 1999, topics: [] })]) {
    const net = dataFetch((path) => (path === '1985/index.json' ? answer : undefined));
    const { events, emit } = collect();
    await createYearFetcher({ fetch: net.fetch, base: BASE, retry: noRetry })(1985, { emit });
    assert.deepEqual(events.map((e) => e.type), ['index-failed']);
    assert.equal(net.calls.length, 1);
  }
});

test('topics the caller already holds are skipped', async () => {
  const net = dataFetch();
  await createYearFetcher({ fetch: net.fetch, base: BASE, retry: noRetry })(1985, { emit() {}, skip: ['music', 'movies', 'events'] });
  assert.deepEqual(net.paths().sort(), ['1985/index.json', '1985/news.json', '1985/people.json', '1985/prices.json']);
});

test('aborting stops the year: no more requests, no more events, and it rejects as aborted', async () => {
  const net = dataFetch((path) => (path === '1985/music.json' ? 'hold' : undefined));
  const controller = new AbortController();
  const { types, emit } = collect();
  const done = createYearFetcher({ fetch: net.fetch, base: BASE, retry: noRetry })(1985, { signal: controller.signal, emit });
  await settle();
  const before = net.calls.length;
  controller.abort();
  await assert.rejects(done, (e) => e.kind === 'aborted');
  const seen = types();
  await settle();
  assert.equal(net.calls.length, before, 'no request after the abort');
  assert.deepEqual(types(), seen);
  assert.ok(!seen.includes('topic:music'));
});
