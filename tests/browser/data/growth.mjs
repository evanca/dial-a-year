// Resources stay flat across redial loops. One lap is the dial,
// the call, the tunnel, the board, then Exit > Dial Another Year back to the
// dial. After a forced GC each lap at the dial reads the GPU memory counters
// (renderer.info.memory via ?perf, window.__gpu), the JS event listeners and
// DOM nodes, and the used heap. The first laps fill caches, so "flat"
// compares lap 4 with the last lap.
import assert from 'node:assert/strict';
import { callYear, chooseAndTravel, openExit, openGame, skipTravel, waitDial } from '../game.mjs';

const LAPS = 10;
const YEARS = [1985, 1990]; // alternate, so a cache hit cannot hide a leak
const SETTLE_AT = 4;
const ALLOWED = { heap: 4 * 1024 * 1024, nodes: 100, listeners: 50, textures: 0, geometries: 0 };
const kb = (n) => `${Math.round(n / 1024)} KB`;

async function sample(page) {
  await page.send('HeapProfiler.collectGarbage');
  const { usedSize } = await page.send('Runtime.getHeapUsage');
  const dom = await page.send('Memory.getDOMCounters');
  // The room only draws while it is in view; wait for a frame at the dial.
  const frame = await page.evaluate('window.__gpu?.frame ?? -1');
  assert.notEqual(frame, -1, 'window.__gpu exists (the page needs ?perf)');
  await page.waitFor(`window.__gpu.frame > ${frame}`, { timeout: 60_000, what: 'a new room frame' });
  const gpu = await page.evaluate('({ textures: window.__gpu.textures, geometries: window.__gpu.geometries })');
  return { heap: usedSize, nodes: dom.nodes, listeners: dom.jsEventListeners, ...gpu };
}

async function enterDial(page) {
  await page.click({ name: 'Continue Muted' });
  await page.waitState('DARE_PROMPT', { timeout: 60_000 });
  await page.pressUntil('Enter', `window.__call.experience.state.name === 'PHONE_READY'`);
  await waitDial(page);
  await page.evaluate(`(document.getElementById('dial-panel').focus(), true)`);
}

export default {
  name: 'data: resource growth',
  async run(t, page) {
    await t.test(`textures, geometries, listeners and heap flat across ${LAPS} redial laps`, async () => {
      await openGame(page, '&perf');
      await enterDial(page);
      const samples = [await sample(page)];
      for (let lap = 0; lap < LAPS; lap += 1) {
        const year = YEARS[lap % YEARS.length];
        await callYear(page, String(year));
        await chooseAndTravel(page);
        await skipTravel(page, year);
        await openExit(page);
        await page.clickUntil({ name: 'Dial Another Year' }, `window.__call.experience.state.name === 'PHONE_READY'`);
        await waitDial(page);
        await page.evaluate(`(document.getElementById('dial-panel').focus(), true)`);
        // The exit's cue timeline ticks on frames; let the board unmount.
        await page.sleep(3000);
        samples.push(await sample(page));
      }
      samples.forEach((s, i) => t.diagnostic(`lap ${i}: heap ${kb(s.heap)}, nodes ${s.nodes}, listeners ${s.listeners}, textures ${s.textures}, geometries ${s.geometries}`));
      const [from, to] = [samples[SETTLE_AT], samples.at(-1)];
      const growth = {
        heap: to.heap - from.heap,
        nodes: to.nodes - from.nodes,
        listeners: to.listeners - from.listeners,
        textures: to.textures - from.textures,
        geometries: to.geometries - from.geometries,
      };
      t.diagnostic(`growth lap ${SETTLE_AT} to ${LAPS}: ${JSON.stringify(growth)}`);
      for (const [name, limit] of Object.entries(ALLOWED)) assert.ok(growth[name] <= limit, `${name} grew by ${growth[name]} (limit ${limit})`);
    });
  },
};
