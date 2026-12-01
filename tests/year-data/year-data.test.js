import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RETRY } from '../../src/year-data/request.js';
import { createYearFetcher } from '../../src/year-data/fetch-year.js';
import { createInlineTransport } from '../../src/year-data/transport.js';
import { createYearCache } from '../../src/year-data/year-cache.js';
import { createYearData, likelyNext } from '../../src/year-data/year-data.js';
import { BASE, dataFetch, file, manualFrames, ok, settle, status } from './fake-net.js';

// A year layer over the fake network, with frames and idle time by hand.
function setup({ override, perTick = 2, cacheSize, retry = { attempts: 1 } } = {}) {
  const net = dataFetch(override);
  const frames = manualFrames();
  const idle = [];
  const logs = [];
  const data = createYearData({
    transport: createInlineTransport({ fetchYear: createYearFetcher({ fetch: net.fetch, base: BASE, retry, random: () => 0.5 }) }),
    schedule: frames.schedule,
    perTick,
    cache: cacheSize ? createYearCache({ size: cacheSize }) : undefined,
    idle: (fn) => (idle.push(fn), () => idle.splice(idle.indexOf(fn), 1)),
    log: (r) => logs.push(r),
    fallbackLoader: () => Promise.reject(new Error('fallback used')),
  });
  const seen = [];
  data.subscribe((s) => seen.push(s));
  // Runs network and frames until nothing is left to do.
  async function drain() {
    for (let i = 0; i < 40; i++) {
      await settle();
      if (!frames.waiting) break;
      frames.frame();
    }
  }
  return { net, frames, data, seen, idle, logs, drain };
}

// The tests below use 1955: its committed index has a build-time gap
// (news, until the Library of Congress build gets through).
const readyTopics = (s) => Object.entries(s.topics).filter(([, t]) => t.state === 'ready').map(([k]) => k);

test('select shows loading at once, and pins fill in batch by batch, one batch per frame', async () => {
  const { data, frames, seen, drain } = setup({ perTick: 1 });
  data.select(1955);
  assert.equal(data.state.status, 'loading');
  assert.equal(seen.length, 1);
  await settle();
  const before = data.state.revision;
  assert.ok(frames.waiting, 'results wait for a frame instead of landing mid-frame');
  assert.equal(data.state.revision, before);
  frames.frame();
  assert.equal(data.state.indexed, true, 'the first frame applies only the index');
  assert.equal(readyTopics(data.state).length, 0);
  frames.frame();
  assert.equal(readyTopics(data.state).length, 1, 'then one pin per frame');
  await drain();
  assert.equal(data.state.status, 'partial');
  assert.deepEqual(readyTopics(data.state).sort(), ['events', 'movies', 'music', 'mystery', 'people', 'prices']);
  const counts = seen.map((s) => readyTopics(s).length);
  assert.deepEqual(counts, [...counts].sort((a, b) => a - b), 'pins only ever get added');
});

test('a slow topic never blocks the others', async () => {
  const { data, net, drain } = setup({ override: (p) => (p === '1955/music.json' ? 'hold' : undefined) });
  data.select(1955);
  await drain();
  assert.equal(data.state.topics.music.state, 'loading');
  assert.equal(readyTopics(data.state).length, 5);
  assert.equal(data.state.status, 'loading');
  net.release('1955/music.json', ok(file(1955, 'music')));
  await drain();
  assert.equal(data.state.topics.music.state, 'ready');
  assert.equal(data.state.status, 'partial');
});

test('a blocked topic file shows its failed state and a structured log; the rest work', async () => {
  const { data, logs, drain } = setup({ override: (p) => (p === '1955/movies.json' ? new TypeError('blocked') : undefined) });
  data.select(1955);
  await drain();
  assert.equal(data.state.topics.movies.state, 'failed');
  assert.equal(data.state.topics.movies.kind, 'failed');
  assert.equal(readyTopics(data.state).length, 5);
  assert.deepEqual(logs, [{ level: 'warn', scope: 'year-data', event: 'topic-failed', year: 1955, topic: 'movies', kind: 'failed', message: 'blocked' }]);
});

