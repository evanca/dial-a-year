// Test doubles for the data layer: a fake fetch that never touches the
// network, the committed data files as fixtures, and a manual frame clock.
import { readFileSync } from 'node:fs';

export const BASE = 'https://d.test/data/';

export const file = (year, name) => JSON.parse(readFileSync(new URL(`../../data/${year}/${name}.json`, import.meta.url)));

export const ok = (body, headers = {}) => ({
  ok: true, status: 200, headers: { get: (h) => headers[h.toLowerCase()] ?? null }, json: async () => structuredClone(body),
});
export const status = (code, headers = {}) => ({
  ok: false, status: code, headers: { get: (h) => headers[h.toLowerCase()] ?? null }, json: async () => ({}),
});

const abortError = () => new DOMException('aborted', 'AbortError');

// `route(path, call)` answers each request: a response, an Error to throw,
// 'hold' to wait for `release(path)`, or 'late' to wait and ignore abort (a
// server that answers after the client gave up). Paths are '1985/music.json'.
export function fakeFetch(route) {
  const calls = [];
  const held = new Map();
  async function fetch(url, { signal } = {}) {
    const u = new URL(url);
    const path = u.pathname.replace('/data/', '');
    const call = { url: String(url), path, signal, version: u.searchParams.get('v') };
    calls.push(call);
    if (signal?.aborted) throw abortError();
    const answer = route(path, call);
    if (answer instanceof Error) throw answer;
    if (answer !== 'hold' && answer !== 'late') return answer;
    return new Promise((resolve, reject) => {
      held.set(path, resolve);
      if (answer === 'hold') signal?.addEventListener('abort', () => reject(abortError()), { once: true });
    });
  }
  return {
    fetch,
    calls,
    paths: () => calls.map((c) => c.path),
    release(path, response) {
      const resolve = held.get(path);
      held.delete(path);
      resolve?.(response);
      return Boolean(resolve);
    },
  };
}

// 1955 and 1956 are the fixture years for a build-time gap: its index lists news as
// failed, as the real one did before the LoC index.
const withNewsGap = (index) => ({
  ...index,
  topics: index.topics.filter((t) => t.topic !== 'news'),
  unavailable: [...(index.unavailable ?? []), { topic: 'news', status: 'failed', reason: 'loc: network after 4 attempts' }],
});

// Serves the committed year files; `override(path)` can replace any answer.
export function dataFetch(override = () => undefined) {
  return fakeFetch((path, call) => {
    const special = override(path, call);
    if (special !== undefined) return special;
    const [year, name] = path.split('/');
    try {
      if (path === '1955/index.json' || path === '1956/index.json') return ok(withNewsGap(file(year, 'index')));
      return ok(file(year, name.replace('.json', '')));
    } catch {
      return status(404);
    }
  });
}

// Frames by hand: `schedule` is what the frame loop would get.
export function manualFrames() {
  let ticks = [];
  return {
    schedule(tick) {
      ticks.push(tick);
      return () => (ticks = ticks.filter((t) => t !== tick));
    },
    frame() {
      const now = ticks;
      ticks = [];
      for (const t of now) if (t()) ticks.push(t);
    },
    get waiting() {
      return ticks.length > 0;
    },
  };
}

// Lets every settled promise chain run (fetch → json → emit).
export const settle = async (rounds = 10) => {
  for (let i = 0; i < rounds; i++) await new Promise((r) => setImmediate(r));
};
