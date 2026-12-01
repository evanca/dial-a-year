import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createExperience } from '../../src/experience/controller.js';
import { createShareRouter } from '../../src/share/router.js';

// A browser history stand-in: a stack of URLs, an index, and popstate
// listeners that fire on back() and forward() like the real thing.
function fakeBrowser(href = 'https://dial.test/') {
  const entries = [{ url: new URL(href), state: null }];
  let index = 0;
  const listeners = new Set();
  const pop = () => listeners.forEach((fn) => fn({ state: entries[index].state }));
  const history = {
    pushes: 0,
    get state() {
      return entries[index].state;
    },
    pushState(state, _title, url) {
      entries.splice(index + 1, Infinity, { url: new URL(url, entries[index].url), state });
      index += 1;
      history.pushes += 1;
    },
    replaceState(state, _title, url) {
      entries[index] = { url: new URL(url, entries[index].url), state };
    },
    back() {
      if (index > 0) (index -= 1), pop();
    },
    forward() {
      if (index < entries.length - 1) (index += 1), pop();
    },
  };
  const location = {
    get href() {
      return entries[index].url.href;
    },
    get search() {
      return entries[index].url.search;
    },
  };
  const window = {
    addEventListener: (type, fn) => type === 'popstate' && listeners.add(fn),
    removeEventListener: (type, fn) => type === 'popstate' && listeners.delete(fn),
  };
  return { history, location, window, get length() { return entries.length; }, get index() { return index; } };
}

function setup(href) {
  const browser = fakeBrowser(href);
  const experience = createExperience({ yearParam: new URL(href ?? 'https://dial.test/').searchParams.get('year') });
  const router = createShareRouter({ experience, ...browser });
  return { browser, experience, router };
}

const send = (experience, ...types) => types.forEach((type) => experience.send(typeof type === 'string' ? { type } : type));

function dialToBoard(experience) {
  send(experience, 'ENTER', 'SKIP', 'YES',
    { type: 'YEAR_JUDGED', result: { kind: 'valid', year: 1985 } },
    'CALL', 'ANSWERED', 'CHOSEN', 'DONE', 'DONE', 'LOADED');
}

test('a valid ?year= opens the shared entry and keeps the link', () => {
  const { browser, experience, router } = setup('https://dial.test/?year=1985');
  assert.equal(experience.state.name, 'SHARED_ENTRY');
  assert.equal(experience.state.year, 1985);
  assert.equal(router.badLink, false);
  assert.equal(browser.location.search, '?year=1985');
});

test('invalid or out-of-range years fall back to the entrance and drop the bad param', () => {
  for (const bad of ['1200', '1939', '2026', '3000', 'abc', '19855', '', '1985abc']) {
    const { browser, experience, router } = setup(`https://dial.test/?year=${bad}&view=dial`);
    assert.equal(experience.state.name, 'ENTRY', `?year=${bad}`);
    assert.equal(router.badLink, true, `?year=${bad}`);
    assert.equal(browser.location.search, '?view=dial', `?year=${bad}`);
    assert.equal(browser.history.pushes, 0);
  }
});

test('no ?year= is not a bad link and leaves the URL alone', () => {
  const { browser, router } = setup('https://dial.test/?view=dial#x');
  assert.equal(router.badLink, false);
  assert.equal(browser.location.href, 'https://dial.test/?view=dial#x');
});

test('reaching the board puts the year in the URL as one new history entry', () => {
  const { browser, experience } = setup();
  dialToBoard(experience);
  assert.equal(experience.state.name, 'YEAR_BOARD');
  assert.equal(browser.location.search, '?year=1985');
  assert.equal(browser.history.pushes, 1);
  assert.deepEqual(browser.history.state, { dialAYear: 'board', year: 1985 });
});

test('the URL stays / through the room and the call', () => {
  const { browser, experience } = setup();
  const seen = [];
  experience.subscribe(() => seen.push(browser.location.search));
  send(experience, 'ENTER', 'SKIP', 'YES', { type: 'YEAR_JUDGED', result: { kind: 'valid', year: 1985 } }, 'CALL', 'ANSWERED', 'CHOSEN', 'DONE', 'DONE');
  assert.ok(seen.every((s) => s === ''), seen.join(','));
});

