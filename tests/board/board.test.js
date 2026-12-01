import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOARD_COPY } from '../../src/board/copy.js';
import { nameOf, spokenText, tabStops } from './fake-dom.js';
import { setupBoard } from './setup.js';

const onBoard = (s) => s.board.shown.map((p) => p.topic);

test('before the index no pin is up; focus is on the heading and the board is not yet interactive', async () => {
  const s = await setupBoard();
  assert.deepEqual(s.board.pins.map((p) => p.topic), ['music', 'news', 'movies', 'events', 'prices', 'people', 'mystery']);
  assert.deepEqual(onBoard(s), []);
  assert.equal(s.doc.body.querySelectorAll('.pins .slot').length, 0);
  assert.equal(s.doc.activeElement, s.board.heading);
  assert.equal(s.board.heading.tabIndex, -1);
  assert.equal(spokenText(s.board.heading), '1985 board');
  assert.ok(!s.events.includes('LOADED'), 'not interactive before the index');
});

test('pins go up loading once the index is in, with title and teaser, then fill in place; LOADED once', async () => {
  const s = await setupBoard();
  await s.drain();
  // 1985 has no reported mystery: six pins, and no word about the seventh.
  assert.deepEqual(onBoard(s), ['music', 'news', 'movies', 'events', 'prices', 'people']);
  const slots = s.board.shown.map((p) => p.li);
  for (const pin of s.board.shown) assert.equal(pin.li.dataset.state, 'ready');
  assert.deepEqual([...s.doc.body.querySelector('.pins').children], slots, 'only the pins with data are in the list');
  assert.equal(s.events.filter((e) => e === 'LOADED').length, 1);
  assert.equal(s.experience.state.name, 'YEAR_BOARD');
  const music = s.pin('music');
  assert.equal(music.button.textContent, 'The Sound of 1985');
  assert.equal(music.button.getAttribute('aria-haspopup'), 'dialog');
  assert.equal(music.button.getAttribute('aria-describedby'), 'face-music');
  // Ready faces carry the hero artifact (the panel's rule): for music, the
  // first card with a Spotify cover.
  assert.match(music.face.textContent, /We Are the World.*USA for Africa.*7 Mar 1985/);
  assert.ok(music.face.querySelector('a.spotify-art'), 'the cover links to Spotify');
  assert.match(s.pin('people').face.textContent, /Heinrich Böll.*† 16 Jul 1985/);
  // The year card: the heading and the data age only.
  assert.match(s.doc.body.querySelector('.age').textContent, /^Gathered \d{1,2} [A-Z][a-z]{2} \d{4}$/);
  assert.match(s.doc.body.querySelector('.age .nobr').textContent, /^\d{1,2} [A-Z][a-z]{2} \d{4}$/, 'the date stays on one line');
  assert.equal(s.doc.body.querySelector('.notice'), null);
  assert.equal(s.doc.body.querySelector('.retry-row'), null);
});

test('a partial topic has no flag on the board', async () => {
  const s = await setupBoard();
  await s.drain();
  assert.equal(s.pin('music').li.querySelector('.flag'), null);
  assert.equal(s.doc.body.querySelector('.flag'), null);
});

test('Tab order: the pins on the board in reading order, the envelope, the handset', async () => {
  const s = await setupBoard();
  await s.drain();
  const names = tabStops(s.doc.body).map(nameOf);
  // The music face's Spotify cover is a link, right after its pin.
  assert.deepEqual(names, [
    'The Sound of 1985', 'Cover of We Are the World — USA for Africa, on Spotify (opens in a new tab)', 'Headlines', 'At the Cinema', 'The World',
    'The Price of Life', 'People & Culture', BOARD_COPY.share, BOARD_COPY.hangUp,
  ]);
  const year1969 = await setupBoard({ year: 1969 });
  await year1969.drain();
  assert.equal(tabStops(year1969.doc.body).map(nameOf).filter((n) => !n.startsWith('Cover of '))[6], 'Unsolved mystery & UFOs', 'the mystery pin comes last');
  assert.equal(s.board.share.getAttribute('aria-haspopup'), 'dialog');
  assert.equal(s.board.phone.getAttribute('aria-label'), 'Hang up');
});

