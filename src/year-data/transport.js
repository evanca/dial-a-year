// How the main thread asks for a year: through the data worker, or inline
// where module workers are missing (or the worker fails to start). Both give
//   run(year, { signal, emit, skip }) → Promise (rejects { kind: 'aborted' })
// and both stop calling `emit` the moment `signal` aborts, so a late result
// for an old year never reaches the store.
import { createYearFetcher } from './fetch-year.js';
import { requestError } from './request.js';

const aborted = () => requestError('aborted', 'aborted');

export function createInlineTransport({ fetchYear = createYearFetcher() } = {}) {
  return {
    kind: 'inline',
    run(year, { signal, emit, skip }) {
      if (signal?.aborted) return Promise.reject(aborted());
      return fetchYear(year, { signal, skip, emit: (event) => signal?.aborted || emit(event) });
    },
    dispose() {},
  };
}

export function createWorkerTransport({
  worker,
  base = new URL('/data/', globalThis.location?.href ?? 'http://localhost/').href,
  fallback = () => createInlineTransport(),
}) {
  const runs = new Map(); // id → { emit, resolve, reject, year, skip, signal }
  let nextId = 1;
  let broken = null; // the inline transport once the worker has failed

  function finish(id) {
    const run = runs.get(id);
    runs.delete(id);
    run?.signal?.removeEventListener('abort', run.onAbort);
    return run;
  }

  function onMessage({ data }) {
    const run = runs.get(data?.id);
    if (!run) return; // an aborted or finished run: dropped
    if (data.event) run.emit(data.event);
    else if (data.done) finish(data.id).resolve();
    else if (data.aborted) finish(data.id).reject(aborted());
    else if (data.error !== undefined) finish(data.id).reject(requestError(data.kind ?? 'failed', String(data.error)));
  }

  // A worker that cannot start (blocked, unsupported module workers) hands
  // every open run to the inline transport; nothing has been emitted yet.
  function onError(event) {
    event?.preventDefault?.();
    broken ??= fallback();
    for (const id of [...runs.keys()]) {
      const run = finish(id);
      broken.run(run.year, run).then(run.resolve, run.reject);
    }
  }

  worker.addEventListener('message', onMessage);
  worker.addEventListener('error', onError);

  return {
    get kind() {
      return broken ? 'inline' : 'worker';
    },
    run(year, { signal, emit, skip = [] }) {
      if (broken) return broken.run(year, { signal, emit, skip });
      if (signal?.aborted) return Promise.reject(aborted());
      const id = nextId++;
      return new Promise((resolve, reject) => {
        const onAbort = () => {
          if (!runs.has(id)) return;
          finish(id);
          worker.postMessage({ type: 'abort', id });
          reject(aborted());
        };
        runs.set(id, { emit, resolve, reject, year, skip, signal, onAbort });
        signal?.addEventListener('abort', onAbort, { once: true });
        worker.postMessage({ type: 'load', id, year, base, skip });
      });
    },
    dispose() {
      for (const id of [...runs.keys()]) finish(id).reject(aborted());
      worker.removeEventListener('message', onMessage);
      worker.removeEventListener('error', onError);
      worker.terminate?.();
      broken?.dispose();
    },
  };
}

// The worker when the browser has module workers, inline otherwise.
export function createTransport({ base } = {}) {
  try {
    if (typeof globalThis.Worker !== 'function') throw new Error('no workers');
    const worker = new globalThis.Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    return createWorkerTransport({ worker, base, fallback: () => createInlineTransport({ fetchYear: createYearFetcher({ base }) }) });
  } catch {
    return createInlineTransport({ fetchYear: createYearFetcher({ base }) });
  }
}
