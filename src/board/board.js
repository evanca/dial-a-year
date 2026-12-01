// S07 — the year corkboard. Mounts the board for
// one year and keeps it in step with the year data.
// Pins go up once the index says which topics exist, and only for topics
// that have data (presence.js); each changes in place as its topic moves
// loading → ready. A topic with no data has no pin and no message, and the
// rest close up into the seats for their count (seats.js). A runtime failure
// is retried quietly (quiet-retry.js) before its pin leaves. The board sends
// LOADED once the topic list is known, OPEN/CLOSE through the pin hand-off,
// and calls onShare / onExit for the envelope and the handset.
// dissolve() is the Dial Another Year hook S09 calls.
//
// `sound` (src/audio/cue-sound.js) creaks the pins as they land (pin-sound.js).
// `birthday` ({ name }, src/share/birthday.js) pins the birthday card and
// swaps the Operator line; the name itself is never shown on the board.
//
//   const board = mountBoard({ year, data, media, panel, send, preference, sound, onShare, onExit, birthday });
import { dataAge } from '../artifacts/format.js';
import { referenceNote } from '../artifacts/reference.js';
import { preloadTopicImages } from '../artifacts/preload.js';
import { el } from '../ui/dom.js';
import { createArrival } from './arrival.js';
import { selectDayCardItems } from '../share/day-card.js';
import { birthdayCard } from './birthday.js';
import { dayCardNode } from './day-card.js';
import { BOARD_COPY } from './copy.js';
import { dissolve } from './dust.js';
import { createFootnote } from './footnote.js';
import { createHandoff, shouldOpen } from './handoff.js';
import { LIMIT } from './particles.js';
import { createPin } from './pin.js';
import { createCritters } from './critters.js';
import { createFit } from './fit.js';
import { createLampHoles } from './lamp-holes.js';
import { createPinList } from './pin-list.js';
import { createPinSound } from './pin-sound.js';
import { shownState } from './presence.js';
import { createQuietRetry } from './quiet-retry.js';
import { buildScene } from './scene.js';
import { skinFor } from './skin.js';
import { DUST_DELAY, SLOTS } from './slots.js';

const OPERATOR_AT = 300;
// Where the dust drops to its simpler noise-threshold fade.
const LOW_POWER = '(prefers-reduced-transparency: reduce), (update: slow)';
const report = (err) => (globalThis.reportError ? globalThis.reportError(err) : console.error(err));

// The low quality tier, as the room guesses it (src/scene/quality.js pickTier):
// ?quality=low|high wins; else a touch-first small screen, 4 cores or fewer,
// or 4 GB or less. shortcut: a copy of that guess, since src/board/ may not
// import from src/scene/ (tools/import-check.mjs); share it if a third caller needs it.
function weakTier(win = globalThis) {
  const forced = new URLSearchParams(win.location?.search ?? '').get('quality');
  if (forced === 'low' || forced === 'high') return forced === 'low';
  const touch = Boolean(win.matchMedia?.('(pointer: coarse)').matches);
  const short = Math.min(win.screen?.width ?? 1080, win.screen?.height ?? 1080);
  return (touch && short < 900) || (win.navigator?.hardwareConcurrency ?? 8) <= 4 || (win.navigator?.deviceMemory ?? 8) <= 4;
}