test('Back from the board opens the exit prompt once and never replays camera beats', () => {
  const { browser, experience } = setup();
  dialToBoard(experience);
  const visited = [];
  experience.subscribe((next) => visited.push(next.name));
  browser.history.back();
  assert.deepEqual(visited, ['EXIT_PROMPT']);
  assert.equal(browser.location.search, '');
  // The router adds no trap entry: a second Back is the browser's own.
  assert.equal(browser.index, 0);
  send(experience, 'STAY');
  assert.deepEqual(visited, ['EXIT_PROMPT', 'YEAR_BOARD']);
  assert.equal(browser.location.search, '?year=1985');
});

test('Back closes an open artifact and the board keeps its URL', () => {
  const { browser, experience } = setup();
  dialToBoard(experience);
  send(experience, { type: 'OPEN', artifact: 'movies', exists: true });
  browser.history.back();
  assert.equal(experience.state.name, 'YEAR_BOARD');
  assert.equal(browser.location.search, '?year=1985');
  browser.history.back();
  assert.equal(experience.state.name, 'EXIT_PROMPT');
});

test('Forward after Back is harmless: no event, no beats', () => {
  const { browser, experience } = setup();
  dialToBoard(experience);
  browser.history.back();
  const visited = [];
  experience.subscribe((next) => visited.push(next.name));
  browser.history.forward();
  assert.deepEqual(visited, []);
  assert.equal(experience.state.name, 'EXIT_PROMPT');
});

test('Back in a scene that refuses BACK sends nothing', () => {
  const { browser, experience } = setup('https://dial.test/?year=1985');
  send(experience, 'ENTER_YEAR');
  assert.equal(experience.state.name, 'TIME_TUNNEL');
  browser.history.pushState(null, '', '/?year=1985#other');
  browser.history.back();
  assert.equal(experience.state.name, 'TIME_TUNNEL');
});

test('a shared link reaches the board without leaving Back pointing off the site', () => {
  const { browser, experience } = setup('https://dial.test/?year=1985');
  send(experience, 'ENTER_YEAR', 'SKIP', 'LOADED');
  assert.equal(experience.state.name, 'YEAR_BOARD');
  assert.equal(browser.length, 2);
  browser.history.back();
  assert.equal(experience.state.name, 'EXIT_PROMPT');
});

test('Explore the Room First drops the year from the URL but keeps it as the prefill', () => {
  const { browser, experience } = setup('https://dial.test/?year=1985&view=dial');
  send(experience, 'EXPLORE');
  assert.equal(experience.state.name, 'ROOM_ENTERING');
  assert.equal(experience.state.year, 1985);
  assert.equal(browser.location.search, '?view=dial');
  assert.equal(browser.history.pushes, 0);
});

test('redialling or leaving from the board drops the year from the URL', () => {
  for (const exit of ['REDIAL', 'LEAVE']) {
    const { browser, experience } = setup();
    dialToBoard(experience);
    send(experience, 'EXIT', exit);
    assert.equal(browser.location.search, '', exit);
  }
});

test('a birthday link keeps its params to the board, then drops them with the year', () => {
  const href = 'https://dial.test/?year=1985&for=Anna&bday=1';
  let { browser, experience, router } = setup(href);
  assert.equal(router.badLink, false);
  send(experience, 'ENTER_YEAR', 'SKIP', 'LOADED');
  assert.equal(browser.location.search, '?year=1985&for=Anna&bday=1', 'the board keeps the birthday');
  assert.deepEqual(Object.keys(browser.history.state), ['dialAYear', 'year'], 'the name is never in history state');
  assert.equal(router.link, 'https://dial.test/?year=1985', 'the board shares the plain link');
  send(experience, 'EXIT', 'REDIAL');
  assert.equal(browser.location.search, '', 'redial drops it all');

  ({ browser, experience } = setup(href));
  send(experience, 'EXPLORE');
  assert.equal(browser.location.search, '', 'Explore the Room First drops it all');

  ({ browser, router } = setup('https://dial.test/?year=2026&for=Anna&bday=1'));
  assert.equal(router.badLink, true, 'a bad year is a bad link, birthday or not');
  assert.equal(browser.location.search, '');
});

test('the router stores nothing but the year in history state', () => {
  const { browser, experience, router } = setup();
  dialToBoard(experience);
  assert.deepEqual(Object.keys(browser.history.state), ['dialAYear', 'year']);
  assert.equal(router.link, 'https://dial.test/?year=1985');
});

test('dispose stops listening to the browser and the experience', () => {
  const { browser, experience, router } = setup();
  router.dispose();
  dialToBoard(experience);
  assert.equal(browser.history.pushes, 0);
});
