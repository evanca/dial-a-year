// The 2D path (src/fallback/flow.js) on the real experience machine and
// share router: title card → typed year → board, a shared /?year= link
// straight to its board, Explore with the shared year kept, and the exit's
// Dial Another Year and Leave the Room.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createExperience } from '../../src/experience/controller.js';
import { COPY as ENTRY } from '../../src/entrance/copy.js';
import { TITLE_OUT } from '../../src/entrance/timing.js';
import { advance, createFallbackFlow, VALID_HOLD_MS } from '../../src/fallback/flow.js';
import { yearForm } from '../../src/fallback/year-form.js';
import { createShareRouter } from '../../src/share/router.js';
import { LINES } from '../../src/scene/lines.js';
import { button, createFakeDocument, find, walk as walkAll } from '../share/fake-dom.js';
import { fakeTimers } from './timers.js';

let doc;
beforeEach(() => (doc = globalThis.document = createFakeDocument()));
afterEach(() => delete globalThis.document);

// Just enough of history and location for the router.
function fakeBrowser(href) {
  let url = new URL(href);
  const history = {
    state: null,
    pushState(state, _t, next) {
      history.state = state;
      url = new URL(next, url);
    },
    replaceState(state, _t, next) {
      history.state = state;
      url = new URL(next, url);
    },
  };
  const location = { get href() { return url.href; }, get search() { return url.search; } };
  return { history, location, window: { addEventListener() {} } };
}

function setup({ href = 'https://dial.test/', reduced = false, mountGift, reportGift } = {}) {
  const timers = fakeTimers();
  const browser = fakeBrowser(href);
  const experience = createExperience({ yearParam: new URLSearchParams(browser.location.search).get('year') });
  const router = createShareRouter({ experience, ...browser });
  const settings = { values: { muted: true }, set(patch) { Object.assign(this.values, patch); } };
  const preference = { reduced, subscribe() {} };
  let flow = null;
  const form = yearForm({ lines: LINES, timers, onYear: (y) => flow.onYear(y) });
  flow = createFallbackFlow({ experience, settings, preference, form, parent: doc.body, timers, mountGift, reportGift });
  flow.start();
  const typeYear = (text) => {
    form.input.value = text;
    find(form.node, (n) => n.tagName === 'FORM').dispatch('submit');
  };
  return { timers, browser, experience, router, settings, flow, form, typeYear, year: () => new URLSearchParams(browser.location.search).get('year') };
}

const card = () => find(doc.body, (n) => n.className === 'en-title');

test('the page opens on the title card, focus on Enter the Room', () => {
  const t = setup();
  assert.equal(t.experience.state.name, 'ENTRY');
  assert.ok(card(), 'the S01 card');
  assert.equal(doc.activeElement.textContent, ENTRY.BTN_ENTRY_01);
  assert.equal(t.form.node.hidden, true);
});

test('Continue Muted: the card fades, then the year panel with focus in its field', () => {
  const t = setup();
  button(doc.body, ENTRY.BTN_ENTRY_02).click();
  assert.equal(t.settings.values.muted, true);
  t.timers.advance(TITLE_OUT.full - 1);
  assert.ok(card(), 'still fading');
  t.timers.advance(1);
  assert.equal(card(), undefined);
  assert.equal(t.experience.state.name, 'PHONE_READY');
  assert.equal(t.form.node.hidden, false);
  assert.equal(doc.activeElement, t.form.input);
});

test('Enter the Room turns sound on; reduced motion fades the card faster', () => {
  const t = setup({ reduced: true });
  button(doc.body, ENTRY.BTN_ENTRY_01).click();
  assert.equal(t.settings.values.muted, false);
  t.timers.advance(TITLE_OUT.reduced);
  assert.equal(t.experience.state.name, 'PHONE_READY');
});

test('a rejected year stays at the phone; a valid one holds its line, then the board', () => {
  const t = setup();
  button(doc.body, ENTRY.BTN_ENTRY_02).click();
  t.timers.advance(TITLE_OUT.full);
  t.typeYear('2050');
  assert.equal(t.experience.state.name, 'PHONE_READY');
  t.typeYear('1985');
  assert.equal(t.experience.state.name, 'FINAL_WARNING');
  assert.equal(t.form.node.hidden, false, 'OP_VALID_01 stays up');
  t.timers.advance(VALID_HOLD_MS);
  assert.equal(t.experience.state.name, 'YEAR_BOARD_LOADING');
  assert.equal(t.experience.state.year, 1985);
  assert.equal(t.form.node.hidden, true);
  t.experience.send({ type: 'LOADED' });
  assert.equal(t.year(), '1985', 'the board has its share link, /?year=1985');
});

