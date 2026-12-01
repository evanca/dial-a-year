// The pin-to-panel morph, frame by frame on a stepped clock
// (morph-clock.mjs): on every frame of the open some part of the paper or
// the hero is up; both travel one path (one centre, the paper inside the
// hero with its width or height matched, while both show); the hero comes up
// while it is still travelling (no hold, no swap at the end); the copy is
// gone at the end and the hero is itself. The close starts on the hero as
// shown (a placeholder too) and plays the morph backwards into the pin, and
// a close mid-flight carries on from the frame it was on.
import assert from 'node:assert/strict';
import { createChain } from './chain.mjs';
import { CLOCK, MEASURE } from './morph-clock.mjs';

const READY = `window.__experience?.state.name === 'YEAR_BOARD' && document.querySelector('button.open')
  && !document.querySelector('[data-state="loading"]')`;
const OPEN = 600; // FLIGHT.open
const BACK = 420; // FLIGHT.back
const STEP = 20;
const TOL = 3; // px: one path
const UP = 0.5; // a layer this opaque shows the object

const CASES = [
  { name: 'At the Cinema 1999, laptop', year: 1999, topic: 'movies', width: 1280, height: 800 },
  { name: 'Headlines 1999, laptop', year: 1999, topic: 'news', width: 1280, height: 800 },
  { name: 'At the Cinema 1999, phone', year: 1999, topic: 'movies', width: 390, height: 844 },
  // The long receipt list, taller than the hero: matched by height.
  { name: 'The Price of Life 1985, phone', year: 1985, topic: 'prices', width: 390, height: 844 },
  // The coupon: its head's top margin reaches outside the card on the board.
  { name: 'The Price of Life 1968, laptop', year: 1968, topic: 'prices', width: 1280, height: 800 },
  { name: 'The Price of Life 1977, laptop', year: 1977, topic: 'prices', width: 1280, height: 800 },
  // The player bar takes room from the sleeve, and closing hides it.
  { name: 'The Sound of 1968, laptop', year: 1968, topic: 'music', width: 1280, height: 800 },
];
// Topics closed while they still load: the hero is the placeholder.
const LOADING = [[1985, 'news'], [1985, 'events'], [1985, 'prices'], [1985, 'people'], [1977, 'mystery']];

const pinOf = (topic) => `document.querySelector('li[data-topic="${topic}"]')`;
// The pin's paper: centre and size, untilted, at rest.
const PIN_AT = (topic) => `(() => {
  const card = ${pinOf(topic)}.querySelector('article.card');
  const r = card.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: card.offsetWidth, h: card.offsetHeight };
})()`;
const OPEN_PAUSED = (topic) => `(() => {
  ${pinOf(topic)}.querySelector('button.open').click();
  return window.__clock.start();
})()`;
const CLOSE_PAUSED = `(() => {
  [...document.querySelectorAll('dialog[open] .artifact-actions button')].at(-1).click();
  return window.__clock.start();
})()`;
const at = (ms) => `(window.__clock.step(${ms}), ${MEASURE})`;
const LOADED = `!!document.querySelector('dialog[open] .stage-hero .obj-hero:not(.is-placeholder)')`;

const up = (l) => l && l.o >= UP && l.area > 0;
const near = (a, b, what) => {
  assert.ok(Math.abs(a.x - b.x) <= TOL && Math.abs(a.y - b.y) <= TOL, `${what}: centres ${JSON.stringify([a, b])}`);
  assert.ok(Math.abs(a.w - b.w) <= TOL && Math.abs(a.h - b.h) <= TOL, `${what}: drawn sizes ${JSON.stringify([a, b])}`);
};
// The paper and the hero as one object: one centre, the paper inside the
// hero with one side matched (width, or height for a taller paper).
const one = (paper, hero, what) => {
  assert.ok(Math.abs(paper.x - hero.x) <= TOL && Math.abs(paper.y - hero.y) <= TOL, `${what}: centres ${JSON.stringify([paper, hero])}`);
  assert.ok(paper.w <= hero.w + TOL && paper.h <= hero.h + TOL, `${what}: the paper inside the hero ${JSON.stringify([paper, hero])}`);
  assert.ok(Math.abs(paper.w - hero.w) <= TOL || Math.abs(paper.h - hero.h) <= TOL, `${what}: one side matched ${JSON.stringify([paper, hero])}`);
};
const moved = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) > 8 || Math.abs(a.w - b.w) > 4;

// Frames from 0 to `until` (the last one exactly at it: the end frame,
// before the end callbacks have removed anything).
async function frames(page, until) {
  const out = [];
  for (let ms = 0; ms < until; ms += STEP) out.push({ ms, ...(await page.evaluate(at(ms))) });
  out.push({ ms: until, ...(await page.evaluate(at(until))) });
  return out;
}

// Every frame shows the object, and wherever both layers show they are one.
function oneObject(list, [top, under], what) {
  for (const f of list) {
    assert.ok(up(f[top]) || up(f[under]), `${what} ${f.ms} ms: nothing shows ${JSON.stringify(f)}`);
    if (f[top]?.o > 0.05 && f[under]?.o > 0.05) one(f[top], f[under], `${what} ${f.ms} ms`);
  }
}

