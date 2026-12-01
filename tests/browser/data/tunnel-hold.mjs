// The tunnel waits for data: a shared 1985 link
// goes into the tunnel with the year's topic files held back by the test
// server, so they are still loading at the collapse. The tunnel holds its
// cruise (data-hold="holding"); the files are then let go on Slow 3G, and
// the tunnel goes on as they settle, before the 6 s cap, and opens a board
// with its topics in.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openGame, watchTunnel } from '../game.mjs';
import { ms, slow3g } from './review.mjs';

const DATA = join(import.meta.dirname, '../../../data');
const YEAR = 1985;
const HOLD_MAX = 6000;

// Records each data-hold mark with the time and the year's data status.
const HOLD_LOG = `(() => {
  const log = (window.__holdLog = []);
  new MutationObserver(() => {
    const hold = document.querySelector('.tn-root')?.dataset.hold;
    if (!hold || log.at(-1)?.hold === hold) return;
    log.push({ hold, at: performance.now(), status: window.__yearData?.state?.status ?? null });
  }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-hold'] });
  return true;
})()`;

export default {
  name: 'data: tunnel hold',
  async run(t, page, site) {
    await t.test(`late ${YEAR} topics hold the tunnel, which opens the board once they are in`, async () => {
      let open;
      const gate = new Promise((resolve) => (open = resolve));
      // Topic files only: the index comes through, so the board knows what it waits for.
      site.setThrottle({ ...slow3g(new RegExp(`^/data/${YEAR}/(?!index)`)), until: gate });
      try {
        await openGame(page, `&year=${YEAR}`);
        await page.evaluate(HOLD_LOG);
        await watchTunnel(page);
        await page.press('Enter');
        await page.waitState('TIME_TUNNEL');
        await page.waitFor(`document.querySelector('.tn-root')?.dataset.hold === 'holding'`,
          { timeout: 120_000, what: 'the tunnel to hold for data' });
      } finally {
        open();
        site.setThrottle(null);
      }
      await page.waitState('YEAR_BOARD', { timeout: 60_000 });
      const holds = await page.evaluate('window.__holdLog');
      const [holding, released] = holds;
      t.diagnostic(`holds: ${holds.map((h) => `${h.hold} ${ms(h.at)} (${h.status})`).join(', ')}`);
      assert.deepEqual(holds.map((h) => h.hold), ['holding', 'released']);
      assert.equal(holding.status, 'loading', 'held while the topics were loading');
      assert.notEqual(released.status, 'loading', 'went on once they settled');
      t.diagnostic(`held ${ms(released.at - holding.at)}`);
      assert.ok(released.at - holding.at < HOLD_MAX, 'released by the data, before the cap');
      const topics = await page.evaluate(`window.__yearData.state.topics`);
      t.diagnostic(`topics on arrival: ${Object.entries(topics).map(([k, s]) => `${k} ${s.state}`).join(', ')}`);
      const listed = JSON.parse(readFileSync(join(DATA, String(YEAR), 'index.json'), 'utf8')).topics.map((row) => row.topic);
      for (const topic of listed) assert.equal(topics[topic]?.state, 'ready', `${topic} is in when the board opens`);
      assert.ok(Object.values(topics).every((s) => s.state !== 'loading'), 'nothing still loading');
    });
  },
};