test('a shared /?year=1985 link goes from the invitation straight to its board', () => {
  const t = setup({ href: 'https://dial.test/?year=1985' });
  assert.equal(t.experience.state.name, 'SHARED_ENTRY');
  assert.equal(card(), undefined, 'the invitation, not the title card');
  assert.equal(t.flow.enterShared(), true);
  assert.equal(t.experience.state.name, 'YEAR_BOARD_LOADING');
  assert.equal(t.experience.state.year, 1985);
  assert.equal(t.experience.state.shortcut, true, 'the shared-link shortcut, no call');
  assert.equal(t.year(), '1985');
  t.experience.send({ type: 'LOADED' });
  assert.equal(t.year(), '1985');
});

test('Explore the Room First: the year panel with the shared year in the field', () => {
  const t = setup({ href: 'https://dial.test/?year=1985' });
  assert.equal(t.flow.explore(), true);
  assert.equal(t.experience.state.name, 'PHONE_READY');
  assert.equal(t.form.input.value, '1985');
  assert.equal(doc.activeElement, t.form.input);
  assert.equal(t.year(), null, 'the link leaves the URL');
});

test('Dial Another Year comes back to an empty panel; Leave the Room to the title card', () => {
  const t = setup({ href: 'https://dial.test/?year=1985' });
  t.flow.enterShared();
  t.experience.send({ type: 'LOADED' });
  t.experience.send({ type: 'EXIT' });
  t.experience.send({ type: 'REDIAL' });
  assert.equal(t.experience.state.name, 'PHONE_READY');
  assert.equal(t.form.node.hidden, false);
  assert.equal(t.form.input.value, '');
  t.typeYear('1990');
  t.timers.advance(VALID_HOLD_MS);
  t.experience.send({ type: 'LOADED' });
  t.experience.send({ type: 'EXIT' });
  t.experience.send({ type: 'LEAVE' });
  assert.equal(t.experience.state.name, 'ENTRY');
  assert.ok(card());
  assert.equal(t.form.node.hidden, true);
});

test('advance stops where the machine has no step', () => {
  const experience = createExperience();
  assert.equal(advance(experience, { ENTRY: 'ENTER' }, 'PHONE_READY'), false);
  assert.equal(experience.state.name, 'ROOM_ENTERING');
});

// The gift action on the 2D fallback's title card, including the card
// shown again after Leave the Room.
test('gift: one Gift_Flow, focus back on the button, and the card still works', async () => {
  const { mountGiftFlow } = await import('../../src/share/gift-flow.js');
  globalThis.location = { href: 'https://dial.test/' };
  try {
    const t = setup({ mountGift: (o) => mountGiftFlow({ ...o, navigator: {}, art: '/art/' }) });
    const gift = button(doc.body, ENTRY.BTN_ENTRY_03);
    gift.click();
    gift.click();
    assert.equal([...walkAll(doc.body)].filter((n) => n.tagName === 'DIALOG').length, 1);
    assert.equal(t.experience.state.name, 'ENTRY');
    button(doc.body, 'Close').click();
    assert.equal(doc.activeElement, gift);
    button(doc.body, ENTRY.BTN_ENTRY_02).click();
    t.timers.advance(TITLE_OUT.full);
    assert.equal(t.experience.state.name, 'PHONE_READY');
  } finally {
    delete globalThis.location;
  }
});

test('gift: a Gift_Flow that throws is reported and the card stays usable', (ctx) => {
  globalThis.location = { href: 'https://dial.test/' };
  ctx.after(() => delete globalThis.location);
  const reported = [];
  setup({ mountGift: () => { throw new Error('boom'); }, reportGift: (e) => reported.push(e.message) });
  button(doc.body, ENTRY.BTN_ENTRY_03).click();
  assert.deepEqual(reported, ['boom']);
  assert.ok(card());
  button(doc.body, ENTRY.BTN_ENTRY_03).click();
  assert.equal(reported.length, 2);
});
