// The S06 tunnel page: read the knobs, load what the tunnel shows, build
// the WebGL stage (or the DOM fallback), then either freeze one frame (?t=)
// or play the whole tunnel and hand off to the year's board. The tunnel
// itself is the game's (src/tunnel/); the game runs it with src/tunnel/run.js.
import { readParams } from './params.js';
import { loadAssets, ROOT } from './assets.js';
import { createWatchdog, pickTier } from '../../../src/tunnel/quality.js';
import { createPlayer } from '../../../src/tunnel/player.js';
import { createSound } from '../../../src/tunnel/sound.js';
import { announce, COPY, createCaptions, setupSkip } from '../../../src/tunnel/ui.js';
import { buildView, fallbackView } from '../../../src/tunnel/view.js';
import { captionAt } from '../../../src/tunnel/freeze.js';

const params = readParams();
const root = document.body;
// The page's own nodes, in the shape src/tunnel/view.js draws into.
const dom = { root, canvas: root.querySelector('.tn-canvas'), hidePlate: () => {} };
document.documentElement.dataset.tunnel = 'loading';

// The S07 hand-off: the app lands on the board review.
const boardUrl = (year) => `${ROOT}app/main/?board=${year}`;
const loadStage = () => import('../../../src/tunnel/stage.js').then((m) => m.createStage);

function blankPlate() {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 10;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#180704';
  ctx.fillRect(0, 0, 16, 10);
  return c;
}

async function boot() {
  const tier = pickTier({ param: params.tier, width: innerWidth, touch: matchMedia('(pointer: coarse)').matches, cores: navigator.hardwareConcurrency || 8 });
  const assets = await loadAssets(params.year);
  const options = { dom, year: params.year, tier, plate: assets.plate ?? blankPlate(), assets, reduced: params.reduced, loadStage };
  let view = await buildView({ ...options, nogl: params.nogl, onError: (e) => console.warn('tunnel: WebGL unavailable, using the still fallback', e) });
  addEventListener('resize', () => view.resize());
  const sound = params.muted ? null : createSound({ root: `${ROOT}public/assets/audio/` });
  const captions = createCaptions({ root, reduced: () => params.reduced });
  announce(root, COPY.TXT_TUNNEL_SR_01(params.year));
  document.documentElement.dataset.tier = view.gl ? tier.name : 'fallback';

  if (params.freeze !== null) {
    root.querySelector('.tn-skip').textContent = COPY.BTN_TUNNEL_01;
    root.querySelector('.tn-skip').hidden = false;
    captionAt(params.freeze, { reduced: params.reduced, captions });
    const frame = () => view.draw(params.freeze);
    frame();
    addEventListener('resize', () => requestAnimationFrame(frame));
    requestAnimationFrame(() => requestAnimationFrame(() => {
      frame();
      document.documentElement.dataset.tunnel = 'frozen';
    }));
    return;
  }

  // Compile the shaders and upload the textures before the clock starts,
  // so the first counted frame is a normal one.
  view.draw(0);
  const watchdog = createWatchdog(tier, {
    onDrop: (next) => {
      view.setTier(next);
      document.documentElement.dataset.tier = next.name;
    },
    // The GPU cannot keep up even at the low tier: finish on the still tunnel.
    onGiveUp: () => {
      view.dispose();
      view = fallbackView(options);
      document.documentElement.dataset.tier = 'fallback';
    },
  });
  const player = createPlayer({
    draw: (t) => view.draw(t),
    black: () => view.black(),
    sound,
    captions,
    reduced: params.reduced,
    onFrame: (ms) => watchdog.frame(ms),
    onDone: () => {
      skip.dispose();
      document.documentElement.dataset.tunnel = 'done';
      if (!new URLSearchParams(location.search).has('stay')) location.assign(boardUrl(params.year));
    },
  });
  const skip = setupSkip({ root, onSkip: () => player.skip() });

  const start = () => {
    sound?.unlock();
    document.documentElement.dataset.tunnel = 'playing';
    player.play();
    skip.focus();
  };
  if (params.autoplay || !sound) return start();
  const gate = root.querySelector('.tn-gate');
  gate.hidden = false;
  gate.querySelector('button').focus();
  gate.querySelector('button').addEventListener('click', () => {
    gate.hidden = true;
    start();
  }, { once: true });
}

boot();
