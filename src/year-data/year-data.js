// The client data layer: one chosen year at a time, delivered topic
// by topic. The render loop only reads `state`; results arrive through the
// transport (data worker), are applied in per-frame batches and merge in
// place. Choosing another year aborts every in-flight request for the old
// one, and anything that still arrives for it is dropped.
//
//   const data = createYearData({ schedule: (tick) => loop.add(() => tick()) });
//   data.subscribe((state) => board.update(state));
//   data.select(1985);
//   panel loader: data.loader
import { createTopicLoader } from '../artifacts/loader.js';
import { FIRST_YEAR, LAST_YEAR } from '../dial/year.js';
import { createBatcher } from './batch.js';
import { requestError } from './request.js';
import { applyEvent, initialYear } from './state.js';
import { createTransport } from './transport.js';
import { createYearCache } from './year-cache.js';

const defaultLog = (record) => console.warn('[year-data]', record);
const defaultIdle = (fn) => {
  if (globalThis.requestIdleCallback) {
    const id = globalThis.requestIdleCallback(fn, { timeout: 4000 });
    return () => globalThis.cancelIdleCallback(id);
  }
  const id = globalThis.setTimeout(fn, 1500);
  return () => globalThis.clearTimeout(id);
};

// The years a player is most likely to dial next: the neighbours.
export function likelyNext(year) {
  return [year + 1, year - 1].filter((y) => y >= FIRST_YEAR && y <= LAST_YEAR);
}

