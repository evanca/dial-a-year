// Check 1: on Slow 3G the board review paints a first frame and turns
// interactive before the year's data is in, and the pins fill in one by
// one, never all in the same frame.
import assert from 'node:assert/strict';
import { log, ms, openReview, pinsFilled, settled, slow3g } from './review.mjs';

const YEAR = 1985;
const SAME_FRAME_MS = 20;

export default {
  name: 'data: slow 3G',
  async run(t, page, site) {
    await t.test(`Slow 3G: ${YEAR} paints, turns interactive, then fills pin by pin`, async () => {
      let remove;
      const started = Date.now();
      try {
        site.setThrottle(slow3g()); // every response: page, modules, data
        remove = await openReview(page, YEAR);
        await settled(page, YEAR, { timeout: 300_000 });
        await pinsFilled(page, { timeout: 300_000 });
      } finally {
        site.setThrottle(null);
        await remove?.();
      }
      t.diagnostic(`whole run ${ms(Date.now() - started)}`);
      const paint = await page.evaluate(`Object.fromEntries(performance.getEntriesByType('paint').map((e) => [e.name, e.startTime]))`);
      const { selects, pins, interactiveAt, states } = await log(page);
      const indexedAt = states.find((s) => s.year === YEAR && s.indexed)?.at;
      const fills = Object.entries(pins).sort((a, b) => a[1].at - b[1].at);
      const times = fills.map(([, p]) => p.at);
      const sameFrame = Math.max(...times.map((at) => times.filter((x) => Math.abs(x - at) < SAME_FRAME_MS).length));
      t.diagnostic(`first paint ${ms(paint['first-paint'])}, first contentful paint ${ms(paint['first-contentful-paint'])}`);
      t.diagnostic(`select ${ms(selects[0]?.at)}, indexed ${ms(indexedAt)}, interactive ${ms(interactiveAt)}`);
      t.diagnostic(`pins: ${fills.map(([topic, p]) => `${topic} ${p.state} ${ms(p.at)}`).join(', ')}`);
      t.diagnostic(`most pins filled within ${SAME_FRAME_MS} ms of each other: ${sameFrame}`);

      assert.ok(paint['first-contentful-paint'] > 0, 'a first contentful paint');
      assert.ok(interactiveAt !== null && interactiveAt < times.at(-1), 'interactive before the last pin filled');
      assert.ok(sameFrame <= 2, 'at most two pins fill in one frame (perTick 2)');
      assert.ok(times.at(-1) - times[0] > 1000, 'the pins fill over time, not at once');
    });
  },
};
