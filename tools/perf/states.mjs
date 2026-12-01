// The room states the render budget run measures (tools/perf-report.mjs), as
// page expressions on the ?perf, ?haunt and ?reactions review hooks.
// Each `enter` puts the room in that state; the run then reads the next
// drawn frame from window.__gpu.
import { EFFECTS } from '../../src/haunts/effects/index.js';

// Lightning held dark, every haunt at rest: the idle room.
const REST = `(window.__lightning.preview(0), window.__resetHaunts(), true)`;

export const ROOM_STATES = [
  { name: 'rest', enter: REST },
  // __previewHaunt(id) is what ?haunt=<id> runs on load (haunts/review.js):
  // one page load serves every effect.
  ...EFFECTS.map(({ id }) => ({
    name: `haunt ${id}`,
    enter: `(${REST}, window.__previewHaunt(${JSON.stringify(id)}) !== null)`,
  })),
  // The single flash at its peak (src/lightning/flash.js, 160 ms in).
  { name: 'lightning peak', enter: `(window.__resetHaunts(), window.__lightning.preview(160), true)` },
  // Every practical out, the end of the lights-out reaction.
  { name: 'lights-out', enter: `(${REST}, window.__previewReaction('lightsOut', 60000), true)` },
];

// Viewports at each tier's pixel-ratio cap (quality.js), as the budget counts
// memory: a laptop for high, a landscape phone for low (landscape keeps
// the window in frame, the worst case).
export const VIEWPORTS = {
  high: { width: 1280, height: 800, deviceScaleFactor: 1.75 },
  mid: { width: 1024, height: 640, deviceScaleFactor: 1.5 },
  low: { width: 844, height: 390, deviceScaleFactor: 1.5 },
};
