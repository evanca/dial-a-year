// The pins arrive with their pictures (pin-pictures preload): the year's
// Spotify cover and photos load during the tunnel, so when the board first
// shows, every picture on its pins is already complete. Goes through the
// tunnel on its own (no Skip Travel, which would cut the preload short).
// Needs the Spotify CDN (i.scdn.co) for the music cover; the test server
// only serves the site's own files, so covers come from the real CDN.
import assert from 'node:assert/strict';
import { createChain } from './chain.mjs';
import { openGame } from './game.mjs';

// From the first frame the board has its pins, records the pin pictures
// then and the time until every one is complete (window.__pinPics).
const RECORD = `(() => {
  const pics = (window.__pinPics = { first: null, doneAfter: null });
  const imgs = () => [...document.querySelectorAll('.pins .slot img')];
  const state = (i) => ({ src: i.currentSrc.slice(-30), complete: i.complete && i.naturalWidth > 0 });
  const tick = () => {
    if (pics.doneAfter !== null) return;
    const list = imgs();
    if (pics.first === null && document.querySelector('.pins .slot[data-topic]') && list.length) {
      pics.first = { at: performance.now(), imgs: list.map(state) };
    }
    if (pics.first && list.every((i) => state(i).complete)) pics.doneAfter = performance.now() - pics.first.at;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return true;
})()`;

async function boardPictures(page, query) {
  await openGame(page, query, { reduced: true });
  assert.equal(await page.state(), 'SHARED_ENTRY');
  await page.evaluate(RECORD);
  await page.press('Enter');
  await page.waitState('TIME_TUNNEL');
  await page.waitState('YEAR_BOARD', { timeout: 120_000 });
  await page.waitFor(`window.__pinPics.doneAfter !== null`, { timeout: 30_000, what: 'the pin pictures to be complete' });
  return page.evaluate(`window.__pinPics`);
}

export default {
  name: 'pin pictures arrive with the board',
  async run(t, page) {
    for (const [name, query] of [
      ['the 1985 birthday link', '&year=1985&for=Oswald&msg=4&bday=1#born=1985-07-13'],
      ['a plain 1999 link', '&year=1999'],
    ]) {
      // Each link is its own chain: one failing does not skip the other.
      await createChain(t, page)(`${name}: every pin picture is complete when the board first shows`, async () => {
        const { first, doneAfter } = await boardPictures(page, query);
        t.diagnostic(`${name}: ${first.imgs.length} pictures, ${first.imgs.filter((i) => !i.complete).length} incomplete at first frame, all complete ${doneAfter.toFixed(0)} ms after`);
        assert.ok(first.imgs.length > 0, 'the pins show pictures');
        assert.deepEqual(first.imgs.filter((i) => !i.complete), [], `incomplete at the first frame (+${doneAfter.toFixed(0)} ms)`);
      });
    }
  },
};
