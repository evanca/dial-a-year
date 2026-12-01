// Birthday links end to end: a /?year=YYYY&for=Name&bday=1 link
// opens the birthday invitation, Enter goes to the year's board, and the
// board pins MANY UNHAPPY RETURNS without covering any pin, with the
// birthday Operator line. The share dialog builds a birthday link. Used by
// the shared-links suite (3D) and the fallback suite (?nowebgl).
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { giftLink } from '../../../src/share/birthday.js';
import { selectDayCardItems } from '../../../src/share/day-card.js';
import { checkBirthDate } from '../../../src/share/date.js';
import { displayTitle, shortDate } from '../../../src/artifacts/format.js';

const INVITE = 'dialog.share-dialog--invite[open]';
export const BIRTHDAY_LINE = "HAPPY BIRTHDAY. THE PAST REMEMBERS YOU… EVEN IF YOU DON'T REMEMBER IT.";

// The papers and tapes the card overlaps by more than a few pixels.
export const CARD_HITS = `(() => {
  const card = document.querySelector('.slot--bday .bday').getBoundingClientRect();
  const hits = [];
  for (const n of document.querySelectorAll('.pins .slot .card, .pins .slot .tag, .slot--year .year, .slot--share .share, .dont')) {
    const r = n.getBoundingClientRect();
    const x = Math.min(r.right, card.right) - Math.max(r.left, card.left);
    const y = Math.min(r.bottom, card.bottom) - Math.max(r.top, card.top);
    if (x > 4 && y > 4) hits.push(n.closest('.slot')?.className ?? n.className);
  }
  return hits;
})()`;

export async function expectInvitation(page, year) {
  await page.waitFor(`document.querySelector('dialog.share-dialog--entry[open]')`, { what: 'the invitation' });
  assert.match(await page.text('dialog.share-dialog--entry[open] h2'), new RegExp(`^Anna… someone dialed the year you were born\\. ${year}$`));
}

// On the board: the card, its words, no pin covered, the birthday line.
// A birthday link with no #born= gets no Day_Card.
export async function expectCard(page, year, skin) {
  await page.waitFor(`document.querySelector('.slot--bday .bday')?.checkVisibility()`, { what: 'the birthday card' });
  assert.equal(await page.evaluate(`document.querySelector('.board').dataset.skin`), skin);
  assert.equal(await page.text('.slot--bday .bday__text'), 'MANY UNHAPPY RETURNS');
  assert.deepEqual(await page.evaluate(CARD_HITS), [], 'the card covers nothing');
  await page.waitFor(`document.querySelector('.operator')?.textContent === ${JSON.stringify(BIRTHDAY_LINE)}`, { what: 'the birthday line' });
  const params = await page.evaluate(`Object.fromEntries(new URLSearchParams(location.search))`);
  assert.equal(params.year, String(year));
  assert.equal(params.bday, '1');
  await expectNoDayCard(page);
}

// ---- The Day_Card (tasks 17.2 and 18.1) ----

const TOPICS = ['music', 'movies', 'events'];
const DATA = new URL('../../../data/', import.meta.url);

// A birth date found by scanning data/ now: the nearest dated items give
// three in the window with one exact match, so a data refresh cannot break
// the test by moving a date. Years nearest 1985 first, so the board is a
// well-loaded one. Returns { year, birthDate, items }.
export function pickDayCardDate() {
  const years = [];
  for (let y = 1940; y <= 2025; y++) years.push(y);
  years.sort((a, b) => Math.abs(a - 1985) - Math.abs(b - 1985) || a - b);
  for (const year of years) {
    const byTopic = {};
    for (const topic of TOPICS) {
      const file = new URL(`${year}/${topic}.json`, DATA);
      byTopic[topic] = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')).artifacts ?? []) : [];
    }
    for (const date of TOPICS.flatMap((t) => byTopic[t].map((a) => a.date)).filter((d) => typeof d === 'string').sort()) {
      if (checkBirthDate(date) !== date) continue;
      const items = selectDayCardItems(date, byTopic);
      if (items.length === 3 && items[0].exact && items.filter((i) => i.exact).length === 1) return { year, birthDate: date, items };
    }
  }
  throw new Error('no birth date in data/ gives three Day_Card items and one exact match');
}

// The search string of a Gift_Link for a picked date (the real link rule).
// The query and the fragment of a Gift_Link (`?year=..&for=..&bday=1#born=..`):
// append it to a path as it is, or turn its `?` into `&` after other params.
export const giftSearch = ({ birthDate }, name = 'Anna') => {
  const url = new URL(giftLink('http://x.test/', birthDate, name));
  return url.search + url.hash;
};

export const DAY_CARD = '.slot--day-card .day-card';
export const DAY_CARD_HEADING = 'Around the day you were born';
export const BOARD_SIZES = [[320, 568], [390, 844], [768, 1024], [1280, 800]];

