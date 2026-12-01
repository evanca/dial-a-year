// Check 3: a fast redial 1950 → 1985 → 2001 with Slow 3G data (so
// every request is still in flight) ends on 2001 alone: from the 2001 select on,
// every state the board is handed is 2001's, no topic of the older years
// ever turns ready, and their requests are cancelled.
// The board review's board belongs to the year it opened with and ignores
// other years (board.js), so this reads the layer's states: what a board
// for the dialled year draws.
import assert from 'node:assert/strict';
import { log, ms, openReview, settled, slow3g } from './review.mjs';
import { controlWorkers } from './workers.mjs';

const WARM = 1970; // not a neighbour of the dialled years, so none is prefetched
const YEARS = [1950, 1985, 2001];
const GAP_MS = 250;

export default {
  name: 'data: fast redial',
  async run(t, page, site) {
    await t.test(`fast redial ${YEARS.join(' → ')} shows only ${YEARS.at(-1)}`, async () => {
      const workers = await controlWorkers(page);
      const remove = await openReview(page, WARM, { pins: false });
      const requests = new Map();
      const offs = [
        page.on('Network.requestWillBeSent', (p) => {
          const m = p.request.url.match(/\/data\/(\d{4})\/(\w+)\.json/);
          if (m) requests.set(p.requestId, { year: Number(m[1]), file: m[2], end: 'pending' });
        }),
        page.on('Network.loadingFinished', (p) => requests.has(p.requestId) && (requests.get(p.requestId).end = 'finished')),
        page.on('Network.loadingFailed', (p) => requests.has(p.requestId)
          && (requests.get(p.requestId).end = p.canceled ? 'cancelled' : `failed ${p.errorText}`)),
      ];
      const last = YEARS.at(-1);
      try {
        await settled(page, WARM);
        await page.sleep(1500); // the warm year's prefetch
        site.setThrottle(slow3g(/^\/data\//));
        await page.evaluate(`(async () => {
          for (const [i, y] of ${JSON.stringify(YEARS)}.entries()) {
            if (i) await new Promise((r) => setTimeout(r, ${GAP_MS}));
            window.__yearData.select(y);
          }
        })()`);
        await settled(page, last, { timeout: 180_000 });
      } finally {
        site.setThrottle(null);
        await workers.stop();
        offs.forEach((off) => off());
        await remove();
      }
      const { selects, states } = await log(page);
      const lastAt = selects.find((s) => s.year === last).at;
      const after = states.filter((s) => s.at >= lastAt);
      const older = states.filter((s) => YEARS.slice(0, -1).includes(s.year));
      const olderReady = older.filter((s) => Object.values(s.topics).some((x) => x !== 'loading'));
      const byYear = {};
      for (const r of requests.values()) {
        if (!YEARS.includes(r.year)) continue;
        byYear[r.year] ??= {};
        byYear[r.year][r.end] = (byYear[r.year][r.end] ?? 0) + 1;
      }
      const final = await page.evaluate(`window.__yearData.state`);
      t.diagnostic(`selects: ${selects.filter((s) => YEARS.includes(s.year)).map((s) => `${s.year} @ ${ms(s.at)}`).join(', ')}`);
      t.diagnostic(`states after the ${last} select: ${after.length}, years ${[...new Set(after.map((s) => s.year))].join(',')}`);
      t.diagnostic(`older-year states with any topic settled: ${olderReady.length}`);
      t.diagnostic(`requests by year: ${JSON.stringify(byYear)}`);
      t.diagnostic(`final: ${final.year} ${final.status}, settled ${ms(after.at(-1)?.at - lastAt)} after its select`);

      assert.deepEqual(workers.errors, [], 'attached to the data worker');
      assert.ok(after.length > 0 && after.every((s) => s.year === last), `only ${last} after its select`);
      assert.equal(olderReady.length, 0, 'no topic of an older year was applied');
      assert.equal(final.year, last);
      assert.ok(byYear[last]?.finished > 0, 'the run saw the data requests');
      for (const y of YEARS.slice(0, -1)) assert.equal(byYear[y]?.finished ?? 0, 0, `${y}: no request completed`);
    });
  },
};
