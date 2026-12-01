// A lost WebGL context in a real browser (src/boot/context-loss.js):
// WEBGL_lose_context drops the room's own context. A restore within 3 s
// keeps the 3D room; none hands over to the 2D fallback where the player
// was: the typed-year panel with no year, the year's board with /?year=
// kept. The fallback says why once, in a live region.
import assert from 'node:assert/strict';
import { createChain } from './chain.mjs';
import { openGame, skipTravel } from './game.mjs';

const LOST_LINE = 'The room went dark, so the game switched to its 2D version.';
// The room's context, the one three.js drew with, and its loss extension.
const LOSE = `(window.__lose = document.getElementById('scene').getContext('webgl2').getExtension('WEBGL_lose_context'), true)`;
// The browser's own note on a lost context is expected here.
const expectedNote = (p) => /CONTEXT_LOST_WEBGL|context lost/i.test(p);
const dropExpected = (page) => {
  const kept = page.problems.filter((p) => !expectedNote(p));
  page.problems.splice(0, page.problems.length, ...kept);
};

// Waits across the page load the handover makes; evaluating mid-swap fails.
async function waitFallback(page, check, what) {
  const end = Date.now() + 60_000;
  for (;;) {
    const ok = await page.evaluate(`(() => { try { return Boolean(window.__fallback && (${check})); } catch { return false; } })()`)
      .catch(() => false);
    if (ok) return;
    if (Date.now() > end) throw new Error(`Timed out waiting for ${what}`);
    await page.sleep(200);
  }
}

const liveSays = (text) => `[...document.querySelectorAll('[aria-live]')].some((n) => n.textContent === ${JSON.stringify(text)})`;

export default {
  name: 'context loss',
  async run(t, page) {
    const step = createChain(t, page);

    await step('lost on the title card with no restore: the 2D year panel, no year in the address', async () => {
      await openGame(page, '', { reduced: true });
      await page.evaluate(LOSE);
      await page.evaluate(`(window.__lose.loseContext(), true)`);
      await waitFallback(page, `window.__fallback.experience.state.name === 'PHONE_READY'`, 'the 2D year panel');
      assert.equal(await page.evaluate(`window.__fallback.reason`), 'context-lost');
      assert.equal(await page.evaluate(`document.documentElement.dataset.boot`), 'fallback');
      assert.equal(await page.visible('#scene'), false);
      assert.equal(await page.evaluate(`Boolean(document.querySelector('.en-title'))`), false, 'no title card');
      await page.waitFor(`document.activeElement?.id === 'fb-year'`, { what: 'focus in the year field' });
      assert.equal(await page.evaluate(`new URLSearchParams(location.search).has('year')`), false);
      await page.waitFor(liveSays(LOST_LINE), { what: 'the switch announced' });
      assert.equal(await page.evaluate(`[...document.querySelectorAll('[aria-live]')].filter((n) => n.textContent === ${JSON.stringify(LOST_LINE)}).length`), 1,
        'announced once');
      dropExpected(page);
    });

    await step('on the 1985 board, a restore within 3 s keeps the 3D room', async () => {
      await openGame(page, '&year=1985', { reduced: true });
      await page.clickUntil({ name: 'Enter 1985' }, `window.__call.experience.state.name === 'TIME_TUNNEL'`);
      await skipTravel(page, 1985);
      await page.evaluate(LOSE);
      await page.evaluate(`(window.__lose.loseContext(), true)`);
      await page.sleep(1000);
      await page.evaluate(`(window.__lose.restoreContext(), true)`);
      await page.sleep(4000);
      assert.equal(await page.evaluate(`document.documentElement.dataset.boot`), 'room');
      assert.equal(await page.evaluate(`Boolean(window.__fallback)`), false);
      assert.equal(await page.state(), 'YEAR_BOARD');
      dropExpected(page);
    });

    await step('lost on the 1985 board with no restore: the 2D 1985 board, /?year=1985 kept', async () => {
      await page.evaluate(LOSE);
      await page.evaluate(`(window.__lose.loseContext(), true)`);
      await waitFallback(page, `window.__fallback.experience.state.name === 'YEAR_BOARD'`, 'the 2D 1985 board');
      assert.equal(await page.evaluate(`window.__fallback.reason`), 'context-lost');
      assert.equal(await page.text('#board-title'), '1985 board');
      assert.equal(await page.evaluate(`new URLSearchParams(location.search).get('year')`), '1985');
      assert.equal(await page.evaluate(`Boolean(document.querySelector('dialog.share-dialog--entry[open]'))`), false, 'no invitation');
      await page.waitFor(liveSays(LOST_LINE), { what: 'the switch announced' });
      dropExpected(page);
    });
  },
};