test('a topic that never answers times out into its failed state; the board is not held up', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { data, drain } = setup({ override: (p) => (p === '1955/people.json' ? 'hold' : undefined) });
  data.select(1955);
  await drain();
  assert.equal(data.state.topics.people.state, 'loading');
  assert.equal(readyTopics(data.state).length, 5, 'everything else is already up');
  t.mock.timers.tick(RETRY.timeoutMs);
  await drain();
  assert.equal(data.state.topics.people.state, 'failed');
  assert.equal(data.state.topics.people.kind, 'timeout');
  assert.equal(data.state.status, 'partial');
});

test('a topic that hits a 503 retries with backoff and then shows', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let n = 0;
  const { data, net, drain } = setup({
    retry: {},
    override: (p) => (p === '1955/events.json' && n++ === 0 ? status(503) : undefined),
  });
  data.select(1955);
  await drain();
  assert.equal(data.state.topics.events.state, 'loading', 'waiting out the backoff');
  t.mock.timers.tick(RETRY.capMs);
  await drain();
  assert.equal(data.state.topics.events.state, 'ready');
  assert.equal(net.paths().filter((p) => p === '1955/events.json').length, 2);
});

test('redialing aborts every in-flight request for the old year', async () => {
  const { data, net, drain } = setup({ override: (p) => (p.startsWith('1950/') && !p.endsWith('index.json') ? 'hold' : undefined) });
  data.select(1950);
  await settle();
  const old = net.calls.filter((c) => c.path.startsWith('1950/') && !c.path.endsWith('index.json'));
  assert.ok(old.length > 0);
  data.select(1955);
  assert.ok(old.every((c) => c.signal.aborted), 'every 1950 request was aborted');
  await drain();
  assert.equal(data.state.year, 1955);
  assert.ok(!net.calls.some((c) => c.path.startsWith('1950/') && !c.signal.aborted && !c.path.endsWith('index.json') && !old.includes(c)),
    'no new 1950 request after the redial');
});

test('a late result for an old year is dropped, never shown', async () => {
  // The server answers 1950/events after the client gave up on it.
  const { data, net, seen, drain } = setup({ override: (p) => (p === '1950/events.json' ? 'late' : undefined) });
  data.select(1950);
  await settle();
  data.select(1955);
  net.release('1950/events.json', ok(file(1950, 'events')));
  await drain();
  assert.equal(data.state.year, 1955);
  const after = seen.slice(seen.findIndex((s) => s.year === 1955));
  assert.ok(after.every((s) => s.year === 1955), 'no 1950 state after the switch');
  await assert.rejects(data.loader(1950, 'events'), /fallback used/, 'the late file was not cached either');
});

// A transport that ignores abort and keeps every run's `emit`, so the
// store's own token check is the only thing between old years and the board.
function stubbornTransport() {
  const runs = [];
  return {
    runs,
    run: (year, { emit }) => new Promise((resolve, reject) => runs.push({ year, emit, resolve, reject })),
    dispose() {},
  };
}

const card = { count: 1, generatedAt: null, age: null, quality: { level: null, label: null, counts: {} } };
const indexOf = (year) => ({ year, generatedAt: null, topics: [{ topic: 'music' }, { topic: 'movies' }], unavailable: [{ topic: 'news', status: 'missing', reason: null }] });

test('fast redial 1950 → 1955 → 2001 with frames between: the token drops every stale result', async () => {
  const transport = stubbornTransport();
  const frames = manualFrames();
  const data = createYearData({ transport, schedule: frames.schedule, idle: () => () => {}, log() {}, fallbackLoader: () => Promise.reject(new Error('fallback used')) });
  const seen = [];
  data.subscribe((s) => seen.push(s));
  data.select(1950);
  transport.runs[0].emit({ type: 'index', index: indexOf(1950) });
  frames.frame();
  data.select(1955);
  frames.frame();
  data.select(2001);
  const from2001 = seen.length - 1;
  // Old runs answer after the switch, between and after frames.
  transport.runs[0].emit({ type: 'topic', topic: 'music', data: { artifacts: [] }, card });
  transport.runs[1].emit({ type: 'index', index: indexOf(1955) });
  frames.frame();
  transport.runs[2].emit({ type: 'index', index: indexOf(2001) });
  transport.runs[1].emit({ type: 'topic', topic: 'movies', data: { artifacts: [] }, card });
  transport.runs[2].emit({ type: 'topic', topic: 'music', data: { artifacts: [] }, card });
  for (let i = 0; i < 5; i++) frames.frame();
  assert.ok(seen.slice(from2001).every((s) => s.year === 2001), 'nothing but 2001 after the last dial');
  assert.deepEqual(readyTopics(data.state), ['music']);
  assert.equal(data.state.topics.movies.state, 'loading', 'the 1955 movies file never landed on 2001');
  await assert.rejects(data.loader(1950, 'music'), /fallback used/, 'and was not cached');
  data.dispose();
});