export function createYearData({
  transport = createTransport(),
  schedule,
  perTick = 2,
  cache = createYearCache(),
  idle = defaultIdle,
  log = defaultLog,
  fallbackLoader = createTopicLoader(),
} = {}) {
  let state = null;
  let run = null; // { year, token, controller }
  let token = 0;
  let prefetching = null; // AbortController
  let cancelIdle = null;
  const listeners = new Set();
  const waiters = new Set();

  const batcher = createBatcher({
    schedule,
    perTick,
    apply(batch) {
      let changed = false;
      for (const { token: t, event } of batch) {
        if (t !== token) continue; // a late result for an older year
        state = applyEvent(state, event);
        changed = true;
      }
      if (!changed) return;
      notify();
      if (state.status !== 'loading') schedulePrefetch(state.year);
    },
  });

  // One broken listener is logged and skipped; the others and later
  // updates still run.
  function notify() {
    for (const fn of [...listeners]) {
      try {
        fn(state);
      } catch (err) {
        log({ level: 'error', scope: 'year-data', event: 'listener-failed', year: state?.year ?? null, topic: null, kind: 'failed', message: String(err?.message ?? err) });
      }
    }
    waiters.forEach((w) => w.check());
  }

  function record(year, event) {
    if (event.type === 'index') cache.putIndex(year, event.index);
    else if (event.type === 'topic') cache.putTopic(year, event.topic, { data: event.data, card: event.card });
    else if (event.type === 'topic-failed' || event.type === 'index-failed') {
      log({ level: 'warn', scope: 'year-data', event: event.type, year, topic: event.topic ?? null, kind: event.kind, message: event.message });
    }
  }

  function stopPrefetch() {
    cancelIdle?.();
    cancelIdle = null;
    prefetching?.abort();
    prefetching = null;
  }

  // Once the chosen year has settled and the main thread is idle, the
  // neighbours load into the cache one by one. Choosing a year cancels it.
  function schedulePrefetch(year) {
    if (cancelIdle || prefetching) return;
    cancelIdle = idle(async () => {
      cancelIdle = null;
      const controller = (prefetching = new AbortController());
      for (const y of likelyNext(year)) {
        if (controller.signal.aborted || cache.complete(y)) continue;
        const skip = [...(cache.get(y)?.topics.keys() ?? [])];
        await transport.run(y, { signal: controller.signal, skip, emit: (event) => controller.signal.aborted || record(y, event) })
          .catch(() => {});
      }
      if (prefetching === controller) prefetching = null;
    });
  }

  // A new year starts from all-loading; a quiet retry (`retry`, from the
  // board or the panel) keeps the board as it is and only turns failed
  // topics back to loading.
  function start(year, { retry = false } = {}) {
    run?.controller.abort();
    stopPrefetch();
    batcher.clear();
    const mine = ++token;
    const controller = new AbortController();
    run = { year, token: mine, controller };
    state = retry ? applyEvent(state, { type: 'retry' }) : initialYear(year);
    notify();

    const push = (event) => batcher.push({ token: mine, event });
    const entry = cache.get(year);
    // Cached results are delivered through the same batches as fresh ones.
    // On retry only what the board does not show yet is pushed again (the
    // queue was cleared), so ready pins keep their objects and none is lost.
    if (entry?.index && !(retry && state.indexed)) push({ type: 'index', index: entry.index });
    for (const [topic, value] of entry?.topics ?? []) {
      if (!(retry && state.topics[topic]?.state === 'ready')) push({ type: 'topic', topic, ...value });
    }
    if (cache.complete(year) && !retry) return;
    const skip = [...(entry?.topics.keys() ?? [])];
    transport.run(year, {
      signal: controller.signal,
      skip,
      emit(event) {
        if (mine !== token) return; // a late result for an older run
        record(year, event);
        push(event);
      },
    }).catch((err) => {
      // Aborted: the newer run owns the state. Anything else (the worker
      // broke) fails what is still loading, with a log record.
      if (err?.kind === 'aborted' || mine !== token) return;
      const event = { type: 'index-failed', kind: err?.kind ?? 'failed', message: String(err?.message ?? err) };
      record(year, event);
      push(event);
    });
  }

  // Waits for one topic of the current year; used by the panel loader.
  function waitForTopic(year, topic, signal) {
    return new Promise((resolve, reject) => {
      const waiter = {
        check() {
          const cached = cache.topic(year, topic);
          if (cached) return done(() => resolve(cached.data));
          if (state?.year !== year) return done(() => reject(requestError('aborted', 'year changed')));
          const t = state.topics[topic];
          if (t?.state === 'failed' || t?.state === 'missing') done(() => reject(requestError(t.kind ?? 'failed', t.state)));
        },
        cancel: () => done(() => reject(requestError('aborted', 'disposed'))),
      };
      const onAbort = () => done(() => reject(requestError('aborted', 'aborted')));
      function done(settle) {
        waiters.delete(waiter);
        signal?.removeEventListener('abort', onAbort);
        settle();
      }
      if (signal?.aborted) return onAbort();
      signal?.addEventListener('abort', onAbort, { once: true });
      waiters.add(waiter);
      waiter.check();
    });
  }

  return {
    get state() {
      return state;
    },
    get year() {
      return run?.year ?? null;
    },
    // Shows `year`. The same year again keeps what is loading or loaded.
    select(year) {
      year = Number(year);
      if (run?.year !== year) start(year);
      return state;
    },
    // The quiet retry: refetches the index and every topic not yet loaded.
    retry() {
      if (run) start(run.year, { retry: true });
    },
    // Stops `year` if it is the one loading (a call hung up before the
    // tunnel): its requests abort and nothing more arrives for it. What
    // already came in stays cached, so selecting it again fetches the rest.
    cancel(year) {
      if (!run || run.year !== Number(year)) return;
      run.controller.abort();
      run = null;
      token++;
      stopPrefetch();
      batcher.clear();
      state = null;
      [...waiters].forEach((w) => w.check());
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    // A topic loader with the panel's signature: the year layer's copy when
    // it has one, else the shared single-topic loader.
    loader(year, topic, { signal } = {}) {
      year = Number(year);
      const cached = cache.topic(year, topic);
      if (cached) return Promise.resolve(cached.data);
      if (run?.year === year) {
        // The panel's quiet retry on a pin whose file did not come through
        // really retries. A topic the index marks failed at build time (no
        // `kind`) has nothing to refetch, so it fails at once.
        const t = state.topics[topic];
        if (t?.state === 'failed' && t.kind) start(year, { retry: true });
        return waitForTopic(year, topic, signal);
      }
      const version = cache.get(year)?.index?.topics.find((t) => t.topic === topic)?.version;
      return fallbackLoader(year, topic, { signal, version });
    },
    dispose() {
      run?.controller.abort();
      run = null;
      token++;
      stopPrefetch();
      batcher.dispose();
      listeners.clear();
      [...waiters].forEach((w) => w.cancel());
      cache.clear();
      transport.dispose();
      state = null;
    },
  };
}
