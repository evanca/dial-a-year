import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trackLoad } from '../../src/artifacts/load-view.js';

// A loader the test resolves or rejects by hand.
function deferred() {
  let resolve, reject;
  const promise = new Promise((res, rej) => ((resolve = res), (reject = rej)));
  return { loader: () => promise, resolve, reject };
}

function run(d, isCurrent = () => true) {
  const seen = [];
  const done = trackLoad(d.loader, { year: 1985, topic: 'movies' }, { isCurrent, show: (view, value) => seen.push([view, value]) });
  return { seen, done };
}

test('loading shows at once, before the loader answers (fix 1)', () => {
  const { seen } = run(deferred());
  assert.deepEqual(seen, [['loading', undefined]]);
});

test('loading, then loaded', async () => {
  const d = deferred();
  const { seen, done } = run(d);
  d.resolve({ artifacts: [] });
  await done;
  assert.deepEqual(seen.map(([v]) => v), ['loading', 'loaded']);
});

test('loading, then failed with the error kind', async () => {
  const d = deferred();
  const { seen, done } = run(d);
  d.reject(Object.assign(new Error('x'), { kind: 'offline' }));
  await done;
  assert.deepEqual(seen, [['loading', undefined], ['failed', 'offline']]);
});

test('an aborted load or one that is no longer current changes nothing', async () => {
  const aborted = deferred();
  const a = run(aborted);
  aborted.reject(Object.assign(new Error('x'), { kind: 'aborted' }));
  await a.done;
  assert.deepEqual(a.seen.map(([v]) => v), ['loading']);

  let current = true;
  const stale = deferred();
  const b = run(stale, () => current);
  current = false; // a newer open or a close
  stale.resolve({ artifacts: [] });
  await b.done;
  assert.deepEqual(b.seen.map(([v]) => v), ['loading']);
});
