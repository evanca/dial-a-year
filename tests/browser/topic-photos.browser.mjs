// Regression test for the topic-photo fade (it once left photos at opacity 0):
// in the 1999 board review, a topic panel must end with no is-loading box and
// a visible hero photo, on the first open and after closing and reopening.
import assert from 'node:assert/strict';
import { createChain } from './chain.mjs';

const PANEL = 'dialog.artifact-panel[open]';
const READY = `window.__experience?.state.name === 'YEAR_BOARD' && document.querySelector('button.open')
  && !document.querySelector('[data-state="loading"]')`;
const OPEN = `window.__call?.experience.state.name === 'ARTIFACT_OPEN' || window.__experience?.state.name === 'ARTIFACT_OPEN'`;
const BOARD = `window.__experience?.state.name === 'YEAR_BOARD'`;
const TOPICS = ['The World', 'People & Culture', 'At the Cinema'];

// Every photo in the panel is shown: no box still loading, and the hero's
// photo is opaque and decoded.
const SHOWN = `(() => {
  const panel = document.querySelector(${JSON.stringify(PANEL)});
  if (!panel || panel.querySelector('.is-loading')) return false;
  const img = panel.querySelector('.obj-hero img');
  return !!img && img.naturalWidth > 0 && getComputedStyle(img).opacity === '1';
})()`;

// What the panel shows, for the failure message.
const STATE = `JSON.stringify([...document.querySelectorAll(${JSON.stringify(`${PANEL} img`)})].map((i) => ({
  loading: !!i.closest('.is-loading'), complete: i.complete, w: i.naturalWidth, opacity: getComputedStyle(i).opacity,
  hero: !!i.closest('.obj-hero'), src: i.currentSrc.slice(-40) })))`;

export default {
  name: 'topic photos fade',
  async run(t, page) {
    const step = createChain(t, page);
    await step('the 1999 board opens', () => page.open('/?board=1999', { ready: READY }));

    for (const topic of TOPICS) {
      for (const pass of ['first open', 'reopen']) {
        await step(`${topic}: photos shown on ${pass}`, async () => {
          await page.clickUntil({ name: topic }, OPEN);
          try {
            await page.waitFor(SHOWN, { timeout: 8_000, what: `${topic} photos shown` });
          } catch (error) {
            error.message += ` ${await page.evaluate(STATE)}`;
            throw error;
          }
          assert.equal(await page.evaluate(`document.querySelectorAll(${JSON.stringify(`${PANEL} .is-loading`)}).length`), 0);
          await page.press('Escape');
          await page.waitFor(BOARD, { what: 'the board' });
        });
      }
    }
  },
};
