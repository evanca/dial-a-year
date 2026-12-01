// The music panel's Spotify player bar (listen.js): ids are checked
// before any URL is built, only ONE iframe ever exists (in the bar, never on
// a card), the hero's song is cued on open, a tap on a card plays its song
// with autoplay in a new frame, and the playing card wears the mark.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installDom } from '../board/fake-dom.js';
import { createPlayerBar, ALBUM_PLAYER_HEIGHT, SANDBOX, FAIL_MS, PLAYER_HEIGHT, SETTLE_MS, frameUrl, playerUrl } from '../../src/artifacts/listen.js';
import { renderTopic } from '../../src/artifacts/stage.js';
import { readArtifact } from '../../src/year-data/read-topic.js';
import { spotifyEmbedUrl, trustedUrl } from '../../src/year-data/trusted-url.js';

installDom();

const ID = '4nFNJmjfgBF7jwv2oBC45b';
const card = (extra = {}) => ({
  id: 'mb-2060bca9-1755-3c7f-8fef-2bb9ae1e0df0', category: 'music', title: 'Money for Nothing — Dire Straits',
  summary: 'Single by Dire Straits, first released 1985-06.', quality: 'verified', date: '1985-06',
  facts: [{ label: 'Artist', value: 'Dire Straits' }, { label: 'Type', value: 'Single' }],
  externalUrl: 'https://musicbrainz.org/release-group/2060bca9-1755-3c7f-8fef-2bb9ae1e0df0',
  sources: [{ title: 'Money for Nothing – MusicBrainz', url: 'https://musicbrainz.org/release-group/2060bca9-1755-3c7f-8fef-2bb9ae1e0df0', publisher: 'MusicBrainz' }],
  ...extra,
});
const IDS = ['4nFNJmjfgBF7jwv2oBC45b', '3elV4E1GOKfF0MVRgdp6eU', '0ETFjACtuP2ADo6LFhL6HN', '7ouMYWpwJ422jRcDASZB7P'];
const many = () => IDS.map((id, n) => card({ id: `mb-${n}`, title: `Song ${n} — Band`, spotifyTrackId: id }));

// Hand-run fake timers.
function fakeTimers() {
  const pending = new Map();
  let next = 0;
  return {
    pending,
    set: (fn, ms) => { pending.set(++next, { fn, ms }); return next; },
    clear: (id) => pending.delete(id),
    fire(ms) { for (const [id, t] of [...pending]) if (t.ms === ms) { pending.delete(id); t.fn(); } },
  };
}

function setup(artifacts = many(), options = {}) {
  const timers = fakeTimers();
  const events = [];
  const bar = createPlayerBar({ onListen: (on) => events.push(on), timers, ...options });
  const stage = document.createElement('div');
  renderTopic(stage, { topic: 'music', year: 1985, data: { artifacts, generatedAt: '2026-11-04T00:00:00Z' }, items: {}, listen: bar });
  const frames = () => [...stage.querySelectorAll('iframe'), ...bar.element.querySelectorAll('iframe')];
  return { bar, stage, timers, events, frames, el: bar.element, frame: () => bar.element.querySelector('iframe') };
}

test('the embed URL is built only from a 22-character base62 id', () => {
  assert.equal(spotifyEmbedUrl(ID), `https://open.spotify.com/embed/track/${ID}`);
  for (const bad of ['', 'short', `${ID}x`, '4nFNJmjfgBF7jwv2oBC4-b', '../../../evil/track/x12', `${ID.slice(0, 21)}/`, null, 42, { id: ID }]) {
    assert.equal(spotifyEmbedUrl(bad), null, String(bad));
  }
});

test('open.spotify.com is not a data host: a data link to it is still dropped', () => {
  assert.equal(trustedUrl(`https://open.spotify.com/track/${ID}`), null);
  assert.equal(trustedUrl(`https://open.spotify.com/embed/track/${ID}`), null);
});

