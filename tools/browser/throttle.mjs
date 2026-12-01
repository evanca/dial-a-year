// Server-side network throttling for the test server (server.mjs). Chrome's
// Network.emulateNetworkConditions does not reach a dedicated worker's
// requests ("Not supported" on a worker target), and the year data is
// fetched in one, so the data checks slow those paths here instead: the
// first byte waits `latency` ms, then the body goes out at `bytesPerSecond`.
// `until` (a promise) holds every response until the test opens it, so a
// check can keep data late until the page reaches a given moment. A request
// the browser cancels stops at once.
const TICK_MS = 50;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function sendThrottled(req, res, body, { latency = 0, bytesPerSecond = Infinity, until = null }) {
  let gone = false;
  res.on('close', () => (gone = true));
  await until;
  await sleep(latency);
  if (gone) return;
  const chunk = Number.isFinite(bytesPerSecond) ? Math.max(1, Math.round((bytesPerSecond * TICK_MS) / 1000)) : body.length;
  for (let at = 0; at < body.length; at += chunk) {
    if (gone) return;
    res.write(body.subarray(at, at + chunk));
    if (at + chunk < body.length) await sleep(TICK_MS);
  }
  res.end();
}
