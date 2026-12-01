// The music panel's Spotify player bar: ONE compact Spotify
// player (80 px) in a small wooden deck at the foot of the panel, so only one
// song loads at a time and it shows fast. Cards hold no player.
// - The panel opens: the hero's song is cued (loaded, no autoplay).
// - Choosing a card (or the hero's ▶) puts that song in the bar with
//   `autoplay=1`, so one tap plays. Each song gets a new iframe.
// - The card whose song plays wears a small "now playing" mark; the title is
//   announced (aria-live). Focus moving into the player (a click on
//   Spotify's own ▶) also counts as playing.
// - While a song loads a record turns under the see-through frame; Spotify's
//   player covers it once painted. No load after FAIL_MS: the bar says "Tap to
//   try again", while the same frame keeps loading (a late load still shows).
// - While the panel scrolls the frame ignores the pointer, so a wheel or swipe
//   over it still scrolls.
// - With the browser's reduced-data setting the bar loads nothing until a tap.
// The player is shown as Spotify serves it: no overlay, filter or crop
// (Spotify Widget Terms §IV.4). `stop()` (a new topic, closing the panel)
// removes the frame and hides the bar. `onListen(true/false)` lets the audio
// director pause room sound.
import { el } from '../ui/dom.js';
import { spotifyEmbedUrl } from '../year-data/trusted-url.js';
import { COPY } from './copy.js';
import { factValue } from './format.js';

// Spotify's compact player (developer.spotify.com, Creating an Embed).
export const PLAYER_HEIGHT = 80;
// An album's embed draws a track list inside the player; at 80 px its last
// row is cut. Spotify's standard height for it is 152 px, so the bar grows to
// that while an album plays (never cropped or covered, Widget Terms §IV.4).
export const ALBUM_PLAYER_HEIGHT = 152;
// No load by then: offer a retry. Spotify's frame often fires load 20-55 s
// after it is added on a busy machine (1999 board).
export const FAIL_MS = 25000;
export const SETTLE_MS = 300; // the frame takes the pointer back once scrolling is this still
// Sandbox, least privilege for Spotify's player. scripts: the player is an app.
// same-origin: it keeps its own storage and session; without it the frame is an opaque
// origin and playback fails. popups + popups-to-escape-sandbox: "Open in Spotify" and
// sign-in windows open as normal pages, not sandboxed ones. forms: its sign-in form. presentation: casting. storage-access-by-user-activation: lets it reach its Spotify login in storage-partitioned browsers.
// Left out: top-navigation (it cannot move our page), modals, downloads, pointer-lock.
// shortcut: allow-same-origin plus allow-scripts lets the embed lift its own sandbox, but it can
// only do that inside open.spotify.com (CSP frame-src); it still cannot reach our origin.
export const SANDBOX = 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms allow-presentation allow-storage-access-by-user-activation';
const ALLOW = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';

// The cards that are a whole album: only these may get the album player.
export const ALBUM_TYPES = new Set(['Album', 'EP']);

// What the player plays: the card's track; else, when the card IS an album
// or EP, its own album (the build keeps `spotifyAlbumId` only when Spotify's
// title is the card's). A song card never gets the album player: it would
// start on another track.
export function playerUrl(artifact) {
  if (artifact?.category !== 'music') return null;
  return spotifyEmbedUrl(artifact.spotifyTrackId)
    ?? (ALBUM_TYPES.has(factValue(artifact, 'Type')) ? spotifyEmbedUrl(artifact.spotifyAlbumId, 'album') : null);
}

export const isAlbumPlayer = (artifact) => playerUrl(artifact)?.includes('/embed/album/') ?? false;
export const playerHeight = (artifact) => (isAlbumPlayer(artifact) ? ALBUM_PLAYER_HEIGHT : PLAYER_HEIGHT);

// The frame's address: Spotify's generator form, `autoplay=1` only when the
// player picked the song.
export function frameUrl(artifact, autoplay) {
  const base = playerUrl(artifact);
  return base && `${base}?utm_source=generator${autoplay ? '&autoplay=1' : ''}`;
}