test('a transport failure that is not an abort fails what is loading, with a log record', async () => {
  const transport = stubbornTransport();
  const frames = manualFrames();
  const logs = [];
  const data = createYearData({ transport, schedule: frames.schedule, idle: () => () => {}, log: (r) => logs.push(r) });
  data.select(1955);
  transport.runs[0].emit({ type: 'index', index: indexOf(1955) });
  transport.runs[0].emit({ type: 'topic', topic: 'music', data: { artifacts: [] }, card });
  transport.runs[0].reject(Object.assign(new Error('worker crashed'), { kind: 'failed' }));
  await settle();
  for (let i = 0; i < 5; i++) frames.frame();
  assert.equal(data.state.topics.music.state, 'ready', 'what arrived stays');
  assert.equal(data.state.topics.movies.state, 'failed');
  assert.equal(data.state.topics.news.state, 'missing', 'known gaps stay as they are');
  assert.equal(data.state.status, 'partial');
  assert.deepEqual(logs.map((r) => [r.event, r.kind, r.message]), [['index-failed', 'failed', 'worker crashed']]);
  data.dispose();
});

test('a retry while results are still queued: every pin settles, none stays loading', async () => {
  const { data, frames, drain } = setup({ perTick: 1, override: (p) => (p === '1955/movies.json' ? new TypeError('blocked') : undefined) });
  data.select(1955);
  await settle();
  frames.frame();
  assert.ok(Object.values(data.state.topics).some((t) => t.state === 'loading'), 'results are still queued');
  data.retry();
  await drain();
  assert.equal(data.state.status, 'partial');
  assert.ok(Object.values(data.state.topics).every((t) => t.state !== 'loading'));
  assert.equal(readyTopics(data.state).length, 5);
});

test('opening a topic the index marks failed at build time does not restart the year', async () => {
  const { data, net, drain } = setup();
  data.select(1955);
  await drain();
  const calls = net.calls.length;
  await assert.rejects(data.loader(1955, 'news'), (e) => e.kind === 'failed');
  await assert.rejects(data.loader(1955, 'news'), (e) => e.kind === 'failed');
  await drain();
  assert.equal(net.calls.length, calls);
});

test('a listener that throws once is logged; it and the others keep getting updates', async () => {
  const { data, logs, drain } = setup();
  let thrown = false;
  const calls = [];
  data.subscribe((s) => {
    calls.push(s.revision);
    if (!thrown) {
      thrown = true;
      throw new Error('board broke');
    }
  });
  data.select(1955);
  await drain();
  assert.ok(calls.length > 2, 'later updates still arrive');
  assert.equal(data.state.status, 'partial');
  assert.deepEqual(logs.filter((r) => r.event === 'listener-failed').map((r) => r.message), ['board broke']);
});

test('dispose settles a panel load still waiting, as aborted', async () => {
  const { data } = setup({ override: () => 'hold' });
  data.select(1955);
  const waiting = data.loader(1955, 'music');
  data.dispose();
  await assert.rejects(waiting, (e) => e.kind === 'aborted');
});

test('dialing the same year again keeps what is loading; a retry refetches only what failed', async () => {
  let blocked = true;
  const { data, net, drain } = setup({ override: (p) => (p === '1955/mystery.json' && blocked ? new TypeError('down') : undefined) });
  data.select(1955);
  await drain();
  const calls = net.calls.length;
  data.select(1955);
  await drain();
  assert.equal(net.calls.length, calls, 'same year: nothing restarted');
  blocked = false;
  const music = data.state.topics.music;
  data.retry();
  assert.equal(data.state.topics.mystery.state, 'loading', 'the failed pin shows loading again');
  assert.equal(data.state.topics.music, music, 'a ready pin is untouched: no flash');
  await drain();
  assert.equal(data.state.topics.mystery.state, 'ready');
  assert.equal(data.state.topics.music, music);
  assert.deepEqual(net.paths().slice(calls).sort(), ['1955/index.json', '1955/mystery.json']);
});

