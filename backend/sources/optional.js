// A secondary call (a cross-check, a picture) that degrades instead of
// failing the topic: on failure it logs and returns `fallback`. A cancelled
// build still stops.
export async function optional(promise, fallback, { log, source, year, topic, what }) {
  try {
    return await promise;
  } catch (err) {
    if (err?.name === 'AbortError' || err?.name === 'TimeoutError') throw err;
    log({ source, year, topic, kind: 'degraded', detail: `${what}: ${err?.reason ?? err?.message}` });
    return fallback;
  }
}
