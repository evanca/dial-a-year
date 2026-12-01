// Regression test: the lamp click and the polaroid haunt must not
// leave the room dark. It goes through the title card (not ?roomReact= or
// ?haunt=, which skip it), so the lights are at black when the bindings are
// made, as on a real visit. ?test turns on window.__lights, __playHaunt and
// __hauntRunning (main.js, haunts/setup.js); ordinary loads have none.
import assert from 'node:assert/strict';
import { createChain } from './chain.mjs';
import { openGame, waitDial } from './game.mjs';

// The lamp reaction lasts 2.6 s and the polaroid 6.6 s; software rendering
// can stretch both.
const REACTION_TIMEOUT_MS = 15_000;
const HAUNT_TIMEOUT_MS = 20_000;
const EPS = 1e-4;
const near = (expr, value) => `Math.abs(${expr} - ${value}) < ${EPS}`;

// Title card → Continue Muted → Skip Intro → Yes, I dare. → back to the room
// view, where the room's items take clicks.
async function enterRoomViaDare(page) {
  await page.click({ name: 'Continue Muted' });
  await page.waitFor(`document.activeElement?.classList.contains('en-skip')`, {
    timeout: 20_000, what: 'Skip Intro button',
  });
  await page.press('Enter');
  await page.waitState('DARE_PROMPT', { timeout: 60_000 });
  await page.clickUntil({ name: 'Yes, I dare.' }, `window.__call?.experience.state.name === 'PHONE_READY'`);
  await waitDial(page);
  await page.click({ name: 'Back to the room' });
  await page.waitFor(`document.getElementById('scene').dataset.view === 'room'`, {
    timeout: 30_000, what: 'room view',
  });
}

async function levels(page) {
  return page.evaluate(`({ lamp: window.__lights.lamp.intensity, fill: window.__lights.ambient.intensity })`);
}

export default {
  name: 'lamp dark regression',
  async run(t, page) {
    const step = createChain(t, page);

    await step('the room opens through the title card', async () => {
      await openGame(page, '&test');
      await enterRoomViaDare(page);
    });

    await step('lamp click: the lamp and the fill come back to rest after the reaction', async () => {
      const rest = await levels(page);
      assert.ok(rest.lamp > 0 && rest.fill > 0, `lights at rest should be on: ${JSON.stringify(rest)}`);

      // The camera may still be gliding back to the room, and a click then
      // misses the lamp. Click again until the reaction starts to dim it.
      const dimmed = `window.__lights.lamp.intensity < ${rest.lamp * 0.7}`;
      const deadline = Date.now() + REACTION_TIMEOUT_MS;
      for (let started = false; !started; ) {
        const point = await page.waitFor(`window.__roomItems?.point('lamp')`, { what: 'lamp on screen' });
        for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
          await page.send('Input.dispatchMouseEvent', { type, x: point.x, y: point.y, button: 'left', clickCount: 1 });
        }
        // The reaction runs: the lamp sags to half for over a second.
        try {
          await page.waitFor(dimmed, { timeout: 1500, what: 'the lamp reaction to dim the lamp' });
          started = true;
        } catch (err) {
          if (Date.now() > deadline) throw err;
        }
      }
      // Then both lights return to rest. Before the fix they stayed dark.
      try {
        await page.waitFor(`${near('window.__lights.lamp.intensity', rest.lamp)} && ${near('window.__lights.ambient.intensity', rest.fill)}`, {
          timeout: REACTION_TIMEOUT_MS, what: 'the lamp and the fill back at rest',
        });
      } catch {
        assert.fail(`lights did not come back: rest ${JSON.stringify(rest)}, now ${JSON.stringify(await levels(page))}`);
      }
    });

    await step('polaroid haunt: the lamp is back at rest when it ends', async () => {
      const rest = await levels(page);
      assert.ok(await page.evaluate(`window.__playHaunt('polaroid')`), 'the polaroid haunt should start');
      await page.waitFor(`window.__hauntRunning() === null`, {
        timeout: HAUNT_TIMEOUT_MS, what: 'the polaroid haunt to end',
      });
      const after = await levels(page);
      assert.ok(Math.abs(after.lamp - rest.lamp) < EPS, `lamp not back: rest ${rest.lamp}, after ${after.lamp}`);
      assert.ok(Math.abs(after.fill - rest.fill) < EPS, `fill changed: rest ${rest.fill}, after ${after.fill}`);
    });
  },
};
