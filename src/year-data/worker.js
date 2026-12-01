// The data worker: runs fetch-year.js off the main thread, so fetching,
// JSON parsing and summarising never cost the scene a frame.
//
//   in:  { type: 'load', id, year, base, skip }   start one year
//        { type: 'abort', id }                     cancel it
//   out: { id, event }                             a fetch-year.js event
//        { id, done: true } | { id, aborted: true } | { id, error, kind }
import { createYearFetcher } from './fetch-year.js';

const runs = new Map(); // id → AbortController
const fetchers = new Map(); // base → fetchYear

function fetcherFor(base) {
  if (!fetchers.has(base)) fetchers.set(base, createYearFetcher({ base }));
  return fetchers.get(base);
}

async function load({ id, year, base, skip }) {
  const controller = new AbortController();
  runs.set(id, controller);
  try {
    await fetcherFor(base)(year, {
      signal: controller.signal,
      skip,
      emit: (event) => controller.signal.aborted || globalThis.postMessage({ id, event }),
    });
    globalThis.postMessage({ id, done: true });
  } catch (err) {
    if (err?.kind === 'aborted' || controller.signal.aborted) globalThis.postMessage({ id, aborted: true });
    else globalThis.postMessage({ id, error: String(err?.message ?? err), kind: err?.kind ?? 'failed' });
  } finally {
    runs.delete(id);
  }
}

globalThis.addEventListener('message', ({ data }) => {
  if (data?.type === 'load') load(data);
  else if (data?.type === 'abort') runs.get(data.id)?.abort();
});
