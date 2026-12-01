// A token bucket per API: `take()` resolves when a request may go out. Tokens
// refill at `perSecond` up to `burst`, and waiters are served in order, so a
// source never sends faster than its API allows (MusicBrainz: 1 per second).
export function abortableSleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const timer = setTimeout(done, ms);
    function done() {
      signal?.removeEventListener('abort', stop);
      resolve();
    }
    function stop() {
      clearTimeout(timer);
      reject(signal.reason);
    }
    signal?.addEventListener('abort', stop, { once: true });
  });
}

export function createBucket({ perSecond, burst = 1, now = () => performance.now(), sleep = abortableSleep }) {
  if (!(perSecond > 0)) throw new Error('bucket: perSecond must be above 0');
  let tokens = burst;
  let last = now();
  let queue = Promise.resolve();

  function refill() {
    const t = now();
    tokens = Math.min(burst, tokens + ((t - last) / 1000) * perSecond);
    last = t;
  }

  async function wait(signal) {
    for (;;) {
      signal?.throwIfAborted();
      refill();
      if (tokens >= 1) {
        tokens -= 1;
        return;
      }
      await sleep(((1 - tokens) / perSecond) * 1000, signal);
    }
  }

  return {
    // Chained so waiters keep their order; one aborted waiter does not stall the rest.
    take(signal) {
      const turn = queue.then(() => wait(signal));
      queue = turn.catch(() => {});
      return turn;
    },
  };
}