// What the Day_Card overlaps by more than a few pixels: pins, the year
// card, the share envelope, the handset, the note, the cake card.
export const DAY_CARD_HITS = `(() => {
  const card = document.querySelector('${DAY_CARD}').getBoundingClientRect();
  const hits = [];
  for (const n of document.querySelectorAll('.pins .slot .card, .pins .slot .tag, .slot--year .year, .slot--share .share, .room-btn, .dont, .slot--bday .bday')) {
    const r = n.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    const x = Math.min(r.right, card.right) - Math.max(r.left, card.left);
    const y = Math.min(r.bottom, card.bottom) - Math.max(r.top, card.top);
    if (x > 4 && y > 4) hits.push(n.closest('.slot')?.className ?? n.className);
  }
  return hits;
})()`;

// No horizontal scroll, the card inside the viewport, and each line of it
// inside the card with none of its text cut off by an overflow box.
export const DAY_CARD_FIT = `(() => {
  const W = innerWidth, issues = [];
  const doc = document.scrollingElement;
  if (doc.scrollWidth > W + 1) issues.push('page is ' + doc.scrollWidth + ' px wide');
  const board = document.querySelector('.board-scene');
  if (board && board.scrollWidth > board.clientWidth + 1) issues.push('board scrolls sideways');
  const card = document.querySelector('${DAY_CARD}').getBoundingClientRect();
  if (card.left < -1 || card.right > W + 1) issues.push('card past the viewport ' + Math.round(card.left) + ',' + Math.round(card.right));
  for (const n of document.querySelectorAll('${DAY_CARD}, ${DAY_CARD} *')) {
    const r = n.getBoundingClientRect();
    if (n !== document.querySelector('${DAY_CARD}') && (r.left < card.left - 3 || r.right > card.right + 3)) issues.push('outside the card: ' + n.className);
    if (n.scrollWidth > n.clientWidth + 1 && n.clientWidth > 0 && /hidden|clip/.test(getComputedStyle(n).overflowX)) issues.push('cut off: ' + n.className);
  }
  for (const d of document.querySelectorAll('${DAY_CARD} .day-card__date')) {
    if (!/\\d/.test(d.textContent)) issues.push('no date: ' + d.textContent);
  }
  return issues;
})()`;

const settledBoard = `document.querySelector('button.open') && !document.querySelector('[data-state="loading"]')`;

// A plain birthday link, an old-style link: the board loads and no
// Day_Card ever stands on it.
export async function expectNoDayCard(page) {
  await page.waitFor(settledBoard, { timeout: 60_000, what: 'the board' });
  await page.sleep(800);
  assert.equal(await page.evaluate(`document.querySelector('.slot--day-card')`), null, 'no Day_Card without a valid #born=');
}

// The Day_Card on a Gift_Link's board, at the current size.
export async function expectDayCard(page, pick) {
  await page.waitFor(`document.querySelector('${DAY_CARD}')?.checkVisibility()`, { timeout: 60_000, what: 'the Day_Card' });
  assert.equal(await page.text(`${DAY_CARD} .day-card__head`), DAY_CARD_HEADING);
  const items = await page.evaluate(`[...document.querySelectorAll('${DAY_CARD} .day-card__item')].map((li) => ({
    title: li.querySelector('.day-card__title').textContent, date: li.querySelector('.day-card__date').textContent,
    exact: Boolean(li.querySelector('.day-card__exact')) }))`);
  assert.deepEqual(items.map(({ title, date, exact }) => ({ title, date, exact })),
    pick.items.map(({ artifact, exact }) => ({ title: displayTitle(artifact), date: shortDate(artifact.date), exact })),
    'the items, their real dates and the exact match, as the data gives them');
  assert.equal(items.length, pick.items.length, 'three items');
  assert.equal(items.filter((i) => i.exact).length, 1, 'one exact match');
  assert.ok(items[0].exact, 'the exact match is first');
  assert.ok(items.every((i) => i.title.trim() && /\d/.test(i.date)), 'every item has a title and a date');
  assert.equal(await page.evaluate(`document.querySelector('.slot--bday .bday')?.checkVisibility() ?? false`), true, 'the cake card shows too');
  assert.equal(await page.text('.slot--bday .bday__text'), 'MANY UNHAPPY RETURNS');
}

