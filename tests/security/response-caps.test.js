// Response size caps ("Resource exhaustion protection"): a year file or
// manifest over the cap is refused before it is parsed, and is not retried.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMediaIndex } from '../../src/artifacts/media.js';
import { MAX_BODY_BYTES, readJsonCapped } from '../../src/year-data/body.js';
import { fetchJson } from '../../src/year-data/request.js';

const headers = (map = {}) => ({ get: (h) => map[h.toLowerCase()] ?? null });

function streamOf(chunks) {
  let cancelled = false;
  const body = {
    getReader: () => ({
      read: async () => (cancelled || !chunks.length ? { done: true } : { done: false, value: chunks.shift() }),
      cancel: async () => { cancelled = true; },
    }),
  };
  return { body, get cancelled() { return cancelled; } };
}

test('a declared Content-Length over the cap is refused before reading', async () => {
  let read = false;
  const response = { headers: headers({ 'content-length': String(MAX_BODY_BYTES + 1) }), text: async () => { read = true; return '{}'; } };
  await assert.rejects(readJsonCapped(response), { tooLarge: true });
  assert.equal(read, false);
});

test('a streamed body stops the moment it passes the cap', async () => {
  const chunk = new Uint8Array(1024).fill(0x20);
  const stream = streamOf(Array.from({ length: 10_000 }, () => chunk));
  await assert.rejects(readJsonCapped({ headers: headers(), body: stream.body }, 4096), { tooLarge: true });
  assert.ok(stream.cancelled, 'the rest of the body is cancelled');
});

test('a body under the cap parses, whether streamed or as text', async () => {
  const bytes = new TextEncoder().encode('{"year":1985,"title":"Zürich"}');
  assert.deepEqual(await readJsonCapped({ headers: headers(), body: streamOf([bytes.slice(0, 7), bytes.slice(7)]).body }), { year: 1985, title: 'Zürich' });
  assert.deepEqual(await readJsonCapped({ headers: headers(), text: async () => '[1]' }), [1]);
  await assert.rejects(readJsonCapped({ headers: headers(), text: async () => 'x'.repeat(100) }, 50), { tooLarge: true });
});

test('fetchJson fails an oversize file at once, without a retry', async () => {
  let calls = 0;
  const fetch = async () => {
    calls += 1;
    return { ok: true, status: 200, headers: headers(), text: async () => `"${'x'.repeat(MAX_BODY_BYTES)}"` };
  };
  await assert.rejects(fetchJson('https://d.test/data/1985/index.json', { fetch }), { kind: 'failed', message: 'too large' });
  assert.equal(calls, 1);
});

test('an oversize manifest means no images, not a failed panel', async () => {
  const fetch = async () => ({ ok: true, status: 200, headers: headers({ 'content-length': '99999999' }), text: async () => '{}' });
  assert.deepEqual(await createMediaIndex({ base: 'https://d.test/media/', fetch })(1985), {});
});