test("the panel's quiet retry on a failed topic really refetches it", async () => {
  let blocked = true;
  const { data, drain } = setup({ override: (p) => (p === '1955/movies.json' && blocked ? new TypeError('down') : undefined) });
  data.select(1955);
  const first = assert.rejects(data.loader(1955, 'movies'), (e) => e.kind === 'failed');
  await drain();
  await first;
  blocked = false;
  const second = data.loader(1955, 'movies');
  await drain();
  assert.equal((await second).topic, 'movies');
});

test('a year seen before comes from memory, still batched, without refetching topics', async () => {
  const { data, net, frames, drain } = setup();
  data.select(1955);
  await drain();
  data.select(1956);
  await drain();
  const calls = net.calls.length;
  data.select(1955);
  assert.equal(data.state.status, 'loading');
  frames.frame();
  await drain();
  assert.equal(net.calls.length, calls);
  assert.equal(data.state.status, 'partial');
});

test('the memory cache is bounded: twenty switches keep at most its size', async () => {
  const cache = createYearCache({ size: 3 });
  const net = dataFetch();
  const frames = manualFrames();
  const data = createYearData({
    transport: createInlineTransport({ fetchYear: createYearFetcher({ fetch: net.fetch, base: BASE, retry: { attempts: 1 } }) }),
    schedule: frames.schedule,
    cache,
    idle: () => () => {},
    log() {},
  });
  for (let y = 1960; y < 1980; y++) {
    data.select(y);
    for (let i = 0; i < 10; i++) (await settle(), frames.frame());
  }
  assert.equal(cache.size, 3);
  assert.ok(cache.has(1979));
  data.dispose();
});

test('the panel loader waits for its topic in the current year and fails with the topic state', async () => {
  const { data, drain } = setup();
  data.select(1955);
  const movies = data.loader(1955, 'movies');
  const news = assert.rejects(data.loader(1955, 'news'), (e) => e.kind === 'failed');
  await drain();
  assert.equal((await movies).topic, 'movies');
  await news;
  const controller = new AbortController();
  data.select(1990);
  const waiting = data.loader(1990, 'music', { signal: controller.signal });
  controller.abort();
  await assert.rejects(waiting, (e) => e.kind === 'aborted');
});

test('once a year settles, its neighbours prefetch when idle; choosing a year cancels it', async () => {
  const { data, net, idle, drain } = setup({ override: (p) => (p.startsWith('1954/') && !p.endsWith('index.json') ? 'hold' : undefined) });
  data.select(1955);
  await drain();
  assert.equal(idle.length, 1);
  assert.deepEqual(likelyNext(1955), [1956, 1954]);
  idle.shift()();
  await drain();
  assert.ok(net.paths().includes('1956/music.json'));
  const held = net.calls.filter((c) => c.path.startsWith('1954/') && !c.path.endsWith('index.json'));
  assert.ok(held.length > 0);
  data.select(1956);
  assert.ok(held.every((c) => c.signal.aborted), 'prefetch is cancelled by a real choice');
  const before = net.calls.length;
  await drain();
  assert.ok(net.calls.slice(before).every((c) => c.path === '1956/index.json' || !c.path.startsWith('1956/')), '1956 came from the prefetch');
  assert.equal(data.state.status, 'partial');
  assert.deepEqual(likelyNext(2025), [2024]);
});

test('dispose aborts loads, stops frames and drops listeners', async () => {
  const { data, net, frames, seen } = setup({ override: () => 'hold' });
  data.select(1955);
  await settle();
  const count = seen.length;
  data.dispose();
  assert.ok(net.calls.every((c) => c.signal.aborted));
  assert.equal(frames.waiting, false);
  assert.equal(data.state, null);
  assert.equal(seen.length, count);
});
