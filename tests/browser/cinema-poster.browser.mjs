// The At the Cinema pin on the 1999 board: the mixtape clamshell shows the
// film's poster (the panel hero's TMDB image) under its label, date and
// BE KIND sticker; the paper that flies to the panel carries the same poster;
// the panel ends with the same image shown and no is-loading box. With the
// poster host blocked the case keeps its drawn cover and the panel still opens.
import assert from 'node:assert/strict';
import { createChain } from './chain.mjs';

const PANEL = 'dialog.artifact-panel[open]';
const READY = `window.__experience?.state.name === 'YEAR_BOARD' && document.querySelector('button.open')
  && !document.querySelector('[data-state="loading"]')`;
const BOARD = `window.__experience?.state.name === 'YEAR_BOARD'`;
const PIN = 'li[data-topic="movies"]';
const POSTER = `${PIN} .clamshell__cover > img`;

// Where the sticker sits on its case, in layout px (no board tilt): its top
// against the cover's bottom, and its centre against the case's right edge.
const STICKER_AT = (root) => `(() => {
  const paper = ${root}.querySelector('.clamshell'), cover = paper.querySelector('.clamshell__cover');
  const s = paper.querySelector('.clamshell__rewind');
  return { top: s.offsetTop, size: s.offsetWidth, centerX: s.offsetLeft + s.offsetWidth / 2, paperW: paper.clientWidth,
    paperH: paper.clientHeight, coverBottom: cover.offsetTop + cover.offsetHeight, coverH: cover.offsetHeight };
})()`;

// The case's words and sticker, and the poster if any, as the page shows them.
const CASE = `(() => {
  const pin = document.querySelector(${JSON.stringify(PIN)});
  const img = pin?.querySelector('.clamshell__cover > img');
  const seen = (sel) => !!pin?.querySelector(sel)?.checkVisibility();
  return {
    title: pin?.querySelector('.clamshell__title')?.textContent ?? '',
    date: seen('.clamshell__label .date') ? pin.querySelector('.clamshell__label .date').textContent : '',
    sticker: seen('.clamshell__rewind') ? pin.querySelector('.clamshell__rewind').textContent : '',
    drawn: getComputedStyle(pin.querySelector('.clamshell__cover')).backgroundImage.startsWith('linear-gradient'),
    noPhoto: !!pin?.querySelector('.clamshell__cover.no-photo'),
    poster: img && { src: img.currentSrc, w: img.naturalWidth, opacity: getComputedStyle(img).opacity },
    at: ${STICKER_AT('pin')},
  };
})()`;

// Opens the pin with a click and, in the same task, reads the flying copy.
const OPEN_AND_READ_FLIGHT = `(() => {
  document.querySelector(${JSON.stringify(`${PIN} button.open`)}).click();
  const img = document.querySelector('dialog .flight-copy .clamshell__cover > img');
  const copy = document.querySelector('dialog .flight-copy');
  return { flying: !!copy, src: img?.src ?? null, at: copy && ${STICKER_AT('copy')} };
})()`;

const HERO_SHOWN = `(() => {
  const panel = document.querySelector(${JSON.stringify(PANEL)});
  if (!panel || panel.querySelector('.is-loading')) return false;
  const img = panel.querySelector('.obj-hero img');
  return !!img && img.naturalWidth > 0 && getComputedStyle(img).opacity === '1' && img.currentSrc;
})()`;

export default {
  name: 'cinema poster on the clamshell',
  async run(t, page) {
    const step = createChain(t, page);
    let poster;
    let sticker;

    await step('the 1999 board: the clamshell shows the loaded poster and keeps its label, date and sticker', async () => {
      await page.open('/?board=1999', { ready: READY, width: 1280, height: 800 });
      await page.waitFor(`document.querySelector(${JSON.stringify(POSTER)})?.naturalWidth > 0`, { timeout: 10_000, what: 'the poster on the case' });
      const view = await page.evaluate(CASE);
      assert.match(view.title, /Blair Witch/);
      assert.match(view.date, /1999/);
      assert.equal(view.sticker, 'BE KIND');
      assert.match(view.poster.src, /^https:\/\/image\.tmdb\.org\/t\/p\/w500\//);
      assert.equal(view.poster.opacity, '1');
      // Lower and smaller with a poster: below the poster's title and faces,
      // on the case's right edge where the cover meets the label.
      const { at } = view;
      assert.ok(at.size < 66, `smaller than the 66 px sticker: ${at.size}`);
      assert.ok(at.top > at.coverBottom - at.coverH * 0.2, `low on the cover: ${JSON.stringify(at)}`);
      assert.ok(Math.abs(at.centerX - at.paperW) <= 2, `centred on the case edge: ${JSON.stringify(at)}`);
      sticker = at;
      poster = view.poster.src;
    });

    await step('the flight carries the same poster and the panel hero shows it, with no is-loading box', async () => {
      const flight = await page.evaluate(OPEN_AND_READ_FLIGHT);
      assert.ok(flight.flying, 'the paper flies (full motion)');
      assert.equal(flight.src, poster, 'the flying copy shows the pin poster');
      // The copy's width is the pin's sub-pixel width, so allow 1 px.
      const spot = (at) => [at.size, at.top - at.coverBottom, at.centerX - at.paperW];
      spot(flight.at).forEach((v, i) => assert.ok(Math.abs(v - spot(sticker)[i]) <= 1,
        `the flying copy has the sticker where the pin has it: ${JSON.stringify([flight.at, sticker])}`));
      const hero = await page.waitFor(HERO_SHOWN, { timeout: 8_000, what: 'the panel hero poster' });
      assert.equal(hero, poster, 'the hero is the same image');
      assert.equal(await page.evaluate(`document.querySelectorAll(${JSON.stringify(`${PANEL} .is-loading`)}).length`), 0);
      await page.press('Escape');
      await page.waitFor(BOARD, { what: 'the board' });
    });

    await step('no poster (host blocked): the drawn cover, no gap text, and the panel opens clean', async () => {
      await page.open('/?board=1999', { ready: READY, width: 1280, height: 800, block: ['*image.tmdb.org*'] });
      await page.waitFor(`!document.querySelector(${JSON.stringify(POSTER)})`, { timeout: 8_000, what: 'the failed poster dropped' });
      const view = await page.evaluate(CASE);
      assert.equal(view.poster, null);
      assert.ok(view.drawn && !view.noPhoto, 'the drawn gradient cover, not the no-photo print');
      // No poster: the sticker where it always was (top 22%, 66 px).
      assert.equal(view.at.size, 66);
      assert.equal(view.at.coverH, sticker.coverH, 'the poster sticker leaves the cover and label sizes alone');
      assert.ok(Math.abs(view.at.top - Math.round(view.at.paperH * 0.22)) <= 1, `sticker unchanged: ${JSON.stringify(view.at)}`);
      assert.equal(view.sticker, 'BE KIND');
      assert.match(view.date, /1999/);
      await page.clickUntil({ name: 'At the Cinema' }, `!!document.querySelector(${JSON.stringify(PANEL)})`);
      await page.waitFor(`document.querySelector(${JSON.stringify(`${PANEL} .obj-hero`)}) && !document.querySelector(${JSON.stringify(`${PANEL} .is-loading`)})`,
        { timeout: 8_000, what: 'the panel with no is-loading box' });
      await page.press('Escape');
      await page.waitFor(BOARD, { what: 'the board' });
    });
  },
};
