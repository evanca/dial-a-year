// Check 2: with one topic's file blocked (as DevTools' request
// blocking does), that pin fails on its own and every other pin still
// loads and opens.
import assert from 'node:assert/strict';
import { ms, openReview, pinsFilled, settled } from './review.mjs';
import { controlWorkers } from './workers.mjs';

const YEAR = 1985;
const BLOCKED = 'music';
const OTHER = 'At the Cinema';
const PANEL = 'dialog.artifact-panel[open]';

export default {
  name: 'data: blocked topic',
  async run(t, page) {
    await t.test(`${BLOCKED}.json blocked: that pin fails, the rest work`, async () => {
      const blocked = [];
      const off = page.on('Network.loadingFailed', (p) => p.blockedReason && blocked.push(p.requestId));
      const urls = new Map();
      const offSent = page.on('Network.requestWillBeSent', (p) => urls.set(p.requestId, p.request.url));
      const block = [`*/data/${YEAR}/${BLOCKED}.json*`];
      const workers = await controlWorkers(page, { block });
      let remove;
      try {
        remove = await openReview(page, YEAR, { block });
        await settled(page, YEAR);
        await pinsFilled(page);
      } finally {
        off();
        offSent();
        await workers.stop();
        await remove?.();
      }
      assert.deepEqual(workers.errors, [], 'the worker took the blocking');
      const state = await page.evaluate(`(() => { const s = window.__yearData.state;
        return { status: s.status, notice: s.notice, topics: Object.fromEntries(Object.entries(s.topics).map(([k, v]) => [k, v.state + (v.kind ? ':' + v.kind : '')])) }; })()`);
      const pinStates = await page.evaluate(`Object.fromEntries([...document.querySelectorAll('li.slot[data-topic]')].map((li) => [li.dataset.topic, li.dataset.state]))`);
      const blockedUrls = blocked.map((id) => urls.get(id)?.replace(page.origin, ''));
      t.diagnostic(`blocked requests: ${blockedUrls.join(', ')}`);
      t.diagnostic(`state ${state.status}, notice "${state.notice}", topics ${JSON.stringify(state.topics)}`);
      t.diagnostic(`board pins ${JSON.stringify(pinStates)}`);

      assert.ok(blockedUrls.length >= 1 && blockedUrls.every((u) => u?.includes(`/${BLOCKED}.json`)), 'only the topic file was blocked');
      assert.equal(state.topics[BLOCKED].split(':')[0], 'failed');
      assert.equal(state.status, 'partial');
      assert.equal(pinStates[BLOCKED], 'failed');
      // A topic the index itself marks failed (no `kind`, e.g. 1955's news) is not the block's doing.
      for (const [topic, s] of Object.entries(state.topics)) {
        if (topic !== BLOCKED && s !== 'failed') assert.equal(pinStates[topic], s.split(':')[0], `${topic} pin matches its state`);
        if (topic !== BLOCKED) assert.ok(s === 'ready' || s === 'missing' || s === 'failed', `${topic}: ${s}`);
        if (topic !== BLOCKED && s.startsWith('failed')) assert.equal(s, 'failed', `${topic} failed at build time only`);
      }

      const started = Date.now();
      await page.clickUntil({ name: OTHER }, `window.__experience.state.name === 'ARTIFACT_OPEN'`);
      await page.waitFor(`document.querySelector(${JSON.stringify(PANEL)}) && !document.querySelector('${PANEL} [aria-busy="true"]')`, { what: 'the panel' });
      assert.match(await page.text('#artifact-title'), new RegExp(`^${OTHER}`));
      t.diagnostic(`"${OTHER}" opened its panel in ${ms(Date.now() - started)}`);
      await page.press('Escape');
      await page.waitFor(`window.__experience.state.name === 'YEAR_BOARD'`, { what: 'the board again' });
    });
  },
};