// The Day_Card at each of the four sizes: overlaps nothing, no sideways
// scroll, no cut-off date. Puts the window back to `restore`.
export async function expectDayCardSizes(page, pick, { restore = { width: 800, height: 560 } } = {}) {
  try {
    for (const [width, height] of BOARD_SIZES) {
      await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      await page.sleep(900);
      await page.waitFor(`document.querySelector('${DAY_CARD}')?.checkVisibility()`, { what: `the Day_Card at ${width}x${height}` });
      assert.deepEqual(await page.evaluate(DAY_CARD_HITS), [], `the Day_Card covers nothing at ${width}x${height}`);
      assert.deepEqual(await page.evaluate(DAY_CARD_FIT), [], `the Day_Card fits at ${width}x${height}`);
      assert.deepEqual(await page.evaluate(CARD_HITS), [], `the cake card covers nothing at ${width}x${height}`);
    }
  } finally {
    await page.send('Emulation.setDeviceMetricsOverride', { ...restore, deviceScaleFactor: 1, mobile: false });
    await page.sleep(600);
  }
}

// Plain text: no control, no tab stop, and a click does nothing.
export async function expectDayCardInert(page) {
  assert.deepEqual(await page.evaluate(`[...document.querySelectorAll('${DAY_CARD}, ${DAY_CARD} *')]
    .filter((n) => n.matches('a, button, input, select, textarea, summary, [role], [tabindex], [onclick]') || n.tabIndex >= 0).map((n) => n.tagName)`), [],
  'no focusable or interactive node');
  const before = await page.evaluate(`(window.__call ?? window.__fallback).experience.state.name`);
  const at = await page.evaluate(`(() => { const r = document.querySelector('${DAY_CARD} .day-card__item').getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
    await page.send('Input.dispatchMouseEvent', { type, ...at, button: 'left', clickCount: 1 });
  }
  await page.sleep(300);
  assert.equal(await page.evaluate(`(window.__call ?? window.__fallback).experience.state.name`), before, 'a click changes nothing');
  assert.equal(await page.evaluate(`document.querySelector('dialog[open]')`), null, 'a click opens nothing');
  assert.ok(await page.evaluate(`!document.activeElement?.closest('${DAY_CARD}')`), 'a click focuses nothing in the card');
}

// Reduced motion on: everything that moves on the card is a fade of 150 ms
// or less (or nothing).
export async function expectDayCardFadesOnly(page) {
  assert.deepEqual(await page.evaluate(`(() => {
    const bad = [];
    for (const a of document.querySelector('.slot--day-card').getAnimations({ subtree: true })) {
      const props = new Set(a.effect.getKeyframes().flatMap((k) => Object.keys(k)).filter((k) => !['offset', 'easing', 'composite', 'computedOffset'].includes(k)));
      const ms = a.effect.getComputedTiming().endTime;
      if ([...props].some((p) => p !== 'opacity') || ms > 150) bad.push([...props].join('+') + ' ' + ms + 'ms');
    }
    return bad;
  })()`), [], 'only instant changes or fades of 150 ms or less');
}

// The Operator's birthday line, as the board shows it for this setting.
export async function operatorSeen(page) {
  await page.waitFor(`document.querySelector('.operator')?.textContent`, { timeout: 15_000, what: 'the Operator line' });
  return page.evaluate(`({ text: document.querySelector('.operator').textContent,
    visible: document.querySelector('.operator').checkVisibility({ visibilityProperty: true, opacityProperty: true }) })`);
}

// The share dialog: tick Birthday, write a name, and the link follows.
export async function expectShareBirthday(page, year, { state }) {
  await page.clickUntil('button.share', state('SHARE_PROMPT'));
  await page.waitFor(`document.querySelector(${JSON.stringify(INVITE)})`, { what: 'the invitation dialog' });
  await page.click(`${INVITE} .sd-bday-toggle`);
  await page.waitFor(`document.querySelector('${INVITE} .sd-bday-name')?.checkVisibility()`, { what: 'the name field' });
  assert.match(await page.text(`${INVITE} .sd-privacy`), /^The name is in the link\. Anyone with the link can see it\.$/);
  await page.click(`${INVITE} .sd-bday-name`);
  // Typed as text input (page.type only knows digits and a few keys); the
  // digit is filtered out as the field takes it.
  await page.send('Input.insertText', { text: 'Bo2' });
  const link = `${page.origin}/?year=${year}&for=Bo&bday=1`;
  await page.waitFor(`document.querySelector('${INVITE} .sd-link').value === ${JSON.stringify(link)}`, { what: 'the birthday link' });
  await page.clickUntil({ name: 'Copy Invitation Link' }, `document.querySelector('${INVITE} .sd-status-text')?.textContent === 'Invitation link copied.'`);
  await page.clickUntil({ name: 'Close' }, state('YEAR_BOARD'));
}

// Types a birth date into the focused date field with the keys that field
// takes in the browser's own language (day, month, year order differs).
export async function typeBirthDate(page, birthDate) {
  const [year, month, day] = birthDate.split('-');
  const order = await page.evaluate(`new Intl.DateTimeFormat(navigator.language).formatToParts(new Date(2001, 10, 22)).filter((p) => p.type !== 'literal').map((p) => p.type)`);
  const parts = { year, month, day };
  await page.type(order.map((type) => parts[type]).join(''));
}
