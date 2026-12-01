import { test, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { backoffMs, fetchJson, RETRY } from '../../src/year-data/request.js';
import { fakeFetch, ok, settle, status } from './fake-net.js';

const URL_1985 = 'https://d.test/data/1985/index.json';
const half = () => 0.5;

beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));
afterEach(() => mock.timers.reset());

// Runs a request to the end while the clock moves in `step` ms jumps.
async function drive(promise, { step = 1000, max = 60 } = {}) {
  let result;
  promise.then((v) => (result = { v }), (e) => (result = { e }));
  for (let i = 0; i < max && !result; i++) {
    await settle();
    mock.timers.tick(step);
  }
  await settle();
  return result;
}

test('a request with no answer times out after its deadline and says timeout', async () => {
  const net = fakeFetch(() => 'hold');
  const pending = fetchJson(URL_1985, { fetch: net.fetch, retry: { attempts: 1 } });
  await settle();
  mock.timers.tick(RETRY.timeoutMs - 1);
  await settle();
  let done = false;
  pending.catch(() => (done = true));
  await settle();
  assert.equal(done, false, 'still waiting just before the deadline');
  mock.timers.tick(1);
  await assert.rejects(pending, (e) => e.kind === 'timeout');
  assert.equal(net.calls[0].signal.aborted, true, 'the timed-out request is cancelled');
});

test('a 503 then a good answer retries after a backoff and succeeds', async () => {
  let n = 0;
  const net = fakeFetch(() => (n++ === 0 ? status(503) : ok({ year: 1985 })));
  const pending = fetchJson(URL_1985, { fetch: net.fetch, random: half });
  await settle();
  assert.equal(net.calls.length, 1);
  mock.timers.tick(backoffMs(0, RETRY, half) - 1);
  await settle();
  assert.equal(net.calls.length, 1, 'no retry before the backoff ends');
  mock.timers.tick(1);
  await settle();
  assert.deepEqual(await pending, { year: 1985 });
  assert.equal(net.calls.length, 2);
});

test('timeouts and network errors retry up to the attempt limit, then fail', async () => {
  const net = fakeFetch(() => 'hold');
  const result = await drive(fetchJson(URL_1985, { fetch: net.fetch, random: half }));
  assert.equal(result.e.kind, 'timeout');
  assert.equal(net.calls.length, RETRY.attempts);

  const down = fakeFetch(() => new TypeError('Failed to fetch'));
  const failed = await drive(fetchJson(URL_1985, { fetch: down.fetch, random: half }));
  assert.equal(failed.e.kind, 'failed');
  assert.equal(down.calls.length, RETRY.attempts);
});

test('backoff grows exponentially and is capped', () => {
  const max = () => 0.999999;
  assert.ok(backoffMs(1, RETRY, max) > backoffMs(0, RETRY, max));
  assert.ok(backoffMs(2, RETRY, max) > backoffMs(1, RETRY, max));
  assert.ok(backoffMs(20, RETRY, max) <= RETRY.capMs);
  assert.ok(backoffMs(0, RETRY, () => 0) >= RETRY.baseMs / 2, 'jitter keeps at least half the wait');
});

test('a 429 waits for Retry-After; one asking too long gives up at once', async () => {
  let n = 0;
  const net = fakeFetch(() => (n++ === 0 ? status(429, { 'retry-after': '3' }) : ok({ fine: true })));
  const pending = fetchJson(URL_1985, { fetch: net.fetch, random: half });
  await settle();
  mock.timers.tick(2999);
  await settle();
  assert.equal(net.calls.length, 1);
  mock.timers.tick(1);
  await settle();
  assert.deepEqual(await pending, { fine: true });

  const greedy = fakeFetch(() => status(429, { 'retry-after': '600' }));
  await assert.rejects(fetchJson(URL_1985, { fetch: greedy.fetch }), (e) => e.status === 429);
  assert.equal(greedy.calls.length, 1);
});

test('a 404, other 4xx and a body that is not JSON fail at once, without retry', async () => {
  for (const answer of [status(404), status(403)]) {
    const net = fakeFetch(() => answer);
    await assert.rejects(fetchJson(URL_1985, { fetch: net.fetch }), (e) => e.kind === 'failed' && e.status === answer.status);
    assert.equal(net.calls.length, 1);
  }
  const garbled = fakeFetch(() => ({ ok: true, status: 200, json: async () => JSON.parse('<html>') }));
  await assert.rejects(fetchJson(URL_1985, { fetch: garbled.fetch }), (e) => e.kind === 'failed' && e.message === 'not JSON');
  assert.equal(garbled.calls.length, 1);
});

test('offline fails at once as offline, without retry', async () => {
  const net = fakeFetch(() => new TypeError('Failed to fetch'));
  await assert.rejects(fetchJson(URL_1985, { fetch: net.fetch, online: () => false }), (e) => e.kind === 'offline');
  assert.equal(net.calls.length, 1);
});

test('aborting during a request or a backoff stops at once and never fetches again', async () => {
  const net = fakeFetch(() => 'hold');
  const controller = new AbortController();
  const pending = fetchJson(URL_1985, { fetch: net.fetch, signal: controller.signal });
  await settle();
  controller.abort();
  await assert.rejects(pending, (e) => e.kind === 'aborted');

  const flaky = fakeFetch(() => status(500));
  const second = new AbortController();
  const waiting = fetchJson(URL_1985, { fetch: flaky.fetch, signal: second.signal, random: half });
  await settle();
  assert.equal(flaky.calls.length, 1, 'now in the backoff');
  second.abort();
  await assert.rejects(waiting, (e) => e.kind === 'aborted');
  mock.timers.tick(RETRY.capMs * 4);
  await settle();
  assert.equal(flaky.calls.length, 1);
});
