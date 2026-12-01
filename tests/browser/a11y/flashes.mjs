// Flashes on the real game (WCAG 2.3.1): the ambient
// lightning, every reaction that changes the room's light (the future-year
// strike among them), each haunt and the S06 tunnel, frame by frame through
// the review hooks that freeze a moment (__lightning.preview,
// __previewReaction, __previewHaunt, the tunnel's own draw(t)). Each frame
// is a screenshot measured by tools/browser/pixels.mjs: the frame-mean
// rise over the room at rest against the 10% limit
// (FRAME_RISE_LIMIT, the bound brightness.js models), and general and red
// flashes in any second against WCAG's three.
import assert from 'node:assert/strict';
import { REACTIONS, CHANNELS } from '../../../src/reactions/phone.js';
import { FRAME_RISE_LIMIT } from '../../../src/reactions/brightness.js';
import { EFFECTS } from '../../../src/haunts/effects/index.js';
import { hauntSettings } from '../../../src/haunts/envelope.js';
import { FULL } from '../../../src/tunnel/sequence.js';
import { flashReport, luminanceGrid } from '../../../tools/browser/pixels.mjs';
import { createChain } from '../chain.mjs';
import { inspect, verdicts } from './inspect.mjs';
import { createReport } from './report.mjs';
import { viewportPixels } from './shots.mjs';

const VIEW = { width: 1024, height: 640 };
const LIGHT = ['rim', 'dialGlow', 'lamp', 'noteLight', 'window', 'lava', 'crt', 'pumpkins', 'crimson', 'chill', 'lightning'];
const MAX_FRAMES = 45;

const grid = async (page) => luminanceGrid(await viewportPixels(page));
const times = (duration, step) => Array.from({ length: Math.floor(duration / step) + 1 }, (_, i) => i * step);
const stepFor = (duration, fine = 40) => Math.max(fine, Math.ceil(duration / MAX_FRAMES / 10) * 10);

// The reactions that touch a light channel, with their length.
const lit = Object.entries(REACTIONS)
  .map(([key, r]) => [key, r, Object.keys(r.tracks ?? {}).filter((c) => LIGHT.includes(c) && c in CHANNELS)])
  .filter(([, , channels]) => channels.length)
  .map(([key, r]) => [key, Math.max(...Object.values(r.tracks).map((tr) => tr.duration ?? 0))]);

async function series(page, at, ts) {
  const frames = [];
  for (const t of ts) {
    await page.evaluate(at(t));
    frames.push({ t, grid: await grid(page) });
  }
  return frames;
}

export default {
  name: 'a11y flashes',
  async run(t, page) {
    const step = createChain(t, page);
    const report = createReport('flashes');
    let rest = null;
    const measure = async (name, at, ts) => {
      const frames = await series(page, at, ts);
      const result = { ...flashReport([{ t: -1, grid: rest }, ...frames], rest), from: ts[0], to: ts.at(-1), stepMs: ts[1] - ts[0] };
      report.flash(name, result);
      return result;
    };

    await step('the room opens with every review hook, at rest', async () => {
      await page.open(`/?quality=low&reactions&haunt=${EFFECTS[0].id}`, VIEW);
      await page.waitFor(`window.__lightning && window.__previewReaction && window.__previewHaunt`, { timeout: 60_000, what: 'the review hooks' });
      await page.evaluate(`(() => {
        window.__resetHaunts();
        window.__lightning.reset();
        document.querySelector('.reaction-panel').style.display = 'none';
        return true;
      })()`);
      await page.sleep(1500);
      rest = await grid(page);
    });

    for (const kind of ['single', 'double', 'glow']) {
      await step(`lightning (${kind}) measured`, () => measure(`lightning ${kind}`,
        (ms) => `(window.__lightning.preview(${ms}, '${kind}'), true)`, times(kind === 'glow' ? 1600 : 1100, kind === 'glow' ? 80 : 40)));
    }
    await step('the lightning is put back', () => page.evaluate(`(window.__lightning.reset(), true)`));

    for (const effect of EFFECTS) {
      const { duration } = effect.plan(hauntSettings({ intensity: 'standard', reduced: false }));
      await step(`haunt ${effect.id} measured`, () => measure(`haunt ${effect.id}`,
        (ms) => `(window.__previewHaunt(${JSON.stringify(effect.id)}, ${ms}), true)`, times(duration, stepFor(duration, 60))));
    }
    await step('the haunts are put back', () => page.evaluate(`(window.__resetHaunts(), true)`));

    for (const [key, duration] of lit) {
      await step(`reaction ${key} measured`, () => measure(`reaction ${key}`,
        (ms) => `(window.__previewReaction(${JSON.stringify(key)}, ${ms}), true)`, times(duration, stepFor(duration))));
    }

    await step('the S06 tunnel opens frozen at its start', async () => {
      await page.open('/?quality=low&tunnel=1985&tunnelAt=0', VIEW);
      await page.waitFor(`window.__tunnel && document.querySelector('.tn-root')?.dataset.tunnel === 'frozen'`,
        { timeout: 120_000, what: 'the frozen tunnel' });
      await page.sleep(500);
      rest = await grid(page);
    });
    await step('tunnel measured', () => measure('tunnel', (ms) => `(window.__tunnel.view.draw(${ms}), true)`, times(FULL.click, 100)));
    // The live tunnel ends before an audit can finish, so S06 is audited
    // here, held mid-cruise with its Skip and caption.
    await step('the tunnel is held at 5 s for its audit', () => page.evaluate(`(window.__tunnel.view.draw(5000), true)`));
    await inspect(step, page, report, 'S06 tunnel (held at 5 s)', { walk: false, shots: 'S06-tunnel' });

    // The board's lamp dips twice every 7 s (board.css, board-lamp): its
    // CSS animation is paused and stepped through the dip.
    await step('the 1985 board opens with its lamp held', async () => {
      await page.open('/?board=1985', { ...VIEW, ready: `window.__experience?.state.name === 'YEAR_BOARD' && document.querySelector('button.open')` });
      await page.sleep(3000);
      await page.evaluate(`(() => {
        const lamp = document.getAnimations().find((a) => a.animationName === 'board-lamp');
        lamp.pause();
        lamp.currentTime = 0;
        window.__lamp = lamp;
        return true;
      })()`);
      rest = await grid(page);
    });
    await step('board lamp measured', () => measure('board lamp', (ms) => `(window.__lamp.currentTime = ${ms}, true)`,
      times(1000, 20).map((t) => t + 3900)));

    await verdicts(step, report);
    // The 10% rise is the room's limit; the tunnel and
    // the board are other pictures, held to the three-flashes rule only.
    await step('verdict: every effect within 3 flashes a second, and the room within the 10% rise', () => {
      const room = (name) => !['tunnel', 'board lamp'].includes(name);
      const over = Object.entries(report.data.flashes).filter(([name, r]) => r.flashesPerSecond > 3 || r.redFlashesPerSecond > 3
        || (room(name) && r.peakRise > FRAME_RISE_LIMIT));
      assert.deepEqual(over.map(([name, r]) => `${name}: ${JSON.stringify(r)}`), []);
    });
  },
};
