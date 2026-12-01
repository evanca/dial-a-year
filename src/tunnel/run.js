// One tunnel in the game: from TIME_TUNNEL to the
// hand-off. It mounts the layer over the room, says TXT_TUNNEL_SR_01 once,
// shows and focuses Skip Travel from the first frame, waits a bounded time
// for what it flies, warms the view up, then plays the clock. `settled()` is
// true once the year's topics have settled (prepare.js `topicsSettled`):
// until then the clock holds before the collapse, at most 6 s (hold.js), in
// every view. `onDone` gets { skipped } at 11.4 s plus any hold, or 500 ms
// after Skip Travel; the layer stays black until `remove()`, so the board
// mounts into black.
//
// Never stalls: a frame over 1 s (or two stalls at the low tier) swaps the
// WebGL view for the DOM fallback in place, on the same clock; the player's
// interval fires DONE on time even if frames stop; and if anything throws
// before the clock starts, the clock starts anyway on the black layer.
//
// Reduced motion (`reduced`, the OS setting or the in-game toggle at the
// start) plays the still tunnel, never the vortex (view.js). `motion`, the
// live preference, is watched too: turning Reduce Motion on mid-flight cuts
// the vortex to the still tunnel in place, on the same clock; cues, sound
// and captions carry on unchanged.
import { createTakes } from '../audio/takes.js';
import { mountTunnelDom } from './dom.js';
import { fragmentSpecs } from './fragment-data.js';
import { createPlayer } from './player.js';
import { createWatchdog, pickTier } from './quality.js';
import { createSound } from './sound.js';
import { announce, COPY, createCaptions, setupSkip } from './ui.js';
import { buildView, fallbackView } from './view.js';
import { captionAt } from './freeze.js';

export const PREP_WAIT = 1500;

const bounded = (promise, ms, timers) => Promise.race([
  Promise.resolve(promise).catch(() => null),
  new Promise((resolve) => timers.setTimeout(() => resolve(null), ms)),
]);

export function runTunnel({
  year, plate = null, reduced = false, motion = null, settings, prep = null, settled = () => true, fonts = null, parent = document.body,
  tier: tierParam = null, nogl = false, freezeAt = null, audioRoot = '', onDone = () => {}, onCue = () => {},
  loadStage = () => import('./stage.js').then((m) => m.createStage), makeFallback, makeSound = createSound,
  loop, timers = globalThis, win = globalThis, warn = (...a) => console.warn(...a),
}) {
  const dom = mountTunnelDom({ parent, plate });
  const mark = (key, value) => (dom.root.dataset[key] = value);
  mark('tunnel', 'loading');
  announce(dom.root, COPY.TXT_TUNNEL_SR_01(year));
  const soundOn = () => settings.soundOn && freezeAt === null;
  const sound = makeSound({ root: audioRoot, soundOn, intensity: () => settings.values?.intensity });
  sound.unlock();
  const offMute = settings.subscribe(() => soundOn() || sound.silence());
  const captions = createCaptions({
    root: dom.root, reduced: () => motion?.reduced ?? reduced, gentle: () => settings.values?.intensity === 'gentle',
  });
  let view = null;
  let options = null;
  let watchdog = null;
  let removed = false;
  let offResize = () => {};
  const dropView = () => {
    view?.dispose();
    view = null;
  };
  // The still tunnel in place of the vortex, on the same clock (reduced
  // motion turned on mid-flight, or the watchdog giving up).
  const toStill = () => {
    if (!view?.gl) return;
    dropView();
    view = fallbackView(options);
    mark('tier', 'fallback');
    view.draw(freezeAt ?? (played ? player.elapsed : 0));
    if (player.skipped) view.black();
  };
  const offMotion = motion?.subscribe?.((now) => now && toStill()) ?? (() => {});
  const player = createPlayer({
    draw(t, held) {
      view?.draw(t, held);
      // data-hold: 'holding' while it waits for data, 'released' after.
      const hold = player.holding ? 'holding' : held > 0 ? 'released' : null;
      if (hold && dom.root.dataset.hold !== hold) mark('hold', hold);
    },
    black: () => (view ? view.black() : dom.hidePlate()),
    sound, captions, reduced, ready: settled, onCue, loop, timers, takes: createTakes(),
    onFrame: (ms) => watchdog?.frame(ms),
    onDone(result) {
      mark('tunnel', 'done');
      skip.dispose();
      offMotion();
      offResize();
      dropView();
      onDone(result);
    },
  });
  const skip = setupSkip({ root: dom.root, onSkip: () => player.skip(), win });
  skip.focus();
  let played = false;
  const play = () => {
    played = true;
    mark('tunnel', 'playing');
    player.play();
  };

  async function start() {
    const assets = (await bounded(prep, PREP_WAIT, timers)) ?? { specs: fragmentSpecs({ year }), images: new Map() };
    await bounded(fonts, PREP_WAIT, timers);
    // Skipped (or left) while the year was still on its way: nothing to draw.
    if (player.skipped || removed) return;
    const tier = pickTier({
      param: tierParam, width: win.innerWidth, cores: win.navigator?.hardwareConcurrency || 8,
      touch: Boolean(win.matchMedia?.('(pointer: coarse)').matches),
    });
    options = { dom, year, tier, plate, assets, loadStage, makeFallback };
    const still = reduced || Boolean(motion?.reduced);
    view = await buildView({ ...options, reduced: still, nogl, onError: (e) => warn('tunnel: WebGL unavailable, using the still fallback', e) });
    mark('tier', view.gl ? tier.name : 'fallback');
    if (removed) return dropView();
    if (player.skipped) return view.black();
    // Reduce Motion went on while the stage was being built.
    if (motion?.reduced) toStill();
    if (freezeAt !== null) {
      // Review: the frame the live run shows at `freezeAt`, with its caption.
      captionAt(freezeAt, { reduced, captions });
      view.draw(freezeAt);
      return mark('tunnel', 'frozen');
    }
    watchdog = createWatchdog(tier, {
      onDrop: (next) => {
        view.setTier(next);
        mark('tier', next.name);
      },
      onGiveUp: toStill,
    });
    // Shaders compile and textures upload before the clock starts.
    view.draw(0);
    const onResize = () => view?.resize();
    win.addEventListener?.('resize', onResize);
    offResize = () => win.removeEventListener?.('resize', onResize);
    play();
  }

  const ready = start().catch((error) => {
    warn('tunnel: could not build the view; running on black', error);
    if (!played && !removed && !player.skipped && freezeAt === null) play();
  });

  return {
    root: dom.root,
    ready,
    skip: () => player.skip(),
    get view() {
      return view;
    },
    // The board has mounted into the black: the layer can go.
    remove() {
      if (removed) return;
      removed = true;
      player.dispose();
      skip.dispose();
      offMute();
      offMotion();
      offResize();
      dropView();
      sound.dispose?.();
      dom.remove();
    },
  };
}