export function mountBoard({
  year, data, media, panel, send = () => true, preference, sound, parent = document.body, birthday = null, birthDate = null,
  onShare = () => {}, onExit = () => {}, win = globalThis, now = () => globalThis.performance.now(),
  later = (fn, ms) => win.setTimeout(fn, ms),
}) {
  const reduced = () => Boolean(preference?.reduced);
  let skin = skinFor(data.state?.theme, year);
  const scene = buildScene({ year, skin });
  const arrival = createArrival({ now, reduced });
  const creak = createPinSound({ sound, reduced, now, later, clear: (id) => win.clearTimeout?.(id) });
  const drop = (node) => creak.drop(arrival.drop(node));
  const handoff = createHandoff({ panel, send, year, reduced, scroller: scene.root, fallback: scene.h1 });
  const isOnline = () => win.navigator?.onLine !== false;
  const quiet = createQuietRetry({ retry: () => data.retry(), later, isOnline });
  let dayCard = null; // the Day_Card node, once decided
  const pins = SLOTS.map((s) => {
    const pin = createPin(s, { year, skin: () => skin, onOpen: (p) => handoff.open(p) });
    pin.li.dataset.dust = String(s.dust);
    return pin;
  });
  const list = createPinList({ container: scene.pins, pins, fallback: scene.h1 });
  const fit = createFit({
    cork: scene.cork, list: () => pins.filter((p) => list.has(p)).map((p) => p.li), win,
    fixed: () => [scene.yearCard, scene.shareSlot, ...(cake ? [cake] : []), ...(dayCard ? [dayCard] : [])],
  });
  // No lamp light on Spotify cover art: holes in the lamp's mask.
  const lampHoles = createLampHoles({ cork: scene.cork, lamp: scene.cork.querySelector('.lamp'), win });
  const footnote = createFootnote({ parent: scene.root, target: pins.find((p) => p.topic === 'prices').li, win });
  scene.yearCard.dataset.dust = String(DUST_DELAY.year);
  scene.shareSlot.dataset.dust = String(DUST_DELAY.share);
  const lowPower = () => Boolean(win.matchMedia?.(LOW_POWER).matches) || (win.navigator?.hardwareConcurrency ?? 8) <= 2;
  const lampAt = () => {
    const r = scene.cork.querySelector('.lamp')?.getBoundingClientRect?.();
    return r ? { x: r.left + r.width * 0.5, y: r.top + r.height * 0.04 } : null;
  };
  const critters = createCritters({
    root: scene.root, cork: scene.cork, win, reduced, low: lowPower, later,
    loadGl: () => import('./spider3d-load.js').then((m) => m.createHost), weak: () => weakTier(win), lamp: lampAt,
  });
  const syncMotion = () => {
    scene.root.dataset.motion = reduced() ? 'reduced' : 'full';
    critters.sync();
  };
  syncMotion();
  const offMotion = preference?.subscribe?.(syncMotion);
  parent.append(scene.root);

  // A birthday link: the card under the year card, and the
  // birthday line in the Operator's place.
  const cake = birthday ? birthdayCard() : null;
  if (cake) scene.yearCard.parentElement.append(cake);
  scene.operator.classList.toggle('operator--long', Boolean(birthday));
  const line = birthday ? BOARD_COPY.birthday : BOARD_COPY.welcome(year);

  // Arrival: black → board, the year card and envelope land, the
  // Operator line, focus on the heading.
  arrival.boardIn(scene.board);
  drop(scene.yearCard);
  if (cake) drop(cake);
  const timers = [later(() => (scene.operator.textContent = line), OPERATOR_AT)];
  // Once the line has faded, empty it so the phone board gets its room back.
  scene.operator.addEventListener('animationend', () => (scene.operator.textContent = ''));
  scene.h1.focus();

  const files = new Map(); // topic → { data, items }
  const pending = new Set();
  let revision = null;
  let loaded = false;
  let sharedIn = false;
  let alive = true;
  // Aborted in dispose(); preloadTopicImages checks this before each Image().
  const preloadController = new AbortController();
  let dayCardDecided = false; // one-way: decided once, never retried

  function loadFile(topic) {
    if (files.has(topic) || pending.has(topic)) return;
    pending.add(topic);
    Promise.all([data.loader(year, topic), media(year)])
      .then(([file, items]) => {
        pending.delete(topic);
        if (!alive) return;
        files.set(topic, { data: file, items });
        if (topic === 'prices') footnote.set(referenceNote(file.reference));
        render(data.state, true);
      }, () => pending.delete(topic)) // the pin keeps its loading face
      .catch(report);
  }

  // Warms the browser cache with each topic's pictures so the panel opens
  // with no visible load, once per topic and only after the board has
  // settled: every pin has its data and none is still loading. Up to 20
  // requests per topic would otherwise compete with the pins' own data while
  // they drop in. Skipped under Save-Data.
  const preloaded = new Set();
  function preloadWhenSettled(state) {
    if (pending.size) return;
    for (const pin of pins) {
      const t = shownState(state.topics[pin.topic], { indexed: state.indexed, retrying: quiet.retrying });
      if (t?.state === 'loading' || (t?.state === 'ready' && !files.has(pin.topic))) return;
    }
    for (const [topic, { data: file, items }] of files) {
      if (preloaded.has(topic)) continue;
      preloaded.add(topic);
      preloadTopicImages(file.artifacts, items, year, { signal: preloadController.signal });
    }
  }

  // The year card: the heading and the data age, nothing about gaps.
  function drawYear(state) {
    const age = state.generatedAt ? dataAge(state.generatedAt) : null;
    scene.age.replaceChildren(...(age ? ['Gathered ', el('span', { className: 'nobr', text: age.replace(/^Gathered /, '') })] : []));
  }

  // The Day_Card: decided once, when the index is in and music, movies
  // and events have each settled. A ready topic settles when its file is in,
  // so the items never change afterwards.
  function decideDayCard(state) {
    if (dayCardDecided || !birthDate || !state.indexed) return;
    const settled = (topic) => {
      const t = state.topics[topic];
      if (t?.state === 'ready') return t.card?.count === 0 || files.has(topic);
      return t?.state === 'missing' || (t?.state === 'failed' && !quiet.retrying);
    };
    if (!['music', 'movies', 'events'].every(settled)) return;
    dayCardDecided = true;
    try {
      const items = selectDayCardItems(birthDate, Object.fromEntries(
        ['music', 'movies', 'events'].map((topic) => [topic, files.get(topic)?.data?.artifacts ?? []])));
      if (!items.length) return;
      dayCard = dayCardNode(items);
      scene.yearCard.parentElement.append(dayCard);
      drop(dayCard);
    } catch (error) {
      dayCard?.remove();
      dayCard = null;
      report(error);
    }
  }

  function render(state, force = false) {
    if (!alive || !state || state.year !== year) return;
    if (!force && state.revision === revision) return;
    revision = state.revision;
    const next = skinFor(state.theme, year);
    if (next !== skin) scene.board.dataset.skin = skin = next;
    quiet.update(state);
    decideDayCard(state);
    const shown = new Map();
    for (const pin of pins) {
      const t = shownState(state.topics[pin.topic], { indexed: state.indexed, retrying: quiet.retrying });
      if (t) shown.set(pin, t);
    }
    const arrived = new Set(list.sync(new Set(shown.keys())));
    for (const [pin, t] of shown) {
      if (t.state === 'ready') loadFile(pin.topic);
      const change = pin.update(t, t.state === 'ready' ? files.get(pin.topic) ?? null : null);
      if (change === 'first' || arrived.has(pin)) drop(pin.article);
      else if (change === 'develop') arrival.develop(pin.face);
    }
    fit.update();
    lampHoles.update();
    preloadWhenSettled(state);
    if (!sharedIn) {
      sharedIn = true;
      drop(scene.shareSlot);
    }
    drawYear(state);
    if (state.indexed && !loaded) {
      loaded = true;
      send({ type: 'LOADED' });
    }
  }

  // A click on the paper itself opens it, behind the selection guard.
  let down = null;
  const onDown = (e) => (down = { x: e.clientX, y: e.clientY });
  const onClick = (e) => {
    const li = e.target.closest?.('.slot');
    const pin = pins.find((p) => p.li === li);
    if (!pin || e.target.closest('.open')) return;
    const selection = win.getSelection?.();
    const moved = down ? Math.hypot(e.clientX - down.x, e.clientY - down.y) : 0;
    const selectionInside = Boolean(selection?.anchorNode && pin.article.contains(selection.anchorNode));
    if (shouldOpen({ target: e.target, selection: String(selection ?? ''), selectionInside, moved })) handoff.open(pin);
  };
  // Escape on the board with no dialog open asks to leave. The key
  // is taken: the exit dialog opens inside this keydown, and the browser's
  // own Escape would otherwise cancel it at once.
  const onKey = (e) => {
    if (e.key !== 'Escape' || handoff.pin || win.document?.querySelector?.('dialog[open]')) return;
    e.preventDefault?.();
    onExit(scene.phone);
  };
  // Back online: one more quiet round, and its pins wait as loading faces.
  const onOnline = () => {
    quiet.online();
    render(data.state, true);
  };
  scene.pins.addEventListener('pointerdown', onDown);
  scene.pins.addEventListener('click', onClick);
  scene.share.addEventListener('click', () => onShare(scene.share));
  scene.phone.addEventListener('click', () => onExit(scene.phone));
  win.addEventListener('keydown', onKey);
  win.addEventListener('online', onOnline);

  const unsubscribe = data.subscribe((state) => render(state));
  if (data.year !== year) data.select(year);
  render(data.state);

  function dispose() {
    if (!alive) return;
    alive = false;
    preloadController.abort();
    unsubscribe();
    offMotion?.();
    quiet.dispose();
    creak.dispose();
    footnote.dispose();
    fit.destroy();
    lampHoles.destroy();
    critters.destroy();
    timers.forEach((id) => win.clearTimeout?.(id));
    win.removeEventListener('keydown', onKey);
    win.removeEventListener('online', onOnline);
    handoff.close();
    scene.root.remove();
  }

  return {
    root: scene.root,
    pins,
    // The pins on the board now, in order.
    get shown() {
      return pins.filter((p) => list.has(p));
    },
    share: scene.share,
    phone: scene.phone,
    heading: scene.h1,
    get skin() {
      return skin;
    },
    // Dial Another Year: papers to dust, then the board unmounts.
    dissolve({ phone = (win.innerWidth ?? 1024) <= 600 } = {}) {
      handoff.close();
      const low = lowPower();
      return dissolve({ root: scene.root, reduced: reduced(), low, limit: low ? LIMIT.low : phone ? LIMIT.phone : LIMIT.desktop }).then(dispose);
    },
    dispose,
  };
}
