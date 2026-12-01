import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOPICS } from '../../src/artifacts/copy.js';
import { LOADING, shownState } from '../../src/board/presence.js';
import { QUIET_RETRY, createQuietRetry } from '../../src/board/quiet-retry.js';

const stateWith = (topics) => ({
  topics: Object.fromEntries(TOPICS.map((t) => [t, topics[t] ?? { state: 'ready', kind: null, card: { count: 3 } }])),
});
const failed = (kind = 'timeout') => ({ state: 'failed', kind, reason: null, card: null });

function rig({ online = true } = {}) {
  const timers = [];
  let retries = 0;
  let isOnline = online;
  const quiet = createQuietRetry({
    retry: () => retries++,
    later: (fn, ms) => timers.push({ fn, ms }),
    isOnline: () => isOnline,
  });
  return {
    quiet, timers,
    get retries() {
      return retries;
    },
    fire: () => timers.splice(0).forEach((t) => t.fn()),
    goOnline: () => (isOnline = true),
  };
}

test('presence: a pin only for loading or ready topics with artifacts, once indexed', () => {
  const ready = { state: 'ready', card: { count: 2 } };
  assert.equal(shownState(ready, { indexed: false }), null, 'nothing before the index');
  assert.equal(shownState(ready, { indexed: true }), ready);
  assert.equal(shownState({ state: 'loading' }, { indexed: true }).state, 'loading');
  assert.equal(shownState({ state: 'ready', card: { count: 0 } }, { indexed: true }), null, 'zero artifacts');
  assert.equal(shownState({ state: 'missing' }, { indexed: true, retrying: true }), null);
  assert.equal(shownState(failed(null), { indexed: true, retrying: true }), null, 'a build-time failure is never retried');
  assert.equal(shownState(failed(), { indexed: true, retrying: true }), LOADING);
  assert.equal(shownState(failed(), { indexed: true, retrying: false }), null);
});

test('rounds: a runtime failure is retried twice, later each time, then given up', () => {
  const r = rig();
  r.quiet.update(stateWith({ events: failed() }));
  assert.equal(r.quiet.retrying, true);
  assert.deepEqual(r.timers.map((t) => t.ms), [QUIET_RETRY.waitMs]);
  r.fire();
  assert.equal(r.retries, 1);
  r.quiet.update(stateWith({ events: failed() }));
  assert.deepEqual(r.timers.map((t) => t.ms), [QUIET_RETRY.waitMs * 2]);
  r.fire();
  assert.equal(r.retries, 2);
  r.quiet.update(stateWith({ events: failed() }));
  assert.equal(r.timers.length, 0);
  assert.equal(r.quiet.retrying, false, 'the pin leaves');
});

test('nothing failing or only build-time gaps: no retry', () => {
  const r = rig();
  r.quiet.update(stateWith({}));
  r.quiet.update(stateWith({ news: failed(null), mystery: { state: 'missing', kind: null } }));
  assert.equal(r.timers.length, 0);
  assert.equal(r.quiet.retrying, false);
});

test('offline: the pin leaves at once; back online, one more round', () => {
  const r = rig({ online: false });
  r.quiet.update(stateWith({ prices: failed('offline') }));
  assert.equal(r.timers.length, 0);
  assert.equal(r.quiet.retrying, false);
  r.goOnline();
  r.quiet.online();
  assert.equal(r.quiet.retrying, true);
  r.fire();
  assert.equal(r.retries, 1);
});

test('dispose: a pending round does nothing', () => {
  const r = rig();
  r.quiet.update(stateWith({ events: failed() }));
  r.quiet.dispose();
  r.fire();
  assert.equal(r.retries, 0);
});