export function createPlayerBar({
  onListen = () => {},
  timers = { set: (fn, ms) => globalThis.setTimeout(fn, ms), clear: (id) => globalThis.clearTimeout(id) },
} = {}) {
  const said = el('p', { className: 'visually-hidden', 'aria-live': 'polite' });
  const hold = el('button', { type: 'button', className: 'listen-hold', tabIndex: -1 },
    el('span', { className: 'listen-hold__disc', 'aria-hidden': 'true' }),
    el('span', { className: 'listen-hold__retry', text: COPY.listenRetry }));
  const manual = el('button', { type: 'button', className: 'paper-button listen-button', text: COPY.listen });
  const well = el('div', { className: 'listen-bar__well' }, hold);
  const bar = el('div', { className: 'listen-bar', role: 'region', 'aria-label': COPY.listenBar, hidden: true },
    said, el('div', { className: 'listen-bar__deck' }, well));

  let song = null; // the artifact in the bar
  let frame = null;
  let fail = null;
  let still = null;
  let playing = false;
  const marks = new Map(); // artifact id -> its mark

  const reducedData = () => globalThis.matchMedia?.('(prefers-reduced-data: reduce)').matches ?? false;

  function state(name) {
    for (const s of ['loading', 'ready', 'failed', 'idle']) bar.classList.toggle(`listen-${s}`, s === name);
    if (name === 'loading') bar.setAttribute('aria-busy', 'true');
    else bar.removeAttribute('aria-busy');
    hold.tabIndex = name === 'failed' ? 0 : -1;
  }

  function setPlaying(on) {
    if (on !== playing) { playing = on; onListen(on); }
    for (const [id, mark] of marks) paint(mark, playing && id === song?.id);
    if (song) said.textContent = (playing ? COPY.listenNow : COPY.listenCued)(song.title);
  }

  function paint(mark, on) {
    mark.classList.toggle('is-playing', on);
    if (mark.classList.contains('play-mark--hero')) {
      mark.setAttribute('aria-pressed', String(on));
      mark.setAttribute('aria-label', (on ? COPY.listenNow : COPY.listenHold)(mark.dataset.title));
    }
  }

  function unload() {
    if (fail !== null) timers.clear(fail);
    fail = null;
    frame?.remove();
    frame = null;
  }

  // A new iframe for each song (keyed by its address), over the record.
  function load(autoplay) {
    unload();
    manual.remove();
    const loaded = el('iframe', { src: frameUrl(song, autoplay), title: COPY.listenFrame(song.title), width: '100%', height: String(playerHeight(song)) });
    bar.classList.toggle('listen-album', isAlbumPlayer(song));
    loaded.setAttribute('allow', ALLOW);
    loaded.setAttribute('sandbox', SANDBOX);
    loaded.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    loaded.setAttribute('frameborder', '0');
    loaded.addEventListener('load', () => {
      if (frame !== loaded) return;
      if (fail !== null) timers.clear(fail);
      fail = null;
      state('ready'); // a late load beats the retry offer
    });
    frame = loaded;
    well.append(loaded);
    state('loading');
    fail = timers.set(() => { fail = null; state('failed'); }, FAIL_MS);
  }

  function show(artifact) {
    song = artifact;
    bar.hidden = false;
    globalThis.window?.addEventListener('blur', onBlur);
    globalThis.document?.addEventListener?.('scroll', onScroll, { capture: true, passive: true });
  }

  // The hero's song, loaded and ready but silent (reduced data: a Listen button).
  function cue(artifact) {
    if (!playerUrl(artifact)) return;
    show(artifact);
    if (reducedData()) {
      unload();
      state('idle');
      well.append(manual);
    } else load(false);
    setPlaying(false);
  }

  // The player chose this song: it plays in the bar (a new frame).
  function play(artifact) {
    if (!playerUrl(artifact)) return;
    if (playing && song?.id === artifact.id && frame) return;
    show(artifact);
    load(true);
    setPlaying(true);
  }

  hold.addEventListener('click', () => { if (song && bar.classList.contains('listen-failed')) load(playing); });
  manual.addEventListener('click', () => song && play(song));

  // Frames ignore the pointer while the panel scrolls (see the CSS).
  function onScroll() {
    if (!frame) return;
    bar.classList.add('listen-moving');
    if (still !== null) timers.clear(still);
    still = timers.set(() => { still = null; bar.classList.remove('listen-moving'); }, SETTLE_MS);
  }

  // Focus moving into the frame blurs the window: that is the click on Spotify's ▶.
  function onBlur() {
    if (frame && document.activeElement === frame) setPlaying(true);
  }

  // The card's ▶ mark. On the hero it is a button (the hero is not one); in
  // a collage cell it is a picture inside the cell's button, whose tap plays.
  // Null for a card with nothing to play.
  function mark(artifact, { hero = false } = {}) {
    if (!playerUrl(artifact)) return null;
    const node = hero
      ? el('button', { type: 'button', className: 'play-mark play-mark--hero' })
      : el('span', { className: 'play-mark', 'aria-hidden': 'true' });
    node.append(el('span', { className: 'play-mark__eq', 'aria-hidden': 'true' }, el('span'), el('span'), el('span')),
      el('span', { className: 'play-mark__disc', 'aria-hidden': 'true' }));
    node.dataset.title = artifact.title;
    if (hero) node.addEventListener('click', () => play(artifact));
    marks.set(artifact.id, node);
    paint(node, playing && song?.id === artifact.id);
    return node;
  }

  function stop() {
    unload();
    manual.remove();
    if (still !== null) timers.clear(still);
    still = null;
    bar.classList.remove('listen-moving');
    state(null);
    bar.classList.remove('listen-album');
    bar.hidden = true;
    song = null;
    said.textContent = '';
    marks.clear();
    globalThis.document?.removeEventListener?.('scroll', onScroll, true);
    globalThis.window?.removeEventListener('blur', onBlur);
    if (playing) { playing = false; onListen(false); }
  }

  // Another sound started (a clip preview): put the song back to cued, silent.
  function pause() {
    if (!playing || !song) return;
    const cued = song;
    playing = false;
    onListen(false);
    cue(cued);
  }

  return { element: bar, cue, play, mark, stop, pause, get song() { return song; }, get playing() { return playing; } };
}
