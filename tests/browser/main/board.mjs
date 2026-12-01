// S07 corkboard pins and S09 exit: Stay, Dial Another Year.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PINS, TOPICS } from '../../../src/artifacts/copy.js';
import { expectButtons, expectFocus, focusInDial, openExit, waitDial } from '../game.mjs';

const PANEL = 'dialog.artifact-panel[open]';

// The pins 1985's board shows: every topic its index lists with cards, in
// the board's order. A topic with none (1985 has no famous mystery) is left
// off with no word.
const INDEX = JSON.parse(readFileSync(new URL('../../../data/1985/index.json', import.meta.url), 'utf8'));
const listed = new Set(INDEX.topics.filter((t) => t.count > 0).map((t) => t.topic));
const PINNED = TOPICS.filter((t) => listed.has(t)).map((t) => PINS[t].title.replace('{year}', '1985'));

export default async function board(step, page) {
  await step('S07: the board pins every category 1985\'s index lists', async () => {
    const pins = await page.evaluate(`[...document.querySelectorAll('button.open')].map((b) => b.textContent.trim())`);
    assert.deepEqual(pins, PINNED);
  });

  await step('S07: a pin opens its panel; Escape closes it and focus returns to the pin', async () => {
    await page.clickUntil({ name: 'At the Cinema' }, `window.__call.experience.state.name === 'ARTIFACT_OPEN'`);
    await page.waitFor(`document.querySelector(${JSON.stringify(PANEL)})`, { what: 'the artifact panel' });
    assert.match(await page.text('#artifact-title'), /^At the Cinema/);
    await page.press('Escape');
    await page.waitState('YEAR_BOARD');
    await expectFocus(page, `n.textContent.trim() === 'At the Cinema'`, 'the At the Cinema pin');
  });

  await step('S07: Close on a panel returns to the board', async () => {
    await page.clickUntil({ name: 'The World' }, `window.__call.experience.state.name === 'ARTIFACT_OPEN'`);
    await page.clickUntil(`${PANEL} .artifact-button[title]`, `window.__call.experience.state.name === 'YEAR_BOARD'`);
    assert.equal(await page.visible(PANEL), false);
  });

  await step('S09: Exit offers Stay, Dial Another Year and Leave; Stay in 1985 keeps the board', async () => {
    await openExit(page);
    await expectButtons(page, 'dialog[open] .ex-btn', ['Stay in 1985', 'Dial Another Year', 'Leave the Room']);
    assert.equal((await page.focused()).name, 'Stay in 1985');
    await page.pressUntil('Enter', `window.__call.experience.state.name === 'YEAR_BOARD'`);
    assert.equal(await page.text('#board-title'), '1985 board');
  });

  await step('S09: Dial Another Year returns to the dial', async () => {
    await openExit(page);
    await page.clickUntil({ name: 'Dial Another Year' }, `window.__call.experience.state.name === 'PHONE_READY'`);
    await waitDial(page);
  });

  // Focus waits for the exit's EXIT_DIAL_READY cue (2.7 s on its timeline,
  // src/exit/timing.js), for the camera and for the crumbling board to
  // unmount (exit-stage.js); the timeline ticks only on animation frames,
  // which software WebGL spaces seconds apart, so focus can sit on Exit for
  // several seconds after the dial shows. The wait is long for that.
  await step('S09: after Dial Another Year, focus is on the dial', async () => {
    await expectFocus(page, focusInDial, 'the dial', { timeout: 60_000 });
  });

  await step('S03: Escape at the dial steps back to the room view', async () => {
    // From inside the panel, as after any arrival that focuses it.
    await page.evaluate(`document.getElementById('dial-panel').focus()`);
    await page.press('Escape');
    await page.waitFor(`document.getElementById('dial-panel').hidden`, { what: 'the dial to close' });
    assert.equal(await page.text('#view-toggle'), 'Go to the dial');
    assert.equal((await page.focused()).id, 'view-toggle');
  });
}