test('open and close: OPEN with the topic, the paper flies (left at opacity 0), focus and scroll come back', async () => {
  const s = await setupBoard();
  await s.drain();
  const movies = s.pin('movies');
  s.board.root.scrollTop = 420;
  movies.button.click();
  assert.equal(s.experience.state.name, 'ARTIFACT_OPEN');
  assert.equal(s.experience.state.artifact, 'movies');
  const [open] = s.panel.opened;
  assert.equal(open.topic, 'movies');
  assert.equal(open.year, 1985);
  assert.equal(open.from, movies.article);
  assert.equal(open.opener, movies.button);
  assert.ok(movies.li.classList.contains('is-away'));
  // A second open while one is open is ignored.
  s.pin('music').button.click();
  assert.equal(s.panel.opened.length, 1);

  s.board.root.scrollTop = 0;
  let land;
  s.panel.close(new Promise((resolve) => (land = resolve)));
  assert.equal(s.doc.activeElement, movies.button, 'focus is on the pin at once');
  assert.equal(s.board.root.scrollTop, 420);
  assert.equal(s.experience.state.name, 'YEAR_BOARD');
  assert.ok(movies.li.classList.contains('is-away'), 'still away while the copy flies home');
  land();
  await Promise.resolve();
  await Promise.resolve();
  assert.ok(!movies.li.classList.contains('is-away'));
});

test('a loading pin opens too (the panel shows its own loading state)', async () => {
  const s = await setupBoard();
  s.pin('people').button.click();
  // The machine is still loading the board, so it refuses; once indexed it opens.
  assert.equal(s.panel.opened.length, 0);
  await s.drain();
  const t = s.pin('people');
  t.update({ state: 'loading', kind: null, reason: null, card: null });
  t.button.click();
  assert.equal(s.panel.opened.length, 1);
  assert.deepEqual(s.events.slice(-1), ['OPEN']);
});

test('clicking the paper opens it, but not with a text selection inside or a drag', async () => {
  const s = await setupBoard();
  await s.drain();
  const music = s.pin('music');
  const title = music.face.querySelector('.cassette__title');
  s.win.selection = 'We Are';
  s.win.selectionNode = title;
  title.click();
  assert.equal(s.panel.opened.length, 0, 'selected text inside the pin');
  s.win.selection = '';
  music.li.parent.dispatch('pointerdown', { clientX: 0, clientY: 0 });
  title.dispatch('click', { clientX: 10, clientY: 0 });
  assert.equal(s.panel.opened.length, 0, 'moved 10 px');
  title.dispatch('click', { clientX: 2, clientY: 1 });
  assert.equal(s.panel.opened.length, 1);
});

test('reduced motion: no flight, the paper stays, focus still returns', async () => {
  const s = await setupBoard({ reduced: true });
  await s.drain();
  const events = s.pin('events');
  events.button.click();
  assert.equal(s.panel.opened[0].from, null);
  assert.ok(!events.li.classList.contains('is-away'));
  s.panel.close();
  assert.equal(s.doc.activeElement, events.button);
});

test('Escape on the board asks to leave and takes the key; not while a dialog is open', async () => {
  let exits = 0;
  let taken = 0;
  const escape = { key: 'Escape', preventDefault: () => taken++ };
  const s = await setupBoard({ onExit: () => exits++ });
  await s.drain();
  s.win.dispatch('keydown', escape);
  assert.equal(exits, 1);
  assert.equal(taken, 1, "taken, so the browser's Escape cannot cancel the dialog it opens");
  const dialog = s.doc.createElement('dialog');
  s.doc.body.append(dialog);
  dialog.showModal();
  s.win.dispatch('keydown', escape);
  assert.equal(exits, 1);
  assert.equal(taken, 1, 'left to the open dialog');
  dialog.close();
  s.board.phone.click();
  assert.equal(exits, 2);
});

test('the Operator line says TXT_BOARD_01 through the polite live region', async () => {
  const s = await setupBoard();
  const line = s.doc.body.querySelector('.operator');
  assert.equal(line.getAttribute('aria-live'), 'polite');
  assert.equal(line.textContent, '');
  s.win.runTimers();
  assert.equal(line.textContent, 'WELCOME TO 1985. THE PAST HAS LEFT YOU SOMETHING.');
});

test('dispose unmounts the board and stops listening', async () => {
  let exits = 0;
  const s = await setupBoard({ onExit: () => exits++ });
  s.board.dispose();
  assert.equal(s.doc.body.querySelector('.board-scene'), null);
  s.win.dispatch('keydown', { key: 'Escape' });
  assert.equal(exits, 0);
});

test('pictures are preloaded once per topic, and only after every ready pin is in', async () => {
  const sources = [];
  const stillLoading = [];
  const realImage = globalThis.Image;
  let s;
  globalThis.Image = class {
    set src(value) {
      sources.push(value);
      // The first request must come after every pin showed its data.
      stillLoading.push(s.board.shown.filter((p) => p.li.dataset.state !== 'ready').length);
    }
  };
  try {
    s = await setupBoard();
    await s.drain();
    const first = sources.length;
    assert.ok(first > 0, 'the topics\' pictures were requested');
    assert.ok(stillLoading.every((n) => n === 0), `requests went out while pins were loading: ${stillLoading}`);
    // A later render (back online) asks for nothing again.
    s.win.dispatch('online');
    await s.drain();
    assert.equal(sources.length, first, 'once per topic');
  } finally {
    globalThis.Image = realImage;
  }
});
