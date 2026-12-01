// Check 5: the heap stays flat across 20 year switches. Each switch
// selects a new year and waits for it (and its idle prefetch) to settle;
// after a forced GC the page's and the data worker's used JS heap and the
// DOM counters are read. The 6-year cache fills in the first switches, so
// "flat" compares switch 10 with switch 20.
import assert from 'node:assert/strict';
import { openReview, settled } from './review.mjs';
import { controlWorkers } from './workers.mjs';

const START = 1985;
const YEARS = Array.from({ length: 20 }, (_, i) => 1955 + i * 3); // 1955 … 2012, none a neighbour of another
const ALLOWED = 512 * 1024; // bytes of growth from switch 10 to 20
const kb = (n) => `${Math.round(n / 1024)} KB`;

async function sample(page, workers) {
  await page.send('HeapProfiler.collectGarbage');
  const { usedSize } = await page.send('Runtime.getHeapUsage');
  const dom = await page.send('Memory.getDOMCounters');
  let workerUsed = null;
  const id = workers.session;
  if (id) {
    await page.send('HeapProfiler.collectGarbage', {}, id).catch(() => {});
    workerUsed = (await page.send('Runtime.getHeapUsage', {}, id).catch(() => null))?.usedSize ?? null;
  }
  return { page: usedSize, worker: workerUsed, nodes: dom.nodes, listeners: dom.jsEventListeners };
}

export default {
  name: 'data: heap',
  async run(t, page) {
    await t.test('heap flat across 20 year switches', async () => {
      const workers = await controlWorkers(page);
      const remove = await openReview(page, START, { pins: false });
      const samples = [];
      try {
        await settled(page, START);
        await page.sleep(3000);
        samples.push(await sample(page, workers));
        for (const year of YEARS) {
          await page.evaluate(`(window.__yearData.select(${year}), true)`);
          await settled(page, year);
          await page.sleep(2500); // the idle prefetch of both neighbours
          samples.push(await sample(page, workers));
        }
      } finally {
        await remove();
        await workers.stop();
      }
      samples.forEach((s, i) => t.diagnostic(`switch ${i}: page ${kb(s.page)}, worker ${s.worker == null ? 'n/a' : kb(s.worker)}, DOM nodes ${s.nodes}, listeners ${s.listeners}`));
      const [at10, at20] = [samples[10], samples[20]];
      const growth = at20.page - at10.page;
      const workerGrowth = at20.worker != null && at10.worker != null ? at20.worker - at10.worker : null;
      t.diagnostic(`growth switch 10 → 20: page ${kb(growth)}, worker ${workerGrowth == null ? 'n/a' : kb(workerGrowth)}, DOM nodes ${at20.nodes - at10.nodes}`);
      assert.ok(growth <= ALLOWED, `page heap grew ${kb(growth)} from switch 10 to 20`);
      if (workerGrowth != null) assert.ok(workerGrowth <= ALLOWED, `worker heap grew ${kb(workerGrowth)}`);
      assert.ok(at20.nodes - at10.nodes <= 50, 'DOM nodes flat');
    });
  },
};
