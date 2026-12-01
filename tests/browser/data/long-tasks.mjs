// Check 4: no main-thread task over 50 ms while a year loads, from
// its select to every pin filled (plus a second for the pins' develop
// animation). Traced three times: the board review (no 3D room), the same
// page switching to another year its board ignores (the layer alone), and the game
// from a cold load on a shared ?year=1985 link, where the three.js scene
// starts up first; its long tasks are reported apart, not judged here.
import assert from 'node:assert/strict';
import { openGame, skipTravel } from '../game.mjs';
import { profileTop } from './profile.mjs';
import { RECORDER } from './recorder.mjs';
import { openReview, pinsFilled, settled } from './review.mjs';
import { describe, longTasks, startTrace, stopTrace } from './trace.mjs';

const YEAR = 1985;
const SWITCH = 1972;
const PROFILED = 1962;
const TAIL_MS = 1000;

function split(events, year) {
  const { marks, tasks } = longTasks(events);
  const end = (marks['data:pins'] ?? marks[`data:settled:${year}`]) + TAIL_MS;
  return {
    marks,
    startup: tasks.filter((x) => x.at < 0),
    loading: tasks.filter((x) => x.at >= 0 && x.at <= end),
    later: tasks.filter((x) => x.at > end),
  };
}

function report(t, where, { marks, startup, loading, later }, year = YEAR) {
  t.diagnostic(`${where}: marks ${Object.entries(marks).map(([n, at]) => `${n} ${Math.round(at)} ms`).join(', ')}`);
  t.diagnostic(`${where}: before the select (startup) ${startup.length}: ${describe(startup)}`);
  t.diagnostic(`${where}: while ${year} loads ${loading.length}: ${describe(loading)}`);
  t.diagnostic(`${where}: after ${later.length}: ${describe(later)}`);
}

export default {
  name: 'data: long tasks',
  async run(t, page) {
    await t.test(`board review: no long task while ${YEAR} loads`, async () => {
      await startTrace(page);
      let events;
      let remove;
      try {
        remove = await openReview(page, YEAR);
        await settled(page, YEAR);
        await pinsFilled(page);
        await page.sleep(TAIL_MS + 500);
      } finally {
        events = await stopTrace(page);
        await remove?.();
      }
      const result = split(events, YEAR);
      report(t, 'review', result);
      assert.deepEqual(result.loading.map((x) => Math.round(x.dur)), [], 'no task over 50 ms while the year loads');
    });

    // The board belongs to 1985 and ignores other years, so this is the
    // layer's own main-thread cost: worker messages, batches, prefetch.
    await t.test(`data layer alone: switching the warm review to ${SWITCH} costs no long task`, async () => {
      await startTrace(page);
      let events;
      try {
        await page.evaluate(`(window.__yearData.select(${SWITCH}), true)`);
        await settled(page, SWITCH);
        await page.sleep(TAIL_MS + 1500); // the idle prefetch of both neighbours
      } finally {
        events = await stopTrace(page);
      }
      const result = split(events, SWITCH);
      report(t, 'layer', result, SWITCH);
      // What the layer's main-thread time is: a CPU profile of one more switch.
      const top = await profileTop(page, async () => {
        await page.evaluate(`(window.__yearData.select(${PROFILED}), true)`);
        await settled(page, PROFILED);
        await page.sleep(TAIL_MS + 1500);
      });
      t.diagnostic(`layer: CPU profile of a switch to ${PROFILED}, most self time: ${top.join('; ')}`);
      const all = [...result.loading, ...result.later]; // the prefetch counts too
      assert.deepEqual(all.map((x) => Math.round(x.dur)), [], 'no task over 50 ms while the year loads');
    });

    await t.test(`game (?year=${YEAR}, three.js room): no long task while the year loads`, async () => {
      const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: RECORDER(true) });
      await startTrace(page);
      let events;
      try {
        await openGame(page, `&year=${YEAR}`, { reduced: true });
        await page.waitState('SHARED_ENTRY');
        await page.press('Enter');
        await page.waitState('TIME_TUNNEL', { timeout: 60_000 });
        await skipTravel(page, YEAR);
        await settled(page, YEAR);
        await pinsFilled(page);
        await page.sleep(TAIL_MS + 500);
      } finally {
        events = await stopTrace(page);
        await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
      }
      const result = split(events, YEAR);
      report(t, 'game', result);
      assert.deepEqual(result.loading.map((x) => Math.round(x.dur)), [], 'no task over 50 ms while the year loads');
    });
  },
};