export default {
  name: 'pin morph',
  async run(t, page) {
    for (const c of CASES) {
      const step = createChain(t, page); // each case loads its own page
      await step(`${c.name}: the open is one object growing from the pin into the hero`, async () => {
        await page.open(`/?board=${c.year}`, { ready: READY, width: c.width, height: c.height });
        await page.evaluate(`${pinOf(c.topic)}.scrollIntoView({ block: 'center' })`);
        await page.evaluate(CLOCK);
        const pin = await page.evaluate(PIN_AT(c.topic));
        await page.evaluate(OPEN_PAUSED(c.topic));
        await page.waitFor(LOADED, { timeout: 8_000, what: 'the loaded hero' });
        const open = await frames(page, OPEN + 40);
        oneObject(open, ['copy', 'hero'], 'open');
        // The hero comes up while it is still on its way, not on landing.
        const last = open.at(-1);
        const shown = open.find((f) => f.hero?.o >= UP);
        assert.ok(shown && moved(shown.hero, last.hero), `the hero is travelling when it shows (no hold, no swap): ${JSON.stringify([shown, last])}`);
        assert.ok(shown.ms <= OPEN * 0.6, `the cross-fade is over the middle: hero up at ${shown?.ms} ms`);
        assert.ok(!(last.copy?.o > 0.01), `the copy is gone by the end: ${JSON.stringify(last.copy)}`);
        assert.equal(last.hero.o, 1);
        near(open[0].copy, pin, 'the copy starts as the pin');
        await page.evaluate('window.__clock.release()');
        await page.waitFor(`!document.querySelector('.flight-copy') && !document.querySelector('dialog[data-flight]')`, { what: 'the copy removed' });
        const rest = await page.evaluate(`(() => {
          const hero = document.querySelector('dialog[open] .stage-hero .obj-hero');
          return { pose: ${MEASURE}.hero, drop: getComputedStyle(hero).animationName };
        })()`);
        near(rest.pose, last.hero, 'the hero stays where the morph left it');
        assert.equal(rest.drop, 'none', 'a hero that arrived by flight does not pin-drop');
      });

      await step(`${c.name}: close plays the morph backwards into the pin`, async () => {
        const hero = (await page.evaluate(MEASURE)).hero;
        await page.evaluate(CLOSE_PAUSED);
        // The pin as it is once focus is back on it (the focus lift).
        const pin = await page.evaluate(PIN_AT(c.topic));
        const back = await frames(page, BACK);
        assert.ok(back[0].ghost, 'the hero flies home too');
        near(back[0].ghost, hero, 'the close starts on the hero');
        oneObject(back, ['backCopy', 'ghost'], 'close');
        const end = back.at(-1);
        near(end.backCopy, pin, 'the copy lands as the pin');
        assert.equal(end.backCopy.o, 1);
        assert.ok(!(end.ghost?.o > 0.01), 'the hero is gone into the pin');
        await page.evaluate('window.__clock.release()');
        await page.waitFor(`!document.querySelector('.is-back, .panel-flight')
          && getComputedStyle(${pinOf(c.topic)}.querySelector('article.card')).opacity === '1'`, { what: 'the pin shown again' });
      });

      await step(`${c.name}: a close mid-flight carries on from the current frame`, async () => {
        const pin = await page.evaluate(PIN_AT(c.topic));
        await page.evaluate(OPEN_PAUSED(c.topic));
        await page.waitFor(LOADED, { timeout: 8_000, what: 'the loaded hero' });
        const mid = await page.evaluate(at(OPEN * 0.4));
        await page.evaluate(CLOSE_PAUSED);
        const back = await frames(page, (OPEN * 0.4 * BACK) / OPEN);
        near(back[0].backCopy, mid.copy, 'the copy does not jump');
        near(back[0].ghost, mid.hero, 'the hero does not jump');
        assert.equal(back[0].backCopy.o, mid.copy.o);
        assert.equal(back[0].ghost.o, mid.hero.o);
        oneObject(back, ['backCopy', 'ghost'], 'mid-flight close');
        near(back.at(-1).backCopy, pin, 'the copy lands as the pin');
        await page.evaluate('window.__clock.release()');
        await page.waitFor(`!document.querySelector('.is-back, .panel-flight')`, { what: 'the layers removed' });
      });
    }

    for (const [year, topic] of LOADING) {
      const step = createChain(t, page);
      await step(`${topic} ${year}: closed while it loads, the placeholder keeps its size`, async () => {
        await page.send('Fetch.enable', { patterns: [{ urlPattern: `*${year}*${topic}*` }] }); // held, never answered
        try {
          const button = `${pinOf(topic)}?.querySelector('button.open')`;
          await page.open(`/?board=${year}`, { ready: `window.__experience?.state.name === 'YEAR_BOARD' && !!${button}`, width: 1280, height: 800 });
          await page.evaluate(CLOCK);
          await page.evaluate(`${button}.click()`);
          await page.waitFor(`document.querySelector('dialog[open] .obj-hero') && !document.querySelector('dialog[data-flight]')`, { what: 'the paper landed' });
          assert.ok(await page.evaluate(`!!document.querySelector('dialog[open] .obj-hero.is-placeholder')`), 'the topic still loads');
          const hero = (await page.evaluate(MEASURE)).hero;
          await page.evaluate(CLOSE_PAUSED);
          near((await page.evaluate(at(0))).ghost, hero, 'the close starts on the placeholder');
          await page.evaluate('window.__clock.release()');
          await page.waitFor(`!document.querySelector('.is-back, .panel-flight')`, { what: 'the layers removed' });
        } finally {
          await page.send('Fetch.disable');
        }
      });
    }
  },
};
