// Shared moves for the year-data checks: the board review (?board=YYYY, no
// 3D room) with an in-page recorder on the year-data layer, network
// conditions, and waiting for a year to settle.
import { RECORDER } from './recorder.mjs';

export const REVIEW = '/?board=';

// DevTools' classic "Slow 3G" preset: 2 s latency, 400 kbit/s each way.
// Applied by the test server per response (site.setThrottle), as Chrome's
// emulation does not reach the data worker (workers.mjs).
export const slow3g = (match = /./) => ({ match, latency: 2000, bytesPerSecond: 50_000 });

// Opens the board review for `year` with the recorder installed before any
// page script runs. Returns a function that removes the recorder again.
export async function openReview(page, year, { pins = true, block = [] } = {}) {
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: RECORDER(pins) });
  try {
    await page.open(`${REVIEW}${year}`, { ready: 'window.__yearData && window.__dataLog', block });
  } catch (error) {
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    throw error;
  }
  return () => page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
}

// The chosen year has settled: nothing is loading any more.
export const settled = (page, year, { timeout = 120_000 } = {}) => page.waitFor(
  `window.__yearData.state?.year === ${year} && window.__yearData.state.status !== 'loading'`,
  { timeout, what: `${year} to settle` },
);

// Every pin on the board has its face for the year (ready, missing or failed).
export const pinsFilled = (page, { timeout = 120_000 } = {}) => page.waitFor(
  `(() => { const n = document.querySelectorAll('li.slot[data-topic]').length;
    return n > 0 && Object.keys(window.__dataLog.pins).length === n; })()`,
  { timeout, what: 'every pin to fill' },
);

export const log = (page) => page.evaluate('window.__dataLog');

export const ms = (n) => (n == null ? 'n/a' : `${Math.round(n)} ms`);
