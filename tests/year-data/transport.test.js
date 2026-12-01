import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorkerTransport } from '../../src/year-data/transport.js';
import { settle } from './fake-net.js';

// A stand-in Worker: records what the page posts and lets the test answer.
function fakeWorker() {
  const listeners = { message: new Set(), error: new Set() };
  const posted = [];
  return {
    posted,
    terminated: false,
    addEventListener: (type, fn) => listeners[type].add(fn),
    removeEventListener: (type, fn) => listeners[type].delete(fn),
    postMessage: (msg) => posted.push(msg),
    terminate() {
      this.terminated = true;
    },
    reply: (data) => listeners.message.forEach((fn) => fn({ data })),
    fail: () => listeners.error.forEach((fn) => fn({ preventDefault() {} })),
  };
}

test('a run posts load, relays its events and resolves on done', async () => {
  const worker = fakeWorker();
  const transport = createWorkerTransport({ worker, base: 'https://d.test/data/' });
  const events = [];
  const done = transport.run(1985, { emit: (e) => events.push(e), skip: ['music'] });
  assert.deepEqual(worker.posted, [{ type: 'load', id: 1, year: 1985, base: 'https://d.test/data/', skip: ['music'] }]);
  worker.reply({ id: 1, event: { type: 'index' } });
  worker.reply({ id: 99, event: { type: 'topic', topic: 'stray' } });
  worker.reply({ id: 1, done: true });
  await done;
  assert.deepEqual(events, [{ type: 'index' }]);
  assert.equal(transport.kind, 'worker');
});

test('aborting tells the worker, rejects at once, and drops whatever arrives later', async () => {
  const worker = fakeWorker();
  const transport = createWorkerTransport({ worker });
  const controller = new AbortController();
  const events = [];
  const done = transport.run(1950, { signal: controller.signal, emit: (e) => events.push(e) });
  controller.abort();
  await assert.rejects(done, (e) => e.kind === 'aborted');
  assert.deepEqual(worker.posted.at(-1), { type: 'abort', id: 1 });
  worker.reply({ id: 1, event: { type: 'topic', topic: 'music' } });
  assert.deepEqual(events, [], 'the late 1950 result never reaches the page');
});

test('a worker error that is not an abort rejects with its kind, not as aborted', async () => {
  const worker = fakeWorker();
  const transport = createWorkerTransport({ worker });
  const done = transport.run(1985, { emit() {} });
  worker.reply({ id: 1, error: 'boom', kind: 'failed' });
  await assert.rejects(done, (e) => e.kind === 'failed' && e.message === 'boom');
});

test('a worker that fails to start hands open and later runs to the inline fallback', async () => {
  const worker = fakeWorker();
  const ran = [];
  const fallback = () => ({
    run: async (year, { emit }) => {
      ran.push(year);
      emit({ type: 'index', year });
    },
    dispose() {},
  });
  const transport = createWorkerTransport({ worker, fallback });
  const events = [];
  const first = transport.run(1985, { emit: (e) => events.push(e) });
  worker.fail();
  await first;
  await transport.run(2001, { emit: (e) => events.push(e) });
  assert.deepEqual(ran, [1985, 2001]);
  assert.equal(transport.kind, 'inline');
  assert.deepEqual(events.map((e) => e.year), [1985, 2001]);
});

test('dispose rejects open runs, unhooks and terminates the worker', async () => {
  const worker = fakeWorker();
  const transport = createWorkerTransport({ worker });
  const open = transport.run(1985, { emit() {} });
  transport.dispose();
  await assert.rejects(open, (e) => e.kind === 'aborted');
  assert.equal(worker.terminated, true);
  worker.reply({ id: 1, done: true });
  await settle();
});