test('the reader keeps a valid id on music cards only and drops a bad one', () => {
  assert.equal(readArtifact(card({ spotifyTrackId: ID })).spotifyTrackId, ID);
  assert.ok(!('spotifyTrackId' in readArtifact(card({ spotifyTrackId: 'javascript:alert(1)' }))));
  assert.ok(!('spotifyTrackId' in readArtifact(card({ spotifyTrackId: `${ID}A` }))));
  assert.ok(!('spotifyTrackId' in readArtifact(card({ category: 'movies', spotifyTrackId: ID }))));
});

test('the frame URL is Spotify\'s generator form; autoplay only when asked', () => {
  const a = card({ spotifyTrackId: ID });
  assert.equal(frameUrl(a, false), `https://open.spotify.com/embed/track/${ID}?utm_source=generator`);
  assert.equal(frameUrl(a, true), `https://open.spotify.com/embed/track/${ID}?utm_source=generator&autoplay=1`);
  assert.equal(frameUrl(card(), true), null);
  assert.equal(playerUrl({ ...a, category: 'movies' }), null, 'only music cards play');
});

test('on open the hero\'s song is cued in the bar: one 80 px frame, no autoplay, none on the cards', () => {
  const { stage, el, frames, frame, events, bar } = setup();
  assert.equal(el.hidden, false);
  assert.equal(frames().length, 1, 'one iframe in all');
  assert.equal(stage.querySelectorAll('iframe').length, 0, 'cards hold no player');
  const heroId = IDS[0];
  assert.equal(frame().src, `https://open.spotify.com/embed/track/${heroId}?utm_source=generator`);
  assert.equal(frame().height, String(PLAYER_HEIGHT));
  assert.equal(PLAYER_HEIGHT, 80);
  assert.equal(frame().getAttribute('frameborder'), '0');
  assert.equal(frame().getAttribute('allow'), 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture');
  assert.equal(frame().getAttribute('sandbox'), SANDBOX);
  const flags = SANDBOX.split(' ');
  for (const need of ['allow-scripts', 'allow-same-origin', 'allow-presentation', 'allow-storage-access-by-user-activation']) assert.ok(flags.includes(need), need);
  for (const bad of ['allow-top-navigation', 'allow-top-navigation-by-user-activation', 'allow-modals', 'allow-downloads']) assert.ok(!flags.includes(bad), bad);
  assert.equal(frame().getAttribute('referrerpolicy'), 'strict-origin-when-cross-origin');
  assert.equal(frame().title, 'Spotify player: Song 0 — Band');
  assert.equal(el.getAttribute('role'), 'region');
  assert.equal(el.querySelector('[aria-live]').textContent, 'Ready to play: Song 0 — Band');
  assert.equal(stage.querySelectorAll('.play-mark.is-playing').length, 0, 'cued is not playing');
  assert.equal(bar.playing, false);
  assert.deepEqual(events, []);
});

test('a hero with no song: the first card that has one is cued', () => {
  const list = [card({ id: 'mb-x', title: 'Silent — Band' }), ...many()];
  const { frame } = setup(list);
  assert.match(frame().src, new RegExp(`/track/${IDS[0]}\\?`));
});

test('every card with a song gets a ▶ mark: a button on the hero, a picture inside a cell\'s button', () => {
  const { stage } = setup();
  const hero = stage.querySelector('.stage-hero .play-mark');
  assert.equal(hero.tagName, 'BUTTON');
  assert.equal(hero.getAttribute('aria-label'), 'Play Song 0 — Band');
  assert.equal(hero.getAttribute('aria-pressed'), 'false');
  const cells = stage.querySelectorAll('.collage-cell');
  assert.equal(cells.length, 3);
  for (const cell of cells) {
    const mark = cell.querySelector('button .play-mark');
    assert.ok(mark, 'inside the cell button');
    assert.equal(mark.getAttribute('aria-hidden'), 'true');
  }
  assert.equal(stage.querySelectorAll('.spotify-logo').length, 0, 'no Spotify logo on cards');
});

test('tapping a card plays it in the bar: a new frame with autoplay, the mark and the announcement follow', () => {
  const { stage, frames, frame, events, el } = setup();
  const cued = frame();
  stage.querySelector('button[data-index="2"]').click();
  assert.equal(frames().length, 1, 'still one iframe');
  assert.notEqual(frame(), cued, 'a new frame for the new song');
  assert.equal(frame().src, `https://open.spotify.com/embed/track/${IDS[2]}?utm_source=generator&autoplay=1`);
  const hero = stage.querySelector('.stage-hero .play-mark');
  assert.ok(hero.classList.contains('is-playing'), 'the chosen card is now the hero and plays');
  assert.equal(hero.getAttribute('aria-pressed'), 'true');
  assert.equal(hero.getAttribute('aria-label'), 'Now playing: Song 2 — Band');
  assert.equal(stage.querySelectorAll('.play-mark.is-playing').length, 1);
  assert.equal(el.querySelector('[aria-live]').textContent, 'Now playing: Song 2 — Band');
  assert.deepEqual(events, [true]);
});

test('the hero\'s ▶ plays the cued song with autoplay; a second tap keeps the playing frame', () => {
  const { stage, frame } = setup();
  stage.querySelector('.stage-hero .play-mark').click();
  const playing = frame();
  assert.match(playing.src, /&autoplay=1$/);
  stage.querySelector('.stage-hero .play-mark').click();
  assert.equal(frame(), playing);
});

test('loading: the record turns until the frame loads; a load makes the bar ready', () => {
  const { el, frame, timers } = setup();
  assert.ok(el.classList.contains('listen-loading'));
  assert.equal(el.getAttribute('aria-busy'), 'true');
  assert.ok(el.querySelector('.listen-hold__disc'));
  assert.ok(!/Loading|unavailable|not available/i.test(el.textContent.replace('Tap to try again', '')), 'no gap or wait text');
  frame().dispatch('load');
  assert.ok(el.classList.contains('listen-ready'));
  assert.equal(el.getAttribute('aria-busy'), null);
  assert.ok(![...timers.pending.values()].some((t) => t.ms === FAIL_MS), 'the failure timer is gone');
});

test('no load after FAIL_MS: "Tap to try again"; the tap loads a new frame of the same song', () => {
  assert.ok(FAIL_MS >= 25000, 'Spotify can take 20-55 s to fire load');
  const { el, frame, timers, frames } = setup();
  const first = frame();
  timers.fire(FAIL_MS);
  assert.ok(el.classList.contains('listen-failed'));
  assert.equal(frame(), first, 'the slow frame keeps loading');
  assert.equal(el.querySelector('.listen-hold__retry').textContent, 'Tap to try again');
  assert.equal(el.querySelector('.listen-hold').tabIndex, 0, 'the retry is keyboard reachable');
  el.querySelector('.listen-hold').click();
  assert.notEqual(frame(), first);
  assert.equal(frame().src, first.src);
  assert.equal(frames().length, 1);
  assert.ok(el.classList.contains('listen-loading'));
});

test('a frame that loads after the retry offer still shows; a tap on the record while loading does nothing', () => {
  const { el, frame, timers } = setup();
  const f = frame();
  el.querySelector('.listen-hold').click();
  assert.equal(frame(), f, 'not failed: the tap is ignored');
  timers.fire(FAIL_MS);
  f.dispatch('load');
  assert.ok(el.classList.contains('listen-ready'));
  assert.ok(!el.classList.contains('listen-failed'));
  el.querySelector('.listen-hold').click();
  assert.equal(frame(), f, 'a loaded frame is never restarted');
});

test('a replaced frame\'s late load does not touch the new song\'s state', () => {
  const { stage, el, frame } = setup();
  const old = frame();
  stage.querySelector('button[data-index="1"]').click();
  old.dispatch('load');
  assert.ok(el.classList.contains('listen-loading'));
});

test('while the panel scrolls the frame ignores the pointer, and takes it back once still', () => {
  const doc = installDom().doc;
  const scrolls = [];
  doc.addEventListener = (type, fn) => { if (type === 'scroll') scrolls.push(fn); };
  doc.removeEventListener = () => {};
  const { el, timers } = setup();
  assert.equal(scrolls.length >= 1, true);
  scrolls.at(-1)();
  assert.ok(el.classList.contains('listen-moving'));
  scrolls.at(-1)();
  assert.equal([...timers.pending.values()].filter((t) => t.ms === SETTLE_MS).length, 1, 'one wait at a time');
  timers.fire(SETTLE_MS);
  assert.ok(!el.classList.contains('listen-moving'));
  const css = readFileSync(new URL('../../app/main/artifact-panel.css', import.meta.url), 'utf8');
  assert.match(css, /\.listen-bar:is\(\.listen-moving, \.listen-failed\) iframe \{ pointer-events: none; \}/);
  installDom();
});

test('focus moving into the frame (Spotify\'s own ▶) counts as playing', () => {
  const win = installDom().win;
  globalThis.window = win;
  const { stage, frame, events, bar } = setup();
  frame().focus();
  win.dispatch('blur');
  assert.deepEqual(events, [true]);
  assert.ok(stage.querySelector('.stage-hero .play-mark').classList.contains('is-playing'));
  bar.stop();
  assert.deepEqual(events, [true, false]);
  delete globalThis.window;
});

test('stop() removes the frame, hides the bar and clears the marks', () => {
  const { bar, stage, frames, el, events } = setup();
  stage.querySelector('button[data-index="1"]').click();
  bar.stop();
  assert.equal(frames().length, 0);
  assert.equal(el.hidden, true);
  assert.equal(el.querySelector('[aria-live]').textContent, '');
  assert.deepEqual(events, [true, false]);
});

test('pause() (a clip preview started) puts the song back to cued in a silent frame', () => {
  const { bar, stage, frame, events } = setup();
  stage.querySelector('button[data-index="1"]').click();
  bar.pause();
  assert.equal(frame().src, `https://open.spotify.com/embed/track/${IDS[1]}?utm_source=generator`);
  assert.equal(bar.playing, false);
  assert.equal(stage.querySelectorAll('.play-mark.is-playing').length, 0);
  assert.deepEqual(events, [true, false]);
});

test('with reduced data the bar loads nothing until a tap; then the song plays', () => {
  globalThis.matchMedia = () => ({ matches: true });
  const { el, frames, frame, stage } = setup();
  assert.equal(frames().length, 0);
  assert.equal(el.hidden, false);
  el.querySelector('.listen-button').click();
  assert.match(frame().src, new RegExp(`/track/${IDS[0]}\\?utm_source=generator&autoplay=1$`));
  assert.equal(el.querySelector('.listen-button'), null);
  // A card tap plays at once too.
  stage.querySelector('button[data-index="3"]').click();
  assert.match(frame().src, new RegExp(`/track/${IDS[3]}\\?`));
  delete globalThis.matchMedia;
});

test('a card without an id (or with a bad one) gets no mark and keeps the MusicBrainz link; no song: no bar', () => {
  for (const extra of [{}, { spotifyTrackId: 'not-an-id' }]) {
    const { stage, el, frames } = setup([card(extra)]);
    assert.equal(stage.querySelector('.play-mark'), null);
    assert.equal(frames().length, 0);
    assert.equal(el.hidden, true);
    const links = stage.querySelectorAll('a').map((a) => a.getAttribute('href'));
    assert.ok(links.some((h) => h.startsWith('https://musicbrainz.org/release-group/')), links.join(' '));
  }
});

const ALBUM = '0ETFjACtuP2ADo6LFhL6HN';
const album = (type, extra = {}) => card({ title: 'Abbey Road — The Beatles', facts: [{ label: 'Artist', value: 'The Beatles' }, { label: 'Type', value: type }], spotifyAlbumId: ALBUM, ...extra });

test('an album card with its own album id plays the album; a song card never does', () => {
  assert.equal(spotifyEmbedUrl(ALBUM, 'album'), `https://open.spotify.com/embed/album/${ALBUM}`);
  assert.equal(spotifyEmbedUrl(ALBUM, 'artist'), null);
  assert.equal(playerUrl(album('Album')), `https://open.spotify.com/embed/album/${ALBUM}`);
  assert.equal(playerUrl(album('EP')), `https://open.spotify.com/embed/album/${ALBUM}`);
  for (const type of ['Single', 'Broadcast', '']) assert.equal(playerUrl(album(type)), null, type);
  assert.equal(playerUrl(album('Album', { spotifyTrackId: ID })), `https://open.spotify.com/embed/track/${ID}`);
  assert.equal(playerUrl(album('Album', { spotifyAlbumId: '../evil' })), null);
  const { frame } = setup([readArtifact(album('Album'))]);
  assert.equal(frame().src, `https://open.spotify.com/embed/album/${ALBUM}?utm_source=generator`);
  assert.equal(setup([readArtifact(album('Single'))]).stage.querySelector('.play-mark'), null);
});

test('an album plays in Spotify\'s 152 px player so its track list is whole; a song stays 80 px', () => {
  assert.equal(ALBUM_PLAYER_HEIGHT, 152);
  const { frame, el } = setup([readArtifact(album('Album'))]);
  assert.equal(frame().height, '152');
  assert.equal(el.classList.contains('listen-album'), true);
  const song = setup();
  assert.equal(song.frame().height, '80');
  assert.equal(song.el.classList.contains('listen-album'), false);
  const css = readFileSync(new URL('../../app/main/artifact-panel.css', import.meta.url), 'utf8');
  assert.match(css, /\.listen-bar\.listen-album \{ --player-h: 152px; \}/);
  assert.match(css, /\.listen-bar iframe \{[^}]*height: var\(--player-h\)/);
});

test('CSS: room is kept under the cards, the record never hides while loading, reduced motion stops the turning', () => {
  const css = readFileSync(new URL('../../app/main/artifact-panel.css', import.meta.url), 'utf8');
  assert.match(css, /\.artifact-panel:has\(> \.listen-bar:not\(\[hidden\]\)\) \.artifact-stage \{ padding-bottom: var\(--bar-room\); \}/);
  assert.match(css, /\.listen-bar \{[^}]*position: fixed;[^}]*width: min\(560px, calc\(100% - 24px\)\)/);
  assert.match(css, /\.listen-bar\.listen-failed iframe \{ opacity: 0; transition: none; \}/);
  assert.match(css, /\[data-motion="reduced"\] :is\(\.listen-hold__disc, \.play-mark__disc, \.play-mark__eq > span\) \{ animation: none; \}/);
  assert.doesNotMatch(css, /artifact-listen/, 'no per-card player styles left');
  const rules = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].map(([, sel, body]) => [sel.trim(), body]);
  for (const [sel, body] of rules) {
    if (/\biframe\b/.test(sel) && /opacity:\s*0\b|visibility:\s*hidden|display:\s*none/.test(body)) {
      assert.match(sel, /listen-failed/, `only a failed bar hides its frame: ${sel}`);
    }
    if (/listen-hold\b(?!__|::)/.test(sel) && /visibility:\s*hidden|opacity:\s*0\b|display:\s*none/.test(body)) {
      assert.match(sel, /listen-idle/, `the record hides only when nothing loads: ${sel}`);
    }
  }
});
