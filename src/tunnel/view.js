// What draws the tunnel: the WebGL stage in full
// motion, or the still DOM tunnel (fallback.js) with reduced motion, or
// when WebGL is missing, fails, or the watchdog gives up. Both draw the
// frame for scene time `t` and cut to black on `black()`, so the player
// never knows which one it has. While the tunnel holds for data (hold.js)
// the vortex keeps cruising on `held`; the still tunnel simply stays put.
import { createFallback } from './fallback.js';

const NONE = () => {};

export function fallbackView({ dom, year, assets, makeFallback = createFallback }) {
  dom.canvas.hidden = true;
  const fb = makeFallback({ host: dom.root, year, specs: assets.specs, images: assets.images });
  return {
    gl: false,
    draw: (t) => fb.draw(t),
    black() {
      fb.black();
      dom.hidePlate();
    },
    setTier: NONE,
    resize: () => fb.resize?.(),
    dispose: () => fb.dispose?.(),
  };
}

export async function glView({ dom, year, tier, plate, assets, loadStage }) {
  const createStage = await loadStage();
  const stage = createStage({ canvas: dom.canvas, year, tier, plate, specs: assets.specs, images: assets.images });
  let first = true;
  return {
    gl: true,
    draw(t, held = 0) {
      stage.render(t, held);
      // The fold carries the plate from here on.
      if (first) dom.hidePlate();
      first = false;
    },
    black() {
      stage.black();
      dom.hidePlate();
    },
    setTier: (next) => stage.setTier(next),
    resize: () => stage.resize(),
    dispose() {
      stage.dispose();
      dom.canvas.hidden = true;
    },
  };
}

// Reduced motion: always the still tunnel, never the vortex. Otherwise the
// WebGL stage if it can be had, else the still tunnel. Never throws.
export async function buildView({ nogl = false, reduced = false, onError = NONE, ...options }) {
  if (!nogl && !reduced) {
    try {
      return await glView(options);
    } catch (error) {
      onError(error);
    }
  }
  return fallbackView(options);
}
